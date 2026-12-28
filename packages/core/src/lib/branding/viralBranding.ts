/**
 * Central Viral Branding Engine for all outbound GRCompliance communications
 * (emails, PDFs, NDA deliveries, supplier invites, and auditor packets).
 *
 * Entitlement Policy:
 * - Free Forever (`core_free`) & Enterprise Starter (`whiteLabel !== true`):
 *   Always includes a clean, role-aware GRCompliance viral footer & CTA.
 * - Enterprise Growth / Custom (`whiteLabel === true`):
 *   Omits GRCompliance branding so partners present their own white-label brand.
 */

export type ViralBrandingContext = "supplier" | "buyer" | "auditor" | "general";

const DEFAULT_BRAND_URL = "https://grcompliance.com/pricing";
const MARKER = "data-grc-viral-footer";

interface ViralCopy {
  badge: string;
  headline: string;
  body: string;
  ctaLabel: string;
  path: string;
}

const COPY_BY_CONTEXT: Record<ViralBrandingContext, ViralCopy> = {
  supplier: {
    badge: "GRCompliance · Free Forever (€0)",
    headline: "Tired of filling out security spreadsheets for every customer?",
    body: "Auto-answer NIS2, ISO 27001 & DORA questionnaires in 3 minutes from your own self-hosted GRCompliance workspace, and reuse your Verified Answer Vault for every future buyer and annual re-review.",
    ctaLabel: "Get Free Forever GRCompliance →",
    path: "/pricing",
  },
  buyer: {
    badge: "Delivered via GRCompliance Zero-Trust Exchange",
    headline: "Want live, auto-monitored NIS2 & ISO 27001 proof from all your suppliers?",
    body: "Replace static spreadsheets with Ed25519-signed supplier readiness snapshots, per-question follow-up loops, and 1-click annual delta re-reviews — 100% self-hosted in the EU.",
    ctaLabel: "Launch Your EU Supply-Chain Hub →",
    path: "/pricing",
  },
  auditor: {
    badge: "GRCompliance Enterprise (MSSP)",
    headline: "Auditing multiple EU clients for NIS2, ISO 27001, DORA, or EU AI Act?",
    body: "Manage unlimited client workspaces from one private, white-label MSSP console with cross-client readiness dashboards, reusable baselines, and cryptographic Trust Center co-signing.",
    ctaLabel: "Explore Enterprise (MSSP) →",
    path: "/pricing",
  },
  general: {
    badge: "Powered by GRCompliance",
    headline: "Self-Hosted European GRC — Free Forever for 1 Company (€0)",
    body: "NIS2, ISO/IEC 27001, DORA, GDPR, EU AI Act & Verified EU Trust Center — 100% inside your own private infrastructure.",
    ctaLabel: "Explore GRCompliance →",
    path: "/pricing",
  },
};

export function renderViralEmailFooter(opts: {
  context?: ViralBrandingContext;
  whiteLabel?: boolean;
  brandUrl?: string;
}): { html: string; text: string } {
  if (opts.whiteLabel) {
    return { html: "", text: "" };
  }

  const context: ViralBrandingContext = opts.context ?? "general";
  const copy = COPY_BY_CONTEXT[context];
  const baseUrl = (opts.brandUrl || process.env.GRCOMPLIANCE_PUBLIC_SITE_URL || DEFAULT_BRAND_URL).replace(
    /\/+$/,
    ""
  );
  const utmUrl = `${baseUrl}${baseUrl.includes("?") ? "&" : "?"}utm_source=grc_email&utm_medium=${context}`;

  const html = `
<div ${MARKER}="1" style="margin-top:28px;padding-top:20px;border-top:1px solid #e2e8f0;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;">
  <div style="background:#f8fafc;border:1px solid #cbd5e1;border-radius:10px;padding:16px 18px;">
    <div style="font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.05em;color:#059669;margin-bottom:6px;">
      &#128737; ${copy.badge}
    </div>
    <div style="font-size:14px;font-weight:700;color:#0f172a;margin-bottom:6px;">
      ${copy.headline}
    </div>
    <div style="font-size:12px;line-height:1.55;color:#475569;margin-bottom:12px;">
      ${copy.body}
    </div>
    <a href="${utmUrl}" style="display:inline-block;background:#0f172a;color:#ffffff;text-decoration:none;font-size:12px;font-weight:600;padding:8px 14px;border-radius:6px;">
      ${copy.ctaLabel}
    </a>
  </div>
</div>`.trim();

  const text = `\n\n---\n${copy.badge}\n${copy.headline}\n${copy.body}\n${copy.ctaLabel}: ${utmUrl}`;
  return { html, text };
}

export function appendViralEmailBranding(
  html: string,
  text: string | undefined,
  opts: {
    context?: ViralBrandingContext;
    whiteLabel?: boolean;
    brandUrl?: string;
  }
): { html: string; text?: string } {
  if (opts.whiteLabel || html.includes(MARKER)) {
    return { html, text };
  }
  const footer = renderViralEmailFooter(opts);
  if (!footer.html) return { html, text };

  const brandedHtml = /<\/body>/i.test(html)
    ? html.replace(/<\/body>/i, `${footer.html}</body>`)
    : `${html}\n${footer.html}`;

  const brandedText = text ? `${text}${footer.text}` : undefined;
  return { html: brandedHtml, text: brandedText };
}

export function getViralPdfFooter(params: {
  whiteLabel?: boolean;
  ndaSignatureId: string;
  recipientEmail: string;
  issuedAt: string;
}): string {
  if (params.whiteLabel) {
    return `Confidential Assurance Document | ${params.ndaSignatureId} | Licensed to ${params.recipientEmail} | ${params.issuedAt}`;
  }
  return `Verified by GRCompliance (grcompliance.com) | Live-Backed EU ISMS | ${params.ndaSignatureId} | ${params.recipientEmail}`;
}

export function getViralPdfCallout(whiteLabel?: boolean): string | null {
  if (whiteLabel) return null;
  return "Verified & exported from GRCompliance (grcompliance.com) - Self-Hosted EU NIS2, ISO 27001, DORA & AI Governance. Launch your own EU Trust Center free forever.";
}
