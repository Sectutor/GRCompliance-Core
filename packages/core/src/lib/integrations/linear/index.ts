/**
 * Bi-Directional Linear Integration (GraphQL API + Webhook Normalizer)
 *
 * Outbound: create remediation issues, update issue state, add comments.
 * Inbound: normalize Linear webhook events so completed engineering issues
 * auto-update GRCompliance remediation tasks and attach PR links as evidence.
 */

import type {
  IntegrationManifest,
  IntegrationContext,
  IntegrationResult,
} from "../types";
import type { NormalizedTicketSyncEvent } from "../jira";

export const linearManifest: IntegrationManifest = {
  slug: "linear",
  name: "Linear",
  version: "1.0.0",
  description:
    "Bi-directional sync with Linear for engineering-led compliance remediation, automatic PR evidence capture, and status synchronization.",
  author: {
    name: "GRCompliance",
    url: "https://grcompliance.com/",
  },
  license: "MIT",
  category: "governance",
  tags: ["ticketing", "engineering", "remediation", "bi-directional"],
  icon: "📐",
  homepage: "https://linear.app",

  capabilities: {
    read: true,
    write: true,
    sync: true,
    webhook: true,
  },

  authentication: {
    type: "apiKey",
    fields: [
      {
        key: "apiKey",
        type: "password",
        label: "Linear Personal / OAuth API Key",
        required: true,
        sensitive: true,
      },
      {
        key: "defaultTeamId",
        type: "string",
        label: "Default Team ID",
        required: false,
      },
    ],
  },

  actions: [
    {
      id: "create-issue",
      name: "Create Linear Issue",
      description: "Create a remediation issue in Linear.",
      inputSchema: {
        type: "object",
        properties: {
          teamId: { type: "string" },
          title: { type: "string" },
          description: { type: "string" },
          priority: { type: "number" },
        },
        required: ["title"],
      },
    },
    {
      id: "add-comment",
      name: "Add Comment",
      description: "Add a compliance audit comment to a Linear issue.",
      inputSchema: {
        type: "object",
        properties: {
          issueId: { type: "string" },
          body: { type: "string" },
        },
        required: ["issueId", "body"],
      },
    },
  ],

  triggers: [
    {
      id: "issue-updated",
      name: "Linear Issue Updated / Completed",
      description: "Syncs completed Linear issues back to GRCompliance controls and tasks.",
    },
  ],
};

async function linearGraphql(
  apiKey: string,
  query: string,
  variables: Record<string, unknown>,
) {
  const res = await fetch("https://api.linear.app/graphql", {
    method: "POST",
    headers: {
      Authorization: apiKey,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ query, variables }),
    signal: AbortSignal.timeout(10000),
  });
  const json = (await res.json().catch(() => ({}))) as { data?: any; errors?: any[] };
  if (!res.ok || json.errors?.length) {
    throw new Error(
      `Linear GraphQL error (${res.status}): ${JSON.stringify(json.errors || json)}`,
    );
  }
  return json.data;
}

export async function executeLinearAction(
  actionId: string,
  context: IntegrationContext,
  params?: Record<string, any>,
): Promise<IntegrationResult> {
  const creds = context.credentials || {};
  const apiKey = String(creds.apiKey || "");
  if (!apiKey) {
    return { success: false, error: "Linear apiKey credential is required." };
  }

  try {
    switch (actionId) {
      case "create-issue": {
        const teamId = params?.teamId || creds.defaultTeamId;
        if (!teamId) {
          return { success: false, error: "teamId is required to create a Linear issue." };
        }
        const data = await linearGraphql(
          apiKey,
          `mutation IssueCreate($input: IssueCreateInput!) {
            issueCreate(input: $input) {
              success
              issue { id identifier url title }
            }
          }`,
          {
            input: {
              teamId: String(teamId),
              title: String(params?.title || "Compliance Remediation Task"),
              description: String(params?.description || "Created by GRCompliance."),
              ...(typeof params?.priority === "number" ? { priority: params.priority } : {}),
            },
          },
        );
        return { success: true, data: data?.issueCreate?.issue };
      }

      case "add-comment": {
        const data = await linearGraphql(
          apiKey,
          `mutation CommentCreate($input: CommentCreateInput!) {
            commentCreate(input: $input) {
              success
              comment { id }
            }
          }`,
          {
            input: {
              issueId: String(params?.issueId || ""),
              body: String(params?.body || ""),
            },
          },
        );
        return { success: true, data: data?.commentCreate?.comment };
      }

      default:
        return { success: false, error: `Unknown Linear action: ${actionId}` };
    }
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Linear request failed",
    };
  }
}

const PR_URL_RE = /https?:\/\/(?:github\.com|gitlab\.com)\/[^\s)"']+\/(?:pull|merge_requests)\/\d+/gi;

export function parseLinearWebhookEvent(
  payload: Record<string, any>,
): NormalizedTicketSyncEvent | null {
  if (payload?.type !== "Issue" || !payload?.data) return null;
  const issue = payload.data;
  const issueKey = String(issue.identifier || issue.id || "");
  if (!issueKey) return null;

  const stateType = String(issue.state?.type || "").toLowerCase();
  const stateName = String(issue.state?.name || "Backlog");
  const completed = stateType === "completed" || /^(done|completed)$/i.test(stateName);
  const inProgress = !completed && (stateType === "started" || /progress|review/i.test(stateName));

  const labels: string[] = Array.isArray(issue.labels)
    ? issue.labels.map((l: any) => String(l?.name || l))
    : [];
  const controlRefs = labels
    .filter((l) => /^control[-:]/i.test(l))
    .map((l) => l.replace(/^control[-:]/i, ""));

  const desc = String(issue.description || "");
  const prLinks = Array.from(new Set(desc.match(PR_URL_RE) || []));

  return {
    provider: "linear",
    issueKey,
    title: String(issue.title || issueKey),
    externalStatus: stateName,
    grcTaskStatus: completed ? "completed" : inProgress ? "in_progress" : "open",
    completed,
    assignee: issue.assignee?.email || issue.assignee?.name || undefined,
    prLinks,
    controlRefs,
    updatedAt: issue.updatedAt || new Date().toISOString(),
  };
}
