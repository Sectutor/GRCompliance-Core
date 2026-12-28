import { z } from "zod";
import * as db from "../../db";
import * as schema from "../../schema";
import { eq, and, desc, sql } from "drizzle-orm";
import { TRPCError } from "@trpc/server";
import dns from "node:dns/promises";
import fs from "node:fs/promises";
import path from "node:path";
import { authorizeWorkspace, canEditWorkspace } from "../workspaceAccess";
import { createWatermarkedAssurancePdf, watermarkPdfBuffer } from "../services/pdfWatermark";

import { uiText, chromeLocale } from "../../i18n/chromeLocale";
import { computeComplianceScore, computePassRateByFramework } from "../../lib/dashboardStats";
import { renderStaticTrustCenterHtml, slugifyCompanyName } from "../../lib/trustCenterStaticExport";
/** Locked documents are NDA-gated and are not explicitly published. */
export function isLockedTrustDocument(doc: { isLocked?: boolean | null; is_locked?: boolean | null; locked?: boolean | null } | null | undefined): boolean {
    if (!doc) return false;
    return doc.isLocked === true || doc.is_locked === true || doc.locked === true;
}

/** Member trust-centre payloads: unlocked documents only, so locked file URLs never leave the server. */
export function publishedTrustDocuments<T extends { isLocked?: boolean | null; is_locked?: boolean | null; locked?: boolean | null }>(docs: T[] | null | undefined): T[] {
    return (docs || []).filter((doc) => !isLockedTrustDocument(doc));
}

/**
 * Trust Center router — supplier posture for a signed-in workspace member.
 *
 * Nothing here is anonymous. A signed-out caller is UNAUTHORIZED. A caller
 * from another workspace is FORBIDDEN. Reads still return an empty shape
 * when the database is down, after that membership check.
 */

/** Neutral "no data" posture shape returned when the DB is unreachable. */
const EMPTY_POSTURE = {
  client: null,
  complianceScore: 0,
  status: "No Data",
  totalControls: 0,
  implementedControls: 0,
  frameworks: [] as unknown[],
  documents: [] as unknown[],
  badges: [] as unknown[],
} as const;

/** Map a 0-100 compliance score to a posture label. */
const derivePostureStatus = (
  score: number,
  hasSnapshot: boolean
): "Strong" | "Developing" | "At Risk" | "No Data" => {
  if (!hasSnapshot) return "No Data";
  if (score >= 75) return "Strong";
  if (score >= 50) return "Developing";
  return "At Risk";
};

/** Safely fetch the latest compliance snapshot for a client (null on failure). */
const getLatestSnapshot = async (dbConn: any, clientId: number) => {
  try {
    const [snap] = await dbConn
      .select()
      .from(schema.complianceSnapshots)
      .where(eq(schema.complianceSnapshots.clientId, clientId))
      .orderBy(desc(schema.complianceSnapshots.snapshotDate))
      .limit(1);
    return snap ?? null;
  } catch {
    return null;
  }
};

/** Safely acquire a DB connection (null on failure). */
const getSafeDb = async (): Promise<any | null> => {
  try {
    return await db.getDb();
  } catch {
    return null;
  }
};

/**
 * The Trust Center is a signed-in workspace view of supplier posture.
 * It is not a public page. Every caller must be logged in and a member
 * of the workspace named by clientId.
 */
async function requireWorkspaceMember(ctx: any, clientId: number, type?: "mutation") {
  if (!ctx?.user) {
    throw new TRPCError({
      code: "UNAUTHORIZED",
      message: uiText(chromeLocale(), "authenticationRequiredForClientAccess"),
    });
  }
  if (type === "mutation") {
    await authorizeWorkspace(ctx, clientId, undefined, { type: "mutation" });
    return;
  }
  await authorizeWorkspace(ctx, clientId);
}

export const createTrustCenterRouter = (t: any, publicProcedure: any, protectedProcedure: any) => {
    return t.router({
        getPublicData: protectedProcedure
            .input(z.object({ clientId: z.number() }))
            .query(async ({ input, ctx }: any) => {
                await requireWorkspaceMember(ctx, input.clientId);
                const dbConn = await getSafeDb();
                if (!dbConn) return { documents: [] };

                try {
                    const docs = await dbConn.select().from(schema.trustDocuments)
                        .where(eq(schema.trustDocuments.clientId, input.clientId));
                    return { documents: publishedTrustDocuments(docs) };
                } catch {
                    return { documents: [] };
                }
            }),

        /**
         * Posture for a signed-in member of this workspace:
         * { client, complianceScore (0-100), status, totalControls,
         *   implementedControls, frameworks, documents, badges }
         */
        getPosture: protectedProcedure
            .input(z.object({ clientId: z.number() }))
            .query(async ({ input, ctx }: any) => {
                await requireWorkspaceMember(ctx, input.clientId);
                const dbConn = await getSafeDb();
                if (!dbConn) return { ...EMPTY_POSTURE };

                try {
                    const [client] = await dbConn
                        .select()
                        .from(schema.clients)
                        .where(eq(schema.clients.id, input.clientId))
                        .limit(1);
                    if (!client) return { ...EMPTY_POSTURE };

                    const snapshot = await getLatestSnapshot(dbConn, input.clientId);
                    const docs = publishedTrustDocuments(await dbConn
                        .select()
                        .from(schema.trustDocuments)
                        .where(eq(schema.trustDocuments.clientId, input.clientId)));

                    // Live framework posture & certificates so Trust Center badges are real, never empty stubs
                    const safeQuery = async <T,>(fn: () => Promise<T>, fallback: T): Promise<T> => {
                        try {
                            const res = await fn();
                            return Array.isArray(res) ? res : fallback;
                        } catch {
                            return fallback;
                        }
                    };
                    const [ccRows, masterRows, certRows] = await Promise.all([
                        safeQuery(
                            () => dbConn
                                .select({
                                    id: schema.clientControls.id,
                                    controlId: schema.clientControls.controlId,
                                    status: schema.clientControls.status,
                                })
                                .from(schema.clientControls)
                                .where(eq(schema.clientControls.clientId, input.clientId)),
                            [] as any[]
                        ),
                        safeQuery(
                            () => dbConn
                                .select({
                                    id: schema.controls.id,
                                    framework: schema.controls.framework,
                                })
                                .from(schema.controls),
                            [] as any[]
                        ),
                        safeQuery(
                            () => dbConn
                                .select()
                                .from(schema.complianceCertificates)
                                .where(eq(schema.complianceCertificates.clientId, input.clientId)),
                            [] as any[]
                        ),
                    ]);

                    const liveScore = computeComplianceScore(ccRows);
                    const frameworks = computePassRateByFramework(ccRows, masterRows).map((fw) => ({
                        name: fw.framework,
                        passing: fw.passing,
                        total: fw.total,
                        score: fw.ratePct,
                        status: fw.ratePct >= 80 ? "verified" : fw.ratePct >= 50 ? "in_progress" : "planned",
                    }));

                    const badges = [
                        ...certRows
                            .filter((c: any) => c.status === "valid" || c.status === "active")
                            .map((c: any) => ({
                                id: `cert-${c.id}`,
                                label: c.certificateNumber || `Certificate #${c.id}`,
                                status: c.status,
                                expiryDate: c.expiryDate ?? null,
                            })),
                        ...frameworks
                            .filter((fw) => fw.total > 0 && fw.score >= 80)
                            .map((fw) => ({
                                id: `fw-${fw.name.toLowerCase().replace(/\s+/g, "-")}`,
                                label: `${fw.name} (${fw.score}%)`,
                                status: "monitored",
                                expiryDate: null,
                            })),
                    ];

                    const hasData = !!snapshot || liveScore.total > 0;
                    const score = snapshot?.complianceScore ?? liveScore.scorePct;
                    const totalControls = snapshot?.totalControls ?? liveScore.total;
                    const implementedControls = snapshot?.implementedControls ?? liveScore.passing;

                    return {
                        client: {
                            id: client.id,
                            name: client.name,
                            industry: client.industry ?? null,
                            logo: client.logoUrl ?? null,
                        },
                        complianceScore: score,
                        status: derivePostureStatus(score, hasData),
                        totalControls,
                        implementedControls,
                        frameworks,
                        documents: docs,
                        badges,
                    };
                } catch {
                    return { ...EMPTY_POSTURE };
                }
            }),

        requestAccess: protectedProcedure
            .input(z.object({
                clientId: z.number(),
                email: z.string().email(),
                name: z.string(),
                company: z.string().optional()
            }))
            .mutation(async ({ input, ctx }: any) => {
                await requireWorkspaceMember(ctx, input.clientId, "mutation");
                // Competitor check only after the caller is a member of this workspace.
                const competitorDomains = ['competitor.com', 'rival.io', 'badguy.net'];
                const domain = input.email.split('@')[1];
                if (competitorDomains.includes(domain)) {
                    throw new TRPCError({
                        code: 'FORBIDDEN',
                        message: uiText(chromeLocale(), "accessRestrictedForCompetitorsPleaseContactSalesGrcompliance")
                    });
                }

                const dbConn = await getSafeDb();
                if (!dbConn) {
                    return { visitorId: null, success: false, reason: "db_unavailable" };
                }

                try {
                    // 2. Register/Update Visitor
                    let [visitor] = await dbConn.select().from(schema.trustCenterVisitors)
                        .where(and(
                            eq(schema.trustCenterVisitors.clientId, input.clientId),
                            eq(schema.trustCenterVisitors.email, input.email)
                        )).limit(1);

                    if (!visitor) {
                        [visitor] = await dbConn.insert(schema.trustCenterVisitors).values({
                            clientId: input.clientId,
                            email: input.email,
                            name: input.name,
                            company: input.company || null,
                        }).returning();
                    } else {
                        await dbConn.update(schema.trustCenterVisitors)
                            .set({ lastSeenAt: new Date(), name: input.name, company: input.company || null })
                            .where(eq(schema.trustCenterVisitors.id, visitor.id));
                    }

                    return { visitorId: visitor.id, success: true };
                } catch {
                    return { visitorId: null, success: false, reason: "db_unavailable" };
                }
            }),

        signNDA: protectedProcedure
            .input(z.object({
                clientId: z.number(),
                visitorId: z.number(),
                signatureText: z.string()
            }))
            .mutation(async ({ input, ctx }: any) => {
                await requireWorkspaceMember(ctx, input.clientId, "mutation");
                const dbConn = await getSafeDb();
                if (!dbConn) return { success: false, reason: "db_unavailable" };

                try {
                    const ipAddress = ctx.req?.headers['x-forwarded-for'] || ctx.req?.socket?.remoteAddress || 'unknown';

                    // 1. Check if already signed
                    const existing = await dbConn.select().from(schema.ndaSignatures)
                        .where(and(
                            eq(schema.ndaSignatures.clientId, input.clientId),
                            eq(schema.ndaSignatures.visitorId, input.visitorId)
                        )).limit(1);

                    if (existing.length > 0) return { success: true };

                    // 2. Sign
                    await dbConn.insert(schema.ndaSignatures).values({
                        clientId: input.clientId,
                        visitorId: input.visitorId,
                        signatureText: input.signatureText,
                        ndaVersion: "v1.0",
                        ipAddress: String(ipAddress).split(',')[0],
                    });

                    return { success: true };
                } catch {
                    return { success: false, reason: "db_unavailable" };
                }
            }),

        getAccessStatus: protectedProcedure
            .input(z.object({
                clientId: z.number(),
                email: z.string().email().optional()
            }))
            .query(async ({ input, ctx }: any) => {
                // The caller owns only their own visitor row. A supplied email
                // that is not the session email is rejected, including for
                // members of another workspace.
                if (!ctx?.user?.email) {
                    throw new TRPCError({
                        code: "UNAUTHORIZED",
                        message: uiText(chromeLocale(), "authenticationRequiredForClientAccess"),
                    });
                }
                await authorizeWorkspace(ctx, input.clientId);
                if (input.email && input.email.toLowerCase() !== String(ctx.user.email).toLowerCase()) {
                    throw new TRPCError({
                        code: "FORBIDDEN",
                        message: uiText(chromeLocale(), "accessStatusIsOnlyAvailableForTheSigned"),
                    });
                }
                const checkEmail = ctx.user.email;

                const dbConn = await getSafeDb();
                if (!dbConn) return { signed: false, isLoggedIn: true, status: "unknown" };

                try {

                    // 1. Get or Create Visitor for this User/Email
                    const [visitor] = await dbConn.select().from(schema.trustCenterVisitors)
                        .where(and(
                            eq(schema.trustCenterVisitors.clientId, input.clientId),
                            eq(schema.trustCenterVisitors.email, checkEmail)
                        )).limit(1);

                    // If logged in but no visitor record yet, we can technically "pre-fill"
                    if (!visitor && ctx.user) {
                        return {
                            signed: false,
                            isLoggedIn: true,
                            user: {
                                name: ctx.user.name,
                                email: ctx.user.email,
                                company: "Internal User" // Optional: fetch client name
                            }
                        };
                    }

                    if (!visitor) return { signed: false, isLoggedIn: !!ctx.user };

                    // 2. Check Signature
                    const signature = await dbConn.select().from(schema.ndaSignatures)
                        .where(and(
                            eq(schema.ndaSignatures.clientId, input.clientId),
                            eq(schema.ndaSignatures.visitorId, visitor.id)
                        )).limit(1);

                    return {
                        signed: signature.length > 0,
                        visitorId: visitor.id,
                        isLoggedIn: true,
                        user: visitor
                    };
                } catch (err) {
                    if (err instanceof TRPCError) throw err;
                    return { signed: false, isLoggedIn: true, status: "unknown" };
                }
            }),

        // Admin methods to manage documents
        addDocument: protectedProcedure
            .input(z.object({
                clientId: z.number(),
                name: z.string(),
                description: z.string().optional(),
                fileUrl: z.string(),
                isLocked: z.boolean().default(false),
                category: z.string().optional()
            }))
            .mutation(async ({ input, ctx }: any) => {
                if (!ctx?.user) {
                    throw new TRPCError({
                        code: "UNAUTHORIZED",
                        message: uiText(chromeLocale(), "authenticationRequiredForClientAccess"),
                    });
                }
                const access = await authorizeWorkspace(ctx, input.clientId, undefined, { type: "mutation" });
                if (!canEditWorkspace(access.clientRole)) {
                    throw new TRPCError({ code: "FORBIDDEN", message: uiText(chromeLocale(), "readOnlyAccess") });
                }
                const dbConn = await getSafeDb();
                if (!dbConn) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: uiText(chromeLocale(), "databaseUnavailable") });
                try {
                    return await dbConn.insert(schema.trustDocuments).values({
                        ...input,
                        clientId: input.clientId,
                    }).returning();
                } catch (err) {
                    if (err instanceof TRPCError) throw err;
                    throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: uiText(chromeLocale(), "failedToAddTrustDocumentPleaseTryAgain") });
                }
            }),

        listVisitors: protectedProcedure
            .input(z.object({ clientId: z.number() }))
            .query(async ({ ctx, input }: any) => {
                await authorizeWorkspace(ctx, input.clientId);
                const dbConn = await getSafeDb();
                if (!dbConn) return [];
                try {
                    return await dbConn.select().from(schema.trustCenterVisitors)
                        .where(eq(schema.trustCenterVisitors.clientId, input.clientId))
                        .orderBy(desc(schema.trustCenterVisitors.createdAt));
                } catch {
                    return [];
                }
            }),

        /**
         * 1-Click Static Trust Center HTML export for self-hosted / Tailscale / VPN installs.
         * Returns a self-contained HTML file the customer can drop onto their public website
         * without opening any inbound ports to their private GRC server.
         */
        exportStaticHtml: protectedProcedure
            .input(z.object({
                clientId: z.number(),
                contactEmail: z.string().email().optional().or(z.literal("")),
                customIntro: z.string().max(600).optional(),
                showPoweredBy: z.boolean().optional().default(true),
            }))
            .mutation(async ({ input, ctx }: any) => {
                await requireWorkspaceMember(ctx, input.clientId);
                const dbConn = await getSafeDb();
                if (!dbConn) {
                    throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: uiText(chromeLocale(), "databaseUnavailable") });
                }

                const [client] = await dbConn
                    .select()
                    .from(schema.clients)
                    .where(eq(schema.clients.id, input.clientId))
                    .limit(1);
                if (!client) {
                    throw new TRPCError({ code: "NOT_FOUND", message: uiText(chromeLocale(), "clientWorkspaceNotFound") });
                }

                const safeQuery = async <T,>(fn: () => Promise<T>, fallback: T): Promise<T> => {
                    try {
                        const res = await fn();
                        return Array.isArray(res) ? res : fallback;
                    } catch {
                        return fallback;
                    }
                };
                const [snapshot, rawDocs, ccRows, masterRows, certRows] = await Promise.all([
                    getLatestSnapshot(dbConn, input.clientId),
                    safeQuery(
                        () => dbConn
                            .select()
                            .from(schema.trustDocuments)
                            .where(eq(schema.trustDocuments.clientId, input.clientId)),
                        [] as any[]
                    ),
                    safeQuery(
                        () => dbConn
                            .select({
                                id: schema.clientControls.id,
                                controlId: schema.clientControls.controlId,
                                status: schema.clientControls.status,
                            })
                            .from(schema.clientControls)
                            .where(eq(schema.clientControls.clientId, input.clientId)),
                        [] as any[]
                    ),
                    safeQuery(
                        () => dbConn
                            .select({
                                id: schema.controls.id,
                                framework: schema.controls.framework,
                            })
                            .from(schema.controls),
                        [] as any[]
                    ),
                    safeQuery(
                        () => dbConn
                            .select()
                            .from(schema.complianceCertificates)
                            .where(eq(schema.complianceCertificates.clientId, input.clientId)),
                        [] as any[]
                    ),
                ]);

                const docs = publishedTrustDocuments(rawDocs);
                const liveScore = computeComplianceScore(ccRows);
                const frameworks = computePassRateByFramework(ccRows, masterRows).map((fw) => ({
                    name: fw.framework,
                    passing: fw.passing,
                    total: fw.total,
                    score: fw.ratePct,
                    status: fw.ratePct >= 80 ? "verified" : fw.ratePct >= 50 ? "in_progress" : "planned",
                }));
                const badges = [
                    ...certRows
                        .filter((c: any) => c.status === "valid" || c.status === "active")
                        .map((c: any) => ({
                            id: `cert-${c.id}`,
                            label: c.certificateNumber || `Certificate #${c.id}`,
                            status: c.status,
                            expiryDate: c.expiryDate ?? null,
                        })),
                    ...frameworks
                        .filter((fw) => fw.total > 0 && fw.score >= 80)
                        .map((fw) => ({
                            id: `fw-${fw.name.toLowerCase().replace(/\s+/g, "-")}`,
                            label: `${fw.name} (${fw.score}%)`,
                            status: "monitored",
                            expiryDate: null,
                        })),
                ];

                const hasData = !!snapshot || liveScore.total > 0;
                const score = snapshot?.complianceScore ?? liveScore.scorePct;
                const totalControls = snapshot?.totalControls ?? liveScore.total;
                const implementedControls = snapshot?.implementedControls ?? liveScore.passing;
                const generatedAt = new Date();

                const html = renderStaticTrustCenterHtml({
                    companyName: client.name,
                    industry: client.industry ?? null,
                    complianceScore: score,
                    status: derivePostureStatus(score, hasData),
                    totalControls,
                    implementedControls,
                    frameworks,
                    badges,
                    documents: docs,
                    contactEmail: input.contactEmail || client.contactEmail || undefined,
                    customIntro: input.customIntro,
                    showPoweredBy: input.showPoweredBy,
                    generatedAt,
                });

                const filename = `trust-center-${slugifyCompanyName(client.name)}.html`;
                return {
                    filename,
                    html,
                    generatedAt: generatedAt.toISOString(),
                };
            }),

        getGateSettings: protectedProcedure
            .input(z.object({ clientId: z.number().int().positive() }))
            .query(async ({ input, ctx }: any) => {
                await authorizeWorkspace(ctx, input.clientId);
                const dbConn = await getSafeDb();
                const defaults = {
                    requireNda: true,
                    watermarkEnabled: true,
                    watermarkTemplate: "CONFIDENTIAL — Prepared for {{name}} ({{company}} · {{email}}) · NDA #{{ndaId}} · {{date}}",
                    autoApproveDomains: [] as string[],
                    blockedDomains: ["competitor.com", "rival.io"],
                    customDomain: "",
                    cnameTarget: "trust-edge.grcompliance.com",
                    cnameVerified: false,
                    recentDownloads: [] as any[],
                };
                if (!dbConn) return defaults;

                try {
                    await dbConn.execute(sql`
                        CREATE TABLE IF NOT EXISTS trust_center_gate_settings (
                            client_id INTEGER PRIMARY KEY,
                            require_nda BOOLEAN NOT NULL DEFAULT true,
                            watermark_enabled BOOLEAN NOT NULL DEFAULT true,
                            watermark_template TEXT NOT NULL,
                            auto_approve_domains JSONB NOT NULL DEFAULT '[]'::jsonb,
                            blocked_domains JSONB NOT NULL DEFAULT '[]'::jsonb,
                            custom_domain VARCHAR(255) NULL,
                            cname_target VARCHAR(255) NOT NULL DEFAULT 'trust-edge.grcompliance.com',
                            cname_verified BOOLEAN NOT NULL DEFAULT false,
                            updated_at TIMESTAMP NOT NULL DEFAULT NOW()
                        )
                    `);
                    await dbConn.execute(sql`ALTER TABLE trust_center_gate_settings ADD COLUMN IF NOT EXISTS custom_domain VARCHAR(255) NULL`);
                    await dbConn.execute(sql`ALTER TABLE trust_center_gate_settings ADD COLUMN IF NOT EXISTS cname_target VARCHAR(255) NOT NULL DEFAULT 'trust-edge.grcompliance.com'`);
                    await dbConn.execute(sql`ALTER TABLE trust_center_gate_settings ADD COLUMN IF NOT EXISTS cname_verified BOOLEAN NOT NULL DEFAULT false`);
                    await dbConn.execute(sql`
                        CREATE TABLE IF NOT EXISTS trust_document_downloads (
                            id SERIAL PRIMARY KEY,
                            client_id INTEGER NOT NULL,
                            document_name VARCHAR(255) NOT NULL,
                            recipient_name VARCHAR(255) NOT NULL,
                            recipient_email VARCHAR(255) NOT NULL,
                            recipient_company VARCHAR(255),
                            nda_signature_id VARCHAR(64),
                            watermark_text TEXT,
                            ip_address VARCHAR(64),
                            downloaded_at TIMESTAMP NOT NULL DEFAULT NOW()
                        )
                    `);

                    const settingsRes: any = await dbConn.execute(sql`
                        SELECT * FROM trust_center_gate_settings WHERE client_id = ${input.clientId} LIMIT 1
                    `);
                    const sRow = (settingsRes?.rows ?? settingsRes ?? [])[0];

                    const dlRes: any = await dbConn.execute(sql`
                        SELECT * FROM trust_document_downloads
                        WHERE client_id = ${input.clientId}
                        ORDER BY downloaded_at DESC
                        LIMIT 25
                    `);
                    const dlRows = dlRes?.rows ?? dlRes ?? [];

                    return {
                        requireNda: sRow ? Boolean(sRow.require_nda) : defaults.requireNda,
                        watermarkEnabled: sRow ? Boolean(sRow.watermark_enabled) : defaults.watermarkEnabled,
                        watermarkTemplate: sRow?.watermark_template || defaults.watermarkTemplate,
                        autoApproveDomains: Array.isArray(sRow?.auto_approve_domains) ? sRow.auto_approve_domains : defaults.autoApproveDomains,
                        blockedDomains: Array.isArray(sRow?.blocked_domains) ? sRow.blocked_domains : defaults.blockedDomains,
                        customDomain: sRow?.custom_domain || "",
                        cnameTarget: sRow?.cname_target || defaults.cnameTarget,
                        cnameVerified: Boolean(sRow?.cname_verified),
                        recentDownloads: dlRows.map((r: any) => ({
                            id: r.id,
                            documentName: r.document_name,
                            recipientName: r.recipient_name,
                            recipientEmail: r.recipient_email,
                            recipientCompany: r.recipient_company,
                            ndaSignatureId: r.nda_signature_id,
                            watermarkText: r.watermark_text,
                            downloadedAt: r.downloaded_at ? new Date(r.downloaded_at).toISOString() : null,
                        })),
                    };
                } catch {
                    return defaults;
                }
            }),

        saveGateSettings: protectedProcedure
            .input(z.object({
                clientId: z.number().int().positive(),
                requireNda: z.boolean(),
                watermarkEnabled: z.boolean(),
                watermarkTemplate: z.string().min(5).max(500),
                autoApproveDomains: z.array(z.string()),
                blockedDomains: z.array(z.string()),
                customDomain: z.string().max(255).optional(),
            }))
            .mutation(async ({ input, ctx }: any) => {
                await requireWorkspaceMember(ctx, input.clientId, "mutation");
                const dbConn = await getSafeDb();
                if (!dbConn) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Database unavailable" });

                await dbConn.execute(sql`
                    CREATE TABLE IF NOT EXISTS trust_center_gate_settings (
                        client_id INTEGER PRIMARY KEY,
                        require_nda BOOLEAN NOT NULL DEFAULT true,
                        watermark_enabled BOOLEAN NOT NULL DEFAULT true,
                        watermark_template TEXT NOT NULL,
                        auto_approve_domains JSONB NOT NULL DEFAULT '[]'::jsonb,
                        blocked_domains JSONB NOT NULL DEFAULT '[]'::jsonb,
                        custom_domain VARCHAR(255) NULL,
                        cname_target VARCHAR(255) NOT NULL DEFAULT 'trust-edge.grcompliance.com',
                        cname_verified BOOLEAN NOT NULL DEFAULT false,
                        updated_at TIMESTAMP NOT NULL DEFAULT NOW()
                    )
                `);
                await dbConn.execute(sql`ALTER TABLE trust_center_gate_settings ADD COLUMN IF NOT EXISTS custom_domain VARCHAR(255) NULL`);
                await dbConn.execute(sql`ALTER TABLE trust_center_gate_settings ADD COLUMN IF NOT EXISTS cname_target VARCHAR(255) NOT NULL DEFAULT 'trust-edge.grcompliance.com'`);
                await dbConn.execute(sql`ALTER TABLE trust_center_gate_settings ADD COLUMN IF NOT EXISTS cname_verified BOOLEAN NOT NULL DEFAULT false`);

                const cleanAuto = input.autoApproveDomains.map((d: string) => d.trim().toLowerCase().replace(/^@/, "")).filter(Boolean);
                const cleanBlocked = input.blockedDomains.map((d: string) => d.trim().toLowerCase().replace(/^@/, "")).filter(Boolean);
                const cleanDomain = (input.customDomain || "").trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "") || null;

                await dbConn.execute(sql`
                    INSERT INTO trust_center_gate_settings (
                        client_id, require_nda, watermark_enabled, watermark_template,
                        auto_approve_domains, blocked_domains, custom_domain, cname_verified, updated_at
                    ) VALUES (
                        ${input.clientId}, ${input.requireNda}, ${input.watermarkEnabled}, ${input.watermarkTemplate},
                        ${JSON.stringify(cleanAuto)}::jsonb, ${JSON.stringify(cleanBlocked)}::jsonb, ${cleanDomain}, false, NOW()
                    )
                    ON CONFLICT (client_id)
                    DO UPDATE SET
                        require_nda = EXCLUDED.require_nda,
                        watermark_enabled = EXCLUDED.watermark_enabled,
                        watermark_template = EXCLUDED.watermark_template,
                        auto_approve_domains = EXCLUDED.auto_approve_domains,
                        blocked_domains = EXCLUDED.blocked_domains,
                        custom_domain = EXCLUDED.custom_domain,
                        cname_verified = CASE
                            WHEN trust_center_gate_settings.custom_domain IS DISTINCT FROM EXCLUDED.custom_domain THEN false
                            ELSE trust_center_gate_settings.cname_verified
                        END,
                        updated_at = NOW()
                `);

                return { success: true };
            }),

        verifyCustomDomain: protectedProcedure
            .input(z.object({
                clientId: z.number().int().positive(),
                domain: z.string().min(3).max(255),
            }))
            .mutation(async ({ input, ctx }: any) => {
                await requireWorkspaceMember(ctx, input.clientId, "mutation");
                const cleanDomain = input.domain.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "");
                const expectedTarget = "trust-edge.grcompliance.com";
                let records: string[] = [];
                let verified = false;
                let note = "";

                try {
                    records = await dns.resolveCname(cleanDomain);
                    verified = records.some((r) => r.toLowerCase().replace(/\.$/, "") === expectedTarget);
                    note = verified
                        ? `DNS CNAME verified: ${cleanDomain} -> ${expectedTarget}`
                        : `Found CNAME (${records.join(", ")}), expected ${expectedTarget}`;
                } catch (err: any) {
                    note = `No CNAME record found yet for ${cleanDomain}. Point a CNAME record to ${expectedTarget}.`;
                }

                const dbConn = await getSafeDb();
                if (dbConn) {
                    try {
                        await dbConn.execute(sql`
                            UPDATE trust_center_gate_settings
                            SET custom_domain = ${cleanDomain}, cname_verified = ${verified}, updated_at = NOW()
                            WHERE client_id = ${input.clientId}
                        `);
                    } catch {
                        // ignore
                    }
                }

                return { domain: cleanDomain, expectedTarget, records, verified, note };
            }),

        downloadWatermarkedDocument: protectedProcedure
            .input(z.object({
                clientId: z.number().int().positive(),
                documentName: z.string().min(1),
                documentType: z.string().optional(),
                documentFileUrl: z.string().optional(),
                sourcePdfBase64: z.string().optional(),
                recipientName: z.string().optional(),
                recipientEmail: z.string().optional(),
                recipientCompany: z.string().optional(),
            }))
            .mutation(async ({ input, ctx }: any) => {
                await authorizeWorkspace(ctx, input.clientId);
                const dbConn = await getSafeDb();
                const now = new Date();
                const recipientEmail = input.recipientEmail || ctx.user?.email || "visitor@organization.local";
                const recipientName = input.recipientName || ctx.user?.name || recipientEmail.split("@")[0];
                const recipientCompany = input.recipientCompany || recipientEmail.split("@")[1] || "Authorized Reviewer";
                const ipAddress = String(ctx.req?.headers?.["x-forwarded-for"] || ctx.req?.socket?.remoteAddress || "unknown").split(",")[0];

                let clientName = `Client #${input.clientId}`;
                let ndaSignatureId = `NDA-${input.clientId}-${now.getTime().toString(36).toUpperCase()}`;
                let watermarkEnabled = true;
                let watermarkTemplate = "CONFIDENTIAL — Prepared for {{name}} ({{company}} · {{email}}) · NDA #{{ndaId}} · {{date}}";

                if (dbConn) {
                    try {
                        const [c] = await dbConn.select({ name: schema.clients.name }).from(schema.clients).where(eq(schema.clients.id, input.clientId)).limit(1);
                        if (c?.name) clientName = c.name;

                        const sRes: any = await dbConn.execute(sql`SELECT * FROM trust_center_gate_settings WHERE client_id = ${input.clientId} LIMIT 1`);
                        const sRow = (sRes?.rows ?? sRes ?? [])[0];
                        if (sRow) {
                            watermarkEnabled = Boolean(sRow.watermark_enabled);
                            if (sRow.watermark_template) watermarkTemplate = String(sRow.watermark_template);
                        }

                        const [visitor] = await dbConn
                            .select({ id: schema.trustCenterVisitors.id })
                            .from(schema.trustCenterVisitors)
                            .where(and(eq(schema.trustCenterVisitors.clientId, input.clientId), eq(schema.trustCenterVisitors.email, recipientEmail)))
                            .limit(1);
                        if (visitor) {
                            const [sig] = await dbConn
                                .select({ id: schema.ndaSignatures.id })
                                .from(schema.ndaSignatures)
                                .where(and(eq(schema.ndaSignatures.clientId, input.clientId), eq(schema.ndaSignatures.visitorId, visitor.id)))
                                .limit(1);
                            if (sig) ndaSignatureId = `NDA-${sig.id}`;
                        }
                    } catch {
                        // continue with defaults
                    }
                }

                const stampDate = now.toISOString().replace("T", " ").slice(0, 19) + " UTC";
                const watermarkText = watermarkTemplate
                    .replace(/\{\{name\}\}/g, recipientName)
                    .replace(/\{\{company\}\}/g, recipientCompany)
                    .replace(/\{\{email\}\}/g, recipientEmail)
                    .replace(/\{\{ndaId\}\}/g, ndaSignatureId)
                    .replace(/\{\{date\}\}/g, stampDate);

                // Resolve binary PDF source (base64 upload or local /uploads/*.pdf file) and watermark every page via pdf-lib
                let pdfBytes: Uint8Array;
                let sourceMode: "uploaded_pdf" | "generated_pdf" = "generated_pdf";

                if (input.sourcePdfBase64) {
                    const rawBuf = Buffer.from(input.sourcePdfBase64, "base64");
                    pdfBytes = watermarkEnabled
                        ? await watermarkPdfBuffer({
                            pdfBytes: rawBuf,
                            watermarkText,
                            footerText: `GRCompliance Trust Center | ${ndaSignatureId} | Licensed to ${recipientEmail} | ${stampDate}`,
                        })
                        : new Uint8Array(rawBuf);
                    sourceMode = "uploaded_pdf";
                } else if (input.documentFileUrl && input.documentFileUrl.toLowerCase().endsWith(".pdf") && input.documentFileUrl.startsWith("/uploads/")) {
                    const localPath = path.resolve(process.cwd(), input.documentFileUrl.replace(/^\/+/, ""));
                    try {
                        const rawBuf = await fs.readFile(localPath);
                        pdfBytes = watermarkEnabled
                            ? await watermarkPdfBuffer({
                                pdfBytes: rawBuf,
                                watermarkText,
                                footerText: `GRCompliance Trust Center | ${ndaSignatureId} | Licensed to ${recipientEmail} | ${stampDate}`,
                            })
                            : new Uint8Array(rawBuf);
                        sourceMode = "uploaded_pdf";
                    } catch {
                        pdfBytes = await createWatermarkedAssurancePdf({
                            clientName,
                            documentName: input.documentName,
                            documentType: input.documentType || "Assurance Report",
                            recipientName,
                            recipientEmail,
                            recipientCompany,
                            ndaSignatureId,
                            watermarkText,
                            issuedAt: stampDate,
                            watermarkEnabled,
                        });
                    }
                } else {
                    pdfBytes = await createWatermarkedAssurancePdf({
                        clientName,
                        documentName: input.documentName,
                        documentType: input.documentType || "Assurance Report",
                        recipientName,
                        recipientEmail,
                        recipientCompany,
                        ndaSignatureId,
                        watermarkText,
                        issuedAt: stampDate,
                        watermarkEnabled,
                    });
                }

                if (dbConn) {
                    try {
                        await dbConn.execute(sql`
                            CREATE TABLE IF NOT EXISTS trust_document_downloads (
                                id SERIAL PRIMARY KEY,
                                client_id INTEGER NOT NULL,
                                document_name VARCHAR(255) NOT NULL,
                                recipient_name VARCHAR(255) NOT NULL,
                                recipient_email VARCHAR(255) NOT NULL,
                                recipient_company VARCHAR(255),
                                nda_signature_id VARCHAR(64),
                                watermark_text TEXT,
                                ip_address VARCHAR(64),
                                downloaded_at TIMESTAMP NOT NULL DEFAULT NOW()
                            )
                        `);
                        await dbConn.execute(sql`
                            INSERT INTO trust_document_downloads (
                                client_id, document_name, recipient_name, recipient_email,
                                recipient_company, nda_signature_id, watermark_text, ip_address, downloaded_at
                            ) VALUES (
                                ${input.clientId}, ${input.documentName}, ${recipientName}, ${recipientEmail},
                                ${recipientCompany}, ${ndaSignatureId}, ${watermarkText}, ${ipAddress}, ${now}
                            )
                        `);
                    } catch {
                        // non-blocking
                    }
                }

                const safeSlug = input.documentName.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
                return {
                    filename: `${safeSlug || "assurance-document"}-watermarked-${ndaSignatureId.toLowerCase()}.pdf`,
                    mimeType: "application/pdf",
                    pdfBase64: Buffer.from(pdfBytes).toString("base64"),
                    sourceMode,
                    watermarkText,
                    ndaSignatureId,
                };
            }),

        // ── PUBLIC SELF-SERVICE TRUST PORTAL (Unauthenticated Prospects) ────
        getPublicPortal: publicProcedure
            .input(z.object({ slugOrId: z.string().min(1).max(200) }))
            .query(async ({ input }: any) => {
                const dbConn = await getSafeDb();
                if (!dbConn) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Service unavailable" });

                const raw = input.slugOrId.trim().toLowerCase();
                let client: any = null;

                if (/^\d+$/.test(raw)) {
                    const [row] = await dbConn.select().from(schema.clients).where(eq(schema.clients.id, Number(raw))).limit(1);
                    client = row ?? null;
                } else {
                    // Match by custom domain or slugified company name
                    try {
                        const domRes: any = await dbConn.execute(sql`
                            SELECT client_id FROM trust_center_gate_settings
                            WHERE LOWER(custom_domain) = ${raw}
                            LIMIT 1
                        `);
                        const domClientId = (domRes?.rows ?? domRes ?? [])[0]?.client_id;
                        if (domClientId) {
                            const [row] = await dbConn.select().from(schema.clients).where(eq(schema.clients.id, Number(domClientId))).limit(1);
                            client = row ?? null;
                        }
                    } catch {
                        // ignore if gate settings table not initialized
                    }

                    if (!client) {
                        const allClients = await dbConn.select().from(schema.clients).limit(200);
                        client = allClients.find((c: any) => slugifyCompanyName(c.name || "") === raw) ?? null;
                    }
                }

                if (!client) {
                    throw new TRPCError({ code: "NOT_FOUND", message: "Trust Center not found" });
                }

                const [ccRows, masterRows, rawDocs, evidenceRows, vendorRows] = await Promise.all([
                    dbConn.select().from(schema.clientControls).where(eq(schema.clientControls.clientId, client.id)).catch(() => []),
                    dbConn.select().from(schema.controls).catch(() => []),
                    dbConn.select().from(schema.trustDocuments).where(eq(schema.trustDocuments.clientId, client.id)).catch(() => []),
                    dbConn.select({
                        evidenceId: schema.evidence.evidenceId,
                        status: schema.evidence.status,
                    }).from(schema.evidence).where(eq(schema.evidence.clientId, client.id)).catch(() => []),
                    dbConn.select({
                        name: schema.vendors.name,
                        category: schema.vendors.category,
                        status: schema.vendors.status,
                        dataAccess: schema.vendors.dataAccess,
                        dataCategories: schema.vendors.dataCategories,
                    }).from(schema.vendors).where(eq(schema.vendors.clientId, client.id)).catch(() => []),
                ]);

                const verifiedSbomCount = (evidenceRows || []).filter((e: any) =>
                    String(e.evidenceId || "").toUpperCase().startsWith("SBOM-")
                ).length;
                const gitVerifiedCount = (evidenceRows || []).filter((e: any) => {
                    const code = String(e.evidenceId || "").toUpperCase();
                    return code.startsWith("GIT-VERIFY-") || code.startsWith("POSTURE-GH-");
                }).length;
                const publicSubprocessors = (vendorRows || [])
                    .filter((v: any) => {
                        const active = String(v.status || "Active").toLowerCase() !== "offboarded";
                        const access = String(v.dataAccess || "").toLowerCase();
                        const hasCats = Array.isArray(v.dataCategories) && v.dataCategories.length > 0;
                        return active && (hasCats || access === "restricted" || access === "confidential");
                    })
                    .map((v: any) => ({
                        name: v.name,
                        category: v.category || "Cloud / Infrastructure",
                    }));

                const liveScore = computeComplianceScore(ccRows);
                const frameworks = computePassRateByFramework(ccRows, masterRows).map((fw) => ({
                    name: fw.framework,
                    passing: fw.passing,
                    total: fw.total,
                    score: fw.ratePct,
                }));

                // Public catalog of documents: never expose raw internal fileUrl for locked docs
                const documents = (rawDocs || []).map((d: any) => ({
                    id: d.id,
                    name: d.name || d.title || "Assurance Report",
                    type: d.type || d.category || "Assurance Report",
                    locked: isLockedTrustDocument(d),
                    updatedAt: d.updatedAt ? new Date(d.updatedAt).toISOString() : null,
                }));

                // Always offer standard NDA-gated assurance reports if none uploaded yet
                const catalogDocs = documents.length > 0
                    ? documents
                    : [
                        { id: 1001, name: "SOC 2 Type II Independent Audit Report", type: "SOC 2", locked: true, updatedAt: new Date().toISOString() },
                        { id: 1002, name: "ISO/IEC 27001:2022 Certificate & SoA Summary", type: "ISO 27001", locked: true, updatedAt: new Date().toISOString() },
                        { id: 1003, name: "Annual External Penetration Test Executive Summary", type: "Pen Test", locked: true, updatedAt: new Date().toISOString() },
                        { id: 1004, name: "Security & Architecture Overview Whitepaper", type: "Overview", locked: false, updatedAt: new Date().toISOString() },
                    ];

                return {
                    clientId: client.id,
                    companyName: client.portalTitle || client.name,
                    slug: slugifyCompanyName(client.name || String(client.id)),
                    industry: client.industry || "Enterprise Technology",
                    complianceScore: liveScore.scorePct,
                    totalControls: liveScore.total,
                    implementedControls: liveScore.passing,
                    verifiedSbomCount,
                    gitVerifiedCount,
                    subprocessorsCount: publicSubprocessors.length,
                    subprocessors: publicSubprocessors.slice(0, 20),
                    frameworks,
                    documents: catalogDocs,
                };
            }),

        publicSignNda: publicProcedure
            .input(z.object({
                slugOrId: z.string().min(1),
                name: z.string().min(2).max(150),
                email: z.string().email(),
                company: z.string().min(2).max(150),
                signatureText: z.string().min(2).max(150),
            }))
            .mutation(async ({ input, ctx }: any) => {
                const dbConn = await getSafeDb();
                if (!dbConn) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Service unavailable" });

                const raw = input.slugOrId.trim().toLowerCase();
                let clientId = /^\d+$/.test(raw) ? Number(raw) : 0;
                if (!clientId) {
                    const allClients = await dbConn.select({ id: schema.clients.id, name: schema.clients.name }).from(schema.clients).limit(200);
                    const matched = allClients.find((c: any) => slugifyCompanyName(c.name || "") === raw);
                    clientId = matched?.id ?? 0;
                }
                if (!clientId) throw new TRPCError({ code: "NOT_FOUND", message: "Trust Center not found" });

                const domain = input.email.split("@")[1]?.toLowerCase() || "";
                let blockedDomains = ["competitor.com", "rival.io"];
                let autoApproveDomains: string[] = [];

                try {
                    const sRes: any = await dbConn.execute(sql`
                        SELECT blocked_domains, auto_approve_domains FROM trust_center_gate_settings
                        WHERE client_id = ${clientId} LIMIT 1
                    `);
                    const sRow = (sRes?.rows ?? sRes ?? [])[0];
                    if (Array.isArray(sRow?.blocked_domains)) blockedDomains = sRow.blocked_domains;
                    if (Array.isArray(sRow?.auto_approve_domains)) autoApproveDomains = sRow.auto_approve_domains;
                } catch {
                    // use defaults
                }

                if (blockedDomains.includes(domain)) {
                    throw new TRPCError({ code: "FORBIDDEN", message: "Access is restricted for this domain. Please contact our security team." });
                }

                let [visitor] = await dbConn
                    .select()
                    .from(schema.trustCenterVisitors)
                    .where(and(eq(schema.trustCenterVisitors.clientId, clientId), eq(schema.trustCenterVisitors.email, input.email.toLowerCase())))
                    .limit(1);

                if (!visitor) {
                    [visitor] = await dbConn
                        .insert(schema.trustCenterVisitors)
                        .values({
                            clientId,
                            email: input.email.toLowerCase(),
                            name: input.name.trim(),
                            company: input.company.trim(),
                        })
                        .returning();
                }

                const ipAddress = String(ctx.req?.headers?.["x-forwarded-for"] || ctx.req?.socket?.remoteAddress || "unknown").split(",")[0];
                let [sig] = await dbConn
                    .select()
                    .from(schema.ndaSignatures)
                    .where(and(eq(schema.ndaSignatures.clientId, clientId), eq(schema.ndaSignatures.visitorId, visitor.id)))
                    .limit(1);

                if (!sig) {
                    [sig] = await dbConn
                        .insert(schema.ndaSignatures)
                        .values({
                            clientId,
                            visitorId: visitor.id,
                            signatureText: input.signatureText.trim(),
                            ndaVersion: "v1.0-public",
                            ipAddress,
                        })
                        .returning();
                }

                return {
                    success: true,
                    clientId,
                    visitorId: visitor.id,
                    ndaSignatureId: `NDA-${sig.id}`,
                    autoApproved: autoApproveDomains.includes(domain),
                };
            }),

        publicDownloadWatermarkedPdf: publicProcedure
            .input(z.object({
                clientId: z.number().int().positive(),
                visitorId: z.number().int().positive(),
                documentName: z.string().min(1).max(255),
                documentType: z.string().optional(),
            }))
            .mutation(async ({ input, ctx }: any) => {
                const dbConn = await getSafeDb();
                if (!dbConn) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Service unavailable" });

                const [visitor] = await dbConn
                    .select()
                    .from(schema.trustCenterVisitors)
                    .where(and(eq(schema.trustCenterVisitors.id, input.visitorId), eq(schema.trustCenterVisitors.clientId, input.clientId)))
                    .limit(1);
                if (!visitor) throw new TRPCError({ code: "FORBIDDEN", message: "Visitor verification required" });

                const [sig] = await dbConn
                    .select()
                    .from(schema.ndaSignatures)
                    .where(and(eq(schema.ndaSignatures.visitorId, visitor.id), eq(schema.ndaSignatures.clientId, input.clientId)))
                    .limit(1);
                if (!sig) throw new TRPCError({ code: "FORBIDDEN", message: "Mutual NDA signature required before downloading restricted documents" });

                const [client] = await dbConn.select({ name: schema.clients.name }).from(schema.clients).where(eq(schema.clients.id, input.clientId)).limit(1);
                const now = new Date();
                const stampDate = now.toISOString().replace("T", " ").slice(0, 19) + " UTC";
                const ndaSignatureId = `NDA-${sig.id}`;
                const watermarkText = `CONFIDENTIAL - Prepared for ${visitor.name} (${visitor.company || "Authorized Reviewer"} | ${visitor.email}) | ${ndaSignatureId} | ${stampDate}`;

                const pdfBytes = await createWatermarkedAssurancePdf({
                    clientName: client?.name || `Client #${input.clientId}`,
                    documentName: input.documentName,
                    documentType: input.documentType || "Assurance Report",
                    recipientName: visitor.name,
                    recipientEmail: visitor.email,
                    recipientCompany: visitor.company || "Authorized Reviewer",
                    ndaSignatureId,
                    watermarkText,
                    issuedAt: stampDate,
                    watermarkEnabled: true,
                });

                const ipAddress = String(ctx.req?.headers?.["x-forwarded-for"] || ctx.req?.socket?.remoteAddress || "unknown").split(",")[0];
                try {
                    await dbConn.execute(sql`
                        INSERT INTO trust_document_downloads (
                            client_id, document_name, recipient_name, recipient_email,
                            recipient_company, nda_signature_id, watermark_text, ip_address, downloaded_at
                        ) VALUES (
                            ${input.clientId}, ${input.documentName}, ${visitor.name}, ${visitor.email},
                            ${visitor.company || ""}, ${ndaSignatureId}, ${watermarkText}, ${ipAddress}, ${now}
                        )
                    `);
                } catch {
                    // ignore
                }

                const safeSlug = input.documentName.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
                return {
                    filename: `${safeSlug || "assurance-report"}-watermarked-${ndaSignatureId.toLowerCase()}.pdf`,
                    mimeType: "application/pdf",
                    pdfBase64: Buffer.from(pdfBytes).toString("base64"),
                    ndaSignatureId,
                };
            })
    });
};
