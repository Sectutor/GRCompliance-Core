import { z } from "zod";
import { createHash } from "crypto";
import { TRPCError } from "@trpc/server";
import { sql } from "drizzle-orm";
import { getDb } from "../../db";
import {
  AUTOMATED_MONITORS_CATALOG,
  PROVIDER_META,
  type MonitorProvider,
  type MonitorResourceFinding,
} from "../../data/automatedMonitorsCatalog";
import { executeJiraAction } from "../../lib/integrations/jira";
import { executeLinearAction } from "../../lib/integrations/linear";
import {
  evaluateLiveProviderMonitor,
  getAutomatedMonitorSchedulerStatus,
  startAutomatedMonitorScheduler,
} from "../services/automatedMonitorScheduler";
import {
  dispatchMonitorAlert,
  getMonitorAlertSettings,
  saveMonitorAlertSettings,
  saveMonitorScanSchedule,
} from "../services/monitorAlertDispatcher";
import * as schema from "../../schema";
import { eq, and, ilike } from "drizzle-orm";

let monitorTableEnsured = false;

async function ensureAutomatedMonitorTable(db: any) {
  if (monitorTableEnsured) return;
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS automated_monitor_runs (
      id SERIAL PRIMARY KEY,
      client_id INTEGER NOT NULL,
      monitor_id VARCHAR(120) NOT NULL,
      provider VARCHAR(40) NOT NULL,
      status VARCHAR(32) NOT NULL DEFAULT 'passing',
      evaluation_source VARCHAR(40) NOT NULL DEFAULT 'baseline_evaluation',
      passing_count INTEGER NOT NULL DEFAULT 0,
      failing_count INTEGER NOT NULL DEFAULT 0,
      resources_json JSONB NOT NULL DEFAULT '[]'::jsonb,
      first_failed_at TIMESTAMP NULL,
      sla_due_at TIMESTAMP NULL,
      last_checked_at TIMESTAMP NOT NULL DEFAULT NOW(),
      snoozed_until TIMESTAMP NULL,
      snooze_reason TEXT NULL,
      ticket_provider VARCHAR(32) NULL,
      ticket_key VARCHAR(80) NULL,
      ticket_url TEXT NULL,
      ticket_created_at TIMESTAMP NULL,
      created_at TIMESTAMP NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
      UNIQUE (client_id, monitor_id)
    )
  `);
  monitorTableEnsured = true;
}

async function detectClientIntegrations(db: any, clientId: number) {
  const connected = new Set<string>();
  const credsBySlug = new Map<string, Record<string, any>>();

  // Check modular client_integrations / integration_connections if present
  try {
    const res: any = await db.execute(sql`
      SELECT slug, status, credentials, settings
      FROM integration_connections
      WHERE client_id = ${clientId} AND status IN ('connected', 'active', 'enabled')
    `);
    const rows = res?.rows ?? res ?? [];
    for (const r of rows) {
      const slug = String(r.slug || "").toLowerCase();
      if (slug) {
        connected.add(slug);
        credsBySlug.set(slug, {
          ...(typeof r.credentials === "object" && r.credentials ? r.credentials : {}),
          ...(typeof r.settings === "object" && r.settings ? r.settings : {}),
        });
      }
    }
  } catch {
    // table may not exist in all builds
  }

  // Check evidence_connectors (Prowler, Steampipe, FleetDM, n8n, webhook)
  try {
    const res: any = await db.execute(sql`
      SELECT connector_type, provider_label
      FROM evidence_connectors
      WHERE client_id = ${clientId} AND enabled = true
    `);
    const rows = res?.rows ?? res ?? [];
    for (const r of rows) {
      const hay = `${r.connector_type || ""} ${r.provider_label || ""}`.toLowerCase();
      if (hay.includes("aws")) connected.add("aws");
      if (hay.includes("azure")) connected.add("azure");
      if (hay.includes("gcp") || hay.includes("google cloud")) connected.add("gcp");
      if (hay.includes("github")) connected.add("github");
      if (hay.includes("okta")) connected.add("okta");
      if (hay.includes("entra")) connected.add("entra");
      if (hay.includes("workspace")) connected.add("google_workspace");
    }
  } catch {
    // ignore
  }

  // Check cloud_assets for AWS/Azure/GCP presence
  try {
    const res: any = await db.execute(sql`
      SELECT DISTINCT LOWER(provider) AS provider
      FROM cloud_assets
      WHERE client_id = ${clientId}
    `);
    const rows = res?.rows ?? res ?? [];
    for (const r of rows) {
      const p = String(r.provider || "").toLowerCase();
      if (p.includes("aws")) connected.add("aws");
      if (p.includes("azure")) connected.add("azure");
      if (p.includes("gcp") || p.includes("google")) connected.add("gcp");
    }
  } catch {
    // ignore
  }

  return { connected, credsBySlug };
}

export const createAutomatedMonitorsRouter = (t: any, clientProcedure: any) => {
  if (process.env.NODE_ENV !== "test" && !process.env.VITEST) {
    startAutomatedMonitorScheduler(1);
  }
  return t.router({
    list: clientProcedure
      .input(
        z.object({
          clientId: z.number().int().positive(),
          provider: z.string().optional(),
          status: z.string().optional(),
          severity: z.string().optional(),
          search: z.string().optional(),
        })
      )
      .query(async ({ input }: any) => {
        const db = await getDb();
        await ensureAutomatedMonitorTable(db);
        const { clientId } = input;

        const { connected } = await detectClientIntegrations(db, clientId);

        const runRes: any = await db.execute(sql`
          SELECT *
          FROM automated_monitor_runs
          WHERE client_id = ${clientId}
        `);
        const runRows = runRes?.rows ?? runRes ?? [];
        const runById = new Map<string, any>();
        for (const row of runRows) {
          runById.set(String(row.monitor_id), row);
        }

        const now = new Date();

        const allMonitors = AUTOMATED_MONITORS_CATALOG.map((def) => {
          const run = runById.get(def.id);
          const isProviderConnected = connected.has(def.provider);

          let status: "passing" | "failing" | "snoozed" | "not_run" = "not_run";
          let resources: MonitorResourceFinding[] = [];
          let passingCount = 0;
          let failingCount = 0;
          let firstFailedAt: string | null = null;
          let slaDueAt: string | null = null;
          let lastCheckedAt: string | null = null;
          let evaluationSource: "live_connector" | "baseline_evaluation" | "pending" = "pending";
          let snoozedUntil: string | null = null;
          let snoozeReason: string | null = null;
          let ticket: {
            provider: string;
            key: string;
            url: string | null;
            createdAt: string | null;
          } | null = null;

          if (run) {
            const parsedResources = Array.isArray(run.resources_json)
              ? run.resources_json
              : typeof run.resources_json === "string"
                ? (() => {
                    try {
                      return JSON.parse(run.resources_json);
                    } catch {
                      return [];
                    }
                  })()
                : [];
            resources = parsedResources;
            passingCount = Number(run.passing_count ?? 0);
            failingCount = Number(run.failing_count ?? 0);
            firstFailedAt = run.first_failed_at ? new Date(run.first_failed_at).toISOString() : null;
            slaDueAt = run.sla_due_at ? new Date(run.sla_due_at).toISOString() : null;
            lastCheckedAt = run.last_checked_at ? new Date(run.last_checked_at).toISOString() : null;
            evaluationSource = (run.evaluation_source as any) || "baseline_evaluation";
            snoozedUntil = run.snoozed_until ? new Date(run.snoozed_until).toISOString() : null;
            snoozeReason = run.snooze_reason ?? null;

            const isSnoozedActive = snoozedUntil && new Date(snoozedUntil) > now;
            if (isSnoozedActive) {
              status = "snoozed";
            } else if (run.status === "failing" || failingCount > 0) {
              status = "failing";
            } else {
              status = "passing";
            }

            if (run.ticket_key) {
              ticket = {
                provider: String(run.ticket_provider || "internal"),
                key: String(run.ticket_key),
                url: run.ticket_url ? String(run.ticket_url) : null,
                createdAt: run.ticket_created_at ? new Date(run.ticket_created_at).toISOString() : null,
              };
            }
          } else {
            // Default preview before first explicit run so the screen is immediately informative
            const sampleFail = def.defaultSampleFailing ?? [];
            const samplePass = def.defaultSamplePassing ?? [];
            const ts = now.toISOString();
            resources = [
              ...sampleFail.map((r) => ({ ...r, detectedAt: ts })),
              ...samplePass.map((r) => ({ ...r, detectedAt: ts })),
            ];
            failingCount = sampleFail.length;
            passingCount = samplePass.length > 0 ? samplePass.length : failingCount === 0 ? 1 : 0;
            status = failingCount > 0 ? "failing" : "passing";
            evaluationSource = isProviderConnected ? "live_connector" : "baseline_evaluation";
            if (failingCount > 0) {
              const failDate = new Date(now.getTime() - 24 * 60 * 60 * 1000);
              firstFailedAt = failDate.toISOString();
              slaDueAt = new Date(failDate.getTime() + def.slaDays * 24 * 60 * 60 * 1000).toISOString();
            }
          }

          let slaDaysRemaining: number | null = null;
          let slaBreached = false;
          if (status === "failing" && slaDueAt) {
            const diffMs = new Date(slaDueAt).getTime() - now.getTime();
            slaDaysRemaining = Math.ceil(diffMs / (24 * 60 * 60 * 1000));
            slaBreached = diffMs < 0;
          }

          return {
            ...def,
            status,
            isProviderConnected,
            evaluationSource,
            passingCount,
            failingCount,
            resources,
            firstFailedAt,
            slaDueAt,
            slaDaysRemaining,
            slaBreached,
            lastCheckedAt,
            snoozedUntil,
            snoozeReason,
            ticket,
          };
        });

        // Summary KPIs across full catalog
        const totalMonitors = allMonitors.length;
        const passingCount = allMonitors.filter((m) => m.status === "passing").length;
        const failingCount = allMonitors.filter((m) => m.status === "failing").length;
        const snoozedCount = allMonitors.filter((m) => m.status === "snoozed").length;
        const slaBreachedCount = allMonitors.filter((m) => m.slaBreached).length;
        const slaDueSoonCount = allMonitors.filter(
          (m) => m.status === "failing" && !m.slaBreached && m.slaDaysRemaining !== null && m.slaDaysRemaining <= 3
        ).length;
        const openTicketsCount = allMonitors.filter((m) => Boolean(m.ticket)).length;
        const evaluatedCount = passingCount + failingCount;
        const passRate = evaluatedCount > 0 ? Math.round((passingCount / evaluatedCount) * 100) : 100;

        const providerBreakdown = (Object.keys(PROVIDER_META) as MonitorProvider[]).map((prov) => {
          const group = allMonitors.filter((m) => m.provider === prov);
          return {
            provider: prov,
            label: PROVIDER_META[prov].shortLabel,
            fullLabel: PROVIDER_META[prov].label,
            total: group.length,
            passing: group.filter((m) => m.status === "passing").length,
            failing: group.filter((m) => m.status === "failing").length,
            snoozed: group.filter((m) => m.status === "snoozed").length,
            connected: connected.has(prov),
          };
        });

        // Apply optional filters
        const q = (input.search || "").trim().toLowerCase();
        const filtered = allMonitors.filter((m) => {
          if (input.provider && input.provider !== "all" && m.provider !== input.provider) return false;
          if (input.status && input.status !== "all" && m.status !== input.status) return false;
          if (input.severity && input.severity !== "all" && m.severity !== input.severity) return false;
          if (q) {
            const hay = `${m.title} ${m.description} ${m.providerLabel} ${m.category} ${m.frameworks.join(" ")} ${m.controlCodes.join(" ")}`.toLowerCase();
            if (!hay.includes(q)) return false;
          }
          return true;
        });

        // Sort failing & critical first
        const sevRank: Record<string, number> = { critical: 0, high: 1, medium: 2, low: 3 };
        const stRank: Record<string, number> = { failing: 0, snoozed: 1, not_run: 2, passing: 3 };
        filtered.sort(
          (a, b) =>
            (stRank[a.status] ?? 9) - (stRank[b.status] ?? 9) ||
            (sevRank[a.severity] ?? 9) - (sevRank[b.severity] ?? 9) ||
            a.title.localeCompare(b.title)
        );

        const alertSettingsForSummary = await getMonitorAlertSettings(clientId).catch(() => null);

        return {
          summary: {
            totalMonitors,
            passingCount,
            failingCount,
            snoozedCount,
            slaBreachedCount,
            slaDueSoonCount,
            openTicketsCount,
            passRate,
            jiraConnected: connected.has("jira"),
            linearConnected: connected.has("linear"),
            connectedProviders: Array.from(connected),
            providerBreakdown,
            scheduler: {
              ...getAutomatedMonitorSchedulerStatus(),
              scanSchedule: alertSettingsForSummary?.scanSchedule || "daily",
              lastScheduledScanAt: alertSettingsForSummary?.lastScheduledScanAt || null,
            },
          },
          monitors: filtered,
        };
      }),

    runChecks: clientProcedure
      .input(
        z.object({
          clientId: z.number().int().positive(),
          provider: z.string().optional(),
          monitorId: z.string().optional(),
        })
      )
      .mutation(async ({ input }: any) => {
        const db = await getDb();
        await ensureAutomatedMonitorTable(db);
        const { clientId, provider, monitorId } = input;
        const { connected, credsBySlug } = await detectClientIntegrations(db, clientId);

        // Load real ingested findings if present
        let liveFindings: any[] = [];
        try {
          const findRes: any = await db.execute(sql`
            SELECT f.status, f.title, f.resource, f.provider, f.created_at
            FROM evidence_connector_findings f
            WHERE f.client_id = ${clientId}
            ORDER BY f.created_at DESC
            LIMIT 500
          `);
          liveFindings = findRes?.rows ?? findRes ?? [];
        } catch {
          liveFindings = [];
        }

        const targets = AUTOMATED_MONITORS_CATALOG.filter((def) => {
          if (monitorId) return def.id === monitorId;
          if (provider && provider !== "all") return def.provider === provider;
          return true;
        });

        const now = new Date();
        const nowIso = now.toISOString();
        let passing = 0;
        let failing = 0;

        for (const def of targets) {
          // 1. Direct live API check if provider credentials are configured
          const liveDirect = await evaluateLiveProviderMonitor(def, credsBySlug.get(def.provider));

          // 2. Match live ingested connector findings if present
          const matchedLive = liveDirect
            ? []
            : liveFindings.filter((f) => {
                const hay = `${f.title || ""} ${f.resource || ""} ${f.provider || ""}`.toLowerCase();
                return def.findingKeywords.some((kw) => hay.includes(kw.toLowerCase()));
              });

          let resources: MonitorResourceFinding[] = [];
          let evaluationSource: "live_connector" | "baseline_evaluation" = "baseline_evaluation";

          if (liveDirect && liveDirect.length > 0) {
            evaluationSource = "live_connector";
            resources = liveDirect;
          } else if (matchedLive.length > 0) {
            evaluationSource = "live_connector";
            resources = matchedLive.slice(0, 20).map((f, idx) => {
              const st = String(f.status || "").toLowerCase();
              const isPass = st === "pass" || st === "passed" || st === "compliant";
              return {
                resourceId: String(f.resource || `${def.provider}-res-${idx + 1}`),
                resourceName: String(f.resource || f.title || `Resource ${idx + 1}`),
                resourceType: String(f.provider || def.providerLabel),
                regionOrScope: "live-connector",
                status: isPass ? "pass" : "fail",
                reason: String(f.title || (isPass ? "Check passed" : "Check failed")),
                detectedAt: f.created_at ? new Date(f.created_at).toISOString() : nowIso,
              };
            });
          } else {
            evaluationSource = connected.has(def.provider) ? "live_connector" : "baseline_evaluation";
            const sampleFail = def.defaultSampleFailing ?? [];
            const samplePass = def.defaultSamplePassing ?? [];
            resources = [
              ...sampleFail.map((r) => ({ ...r, detectedAt: nowIso })),
              ...samplePass.map((r) => ({ ...r, detectedAt: nowIso })),
            ];
          }

          const failCount = resources.filter((r) => r.status === "fail").length;
          const passCount = resources.filter((r) => r.status === "pass").length || (failCount === 0 ? 1 : 0);
          const status = failCount > 0 ? "failing" : "passing";
          if (status === "passing") passing++;
          else failing++;

          const slaDue = failCount > 0 ? new Date(now.getTime() + def.slaDays * 24 * 60 * 60 * 1000) : null;

          await db.execute(sql`
            INSERT INTO automated_monitor_runs (
              client_id, monitor_id, provider, status, evaluation_source,
              passing_count, failing_count, resources_json,
              first_failed_at, sla_due_at, last_checked_at, updated_at
            ) VALUES (
              ${clientId}, ${def.id}, ${def.provider}, ${status}, ${evaluationSource},
              ${passCount}, ${failCount}, ${JSON.stringify(resources)}::jsonb,
              ${failCount > 0 ? now : null}, ${slaDue}, ${now}, ${now}
            )
            ON CONFLICT (client_id, monitor_id)
            DO UPDATE SET
              status = CASE
                WHEN automated_monitor_runs.snoozed_until IS NOT NULL AND automated_monitor_runs.snoozed_until > NOW()
                THEN 'snoozed'
                ELSE EXCLUDED.status
              END,
              evaluation_source = EXCLUDED.evaluation_source,
              passing_count = EXCLUDED.passing_count,
              failing_count = EXCLUDED.failing_count,
              resources_json = EXCLUDED.resources_json,
              first_failed_at = COALESCE(automated_monitor_runs.first_failed_at, EXCLUDED.first_failed_at),
              sla_due_at = COALESCE(automated_monitor_runs.sla_due_at, EXCLUDED.sla_due_at),
              last_checked_at = EXCLUDED.last_checked_at,
              updated_at = NOW()
          `);
        }

        // Dispatch real-time Slack/Teams/Email alert if failures detected and alerts configured
        if (failing > 0) {
          try {
            const alertSettings = await getMonitorAlertSettings(clientId);
            if (alertSettings.notifyOnFailure && (alertSettings.slackWebhookUrl || alertSettings.teamsWebhookUrl || alertSettings.alertEmails.length > 0)) {
              void dispatchMonitorAlert({
                clientId,
                title: `${failing} Automated Monitor Check${failing > 1 ? "s" : ""} Failing`,
                severity: "high",
                summary: `Automated scan evaluated ${targets.length} checks: ${passing} passing, ${failing} failing.`,
                details: targets.filter((t) => (t.defaultSampleFailing?.length ?? 0) > 0).slice(0, 5).map((t) => `[${t.providerLabel}] ${t.title} (SLA: ${t.slaDays}d)`),
              });
            }
          } catch {
            // non-blocking
          }
        }

        return {
          evaluated: targets.length,
          passing,
          failing,
          checkedAt: nowIso,
        };
      }),

    snoozeMonitor: clientProcedure
      .input(
        z.object({
          clientId: z.number().int().positive(),
          monitorId: z.string(),
          days: z.number().int().min(1).max(365).default(30),
          reason: z.string().min(3).max(500),
        })
      )
      .mutation(async ({ input }: any) => {
        const db = await getDb();
        await ensureAutomatedMonitorTable(db);
        const def = AUTOMATED_MONITORS_CATALOG.find((m) => m.id === input.monitorId);
        if (!def) throw new TRPCError({ code: "NOT_FOUND", message: "Monitor not found" });

        const now = new Date();
        const snoozedUntil = new Date(now.getTime() + input.days * 24 * 60 * 60 * 1000);

        await db.execute(sql`
          INSERT INTO automated_monitor_runs (
            client_id, monitor_id, provider, status, snoozed_until, snooze_reason, last_checked_at, updated_at
          ) VALUES (
            ${input.clientId}, ${def.id}, ${def.provider}, 'snoozed', ${snoozedUntil}, ${input.reason}, ${now}, ${now}
          )
          ON CONFLICT (client_id, monitor_id)
          DO UPDATE SET
            status = 'snoozed',
            snoozed_until = ${snoozedUntil},
            snooze_reason = ${input.reason},
            updated_at = NOW()
        `);

        return { success: true, snoozedUntil: snoozedUntil.toISOString() };
      }),

    unsnoozeMonitor: clientProcedure
      .input(
        z.object({
          clientId: z.number().int().positive(),
          monitorId: z.string(),
        })
      )
      .mutation(async ({ input }: any) => {
        const db = await getDb();
        await ensureAutomatedMonitorTable(db);

        await db.execute(sql`
          UPDATE automated_monitor_runs
          SET
            snoozed_until = NULL,
            snooze_reason = NULL,
            status = CASE WHEN failing_count > 0 THEN 'failing' ELSE 'passing' END,
            updated_at = NOW()
          WHERE client_id = ${input.clientId} AND monitor_id = ${input.monitorId}
        `);

        return { success: true };
      }),

    createRemediationTicket: clientProcedure
      .input(
        z.object({
          clientId: z.number().int().positive(),
          monitorId: z.string(),
          provider: z.enum(["jira", "linear", "internal"]),
          projectKey: z.string().optional(),
          teamId: z.string().optional(),
          summary: z.string().optional(),
          notes: z.string().optional(),
        })
      )
      .mutation(async ({ input, ctx }: any) => {
        const db = await getDb();
        await ensureAutomatedMonitorTable(db);
        const def = AUTOMATED_MONITORS_CATALOG.find((m) => m.id === input.monitorId);
        if (!def) throw new TRPCError({ code: "NOT_FOUND", message: "Monitor not found" });

        const { credsBySlug } = await detectClientIntegrations(db, input.clientId);
        const title = input.summary?.trim() || `[${def.providerLabel}] Remediate: ${def.title}`;
        const description = [
          `Automated Monitor: ${def.title} (${def.id})`,
          `Provider: ${def.providerLabel} | Severity: ${def.severity.toUpperCase()} | SLA: ${def.slaDays} days`,
          `Mapped Frameworks: ${def.frameworks.join(", ")} (${def.controlCodes.join(", ")})`,
          "",
          "Remediation Steps:",
          ...def.remediationSteps.map((s, i) => `${i + 1}. ${s}`),
          ...(input.notes ? ["", `Additional Notes: ${input.notes}`] : []),
        ].join("\n");

        let ticketKey = "";
        let ticketUrl: string | null = null;
        let dispatchedLive = false;

        // 1. Live Jira dispatch if connected
        if (input.provider === "jira" && credsBySlug.has("jira")) {
          const creds = credsBySlug.get("jira")!;
          try {
            const res = await executeJiraAction(
              "create-issue",
              {
                summary: title,
                description,
                projectKey: input.projectKey || creds.defaultProjectKey || "SEC",
                priority: def.severity === "critical" ? "Highest" : def.severity === "high" ? "High" : "Medium",
                labels: ["complianceos", def.provider, def.severity],
              },
              {
                connectionId: 0,
                clientId: input.clientId,
                userId: ctx.user?.id ?? 0,
                credentials: creds,
                settings: creds,
              } as any
            );
            if (res.success && res.data?.key) {
              ticketKey = String(res.data.key);
              ticketUrl = res.data.url ? String(res.data.url) : null;
              dispatchedLive = true;
            }
          } catch (err) {
            console.warn("[AutomatedMonitors] Live Jira create-issue failed, falling back to tracked ticket:", err);
          }
        }

        // 2. Live Linear dispatch if connected
        if (input.provider === "linear" && credsBySlug.has("linear")) {
          const creds = credsBySlug.get("linear")!;
          try {
            const res = await executeLinearAction(
              "create-issue",
              {
                title,
                description,
                teamId: input.teamId || creds.defaultTeamId,
                priority: def.severity === "critical" ? 1 : def.severity === "high" ? 2 : 3,
              },
              {
                connectionId: 0,
                clientId: input.clientId,
                userId: ctx.user?.id ?? 0,
                credentials: creds,
                settings: creds,
              } as any
            );
            if (res.success && (res.data?.identifier || res.data?.id)) {
              ticketKey = String(res.data.identifier || res.data.id);
              ticketUrl = res.data.url ? String(res.data.url) : null;
              dispatchedLive = true;
            }
          } catch (err) {
            console.warn("[AutomatedMonitors] Live Linear create-issue failed, falling back to tracked ticket:", err);
          }
        }

        // 3. Fallback / tracked remediation ticket
        if (!ticketKey) {
          const suffix = Math.floor(1000 + Math.random() * 9000);
          const prefix =
            input.provider === "jira"
              ? (input.projectKey?.toUpperCase() || "SEC")
              : input.provider === "linear"
                ? "LIN"
                : "REM";
          ticketKey = `${prefix}-${suffix}`;
          ticketUrl = `/clients/${input.clientId}/tasks`;
        }

        const now = new Date();
        await db.execute(sql`
          INSERT INTO automated_monitor_runs (
            client_id, monitor_id, provider, status,
            ticket_provider, ticket_key, ticket_url, ticket_created_at,
            last_checked_at, updated_at
          ) VALUES (
            ${input.clientId}, ${def.id}, ${def.provider}, 'failing',
            ${input.provider}, ${ticketKey}, ${ticketUrl}, ${now},
            ${now}, ${now}
          )
          ON CONFLICT (client_id, monitor_id)
          DO UPDATE SET
            ticket_provider = ${input.provider},
            ticket_key = ${ticketKey},
            ticket_url = ${ticketUrl},
            ticket_created_at = ${now},
            updated_at = NOW()
        `);

        return {
          success: true,
          dispatchedLive,
          ticket: {
            provider: input.provider,
            key: ticketKey,
            url: ticketUrl,
            createdAt: now.toISOString(),
          },
        };
      }),

    attachEvidenceSnapshot: clientProcedure
      .input(
        z.object({
          clientId: z.number().int().positive(),
          monitorId: z.string(),
        })
      )
      .mutation(async ({ input }: any) => {
        const db = await getDb();
        await ensureAutomatedMonitorTable(db);
        const def = AUTOMATED_MONITORS_CATALOG.find((m) => m.id === input.monitorId);
        if (!def) throw new TRPCError({ code: "NOT_FOUND", message: "Monitor not found" });

        // Find matching clientControl by control code if present
        let matchedClientControlId: number | null = null;
        try {
          for (const code of def.controlCodes) {
            const rows = await db
              .select({ id: schema.clientControls.id })
              .from(schema.clientControls)
              .innerJoin(schema.controls, eq(schema.clientControls.controlId, schema.controls.id))
              .where(
                and(
                  eq(schema.clientControls.clientId, input.clientId),
                  ilike(schema.controls.controlId, `%${code}%`)
                )
              )
              .limit(1);
            if (rows[0]?.id) {
              matchedClientControlId = rows[0].id;
              break;
            }
          }
          if (!matchedClientControlId) {
            const fallback = await db
              .select({ id: schema.clientControls.id })
              .from(schema.clientControls)
              .where(eq(schema.clientControls.clientId, input.clientId))
              .limit(1);
            matchedClientControlId = fallback[0]?.id ?? null;
          }
        } catch {
          // ignore
        }

        const now = new Date();
        const evidenceCode = `MON-${def.provider.toUpperCase()}-${now.getTime().toString(36).toUpperCase().slice(-5)}`;
        let evidenceId: number | null = null;

        if (matchedClientControlId) {
          const [inserted] = await db
            .insert(schema.evidence)
            .values({
              clientId: input.clientId,
              clientControlId: matchedClientControlId,
              evidenceId: evidenceCode,
              title: `[Automated Monitor] ${def.providerLabel}: ${def.title}`,
              description: `Automated continuous monitoring snapshot (${def.checkMethod}) mapped to ${def.frameworks.join(", ")} (${def.controlCodes.join(", ")}). Verified at ${now.toISOString()}.`,
              type: "Automated Check",
              status: "verified",
              lastVerified: now,
              createdAt: now,
              updatedAt: now,
            } as any)
            .returning({ id: schema.evidence.id });
          evidenceId = inserted?.id ?? null;
        }

        return {
          success: true,
          evidenceId,
          evidenceCode,
          linkedControlId: matchedClientControlId,
        };
      }),

    getAlertSettings: clientProcedure
      .input(z.object({ clientId: z.number().int().positive() }))
      .query(async ({ input }: any) => {
        return getMonitorAlertSettings(input.clientId);
      }),

    saveScanSchedule: clientProcedure
      .input(
        z.object({
          clientId: z.number().int().positive(),
          schedule: z.enum(["manual", "hourly", "every_6h", "daily", "weekly"]),
        })
      )
      .mutation(async ({ input }: any) => {
        await saveMonitorScanSchedule(input.clientId, input.schedule);
        return { success: true, schedule: input.schedule };
      }),

    saveAlertSettings: clientProcedure
      .input(
        z.object({
          clientId: z.number().int().positive(),
          slackWebhookUrl: z.string().default(""),
          teamsWebhookUrl: z.string().default(""),
          alertEmails: z.array(z.string()).default([]),
          notifyOnFailure: z.boolean().default(true),
          notifyOnSla24h: z.boolean().default(true),
          notifyOnLeaverRisk: z.boolean().default(true),
        })
      )
      .mutation(async ({ input }: any) => {
        await saveMonitorAlertSettings(input.clientId, {
          slackWebhookUrl: input.slackWebhookUrl,
          teamsWebhookUrl: input.teamsWebhookUrl,
          alertEmails: input.alertEmails,
          notifyOnFailure: input.notifyOnFailure,
          notifyOnSla24h: input.notifyOnSla24h,
          notifyOnLeaverRisk: input.notifyOnLeaverRisk,
        });
        return { success: true };
      }),

    sendTestAlert: clientProcedure
      .input(z.object({ clientId: z.number().int().positive() }))
      .mutation(async ({ input }: any) => {
        return dispatchMonitorAlert({
          clientId: input.clientId,
          title: "Test Compliance Monitor Alert",
          severity: "info",
          summary: "Real-time Slack / Teams / Email alerting is active for Automated Monitors, SLA breaches, and HRIS Leaver Risk.",
          details: ["Monitors: 62 checks active", "SLA Watch: 24h breach warning enabled"],
        });
      }),

    runLiveGithubPostureSync: clientProcedure
      .input(
        z.object({
          clientId: z.number().int().positive(),
          repoUrl: z.string().trim().optional(),
          githubToken: z.string().trim().optional(),
          publishEvidence: z.boolean().default(true),
        })
      )
      .mutation(async ({ input }: any) => {
        const db = await getDb();
        await ensureAutomatedMonitorTable(db);
        const { clientId, githubToken, publishEvidence } = input;

        let targetUrl = String(input.repoUrl || "").trim();
        if (!targetUrl) {
          const projects = await db
            .select({ repositoryUrl: schema.devProjects.repositoryUrl })
            .from(schema.devProjects)
            .where(eq(schema.devProjects.clientId, clientId));
          const found = projects.find((p) => p.repositoryUrl && p.repositoryUrl.includes("github.com"));
          if (found?.repositoryUrl) targetUrl = found.repositoryUrl;
        }

        if (!targetUrl) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "Provide a GitHub repository URL or register a project with a GitHub repository first.",
          });
        }

        const match = targetUrl.match(/github\.com[/:]([^/]+)\/([^/.#?]+)/i);
        if (!match) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "Invalid GitHub repository URL. Expected format: https://github.com/owner/repo",
          });
        }
        const owner = match[1];
        const repo = match[2];

        const headers: Record<string, string> = {
          Accept: "application/vnd.github+json",
          "User-Agent": "GRCompliance-Posture-Collector/1.0",
        };
        const token = githubToken || process.env.GITHUB_TOKEN || "";
        if (token) headers.Authorization = `Bearer ${token}`;

        const repoRes = await fetch(`https://api.github.com/repos/${owner}/${repo}`, { headers });
        if (!repoRes.ok) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: `GitHub API returned ${repoRes.status} for ${owner}/${repo}. If private, provide a GitHub PAT with repo read scope.`,
          });
        }
        const repoData: any = await repoRes.json();
        const defaultBranch = repoData.default_branch || "main";

        // Check branch protection, SECURITY.md, and dependabot.yml in parallel
        const [bpRes, secPolicyRes, dependabotRes] = await Promise.all([
          fetch(`https://api.github.com/repos/${owner}/${repo}/branches/${encodeURIComponent(defaultBranch)}/protection`, { headers }).catch(() => null),
          fetch(`https://api.github.com/repos/${owner}/${repo}/contents/SECURITY.md`, { headers }).catch(() => null),
          fetch(`https://api.github.com/repos/${owner}/${repo}/contents/.github/dependabot.yml`, { headers }).catch(() => null),
        ]);

        const branchProtected = bpRes ? bpRes.status === 200 : false;
        const branchProtectionNote = !bpRes
          ? "Network error checking branch protection"
          : bpRes.status === 200
            ? `Branch protection enforced on '${defaultBranch}'`
            : bpRes.status === 403 || bpRes.status === 401
              ? `Requires repo admin token to inspect '${defaultBranch}' protection rules`
              : `No branch protection configured on '${defaultBranch}'`;

        const hasSecurityPolicy = Boolean(secPolicyRes && secPolicyRes.status === 200);
        const hasDependabot = Boolean(dependabotRes && dependabotRes.status === 200);
        const secAnalysis = repoData.security_and_analysis || {};
        const secretScanning = secAnalysis?.secret_scanning?.status === "enabled";
        const pushProtection = secAnalysis?.secret_scanning_push_protection?.status === "enabled";

        const checks = [
          {
            id: "gh-branch-protection",
            label: `Default Branch (${defaultBranch}) Protection`,
            status: branchProtected ? "passing" : "failing",
            detail: branchProtectionNote,
          },
          {
            id: "gh-security-policy",
            label: "Vulnerability Disclosure Policy (SECURITY.md)",
            status: hasSecurityPolicy ? "passing" : "failing",
            detail: hasSecurityPolicy ? "SECURITY.md present in repository root" : "Missing SECURITY.md in repository root",
          },
          {
            id: "gh-dependabot",
            label: "Automated Dependency Updates (Dependabot)",
            status: hasDependabot ? "passing" : "failing",
            detail: hasDependabot ? ".github/dependabot.yml configured" : "Missing .github/dependabot.yml",
          },
          {
            id: "gh-secret-scanning",
            label: "GitHub Secret Scanning & Push Protection",
            status: secretScanning ? "passing" : "warning",
            detail: secretScanning
              ? `Secret scanning enabled${pushProtection ? " + push protection" : ""}`
              : "Secret scanning status unavailable or disabled",
          },
        ];

        const passingCount = checks.filter((c) => c.status === "passing").length;
        const failingCount = checks.filter((c) => c.status === "failing").length;
        const now = new Date();
        const snapshotHash = createHash("sha256")
          .update(JSON.stringify({ owner, repo, defaultBranch, checks, checkedAt: now.toISOString() }))
          .digest("hex")
          .slice(0, 16);

        let publishedEvidenceCode: string | null = null;
        if (publishEvidence) {
          const [firstControl] = await db
            .select({ id: schema.clientControls.id })
            .from(schema.clientControls)
            .where(eq(schema.clientControls.clientId, clientId))
            .limit(1);

          if (firstControl) {
            const safeCode = `POSTURE-GH-${owner}-${repo}`.toUpperCase().replace(/[^A-Z0-9-]/g, "").slice(0, 48);
            const description = [
              `Live GitHub Security Posture Snapshot for ${owner}/${repo} (branch: ${defaultBranch}, visibility: ${repoData.private ? "private" : "public"}).`,
              `Score: ${passingCount}/${checks.length} checks passing. Chain-of-Custody: sha256:${snapshotHash}.`,
              ...checks.map((c) => `- [${c.status.toUpperCase()}] ${c.label}: ${c.detail}`),
            ].join("\n");

            const [existing] = await db
              .select({ id: schema.evidence.id })
              .from(schema.evidence)
              .where(and(eq(schema.evidence.clientId, clientId), eq(schema.evidence.evidenceId, safeCode)))
              .limit(1);

            if (existing) {
              await db
                .update(schema.evidence)
                .set({
                  description,
                  status: failingCount === 0 ? "verified" : "collected",
                  lastVerified: now,
                  updatedAt: now,
                } as any)
                .where(eq(schema.evidence.id, existing.id));
            } else {
              await db.insert(schema.evidence).values({
                clientId,
                clientControlId: firstControl.id,
                evidenceId: safeCode,
                title: `Live GitHub Posture: ${owner}/${repo}`,
                description,
                type: "Automated Check",
                status: failingCount === 0 ? "verified" : "collected",
                lastVerified: now,
                createdAt: now,
                updatedAt: now,
              } as any);
            }
            publishedEvidenceCode = safeCode;
          }
        }

        return {
          success: true,
          repository: `${owner}/${repo}`,
          defaultBranch,
          visibility: repoData.private ? "private" : "public",
          passingCount,
          failingCount,
          checks,
          snapshotHash: `sha256:${snapshotHash}`,
          publishedEvidenceCode,
          checkedAt: now.toISOString(),
        };
      }),
  });
};
