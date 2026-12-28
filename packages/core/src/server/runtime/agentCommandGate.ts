/**
 * Premium gate for the Agent Command Center.
 *
 * Same decision as agentsPreview (assertWorkspaceEntitled). Community and
 * every other unentitled workspace are FORBIDDEN. The fleet tick uses the
 * pure selector below so it does not load every client and does not call
 * the model for an unentitled, demo-template, or expired-trial workspace.
 */
import { TRPCError } from "@trpc/server";
import { sql } from "drizzle-orm";
import { getDb } from "../../db";
import { isDemoTemplateClientId } from "../../lib/demoWorkspacePolicy";
import { assertWorkspaceEntitled } from "../entitlementGuard";

const DEMO_TEMPLATE_DEPLOYMENT = "demo_template";
const DEMO_TEMPLATE_NOTE_PREFIX = "grc-demo-template:";

export type FleetTickCandidate = {
  id: number;
  agentsEnabled: boolean;
  entitled: boolean;
  demoTemplate: boolean;
  expiredTrial: boolean;
};

export function agentCommandDenial(error: unknown): TRPCError | null {
  if (!(error instanceof TRPCError)) return null;
  if (error.code !== "FORBIDDEN" && error.code !== "PRECONDITION_FAILED") return null;
  return new TRPCError({ code: "FORBIDDEN", message: error.message });
}

/** Premium decision for one workspace. Denials are FORBIDDEN. */
export async function assertAgentCommandEntitled(clientId: number) {
  try {
    return await assertWorkspaceEntitled(clientId);
  } catch (error) {
    const denial = agentCommandDenial(error);
    if (denial) throw denial;
    throw error;
  }
}

export function workspaceAgentsEnabled(row: {
  agentsEnabled?: unknown;
  agents_enabled?: unknown;
  activeModules?: unknown;
  active_modules?: unknown;
} | null | undefined): boolean {
  if (!row) return false;
  const flag = row.agentsEnabled ?? row.agents_enabled;
  if (flag === true || flag === "true" || flag === "t" || flag === 1) return true;
  const raw = row.activeModules ?? row.active_modules;
  const modules = Array.isArray(raw)
    ? raw
    : typeof raw === "string"
      ? safeJsonArray(raw)
      : [];
  return modules.map((item) => String(item)).includes("agents");
}

function safeJsonArray(value: string): unknown[] {
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function isExpiredTrialWorkspace(
  row: {
    subscriptionStatus?: string | null;
    subscription_status?: string | null;
    subscriptionEndDate?: Date | string | null;
    subscription_end_date?: Date | string | null;
    planTier?: string | null;
    plan_tier?: string | null;
  } | null | undefined,
  now = new Date(),
): boolean {
  if (!row) return false;
  const status = String(row.subscriptionStatus ?? row.subscription_status ?? "").toLowerCase();
  const tier = String(row.planTier ?? row.plan_tier ?? "").toLowerCase();
  const trial = status === "trialing" || status === "trial" || tier === "trial";
  if (!trial) return false;
  const end = row.subscriptionEndDate ?? row.subscription_end_date;
  if (end == null || end === "") return false;
  const ms = new Date(end).getTime();
  return Number.isFinite(ms) && ms <= now.getTime();
}

export function fleetRowIsDemoTemplate(
  clientId: number,
  row: {
    deploymentType?: string | null;
    deployment_type?: string | null;
    notes?: string | null;
  } | null | undefined,
): boolean {
  if (isDemoTemplateClientId(clientId)) return true;
  if (!row) return false;
  const deployment = row.deploymentType ?? row.deployment_type;
  return deployment === DEMO_TEMPLATE_DEPLOYMENT
    && typeof row.notes === "string"
    && row.notes.startsWith(DEMO_TEMPLATE_NOTE_PREFIX);
}

/** Workspaces the fleet tick may schedule. Everyone else is left out. */
export function selectFleetTickWorkspaces(rows: readonly FleetTickCandidate[]): number[] {
  const ids: number[] = [];
  const seen = new Set<number>();
  for (const row of rows) {
    if (!fleetModelAllowed(row)) continue;
    if (seen.has(row.id)) continue;
    seen.add(row.id);
    ids.push(row.id);
  }
  return ids;
}

/** Proactive tick selection: entitled, agents enabled, not a template, not an expired trial. */
export function fleetModelAllowed(row: FleetTickCandidate): boolean {
  return Number.isInteger(row.id)
    && row.id > 0
    && row.agentsEnabled === true
    && row.entitled === true
    && row.demoTemplate !== true
    && row.expiredTrial !== true;
}

/** Per-call guard. A queued task still must not reach the model in these cases. */
export function fleetTaskModelAllowed(row: {
  id: number;
  entitled: boolean;
  demoTemplate: boolean;
  expiredTrial: boolean;
}): boolean {
  return Number.isInteger(row.id)
    && row.id > 0
    && row.entitled === true
    && row.demoTemplate !== true
    && row.expiredTrial !== true;
}

type Snapshot = {
  id: number;
  deploymentType: string | null;
  notes: string | null;
  planTier: string | null;
  subscriptionStatus: string | null;
  subscriptionEndDate: Date | string | null;
  agentsEnabled: boolean;
};

function snapshotFrom(row: Record<string, unknown> | null | undefined, clientId: number): Snapshot {
  return {
    id: clientId,
    deploymentType: stringOrNull(row?.deployment_type ?? row?.deploymentType),
    notes: stringOrNull(row?.notes),
    planTier: stringOrNull(row?.plan_tier ?? row?.planTier),
    subscriptionStatus: stringOrNull(row?.subscription_status ?? row?.subscriptionStatus),
    subscriptionEndDate: (row?.subscription_end_date ?? row?.subscriptionEndDate ?? null) as Date | string | null,
    agentsEnabled: workspaceAgentsEnabled({
      agentsEnabled: row?.agents_enabled ?? row?.agentsEnabled,
      activeModules: row?.active_modules ?? row?.activeModules,
    }),
  };
}

function stringOrNull(value: unknown): string | null {
  return typeof value === "string" ? value : null;
}

async function readFleetSnapshot(clientId: number): Promise<Snapshot | null> {
  if (!Number.isInteger(clientId) || clientId <= 0) return null;
  try {
    const db = await getDb();
    if (!db) return null;
    const result = await db.execute(sql`
      SELECT c.id,
             c.deployment_type,
             c.notes,
             c.plan_tier,
             c.subscription_status,
             c.subscription_end_date,
             c.active_modules,
             ac.enabled AS agents_enabled
      FROM clients c
      LEFT JOIN autopilot_configs ac ON ac.client_id = c.id
      WHERE c.id = ${clientId}
      LIMIT 1
    `);
    const rows = (result as { rows?: unknown })?.rows ?? result;
    const row = Array.isArray(rows) ? rows[0] as Record<string, unknown> | undefined : undefined;
    if (!row) return null;
    return snapshotFrom(row, clientId);
  } catch {
    return null;
  }
}

async function entitled(clientId: number): Promise<boolean> {
  try {
    await assertAgentCommandEntitled(clientId);
    return true;
  } catch (error) {
    if (agentCommandDenial(error) || error instanceof TRPCError) return false;
    return false;
  }
}

function asClientId(value: unknown): number | null {
  if (typeof value === "number" && Number.isInteger(value) && value > 0) return value;
  if (typeof value === "string" && /^[1-9]\d*$/.test(value)) return Number(value);
  return null;
}

/** Sentinel tick and Memory Cortex sync. No model call. */
export async function backgroundWorkspaceAllowed(clientId: number, now = new Date()): Promise<boolean> {
  const id = asClientId(clientId);
  if (id == null) return false;
  clientId = id;
  if (isDemoTemplateClientId(clientId)) return false;
  const snapshot = await readFleetSnapshot(clientId);
  if (!snapshot) return false;
  if (fleetRowIsDemoTemplate(clientId, snapshot)) return false;
  if (isExpiredTrialWorkspace(snapshot, now)) return false;
  return entitled(clientId);
}

/**
 * Per-workspace guard before any fleet model call.
 * Unentitled, demo-template, and expired-trial workspaces are refused.
 * Fail closed when the snapshot cannot be read.
 */
export async function fleetModelCallAllowed(clientId: number, now = new Date()): Promise<boolean> {
  const id = asClientId(clientId);
  if (id == null) return false;
  clientId = id;
  if (isDemoTemplateClientId(clientId)) return false;
  const snapshot = await readFleetSnapshot(clientId);
  if (!snapshot) return false;
  const demoTemplate = fleetRowIsDemoTemplate(clientId, snapshot);
  const expiredTrial = isExpiredTrialWorkspace(snapshot, now);
  if (demoTemplate || expiredTrial) return false;
  return fleetTaskModelAllowed({
    id: clientId,
    entitled: await entitled(clientId),
    demoTemplate,
    expiredTrial,
  });
}

export function classifyFleetTickRow(
  row: Record<string, unknown>,
  entitledIds: ReadonlySet<number>,
  now = new Date(),
): FleetTickCandidate | null {
  const id = positiveId(row.id);
  if (id == null) return null;
  return {
    id,
    agentsEnabled: workspaceAgentsEnabled({
      agentsEnabled: row.agents_enabled ?? row.agentsEnabled,
      activeModules: row.active_modules ?? row.activeModules,
    }),
    entitled: entitledIds.has(id),
    demoTemplate: fleetRowIsDemoTemplate(id, {
      deploymentType: stringOrNull(row.deployment_type ?? row.deploymentType),
      notes: stringOrNull(row.notes),
    }),
    expiredTrial: isExpiredTrialWorkspace({
      subscriptionStatus: stringOrNull(row.subscription_status ?? row.subscriptionStatus),
      subscriptionEndDate: (row.subscription_end_date ?? row.subscriptionEndDate ?? null) as Date | string | null,
      planTier: stringOrNull(row.plan_tier ?? row.planTier),
    }, now),
  };
}

function positiveId(value: unknown): number | null {
  if (typeof value === "number" && Number.isInteger(value) && value > 0) return value;
  if (typeof value === "string" && /^[1-9]\d*$/.test(value)) return Number(value);
  return null;
}

/** Rows from the enabled-agents join, then the pure selector. */
export async function filterFleetTickRows(rows: readonly unknown[], now = new Date()): Promise<number[]> {
  const list = Array.isArray(rows) ? rows : [];
  const entitledIds = new Set<number>();
  const classified: FleetTickCandidate[] = [];
  for (const raw of list) {
    if (!raw || typeof raw !== "object") continue;
    const candidate = classifyFleetTickRow(raw as Record<string, unknown>, entitledIds, now);
    if (!candidate) continue;
    if (candidate.demoTemplate || candidate.expiredTrial || !candidate.agentsEnabled) {
      classified.push(candidate);
      continue;
    }
    if (await entitled(candidate.id)) entitledIds.add(candidate.id);
    classified.push({ ...candidate, entitled: entitledIds.has(candidate.id) });
  }
  return selectFleetTickWorkspaces(classified);
}
