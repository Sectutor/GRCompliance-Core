import { describe, expect, it } from "vitest";
import {
    ALL_SUPPORTED_METHODOLOGIES,
    AttackTreeNode,
    GOOGLE_SAIF_RULES,
    MAESTRO_LAYER_RULES,
    NIST_AI_100_2_RULES,
    OWASP_AISVS_RULES,
    PLOT4AI_RULES,
    STRIDE_AI_RULES,
    THREAT_METHODOLOGY_CATALOG,
    collectExtendedMethodologyThreats,
    computeDreadMetrics,
    evaluateAttackTree,
} from "../threatMethodologies";
import { detectBoundaryCrossings, formatBoundaryDescription } from "../threatDragonSync";

describe("threatMethodologies comprehensive engine", () => {
    const components = [
        {
            id: 1,
            name: "Private VPC",
            type: "Trust Boundary",
            x: 280,
            y: 40,
            description: formatBoundaryDescription(520, 380, "Private VPC"),
        },
        { id: 2, name: "Web SPA", type: "Web Client", x: 30, y: 120 },
        { id: 3, name: "Payments API", type: "API", x: 320, y: 120 },
        { id: 4, name: "Primary DB", type: "Database", x: 560, y: 120 },
        { id: 5, name: "SSO IdP", type: "Identity Provider", x: 320, y: 260 },
        { id: 6, name: "App Pod", type: "Container", x: 560, y: 260 },
        { id: 7, name: "Assistant LLM", type: "LLM Model", x: 560, y: 340 },
    ];

    const flows = [
        { id: 10, sourceComponentId: 2, targetComponentId: 3, protocol: "HTTPS", isEncrypted: true },
        { id: 11, sourceComponentId: 3, targetComponentId: 4, protocol: "TCP", isEncrypted: false },
    ];

    const { crossingByFlowId } = detectBoundaryCrossings(components, flows);

    it("includes all 22 methodologies in catalog", () => {
        expect(THREAT_METHODOLOGY_CATALOG).toHaveLength(22);
        for (const m of [
            "STRIDE",
            "PASTA",
            "LINDDUN",
            "MITRE_ATTACK",
            "ATTACK_TREES",
            "VAST",
            "OCTAVE_ALLEGRO",
            "NIST_800_154",
            "TRIKE",
            "STRIDE_DREAD",
            "PLOT4AI",
            "OWASP_LLM",
            "OWASP_AGENTIC",
            "MITRE_ATLAS",
            "MAESTRO",
            "STRIDE_AI",
            "GOOGLE_SAIF",
            "NIST_AI_100_2",
            "OWASP_AISVS",
            "AI_COMBINED",
        ]) {
            expect(ALL_SUPPORTED_METHODOLOGIES).toContain(m);
        }
    });

    it("evaluates Attack Trees AND/OR gates and cut-set mitigation status accurately", () => {
        const root: AttackTreeNode = {
            id: "r",
            label: "Exfiltrate Data",
            gate: "OR",
            cost: "Medium",
            mitigated: false,
            children: [
                {
                    id: "b1",
                    label: "Direct Exploit",
                    gate: "AND",
                    cost: "Low",
                    mitigated: false,
                    children: [
                        { id: "l1", label: "Bypass WAF", gate: "LEAF", cost: "Low", mitigated: true },
                        { id: "l2", label: "SQLi", gate: "LEAF", cost: "Medium", mitigated: false },
                    ],
                },
                {
                    id: "l3",
                    label: "Phish API Token",
                    gate: "LEAF",
                    cost: "Medium",
                    mitigated: false,
                },
            ],
        };

        const res = evaluateAttackTree(root);
        expect(res.feasible).toBe(true);
        expect(res.lowestCostLabel).toBe("Medium");
        expect(res.unmitigatedLeafLabels).toEqual(["SQLi", "Phish API Token"]);
    });

    it("computes DREAD metrics and generates tailored threats for every new methodology", () => {
        const dread = computeDreadMetrics({
            damage: 9,
            reproducibility: 8,
            exploitability: 8,
            affectedUsers: 9,
            discoverability: 7,
        });
        expect(dread.average).toBe(8.2);
        expect(dread.band).toBe("Critical");
        expect(dread.likelihood).toBe(4);
        expect(dread.impact).toBe(5);

        const pasta = collectExtendedMethodologyThreats({
            methodology: "PASTA",
            components,
            flows,
            crossingByFlowId,
            methodologyData: {
                pastaData: {
                    attackTrees: [{ goal: "Steal Ledger", attackPaths: ["Token Replay"], prerequisites: ["Weak JWT"] }],
                    riskAnalysis: [{ threat: "Unauthorized Refund", likelihood: 4, impact: 5, businessImpact: "Direct loss", mitigation: "Enforce dual approval" }],
                },
            },
        });
        expect(pasta.some((t) => t.title.includes("PASTA Stage VI Attack Goal"))).toBe(true);
        expect(pasta.some((t) => t.title.includes("PASTA: Business Logic Bypass"))).toBe(true);

        const attck = collectExtendedMethodologyThreats({ methodology: "MITRE_ATTACK", components, flows, crossingByFlowId });
        expect(attck.some((t) => t.techniqueId === "T1190")).toBe(true);
        expect(attck.some((t) => t.tacticId === "TA0008")).toBe(true);

        const vast = collectExtendedMethodologyThreats({ methodology: "VAST", components, flows, crossingByFlowId });
        expect(vast.some((t) => t.category === "Application View")).toBe(true);
        expect(vast.some((t) => t.category === "Operational View")).toBe(true);

        const octave = collectExtendedMethodologyThreats({ methodology: "OCTAVE_ALLEGRO", components, flows, crossingByFlowId });
        expect(octave.some((t) => t.title.includes("OCTAVE [Technical Container]"))).toBe(true);

        const nist = collectExtendedMethodologyThreats({ methodology: "NIST_800_154", components, flows, crossingByFlowId });
        expect(nist.some((t) => t.title.includes("[Data at Rest]"))).toBe(true);
        expect(nist.some((t) => t.title.includes("[Data in Transit]"))).toBe(true);

        const trike = collectExtendedMethodologyThreats({
            methodology: "TRIKE",
            components,
            flows,
            crossingByFlowId,
            methodologyData: {
                trikeMatrix: [{ actor: "Anonymous", asset: "Primary DB", create: false, read: true, update: false, delete: false, intended: false }],
            },
        });
        expect(trike.some((t) => t.title.includes("Trike Unauthorized CRUD: Anonymous -> Primary DB"))).toBe(true);

        const strideDread = collectExtendedMethodologyThreats({ methodology: "STRIDE_DREAD", components, flows, crossingByFlowId });
        expect(strideDread.every((t) => typeof t.dreadScore === "number")).toBe(true);

        const plot4ai = collectExtendedMethodologyThreats({ methodology: "PLOT4AI", components, flows, crossingByFlowId });
        expect(plot4ai).toHaveLength(PLOT4AI_RULES.length);

        const maestro = collectExtendedMethodologyThreats({ methodology: "MAESTRO", components, flows, crossingByFlowId });
        expect(maestro).toHaveLength(MAESTRO_LAYER_RULES.length);
        expect(maestro.some((t) => t.title.includes("MAESTRO L6"))).toBe(true);

        const strideAi = collectExtendedMethodologyThreats({ methodology: "STRIDE_AI", components, flows, crossingByFlowId });
        expect(strideAi).toHaveLength(STRIDE_AI_RULES.length);
        expect(strideAi.some((t) => t.category === "Elevation of Privilege")).toBe(true);

        const saif = collectExtendedMethodologyThreats({ methodology: "GOOGLE_SAIF", components, flows, crossingByFlowId });
        expect(saif).toHaveLength(GOOGLE_SAIF_RULES.length);

        const nistAml = collectExtendedMethodologyThreats({ methodology: "NIST_AI_100_2", components, flows, crossingByFlowId });
        expect(nistAml).toHaveLength(NIST_AI_100_2_RULES.length);

        const aisvs = collectExtendedMethodologyThreats({ methodology: "OWASP_AISVS", components, flows, crossingByFlowId });
        expect(aisvs).toHaveLength(OWASP_AISVS_RULES.length);
    });
});
