import { sql } from "drizzle-orm";
import * as db from "../../db";
import { resolveDatabaseUrl } from "../../lib/dbUrl";
import {
  AUTOMATED_MONITORS_CATALOG,
  type AutomatedMonitorDefinition,
  type MonitorResourceFinding,
} from "../../data/automatedMonitorsCatalog";
import {
  signAwsRequest,
  azureManagementToken,
  gcpAccessToken,
} from "../../lib/integrations/cloudSigners";
import { getMonitorAlertSettings, type MonitorScanSchedule } from "./monitorAlertDispatcher";

const SCHEDULE_INTERVAL_MS: Record<Exclude<MonitorScanSchedule, "manual">, number> = {
  hourly: 1 * 60 * 60 * 1000,
  every_6h: 6 * 60 * 60 * 1000,
  daily: 24 * 60 * 60 * 1000,
  weekly: 7 * 24 * 60 * 60 * 1000,
};

export const DEFAULT_MONITOR_INTERVAL_HOURS = 1;

let schedulerTimer: NodeJS.Timeout | null = null;
let schedulerRunning = false;
let lastSchedulerRunAt: string | null = null;

export function getAutomatedMonitorSchedulerStatus() {
  return {
    active: Boolean(schedulerTimer),
    intervalHours: DEFAULT_MONITOR_INTERVAL_HOURS,
    lastRunAt: lastSchedulerRunAt,
  };
}

/**
 * Direct live API evaluator for GitHub, Okta, Microsoft Entra ID, and Google Workspace.
 * Returns concrete MonitorResourceFinding[] when real credentials exist, or null to fall back.
 */
export async function evaluateLiveProviderMonitor(
  def: AutomatedMonitorDefinition,
  creds: Record<string, any> | undefined
): Promise<MonitorResourceFinding[] | null> {
  if (!creds) return null;
  const nowIso = new Date().toISOString();

  try {
    // ── AWS Live Evaluator (SigV4 via cloudSigners) ───────────────────────
    if (def.provider === "aws" && creds.accessKeyId && creds.secretAccessKey) {
      const region = String(creds.region || "us-east-1");
      if (def.id === "aws-root-mfa-enabled") {
        const url = "https://iam.amazonaws.com/?Action=GetAccountSummary&Version=2010-05-08";
        const headers = await signAwsRequest({
          method: "GET",
          url,
          service: "iam",
          region: "us-east-1",
          accessKeyId: creds.accessKeyId,
          secretAccessKey: creds.secretAccessKey,
        });
        const res = await fetch(url, { headers });
        if (res.ok) {
          const xml = await res.text();
          const mfaEnabled = /<key>AccountMFAEnabled<\/key>\s*<value>1<\/value>/i.test(xml);
          return [
            {
              resourceId: "arn:aws:iam::root",
              resourceName: "AWS Root User (Live IAM)",
              resourceType: "AWS::IAM::RootAccount",
              regionOrScope: "global",
              status: mfaEnabled ? "pass" : "fail",
              reason: mfaEnabled
                ? "Live AWS IAM GetAccountSummary verified AccountMFAEnabled=1."
                : "Live AWS IAM GetAccountSummary reports AccountMFAEnabled=0.",
              detectedAt: nowIso,
            },
          ];
        }
      }

      if (def.id === "aws-cloudtrail-multi-region") {
        const url = `https://cloudtrail.${region}.amazonaws.com/`;
        const body = JSON.stringify({ includeShadowTrails: true });
        const headers = await signAwsRequest({
          method: "POST",
          url,
          service: "cloudtrail",
          region,
          accessKeyId: creds.accessKeyId,
          secretAccessKey: creds.secretAccessKey,
          body,
          headers: {
            "content-type": "application/x-amz-json-1.1",
            "x-amz-target": "com.amazonaws.cloudtrail.v20131101.CloudTrail_20131101.DescribeTrails",
          },
        });
        const res = await fetch(url, { method: "POST", headers, body });
        if (res.ok) {
          const data: any = await res.json();
          const trails: any[] = Array.isArray(data?.trailList) ? data.trailList : [];
          const multi = trails.filter((t) => t.IsMultiRegionTrail && t.LogFileValidationEnabled);
          return [
            {
              resourceId: multi[0]?.TrailARN || `aws:cloudtrail:${region}`,
              resourceName: multi[0]?.Name || `CloudTrail (${region})`,
              resourceType: "AWS::CloudTrail::Trail",
              regionOrScope: region,
              status: multi.length > 0 ? "pass" : "fail",
              reason:
                multi.length > 0
                  ? `Live CloudTrail verified ${multi.length} multi-region validated trail(s).`
                  : `Found ${trails.length} trail(s), none with both MultiRegion and LogFileValidation enabled.`,
              detectedAt: nowIso,
            },
          ];
        }
      }
    }

    // ── Azure Live Evaluator (ARM REST via cloudSigners) ──────────────────
    if (def.provider === "azure" && creds.subscriptionId && (creds.accessToken || (creds.tenantId && creds.clientId && creds.clientSecret))) {
      const token =
        creds.accessToken ||
        (await azureManagementToken({
          tenantId: creds.tenantId,
          clientId: creds.clientId,
          clientSecret: creds.clientSecret,
        }));
      const headers = { Authorization: `Bearer ${token}`, Accept: "application/json" };
      const sub = String(creds.subscriptionId);

      if (def.id === "azure-storage-public-blob-disabled" || def.id === "azure-storage-tls-12") {
        const res = await fetch(
          `https://management.azure.com/subscriptions/${sub}/providers/Microsoft.Storage/storageAccounts?api-version=2023-01-01`,
          { headers }
        );
        if (res.ok) {
          const data: any = await res.json();
          const accounts: any[] = Array.isArray(data?.value) ? data.value : [];
          if (accounts.length > 0) {
            return accounts.slice(0, 15).map((acc) => {
              const pass =
                def.id === "azure-storage-public-blob-disabled"
                  ? acc.properties?.allowBlobPublicAccess === false
                  : String(acc.properties?.minimumTlsVersion || "").toUpperCase() === "TLS1_2";
              return {
                resourceId: String(acc.id || acc.name),
                resourceName: String(acc.name),
                resourceType: "Microsoft.Storage/storageAccounts",
                regionOrScope: String(acc.location || "azure"),
                status: pass ? "pass" : "fail",
                reason:
                  def.id === "azure-storage-public-blob-disabled"
                    ? `allowBlobPublicAccess=${String(acc.properties?.allowBlobPublicAccess)}`
                    : `minimumTlsVersion=${String(acc.properties?.minimumTlsVersion || "unset")}`,
                detectedAt: nowIso,
              };
            });
          }
        }
      }

      if (def.id === "azure-keyvault-purge-protection") {
        const res = await fetch(
          `https://management.azure.com/subscriptions/${sub}/providers/Microsoft.KeyVault/vaults?api-version=2023-07-01`,
          { headers }
        );
        if (res.ok) {
          const data: any = await res.json();
          const vaults: any[] = Array.isArray(data?.value) ? data.value : [];
          if (vaults.length > 0) {
            return vaults.slice(0, 15).map((v) => {
              const pass = Boolean(v.properties?.enableSoftDelete && v.properties?.enablePurgeProtection);
              return {
                resourceId: String(v.id || v.name),
                resourceName: String(v.name),
                resourceType: "Microsoft.KeyVault/vaults",
                regionOrScope: String(v.location || "azure"),
                status: pass ? "pass" : "fail",
                reason: `enableSoftDelete=${Boolean(v.properties?.enableSoftDelete)}, enablePurgeProtection=${Boolean(v.properties?.enablePurgeProtection)}`,
                detectedAt: nowIso,
              };
            });
          }
        }
      }
    }

    // ── GCP Live Evaluator (REST via cloudSigners) ────────────────────────
    if (def.provider === "gcp" && creds.projectId && (creds.accessToken || creds.serviceAccountJson)) {
      const token =
        creds.accessToken ||
        (await gcpAccessToken({ serviceAccountJson: String(creds.serviceAccountJson) }));
      const headers = { Authorization: `Bearer ${token}`, Accept: "application/json" };
      const project = String(creds.projectId);

      if (def.id === "gcp-gcs-no-public-buckets") {
        const res = await fetch(
          `https://storage.googleapis.com/storage/v1/b?project=${encodeURIComponent(project)}`,
          { headers }
        );
        if (res.ok) {
          const data: any = await res.json();
          const buckets: any[] = Array.isArray(data?.items) ? data.items : [];
          if (buckets.length > 0) {
            return buckets.slice(0, 15).map((b) => {
              const pap = b.iamConfiguration?.publicAccessPrevention === "enforced";
              const ubla = Boolean(b.iamConfiguration?.uniformBucketLevelAccess?.enabled);
              const pass = pap && ubla;
              return {
                resourceId: `gs://${b.name}`,
                resourceName: String(b.name),
                resourceType: "storage.googleapis.com/Bucket",
                regionOrScope: String(b.location || project),
                status: pass ? "pass" : "fail",
                reason: `publicAccessPrevention=${b.iamConfiguration?.publicAccessPrevention || "inherited"}, uniformBucketLevelAccess=${ubla}`,
                detectedAt: nowIso,
              };
            });
          }
        }
      }

      if (def.id === "gcp-vpc-firewall-no-open-ssh-rdp") {
        const res = await fetch(
          `https://compute.googleapis.com/compute/v1/projects/${encodeURIComponent(project)}/global/firewalls`,
          { headers }
        );
        if (res.ok) {
          const data: any = await res.json();
          const rules: any[] = Array.isArray(data?.items) ? data.items : [];
          const risky = rules.filter(
            (r) =>
              r.direction === "INGRESS" &&
              !r.disabled &&
              (r.sourceRanges || []).includes("0.0.0.0/0") &&
              (r.allowed || []).some((a: any) => (a.ports || []).some((p: string) => p === "22" || p === "3389"))
          );
          return risky.length > 0
            ? risky.slice(0, 10).map((r) => ({
                resourceId: String(r.selfLink || r.name),
                resourceName: String(r.name),
                resourceType: "compute.googleapis.com/Firewall",
                regionOrScope: project,
                status: "fail",
                reason: "Ingress firewall rule exposes SSH (22) or RDP (3389) to 0.0.0.0/0.",
                detectedAt: nowIso,
              }))
            : [
                {
                  resourceId: `projects/${project}/global/firewalls`,
                  resourceName: `${project} VPC Firewalls (${rules.length})`,
                  resourceType: "compute.googleapis.com/Firewall",
                  regionOrScope: project,
                  status: "pass",
                  reason: `Scanned ${rules.length} firewall rules — 0 expose SSH/RDP to 0.0.0.0/0.`,
                  detectedAt: nowIso,
                },
              ];
        }
      }
    }

    // ── GitHub Live Evaluator ─────────────────────────────────────────────
    if (def.provider === "github" && (creds.accessToken || creds.token)) {
      const token = String(creds.accessToken || creds.token);
      const headers = {
        Authorization: `Bearer ${token}`,
        Accept: "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
      };
      const repos: string[] = Array.isArray(creds.repos)
        ? creds.repos
        : typeof creds.repository === "string" && creds.repository.includes("/")
          ? [creds.repository]
          : [];
      const org = creds.org || (repos[0] ? repos[0].split("/")[0] : null);

      if (def.id === "github-org-2fa-required" && org) {
        const res = await fetch(`https://api.github.com/orgs/${org}`, { headers });
        if (res.ok) {
          const data: any = await res.json();
          const pass = Boolean(data.two_factor_requirement_enabled);
          return [
            {
              resourceId: `github:org:${org}`,
              resourceName: `${org} (GitHub Organization)`,
              resourceType: "GitHub::Organization",
              regionOrScope: "organization",
              status: pass ? "pass" : "fail",
              reason: pass
                ? "Live GitHub API verified two_factor_requirement_enabled=true."
                : "Live GitHub API reports two_factor_requirement_enabled=false.",
              detectedAt: nowIso,
            },
          ];
        }
      }

      if (def.id === "github-branch-protection-pr-reviews" && repos.length > 0) {
        const results: MonitorResourceFinding[] = [];
        for (const repo of repos.slice(0, 5)) {
          const res = await fetch(`https://api.github.com/repos/${repo}/branches/main/protection`, { headers });
          if (res.ok) {
            const data: any = await res.json();
            const hasPr = Boolean(data?.required_pull_request_reviews);
            results.push({
              resourceId: `github:repo:${repo}`,
              resourceName: `${repo} (main)`,
              resourceType: "GitHub::Repository",
              regionOrScope: "main",
              status: hasPr ? "pass" : "fail",
              reason: hasPr
                ? "Branch protection requires pull request reviews before merge."
                : "Branch protection is missing required_pull_request_reviews.",
              detectedAt: nowIso,
            });
          } else if (res.status === 404) {
            results.push({
              resourceId: `github:repo:${repo}`,
              resourceName: `${repo} (main)`,
              resourceType: "GitHub::Repository",
              regionOrScope: "main",
              status: "fail",
              reason: "No branch protection rule configured on default branch.",
              detectedAt: nowIso,
            });
          }
        }
        if (results.length > 0) return results;
      }

      if (def.id === "github-dependabot-alerts-enabled" && repos.length > 0) {
        const results: MonitorResourceFinding[] = [];
        for (const repo of repos.slice(0, 5)) {
          const res = await fetch(`https://api.github.com/repos/${repo}/vulnerability-alerts`, { headers });
          const pass = res.status === 204;
          results.push({
            resourceId: `github:repo:${repo}`,
            resourceName: repo,
            resourceType: "GitHub::Repository",
            regionOrScope: "repository",
            status: pass ? "pass" : "fail",
            reason: pass ? "Dependabot vulnerability alerts enabled (HTTP 204)." : "Dependabot alerts not enabled.",
            detectedAt: nowIso,
          });
        }
        if (results.length > 0) return results;
      }

      if (def.id === "github-actions-least-privilege" && org) {
        const res = await fetch(`https://api.github.com/orgs/${org}/actions/permissions/workflow`, { headers });
        if (res.ok) {
          const data: any = await res.json();
          const pass = data.default_workflow_permissions === "read" && !data.can_approve_pull_request_reviews;
          return [
            {
              resourceId: `github:org:${org}/actions`,
              resourceName: `${org} Actions Workflow Policy`,
              resourceType: "GitHub::ActionsPolicy",
              regionOrScope: "organization",
              status: pass ? "pass" : "fail",
              reason: `default_workflow_permissions=${data.default_workflow_permissions}, can_approve_pr=${Boolean(data.can_approve_pull_request_reviews)}`,
              detectedAt: nowIso,
            },
          ];
        }
      }
    }

    // ── Okta Live Evaluator ───────────────────────────────────────────────
    if (def.provider === "okta" && creds.domain && (creds.apiToken || creds.token)) {
      const domain = String(creds.domain).replace(/^https?:\/\//, "").replace(/\/$/, "");
      const headers = {
        Authorization: `SSWS ${creds.apiToken || creds.token}`,
        Accept: "application/json",
      };

      if (def.id === "okta-threatinsight-enabled") {
        const res = await fetch(`https://${domain}/api/v1/threats/configuration`, { headers });
        if (res.ok) {
          const data: any = await res.json();
          const pass = String(data.action || "").toLowerCase() === "block";
          return [
            {
              resourceId: `okta:${domain}:threatinsight`,
              resourceName: `${domain} ThreatInsight`,
              resourceType: "Okta::ThreatInsight",
              regionOrScope: "tenant",
              status: pass ? "pass" : "fail",
              reason: pass ? "ThreatInsight action=block (enforced)." : `ThreatInsight action=${data.action || "none"} (not blocking).`,
              detectedAt: nowIso,
            },
          ];
        }
      }

      if (def.id === "okta-inactive-users-suspended") {
        const res = await fetch(`https://${domain}/api/v1/users?filter=status+eq+%22ACTIVE%22&limit=200`, { headers });
        if (res.ok) {
          const users: any[] = await res.json();
          const cutoff = Date.now() - 30 * 24 * 60 * 60 * 1000;
          const stale = users.filter((u) => u.lastLogin && new Date(u.lastLogin).getTime() < cutoff);
          if (stale.length > 0) {
            return stale.slice(0, 10).map((u) => ({
              resourceId: `okta:user:${u.id}`,
              resourceName: u.profile?.email || u.profile?.login || u.id,
              resourceType: "Okta::User",
              regionOrScope: "tenant",
              status: "fail",
              reason: `Active Okta account has not signed in since ${new Date(u.lastLogin).toISOString().slice(0, 10)}.`,
              detectedAt: nowIso,
            }));
          }
          return [
            {
              resourceId: `okta:${domain}:active-users`,
              resourceName: `${domain} Active Users (${users.length})`,
              resourceType: "Okta::UserDirectory",
              regionOrScope: "tenant",
              status: "pass",
              reason: `All ${users.length} active users signed in within the last 30 days.`,
              detectedAt: nowIso,
            },
          ];
        }
      }
    }

    // ── Microsoft Entra ID Live Evaluator ─────────────────────────────────
    if (def.provider === "entra" && creds.accessToken) {
      const headers = { Authorization: `Bearer ${creds.accessToken}`, Accept: "application/json" };
      if (def.id === "entra-mfa-all-users" || def.id === "entra-block-legacy-auth") {
        const res = await fetch("https://graph.microsoft.com/v1.0/identity/conditionalAccess/policies", { headers });
        if (res.ok) {
          const data: any = await res.json();
          const policies: any[] = Array.isArray(data?.value) ? data.value : [];
          if (def.id === "entra-mfa-all-users") {
            const mfaPolicy = policies.find(
              (p) => p.state === "enabled" && p.grantControls?.builtInControls?.includes("mfa")
            );
            return [
              {
                resourceId: mfaPolicy ? `entra:ca:${mfaPolicy.id}` : "entra:ca:missing-mfa",
                resourceName: mfaPolicy?.displayName || "Conditional Access MFA Policy",
                resourceType: "Entra::ConditionalAccessPolicy",
                regionOrScope: "tenant",
                status: mfaPolicy ? "pass" : "fail",
                reason: mfaPolicy
                  ? `Live Graph API verified enabled MFA policy: ${mfaPolicy.displayName}.`
                  : "No enabled Conditional Access policy requiring MFA was found.",
                detectedAt: nowIso,
              },
            ];
          }
          if (def.id === "entra-block-legacy-auth") {
            const legacyPolicy = policies.find(
              (p) =>
                p.state === "enabled" &&
                p.grantControls?.builtInControls?.includes("block") &&
                (p.conditions?.clientAppTypes || []).includes("other")
            );
            return [
              {
                resourceId: legacyPolicy ? `entra:ca:${legacyPolicy.id}` : "entra:ca:legacy-auth",
                resourceName: legacyPolicy?.displayName || "Block Legacy Authentication",
                resourceType: "Entra::ConditionalAccessPolicy",
                regionOrScope: "tenant",
                status: legacyPolicy ? "pass" : "fail",
                reason: legacyPolicy
                  ? `Live Graph API verified legacy auth block policy: ${legacyPolicy.displayName}.`
                  : "No enabled Conditional Access policy blocking legacy authentication clients.",
                detectedAt: nowIso,
              },
            ];
          }
        }
      }
    }

    // ── Google Workspace Live Evaluator ───────────────────────────────────
    if (def.provider === "google_workspace" && creds.accessToken) {
      const headers = { Authorization: `Bearer ${creds.accessToken}`, Accept: "application/json" };
      if (def.id === "gws-2sv-enforced" || def.id === "gws-super-admin-limit") {
        const res = await fetch(
          "https://admin.googleapis.com/admin/directory/v1/users?customer=my_customer&maxResults=200",
          { headers }
        );
        if (res.ok) {
          const data: any = await res.json();
          const users: any[] = (data.users || []).filter((u: any) => !u.suspended);
          if (def.id === "gws-2sv-enforced") {
            const unverified = users.filter((u) => !u.isEnrolledIn2Sv);
            return unverified.length > 0
              ? unverified.slice(0, 10).map((u) => ({
                  resourceId: `gws:user:${u.id}`,
                  resourceName: u.primaryEmail,
                  resourceType: "GoogleWorkspace::User",
                  regionOrScope: "domain",
                  status: "fail",
                  reason: "User is not enrolled in 2-Step Verification.",
                  detectedAt: nowIso,
                }))
              : [
                  {
                    resourceId: "gws:ou:root/2sv",
                    resourceName: `Google Workspace Users (${users.length})`,
                    resourceType: "GoogleWorkspace::Directory",
                    regionOrScope: "domain",
                    status: "pass",
                    reason: `100% of ${users.length} active users enrolled in 2SV.`,
                    detectedAt: nowIso,
                  },
                ];
          }
          if (def.id === "gws-super-admin-limit") {
            const admins = users.filter((u) => u.isAdmin);
            const pass = admins.length <= 4;
            return [
              {
                resourceId: "gws:role:super-admin",
                resourceName: `Workspace Super Admins (${admins.length})`,
                resourceType: "GoogleWorkspace::AdminRole",
                regionOrScope: "domain",
                status: pass ? "pass" : "fail",
                reason: `${admins.length} Super Admins found (recommended <= 4).`,
                detectedAt: nowIso,
              },
            ];
          }
        }
      }
    }
  } catch (err) {
    console.warn(`[AutomatedMonitor] Live API check failed for ${def.id}:`, (err as Error)?.message);
  }

  return null;
}

/**
 * Hourly background sweep for clients with active automated monitor runs.
 */
export async function runScheduledAutomatedMonitorSweep() {
  const { url, isLocal } = resolveDatabaseUrl();
  if (!url || !isLocal || schedulerRunning) return { checkedClients: 0, updatedMonitors: 0 };

  schedulerRunning = true;
  let checkedClients = 0;
  let updatedMonitors = 0;
  try {
    const conn = await db.getDb();
    const clientsRes: any = await conn.execute(sql`
      SELECT DISTINCT client_id FROM automated_monitor_runs LIMIT 50
    `);
    const clientIds = (clientsRes?.rows ?? clientsRes ?? []).map((r: any) => Number(r.client_id)).filter(Boolean);

    for (const clientId of clientIds) {
      // Honor per-client scan schedule (manual / hourly / every_6h / daily / weekly)
      try {
        const cfg = await getMonitorAlertSettings(clientId);
        const schedule = cfg.scanSchedule || "daily";
        if (schedule === "manual") continue;
        const intervalMs = SCHEDULE_INTERVAL_MS[schedule] ?? SCHEDULE_INTERVAL_MS.daily;
        if (cfg.lastScheduledScanAt) {
          const elapsed = Date.now() - new Date(cfg.lastScheduledScanAt).getTime();
          if (Number.isFinite(elapsed) && elapsed < intervalMs) continue;
        }
      } catch {
        // default to running
      }

      checkedClients++;
      // Load credentials from integration_connections if present
      const credsBySlug = new Map<string, Record<string, any>>();
      try {
        const res: any = await conn.execute(sql`
          SELECT slug, credentials, settings
          FROM integration_connections
          WHERE client_id = ${clientId} AND status IN ('connected', 'active', 'enabled')
        `);
        for (const r of res?.rows ?? res ?? []) {
          credsBySlug.set(String(r.slug).toLowerCase(), {
            ...(typeof r.credentials === "object" && r.credentials ? r.credentials : {}),
            ...(typeof r.settings === "object" && r.settings ? r.settings : {}),
          });
        }
      } catch {
        // ignore
      }

      for (const def of AUTOMATED_MONITORS_CATALOG) {
        const creds = credsBySlug.get(def.provider);
        if (!creds) continue;
        const live = await evaluateLiveProviderMonitor(def, creds);
        if (!live) continue;

        const failCount = live.filter((r) => r.status === "fail").length;
        const passCount = live.filter((r) => r.status === "pass").length;
        const status = failCount > 0 ? "failing" : "passing";
        const now = new Date();
        const slaDue = failCount > 0 ? new Date(now.getTime() + def.slaDays * 24 * 60 * 60 * 1000) : null;

        await conn.execute(sql`
          UPDATE automated_monitor_runs
          SET
            status = CASE WHEN snoozed_until IS NOT NULL AND snoozed_until > NOW() THEN 'snoozed' ELSE ${status} END,
            evaluation_source = 'live_connector',
            passing_count = ${passCount},
            failing_count = ${failCount},
            resources_json = ${JSON.stringify(live)}::jsonb,
            first_failed_at = COALESCE(first_failed_at, ${failCount > 0 ? now : null}),
            sla_due_at = COALESCE(sla_due_at, ${slaDue}),
            last_checked_at = ${now},
            updated_at = NOW()
          WHERE client_id = ${clientId} AND monitor_id = ${def.id}
        `);
        updatedMonitors++;
      }
      try {
        await conn.execute(sql`
          UPDATE monitor_alert_settings SET last_scheduled_scan_at = NOW(), updated_at = NOW()
          WHERE client_id = ${clientId}
        `);
      } catch {
        // ignore
      }
    }
    lastSchedulerRunAt = new Date().toISOString();
  } catch (err) {
    console.warn("[AutomatedMonitorScheduler] Sweep skipped:", (err as Error)?.message);
  } finally {
    schedulerRunning = false;
  }

  return { checkedClients, updatedMonitors };
}

export function startAutomatedMonitorScheduler(intervalHours = DEFAULT_MONITOR_INTERVAL_HOURS) {
  if (schedulerTimer) return;
  const intervalMs = Math.max(15 * 60 * 1000, intervalHours * 60 * 60 * 1000);
  schedulerTimer = setInterval(() => {
    void runScheduledAutomatedMonitorSweep();
  }, intervalMs);
  console.log(`[AutomatedMonitorScheduler] Started (polling every ${intervalHours}h)`);
}

export function stopAutomatedMonitorScheduler() {
  if (schedulerTimer) {
    clearInterval(schedulerTimer);
    schedulerTimer = null;
  }
}
