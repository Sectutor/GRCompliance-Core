import { uiText, chromeLocale } from "@/i18n/chromeLocale";
/**
 * Chat writes become pending autopilot_actions.
 * Approving one creates the policy or risk in that workspace, once.
 * Rejecting creates nothing. The created record stays a draft.
 */
import { TRPCError } from "@trpc/server";
import { sql } from "drizzle-orm";
import { DEMO_TEMPLATE_WRITE_MESSAGE } from "../../lib/demoModeWriteGuard";
import { assertAgentCommandEntitled, fleetRowIsDemoTemplate } from "./agentCommandGate";

export const CHAT_PROPOSAL_STATUS = "pending" as const;

export type ChatWriteKind = "policy" | "risk";

export type ChatWriteProposal = {
  clientId: number;
  type: "agent_chat:policy" | "agent_chat:risk";
  title: string;
  description: string;
  priority: "medium";
  status: typeof CHAT_PROPOSAL_STATUS;
  metadata: Record<string, unknown>;
};

type ProposalExecutor = {
  execute: (query: unknown) => Promise<{ rows?: Array<{ id?: number }> } | Array<{ id?: number }>>;
};

function clip(value: string, max: number): string {
  return value.replace(/\s+/g, " ").trim().slice(0, max);
}

export function buildPolicyProposal(input: {
  clientId: number;
  title: string;
  content: string;
  actor?: string;
}): ChatWriteProposal {
  const title = clip(input.title || "Draft policy", 200);
  return {
    clientId: input.clientId,
    type: "agent_chat:policy",
    title: `Draft policy: ${title}`.slice(0, 250),
    description: input.content.slice(0, 4000),
    priority: "medium",
    status: CHAT_PROPOSAL_STATUS,
    metadata: {
      kind: "policy",
      recordTitle: title,
      proposedStatus: "draft",
      requiresHumanApproval: true,
      actor: input.actor ?? "tara_governance",
    },
  };
}

export function buildRiskProposal(input: {
  clientId: number;
  title: string;
  description: string;
  actor?: string;
  likelihood?: number;
  impact?: number;
}): ChatWriteProposal {
  const title = clip(input.title || "Draft risk", 200);
  return {
    clientId: input.clientId,
    type: "agent_chat:risk",
    title: `Draft risk: ${title}`.slice(0, 250),
    description: input.description.slice(0, 4000),
    priority: "medium",
    status: CHAT_PROPOSAL_STATUS,
    metadata: {
      kind: "risk",
      recordTitle: title,
      proposedStatus: "draft",
      requiresHumanApproval: true,
      actor: input.actor ?? "marcus_risk",
      likelihood: input.likelihood ?? null,
      impact: input.impact ?? null,
    },
  };
}

export async function enqueueChatProposal(
  db: ProposalExecutor,
  proposal: ChatWriteProposal,
): Promise<{ id: number | null; status: "pending" }> {
  if (proposal.status !== CHAT_PROPOSAL_STATUS) {
    throw new Error("Chat proposals must stay pending until a person approves them.");
  }
  const inserted = await db.execute(sql`
    INSERT INTO autopilot_actions
      (client_id, run_id, type, title, description, priority, status, metadata, ai_rationale)
    VALUES (
      ${proposal.clientId},
      0,
      ${proposal.type},
      ${proposal.title},
      ${proposal.description},
      ${proposal.priority},
      ${CHAT_PROPOSAL_STATUS},
      ${JSON.stringify(proposal.metadata)}::jsonb,
      ${proposal.description.slice(0, 4000)}
    )
    RETURNING id
  `);
  const rows = Array.isArray(inserted) ? inserted : inserted?.rows ?? [];
  const id = Number(rows[0]?.id);
  return { id: Number.isInteger(id) && id > 0 ? id : null, status: CHAT_PROPOSAL_STATUS };
}

export type ChatCreateKind = "policy" | "risk";

export type ChatProposalApplyResult = {
  success: true;
  executed: boolean;
  created: boolean;
  recordId: number | null;
  kind: ChatCreateKind;
  clientId: number;
};

type ProposalTx = {
  execute: (query: unknown) => Promise<{ rows?: Array<Record<string, unknown>> } | Array<Record<string, unknown>>>;
};

type ProposalDb = ProposalTx & {
  transaction: <T>(fn: (tx: ProposalTx) => Promise<T>) => Promise<T>;
};

/** A queued chat create. Other autopilot rows are not this. */
export function chatCreateKind(row: { type?: unknown; metadata?: unknown } | null | undefined): ChatCreateKind | null {
  const type = String(row?.type ?? "");
  if (type === "agent_chat:policy") return "policy";
  if (type === "agent_chat:risk") return "risk";
  const meta = metaRecord(row?.metadata);
  if (meta.requiresHumanApproval !== true) return null;
  if (meta.kind === "policy" || meta.kind === "risk") return meta.kind;
  return null;
}

function metaRecord(value: unknown): Record<string, unknown> {
  let current = value;
  for (let i = 0; i < 2 && typeof current === "string"; i += 1) {
    try {
      current = JSON.parse(current);
    } catch {
      return {};
    }
  }
  if (!current || typeof current !== "object" || Array.isArray(current)) return {};
  return current as Record<string, unknown>;
}

function rowsOf(result: { rows?: Array<Record<string, unknown>> } | Array<Record<string, unknown>>): Array<Record<string, unknown>> {
  if (Array.isArray(result)) return result;
  return Array.isArray(result?.rows) ? result.rows : [];
}

function positiveId(value: unknown): number | null {
  if (typeof value === "number" && Number.isInteger(value) && value > 0) return value;
  if (typeof value === "string" && /^[1-9]\d*$/.test(value)) return Number(value);
  return null;
}

function recordTitle(meta: Record<string, unknown>, fallback: string, kind: ChatCreateKind): string {
  const explicit = typeof meta.recordTitle === "string" ? meta.recordTitle.trim() : "";
  const prefix = kind === "policy" ? /^Draft policy:\s*/i : /^Draft risk:\s*/i;
  const title = explicit || fallback.replace(prefix, "").trim();
  return (title || (kind === "policy" ? "Draft policy" : "Draft risk")).slice(0, 240);
}

/**
 * Approve or reject one chat proposal.
 * The create, the action update, and the governance event commit together.
 * A second approve returns the stored record id and does not insert again.
 */
export async function applyChatProposal(
  db: ProposalDb,
  input: {
    actionId: number;
    decision: "approved" | "rejected";
    clientId?: number | null;
    actorUserId?: number | null;
    actorName?: string | null;
  },
): Promise<ChatProposalApplyResult> {
  if (typeof db.transaction !== "function") {
    throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: uiText(chromeLocale(), "cannotApplyAChatProposalWithoutATransaction") });
  }
  return db.transaction((tx) => applyChatProposalOn(tx, input));
}

async function applyChatProposalOn(
  tx: ProposalTx,
  input: {
    actionId: number;
    decision: "approved" | "rejected";
    clientId?: number | null;
    actorUserId?: number | null;
    actorName?: string | null;
  },
): Promise<ChatProposalApplyResult> {
  const locked = rowsOf(await tx.execute(sql`
    SELECT id, client_id, type, status, title, description, metadata
    FROM autopilot_actions
    WHERE id = ${input.actionId}
    LIMIT 1
    FOR UPDATE
  `));
  const action = locked[0];
  if (!action) {
    throw new TRPCError({ code: "NOT_FOUND", message: uiText(chromeLocale(), "sentinelActionNotFound") });
  }
  const kind = chatCreateKind(action);
  if (!kind) {
    throw new TRPCError({ code: "BAD_REQUEST", message: uiText(chromeLocale(), "thisActionIsNotAChatProposal") });
  }
  const clientId = positiveId(action.client_id ?? action.clientId);
  if (clientId == null) {
    throw new TRPCError({ code: "BAD_REQUEST", message: uiText(chromeLocale(), "chatProposalHasNoWorkspace") });
  }
  const requested = positiveId(input.clientId);
  if (requested != null && requested !== clientId) {
    throw new TRPCError({ code: "FORBIDDEN", message: uiText(chromeLocale(), "noAccessToThisClientWorkspaceMembershipRequired") });
  }

  const clientRows = rowsOf(await tx.execute(sql`
    SELECT id, deployment_type, notes
    FROM clients
    WHERE id = ${clientId}
    LIMIT 1
  `));
  const client = clientRows[0];
  if (!client) {
    throw new TRPCError({ code: "NOT_FOUND", message: uiText(chromeLocale(), "clientNotFound") });
  }
  if (fleetRowIsDemoTemplate(clientId, {
    deploymentType: typeof client?.deployment_type === "string" ? client.deployment_type : null,
    deployment_type: typeof client?.deployment_type === "string" ? client.deployment_type : null,
    notes: typeof client?.notes === "string" ? client.notes : null,
  })) {
    throw new TRPCError({ code: "FORBIDDEN", message: DEMO_TEMPLATE_WRITE_MESSAGE });
  }
  await assertAgentCommandEntitled(clientId);

  const meta = metaRecord(action.metadata);
  const existingId = positiveId(meta.createdRecordId);
  const status = String(action.status ?? "");

  if (input.decision === "rejected") {
    if (status === CHAT_PROPOSAL_STATUS && existingId == null) {
      await tx.execute(sql`
        UPDATE autopilot_actions
        SET status = 'rejected',
            reviewed_by = ${input.actorUserId ?? null},
            reviewed_at = now()
        WHERE id = ${input.actionId}
          AND client_id = ${clientId}
          AND status = 'pending'
      `);
    }
    return { success: true, executed: false, created: false, recordId: null, kind, clientId };
  }

  if (existingId != null) {
    if (status !== "executed") {
      await tx.execute(sql`
        UPDATE autopilot_actions
        SET status = 'executed',
            reviewed_by = ${input.actorUserId ?? null},
            reviewed_at = now(),
            metadata = ${JSON.stringify({ ...meta, createdRecordId: existingId, createdRecordKind: kind })}::jsonb
        WHERE id = ${input.actionId}
          AND client_id = ${clientId}
      `);
    }
    return { success: true, executed: true, created: false, recordId: existingId, kind, clientId };
  }
  if (status === "rejected") {
    return { success: true, executed: false, created: false, recordId: null, kind, clientId };
  }

  const title = recordTitle(meta, String(action.title ?? ""), kind);
  const body = String(action.description ?? "").slice(0, 4000) || uiText(chromeLocale(), "draftFromAgentChat");
  const owner = (input.actorName || String(meta.actor ?? "Agent chat")).slice(0, 255);
  const inserted = kind === "policy"
    ? await tx.execute(sql`
        INSERT INTO client_policies
          (client_id, name, content, status, version, owner, module, is_ai_generated, approval_status, created_at, updated_at)
        VALUES (
          ${clientId}, ${title}, ${body}, 'draft', 1, ${owner}, 'general', true, 'pending', now(), now()
        )
        RETURNING id
      `)
    : await tx.execute(sql`
        INSERT INTO risk_assessments
          (client_id, assessment_id, title, threat_description, status, likelihood, impact, inherent_score, method, assessor, created_at, updated_at)
        VALUES (
          ${clientId},
          ${`RA-CHAT-${input.actionId}`.slice(0, 50)},
          ${title},
          ${body},
          'draft',
          ${meta.likelihood == null ? null : String(meta.likelihood)},
          ${meta.impact == null ? null : String(meta.impact)},
          ${scoreOf(meta.likelihood, meta.impact)},
          ${"Agent chat proposal"},
          ${owner},
          now(),
          now()
        )
        RETURNING id
      `);
  const recordId = positiveId(rowsOf(inserted)[0]?.id);
  if (recordId == null) {
    throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: uiText(chromeLocale(), "theProposalWasApprovedButNoRecordId") });
  }

  const nextMeta = {
    ...meta,
    kind,
    createdRecordId: recordId,
    createdRecordKind: kind,
    proposedStatus: "draft",
  };
  await tx.execute(sql`
    UPDATE autopilot_actions
    SET status = 'executed',
        reviewed_by = ${input.actorUserId ?? null},
        reviewed_at = now(),
        target_entity = ${JSON.stringify({ entityType: kind, entityId: recordId })}::jsonb,
        metadata = ${JSON.stringify(nextMeta)}::jsonb
    WHERE id = ${input.actionId}
      AND client_id = ${clientId}
  `);
  await tx.execute(sql`
    INSERT INTO governance_events
      (client_id, entity_type, entity_id, entity_name, event_type, to_state, action, actor_user_id, actor_name, metadata, created_at)
    VALUES (
      ${clientId},
      ${kind}::governance_entity_type,
      ${recordId},
      ${title.slice(0, 500)},
      'approval',
      'draft',
      'approve',
      ${input.actorUserId ?? null},
      ${owner},
      ${JSON.stringify({ actionId: input.actionId, kind, source: "agent_chat", createdRecordId: recordId })}::json,
      now()
    )
  `);

  return { success: true, executed: true, created: true, recordId, kind, clientId };
}

function scoreOf(likelihood: unknown, impact: unknown): number | null {
  const left = Number(likelihood);
  const right = Number(impact);
  if (!Number.isInteger(left) || !Number.isInteger(right)) return null;
  if (left < 1 || left > 5 || right < 1 || right > 5) return null;
  return left * right;
}
