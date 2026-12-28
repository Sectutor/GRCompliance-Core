/**
 * Review metadata on every legal or product rule file.
 * Status stays "draft". The Technical Editor review is recorded.
 * Owner approval stays empty.
 */
export type RuleStatus = "draft" | "verified";

export type RuleSignoff = {
    status: RuleStatus;
    reviewer: "Technical Editor";
    /** Calendar date of the Technical Editor review. Not owner approval. */
    reviewedAt: string;
    approver: null;
    verifiedBy: null;
    verifiedAt: null;
    source: string;
};

export const TECHNICAL_EDITOR_REVIEWED_ON = "2026-10-22";

export const DRAFT_LEGAL_BADGE = "Draft - pending legal review";

export function draftSignoff(source: string): RuleSignoff {
    return {
        status: "draft",
        reviewer: "Technical Editor",
        reviewedAt: TECHNICAL_EDITOR_REVIEWED_ON,
        approver: null,
        verifiedBy: null,
        verifiedAt: null,
        source,
    };
}

export function isDraftRule(status: RuleStatus | undefined): boolean {
    return status !== "verified";
}
