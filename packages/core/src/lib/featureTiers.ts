/**
 * Canonical Core (Community AGPLv3) vs. Premium (Commercial)
 * feature tier registry.
 *
 * Core is a lean, high-value single-framework starter (ISO 27001 & GDPR basics,
 * basic risk register, assets, people, local auth & RBAC).
 *
 * Premium unlocks multi-framework packs & harmonization, AI agents & MCP,
 * auto-evidence & board/auditor packs, full Vendor TPRM, Business Continuity
 * (ISO 22301), regulatory/federal suites, and SSO.
 */

export type FeatureTier = "core" | "premium";

export interface FeatureModuleSpec {
  id: string;
  name: string;
  tier: FeatureTier;
  category: string;
  description: string;
  /** Route path substrings that belong to this module (matched against normalized paths). */
  pathPatterns: string[];
}

export const FEATURE_MODULES: FeatureModuleSpec[] = [
  // ─── CORE (Free / Community AGPLv3 — Single-Framework Starter) ───────────
  {
    id: "dashboard-first-hour",
    name: "Up to 2 Workspaces (Latore LTD Demo + 1 Organization)",
    tier: "core",
    category: "Core Workspace",
    description: "Includes 1 pre-populated Demo Client (Latore LTD) + 1 user-created organization, Dashboard, First Hour onboarding, and Tasks Hub.",
    pathPatterns: ["/dashboard", "/first-hour", "/tasks"],
  },
  {
    id: "iso-gdpr-core",
    name: "ISO 27001 & GDPR Controls, Policies & Manual Evidence",
    tier: "core",
    category: "Core Compliance",
    description: "Core ISO 27001 & GDPR controls, rich policy editor, and manual audit evidence uploads.",
    pathPatterns: ["/frameworks/iso-27001", "/frameworks/gdpr", "/controls", "/policies", "/evidence"],
  },
  {
    id: "basic-risk-assets",
    name: "Basic Risk Register, Treatments & Asset Inventory",
    tier: "core",
    category: "Core Risk",
    description: "Risk register, inherent/residual matrix, numbered treatment plans, and IT asset inventory.",
    pathPatterns: ["/risks", "/assets", "/cyber/incidents"],
  },
  {
    id: "people-rbac",
    name: "People Directory, Local Auth & RBAC",
    tier: "core",
    category: "Core Governance",
    description: "Employee directory, awareness training, local authentication, role-based access control, and audit logs.",
    pathPatterns: ["/people", "/training", "/admin/user-management", "/admin/audit", "/settings/security"],
  },
  {
    id: "app-security-assurance",
    name: "App Security & Assurance (Threat Modeling, Security Projects, ASVS 5.0.0, SCVS, OpenSSF, MASVS)",
    tier: "core",
    category: "Core AppSec",
    description: "Threat modeling workbench, Security Projects, OWASP ASVS 5.0.0 (V1–V17), Software Supply Chain (OWASP SCVS), OpenSSF Hygiene, and Mobile AppSec (OWASP MASVS).",
    pathPatterns: ["/dev/projects", "/projects", "/assurance/asvs5", "/assurance/scvs", "/assurance/openssf", "/assurance/masvs"],
  },

  // ─── PREMIUM (Commercial Paid License) ───────────────────────────────────
  {
    id: "multi-framework-harmonization",
    name: "Multi-Framework Packs & Cross-Framework Harmonization",
    tier: "premium",
    category: "Frameworks & Mapping",
    description: "SOC 2, PCI-DSS v4.0, DORA, HIPAA, NIST CSF/800-53, EU CRA, BSI C5, TISAX, CyFun, OWASP ASVS, and 1-to-N Control Harmonization.",
    pathPatterns: [
      "/harmonization",
      "/frameworks/soc",
      "/frameworks/pci",
      "/frameworks/dora",
      "/frameworks/hipaa",
      "/frameworks/nist",
      "/frameworks/cra",
      "/frameworks/bsi",
      "/frameworks/tisax",
      "/frameworks/cyfun",
      "/frameworks/owasp",
      "/frameworks/iso-27701",
      "/frameworks/ccpa",
    ],
  },
  {
    id: "ai-agents-mcp",
    name: "AI Agents Cockpit, Copilot & 27-Tool MCP Server",
    tier: "premium",
    category: "AI & Automation",
    description: "Autonomous monitoring agents, Approval Inbox, AI Policy drafting, global context-aware Compliance Agent, and external MCP server.",
    pathPatterns: ["/agents", "/agent", "/admin/llm", "/ai-copilot"],
  },
  {
    id: "ai-threat-modeling",
    name: "AI Threat Modeling Suite (CSA MAESTRO, STRIDE-AI, OWASP LLM/Agentic, ATLAS, SAIF, AISVS)",
    tier: "premium",
    category: "AI & Automation",
    description: "Dedicated AI & Agentic threat modeling across 10 AI frameworks (CSA MAESTRO 7-Layer, Microsoft STRIDE-AI, OWASP LLM/Agentic, MITRE ATLAS, Google SAIF, NIST AI 100-2, OWASP AISVS, PLOT4ai) with AI System & EU AI Act sync.",
    pathPatterns: ["/ai-threat-modeling"],
  },
  {
    id: "auto-evidence-board-audit",
    name: "Auto-Evidence Connectors, Board Summary & Sealed Auditor Packs",
    tier: "premium",
    category: "Assurance & Reporting",
    description: "Live Prowler/Steampipe/FleetDM/n8n cloud & endpoint connectors, Executive Board Summary, Audit Hub, and cryptographic Sealed Evidence Packs.",
    pathPatterns: ["/integrations", "/board-summary", "/audit-manager", "/audit-hub", "/audit-git-verification", "/exports", "/reports"],
  },
  {
    id: "vendor-tprm",
    name: "Vendor Risk Management (TPRM) & Subprocessors",
    tier: "premium",
    category: "Third-Party Risk",
    description: "ISO 27036 / NIST 800-161 vendor lifecycle, SIG/CAIQ assessments, DPA Manager, DORA concentration & register, and subprocessor tracking.",
    pathPatterns: ["/vendors", "/evaluations/subprocessors"],
  },
  {
    id: "business-continuity",
    name: "Business Continuity Management (ISO 22301)",
    tier: "premium",
    category: "Resilience",
    description: "Process registry, qualitative & security CIA BIA, disruption scenarios, recovery plans, emergency call tree, and tabletop exercises.",
    pathPatterns: ["/business-continuity"],
  },
  {
    id: "regulatory-federal-suites",
    name: "NIS2, EU AI Act & Federal / Defense Suites (CMMC 2.0, FedRAMP)",
    tier: "premium",
    category: "Regulatory Suites",
    description: "Full NIS2 scope & 24h/72h reporting clocks, EU AI Act systems & FRIA governance, CMMC 2.0 Level 2, NIST 800-171, and FedRAMP packs.",
    pathPatterns: [
      "/nis2",
      "/frameworks/nis2",
      "/ai-governance",
      "/ai-systems",
      "/frameworks/eu-ai-act",
      "/federal",
      "/frameworks/cmmc",
      "/frameworks/fedramp",
    ],
  },
  {
    id: "premium-sso-roadmaps",
    name: "Multi-Client Scale, SSO (SAML 2.0 / OIDC) & Roadmaps",
    tier: "premium",
    category: "Identity & Scale",
    description: "Expand beyond the 2-client Core limit to multi-organization scale, plus per-workspace SAML 2.0 / OIDC SSO, group→role mapping, and Strategic Roadmaps.",
    pathPatterns: ["/sso", "/admin/sso", "/roadmap", "/strategy"],
  },
];

const PREMIUM_PATTERNS: string[] = FEATURE_MODULES
  .filter((m) => m.tier === "premium")
  .flatMap((m) => m.pathPatterns);

/**
 * Returns true if the given route path corresponds to a Premium module.
 */
export function isPremiumPath(path?: string | null): boolean {
  if (!path) return false;
  const normalized = path.toLowerCase();
  return PREMIUM_PATTERNS.some((pattern) => normalized.includes(pattern));
}

/**
 * Returns the matching FeatureModuleSpec for a given path (if any).
 */
export function getModuleForPath(path?: string | null): FeatureModuleSpec | null {
  if (!path) return null;
  const normalized = path.toLowerCase();
  // Prefer premium match first so specific sub-paths (e.g. /frameworks/cmmc-2) match Premium
  const premiumMatch = FEATURE_MODULES.find(
    (m) => m.tier === "premium" && m.pathPatterns.some((p) => normalized.includes(p)),
  );
  if (premiumMatch) return premiumMatch;
  return (
    FEATURE_MODULES.find(
      (m) => m.tier === "core" && m.pathPatterns.some((p) => normalized.includes(p)),
    ) || null
  );
}
