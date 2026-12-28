/**
 * First-hour setup. A new workspace answers a few questions, picks a
 * framework, loads catalogue controls and a starter policy pack, optionally
 * connects one evidence source, and reads a first gap list.
 *
 * The flow is Core. Only the evidence connection depends on Premium.
 * Skipping a step writes nothing for that step.
 */

export const FIRST_HOUR_STEPS = [
    "questions",
    "frameworks",
    "pack",
    "evidence",
    "gaps",
] as const;

export type FirstHourStep = (typeof FIRST_HOUR_STEPS)[number];

export const COMPANY_SIZES = ["1-49", "50-249", "250-999", "1000+"] as const;
export type CompanySize = (typeof COMPANY_SIZES)[number];

export const SECTORS = [
    "technology",
    "finance",
    "health",
    "energy",
    "public",
    "manufacturing",
    "other",
] as const;
export type Sector = (typeof SECTORS)[number];

export const SETUP_REASONS = [
    "customer_soc2",
    "iso27001",
    "nis2",
    "dora",
    "unsure",
] as const;
export type SetupReason = (typeof SETUP_REASONS)[number];

export const FRAMEWORK_IDS = [
    "iso27001",
    "gdpr",
    "soc2",
    "pci_dss",
    "hipaa",
    "nis2",
    "dora",
    "eu_ai_act",
    "nist_csf",
    "nist_800_53",
    "nist_800_171",
    "cmmc",
    "fedramp",
    "iso22301",
    "iso27701",
    "eu_cra",
    "bsi_c5",
    "tisax",
    "ccpa",
    "cyfun",
    "owasp_asvs",
] as const;
export type FrameworkId = (typeof FRAMEWORK_IDS)[number] | (string & {});

export const EVIDENCE_PROVIDERS = ["github", "aws", "azure", "gcp", "http-api"] as const;
export type EvidenceProvider = (typeof EVIDENCE_PROVIDERS)[number];

export interface SetupAnswers {
    companySize: CompanySize | null;
    inEu: boolean | null;
    sector: Sector | null;
    reason: SetupReason | null;
}

export interface FrameworkChoice {
    id: FrameworkId;
    name: string;
    reason: string;
}

export interface FirstHourState {
    version: 1;
    currentStep: FirstHourStep;
    completedSteps: FirstHourStep[];
    skippedSteps: FirstHourStep[];
    answers: SetupAnswers;
    selectedFrameworks: FrameworkId[];
    /** True when the user skipped the framework step, so load must not guess. */
    frameworksSkipped: boolean;
    evidenceConnected: boolean;
    evidenceProvider: EvidenceProvider | null;
    updatedAt: string | null;
}

export const FRAMEWORK_NAMES: Record<FrameworkId, string> = {
    iso27001: "ISO 27001:2022",
    gdpr: "GDPR (EU Privacy)",
    soc2: "SOC 2 Type II",
    pci_dss: "PCI-DSS v4.0",
    hipaa: "HIPAA",
    nis2: "NIS2 Directive",
    dora: "DORA (EU Financial)",
    eu_ai_act: "EU AI Act",
    nist_csf: "NIST CSF 2.0",
    nist_800_53: "NIST SP 800-53 Rev. 5",
    nist_800_171: "NIST SP 800-171",
    cmmc: "CMMC 2.0",
    fedramp: "FedRAMP",
    iso22301: "ISO 22301 (Business Continuity)",
    iso27701: "ISO 27701 (Privacy)",
    eu_cra: "EU Cyber Resilience Act (CRA)",
    bsi_c5: "BSI C5",
    tisax: "TISAX (Automotive)",
    ccpa: "CCPA / CPRA",
    cyfun: "CyberFundamentals (CyFun)",
    owasp_asvs: "OWASP ASVS",
};
