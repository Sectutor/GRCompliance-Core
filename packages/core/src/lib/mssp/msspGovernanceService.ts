import { promises as dns } from "dns";
import { getDb } from "../../db";
import { clients, clientControls, riskAssessments } from "../../schema";
import { clientSettings } from "../../schema_client_settings";
import { eq, sql } from "drizzle-orm";
import { invalidateBrandingCache } from "../branding/brandingResolver";

export interface ClientSummary {
  clientId: number;
  clientName: string;
  passRate: number;
  totalControls: number;
  implementedControls: number;
  openRisksCount: number;
}

export interface MsspPartnerBranding {
  id: number;
  name: string;
  appName: string;
  portalTitle: string;
  whiteLabelDomain: string | null;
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
  isInstanceDefault: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface MsspPartnerBrandingUpdate {
  name?: string;
  appName?: string | null;
  portalTitle?: string | null;
  whiteLabelDomain?: string | null;
  logoUrl?: string | null;
  logoDarkUrl?: string | null;
  faviconUrl?: string | null;
  primaryColor?: string | null;
  logoSize?: number | null;
  sidebarBg?: string | null;
  headingFont?: string | null;
  bodyFont?: string | null;
  baseFontSize?: number | null;
  disableExternalFonts?: boolean;
  hidePoweredBy?: boolean;
  poweredByText?: string | null;
  loginWelcomeTitle?: string | null;
  loginWelcomeSubtitle?: string | null;
  supportEmail?: string | null;
  supportUrl?: string | null;
  privacyUrl?: string | null;
  termsUrl?: string | null;
  emailSenderName?: string | null;
  emailSenderAddress?: string | null;
  reportFooterText?: string | null;
  isInstanceDefault?: boolean;
}

export interface MsspPartner {
  id: number;
  name: string;
  whiteLabelDomain?: string;
  logoUrl?: string;
  primaryColor?: string;
  createdAt: string;
}

let msspTablesEnsured = false;

export async function ensureMsspTablesExist() {
  if (msspTablesEnsured) return;
  const db = await getDb();
  try {
    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS mssp_partners (
        id SERIAL PRIMARY KEY,
        name VARCHAR(150) NOT NULL,
        white_label_domain VARCHAR(255),
        logo_url TEXT,
        primary_color VARCHAR(20) DEFAULT '#6366f1',
        created_at TIMESTAMP DEFAULT NOW()
      );
    `);

    // Add full white-label columns idempotently for self-hosted and existing DBs
    const alterStatements = [
      sql`ALTER TABLE mssp_partners ADD COLUMN IF NOT EXISTS app_name VARCHAR(150)`,
      sql`ALTER TABLE mssp_partners ADD COLUMN IF NOT EXISTS portal_title VARCHAR(255)`,
      sql`ALTER TABLE mssp_partners ADD COLUMN IF NOT EXISTS logo_dark_url TEXT`,
      sql`ALTER TABLE mssp_partners ADD COLUMN IF NOT EXISTS favicon_url TEXT`,
      sql`ALTER TABLE mssp_partners ADD COLUMN IF NOT EXISTS logo_size INTEGER DEFAULT 100`,
      sql`ALTER TABLE mssp_partners ADD COLUMN IF NOT EXISTS sidebar_bg VARCHAR(20) DEFAULT '#020617'`,
      sql`ALTER TABLE mssp_partners ADD COLUMN IF NOT EXISTS heading_font VARCHAR(100) DEFAULT 'Outfit'`,
      sql`ALTER TABLE mssp_partners ADD COLUMN IF NOT EXISTS body_font VARCHAR(100) DEFAULT 'Inter'`,
      sql`ALTER TABLE mssp_partners ADD COLUMN IF NOT EXISTS base_font_size INTEGER DEFAULT 16`,
      sql`ALTER TABLE mssp_partners ADD COLUMN IF NOT EXISTS disable_external_fonts BOOLEAN DEFAULT FALSE`,
      sql`ALTER TABLE mssp_partners ADD COLUMN IF NOT EXISTS hide_powered_by BOOLEAN DEFAULT FALSE`,
      sql`ALTER TABLE mssp_partners ADD COLUMN IF NOT EXISTS powered_by_text VARCHAR(150)`,
      sql`ALTER TABLE mssp_partners ADD COLUMN IF NOT EXISTS login_welcome_title VARCHAR(255)`,
      sql`ALTER TABLE mssp_partners ADD COLUMN IF NOT EXISTS login_welcome_subtitle TEXT`,
      sql`ALTER TABLE mssp_partners ADD COLUMN IF NOT EXISTS support_email VARCHAR(255)`,
      sql`ALTER TABLE mssp_partners ADD COLUMN IF NOT EXISTS support_url VARCHAR(512)`,
      sql`ALTER TABLE mssp_partners ADD COLUMN IF NOT EXISTS privacy_url VARCHAR(512)`,
      sql`ALTER TABLE mssp_partners ADD COLUMN IF NOT EXISTS terms_url VARCHAR(512)`,
      sql`ALTER TABLE mssp_partners ADD COLUMN IF NOT EXISTS email_sender_name VARCHAR(150)`,
      sql`ALTER TABLE mssp_partners ADD COLUMN IF NOT EXISTS email_sender_address VARCHAR(255)`,
      sql`ALTER TABLE mssp_partners ADD COLUMN IF NOT EXISTS report_footer_text VARCHAR(500)`,
      sql`ALTER TABLE mssp_partners ADD COLUMN IF NOT EXISTS is_instance_default BOOLEAN DEFAULT FALSE`,
      sql`ALTER TABLE mssp_partners ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP DEFAULT NOW()`,
    ];
    for (const stmt of alterStatements) {
      await db.execute(stmt);
    }

    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS mssp_client_assignments (
        id SERIAL PRIMARY KEY,
        partner_id INTEGER NOT NULL,
        client_id INTEGER NOT NULL,
        assigned_at TIMESTAMP DEFAULT NOW(),
        UNIQUE(partner_id, client_id)
      );
    `);
    msspTablesEnsured = true;
  } catch (err) {
    console.error("[MsspGovernanceService] Error creating mssp tables:", err);
  }
}

function mapPartnerRow(row: any): MsspPartnerBranding {
  const name = row.name || "MSP Partner";
  const appName = row.app_name || name;
  return {
    id: Number(row.id),
    name,
    appName,
    portalTitle: row.portal_title || `${appName} Portal`,
    whiteLabelDomain: row.white_label_domain || null,
    logoUrl: row.logo_url || null,
    logoDarkUrl: row.logo_dark_url || null,
    faviconUrl: row.favicon_url || null,
    primaryColor: row.primary_color || "#3B82F6",
    logoSize: Number(row.logo_size) || 100,
    sidebarBg: row.sidebar_bg || "#020617",
    headingFont: row.heading_font || "Outfit",
    bodyFont: row.body_font || "Inter",
    baseFontSize: Number(row.base_font_size) || 16,
    disableExternalFonts: Boolean(row.disable_external_fonts),
    hidePoweredBy: Boolean(row.hide_powered_by),
    poweredByText: row.powered_by_text || null,
    loginWelcomeTitle: row.login_welcome_title || null,
    loginWelcomeSubtitle: row.login_welcome_subtitle || null,
    supportEmail: row.support_email || null,
    supportUrl: row.support_url || null,
    privacyUrl: row.privacy_url || null,
    termsUrl: row.terms_url || null,
    emailSenderName: row.email_sender_name || null,
    emailSenderAddress: row.email_sender_address || null,
    reportFooterText: row.report_footer_text || null,
    isInstanceDefault: Boolean(row.is_instance_default),
    createdAt: row.created_at ? new Date(row.created_at).toISOString() : new Date().toISOString(),
    updatedAt: row.updated_at ? new Date(row.updated_at).toISOString() : new Date().toISOString(),
  };
}

/**
 * List all MSSP partners
 */
export async function listMsspPartners(): Promise<MsspPartnerBranding[]> {
  await ensureMsspTablesExist();
  const db = await getDb();
  const res = await db.execute(sql`SELECT * FROM mssp_partners ORDER BY is_instance_default DESC, id ASC;`);
  const rows = ((res as any).rows || res) as any[];
  return rows.map(mapPartnerRow);
}

/**
 * Fetch a partner's white-label branding configuration (or sensible defaults for partner #1)
 */
export async function getPartnerBranding(partnerId: number): Promise<MsspPartnerBranding> {
  await ensureMsspTablesExist();
  const db = await getDb();
  const res = await db.execute(sql`SELECT * FROM mssp_partners WHERE id = ${partnerId} LIMIT 1;`);
  const row = ((res as any).rows || res)[0];
  if (row) {
    return mapPartnerRow(row);
  }
  const now = new Date().toISOString();
  return {
    id: partnerId,
    name: process.env.BRAND_APP_NAME?.trim() || "GRCompliance",
    appName: process.env.BRAND_APP_NAME?.trim() || "GRCompliance",
    portalTitle: process.env.BRAND_PORTAL_TITLE?.trim() || "GRCompliance Portal",
    whiteLabelDomain: null,
    logoUrl: process.env.BRAND_LOGO_URL?.trim() || null,
    logoDarkUrl: process.env.BRAND_LOGO_DARK_URL?.trim() || null,
    faviconUrl: process.env.BRAND_FAVICON_URL?.trim() || null,
    primaryColor: process.env.BRAND_PRIMARY_COLOR?.trim() || "#3B82F6",
    logoSize: 100,
    sidebarBg: process.env.BRAND_SIDEBAR_BG?.trim() || "#020617",
    headingFont: "Outfit",
    bodyFont: "Inter",
    baseFontSize: 16,
    disableExternalFonts: false,
    hidePoweredBy: false,
    poweredByText: null,
    loginWelcomeTitle: null,
    loginWelcomeSubtitle: null,
    supportEmail: null,
    supportUrl: null,
    privacyUrl: null,
    termsUrl: null,
    emailSenderName: null,
    emailSenderAddress: null,
    reportFooterText: null,
    isInstanceDefault: true,
    createdAt: now,
    updatedAt: now,
  };
}

/**
 * Create or update an MSSP partner's white-label branding.
 * Invalidates the runtime branding cache so pre-auth HTML injection updates immediately.
 */
export async function updatePartnerBranding(
  partnerId: number,
  updates: MsspPartnerBrandingUpdate
): Promise<MsspPartnerBranding> {
  await ensureMsspTablesExist();
  const db = await getDb();

  const existingRes = await db.execute(sql`SELECT * FROM mssp_partners WHERE id = ${partnerId} LIMIT 1;`);
  const existing = ((existingRes as any).rows || existingRes)[0];

  const cleanDomain = updates.whiteLabelDomain
    ? updates.whiteLabelDomain.trim().toLowerCase().replace(/^https?:\/\//, "").split("/")[0].split(":")[0]
    : updates.whiteLabelDomain === "" ? null : undefined;

  if (updates.isInstanceDefault === true) {
    await db.execute(sql`UPDATE mssp_partners SET is_instance_default = FALSE WHERE id != ${partnerId};`);
  }

  if (!existing) {
    const name = updates.name?.trim() || updates.appName?.trim() || "MSP Partner";
    const appName = updates.appName?.trim() || name;
    const portalTitle = updates.portalTitle?.trim() || `${appName} Portal`;
    const inserted = await db.execute(sql`
      INSERT INTO mssp_partners (
        name, app_name, portal_title, white_label_domain,
        logo_url, logo_dark_url, favicon_url,
        primary_color, logo_size, sidebar_bg,
        heading_font, body_font, base_font_size,
        disable_external_fonts, hide_powered_by, powered_by_text,
        login_welcome_title, login_welcome_subtitle,
        support_email, support_url, privacy_url, terms_url,
        email_sender_name, email_sender_address, report_footer_text,
        is_instance_default, updated_at
      ) VALUES (
        ${name}, ${appName}, ${portalTitle}, ${cleanDomain ?? null},
        ${updates.logoUrl ?? null}, ${updates.logoDarkUrl ?? null}, ${updates.faviconUrl ?? null},
        ${updates.primaryColor || "#3B82F6"}, ${updates.logoSize ?? 100}, ${updates.sidebarBg || "#020617"},
        ${updates.headingFont || "Outfit"}, ${updates.bodyFont || "Inter"}, ${updates.baseFontSize ?? 16},
        ${updates.disableExternalFonts ?? false}, ${updates.hidePoweredBy ?? false}, ${updates.poweredByText ?? null},
        ${updates.loginWelcomeTitle ?? null}, ${updates.loginWelcomeSubtitle ?? null},
        ${updates.supportEmail ?? null}, ${updates.supportUrl ?? null}, ${updates.privacyUrl ?? null}, ${updates.termsUrl ?? null},
        ${updates.emailSenderName ?? null}, ${updates.emailSenderAddress ?? null}, ${updates.reportFooterText ?? null},
        ${updates.isInstanceDefault ?? true}, NOW()
      )
      RETURNING *;
    `);
    invalidateBrandingCache();
    return mapPartnerRow(((inserted as any).rows || inserted)[0]);
  }

  const merged = {
    name: updates.name !== undefined ? (updates.name.trim() || existing.name) : existing.name,
    appName: updates.appName !== undefined ? (updates.appName?.trim() || null) : existing.app_name,
    portalTitle: updates.portalTitle !== undefined ? (updates.portalTitle?.trim() || null) : existing.portal_title,
    whiteLabelDomain: cleanDomain !== undefined ? cleanDomain : existing.white_label_domain,
    logoUrl: updates.logoUrl !== undefined ? updates.logoUrl : existing.logo_url,
    logoDarkUrl: updates.logoDarkUrl !== undefined ? updates.logoDarkUrl : existing.logo_dark_url,
    faviconUrl: updates.faviconUrl !== undefined ? updates.faviconUrl : existing.favicon_url,
    primaryColor: updates.primaryColor !== undefined ? (updates.primaryColor || "#3B82F6") : existing.primary_color,
    logoSize: updates.logoSize !== undefined ? (updates.logoSize ?? 100) : existing.logo_size,
    sidebarBg: updates.sidebarBg !== undefined ? (updates.sidebarBg || "#020617") : existing.sidebar_bg,
    headingFont: updates.headingFont !== undefined ? (updates.headingFont || "Outfit") : existing.heading_font,
    bodyFont: updates.bodyFont !== undefined ? (updates.bodyFont || "Inter") : existing.body_font,
    baseFontSize: updates.baseFontSize !== undefined ? (updates.baseFontSize ?? 16) : existing.base_font_size,
    disableExternalFonts: updates.disableExternalFonts !== undefined ? updates.disableExternalFonts : existing.disable_external_fonts,
    hidePoweredBy: updates.hidePoweredBy !== undefined ? updates.hidePoweredBy : existing.hide_powered_by,
    poweredByText: updates.poweredByText !== undefined ? (updates.poweredByText?.trim() || null) : existing.powered_by_text,
    loginWelcomeTitle: updates.loginWelcomeTitle !== undefined ? (updates.loginWelcomeTitle?.trim() || null) : existing.login_welcome_title,
    loginWelcomeSubtitle: updates.loginWelcomeSubtitle !== undefined ? (updates.loginWelcomeSubtitle?.trim() || null) : existing.login_welcome_subtitle,
    supportEmail: updates.supportEmail !== undefined ? (updates.supportEmail?.trim() || null) : existing.support_email,
    supportUrl: updates.supportUrl !== undefined ? (updates.supportUrl?.trim() || null) : existing.support_url,
    privacyUrl: updates.privacyUrl !== undefined ? (updates.privacyUrl?.trim() || null) : existing.privacy_url,
    termsUrl: updates.termsUrl !== undefined ? (updates.termsUrl?.trim() || null) : existing.terms_url,
    emailSenderName: updates.emailSenderName !== undefined ? (updates.emailSenderName?.trim() || null) : existing.email_sender_name,
    emailSenderAddress: updates.emailSenderAddress !== undefined ? (updates.emailSenderAddress?.trim() || null) : existing.email_sender_address,
    reportFooterText: updates.reportFooterText !== undefined ? (updates.reportFooterText?.trim() || null) : existing.report_footer_text,
    isInstanceDefault: updates.isInstanceDefault !== undefined ? updates.isInstanceDefault : existing.is_instance_default,
  };

  const updated = await db.execute(sql`
    UPDATE mssp_partners
    SET
      name = ${merged.name},
      app_name = ${merged.appName},
      portal_title = ${merged.portalTitle},
      white_label_domain = ${merged.whiteLabelDomain},
      logo_url = ${merged.logoUrl},
      logo_dark_url = ${merged.logoDarkUrl},
      favicon_url = ${merged.faviconUrl},
      primary_color = ${merged.primaryColor},
      logo_size = ${merged.logoSize},
      sidebar_bg = ${merged.sidebarBg},
      heading_font = ${merged.headingFont},
      body_font = ${merged.bodyFont},
      base_font_size = ${merged.baseFontSize},
      disable_external_fonts = ${merged.disableExternalFonts},
      hide_powered_by = ${merged.hidePoweredBy},
      powered_by_text = ${merged.poweredByText},
      login_welcome_title = ${merged.loginWelcomeTitle},
      login_welcome_subtitle = ${merged.loginWelcomeSubtitle},
      support_email = ${merged.supportEmail},
      support_url = ${merged.supportUrl},
      privacy_url = ${merged.privacyUrl},
      terms_url = ${merged.termsUrl},
      email_sender_name = ${merged.emailSenderName},
      email_sender_address = ${merged.emailSenderAddress},
      report_footer_text = ${merged.reportFooterText},
      is_instance_default = ${merged.isInstanceDefault},
      updated_at = NOW()
    WHERE id = ${partnerId}
    RETURNING *;
  `);

  invalidateBrandingCache();
  return mapPartnerRow(((updated as any).rows || updated)[0]);
}

/**
 * Cascade a partner's branding settings to all managed clients (or a specific list of clientIds).
 */
export async function applyPartnerBrandingToClients(
  partnerId: number,
  targetClientIds?: number[]
): Promise<{ updatedCount: number; clientIds: number[] }> {
  await ensureMsspTablesExist();
  const db = await getDb();
  const partner = await getPartnerBranding(partnerId);

  let clientIds = targetClientIds && targetClientIds.length > 0 ? targetClientIds : [];
  if (clientIds.length === 0) {
    const assignmentsRes = await db.execute(sql`
      SELECT client_id FROM mssp_client_assignments WHERE partner_id = ${partnerId};
    `);
    const rows = ((assignmentsRes as any).rows || assignmentsRes) as any[];
    clientIds = rows.map((r) => Number(r.client_id));
  }
  if (clientIds.length === 0) {
    const allClients = await db.select({ id: clients.id }).from(clients);
    clientIds = allClients.map((c) => c.id);
  }

  const overridesPayload = {
    appName: partner.appName,
    portalTitle: partner.portalTitle,
    logoUrl: partner.logoUrl,
    logoDarkUrl: partner.logoDarkUrl,
    faviconUrl: partner.faviconUrl,
    primaryColor: partner.primaryColor,
    logoSize: partner.logoSize,
    sidebarBg: partner.sidebarBg,
    headingFont: partner.headingFont,
    bodyFont: partner.bodyFont,
    baseFontSize: partner.baseFontSize,
    disableExternalFonts: partner.disableExternalFonts,
    hidePoweredBy: partner.hidePoweredBy,
    poweredByText: partner.poweredByText,
  };

  let updatedCount = 0;
  for (const cid of clientIds) {
    await db
      .update(clients)
      .set({
        logoUrl: partner.logoUrl,
        brandPrimaryColor: partner.primaryColor,
        brandSecondaryColor: partner.sidebarBg,
        sidebarBg: partner.sidebarBg,
        headingFont: partner.headingFont,
        bodyFont: partner.bodyFont,
        baseFontSize: partner.baseFontSize,
        portalTitle: partner.portalTitle,
      })
      .where(eq(clients.id, cid));

    const existingSettings = await db
      .select({ id: clientSettings.id, brandingOverrides: clientSettings.brandingOverrides })
      .from(clientSettings)
      .where(eq(clientSettings.clientId, cid))
      .limit(1);

    if (existingSettings[0]) {
      const mergedOverrides = {
        ...((existingSettings[0].brandingOverrides as Record<string, any>) || {}),
        ...overridesPayload,
      };
      await db
        .update(clientSettings)
        .set({ brandingOverrides: mergedOverrides, updatedAt: new Date() })
        .where(eq(clientSettings.clientId, cid));
    } else {
      await db.insert(clientSettings).values({
        clientId: cid,
        brandingOverrides: overridesPayload,
        featureFlags: {},
        customSettings: {},
        version: 1,
      });
    }
    updatedCount++;
  }

  invalidateBrandingCache();
  return { updatedCount, clientIds };
}

/**
 * Verify DNS resolution (A / AAAA / CNAME) for an MSP custom white-label domain.
 */
export async function verifyCustomDomainDns(domain: string): Promise<{
  domain: string;
  reachable: boolean;
  cnameRecords: string[];
  aRecords: string[];
  error?: string;
}> {
  const clean = domain.trim().toLowerCase().replace(/^https?:\/\//, "").split("/")[0].split(":")[0];
  if (!clean || !/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(clean)) {
    return { domain: clean, reachable: false, cnameRecords: [], aRecords: [], error: "Invalid domain format" };
  }

  const cnameRecords: string[] = [];
  const aRecords: string[] = [];
  try {
    const cnames = await dns.resolveCname(clean);
    cnameRecords.push(...cnames);
  } catch {
    // No CNAME is fine if an A record is configured directly
  }
  try {
    const ips = await dns.resolve4(clean);
    aRecords.push(...ips);
  } catch {
    // Ignore if only CNAME or unresolved
  }

  const reachable = cnameRecords.length > 0 || aRecords.length > 0;
  return {
    domain: clean,
    reachable,
    cnameRecords,
    aRecords,
    error: reachable ? undefined : "No A or CNAME DNS records found yet for this domain.",
  };
}

/**
 * Create a new MSSP / GRC Partner Account
 */
export async function createMsspPartner(
  name: string,
  whiteLabelDomain?: string
): Promise<MsspPartner> {
  await ensureMsspTablesExist();
  const db = await getDb();

  const res = await db.execute(sql`
    INSERT INTO mssp_partners (name, app_name, portal_title, white_label_domain)
    VALUES (${name}, ${name}, ${`${name} Portal`}, ${whiteLabelDomain || null})
    RETURNING id, name, white_label_domain as "whiteLabelDomain", created_at as "createdAt";
  `);

  invalidateBrandingCache();
  const row = (res.rows || res)[0] as any;
  return {
    id: row.id,
    name: row.name,
    whiteLabelDomain: row.whiteLabelDomain,
    createdAt: new Date(row.createdAt).toISOString(),
  };
}

/**
 * Assign a client organization to an MSSP partner
 */
export async function assignClientToPartner(partnerId: number, clientId: number) {
  await ensureMsspTablesExist();
  const db = await getDb();

  await db.execute(sql`
    INSERT INTO mssp_client_assignments (partner_id, client_id)
    VALUES (${partnerId}, ${clientId})
    ON CONFLICT (partner_id, client_id) DO NOTHING;
  `);
  invalidateBrandingCache();
}

/**
 * Compute multi-tenant portfolio risk & compliance rollup across all partner clients
 */
export async function getMsspPortfolioRollup(partnerId: number) {
  const clientSummaries: ClientSummary[] = [];

  await ensureMsspTablesExist();
  const db = await getDb();

  // 1. Fetch assigned clients
  const assignmentsRes = await db.execute(sql`
    SELECT client_id FROM mssp_client_assignments WHERE partner_id = ${partnerId};
  `);
  const assignedRows = (assignmentsRes.rows || assignmentsRes) as any[];
  let clientIds = assignedRows.map((r) => r.client_id);

  // If no specific assignments yet, default to all active clients for demonstration
  if (clientIds.length === 0) {
    const allClients = await db.select({ id: clients.id }).from(clients);
    clientIds = allClients.map((c) => c.id);
  }

  if (clientIds.length === 0) {
    return {
      partnerId,
      totalClients: 0,
      averagePassRate: 100,
      totalControlsAssessed: 0,
      totalOpenRisks: 0,
      clientSummaries,
    };
  }

  // 2. Fetch client details & controls stats per client
  let aggregatePassRateSum = 0;
  let totalControlsAssessed = 0;

  for (const cId of clientIds) {
    const [clientObj] = await db.select().from(clients).where(eq(clients.id, cId));

    const ctrlRows = await db
      .select({ id: clientControls.id, status: clientControls.status })
      .from(clientControls)
      .where(eq(clientControls.clientId, cId));

    const totalCtrls = ctrlRows.length;
    const implemented = ctrlRows.filter((c) => c.status === "implemented").length;
    const passRate = totalCtrls > 0 ? Math.round((implemented / totalCtrls) * 100) : 100;

    const riskRows = await db
      .select({ id: riskAssessments.id })
      .from(riskAssessments)
      .where(eq(riskAssessments.clientId, cId));

    aggregatePassRateSum += passRate;
    totalControlsAssessed += totalCtrls;

    clientSummaries.push({
      clientId: cId,
      clientName: clientObj?.name || `Client #${cId}`,
      passRate,
      totalControls: totalCtrls,
      implementedControls: implemented,
      openRisksCount: riskRows.length,
    });
  }

  const averagePassRate =
    clientSummaries.length > 0 ? Math.round(aggregatePassRateSum / clientSummaries.length) : 100;

  return {
    partnerId,
    totalClients: clientSummaries.length,
    averagePassRate,
    totalControlsAssessed,
    clientSummaries,
    timestamp: new Date().toISOString(),
  };
}
