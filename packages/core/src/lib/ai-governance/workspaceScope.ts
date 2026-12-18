/** The caller's active workspace must own the row. A mismatch hides the row. */
export function ownerIfActiveWorkspace(rowClientId: number | null | undefined, activeClientId: unknown): number | null {
    if (rowClientId == null || !Number.isInteger(rowClientId) || rowClientId <= 0) return null;
    const active = typeof activeClientId === "number" ? activeClientId : Number(activeClientId);
    if (!Number.isInteger(active) || active !== rowClientId) return null;
    return rowClientId;
}
