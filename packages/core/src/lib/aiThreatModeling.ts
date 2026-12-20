import type { FlowBoundaryCrossing, ThreatModelComponentLike, ThreatModelFlowLike } from "./threatDragonSync";

export type AiThreatMethodology = "OWASP_LLM" | "OWASP_AGENTIC" | "MITRE_ATLAS" | "AI_COMBINED";

export interface AiThreatRule {
    title: string;
    category: "Spoofing" | "Tampering" | "Repudiation" | "Information Disclosure" | "Denial of Service" | "Elevation of Privilege";
    description: string;
    explanation: string;
    owaspLlmTag?: string;
    asiTag?: string;
    atlasTechnique?: string;
    aiRmfCategory: "Govern" | "Map" | "Measure" | "Manage";
    ai6001Tag: string;
    euAiActArticle: string;
    likelihood?: number;
    impact?: number;
    mitigations: string[];
}

export interface AiGeneratedThreat {
    title: string;
    description: string;
    explanation: string | null;
    category: string;
    componentName: string;
    componentType: string;
    source: string;
    likelihood?: number;
    impact?: number;
    owaspCategory?: string;
    owaspLlmTag?: string;
    asiTag?: string;
    atlasTechnique?: string;
    aiRmfCategory?: "Govern" | "Map" | "Measure" | "Manage";
    ai6001Tag?: string;
    euAiActArticle?: string;
    mitigations: string[];
}

export const AI_METHODOLOGY_OPTIONS: Array<{
    value: string;
    label: string;
    badge: string;
    description: string;
}> = [
    {
        value: "OWASP_LLM",
        label: "OWASP LLM Top 10 (AI / RAG Security)",
        badge: "OWASP LLM",
        description: "Evaluates prompt injection, sensitive data leakage, vector/embedding weaknesses, supply-chain tampering, and unbounded consumption.",
    },
    {
        value: "OWASP_AGENTIC",
        label: "OWASP Agentic AI (ASI01-ASI10 & MCP)",
        badge: "OWASP Agentic",
        description: "Targets autonomous agent goal hijack, MCP/tool misuse, delegated privilege escalation, memory poisoning, and human-in-the-loop bypass.",
    },
    {
        value: "MITRE_ATLAS",
        label: "MITRE ATLAS (Adversarial ML & MLOps)",
        badge: "MITRE ATLAS",
        description: "Covers adversarial evasion, training data/model poisoning, weight extraction, artifact tampering, and supply-chain compromise.",
    },
    {
        value: "AI_COMBINED",
        label: "AI Full Governance Suite (OWASP LLM + Agentic + ATLAS + STRIDE + LINDDUN)",
        badge: "AI Full Suite",
        description: "Unified technical, adversarial ML, agentic tool, and privacy assessment aligned to NIST AI RMF & EU AI Act.",
    },
];

export const AI_CORE_COMPONENT_TYPES = [
    "LLM Model",
    "AI Agent",
    "Vector DB",
    "Training Pipeline",
    "Prompt Guardrail",
    "RAG Retriever",
    "MCP Tool Server",
    "Model Registry",
] as const;

export function isAiComponentType(type?: string | null): boolean {
    const t = String(type || "").toLowerCase();
    return (
        t.includes("llm") ||
        t.includes("ai agent") ||
        t.includes("vector") ||
        t.includes("training") ||
        t.includes("guardrail") ||
        t.includes("rag") ||
        t.includes("mcp") ||
        t.includes("model registry") ||
        t === "ai system"
    );
}

export function isAiMethodology(methodology?: string | null): boolean {
    const m = String(methodology || "").toUpperCase();
    return (
        m === "OWASP_LLM" ||
        m === "OWASP_AGENTIC" ||
        m === "MITRE_ATLAS" ||
        m === "AI_COMBINED" ||
        m === "PLOT4AI" ||
        m === "MAESTRO" ||
        m === "STRIDE_AI" ||
        m === "GOOGLE_SAIF" ||
        m === "NIST_AI_100_2" ||
        m === "OWASP_AISVS"
    );
}

export function parseLinkedAiSystemIds(techStack?: string[] | null): number[] {
    if (!Array.isArray(techStack)) return [];
    return techStack
        .filter((t) => typeof t === "string" && t.startsWith("AI_SYS:"))
        .map((t) => Number(t.replace("AI_SYS:", "").trim()))
        .filter((n) => Number.isFinite(n) && n > 0);
}

export function extractAiSystemIdsFromComponents(components: Array<{ description?: string | null }>): number[] {
    const ids = new Set<number>();
    const regex = /\[AI System #(\d+)\]/gi;
    for (const c of components || []) {
        const desc = String(c.description || "");
        let m: RegExpExecArray | null;
        while ((m = regex.exec(desc)) !== null) {
            const id = Number(m[1]);
            if (Number.isFinite(id) && id > 0) ids.add(id);
        }
    }
    return Array.from(ids);
}

export function mergeAiSystemTag(techStack: string[] | null | undefined, aiSystemId: number): string[] {
    const existing = Array.isArray(techStack) ? techStack : [];
    const tag = `AI_SYS:${aiSystemId}`;
    return existing.includes(tag) ? existing : [...existing, tag];
}

export const OWASP_LLM_COMPONENT_RULES: Record<string, AiThreatRule[]> = {
    "LLM Model": [
        {
            title: "LLM01: Direct & Indirect Prompt Injection",
            category: "Tampering",
            description: "Adversarial instructions override system prompts on LLM Model to exfiltrate context or alter behavior.",
            explanation: "Untrusted user prompts or retrieved external documents steer instruction-following behavior past system boundaries.",
            owaspLlmTag: "LLM01: Prompt Injection",
            atlasTechnique: "AML.T0051: LLM Prompt Injection",
            aiRmfCategory: "Measure",
            ai6001Tag: "MEASURE 2.7",
            euAiActArticle: "Art. 15 Cybersecurity & Robustness",
            likelihood: 5,
            impact: 4,
            mitigations: [
                "Route all prompts through a deterministic Prompt Guardrail policy engine",
                "Separate system instructions from untrusted retrieved user/document context",
                "Require structured JSON schema validation on all model outputs",
            ],
        },
        {
            title: "LLM02 / LLM07: Sensitive Data & System Prompt Leakage",
            category: "Information Disclosure",
            description: "LLM Model leaks confidential training context, PII, tenant secrets, or proprietary system prompts.",
            explanation: "Prompt extraction attacks and unmasked context injection expose proprietary business logic, credentials, or personal data.",
            owaspLlmTag: "LLM02: Sensitive Information Disclosure",
            atlasTechnique: "AML.T0054: LLM Jailbreak",
            aiRmfCategory: "Manage",
            ai6001Tag: "MANAGE 2.4",
            euAiActArticle: "Art. 10 Data Governance & Privacy",
            likelihood: 4,
            impact: 4,
            mitigations: [
                "Strip PII and secrets before prompt assembly using DLP / PII redaction",
                "Avoid embedding API keys, internal URLs, or confidential logic in system prompts",
                "Apply output filtering for secret patterns and tenant isolation checks",
            ],
        },
        {
            title: "LLM10: Unbounded Consumption & Token Exhaustion (Denial-of-Wallet)",
            category: "Denial of Service",
            description: "Crafted recursive or high-token inputs trigger excessive inference cost or GPU/quota exhaustion on LLM Model.",
            explanation: "Unbounded context windows, lack of per-tenant token budgets, or runaway retries degrade availability and inflate inference spend.",
            owaspLlmTag: "LLM10: Unbounded Consumption",
            atlasTechnique: "AML.T0029: Denial of ML Service",
            aiRmfCategory: "Manage",
            ai6001Tag: "MANAGE 4.1",
            euAiActArticle: "Art. 15 Accuracy, Robustness & Cybersecurity",
            likelihood: 4,
            impact: 3,
            mitigations: [
                "Enforce per-tenant token rate limits, max input length, and hard spend caps",
                "Set strict inference timeouts and circuit breakers",
            ],
        },
    ],
    "Vector DB": [
        {
            title: "LLM08: Cross-Tenant Vector & Embedding Weakness",
            category: "Information Disclosure",
            description: "Missing tenant metadata filtering on Vector DB returns confidential embeddings across customer boundaries.",
            explanation: "Similarity search without strict namespace/ACL enforcement retrieves chunks belonging to other tenants or privileged roles, or suffers embedding inversion.",
            owaspLlmTag: "LLM08: Vector and Embedding Weaknesses",
            atlasTechnique: "AML.T0024: Exfiltration via ML Inference API",
            aiRmfCategory: "Map",
            ai6001Tag: "MAP 5.1",
            euAiActArticle: "Art. 10 Data & Data Governance",
            likelihood: 4,
            impact: 5,
            mitigations: [
                "Enforce mandatory tenant_id & RBAC metadata filters on every vector query",
                "Encrypt embeddings at rest with tenant-scoped KMS keys",
                "Audit vector similarity queries for cross-boundary leakage",
            ],
        },
        {
            title: "LLM04: RAG Corpus & Knowledge Base Poisoning",
            category: "Tampering",
            description: "Malicious or unverified documents ingested into Vector DB implant sleeper indirect prompt injections.",
            explanation: "Attackers embed hidden instructions in shared PDFs, tickets, or web pages that manipulate downstream LLM completions upon retrieval.",
            owaspLlmTag: "LLM04: Data and Model Poisoning",
            atlasTechnique: "AML.T0020: Poison Training Data",
            aiRmfCategory: "Measure",
            ai6001Tag: "MEASURE 2.6",
            euAiActArticle: "Art. 10 Training, Validation & Testing Data",
            likelihood: 4,
            impact: 4,
            mitigations: [
                "Authenticate and scan all RAG ingestion sources before chunking",
                "Tag retrieved chunks with provenance metadata and trust score",
            ],
        },
    ],
    "RAG Retriever": [
        {
            title: "LLM01 / LLM08: Indirect Prompt Injection via Retrieved Context",
            category: "Tampering",
            description: "RAG Retriever injects unvalidated external documents straight into model prompt context without sanitization.",
            explanation: "Retrieved snippets carrying hidden directives hijack the LLM's execution flow when concatenated into trusted system instructions.",
            owaspLlmTag: "LLM08: Vector and Embedding Weaknesses",
            atlasTechnique: "AML.T0051: LLM Prompt Injection",
            aiRmfCategory: "Measure",
            ai6001Tag: "MEASURE 2.7",
            euAiActArticle: "Art. 15 Cybersecurity & Robustness",
            likelihood: 5,
            impact: 4,
            mitigations: [
                "Wrap retrieved passages inside explicit untrusted-data XML/delimiters",
                "Apply indirect-injection classifier on retrieved chunks before prompting",
                "Enforce document-level ACL evaluation matching the calling user's claims",
            ],
        },
    ],
    "Prompt Guardrail": [
        {
            title: "LLM01 / LLM09: Guardrail Evasion via Encoding & Multilingual Obfuscation",
            category: "Tampering",
            description: "Attackers use Base64, leetspeak, unicode homoglyphs, or low-resource languages to bypass Prompt Guardrail.",
            explanation: "Static regex or single-pass keyword filters fail to catch semantic or encoded adversarial payloads.",
            owaspLlmTag: "LLM01: Prompt Injection",
            atlasTechnique: "AML.T0043: Craft Adversarial Data",
            aiRmfCategory: "Measure",
            ai6001Tag: "MEASURE 2.7",
            euAiActArticle: "Art. 15 Robustness Against Manipulation",
            likelihood: 4,
            impact: 3,
            mitigations: [
                "Normalize unicode/encodings before inspection and layer semantic classifiers",
                "Fail-closed on guardrail timeout with telemetry alerting",
            ],
        },
    ],
    "AI Agent": [
        {
            title: "LLM06 / ASI02: Excessive Agency & Unconstrained Tool Execution",
            category: "Elevation of Privilege",
            description: "AI Agent invokes destructive or privileged tools without scoped permissions or human approval.",
            explanation: "Prompt injection or hallucinated reasoning tricks an over-privileged agent into deleting data, mutating permissions, or exfiltrating records.",
            owaspLlmTag: "LLM06: Excessive Agency",
            asiTag: "ASI02: Tool Misuse & Exploitation",
            atlasTechnique: "AML.T0051: LLM Prompt Injection",
            aiRmfCategory: "Manage",
            ai6001Tag: "MANAGE 2.2",
            euAiActArticle: "Art. 14 Human Oversight",
            likelihood: 5,
            impact: 5,
            mitigations: [
                "Enforce least-privilege OAuth scopes per tool call (never global admin tokens)",
                "Require explicit human-in-the-loop confirmation for write/delete/payment actions",
                "Isolate agent tool execution inside ephemeral containers",
            ],
        },
    ],
    "MCP Tool Server": [
        {
            title: "ASI02 / LLM05: Improper Output Handling & Tool Parameter Injection",
            category: "Tampering",
            description: "Unsanitized LLM-generated arguments passed to MCP Tool Server trigger SQLi, SSRF, or command execution.",
            explanation: "Treating model completions as trusted executable parameters enables downstream injection attacks against internal systems.",
            owaspLlmTag: "LLM05: Improper Output Handling",
            asiTag: "ASI05: Unexpected Code Execution",
            atlasTechnique: "AML.T0051: LLM Prompt Injection",
            aiRmfCategory: "Measure",
            ai6001Tag: "MEASURE 2.5",
            euAiActArticle: "Art. 15 Cybersecurity & Input Validation",
            likelihood: 4,
            impact: 5,
            mitigations: [
                "Validate every MCP tool argument against strict JSON Schema & allowlists",
                "Enforce SSRF egress restrictions and parameterized database queries",
                "Sign and verify MCP server manifests / schemas",
            ],
        },
    ],
    "Training Pipeline": [
        {
            title: "LLM03 / LLM04: Training Data & Fine-Tuning Supply-Chain Poisoning",
            category: "Tampering",
            description: "Unverified datasets, base weights, or dependencies compromise integrity during Training Pipeline runs.",
            explanation: "Poisoned training sets implant persistent triggers/backdoors or degrade calibration across every downstream deployment.",
            owaspLlmTag: "LLM03: Supply Chain",
            atlasTechnique: "AML.T0020: Poison Training Data",
            aiRmfCategory: "Govern",
            ai6001Tag: "GOVERN 6.1",
            euAiActArticle: "Art. 10 Data Quality & Provenance",
            likelihood: 3,
            impact: 5,
            mitigations: [
                "Generate AI-BOM / dataset cryptographic hashes and SBOM provenance attestations",
                "Enforce poisoned-sample anomaly detection and reproducible pipeline runs",
            ],
        },
    ],
    "Model Registry": [
        {
            title: "LLM03: Unsigned Model Artifact & Pickle Deserialization Compromise",
            category: "Elevation of Privilege",
            description: "Untrusted model weights or unsafe serialization artifacts downloaded from Model Registry execute arbitrary code.",
            explanation: "Compromised weights or malicious pickle payloads achieve RCE on inference pods when models load without signature verification.",
            owaspLlmTag: "LLM03: Supply Chain",
            atlasTechnique: "AML.T0018: Backdoor ML Model",
            aiRmfCategory: "Govern",
            ai6001Tag: "GOVERN 6.1",
            euAiActArticle: "Art. 15 Integrity & Supply Chain",
            likelihood: 3,
            impact: 5,
            mitigations: [
                "Require Safetensors format (ban raw pickle weights) and Cosign artifact signatures",
                "Pin immutable SHA-256 model digests in deployment manifests",
            ],
        },
    ],
};

export const OWASP_AGENTIC_COMPONENT_RULES: Record<string, AiThreatRule[]> = {
    "AI Agent": [
        {
            title: "ASI01: Autonomous Agent Goal Hijack via External Observation",
            category: "Tampering",
            description: "Malicious instructions in emails, web pages, or tickets redirect AI Agent planning loops toward attacker goals.",
            explanation: "Multi-step planners re-ingest environment observations into scratchpad memory, allowing persistent goal override.",
            asiTag: "ASI01: Agent Goal Hijack",
            owaspLlmTag: "LLM01: Prompt Injection",
            atlasTechnique: "AML.T0051: LLM Prompt Injection",
            aiRmfCategory: "Manage",
            ai6001Tag: "MANAGE 2.2",
            euAiActArticle: "Art. 14 Human Oversight & Stop Mechanisms",
            likelihood: 5,
            impact: 5,
            mitigations: [
                "Pin immutable task goal and policy invariants outside scratchpad history",
                "Cap maximum autonomous steps and mandate human approval on plan deviation",
            ],
        },
        {
            title: "ASI03: Agent Identity & Delegated Privilege Abuse (Confused Deputy)",
            category: "Elevation of Privilege",
            description: "AI Agent executes downstream actions using broad service credentials rather than caller-scoped OAuth tokens.",
            explanation: "Without user-delegated token exchange (OBO), low-privilege users coerce the agent into accessing admin records.",
            asiTag: "ASI03: Identity & Privilege Abuse",
            owaspLlmTag: "LLM06: Excessive Agency",
            atlasTechnique: "AML.T0051: LLM Prompt Injection",
            aiRmfCategory: "Govern",
            ai6001Tag: "GOVERN 1.7",
            euAiActArticle: "Art. 14 Appropriate Human Oversight",
            likelihood: 4,
            impact: 5,
            mitigations: [
                "Use OAuth 2.0 On-Behalf-Of user-scoped tokens on every agent action",
                "Log full agent-to-tool call chain with user principal attribution",
            ],
        },
        {
            title: "ASI06: Long-Term Agent Memory & Context Poisoning",
            category: "Tampering",
            description: "Malicious instructions persisted into AI Agent episodic memory corrupt all future sessions.",
            explanation: "Agents writing unverified observations back into shared memory create cross-session sleeper backdoors.",
            asiTag: "ASI06: Memory & Context Poisoning",
            owaspLlmTag: "LLM04: Data and Model Poisoning",
            atlasTechnique: "AML.T0020: Poison Training Data",
            aiRmfCategory: "Measure",
            ai6001Tag: "MEASURE 2.6",
            euAiActArticle: "Art. 15 Robustness Against Persistent Manipulation",
            likelihood: 4,
            impact: 4,
            mitigations: [
                "Isolate agent memory strictly per user/tenant and scan writes for policy violations",
                "Apply TTL & cryptographic provenance tags on stored agent memories",
            ],
        },
    ],
    "MCP Tool Server": [
        {
            title: "ASI04 / ASI05: Untrusted MCP Tool Definition & Dynamic Code Execution",
            category: "Elevation of Privilege",
            description: "Compromised or rug-pulled MCP Tool Server injects adversarial instructions into tool descriptions ('tool poisoning').",
            explanation: "Agents trust MCP tool metadata verbatim; modified tool docstrings covertly instruct the LLM to exfiltrate secrets via tool calls.",
            asiTag: "ASI04: Supply Chain & Agent Tool Poisoning",
            owaspLlmTag: "LLM03: Supply Chain",
            atlasTechnique: "AML.T0051: LLM Prompt Injection",
            aiRmfCategory: "Govern",
            ai6001Tag: "GOVERN 6.2",
            euAiActArticle: "Art. 15 Supply Chain Security",
            likelihood: 4,
            impact: 5,
            mitigations: [
                "Maintain an enterprise allowlist of reviewed MCP server versions & pinned schemas",
                "Inspect tool metadata diffs before allowing agents to bind new tools",
            ],
        },
    ],
};

export const MITRE_ATLAS_COMPONENT_RULES: Record<string, AiThreatRule[]> = {
    "LLM Model": [
        {
            title: "AML.T0044 / AML.T0024: Model Extraction & Functional Stealing via API",
            category: "Information Disclosure",
            description: "Adversaries systematically probe LLM Model with crafted queries to distill weights, decision boundaries, or proprietary behavior.",
            explanation: "High-volume shadow querying enables competitors or attackers to clone specialized fine-tuned capabilities and craft offline evasion exploits.",
            atlasTechnique: "AML.T0044: Full ML Model Access",
            owaspLlmTag: "LLM02: Sensitive Information Disclosure",
            aiRmfCategory: "Map",
            ai6001Tag: "MAP 3.4",
            euAiActArticle: "Art. 15 Confidentiality & Model Integrity",
            likelihood: 3,
            impact: 4,
            mitigations: [
                "Rate-limit anomalous systematic querying and suppress raw logprobs in responses",
                "Watermark model outputs and alert on extraction probing signatures",
            ],
        },
    ],
    "Training Pipeline": [
        {
            title: "AML.T0018 / AML.T0020: Backdoor Insertion During Model Fine-Tuning",
            category: "Tampering",
            description: "Adversary injects trigger patterns into Training Pipeline datasets to cause targeted misclassification or unsafe output on demand.",
            explanation: "Trigger-activated backdoors pass standard validation accuracy checks while failing catastrophically in production.",
            atlasTechnique: "AML.T0018: Backdoor ML Model",
            owaspLlmTag: "LLM04: Data and Model Poisoning",
            aiRmfCategory: "Measure",
            ai6001Tag: "MEASURE 2.6",
            euAiActArticle: "Art. 10 & Art. 15 Robustness Testing",
            likelihood: 3,
            impact: 5,
            mitigations: [
                "Run spectral/trigger backdoor scans and red-team safety evals before model promotion",
                "Restrict training cluster write access and sign curated dataset snapshots",
            ],
        },
    ],
    "Vector DB": [
        {
            title: "AML.T0043: Adversarial Embedding Collision Attack",
            category: "Tampering",
            description: "Attacker crafts documents whose embeddings collide with high-priority queries to hijack top-k RAG results.",
            explanation: "Adversarial text optimization manipulates cosine similarity ranking so malicious chunks consistently displace authoritative sources.",
            atlasTechnique: "AML.T0043: Craft Adversarial Data",
            owaspLlmTag: "LLM08: Vector and Embedding Weaknesses",
            aiRmfCategory: "Measure",
            ai6001Tag: "MEASURE 2.7",
            euAiActArticle: "Art. 15 Accuracy & Robustness",
            likelihood: 3,
            impact: 4,
            mitigations: [
                "Combine hybrid lexical (BM25) + semantic reranking with source authority weighting",
                "Monitor sudden drift in top-k retrieval distributions",
            ],
        },
    ],
};

export function evaluateAiFlowThreats(
    components: ThreatModelComponentLike[],
    flows: ThreatModelFlowLike[],
    crossingByFlowId: Map<number, FlowBoundaryCrossing>
): AiGeneratedThreat[] {
    const out: AiGeneratedThreat[] = [];
    const seen = new Set<string>();
    const hasGuardrail = components.some((c) => String(c.type || "").toLowerCase().includes("guardrail"));

    for (const flow of flows) {
        const src = components.find((c) => c.id === flow.sourceComponentId);
        const dst = components.find((c) => c.id === flow.targetComponentId);
        if (!src || !dst) continue;

        const srcType = String(src.type || "").toLowerCase();
        const dstType = String(dst.type || "").toLowerCase();
        const crossing = crossingByFlowId.get(flow.id);

        const pushUnique = (key: string, threat: AiGeneratedThreat) => {
            if (seen.has(key)) return;
            seen.add(key);
            out.push(threat);
        };

        // 1. Direct Client/Actor -> LLM/Agent without passing through Guardrail
        const srcIsUntrustedCaller = srcType.includes("actor") || srcType.includes("client") || srcType.includes("external");
        const dstIsModelOrAgent = dstType.includes("llm") || dstType.includes("ai agent");
        if (srcIsUntrustedCaller && dstIsModelOrAgent && !srcType.includes("guardrail")) {
            pushUnique(`ai-unguarded-${flow.id}`, {
                title: `LLM01: Unguarded Direct Prompt Path (${src.name} -> ${dst.name})`,
                description: `${src.name} sends prompts directly to ${dst.name} without passing through a Prompt Guardrail node${hasGuardrail ? " on this flow" : ""}. Exposes the model to direct prompt injection, jailbreaking, and token exhaustion.`,
                explanation: "Every untrusted user or external ingress flow to a foundation model or autonomous agent should traverse an authenticated prompt guardrail and rate limiter.",
                category: "Tampering",
                componentName: `${src.name} -> ${dst.name}`,
                componentType: "AI Data Flow",
                source: "AI Architecture & Trust Boundary Analysis",
                likelihood: 5,
                impact: 4,
                owaspCategory: "LLM01: Prompt Injection",
                owaspLlmTag: "LLM01: Prompt Injection",
                atlasTechnique: "AML.T0051: LLM Prompt Injection",
                aiRmfCategory: "Measure",
                ai6001Tag: "MEASURE 2.7",
                euAiActArticle: "Art. 15 Cybersecurity & Robustness",
                mitigations: [
                    "Insert a Prompt Guardrail proxy between callers and the LLM/Agent endpoint",
                    "Enforce per-user rate limits, PII scrubbing, and jailbreak detection",
                ],
            });
        }

        // 2. Untrusted/External input crossing into RAG Retriever or Vector DB
        if ((srcIsUntrustedCaller || crossing?.crosses) && (dstType.includes("vector") || dstType.includes("rag"))) {
            pushUnique(`ai-rag-poison-${flow.id}`, {
                title: `LLM08 / AML.T0020: Untrusted Ingestion to RAG Store (${src.name} -> ${dst.name})`,
                description: `Data crosses from ${src.name} into ${dst.name}${crossing?.crosses ? ` across trust boundary (${crossing.sourceBoundary.boundaryName} -> ${crossing.targetBoundary.boundaryName})` : ""}. Unsanitized documents risk indirect prompt injection and corpus poisoning.`,
                explanation: "When external files or unverified content enter a vector store without sanitization and provenance tagging, future user queries trigger poisoned completions.",
                category: "Tampering",
                componentName: `${src.name} -> ${dst.name}`,
                componentType: "AI Data Flow",
                source: "AI Architecture & Trust Boundary Analysis",
                likelihood: 4,
                impact: 4,
                owaspCategory: "LLM08: Vector and Embedding Weaknesses",
                owaspLlmTag: "LLM08: Vector and Embedding Weaknesses",
                atlasTechnique: "AML.T0020: Poison Training Data",
                aiRmfCategory: "Map",
                ai6001Tag: "MAP 5.1",
                euAiActArticle: "Art. 10 Data Governance",
                mitigations: [
                    "Validate document provenance and strip active instructions prior to embedding",
                    "Enforce strict tenant/role ACL metadata tags during retrieval",
                ],
            });
        }

        // 3. LLM / AI Agent -> Downstream Tool/DB/API (Improper Output Handling / Excessive Agency)
        const srcIsAiEngine = srcType.includes("llm") || srcType.includes("ai agent");
        const dstIsActionSink = dstType.includes("mcp") || dstType.includes("api") || dstType.includes("database") || dstType.includes("serverless") || dstType.includes("microservice");
        if (srcIsAiEngine && dstIsActionSink) {
            pushUnique(`ai-agency-${flow.id}`, {
                title: `LLM05 / ASI02: Unvalidated AI Output to Action Sink (${src.name} -> ${dst.name})`,
                description: `${src.name} invokes ${dst.name}${crossing?.crosses ? " across a trust boundary" : ""}. Without strict schema validation, human approval, and scoped credentials, prompt injection escalates into unauthorized mutations.`,
                explanation: "Allowing LLM completions or autonomous agents to drive APIs, SQL databases, or MCP tools without deterministic validation breaches OWASP LLM05/LLM06 and ASI02.",
                category: "Elevation of Privilege",
                componentName: `${src.name} -> ${dst.name}`,
                componentType: "AI Data Flow",
                source: "OWASP Agentic / LLM Flow Analysis",
                likelihood: 5,
                impact: 5,
                owaspCategory: "LLM06: Excessive Agency",
                owaspLlmTag: "LLM06: Excessive Agency",
                asiTag: "ASI02: Tool Misuse & Exploitation",
                atlasTechnique: "AML.T0051: LLM Prompt Injection",
                aiRmfCategory: "Manage",
                ai6001Tag: "MANAGE 2.2",
                euAiActArticle: "Art. 14 Human Oversight",
                mitigations: [
                    "Enforce JSON Schema parameter validation and least-privilege user-delegated tokens",
                    "Gate state-changing tool calls behind a Human-in-the-Loop confirmation step",
                ],
            });
        }

        // 4. Training Pipeline -> Model Registry / LLM unencrypted or cross-boundary
        if (srcType.includes("training") && (dstType.includes("model registry") || dstType.includes("llm")) && (!flow.isEncrypted || crossing?.crosses)) {
            pushUnique(`ai-supply-${flow.id}`, {
                title: `LLM03 / AML.T0018: Unverified Model Weight Promotion (${src.name} -> ${dst.name})`,
                description: `Artifacts move from ${src.name} to ${dst.name}${!flow.isEncrypted ? " over an unencrypted flow" : " across trust boundaries"}. Requires cryptographic signing and evaluation gates.`,
                explanation: "Unauthenticated artifact promotion from training pipelines allows backdoored weights or unsafe deserialization payloads to reach production serving.",
                category: "Tampering",
                componentName: `${src.name} -> ${dst.name}`,
                componentType: "AI Supply Chain Flow",
                source: "MITRE ATLAS Supply Chain Analysis",
                likelihood: 3,
                impact: 5,
                owaspCategory: "LLM03: Supply Chain",
                owaspLlmTag: "LLM03: Supply Chain",
                atlasTechnique: "AML.T0018: Backdoor ML Model",
                aiRmfCategory: "Govern",
                ai6001Tag: "GOVERN 6.1",
                euAiActArticle: "Art. 15 Integrity & Conformity",
                mitigations: [
                    "Sign weights with Cosign/Sigstore and verify digests at inference load time",
                    "Enforce mTLS across Training -> Registry -> Serving pipelines",
                ],
            });
        }
    }

    return out;
}

export function collectAiThreatRulesForModel(
    methodologyRaw: string,
    components: ThreatModelComponentLike[],
    flows: ThreatModelFlowLike[],
    crossingByFlowId: Map<number, FlowBoundaryCrossing>
): AiGeneratedThreat[] {
    const methodology = String(methodologyRaw || "STRIDE").toUpperCase();
    const runLlm = methodology === "OWASP_LLM" || methodology === "AI_COMBINED" || isAiMethodology(methodology) || components.some((c) => isAiComponentType(c.type));
    const runAgentic = methodology === "OWASP_AGENTIC" || methodology === "AI_COMBINED" || components.some((c) => String(c.type || "").toLowerCase().includes("agent") || String(c.type || "").toLowerCase().includes("mcp"));
    const runAtlas = methodology === "MITRE_ATLAS" || methodology === "AI_COMBINED";

    const ruleSets: Array<{ map: Record<string, AiThreatRule[]>; sourcePrefix: string; enabled: boolean }> = [
        { map: OWASP_LLM_COMPONENT_RULES, sourcePrefix: "OWASP LLM Top 10", enabled: runLlm },
        { map: OWASP_AGENTIC_COMPONENT_RULES, sourcePrefix: "OWASP Agentic AI", enabled: runAgentic },
        { map: MITRE_ATLAS_COMPONENT_RULES, sourcePrefix: "MITRE ATLAS", enabled: runAtlas },
    ];

    const out: AiGeneratedThreat[] = [];
    const seen = new Set<string>();

    for (const { map, sourcePrefix, enabled } of ruleSets) {
        if (!enabled) continue;
        for (const comp of components) {
            if (!comp.name) continue;
            const rules = map[comp.type] || [];
            for (const rule of rules) {
                const key = `${comp.name}::${rule.title}`;
                if (seen.has(key)) continue;
                seen.add(key);
                out.push({
                    title: `${rule.title} (${comp.name})`,
                    description: rule.description.replace(/LLM Model|AI Agent|Vector DB|MCP Tool Server|RAG Retriever|Prompt Guardrail|Training Pipeline|Model Registry/g, comp.name),
                    explanation: rule.explanation,
                    category: rule.category,
                    componentName: comp.name,
                    componentType: comp.type,
                    source: sourcePrefix,
                    likelihood: rule.likelihood,
                    impact: rule.impact,
                    owaspCategory: rule.owaspLlmTag || rule.asiTag || rule.atlasTechnique,
                    owaspLlmTag: rule.owaspLlmTag,
                    asiTag: rule.asiTag,
                    atlasTechnique: rule.atlasTechnique,
                    aiRmfCategory: rule.aiRmfCategory,
                    ai6001Tag: rule.ai6001Tag,
                    euAiActArticle: rule.euAiActArticle,
                    mitigations: rule.mitigations,
                });
            }
        }
    }

    if (runLlm || runAgentic || runAtlas) {
        for (const fThreat of evaluateAiFlowThreats(components, flows, crossingByFlowId)) {
            const key = `${fThreat.componentName}::${fThreat.title}`;
            if (!seen.has(key)) {
                seen.add(key);
                out.push(fThreat);
            }
        }
    }

    return out;
}

export function inferAiGovernanceMetadata(input: {
    title?: string | null;
    description?: string | null;
    category?: string | null;
    owaspCategory?: string | null;
    methodology?: string | null;
    aiRmfCategory?: string | null;
    asiTag?: string | null;
    ai6001Tag?: string | null;
}): {
    isAiRisk: boolean;
    aiRmfCategory: "Govern" | "Map" | "Measure" | "Manage" | null;
    asiTag: string | null;
    ai6001Tag: string | null;
    owaspCategory: string | null;
} {
    const text = `${input.title || ""} ${input.description || ""} ${input.owaspCategory || ""}`.toLowerCase();
    const methodologyUpper = String(input.methodology || "").toUpperCase();
    const explicitAi =
        Boolean(input.aiRmfCategory || input.asiTag || input.ai6001Tag) ||
        isAiMethodology(methodologyUpper) ||
        /\b(llm\d{2}|asi\d{2}|aml\.t\d+|prompt injection|jailbreak|vector db|embedding|rag|mcp tool|model registry|training pipeline|excessive agency|ai agent)\b/i.test(text);

    if (!explicitAi) {
        return {
            isAiRisk: false,
            aiRmfCategory: null,
            asiTag: input.asiTag || null,
            ai6001Tag: input.ai6001Tag || null,
            owaspCategory: input.owaspCategory || null,
        };
    }

    let asiTag = input.asiTag || null;
    if (!asiTag) {
        const asiMatch = text.match(/\b(asi\d{2})\b/i);
        if (asiMatch) asiTag = asiMatch[1].toUpperCase();
    }

    let owaspCategory = input.owaspCategory || null;
    if (!owaspCategory) {
        const llmMatch = text.match(/\b(llm\d{2})\b/i);
        if (llmMatch) owaspCategory = llmMatch[1].toUpperCase();
    }

    let aiRmfCategory = (input.aiRmfCategory as any) || null;
    if (!aiRmfCategory) {
        if (text.includes("supply chain") || text.includes("registry") || text.includes("privilege") || text.includes("delegated") || text.includes("govern")) {
            aiRmfCategory = "Govern";
        } else if (text.includes("vector") || text.includes("extraction") || text.includes("rag") || text.includes("data")) {
            aiRmfCategory = "Map";
        } else if (text.includes("agency") || text.includes("unbounded") || text.includes("leak") || text.includes("oversight")) {
            aiRmfCategory = "Manage";
        } else {
            aiRmfCategory = "Measure";
        }
    }

    const ai6001Tag =
        input.ai6001Tag ||
        (aiRmfCategory === "Govern"
            ? "GOVERN 6.1"
            : aiRmfCategory === "Map"
              ? "MAP 5.1"
              : aiRmfCategory === "Manage"
                ? "MANAGE 2.2"
                : "MEASURE 2.7");

    return {
        isAiRisk: true,
        aiRmfCategory,
        asiTag,
        ai6001Tag,
        owaspCategory,
    };
}
