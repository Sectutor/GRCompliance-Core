import { iso27001Controls } from "../data/frameworks/iso27001";

export interface AnnexControl {
    id: string;
    name: string;
    description: string;
    category: string;
}

/** Clause rows in the catalog use a `_C` suffix or the management-system category. */
export function isAnnexAControl(id: string | null | undefined, category?: string | null): boolean {
    if (!id) return false;
    if (category === "Management System Clauses") return false;
    if (/_C$/i.test(id)) return false;
    const normalized = id.trim().replace(/^A\.?/i, "");
    return /^(5|6|7|8)(\.|$)/.test(normalized);
}

/** A.5 Organizational, A.6 People, A.7 Physical, A.8 Technological. */
export function annexATheme(id: string | null | undefined, category?: string | null): string {
    const normalized = (id || "").trim().replace(/^A\.?/i, "");
    const cat = (category || "").toLowerCase();
    if (normalized.startsWith("5") || cat.includes("organizational")) return "A.5 Organizational";
    if (normalized.startsWith("6") || cat.includes("people")) return "A.6 People";
    if (normalized.startsWith("7") || cat.includes("physical")) return "A.7 Physical";
    if (normalized.startsWith("8") || cat.includes("technological")) return "A.8 Technological";
    return "Annex A";
}

export const annexAControls: AnnexControl[] = iso27001Controls.filter((control) =>
    isAnnexAControl(control.id, control.category)
);

/** ISO/IEC 27001:2022 Annex A. */
export const ANNEX_A_COUNT = annexAControls.length;
