import { parseSbomDocument, type SbomParseSummary } from "./sbomParser";

export interface GeneratedCycloneDxResult {
    cyclonedxJson: Record<string, unknown>;
    summary: SbomParseSummary;
    sourceManifests: string[];
    sourceKind: "committed_sbom" | "generated_from_manifests";
    osvEnriched?: boolean;
}

interface RawManifestComponent {
    name: string;
    version: string;
    purl: string;
    type: "library";
    scope?: "required" | "optional";
}

function cleanVersion(raw: string): string {
    return String(raw || "unknown")
        .trim()
        .replace(/^[\^~>=<*]+\s*/, "")
        .split(/\s+/)[0] || "unknown";
}

function extractFromPackageJson(content: string, out: Map<string, RawManifestComponent>) {
    try {
        const pkg = JSON.parse(content);
        const addMap = (deps: Record<string, unknown> | undefined, scope: "required" | "optional") => {
            if (!deps || typeof deps !== "object") return;
            for (const [name, ver] of Object.entries(deps)) {
                if (!name || typeof ver !== "string") continue;
                const version = cleanVersion(ver);
                if (version === "*" || version === "workspace:*") continue;
                const key = `npm:${name}@${version}`;
                if (!out.has(key)) {
                    const encodedName = name.startsWith("@")
                        ? `%40${name.slice(1)}`
                        : name;
                    out.set(key, {
                        name,
                        version,
                        purl: `pkg:npm/${encodedName}@${version}`,
                        type: "library",
                        scope,
                    });
                }
            }
        };
        addMap(pkg.dependencies, "required");
        addMap(pkg.devDependencies, "optional");
    } catch {
        // Ignore malformed package.json cleanly
    }
}

function extractFromRequirementsTxt(content: string, out: Map<string, RawManifestComponent>) {
    for (const rawLine of content.split(/\r?\n/)) {
        const line = rawLine.split("#")[0].trim();
        if (!line || line.startsWith("-")) continue;
        const m = line.match(/^([A-Za-z0-9_.-]+)(?:\[[^\]]+\])?\s*(?:==|>=|~=|>|<|!=)?\s*([A-Za-z0-9_.*+-]+)?/);
        if (!m) continue;
        const name = m[1];
        const version = cleanVersion(m[2] || "latest");
        const key = `pypi:${name.toLowerCase()}@${version}`;
        if (!out.has(key)) {
            out.set(key, {
                name,
                version,
                purl: `pkg:pypi/${name.toLowerCase()}@${version}`,
                type: "library",
                scope: "required",
            });
        }
    }
}

function extractFromGoMod(content: string, out: Map<string, RawManifestComponent>) {
    for (const rawLine of content.split(/\r?\n/)) {
        const line = rawLine.split("//")[0].trim();
        const m = line.match(/^([a-z0-9.-]+\.[a-z]{2,}\/[^\s]+)\s+(v[0-9][^\s]*)/i);
        if (!m) continue;
        const name = m[1];
        const version = m[2];
        const key = `golang:${name}@${version}`;
        if (!out.has(key)) {
            out.set(key, {
                name,
                version,
                purl: `pkg:golang/${name}@${version}`,
                type: "library",
                scope: "required",
            });
        }
    }
}

function extractFromCargoToml(content: string, out: Map<string, RawManifestComponent>) {
    let inDeps = false;
    for (const rawLine of content.split(/\r?\n/)) {
        const line = rawLine.split("#")[0].trim();
        if (!line) continue;
        if (line.startsWith("[")) {
            inDeps = /^\[(dev-)?dependencies\]$/i.test(line);
            continue;
        }
        if (!inDeps) continue;
        const m = line.match(/^([A-Za-z0-9_-]+)\s*=\s*(?:"([^"]+)"|\{[^}]*version\s*=\s*"([^"]+)")/);
        if (!m) continue;
        const name = m[1];
        const version = cleanVersion(m[2] || m[3] || "latest");
        const key = `cargo:${name}@${version}`;
        if (!out.has(key)) {
            out.set(key, {
                name,
                version,
                purl: `pkg:cargo/${name}@${version}`,
                type: "library",
                scope: "required",
            });
        }
    }
}

/**
 * Builds a valid CycloneDX 1.5 SBOM from inspected Git repository manifests,
 * or parses an already-committed CycloneDX/SPDX SBOM file if found in the repo.
 */
export function generateCycloneDxFromRepoFiles(params: {
    appName: string;
    repoUrl: string;
    commitSha: string;
    fileContents: Record<string, string>;
}): GeneratedCycloneDxResult | null {
    // 1. Prefer an existing committed CycloneDX / SPDX SBOM file if present
    for (const [filePath, content] of Object.entries(params.fileContents)) {
        if (/(^|\/)(sbom|bom|cyclonedx|spdx)[^/]*\.json$/i.test(filePath)) {
            try {
                const parsed = JSON.parse(content);
                if (parsed?.bomFormat === "CycloneDX" || parsed?.spdxVersion) {
                    const summary = parseSbomDocument(parsed);
                    return {
                        cyclonedxJson: parsed,
                        summary,
                        sourceManifests: [filePath],
                        sourceKind: "committed_sbom",
                    };
                }
            } catch {
                // Fall through to manifest generation
            }
        }
    }

    // 2. Generate CycloneDX 1.5 from package manifests
    const compMap = new Map<string, RawManifestComponent>();
    const sourceManifests: string[] = [];

    for (const [filePath, content] of Object.entries(params.fileContents)) {
        if (/(^|\/)package\.json$/i.test(filePath)) {
            extractFromPackageJson(content, compMap);
            sourceManifests.push(filePath);
        } else if (/(^|\/)requirements[^/]*\.txt$/i.test(filePath)) {
            extractFromRequirementsTxt(content, compMap);
            sourceManifests.push(filePath);
        } else if (/(^|\/)go\.mod$/i.test(filePath)) {
            extractFromGoMod(content, compMap);
            sourceManifests.push(filePath);
        } else if (/(^|\/)Cargo\.toml$/i.test(filePath)) {
            extractFromCargoToml(content, compMap);
            sourceManifests.push(filePath);
        }
    }

    if (compMap.size === 0) return null;

    const components = Array.from(compMap.values()).sort((a, b) => a.name.localeCompare(b.name));
    const cyclonedxJson: Record<string, unknown> = {
        bomFormat: "CycloneDX",
        specVersion: "1.5",
        version: 1,
        metadata: {
            timestamp: new Date().toISOString(),
            tools: [{ vendor: "GRCompliance", name: "Git SBOM Generator", version: "1.0.0" }],
            component: {
                type: "application",
                name: params.appName,
                version: params.commitSha.slice(0, 8),
                externalReferences: [{ type: "vcs", url: params.repoUrl }],
            },
        },
        components: components.map((c) => ({
            type: c.type,
            name: c.name,
            version: c.version,
            purl: c.purl,
            scope: c.scope,
        })),
    };

    const summary = parseSbomDocument(cyclonedxJson);
    return {
        cyclonedxJson,
        summary,
        sourceManifests,
        sourceKind: "generated_from_manifests",
    };
}

export function isSbomSatisfyingSupplyChainControls(summary: SbomParseSummary): {
    scvsSatisfied: boolean;
    asvs15Satisfied: boolean;
    reason: string;
} {
    const hasComponents = summary.totalComponents > 0;
    const cleanCves = summary.criticalOrHighVulnCount === 0;
    const scvsSatisfied = hasComponents;
    const asvs15Satisfied = hasComponents && cleanCves;
    const reason = !hasComponents
        ? "SBOM contains 0 components."
        : !cleanCves
          ? `SBOM has ${summary.criticalOrHighVulnCount} Critical/High CVE(s) requiring remediation before closing supply-chain risks.`
          : `Valid ${summary.format.toUpperCase()} ${summary.specVersion} SBOM with ${summary.totalComponents} components and 0 Critical/High CVEs.`;
    return { scvsSatisfied, asvs15Satisfied, reason };
}

function normalizeOsvSeverity(raw?: string | null): "critical" | "high" | "medium" | "low" {
    const v = String(raw || "").toLowerCase();
    if (v.includes("critical")) return "critical";
    if (v.includes("high")) return "high";
    if (v.includes("moderate") || v.includes("medium")) return "medium";
    return "low";
}

/**
 * Enriches a generated CycloneDX 1.5 SBOM with live vulnerability data from Google's
 * open OSV.dev batch API (non-blocking: returns original SBOM if offline or timed out).
 */
export async function enrichSbomWithOsvCves(
    sbom: GeneratedCycloneDxResult | null,
    timeoutMs = 5000
): Promise<GeneratedCycloneDxResult | null> {
    if (!sbom) return null;
    if (sbom.summary.vulnerabilities.length > 0) {
        return { ...sbom, osvEnriched: true };
    }

    const queryable = sbom.summary.components
        .filter((c) => c.purl && c.version && c.version !== "unknown" && !c.version.includes("*"))
        .slice(0, 200);

    if (queryable.length === 0) return { ...sbom, osvEnriched: true };

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
        const batchResp = await fetch("https://api.osv.dev/v1/querybatch", {
            method: "POST",
            headers: { "Content-Type": "application/json", "User-Agent": "GRCompliance-SBOM/1.0" },
            body: JSON.stringify({
                queries: queryable.map((c) => ({ package: { purl: c.purl } })),
            }),
            signal: controller.signal,
        });

        if (!batchResp.ok) {
            return { ...sbom, osvEnriched: false };
        }

        const batchData: any = await batchResp.json();
        const results: any[] = Array.isArray(batchData?.results) ? batchData.results : [];

        // Map vulnId -> set of affected purls
        const vulnAffects = new Map<string, Set<string>>();
        results.forEach((res, idx) => {
            const comp = queryable[idx];
            if (!comp || !Array.isArray(res?.vulns)) return;
            for (const v of res.vulns) {
                if (!v?.id) continue;
                const id = String(v.id);
                if (!vulnAffects.has(id)) vulnAffects.set(id, new Set());
                vulnAffects.get(id)!.add(comp.purl || `${comp.name}@${comp.version}`);
            }
        });

        if (vulnAffects.size === 0) {
            return { ...sbom, osvEnriched: true };
        }

        // Fetch details for up to 20 unique vulnerabilities in parallel
        const uniqueIds = Array.from(vulnAffects.keys()).slice(0, 20);
        const detailed = await Promise.all(
            uniqueIds.map(async (osvId) => {
                try {
                    const r = await fetch(`https://api.osv.dev/v1/vulns/${encodeURIComponent(osvId)}`, {
                        headers: { "User-Agent": "GRCompliance-SBOM/1.0" },
                        signal: controller.signal,
                    });
                    if (!r.ok) return null;
                    const j: any = await r.json();
                    const cveAlias = Array.isArray(j?.aliases)
                        ? j.aliases.find((a: string) => /^CVE-/i.test(a))
                        : undefined;
                    const sevRaw = j?.database_specific?.severity || j?.severity?.[0]?.score || "medium";
                    const severity = normalizeOsvSeverity(sevRaw);
                    const affectedRefs = Array.from(vulnAffects.get(osvId) || []);
                    return {
                        id: cveAlias || osvId,
                        source: { name: "OSV.dev", url: `https://osv.dev/vulnerability/${osvId}` },
                        ratings: [{ severity }],
                        description: String(j?.summary || j?.details || `Vulnerability ${osvId}`).slice(0, 240),
                        affects: affectedRefs.map((ref) => ({ ref })),
                    };
                } catch {
                    return null;
                }
            })
        );

        const validVulns = detailed.filter(Boolean);
        if (validVulns.length === 0) {
            return { ...sbom, osvEnriched: true };
        }

        const updatedJson: Record<string, unknown> = {
            ...sbom.cyclonedxJson,
            vulnerabilities: validVulns,
        };
        const updatedSummary = parseSbomDocument(updatedJson);
        return {
            ...sbom,
            cyclonedxJson: updatedJson,
            summary: updatedSummary,
            osvEnriched: true,
        };
    } catch {
        return { ...sbom, osvEnriched: false };
    } finally {
        clearTimeout(timer);
    }
}
