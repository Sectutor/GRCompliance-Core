import {
    detectBoundaryCrossings,
    formatBoundaryDescription,
    parseComponentMeta,
    ThreatModelComponentLike,
    ThreatModelFlowLike,
} from "./threatDragonSync";
import type { ThreatMethodologyId } from "./threatMethodologies";

export interface BlueprintComponentSpec {
    tempId: string;
    name: string;
    type: string;
    description?: string;
    x: number;
    y: number;
    width?: number;
    height?: number;
    zone?: string;
}

export interface BlueprintFlowSpec {
    sourceTempId: string;
    targetTempId: string;
    protocol: string;
    isEncrypted: boolean;
    description?: string;
}

export interface ThreatModelBlueprint {
    id: string;
    name: string;
    category: string;
    description: string;
    methodology: ThreatMethodologyId;
    components: BlueprintComponentSpec[];
    flows: BlueprintFlowSpec[];
}

export const THREAT_MODEL_BLUEPRINTS: ThreatModelBlueprint[] = [
    {
        id: "saas-web-api",
        name: "SaaS Web App + API + Postgres",
        category: "Web & Cloud",
        description: "Browser SPA entering a VPC trust boundary via API Gateway, Application Service, and primary SQL Database.",
        methodology: "STRIDE",
        components: [
            {
                tempId: "b-vpc",
                name: "Production Cloud VPC",
                type: "Trust Boundary",
                x: 280,
                y: 45,
                width: 560,
                height: 360,
                zone: "Production VPC",
                description: "Private cloud network perimeter",
            },
            { tempId: "web", name: "Web SPA Client", type: "Web Client", x: 40, y: 180, description: "Customer browser application" },
            { tempId: "gw", name: "API Gateway / WAF", type: "API Gateway", x: 310, y: 180, description: "TLS termination and rate limiting" },
            { tempId: "api", name: "Core Backend API", type: "API", x: 560, y: 100, description: "Business logic & auth validation" },
            { tempId: "db", name: "Primary Postgres DB", type: "Database", x: 560, y: 260, description: "Encrypted tenant relational store" },
        ],
        flows: [
            { sourceTempId: "web", targetTempId: "gw", protocol: "HTTPS", isEncrypted: true, description: "Public HTTPS + JWT session" },
            { sourceTempId: "gw", targetTempId: "api", protocol: "mTLS", isEncrypted: true, description: "Authenticated API traffic" },
            { sourceTempId: "api", targetTempId: "db", protocol: "TLS", isEncrypted: true, description: "Parameterized SQL over TLS" },
        ],
    },
    {
        id: "pci-payment",
        name: "Payment & PCI Cardholder Flow",
        category: "FinTech / PCI",
        description: "Customer checkout through Merchant API into an isolated Cardholder Data Environment (CDE) boundary and Payment Vault.",
        methodology: "STRIDE",
        components: [
            {
                tempId: "b-cde",
                name: "Cardholder Data Environment (CDE)",
                type: "Trust Boundary",
                x: 340,
                y: 40,
                width: 520,
                height: 360,
                zone: "PCI CDE",
                description: "Strict network segmentation zone",
            },
            { tempId: "cust", name: "Checkout Web Client", type: "Web Client", x: 40, y: 100, description: "Customer payment browser session" },
            { tempId: "portal", name: "Billing Portal API", type: "API", x: 40, y: 260, description: "Order orchestration service" },
            { tempId: "tok", name: "Tokenization Service", type: "Microservice", x: 375, y: 170, description: "PAN tokenization & HSM signing" },
            { tempId: "vault", name: "Ledger & Card Vault", type: "Database", x: 635, y: 170, description: "AES-256 encrypted cardholder store" },
            { tempId: "psp", name: "External Card Network", type: "External Service", x: 635, y: 450, description: "Third-party acquiring bank" },
        ],
        flows: [
            { sourceTempId: "cust", targetTempId: "portal", protocol: "HTTPS", isEncrypted: true, description: "Checkout request" },
            { sourceTempId: "portal", targetTempId: "tok", protocol: "mTLS", isEncrypted: true, description: "Tokenization request crossing into CDE" },
            { sourceTempId: "tok", targetTempId: "vault", protocol: "mTLS", isEncrypted: true, description: "Encrypted ledger persistence" },
            { sourceTempId: "tok", targetTempId: "psp", protocol: "HTTPS", isEncrypted: true, description: "Payment settlement call" },
        ],
    },
    {
        id: "ai-rag-pipeline",
        name: "AI / LLM RAG Agent Pipeline",
        category: "AI Governance",
        description: "Enterprise AI assistant with Prompt Guardrails, LLM Inference Engine, Vector Store, and Enterprise Identity Provider.",
        methodology: "STRIDE",
        components: [
            {
                tempId: "b-ai",
                name: "AI Inference Enclave",
                type: "Trust Boundary",
                x: 310,
                y: 45,
                width: 560,
                height: 360,
                zone: "AI Enclave",
                description: "Isolated model serving & RAG retrieval zone",
            },
            { tempId: "user", name: "Enterprise User", type: "Actor", x: 40, y: 170, description: "Authenticated employee / analyst" },
            { tempId: "idp", name: "SSO / Identity Provider", type: "Identity Provider", x: 40, y: 330, description: "OIDC / SAML token issuer" },
            { tempId: "guard", name: "Prompt Guardrail API", type: "API", x: 340, y: 170, description: "PII redaction & injection filtering" },
            { tempId: "llm", name: "Foundation LLM Model", type: "LLM Model", x: 620, y: 95, description: "Model inference endpoint" },
            { tempId: "vdb", name: "Embeddings Vector DB", type: "Vector DB", x: 620, y: 265, description: "Tenant-scoped document chunks" },
        ],
        flows: [
            { sourceTempId: "user", targetTempId: "idp", protocol: "HTTPS", isEncrypted: true, description: "OIDC login" },
            { sourceTempId: "user", targetTempId: "guard", protocol: "HTTPS", isEncrypted: true, description: "Prompt query" },
            { sourceTempId: "guard", targetTempId: "vdb", protocol: "gRPC/TLS", isEncrypted: true, description: "ACL-filtered RAG retrieval" },
            { sourceTempId: "guard", targetTempId: "llm", protocol: "HTTPS", isEncrypted: true, description: "Grounded prompt completion" },
        ],
    },
    {
        id: "microservices-mesh",
        name: "Zero-Trust Microservices & Async Queue",
        category: "Distributed Backend",
        description: "Event-driven architecture separating public ingress from async worker microservices, message broker, and cache.",
        methodology: "STRIDE",
        components: [
            {
                tempId: "b-mesh",
                name: "Service Mesh (mTLS)",
                type: "Trust Boundary",
                x: 290,
                y: 45,
                width: 600,
                height: 360,
                zone: "Service Mesh",
                description: "Zero-trust Kubernetes namespace",
            },
            { tempId: "mob", name: "Mobile / Web Client", type: "Mobile Client", x: 35, y: 185, description: "External consumer device" },
            { tempId: "ingress", name: "Ingress Load Balancer", type: "Load Balancer", x: 315, y: 185, description: "TLS termination" },
            { tempId: "orders", name: "Order Microservice", type: "Microservice", x: 525, y: 95, description: "Order ingestion API" },
            { tempId: "mq", name: "Kafka / Message Queue", type: "Message Queue", x: 525, y: 270, description: "Async domain event bus" },
            { tempId: "worker", name: "Notification Worker", type: "Serverless Function", x: 710, y: 270, description: "Async event processor" },
        ],
        flows: [
            { sourceTempId: "mob", targetTempId: "ingress", protocol: "HTTPS", isEncrypted: true, description: "Client API request" },
            { sourceTempId: "ingress", targetTempId: "orders", protocol: "mTLS", isEncrypted: true, description: "Zero-trust ingress" },
            { sourceTempId: "orders", targetTempId: "mq", protocol: "TLS", isEncrypted: true, description: "Publish domain event" },
            { sourceTempId: "mq", targetTempId: "worker", protocol: "TLS", isEncrypted: true, description: "Consume event" },
        ],
    },
    {
        id: "ai-enterprise-rag",
        name: "Enterprise RAG Copilot (OWASP LLM Top 10)",
        category: "AI Threat Modeling",
        description: "Multi-tenant RAG architecture with external untrusted documents, Prompt Guardrail, Semantic RAG Retriever, ACL-filtered Vector DB, and Foundation LLM inside an AI Enclave.",
        methodology: "OWASP_LLM",
        components: [
            {
                tempId: "b-rag",
                name: "AI Inference & RAG Enclave",
                type: "Trust Boundary",
                x: 295,
                y: 40,
                width: 620,
                height: 390,
                zone: "AI Inference Enclave",
                description: "Isolated LLM serving and tenant vector retrieval zone",
            },
            { tempId: "user", name: "Enterprise Analyst", type: "Actor", x: 35, y: 110, description: "Authenticated internal user" },
            { tempId: "ext-docs", name: "Untrusted External Docs", type: "External Service", x: 35, y: 270, description: "Uploaded PDFs, emails, and web feeds" },
            { tempId: "guard", name: "Prompt Guardrail Proxy", type: "Prompt Guardrail", x: 325, y: 110, description: "Injection detection, PII redaction, token budget" },
            { tempId: "rag", name: "Semantic RAG Retriever", type: "RAG Retriever", x: 325, y: 270, description: "Document ingestion & ACL retrieval orchestrator" },
            { tempId: "vdb", name: "Tenant Vector DB", type: "Vector DB", x: 635, y: 270, description: "Namespace-isolated embeddings store" },
            { tempId: "llm", name: "Foundation LLM Model", type: "LLM Model", x: 635, y: 110, description: "Private VPC / Bedrock inference endpoint" },
        ],
        flows: [
            { sourceTempId: "user", targetTempId: "guard", protocol: "HTTPS", isEncrypted: true, description: "Authenticated user query" },
            { sourceTempId: "ext-docs", targetTempId: "rag", protocol: "HTTPS", isEncrypted: true, description: "External document ingestion crossing into enclave" },
            { sourceTempId: "rag", targetTempId: "vdb", protocol: "gRPC/TLS", isEncrypted: true, description: "Upsert & ACL similarity search" },
            { sourceTempId: "guard", targetTempId: "rag", protocol: "gRPC/TLS", isEncrypted: true, description: "Retrieve sanitized context chunks" },
            { sourceTempId: "guard", targetTempId: "llm", protocol: "HTTPS", isEncrypted: true, description: "Grounded prompt completion" },
        ],
    },
    {
        id: "ai-agentic-mcp",
        name: "Autonomous AI Agent + MCP Tools (OWASP Agentic)",
        category: "AI Threat Modeling",
        description: "Agentic workflow modeling ASI01-ASI10 risks across untrusted triggers, Guardrail proxy, Autonomous AI Agent, MCP Tool Server, and Production CRM/DB boundaries.",
        methodology: "OWASP_AGENTIC",
        components: [
            {
                tempId: "b-agent",
                name: "Agent Runtime Sandbox",
                type: "Trust Boundary",
                x: 280,
                y: 40,
                width: 470,
                height: 390,
                zone: "Agent Sandbox",
                description: "Least-privilege agent planning and MCP execution zone",
            },
            {
                tempId: "b-data",
                name: "Core Enterprise Data Zone",
                type: "Trust Boundary",
                x: 790,
                y: 40,
                width: 280,
                height: 390,
                zone: "Enterprise Core",
                description: "Sensitive customer APIs and relational stores",
            },
            { tempId: "ops", name: "Operations Reviewer", type: "Actor", x: 35, y: 110, description: "Human-in-the-loop approver" },
            { tempId: "webhook", name: "External Support Inbox", type: "External Service", x: 35, y: 270, description: "Untrusted inbound emails and tickets" },
            { tempId: "guard", name: "Agent Guardrail Gate", type: "Prompt Guardrail", x: 310, y: 110, description: "Goal lock, schema validator & HITL policy gate" },
            { tempId: "agent", name: "Autonomous Ops Agent", type: "AI Agent", x: 525, y: 110, description: "Planner executing multi-step workflows" },
            { tempId: "mem", name: "Agent Memory Vector DB", type: "Vector DB", x: 310, y: 270, description: "Per-user isolated episodic memory" },
            { tempId: "mcp", name: "Enterprise MCP Tool Server", type: "MCP Tool Server", x: 525, y: 270, description: "Signed JSON-schema tool manifest & OBO token broker" },
            { tempId: "crm", name: "Customer Records API", type: "API", x: 825, y: 110, description: "Scoped downstream REST service" },
            { tempId: "db", name: "Production Core DB", type: "Database", x: 825, y: 270, description: "Encrypted tenant relational database" },
        ],
        flows: [
            { sourceTempId: "ops", targetTempId: "guard", protocol: "HTTPS", isEncrypted: true, description: "Task initiation & approval" },
            { sourceTempId: "webhook", targetTempId: "agent", protocol: "HTTPS", isEncrypted: true, description: "Untrusted external observation crossing into sandbox" },
            { sourceTempId: "guard", targetTempId: "agent", protocol: "gRPC/TLS", isEncrypted: true, description: "Policy-checked instruction & confirmation" },
            { sourceTempId: "agent", targetTempId: "mem", protocol: "gRPC/TLS", isEncrypted: true, description: "Read/write isolated episodic memory" },
            { sourceTempId: "agent", targetTempId: "mcp", protocol: "mTLS", isEncrypted: true, description: "Typed MCP tool invocation" },
            { sourceTempId: "mcp", targetTempId: "crm", protocol: "mTLS", isEncrypted: true, description: "User-delegated OBO API call into enterprise zone" },
            { sourceTempId: "crm", targetTempId: "db", protocol: "TLS", isEncrypted: true, description: "Parameterized SQL query" },
        ],
    },
    {
        id: "ai-mlops-training",
        name: "MLOps Fine-Tuning & Model Supply Chain (MITRE ATLAS)",
        category: "AI Threat Modeling",
        description: "End-to-end model lifecycle separating untrusted training data ingestion, Fine-Tuning Pipeline, Cosign Model Registry, and Production LLM Serving.",
        methodology: "MITRE_ATLAS",
        components: [
            {
                tempId: "b-train",
                name: "Isolated Training VPC",
                type: "Trust Boundary",
                x: 280,
                y: 45,
                width: 470,
                height: 360,
                zone: "Training VPC",
                description: "Restricted GPU training cluster with signed datasets",
            },
            {
                tempId: "b-serve",
                name: "Production Serving Enclave",
                type: "Trust Boundary",
                x: 790,
                y: 45,
                width: 280,
                height: 360,
                zone: "Serving Enclave",
                description: "Hardened production inference endpoints",
            },
            { tempId: "pub", name: "Public / Vendor Datasets", type: "External Service", x: 35, y: 175, description: "Third-party corpora & HuggingFace base weights" },
            { tempId: "dw", name: "Curated Feature Lake", type: "Data Warehouse", x: 305, y: 100, description: "PII-scrubbed, hashed training corpus" },
            { tempId: "train", name: "Fine-Tuning Pipeline", type: "Training Pipeline", x: 305, y: 265, description: "Reproducible LoRA / RLHF training pipeline" },
            { tempId: "reg", name: "Signed Model Registry", type: "Model Registry", x: 525, y: 185, description: "Safetensors + Cosign attested artifact store" },
            { tempId: "guard", name: "Serving Prompt Guardrail", type: "Prompt Guardrail", x: 825, y: 100, description: "Adversarial evasion & rate-limit shield" },
            { tempId: "llm", name: "Fine-Tuned LLM Endpoint", type: "LLM Model", x: 825, y: 265, description: "Production vLLM / Bedrock deployment" },
        ],
        flows: [
            { sourceTempId: "pub", targetTempId: "dw", protocol: "HTTPS", isEncrypted: true, description: "External dataset ingestion & checksum scan" },
            { sourceTempId: "dw", targetTempId: "train", protocol: "mTLS", isEncrypted: true, description: "Curated training batch feed" },
            { sourceTempId: "train", targetTempId: "reg", protocol: "mTLS", isEncrypted: true, description: "Signed Safetensors weight promotion" },
            { sourceTempId: "reg", targetTempId: "llm", protocol: "mTLS", isEncrypted: true, description: "Digest-pinned model deployment across boundary" },
            { sourceTempId: "guard", targetTempId: "llm", protocol: "gRPC/TLS", isEncrypted: true, description: "Validated inference call" },
        ],
    },
    {
        id: "enterprise-attack-surface",
        name: "Enterprise Perimeter & Lateral Movement (MITRE ATT&CK / PASTA)",
        category: "Adversarial & Risk",
        description: "Models initial access via Web/IdP, container lateral pivot inside Kubernetes, and crown-jewel database/object storage protection.",
        methodology: "MITRE_ATTACK",
        components: [
            {
                tempId: "b-dmz",
                name: "Public Edge / DMZ",
                type: "Trust Boundary",
                x: 270,
                y: 45,
                width: 240,
                height: 360,
                zone: "Edge DMZ",
                description: "WAF, gateway, and identity edge",
            },
            {
                tempId: "b-core",
                name: "Private Workload VPC",
                type: "Trust Boundary",
                x: 550,
                y: 45,
                width: 490,
                height: 360,
                zone: "Private VPC",
                description: "Segmented application and storage zone",
            },
            { tempId: "ext", name: "Internet Threat Actor", type: "Web Client", x: 35, y: 175, description: "External browser / API caller" },
            { tempId: "gw", name: "Edge API Gateway", type: "API Gateway", x: 300, y: 110, description: "Ingress WAF & TLS proxy" },
            { tempId: "idp", name: "Enterprise SSO IdP", type: "Identity Provider", x: 300, y: 265, description: "OIDC / FIDO2 identity plane" },
            { tempId: "pod", name: "App Runtime Container", type: "Container", x: 585, y: 110, description: "Rootless Kubernetes service" },
            { tempId: "api", name: "Payments Core API", type: "API", x: 585, y: 265, description: "Business critical REST backend" },
            { tempId: "db", name: "Customer Records DB", type: "Database", x: 825, y: 110, description: "Encrypted crown-jewel relational store" },
            { tempId: "s3", name: "Audit & Backup Bucket", type: "Object Storage", x: 825, y: 265, description: "WORM S3 backup storage" },
        ],
        flows: [
            { sourceTempId: "ext", targetTempId: "gw", protocol: "HTTPS", isEncrypted: true, description: "Public internet ingress" },
            { sourceTempId: "ext", targetTempId: "idp", protocol: "HTTPS", isEncrypted: true, description: "SSO login" },
            { sourceTempId: "gw", targetTempId: "pod", protocol: "mTLS", isEncrypted: true, description: "Authenticated ingress crossing into VPC" },
            { sourceTempId: "pod", targetTempId: "api", protocol: "mTLS", isEncrypted: true, description: "Internal RPC" },
            { sourceTempId: "api", targetTempId: "db", protocol: "TLS", isEncrypted: true, description: "Database query" },
            { sourceTempId: "db", targetTempId: "s3", protocol: "HTTPS", isEncrypted: true, description: "Encrypted snapshot backup" },
        ],
    },
    {
        id: "trike-rbac-saas",
        name: "Multi-Tenant SaaS CRUD & IAM Scope (Trike / NIST 800-154)",
        category: "Authorization & Data",
        description: "Evaluates User/Partner/Admin CRUD access rights across Billing API, Tenant DB, and Object Storage.",
        methodology: "TRIKE",
        components: [
            {
                tempId: "b-app",
                name: "Authorized Tenant Enclave",
                type: "Trust Boundary",
                x: 290,
                y: 45,
                width: 560,
                height: 360,
                zone: "Tenant Enclave",
                description: "RBAC-enforced service and storage boundary",
            },
            { tempId: "user", name: "Workspace Member", type: "Actor", x: 35, y: 105, description: "Standard tenant user" },
            { tempId: "partner", name: "External Partner App", type: "External Service", x: 35, y: 270, description: "Third-party OAuth webhook consumer" },
            { tempId: "api", name: "Tenant GraphQL / REST API", type: "API", x: 330, y: 185, description: "ABAC / RBAC policy enforcement point" },
            { tempId: "db", name: "Multi-Tenant Postgres", type: "Database", x: 605, y: 105, description: "Row-level security data store" },
            { tempId: "store", name: "Evidence Document Vault", type: "Object Storage", x: 605, y: 270, description: "Customer compliance uploads" },
        ],
        flows: [
            { sourceTempId: "user", targetTempId: "api", protocol: "HTTPS", isEncrypted: true, description: "Scoped OIDC CRUD calls" },
            { sourceTempId: "partner", targetTempId: "api", protocol: "HTTPS", isEncrypted: true, description: "Webhook read/write sync" },
            { sourceTempId: "api", targetTempId: "db", protocol: "TLS", isEncrypted: true, description: "Tenant-scoped SQL CRUD" },
            { sourceTempId: "api", targetTempId: "store", protocol: "HTTPS", isEncrypted: true, description: "Pre-signed KMS object access" },
        ],
    },
    {
        id: "plot4ai-customer-copilot",
        name: "Customer-Facing Fair & Compliant AI Copilot (PLOT4AI)",
        category: "AI Governance",
        description: "Models all 8 PLOT4AI safety, fairness, explainability, privacy, and cybersecurity hazard cards for regulated EU AI Act assistants.",
        methodology: "PLOT4AI",
        components: [
            {
                tempId: "b-copilot",
                name: "Regulated AI Service Zone",
                type: "Trust Boundary",
                x: 290,
                y: 45,
                width: 560,
                height: 360,
                zone: "AI Compliance Zone",
                description: "Governed model inference and transparency boundary",
            },
            { tempId: "cust", name: "End Consumer / Citizen", type: "Actor", x: 35, y: 180, description: "EU AI Act affected person" },
            { tempId: "guard", name: "Transparency & Safety Guardrail", type: "Prompt Guardrail", x: 330, y: 180, description: "AI disclosure, PII filter & bias guardrail" },
            { tempId: "llm", name: "Decision Support LLM", type: "LLM Model", x: 605, y: 105, description: "Foundation inference engine" },
            { tempId: "vdb", name: "Policy & Knowledge Store", type: "Vector DB", x: 605, y: 270, description: "Curated non-PII reference corpus" },
        ],
        flows: [
            { sourceTempId: "cust", targetTempId: "guard", protocol: "HTTPS", isEncrypted: true, description: "Disclosed AI interaction" },
            { sourceTempId: "guard", targetTempId: "vdb", protocol: "gRPC/TLS", isEncrypted: true, description: "Grounded citation lookup" },
            { sourceTempId: "guard", targetTempId: "llm", protocol: "HTTPS", isEncrypted: true, description: "Moderated inference request" },
        ],
    },
    {
        id: "mobile-app-masvs",
        name: "Mobile Banking & Native AppSec (OWASP MASVS)",
        category: "Mobile & Assurance",
        description: "Models iOS/Android Mobile Client, Certificate-Pinned Edge Gateway, OIDC PKCE Identity Provider, Mobile BFF API, and Keystore/Keychain boundaries.",
        methodology: "STRIDE",
        components: [
            {
                tempId: "b-device",
                name: "Mobile Device Enclave (iOS/Android)",
                type: "Trust Boundary",
                x: 35,
                y: 45,
                width: 245,
                height: 360,
                zone: "Mobile Device Sandbox",
                description: "Untrusted device runtime with Keychain/Keystore protection",
            },
            {
                tempId: "b-cloud",
                name: "Mobile Cloud VPC",
                type: "Trust Boundary",
                x: 340,
                y: 45,
                width: 620,
                height: 360,
                zone: "Private Cloud VPC",
                description: "TLS-pinned API edge and backend services",
            },
            { tempId: "mob", name: "iOS / Android Mobile Client", type: "Mobile Client", x: 65, y: 120, description: "Native app with biometric auth and Keychain" },
            { tempId: "lstore", name: "Device Keychain / Secure Store", type: "Store", x: 65, y: 265, description: "MASVS-STORAGE-1 encrypted local cache" },
            { tempId: "gw", name: "Pinned Mobile API Gateway", type: "API Gateway", x: 375, y: 115, description: "TLS 1.3 + certificate pinning + WAF" },
            { tempId: "idp", name: "Mobile OIDC / PKCE IdP", type: "Identity Provider", x: 375, y: 265, description: "MASVS-AUTH-1 federated MFA & token exchange" },
            { tempId: "bff", name: "Mobile Backend-for-Frontend API", type: "API", x: 660, y: 115, description: "Session binding and payload sanitization" },
            { tempId: "db", name: "Customer Account DB", type: "Database", x: 660, y: 265, description: "Encrypted relational tenant store" },
        ],
        flows: [
            { sourceTempId: "mob", targetTempId: "lstore", protocol: "IPC", isEncrypted: true, description: "Store OAuth refresh token in Keychain/Keystore" },
            { sourceTempId: "mob", targetTempId: "idp", protocol: "HTTPS", isEncrypted: true, description: "OIDC Authorization Code + PKCE login" },
            { sourceTempId: "mob", targetTempId: "gw", protocol: "HTTPS", isEncrypted: true, description: "Certificate-pinned API request crossing device boundary" },
            { sourceTempId: "gw", targetTempId: "bff", protocol: "mTLS", isEncrypted: true, description: "Verified token forwarding" },
            { sourceTempId: "bff", targetTempId: "db", protocol: "TLS", isEncrypted: true, description: "Parameterized SQL access" },
        ],
    },
    {
        id: "supply-chain-scvs-openssf",
        name: "CI/CD & Artifact Supply Chain (OWASP SCVS & OpenSSF)",
        category: "Supply Chain & Assurance",
        description: "End-to-end build pipeline covering external OSS packages, hardened CI Build Runner, Cosign KMS signing, Signed Artifact/Model Registry, and SBOM Vault.",
        methodology: "MITRE_ATTACK",
        components: [
            {
                tempId: "b-ci",
                name: "Hardened CI/CD Build Enclave",
                type: "Trust Boundary",
                x: 280,
                y: 45,
                width: 470,
                height: 360,
                zone: "CI/CD Enclave",
                description: "SCVS-V3 ephemeral runners with locked network & SAST gates",
            },
            {
                tempId: "b-prod",
                name: "Production Runtime Cluster",
                type: "Trust Boundary",
                x: 790,
                y: 45,
                width: 280,
                height: 360,
                zone: "Production Cluster",
                description: "Signature-verified admission deployment zone",
            },
            { tempId: "oss", name: "Public npm / PyPI / OSS Mirrors", type: "External Service", x: 35, y: 110, description: "SCVS-V4 upstream open-source dependencies" },
            { tempId: "dev", name: "Maintainer / Git Push", type: "Actor", x: 35, y: 265, description: "Signed commits & MFA-enforced PR reviews" },
            { tempId: "ci", name: "Reproducible Build & SAST Runner", type: "Training Pipeline", x: 310, y: 185, description: "Generates CycloneDX SBOM + OpenSSF OSPS-ANA-01 scan" },
            { tempId: "kms", name: "Cosign / Key Management KMS", type: "Key Management", x: 525, y: 105, description: "SCVS-4.12 cryptographic artifact & SBOM signing" },
            { tempId: "reg", name: "Signed Container & Model Registry", type: "Model Registry", x: 525, y: 265, description: "Digest-pinned immutable artifact store" },
            { tempId: "sbom", name: "SBOM & Attestation Vault", type: "Object Storage", x: 825, y: 105, description: "SCVS-2.1 signed SBOM archive" },
            { tempId: "pod", name: "Production Workload Pod", type: "Container", x: 825, y: 265, description: "Admission controller verifies signature before run" },
        ],
        flows: [
            { sourceTempId: "oss", targetTempId: "ci", protocol: "HTTPS", isEncrypted: true, description: "Hash-verified package download (SCVS-4.13)" },
            { sourceTempId: "dev", targetTempId: "ci", protocol: "SSH/TLS", isEncrypted: true, description: "Signed git commit trigger" },
            { sourceTempId: "ci", targetTempId: "kms", protocol: "mTLS", isEncrypted: true, description: "Request ephemeral Cosign attestation" },
            { sourceTempId: "ci", targetTempId: "reg", protocol: "HTTPS", isEncrypted: true, description: "Push signed container / artifact" },
            { sourceTempId: "ci", targetTempId: "sbom", protocol: "HTTPS", isEncrypted: true, description: "Publish CycloneDX SBOM (SCVS-1.4 / 2.1)" },
            { sourceTempId: "reg", targetTempId: "pod", protocol: "mTLS", isEncrypted: true, description: "Deploy signature-verified workload" },
        ],
    },
];

export interface AutoLayoutUpdate {
    id: number;
    x: number;
    y: number;
    width?: number;
    height?: number;
}

/**
 * Computes a clean, non-overlapping grid layout preserving Trust Boundary containment.
 */
export function computeAutoLayoutPositions(
    components: ThreatModelComponentLike[],
    _flows: ThreatModelFlowLike[]
): AutoLayoutUpdate[] {
    const boundaries = components.filter((c) => parseComponentMeta(c).isBoundary);
    const nodes = components.filter((c) => !parseComponentMeta(c).isBoundary);

    const { boundaryByComponentId } = detectBoundaryCrossings(components, []);

    const updates: AutoLayoutUpdate[] = [];
    const externalNodes = nodes.filter((n) => !boundaryByComponentId.get(n.id)?.boundaryId);

    // 1. Place external / untrusted nodes in a clean left column
    externalNodes.forEach((n, idx) => {
        updates.push({
            id: n.id,
            x: 45 + (idx >= 5 ? 235 : 0),
            y: 80 + (idx % 5) * 145,
        });
    });

    // 2. Place each Trust Boundary to the right of external nodes, sizing cleanly to fit enclosed nodes
    const boundaryStartX = externalNodes.length > 0 ? (externalNodes.length > 5 ? 540 : 320) : 60;
    let currentBoundaryX = boundaryStartX;

    boundaries.forEach((b) => {
        const children = nodes.filter((n) => boundaryByComponentId.get(n.id)?.boundaryId === b.id);
        const cols = children.length <= 2 ? Math.max(1, children.length) : children.length <= 4 ? 2 : 3;
        const rows = Math.max(1, Math.ceil(children.length / cols));
        const colGap = 275;
        const rowGap = 155;
        const width = Math.max(380, cols * colGap + 70);
        const height = Math.max(260, rows * rowGap + 100);
        const bx = currentBoundaryX;
        const by = 50;

        updates.push({ id: b.id, x: bx, y: by, width, height });

        children.forEach((child, idx) => {
            const col = idx % cols;
            const row = Math.floor(idx / cols);
            updates.push({
                id: child.id,
                x: bx + 45 + col * colGap,
                y: by + 65 + row * rowGap,
            });
        });

        currentBoundaryX += width + 60;
    });

    return updates;
}

export function buildThreatModelMarkdownReport(params: {
    modelName: string;
    projectName?: string;
    methodology: string;
    status?: string;
    components: ThreatModelComponentLike[];
    flows: ThreatModelFlowLike[];
    risks: any[];
    evidenceCode?: string;
}): string {
    const { crossingByFlowId } = detectBoundaryCrossings(params.components, params.flows);
    const boundaries = params.components.filter((c) => parseComponentMeta(c).isBoundary);
    const nodes = params.components.filter((c) => !parseComponentMeta(c).isBoundary);

    let crossingsCount = 0;
    crossingByFlowId.forEach((c) => {
        if (c.crosses) crossingsCount++;
    });

    const mitigatedCount = params.risks.filter(
        (r) => ["mitigated", "closed", "treated", "accepted"].includes(String(r.status || "").toLowerCase()) ||
            (Array.isArray(r.selectedMitigations) && r.selectedMitigations.length > 0)
    ).length;

    const lines: string[] = [
        `# Threat Modeling & Security Architecture Report`,
        ``,
        `- **Threat Model:** ${params.modelName}`,
        `- **Application / Project:** ${params.projectName || "Security Architecture"}`,
        `- **Methodology:** ${params.methodology || "STRIDE"}`,
        `- **Status:** ${params.status || "active"}`,
        `- **Generated:** ${new Date().toISOString()}`,
        ...(params.evidenceCode ? [`- **Evidence Artifact:** \`${params.evidenceCode}\``] : []),
        ``,
        `## Executive Summary`,
        ``,
        `| Metric | Value |`,
        `| --- | --- |`,
        `| Architecture Components | ${nodes.length} |`,
        `| Trust Boundaries | ${boundaries.length} |`,
        `| Data Flows | ${params.flows.length} |`,
        `| Boundary Crossings Detected | ${crossingsCount} |`,
        `| Identified Threats / Risks | ${params.risks.length} |`,
        `| Risks with Mitigations Planned / Applied | ${mitigatedCount} |`,
        ``,
        `## Architecture Components & Trust Boundaries`,
        ``,
        `| Name | Type | Notes |`,
        `| --- | --- | --- |`,
        ...params.components.map((c) => {
            const meta = parseComponentMeta(c);
            return `| ${c.name} | ${c.type} | ${(meta.cleanDescription || "—").replace(/\|/g, "/")} |`;
        }),
        ``,
        `## Data Flows & Boundary Crossings`,
        ``,
        `| Source | Target | Protocol | Encrypted | Boundary Crossing |`,
        `| --- | --- | --- | --- | --- |`,
        ...params.flows.map((f) => {
            const src = params.components.find((c) => c.id === f.sourceComponentId)?.name || `#${f.sourceComponentId}`;
            const tgt = params.components.find((c) => c.id === f.targetComponentId)?.name || `#${f.targetComponentId}`;
            const cross = crossingByFlowId.get(f.id);
            const crossLabel = cross?.crosses
                ? `Yes (${cross.sourceBoundary.boundaryName} -> ${cross.targetBoundary.boundaryName})`
                : "No";
            return `| ${src} | ${tgt} | ${f.protocol || "HTTPS"} | ${f.isEncrypted ? "Yes" : "No (Unencrypted)"} | ${crossLabel} |`;
        }),
        ``,
        `## Threat Findings & Mitigations`,
        ``,
        `| Threat / Risk | Component / Flow | Category | Score (L×I) | Planned Mitigations |`,
        `| --- | --- | --- | --- | --- |`,
        ...params.risks.map((r) => {
            const l = r.likelihood || 3;
            const i = r.impact || 3;
            const score = r.inherentScore || l * i;
            const mits = Array.isArray(r.selectedMitigations) && r.selectedMitigations.length > 0
                ? r.selectedMitigations.join("; ")
                : r.customMitigationPlan || "Pending review";
            return `| ${String(r.title || "").replace(/\|/g, "/")} | ${r.componentName || "Architecture"} | ${r.category || r.threatCategory || "STRIDE"} | ${score} (${l}×${i}) | ${String(mits).replace(/\|/g, "/")} |`;
        }),
        ``,
    ];

    return lines.join("\n");
}

export { formatBoundaryDescription };
