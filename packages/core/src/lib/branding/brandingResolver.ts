import { sql, eq } from "drizzle-orm";
import { getDb } from "../../db";
import { clients } from "../../schema";
import { clientSettings } from "../../schema_client_settings";
import { ensureMsspTablesExist } from "../mssp/msspGovernanceService";

export interface ResolvedBranding {
    partnerId: number | null;
    appName: string;
    portalTitle: string;
    logoUrl: string | null;
    logoDarkUrl: string | null;
    faviconUrl: string | null;
    primaryColor: string;
    logoSize: number;
    sidebarBg: string;
    headingFont: string;
    bodyFont: string;
    baseFontSize: number;
    disableExternalFonts: boolean;
    hidePoweredBy: boolean;
    poweredByText: string | null;
    loginWelcomeTitle: string | null;
    loginWelcomeSubtitle: string | null;
    supportEmail: string | null;
    supportUrl: string | null;
    privacyUrl: string | null;
    termsUrl: string | null;
    emailSenderName: string | null;
    emailSenderAddress: string | null;
    reportFooterText: string | null;
    whiteLabelDomain: string | null;
    source: "domain" | "instance-default" | "env" | "platform-default";
}

function envBool(val: string | undefined): boolean {
    if (!val) return false;
    return val === "true" || val === "1" || val === "yes";
}

function getEnvDefaults(): ResolvedBranding {
    const appName = process.env.BRAND_APP_NAME?.trim() || "GRCompliance";
    const hasEnvBrand = Boolean(
        process.env.BRAND_APP_NAME ||
        process.env.BRAND_PORTAL_TITLE ||
        process.env.BRAND_PRIMARY_COLOR ||
        process.env.BRAND_LOGO_URL ||
        process.env.BRAND_FAVICON_URL
    );

    return {
        partnerId: null,
        appName,
        portalTitle: process.env.BRAND_PORTAL_TITLE?.trim() || `${appName} Portal`,
        logoUrl: process.env.BRAND_LOGO_URL?.trim() || null,
        logoDarkUrl: process.env.BRAND_LOGO_DARK_URL?.trim() || null,
        faviconUrl: process.env.BRAND_FAVICON_URL?.trim() || null,
        primaryColor: process.env.BRAND_PRIMARY_COLOR?.trim() || "#3B82F6",
        logoSize: Number(process.env.BRAND_LOGO_SIZE) || 100,
        sidebarBg: process.env.BRAND_SIDEBAR_BG?.trim() || "#020617",
        headingFont: process.env.BRAND_HEADING_FONT?.trim() || "Outfit",
        bodyFont: process.env.BRAND_BODY_FONT?.trim() || "Inter",
        baseFontSize: Number(process.env.BRAND_BASE_FONT_SIZE) || 16,
        disableExternalFonts: envBool(process.env.BRAND_DISABLE_EXTERNAL_FONTS),
        hidePoweredBy: envBool(process.env.BRAND_HIDE_POWERED_BY),
        poweredByText: process.env.BRAND_POWERED_BY_TEXT?.trim() || null,
        loginWelcomeTitle: process.env.BRAND_LOGIN_TITLE?.trim() || null,
        loginWelcomeSubtitle: process.env.BRAND_LOGIN_SUBTITLE?.trim() || null,
        supportEmail: process.env.BRAND_SUPPORT_EMAIL?.trim() || null,
        supportUrl: process.env.BRAND_SUPPORT_URL?.trim() || null,
        privacyUrl: process.env.BRAND_PRIVACY_URL?.trim() || null,
        termsUrl: process.env.BRAND_TERMS_URL?.trim() || null,
        emailSenderName: process.env.BRAND_EMAIL_SENDER_NAME?.trim() || null,
        emailSenderAddress: process.env.BRAND_EMAIL_SENDER_ADDRESS?.trim() || null,
        reportFooterText: process.env.BRAND_REPORT_FOOTER?.trim() || null,
        whiteLabelDomain: null,
        source: hasEnvBrand ? "env" : "platform-default",
    };
}

function normalizeHost(raw?: string | null): string {
    if (!raw) return "";
    return raw.trim().toLowerCase().replace(/^https?:\/\//, "").split("/")[0].split(":")[0];
}

function sanitizeHexColor(val: unknown, fallback: string): string {
    if (typeof val !== "string") return fallback;
    const trimmed = val.trim();
    return /^#[0-9a-fA-F]{3,8}$/.test(trimmed) ? trimmed : fallback;
}

function getContrastHex(hexcolor: string): string {
    const clean = hexcolor.replace("#", "");
    if (clean.length !== 6) return "#ffffff";
    const r = parseInt(clean.substring(0, 2), 16);
    const g = parseInt(clean.substring(2, 4), 16);
    const b = parseInt(clean.substring(4, 6), 16);
    const yiq = (r * 299 + g * 587 + b * 114) / 1000;
    return yiq >= 128 ? "#000000" : "#ffffff";
}

function mapPartnerRowToBranding(
    row: any,
    base: ResolvedBranding,
    source: "domain" | "instance-default"
): ResolvedBranding {
    const appName = row.app_name || row.name || base.appName;
    return {
        ...base,
        partnerId: row.id ?? null,
        appName,
        portalTitle: row.portal_title || `${appName} Portal`,
        logoUrl: row.logo_url ?? base.logoUrl,
        logoDarkUrl: row.logo_dark_url ?? base.logoDarkUrl,
        faviconUrl: row.favicon_url ?? base.faviconUrl,
        primaryColor: sanitizeHexColor(row.primary_color, base.primaryColor),
        logoSize: Number(row.logo_size) || base.logoSize,
        sidebarBg: sanitizeHexColor(row.sidebar_bg, base.sidebarBg),
        headingFont: row.heading_font || base.headingFont,
        bodyFont: row.body_font || base.bodyFont,
        baseFontSize: Number(row.base_font_size) || base.baseFontSize,
        disableExternalFonts:
            typeof row.disable_external_fonts === "boolean"
                ? row.disable_external_fonts
                : base.disableExternalFonts,
        hidePoweredBy:
            typeof row.hide_powered_by === "boolean"
                ? row.hide_powered_by
                : base.hidePoweredBy,
        poweredByText: row.powered_by_text ?? base.poweredByText,
        loginWelcomeTitle: row.login_welcome_title ?? base.loginWelcomeTitle,
        loginWelcomeSubtitle: row.login_welcome_subtitle ?? base.loginWelcomeSubtitle,
        supportEmail: row.support_email ?? base.supportEmail,
        supportUrl: row.support_url ?? base.supportUrl,
        privacyUrl: row.privacy_url ?? base.privacyUrl,
        termsUrl: row.terms_url ?? base.termsUrl,
        emailSenderName: row.email_sender_name ?? base.emailSenderName,
        emailSenderAddress: row.email_sender_address ?? base.emailSenderAddress,
        reportFooterText: row.report_footer_text ?? base.reportFooterText,
        whiteLabelDomain: row.white_label_domain ?? base.whiteLabelDomain,
        source,
    };
}

const CACHE_TTL_MS = 60_000;
const brandingCache = new Map<string, { value: ResolvedBranding; expiresAt: number }>();

export function invalidateBrandingCache() {
    brandingCache.clear();
}

/**
 * Resolve pre-auth / public branding for a given hostname (custom domain)
 * or fall back to the self-hosted instance default partner -> env -> platform defaults.
 */
export async function resolvePublicBranding(hostname?: string | null): Promise<ResolvedBranding> {
    const host = normalizeHost(hostname);
    const cacheKey = host || "__default__";
    const cached = brandingCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
        return cached.value;
    }

    const base = getEnvDefaults();
    let resolved: ResolvedBranding = base;

    try {
        await ensureMsspTablesExist();
        const db = await getDb();

        if (host) {
            const domainRes = await db.execute(sql`
                SELECT * FROM mssp_partners
                WHERE LOWER(TRIM(white_label_domain)) = ${host}
                LIMIT 1;
            `);
            const domainRow = ((domainRes as any).rows || domainRes)[0];
            if (domainRow) {
                resolved = mapPartnerRowToBranding(domainRow, base, "domain");
                brandingCache.set(cacheKey, { value: resolved, expiresAt: Date.now() + CACHE_TTL_MS });
                return resolved;
            }
        }

        // Fall back to the instance-default partner (used by single-domain self-hosted MSP installs)
        const defaultRes = await db.execute(sql`
            SELECT * FROM mssp_partners
            WHERE is_instance_default = TRUE
            ORDER BY id ASC
            LIMIT 1;
        `);
        const defaultRow = ((defaultRes as any).rows || defaultRes)[0];
        if (defaultRow) {
            resolved = mapPartnerRowToBranding(defaultRow, base, "instance-default");
        }
    } catch (err) {
        // Never block page load if DB is still warming up
        console.warn("[BrandingResolver] Falling back to env/default branding:", (err as any)?.message || err);
    }

    brandingCache.set(cacheKey, { value: resolved, expiresAt: Date.now() + CACHE_TTL_MS });
    return resolved;
}

/**
 * Resolve full 3-tier branding for a client workspace:
 * Platform/Env Default -> Assigned MSP Partner (or Instance Default) -> Client Workspace Overrides
 */
export async function resolveClientBranding(
    clientId?: number | null,
    hostname?: string | null
): Promise<ResolvedBranding> {
    let base = await resolvePublicBranding(hostname);
    if (!clientId || clientId <= 0) return base;

    try {
        await ensureMsspTablesExist();
        const db = await getDb();

        // 1. Check if this client is explicitly assigned to an MSSP partner
        const partnerRes = await db.execute(sql`
            SELECT p.* FROM mssp_partners p
            INNER JOIN mssp_client_assignments a ON a.partner_id = p.id
            WHERE a.client_id = ${clientId}
            ORDER BY a.id ASC
            LIMIT 1;
        `);
        const partnerRow = ((partnerRes as any).rows || partnerRes)[0];
        if (partnerRow) {
            base = mapPartnerRowToBranding(partnerRow, base, "instance-default");
        }

        // 2. Merge client table branding columns
        const [clientRow] = await db
            .select({
                name: clients.name,
                logoUrl: clients.logoUrl,
                brandPrimaryColor: clients.brandPrimaryColor,
                portalTitle: clients.portalTitle,
                sidebarBg: clients.sidebarBg,
                headingFont: clients.headingFont,
                bodyFont: clients.bodyFont,
                baseFontSize: clients.baseFontSize,
            })
            .from(clients)
            .where(eq(clients.id, clientId))
            .limit(1);

        if (clientRow) {
            base = {
                ...base,
                logoUrl: clientRow.logoUrl || base.logoUrl,
                primaryColor: sanitizeHexColor(clientRow.brandPrimaryColor, base.primaryColor),
                portalTitle: clientRow.portalTitle || base.portalTitle,
                sidebarBg: sanitizeHexColor(clientRow.sidebarBg, base.sidebarBg),
                headingFont: clientRow.headingFont || base.headingFont,
                bodyFont: clientRow.bodyFont || base.bodyFont,
                baseFontSize: clientRow.baseFontSize || base.baseFontSize,
            };
        }

        // 3. Merge client_settings.brandingOverrides JSON if present
        const [settingsRow] = await db
            .select({ brandingOverrides: clientSettings.brandingOverrides })
            .from(clientSettings)
            .where(eq(clientSettings.clientId, clientId))
            .limit(1);

        if (settingsRow?.brandingOverrides && typeof settingsRow.brandingOverrides === "object") {
            const ov = settingsRow.brandingOverrides as Record<string, any>;
            base = {
                ...base,
                appName: ov.appName || base.appName,
                portalTitle: ov.portalTitle || base.portalTitle,
                logoUrl: ov.logoUrl !== undefined ? ov.logoUrl : base.logoUrl,
                logoDarkUrl: ov.logoDarkUrl !== undefined ? ov.logoDarkUrl : base.logoDarkUrl,
                faviconUrl: ov.faviconUrl !== undefined ? ov.faviconUrl : base.faviconUrl,
                primaryColor: sanitizeHexColor(ov.primaryColor, base.primaryColor),
                logoSize: Number(ov.logoSize) || base.logoSize,
                sidebarBg: sanitizeHexColor(ov.sidebarBg, base.sidebarBg),
                headingFont: ov.headingFont || base.headingFont,
                bodyFont: ov.bodyFont || base.bodyFont,
                baseFontSize: Number(ov.baseFontSize) || base.baseFontSize,
                disableExternalFonts:
                    typeof ov.disableExternalFonts === "boolean"
                        ? ov.disableExternalFonts
                        : base.disableExternalFonts,
                hidePoweredBy:
                    typeof ov.hidePoweredBy === "boolean"
                        ? ov.hidePoweredBy
                        : base.hidePoweredBy,
                poweredByText: ov.poweredByText !== undefined ? ov.poweredByText : base.poweredByText,
            };
        }
    } catch (err) {
        console.warn("[BrandingResolver] Could not resolve client overrides:", (err as any)?.message || err);
    }

    return base;
}

function escapeHtmlAttr(str: string): string {
    return str
        .replace(/&/g, "&amp;")
        .replace(/"/g, "&quot;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;");
}

function safeJsonForScript(obj: unknown): string {
    return JSON.stringify(obj)
        .replace(/</g, "\\u003c")
        .replace(/>/g, "\\u003e")
        .replace(/&/g, "\\u0026")
        .replace(/\u2028/g, "\\u2028")
        .replace(/\u2029/g, "\\u2029");
}

/**
 * Inject white-label <title>, <link rel="icon">, initial CSS variables, and
 * window.__BRANDING__ directly into dist/index.html at runtime (zero-flash, works on self-hosted Docker).
 */
export function injectWhiteLabelHtml(html: string, branding: ResolvedBranding): string {
    // Only rewrite HTML if non-default branding is active
    if (branding.source === "platform-default") {
        return html;
    }

    let out = html;

    // 1. Replace <title>...</title>
    const safeTitle = escapeHtmlAttr(branding.portalTitle || branding.appName);
    if (/<title>[\s\S]*?<\/title>/i.test(out)) {
        out = out.replace(/<title>[\s\S]*?<\/title>/i, `<title>${safeTitle}</title>`);
    }

    // 2. Build head injection: favicon + CSS vars + window.__BRANDING__
    const primary = sanitizeHexColor(branding.primaryColor, "#3B82F6");
    const sidebar = sanitizeHexColor(branding.sidebarBg, "#020617");
    const sidebarFg = getContrastHex(sidebar);
    const sidebarBorder = sidebarFg === "#ffffff" ? "rgba(255, 255, 255, 0.1)" : "rgba(0, 0, 0, 0.1)";

    const headSnippets: string[] = [];

    if (branding.faviconUrl) {
        const safeFavicon = escapeHtmlAttr(branding.faviconUrl);
        // Strip existing icon links so browser picks the white-label favicon immediately
        out = out.replace(/<link[^>]+rel=["'](?:shortcut )?icon["'][^>]*>/gi, "");
        headSnippets.push(`<link rel="icon" href="${safeFavicon}" />`);
    }

    headSnippets.push(
        `<style id="wl-boot-vars">:root{--primary:${primary};--sidebar:${sidebar};--sidebar-foreground:${sidebarFg};--sidebar-border:${sidebarBorder};}</style>`
    );

    // Only expose public-safe fields to window.__BRANDING__
    const publicPayload = {
        partnerId: branding.partnerId,
        appName: branding.appName,
        portalTitle: branding.portalTitle,
        logoUrl: branding.logoUrl,
        logoDarkUrl: branding.logoDarkUrl,
        faviconUrl: branding.faviconUrl,
        primaryColor: primary,
        logoSize: branding.logoSize,
        sidebarBg: sidebar,
        headingFont: branding.headingFont,
        bodyFont: branding.bodyFont,
        baseFontSize: branding.baseFontSize,
        disableExternalFonts: branding.disableExternalFonts,
        hidePoweredBy: branding.hidePoweredBy,
        poweredByText: branding.poweredByText,
        loginWelcomeTitle: branding.loginWelcomeTitle,
        loginWelcomeSubtitle: branding.loginWelcomeSubtitle,
        supportEmail: branding.supportEmail,
        supportUrl: branding.supportUrl,
        privacyUrl: branding.privacyUrl,
        termsUrl: branding.termsUrl,
        whiteLabelDomain: branding.whiteLabelDomain,
        source: branding.source,
    };

    headSnippets.push(
        `<script id="wl-boot-data">window.__BRANDING__=${safeJsonForScript(publicPayload)};</script>`
    );

    const injection = `\n    ${headSnippets.join("\n    ")}\n  `;
    if (out.includes("</head>")) {
        out = out.replace("</head>", `${injection}</head>`);
    }
    return out;
}
