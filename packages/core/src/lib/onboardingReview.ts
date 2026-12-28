/** Pure helpers for the MSP client wizard review step and welcome-tour routing. */

export type RiskProfileChoices = {
    cloudOnly: boolean;
    hasPersonalData: boolean;
    regulated: boolean;
    notes?: string;
};

export const RISK_PROFILE_REVIEW = [
    { key: "cloudOnly" as const, label: "Cloud-first" },
    { key: "hasPersonalData" as const, label: "Personal data" },
    { key: "regulated" as const, label: "Regulated" },
];

export function riskProfileReview(profile: RiskProfileChoices) {
    return RISK_PROFILE_REVIEW.map((choice) => ({
        key: choice.key,
        label: choice.label,
        enabled: profile[choice.key] === true,
    }));
}

export function invitationReviewStatus(contactName: string, sendInvite: boolean) {
    if (!contactName.trim()) return "No contact invited yet";
    return sendInvite ? "Invitation will be sent" : "Invitation skipped";
}

/** Routes where a centered welcome popover would cover the client setup wizard. */
export function isClientWizardRoute(path: string) {
    const pathname = path.split("?")[0] || "";
    return /\/clients\/new(?:\/|$)/.test(pathname) || /\/onboarding(?:\/|$)/.test(pathname);
}
