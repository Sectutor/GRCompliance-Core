import { describe, expect, it } from "vitest";
import {
    computeAssurancePostureFromControls,
    deriveAssuranceMappingsForThreatModel,
    matchesAssuranceThreatScope,
    normalizeAssuranceSlug,
} from "../assuranceThreatBridge";

describe("assuranceThreatBridge (SCVS, OpenSSF, MASVS)", () => {
    it("derives MASVS controls for Mobile Client architectures and boundary flows", () => {
        const recs = deriveAssuranceMappingsForThreatModel({
            methodology: "STRIDE",
            components: [
                { name: "iOS Mobile App", type: "Mobile Client", description: "Native app" },
                { name: "Mobile BFF API", type: "API", description: "OIDC session API" },
            ],
            risks: [
                { title: "Insecure Storage on Mobile Client", description: "Token leakage in device cache", category: "Information Disclosure" },
                { title: "Trust Boundary Crossing: Unencrypted HTTPS TLS PINNING", description: "Boundary MitM risk", category: "Spoofing" },
            ],
        });

        const ids = recs.map((r) => r.requirementId);
        expect(ids).toContain("MASVS-NETWORK-1");
        expect(ids).toContain("MASVS-NETWORK-2");
        expect(ids).toContain("MASVS-STORAGE-1");
        expect(ids).toContain("MASVS-AUTH-1");
        expect(ids).toContain("OSPS-ANA-01");
    });

    it("derives SCVS and OpenSSF controls for CI/CD, containers, and AI supply chain models", () => {
        const recs = deriveAssuranceMappingsForThreatModel({
            methodology: "MITRE_ATLAS",
            components: [
                { name: "Fine-Tuning Pipeline", type: "Training Pipeline" },
                { name: "Signed Model Registry", type: "Model Registry" },
                { name: "Runtime Pod", type: "Container" },
            ],
            risks: [
                { title: "LLM03: Unsigned Model Weight & SBOM Tampering", description: "Supply chain dependency compromise" },
            ],
        });

        const ids = recs.map((r) => r.requirementId);
        expect(ids).toContain("SCVS-1.4");
        expect(ids).toContain("SCVS-2.1");
        expect(ids).toContain("SCVS-3.4");
        expect(ids).toContain("SCVS-4.12");
        expect(ids).toContain("OSPS-SEC-05");
    });

    it("computes SCVS/OpenSSF/MASVS posture percentages and scopes open threats accurately", () => {
        expect(normalizeAssuranceSlug("scvs")).toBe("scvs");
        expect(normalizeAssuranceSlug("OpenSSF")).toBe("openssf");
        expect(normalizeAssuranceSlug("MASVS")).toBe("masvs");
        expect(normalizeAssuranceSlug("iso27001")).toBeNull();

        expect(matchesAssuranceThreatScope("masvs", { title: "Mobile Client Biometric Auth Bypass" })).toBe(true);
        expect(matchesAssuranceThreatScope("scvs", { title: "Unsigned Artifact in Model Registry (SBOM)" })).toBe(true);
        expect(matchesAssuranceThreatScope("openssf", { title: "Leaked API Secret Key in Container CI" })).toBe(true);

        const posture = computeAssurancePostureFromControls([
            { id: 1, code: "SCVS-1.4", framework: "OWASP Software Component Verification Standard (SCVS)", status: "implemented" },
            { id: 2, code: "SCVS-2.1", framework: "OWASP Software Component Verification Standard (SCVS)", status: "pending" },
            { id: 3, code: "OSPS-SEC-03", framework: "OpenSSF Security Hygiene", status: "implemented" },
            { id: 4, code: "MASVS-STORAGE-1", framework: "OWASP MASVS (Mobile Security)", status: "in_progress" },
        ]);
        expect(posture.scvs).toEqual({ total: 2, implemented: 1, inProgress: 0, pct: 50 });
        expect(posture.openssf).toEqual({ total: 1, implemented: 1, inProgress: 0, pct: 100 });
        expect(posture.masvs).toEqual({ total: 1, implemented: 0, inProgress: 1, pct: 0 });
    });
});
