/**
 * Sidebar workspace label after a denied client URL.
 *
 * A deep link such as /clients/9201/... writes that id into the client
 * context before the guard sends the user away. The sidebar must not keep
 * the denied id. It shows an allowed workspace instead, or nothing when
 * the user has none.
 */

export type WorkspaceChoice = {
    id: number;
    name?: string | null;
    portalTitle?: string | null;
};

export function sidebarWorkspaceId(
    selectedId: number | null | undefined,
    allowed: readonly WorkspaceChoice[],
): number | null {
    if (selectedId == null || !Number.isInteger(selectedId) || selectedId <= 0) return null;
    if (allowed.some((row) => row.id === selectedId)) return selectedId;
    const next = allowed.find((row) => Number.isInteger(row.id) && row.id > 0);
    return next ? next.id : null;
}

/** Name from the allowed list. A denied id has no label, so the sidebar cannot print "Client #9201". */
export function sidebarWorkspaceLabel(
    workspace: WorkspaceChoice | null | undefined,
    confirmedName?: string | null,
): string | null {
    const name = [confirmedName, workspace?.portalTitle, workspace?.name]
        .map((value) => (typeof value === "string" ? value.trim() : ""))
        .find((value) => value.length > 0);
    return name || null;
}
