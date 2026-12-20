/**
 * 24/7 Autonomous AppSec/SBOM Sentinel & Incident/Crisis Watchdog Bots.
 */
import { eq, and, desc } from "drizzle-orm";
import { getDb } from "../../../db";
import { devProjects, evidence, incidents } from "../../../schema";
import { fetchGitHubRepoSnapshot } from "../../../lib/gitMitigationVerifier";
import { generateCycloneDxFromRepoFiles, enrichSbomWithOsvCves } from "../../../lib/interchange/sbomFromRepo";
import type { SentinelBot, Observation } from "./types";

// ------------------------------------------------------------------
// Bot 8: AppSec & SBOM CVE Sentinel (24/7 Git + OSV.dev Drift Watch)
// ------------------------------------------------------------------
export const appsecSbomSentinel: SentinelBot = {
  id: "appsec-sbom-sentinel",
  name: "AppSec & SBOM Sentinel",
  moduleKey: "appsecSbomSentinel",
  defaultSchedule: "daily",
  description: "Continuously checks registered application repos for live OSV.dev Critical/High CVEs and missing SBOM evidence.",

  async observe(ctx): Promise<Observation[]> {
    const db = await getDb();
    if (!db) return [];
    const out: Observation[] = [];

    const [projects, evRows] = await Promise.all([
      db.select()
        .from(devProjects)
        .where(eq(devProjects.clientId, ctx.clientId))
        .orderBy(desc(devProjects.id))
        .limit(10),
      db.select({ evidenceId: evidence.evidenceId })
        .from(evidence)
        .where(eq(evidence.clientId, ctx.clientId)),
    ]);

    const evSet = new Set(evRows.map((e: any) => String(e.evidenceId || "").toUpperCase()));

    // Flag projects missing SBOM evidence
    for (const proj of projects) {
      if (!evSet.has(`SBOM-APP-${proj.id}`)) {
        out.push({
          severity: "warning",
          title: `Missing SBOM evidence for application "${proj.name}"`,
          rationale: `Application "${proj.name}" has no published SBOM-APP-${proj.id} artifact in the Evidence Repository. OWASP SCVS & ASVS 5.0.0 V15.1.2 require an up-to-date Software Bill of Materials.`,
          entityType: "dev_project",
          entityId: proj.id,
          proposedAction: {
            kind: "create_task",
            priority: "medium",
            dueInDays: 14,
          },
          dedupeKey: `appsec-missing-sbom:${proj.id}`,
          confidence: 95,
          metadata: { projectId: proj.id, projectName: proj.name },
        });
      }
    }

    // Live OSV.dev CVE check on up to 2 GitHub-linked repositories per sweep
    const repoProjects = projects.filter((p: any) => p.repositoryUrl && /github\.com/i.test(String(p.repositoryUrl))).slice(0, 2);
    for (const proj of repoProjects) {
      try {
        const snapshot = await fetchGitHubRepoSnapshot({ repoUrl: String(proj.repositoryUrl) });
        const rawSbom = generateCycloneDxFromRepoFiles({
          appName: `${snapshot.owner}/${snapshot.repo}`,
          repoUrl: String(proj.repositoryUrl),
          commitSha: snapshot.commitSha,
          fileContents: snapshot.fileContents,
        });
        const enriched = await enrichSbomWithOsvCves(rawSbom, 4500);
        const critHigh = enriched?.summary.criticalOrHighVulnCount ?? 0;

        if (critHigh > 0) {
          const sampleIds = (enriched?.summary.vulnerabilities || [])
            .filter((v) => v.severity === "critical" || v.severity === "high")
            .slice(0, 5)
            .map((v) => v.id)
            .join(", ");

          out.push({
            severity: "critical",
            title: `${critHigh} Critical/High CVE(s) detected in "${proj.name}" (${snapshot.commitSha.slice(0, 7)})`,
            rationale: `Autonomous 24/7 OSV.dev SBOM scan of ${snapshot.owner}/${snapshot.repo}@${snapshot.commitSha.slice(0, 7)} detected ${critHigh} Critical/High vulnerability(ies): ${sampleIds || "see SBOM report"}. Immediate dependency patching required.`,
            entityType: "dev_project",
            entityId: proj.id,
            proposedAction: {
              kind: "escalate",
              priority: "critical",
              dueInDays: 7,
            },
            dedupeKey: `appsec-osv-cve:${proj.id}:${snapshot.commitSha.slice(0, 7)}`,
            confidence: 98,
            metadata: {
              projectId: proj.id,
              commitSha: snapshot.commitSha,
              criticalOrHighVulnCount: critHigh,
              sampleIds,
            },
          });
        }
      } catch {
        // Non-blocking: skip unreachable/private repos without PAT
      }
    }

    return out;
  },
};

// ------------------------------------------------------------------
// Bot 9: Incident & NIS2/DORA Crisis Watchdog
// ------------------------------------------------------------------
export const incidentCrisisWatchdog: SentinelBot = {
  id: "incident-crisis-watchdog",
  name: "Incident & NIS2/DORA Crisis Watchdog",
  moduleKey: "incidentCrisisWatchdog",
  defaultSchedule: "hourly",
  description: "Monitors open critical incidents, statutory NIS2 24h/72h and DORA 4h reporting clocks, and untriggered BCP plans.",

  async observe(ctx): Promise<Observation[]> {
    const db = await getDb();
    if (!db) return [];
    const out: Observation[] = [];
    const nowMs = ctx.now.getTime();

    const rows = await db.select()
      .from(incidents)
      .where(and(eq(incidents.clientId, ctx.clientId)))
      .orderBy(desc(incidents.id))
      .limit(50);

    for (const inc of rows) {
      if (inc.archivedAt) continue;
      const status = String(inc.status || "open").toLowerCase();
      if (status === "closed" || status === "resolved") continue;

      const anchor = inc.awareAt || inc.detectedAt || inc.createdAt;
      const elapsedHours = anchor ? Math.max(0, Math.round((nowMs - new Date(anchor).getTime()) / 3600000)) : 0;

      // 1. NIS2 Art. 23 24h Early Warning approaching or breached
      if (inc.isSignificant && !inc.earlyWarningSentAt && elapsedHours >= 12) {
        const remaining = Math.max(0, 24 - elapsedHours);
        out.push({
          severity: "critical",
          title: `NIS2 24h Early Warning ${remaining === 0 ? "OVERDUE" : `due in ${remaining}h`}: ${inc.title}`,
          rationale: `Significant incident #${inc.id} ("${inc.title}") has been open for ${elapsedHours}h without a submitted NIS2 Art. 23 Early Warning to the national CSIRT.`,
          entityType: "incident",
          entityId: inc.id,
          proposedAction: {
            kind: "escalate",
            priority: "critical",
            dueInDays: 1,
          },
          dedupeKey: `nis2-24h:${inc.id}`,
          confidence: 99,
          metadata: { incidentId: inc.id, elapsedHours, remaining },
        });
      }

      // 2. DORA Major ICT 4h Initial Notification approaching or breached
      if (inc.doraMajor && !inc.doraInitialReportSentAt && elapsedHours >= 2) {
        const remaining = Math.max(0, 4 - elapsedHours);
        out.push({
          severity: "critical",
          title: `DORA 4h Major ICT Report ${remaining === 0 ? "OVERDUE" : `due in ${remaining}h`}: ${inc.title}`,
          rationale: `Major ICT incident #${inc.id} ("${inc.title}") requires initial DORA RTS regulatory notification within 4 hours of classification (${elapsedHours}h elapsed).`,
          entityType: "incident",
          entityId: inc.id,
          proposedAction: {
            kind: "escalate",
            priority: "critical",
            dueInDays: 1,
          },
          dedupeKey: `dora-4h:${inc.id}`,
          confidence: 99,
          metadata: { incidentId: inc.id, elapsedHours, remaining },
        });
      }

      // 3. Critical incident without BCP activation
      if (String(inc.severity || "").toLowerCase() === "critical" && !inc.isContinuityTriggered) {
        out.push({
          severity: "warning",
          title: `Critical Incident #${inc.id} has no BCP Plan activated`,
          rationale: `Critical incident "${inc.title}" is active (${elapsedHours}h elapsed) with Business Continuity activation still false. Evaluate activating a BCP Recovery Plan and Call Tree.`,
          entityType: "incident",
          entityId: inc.id,
          proposedAction: {
            kind: "create_task",
            priority: "high",
            dueInDays: 1,
          },
          dedupeKey: `inc-no-bcp:${inc.id}`,
          confidence: 92,
          metadata: { incidentId: inc.id, elapsedHours },
        });
      }
    }

    return out;
  },
};
