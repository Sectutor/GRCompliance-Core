/**
 * Client branding is applied visually when a workspace page opens.
 * That view sync must not call settings.updateClientSettings.
 * A write happens only after the person edits branding and a value changed.
 */
export function shouldPersistClientSettingsOnBrandingChange(input: {
    source: "view-sync" | "user-edit";
    clientId: number | null | undefined;
    isTemplateClient?: boolean;
    changed?: boolean;
}): boolean {
    if (input.source !== "user-edit") return false;
    if (input.changed === false) return false;
    const id = input.clientId;
    if (typeof id !== "number" || !Number.isInteger(id) || id <= 0) return false;
    if (input.isTemplateClient) return false;
    return true;
}
