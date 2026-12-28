/**
 * SARIF 2.1.0 Ingestion & Control Mapping Engine
 *
 * Parses Static Analysis Results Interchange Format (SARIF 2.1.0) outputs from
 * GitHub Advanced Security, Snyk, Semgrep, Trivy, Wiz, Grype, SonarQube, CodeQL,
 * etc. into normalized compliance findings mapped to ISO 27001, SOC 2, NIS2,
 * and NIST SP 800-53 controls.
 */

export type NormalizedSeverity = "critical" | "high" | "medium" | "low" | "info";

export interface SarifNormalizedFinding {
  ruleId: string;
  ruleName: string;
  message: string;
  severity: NormalizedSeverity;
  toolName: string;
  toolVersion?: string;
  filePath?: string;
  startLine?: number;
  cweIds: string[];
  mappedControlTags: string[];
  fingerprint?: string;
}

export interface SarifParseSummary {
  schemaVersion: string;
  tools: Array<{ name: string; version?: string; findingCount: number }>;
  totalFindings: number;
  countsBySeverity: Record<NormalizedSeverity, number>;
  findings: SarifNormalizedFinding[];
  mappedControlTags: string[];
}

function mapSarifLevelToSeverity(
  level?: string,
  securitySeverityScore?: number,
): NormalizedSeverity {
  if (typeof securitySeverityScore === "number" && !Number.isNaN(securitySeverityScore)) {
    if (securitySeverityScore >= 9.0) return "critical";
    if (securitySeverityScore >= 7.0) return "high";
    if (securitySeverityScore >= 4.0) return "medium";
    if (securitySeverityScore > 0) return "low";
  }
  switch ((level || "").toLowerCase()) {
    case "error":
      return "high";
    case "warning":
      return "medium";
    case "note":
      return "low";
    default:
      return "info";
  }
}

function extractCweIds(tags: unknown, ruleId: string): string[] {
  const found = new Set<string>();
  const scan = (val: string) => {
    const matches = val.match(/CWE-\d+/gi);
    if (matches) {
      for (const m of matches) found.add(m.toUpperCase());
    }
  };
  scan(ruleId);
  if (Array.isArray(tags)) {
    for (const t of tags) {
      if (typeof t === "string") scan(t);
    }
  }
  return Array.from(found);
}

function mapFindingToControlTags(ruleId: string, cweIds: string[], message: string): string[] {
  const tags = new Set<string>([
    "ISO27001:A.8.8", // Management of technical vulnerabilities
    "SOC2:CC7.1",     // Detection and monitoring
    "NIS2:Art.21(2)(e)", // Vulnerability handling & disclosure
    "NIST800-53:RA-5",
  ]);
  const haystack = `${ruleId} ${cweIds.join(" ")} ${message}`.toLowerCase();

  if (/secret|token|password|credential|key|cwe-798|cwe-259/.test(haystack)) {
    tags.add("ISO27001:A.8.24");
    tags.add("SOC2:CC6.1");
    tags.add("NIST800-53:IA-5");
  }
  if (/sql|xss|injection|csrf|ssrf|cwe-89|cwe-79|cwe-78/.test(haystack)) {
    tags.add("ISO27001:A.8.28"); // Secure coding
    tags.add("NIST800-53:SI-10");
  }
  if (/crypto|tls|ssl|cipher|hash|md5|sha1|cwe-327|cwe-328/.test(haystack)) {
    tags.add("ISO27001:A.8.24");
    tags.add("NIS2:Art.21(2)(h)");
    tags.add("NIST800-53:SC-13");
  }
  if (/auth|jwt|session|rbac|acl|cwe-287|cwe-862|cwe-863/.test(haystack)) {
    tags.add("ISO27001:A.8.3");
    tags.add("SOC2:CC6.2");
    tags.add("NIST800-53:AC-3");
  }

  return Array.from(tags);
}

export function parseSarifDocument(raw: string | Record<string, unknown>): SarifParseSummary {
  const doc = typeof raw === "string" ? (JSON.parse(raw) as Record<string, any>) : (raw as Record<string, any>);
  if (!doc || typeof doc !== "object" || !Array.isArray(doc.runs)) {
    throw new Error("Invalid SARIF document: missing 'runs' array");
  }

  const schemaVersion = typeof doc.version === "string" ? doc.version : "2.1.0";
  const findings: SarifNormalizedFinding[] = [];
  const tools: Array<{ name: string; version?: string; findingCount: number }> = [];
  const countsBySeverity: Record<NormalizedSeverity, number> = {
    critical: 0,
    high: 0,
    medium: 0,
    low: 0,
    info: 0,
  };
  const allControlTags = new Set<string>();

  for (const run of doc.runs) {
    const driver = run?.tool?.driver ?? {};
    const toolName = typeof driver.name === "string" ? driver.name : "Unknown Scanner";
    const toolVersion =
      typeof driver.semanticVersion === "string"
        ? driver.semanticVersion
        : typeof driver.version === "string"
          ? driver.version
          : undefined;

    const rulesById = new Map<string, any>();
    if (Array.isArray(driver.rules)) {
      for (const r of driver.rules) {
        if (r?.id) rulesById.set(String(r.id), r);
      }
    }

    const results = Array.isArray(run?.results) ? run.results : [];
    tools.push({ name: toolName, version: toolVersion, findingCount: results.length });

    for (const res of results) {
      const ruleId = String(res?.ruleId || "UNKNOWN-RULE");
      const ruleMeta = rulesById.get(ruleId);
      const ruleName =
        ruleMeta?.shortDescription?.text ||
        ruleMeta?.name ||
        ruleId;
      const message = String(res?.message?.text || res?.message?.markdown || ruleName);

      const rawScore =
        res?.properties?.["security-severity"] ??
        ruleMeta?.properties?.["security-severity"];
      const parsedScore = rawScore != null ? Number(rawScore) : undefined;
      const severity = mapSarifLevelToSeverity(
        res?.level || ruleMeta?.defaultConfiguration?.level,
        parsedScore,
      );

      const loc = res?.locations?.[0]?.physicalLocation;
      const filePath = loc?.artifactLocation?.uri ? String(loc.artifactLocation.uri) : undefined;
      const startLine =
        typeof loc?.region?.startLine === "number" ? loc.region.startLine : undefined;

      const cweIds = extractCweIds(
        [...(ruleMeta?.properties?.tags ?? []), ...(res?.properties?.tags ?? [])],
        ruleId,
      );
      const mappedControlTags = mapFindingToControlTags(ruleId, cweIds, message);
      for (const t of mappedControlTags) allControlTags.add(t);

      const fingerprint =
        res?.partialFingerprints?.primaryLocationLineHash ||
        res?.fingerprints?.primary ||
        undefined;

      countsBySeverity[severity]++;
      findings.push({
        ruleId,
        ruleName,
        message,
        severity,
        toolName,
        toolVersion,
        filePath,
        startLine,
        cweIds,
        mappedControlTags,
        fingerprint: fingerprint ? String(fingerprint) : undefined,
      });
    }
  }

  return {
    schemaVersion,
    tools,
    totalFindings: findings.length,
    countsBySeverity,
    findings,
    mappedControlTags: Array.from(allControlTags),
  };
}
