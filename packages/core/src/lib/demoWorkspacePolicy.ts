/**
 * Pure rules for the private Latore LTD demo copy.
 *
 * Free accounts may own one workspace of their own plus one private demo copy.
 * The shared template (seeded as LaTorre / Latore LTD) is never that copy.
 */

export const DEMO_CLONE_DEPLOYMENT_TYPE = "demo_clone";
export const DEMO_CLONE_NOTE_PREFIX = "demo-clone:";

/** Advisory-lock namespace so clone transactions do not collide with other locks. */
export const DEMO_CLONE_LOCK_NAMESPACE = 914201;

const TEMPLATE_NAMES = new Set(["brambleworth parcel co.", "latore ltd", "latorre ltd"]);

export function demoCloneNotes(userId: number, templateId: number): string {
  return `${DEMO_CLONE_NOTE_PREFIX}user=${userId};template=${templateId}`;
}

export function isLatoreTemplateName(name: string | null | undefined): boolean {
  return TEMPLATE_NAMES.has((name || "").trim().toLowerCase());
}

export function isDemoCloneClient(
  client: { deploymentType?: string | null; notes?: string | null } | null | undefined
): boolean {
  if (!client) return false;
  if (client.deploymentType === DEMO_CLONE_DEPLOYMENT_TYPE) return true;
  return typeof client.notes === "string" && client.notes.startsWith(DEMO_CLONE_NOTE_PREFIX);
}

export function isDemoCloneForUser(
  client: { deploymentType?: string | null; notes?: string | null } | null | undefined,
  userId: number
): boolean {
  if (!isDemoCloneClient(client)) return false;
  const notes = client?.notes || "";
  if (!notes.startsWith(DEMO_CLONE_NOTE_PREFIX)) {
    // deploymentType alone is enough when notes were not persisted.
    // Callers only apply this to memberships the user already owns.
    return true;
  }
  // Require the trailing delimiter so user 4 does not match user 42.
  return notes.includes(`user=${userId};`);
}

/**
 * Configured template id. Defaults to the seeded LaTorre workspace (client 7).
 * A private copy never uses this id.
 */
/**
 * Browser-safe env for `resolveDemoTemplateClientId`. Vite only exposes
 * `VITE_*` on `import.meta.env`. Passing this object avoids reading
 * `process.env`, which is not defined in the browser.
 */
export function demoTemplateEnvFromImportMeta(env: {
  VITE_DEMO_TEMPLATE_CLIENT_ID?: string;
  VITE_DEMO_SHARED_CLIENT_ID?: string;
  DEMO_TEMPLATE_CLIENT_ID?: string;
  DEMO_SHARED_CLIENT_ID?: string;
} | null | undefined): Record<string, string | undefined> {
  return {
    DEMO_TEMPLATE_CLIENT_ID: env?.VITE_DEMO_TEMPLATE_CLIENT_ID || env?.DEMO_TEMPLATE_CLIENT_ID,
    DEMO_SHARED_CLIENT_ID: env?.VITE_DEMO_SHARED_CLIENT_ID || env?.DEMO_SHARED_CLIENT_ID,
  };
}

export function resolveDemoTemplateClientId(
  env: Record<string, string | undefined> = process.env
): number {
  const raw = env.DEMO_TEMPLATE_CLIENT_ID || env.DEMO_SHARED_CLIENT_ID || "7";
  const id = Number(raw);
  return Number.isFinite(id) && id > 0 ? id : 7;
}

export function isDemoTemplateClientId(
  clientId: number,
  env: Record<string, string | undefined> = process.env
): boolean {
  return clientId === resolveDemoTemplateClientId(env);
}

/**
 * Free plan (maxClients unset or <= 2) is 1 own workspace. The private demo
 * copy occupies the second slot and is not counted here. The shared template
 * (client 7) is not counted either. Larger plans keep their full maxClients
 * allowance for workspaces they create themselves.
 */
/** How many sample workspaces one demo account may create. Unset or invalid values use 3. */
export function demoSampleWorkspaceLimit(env: Record<string, string | undefined> = process.env): number {
  const raw = (env.DEMO_SAMPLE_WORKSPACE_LIMIT || "").trim();
  if (!raw) return 3;
  const parsed = Number(raw);
  if (!Number.isInteger(parsed) || parsed < 0) return 3;
  return parsed;
}

export const DEMO_SAMPLE_WORKSPACE_NOTE = "demo-sample";

export function ownWorkspaceAllowance(maxClients: number | null | undefined): number {
  if (maxClients == null) return 1;
  if (!Number.isFinite(maxClients)) return Number.POSITIVE_INFINITY;
  if (maxClients <= 2) return 1;
  return maxClients;
}

type WorkspaceSlotRow = {
  role?: string | null;
  clientId?: number | null;
  id?: number | null;
  deploymentType?: string | null;
  notes?: string | null;
  joinedAt?: Date | string | null;
};

function rowClientId(row: { clientId?: number | null; id?: number | null }): number | null {
  const raw = row.clientId ?? row.id;
  if (raw == null) return null;
  const id = Number(raw);
  return Number.isInteger(id) && id > 0 ? id : null;
}

/** Shared Latore template. A membership here is not an own workspace. */
export function isTemplateWorkspaceRow(
  row: { clientId?: number | null; id?: number | null },
  env: Record<string, string | undefined> = process.env
): boolean {
  const id = rowClientId(row);
  return id != null && isDemoTemplateClientId(id, env);
}

/**
 * Owner memberships that consume the "1 own workspace" slot.
 * Private demo copies and the shared template do not.
 */
export function countsTowardOwnWorkspaceLimit(
  row: WorkspaceSlotRow,
  env: Record<string, string | undefined> = process.env
): boolean {
  if (row.role !== "owner") return false;
  if (isDemoCloneClient(row)) return false;
  if (isTemplateWorkspaceRow(row, env)) return false;
  return true;
}

export function countOwnWorkspaces<T extends WorkspaceSlotRow>(
  rows: T[],
  env: Record<string, string | undefined> = process.env
): number {
  return rows.filter((row) => countsTowardOwnWorkspaceLimit(row, env)).length;
}

function byJoinedAt(a: WorkspaceSlotRow, b: WorkspaceSlotRow): number {
  const at = a.joinedAt ? new Date(a.joinedAt).getTime() : 0;
  const bt = b.joinedAt ? new Date(b.joinedAt).getTime() : 0;
  const aTime = Number.isNaN(at) ? 0 : at;
  const bTime = Number.isNaN(bt) ? 0 : bt;
  if (aTime !== bTime) return aTime - bTime;
  return (rowClientId(a) || 0) - (rowClientId(b) || 0);
}

/**
 * Community edition allows one own workspace. A brand-new account whose
 * oldest membership is the private demo copy or template client 7 can still
 * open the workspace they create. A second own workspace is still refused.
 */
export function communityEditionBlocksAccess(
  memberships: WorkspaceSlotRow[],
  clientId: number,
  env: Record<string, string | undefined> = process.env
): boolean {
  if (isDemoTemplateClientId(clientId, env)) return false;
  const target = memberships.find((row) => rowClientId(row) === clientId);
  if (target && isDemoCloneClient(target)) return false;

  const own = memberships.filter((row) => countsTowardOwnWorkspaceLimit(row, env));
  if (own.length === 0) {
    const others = memberships.filter(
      (row) => !isTemplateWorkspaceRow(row, env) && !isDemoCloneClient(row)
    );
    if (others.length === 0) return false;
    return rowClientId([...others].sort(byJoinedAt)[0]) !== clientId;
  }
  const oldestOwn = rowClientId([...own].sort(byJoinedAt)[0]);
  return oldestOwn !== clientId;
}
