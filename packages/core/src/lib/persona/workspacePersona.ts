/**
 * Persona-Based Progressive UX & Workspace Module Visibility
 *
 * Collapses the 170+ router surface area into focused, role-tailored workbenches
 * (Full Platform, Compliance Manager, Engineer / Control Owner, Board Executive,
 * External Auditor) plus per-workspace domain module toggles. Also maps SSO/SCIM
 * IdP group names directly to default personas.
 */

export type WorkspacePersonaId =
  | "full"
  | "compliance_manager"
  | "engineer"
  | "board_executive"
  | "auditor";

export type DomainModuleKey =
  | "nis2"
  | "ai_governance"
  | "federal"
  | "privacy"
  | "bcm"
  | "tprm"
  | "cyber"
  | "mssp";

export interface PersonaDefinition {
  id: WorkspacePersonaId;
  label: string;
  shortLabel: string;
  description: string;
  /** Path fragments that remain highlighted/visible in this persona (empty = all visible). */
  allowedPathPrefixes: string[];
  /** Recommended landing route suffix under `/clients/:id/...` */
  defaultLandingSuffix: string;
}

export const WORKSPACE_PERSONAS: Record<WorkspacePersonaId, PersonaDefinition> = {
  full: {
    id: "full",
    label: "Full Platform",
    shortLabel: "Full",
    description: "All enabled frameworks, governance modules, and administration tools.",
    allowedPathPrefixes: [],
    defaultLandingSuffix: "",
  },
  compliance_manager: {
    id: "compliance_manager",
    label: "Compliance Manager",
    shortLabel: "Compliance",
    description: "Frameworks, controls, evidence, policies, risks, readiness, and audits.",
    allowedPathPrefixes: [
      "/dashboard",
      "/controls",
      "/evidence",
      "/policies",
      "/risks",
      "/audit",
      "/readiness",
      "/nis2",
      "/ai-governance",
      "/privacy",
      "/vendors",
      "/interop",
      "/roadmap",
      "/settings",
    ],
    defaultLandingSuffix: "/controls",
  },
  engineer: {
    id: "engineer",
    label: "Engineer / Control Owner",
    shortLabel: "Engineer",
    description: "Focused view: assigned tasks, evidence requests, policy acknowledgments, SARIF/SBOM & CI/CD gates.",
    allowedPathPrefixes: [
      "/tasks",
      "/action-center",
      "/evidence",
      "/policies",
      "/cyber",
      "/vulnerabilities",
      "/interop",
      "/integrations",
    ],
    defaultLandingSuffix: "/interop",
  },
  board_executive: {
    id: "board_executive",
    label: "Board / Executive",
    shortLabel: "Board",
    description: "Executive overview: NIS2 Art. 20 Board Liability Shield, risk posture, and strategic reports.",
    allowedPathPrefixes: [
      "/dashboard",
      "/nis2/management-liability",
      "/nis2",
      "/risks",
      "/reports",
      "/strategic-reports",
      "/trust-center",
    ],
    defaultLandingSuffix: "/nis2/management-liability",
  },
  auditor: {
    id: "auditor",
    label: "External Auditor",
    shortLabel: "Auditor",
    description: "Read-focused audit workbench: Audit Hub, Evidence Repository, Statement of Applicability, and OSCAL exports.",
    allowedPathPrefixes: [
      "/audit",
      "/evidence",
      "/controls",
      "/policies",
      "/soa",
      "/interop",
      "/nis2/audit-bundle",
    ],
    defaultLandingSuffix: "/audit-hub",
  },
};

export const ALL_DOMAIN_MODULES: Array<{
  key: DomainModuleKey;
  label: string;
  pathPatterns: string[];
}> = [
  { key: "nis2", label: "NIS2 / DORA", pathPatterns: ["/nis2", "/dora"] },
  { key: "ai_governance", label: "AI Governance (EU AI Act / ISO 42001)", pathPatterns: ["/ai-governance", "/ai-systems", "/eu-ai-act", "/iso-42001", "/nist-ai-rmf", "/owasp-llm"] },
  { key: "federal", label: "Federal (CMMC / NIST 800-171 / FedRAMP)", pathPatterns: ["/federal", "/cmmc", "/ssp", "/poam", "/fips"] },
  { key: "privacy", label: "Privacy Center (GDPR / ROPA / DSAR)", pathPatterns: ["/privacy", "/ropa", "/dsar", "/dpia"] },
  { key: "bcm", label: "Business Continuity (BCM / BIA)", pathPatterns: ["/business-continuity", "/bcm", "/bia"] },
  { key: "tprm", label: "Third-Party Risk (TPRM / Vendors)", pathPatterns: ["/vendors", "/tprm", "/supply-chain"] },
  { key: "cyber", label: "Cyber Resilience & Threat Intel", pathPatterns: ["/cyber", "/threat", "/vulnerabilities", "/incidents"] },
  { key: "mssp", label: "MSSP / Advisor Workbench", pathPatterns: ["/mssp", "/advisor"] },
];

export interface WorkspaceUxPreferences {
  persona: WorkspacePersonaId;
  hiddenModules: DomainModuleKey[];
}

const DEFAULT_PREFS: WorkspaceUxPreferences = {
  persona: "full",
  hiddenModules: [],
};

const STORAGE_PREFIX = "grcompliance_ux_prefs_v1_";
const CHANGE_EVENT = "grcompliance:ux-prefs-changed";

export function loadWorkspaceUxPreferences(clientId: number): WorkspaceUxPreferences {
  if (typeof window === "undefined") return { ...DEFAULT_PREFS };
  try {
    const raw = window.localStorage.getItem(`${STORAGE_PREFIX}${clientId || 0}`);
    if (!raw) return { ...DEFAULT_PREFS };
    const parsed = JSON.parse(raw) as Partial<WorkspaceUxPreferences>;
    const persona: WorkspacePersonaId =
      parsed.persona && parsed.persona in WORKSPACE_PERSONAS ? parsed.persona : "full";
    const hiddenModules = Array.isArray(parsed.hiddenModules)
      ? (parsed.hiddenModules.filter((m) =>
          ALL_DOMAIN_MODULES.some((d) => d.key === m),
        ) as DomainModuleKey[])
      : [];
    return { persona, hiddenModules };
  } catch {
    return { ...DEFAULT_PREFS };
  }
}

export function saveWorkspaceUxPreferences(
  clientId: number,
  prefs: WorkspaceUxPreferences,
): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(`${STORAGE_PREFIX}${clientId || 0}`, JSON.stringify(prefs));
    window.dispatchEvent(new CustomEvent(CHANGE_EVENT, { detail: { clientId, prefs } }));
  } catch {
    // Ignore storage quota errors
  }
}

export function subscribeWorkspaceUxPreferences(
  listener: () => void,
): () => void {
  if (typeof window === "undefined") return () => {};
  window.addEventListener(CHANGE_EVENT, listener);
  return () => window.removeEventListener(CHANGE_EVENT, listener);
}

/**
 * Determine whether a navigation route should be visible for the active
 * persona and hidden-module preferences.
 */
export function isRouteVisibleForPreferences(
  path: string,
  prefs: WorkspaceUxPreferences,
): boolean {
  const normalized = path.toLowerCase();

  // 1. Respect explicitly hidden domain modules
  for (const hiddenKey of prefs.hiddenModules) {
    const mod = ALL_DOMAIN_MODULES.find((m) => m.key === hiddenKey);
    if (mod && mod.pathPatterns.some((pat) => normalized.includes(pat))) {
      return false;
    }
  }

  // 2. Apply persona filter
  const def = WORKSPACE_PERSONAS[prefs.persona];
  if (!def || def.allowedPathPrefixes.length === 0) return true;

  // Root dashboard / workspace root always stays accessible
  if (/^\/clients\/\d+\/?$/.test(normalized) || normalized === "/" || normalized === "/dashboard") {
    return true;
  }

  return def.allowedPathPrefixes.some((prefix) => normalized.includes(prefix));
}

/**
 * Map SSO / SCIM IdP group claims to a default GRCompliance persona.
 */
export function resolvePersonaFromGroups(groups: string[]): WorkspacePersonaId {
  const lowered = groups.map((g) => g.toLowerCase());
  if (lowered.some((g) => /auditor|external[-_ ]?audit|assessor/.test(g))) {
    return "auditor";
  }
  if (lowered.some((g) => /board|executive|c[-_ ]?suite|director/.test(g))) {
    return "board_executive";
  }
  if (lowered.some((g) => /engineer|devsecops|developer|sre|platform/.test(g))) {
    return "engineer";
  }
  if (lowered.some((g) => /compliance|grc|ciso|security[-_ ]?manager|dpo/.test(g))) {
    return "compliance_manager";
  }
  return "full";
}
