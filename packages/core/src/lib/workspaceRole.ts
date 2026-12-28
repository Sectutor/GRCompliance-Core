const WRITE_ROLES = new Set(["owner", "admin", "editor"]);

export function normalizeWorkspaceRole(role: string | null | undefined): string {
    return (role || "").trim().toLowerCase();
}

/** Viewer and the read-only spellings cannot change workspace records. */
export function isReadOnlyWorkspaceRole(role: string | null | undefined): boolean {
    const value = normalizeWorkspaceRole(role);
    return value === "viewer" || value === "read-only" || value === "readonly";
}

/** Owner, admin, and editor. Matches the server editor check, including case. */
export function canWriteWorkspaceRole(role: string | null | undefined): boolean {
    return WRITE_ROLES.has(normalizeWorkspaceRole(role));
}
