import { describe, expect, it } from "vitest";
import asvs5Catalog from "../../data/frameworks/owaspAsvs5Catalog.json";
import {
    ASVS5_LEVEL_TOTALS,
    CONTROL_CHECK_SPECS,
    evaluateGitEvidence,
    parseGitHubRepoUrl,
    selectHighSignalRepoFiles,
} from "../gitMitigationVerifier";

describe("gitMitigationVerifier", () => {
    it("parses HTTPS, SSH, and shorthand GitHub repository URLs", () => {
        expect(parseGitHubRepoUrl("https://github.com/Sectutor/GRCompliance-Core")).toEqual({
            owner: "Sectutor",
            repo: "GRCompliance-Core",
        });
        expect(parseGitHubRepoUrl("git@github.com:Sectutor/GRCompliance-Core.git")).toEqual({
            owner: "Sectutor",
            repo: "GRCompliance-Core",
        });
        expect(parseGitHubRepoUrl("Sectutor/GRCompliance-Core")).toEqual({
            owner: "Sectutor",
            repo: "GRCompliance-Core",
        });
        expect(parseGitHubRepoUrl("not a url")).toBeNull();
    });

    it("maps every ASVS 5.0.0 static check to an official control ID in owaspAsvs5Catalog.json", () => {
        const officialIds = new Set<string>();
        for (const chapter of asvs5Catalog as Array<{ controls: Array<{ id: string }> }>) {
            for (const c of chapter.controls) {
                officialIds.add(c.id);
            }
        }
        const asvsSpecs = CONTROL_CHECK_SPECS.filter((s) => s.framework === "OWASP ASVS 5.0.0");
        expect(asvsSpecs.length).toBeGreaterThanOrEqual(45);
        for (const spec of asvsSpecs) {
            expect(officialIds.has(spec.controlId), `Missing official ID: ${spec.controlId}`).toBe(true);
            expect(["L1", "L2", "L3"]).toContain(spec.asvsLevel);
        }
    });

    it("scopes checks by ASVS level (L1 < L2 < L3) and computes exact coverage breakdown", () => {
        const baseParams = {
            repoUrl: "https://github.com/Sectutor/GRCompliance-Core",
            owner: "Sectutor",
            repo: "GRCompliance-Core",
            branch: "main",
            commitSha: "6fa0d55123456789",
            allPaths: ["package.json", "package-lock.json", "SECURITY.md", ".github/workflows/ci.yml"],
            fileContents: {
                "package.json": `{"dependencies":{"drizzle-orm":"^0.30.0","zod":"^3.23.0","helmet":"^7.0.0","bcryptjs":"^2.4.3"}}`,
                ".github/workflows/ci.yml": `run: npm ci && gitleaks detect`,
            },
            projectRisks: [],
        };

        const l1 = evaluateGitEvidence({ ...baseParams, asvsLevel: "L1" });
        const l2 = evaluateGitEvidence({ ...baseParams, asvsLevel: "L2" });
        const l3 = evaluateGitEvidence({ ...baseParams, asvsLevel: "L3" });

        expect(l1.asvsCoverage.totalStandardControls).toBe(ASVS5_LEVEL_TOTALS.L1);
        expect(l2.asvsCoverage.totalStandardControls).toBe(ASVS5_LEVEL_TOTALS.L2);
        expect(l3.asvsCoverage.totalStandardControls).toBe(ASVS5_LEVEL_TOTALS.L3);

        expect(l1.controls.length).toBeLessThan(l2.controls.length);
        expect(l2.controls.length).toBeLessThan(l3.controls.length);

        for (const rep of [l1, l2, l3]) {
            expect(rep.asvsCoverage.automatedStaticChecks + rep.asvsCoverage.manualOrRuntimeReview).toBe(
                rep.asvsCoverage.totalStandardControls
            );
            expect(rep.asvsCoverage.inScopeStaticChecks + rep.asvsCoverage.notApplicableChecks).toBe(
                rep.asvsCoverage.automatedStaticChecks
            );
            expect(rep.asvsCoverage.verifiedInCode + rep.asvsCoverage.needsWorkInCode).toBe(
                rep.asvsCoverage.inScopeStaticChecks
            );
        }

        // Conditional controls (WebRTC, AI-GUARDRAIL) must be Not Applicable when not required by risks/mappings/stack
        const l2ById = new Map(l2.controls.map((c) => [c.controlId, c]));
        expect(l2ById.get("ASVS5-V17.2.2")?.verdict).toBe("not_applicable");
        expect(l2ById.get("ASVS5-V17.2.2")?.inScope).toBe(false);
        expect(l2ById.get("AI-GUARDRAIL")?.verdict).toBe("not_applicable");

        // When triggered by app architecture or a Threat Model risk, conditional controls move into scope
        const aiApp = evaluateGitEvidence({
            ...baseParams,
            asvsLevel: "L2",
            appContextText: "Customer Support RAG LLM Agent with file uploads",
            mappedControlIds: ["ASVS5-V17.2.2"],
            projectRisks: [
                { id: 201, title: "Prompt Injection on Support Agent", description: "LLM jailbreak", category: "Tampering", status: "open", inherentRisk: "High" },
            ],
        });
        const aiById = new Map(aiApp.controls.map((c) => [c.controlId, c]));
        expect(aiById.get("AI-GUARDRAIL")?.inScope).toBe(true);
        expect(aiById.get("AI-GUARDRAIL")?.requirementSource).toBe("risk_assessment");
        expect(aiById.get("ASVS5-V17.2.2")?.inScope).toBe(true);
        expect(aiById.get("ASVS5-V17.2.2")?.requirementSource).toBe("mapped_control");
        expect(aiById.get("ASVS5-V5.2.1")?.inScope).toBe(true);

        // AI-native verification mode activates AISVS checks as baseline and captures exact line numbers
        const aiModeReport = evaluateGitEvidence({
            ...baseParams,
            asvsLevel: "L2",
            verificationMode: "ai",
            fileContents: {
                ...baseParams.fileContents,
                "packages/core/src/server/llmService.ts": "line1\nconst maxTokens = 2048;\nconst model = 'gpt-4o';\n",
            },
        });
        expect(aiModeReport.verificationMode).toBe("ai");
        const aiModeById = new Map(aiModeReport.controls.map((c) => [c.controlId, c]));
        expect(aiModeById.get("AISVS-4.1")?.inScope).toBe(true);
        expect(aiModeById.get("AISVS-4.1")?.verdict).toBe("verified");
        expect(aiModeById.get("AISVS-4.1")?.evidenceLocations[0]?.line).toBe(2);
        expect(aiModeById.get("AISVS-6.1")?.verdict).toBe("verified");
        expect(aiModeById.get("AISVS-6.1")?.evidenceLocations[0]?.line).toBe(3);
    });

    it("selects high-signal security/config files and verifies ASVS 5.0.0, SCVS, OpenSSF, and risks", () => {
        const allPaths = [
            "package.json",
            "package-lock.json",
            "SECURITY.md",
            ".github/workflows/ci.yml",
            "Dockerfile",
            "packages/core/src/server/trpc.ts",
            "packages/core/src/assets/logo.png",
        ];

        const picked = selectHighSignalRepoFiles(allPaths, 10);
        expect(picked).toContain("package.json");
        expect(picked).toContain("SECURITY.md");
        expect(picked).toContain(".github/workflows/ci.yml");
        expect(picked).not.toContain("packages/core/src/assets/logo.png");

        const report = evaluateGitEvidence({
            repoUrl: "https://github.com/Sectutor/GRCompliance-Core",
            owner: "Sectutor",
            repo: "GRCompliance-Core",
            branch: "main",
            commitSha: "6fa0d55123456789",
            asvsLevel: "L2",
            allPaths,
            fileContents: {
                "package.json": `{"dependencies":{"drizzle-orm":"^0.30.0","zod":"^3.23.0","helmet":"^7.0.0","bcryptjs":"^2.4.3"}}`,
                "packages/core/src/server/trpc.ts": `
                    import { z } from "zod";
                    export const checkClientEditor = authorizeWorkspace;
                    const schema = z.object({ id: z.number() });
                    logActivity({ action: "audit" });
                `,
                ".github/workflows/ci.yml": `run: npm ci && gitleaks detect`,
            },
            projectRisks: [
                { id: 101, title: "SQL Injection on Core API", description: "Database query tampering", category: "Tampering", status: "open", inherentRisk: "High" },
                { id: 102, title: "Privilege Escalation / IDOR across tenants", description: "Missing RBAC check", category: "Elevation of Privilege", status: "open", inherentRisk: "Critical" },
                { id: 103, title: "Unrelated Physical Facility Badge Tailgating", description: "Lobby tailgating", category: "Physical", status: "open", inherentRisk: "Low" },
            ],
        });

        expect(report.summary.controlsVerified).toBeGreaterThanOrEqual(10);
        const byId = new Map(report.controls.map((c) => [c.controlId, c]));
        expect(byId.get("ASVS5-V1.2.4")?.verdict).toBe("verified");
        expect(byId.get("ASVS5-V2.2.1")?.verdict).toBe("verified");
        expect(byId.get("ASVS5-V8.2.1")?.verdict).toBe("verified");
        expect(byId.get("ASVS5-V16.2.1")?.verdict).toBe("verified");
        expect(byId.get("OSPS-SEC-01")?.verdict).toBe("verified");

        const riskById = new Map(report.risks.map((r) => [r.riskScenarioId, r]));
        expect(riskById.get(101)?.verdict).toBe("verified");
        expect(riskById.get(102)?.verdict).toBe("verified");
        expect(riskById.get(103)?.verdict).toBe("not_found");
    });
});
