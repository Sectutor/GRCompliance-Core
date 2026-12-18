import { describe, expect, it } from "vitest";
import {
    THREAT_MODEL_BLUEPRINTS,
    buildThreatModelMarkdownReport,
    computeAutoLayoutPositions,
} from "../threatModelBlueprints";
import { formatBoundaryDescription } from "../threatDragonSync";

describe("threatModelBlueprints presets, auto-layout & Markdown reports", () => {
    it("provides valid architecture blueprints with connected flows and trust boundaries", () => {
        expect(THREAT_MODEL_BLUEPRINTS.length).toBeGreaterThanOrEqual(4);
        for (const bp of THREAT_MODEL_BLUEPRINTS) {
            const tempIds = new Set(bp.components.map((c) => c.tempId));
            expect(bp.components.some((c) => c.type === "Trust Boundary")).toBe(true);
            for (const f of bp.flows) {
                expect(tempIds.has(f.sourceTempId)).toBe(true);
                expect(tempIds.has(f.targetTempId)).toBe(true);
            }
        }
    });

    it("computes non-overlapping auto-layout positions preserving boundary enclosure", () => {
        const components = [
            { id: 1, name: "Production VPC", type: "Trust Boundary", x: 200, y: 40, description: formatBoundaryDescription(400, 300, "VPC") },
            { id: 2, name: "Web Client", type: "Web Client", x: 20, y: 100 },
            { id: 3, name: "API Server", type: "API", x: 240, y: 120 },
            { id: 4, name: "Postgres DB", type: "Database", x: 260, y: 200 },
        ];
        const updates = computeAutoLayoutPositions(components, []);
        expect(updates).toHaveLength(4);
        const webPos = updates.find((u) => u.id === 2)!;
        const vpcPos = updates.find((u) => u.id === 1)!;
        const apiPos = updates.find((u) => u.id === 3)!;
        expect(webPos.x).toBeLessThan(vpcPos.x);
        expect(apiPos.x).toBeGreaterThanOrEqual(vpcPos.x);
        expect(vpcPos.width).toBeGreaterThanOrEqual(360);
    });

    it("generates an audit-ready Markdown threat report with boundary crossings and mitigations", () => {
        const md = buildThreatModelMarkdownReport({
            modelName: "Billing API Threat Model",
            projectName: "Customer Billing Portal",
            methodology: "STRIDE",
            status: "completed",
            evidenceCode: "TM-2",
            components: [
                { id: 1, name: "VPC", type: "Trust Boundary", x: 200, y: 40, description: formatBoundaryDescription(400, 300, "VPC") },
                { id: 2, name: "Web Client", type: "Web Client", x: 20, y: 100 },
                { id: 3, name: "Billing API", type: "API", x: 260, y: 120 },
            ],
            flows: [{ id: 10, sourceComponentId: 2, targetComponentId: 3, protocol: "HTTPS", isEncrypted: true }],
            risks: [
                {
                    title: "Trust Boundary Crossing: Web Client -> Billing API",
                    componentName: "Web Client -> Billing API",
                    category: "Spoofing",
                    likelihood: 4,
                    impact: 4,
                    selectedMitigations: ["Enforce OIDC JWT validation"],
                },
            ],
        });

        expect(md).toContain("# Threat Modeling & Security Architecture Report");
        expect(md).toContain("Boundary Crossings Detected | 1");
        expect(md).toContain("Enforce OIDC JWT validation");
        expect(md).toContain("TM-2");
    });
});
