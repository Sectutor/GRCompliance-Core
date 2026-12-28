/**
 * Tabletop exercise template.
 * Inject titles and bodies are placeholders. The owner supplies the drill text.
 */

export const TEXT_TO_BE_ADDED = "Text to be added";

export type TabletopInject = {
    id: string;
    title: string;
    body: string;
};

export const NIS2_REPORTING_CHAIN_DRILL = {
    id: "nis2-reporting-chain-drill",
    title: "NIS2 reporting-chain drill",
    reviewLabel: "Draft, pending legal review",
    injects: [1, 2, 3, 4, 5].map((n): TabletopInject => ({
        id: `inject-${n}`,
        title: TEXT_TO_BE_ADDED,
        body: TEXT_TO_BE_ADDED,
    })),
};

export function followUpTitlesToCreate(existingTitles: string[], titles: string[]): string[] {
    const have = new Set(existingTitles);
    return titles.map((title) => title.trim()).filter((title) => title.length > 0 && !have.has(title));
}
