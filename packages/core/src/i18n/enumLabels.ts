import { ui } from "./ui";

const POLICY_STATUS: Record<string, string> = {
    approved: "enumStatusApproved",
    review: "enumStatusReview",
    draft: "enumStatusDraft",
    pending: "enumStatusPending",
    expired: "enumStatusExpired",
    active: "enumStatusActive",
    archived: "enumStatusArchived",
};

const LIKELIHOOD: Record<string, string> = {
    "almost certain": "enumLikelihoodAlmostCertain",
    likely: "enumLikelihoodLikely",
    possible: "enumLikelihoodPossible",
    unlikely: "enumLikelihoodUnlikely",
    rare: "enumLikelihoodRare",
};

const IMPACT: Record<string, string> = {
    critical: "enumImpactCritical",
    high: "enumImpactHigh",
    medium: "enumImpactMedium",
    low: "enumImpactLow",
    negligible: "enumImpactNegligible",
    "very high": "enumImpactVeryHigh",
};

const CONTROL_STATUS: Record<string, string> = {
    implemented: "enumControlImplemented",
    in_progress: "enumControlInProgress",
    not_implemented: "enumControlNotImplemented",
    not_applicable: "enumControlNotApplicable",
    planned: "enumVaultPlanned",
    locked: "enumVaultLocked",
};

const VAULT_STATE: Record<string, string> = {
    implemented: "enumVaultImplemented",
    planned: "enumVaultPlanned",
    locked: "enumVaultLocked",
    operational: "enumVaultOperational",
};

const VAULT_CHIP: Record<string, string> = {
    cipher: "enumVaultCipher",
    envelope: "enumVaultEnvelope",
    kdf: "enumVaultKdf",
};

const VAULT_ITEM: Record<string, { label: string; description: string }> = {
    "encryption-at-rest": { label: "vaultEncryptionAtRest", description: "vaultEncryptionAtRestBody" },
    "decrypt-on-request-only": { label: "vaultDecryptOnRequest", description: "vaultDecryptOnRequestBody" },
    "audit-logging": { label: "vaultAuditHashChain", description: "vaultAuditHashChainBody" },
    "credential-rotation": { label: "vaultCredentialRotation", description: "vaultCredentialRotationBody" },
    "credential-expiration": { label: "vaultCredentialExpiration", description: "vaultCredentialExpirationBody" },
    "ip-allowlisting": { label: "vaultIpAllowlisting", description: "vaultIpAllowlistingBody" },
    "rate-limiting": { label: "vaultRateLimiting", description: "vaultRateLimitingBody" },
    "two-factor": { label: "vaultTwoFactorUnlock", description: "vaultTwoFactorUnlockBody" },
    "masked-api-responses": { label: "vaultMaskedResponses", description: "vaultMaskedResponsesBody" },
    "kdf-hardening": { label: "vaultKdfHardening", description: "vaultKdfHardeningBody" },
    "capability-token-delivery": { label: "vaultCapabilityTokens", description: "vaultCapabilityTokensBody" },
    "audit-chain-verification": { label: "vaultAuditChainVerification", description: "vaultAuditChainVerificationBody" },
    "rotation-tracking": { label: "vaultRotationTracking", description: "vaultRotationTrackingBody" },
    "two-factor-unlock": { label: "vaultTwoFactorUnlock", description: "vaultTwoFactorUnlockBody" },
    "scheduled-self-test": { label: "vaultSelfTests", description: "vaultSelfTestsBody" },
};

const INDUSTRY: Record<string, string> = {
    technology: "industryTechnology",
    healthcare: "industryHealthcare",
    finance: "industryFinance",
    manufacturing: "industryManufacturing",
    retail: "industryRetail",
    education: "industryEducation",
    government: "industryGovernment",
    energy: "industryEnergy",
};

function known(table: Record<string, string>, value: string): string | null {
    const key = table[value.trim().toLowerCase()];
    return key ? ui(key) : null;
}

/** Policy status badge. The stored token stays in the database. */
export function policyStatusLabel(status: string | null | undefined): string {
    const raw = (status || "draft").trim();
    return known(POLICY_STATUS, raw) || raw;
}

/** Framework column. "Custom" is a product token, not a translated stored sentence. */
export function frameworkValueLabel(value: string | null | undefined): string {
    const raw = (value || "").trim();
    if (!raw || raw.toLowerCase() === "custom") return ui("enumFrameworkCustom");
    return raw;
}

const TREATMENT: Record<string, string> = {
    mitigate: "risk:treatment.mitigate",
    accept: "risk:treatment.accept",
    transfer: "risk:treatment.transfer",
    avoid: "risk:treatment.avoid",
};

/** Stored treatment token. The database value stays the English word. */
export function treatmentOptionLabel(value: string | null | undefined): string {
    const raw = (value || "").trim();
    if (!raw) return "";
    const key = TREATMENT[raw.toLowerCase()];
    return key ? ui(key) : raw;
}

/** Likelihood or impact label from a stored English scale name. */
export function scaleNameLabel(name: string, kind: "likelihood" | "impact"): string {
    const table = kind === "likelihood" ? LIKELIHOOD : IMPACT;
    return known(table, name) || name;
}

export function controlStatusLabel(status: string | null | undefined): string {
    const raw = (status || "").trim();
    return known(CONTROL_STATUS, raw.replace(/\s+/g, "_")) || raw.replace(/_/g, " ");
}

export function vaultStateLabel(label: string): string {
    return known(VAULT_STATE, label) || label;
}

export function vaultChipLabel(label: string): string {
    return known(VAULT_CHIP, label) || label;
}

export function vaultItemLabel(id: string, fallback: string): string {
    const key = VAULT_ITEM[id]?.label;
    return key ? ui(key) : fallback;
}

export function vaultItemDescription(id: string, fallback: string): string {
    const key = VAULT_ITEM[id]?.description;
    return key ? ui(key) : fallback;
}

export function industryLabel(stored: string | null | undefined): string {
    const raw = (stored || "").trim();
    if (!raw) return "";
    return known(INDUSTRY, raw) || raw;
}

/** "{{implemented}}/{{total}} implemented" with the account language's plural. */
export function progressImplementedLabel(implemented: number, total: number): string {
    return ui("progressImplemented", { count: implemented, implemented, total });
}

/** "{{count}} implemented" for chart tooltips. */
export function progressCountLabel(count: number): string {
    return ui("progressCount", { count });
}
