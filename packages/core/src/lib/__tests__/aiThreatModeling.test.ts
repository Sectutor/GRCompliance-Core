import { describe, expect, it } from "vitest";
import {
    collectAiThreatRulesForModel,
    evaluateAiFlowThreats,
    extractAiSystemIdsFromComponents,
    inferAiGovernanceMetadata,
    isAiComponentType,
    isAiMethodology,
    mergeAiSystemTag,
    parseLinkedAiSystemIds,
} from "../aiThreatModeling";
import { detectBoundaryCrossings, formatBoundaryDescription } from "../threatDragonSync";

describe("aiThreatModeling rules, flow analysis, and NIST AI RMF metadata", () => {
    it("recognizes AI methodologies and AI component types", () => {
        expect(isAiMethodology("OWASP_LLM")).toBe(true);
        expect(isAiMethodology("OWASP_AGENTIC")).toBe(true);
        expect(isAiMethodology("MITRE_ATLAS")).toBe(true);
        expect(isAiMethodology("AI_COMBINED")).toBe(true);
        expect(isAiMethodology("STRIDE")).toBe(false);

        expect(isAiComponentType("Prompt Guardrail")).toBe(true);
        expect(isAiComponentType("RAG Retriever")).toBe(true);
        expect(isAiComponentType("MCP Tool Server")).toBe(true);
        expect(isAiComponentType("Model Registry")).toBe(true);
        expect(isAiComponentType("Database")).toBe(false);
    });

    it("detects AI data-flow threats for unguarded prompts, RAG poisoning, MCP agency, and model supply chain", () => {
        const components = [
            {
                id: 1,
                name: "AI Enclave",
                type: "Trust Boundary",
                x: 280,
                y: 40,
                description: formatBoundaryDescription(560, 420, "AI Enclave"),
            },
            { id: 2, name: "External User", type: "Actor", x: 30, y: 120 },
            { id: 3, name: "Enterprise LLM", type: "LLM Model", x: 340, y: 120 },
            { id: 4, name: "Customer Vector DB", type: "Vector DB", x: 340, y: 280 },
            { id: 5, name: "Ops AI Agent", type: "AI Agent", x: 560, y: 120 },
            { id: 6, name: "MCP Tool Server", type: "MCP Tool Server", x: 560, y: 280 },
            { id: 7, name: "Training Pipeline", type: "Training Pipeline", x: 30, y: 340 },
            { id: 8, name: "Model Registry", type: "Model Registry", x: 560, y: 360 },
        ];

        const flows = [
            { id: 10, sourceComponentId: 2, targetComponentId: 3, protocol: "HTTPS", isEncrypted: true },
            { id: 11, sourceComponentId: 2, targetComponentId: 4, protocol: "HTTPS", isEncrypted: true },
            { id: 12, sourceComponentId: 5, targetComponentId: 6, protocol: "mTLS", isEncrypted: true },
            { id: 13, sourceComponentId: 7, targetComponentId: 8, protocol: "HTTP", isEncrypted: false },
        ];

        const { crossingByFlowId } = detectBoundaryCrossings(components, flows);
        const flowThreats = evaluateAiFlowThreats(components, flows, crossingByFlowId);
        const titles = flowThreats.map((t) => t.title);

        expect(titles.some((t) => t.includes("Unguarded Direct Prompt Path"))).toBe(true);
        expect(titles.some((t) => t.includes("Untrusted Ingestion to RAG Store"))).toBe(true);
        expect(titles.some((t) => t.includes("Unvalidated AI Output to Action Sink"))).toBe(true);
        expect(titles.some((t) => t.includes("Unverified Model Weight Promotion"))).toBe(true);

        const combined = collectAiThreatRulesForModel("AI_COMBINED", components, flows, crossingByFlowId);
        expect(combined.some((t) => Boolean(t.asiTag))).toBe(true);
        expect(combined.some((t) => Boolean(t.atlasTechnique))).toBe(true);
        expect(combined.some((t) => t.aiRmfCategory === "Manage")).toBe(true);
    });

    it("infers NIST AI RMF categories and extracts AI System links cleanly", () => {
        const gov = inferAiGovernanceMetadata({
            title: "Unsigned Model Registry Supply Chain Compromise",
            methodology: "MITRE_ATLAS",
        });
        expect(gov.isAiRisk).toBe(true);
        expect(gov.aiRmfCategory).toBe("Govern");

        const agentic = inferAiGovernanceMetadata({
            title: "ASI02: Excessive Agency on MCP Tool Server",
            methodology: "OWASP_AGENTIC",
        });
        expect(agentic.isAiRisk).toBe(true);
        expect(agentic.asiTag).toBe("ASI02");
        expect(agentic.aiRmfCategory).toBe("Manage");

        const merged = mergeAiSystemTag(["SEC_PROJ:2"], 7);
        expect(parseLinkedAiSystemIds(merged)).toEqual([7]);
        expect(extractAiSystemIdsFromComponents([{ description: "[AI System #14] Copilot" }])).toEqual([14]);
    });
});
