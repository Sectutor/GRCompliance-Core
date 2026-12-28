/**
 * Item links and the four first-hour gap rules.
 * Planning is pure so the dashboard query can stay a short, workspace-scoped read.
 */

export type NextStepPriority = "critical" | "high" | "medium" | "low";

export interface NextStepItem {
    id: string;
    type: "control_no_owner" | "risk_no_owner" | "control_no_evidence" | "policy_unapproved";
    title: string;
    description: string;
    priority: NextStepPriority;
    module: string;
    entityId: number;
    entityType: string;
    actionUrl: string;
    actionLabel: string;
    createdAt: Date;
}

const BLANK_OWNER = new Set(["", "unassigned", "none", "n/a", "na", "null", "undefined", "-"]);

export function isBlankOwner(value: string | null | undefined): boolean {
    if (value == null) return true;
    return BLANK_OWNER.has(value.trim().toLowerCase());
}

export function controlActionUrl(clientId: number, clientControlId: number): string {
    return `/clients/${clientId}/controls?openClientControl=${clientControlId}`;
}

export function riskActionUrl(clientId: number, riskId: number): string {
    return `/clients/${clientId}/risks/register?openRiskId=${riskId}`;
}

export function policyActionUrl(clientId: number, policyId: number): string {
    return `/clients/${clientId}/policies/${policyId}`;
}

export interface ControlGapRow {
    id: number;
    owner: string | null;
    status: string | null;
    applicability: string | null;
    ref: string;
    hasEvidence: boolean;
    createdAt: Date | null;
}

export interface RiskGapRow {
    id: number;
    title: string | null;
    owner: string | null;
    createdAt: Date | null;
}

export interface PolicyGapRow {
    id: number;
    name: string;
    status: string | null;
    approvalStatus: string | null;
    createdAt: Date | null;
}

function applicable(row: { status: string | null; applicability: string | null }): boolean {
    if ((row.applicability || "").toLowerCase() === "not_applicable") return false;
    if ((row.status || "").toLowerCase() === "not_applicable") return false;
    return true;
}

export function unownedControlItems(clientId: number, rows: ControlGapRow[], now: Date): NextStepItem[] {
    return rows.filter((row) => applicable(row) && isBlankOwner(row.owner)).map((row) => ({
        id: `control-no-owner-${row.id}`,
        type: "control_no_owner",
        title: `Control ${row.ref} has no owner`,
        description: "Assign someone on your team so this control has a name next to it.",
        priority: "high",
        module: "Controls",
        entityId: row.id,
        entityType: "clientControl",
        actionUrl: controlActionUrl(clientId, row.id),
        actionLabel: "Assign owner",
        createdAt: row.createdAt || now,
    }));
}

export function controlsWithoutEvidenceItems(clientId: number, rows: ControlGapRow[], now: Date): NextStepItem[] {
    return rows
        .filter((row) => applicable(row) && !row.hasEvidence && (row.status || "").toLowerCase() !== "implemented")
        .map((row) => ({
            id: `control-no-evidence-${row.id}`,
            type: "control_no_evidence",
            title: `Control ${row.ref} has no evidence`,
            description: "Link a file or a note to this control.",
            priority: "medium",
            module: "Evidence",
            entityId: row.id,
            entityType: "clientControl",
            actionUrl: controlActionUrl(clientId, row.id),
            actionLabel: "Add evidence",
            createdAt: row.createdAt || now,
        }));
}

export function unownedRiskItems(clientId: number, rows: RiskGapRow[], now: Date): NextStepItem[] {
    return rows.filter((row) => isBlankOwner(row.owner)).map((row) => {
        const title = (row.title || "").trim() || `Risk ${row.id}`;
        return {
            id: `risk-no-owner-${row.id}`,
            type: "risk_no_owner",
            title: `${title} has no owner`,
            description: "Name the person who looks after this risk.",
            priority: "high",
            module: "Risks",
            entityId: row.id,
            entityType: "riskAssessment",
            actionUrl: riskActionUrl(clientId, row.id),
            actionLabel: "Assign owner",
            createdAt: row.createdAt || now,
        };
    });
}

export function unapprovedPolicyItems(clientId: number, rows: PolicyGapRow[], now: Date): NextStepItem[] {
    return rows
        .filter((row) => {
            const status = (row.status || "draft").toLowerCase();
            const approval = (row.approvalStatus || "").toLowerCase();
            if (approval === "approved") return false;
            if (status === "approved" || status === "archived") return false;
            return status === "draft" || status === "review" || status === "";
        })
        .map((row) => ({
            id: `policy-unapproved-${row.id}`,
            type: "policy_unapproved",
            title: `${row.name} has not been approved`,
            description: "This policy is still a draft or in review. Approve it when it is ready.",
            priority: "medium",
            module: "Policies",
            entityId: row.id,
            entityType: "clientPolicy",
            actionUrl: policyActionUrl(clientId, row.id),
            actionLabel: "Open policy",
            createdAt: row.createdAt || now,
        }));
}

const PRIORITY_RANK: Record<NextStepPriority, number> = {
    critical: 0,
    high: 1,
    medium: 2,
    low: 3,
};

export function topNextSteps<T extends { priority: NextStepPriority; daysUntilDue?: number }>(items: T[], limit = 5): T[] {
    return [...items]
        .sort((a, b) => {
            const rank = PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
            if (rank !== 0) return rank;
            if (a.daysUntilDue !== undefined && b.daysUntilDue !== undefined) return a.daysUntilDue - b.daysUntilDue;
            return 0;
        })
        .slice(0, limit);
}
