/**
 * Built-in fleet routines are templates. They do not belong to workspace 1 or 7.
 * A tick seeds one copy per workspace that still has the routine enabled.
 * An empty workspace list skips the routine. It never picks a default client.
 */

export const FLEET_SKIP_LOG_INTERVAL_MS = 30 * 60_000;

const skipLoggedAt = new Map<string, number>();
const disabledFleetRoutines = new Set<string>();

/** A caller-supplied workspace id. Numeric strings are refused so "7" is not client 7. */
export function positiveClientId(value: unknown): number | null {
  if (typeof value !== "number") return null;
  if (!Number.isInteger(value) || value <= 0) return null;
  return value;
}

/** An id column from SQL. Drivers sometimes return it as a decimal string. */
export function workspaceIdFromRow(value: unknown): number | null {
  if (typeof value === "number") return positiveClientId(value);
  if (typeof value === "string" && /^[1-9]\d*$/.test(value)) {
    const id = Number(value);
    return positiveClientId(id);
  }
  return null;
}

export function fleetRoutineKey(clientId: number, agentId: string): string {
  return `${clientId}:${agentId}`;
}

/** Pause or resume one built-in routine for one workspace. */
export function setFleetRoutineEnabled(clientId: number, agentId: string, enabled: boolean): void {
  const id = positiveClientId(clientId);
  if (id == null || !agentId) return;
  const key = fleetRoutineKey(id, agentId);
  if (enabled) disabledFleetRoutines.delete(key);
  else disabledFleetRoutines.add(key);
}

export function isFleetRoutineEnabled(clientId: number, agentId: string): boolean {
  const id = positiveClientId(clientId);
  if (id == null) return false;
  return !disabledFleetRoutines.has(fleetRoutineKey(id, agentId));
}

export function workspaceIdsFromClientRows(rows: unknown): number[] {
  const list = Array.isArray(rows) ? rows : [];
  const ids: number[] = [];
  const seen = new Set<number>();
  for (const row of list) {
    const id = workspaceIdFromRow((row as { id?: unknown } | null)?.id);
    if (id == null || seen.has(id)) continue;
    seen.add(id);
    ids.push(id);
  }
  return ids;
}

export function expandFleetRoutines<T extends { agentId: string; clientId?: number }>(
  routines: readonly T[],
  workspaceIds: readonly number[],
  isEnabled: (clientId: number, agentId: string) => boolean = isFleetRoutineEnabled,
): Array<T & { clientId: number }> {
  const workspaces = workspaceIdsFromClientRows(workspaceIds.map((id) => ({ id })));
  const expanded: Array<T & { clientId: number }> = [];
  for (const routine of routines) {
    const explicit = positiveClientId(routine.clientId);
    const targets = explicit != null ? [explicit] : workspaces;
    for (const clientId of targets) {
      if (!isEnabled(clientId, routine.agentId)) continue;
      expanded.push({ ...routine, clientId });
    }
  }
  return expanded;
}

/**
 * Returns true when the caller should log a skip.
 * Repeat skips for the same agent inside the interval stay quiet.
 */
export function consumeRoutineSkipLog(
  agentId: string,
  now = Date.now(),
  intervalMs = FLEET_SKIP_LOG_INTERVAL_MS,
): boolean {
  const prev = skipLoggedAt.get(agentId);
  if (prev != null && now - prev < intervalMs) return false;
  skipLoggedAt.set(agentId, now);
  return true;
}

export function resetFleetRoutineScopeForTests(): void {
  skipLoggedAt.clear();
  disabledFleetRoutines.clear();
}
