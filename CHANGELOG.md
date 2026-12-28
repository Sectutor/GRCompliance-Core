# Changelog

Core releases that the in-app updater can install are pinned to a GHCR tag and digest. The floating tag `latest` is not an upgrade target.

## 1.4.0

- **EU Questionnaire Exchange & Excel/CSV/CSA CAIQ Importer:** Send Zero-Trust Ed25519-signed questionnaires (up to 3 active suppliers in Core, unlimited incoming customer questionnaires) or upload any customer-sent `.xlsx`, `.xls`, `.csv`, `.txt`, or `.json` sheet (including CSA CAIQ v4 / CCM v4.1 with UTF-8 BOM handling).
- **Unified Vendor Matrix & Reviews:** Manage both outgoing supplier reviews and imported customer spreadsheets in one place — clickable Yes/Partial/No/N/A triage pills, Domain filter, auto-collapsing chevron lists, inline editing, dedicated **Save to Vault**, 1-click **Export Completed Excel (`.xlsx`)**, management sign-off, Audit Packets, and **Send Results to Client** email delivery with `.xlsx` attachments.
- **Core Container & Build Reliability Fixes:** Resolved the v1.3.0 MUI build break, synced missing Core runtime modules (`sbomParser`, `automatedMonitorsCatalog`, `httpAccess`, `catalogRead`, `shownProse`), and hardened `Dockerfile` (`PUPPETEER_SKIP_DOWNLOAD=true`).

## 1.3.0

- **OWASP ASVS 5.0.0 & SBOM Integration:** Manual CycloneDX/SPDX SBOM upload in Application Hub (Core) with opt-in Critical/High CVE → Risk Register sync, plus separated AI Threat Modeling (OWASP AISVS) and App Threat Modeling (OWASP ASVS 5.0.0 L1/L2/L3) workflows.
- **Audit Preparation Hub Upgrades:** Artifact-backed readiness scoring, Audit Engagement Bar (Audit Type, Observation Window, Freeze Pack lock), Segregation-of-Duties warnings, SHA-256 chain-of-custody fingerprints, Stage 1 Go/No-Go checklist, and Auditor PBC Master Index CSV export.
- **BCP Cross-Module Resilience Ecosystem:** Live Incident ↔ BCP Crisis Activation (NIS2 24h/72h & DORA 4h clocks), Disruptive Scenarios → Risk Register sync, Exercise Pass/Gap → Evidence/Findings/Tasks, and Vendor SPOF tracking.
- **Privacy & GDPR Cross-Module Governance:** RoPA command bar linking Vendor Art. 28 DPAs, AI Systems Art. 35 DPIAs (1-click trigger), and Art. 33 72h Breach Clocks (1-click Incident escalation).
- **Vendor Self-Service Portal & Public Trust Center:** Mandatory substantiation + evidence reference on Yes/No/N/A vendor questionnaire answers, CycloneDX/SPDX SBOM intake on vendor portal, live SBOM / Code Assurance / Subprocessor badges on Public Trust Center, and Trust Center UI fixes.
- **Executive Board Reports & Global UI Polish:** Consulting-grade PDF & DOCX board reports, global light-mode card segmentation, and First-Hour Setup quick-launch tiles.

## 1.2.0

- **App Security & Assurance now included in Core:** Threat Modeling, Security Projects, Software Supply Chain (OWASP SCVS), OpenSSF Hygiene, and Mobile AppSec (OWASP MASVS) are all enabled in the AGPLv3 Community Core edition.
- **AntV X6 Interactive Threat Modeling Workbench:** Drag-and-drop Data Flow Diagrams with Trust Boundaries, crossing detection, layout Undo/Redo (persisted), Zoom/Fit/Fullscreen, Auto-Arrange, and Evidence snapshots (`TM-*`).
- **17 Threat Modeling Methodologies:** STRIDE, PASTA, OWASP LLM Top 10, OWASP Agentic AI, MITRE ATLAS, MITRE ATT&CK, Attack Trees (interactive builder), VAST, OCTAVE Allegro, NIST 800-154, Trike (CRUD matrix), STRIDE+DREAD (interactive sliders), PLOT4ai, and more.
- **AI Technical Spec → Editable DFD:** Paste a technical specification to auto-generate an editable Data Flow Diagram (with deterministic fallback when no LLM key is configured).
- **Launch Readiness & Risk Sign-Off:** Pre-launch security gate checklist, bulk risk status transitions (`mitigated`, `accepted`, `transferred`, `open`) synced to the Enterprise Risk Register, and auditable `LAUNCH-APP-*` Evidence sign-off artifacts.
- **SCVS / OpenSSF / MASVS Threat Bridge & Security Projects Upgrade:** Cross-module Risk, Threat Model, Task, Control, and NIST AI RMF integration.

## Unreleased

- Administrators can update a self-hosted Core install from **Settings → Updates**. The button reads **Update available → Upgrade now**.
- The Docker socket is mounted on the updater sidecar only. The app reaches it over the compose network with `UPDATER_SECRET`.
- An upgrade checks free disk, backs up Postgres and uploads with SHA-256 checksums, pulls the pinned image, recreates the app, and waits for `/health`. If the new app does not become healthy, the previous image is restored. The database backup is restored when `schema_version` changed.
- `GRC_AIRGAP=1` disables the check and the upgrade.
- Boot records `schema_version` in `schema_meta`. This release uses schema version 1.
- `install.sh --upgrade` remains the manual fallback.

## 1.0.0

- First tagged Core container line. Image: `ghcr.io/sectutor/grcompliance-core`.
