/**
 * Self-Contained Static Trust Center HTML Exporter
 *
 * Designed for self-hosted / Tailscale / VPN-locked ComplianceOS installs:
 * generates a single static HTML file (zero external CDN requests, print-to-PDF ready)
 * that a customer can upload to their own public website (e.g. theircompany.com/trust)
 * without opening a single inbound port on their private GRC server.
 */

export interface StaticTrustFramework {
  name: string;
  passing: number;
  total: number;
  score: number;
  status: string;
}

export interface StaticTrustBadge {
  id: string;
  label: string;
  status: string;
  expiryDate?: string | Date | null;
}

export interface StaticTrustDocument {
  id: number | string;
  name?: string | null;
  title?: string | null;
  category?: string | null;
  description?: string | null;
  updatedAt?: string | Date | null;
}

export interface StaticTrustCenterInput {
  companyName: string;
  industry?: string | null;
  complianceScore: number;
  status: string;
  totalControls: number;
  implementedControls: number;
  frameworks: StaticTrustFramework[];
  badges: StaticTrustBadge[];
  documents: StaticTrustDocument[];
  contactEmail?: string;
  customIntro?: string;
  showPoweredBy?: boolean;
  generatedAt?: Date;
}

export function escapeHtml(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function slugifyCompanyName(name: string): string {
  const cleaned = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return cleaned || "trust-center";
}

function formatDate(d: string | Date | null | undefined): string {
  if (!d) return "";
  const parsed = d instanceof Date ? d : new Date(d);
  if (Number.isNaN(parsed.getTime())) return "";
  return parsed.toISOString().slice(0, 10);
}

function statusPillColors(status: string): { bg: string; fg: string; border: string } {
  const s = status.toLowerCase();
  if (s === "strong" || s === "verified" || s === "valid" || s === "active" || s === "monitored") {
    return { bg: "#ecfdf5", fg: "#065f46", border: "#a7f3d0" };
  }
  if (s === "developing" || s === "in_progress") {
    return { bg: "#fffbeb", fg: "#92400e", border: "#fde68a" };
  }
  if (s === "at risk") {
    return { bg: "#fef2f2", fg: "#991b1b", border: "#fecaca" };
  }
  return { bg: "#f1f5f9", fg: "#334155", border: "#e2e8f0" };
}

export function renderStaticTrustCenterHtml(input: StaticTrustCenterInput): string {
  const generated = input.generatedAt ?? new Date();
  const generatedDate = generated.toISOString().slice(0, 10);
  const company = escapeHtml(input.companyName || "Organization");
  const industry = input.industry ? escapeHtml(input.industry) : "";
  const statusLabel = escapeHtml(input.status || "Monitored");
  const statusColors = statusPillColors(input.status || "");
  const score = Math.max(0, Math.min(100, Math.round(Number(input.complianceScore) || 0)));
  const contactEmail = (input.contactEmail || "").trim();
  const safeEmail = escapeHtml(contactEmail);
  const intro = escapeHtml(
    (input.customIntro || "").trim() ||
      `Security, privacy, and regulatory compliance posture for ${input.companyName || "our organization"}.`,
  );
  const showPoweredBy = input.showPoweredBy !== false;

  const mailtoSubject = encodeURIComponent(`Security & Compliance Report Request — ${input.companyName}`);
  const mailtoBody = encodeURIComponent(
    `Hello Security Team,\n\nWe would like to request NDA-gated access to your full compliance reports and security documentation.\n\nName:\nCompany:\nWork Email:\nRequested Documents:\n`,
  );
  const requestHref = contactEmail ? `mailto:${encodeURIComponent(contactEmail)}?subject=${mailtoSubject}&body=${mailtoBody}` : "";

  const frameworksHtml =
    input.frameworks.length > 0
      ? input.frameworks
          .map((fw) => {
            const c = statusPillColors(fw.status);
            const fwScore = Math.max(0, Math.min(100, Math.round(fw.score)));
            return `
          <div class="card">
            <div class="row-between">
              <div class="fw-name">${escapeHtml(fw.name)}</div>
              <span class="pill" style="background:${c.bg};color:${c.fg};border-color:${c.border}">${escapeHtml(fw.status.replace(/_/g, " "))}</span>
            </div>
            <div class="fw-meta">${fw.passing} of ${fw.total} controls implemented &middot; <strong>${fwScore}%</strong></div>
            <div class="bar-track"><div class="bar-fill" style="width:${fwScore}%"></div></div>
          </div>`;
          })
          .join("")
      : `<div class="empty">Active compliance frameworks are being configured for this workspace.</div>`;

  const badgesHtml =
    input.badges.length > 0
      ? `<section class="section">
          <h2>Certifications &amp; Monitored Attestations</h2>
          <div class="badge-grid">
            ${input.badges
              .map((b) => {
                const c = statusPillColors(b.status);
                const exp = formatDate(b.expiryDate);
                return `<div class="badge-card">
                  <div class="badge-title">${escapeHtml(b.label)}</div>
                  <div class="badge-sub">
                    <span class="pill" style="background:${c.bg};color:${c.fg};border-color:${c.border}">${escapeHtml(b.status)}</span>
                    ${exp ? `<span class="muted">Valid through ${escapeHtml(exp)}</span>` : ""}
                  </div>
                </div>`;
              })
              .join("")}
          </div>
        </section>`
      : "";

  const docsHtml =
    input.documents.length > 0
      ? `<div class="doc-list">
          ${input.documents
            .map((doc) => {
              const title = escapeHtml(doc.name || doc.title || `Document #${doc.id}`);
              const cat = doc.category ? `<span class="pill">${escapeHtml(doc.category)}</span>` : "";
              const updated = formatDate(doc.updatedAt);
              const desc = doc.description ? `<p class="doc-desc">${escapeHtml(doc.description)}</p>` : "";
              return `<div class="doc-row">
                <div>
                  <div class="doc-title">${title} ${cat}</div>
                  ${desc}
                </div>
                <div class="doc-meta">${updated ? `Updated ${escapeHtml(updated)}` : "Available upon request"}</div>
              </div>`;
            })
            .join("")}
        </div>`
      : `<div class="empty">Full audit reports, penetration tests, and DPA documentation are available under NDA upon request.</div>`;

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${company} — Trust Center</title>
  <style>
    :root {
      --bg: #f8fafc;
      --surface: #ffffff;
      --text: #0f172a;
      --muted: #64748b;
      --border: #e2e8f0;
      --accent: #0f172a;
      --bar: #0284c7;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      background: var(--bg);
      color: var(--text);
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Inter, Helvetica, Arial, sans-serif;
      -webkit-font-smoothing: antialiased;
      line-height: 1.5;
    }
    .wrap { max-width: 960px; margin: 0 auto; padding: 36px 20px 64px; }
    .topbar {
      display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between;
      gap: 16px; padding-bottom: 24px; border-bottom: 1px solid var(--border);
    }
    .brand { display: flex; flex-direction: column; gap: 4px; }
    h1 { margin: 0; font-size: 26px; font-weight: 700; letter-spacing: -0.02em; }
    .subtitle { margin: 4px 0 0; color: var(--muted); font-size: 14px; max-width: 640px; }
    .kpis {
      display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
      gap: 14px; margin: 24px 0 32px;
    }
    .kpi {
      background: var(--surface); border: 1px solid var(--border); border-radius: 10px;
      padding: 16px 18px;
    }
    .kpi-label { font-size: 12px; color: var(--muted); font-weight: 500; }
    .kpi-value { font-size: 26px; font-weight: 700; margin-top: 6px; font-variant-numeric: tabular-nums; }
    .section { margin-top: 32px; }
    .section h2 { font-size: 16px; font-weight: 600; margin: 0 0 14px; letter-spacing: -0.01em; }
    .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(270px, 1fr)); gap: 14px; }
    .badge-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 12px; }
    .card, .badge-card {
      background: var(--surface); border: 1px solid var(--border); border-radius: 10px; padding: 16px 18px;
    }
    .row-between { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
    .fw-name, .badge-title { font-weight: 600; font-size: 14px; }
    .fw-meta { font-size: 12.5px; color: var(--muted); margin: 8px 0 10px; font-variant-numeric: tabular-nums; }
    .badge-sub { display: flex; align-items: center; gap: 8px; margin-top: 8px; flex-wrap: wrap; }
    .bar-track { height: 6px; background: #e2e8f0; border-radius: 999px; overflow: hidden; }
    .bar-fill { height: 100%; background: var(--bar); border-radius: 999px; }
    .pill {
      display: inline-block; font-size: 11px; font-weight: 600; padding: 2px 8px;
      border-radius: 999px; border: 1px solid var(--border); background: #f1f5f9; color: #334155;
      text-transform: capitalize; white-space: nowrap;
    }
    .doc-list {
      background: var(--surface); border: 1px solid var(--border); border-radius: 10px; overflow: hidden;
    }
    .doc-row {
      display: flex; align-items: center; justify-content: space-between; gap: 16px;
      padding: 14px 18px; border-bottom: 1px solid var(--border);
    }
    .doc-row:last-child { border-bottom: none; }
    .doc-title { font-size: 14px; font-weight: 500; display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
    .doc-desc { margin: 4px 0 0; font-size: 12.5px; color: var(--muted); }
    .doc-meta { font-size: 12px; color: var(--muted); white-space: nowrap; font-variant-numeric: tabular-nums; }
    .cta-box {
      margin-top: 32px; background: var(--surface); border: 1px solid var(--border);
      border-radius: 12px; padding: 22px 24px; display: flex; flex-wrap: wrap;
      align-items: center; justify-content: space-between; gap: 16px;
    }
    .cta-btn {
      display: inline-block; background: var(--accent); color: #ffffff; text-decoration: none;
      font-size: 13px; font-weight: 600; padding: 10px 16px; border-radius: 8px;
    }
    .cta-btn:hover { opacity: 0.92; }
    .empty {
      background: var(--surface); border: 1px dashed var(--border); border-radius: 10px;
      padding: 20px; color: var(--muted); font-size: 13px;
    }
    .muted { color: var(--muted); font-size: 12px; }
    footer {
      margin-top: 48px; padding-top: 18px; border-top: 1px solid var(--border);
      display: flex; flex-wrap: wrap; justify-content: space-between; gap: 12px;
      font-size: 12px; color: var(--muted);
    }
    footer a { color: var(--text); text-decoration: none; font-weight: 500; }
    @media print {
      body { background: #ffffff; }
      .cta-btn { display: none; }
    }
  </style>
</head>
<body>
  <div class="wrap">
    <header class="topbar">
      <div class="brand">
        <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
          <h1>${company} Trust Center</h1>
          <span class="pill" style="background:${statusColors.bg};color:${statusColors.fg};border-color:${statusColors.border}">${statusLabel}</span>
        </div>
        ${industry ? `<div class="muted">${industry}</div>` : ""}
        <p class="subtitle">${intro}</p>
      </div>
      <div class="muted">Last verified: ${escapeHtml(generatedDate)}</div>
    </header>

    <section class="kpis">
      <div class="kpi">
        <div class="kpi-label">Compliance Posture</div>
        <div class="kpi-value">${score}%</div>
      </div>
      <div class="kpi">
        <div class="kpi-label">Controls Implemented</div>
        <div class="kpi-value">${input.implementedControls} / ${input.totalControls}</div>
      </div>
      <div class="kpi">
        <div class="kpi-label">Active Frameworks</div>
        <div class="kpi-value">${input.frameworks.length}</div>
      </div>
      <div class="kpi">
        <div class="kpi-label">Published Documents</div>
        <div class="kpi-value">${input.documents.length}</div>
      </div>
    </section>

    <section class="section">
      <h2>Compliance Frameworks</h2>
      <div class="grid">${frameworksHtml}</div>
    </section>

    ${badgesHtml}

    <section class="section">
      <h2>Security &amp; Compliance Documentation</h2>
      ${docsHtml}
    </section>

    <section class="cta-box">
      <div>
        <div style="font-weight:600;font-size:15px;">Need full audit reports or a signed DPA?</div>
        <div class="muted" style="margin-top:4px;">
          ${safeEmail ? `Contact our security team at <strong>${safeEmail}</strong> to request NDA-gated access.` : "Contact our security team to request NDA-gated access to full audit packages."}
        </div>
      </div>
      ${requestHref ? `<a class="cta-btn" href="${requestHref}">Request Full Security Pack (NDA)</a>` : ""}
    </section>

    <footer>
      <div>&copy; ${generated.getUTCFullYear()} ${company}. Snapshot generated ${escapeHtml(generatedDate)}.</div>
      ${showPoweredBy ? `<div>Verified with <a href="https://grcompliance.com" target="_blank" rel="noopener noreferrer">GRCompliance</a></div>` : ""}
    </footer>
  </div>
</body>
</html>`;
}
