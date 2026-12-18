import type { ThreatModelComponentLike } from "./threatDragonSync";

export type AssuranceSlug = "scvs" | "openssf" | "masvs";

export interface AssuranceControlRecommendation {
    frameworkSlug: AssuranceSlug;
    frameworkName: string;
    requirementId: string;
    title: string;
    reason: string;
}

export const ASSURANCE_FRAMEWORK_NAMES: Record<AssuranceSlug, string> = {
    scvs: "OWASP Software Component Verification Standard (SCVS)",
    openssf: "OpenSSF Security Hygiene",
    masvs: "OWASP MASVS (Mobile Security)",
};

interface RecommendationRule {
    frameworkSlug: AssuranceSlug;
    requirementId: string;
    title: string;
    reason: string;
    matches: (ctx: { compTypesLower: string[]; textBlob: string; methodologyUpper: string }) => boolean;
}

const ASSURANCE_MAPPING_RULES: RecommendationRule[] = [
    // --- OWASP MASVS (Mobile Security) ---
    {
        frameworkSlug: "masvs",
        requirementId: "MASVS-NETWORK-1",
        title: "TLS Configuration",
        reason: "Mobile client / API traffic requires hardened TLS transport.",
        matches: ({ compTypesLower }) => compTypesLower.some((t) => t.includes("mobile")),
    },
    {
        frameworkSlug: "masvs",
        requirementId: "MASVS-NETWORK-2",
        title: "Certificate Pinning",
        reason: "High-value mobile flows crossing trust boundaries benefit from TLS certificate pinning.",
        matches: ({ compTypesLower, textBlob }) =>
            compTypesLower.some((t) => t.includes("mobile")) &&
            /pinning|boundary|unencrypted|tls|https|spoof|mitm|api/i.test(textBlob),
    },
    {
        frameworkSlug: "masvs",
        requirementId: "MASVS-STORAGE-1",
        title: "Sensitive Data Storage",
        reason: "Mobile client risks require avoiding plaintext tokens/PII on device storage.",
        matches: ({ compTypesLower, textBlob }) =>
            compTypesLower.some((t) => t.includes("mobile")) &&
            /storage|cache|token|pii|disclosure|secret|credential|linddun|app store/i.test(textBlob),
    },
    {
        frameworkSlug: "masvs",
        requirementId: "MASVS-CRYPTO-1",
        title: "Key Management",
        reason: "Mobile cryptographic keys must reside in iOS Keychain / Android Keystore.",
        matches: ({ compTypesLower, textBlob }) =>
            compTypesLower.some((t) => t.includes("mobile")) &&
            /key|crypto|encryption|token|vault|hsm/i.test(textBlob),
    },
    {
        frameworkSlug: "masvs",
        requirementId: "MASVS-AUTH-1",
        title: "Secure Authentication",
        reason: "Mobile app login/SSO flows must follow OAuth2/PKCE and MFA best practices.",
        matches: ({ compTypesLower, textBlob }) =>
            compTypesLower.some((t) => t.includes("mobile")) ||
            /mobile.*auth|biometric|masvs/i.test(textBlob),
    },

    // --- OWASP SCVS (Software Supply Chain) ---
    {
        frameworkSlug: "scvs",
        requirementId: "SCVS-1.4",
        title: "SBOM Generation",
        reason: "Applications, containers, and AI components require current SBOMs.",
        matches: ({ compTypesLower, methodologyUpper }) =>
            compTypesLower.some((t) =>
                ["container", "serverless", "microservice", "api", "training", "model registry", "mcp"].some((k) => t.includes(k))
            ) || ["MITRE_ATLAS", "MITRE_ATTACK", "VAST", "AI_COMBINED"].includes(methodologyUpper),
    },
    {
        frameworkSlug: "scvs",
        requirementId: "SCVS-2.1",
        title: "SBOM Format",
        reason: "Machine-readable SPDX / CycloneDX SBOM format verified for build & model dependencies.",
        matches: ({ compTypesLower, textBlob }) =>
            compTypesLower.some((t) => t.includes("training") || t.includes("model registry") || t.includes("container")) ||
            /sbom|supply chain|ai-bom|dependency|llm03/i.test(textBlob),
    },
    {
        frameworkSlug: "scvs",
        requirementId: "SCVS-3.4",
        title: "Build Integrity",
        reason: "CI/CD and fine-tuning pipelines must prevent unauthorized tampering outside build jobs.",
        matches: ({ compTypesLower, textBlob }) =>
            compTypesLower.some((t) => t.includes("training") || t.includes("container") || t.includes("serverless")) ||
            /pipeline|build|ci\/cd|poison|tamper|aml\.t0018|aml\.t0020/i.test(textBlob),
    },
    {
        frameworkSlug: "scvs",
        requirementId: "SCVS-4.12",
        title: "Code Signing",
        reason: "Artifacts, MCP server manifests, and model weights require cryptographic signing before release.",
        matches: ({ compTypesLower, textBlob }) =>
            compTypesLower.some((t) => t.includes("model registry") || t.includes("mcp") || t.includes("container")) ||
            /sign|cosign|pickle|safetensors|firmware|asi04|supply chain/i.test(textBlob),
    },
    {
        frameworkSlug: "scvs",
        requirementId: "SCVS-4.13",
        title: "Remote Integrity Verification",
        reason: "External packages, base weights, and third-party dependencies require hash/signature checks on retrieval.",
        matches: ({ compTypesLower, textBlob }) =>
            compTypesLower.some((t) => t.includes("external") || t.includes("saas") || t.includes("mcp")) ||
            /external|package|vendor|third-party|registry/i.test(textBlob),
    },

    // --- OpenSSF Security Hygiene (OSPS) ---
    {
        frameworkSlug: "openssf",
        requirementId: "OSPS-SEC-03",
        title: "No Leaked Secrets",
        reason: "Architecture relies on API/IdP/LLM secrets that must never leak in repositories or build logs.",
        matches: ({ compTypesLower, textBlob }) =>
            compTypesLower.some((t) => t.includes("api") || t.includes("llm") || t.includes("identity") || t.includes("key")) ||
            /secret|key|credential|token|llm02|llm07|t1552/i.test(textBlob),
    },
    {
        frameworkSlug: "openssf",
        requirementId: "OSPS-SEC-05",
        title: "Secure Delivery",
        reason: "Software, weights, and updates must be distributed exclusively over verified TLS channels.",
        matches: ({ textBlob, compTypesLower }) =>
            compTypesLower.some((t) => t.includes("api gateway") || t.includes("model registry") || t.includes("cdn")) ||
            /tls|https|unencrypted|delivery|http/i.test(textBlob),
    },
    {
        frameworkSlug: "openssf",
        requirementId: "OSPS-ANA-01",
        title: "Static Code Analysis",
        reason: "API, microservice, agent, and mobile components require SAST/linter gates in CI.",
        matches: ({ compTypesLower, methodologyUpper }) =>
            compTypesLower.some((t) =>
                ["api", "microservice", "container", "serverless", "web client", "mobile client", "mcp"].some((k) => t.includes(k))
            ) || ["STRIDE", "STRIDE_DREAD", "VAST", "MITRE_ATTACK", "OWASP_AGENTIC"].includes(methodologyUpper),
    },
    {
        frameworkSlug: "openssf",
        requirementId: "OSPS-REP-04",
        title: "Vulnerability Reporting",
        reason: "Public or critical services require documented vulnerability disclosure & triage SLAs.",
        matches: ({ compTypesLower }) =>
            compTypesLower.some((t) => t.includes("web") || t.includes("api gateway") || t.includes("saas") || t.includes("llm")),
    },
];

export function deriveAssuranceMappingsForThreatModel(params: {
    methodology?: string | null;
    components: Array<Pick<ThreatModelComponentLike, "type" | "name" | "description">>;
    risks?: Array<{ title?: string | null; description?: string | null; category?: string | null }>;
}): AssuranceControlRecommendation[] {
    const compTypesLower = (params.components || []).map((c) => String(c.type || "").toLowerCase());
    const textBlob = [
        params.methodology || "",
        ...(params.components || []).map((c) => `${c.name} ${c.type} ${c.description || ""}`),
        ...(params.risks || []).map((r) => `${r.title || ""} ${r.description || ""} ${r.category || ""}`),
    ]
        .join(" ")
        .toLowerCase();
    const methodologyUpper = String(params.methodology || "STRIDE").toUpperCase();

    const seen = new Set<string>();
    const results: AssuranceControlRecommendation[] = [];

    for (const rule of ASSURANCE_MAPPING_RULES) {
        if (!rule.matches({ compTypesLower, textBlob, methodologyUpper })) continue;
        const key = `${rule.frameworkSlug}:${rule.requirementId}`;
        if (seen.has(key)) continue;
        seen.add(key);
        results.push({
            frameworkSlug: rule.frameworkSlug,
            frameworkName: ASSURANCE_FRAMEWORK_NAMES[rule.frameworkSlug],
            requirementId: rule.requirementId,
            title: rule.title,
            reason: rule.reason,
        });
    }

    return results;
}

export function normalizeAssuranceSlug(frameworkId?: string | null): AssuranceSlug | null {
    const clean = String(frameworkId || "").trim().toLowerCase().replace(/[^a-z0-9]/g, "");
    if (clean === "scvs") return "scvs";
    if (clean === "openssf" || clean === "osps") return "openssf";
    if (clean === "masvs") return "masvs";
    return null;
}

export function matchesAssuranceThreatScope(
    slug: AssuranceSlug,
    item: { title?: string | null; description?: string | null; category?: string | null; componentType?: string | null; owaspCategory?: string | null }
): boolean {
    const text = `${item.title || ""} ${item.description || ""} ${item.category || ""} ${item.componentType || ""} ${item.owaspCategory || ""}`.toLowerCase();
    if (slug === "masvs") {
        return /\b(mobile|ios|android|masvs|pinning|keychain|keystore|biometric|app store)\b/i.test(text);
    }
    if (slug === "scvs") {
        return /\b(supply chain|sbom|scvs|registry|model registry|training pipeline|container|build|artifact|package|pickle|safetensors|cosign|mcp|dependency|llm03|aml\.t0018|asi04|t1611)\b/i.test(text);
    }
    // openssf
    return /\b(openssf|osps|secret|leaked|sast|static analysis|container|pipeline|registry|tls|delivery|vulnerability|t1552|t1190|llm02|llm03|supply chain)\b/i.test(text);
}

export function computeAssurancePostureFromControls(
    controlRows: Array<{ id: number; code?: string | null; framework?: string | null; status?: string | null }>
): Record<AssuranceSlug, { total: number; implemented: number; inProgress: number; pct: number }> {
    const out: Record<AssuranceSlug, { total: number; implemented: number; inProgress: number; pct: number }> = {
        scvs: { total: 0, implemented: 0, inProgress: 0, pct: 0 },
        openssf: { total: 0, implemented: 0, inProgress: 0, pct: 0 },
        masvs: { total: 0, implemented: 0, inProgress: 0, pct: 0 },
    };

    for (const c of controlRows || []) {
        const fw = String(c.framework || "").toLowerCase();
        const code = String(c.code || "").toUpperCase();
        let slug: AssuranceSlug | null = null;
        if (fw.includes("scvs") || code.startsWith("SCVS-")) slug = "scvs";
        else if (fw.includes("openssf") || code.startsWith("OSPS-")) slug = "openssf";
        else if (fw.includes("masvs") || code.startsWith("MASVS-")) slug = "masvs";
        if (!slug) continue;

        out[slug].total++;
        const st = String(c.status || "").toLowerCase();
        if (st === "implemented" || st === "verified") out[slug].implemented++;
        else if (st === "in_progress") out[slug].inProgress++;
    }

    for (const slug of ["scvs", "openssf", "masvs"] as const) {
        out[slug].pct = out[slug].total > 0 ? Math.round((out[slug].implemented / out[slug].total) * 100) : 0;
    }

    return out;
}
