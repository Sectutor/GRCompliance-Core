/**
 * Bi-Directional Jira Integration (Cloud & Data Center REST API v3)
 *
 * Outbound: create remediation issues, add comments, transition status, fetch status.
 * Inbound: normalize Jira webhooks so closing/resolving a ticket with a PR link
 * automatically updates GRCompliance task/control remediation state.
 */

import type {
  IntegrationManifest,
  IntegrationContext,
  IntegrationResult,
} from "../types";

export const jiraManifest: IntegrationManifest = {
  slug: "jira",
  name: "Jira",
  version: "1.0.0",
  description:
    "Bi-directional remediation sync with Jira Cloud & Data Center: auto-create tickets for failing controls/risks and auto-close compliance tasks when engineers resolve tickets.",
  author: {
    name: "GRCompliance",
    url: "https://grcompliance.com/",
  },
  license: "MIT",
  category: "governance",
  tags: ["ticketing", "itsm", "remediation", "bi-directional"],
  icon: "🎫",
  homepage: "https://www.atlassian.com/software/jira",

  capabilities: {
    read: true,
    write: true,
    sync: true,
    webhook: true,
  },

  authentication: {
    type: "basic",
    fields: [
      {
        key: "baseUrl",
        type: "string",
        label: "Jira Site URL",
        placeholder: "https://your-org.atlassian.net",
        required: true,
      },
      {
        key: "email",
        type: "string",
        label: "Atlassian Account Email",
        required: true,
      },
      {
        key: "apiToken",
        type: "password",
        label: "API Token",
        required: true,
        sensitive: true,
      },
      {
        key: "defaultProjectKey",
        type: "string",
        label: "Default Project Key",
        placeholder: "SEC",
        required: false,
      },
    ],
  },

  actions: [
    {
      id: "create-issue",
      name: "Create Remediation Issue",
      description: "Create a Jira issue linked to a GRCompliance control, risk, or finding.",
      inputSchema: {
        type: "object",
        properties: {
          projectKey: { type: "string" },
          summary: { type: "string" },
          description: { type: "string" },
          issueType: { type: "string" },
          priority: { type: "string" },
          labels: { type: "array", items: { type: "string" } },
          controlRef: { type: "string" },
        },
        required: ["summary"],
      },
    },
    {
      id: "add-comment",
      name: "Add Comment",
      description: "Append a compliance audit comment to an existing Jira issue.",
      inputSchema: {
        type: "object",
        properties: {
          issueKey: { type: "string" },
          body: { type: "string" },
        },
        required: ["issueKey", "body"],
      },
    },
    {
      id: "transition-issue",
      name: "Transition Issue Status",
      description: "Move a Jira issue to a new workflow transition ID.",
      inputSchema: {
        type: "object",
        properties: {
          issueKey: { type: "string" },
          transitionId: { type: "string" },
        },
        required: ["issueKey", "transitionId"],
      },
    },
    {
      id: "get-issue",
      name: "Fetch Issue Status",
      description: "Read current Jira issue status, assignee, and resolution.",
      inputSchema: {
        type: "object",
        properties: {
          issueKey: { type: "string" },
        },
        required: ["issueKey"],
      },
    },
  ],

  triggers: [
    {
      id: "issue-updated",
      name: "Jira Issue Updated / Resolved",
      description:
        "Fires when a linked Jira issue transitions to Done/Resolved to auto-update GRCompliance remediation status.",
    },
  ],
};

function jiraAuthHeader(email: string, apiToken: string): string {
  return `Basic ${Buffer.from(`${email}:${apiToken}`, "utf8").toString("base64")}`;
}

export async function executeJiraAction(
  actionId: string,
  context: IntegrationContext,
  params?: Record<string, any>,
): Promise<IntegrationResult> {
  const creds = context.credentials || {};
  const baseUrl = String(creds.baseUrl || "").replace(/\/+$/, "");
  const email = String(creds.email || "");
  const apiToken = String(creds.apiToken || "");

  if (!baseUrl || !email || !apiToken) {
    return {
      success: false,
      error: "Jira credentials missing: baseUrl, email, and apiToken are required.",
    };
  }

  const headers = {
    Authorization: jiraAuthHeader(email, apiToken),
    Accept: "application/json",
    "Content-Type": "application/json",
  };

  try {
    switch (actionId) {
      case "create-issue": {
        const projectKey = params?.projectKey || creds.defaultProjectKey;
        if (!projectKey) {
          return { success: false, error: "projectKey is required to create a Jira issue." };
        }
        const labels = Array.isArray(params?.labels) ? [...params.labels] : ["grcompliance"];
        if (params?.controlRef) labels.push(`control-${String(params.controlRef).replace(/\s+/g, "-")}`);

        const body = {
          fields: {
            project: { key: projectKey },
            summary: String(params?.summary || "Compliance Remediation Task"),
            description: {
              type: "doc",
              version: 1,
              content: [
                {
                  type: "paragraph",
                  content: [
                    {
                      type: "text",
                      text: String(params?.description || "Created by GRCompliance."),
                    },
                  ],
                },
              ],
            },
            issuetype: { name: String(params?.issueType || "Task") },
            labels,
            ...(params?.priority ? { priority: { name: String(params.priority) } } : {}),
          },
        };

        const res = await fetch(`${baseUrl}/rest/api/3/issue`, {
          method: "POST",
          headers,
          body: JSON.stringify(body),
          signal: AbortSignal.timeout(10000),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          return { success: false, error: `Jira API error (${res.status}): ${JSON.stringify(data)}` };
        }
        return {
          success: true,
          data: {
            id: data.id,
            key: data.key,
            url: `${baseUrl}/browse/${data.key}`,
          },
        };
      }

      case "add-comment": {
        const issueKey = String(params?.issueKey || "");
        const res = await fetch(`${baseUrl}/rest/api/3/issue/${encodeURIComponent(issueKey)}/comment`, {
          method: "POST",
          headers,
          body: JSON.stringify({
            body: {
              type: "doc",
              version: 1,
              content: [
                {
                  type: "paragraph",
                  content: [{ type: "text", text: String(params?.body || "") }],
                },
              ],
            },
          }),
          signal: AbortSignal.timeout(10000),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          return { success: false, error: `Jira comment failed (${res.status}): ${JSON.stringify(data)}` };
        }
        return { success: true, data };
      }

      case "transition-issue": {
        const issueKey = String(params?.issueKey || "");
        const res = await fetch(
          `${baseUrl}/rest/api/3/issue/${encodeURIComponent(issueKey)}/transitions`,
          {
            method: "POST",
            headers,
            body: JSON.stringify({ transition: { id: String(params?.transitionId || "") } }),
            signal: AbortSignal.timeout(10000),
          },
        );
        if (!res.ok) {
          const text = await res.text().catch(() => "");
          return { success: false, error: `Jira transition failed (${res.status}): ${text}` };
        }
        return { success: true, data: { issueKey, transitioned: true } };
      }

      case "get-issue": {
        const issueKey = String(params?.issueKey || "");
        const res = await fetch(`${baseUrl}/rest/api/3/issue/${encodeURIComponent(issueKey)}`, {
          method: "GET",
          headers,
          signal: AbortSignal.timeout(10000),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          return { success: false, error: `Jira fetch failed (${res.status}): ${JSON.stringify(data)}` };
        }
        return {
          success: true,
          data: {
            key: data.key,
            status: data.fields?.status?.name,
            statusCategory: data.fields?.status?.statusCategory?.key,
            assignee: data.fields?.assignee?.displayName ?? null,
            resolution: data.fields?.resolution?.name ?? null,
          },
        };
      }

      default:
        return { success: false, error: `Unknown Jira action: ${actionId}` };
    }
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Jira request failed",
    };
  }
}

export interface NormalizedTicketSyncEvent {
  provider: "jira" | "linear";
  issueKey: string;
  title: string;
  externalStatus: string;
  grcTaskStatus: "open" | "in_progress" | "completed";
  completed: boolean;
  assignee?: string;
  prLinks: string[];
  controlRefs: string[];
  updatedAt: string;
}

const PR_URL_RE = /https?:\/\/(?:github\.com|gitlab\.com)\/[^\s)"']+\/(?:pull|merge_requests)\/\d+/gi;

export function parseJiraWebhookEvent(payload: Record<string, any>): NormalizedTicketSyncEvent | null {
  const issue = payload?.issue;
  if (!issue?.key) return null;

  const fields = issue.fields || {};
  const statusName = String(fields.status?.name || "Open");
  const statusCat = String(fields.status?.statusCategory?.key || "").toLowerCase();
  const completed =
    statusCat === "done" || /^(done|closed|resolved|verified)$/i.test(statusName);
  const inProgress =
    !completed &&
    (statusCat === "indeterminate" || /progress|review|testing/i.test(statusName));

  const labels: string[] = Array.isArray(fields.labels) ? fields.labels.map(String) : [];
  const controlRefs = labels
    .filter((l) => /^control-/i.test(l))
    .map((l) => l.replace(/^control-/i, ""));

  const textBlob = [
    typeof fields.description === "string" ? fields.description : JSON.stringify(fields.description || ""),
    typeof payload?.comment?.body === "string"
      ? payload.comment.body
      : JSON.stringify(payload?.comment?.body || ""),
  ].join(" ");
  const prLinks = Array.from(new Set(textBlob.match(PR_URL_RE) || []));

  return {
    provider: "jira",
    issueKey: String(issue.key),
    title: String(fields.summary || issue.key),
    externalStatus: statusName,
    grcTaskStatus: completed ? "completed" : inProgress ? "in_progress" : "open",
    completed,
    assignee: fields.assignee?.emailAddress || fields.assignee?.displayName || undefined,
    prLinks,
    controlRefs,
    updatedAt: fields.updated || new Date().toISOString(),
  };
}
