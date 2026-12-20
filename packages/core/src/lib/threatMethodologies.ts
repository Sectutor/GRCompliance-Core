import type { FlowBoundaryCrossing, ThreatModelComponentLike, ThreatModelFlowLike } from "./threatDragonSync";
import { inferAiGovernanceMetadata, isAiComponentType } from "./aiThreatModeling";

export type ThreatMethodologyId =
    | "STRIDE"
    | "PASTA"
    | "LINDDUN"
    | "STRIDE+LINDDUN"
    | "COMBINED"
    | "OWASP_LLM"
    | "OWASP_AGENTIC"
    | "MITRE_ATLAS"
    | "AI_COMBINED"
    | "MITRE_ATTACK"
    | "ATTACK_TREES"
    | "VAST"
    | "OCTAVE_ALLEGRO"
    | "NIST_800_154"
    | "TRIKE"
    | "STRIDE_DREAD"
    | "PLOT4AI"
    | "MAESTRO"
    | "STRIDE_AI"
    | "GOOGLE_SAIF"
    | "NIST_AI_100_2"
    | "OWASP_AISVS";

export interface ThreatMethodologyDescriptor {
    id: ThreatMethodologyId;
    name: string;
    shortLabel: string;
    group: "Core" | "Enterprise & Risk" | "Adversarial & Attack" | "Authorization & Data" | "AI & Privacy";
    description: string;
    complianceFrameworks: string[];
    interactiveTool?: "PASTA_STAGES" | "ATTACK_TREE" | "TRIKE_MATRIX" | "DREAD_SCORING";
}

export const THREAT_METHODOLOGY_CATALOG: ThreatMethodologyDescriptor[] = [
    {
        id: "STRIDE",
        name: "STRIDE (Microsoft Security-Centric)",
        shortLabel: "STRIDE",
        group: "Core",
        description: "Evaluates Spoofing, Tampering, Repudiation, Information Disclosure, Denial of Service, and Elevation of Privilege.",
        complianceFrameworks: ["ISO 27001", "SOC 2", "OWASP ASVS"],
    },
    {
        id: "PASTA",
        name: "PASTA (7-Stage Risk & Attack Simulation)",
        shortLabel: "PASTA",
        group: "Enterprise & Risk",
        description: "7-stage risk-centric process aligning business objectives, threat actors, attack simulation trees, and compliance impact.",
        complianceFrameworks: ["ISO 27005", "PCI-DSS", "SOC 2"],
        interactiveTool: "PASTA_STAGES",
    },
    {
        id: "LINDDUN",
        name: "LINDDUN (Privacy Threat Modeling)",
        shortLabel: "LINDDUN",
        group: "AI & Privacy",
        description: "Identifies Linkability, Identifiability, Non-repudiation, Detectability, Disclosure, Unawareness, and Non-compliance.",
        complianceFrameworks: ["GDPR Art. 35 DPIA", "ISO 27701"],
    },
    {
        id: "STRIDE+LINDDUN",
        name: "STRIDE + LINDDUN (Security & Privacy)",
        shortLabel: "STRIDE + LINDDUN",
        group: "Core",
        description: "Combines security engineering threat analysis with GDPR privacy threat modeling.",
        complianceFrameworks: ["ISO 27001", "ISO 27701", "GDPR"],
    },
    {
        id: "COMBINED",
        name: "Combined Suite (STRIDE + LINDDUN + PASTA)",
        shortLabel: "Combined",
        group: "Enterprise & Risk",
        description: "Full enterprise security, privacy, and 7-stage business impact analysis in one model.",
        complianceFrameworks: ["ISO 27001", "GDPR", "NIS2"],
        interactiveTool: "PASTA_STAGES",
    },
    {
        id: "MITRE_ATTACK",
        name: "MITRE ATT&CK & CAPEC (Adversary TTPs)",
        shortLabel: "MITRE ATT&CK",
        group: "Adversarial & Attack",
        description: "Maps concrete ATT&CK Tactics/Techniques and CAPEC attack patterns to exposed architecture surfaces and lateral flows.",
        complianceFrameworks: ["ISO 27001 A.5.7", "NIS2", "SOC 2"],
    },
    {
        id: "ATTACK_TREES",
        name: "Attack Trees (Goal-Driven AND/OR Paths)",
        shortLabel: "Attack Trees",
        group: "Adversarial & Attack",
        description: "Models root attacker goals, AND/OR prerequisite sub-paths, exploit cost, and minimum defensive cut-sets.",
        complianceFrameworks: ["ISO 27005", "NIST CSF", "IEC 62443"],
        interactiveTool: "ATTACK_TREE",
    },
    {
        id: "VAST",
        name: "VAST (Agile Application & Operational)",
        shortLabel: "VAST Agile",
        group: "Enterprise & Risk",
        description: "Separates developer Application process-flow threats from SRE/SecOps Operational infrastructure threats.",
        complianceFrameworks: ["DevSecOps", "SOC 2", "ISO 27001"],
    },
    {
        id: "OCTAVE_ALLEGRO",
        name: "OCTAVE Allegro (Information Assets & Containers)",
        shortLabel: "OCTAVE Allegro",
        group: "Enterprise & Risk",
        description: "Traces critical information assets across Technical, Physical, and People/Vendor containers for organizational resilience.",
        complianceFrameworks: ["ISO 27005", "NIS2", "DORA"],
    },
    {
        id: "NIST_800_154",
        name: "NIST SP 800-154 & 800-30 (Data-Centric)",
        shortLabel: "NIST 800-154",
        group: "Authorization & Data",
        description: "Models Data at Rest, in Transit, and in Use with formal NIST 800-53 control families and CSF 2.0 alignment.",
        complianceFrameworks: ["NIST 800-53", "FedRAMP", "FISMA", "NIST CSF"],
    },
    {
        id: "TRIKE",
        name: "Trike (Risk-Based CRUD Authorization Matrix)",
        shortLabel: "Trike CRUD",
        group: "Authorization & Data",
        description: "Audits Actor × Asset Create/Read/Update/Delete privileges to pinpoint confused-deputy and Elevation of Privilege gaps.",
        complianceFrameworks: ["SOC 2 CC6", "ISO 27001 A.5.15", "OWASP ASVS"],
        interactiveTool: "TRIKE_MATRIX",
    },
    {
        id: "STRIDE_DREAD",
        name: "STRIDE-per-Interaction + DREAD Quantitative",
        shortLabel: "STRIDE + DREAD",
        group: "Core",
        description: "Evaluates threats per Source -> Target data flow edge with quantitative DREAD (Damage, Reproducibility, Exploitability, Affected Users, Discoverability) triage.",
        complianceFrameworks: ["OWASP ASVS", "ISO 27001", "PCI-DSS"],
        interactiveTool: "DREAD_SCORING",
    },
    {
        id: "OWASP_LLM",
        name: "OWASP LLM Top 10 (AI / RAG Security)",
        shortLabel: "OWASP LLM",
        group: "AI & Privacy",
        description: "Targets prompt injection, RAG embedding leakage, excessive agency, model supply chain, and unbounded token spend.",
        complianceFrameworks: ["NIST AI RMF", "EU AI Act Art. 15", "ISO 42001"],
    },
    {
        id: "OWASP_AGENTIC",
        name: "OWASP Agentic AI (ASI01-ASI10 & MCP)",
        shortLabel: "OWASP Agentic",
        group: "AI & Privacy",
        description: "Targets autonomous agent goal hijack, MCP tool poisoning, delegated privilege abuse, and long-term memory poisoning.",
        complianceFrameworks: ["EU AI Act Art. 14", "NIST AI 600-1", "ISO 42001"],
    },
    {
        id: "MITRE_ATLAS",
        name: "MITRE ATLAS (Adversarial ML & MLOps)",
        shortLabel: "MITRE ATLAS",
        group: "AI & Privacy",
        description: "Covers adversarial evasion, training corpus poisoning, backdoored weights, and model extraction via API.",
        complianceFrameworks: ["NIST AI RMF", "EU AI Act Art. 10/15"],
    },
    {
        id: "PLOT4AI",
        name: "PLOT4AI (8 Holistic AI Hazard Cards)",
        shortLabel: "PLOT4AI",
        group: "AI & Privacy",
        description: "Evaluates AI systems across Technique, Accessibility, Identifiability, Unawareness, Ethics, Non-Compliance, Safety, and Security.",
        complianceFrameworks: ["EU AI Act FRIA", "GDPR", "ISO 42001"],
    },
    {
        id: "MAESTRO",
        name: "CSA MAESTRO (7-Layer Agentic AI Threat Model)",
        shortLabel: "CSA MAESTRO",
        group: "AI & Privacy",
        description: "7-layer Cloud Security Alliance threat model for agentic & multi-agent AI: Foundation Models, Data Operations, Agent Frameworks, Deployment Infra, Evaluation & Guardrails, Inter-Agent Orchestration, and Agent Ecosystem.",
        complianceFrameworks: ["CSA MAESTRO", "OWASP Agentic", "EU AI Act Art. 14/15", "NIST AI RMF"],
    },
    {
        id: "STRIDE_AI",
        name: "Microsoft STRIDE-AI (STRIDE for AI & Agents)",
        shortLabel: "STRIDE-AI",
        group: "AI & Privacy",
        description: "Maps Microsoft's 6 STRIDE threat categories directly onto LLMs, RAG pipelines, ML models, and autonomous tool-calling agents.",
        complianceFrameworks: ["Microsoft SFI", "OWASP LLM", "ISO 42001", "ISO 27001"],
    },
    {
        id: "GOOGLE_SAIF",
        name: "Google SAIF (Secure AI Framework)",
        shortLabel: "Google SAIF",
        group: "AI & Privacy",
        description: "Lifecycle security threat modeling & control mapping across data supply chain, model serving, automated defenses, continuous monitoring, and agent orchestration.",
        complianceFrameworks: ["Google SAIF", "NIST AI RMF", "SOC 2", "ISO 42001"],
    },
    {
        id: "NIST_AI_100_2",
        name: "NIST AI 100-2 (Adversarial ML Taxonomy)",
        shortLabel: "NIST AI 100-2",
        group: "AI & Privacy",
        description: "U.S. NIST Adversarial Machine Learning taxonomy covering evasion, poisoning, privacy/extraction, generative prompt abuse, and agentic attacks by lifecycle stage.",
        complianceFrameworks: ["NIST AI 100-2", "NIST AI RMF", "FedRAMP AI", "EO 14110"],
    },
    {
        id: "OWASP_AISVS",
        name: "OWASP AISVS (AI Security Verification Standard)",
        shortLabel: "OWASP AISVS",
        group: "AI & Privacy",
        description: "Testable security verification requirements for AI apps covering training data governance, prompt/input validation, model weight security, output handling, agent identity, MCP sandboxing, and red-teaming.",
        complianceFrameworks: ["OWASP AISVS", "OWASP LLM", "EU AI Act", "ISO 42001"],
    },
    {
        id: "AI_COMBINED",
        name: "AI Full Governance Suite (LLM + Agentic + ATLAS + MAESTRO + PLOT4AI + STRIDE)",
        shortLabel: "AI Full Suite",
        group: "AI & Privacy",
        description: "Comprehensive AI technical, adversarial, agentic, safety, ethics, and privacy evaluation.",
        complianceFrameworks: ["EU AI Act", "NIST AI RMF", "ISO 42001", "ISO 27001"],
    },
];

export const ALL_SUPPORTED_METHODOLOGIES = THREAT_METHODOLOGY_CATALOG.map((m) => m.id);

export function getMethodologyDescriptor(id?: string | null): ThreatMethodologyDescriptor | undefined {
    const upper = String(id || "STRIDE").toUpperCase();
    return THREAT_METHODOLOGY_CATALOG.find((m) => m.id === upper);
}

// --- DREAD Quantitative Helpers ---
export interface DreadScore {
    damage: number;
    reproducibility: number;
    exploitability: number;
    affectedUsers: number;
    discoverability: number;
}

export function computeDreadMetrics(d: DreadScore): {
    average: number;
    band: "Critical" | "High" | "Medium" | "Low";
    likelihood: number;
    impact: number;
} {
    const clamp10 = (n: number) => Math.max(1, Math.min(10, Math.round(Number(n) || 5)));
    const dmg = clamp10(d.damage);
    const rep = clamp10(d.reproducibility);
    const exp = clamp10(d.exploitability);
    const aff = clamp10(d.affectedUsers);
    const dis = clamp10(d.discoverability);

    const avg = Number(((dmg + rep + exp + aff + dis) / 5).toFixed(1));
    const band = avg >= 8.0 ? "Critical" : avg >= 6.0 ? "High" : avg >= 3.5 ? "Medium" : "Low";
    const likelihood = Math.max(1, Math.min(5, Math.ceil((rep + exp + dis) / 6)));
    const impact = Math.max(1, Math.min(5, Math.ceil((dmg + aff) / 4)));
    return { average: avg, band, likelihood, impact };
}

export function defaultDreadForCategory(category?: string, likelihood = 3, impact = 3): DreadScore {
    const l2 = Math.max(1, Math.min(10, likelihood * 2));
    const i2 = Math.max(1, Math.min(10, impact * 2));
    const cat = String(category || "").toLowerCase();
    return {
        damage: i2,
        reproducibility: l2,
        exploitability: cat.includes("spoof") || cat.includes("tamper") || cat.includes("injection") ? Math.min(10, l2 + 1) : l2,
        affectedUsers: i2,
        discoverability: cat.includes("client") || cat.includes("web") || cat.includes("disclosure") ? Math.min(10, l2 + 1) : Math.max(3, l2 - 1),
    };
}

// --- Attack Tree Types & Path Analyzer ---
export interface AttackTreeNode {
    id: string;
    label: string;
    gate: "AND" | "OR" | "LEAF";
    cost: "Low" | "Medium" | "High";
    mitigated: boolean;
    control?: string;
    children?: AttackTreeNode[];
}

export interface AttackTreeData {
    rootGoal: string;
    root: AttackTreeNode;
}

export interface AttackPathEvaluation {
    feasible: boolean;
    lowestCostLabel: "Low" | "Medium" | "High" | "Blocked";
    totalUnmitigatedLeaves: number;
    unmitigatedLeafLabels: string[];
}

export function evaluateAttackTree(node: AttackTreeNode): AttackPathEvaluation {
    const costRank: Record<string, number> = { Low: 1, Medium: 2, High: 3 };
    const children = node.children || [];
    if (node.gate === "LEAF" || children.length === 0) {
        if (node.mitigated) {
            return { feasible: false, lowestCostLabel: "Blocked", totalUnmitigatedLeaves: 0, unmitigatedLeafLabels: [] };
        }
        return {
            feasible: true,
            lowestCostLabel: node.cost || "Medium",
            totalUnmitigatedLeaves: 1,
            unmitigatedLeafLabels: [node.label],
        };
    }

    const childEvals = children.map(evaluateAttackTree);
    const allUnmitigated = childEvals.flatMap((c) => c.unmitigatedLeafLabels);

    if (node.gate === "AND") {
        const feasible = childEvals.every((c) => c.feasible);
        if (!feasible) {
            return { feasible: false, lowestCostLabel: "Blocked", totalUnmitigatedLeaves: allUnmitigated.length, unmitigatedLeafLabels: allUnmitigated };
        }
        const hardest = childEvals.reduce<"Low" | "Medium" | "High">((acc, c) => {
            if (c.lowestCostLabel === "Blocked") return acc;
            return costRank[c.lowestCostLabel] > costRank[acc] ? c.lowestCostLabel : acc;
        }, "Low");
        return { feasible: true, lowestCostLabel: hardest, totalUnmitigatedLeaves: allUnmitigated.length, unmitigatedLeafLabels: allUnmitigated };
    }

    // OR gate
    const feasibleChildren = childEvals.filter((c) => c.feasible);
    if (feasibleChildren.length === 0) {
        return { feasible: false, lowestCostLabel: "Blocked", totalUnmitigatedLeaves: 0, unmitigatedLeafLabels: [] };
    }
    const easiest = feasibleChildren.reduce<"Low" | "Medium" | "High">((acc, c) => {
        if (c.lowestCostLabel === "Blocked") return acc;
        return costRank[c.lowestCostLabel] < costRank[acc] ? c.lowestCostLabel : acc;
    }, "High");
    return { feasible: true, lowestCostLabel: easiest, totalUnmitigatedLeaves: allUnmitigated.length, unmitigatedLeafLabels: allUnmitigated };
}

export function buildDefaultAttackTree(modelName: string, components: ThreatModelComponentLike[]): AttackTreeData {
    const highValueTarget =
        components.find((c) => /db|vault|store|vector|llm|registry|api/i.test(c.type || ""))?.name || "Core Application Data";
    const entrySurface =
        components.find((c) => /web|mobile|actor|gateway|external/i.test(c.type || ""))?.name || "External Ingress";
    return {
        rootGoal: `Compromise ${highValueTarget} in ${modelName || "System"}`,
        root: {
            id: "root",
            label: `Exfiltrate or Tamper with ${highValueTarget}`,
            gate: "OR",
            cost: "Medium",
            mitigated: false,
            children: [
                {
                    id: "b1",
                    label: `Exploit ${entrySurface} Trust Boundary`,
                    gate: "AND",
                    cost: "Low",
                    mitigated: false,
                    children: [
                        { id: "l1", label: `Bypass input validation / WAF on ${entrySurface}`, gate: "LEAF", cost: "Low", mitigated: false, control: "WAF + Strict Schema Validation" },
                        { id: "l2", label: `Pivot across internal boundary into ${highValueTarget}`, gate: "LEAF", cost: "Medium", mitigated: false, control: "mTLS + Least-Privilege Network Policy" },
                    ],
                },
                {
                    id: "b2",
                    label: "Compromise Identity / Credential Plane",
                    gate: "OR",
                    cost: "Medium",
                    mitigated: false,
                    children: [
                        { id: "l3", label: "Reuse leaked long-lived API keys or OAuth tokens", gate: "LEAF", cost: "Low", mitigated: false, control: "Short-lived OIDC tokens + Secret Scanning" },
                        { id: "l4", label: "Escalate privileges via misconfigured RBAC role", gate: "LEAF", cost: "Medium", mitigated: false, control: "Deny-by-default RBAC + Periodic Access Review" },
                    ],
                },
            ],
        },
    };
}

// --- Trike CRUD Matrix Types & Analyzer ---
export interface TrikeMatrixRow {
    actor: string;
    asset: string;
    create: boolean;
    read: boolean;
    update: boolean;
    delete: boolean;
    intended: boolean;
}

export type TrikeMatrixData = TrikeMatrixRow[];

export function buildDefaultTrikeMatrix(components: ThreatModelComponentLike[]): TrikeMatrixData {
    const actors = components.filter((c) => /actor|client|external|user|agent/i.test(c.type || "")).map((c) => c.name);
    const assets = components
        .filter((c) => /database|store|warehouse|vector|api|microservice|llm|registry/i.test(c.type || ""))
        .map((c) => c.name);
    const effActors = actors.length > 0 ? actors.slice(0, 4) : ["End User", "Admin", "External Service"];
    const effAssets = assets.length > 0 ? assets.slice(0, 5) : ["Core API", "Primary Database"];
    const rows: TrikeMatrixData = [];
    for (const actor of effActors) {
        const isExternalOrUser = /user|client|external|actor|cust/i.test(actor);
        for (const asset of effAssets) {
            rows.push({
                actor,
                asset,
                create: true,
                read: true,
                update: !isExternalOrUser || /api/i.test(asset),
                delete: !isExternalOrUser,
                intended: !(/external/i.test(actor) && /db|database|vault|store/i.test(asset)),
            });
        }
    }
    return rows;
}

// --- Expanded Rulebook ---
export interface MethodologyThreatRule {
    title: string;
    category: string;
    description: string;
    explanation: string;
    likelihood?: number;
    impact?: number;
    mitigations: string[];
    metadata?: Record<string, string>;
}

export const EXPANDED_PASTA_RULES: Record<string, MethodologyThreatRule[]> = {
    API: [
        {
            title: "PASTA: Business Logic Bypass & Revenue Leakage",
            category: "Business Impact",
            description: "Attackers manipulate API state transitions (pricing, quotas, workflow approvals) to cause direct revenue or SLA loss.",
            explanation: "Stage I/VII PASTA analysis links technical parameter tampering on API endpoints directly to measurable business fraud and contractual SLA penalties.",
            likelihood: 4,
            impact: 5,
            mitigations: ["Enforce server-side state machine invariants", "Bind authorization to business transaction owner", "Alert on anomalous order/quota velocity"],
        },
    ],
    "API Gateway": [
        {
            title: "PASTA: Unmetered Public Ingress & Cloud Spend Spike",
            category: "Business Impact",
            description: "Lack of tiered rate-limiting on API Gateway enables automated scraping and infrastructure cost inflation.",
            explanation: "Sustained abuse degrades paying-customer latency and inflates autoscaling / egress spend.",
            likelihood: 4,
            impact: 4,
            mitigations: ["Per-tenant token bucket rate limits", "WAF bot mitigation", "Billing anomaly circuit breakers"],
        },
    ],
    Microservice: [
        {
            title: "PASTA: Lateral Trust Abuse Across Internal Services",
            category: "Business Impact",
            description: "Compromise of a single low-tier Microservice permits lateral replay against high-value core services.",
            explanation: "PASTA attack simulation traces blast radius from peripheral worker services to crown-jewel financial/PII tiers.",
            likelihood: 3,
            impact: 5,
            mitigations: ["Zero-trust mTLS SPIFFE workload identities", "Fine-grained service-to-service authorization policy"],
        },
    ],
    "Identity Provider": [
        {
            title: "PASTA: Organization-Wide Account Takeover via SSO Misconfiguration",
            category: "Compliance Impact",
            description: "Weak claim validation or IdP token theft compromises all downstream enterprise tenants simultaneously.",
            explanation: "Complete loss of authentication integrity triggers mandatory GDPR/NIS2 breach notifications and customer churn.",
            likelihood: 3,
            impact: 5,
            mitigations: ["Phishing-resistant FIDO2/WebAuthn MFA", "Strict OIDC issuer/audience validation", "Short-lived refresh rotation"],
        },
    ],
    "LLM Model": [
        {
            title: "PASTA: Brand & Regulatory Liability from Harmful Autonomous Output",
            category: "Compliance Impact",
            description: "Unconstrained LLM Model hallucinations or biased outputs create legal liability under EU AI Act / consumer protection law.",
            explanation: "Connects technical model steering risks directly to reputational, legal, and AI Act conformity penalties.",
            likelihood: 4,
            impact: 4,
            mitigations: ["Output policy guardrails", "Citation grounding checks", "Human review for regulated decisions"],
        },
    ],
};

export const MITRE_ATTACK_RULES: Record<string, MethodologyThreatRule[]> = {
    "Web Client": [
        {
            title: "ATT&CK T1189 / CAPEC-63: Drive-By & Client-Side Script Execution",
            category: "Initial Access",
            description: "Malicious third-party JS dependencies or XSS compromise browser sessions on Web Client.",
            explanation: "MITRE ATT&CK T1189 (Drive-by Compromise) paired with CAPEC-63 harvests session tokens and steals customer inputs.",
            likelihood: 4,
            impact: 4,
            mitigations: ["Strict Content-Security-Policy (nonces) + Subresource Integrity (SRI)", "HttpOnly/SameSite cookies"],
            metadata: { tacticId: "TA0001", techniqueId: "T1189", capecId: "CAPEC-63" },
        },
    ],
    API: [
        {
            title: "ATT&CK T1190 / CAPEC-66: Exploit Public-Facing API Endpoint",
            category: "Initial Access",
            description: "Injection, BOLA/IDOR, or deserialization flaws on API allow initial unauthorized execution.",
            explanation: "Publicly reachable APIs remain top initial-access vectors under ATT&CK TA0001 -> T1190.",
            likelihood: 4,
            impact: 5,
            mitigations: ["Object-level authorization checks on every handler", "Schema validation & parameterized queries", "DAST/SAST in CI"],
            metadata: { tacticId: "TA0001", techniqueId: "T1190", capecId: "CAPEC-66" },
        },
    ],
    "Identity Provider": [
        {
            title: "ATT&CK T1078 / T1110 / CAPEC-114: Valid Accounts & Credential Stuffing",
            category: "Credential Access",
            description: "Adversaries leverage leaked credentials or brute force against Identity Provider to assume legitimate identities.",
            explanation: "T1078 enables stealthy access without malware; CAPEC-114 targets reusable passwords.",
            likelihood: 4,
            impact: 5,
            mitigations: ["Enforce FIDO2 MFA + leaked password blocking", "Impossible-travel & brute-force lockouts"],
            metadata: { tacticId: "TA0006", techniqueId: "T1078", capecId: "CAPEC-114" },
        },
    ],
    Database: [
        {
            title: "ATT&CK T1005 / T1486 / CAPEC-7: Data Staged Encryption & Exfiltration",
            category: "Impact",
            description: "Adversary dumps sensitive tables from Database (T1005) or deploys ransomware encryption (T1486).",
            explanation: "Unsegmented DB access exposes bulk customer records and threatens business continuity.",
            likelihood: 3,
            impact: 5,
            mitigations: ["Private VPC isolation + column-level encryption", "Immutable point-in-time backups + query anomaly alerts"],
            metadata: { tacticId: "TA0040", techniqueId: "T1486", capecId: "CAPEC-7" },
        },
    ],
    Container: [
        {
            title: "ATT&CK T1611 / CAPEC-64: Escape to Host from Privileged Container",
            category: "Privilege Escalation",
            description: "Exploiting mounted host sockets or excessive Linux capabilities lets attackers break out of Container isolation.",
            explanation: "ATT&CK Containers Matrix T1611 turns an app RCE into full cluster node compromise.",
            likelihood: 3,
            impact: 5,
            mitigations: ["Run rootless non-privileged containers", "Drop ALL capabilities + Pod Security Standards Restricted"],
            metadata: { tacticId: "TA0004", techniqueId: "T1611", capecId: "CAPEC-64" },
        },
    ],
    "Object Storage": [
        {
            title: "ATT&CK T1530: Data Exfiltration from Cloud Storage Bucket",
            category: "Collection",
            description: "Over-permissive IAM roles or misconfigured bucket policies expose sensitive files on Object Storage.",
            explanation: "T1530 targets S3/Blob storage for backups, exports, and credentials.",
            likelihood: 4,
            impact: 4,
            mitigations: ["Block public bucket access at account level", "KMS CMK encryption + CloudTrail S3 data events"],
            metadata: { tacticId: "TA0009", techniqueId: "T1530", capecId: "CAPEC-115" },
        },
    ],
};

export const VAST_RULES: Record<string, MethodologyThreatRule[]> = {
    "Web Client": [{ title: "VAST [Application]: Client State & CORS Boundary Exposure", category: "Application View", description: "Unsafe CORS rules or client-side secret storage expose user sessions in agile releases.", explanation: "VAST Application view ties sprint UI changes to concrete browser security checks.", likelihood: 3, impact: 4, mitigations: ["Explicit CORS origin allowlist", "Automated SPA security header tests"] }],
    API: [{ title: "VAST [Application]: Missing Schema Contract & Auth Regression Across Sprints", category: "Application View", description: "Rapid microservice releases introduce unauthenticated routes or mass-assignment on API.", explanation: "Automated API contract validation prevents agile sprint regressions.", likelihood: 4, impact: 4, mitigations: ["OpenAPI schema strict validation", "Default-deny auth middleware verified by CI"] }],
    Container: [{ title: "VAST [Operational]: Unpatched Base Image & Cluster Egress Exposure", category: "Operational View", description: "Stale OS packages or unrestricted egress on Container runtime aid post-exploitation.", explanation: "VAST Operational view isolates infrastructure controls owned by SRE/Platform teams.", likelihood: 4, impact: 4, mitigations: ["Distroless signed base images", "Kubernetes Egress NetworkPolicies"] }],
    Database: [{ title: "VAST [Operational]: Excessive DBA / Service Account Privileges on Database", category: "Operational View", description: "Shared DB credentials across microservices violate operational least privilege.", explanation: "Operational separation ensures a compromised app cannot drop schemas or read cross-service tables.", likelihood: 3, impact: 5, mitigations: ["Per-service IAM DB auth", "Secrets rotation via KMS/Vault"] }],
};

export const OCTAVE_ALLEGRO_RULES: Record<string, MethodologyThreatRule[]> = {
    Database: [{ title: "OCTAVE [Technical Container]: Crown-Jewel Information Asset Loss", category: "Information Asset Risk", description: "Sensitive customer/financial records inside Database container face unauthorized disclosure or unavailability.", explanation: "OCTAVE Allegro prioritizes impact areas (Reputation, Financial, Productivity, Legal Fines) for critical data containers.", likelihood: 3, impact: 5, mitigations: ["Classify data container criticality", "Backup & encryption SLA verification"] }],
    "Object Storage": [{ title: "OCTAVE [Technical Container]: Unindexed Sensitive Documents in File Container", category: "Information Asset Risk", description: "PII/contracts stored in Object Storage accumulate without retention or DLP enforcement.", explanation: "Shadow files create compounding breach exposure under GDPR/NIS2.", likelihood: 4, impact: 4, mitigations: ["Automated DLP classification", "Lifecycle retention purge policies"] }],
    Actor: [{ title: "OCTAVE [People Container]: Social Engineering / Insider Mishandling of Information Asset", category: "Information Asset Risk", description: "Privileged personnel export or leak sensitive data outside approved workflows.", explanation: "People containers remain primary custodians of business information assets.", likelihood: 3, impact: 4, mitigations: ["Role-based security awareness training", "Egress DLP & least-privilege access reviews"] }],
    "External Service": [{ title: "OCTAVE [Vendor Container]: Third-Party SaaS Subprocessor Compromise", category: "Supply Chain Risk", description: "External partner holding synchronized company assets suffers a breach or outage.", explanation: "OCTAVE links information asset risk directly to vendor continuity and DPA terms.", likelihood: 3, impact: 4, mitigations: ["SOC 2 / ISO 27001 vendor verification", "Data minimization on outbound syncs"] }],
};

export const NIST_800_154_RULES: Record<string, MethodologyThreatRule[]> = {
    Database: [{ title: "NIST 800-154 [Data at Rest]: Inadequate Cryptographic Key & Storage Separation", category: "Information Disclosure", description: "Stored sensitive records lack envelope encryption separation or audit logging on Database (NIST 800-53 SC-28 / AU-2).", explanation: "Data-centric modeling verifies protections across storage media, backup copies, and key custodianship.", likelihood: 3, impact: 5, mitigations: ["SC-28: FIPS-140-3 AES-256 encryption with isolated KMS", "AU-2: Immutable read/export audit logs"], metadata: { csfFunction: "Protect", nistControl: "SC-28 / AU-2" } }],
    API: [{ title: "NIST 800-154 [Data in Use]: Unvalidated Deserialization & Memory Leakage on API", category: "Tampering", description: "Sensitive data processed in active API memory risks injection or debug/log leakage (NIST 800-53 SI-10 / SI-11).", explanation: "Tracks how sensitive data behaves while actively parsed and logged during execution.", likelihood: 4, impact: 4, mitigations: ["SI-10: Strict schema validation", "SI-11: Redact PII/tokens from application & APM logs"], metadata: { csfFunction: "Protect", nistControl: "SI-10 / SI-11" } }],
    "API Gateway": [{ title: "NIST 800-154 [Data in Transit]: TLS Downgrade or Header Stripping on Gateway", category: "Information Disclosure", description: "Transit telemetry or auth headers passing API Gateway risk downgrade/injection (NIST 800-53 SC-8).", explanation: "Verifies end-to-end confidentiality & integrity protections for data in motion.", likelihood: 3, impact: 4, mitigations: ["SC-8: Enforce TLS 1.3 + HSTS", "Signed internal identity assertions"], metadata: { csfFunction: "Protect", nistControl: "SC-8" } }],
    "Identity Provider": [{ title: "NIST 800-154 [Access Control]: Insufficient Assurance Level on Federated Assertions", category: "Spoofing", description: "Federation path lacks phishing-resistant AAL2/AAL3 verification (NIST 800-53 IA-2 / AC-3).", explanation: "Ensures data access decisions match NIST 800-63 identity assurance levels.", likelihood: 3, impact: 5, mitigations: ["IA-2: MFA required for privileged data flows", "AC-3: Enforce RBAC/ABAC claims"], metadata: { csfFunction: "Identify", nistControl: "IA-2 / AC-3" } }],
};

export const PLOT4AI_RULES: Array<{
    card: string;
    title: string;
    category: string;
    description: string;
    explanation: string;
    aiRmfCategory: "Govern" | "Map" | "Measure" | "Manage";
    euAiActArticle: string;
    likelihood: number;
    impact: number;
    mitigations: string[];
}> = [
    { card: "1. Technique & Processes", title: "PLOT4AI [Technique]: Automation Bias & Missing Confidence Fallback", category: "Tampering", description: "Operators rubber-stamp AI outputs without confidence calibration or deterministic fallback workflows.", explanation: "Evaluates operational governance of AI accuracy drift and human review friction.", aiRmfCategory: "Measure", euAiActArticle: "Art. 14 & Art. 15 Accuracy", likelihood: 4, impact: 4, mitigations: ["Display uncertainty/citation scores", "Enforce deterministic fallback paths on low confidence"] },
    { card: "2. Accessibility", title: "PLOT4AI [Accessibility]: Demographic & Linguistic Performance Disparity", category: "Compliance Impact", description: "Model exhibits degraded accuracy across non-primary languages, dialects, or accessibility assistive inputs.", explanation: "Checks equitable reliability before deployment across affected user populations.", aiRmfCategory: "Map", euAiActArticle: "Art. 10 Bias Examination", likelihood: 3, impact: 4, mitigations: ["Disaggregated evaluation benchmarks across user groups", "Accessible fallback UI channels"] },
    { card: "3. Identifiability & Linkability", title: "PLOT4AI [Identifiability]: Re-Identification via Embedding & Inference Memorization", category: "Information Disclosure", description: "Model completions or vector retrievals correlate quasi-identifiers to re-identify individuals.", explanation: "Connects GDPR linkability risks directly to RAG/LLM memory behavior.", aiRmfCategory: "Map", euAiActArticle: "Art. 10 Privacy & GDPR", likelihood: 4, impact: 4, mitigations: ["PII redaction prior to indexing/training", "Differential privacy & k-anonymity output filters"] },
    { card: "4. Unawareness", title: "PLOT4AI [Unawareness]: Lack of AI Disclosure & Decision Explainability", category: "Privacy", description: "End users are unaware they are interacting with an AI system or cannot inspect how an automated recommendation was formed.", explanation: "Addresses EU AI Act Art. 50 transparency obligations and LINDDUN unawareness.", aiRmfCategory: "Govern", euAiActArticle: "Art. 50 Transparency", likelihood: 4, impact: 3, mitigations: ["Explicit UI disclosure banner + AI watermarking", "Provide human-readable source citations & appeal paths"] },
    { card: "5. Ethics & Human Rights", title: "PLOT4AI [Ethics]: Discriminatory Profiling or Manipulative Steering", category: "Compliance Impact", description: "Autonomous AI decisioning reinforces historical proxy bias affecting credit, HR, or safety rights.", explanation: "Core input into EU AI Act Fundamental Rights Impact Assessment (FRIA).", aiRmfCategory: "Govern", euAiActArticle: "Art. 27 FRIA & Annex III", likelihood: 3, impact: 5, mitigations: ["Remove protected proxy features", "Complete Fundamental Rights Impact Assessment (FRIA) prior to go-live"] },
    { card: "6. Non-Compliance", title: "PLOT4AI [Non-Compliance]: Unverified Training Data Lineage & IP/GDPR Provenance", category: "Compliance Impact", description: "Lack of dataset provenance documentation creates copyright, GDPR lawful-basis, and AI Act Annex IV violations.", explanation: "Auditors require traceable data bills of materials (AI-BOM) and model cards.", aiRmfCategory: "Govern", euAiActArticle: "Art. 11 Technical Documentation", likelihood: 3, impact: 4, mitigations: ["Maintain AI-BOM & dataset lineage registry", "Publish up-to-date Model Card & EU database metadata"] },
    { card: "7. Safety", title: "PLOT4AI [Safety]: Confident Hallucinations Causing Real-World Harm", category: "Business Impact", description: "Fluently fabricated legal, medical, financial, or operational instructions cause downstream damage.", explanation: "Evaluates catastrophic failure impact beyond purely cyber confidentiality.", aiRmfCategory: "Manage", euAiActArticle: "Art. 9 & Art. 15 Safety", likelihood: 4, impact: 5, mitigations: ["Strict RAG citation grounding", "Prohibit unreviewed autonomous execution in high-risk contexts"] },
    { card: "8. Security", title: "PLOT4AI [Security]: Adversarial Evasion & Indirect Prompt Injection", category: "Tampering", description: "Crafted adversarial prompts or poisoned context hijack the AI pipeline's safety guardrails.", explanation: "Completes the holistic PLOT4AI octagon alongside technical AI hardening.", aiRmfCategory: "Measure", euAiActArticle: "Art. 15 Cybersecurity", likelihood: 5, impact: 4, mitigations: ["Prompt Guardrails & output schema validation", "Continuous adversarial red-teaming"] },
];

// --- CSA MAESTRO (7-Layer Agentic AI Threat Modeling) ---
export const MAESTRO_LAYER_RULES: Array<{
    layer: string;
    title: string;
    category: string;
    description: string;
    explanation: string;
    aiRmfCategory: "Govern" | "Map" | "Measure" | "Manage";
    euAiActArticle: string;
    likelihood: number;
    impact: number;
    mitigations: string[];
}> = [
    { layer: "L1: Foundation Models", title: "MAESTRO L1 [Foundation Models]: Model Backdoors, Jailbreaks & Weight Poisoning", category: "Tampering", description: "Base or fine-tuned foundation models exhibit sleeper triggers, adversarial jailbreaks, or unauthorized model weight extraction.", explanation: "MAESTRO Layer 1 evaluates integrity, provenance, and adversarial resilience of underlying LLMs.", aiRmfCategory: "Measure", euAiActArticle: "Art. 15 Cybersecurity & Robustness", likelihood: 4, impact: 5, mitigations: ["Verify model checksums & signed safetensors provenance", "Run automated jailbreak & red-team suites before promotion"] },
    { layer: "L2: Data Operations", title: "MAESTRO L2 [Data Operations]: RAG Vector Poisoning & Indirect Prompt Injection", category: "Tampering", description: "Malicious instructions embedded in ingested documents or vector indices hijack downstream agent reasoning and leak cross-tenant context.", explanation: "MAESTRO Layer 2 covers RAG pipelines, embeddings, fine-tuning corpora, and tenant data isolation.", aiRmfCategory: "Map", euAiActArticle: "Art. 10 Data Governance", likelihood: 5, impact: 5, mitigations: ["Enforce tenant-scoped vector metadata ACLs on every retrieval", "Sanitize & quarantine untrusted ingested documents before indexing"] },
    { layer: "L3: Agent Frameworks", title: "MAESTRO L3 [Agent Frameworks]: Unsafe Sandbox Execution & Persistent Memory Corruption", category: "Elevation of Privilege", description: "Agent runtime loops (LangGraph/CrewAI/AutoGen) execute arbitrary code or persist attacker-tainted instructions into long-term agent memory.", explanation: "MAESTRO Layer 3 targets orchestration frameworks, state machines, and persistent memory stores.", aiRmfCategory: "Manage", euAiActArticle: "Art. 14 Human Oversight", likelihood: 4, impact: 5, mitigations: ["Isolate code/tool execution in ephemeral microVMs or gVisor sandboxes", "Sign & expire agent memory entries with strict schema validation"] },
    { layer: "L4: Deployment Infrastructure", title: "MAESTRO L4 [Deployment Infra]: Over-Privileged Runtime IAM & Inference API Abuse", category: "Elevation of Privilege", description: "Agent containers or serverless functions hold broad cloud IAM roles, enabling lateral movement or unbounded inference cost exhaustion.", explanation: "MAESTRO Layer 4 analyzes cloud runtime, container isolation, secrets, and API gateway throttling.", aiRmfCategory: "Manage", euAiActArticle: "Art. 15 Infrastructure Security", likelihood: 4, impact: 4, mitigations: ["Apply least-privilege workload identity & short-lived credentials", "Enforce per-tenant token budgets, rate limits, and egress allowlists"] },
    { layer: "L5: Evaluation & Guardrails", title: "MAESTRO L5 [Evaluation & Guardrails]: Safety Classifier Evasion & Feedback Loop Poisoning", category: "Tampering", description: "Attackers bypass input/output guardrails using encoding, multi-turn decomposition, or poisoned evaluation datasets.", explanation: "MAESTRO Layer 5 scrutinizes guardrails, safety classifiers, and continuous evaluation telemetry.", aiRmfCategory: "Measure", euAiActArticle: "Art. 9 Risk Management & Testing", likelihood: 4, impact: 4, mitigations: ["Layer deterministic policy engines alongside ML guardrails", "Test guardrails continuously against multi-turn & multilingual evasions"] },
    { layer: "L6: Orchestration & Inter-Agent", title: "MAESTRO L6 [Orchestration]: Rogue Agent Spoofing & Poisoned MCP Tool Descriptions", category: "Spoofing", description: "Compromised peer agents or rug-pulled MCP tool servers spoof identities, inject hidden tool instructions, or trigger cascading multi-agent failures.", explanation: "MAESTRO Layer 6 models Agent-to-Agent (A2A) protocols, MCP tool registries, and delegation chains.", aiRmfCategory: "Manage", euAiActArticle: "Art. 15 Supply Chain & Agent Control", likelihood: 4, impact: 5, mitigations: ["Pin signed MCP tool manifests & require mTLS/OIDC agent identity", "Enforce circuit breakers and max hop/step limits across agent swarms"] },
    { layer: "L7: Agent Ecosystem", title: "MAESTRO L7 [Agent Ecosystem]: Unauthorized Real-World Actions & Privilege Creep", category: "Elevation of Privilege", description: "Autonomous agents trigger high-impact enterprise actions (payments, deletes, external emails) without human-in-the-loop approval or auditability.", explanation: "MAESTRO Layer 7 governs user-facing apps, third-party SaaS integrations, and business accountability.", aiRmfCategory: "Govern", euAiActArticle: "Art. 14 Human-in-the-Loop Approval", likelihood: 4, impact: 5, mitigations: ["Require explicit human approval gates for destructive or financial tool calls", "Emit immutable signed audit logs linking user identity, prompt, and tool call"] },
];

// --- Microsoft STRIDE-AI (STRIDE Mapped to AI Models & Agents) ---
export const STRIDE_AI_RULES: Array<{
    stride: "Spoofing" | "Tampering" | "Repudiation" | "Information Disclosure" | "Denial of Service" | "Elevation of Privilege";
    title: string;
    description: string;
    explanation: string;
    aiRmfCategory: "Govern" | "Map" | "Measure" | "Manage";
    likelihood: number;
    impact: number;
    mitigations: string[];
}> = [
    { stride: "Spoofing", title: "STRIDE-AI [Spoofing]: Agent, Model Endpoint, or RAG Source Impersonation", description: "An attacker impersonates a trusted peer agent, injects forged knowledge-base sources, or spoofs user identity to inherit privileged AI context.", explanation: "Microsoft STRIDE-AI Spoofing evaluates cryptographic identity of users, agents, MCP tools, and data feeds.", aiRmfCategory: "Manage", likelihood: 4, impact: 4, mitigations: ["Bind user OIDC claims to every agent session and RAG query", "Authenticate model endpoints and MCP servers with mTLS / signed tokens"] },
    { stride: "Tampering", title: "STRIDE-AI [Tampering]: Prompt Injection, Weight Poisoning & Tool Schema Manipulation", description: "Adversarial inputs alter system instructions, poison fine-tuning/RAG data, or tamper with tool parameters prior to execution.", explanation: "Microsoft STRIDE-AI Tampering covers integrity of prompts, context windows, datasets, weights, and tool arguments.", aiRmfCategory: "Measure", likelihood: 5, impact: 5, mitigations: ["Separate trusted system instructions from untrusted user/retrieved data", "Validate tool arguments against strict JSON schemas before execution"] },
    { stride: "Repudiation", title: "STRIDE-AI [Repudiation]: Non-Auditable Autonomous Agent Decisions & Actions", description: "Autonomous AI actions cannot be traced back to the triggering user, prompt version, retrieved context, or model snapshot during incident response.", explanation: "Microsoft STRIDE-AI Repudiation addresses auditability and accountability of probabilistic workflows.", aiRmfCategory: "Govern", likelihood: 4, impact: 3, mitigations: ["Log immutable trace IDs capturing user, model version, prompt hash, and tool calls", "Retain signed approval records for human-in-the-loop overrides"] },
    { stride: "Information Disclosure", title: "STRIDE-AI [Info Disclosure]: System Prompt Leakage, PII Extraction & Cross-Tenant RAG Bleed", description: "Crafted prompts extract confidential system instructions, memorized training PII, or private documents belonging to other tenants.", explanation: "Microsoft STRIDE-AI Information Disclosure targets confidentiality across training sets, vector stores, and completions.", aiRmfCategory: "Map", likelihood: 4, impact: 5, mitigations: ["Enforce row/tenant ACL filtering inside the vector database before LLM synthesis", "Run output DLP/PII redaction and keep secrets out of system prompts"] },
    { stride: "Denial of Service", title: "STRIDE-AI [DoS]: Token Flooding, Recursive Agent Loops & Inference Exhaustion", description: "Adversarial prompts trigger infinite tool-calling loops, sponge examples, or massive context-window fills that exhaust GPU quota and budgets.", explanation: "Microsoft STRIDE-AI Denial of Service protects model availability and financial resilience.", aiRmfCategory: "Manage", likelihood: 4, impact: 4, mitigations: ["Enforce hard max-step, max-token, and per-user rate/cost circuit breakers", "Timeout slow tool invocations and cap context expansion"] },
    { stride: "Elevation of Privilege", title: "STRIDE-AI [EoP]: Confused-Deputy Tool Execution & Unauthorized Privilege Escalation", description: "An agent executes privileged APIs, shell commands, or database writes on behalf of an unprivileged user via prompt-driven confused-deputy abuse.", explanation: "Microsoft STRIDE-AI Elevation of Privilege enforces least-privilege tool scoping and user-delegated auth.", aiRmfCategory: "Manage", likelihood: 4, impact: 5, mitigations: ["Scope every tool call to the calling user's RBAC permissions (never static admin keys)", "Require step-up human approval for write/delete/external actions"] },
];

// --- Google SAIF (Secure AI Framework) ---
export const GOOGLE_SAIF_RULES: Array<{
    pillar: string;
    title: string;
    category: string;
    description: string;
    explanation: string;
    aiRmfCategory: "Govern" | "Map" | "Measure" | "Manage";
    likelihood: number;
    impact: number;
    mitigations: string[];
}> = [
    { pillar: "1. Strong Security Foundations", title: "Google SAIF [Foundations]: Unhardened Model Serving & Insecure Artifact Supply Chain", category: "Tampering", description: "Third-party models, tokenizers, or ML dependencies are deployed without SLSA provenance, pickle-free formats, or hardened serving enclaves.", explanation: "SAIF Pillar 1 extends proven infrastructure & supply-chain security controls into ML/GenAI stacks.", aiRmfCategory: "Manage", likelihood: 4, impact: 5, mitigations: ["Mandate SafeTensors & SLSA-verified model artifacts in an internal registry", "Scan ML containers & notebooks for vulnerabilities before production deploy"] },
    { pillar: "2. Detection & Response", title: "Google SAIF [Detection]: Blind Spots in AI Telemetry, Prompt Abuse & Drift Monitoring", category: "Repudiation", description: "SOC/SIEM pipelines lack visibility into prompt injection bursts, anomalous tool calls, data exfiltration patterns, or model behavior drift.", explanation: "SAIF Pillar 2 integrates AI-specific threat signals into continuous security monitoring and incident response.", aiRmfCategory: "Measure", likelihood: 4, impact: 4, mitigations: ["Stream guardrail blocks, tool invocations, and token spikes to SIEM/SOAR", "Maintain an AI incident response playbook for prompt/model compromise"] },
    { pillar: "3. Automated Defenses", title: "Google SAIF [Automation]: Missing Automated Red-Teaming & Regression Guardrails", category: "Tampering", description: "Model or prompt updates ship without automated adversarial evaluation, allowing regressions in jailbreak or hallucination resistance.", explanation: "SAIF Pillar 3 uses automation to keep pace with adversarial AI attacks across CI/CD.", aiRmfCategory: "Measure", likelihood: 4, impact: 4, mitigations: ["Gate CI/CD model & prompt releases on automated adversarial test suites", "Deploy adaptive input/output safety classifiers with versioned policies"] },
    { pillar: "4. Platform-Level Controls", title: "Google SAIF [Platform Controls]: Inconsistent Guardrails Across Perception, Reasoning & Action Nodes", category: "Elevation of Privilege", description: "Individual AI services implement ad-hoc controls instead of centralized policy enforcement for authentication, DLP, and tool authorization.", explanation: "SAIF Pillar 4 harmonizes platform-wide security controls across all AI applications.", aiRmfCategory: "Govern", likelihood: 4, impact: 4, mitigations: ["Route all LLM/agent traffic through a centralized AI Gateway with uniform DLP & auth", "Standardize approved model catalog and tool-permission templates"] },
    { pillar: "5. Feedback Loop & Red-Teaming", title: "Google SAIF [Feedback Loop]: Unvalidated RLHF / User Feedback Poisoning", category: "Tampering", description: "Adversaries manipulate thumbs-up/down telemetry or support transcripts fed into continuous fine-tuning loops to skew model safety.", explanation: "SAIF Pillar 5 protects continuous learning and adapts controls using real incident feedback.", aiRmfCategory: "Measure", likelihood: 3, impact: 4, mitigations: ["Quarantine and anomaly-check user feedback before fine-tuning ingestion", "Run differential safety benchmarks before promoting newly tuned weights"] },
    { pillar: "6. Contextual Risk Management", title: "Google SAIF [Risk Context]: Unassessed Business Impact & Missing Kill-Switch for Autonomous Agents", category: "Business Impact", description: "High-impact AI features launch without contextual risk tiers, blast-radius limits, or an emergency kill-switch to halt rogue behavior.", explanation: "SAIF Pillar 6 ties AI controls directly to business risk, compliance obligations, and operational safety.", aiRmfCategory: "Govern", likelihood: 3, impact: 5, mitigations: ["Classify AI use cases by business criticality and enforce matching approval gates", "Implement a tested feature-flag kill-switch for all autonomous AI workflows"] },
];

// --- NIST AI 100-2 (Adversarial Machine Learning Taxonomy) ---
export const NIST_AI_100_2_RULES: Array<{
    taxonomy: string;
    title: string;
    category: string;
    description: string;
    explanation: string;
    aiRmfCategory: "Govern" | "Map" | "Measure" | "Manage";
    likelihood: number;
    impact: number;
    mitigations: string[];
}> = [
    { taxonomy: "Evasion Attack (Deployment)", title: "NIST AI 100-2 [Evasion]: Adversarial Perturbation & Classifier Bypass at Inference", category: "Tampering", description: "Attackers craft perturbed inputs (text, image, tabular, or audio) at inference time to force misclassification or bypass fraud/safety detectors.", explanation: "NIST AI 100-2 Evasion covers inference-time manipulation across white-box and black-box attacker knowledge.", aiRmfCategory: "Measure", likelihood: 4, impact: 4, mitigations: ["Apply adversarial training and input canonicalization/normalization", "Combine ML classifiers with deterministic rule-based sanity checks"] },
    { taxonomy: "Poisoning Attack (Training/RAG)", title: "NIST AI 100-2 [Poisoning]: Data, Label, or Backdoor Poisoning in Training & RAG Pipelines", category: "Tampering", description: "Malicious samples injected into training datasets, fine-tuning corpora, or RAG knowledge bases implant targeted availability or backdoor failures.", explanation: "NIST AI 100-2 Poisoning addresses training-time and retrieval-time data integrity compromises.", aiRmfCategory: "Map", likelihood: 4, impact: 5, mitigations: ["Enforce cryptographic dataset lineage and outlier/trigger detection", "Restrict write permissions to training and RAG ingestion pipelines"] },
    { taxonomy: "Privacy Attack (Inference)", title: "NIST AI 100-2 [Privacy]: Membership Inference, Model Inversion & Training Data Extraction", category: "Information Disclosure", description: "Repeated black-box queries reveal whether specific individuals were in the training set or reconstruct sensitive records and proprietary weights.", explanation: "NIST AI 100-2 Privacy covers confidentiality breaches against training data and model intellectual property.", aiRmfCategory: "Map", likelihood: 3, impact: 5, mitigations: ["Apply differential privacy (DP-SGD), output rounding, and query rate limiting", "Scrub PII and secrets from training corpora prior to model training"] },
    { taxonomy: "GenAI Abuse (Prompt Injection)", title: "NIST AI 100-2 [GenAI Abuse]: Direct & Indirect Prompt Injection Subverting Alignment", category: "Tampering", description: "Untrusted user prompts or external web/document content override developer instructions to elicit harmful outputs or unauthorized actions.", explanation: "NIST AI 100-2 E2025 explicitly categorizes generative AI prompt injection and alignment bypasses.", aiRmfCategory: "Measure", likelihood: 5, impact: 5, mitigations: ["Enforce strict instruction-data separation and structured output schemas", "Deploy multi-layer prompt injection detection and human review for high-risk actions"] },
    { taxonomy: "Agentic Abuse (Memory & Tools)", title: "NIST AI 100-2 [Agentic Abuse]: Goal Hijacking, Memory Poisoning & Unauthorized Tool Chaining", category: "Elevation of Privilege", description: "Autonomous agents with persistent memory and external tool access are hijacked into executing unintended multi-step workflows.", explanation: "NIST AI 100-2 extends AML taxonomy to autonomous agent planning, memory, and tool ecosystems.", aiRmfCategory: "Manage", likelihood: 4, impact: 5, mitigations: ["Apply least-privilege per-tool authorization and step-up approval for side effects", "Isolate and validate persistent agent memory across sessions"] },
    { taxonomy: "Supply Chain & Governance", title: "NIST AI 100-2 [Supply Chain]: Compromised Pre-Trained Checkpoints & Unverified Adapters", category: "Tampering", description: "External foundation models, LoRA adapters, or ML libraries introduce hidden vulnerabilities or malicious serialization payloads.", explanation: "NIST AI 100-2 highlights third-party model and dependency provenance as a primary attack vector.", aiRmfCategory: "Govern", likelihood: 3, impact: 5, mitigations: ["Maintain an AI-BOM and restrict models to vetted, signed internal mirrors", "Disallow unsafe pickle deserialization in ML runtimes"] },
];

// --- OWASP AISVS (AI Security Verification Standard) ---
export const OWASP_AISVS_RULES: Array<{
    domain: string;
    title: string;
    category: string;
    description: string;
    explanation: string;
    aiRmfCategory: "Govern" | "Map" | "Measure" | "Manage";
    likelihood: number;
    impact: number;
    mitigations: string[];
}> = [
    { domain: "AISVS C1: Training Data Governance", title: "OWASP AISVS [C1]: Unverified Dataset Provenance, Consent & PII Scrubbing", category: "Compliance Impact", description: "Training and RAG datasets lack verifiable provenance, license/consent verification, and automated PII sanitization before ingestion.", explanation: "AISVS C1 defines testable verification controls for AI data collection, labeling, and storage.", aiRmfCategory: "Map", likelihood: 4, impact: 4, mitigations: ["Verify dataset lineage, consent, and PII redaction gates in ingestion CI", "Maintain an auditable Data Bill of Materials per model release"] },
    { domain: "AISVS C2: Prompt & Input Validation", title: "OWASP AISVS [C2]: Missing Prompt Boundary Isolation & Untrusted Input Sanitization", category: "Tampering", description: "User prompts and retrieved external content are concatenated into system instructions without delimiters, length caps, or injection screening.", explanation: "AISVS C2 provides verifiable requirements for prompt construction and input validation.", aiRmfCategory: "Measure", likelihood: 5, impact: 4, mitigations: ["Use parameterized prompt templates with strict role separation", "Enforce input size limits, encoding normalization, and injection classifiers"] },
    { domain: "AISVS C3: Model & Weight Security", title: "OWASP AISVS [C3]: Unsigned Model Artifacts & Unrestricted Model API Extraction", category: "Tampering", description: "Model weights lack cryptographic signing/integrity checks, and inference APIs allow high-volume scraping or distillation.", explanation: "AISVS C3 verifies model storage integrity, serialization safety, and anti-extraction controls.", aiRmfCategory: "Manage", likelihood: 3, impact: 5, mitigations: ["Sign and verify model weights at load time (SafeTensors only)", "Enforce API auth, quota throttling, and anomaly detection on inference endpoints"] },
    { domain: "AISVS C4: Output & Action Handling", title: "OWASP AISVS [C4]: Unvalidated Model Output Rendered or Executed Downstream", category: "Tampering", description: "LLM responses are rendered as raw HTML/Markdown or passed into SQL/shell/API calls without strict schema validation and encoding.", explanation: "AISVS C4 treats all model output as untrusted data requiring contextual encoding and validation.", aiRmfCategory: "Manage", likelihood: 4, impact: 5, mitigations: ["Validate structured outputs against strict JSON/Zod schemas", "Apply context-aware output encoding (XSS/SQLi/SSRF protection) on all AI responses"] },
    { domain: "AISVS C5: Agent Identity & Least Privilege", title: "OWASP AISVS [C5]: Shared Static Service Accounts Instead of Delegated User Identity", category: "Elevation of Privilege", description: "AI agents invoke enterprise APIs using static over-privileged service tokens rather than user-scoped least-privilege permissions.", explanation: "AISVS C5 enforces verifiable identity binding and RBAC scoping for AI agents.", aiRmfCategory: "Manage", likelihood: 4, impact: 5, mitigations: ["Propagate end-user OIDC/RBAC scope on every agent tool call", "Require human confirmation before executing state-changing or financial actions"] },
    { domain: "AISVS C6: Tool & MCP Sandboxing", title: "OWASP AISVS [C6]: Unsandboxed Code/Tool Execution & Unpinned MCP Server Schemas", category: "Elevation of Privilege", description: "Agents execute generated code or call external MCP tools without network egress restrictions, container sandboxing, or schema pinning.", explanation: "AISVS C6 verifies runtime isolation for code interpreters, plugins, and MCP tool servers.", aiRmfCategory: "Manage", likelihood: 4, impact: 5, mitigations: ["Run tool/code execution in ephemeral network-isolated sandboxes", "Pin approved MCP tool versions and block unapproved dynamic tool discovery"] },
    { domain: "AISVS C7: Logging, Monitoring & Red-Teaming", title: "OWASP AISVS [C7]: Missing AI Audit Trails & Pre-Release Adversarial Verification", category: "Repudiation", description: "AI workflows lack tamper-evident prompt/tool audit logging and repeatable pre-production adversarial red-team verification.", explanation: "AISVS C7 verifies operational observability, incident readiness, and continuous security testing.", aiRmfCategory: "Measure", likelihood: 4, impact: 4, mitigations: ["Log model version, prompt hash, guardrail verdict, and tool calls centrally", "Run automated OWASP AISVS verification checklists prior to launch sign-off"] },
];

export function collectExtendedMethodologyThreats(params: {
    methodology: string;
    components: ThreatModelComponentLike[];
    flows: ThreatModelFlowLike[];
    crossingByFlowId: Map<number, FlowBoundaryCrossing>;
    methodologyData?: Record<string, any> | null;
}): any[] {
    const m = String(params.methodology || "STRIDE").toUpperCase();
    const out: any[] = [];
    const seen = new Set<string>();
    const push = (item: any) => {
        const key = `${item.componentName || "arch"}::${item.title}`.toLowerCase();
        if (seen.has(key)) return;
        seen.add(key);
        out.push(item);
    };

    const runComponentMap = (map: Record<string, MethodologyThreatRule[]>, sourceLabel: string) => {
        for (const comp of params.components) {
            if (!comp.name) continue;
            const rules = map[comp.type] || [];
            for (const rule of rules) {
                const aiMeta = inferAiGovernanceMetadata({ title: rule.title, description: rule.description, category: rule.category, methodology: m });
                push({
                    title: `${rule.title} (${comp.name})`,
                    description: rule.description,
                    explanation: rule.explanation,
                    category: rule.category,
                    componentName: comp.name,
                    componentType: comp.type,
                    source: sourceLabel,
                    likelihood: rule.likelihood ?? 3,
                    impact: rule.impact ?? 4,
                    mitigations: rule.mitigations,
                    csfFunction: rule.metadata?.csfFunction,
                    aiRmfCategory: aiMeta.aiRmfCategory || undefined,
                    ...(rule.metadata || {}),
                });
            }
        }
    };

    // 1. Expanded PASTA + persisted PASTAStages data
    if (m === "PASTA" || m === "COMBINED") {
        runComponentMap(EXPANDED_PASTA_RULES, "PASTA Business Impact");
        const pasta = params.methodologyData?.pastaData;
        if (pasta) {
            for (const path of pasta.attackTrees || []) {
                if (!path.goal) continue;
                push({
                    title: `PASTA Stage VI Attack Goal: ${path.goal}`,
                    description: `Simulated attack paths: ${(path.attackPaths || []).join("; ") || "See Stage VI decomposition"}. Prerequisites: ${(path.prerequisites || []).join(", ") || "None noted"}.`,
                    explanation: "Generated directly from completed PASTA Stage VI Attack Simulation workbench.",
                    category: "Attack Simulation",
                    componentName: "PASTA Attack Model",
                    componentType: "PASTA Stage VI",
                    source: "PASTA 7-Stage Workbench",
                    likelihood: 4,
                    impact: 5,
                    mitigations: path.prerequisites?.length ? [`Eliminate prerequisites: ${path.prerequisites.join(", ")}`] : ["Monitor & block documented attack paths"],
                });
            }
            for (const r of pasta.riskAnalysis || []) {
                if (!r.threat) continue;
                push({
                    title: `PASTA Stage VII: ${r.threat}`,
                    description: r.businessImpact || "Quantified business impact from PASTA Stage VII analysis.",
                    explanation: "Directly traced from PASTA Stage I business objectives through Stage VII risk analysis.",
                    category: "Business Impact",
                    componentName: "Business Objective",
                    componentType: "PASTA Stage VII",
                    source: "PASTA 7-Stage Workbench",
                    likelihood: r.likelihood || 4,
                    impact: r.impact || 4,
                    mitigations: r.mitigation ? [r.mitigation] : ["Implement risk-prioritized PASTA control"],
                });
            }
        }
    }

    // 2. MITRE ATT&CK & CAPEC
    if (m === "MITRE_ATTACK") {
        runComponentMap(MITRE_ATTACK_RULES, "MITRE ATT&CK / CAPEC");
        for (const flow of params.flows) {
            const src = params.components.find((c) => c.id === flow.sourceComponentId);
            const dst = params.components.find((c) => c.id === flow.targetComponentId);
            if (!src || !dst) continue;
            const crossing = params.crossingByFlowId.get(flow.id);
            if (crossing?.crosses) {
                push({
                    title: `ATT&CK T1021 / T1550: Lateral Movement Across Boundary (${src.name} -> ${dst.name})`,
                    description: `Flow crosses from "${crossing.sourceBoundary.boundaryName}" to "${crossing.targetBoundary.boundaryName}". Adversaries pivot across unauthenticated internal channels using stolen tokens (T1550) or remote services (T1021).`,
                    explanation: "ATT&CK TA0008 (Lateral Movement) evaluates every trust-boundary hop for microsegmentation & token-binding.",
                    category: "Lateral Movement",
                    componentName: `${src.name} -> ${dst.name}`,
                    componentType: "Boundary Flow",
                    source: "MITRE ATT&CK Flow Engine",
                    likelihood: flow.isEncrypted ? 3 : 5,
                    impact: 4,
                    mitigations: ["Enforce workload mTLS & Zero-Trust lateral network policies", "Bind service credentials to narrow scopes"],
                    tacticId: "TA0008",
                    techniqueId: "T1021",
                });
            }
        }
    }

    // 3. Attack Trees
    if (m === "ATTACK_TREES") {
        const tree: AttackTreeData = params.methodologyData?.attackTree || buildDefaultAttackTree("System", params.components);
        const evalResult = evaluateAttackTree(tree.root);
        for (const leafLabel of evalResult.unmitigatedLeafLabels) {
            push({
                title: `Attack Tree Unmitigated Leaf: ${leafLabel}`,
                description: `Active exploit prerequisite under root goal "${tree.rootGoal}". Lowest unmitigated path cost: ${evalResult.lowestCostLabel}.`,
                explanation: "Attack Tree cut-set analysis flags leaf nodes whose mitigation blocks an AND/OR branch toward the root goal.",
                category: "Attack Path",
                componentName: tree.rootGoal,
                componentType: "Attack Tree Node",
                source: "Attack Tree Path Analyzer",
                likelihood: evalResult.lowestCostLabel === "Low" ? 5 : evalResult.lowestCostLabel === "Medium" ? 4 : 3,
                impact: 5,
                mitigations: ["Apply preventive control on this Attack Tree leaf to break exploit path"],
            });
        }
    }

    // 4. VAST Agile
    if (m === "VAST") {
        runComponentMap(VAST_RULES, "VAST Agile (App + Ops)");
    }

    // 5. OCTAVE Allegro
    if (m === "OCTAVE_ALLEGRO") {
        runComponentMap(OCTAVE_ALLEGRO_RULES, "OCTAVE Allegro Containers");
    }

    // 6. NIST SP 800-154
    if (m === "NIST_800_154") {
        runComponentMap(NIST_800_154_RULES, "NIST SP 800-154 Data-Centric");
        for (const flow of params.flows) {
            const src = params.components.find((c) => c.id === flow.sourceComponentId);
            const dst = params.components.find((c) => c.id === flow.targetComponentId);
            if (!src || !dst) continue;
            if (!flow.isEncrypted) {
                push({
                    title: `NIST 800-154 [Data in Transit]: Cleartext Exposure (${src.name} -> ${dst.name})`,
                    description: `Sensitive data in transit via ${flow.protocol || "channel"} violates NIST SP 800-53 SC-8 transmission confidentiality.`,
                    explanation: "All Data-in-Transit channels carrying regulated records must enforce FIPS-validated TLS.",
                    category: "Information Disclosure",
                    componentName: `${src.name} -> ${dst.name}`,
                    componentType: "Data in Transit",
                    source: "NIST SP 800-154 Lifecycle",
                    likelihood: 5,
                    impact: 4,
                    mitigations: ["Enforce TLS 1.3 (NIST SC-8)", "Verify server/client certificates"],
                    csfFunction: "Protect",
                });
            }
        }
    }

    // 7. Trike CRUD Authorization Matrix
    if (m === "TRIKE") {
        const matrix: TrikeMatrixData = params.methodologyData?.trikeMatrix || buildDefaultTrikeMatrix(params.components);
        for (const row of matrix) {
            if (!row.intended && (row.create || row.read || row.update || row.delete)) {
                const ops = [row.create && "C", row.read && "R", row.update && "U", row.delete && "D"].filter(Boolean).join("/");
                push({
                    title: `Trike Unauthorized CRUD: ${row.actor} -> ${row.asset} [${ops}]`,
                    description: `Actor "${row.actor}" has unintended [${ops}] privileges on "${row.asset}", creating an Elevation of Privilege / unauthorized data access path.`,
                    explanation: "Trike systematically audits Actor × Asset CRUD permissions against intended security policy.",
                    category: "Elevation of Privilege",
                    componentName: `${row.actor} -> ${row.asset}`,
                    componentType: "Trike CRUD Cell",
                    source: "Trike Authorization Matrix",
                    likelihood: 4,
                    impact: 5,
                    mitigations: [`Remove direct [${ops}] permissions for ${row.actor} on ${row.asset}`, "Enforce RBAC policy check at API layer"],
                });
            } else if (row.delete && /user|client|external|actor/i.test(row.actor)) {
                push({
                    title: `Trike High-Risk Delete Privilege: ${row.actor} on ${row.asset}`,
                    description: `External/non-admin actor "${row.actor}" holds DELETE capability on "${row.asset}" without elevated verification.`,
                    explanation: "Destructive CRUD operations by non-privileged actors require explicit ownership scoping & audit trails.",
                    category: "Tampering",
                    componentName: `${row.actor} -> ${row.asset}`,
                    componentType: "Trike CRUD Cell",
                    source: "Trike Authorization Matrix",
                    likelihood: 3,
                    impact: 4,
                    mitigations: ["Enforce soft-delete + ownership check + immutable audit logging (Repudiation control)"],
                });
            }
        }
    }

    // 8. STRIDE-per-Interaction + DREAD
    if (m === "STRIDE_DREAD") {
        for (const flow of params.flows) {
            const src = params.components.find((c) => c.id === flow.sourceComponentId);
            const dst = params.components.find((c) => c.id === flow.targetComponentId);
            if (!src || !dst) continue;
            const edgeName = `${src.name} -> ${dst.name}`;
            const crossing = params.crossingByFlowId.get(flow.id);

            const interactions = [
                {
                    title: `STRIDE-per-Interaction [Spoofing / Auth]: Unverified Caller Identity (${edgeName})`,
                    category: "Spoofing",
                    description: `Interaction from ${src.name} to ${dst.name} requires mutual cryptographic authentication so callers cannot spoof origin identity.`,
                    dread: defaultDreadForCategory("Spoofing", crossing?.crosses ? 4 : 3, 4),
                    mitigations: ["Enforce OIDC JWT / mTLS caller identity verification on target endpoint"],
                },
                {
                    title: `STRIDE-per-Interaction [Tampering / Repudiation]: Unvalidated Payload on ${flow.protocol || "HTTPS"} (${edgeName})`,
                    category: "Tampering",
                    description: `Messages traversing ${edgeName} risk parameter manipulation or missing audit attribution if schemas and signatures are unchecked.`,
                    dread: defaultDreadForCategory("Tampering", flow.isEncrypted ? 3 : 5, 4),
                    mitigations: ["Enforce strict JSON/protobuf schema validation", "Emit immutable correlation-ID audit logs"],
                },
            ];

            for (const inter of interactions) {
                const metrics = computeDreadMetrics(inter.dread);
                push({
                    title: inter.title,
                    description: `${inter.description} (DREAD ${metrics.average}/10 — ${metrics.band})`,
                    explanation: "STRIDE-per-Interaction evaluates threats edge-by-edge with quantitative DREAD triage.",
                    category: inter.category,
                    componentName: edgeName,
                    componentType: "Data Flow Interaction",
                    source: "STRIDE-per-Interaction + DREAD",
                    likelihood: metrics.likelihood,
                    impact: metrics.impact,
                    dread: inter.dread,
                    dreadScore: metrics.average,
                    mitigations: inter.mitigations,
                });
            }
        }
    }

    // 9. PLOT4AI (runs when methodology is PLOT4AI or AI_COMBINED)
    if (m === "PLOT4AI" || m === "AI_COMBINED") {
        const aiNodes = params.components.filter((c) => isAiComponentType(c.type));
        const targetLabel = aiNodes.map((n) => n.name).slice(0, 2).join(", ") || "AI System";
        for (const card of PLOT4AI_RULES) {
            push({
                title: `${card.title} (${targetLabel})`,
                description: card.description,
                explanation: card.explanation,
                category: card.category,
                componentName: targetLabel,
                componentType: "AI Hazard Card",
                source: `PLOT4AI (${card.card})`,
                likelihood: card.likelihood,
                impact: card.impact,
                aiRmfCategory: card.aiRmfCategory,
                euAiActArticle: card.euAiActArticle,
                mitigations: card.mitigations,
            });
        }
    }

    // 10. CSA MAESTRO (7-Layer Agentic AI Threat Modeling)
    if (m === "MAESTRO" || m === "AI_COMBINED") {
        const aiNodes = params.components.filter((c) => isAiComponentType(c.type));
        const targetLabel = aiNodes.map((n) => n.name).slice(0, 2).join(", ") || "Agentic AI Architecture";
        for (const rule of MAESTRO_LAYER_RULES) {
            push({
                title: `${rule.title} (${targetLabel})`,
                description: rule.description,
                explanation: rule.explanation,
                category: rule.category,
                componentName: targetLabel,
                componentType: rule.layer,
                source: `CSA MAESTRO (${rule.layer})`,
                likelihood: rule.likelihood,
                impact: rule.impact,
                aiRmfCategory: rule.aiRmfCategory,
                euAiActArticle: rule.euAiActArticle,
                mitigations: rule.mitigations,
            });
        }
    }

    // 11. Microsoft STRIDE-AI (STRIDE Mapped to AI Models & Agents)
    if (m === "STRIDE_AI") {
        const aiNodes = params.components.filter((c) => isAiComponentType(c.type));
        const targetLabel = aiNodes.map((n) => n.name).slice(0, 2).join(", ") || "AI Application";
        for (const rule of STRIDE_AI_RULES) {
            push({
                title: `${rule.title} (${targetLabel})`,
                description: rule.description,
                explanation: rule.explanation,
                category: rule.stride,
                componentName: targetLabel,
                componentType: "AI Component",
                source: `Microsoft STRIDE-AI (${rule.stride})`,
                likelihood: rule.likelihood,
                impact: rule.impact,
                aiRmfCategory: rule.aiRmfCategory,
                mitigations: rule.mitigations,
            });
        }
    }

    // 12. Google SAIF (Secure AI Framework)
    if (m === "GOOGLE_SAIF") {
        const aiNodes = params.components.filter((c) => isAiComponentType(c.type));
        const targetLabel = aiNodes.map((n) => n.name).slice(0, 2).join(", ") || "AI Lifecycle";
        for (const rule of GOOGLE_SAIF_RULES) {
            push({
                title: `${rule.title} (${targetLabel})`,
                description: rule.description,
                explanation: rule.explanation,
                category: rule.category,
                componentName: targetLabel,
                componentType: rule.pillar,
                source: `Google SAIF (${rule.pillar})`,
                likelihood: rule.likelihood,
                impact: rule.impact,
                aiRmfCategory: rule.aiRmfCategory,
                mitigations: rule.mitigations,
            });
        }
    }

    // 13. NIST AI 100-2 (Adversarial Machine Learning Taxonomy)
    if (m === "NIST_AI_100_2") {
        const aiNodes = params.components.filter((c) => isAiComponentType(c.type));
        const targetLabel = aiNodes.map((n) => n.name).slice(0, 2).join(", ") || "ML / GenAI System";
        for (const rule of NIST_AI_100_2_RULES) {
            push({
                title: `${rule.title} (${targetLabel})`,
                description: rule.description,
                explanation: rule.explanation,
                category: rule.category,
                componentName: targetLabel,
                componentType: rule.taxonomy,
                source: `NIST AI 100-2 (${rule.taxonomy})`,
                likelihood: rule.likelihood,
                impact: rule.impact,
                aiRmfCategory: rule.aiRmfCategory,
                mitigations: rule.mitigations,
            });
        }
    }

    // 14. OWASP AISVS (AI Security Verification Standard)
    if (m === "OWASP_AISVS") {
        const aiNodes = params.components.filter((c) => isAiComponentType(c.type));
        const targetLabel = aiNodes.map((n) => n.name).slice(0, 2).join(", ") || "AI Application";
        for (const rule of OWASP_AISVS_RULES) {
            push({
                title: `${rule.title} (${targetLabel})`,
                description: rule.description,
                explanation: rule.explanation,
                category: rule.category,
                componentName: targetLabel,
                componentType: rule.domain,
                source: `OWASP AISVS (${rule.domain})`,
                likelihood: rule.likelihood,
                impact: rule.impact,
                aiRmfCategory: rule.aiRmfCategory,
                mitigations: rule.mitigations,
            });
        }
    }

    return out;
}
