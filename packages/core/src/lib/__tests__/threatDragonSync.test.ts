import { describe, expect, it } from "vitest";
import {
    buildThreatDragonV2Json,
    detectBoundaryCrossings,
    formatBoundaryDescription,
    isBoundaryType,
    parseComponentMeta,
    parseThreatDragonJson,
} from "../threatDragonSync";

describe("threatDragonSync Trust Boundary & Threat Dragon v2 interoperability", () => {
    it("encodes and parses trust boundary geometry without breaking clean notes", () => {
        const desc = formatBoundaryDescription(520, 310, "Production VPC", "Isolated private subnet");
        const meta = parseComponentMeta({ type: "Trust Boundary", description: desc });

        expect(meta.isBoundary).toBe(true);
        expect(meta.width).toBe(520);
        expect(meta.height).toBe(310);
        expect(meta.zone).toBe("Production VPC");
        expect(meta.cleanDescription).toBe("Isolated private subnet");
        expect(isBoundaryType("tm.Boundary")).toBe(true);
        expect(isBoundaryType("API")).toBe(false);
    });

    it("detects boundary crossings when a flow enters a Trust Boundary from outside or crosses zones", () => {
        const vpcDesc = formatBoundaryDescription(400, 300, "VPC");
        const components = [
            { id: 1, name: "Production VPC", type: "Trust Boundary", x: 300, y: 50, description: vpcDesc },
            { id: 2, name: "Public Web Client", type: "Web Client", x: 20, y: 120 },
            { id: 3, name: "Billing API", type: "API", x: 360, y: 120 },
            { id: 4, name: "Billing DB", type: "Database", x: 380, y: 220 },
        ];
        const flows = [
            { id: 10, sourceComponentId: 2, targetComponentId: 3, protocol: "HTTPS", isEncrypted: true },
            { id: 11, sourceComponentId: 3, targetComponentId: 4, protocol: "TLS", isEncrypted: true },
        ];

        const { boundaryByComponentId, crossingByFlowId } = detectBoundaryCrossings(components, flows);
        expect(boundaryByComponentId.get(2)?.boundaryId).toBeNull();
        expect(boundaryByComponentId.get(3)?.boundaryName).toBe("Production VPC");
        expect(boundaryByComponentId.get(4)?.boundaryName).toBe("Production VPC");

        expect(crossingByFlowId.get(10)?.crosses).toBe(true);
        expect(crossingByFlowId.get(11)?.crosses).toBe(false);
    });

    it("round-trips Trust Boundaries, flows, and threats via Threat Dragon v2 JSON", () => {
        const exported = buildThreatDragonV2Json({
            title: "Customer Billing Portal",
            methodology: "STRIDE",
            components: [
                {
                    id: 1,
                    name: "Cardholder Zone",
                    type: "Trust Boundary",
                    x: 200,
                    y: 40,
                    description: formatBoundaryDescription(450, 280, "PCI"),
                },
                { id: 2, name: "Payment API", type: "API", x: 240, y: 100 },
                { id: 3, name: "Ledger DB", type: "Database", x: 460, y: 180 },
            ],
            flows: [{ id: 10, sourceComponentId: 2, targetComponentId: 3, protocol: "mTLS", isEncrypted: true }],
            risks: [
                {
                    id: 99,
                    title: "SQL Injection on Payment API",
                    componentName: "Payment API",
                    threatCategory: "Tampering",
                    inherentRisk: "High",
                    status: "identified",
                    customMitigationPlan: "Parameterized queries",
                },
            ],
        });

        expect(exported.version).toBe("2.2.0");
        const parsed = parseThreatDragonJson(exported);
        expect(parsed.title).toBe("Customer Billing Portal");
        expect(parsed.components).toHaveLength(3);
        expect(parsed.components.find((c) => c.name === "Cardholder Zone")?.type).toBe("Trust Boundary");
        expect(parsed.flows).toHaveLength(1);
        expect(parsed.threats).toHaveLength(1);
        expect(parsed.threats[0].title).toBe("SQL Injection on Payment API");
        expect(parsed.threats[0].mitigation).toBe("Parameterized queries");
    });
});
