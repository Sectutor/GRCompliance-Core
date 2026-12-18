export interface ThreatModelComponentLike {
    id: number;
    name: string;
    type: string;
    description?: string | null;
    x?: number | null;
    y?: number | null;
}

export interface ThreatModelFlowLike {
    id: number;
    sourceComponentId: number;
    targetComponentId: number;
    protocol?: string | null;
    isEncrypted?: boolean | null;
    description?: string | null;
}

export interface ThreatModelRiskLike {
    id?: number;
    title: string;
    description?: string | null;
    threatCategory?: string | null;
    status?: string | null;
    inherentRisk?: string | null;
    customMitigationPlan?: string | null;
    componentName?: string | null;
}

const BOUNDS_REGEX = /\[TM_BOUNDS:(\{[^\]]+\})\]/;

export function isBoundaryType(type?: string | null): boolean {
    const t = String(type || "").trim().toLowerCase();
    return (
        t === "trust boundary" ||
        t === "boundary" ||
        t === "tm.boundary" ||
        t === "trust-boundary-box" ||
        t === "trust-boundary-curve"
    );
}

export interface ParsedComponentMeta {
    isBoundary: boolean;
    width: number;
    height: number;
    zone: string;
    cleanDescription: string;
}

export function parseComponentMeta(comp: Pick<ThreatModelComponentLike, "type" | "description">): ParsedComponentMeta {
    const isBoundary = isBoundaryType(comp.type);
    const rawDesc = String(comp.description || "");
    const match = BOUNDS_REGEX.exec(rawDesc);

    let width = isBoundary ? 420 : 180;
    let height = isBoundary ? 260 : 72;
    let zone = isBoundary ? "Internal Trust Zone" : "";

    if (match) {
        try {
            const parsed = JSON.parse(match[1]);
            if (typeof parsed.w === "number" && parsed.w > 40) width = parsed.w;
            if (typeof parsed.h === "number" && parsed.h > 40) height = parsed.h;
            if (typeof parsed.zone === "string") zone = parsed.zone;
        } catch {
            // Keep defaults if metadata JSON is malformed
        }
    }

    const cleanDescription = rawDesc.replace(BOUNDS_REGEX, "").trim();
    return { isBoundary, width, height, zone, cleanDescription };
}

export function formatBoundaryDescription(
    width: number,
    height: number,
    zone?: string,
    notes?: string
): string {
    const meta = JSON.stringify({
        w: Math.max(120, Math.round(width)),
        h: Math.max(100, Math.round(height)),
        ...(zone ? { zone } : {}),
    });
    const cleanedNotes = String(notes || "").replace(BOUNDS_REGEX, "").trim();
    return cleanedNotes ? `[TM_BOUNDS:${meta}] ${cleanedNotes}` : `[TM_BOUNDS:${meta}]`;
}

export interface BoundaryContainment {
    boundaryId: number | null;
    boundaryName: string;
    zone: string;
}

export interface FlowBoundaryCrossing {
    crosses: boolean;
    sourceBoundary: BoundaryContainment;
    targetBoundary: BoundaryContainment;
}

/**
 * Computes which Trust Boundary encloses each component center and whether
 * each data flow crosses between different trust zones (or external -> inside).
 */
export function detectBoundaryCrossings(
    components: ThreatModelComponentLike[],
    flows: ThreatModelFlowLike[]
): {
    boundaryByComponentId: Map<number, BoundaryContainment>;
    crossingByFlowId: Map<number, FlowBoundaryCrossing>;
} {
    const boundaries = components
        .map((c) => ({ comp: c, meta: parseComponentMeta(c) }))
        .filter((x) => x.meta.isBoundary)
        .map((x) => ({
            id: x.comp.id,
            name: x.comp.name,
            x: x.comp.x ?? 0,
            y: x.comp.y ?? 0,
            width: x.meta.width,
            height: x.meta.height,
            zone: x.meta.zone || x.comp.name,
            area: x.meta.width * x.meta.height,
        }));

    const boundaryByComponentId = new Map<number, BoundaryContainment>();

    for (const c of components) {
        const meta = parseComponentMeta(c);
        if (meta.isBoundary) continue;

        const cx = (c.x ?? 0) + meta.width / 2;
        const cy = (c.y ?? 0) + meta.height / 2;

        // Choose the tightest enclosing boundary if nested
        const matches = boundaries
            .filter((b) => cx >= b.x && cx <= b.x + b.width && cy >= b.y && cy <= b.y + b.height)
            .sort((a, b) => a.area - b.area);

        if (matches.length > 0) {
            boundaryByComponentId.set(c.id, {
                boundaryId: matches[0].id,
                boundaryName: matches[0].name,
                zone: matches[0].zone,
            });
        } else {
            boundaryByComponentId.set(c.id, {
                boundaryId: null,
                boundaryName: "External / Untrusted Zone",
                zone: "Untrusted",
            });
        }
    }

    const crossingByFlowId = new Map<number, FlowBoundaryCrossing>();
    for (const flow of flows) {
        const src = boundaryByComponentId.get(flow.sourceComponentId) || {
            boundaryId: null,
            boundaryName: "External / Untrusted Zone",
            zone: "Untrusted",
        };
        const tgt = boundaryByComponentId.get(flow.targetComponentId) || {
            boundaryId: null,
            boundaryName: "External / Untrusted Zone",
            zone: "Untrusted",
        };

        // Crosses if boundaries differ (when at least one side sits inside a defined boundary)
        const crosses =
            src.boundaryId !== tgt.boundaryId && (src.boundaryId !== null || tgt.boundaryId !== null);

        crossingByFlowId.set(flow.id, {
            crosses,
            sourceBoundary: src,
            targetBoundary: tgt,
        });
    }

    return { boundaryByComponentId, crossingByFlowId };
}

function mapTypeToTdShape(type: string): string {
    const t = String(type || "").toLowerCase();
    if (isBoundaryType(t)) return "trust-boundary-box";
    if (t.includes("actor") || t.includes("client") || t.includes("user") || t.includes("iot") || t.includes("external")) {
        return "actor";
    }
    if (t.includes("database") || t.includes("store") || t.includes("warehouse") || t.includes("cache") || t.includes("storage") || t.includes("queue")) {
        return "store";
    }
    return "process";
}

function mapTdShapeToComplianceType(shape?: string, explicitType?: string, name?: string): string {
    if (explicitType && explicitType.trim()) return explicitType.trim();
    const s = String(shape || "").toLowerCase();
    if (s.includes("boundary")) return "Trust Boundary";
    if (s.includes("actor")) return "Web Client";
    if (s.includes("store")) return "Database";
    const lowerName = String(name || "").toLowerCase();
    if (lowerName.includes("db") || lowerName.includes("postgres") || lowerName.includes("redis") || lowerName.includes("s3")) {
        return "Database";
    }
    if (lowerName.includes("api") || lowerName.includes("gateway")) return "API";
    return "Microservice";
}

export function buildThreatDragonV2Json(params: {
    title: string;
    owner?: string;
    description?: string;
    methodology?: string;
    components: ThreatModelComponentLike[];
    flows: ThreatModelFlowLike[];
    risks?: ThreatModelRiskLike[];
}) {
    const risks = params.risks || [];
    const cells: any[] = [];

    for (const c of params.components) {
        const meta = parseComponentMeta(c);
        const shape = mapTypeToTdShape(c.type);
        const matchedThreats = risks
            .filter((r) => {
                const cn = String(r.componentName || "").toLowerCase();
                return cn === c.name.toLowerCase() || String(r.title || "").toLowerCase().includes(c.name.toLowerCase());
            })
            .map((r, idx) => ({
                id: String(r.id || `t-${c.id}-${idx}`),
                title: r.title,
                status: (r.status || "").toLowerCase() === "mitigated" ? "Mitigated" : "Open",
                severity: r.inherentRisk || "Medium",
                type: r.threatCategory || "Information Disclosure",
                description: r.description || "",
                mitigation: r.customMitigationPlan || "",
                modelType: params.methodology || "STRIDE",
            }));

        cells.push({
            id: `comp-${c.id}`,
            shape,
            position: { x: c.x ?? 100, y: c.y ?? 100 },
            size: { width: meta.width, height: meta.height },
            zIndex: meta.isBoundary ? 1 : 10,
            data: {
                name: c.name,
                type: meta.isBoundary ? "tm.Boundary" : shape === "actor" ? "tm.Actor" : shape === "store" ? "tm.Store" : "tm.Process",
                complianceType: c.type,
                description: meta.cleanDescription,
                ...(meta.isBoundary ? { isTrustBoundary: true, zone: meta.zone } : {}),
                hasOpenThreats: matchedThreats.some((t) => t.status !== "Mitigated"),
                threats: matchedThreats,
            },
        });
    }

    for (const f of params.flows) {
        cells.push({
            id: `flow-${f.id}`,
            shape: "flow",
            source: { cell: `comp-${f.sourceComponentId}` },
            target: { cell: `comp-${f.targetComponentId}` },
            zIndex: 20,
            labels: [f.protocol || "HTTPS"],
            data: {
                name: f.description || f.protocol || "Data Flow",
                protocol: f.protocol || "HTTPS",
                isEncrypted: f.isEncrypted ?? true,
                description: f.description || "",
                type: "tm.Flow",
                threats: [],
            },
        });
    }

    return {
        version: "2.2.0",
        summary: {
            title: params.title,
            owner: params.owner || "Security Architecture",
            description: params.description || "Exported from ComplianceOS Threat Modeling Workbench",
        },
        detail: {
            contributors: [],
            diagrams: [
                {
                    id: 0,
                    title: `${params.title} — Data Flow Diagram`,
                    diagramType: params.methodology || "STRIDE",
                    version: "2.2.0",
                    cells,
                },
            ],
            reviewer: params.owner || "",
        },
    };
}

export interface ImportedThreatDragonModel {
    title: string;
    owner?: string;
    description?: string;
    methodology: string;
    components: Array<{
        legacyId: string;
        name: string;
        type: string;
        description: string;
        x: number;
        y: number;
    }>;
    flows: Array<{
        sourceLegacyId: string;
        targetLegacyId: string;
        protocol: string;
        isEncrypted: boolean;
        description: string;
    }>;
    threats: Array<{
        componentName: string;
        title: string;
        category: string;
        status: string;
        severity: string;
        description: string;
        mitigation: string;
    }>;
}

export function parseThreatDragonJson(raw: any): ImportedThreatDragonModel {
    const title = String(raw?.summary?.title || "Imported Threat Dragon Model");
    const owner = raw?.summary?.owner ? String(raw.summary.owner) : undefined;
    const description = raw?.summary?.description ? String(raw.summary.description) : undefined;
    const diagrams = Array.isArray(raw?.detail?.diagrams) ? raw.detail.diagrams : [];
    const methodology = String(diagrams[0]?.diagramType || "STRIDE");

    const components: ImportedThreatDragonModel["components"] = [];
    const flows: ImportedThreatDragonModel["flows"] = [];
    const threats: ImportedThreatDragonModel["threats"] = [];
    const seenNodeIds = new Set<string>();

    const extractThreats = (cell: any, fallbackComponentName: string) => {
        const list = Array.isArray(cell?.data?.threats) ? cell.data.threats : [];
        for (const t of list) {
            if (!t?.title) continue;
            threats.push({
                componentName: fallbackComponentName,
                title: String(t.title),
                category: String(t.type || "Information Disclosure"),
                status: String(t.status || "Open"),
                severity: String(t.severity || "Medium"),
                description: String(t.description || ""),
                mitigation: String(t.mitigation || ""),
            });
        }
    };

    diagrams.forEach((diagram: any, dIdx: number) => {
        const cells = Array.isArray(diagram?.cells)
            ? diagram.cells
            : Array.isArray(diagram?.diagramJson?.cells)
              ? diagram.diagramJson.cells
              : [];

        const yOffset = dIdx * 520;

        for (const cell of cells) {
            const shape = String(cell?.shape || "").toLowerCase();
            if (shape === "flow" || shape === "edge" || cell?.source?.cell) {
                if (cell?.source?.cell && cell?.target?.cell) {
                    const flowLabel =
                        cell?.data?.protocol ||
                        cell?.data?.name ||
                        (Array.isArray(cell?.labels) ? cell.labels[0]?.attrs?.text?.text || cell.labels[0] : "") ||
                        "HTTPS";
                    flows.push({
                        sourceLegacyId: String(cell.source.cell),
                        targetLegacyId: String(cell.target.cell),
                        protocol: String(flowLabel).slice(0, 50),
                        isEncrypted: cell?.data?.isEncrypted !== false && String(flowLabel).toUpperCase() !== "HTTP",
                        description: String(cell?.data?.description || cell?.data?.name || ""),
                    });
                    extractThreats(cell, String(cell?.data?.name || "Data Flow"));
                }
                continue;
            }

            const legacyId = String(cell?.id || `td-${dIdx}-${components.length}`);
            if (seenNodeIds.has(legacyId)) continue;
            seenNodeIds.add(legacyId);

            const name = String(cell?.data?.name || cell?.attrs?.text?.text || "Unnamed Component");
            const isBoundary =
                shape.includes("boundary") ||
                Boolean(cell?.data?.isTrustBoundary) ||
                String(cell?.data?.type || "").toLowerCase().includes("boundary");

            const mappedType = isBoundary
                ? "Trust Boundary"
                : mapTdShapeToComplianceType(shape, cell?.data?.complianceType || cell?.data?.type, name);

            const posX = Math.round(cell?.position?.x ?? cell?.x ?? 120 + (components.length % 3) * 230);
            const posY = Math.round((cell?.position?.y ?? cell?.y ?? 100 + Math.floor(components.length / 3) * 150) + yOffset);
            const width = Math.round(cell?.size?.width ?? cell?.width ?? (isBoundary ? 420 : 180));
            const height = Math.round(cell?.size?.height ?? cell?.height ?? (isBoundary ? 260 : 72));
            const rawDesc = String(cell?.data?.description || "");

            components.push({
                legacyId,
                name,
                type: mappedType,
                description: isBoundary
                    ? formatBoundaryDescription(width, height, cell?.data?.zone || name, rawDesc)
                    : rawDesc,
                x: posX,
                y: posY,
            });

            if (!isBoundary) {
                extractThreats(cell, name);
            }
        }
    });

    if (Array.isArray(raw?.threats)) {
        for (const t of raw.threats) {
            if (!t?.title) continue;
            threats.push({
                componentName: String(t.componentName || title),
                title: String(t.title),
                category: String(t.type || "Information Disclosure"),
                status: String(t.status || "Open"),
                severity: String(t.severity || "Medium"),
                description: String(t.description || ""),
                mitigation: String(t.mitigation || ""),
            });
        }
    }

    return { title, owner, description, methodology, components, flows, threats };
}
