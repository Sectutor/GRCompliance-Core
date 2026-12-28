/**
 * NIST OSCAL 1.1.2 Machine-Readable Interchange (Export & Import)
 *
 * Exports workspace controls and implementation statuses into NIST OSCAL 1.1.2
 * `system-security-plan` and `catalog` JSON, and parses incoming OSCAL
 * `catalog`, `system-security-plan`, and `assessment-results` documents.
 */

import * as crypto from "crypto";

export interface OscalExportControlInput {
  id: number | string;
  controlId: string;
  name: string;
  description?: string | null;
  framework?: string | null;
  status?: string | null;
  implementationNotes?: string | null;
  evidenceCount?: number;
}

export interface OscalExportWorkspaceInput {
  clientId: number;
  organizationName: string;
  systemName?: string;
  version?: string;
  controls: OscalExportControlInput[];
}

export interface OscalParsedControl {
  controlId: string;
  title: string;
  description: string;
  group?: string;
  implementationStatus?: string;
}

export interface OscalImportSummary {
  documentType: "catalog" | "system-security-plan" | "assessment-results";
  oscalVersion: string;
  title: string;
  uuid: string;
  controls: OscalParsedControl[];
  findingsCount: number;
}

function deterministicUuid(seed: string): string {
  const hash = crypto.createHash("sha256").update(seed).digest("hex");
  return `${hash.slice(0, 8)}-${hash.slice(8, 12)}-4${hash.slice(13, 16)}-a${hash.slice(17, 20)}-${hash.slice(20, 32)}`;
}

function mapStatusToOscalState(status?: string | null): string {
  switch ((status || "").toLowerCase()) {
    case "implemented":
    case "compliant":
    case "verified":
      return "implemented";
    case "in_progress":
    case "partial":
      return "partial";
    case "planned":
      return "planned";
    case "not_applicable":
      return "not-applicable";
    default:
      return "planned";
  }
}

export function exportWorkspaceToOscalSsp(input: OscalExportWorkspaceInput) {
  const now = new Date().toISOString();
  const sspUuid = deterministicUuid(`ssp:${input.clientId}:${input.organizationName}`);
  const componentUuid = deterministicUuid(`component:${input.clientId}:primary`);

  return {
    "system-security-plan": {
      uuid: sspUuid,
      metadata: {
        title: `${input.systemName || input.organizationName} — System Security Plan (OSCAL 1.1.2)`,
        "last-modified": now,
        version: input.version || "1.0.0",
        "oscal-version": "1.1.2",
        props: [
          { name: "generator", value: "GRCompliance" },
          { name: "workspace-id", value: String(input.clientId) },
        ],
      },
      "import-profile": {
        href: "#workspace-active-controls",
      },
      "system-characteristics": {
        "system-ids": [
          {
            "identifier-type": "https://ietf.org/rfc/rfc4122",
            id: deterministicUuid(`sys:${input.clientId}`),
          },
        ],
        "system-name": input.systemName || input.organizationName,
        description: `ComplianceOS / GRCompliance OSCAL System Security Plan for ${input.organizationName}.`,
        "security-sensitivity-level": "moderate",
        status: { state: "operational" },
        "authorization-boundary": {
          description: `Organizational compliance scope for ${input.organizationName}.`,
        },
      },
      "system-implementation": {
        users: [],
        components: [
          {
            uuid: componentUuid,
            type: "this-system",
            title: input.systemName || input.organizationName,
            description: "Primary organizational system tracked in GRCompliance.",
            status: { state: "operational" },
          },
        ],
      },
      "control-implementation": {
        description: `Implemented controls exported from GRCompliance (${input.controls.length} controls).`,
        "implemented-requirements": input.controls.map((ctrl) => ({
          uuid: deterministicUuid(`req:${input.clientId}:${ctrl.controlId}`),
          "control-id": ctrl.controlId,
          props: [
            { name: "framework", value: ctrl.framework || "Unified" },
            { name: "implementation-status", value: mapStatusToOscalState(ctrl.status) },
            { name: "evidence-count", value: String(ctrl.evidenceCount ?? 0) },
          ],
          "by-components": [
            {
              "component-uuid": componentUuid,
              uuid: deterministicUuid(`bycomp:${input.clientId}:${ctrl.controlId}`),
              description:
                ctrl.implementationNotes ||
                ctrl.description ||
                `${ctrl.name} — status: ${mapStatusToOscalState(ctrl.status)}`,
              "implementation-status": {
                state: mapStatusToOscalState(ctrl.status),
              },
            },
          ],
        })),
      },
    },
  };
}

export function exportControlsToOscalCatalog(input: OscalExportWorkspaceInput) {
  const now = new Date().toISOString();
  const byFramework = new Map<string, OscalExportControlInput[]>();
  for (const ctrl of input.controls) {
    const fw = ctrl.framework || "Unified";
    const list = byFramework.get(fw) ?? [];
    list.push(ctrl);
    byFramework.set(fw, list);
  }

  return {
    catalog: {
      uuid: deterministicUuid(`catalog:${input.clientId}:${input.organizationName}`),
      metadata: {
        title: `${input.organizationName} — Control Catalog (OSCAL 1.1.2)`,
        "last-modified": now,
        version: input.version || "1.0.0",
        "oscal-version": "1.1.2",
      },
      groups: Array.from(byFramework.entries()).map(([fw, list]) => ({
        id: fw.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
        title: fw,
        controls: list.map((c) => ({
          id: c.controlId,
          title: c.name,
          parts: [
            {
              id: `${c.controlId}_smt`,
              name: "statement",
              prose: c.description || c.name,
            },
          ],
        })),
      })),
    },
  };
}

export function parseOscalDocument(raw: string | Record<string, unknown>): OscalImportSummary {
  const doc = typeof raw === "string" ? (JSON.parse(raw) as Record<string, any>) : (raw as Record<string, any>);
  if (!doc || typeof doc !== "object") {
    throw new Error("Invalid OSCAL JSON document");
  }

  if (doc.catalog) {
    const cat = doc.catalog;
    const controls: OscalParsedControl[] = [];
    const walkControls = (list: any[], groupTitle?: string) => {
      for (const c of list || []) {
        const statement = Array.isArray(c.parts)
          ? c.parts.map((p: any) => p.prose).filter(Boolean).join("\n")
          : "";
        controls.push({
          controlId: String(c.id || "UNKNOWN"),
          title: String(c.title || c.id || "Untitled Control"),
          description: statement || String(c.title || ""),
          group: groupTitle,
        });
        if (Array.isArray(c.controls)) walkControls(c.controls, groupTitle);
      }
    };
    if (Array.isArray(cat.controls)) walkControls(cat.controls);
    if (Array.isArray(cat.groups)) {
      for (const g of cat.groups) {
        walkControls(g.controls || [], g.title ? String(g.title) : undefined);
      }
    }
    return {
      documentType: "catalog",
      oscalVersion: String(cat.metadata?.["oscal-version"] || "1.1.2"),
      title: String(cat.metadata?.title || "Imported OSCAL Catalog"),
      uuid: String(cat.uuid || ""),
      controls,
      findingsCount: 0,
    };
  }

  if (doc["system-security-plan"]) {
    const ssp = doc["system-security-plan"];
    const reqs = ssp["control-implementation"]?.["implemented-requirements"] || [];
    const controls: OscalParsedControl[] = reqs.map((r: any) => {
      const comp = Array.isArray(r["by-components"]) ? r["by-components"][0] : undefined;
      const statusProp = Array.isArray(r.props)
        ? r.props.find((p: any) => p.name === "implementation-status")?.value
        : undefined;
      return {
        controlId: String(r["control-id"] || "UNKNOWN"),
        title: String(r["control-id"] || "Control"),
        description: String(comp?.description || ""),
        implementationStatus: String(
          comp?.["implementation-status"]?.state || statusProp || "planned",
        ),
      };
    });
    return {
      documentType: "system-security-plan",
      oscalVersion: String(ssp.metadata?.["oscal-version"] || "1.1.2"),
      title: String(ssp.metadata?.title || "Imported OSCAL SSP"),
      uuid: String(ssp.uuid || ""),
      controls,
      findingsCount: 0,
    };
  }

  if (doc["assessment-results"]) {
    const ar = doc["assessment-results"];
    const results = Array.isArray(ar.results) ? ar.results : [];
    const findingsCount = results.reduce(
      (sum: number, r: any) => sum + (Array.isArray(r.findings) ? r.findings.length : 0),
      0,
    );
    return {
      documentType: "assessment-results",
      oscalVersion: String(ar.metadata?.["oscal-version"] || "1.1.2"),
      title: String(ar.metadata?.title || "Imported OSCAL Assessment Results"),
      uuid: String(ar.uuid || ""),
      controls: [],
      findingsCount,
    };
  }

  throw new Error(
    "Unsupported OSCAL document: expected 'catalog', 'system-security-plan', or 'assessment-results'",
  );
}
