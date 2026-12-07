import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  FALLBACK_FDA_LABELS,
  FALLBACK_PUBMED,
  FALLBACK_TRIALS,
  MANIFEST_SPEC,
  MAX_CONSENT_CHARS,
  NETWORK_GRAPH,
  buildPeerConsentPayload,
  createLlmRouterConfig,
  formatDossierMarkdown,
  normalizeClinicalTrialsResponse,
  normalizeFdaLabelResponse,
  normalizePubmedSearchResponse,
  routeAgentQuery,
  synthesizeEvidenceBrief
} from '../src/agent-runtime.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');

async function readJson(relPath) {
  const raw = await fs.readFile(path.join(ROOT_DIR, relPath), 'utf8');
  return JSON.parse(raw);
}

describe('1. Worldwide Agentic Web MVP Profile 0.3 Artifacts', () => {
  test('docs/agent-manifest.json declares Profile 0.3 fields, capabilities, BYOK router, and peer links', async () => {
    const manifest = await readJson('docs/agent-manifest.json');

    assert.equal(manifest.profile_version, '0.3');
    assert.equal(manifest.name, 'MedTrialMesh Web');
    assert.equal(manifest.network, 'medtrial_mesh');
    assert.equal(manifest.entry_agent, 'medtrial_front_agent');
    assert.equal(manifest.network_path, './medtrial_mesh.network.json');

    assert.deepEqual(manifest.capabilities, [
      'clinical_trials_search',
      'fda_label_audit',
      'pubmed_citation_lookup',
      'cross_site_peer_handoff'
    ]);

    const providerNames = manifest.llm_router.supported_providers.map((p) => p.name);
    for (const expected of [
      'Zero-Key Local Orchestrator',
      'Mozilla Otari',
      'OpenAI',
      'OpenRouter',
      'Ollama'
    ]) {
      assert.ok(providerNames.includes(expected), `Missing LLM provider: ${expected}`);
    }

    assert.deepEqual(manifest.allowed_peers, [
      'https://zhoujie0420.github.io/opensignal-web/agent-manifest.json',
      'https://zhoujie0420.github.io/quakepulse-mesh/agent-manifest.json'
    ]);
    assert.equal(manifest.peer_policy.max_consent_chars, 140);
    assert.equal(manifest.peer_policy.forward_visitor_api_keys, false);
  });

  test('docs/medtrial_mesh.network.json resolves 3-agent graph, tool schemas, grounding policy, and safety guardrail', async () => {
    const network = await readJson('docs/medtrial_mesh.network.json');

    assert.equal(network.metadata.name, 'medtrial_mesh');
    assert.equal(network.metadata.profile_version, '0.3');
    assert.equal(network.metadata.entry_agent, 'medtrial_front_agent');

    const nodeIds = network.graph.nodes.map((n) => n.id);
    assert.deepEqual(nodeIds, [
      'medtrial_front_agent',
      'clinical_trials_scout',
      'fda_safety_auditor'
    ]);

    const frontNode = network.graph.nodes.find((n) => n.id === 'medtrial_front_agent');
    assert.deepEqual(frontNode.delegates_to, ['clinical_trials_scout', 'fda_safety_auditor']);

    assert.ok(network.tools.length >= 6);
    for (const tool of network.tools) {
      assert.equal(tool.function?.parameters?.type, 'object');
      assert.ok(Array.isArray(tool.function?.parameters?.required));
    }

    assert.equal(network.grounding_policy.mode, 'strict-tool-grounded');
    assert.equal(network.grounding_policy.treat_external_responses_as_untrusted_data, true);
    assert.match(network.safety_guardrail.non_medical_advice_disclaimer, /does not provide medical advice/i);

    for (const origin of [
      'https://clinicaltrials.gov',
      'https://api.fda.gov',
      'https://eutils.ncbi.nlm.nih.gov'
    ]) {
      assert.ok(network.allowed_external_origins.includes(origin), `Missing origin: ${origin}`);
    }
  });

  test('docs/.well-known/nsdeploy-agent.json points to ./agent-manifest.json', async () => {
    const discovery = await readJson('docs/.well-known/nsdeploy-agent.json');
    assert.equal(discovery.manifest, './agent-manifest.json');
    assert.equal(discovery.profile_version, '0.3');
    assert.equal(discovery.network, 'medtrial_mesh');
  });
});

describe('2. Query Routing, BYOK Config & Evidence Brief Synthesis', () => {
  test('routes clinical-trial preset queries to scout + safety auditor', () => {
    const routed = routeAgentQuery('Asthma Biologics');
    assert.equal(routed.intent, 'clinical_evidence_mesh');
    assert.equal(routed.entryAgent, 'medtrial_front_agent');
    assert.deepEqual(routed.targetAgents, [
      'medtrial_front_agent',
      'clinical_trials_scout',
      'fda_safety_auditor'
    ]);
    assert.match(routed.apiQueries.clinicalTrialsTerm, /tezepelumab/i);
    assert.equal(routed.llmConfig.effectiveMode, 'local-deterministic');
  });

  test('routes FDA safety queries with fda_safety_auditor priority', () => {
    const routed = routeAgentQuery('Audit CAR-T boxed warning and CRS safety label');
    assert.equal(routed.intent, 'fda_safety_audit');
    assert.equal(routed.mode, 'safety');
    assert.equal(routed.targetAgents[1], 'fda_safety_auditor');
  });

  test('routes cross-site peer queries to peer_handoff mode', () => {
    const routed = routeAgentQuery('Inspect OpenSignal peer manifest');
    assert.equal(routed.intent, 'peer_handoff');
    assert.equal(routed.mode, 'peer');
    assert.deepEqual(routed.tools, ['website_inspect_peer_agent_site']);
  });

  test('BYOK router config falls back gracefully when key is absent and activates when key is present', () => {
    const noKey = createLlmRouterConfig('otari');
    assert.equal(noKey.providerName, 'Mozilla Otari');
    assert.equal(noKey.effectiveMode, 'local-deterministic-fallback');

    const withKey = createLlmRouterConfig('openrouter', { apiKey: 'sk-or-v1-test' });
    assert.equal(withKey.providerName, 'OpenRouter');
    assert.equal(withKey.hasApiKey, true);
    assert.equal(withKey.effectiveMode, 'openrouter');
  });

  test('synthesizeEvidenceBrief and formatDossierMarkdown produce grounded output with disclaimer', () => {
    const trials = FALLBACK_TRIALS.filter((t) => t.topicKey === 'glp1');
    const labels = FALLBACK_FDA_LABELS.filter((f) => f.topicKey === 'glp1');
    const pubmed = FALLBACK_PUBMED.filter((p) => p.topicKey === 'glp1');

    const brief = synthesizeEvidenceBrief({
      query: 'GLP-1 Cardiology',
      trials,
      fdaLabels: labels,
      pubmed,
      sourcesUsed: { trials: 'fallback', fda: 'live', pubmed: 'fallback' }
    });

    assert.equal(brief.metrics.trialCount, trials.length);
    assert.equal(brief.metrics.boxedWarningCount, 2);
    assert.match(brief.summary, /GLP-1 Cardiology/);
    assert.match(brief.safetyDisclaimer, /NON-MEDICAL ADVICE/i);

    const md = formatDossierMarkdown(brief, { trials, fdaLabels: labels, pubmed });
    assert.match(md, /# MedTrialMesh Web — Biomedical Evidence Dossier/);
    assert.match(md, /NCT03574597/);
    assert.match(md, /WEGOVY/);
    assert.match(md, /PMID:37952131/);
  });
});

describe('3. Live-Format Normalizers & Missing-Field Edge Cases', () => {
  test('normalizeClinicalTrialsResponse normalizes ClinicalTrials.gov v2 payload and handles missing fields', () => {
    const sample = {
      studies: [
        {
          protocolSection: {
            identificationModule: {
              nctId: 'NCT99990001',
              briefTitle: 'Sample Biologic Phase 3 Study',
              organization: { fullName: 'BioMesh Research' }
            },
            statusModule: {
              overallStatus: 'RECRUITING',
              primaryCompletionDateStruct: { date: '2027-05' }
            },
            designModule: {
              phases: ['PHASE3'],
              enrollmentInfo: { count: 420 }
            },
            conditionsModule: { conditions: ['Severe Asthma'] },
            armsInterventionsModule: { interventions: [{ name: 'Drug-X' }] }
          }
        },
        {
          protocolSection: {}
        }
      ]
    };

    const normalized = normalizeClinicalTrialsResponse(sample);
    assert.equal(normalized.length, 2);
    assert.equal(normalized[0].nctId, 'NCT99990001');
    assert.equal(normalized[0].enrollment, 420);
    assert.equal(normalized[0].url, 'https://clinicaltrials.gov/study/NCT99990001');

    assert.equal(normalized[1].nctId, 'UNKNOWN-NCT');
    assert.equal(normalized[1].status, 'UNKNOWN');
    assert.deepEqual(normalized[1].phases, ['NOT_APPLICABLE']);
    assert.equal(normalized[1].enrollment, null);

    assert.deepEqual(normalizeClinicalTrialsResponse(null), []);
    assert.deepEqual(normalizeClinicalTrialsResponse({}), []);
  });

  test('normalizeFdaLabelResponse normalizes openFDA payloads and missing sections safely', () => {
    const sample = {
      results: [
        {
          id: 'lbl-1',
          openfda: {
            brand_name: ['TESTMAB'],
            generic_name: ['testumab'],
            manufacturer_name: ['Example Pharma']
          },
          boxed_warning: ['SERIOUS RISK: Monitor closely.'],
          warnings_and_cautions: ['Hypersensitivity warning.'],
          adverse_reactions: ['Headache, fatigue.'],
          indications_and_usage: ['Severe asthma maintenance.']
        },
        {
          set_id: 'lbl-empty'
        }
      ]
    };

    const normalized = normalizeFdaLabelResponse(sample);
    assert.equal(normalized.length, 2);
    assert.equal(normalized[0].brandName, 'TESTMAB');
    assert.equal(normalized[0].hasBoxedWarning, true);
    assert.match(normalized[0].boxedWarning, /SERIOUS RISK/);

    assert.equal(normalized[1].id, 'lbl-empty');
    assert.equal(normalized[1].brandName, 'Unknown Brand');
    assert.equal(normalized[1].hasBoxedWarning, false);
    assert.equal(normalized[1].boxedWarning, null);

    assert.deepEqual(normalizeFdaLabelResponse(undefined), []);
    assert.deepEqual(normalizeFdaLabelResponse({ results: 'invalid' }), []);
  });

  test('normalizePubmedSearchResponse combines esearch and esummary gracefully', () => {
    const items = normalizePubmedSearchResponse(
      { esearchresult: { idlist: ['12345678'] } },
      { result: { '12345678': { title: 'Sample Paper.', fulljournalname: 'Lancet', pubdate: '2025 Jan' } } }
    );
    assert.equal(items.length, 1);
    assert.equal(items[0].pmid, '12345678');
    assert.equal(items[0].title, 'Sample Paper');
    assert.equal(items[0].year, '2025');
  });
});

describe('4. Cross-Site Peer Consent Boundary (<=140 chars & Zero Key Leakage)', () => {
  test('truncates consent summary to <=140 chars and rejects non-allowlisted peers', () => {
    const longReason =
      'Requesting permission to inspect the OpenSignal Web peer manifest in order to compare cross-site agent capabilities and verify schema compatibility without sending credentials or private session data.';
    assert.ok(longReason.length > MAX_CONSENT_CHARS);

    const payload = buildPeerConsentPayload(
      'https://zhoujie0420.github.io/opensignal-web/agent-manifest.json',
      { reason: longReason }
    );

    assert.equal(payload.maxConsentChars, 140);
    assert.equal(payload.withinLimit, true);
    assert.equal(payload.truncated, true);
    assert.ok(payload.consentSummary.length <= 140);
    assert.ok(payload.consentSummary.endsWith('...'));

    assert.throws(
      () => buildPeerConsentPayload('https://evil.example.com/agent-manifest.json'),
      /not in allowed_peers/i
    );
  });

  test('never forwards visitor API keys, tokens, or auth headers to peers', () => {
    const secretKey = 'sk-visitor-top-secret-key-987654';
    const payload = buildPeerConsentPayload({
      peerUrl: 'https://zhoujie0420.github.io/quakepulse-mesh/agent-manifest.json',
      reason: 'Verify QuakePulse Mesh peer manifest.',
      apiKey: secretKey,
      token: 'bearer-secret-token',
      headers: { Authorization: `Bearer ${secretKey}` }
    });

    assert.equal(payload.keysStripped, true);
    assert.equal(payload.forwardedVisitorKey, null);
    assert.equal(payload.fetchOptions.credentials, 'omit');
    assert.deepEqual(payload.fetchOptions.headers, { Accept: 'application/json' });

    const serialized = JSON.stringify(payload);
    assert.equal(serialized.includes(secretKey), false);
    assert.equal(serialized.includes('bearer-secret-token'), false);
    assert.equal(serialized.includes('Authorization'), false);
  });
});

describe('5. Runtime Module Byte-for-Byte Parity', () => {
  test('src/agent-runtime.mjs and docs/agent-runtime.mjs are byte-identical', async () => {
    const [srcBuf, docsBuf] = await Promise.all([
      fs.readFile(path.join(ROOT_DIR, 'src/agent-runtime.mjs')),
      fs.readFile(path.join(ROOT_DIR, 'docs/agent-runtime.mjs'))
    ]);
    assert.equal(Buffer.compare(srcBuf, docsBuf), 0);
    assert.equal(MANIFEST_SPEC.profile_version, '0.3');
    assert.equal(NETWORK_GRAPH.entry_agent, 'medtrial_front_agent');
  });
});
