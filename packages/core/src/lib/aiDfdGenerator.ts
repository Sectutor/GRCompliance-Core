import { z } from "zod";
import type { BlueprintComponentSpec, BlueprintFlowSpec } from "./threatModelBlueprints";
import { isBoundaryType } from "./threatDragonSync";

export interface GeneratedDfdArchitecture {
    suggestedModelName: string;
    suggestedMethodology: string;
    summary: string;
    components: BlueprintComponentSpec[];
    flows: BlueprintFlowSpec[];
}

export const AI_DFD_SAMPLE_SPECS: Array<{ id: string; label: string; spec: string }> = [
    {
        id: "fintech-payment",
        label: "FinTech Checkout & Vault",
        spec: `Customers access the FinTech Checkout Portal via a React Web Client and iOS Mobile App protected by Cloudflare WAF and an API Gateway.
Authentication is handled by Okta OIDC Identity Provider.
Inside the Private Cloud VPC:
- Checkout API Gateway routes HTTPS/mTLS traffic to the Order Microservice and Tokenization Microservice.
- Order Microservice reads/writes Customer Ledger Postgres Database and caches session state in Redis Cache.
- Tokenization Microservice uses AWS KMS Key Management and integrates with Stripe External Service over HTTPS, publishing settlement events to Kafka Message Queue.`,
    },
    {
        id: "ai-rag-agent",
        label: "Enterprise AI RAG Copilot",
        spec: `Enterprise Analysts query our Support Copilot Web Client authenticated via Keycloak Identity Provider.
Inside the AI Inference Enclave:
- All user prompts pass through a Prompt Guardrail before reaching the Semantic RAG Retriever and Foundation LLM Model (OpenAI / Bedrock).
- External Customer PDFs & Zendesk Tickets (External Service) are ingested by the RAG Retriever and stored in a pgvector Vector DB.
- An Autonomous AI Agent invokes an internal MCP Tool Server over mTLS to query the Customer Postgres Database.`,
    },
    {
        id: "healthcare-legacy",
        label: "Healthcare Portal + Legacy On-Prem",
        spec: `Patients upload medical records from Web Client -> API Gateway (HTTPS) -> Patient Records API inside the Cloud VPC.
Patient Records API writes files to S3 Object Storage and stores records in Postgres Database.
Nightly sync pushes batches from Patient Records API -> Legacy EHR System over unencrypted HTTP inside an unsegmented bridge.`,
    },
];

const CANONICAL_TYPES = [
    "Web Client",
    "Mobile Client",
    "Desktop Client",
    "IoT Device",
    "Actor",
    "Trust Boundary",
    "API Gateway",
    "Load Balancer",
    "Firewall/WAF",
    "CDN",
    "VPN",
    "Identity Provider",
    "Key Management",
    "HSM",
    "API",
    "Microservice",
    "Serverless Function",
    "Container",
    "Virtual Machine",
    "Process",
    "Database",
    "Data Warehouse",
    "Object Storage",
    "Cache",
    "Message Queue",
    "File Storage",
    "Vector DB",
    "Store",
    "LLM Model",
    "AI Agent",
    "Prompt Guardrail",
    "RAG Retriever",
    "MCP Tool Server",
    "Training Pipeline",
    "Model Registry",
    "External Service",
    "SaaS Provider",
    "Legacy System",
] as const;

const TYPE_ALIAS_RULES: Array<[RegExp, string]> = [
    [/trust boundary|vpc|enclave|dmz|subnet|sandbox|zone|perimeter/i, "Trust Boundary"],
    [/prompt guardrail|guardrail|nemo|lakera|firewall.*llm|llm.*filter/i, "Prompt Guardrail"],
    [/mcp|model context protocol|tool server/i, "MCP Tool Server"],
    [/rag retriever|retriever|rag orchestrator/i, "RAG Retriever"],
    [/vector db|vector database|pgvector|pinecone|qdrant|weaviate|milvus|chroma|embeddings/i, "Vector DB"],
    [/ai agent|autonomous agent|langgraph|crewai|autogen|planner/i, "AI Agent"],
    [/model registry|artifact registry|mlflow|huggingface hub/i, "Model Registry"],
    [/training pipeline|fine-?tun|mlops|ci\/cd runner|build runner|github actions/i, "Training Pipeline"],
    [/llm|openai|anthropic|claude|gemini|bedrock|vllm|foundation model|copilot model/i, "LLM Model"],
    [/mobile|ios|android|flutter|react native/i, "Mobile Client"],
    [/web client|react|vue|angular|next\.?js|browser|spa|frontend|portal/i, "Web Client"],
    [/desktop client|electron|tauri/i, "Desktop Client"],
    [/iot|sensor|embedded|firmware|mqtt device/i, "IoT Device"],
    [/identity provider|okta|keycloak|auth0|oidc|saml|entra|cognito|\bidp\b/i, "Identity Provider"],
    [/key management|\bkms\b|vault|secrets manager|cosign/i, "Key Management"],
    [/\bhsm\b|hardware security/i, "HSM"],
    [/api gateway|kong|apigee|envoy|gateway/i, "API Gateway"],
    [/waf|firewall/i, "Firewall/WAF"],
    [/load balancer|alb|nlb|nginx|ingress/i, "Load Balancer"],
    [/cdn|cloudfront|akamai|fastly/i, "CDN"],
    [/vpn|wireguard|ipsec/i, "VPN"],
    [/object storage|s3|gcs|blob storage|bucket|minio/i, "Object Storage"],
    [/data warehouse|snowflake|bigquery|redshift|databricks/i, "Data Warehouse"],
    [/message queue|kafka|rabbitmq|sqs|sns|pubsub|event bus|nats/i, "Message Queue"],
    [/cache|redis|memcached|elasticache/i, "Cache"],
    [/database|postgres|postgresql|mysql|mariadb|mongodb|dynamodb|sql server|oracle|rds|sqlite/i, "Database"],
    [/serverless|lambda|cloud function|azure function/i, "Serverless Function"],
    [/container|kubernetes|k8s|docker|pod|ecs|eks|fargate/i, "Container"],
    [/virtual machine|ec2|vm\b/i, "Virtual Machine"],
    [/microservice|worker|scheduler|service\b/i, "Microservice"],
    [/legacy|mainframe|on-prem|ehr\b|erp\b/i, "Legacy System"],
    [/saas|salesforce|zendesk|hubspot|slack|jira|workday/i, "SaaS Provider"],
    [/external|stripe|twilio|sendgrid|webhook|third[- ]party|partner|public/i, "External Service"],
    [/\bapi\b|bff|graphql|rest|backend|server/i, "API"],
    [/user|actor|customer|analyst|employee|admin|operator|maintainer|patient/i, "Actor"],
];

export function normalizeDfdComponentType(rawType?: string | null, rawName?: string | null): string {
    const direct = CANONICAL_TYPES.find((c) => c.toLowerCase() === String(rawType || "").trim().toLowerCase());
    if (direct) return direct;

    const combined = `${rawType || ""} ${rawName || ""}`;
    for (const [pattern, targetType] of TYPE_ALIAS_RULES) {
        if (pattern.test(combined)) return targetType;
    }
    return "API";
}

function isExternalCategory(type: string): boolean {
    const t = type.toLowerCase();
    return (
        t === "actor" ||
        t.includes("client") ||
        t.includes("iot") ||
        t.includes("external") ||
        t.includes("saas") ||
        t.includes("cdn")
    );
}

const rawComponentSchema = z.object({
    tempId: z.string().optional(),
    name: z.string().min(1),
    type: z.string().optional(),
    description: z.string().optional(),
    zone: z.string().optional(),
    insideBoundary: z.boolean().optional(),
});

const rawFlowSchema = z.object({
    sourceTempId: z.string().optional(),
    targetTempId: z.string().optional(),
    source: z.string().optional(),
    target: z.string().optional(),
    protocol: z.string().optional(),
    isEncrypted: z.boolean().optional(),
    description: z.string().optional(),
});

const rawDfdSchema = z.object({
    suggestedModelName: z.string().optional(),
    suggestedMethodology: z.string().optional(),
    summary: z.string().optional(),
    components: z.array(rawComponentSchema).min(1),
    flows: z.array(rawFlowSchema).optional().default([]),
});

export function extractJsonFromLlmText(text: string): unknown {
    const trimmed = String(text || "").trim();
    const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
    const candidate = fenced ? fenced[1].trim() : trimmed;
    const firstBrace = candidate.indexOf("{");
    const lastBrace = candidate.lastIndexOf("}");
    if (firstBrace >= 0 && lastBrace > firstBrace) {
        return JSON.parse(candidate.slice(firstBrace, lastBrace + 1));
    }
    return JSON.parse(candidate);
}

export function normalizeAndLayoutGeneratedDfd(
    rawInput: unknown,
    opts?: { defaultName?: string; defaultMethodology?: string }
): GeneratedDfdArchitecture {
    const parsed = rawDfdSchema.parse(rawInput);

    const boundariesRaw: Array<{ tempId: string; name: string; zone: string; description?: string }> = [];
    const nodesRaw: Array<{ tempId: string; name: string; type: string; description?: string; zone?: string; external: boolean }> = [];

    const tempIdByName = new Map<string, string>();
    const usedIds = new Set<string>();

    const makeId = (prefix: string, idx: number, candidate?: string) => {
        const base = (candidate || `${prefix}-${idx + 1}`).trim().replace(/[^a-zA-Z0-9_-]/g, "-");
        let id = base;
        let n = 2;
        while (usedIds.has(id)) id = `${base}-${n++}`;
        usedIds.add(id);
        return id;
    };

    parsed.components.forEach((c, idx) => {
        const type = normalizeDfdComponentType(c.type, c.name);
        if (isBoundaryType(type)) {
            const tempId = makeId("boundary", idx, c.tempId);
            boundariesRaw.push({
                tempId,
                name: c.name.trim(),
                zone: c.zone || c.name.trim(),
                description: c.description,
            });
            tempIdByName.set(c.name.trim().toLowerCase(), tempId);
        } else {
            const tempId = makeId("node", idx, c.tempId);
            const external = c.insideBoundary === false ? true : isExternalCategory(type);
            nodesRaw.push({
                tempId,
                name: c.name.trim(),
                type,
                description: c.description,
                zone: c.zone,
                external,
            });
            tempIdByName.set(c.name.trim().toLowerCase(), tempId);
        }
    });

    const externalNodes = nodesRaw.filter((n) => n.external);
    const internalNodes = nodesRaw.filter((n) => !n.external);

    // Ensure a trust boundary wraps internal architecture nodes cleanly
    if (boundariesRaw.length === 0 && internalNodes.length > 0) {
        const hasAi = internalNodes.some((n) => /llm|vector|ai|rag|mcp|guardrail|training|model registry/i.test(n.type));
        boundariesRaw.push({
            tempId: makeId("boundary", 0, "b-vpc"),
            name: hasAi ? "Private AI & Cloud Enclave" : "Production Cloud VPC",
            zone: hasAi ? "AI & Cloud VPC" : "Production VPC",
            description: "Protected private network trust perimeter",
        });
    }

    const components: BlueprintComponentSpec[] = [];

    // Layout external callers on left column with generous vertical spacing
    externalNodes.forEach((n, idx) => {
        components.push({
            tempId: n.tempId,
            name: n.name,
            type: n.type,
            description: n.description,
            x: 35 + (idx >= 5 ? 235 : 0),
            y: 80 + (idx % 5) * 145,
        });
    });

    // Place Trust Boundary boxes and enclosed nodes on the right with wide routing lanes
    const boundaryStartX = externalNodes.length > 0 ? (externalNodes.length > 5 ? 540 : 320) : 55;
    let cursorX = boundaryStartX;

    if (boundariesRaw.length > 0) {
        // Group internal nodes across boundaries by matching zone or evenly
        const buckets: Array<typeof internalNodes> = boundariesRaw.map(() => []);
        internalNodes.forEach((n, i) => {
            const zLower = String(n.zone || "").toLowerCase();
            let bIdx = zLower
                ? boundariesRaw.findIndex(
                      (b) => b.name.toLowerCase().includes(zLower) || b.zone.toLowerCase().includes(zLower)
                  )
                : -1;
            if (bIdx < 0) bIdx = boundariesRaw.length > 1 ? i % boundariesRaw.length : 0;
            buckets[bIdx].push(n);
        });

        boundariesRaw.forEach((b, bIdx) => {
            const children = buckets[bIdx];
            const cols = children.length <= 2 ? Math.max(1, children.length) : children.length <= 4 ? 2 : 3;
            const rows = Math.max(1, Math.ceil(children.length / cols));
            const colGap = 275;
            const rowGap = 155;
            const width = Math.max(380, cols * colGap + 70);
            const height = Math.max(260, rows * rowGap + 100);
            const bx = cursorX;
            const by = 45;

            components.push({
                tempId: b.tempId,
                name: b.name,
                type: "Trust Boundary",
                description: b.description || `${b.zone} perimeter`,
                x: bx,
                y: by,
                width,
                height,
                zone: b.zone,
            });

            children.forEach((child, cIdx) => {
                const col = cIdx % cols;
                const row = Math.floor(cIdx / cols);
                components.push({
                    tempId: child.tempId,
                    name: child.name,
                    type: child.type,
                    description: child.description,
                    x: bx + 45 + col * colGap,
                    y: by + 65 + row * rowGap,
                });
            });

            cursorX += width + 60;
        });
    } else {
        internalNodes.forEach((n, idx) => {
            components.push({
                tempId: n.tempId,
                name: n.name,
                type: n.type,
                description: n.description,
                x: boundaryStartX + (idx % 3) * 275,
                y: 80 + Math.floor(idx / 3) * 155,
            });
        });
    }

    const validNodeIds = new Set(nodesRaw.map((n) => n.tempId));
    const resolveRef = (ref?: string) => {
        if (!ref) return undefined;
        if (validNodeIds.has(ref)) return ref;
        const byName = tempIdByName.get(ref.trim().toLowerCase());
        if (byName && validNodeIds.has(byName)) return byName;
        const partial = nodesRaw.find((n) => n.name.toLowerCase().includes(ref.trim().toLowerCase()));
        return partial?.tempId;
    };

    const flows: BlueprintFlowSpec[] = [];
    const seenEdge = new Set<string>();
    for (const f of parsed.flows || []) {
        const src = resolveRef(f.sourceTempId || f.source);
        const tgt = resolveRef(f.targetTempId || f.target);
        if (!src || !tgt || src === tgt) continue;
        const key = `${src}->${tgt}`;
        if (seenEdge.has(key)) continue;
        seenEdge.add(key);

        const proto = String(f.protocol || "HTTPS").trim() || "HTTPS";
        const insecureProto = /^(http|ftp|telnet|ws|plaintext|unencrypted)$/i.test(proto) ||
            /unencrypted|cleartext|plain\s*http/i.test(`${proto} ${f.description || ""}`);
        flows.push({
            sourceTempId: src,
            targetTempId: tgt,
            protocol: proto,
            isEncrypted: f.isEncrypted !== undefined ? f.isEncrypted : !insecureProto,
            description: f.description || `${proto} data flow`,
        });
    }

    return {
        suggestedModelName: parsed.suggestedModelName?.trim() || opts?.defaultName || "AI-Generated Architecture Threat Model",
        suggestedMethodology: parsed.suggestedMethodology?.trim() || opts?.defaultMethodology || "STRIDE",
        summary:
            parsed.summary?.trim() ||
            `Extracted ${nodesRaw.length} components, ${boundariesRaw.length} trust boundaries, and ${flows.length} data flows.`,
        components,
        flows,
    };
}

/**
 * Deterministic technical-spec analyzer used as fallback when no live LLM key is configured,
 * extracting architecture nodes, trust zones, protocols, and edges directly from specs.
 */
export function parseTechnicalSpecDeterministic(
    specText: string,
    opts?: { defaultName?: string; defaultMethodology?: string }
): GeneratedDfdArchitecture {
    const text = String(specText || "");
    const lower = text.toLowerCase();

    const detectedNodes: Array<{ tempId: string; name: string; type: string; description: string; zone?: string; external?: boolean }> = [];
    const addUniqueNode = (name: string, type: string, description: string, optsNode?: { zone?: string; external?: boolean }) => {
        if (detectedNodes.some((n) => n.name.toLowerCase() === name.toLowerCase() || (n.type === type && type !== "API" && type !== "External Service" && type !== "Microservice"))) {
            return detectedNodes.find((n) => n.name.toLowerCase() === name.toLowerCase() || n.type === type)!;
        }
        const tempId = `spec-${detectedNodes.length + 1}`;
        const rec = { tempId, name, type, description, ...optsNode };
        detectedNodes.push(rec);
        return rec;
    };

    const KEYWORD_DETECTORS: Array<{ pattern: RegExp; name: string; type: string; description: string; external?: boolean }> = [
        { pattern: /\b(web\s*client|react|vue|angular|next\.?js|spa|browser|portal)\b/i, name: "Web Client / Portal", type: "Web Client", description: "Browser-facing web application", external: true },
        { pattern: /\b(mobile|ios|android|flutter|react native)\b/i, name: "Mobile App Client", type: "Mobile Client", description: "Native iOS / Android client application", external: true },
        { pattern: /\b(customer|analyst|patient|employee|end user|operator|maintainer)\b/i, name: "Authenticated User", type: "Actor", description: "Primary human operator / customer", external: true },
        { pattern: /\b(stripe|twilio|sendgrid|zendesk|salesforce|github|npm|pypi|third[- ]party|webhook|oss)\b/i, name: "External SaaS / Integration", type: "External Service", description: "Third-party external API / feed", external: true },
        { pattern: /\b(waf|cloudflare|firewall)\b/i, name: "Edge WAF / Firewall", type: "Firewall/WAF", description: "Perimeter WAF and DDoS inspection" },
        { pattern: /\b(api gateway|kong|apigee|envoy|gateway)\b/i, name: "API Gateway", type: "API Gateway", description: "TLS termination, routing & rate limiting" },
        { pattern: /\b(okta|keycloak|auth0|oidc|saml|entra|cognito|identity provider|idp)\b/i, name: "SSO Identity Provider", type: "Identity Provider", description: "OIDC / SAML authentication authority" },
        { pattern: /\b(prompt guardrail|guardrail|nemo|lakera)\b/i, name: "Prompt Guardrail Proxy", type: "Prompt Guardrail", description: "Prompt injection & PII filtering firewall" },
        { pattern: /\b(rag retriever|retriever|rag orchestrator)\b/i, name: "Semantic RAG Retriever", type: "RAG Retriever", description: "ACL-filtered context retrieval service" },
        { pattern: /\b(ai agent|autonomous agent|langgraph|crewai)\b/i, name: "Autonomous AI Agent", type: "AI Agent", description: "Multi-step planning AI agent" },
        { pattern: /\b(mcp|tool server)\b/i, name: "MCP Tool Server", type: "MCP Tool Server", description: "Model Context Protocol tool execution server" },
        { pattern: /\b(llm|openai|claude|anthropic|gemini|bedrock|vllm|copilot|gpt-?4|llama)\b/i, name: "Foundation LLM Model", type: "LLM Model", description: "Generative AI inference endpoint" },
        { pattern: /\b(vector db|vector store|pgvector|pinecone|qdrant|weaviate|chroma|embeddings)\b/i, name: "Embeddings Vector DB", type: "Vector DB", description: "Vector similarity knowledge store" },
        { pattern: /\b(training pipeline|fine-?tun|mlops|ci\/cd|build runner)\b/i, name: "Build / Training Pipeline", type: "Training Pipeline", description: "Automated CI/CD or model fine-tuning runner" },
        { pattern: /\b(model registry|container registry|artifact registry)\b/i, name: "Signed Artifact Registry", type: "Model Registry", description: "Cryptographically signed weights / container registry" },
        { pattern: /\b(microservice|tokenization service|order service|worker)\b/i, name: "Core Microservice", type: "Microservice", description: "Domain backend microservice" },
        { pattern: /\b(container|kubernetes|k8s|docker|pod|ecs|eks)\b/i, name: "Kubernetes Runtime Container", type: "Container", description: "Containerized workload runtime" },
        { pattern: /\b(serverless|lambda|cloud function)\b/i, name: "Serverless Function", type: "Serverless Function", description: "Event-driven FaaS handler" },
        { pattern: /\b(legacy|mainframe|on-?prem|ehr\b|erp\b)\b/i, name: "Legacy On-Prem System", type: "Legacy System", description: "Legacy internal or on-prem bridge target" },
        { pattern: /\b(kms|key management|vault|secrets manager|cosign)\b/i, name: "Cloud KMS / Key Vault", type: "Key Management", description: "Cryptographic key & signing authority" },
        { pattern: /\b(postgres|postgresql|mysql|mariadb|mongodb|dynamodb|rds|ledger|database|\bdb\b)\b/i, name: "Primary Relational DB", type: "Database", description: "Primary transactional database" },
        { pattern: /\b(redis|memcached|cache)\b/i, name: "Redis Cache", type: "Cache", description: "In-memory session & query cache" },
        { pattern: /\b(kafka|rabbitmq|sqs|event bus|message queue)\b/i, name: "Event Message Queue", type: "Message Queue", description: "Asynchronous domain event bus" },
        { pattern: /\b(s3|object storage|blob|bucket|gcs)\b/i, name: "Encrypted Object Storage", type: "Object Storage", description: "Cloud blob / document bucket" },
        { pattern: /\b(api|bff|backend|service|server)\b/i, name: "Backend Core API", type: "API", description: "Application business logic API" },
    ];

    for (const det of KEYWORD_DETECTORS) {
        if (det.pattern.test(text)) {
            addUniqueNode(det.name, det.type, det.description, { external: det.external });
        }
    }

    if (detectedNodes.length === 0) {
        addUniqueNode("Application User", "Actor", "Primary user parsed from spec", { external: true });
        addUniqueNode("Application Backend API", "API", "Core application API service");
        addUniqueNode("Primary Data Store", "Database", "Primary persistence store");
    }

    // Build realistic data flows across extracted layers
    const flows: BlueprintFlowSpec[] = [];
    const linkNodes = (src: typeof detectedNodes[0] | undefined, tgt: typeof detectedNodes[0] | undefined, protocol: string, isEncrypted: boolean, desc: string) => {
        if (!src || !tgt || src.tempId === tgt.tempId) return;
        if (flows.some((f) => f.sourceTempId === src.tempId && f.targetTempId === tgt.tempId)) return;
        flows.push({
            sourceTempId: src.tempId,
            targetTempId: tgt.tempId,
            protocol,
            isEncrypted,
            description: desc,
        });
    };

    const byType = (t: string) => detectedNodes.find((n) => n.type === t);
    const hasPlainHttpMention = /unencrypted\s+http|plaintext|cleartext|http:\/\/|over\s+http\b/i.test(text);

    const clients = detectedNodes.filter((n) => ["Web Client", "Mobile Client", "Actor", "Desktop Client", "IoT Device"].includes(n.type));
    const gateway = byType("API Gateway") || byType("Firewall/WAF") || byType("Load Balancer");
    const idp = byType("Identity Provider");
    const guardrail = byType("Prompt Guardrail");
    const rag = byType("RAG Retriever");
    const llm = byType("LLM Model");
    const agent = byType("AI Agent");
    const mcp = byType("MCP Tool Server");
    const vdb = byType("Vector DB");
    const api = byType("API") || byType("Microservice") || byType("Container") || byType("Serverless Function");
    const db = byType("Database");
    const cache = byType("Cache");
    const mq = byType("Message Queue");
    const obj = byType("Object Storage");
    const kms = byType("Key Management");
    const ext = byType("External Service") || byType("SaaS Provider");
    const legacy = byType("Legacy System");
    const ci = byType("Training Pipeline");
    const reg = byType("Model Registry");

    const ingressTarget = guardrail || gateway || api || agent || llm;

    for (const c of clients) {
        if (idp) linkNodes(c, idp, "HTTPS", true, "OIDC / SAML authentication");
        linkNodes(c, ingressTarget, "HTTPS", true, "Authenticated client traffic");
    }
    if (gateway && api && gateway !== api) {
        linkNodes(gateway, api, "mTLS", true, "Validated edge-to-backend route");
    }
    if (guardrail) {
        if (rag) linkNodes(guardrail, rag, "gRPC/TLS", true, "Sanitized query to RAG retriever");
        if (llm) linkNodes(guardrail, llm, "HTTPS", true, "Moderated LLM prompt");
        if (agent) linkNodes(guardrail, agent, "gRPC/TLS", true, "Policy-checked agent instructions");
    }
    if (rag && vdb) linkNodes(rag, vdb, "gRPC/TLS", true, "ACL-filtered similarity retrieval");
    if (ext && rag) linkNodes(ext, rag, "HTTPS", true, "External document ingestion");
    if (agent) {
        if (llm) linkNodes(agent, llm, "HTTPS", true, "Reasoning completion");
        if (mcp) linkNodes(agent, mcp, "mTLS", true, "Scoped MCP tool invocation");
        if (vdb && !rag) linkNodes(agent, vdb, "gRPC/TLS", true, "Agent memory lookup");
    }
    if (mcp && db) linkNodes(mcp, db, "TLS", true, "Typed tool database query");
    if (mcp && api) linkNodes(mcp, api, "mTLS", true, "Scoped downstream API call");
    if (api) {
        if (db) linkNodes(api, db, "TLS", true, "Parameterized SQL query");
        if (cache) linkNodes(api, cache, "TLS", true, "Session/query caching");
        if (mq) linkNodes(api, mq, "TLS", true, "Publish async domain event");
        if (obj) linkNodes(api, obj, "HTTPS", true, "KMS-encrypted object read/write");
        if (kms) linkNodes(api, kms, "mTLS", true, "Envelope encryption / signing");
        if (ext) linkNodes(api, ext, "HTTPS", true, "Outbound third-party integration");
        if (legacy) {
            linkNodes(
                api,
                legacy,
                hasPlainHttpMention ? "HTTP" : "TLS",
                !hasPlainHttpMention,
                hasPlainHttpMention ? "Unencrypted legacy bridge detected from spec" : "Legacy system integration"
            );
        }
    }
    if (ci) {
        if (ext) linkNodes(ext, ci, "HTTPS", true, "Upstream package / dataset pull");
        if (reg) linkNodes(ci, reg, "mTLS", true, "Signed artifact push");
        if (obj) linkNodes(ci, obj, "HTTPS", true, "SBOM / build artifact archive");
    }
    if (reg && api) linkNodes(reg, api, "mTLS", true, "Signature-verified deployment");
    if (reg && llm) linkNodes(reg, llm, "mTLS", true, "Pinned weight deployment");

    // Pick smart methodology recommendation based on spec keywords
    let suggestedMethodology = opts?.defaultMethodology || "STRIDE";
    if (!opts?.defaultMethodology || opts.defaultMethodology === "STRIDE") {
        if (/\b(agent|mcp|tool server|autonomous)\b/i.test(lower)) suggestedMethodology = "OWASP_AGENTIC";
        else if (/\b(llm|rag|vector db|prompt guardrail|openai|claude|bedrock)\b/i.test(lower)) suggestedMethodology = "OWASP_LLM";
        else if (/\b(ci\/cd|sbom|scvs|openssf|cosign|model registry)\b/i.test(lower)) suggestedMethodology = "MITRE_ATTACK";
    }

    const boundaries: BlueprintComponentSpec[] = [];
    const hasAi = detectedNodes.some((n) => /llm|vector|ai|rag|mcp|guardrail|training|model registry/i.test(n.type));
    boundaries.push({
        tempId: "b-vpc",
        name: hasAi ? "AI & Cloud Private VPC" : "Private Cloud VPC",
        type: "Trust Boundary",
        x: 280,
        y: 45,
        width: 560,
        height: 360,
        zone: hasAi ? "AI & Cloud Enclave" : "Private VPC",
        description: "Extracted internal trust boundary",
    });

    return normalizeAndLayoutGeneratedDfd(
        {
            suggestedModelName: opts?.defaultName || "Spec-Generated Architecture Threat Model",
            suggestedMethodology,
            summary: `Parsed technical specification into ${detectedNodes.length} architecture components and ${flows.length} data flows.`,
            components: [
                ...boundaries,
                ...detectedNodes.map((n) => ({
                    tempId: n.tempId,
                    name: n.name,
                    type: n.type,
                    description: n.description,
                    insideBoundary: !n.external,
                })),
            ],
            flows,
        },
        opts
    );
}
