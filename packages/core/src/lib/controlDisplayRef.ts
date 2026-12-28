const UNUSABLE = new Set(["", "null", "undefined", "nan"]);

function usable(value: unknown): string | null {
    if (value == null) return null;
    const text = String(value).trim();
    if (UNUSABLE.has(text.toLowerCase())) return null;
    return text;
}

/**
 * Label for a workspace control in generated copy.
 * Never returns the string "null" (a missing varchar client_control_id).
 * Catalogue codes win; otherwise the numeric row id.
 */
export function controlDisplayRef(input: {
    clientControlCode?: string | number | null;
    catalogControlId?: string | number | null;
    numericId?: number | null;
}): string {
    const code = usable(input.clientControlCode) || usable(input.catalogControlId);
    if (code) return code;
    if (typeof input.numericId === "number" && Number.isInteger(input.numericId) && input.numericId > 0) {
        return `#${input.numericId}`;
    }
    return "";
}
