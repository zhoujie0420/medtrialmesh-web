# MedTrialMesh Web

Zero-server, browser-native multi-agent biomedical evidence and clinical trial mesh built for the **Open Agentic Web Challenge** and conforming strictly to **Worldwide Agentic Web MVP Profile 0.3**.

## Architecture

`MedTrialMesh Web` runs completely in the visitor's browser (static `docs/` bundle, zero backend servers, zero external npm dependencies):

- **`medtrial_front_agent`**: Entry orchestrator classifying biomedical queries, enforcing the non-medical-advice safety guardrail, and gating cross-site peer inspections behind a strict `<=140`-character consent boundary.
- **`clinical_trials_scout`**: Queries ClinicalTrials.gov v2 (`https://clinicaltrials.gov/api/v2/studies`) and NCBI PubMed E-utilities (`https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi`) with instant fallback to grounded offline fixtures.
- **`fda_safety_auditor`**: Audits openFDA Drug Labels (`https://api.fda.gov/drug/label.json`) for boxed warnings, cautions, and adverse reaction profiles.

## Worldwide Agentic Web MVP Profile 0.3 Artifacts

- `docs/agent-manifest.json` — Machine-readable manifest (`profile_version: "0.3"`, `network: "medtrial_mesh"`, `entry_agent: "medtrial_front_agent"`, `capabilities`, BYOK LLM router config, and `allowed_peers` pointing to OpenSignal Web and QuakePulse Mesh).
- `docs/medtrial_mesh.network.json` — Fully resolved 3-agent graph with JSON Schema tool definitions, grounding policy, non-medical-advice guardrail, and allowed external origins.
- `docs/.well-known/nsdeploy-agent.json` — Well-known discovery pointer to `./agent-manifest.json`.
- `src/agent-runtime.mjs` / `docs/agent-runtime.mjs` — Pure ESM runtime engine (verified byte-identical).

## Security & Trust Boundary

- **140-Character Peer Consent Boundary**: `buildPeerConsentPayload()` enforces a `<=140`-character human-readable summary before contacting any allowlisted peer manifest.
- **Zero API-Key Leakage**: Visitor BYOK LLM keys (`Mozilla Otari`, `OpenAI`, `OpenRouter`, `Ollama`) remain strictly local in memory and are never forwarded to biomedical APIs or peer origins (`credentials: "omit"`, `keysStripped: true`).
- **Non-Medical-Advice Guardrail**: All outputs are informational biomedical research syntheses only and never medical advice or prescribing guidance.

## Verification

```bash
npm run check
npm test
```

## License

MIT — see [LICENSE](./LICENSE).
