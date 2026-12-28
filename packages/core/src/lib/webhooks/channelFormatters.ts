/**
 * Native Microsoft Teams (Adaptive Cards v1.4) & Slack (Block Kit)
 * webhook formatters for GRCompliance live TPRM & MOAT alerts.
 *
 * Generic endpoints (Jira, ServiceNow, n8n, Zapier, custom APIs) continue to
 * receive the standard HMAC-SHA256 signed JSON envelope untouched.
 */

export type WebhookChannelKind = "teams" | "slack" | "generic";

export function detectWebhookChannel(targetUrl: string): WebhookChannelKind {
  try {
    const host = new URL(targetUrl).hostname.toLowerCase();
    if (
      host.endsWith(".webhook.office.com") ||
      host.endsWith(".logic.azure.com") ||
      host.endsWith(".powerplatform.com") ||
      host.includes("teams.microsoft.com")
    ) {
      return "teams";
    }
    if (host === "hooks.slack.com" || host === "hooks.slack-gov.com") {
      return "slack";
    }
  } catch {
    // Fallback to generic JSON
  }
  return "generic";
}

interface NormalizedAlert {
  title: string;
  subtitle: string;
  severity: "critical" | "warning" | "good" | "info";
  facts: Array<{ label: string; value: string }>;
  actionUrl?: string;
  actionLabel?: string;
}

function normalizeEventForCard(event: string, data: any): NormalizedAlert {
  const d = (data && typeof data === "object" ? data : {}) as Record<string, any>;
  const actionUrl = typeof d.actionUrl === "string" ? d.actionUrl : undefined;

  switch (event) {
    case "vendor.questionnaire.submitted":
      return {
        title: `Supplier Questionnaire Submitted: ${d.vendorName || "Supplier"}`,
        subtitle: `${d.answerCount ?? 0} Ed25519-signed Live-Backed answers are ready for TPRM review.`,
        severity: "good",
        facts: [
          { label: "Supplier", value: String(d.vendorName || "—") },
          { label: "Mode", value: String(d.mode || "GRCompliance Live-Backed") },
          { label: "Answers", value: `${d.answerCount ?? 0} questions` },
        ],
        actionUrl,
        actionLabel: "Review Assessment in GRCompliance",
      };

    case "vendor.followup.replied":
      return {
        title: `Vendor Replied on Mitigation Thread: ${d.vendorName || "Supplier"}`,
        subtitle: `${d.senderName || "External Vendor"} updated ${d.updatedCount ?? 1} flagged question(s) via ${d.channel || "Portal / Email"}.`,
        severity: "info",
        facts: [
          { label: "Supplier", value: String(d.vendorName || "—") },
          { label: "Questions Updated", value: Array.isArray(d.questionIds) ? d.questionIds.join(", ") : String(d.questionId || "—") },
          { label: "Channel", value: String(d.channel || "Point-by-Point Reply") },
        ],
        actionUrl,
        actionLabel: "Open Mitigation Thread",
      };

    case "vendor.decision.recorded": {
      const dec = String(d.decision || "Updated");
      const sev =
        dec.toLowerCase().includes("reject")
          ? "critical"
          : dec.toLowerCase().includes("conditional")
            ? "warning"
            : "good";
      return {
        title: `Vendor Assessment ${dec}: ${d.vendorName || "Supplier"}`,
        subtitle: String(d.summary || `Formal TPRM decision recorded by ${d.approver || "Compliance Admin"}.`).slice(0, 260),
        severity: sev,
        facts: [
          { label: "Decision", value: dec },
          { label: "Supplier", value: String(d.vendorName || "—") },
          { label: "Decided By", value: String(d.approver || "Compliance Admin") },
          ...(d.flaggedCount ? [{ label: "Itemized Conditions / Findings", value: String(d.flaggedCount) }] : []),
        ],
        actionUrl,
        actionLabel: "View Audit Packet",
      };
    }

    case "passport.drift.detected":
      return {
        title: `Live Trust Passport Drift Alert: ${d.vendorName || "Supplier"}`,
        subtitle: `${d.alertCount ?? 1} continuous monitoring alert(s) detected (Cert Expiry / Schrems II / DORA Gap).`,
        severity: "warning",
        facts: [
          { label: "Supplier", value: String(d.vendorName || "—") },
          { label: "Alerts", value: Array.isArray(d.titles) ? d.titles.slice(0, 3).join(" · ") : String(d.alertCount ?? 1) },
          { label: "4th-Parties Mapped", value: String(d.subprocessorCount ?? 0) },
        ],
        actionUrl,
        actionLabel: "Inspect Trust Passport & Blast Radius",
      };

    case "sovereign.proof.failed":
      return {
        title: `Zero-Key Sovereign Collector: ${d.failCount ?? 1} Control Check(s) Failed`,
        subtitle: `Environment "${d.environment || "production"}" emitted signed Proof #${d.sequenceNumber ?? 1} with failing controls ready for 1-click IaC remediation.`,
        severity: "critical",
        facts: [
          { label: "Environment", value: String(d.environment || "production") },
          { label: "Failed Checks", value: Array.isArray(d.failedChecks) ? d.failedChecks.join(", ") : String(d.failCount ?? 1) },
          { label: "Zero Secrets", value: "Verified (0 API keys transmitted)" },
        ],
        actionUrl,
        actionLabel: "Apply 1-Click Fix Patch",
      };

    case "test.ping":
      return {
        title: "GRCompliance Connected Successfully",
        subtitle: "Your Microsoft Teams / Slack alert channel is verified and ready to receive live TPRM, Trust Passport, and Sovereign Collector notifications.",
        severity: "good",
        facts: [
          { label: "Event", value: "test.ping" },
          { label: "Security", value: "Zero-Key Outbound Webhook (SSRF-Guarded)" },
        ],
        actionUrl,
        actionLabel: "Open GRCompliance",
      };

    default:
      return {
        title: `GRCompliance Event: ${event}`,
        subtitle: typeof d.message === "string" ? d.message : `Live compliance event triggered for workspace.`,
        severity: "info",
        facts: [{ label: "Event ID", value: event }],
        actionUrl,
        actionLabel: "Open GRCompliance",
      };
  }
}

export function buildTeamsAdaptiveCard(event: string, data: unknown, timestamp: string) {
  const alert = normalizeEventForCard(event, data);
  const accentColor =
    alert.severity === "critical"
      ? "Attention"
      : alert.severity === "warning"
        ? "Warning"
        : alert.severity === "good"
          ? "Good"
          : "Accent";

  const cardBody: any[] = [
    {
      type: "TextBlock",
      text: "GRCompliance · Live Security & TPRM Alert",
      size: "Small",
      weight: "Bolder",
      color: accentColor,
      isSubtle: false,
    },
    {
      type: "TextBlock",
      text: alert.title,
      size: "Medium",
      weight: "Bolder",
      wrap: true,
    },
    {
      type: "TextBlock",
      text: alert.subtitle,
      wrap: true,
      spacing: "Small",
    },
    {
      type: "FactSet",
      facts: [
        ...alert.facts.map((f) => ({ title: f.label, value: f.value })),
        { title: "Timestamp", value: timestamp },
      ],
    },
  ];

  const actions = alert.actionUrl
    ? [{ type: "Action.OpenUrl", title: alert.actionLabel || "Open in GRCompliance", url: alert.actionUrl }]
    : [];

  return {
    type: "message",
    attachments: [
      {
        contentType: "application/vnd.microsoft.card.adaptive",
        contentUrl: null,
        content: {
          $schema: "http://adaptivecards.io/schemas/adaptive-card.json",
          type: "AdaptiveCard",
          version: "1.4",
          body: cardBody,
          ...(actions.length > 0 ? { actions } : {}),
        },
      },
    ],
  };
}

export function buildSlackBlockKitPayload(event: string, data: unknown, timestamp: string) {
  const alert = normalizeEventForCard(event, data);
  const emoji =
    alert.severity === "critical"
      ? ":rotating_light:"
      : alert.severity === "warning"
        ? ":warning:"
        : alert.severity === "good"
          ? ":white_check_mark:"
          : ":shield:";

  const blocks: any[] = [
    {
      type: "header",
      text: { type: "plain_text", text: alert.title.slice(0, 150), emoji: true },
    },
    {
      type: "section",
      text: { type: "mrkdwn", text: `${emoji} ${alert.subtitle}` },
    },
    {
      type: "section",
      fields: alert.facts.slice(0, 8).map((f) => ({
        type: "mrkdwn",
        text: `*${f.label}:*\n${f.value}`,
      })),
    },
    {
      type: "context",
      elements: [{ type: "mrkdwn", text: `GRCompliance · \`${event}\` · ${timestamp}` }],
    },
  ];

  if (alert.actionUrl) {
    blocks.push({
      type: "actions",
      elements: [
        {
          type: "button",
          text: { type: "plain_text", text: alert.actionLabel || "Open in GRCompliance", emoji: true },
          url: alert.actionUrl,
          style: alert.severity === "critical" ? "danger" : "primary",
        },
      ],
    });
  }

  return {
    text: `${alert.title} — ${alert.subtitle}`,
    blocks,
  };
}

export function formatChannelWebhookBody(
  targetUrl: string,
  event: string,
  data: unknown,
  timestamp: string,
  defaultJsonString: string
): { channel: WebhookChannelKind; body: string } {
  const channel = detectWebhookChannel(targetUrl);
  if (channel === "teams") {
    return { channel, body: JSON.stringify(buildTeamsAdaptiveCard(event, data, timestamp)) };
  }
  if (channel === "slack") {
    return { channel, body: JSON.stringify(buildSlackBlockKitPayload(event, data, timestamp)) };
  }
  return { channel: "generic", body: defaultJsonString };
}
