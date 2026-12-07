import {
  MANIFEST_SPEC,
  MAX_CONSENT_CHARS,
  SAFETY_DISCLAIMER,
  buildPeerConsentPayload,
  formatDossierMarkdown,
  getFallbackBundleForQuery,
  normalizeClinicalTrialsResponse,
  normalizeFdaLabelResponse,
  normalizePubmedSearchResponse,
  routeAgentQuery,
  synthesizeEvidenceBrief
} from './agent-runtime.mjs';

const state = {
  mode: 'overview',
  query: 'Asthma Biologics',
  providerId: 'local-deterministic',
  apiKey: '',
  route: null,
  trials: [],
  fdaLabels: [],
  pubmed: [],
  brief: null,
  sourcesUsed: { trials: 'fallback', fda: 'fallback', pubmed: 'fallback' },
  latencies: { trialsMs: 0, fdaMs: 0, pubmedMs: 0, peerMs: 0 },
  peerResult: null,
  activeSpecTab: 'manifest',
  specsCache: {},
  pulseLevel: 1.0,
  activePacketBurstUntil: 0
};

const el = {
  queryForm: document.getElementById('query-form'),
  queryInput: document.getElementById('query-input'),
  chips: Array.from(document.querySelectorAll('.chip')),
  providerSelect: document.getElementById('llm-provider-select'),
  apiKeyInput: document.getElementById('llm-api-key'),
  routerStatusPill: document.getElementById('router-status-pill'),
  modeTabs: Array.from(document.querySelectorAll('.mode-tab')),
  viewPanels: Array.from(document.querySelectorAll('.view-panel')),
  safetyText: document.getElementById('safety-disclaimer-text'),
  metricRouteIntent: document.getElementById('metric-route-intent'),
  metricTrialsMs: document.getElementById('metric-trials-ms'),
  metricFdaMs: document.getElementById('metric-fda-ms'),
  metricPubmedMs: document.getElementById('metric-pubmed-ms'),
  kpiTrials: document.getElementById('kpi-trials'),
  kpiPhase3: document.getElementById('kpi-phase3'),
  kpiBoxed: document.getElementById('kpi-boxed'),
  kpiPubmed: document.getElementById('kpi-pubmed'),
  briefProvenance: document.getElementById('brief-provenance'),
  briefSummaryBox: document.getElementById('brief-summary-box'),
  briefHighlights: document.getElementById('brief-highlights'),
  badgeTrialsSrc: document.getElementById('badge-trials-src'),
  badgeFdaSrc: document.getElementById('badge-fda-src'),
  overviewTrialsPreview: document.getElementById('overview-trials-preview'),
  overviewFdaPreview: document.getElementById('overview-fda-preview'),
  trialsSourceTag: document.getElementById('trials-source-tag'),
  pubmedSourceTag: document.getElementById('pubmed-source-tag'),
  fdaSourceTag: document.getElementById('fda-source-tag'),
  trialsContainer: document.getElementById('trials-table-container'),
  pubmedContainer: document.getElementById('pubmed-list-container'),
  fdaContainer: document.getElementById('fda-cards-container'),
  specTabs: Array.from(document.querySelectorAll('.ins-tab')),
  specViewer: document.getElementById('spec-json-viewer'),
  peerResultBox: document.getElementById('peer-result-box'),
  btnPeerModal: document.getElementById('btn-peer-modal'),
  btnInspectOpenSignalInline: document.getElementById('btn-inspect-opensignal-inline'),
  btnInspectQuakePulseInline: document.getElementById('btn-inspect-quakepulse-inline'),
  btnDownloadDossier: document.getElementById('btn-download-dossier'),
  modal: document.getElementById('peer-consent-modal'),
  btnCloseModal: document.getElementById('btn-close-modal'),
  btnCancelModal: document.getElementById('btn-cancel-modal'),
  btnApprovePeer: document.getElementById('btn-approve-peer'),
  peerSelect: document.getElementById('peer-select'),
  consentInput: document.getElementById('consent-summary-input'),
  consentCounter: document.getElementById('consent-char-counter'),
  modalPayloadPreview: document.getElementById('modal-payload-preview'),
  canvas: document.getElementById('mesh-canvas')
};

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

async function fetchJsonWithTimeout(url, options = {}, timeoutMs = 4500) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const started = performance.now();
  try {
    const res = await fetch(url, { ...options, signal: controller.signal });
    const elapsed = Math.max(1, Math.round(performance.now() - started));
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const data = await res.json();
    return { ok: true, data, elapsed };
  } catch (error) {
    const elapsed = Math.max(1, Math.round(performance.now() - started));
    return { ok: false, error: error?.message || 'Fetch error', elapsed };
  } finally {
    clearTimeout(timer);
  }
}

async function runMeshQuery(queryText) {
  state.query = queryText;
  state.activePacketBurstUntil = performance.now() + 2600;
  state.route = routeAgentQuery(queryText, {
    providerId: state.providerId,
    apiKey: state.apiKey
  });

  const fallback = getFallbackBundleForQuery(queryText);
  const { clinicalTrialsTerm, fdaSearchTerm, pubmedTerm } = state.route.apiQueries;

  const ctUrl = `https://clinicaltrials.gov/api/v2/studies?query.term=${encodeURIComponent(clinicalTrialsTerm)}&pageSize=6`;
  const fdaUrl = `https://api.fda.gov/drug/label.json?search=${encodeURIComponent(fdaSearchTerm)}&limit=3`;
  const pubmedSearchUrl = `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi?db=pubmed&retmode=json&retmax=5&term=${encodeURIComponent(pubmedTerm)}`;

  const [ctRes, fdaRes, pmSearchRes] = await Promise.all([
    fetchJsonWithTimeout(ctUrl),
    fetchJsonWithTimeout(fdaUrl),
    fetchJsonWithTimeout(pubmedSearchUrl)
  ]);

  let trials = fallback.trials;
  let trialsSrc = 'fallback';
  if (ctRes.ok) {
    const normalized = normalizeClinicalTrialsResponse(ctRes.data);
    if (normalized.length > 0) {
      trials = normalized;
      trialsSrc = 'live';
    }
  }

  let fdaLabels = fallback.fdaLabels;
  let fdaSrc = 'fallback';
  if (fdaRes.ok) {
    const normalized = normalizeFdaLabelResponse(fdaRes.data);
    if (normalized.length > 0) {
      fdaLabels = normalized;
      fdaSrc = 'live';
    }
  }

  let pubmed = fallback.pubmed;
  let pubmedSrc = 'fallback';
  let pubmedElapsed = pmSearchRes.elapsed;
  if (pmSearchRes.ok) {
    const ids = pmSearchRes.data?.esearchresult?.idlist || [];
    if (ids.length > 0) {
      const summaryUrl = `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esummary.fcgi?db=pubmed&retmode=json&id=${encodeURIComponent(ids.join(','))}`;
      const pmSummaryRes = await fetchJsonWithTimeout(summaryUrl);
      pubmedElapsed += pmSummaryRes.elapsed;
      const normalizedPm = normalizePubmedSearchResponse(
        pmSearchRes.data,
        pmSummaryRes.ok ? pmSummaryRes.data : null
      );
      if (normalizedPm.length > 0) {
        pubmed = normalizedPm;
        pubmedSrc = 'live';
      }
    }
  }

  state.trials = trials;
  state.fdaLabels = fdaLabels;
  state.pubmed = pubmed;
  state.sourcesUsed = { trials: trialsSrc, fda: fdaSrc, pubmed: pubmedSrc };
  state.latencies.trialsMs = ctRes.elapsed;
  state.latencies.fdaMs = fdaRes.elapsed;
  state.latencies.pubmedMs = pubmedElapsed;

  state.brief = synthesizeEvidenceBrief({
    query: queryText,
    route: state.route,
    trials,
    fdaLabels,
    pubmed,
    peerResult: state.peerResult,
    sourcesUsed: state.sourcesUsed
  });

  renderAll();
}

function renderAll() {
  if (!state.brief || !state.route) return;

  el.safetyText.textContent = SAFETY_DISCLAIMER;
  el.metricRouteIntent.textContent = state.route.intent;
  el.metricTrialsMs.textContent = `${state.latencies.trialsMs} ms`;
  el.metricFdaMs.textContent = `${state.latencies.fdaMs} ms`;
  el.metricPubmedMs.textContent = `${state.latencies.pubmedMs} ms`;

  const m = state.brief.metrics;
  el.kpiTrials.textContent = String(m.trialCount);
  el.kpiPhase3.textContent = String(m.phase3Count);
  el.kpiBoxed.textContent = String(m.boxedWarningCount);
  el.kpiPubmed.textContent = String(m.pubmedCount);

  el.briefProvenance.textContent =
    `Provenance · ClinicalTrials.gov: ${state.sourcesUsed.trials.toUpperCase()} · ` +
    `openFDA: ${state.sourcesUsed.fda.toUpperCase()} · PubMed: ${state.sourcesUsed.pubmed.toUpperCase()} · ` +
    `Router: ${state.route.llmConfig.providerName}`;

  el.briefSummaryBox.textContent = state.brief.summary;
  el.briefHighlights.innerHTML = state.brief.highlights
    .map((h) => `<li>${escapeHtml(h)}</li>`)
    .join('');

  el.badgeTrialsSrc.textContent = state.sourcesUsed.trials.toUpperCase();
  el.badgeFdaSrc.textContent = state.sourcesUsed.fda.toUpperCase();
  el.trialsSourceTag.textContent = `CT.GOV: ${state.sourcesUsed.trials.toUpperCase()}`;
  el.pubmedSourceTag.textContent = `PUBMED: ${state.sourcesUsed.pubmed.toUpperCase()}`;
  el.fdaSourceTag.textContent = `OPENFDA: ${state.sourcesUsed.fda.toUpperCase()}`;

  el.overviewTrialsPreview.innerHTML = state.trials.slice(0, 3).map((t) => `
    <div class="compact-item">
      <div class="compact-item-top">
        <span>${escapeHtml(t.nctId)}</span>
        <span>${escapeHtml((t.phases || []).join('/'))} · ${escapeHtml(t.status)}</span>
      </div>
      <div>${escapeHtml(t.title)}</div>
    </div>
  `).join('');

  el.overviewFdaPreview.innerHTML = state.fdaLabels.slice(0, 3).map((f) => `
    <div class="compact-item">
      <div class="compact-item-top">
        <span>${escapeHtml(f.brandName)} (${escapeHtml(f.genericName)})</span>
        <span>${f.hasBoxedWarning ? 'BOXED WARNING' : 'NO BOXED WARN'}</span>
      </div>
      <div>${escapeHtml(f.warningsSummary)}</div>
    </div>
  `).join('');

  el.trialsContainer.innerHTML = state.trials.map((t) => `
    <article class="study-card">
      <div class="study-card-head">
        <a class="nct-link" href="${escapeHtml(t.url || '#')}" target="_blank" rel="noopener noreferrer">
          ${escapeHtml(t.nctId)}
        </a>
        <span class="badge badge-teal">${escapeHtml((t.phases || []).join(', '))}</span>
        <span class="badge badge-slate">${escapeHtml(t.status)}</span>
      </div>
      <h3 class="study-title">${escapeHtml(t.title)}</h3>
      <div class="study-meta">
        <strong>Sponsor:</strong> ${escapeHtml(t.sponsor)} ·
        <strong>Enrollment:</strong> ${escapeHtml(t.enrollment ?? 'N/A')} ·
        <strong>Primary Completion:</strong> ${escapeHtml(t.primaryCompletion)}
      </div>
      <div class="study-meta">
        <strong>Interventions:</strong> ${escapeHtml((t.interventions || []).join(', ') || 'Not specified')}
      </div>
    </article>
  `).join('');

  el.pubmedContainer.innerHTML = state.pubmed.map((p) => `
    <article class="pubmed-card">
      <div class="study-card-head">
        <a class="pubmed-link" href="${escapeHtml(p.url)}" target="_blank" rel="noopener noreferrer">
          PMID:${escapeHtml(p.pmid)}
        </a>
        <span class="badge badge-slate">${escapeHtml(p.year)}</span>
      </div>
      <h3 class="pubmed-title">${escapeHtml(p.title)}</h3>
      <div class="study-meta">${escapeHtml(p.journal)}</div>
    </article>
  `).join('');

  el.fdaContainer.innerHTML = state.fdaLabels.map((f) => `
    <article class="fda-card">
      <div class="fda-card-head">
        <div>
          <h3 class="study-title">${escapeHtml(f.brandName)}</h3>
          <div class="study-meta">${escapeHtml(f.genericName)} · ${escapeHtml(f.manufacturer)}</div>
        </div>
        <span class="badge ${f.hasBoxedWarning ? 'badge-rose' : 'badge-teal'}">
          ${f.hasBoxedWarning ? 'BOXED WARNING' : 'STANDARD LABEL'}
        </span>
      </div>
      ${
        f.hasBoxedWarning
          ? `<div class="boxed-warning-box"><strong>Boxed Warning:</strong> ${escapeHtml(f.boxedWarning)}</div>`
          : ''
      }
      <div class="fda-section"><strong>Warnings &amp; Cautions:</strong> ${escapeHtml(f.warningsSummary)}</div>
      <div class="fda-section"><strong>Adverse Reactions:</strong> ${escapeHtml(f.adverseReactionsSummary)}</div>
      <div class="fda-section"><strong>Indications:</strong> ${escapeHtml(f.indicationSummary)}</div>
    </article>
  `).join('');

  updateRouterStatusPill();
}

function updateRouterStatusPill() {
  const cfg = state.route?.llmConfig;
  if (!cfg) return;
  if (cfg.effectiveMode === 'local-deterministic') {
    el.routerStatusPill.textContent = 'LOCAL ZERO-KEY';
  } else if (cfg.effectiveMode === 'local-deterministic-fallback') {
    el.routerStatusPill.textContent = `${cfg.providerName.toUpperCase()} (NO KEY → LOCAL)`;
  } else {
    el.routerStatusPill.textContent = `${cfg.providerName.toUpperCase()} READY`;
  }
}

function setMode(mode) {
  const validModes = ['overview', 'trials', 'safety', 'peer'];
  const normalized = validModes.includes(mode) ? mode : 'overview';
  state.mode = normalized;

  el.modeTabs.forEach((tab) => {
    tab.classList.toggle('active', tab.dataset.mode === normalized);
  });
  el.viewPanels.forEach((panel) => {
    panel.classList.toggle('active', panel.dataset.panel === normalized);
  });

  if (normalized === 'peer') {
    loadSpecTab(state.activeSpecTab);
  } else {
    closePeerModal();
  }

  return { mode: state.mode, query: state.query };
}

async function loadSpecTab(tabKey) {
  state.activeSpecTab = tabKey;
  el.specTabs.forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.spec === tabKey);
  });

  const paths = {
    manifest: './agent-manifest.json',
    network: './medtrial_mesh.network.json',
    wellknown: './.well-known/nsdeploy-agent.json'
  };

  if (!state.specsCache[tabKey]) {
    const res = await fetchJsonWithTimeout(paths[tabKey], {}, 2500);
    state.specsCache[tabKey] = res.ok
      ? JSON.stringify(res.data, null, 2)
      : JSON.stringify(MANIFEST_SPEC, null, 2);
  }

  el.specViewer.textContent = state.specsCache[tabKey];
}

function updateModalPreview() {
  const peerUrl = el.peerSelect.value;
  const rawSummary = el.consentInput.value;
  const count = rawSummary.trim().length;
  el.consentCounter.textContent = `${count} / ${MAX_CONSENT_CHARS}`;
  el.consentCounter.style.color = count > MAX_CONSENT_CHARS ? '#fb7185' : '#38bdf8';

  try {
    const payload = buildPeerConsentPayload(peerUrl, {
      reason: rawSummary,
      apiKey: state.apiKey
    });
    el.modalPayloadPreview.textContent = JSON.stringify(payload, null, 2);
  } catch (err) {
    el.modalPayloadPreview.textContent = `Boundary validation error: ${err.message}`;
  }
}

function openPeerModal(defaultPeerUrl) {
  if (defaultPeerUrl && MANIFEST_SPEC.allowed_peers.includes(defaultPeerUrl)) {
    el.peerSelect.value = defaultPeerUrl;
  }
  updateModalPreview();
  el.modal.classList.remove('hidden');
}

function closePeerModal() {
  el.modal.classList.add('hidden');
}

async function executePeerInspection() {
  const peerUrl = el.peerSelect.value;
  const payload = buildPeerConsentPayload(peerUrl, {
    reason: el.consentInput.value,
    apiKey: state.apiKey
  });

  el.peerResultBox.innerHTML = `<span class="meta-label">Inspecting ${escapeHtml(payload.peerUrl)} (credentials omitted)...</span>`;
  closePeerModal();
  setMode('peer');
  state.activePacketBurstUntil = performance.now() + 2600;

  const res = await fetchJsonWithTimeout(payload.peerUrl, payload.fetchOptions, 4500);
  state.latencies.peerMs = res.elapsed;

  if (res.ok && res.data && typeof res.data === 'object') {
    const net = Array.isArray(res.data.networks) && res.data.networks[0] ? res.data.networks[0] : {};
    state.peerResult = {
      status: 'LIVE_VERIFIED',
      peerUrl: payload.peerUrl,
      network: res.data.network || net.name || 'peer_network',
      entryAgent: res.data.entry_agent || net.front_man || 'front_agent',
      consentLength: payload.summaryLength,
      keysStripped: payload.keysStripped,
      elapsedMs: res.elapsed
    };
    el.peerResultBox.innerHTML = `
      <div><strong>Peer Status:</strong> LIVE VERIFIED (${res.elapsed} ms)</div>
      <div><strong>Peer URL:</strong> <code>${escapeHtml(payload.peerUrl)}</code></div>
      <div><strong>Network / Entry:</strong> <code>${escapeHtml(state.peerResult.network)}</code> / <code>${escapeHtml(state.peerResult.entryAgent)}</code></div>
      <div><strong>Consent Boundary:</strong> ${payload.summaryLength}/${MAX_CONSENT_CHARS} chars · <strong>Keys Stripped:</strong> true</div>
      <div class="field-hint">${escapeHtml(payload.consentSummary)}</div>
    `;
  } else {
    state.peerResult = {
      status: 'OFFLINE_OR_CORS_GUARDED',
      peerUrl: payload.peerUrl,
      network: 'peer_manifest_unavailable_offline',
      entryAgent: 'consent_boundary_verified',
      consentLength: payload.summaryLength,
      keysStripped: payload.keysStripped,
      elapsedMs: res.elapsed
    };
    el.peerResultBox.innerHTML = `
      <div><strong>Peer Status:</strong> BOUNDARY VERIFIED (Remote fetch offline/CORS: ${escapeHtml(res.error)})</div>
      <div><strong>Target Peer:</strong> <code>${escapeHtml(payload.peerUrl)}</code></div>
      <div><strong>Consent Summary (${payload.summaryLength}/${MAX_CONSENT_CHARS} chars):</strong> ${escapeHtml(payload.consentSummary)}</div>
      <div><strong>Zero Key Leakage:</strong> <code>keysStripped=${payload.keysStripped}</code>, <code>credentials="omit"</code></div>
    `;
  }

  state.brief = synthesizeEvidenceBrief({
    query: state.query,
    route: state.route,
    trials: state.trials,
    fdaLabels: state.fdaLabels,
    pubmed: state.pubmed,
    peerResult: state.peerResult,
    sourcesUsed: state.sourcesUsed
  });
  renderAll();
}

function downloadDossier() {
  const md = formatDossierMarkdown(state.brief, {
    trials: state.trials,
    fdaLabels: state.fdaLabels,
    pubmed: state.pubmed
  });
  const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const slug = state.query.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'dossier';
  a.href = url;
  a.download = `medtrialmesh-${slug}.md`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

/* Continuous requestAnimationFrame 3-Agent Mesh Topology & Latency Telemetry */
function startMeshCanvasAnimation() {
  const canvas = el.canvas;
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  function resize() {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.max(320, Math.floor(rect.width * dpr));
    canvas.height = Math.max(180, Math.floor(rect.height * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  resize();
  window.addEventListener('resize', resize);

  const packets = [
    { edge: 0, t: 0.0, speed: 0.0055, dir: 1, color: '#38bdf8' },
    { edge: 0, t: 0.5, speed: 0.0045, dir: -1, color: '#14b8a6' },
    { edge: 1, t: 0.2, speed: 0.0052, dir: 1, color: '#f59e0b' },
    { edge: 1, t: 0.72, speed: 0.0044, dir: -1, color: '#34d399' },
    { edge: 2, t: 0.35, speed: 0.0038, dir: 1, color: '#a78bfa' }
  ];

  function drawFrame(now) {
    const rect = canvas.getBoundingClientRect();
    const w = rect.width || 800;
    const h = rect.height || 240;

    ctx.clearRect(0, 0, w, h);

    // Background telemetry grid
    ctx.strokeStyle = 'rgba(30, 45, 69, 0.45)';
    ctx.lineWidth = 1;
    for (let x = 24; x < w; x += 36) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let y = 24; y < h; y += 36) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    const front = {
      x: w * 0.2,
      y: h * 0.5,
      id: 'medtrial_front_agent',
      sub: 'Coordinator · Guardrail',
      color: '#14b8a6'
    };
    const scout = {
      x: w * 0.56,
      y: h * 0.28,
      id: 'clinical_trials_scout',
      sub: `CT.gov + PubMed (${state.latencies.trialsMs || 18}ms)`,
      color: '#38bdf8'
    };
    const auditor = {
      x: w * 0.56,
      y: h * 0.74,
      id: 'fda_safety_auditor',
      sub: `openFDA Labels (${state.latencies.fdaMs || 22}ms)`,
      color: '#f59e0b'
    };
    const peerHub = {
      x: w * 0.86,
      y: h * 0.5,
      id: 'external_origins_&_peers',
      sub: state.mode === 'peer' ? '140-char Consent Active' : 'CT.gov · FDA · Peers',
      color: '#a78bfa'
    };

    const edges = [
      { a: front, b: scout, label: 'trial_and_literature_query' },
      { a: front, b: auditor, label: 'safety_label_audit' },
      { a: scout, b: peerHub, label: 'zero-key REST' },
      { a: auditor, b: peerHub, label: 'zero-key REST' }
    ];

    const burst = now < state.activePacketBurstUntil ? 1.8 : 1.0;

    // Draw edges
    edges.forEach((e, idx) => {
      ctx.beginPath();
      ctx.moveTo(e.a.x, e.a.y);
      ctx.lineTo(e.b.x, e.b.y);
      ctx.strokeStyle = idx < 2 ? 'rgba(56, 189, 248, 0.38)' : 'rgba(167, 139, 250, 0.25)';
      ctx.lineWidth = idx < 2 ? 2.2 : 1.5;
      ctx.stroke();

      const mx = (e.a.x + e.b.x) / 2;
      const my = (e.a.y + e.b.y) / 2 - 7;
      ctx.fillStyle = 'rgba(147, 167, 195, 0.75)';
      ctx.font = '10px ui-monospace, Menlo, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(e.label, mx, my);
    });

    // Update & draw moving telemetry packets
    packets.forEach((p) => {
      const edge = edges[p.edge % edges.length];
      p.t += p.speed * p.dir * burst;
      if (p.t > 1) p.t = 0;
      if (p.t < 0) p.t = 1;

      const px = edge.a.x + (edge.b.x - edge.a.x) * p.t;
      const py = edge.a.y + (edge.b.y - edge.a.y) * p.t;

      ctx.beginPath();
      ctx.arc(px, py, 4.2, 0, Math.PI * 2);
      ctx.fillStyle = p.color;
      ctx.shadowColor = p.color;
      ctx.shadowBlur = 10;
      ctx.fill();
      ctx.shadowBlur = 0;
    });

    // Draw agent nodes
    const nodes = [front, scout, auditor, peerHub];
    nodes.forEach((n, idx) => {
      const pulse = 1 + 0.14 * Math.sin(now * 0.004 + idx * 1.3);
      ctx.beginPath();
      ctx.arc(n.x, n.y, 18 * pulse, 0, Math.PI * 2);
      ctx.fillStyle = `${n.color}22`;
      ctx.fill();

      ctx.beginPath();
      ctx.arc(n.x, n.y, 12, 0, Math.PI * 2);
      ctx.fillStyle = '#09111f';
      ctx.fill();
      ctx.lineWidth = 2.4;
      ctx.strokeStyle = n.color;
      ctx.stroke();

      ctx.fillStyle = '#e6eef8';
      ctx.font = '600 11.5px ui-monospace, Menlo, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(n.id, n.x, n.y + 27);

      ctx.fillStyle = '#93a7c3';
      ctx.font = '10.5px -apple-system, BlinkMacSystemFont, sans-serif';
      ctx.fillText(n.sub, n.x, n.y + 41);
    });

    // Top-left live heartbeat stamp
    ctx.fillStyle = 'rgba(20, 184, 166, 0.85)';
    ctx.font = '10.5px ui-monospace, Menlo, monospace';
    ctx.textAlign = 'left';
    ctx.fillText(
      `MESH LIVE · MODE=${state.mode.toUpperCase()} · QUERY="${state.query}"`,
      14,
      18
    );

    requestAnimationFrame(drawFrame);
  }

  requestAnimationFrame(drawFrame);
}

function wireEvents() {
  el.queryForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const val = el.queryInput.value.trim() || 'Asthma Biologics';
    el.chips.forEach((c) => c.classList.toggle('active', c.dataset.query === val));
    runMeshQuery(val);
  });

  el.chips.forEach((chip) => {
    chip.addEventListener('click', () => {
      const q = chip.dataset.query;
      el.queryInput.value = q;
      el.chips.forEach((c) => c.classList.toggle('active', c === chip));
      runMeshQuery(q);
    });
  });

  el.providerSelect.addEventListener('change', () => {
    state.providerId = el.providerSelect.value;
    const needsKey = ['otari', 'openai', 'openrouter'].includes(state.providerId);
    el.apiKeyInput.classList.toggle('hidden', !needsKey);
    state.route = routeAgentQuery(state.query, {
      providerId: state.providerId,
      apiKey: state.apiKey
    });
    updateRouterStatusPill();
  });

  el.apiKeyInput.addEventListener('input', () => {
    state.apiKey = el.apiKeyInput.value;
    state.route = routeAgentQuery(state.query, {
      providerId: state.providerId,
      apiKey: state.apiKey
    });
    updateRouterStatusPill();
  });

  el.modeTabs.forEach((tab) => {
    tab.addEventListener('click', () => setMode(tab.dataset.mode));
  });

  el.specTabs.forEach((btn) => {
    btn.addEventListener('click', () => loadSpecTab(btn.dataset.spec));
  });

  el.btnPeerModal.addEventListener('click', () => openPeerModal(MANIFEST_SPEC.allowed_peers[0]));
  el.btnInspectOpenSignalInline.addEventListener('click', () => openPeerModal(MANIFEST_SPEC.allowed_peers[0]));
  el.btnInspectQuakePulseInline.addEventListener('click', () => openPeerModal(MANIFEST_SPEC.allowed_peers[1]));
  el.btnCloseModal.addEventListener('click', closePeerModal);
  el.btnCancelModal.addEventListener('click', closePeerModal);
  el.peerSelect.addEventListener('change', updateModalPreview);
  el.consentInput.addEventListener('input', updateModalPreview);
  el.btnApprovePeer.addEventListener('click', executePeerInspection);
  el.btnDownloadDossier.addEventListener('click', downloadDossier);
}

// Expose deterministic walkthrough hook for automated verification & demo capture
window.__medtrialDemo = function __medtrialDemo(mode = 'overview') {
  const result = setMode(mode);
  state.activePacketBurstUntil = performance.now() + 1800;
  return {
    ...result,
    canvasActive: Boolean(el.canvas),
    metrics: state.brief?.metrics || null
  };
};

wireEvents();
startMeshCanvasAnimation();
runMeshQuery('Asthma Biologics');
