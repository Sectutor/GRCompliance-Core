/**
 * CycloneDX (1.4–1.6) & SPDX (2.3) SBOM Ingestion Engine
 *
 * Parses software bills of materials into normalized supply-chain components,
 * license compliance flags, and embedded vulnerabilities to power NIS2
 * Art. 21(2)(d), EU CRA, and FedRAMP/CMMC supply-chain governance.
 */

export type SbomFormat = "cyclonedx" | "spdx";

export interface SbomComponent {
  name: string;
  version: string;
  purl?: string;
  type: string;
  supplier?: string;
  licenses: string[];
  copyleftRisk: boolean;
}

export interface SbomVulnerability {
  id: string;
  severity: "critical" | "high" | "medium" | "low" | "info";
  affectedRefs: string[];
  description?: string;
}

export interface SbomParseSummary {
  format: SbomFormat;
  specVersion: string;
  subjectName: string;
  totalComponents: number;
  uniqueSuppliers: string[];
  unknownLicenseCount: number;
  copyleftComponentCount: number;
  vulnerabilities: SbomVulnerability[];
  criticalOrHighVulnCount: number;
  components: SbomComponent[];
  mappedControlTags: string[];
}

const COPYLEFT_RE = /\b(AGPL|GPL|LGPL|SSPL|EUPL|CDDL|MPL-2\.0)\b/i;

function isCopyleftLicense(licenses: string[]): boolean {
  return licenses.some((l) => COPYLEFT_RE.test(l));
}

function normalizeVulnSeverity(raw?: string): SbomVulnerability["severity"] {
  switch ((raw || "").toLowerCase()) {
    case "critical":
      return "critical";
    case "high":
      return "high";
    case "medium":
    case "moderate":
      return "medium";
    case "low":
      return "low";
    default:
      return "info";
  }
}

function parseCycloneDx(doc: Record<string, any>): SbomParseSummary {
  const specVersion = String(doc.specVersion || "1.5");
  const subjectName = String(doc.metadata?.component?.name || "Unnamed Application");
  const rawComponents = Array.isArray(doc.components) ? doc.components : [];
  const suppliers = new Set<string>();
  let unknownLicenseCount = 0;
  let copyleftComponentCount = 0;

  const components: SbomComponent[] = rawComponents.map((c: any) => {
    const licenses: string[] = [];
    if (Array.isArray(c.licenses)) {
      for (const entry of c.licenses) {
        const id = entry?.license?.id || entry?.license?.name || entry?.expression;
        if (id) licenses.push(String(id));
      }
    }
    if (licenses.length === 0) unknownLicenseCount++;
    const copyleftRisk = isCopyleftLicense(licenses);
    if (copyleftRisk) copyleftComponentCount++;

    const supplier = c.supplier?.name || c.publisher || c.author || undefined;
    if (supplier) suppliers.add(String(supplier));

    return {
      name: String(c.name || "unknown"),
      version: String(c.version || "0.0.0"),
      purl: c.purl ? String(c.purl) : undefined,
      type: String(c.type || "library"),
      supplier: supplier ? String(supplier) : undefined,
      licenses,
      copyleftRisk,
    };
  });

  const rawVulns = Array.isArray(doc.vulnerabilities) ? doc.vulnerabilities : [];
  const vulnerabilities: SbomVulnerability[] = rawVulns.map((v: any) => {
    const ratingSeverity = Array.isArray(v.ratings) ? v.ratings[0]?.severity : undefined;
    const affectedRefs = Array.isArray(v.affects)
      ? v.affects.map((a: any) => String(a?.ref || "")).filter(Boolean)
      : [];
    return {
      id: String(v.id || "UNKNOWN-CVE"),
      severity: normalizeVulnSeverity(ratingSeverity),
      affectedRefs,
      description: v.description ? String(v.description) : undefined,
    };
  });

  const criticalOrHighVulnCount = vulnerabilities.filter(
    (v) => v.severity === "critical" || v.severity === "high",
  ).length;

  return {
    format: "cyclonedx",
    specVersion,
    subjectName,
    totalComponents: components.length,
    uniqueSuppliers: Array.from(suppliers),
    unknownLicenseCount,
    copyleftComponentCount,
    vulnerabilities,
    criticalOrHighVulnCount,
    components,
    mappedControlTags: [
      "NIS2:Art.21(2)(d)",
      "NIS2:Art.21(2)(e)",
      "EU-CRA:Annex-I",
      "ISO27001:A.5.19",
      "ISO27001:A.8.8",
      "NIST800-53:SR-4",
    ],
  };
}

function parseSpdx(doc: Record<string, any>): SbomParseSummary {
  const specVersion = String(doc.spdxVersion || "SPDX-2.3");
  const subjectName = String(doc.name || "Unnamed SPDX Document");
  const rawPackages = Array.isArray(doc.packages) ? doc.packages : [];
  const suppliers = new Set<string>();
  let unknownLicenseCount = 0;
  let copyleftComponentCount = 0;

  const components: SbomComponent[] = rawPackages.map((p: any) => {
    const rawLic = p.licenseConcluded || p.licenseDeclared || "";
    const licenses =
      rawLic && rawLic !== "NOASSERTION" && rawLic !== "NONE"
        ? [String(rawLic)]
        : [];
    if (licenses.length === 0) unknownLicenseCount++;
    const copyleftRisk = isCopyleftLicense(licenses);
    if (copyleftRisk) copyleftComponentCount++;

    const rawSup = p.supplier || p.originator;
    const supplier =
      rawSup && rawSup !== "NOASSERTION"
        ? String(rawSup).replace(/^(Organization|Person):\s*/i, "")
        : undefined;
    if (supplier) suppliers.add(supplier);

    let purl: string | undefined;
    if (Array.isArray(p.externalRefs)) {
      const purlRef = p.externalRefs.find((r: any) => r?.referenceType === "purl");
      if (purlRef?.referenceLocator) purl = String(purlRef.referenceLocator);
    }

    return {
      name: String(p.name || "unknown"),
      version: String(p.versionInfo || "0.0.0"),
      purl,
      type: String(p.primaryPackagePurpose || "library").toLowerCase(),
      supplier,
      licenses,
      copyleftRisk,
    };
  });

  return {
    format: "spdx",
    specVersion,
    subjectName,
    totalComponents: components.length,
    uniqueSuppliers: Array.from(suppliers),
    unknownLicenseCount,
    copyleftComponentCount,
    vulnerabilities: [],
    criticalOrHighVulnCount: 0,
    components,
    mappedControlTags: [
      "NIS2:Art.21(2)(d)",
      "EU-CRA:Annex-I",
      "ISO27001:A.5.19",
      "NIST800-53:SR-4",
    ],
  };
}

export function parseSbomDocument(raw: string | Record<string, unknown>): SbomParseSummary {
  const doc = typeof raw === "string" ? (JSON.parse(raw) as Record<string, any>) : (raw as Record<string, any>);
  if (!doc || typeof doc !== "object") {
    throw new Error("Invalid SBOM document");
  }
  if (doc.bomFormat === "CycloneDX" || Array.isArray(doc.components)) {
    return parseCycloneDx(doc);
  }
  if (typeof doc.spdxVersion === "string" || Array.isArray(doc.packages)) {
    return parseSpdx(doc);
  }
  throw new Error("Unsupported SBOM format: expected CycloneDX JSON or SPDX JSON");
}
