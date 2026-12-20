import type { ThreatModelComponentLike } from "./threatDragonSync";

export type AssuranceSlug = "scvs" | "openssf" | "masvs" | "asvs5";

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
    asvs5: "OWASP ASVS 5.0.0 (Application Security Verification Standard)",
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

    // --- OWASP ASVS 5.0.0 (V1-V17 Application Security Verification Standard) ---
    {
        frameworkSlug: "asvs5",
        requirementId: "ASVS5-V1.2",
        title: "Parameterized Queries & Command Isolation",
        reason: "SQL/NoSQL/command injection and prompt-to-tool tampering risks require strict parameterization (ASVS 5.0.0 V1).",
        matches: ({ compTypesLower, textBlob }) =>
            compTypesLower.some((t) => t.includes("database") || t.includes("api") || t.includes("microservice")) &&
            /sql|inject|tamper|sanitiz|xss|command|query|llm05/i.test(textBlob),
    },
    {
        frameworkSlug: "asvs5",
        requirementId: "ASVS5-V2.1",
        title: "Server-Side Schema Input Validation",
        reason: "Untrusted external inputs and AI outputs require strict server-side allow-list validation (ASVS 5.0.0 V2).",
        matches: ({ compTypesLower, textBlob }) =>
            compTypesLower.some((t) => t.includes("api") || t.includes("web") || t.includes("gateway")) ||
            /input|validation|schema|deserializ|business logic|llm01|llm05/i.test(textBlob),
    },
    {
        frameworkSlug: "asvs5",
        requirementId: "ASVS5-V4.1",
        title: "API Schema, Content-Type & Rate Limiting",
        reason: "API/gateway exposure and token/DoS exhaustion require strict rate limiting and schema enforcement (ASVS 5.0.0 V4).",
        matches: ({ compTypesLower, textBlob }) =>
            compTypesLower.some((t) => t.includes("api") || t.includes("gateway") || t.includes("microservice")) ||
            /dos|denial of service|rate limit|flood|llm10|ssrf|webhook/i.test(textBlob),
    },
    {
        frameworkSlug: "asvs5",
        requirementId: "ASVS5-V5.1",
        title: "File Upload Type, Size & Path Traversal Defense",
        reason: "Object storage and document ingestion flows require upload validation and path-traversal protection (ASVS 5.0.0 V5).",
        matches: ({ compTypesLower, textBlob }) =>
            compTypesLower.some((t) => t.includes("storage") || t.includes("s3") || t.includes("rag")) ||
            /upload|file|s3|bucket|path traversal|document|ocr/i.test(textBlob),
    },
    {
        frameworkSlug: "asvs5",
        requirementId: "ASVS5-V6.2",
        title: "MFA & Brute-Force Protection",
        reason: "Identity providers and spoofing threats require MFA and brute-force throttling (ASVS 5.0.0 V6).",
        matches: ({ compTypesLower, textBlob }) =>
            compTypesLower.some((t) => t.includes("identity") || t.includes("auth")) ||
            /spoof|credential|password|mfa|brute|login|account takeover/i.test(textBlob),
    },
    {
        frameworkSlug: "asvs5",
        requirementId: "ASVS5-V8.1",
        title: "Deny-by-Default Function & Object Access Control",
        reason: "Elevation of Privilege, IDOR/BOLA, Trike CRUD gaps, and excessive agent agency require server-side RBAC (ASVS 5.0.0 V8).",
        matches: ({ textBlob, methodologyUpper }) =>
            /elevation|privilege|idor|bola|access control|authorization|rbac|trike|confused deputy|asi02|llm06/i.test(textBlob) ||
            methodologyUpper === "TRIKE",
    },
    {
        frameworkSlug: "asvs5",
        requirementId: "ASVS5-V9.1",
        title: "Strict JWT Signature & Algorithm Pinning",
        reason: "API gateways and token-authenticated flows require strict JWT signature/claim verification (ASVS 5.0.0 V9).",
        matches: ({ textBlob }) => /\b(jwt|token|bearer|oidc|oauth|session|replay)\b/i.test(textBlob),
    },
    {
        frameworkSlug: "asvs5",
        requirementId: "ASVS5-V10.1",
        title: "OAuth/OIDC PKCE, State & Exact Redirect URI",
        reason: "Federated SSO / OIDC identity flows require PKCE, state/nonce, and strict redirect allowlisting (ASVS 5.0.0 V10).",
        matches: ({ compTypesLower, textBlob }) =>
            compTypesLower.some((t) => t.includes("identity")) || /\b(oauth|oidc|okta|sso|saml|pkce)\b/i.test(textBlob),
    },
    {
        frameworkSlug: "asvs5",
        requirementId: "ASVS5-V11.2",
        title: "Key Management, Rotation & Secret Isolation",
        reason: "KMS/HSM/vault components and secret leakage risks require managed key rotation (ASVS 5.0.0 V11).",
        matches: ({ compTypesLower, textBlob }) =>
            compTypesLower.some((t) => t.includes("key") || t.includes("kms") || t.includes("hsm")) ||
            /kms|key management|secret|encrypt|crypto|aes/i.test(textBlob),
    },
    {
        frameworkSlug: "asvs5",
        requirementId: "ASVS5-V12.2",
        title: "Encrypted Internal Service & Database Transport (mTLS)",
        reason: "Unencrypted internal flows or trust-boundary crossings require TLS 1.2+/1.3 or mTLS (ASVS 5.0.0 V12).",
        matches: ({ textBlob }) => /unencrypted|http|tls|mtls|transit|boundary crossing|mitm/i.test(textBlob),
    },
    {
        frameworkSlug: "asvs5",
        requirementId: "ASVS5-V14.1",
        title: "Sensitive Data Minimization & Encryption at Rest",
        reason: "Information disclosure, PII leakage, and database/vector storage threats require data protection controls (ASVS 5.0.0 V14).",
        matches: ({ compTypesLower, textBlob }) =>
            compTypesLower.some((t) => t.includes("database") || t.includes("vector") || t.includes("storage")) ||
            /disclosure|pii|gdpr|privacy|linddun|leak|exfiltrat|llm02/i.test(textBlob),
    },
    {
        frameworkSlug: "asvs5",
        requirementId: "ASVS5-V15.1",
        title: "Threat Modeling & Security Architecture Review",
        reason: "Formal threat modeling directly satisfies ASVS 5.0.0 V15.1 architecture verification.",
        matches: () => true,
    },
    {
        frameworkSlug: "asvs5",
        requirementId: "ASVS5-V16.1",
        title: "Comprehensive Security Audit Logging & Log Injection Defense",
        reason: "Repudiation and unmonitored autonomous actions require tamper-evident audit logging (ASVS 5.0.0 V16).",
        matches: ({ textBlob }) => /repudiation|audit|log|monitor|trace|siem|non-repudiation/i.test(textBlob),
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
    if (clean.includes("asvs")) return "asvs5";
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
    if (slug === "asvs5") {
        return /\b(asvs|spoof|tamper|repudiation|disclosure|dos|elevation|privilege|sql|xss|csrf|ssrf|idor|bola|jwt|oauth|oidc|tls|mtls|unencrypted|api|auth|session|upload|crypto|kms|log|audit|input|validation|llm|agent|stride|pasta|trike)\b/i.test(text);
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
        asvs5: { total: 0, implemented: 0, inProgress: 0, pct: 0 },
    };

    for (const c of controlRows || []) {
        const fw = String(c.framework || "").toLowerCase();
        const code = String(c.code || "").toUpperCase();
        let slug: AssuranceSlug | null = null;
        if (fw.includes("scvs") || code.startsWith("SCVS-")) slug = "scvs";
        else if (fw.includes("openssf") || code.startsWith("OSPS-")) slug = "openssf";
        else if (fw.includes("masvs") || code.startsWith("MASVS-")) slug = "masvs";
        else if (fw.includes("asvs") || code.startsWith("ASVS5-") || code.startsWith("ASVS-")) slug = "asvs5";
        if (!slug) continue;

        out[slug].total++;
        const st = String(c.status || "").toLowerCase();
        if (st === "implemented" || st === "verified") out[slug].implemented++;
        else if (st === "in_progress") out[slug].inProgress++;
    }

    for (const slug of ["scvs", "openssf", "masvs", "asvs5"] as const) {
        out[slug].pct = out[slug].total > 0 ? Math.round((out[slug].implemented / out[slug].total) * 100) : 0;
    }

    return out;
}
