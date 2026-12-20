import { describe, expect, it } from "vitest";
import {
    generateCycloneDxFromRepoFiles,
    isSbomSatisfyingSupplyChainControls,
} from "../interchange/sbomFromRepo";

describe("sbomFromRepo CycloneDX 1.5 generator", () => {
    it("generates a valid CycloneDX 1.5 SBOM from package.json, requirements.txt, and go.mod", () => {
        const res = generateCycloneDxFromRepoFiles({
            appName: "Sectutor/GRCompliance-Core",
            repoUrl: "https://github.com/Sectutor/GRCompliance-Core",
            commitSha: "6fa0d55123456789",
            fileContents: {
                "package.json": JSON.stringify({
                    dependencies: { express: "^4.21.2", zod: "^3.24.1" },
                    devDependencies: { vitest: "^4.0.0" },
                }),
                "requirements.txt": "fastapi==0.115.0\n# comment\nuvicorn>=0.30.0\n",
                "go.mod": "module example.com/app\nrequire (\n\tgithub.com/gin-gonic/gin v1.10.0\n)\n",
            },
        });

        expect(res).not.toBeNull();
        expect(res!.sourceKind).toBe("generated_from_manifests");
        expect(res!.summary.format).toBe("cyclonedx");
        expect(res!.summary.specVersion).toBe("1.5");
        expect(res!.summary.totalComponents).toBe(6);
        expect(res!.sourceManifests).toHaveLength(3);

        const check = isSbomSatisfyingSupplyChainControls(res!.summary);
        expect(check.scvsSatisfied).toBe(true);
        expect(check.asvs15Satisfied).toBe(true);
    });

    it("prefers a committed CycloneDX SBOM and flags Critical/High CVEs", () => {
        const committed = {
            bomFormat: "CycloneDX",
            specVersion: "1.5",
            metadata: { component: { name: "billing-api", version: "2.0.0" } },
            components: [{ type: "library", name: "lodash", version: "4.17.15" }],
            vulnerabilities: [
                { id: "CVE-2020-8203", ratings: [{ severity: "high" }], affects: [{ ref: "lodash@4.17.15" }] },
            ],
        };
        const res = generateCycloneDxFromRepoFiles({
            appName: "billing-api",
            repoUrl: "https://github.com/acme/billing-api",
            commitSha: "abcdef12",
            fileContents: {
                "sbom.cdx.json": JSON.stringify(committed),
                "package.json": JSON.stringify({ dependencies: { express: "4.21.0" } }),
            },
        });

        expect(res).not.toBeNull();
        expect(res!.sourceKind).toBe("committed_sbom");
        expect(res!.summary.criticalOrHighVulnCount).toBe(1);

        const check = isSbomSatisfyingSupplyChainControls(res!.summary);
        expect(check.scvsSatisfied).toBe(true);
        expect(check.asvs15Satisfied).toBe(false);
    });
});
