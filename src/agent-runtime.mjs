/**
 * MedTrialMesh Web — Browser-Native Multi-Agent Runtime Engine
 * Worldwide Agentic Web MVP Profile 0.3 (Zero-Server Pure ESM)
 *
 * Parity requirement: src/agent-runtime.mjs and docs/agent-runtime.mjs
 * must remain byte-for-byte identical.
 */

export const MAX_CONSENT_CHARS = 140;

export const SAFETY_DISCLAIMER =
  'NON-MEDICAL ADVICE: MedTrialMesh Web is a biomedical informatics and trial-registry orchestrator for research use only. It does not provide medical advice, diagnosis, or prescribing guidance.';

export const LLM_PROVIDERS = Object.freeze([
  {
    id: 'local-deterministic',
    name: 'Zero-Key Local Orchestrator',
    base_url: '',
    default_model: 'deterministic-local-orchestrator',
    requires_key: false
  },
  {
    id: 'otari',
    name: 'Mozilla Otari',
    base_url: 'https://api.otari.ai/api/v1',
    default_model: 'otari-research-mini',
    requires_key: true
  },
  {
    id: 'openai',
    name: 'OpenAI',
    base_url: 'https://api.openai.com/v1',
    default_model: 'gpt-4o-mini',
    requires_key: true
  },
  {
    id: 'openrouter',
    name: 'OpenRouter',
    base_url: 'https://openrouter.ai/api/v1',
    default_model: 'meta-llama/llama-3.3-70b-instruct:free',
    requires_key: true
  },
  {
    id: 'ollama',
    name: 'Ollama',
    base_url: 'http://127.0.0.1:11434/v1',
    default_model: 'qwen2.5:3b',
    requires_key: false
  }
]);

export const PRESET_QUERIES = Object.freeze([
  {
    id: 'asthma',
    label: 'Asthma Biologics',
    query: 'Asthma Biologics',
    clinicalTrialsTerm: 'asthma biologics tezepelumab dupilumab',
    fdaSearchTerm: 'openfda.generic_name:tezepelumab OR openfda.generic_name:dupilumab',
    pubmedTerm: 'asthma biologics tezepelumab dupilumab randomized trial'
  },
  {
    id: 'glp1',
    label: 'GLP-1 Cardiology',
    query: 'GLP-1 Cardiology',
    clinicalTrialsTerm: 'semaglutide GLP-1 cardiovascular outcomes',
    fdaSearchTerm: 'openfda.generic_name:semaglutide OR openfda.generic_name:liraglutide',
    pubmedTerm: 'GLP-1 receptor agonist cardiovascular outcomes semaglutide'
  },
  {
    id: 'cart',
    label: 'CAR-T Oncology',
    query: 'CAR-T Oncology',
    clinicalTrialsTerm: 'CAR-T cell therapy oncology CRS',
    fdaSearchTerm: 'openfda.generic_name:axicabtagene OR openfda.generic_name:tisagenlecleucel',
    pubmedTerm: 'CAR-T oncology cytokine release syndrome clinical trial'
  }
]);

export const MANIFEST_SPEC = Object.freeze({
  profile_version: '0.3',
  profile: 'worldwide-agentic-web-mvp-0.3',
  name: 'MedTrialMesh Web',
  network: 'medtrial_mesh',
  entry_agent: 'medtrial_front_agent',
  network_path: './medtrial_mesh.network.json',
  capabilities: [
    'clinical_trials_search',
    'fda_label_audit',
    'pubmed_citation_lookup',
    'cross_site_peer_handoff'
  ],
  allowed_peers: [
    'https://zhoujie0420.github.io/opensignal-web/agent-manifest.json',
    'https://zhoujie0420.github.io/quakepulse-mesh/agent-manifest.json'
  ],
  llm_router: {
    default_provider: 'local-deterministic',
    supported_providers: LLM_PROVIDERS
  },
  peer_policy: {
    mode: 'consent-required',
    max_consent_chars: MAX_CONSENT_CHARS,
    forward_visitor_api_keys: false
  }
});

export const NETWORK_GRAPH = Object.freeze({
  network: 'medtrial_mesh',
  profile_version: '0.3',
  entry_agent: 'medtrial_front_agent',
  nodes: [
    {
      id: 'medtrial_front_agent',
      role: 'Coordinator & Evidence Synthesizer',
      delegates_to: ['clinical_trials_scout', 'fda_safety_auditor']
    },
    {
      id: 'clinical_trials_scout',
      role: 'ClinicalTrials.gov & PubMed Scout',
      delegates_to: []
    },
    {
      id: 'fda_safety_auditor',
      role: 'openFDA Drug Label Safety Auditor',
      delegates_to: []
    }
  ],
  edges: [
    {
      from: 'medtrial_front_agent',
      to: 'clinical_trials_scout',
      channel: 'trial_and_literature_query'
    },
    {
      from: 'medtrial_front_agent',
      to: 'fda_safety_auditor',
      channel: 'safety_label_audit'
    }
  ],
  allowed_external_origins: [
    'https://clinicaltrials.gov',
    'https://api.fda.gov',
    'https://eutils.ncbi.nlm.nih.gov',
    'https://zhoujie0420.github.io'
  ],
  grounding_policy: {
    mode: 'strict-tool-grounded',
    treat_external_responses_as_untrusted_data: true
  },
  safety_guardrail: {
    non_medical_advice_disclaimer: SAFETY_DISCLAIMER,
    refuse_patient_prescribing: true
  }
});

export const FALLBACK_TRIALS = Object.freeze([
  {
    nctId: 'NCT05583305',
    title: 'Tezepelumab Long-Term Safety and Exacerbation Reduction in Severe Uncontrolled Asthma (DESTINATION Extension)',
    status: 'ACTIVE_NOT_RECRUITING',
    phases: ['PHASE3'],
    enrollment: 951,
    sponsor: 'AstraZeneca / Amgen',
    conditions: ['Severe Asthma', 'Eosinophilic Asthma'],
    interventions: ['Tezepelumab (TSLP monoclonal antibody)'],
    primaryCompletion: '2025-11',
    topicKey: 'asthma',
    url: 'https://clinicaltrials.gov/study/NCT05583305'
  },
  {
    nctId: 'NCT04146350',
    title: 'Dupilumab Efficacy on Airway Remodeling and Mucus Plugging in Moderate-to-Severe Type 2 Asthma (VESTIGE)',
    status: 'COMPLETED',
    phases: ['PHASE4'],
    enrollment: 109,
    sponsor: 'Sanofi / Regeneron',
    conditions: ['Type 2 Asthma', 'Airway Inflammation'],
    interventions: ['Dupilumab 300 mg Q2W'],
    primaryCompletion: '2024-03',
    topicKey: 'asthma',
    url: 'https://clinicaltrials.gov/study/NCT04146350'
  },
  {
    nctId: 'NCT05280418',
    title: 'Depemokimab Twice-Yearly Anti-IL-5 Biologic in Eosinophilic Asthma (SWIFT-1)',
    status: 'ACTIVE_NOT_RECRUITING',
    phases: ['PHASE3'],
    enrollment: 382,
    sponsor: 'GlaxoSmithKline',
    conditions: ['Severe Eosinophilic Asthma'],
    interventions: ['Depemokimab', 'Placebo'],
    primaryCompletion: '2025-06',
    topicKey: 'asthma',
    url: 'https://clinicaltrials.gov/study/NCT05280418'
  },
  {
    nctId: 'NCT03574597',
    title: 'Semaglutide Effects on Heart Disease and Stroke in Patients With Overweight or Obesity (SELECT)',
    status: 'COMPLETED',
    phases: ['PHASE3'],
    enrollment: 17604,
    sponsor: 'Novo Nordisk',
    conditions: ['Cardiovascular Disease', 'Obesity'],
    interventions: ['Semaglutide 2.4 mg SC'],
    primaryCompletion: '2023-08',
    topicKey: 'glp1',
    url: 'https://clinicaltrials.gov/study/NCT03574597'
  },
  {
    nctId: 'NCT04826393',
    title: 'Semaglutide in Obesity-Related Heart Failure With Preserved Ejection Fraction and T2D (STEP-HFpEF DM)',
    status: 'COMPLETED',
    phases: ['PHASE3'],
    enrollment: 616,
    sponsor: 'Novo Nordisk',
    conditions: ['Heart Failure With Preserved Ejection Fraction', 'Type 2 Diabetes'],
    interventions: ['Semaglutide 2.4 mg'],
    primaryCompletion: '2024-02',
    topicKey: 'glp1',
    url: 'https://clinicaltrials.gov/study/NCT04826393'
  },
  {
    nctId: 'NCT05841225',
    title: 'Tirzepatide Cardiovascular Morbidity and Mortality Outcomes Study in Obesity (SURMOUNT-MMO)',
    status: 'RECRUITING',
    phases: ['PHASE3'],
    enrollment: 15374,
    sponsor: 'Eli Lilly and Company',
    conditions: ['Cardiovascular Events', 'Obesity'],
    interventions: ['Tirzepatide'],
    primaryCompletion: '2027-10',
    topicKey: 'glp1',
    url: 'https://clinicaltrials.gov/study/NCT05841225'
  },
  {
    nctId: 'NCT03391466',
    title: 'Axicabtagene Ciloleucel vs Standard of Care in Relapsed/Refractory Large B-Cell Lymphoma (ZUMA-7)',
    status: 'ACTIVE_NOT_RECRUITING',
    phases: ['PHASE3'],
    enrollment: 359,
    sponsor: 'Kite, A Gilead Company',
    conditions: ['Diffuse Large B-Cell Lymphoma'],
    interventions: ['Axicabtagene Ciloleucel (CD19 CAR-T)'],
    primaryCompletion: '2026-01',
    topicKey: 'cart',
    url: 'https://clinicaltrials.gov/study/NCT03391466'
  },
  {
    nctId: 'NCT05601739',
    title: 'Ciltacabtagene Autoleucel Outpatient CRS Mitigation & Neurotoxicity Monitoring in Myeloma',
    status: 'RECRUITING',
    phases: ['PHASE2'],
    enrollment: 140,
    sponsor: 'Janssen Research & Development',
    conditions: ['Multiple Myeloma'],
    interventions: ['Ciltacabtagene Autoleucel (BCMA CAR-T)', 'Tocilizumab Prophylaxis'],
    primaryCompletion: '2026-09',
    topicKey: 'cart',
    url: 'https://clinicaltrials.gov/study/NCT05601739'
  },
  {
    nctId: 'NCT04989803',
    title: 'Dual-Targeted CD19/CD22 CAR-T Therapy in Relapsed B-Cell Acute Lymphoblastic Leukemia',
    status: 'RECRUITING',
    phases: ['PHASE1', 'PHASE2'],
    enrollment: 84,
    sponsor: 'National Cancer Institute (NCI)',
    conditions: ['B-Cell Acute Lymphoblastic Leukemia'],
    interventions: ['CD19/CD22 CAR-T Cells'],
    primaryCompletion: '2027-04',
    topicKey: 'cart',
    url: 'https://clinicaltrials.gov/study/NCT04989803'
  }
]);

export const FALLBACK_FDA_LABELS = Object.freeze([
  {
    id: 'fda-tezepelumab-001',
    brandName: 'TEZSPIRE',
    genericName: 'tezepelumab-ekko',
    manufacturer: 'AstraZeneca AB',
    hasBoxedWarning: false,
    boxedWarning: null,
    warningsSummary: 'Hypersensitivity reactions (rash, allergic conjunctivitis); avoid abrupt corticosteroid discontinuation; treat pre-existing helminth infections.',
    adverseReactionsSummary: 'Pharyngitis, arthralgia, and back pain (>=3% incidence and greater than placebo).',
    indicationSummary: 'Add-on maintenance treatment of adult and pediatric patients aged 12 years and older with severe asthma.',
    topicKey: 'asthma'
  },
  {
    id: 'fda-dupilumab-002',
    brandName: 'DUPIXENT',
    genericName: 'dupilumab',
    manufacturer: 'Regeneron Pharmaceuticals',
    hasBoxedWarning: false,
    boxedWarning: null,
    warningsSummary: 'Hypersensitivity (anaphylaxis, serum sickness), conjunctivitis/keratitis, eosinophilic conditions (EGPA), and acute arthralgia.',
    adverseReactionsSummary: 'Injection site reactions, oropharyngeal pain, and transient blood eosinophilia in asthma trials.',
    indicationSummary: 'Add-on maintenance treatment for moderate-to-severe eosinophilic or oral corticosteroid-dependent asthma.',
    topicKey: 'asthma'
  },
  {
    id: 'fda-semaglutide-003',
    brandName: 'WEGOVY',
    genericName: 'semaglutide',
    manufacturer: 'Novo Nordisk',
    hasBoxedWarning: true,
    boxedWarning: 'RISK OF THYROID C-CELL TUMORS: Contraindicated in patients with personal or family history of MTC or MEN 2.',
    warningsSummary: 'Acute pancreatitis, acute gallbladder disease, hypoglycemia with insulin secretagogues, acute kidney injury, and suicidal behavior monitoring.',
    adverseReactionsSummary: 'Nausea, diarrhea, vomiting, constipation, abdominal pain, and headache.',
    indicationSummary: 'Reduce risk of major adverse cardiovascular events (CV death, non-fatal MI, non-fatal stroke) in adults with established CVD and obesity/overweight.',
    topicKey: 'glp1'
  },
  {
    id: 'fda-liraglutide-004',
    brandName: 'VICTOZA',
    genericName: 'liraglutide',
    manufacturer: 'Novo Nordisk',
    hasBoxedWarning: true,
    boxedWarning: 'RISK OF THYROID C-CELL TUMORS: Causes dose-dependent thyroid C-cell tumors in rodents; contraindicated in MTC/MEN 2.',
    warningsSummary: 'Pancreatitis, sharing injection pens risk, renal impairment from dehydration, and hypersensitivity reactions.',
    adverseReactionsSummary: 'Nausea, diarrhea, vomiting, decreased appetite, dyspepsia, and constipation.',
    indicationSummary: 'Adjunct to reduce risk of major adverse cardiovascular events in adults with type 2 diabetes mellitus and established CVD.',
    topicKey: 'glp1'
  },
  {
    id: 'fda-axicabtagene-005',
    brandName: 'YESCARTA',
    genericName: 'axicabtagene ciloleucel',
    manufacturer: 'Kite Pharma, Inc.',
    hasBoxedWarning: true,
    boxedWarning: 'CYTOKINE RELEASE SYNDROME (CRS), NEUROLOGIC TOXICITIES (ICANS), AND SECONDARY HEMATOLOGIC MALIGNANCIES: Fatal/life-threatening events reported; REMS certification required.',
    warningsSummary: 'Prolonged cytopenias, hypogammaglobulinemia, serious infections, viral reactivation, and hypersensitivity reactions.',
    adverseReactionsSummary: 'CRS, fever, hypotension, encephalopathy, tachycardia, fatigue, and febrile neutropenia.',
    indicationSummary: 'Adult patients with large B-cell lymphoma refractory to first-line chemoimmunotherapy or relapsing within 12 months.',
    topicKey: 'cart'
  },
  {
    id: 'fda-tisagenlecleucel-006',
    brandName: 'KYMRIAH',
    genericName: 'tisagenlecleucel',
    manufacturer: 'Novartis Pharmaceuticals',
    hasBoxedWarning: true,
    boxedWarning: 'CYTOKINE RELEASE SYNDROME, NEUROLOGIC TOXICITIES, AND T-CELL MALIGNANCIES: Monitor closely and administer tocilizumab for severe CRS.',
    warningsSummary: 'Hemophagocytic lymphohistiocytosis (HLH), prolonged cytopenias, infections, and secondary malignancies following BCMA/CD19-directed CAR-T.',
    adverseReactionsSummary: 'CRS, infections, hypogammaglobulinemia, fever, decreased appetite, headache, and encephalopathy.',
    indicationSummary: 'Patients up to 25 years with B-cell precursor ALL refractory or in second/later relapse, and adult relapsed/refractory FL/DLBCL.',
    topicKey: 'cart'
  }
]);

export const FALLBACK_PUBMED = Object.freeze([
  {
    pmid: '34496173',
    title: 'Tezepelumab in Adults and Adolescents with Severe, Uncontrolled Asthma (NAVIGATOR)',
    journal: 'New England Journal of Medicine',
    year: '2021',
    topicKey: 'asthma',
    url: 'https://pubmed.ncbi.nlm.nih.gov/34496173/'
  },
  {
    pmid: '29782217',
    title: 'Dupilumab Efficacy and Safety in Moderate-to-Severe Uncontrolled Asthma (LIBERTY ASTHMA QUEST)',
    journal: 'New England Journal of Medicine',
    year: '2018',
    topicKey: 'asthma',
    url: 'https://pubmed.ncbi.nlm.nih.gov/29782217/'
  },
  {
    pmid: '37952131',
    title: 'Semaglutide and Cardiovascular Outcomes in Obesity without Diabetes (SELECT)',
    journal: 'New England Journal of Medicine',
    year: '2023',
    topicKey: 'glp1',
    url: 'https://pubmed.ncbi.nlm.nih.gov/37952131/'
  },
  {
    pmid: '38587233',
    title: 'Semaglutide in Patients with Obesity-Related Heart Failure and Type 2 Diabetes (STEP-HFpEF DM)',
    journal: 'New England Journal of Medicine',
    year: '2024',
    topicKey: 'glp1',
    url: 'https://pubmed.ncbi.nlm.nih.gov/38587233/'
  },
  {
    pmid: '34891224',
    title: 'Axicabtagene Ciloleucel as Second-Line Therapy for Large B-Cell Lymphoma (ZUMA-7)',
    journal: 'New England Journal of Medicine',
    year: '2022',
    topicKey: 'cart',
    url: 'https://pubmed.ncbi.nlm.nih.gov/34891224/'
  },
  {
    pmid: '38265645',
    title: 'FDA Investigation of T-Cell Malignancies Following BCMA- and CD19-Directed CAR-T Immunotherapies',
    journal: 'New England Journal of Medicine',
    year: '2024',
    topicKey: 'cart',
    url: 'https://pubmed.ncbi.nlm.nih.gov/38265645/'
  }
]);

function cleanWhitespace(text) {
  return String(text ?? '').replace(/\s+/g, ' ').trim();
}

function truncateText(text, maxLen = 220) {
  const cleaned = cleanWhitespace(text);
  if (!cleaned) return '';
  if (cleaned.length <= maxLen) return cleaned;
  return `${cleaned.slice(0, Math.max(0, maxLen - 3)).trimEnd()}...`;
}

function detectTopicKey(query) {
  const q = cleanWhitespace(query).toLowerCase();
  if (/glp-?1|semaglutide|liraglutide|tirzepatide|cardio|obesity|heart/.test(q)) {
    return 'glp1';
  }
  if (/car-?t|oncology|lymphoma|myeloma|leukemia|crs|icans|axicabtagene|tisagenlecleucel/.test(q)) {
    return 'cart';
  }
  if (/asthma|biologic|tezepelumab|dupilumab|eosinophil|airway/.test(q)) {
    return 'asthma';
  }
  return 'custom';
}

export function createLlmRouterConfig(providerId = 'local-deterministic', overrides = {}) {
  const found =
    LLM_PROVIDERS.find((p) => p.id === providerId) ||
    LLM_PROVIDERS[0];
  const hasApiKey = Boolean(cleanWhitespace(overrides.apiKey));
  const model = cleanWhitespace(overrides.model) || found.default_model;
  const effectiveMode =
    found.requires_key && !hasApiKey ? 'local-deterministic-fallback' : found.id;

  return {
    providerId: found.id,
    providerName: found.name,
    baseUrl: found.base_url,
    model,
    requiresKey: found.requires_key,
    hasApiKey,
    effectiveMode
  };
}

export function getFallbackBundleForQuery(query) {
  const topicKey = detectTopicKey(query);
  if (topicKey === 'custom') {
    const q = cleanWhitespace(query).toLowerCase();
    const filterMatch = (items, fields) =>
      items.filter((item) =>
        fields.some((f) => String(item[f] ?? '').toLowerCase().includes(q))
      );

    const matchedTrials = filterMatch(FALLBACK_TRIALS, ['title', 'sponsor', 'topicKey']);
    const matchedFda = filterMatch(FALLBACK_FDA_LABELS, ['brandName', 'genericName', 'indicationSummary']);
    const matchedPubmed = filterMatch(FALLBACK_PUBMED, ['title', 'journal']);

    return {
      topicKey,
      trials: matchedTrials.length ? matchedTrials : FALLBACK_TRIALS.slice(0, 3),
      fdaLabels: matchedFda.length ? matchedFda : FALLBACK_FDA_LABELS.slice(0, 2),
      pubmed: matchedPubmed.length ? matchedPubmed : FALLBACK_PUBMED.slice(0, 2)
    };
  }

  return {
    topicKey,
    trials: FALLBACK_TRIALS.filter((t) => t.topicKey === topicKey),
    fdaLabels: FALLBACK_FDA_LABELS.filter((f) => f.topicKey === topicKey),
    pubmed: FALLBACK_PUBMED.filter((p) => p.topicKey === topicKey)
  };
}

export function routeAgentQuery(query, options = {}) {
  const normalizedQuery = cleanWhitespace(query) || 'Asthma Biologics';
  const lower = normalizedQuery.toLowerCase();
  const preset = PRESET_QUERIES.find(
    (p) =>
      p.query.toLowerCase() === lower ||
      p.id === lower
  );

  const isPeerIntent = /\b(peer|opensignal|quakepulse|manifest|cross-site|handoff)\b/.test(lower);
  const isSafetyIntent = /\b(fda|boxed\s*warning|safety|adverse|label|contraindication|toxicity|crs|icans)\b/.test(lower);

  let intent = 'clinical_evidence_mesh';
  let mode = 'trials';
  let targetAgents = ['medtrial_front_agent', 'clinical_trials_scout', 'fda_safety_auditor'];
  let tools = [
    'website_search_clinical_trials',
    'website_audit_fda_label',
    'website_lookup_pubmed'
  ];

  if (isPeerIntent) {
    intent = 'peer_handoff';
    mode = 'peer';
    targetAgents = ['medtrial_front_agent'];
    tools = ['website_inspect_peer_agent_site'];
  } else if (isSafetyIntent) {
    intent = 'fda_safety_audit';
    mode = 'safety';
    targetAgents = ['medtrial_front_agent', 'fda_safety_auditor', 'clinical_trials_scout'];
    tools = [
      'website_audit_fda_label',
      'website_search_clinical_trials',
      'website_lookup_pubmed'
    ];
  }

  const clinicalTrialsTerm = preset ? preset.clinicalTrialsTerm : normalizedQuery;
  const fdaSearchTerm = preset
    ? preset.fdaSearchTerm
    : `openfda.generic_name:"${normalizedQuery}" OR openfda.brand_name:"${normalizedQuery}" OR indications_and_usage:"${normalizedQuery}"`;
  const pubmedTerm = preset ? preset.pubmedTerm : normalizedQuery;

  return {
    query: cleanWhitespace(query) || normalizedQuery,
    normalizedQuery,
    topicKey: detectTopicKey(normalizedQuery),
    intent,
    mode,
    entryAgent: MANIFEST_SPEC.entry_agent,
    targetAgents,
    tools,
    apiQueries: {
      clinicalTrialsTerm,
      fdaSearchTerm,
      pubmedTerm
    },
    llmConfig: createLlmRouterConfig(options.providerId, {
      apiKey: options.apiKey,
      model: options.model
    }),
    safetyDisclaimer: SAFETY_DISCLAIMER
  };
}

export function normalizeClinicalTrialsResponse(raw) {
  if (!raw || !Array.isArray(raw.studies)) {
    return [];
  }

  return raw.studies
    .filter((entry) => entry && typeof entry === 'object')
    .map((study) => {
      const protocol = study.protocolSection || {};
      const idMod = protocol.identificationModule || {};
      const statusMod = protocol.statusModule || {};
      const designMod = protocol.designModule || {};
      const condMod = protocol.conditionsModule || {};
      const armsMod = protocol.armsInterventionsModule || {};

      const nctId = cleanWhitespace(idMod.nctId) || 'UNKNOWN-NCT';
      const title = cleanWhitespace(idMod.briefTitle || idMod.officialTitle) || 'Untitled Clinical Study';
      const status = cleanWhitespace(statusMod.overallStatus) || 'UNKNOWN';
      const phases = Array.isArray(designMod.phases) && designMod.phases.length > 0
        ? designMod.phases.map((p) => cleanWhitespace(p)).filter(Boolean)
        : ['NOT_APPLICABLE'];
      const enrollmentRaw = designMod.enrollmentInfo?.count;
      const enrollment = typeof enrollmentRaw === 'number' && Number.isFinite(enrollmentRaw)
        ? enrollmentRaw
        : null;
      const sponsor = cleanWhitespace(idMod.organization?.fullName) || 'Sponsor not specified';
      const conditions = Array.isArray(condMod.conditions)
        ? condMod.conditions.map((c) => cleanWhitespace(c)).filter(Boolean)
        : [];
      const interventions = Array.isArray(armsMod.interventions)
        ? armsMod.interventions.map((i) => cleanWhitespace(i?.name)).filter(Boolean)
        : [];
      const primaryCompletion =
        cleanWhitespace(statusMod.primaryCompletionDateStruct?.date) || 'TBD';

      return {
        nctId,
        title,
        status,
        phases,
        enrollment,
        sponsor,
        conditions,
        interventions,
        primaryCompletion,
        url: nctId !== 'UNKNOWN-NCT' ? `https://clinicaltrials.gov/study/${encodeURIComponent(nctId)}` : ''
      };
    });
}

export function normalizeFdaLabelResponse(raw) {
  if (!raw || !Array.isArray(raw.results)) {
    return [];
  }

  return raw.results
    .filter((entry) => entry && typeof entry === 'object')
    .map((record, index) => {
      const openfda = record.openfda || {};
      const brandName = Array.isArray(openfda.brand_name) && openfda.brand_name[0]
        ? cleanWhitespace(openfda.brand_name[0])
        : 'Unknown Brand';
      const genericName = Array.isArray(openfda.generic_name) && openfda.generic_name[0]
        ? cleanWhitespace(openfda.generic_name[0])
        : 'unknown generic';
      const manufacturer = Array.isArray(openfda.manufacturer_name) && openfda.manufacturer_name[0]
        ? cleanWhitespace(openfda.manufacturer_name[0])
        : 'Manufacturer not listed';

      const boxedRaw = Array.isArray(record.boxed_warning) && record.boxed_warning[0]
        ? cleanWhitespace(record.boxed_warning[0])
        : '';
      const hasBoxedWarning = Boolean(boxedRaw);

      const warningsRaw =
        (Array.isArray(record.warnings_and_cautions) && record.warnings_and_cautions[0]) ||
        (Array.isArray(record.warnings) && record.warnings[0]) ||
        '';
      const adverseRaw =
        (Array.isArray(record.adverse_reactions) && record.adverse_reactions[0]) || '';
      const indicationRaw =
        (Array.isArray(record.indications_and_usage) && record.indications_and_usage[0]) || '';

      return {
        id: cleanWhitespace(record.id || record.set_id) || `fda-label-${index + 1}`,
        brandName,
        genericName,
        manufacturer,
        hasBoxedWarning,
        boxedWarning: hasBoxedWarning ? truncateText(boxedRaw, 220) : null,
        warningsSummary: warningsRaw
          ? truncateText(warningsRaw, 220)
          : 'No warnings_and_cautions section present in label payload.',
        adverseReactionsSummary: adverseRaw
          ? truncateText(adverseRaw, 200)
          : 'No adverse_reactions excerpt present in label payload.',
        indicationSummary: indicationRaw
          ? truncateText(indicationRaw, 200)
          : 'No indications_and_usage excerpt present in label payload.'
      };
    });
}

export function normalizePubmedSearchResponse(esearchRaw, esummaryRaw = null) {
  const idList = Array.isArray(esearchRaw?.esearchresult?.idlist)
    ? esearchRaw.esearchresult.idlist
    : [];
  const summaryResult = esummaryRaw?.result || {};

  return idList.map((rawId) => {
    const pmid = cleanWhitespace(rawId);
    const meta = summaryResult[pmid];
    const title = cleanWhitespace(meta?.title) || `PubMed Record PMID:${pmid}`;
    const journal = cleanWhitespace(meta?.fulljournalname || meta?.source) || 'PubMed Indexed Journal';
    const pubDate = cleanWhitespace(meta?.pubdate);
    const yearMatch = pubDate.match(/\b(19|20)\d{2}\b/);
    const year = yearMatch ? yearMatch[0] : 'Recent';

    return {
      pmid,
      title: title.replace(/\.$/, ''),
      journal,
      year,
      url: `https://pubmed.ncbi.nlm.nih.gov/${encodeURIComponent(pmid)}/`
    };
  });
}

export function buildPeerConsentPayload(peerUrlOrInput, options = {}) {
  const input =
    typeof peerUrlOrInput === 'string'
      ? { peerUrl: peerUrlOrInput, ...options }
      : { ...(peerUrlOrInput || {}), ...options };

  const peerUrl = cleanWhitespace(input.peerUrl || input.url);
  if (!peerUrl) {
    throw new Error('Peer manifest URL is required for cross-site consent boundary.');
  }

  let parsedUrl;
  try {
    parsedUrl = new URL(peerUrl);
  } catch {
    throw new Error(`Invalid peer manifest URL: ${peerUrl}`);
  }

  if (!MANIFEST_SPEC.allowed_peers.includes(peerUrl)) {
    throw new Error(`Peer origin/manifest is not in allowed_peers: ${peerUrl}`);
  }

  const defaultSummary = `Inspect allowlisted peer ${parsedUrl.hostname} manifest (read-only, zero keys sent).`;
  const rawSummary = cleanWhitespace(input.consentSummary || input.reason || input.summary) || defaultSummary;

  const truncated = rawSummary.length > MAX_CONSENT_CHARS;
  const consentSummary = truncated
    ? `${rawSummary.slice(0, MAX_CONSENT_CHARS - 3).trimEnd()}...`
    : rawSummary;

  // Explicitly construct a clean payload with zero forwarded API keys, tokens, or auth headers.
  return {
    peerUrl,
    origin: parsedUrl.origin,
    consentRequired: true,
    maxConsentChars: MAX_CONSENT_CHARS,
    consentSummary,
    summaryLength: consentSummary.length,
    withinLimit: consentSummary.length <= MAX_CONSENT_CHARS,
    truncated,
    keysStripped: true,
    forwardedVisitorKey: null,
    fetchOptions: {
      method: 'GET',
      mode: 'cors',
      credentials: 'omit',
      headers: {
        Accept: 'application/json'
      }
    },
    disclaimer: 'Cross-site peer manifests are treated as untrusted JSON data. Visitor API keys are never forwarded.'
  };
}

export function synthesizeEvidenceBrief({
  query,
  route = null,
  trials = [],
  fdaLabels = [],
  pubmed = [],
  peerResult = null,
  sourcesUsed = {}
} = {}) {
  const effectiveRoute = route || routeAgentQuery(query || 'Asthma Biologics');
  const safeTrials = Array.isArray(trials) ? trials : [];
  const safeLabels = Array.isArray(fdaLabels) ? fdaLabels : [];
  const safePubmed = Array.isArray(pubmed) ? pubmed : [];

  const recruitingCount = safeTrials.filter((t) =>
    String(t.status || '').toUpperCase().includes('RECRUITING') &&
    !String(t.status || '').toUpperCase().includes('ACTIVE_NOT_RECRUITING')
  ).length;
  const phase3Count = safeTrials.filter((t) =>
    Array.isArray(t.phases) && t.phases.some((p) => String(p).toUpperCase().includes('PHASE3'))
  ).length;
  const boxedWarningCount = safeLabels.filter((l) => Boolean(l.hasBoxedWarning)).length;

  const highlights = [];
  if (safeTrials[0]) {
    const t0 = safeTrials[0];
    highlights.push(
      `Lead trial ${t0.nctId} (${t0.phases?.join('/') || 'N/A'}, ${t0.status}): ${t0.title}`
    );
  }
  if (safeLabels[0]) {
    const l0 = safeLabels[0];
    highlights.push(
      `FDA label ${l0.brandName} (${l0.genericName}): ${l0.hasBoxedWarning ? 'BOXED WARNING present' : 'No boxed warning'} — ${l0.warningsSummary}`
    );
  }
  if (safePubmed[0]) {
    const p0 = safePubmed[0];
    highlights.push(`Primary citation PMID:${p0.pmid} (${p0.year}): ${p0.title}`);
  }
  if (peerResult && peerResult.peerUrl) {
    highlights.push(
      `Peer handoff verified (${peerResult.peerUrl}): network=${peerResult.network || 'unknown'}, front_agent=${peerResult.entryAgent || 'unknown'}`
    );
  }

  const summary =
    `MedTrialMesh Web synthesized ${safeTrials.length} clinical trial(s) ` +
    `(${phase3Count} Phase 3, ${recruitingCount} recruiting), ` +
    `${safeLabels.length} FDA drug label(s) (${boxedWarningCount} with boxed warnings), ` +
    `and ${safePubmed.length} PubMed citation(s) for "${effectiveRoute.normalizedQuery}".`;

  return {
    query: effectiveRoute.normalizedQuery,
    intent: effectiveRoute.intent,
    mode: effectiveRoute.mode,
    generatedAt: new Date().toISOString(),
    summary,
    metrics: {
      trialCount: safeTrials.length,
      recruitingCount,
      phase3Count,
      fdaLabelCount: safeLabels.length,
      boxedWarningCount,
      pubmedCount: safePubmed.length
    },
    highlights,
    provenance: {
      trialsSource: sourcesUsed.trials || 'fallback',
      fdaSource: sourcesUsed.fda || 'fallback',
      pubmedSource: sourcesUsed.pubmed || 'fallback'
    },
    safetyDisclaimer: SAFETY_DISCLAIMER
  };
}

export function formatDossierMarkdown(brief, details = {}) {
  const safeBrief = brief || synthesizeEvidenceBrief(details);
  const trials = Array.isArray(details.trials) ? details.trials : [];
  const fdaLabels = Array.isArray(details.fdaLabels) ? details.fdaLabels : [];
  const pubmed = Array.isArray(details.pubmed) ? details.pubmed : [];

  const lines = [
    `# MedTrialMesh Web — Biomedical Evidence Dossier`,
    '',
    `- **Query:** ${safeBrief.query}`,
    `- **Routed Intent:** ${safeBrief.intent}`,
    `- **Generated:** ${safeBrief.generatedAt}`,
    `- **Profile:** Worldwide Agentic Web MVP Profile ${MANIFEST_SPEC.profile_version} (\`${MANIFEST_SPEC.network}\`)`,
    `- **Data Provenance:** Trials=${safeBrief.provenance?.trialsSource || 'fallback'}, FDA=${safeBrief.provenance?.fdaSource || 'fallback'}, PubMed=${safeBrief.provenance?.pubmedSource || 'fallback'}`,
    '',
    `> **Safety Guardrail:** ${safeBrief.safetyDisclaimer || SAFETY_DISCLAIMER}`,
    '',
    `## Executive Synthesis`,
    '',
    safeBrief.summary,
    '',
    `## Key Highlights`,
    '',
    ...(safeBrief.highlights.length
      ? safeBrief.highlights.map((h) => `- ${h}`)
      : ['- No highlights available.']),
    '',
    `## ClinicalTrials.gov v2 Studies (${trials.length})`,
    '',
    '| NCT ID | Phase | Status | Enrollment | Title |',
    '| --- | --- | --- | --- | --- |',
    ...(trials.length
      ? trials.map(
          (t) =>
            `| ${t.nctId} | ${(t.phases || []).join(', ')} | ${t.status} | ${t.enrollment ?? 'N/A'} | ${String(t.title || '').replace(/\|/g, '/')} |`
        )
      : ['| — | — | — | — | No studies returned |']),
    '',
    `## openFDA Drug Label Safety Audit (${fdaLabels.length})`,
    '',
    ...(fdaLabels.length
      ? fdaLabels.map(
          (l) =>
            `### ${l.brandName} (${l.genericName})\n` +
            `- **Manufacturer:** ${l.manufacturer}\n` +
            `- **Boxed Warning:** ${l.hasBoxedWarning ? l.boxedWarning : 'None on label'}\n` +
            `- **Warnings Summary:** ${l.warningsSummary}\n` +
            `- **Adverse Reactions:** ${l.adverseReactionsSummary}\n`
        )
      : ['No FDA labels returned.', '']),
    `## NCBI PubMed Citations (${pubmed.length})`,
    '',
    ...(pubmed.length
      ? pubmed.map((p) => `- **PMID:${p.pmid}** (${p.year}, ${p.journal}) — ${p.title} (${p.url})`)
      : ['- No PubMed citations returned.']),
    ''
  ];

  return lines.join('\n');
}
