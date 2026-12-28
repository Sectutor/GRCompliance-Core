import { sql } from "drizzle-orm";
import { getDb } from "../../db";
import { EmailService } from "../../lib/email/service";

let alertTableEnsured = false;

export type MonitorScanSchedule = "manual" | "hourly" | "every_6h" | "daily" | "weekly";

async function ensureAlertSettingsTable(db: any) {
  if (alertTableEnsured) return;
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS monitor_alert_settings (
      client_id INTEGER PRIMARY KEY,
      slack_webhook_url TEXT NULL,
      teams_webhook_url TEXT NULL,
      alert_emails JSONB NOT NULL DEFAULT '[]'::jsonb,
      notify_on_failure BOOLEAN NOT NULL DEFAULT true,
      notify_on_sla_24h BOOLEAN NOT NULL DEFAULT true,
      notify_on_leaver_risk BOOLEAN NOT NULL DEFAULT true,
      scan_schedule VARCHAR(24) NOT NULL DEFAULT 'daily',
      last_scheduled_scan_at TIMESTAMP NULL,
      updated_at TIMESTAMP NOT NULL DEFAULT NOW()
    )
  `);
  await db.execute(sql`ALTER TABLE monitor_alert_settings ADD COLUMN IF NOT EXISTS scan_schedule VARCHAR(24) NOT NULL DEFAULT 'daily'`);
  await db.execute(sql`ALTER TABLE monitor_alert_settings ADD COLUMN IF NOT EXISTS last_scheduled_scan_at TIMESTAMP NULL`);
  alertTableEnsured = true;
}

export interface MonitorAlertSettings {
  slackWebhookUrl: string;
  teamsWebhookUrl: string;
  alertEmails: string[];
  notifyOnFailure: boolean;
  notifyOnSla24h: boolean;
  notifyOnLeaverRisk: boolean;
  scanSchedule?: MonitorScanSchedule;
  lastScheduledScanAt?: string | null;
}

export async function getMonitorAlertSettings(clientId: number): Promise<MonitorAlertSettings> {
  const db = await getDb();
  await ensureAlertSettingsTable(db);

  const res: any = await db.execute(sql`
    SELECT * FROM monitor_alert_settings WHERE client_id = ${clientId} LIMIT 1
  `);
  const row = (res?.rows ?? res ?? [])[0];
  return {
    slackWebhookUrl: row?.slack_webhook_url || "",
    teamsWebhookUrl: row?.teams_webhook_url || "",
    alertEmails: Array.isArray(row?.alert_emails) ? row.alert_emails : [],
    notifyOnFailure: row ? Boolean(row.notify_on_failure) : true,
    notifyOnSla24h: row ? Boolean(row.notify_on_sla_24h) : true,
    notifyOnLeaverRisk: row ? Boolean(row.notify_on_leaver_risk) : true,
    scanSchedule: (row?.scan_schedule as MonitorScanSchedule) || "daily",
    lastScheduledScanAt: row?.last_scheduled_scan_at ? new Date(row.last_scheduled_scan_at).toISOString() : null,
  };
}

export async function saveMonitorScanSchedule(clientId: number, scanSchedule: MonitorScanSchedule) {
  const db = await getDb();
  await ensureAlertSettingsTable(db);
  await db.execute(sql`
    INSERT INTO monitor_alert_settings (client_id, scan_schedule, updated_at)
    VALUES (${clientId}, ${scanSchedule}, NOW())
    ON CONFLICT (client_id)
    DO UPDATE SET scan_schedule = EXCLUDED.scan_schedule, updated_at = NOW()
  `);
}

export async function saveMonitorAlertSettings(clientId: number, settings: MonitorAlertSettings) {
  const db = await getDb();
  await ensureAlertSettingsTable(db);

  const cleanEmails = settings.alertEmails.map((e) => e.trim().toLowerCase()).filter((e) => e.includes("@"));
  await db.execute(sql`
    INSERT INTO monitor_alert_settings (
      client_id, slack_webhook_url, teams_webhook_url, alert_emails,
      notify_on_failure, notify_on_sla_24h, notify_on_leaver_risk, updated_at
    ) VALUES (
      ${clientId}, ${settings.slackWebhookUrl.trim() || null}, ${settings.teamsWebhookUrl.trim() || null},
      ${JSON.stringify(cleanEmails)}::jsonb, ${settings.notifyOnFailure},
      ${settings.notifyOnSla24h}, ${settings.notifyOnLeaverRisk}, NOW()
    )
    ON CONFLICT (client_id)
    DO UPDATE SET
      slack_webhook_url = EXCLUDED.slack_webhook_url,
      teams_webhook_url = EXCLUDED.teams_webhook_url,
      alert_emails = EXCLUDED.alert_emails,
      notify_on_failure = EXCLUDED.notify_on_failure,
      notify_on_sla_24h = EXCLUDED.notify_on_sla_24h,
      notify_on_leaver_risk = EXCLUDED.notify_on_leaver_risk,
      updated_at = NOW()
  `);
}

export async function dispatchMonitorAlert(params: {
  clientId: number;
  title: string;
  severity: "critical" | "high" | "medium" | "info";
  summary: string;
  details?: string[];
  linkUrl?: string;
}): Promise<{ slackSent: boolean; teamsSent: boolean; emailsSent: number }> {
  const settings = await getMonitorAlertSettings(params.clientId);
  let slackSent = false;
  let teamsSent = false;
  let emailsSent = 0;

  const badge = params.severity.toUpperCase();
  const detailLines = (params.details || []).slice(0, 8);

  // 1. Slack Incoming Webhook (Block Kit)
  if (settings.slackWebhookUrl) {
    try {
      const res = await fetch(settings.slackWebhookUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: `[${badge}] ${params.title}: ${params.summary}`,
          blocks: [
            {
              type: "header",
              text: { type: "plain_text", text: `[${badge}] ${params.title}` },
            },
            {
              type: "section",
              text: {
                type: "mrkdwn",
                text: `${params.summary}${detailLines.length ? "\n" + detailLines.map((d) => `• ${d}`).join("\n") : ""}`,
              },
            },
          ],
        }),
      });
      slackSent = res.ok;
    } catch (err) {
      console.warn("[MonitorAlerts] Slack webhook failed:", (err as Error)?.message);
    }
  }

  // 2. Microsoft Teams Incoming Webhook (MessageCard)
  if (settings.teamsWebhookUrl) {
    try {
      const res = await fetch(settings.teamsWebhookUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          "@type": "MessageCard",
          "@context": "http://schema.org/extensions",
          themeColor: params.severity === "critical" ? "DC2626" : params.severity === "high" ? "EA580C" : "1C4D8D",
          summary: params.title,
          sections: [
            {
              activityTitle: `[${badge}] ${params.title}`,
              activitySubtitle: params.summary,
              facts: detailLines.map((d, i) => ({ name: `Item ${i + 1}`, value: d })),
            },
          ],
        }),
      });
      teamsSent = res.ok;
    } catch (err) {
      console.warn("[MonitorAlerts] Teams webhook failed:", (err as Error)?.message);
    }
  }

  // 3. Email Alerts
  for (const recipient of settings.alertEmails) {
    try {
      await EmailService.send({
        to: recipient,
        subject: `[${badge}] GRCompliance Alert: ${params.title}`,
        html: `
          <div style="font-family: sans-serif; color: #1e293b; max-width: 580px;">
            <h2 style="color: #1C4D8D;">[${badge}] ${params.title}</h2>
            <p>${params.summary}</p>
            ${
              detailLines.length > 0
                ? `<ul style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:14px 28px;">${detailLines.map((d) => `<li style="margin:5px 0;">${d}</li>`).join("")}</ul>`
                : ""
            }
          </div>
        `,
      });
      emailsSent++;
    } catch {
      // non-blocking
    }
  }

  return { slackSent, teamsSent, emailsSent };
}
