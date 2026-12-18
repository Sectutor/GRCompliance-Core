import { describe, expect, it } from "vitest";
import {
    AI_DFD_SAMPLE_SPECS,
    extractJsonFromLlmText,
    normalizeAndLayoutGeneratedDfd,
    normalizeDfdComponentType,
    parseTechnicalSpecDeterministic,
} from "../aiDfdGenerator";

describe("aiDfdGenerator (Technical Spec to Editable DFD)", () => {
    it("normalizes common technology aliases to Threat Modeling palette types", () => {
        expect(normalizeDfdComponentType("postgresql", "Orders Postgres")).toBe("Database");
        expect(normalizeDfdComponentType("idp", "Okta SSO")).toBe("Identity Provider");
        expect(normalizeDfdComponentType("vector store", "pgvector Store")).toBe("Vector DB");
        expect(normalizeDfdComponentType(undefined, "Enterprise MCP Tool Server")).toBe("MCP Tool Server");
        expect(normalizeDfdComponentType("vpc", "Production Private Subnet")).toBe("Trust Boundary");
    });

    it("extracts JSON from fenced LLM responses and lays out non-overlapping Trust Boundaries & unencrypted edges", () => {
        const rawText = `Here is the extracted architecture:
\`\`\`json
{
  "suggestedModelName": "Billing Core DFD",
  "suggestedMethodology": "STRIDE",
  "components": [
    { "tempId": "u1", "name": "Web Browser", "type": "React Portal" },
    { "tempId": "api1", "name": "Billing API", "type": "REST API" },
    { "tempId": "db1", "name": "Billing Postgres", "type": "PostgreSQL" }
  ],
  "flows": [
    { "source": "Web Browser", "target": "Billing API", "protocol": "HTTPS", "isEncrypted": true },
    { "sourceTempId": "api1", "targetTempId": "db1", "protocol": "HTTP", "description": "Cleartext legacy bridge" }
  ]
}
\`\`\``;

        const extracted = extractJsonFromLlmText(rawText);
        const dfd = normalizeAndLayoutGeneratedDfd(extracted);

        expect(dfd.suggestedModelName).toBe("Billing Core DFD");
        expect(dfd.components.some((c) => c.type === "Trust Boundary")).toBe(true);
        const webNode = dfd.components.find((c) => c.name === "Web Browser")!;
        const boundary = dfd.components.find((c) => c.type === "Trust Boundary")!;
        const apiNode = dfd.components.find((c) => c.name === "Billing API")!;

        expect(webNode.x).toBeLessThan(boundary.x);
        expect(apiNode.x).toBeGreaterThanOrEqual(boundary.x);
        expect(dfd.flows).toHaveLength(2);
        expect(dfd.flows[1].isEncrypted).toBe(false);
    });

    it("parses complex technical specs deterministically for AI RAG/MCP and unencrypted legacy systems", () => {
        const aiSpec = AI_DFD_SAMPLE_SPECS.find((s) => s.id === "ai-rag-agent")!.spec;
        const aiDfd = parseTechnicalSpecDeterministic(aiSpec);
        expect(aiDfd.suggestedMethodology).toBe("OWASP_AGENTIC");
        expect(aiDfd.components.some((c) => c.type === "Prompt Guardrail")).toBe(true);
        expect(aiDfd.components.some((c) => c.type === "LLM Model")).toBe(true);
        expect(aiDfd.components.some((c) => c.type === "Vector DB")).toBe(true);
        expect(aiDfd.components.some((c) => c.type === "MCP Tool Server")).toBe(true);
        expect(aiDfd.flows.length).toBeGreaterThanOrEqual(4);

        const legacySpec = AI_DFD_SAMPLE_SPECS.find((s) => s.id === "healthcare-legacy")!.spec;
        const legacyDfd = parseTechnicalSpecDeterministic(legacySpec);
        expect(legacyDfd.components.some((c) => c.type === "Legacy System")).toBe(true);
        expect(legacyDfd.flows.some((f) => f.isEncrypted === false)).toBe(true);
    });
});
