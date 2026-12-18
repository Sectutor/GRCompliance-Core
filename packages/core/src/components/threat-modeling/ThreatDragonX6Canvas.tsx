import React, { useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from "react";
import { Graph, Shape, Export, Snapline, Selection, Transform, MiniMap } from "@antv/x6";
import {
    Camera,
    LayoutGrid,
    Maximize2,
    Minimize2,
    Redo2,
    Shield,
    Trash2,
    Undo2,
    ZoomIn,
    ZoomOut,
} from "lucide-react";
import { Button } from "@complianceos/ui/ui/button";
import { Badge } from "@complianceos/ui/ui/badge";
import { detectBoundaryCrossings, parseComponentMeta } from "@/lib/threatDragonSync";

export interface CanvasComponentItem {
    id: number;
    name: string;
    type: string;
    description?: string | null;
    x?: number | null;
    y?: number | null;
}

export interface CanvasFlowItem {
    id: number;
    sourceComponentId: number;
    targetComponentId: number;
    protocol?: string | null;
    isEncrypted?: boolean | null;
    description?: string | null;
}

export interface ThreatDragonX6CanvasHandle {
    exportPngDataUrl: () => Promise<string>;
    zoomIn: () => void;
    zoomOut: () => void;
    zoomToFit: () => void;
}

export interface LayoutSnapshotItem {
    id: number;
    x: number;
    y: number;
    width?: number;
    height?: number;
}

interface ThreatDragonX6CanvasProps {
    components: CanvasComponentItem[];
    flows: CanvasFlowItem[];
    riskStatsByComponent?: Record<string, { open: number; mitigated: number }>;
    onMoveOrResizeComponent: (params: {
        id: number;
        x: number;
        y: number;
        width?: number;
        height?: number;
    }) => void;
    onBatchUpdatePositions?: (updates: LayoutSnapshotItem[]) => Promise<void> | void;
    onConnectComponents: (sourceId: number, targetId: number) => void;
    onEditFlow: (flow: CanvasFlowItem) => void;
    onSelectComponent?: (comp: CanvasComponentItem | null) => void;
    onRemoveComponent?: (id: number) => void;
    onRemoveFlow?: (id: number) => void;
    onAddBoundaryQuick?: () => void;
    onAutoArrange?: () => Promise<void> | void;
    onSaveSnapshot?: (pngDataUrl: string) => Promise<void> | void;
    savingSnapshot?: boolean;
}

function getCategoryStyle(type: string) {
    const t = String(type || "").toLowerCase();
    if (
        t.includes("actor") ||
        t.includes("client") ||
        t.includes("user") ||
        t.includes("iot") ||
        t.includes("external") ||
        t.includes("saas")
    ) {
        return {
            tag: "ENTITY",
            stroke: "#d97706",
            fill: "#fffbeb",
            accent: "#f59e0b",
            badgeBg: "#fef3c7",
            badgeText: "#92400e",
        };
    }
    if (
        t.includes("database") ||
        t.includes("store") ||
        t.includes("warehouse") ||
        t.includes("storage") ||
        t.includes("cache") ||
        t.includes("queue") ||
        t.includes("vector")
    ) {
        return {
            tag: "DATA STORE",
            stroke: "#4f46e5",
            fill: "#eef2ff",
            accent: "#6366f1",
            badgeBg: "#e0e7ff",
            badgeText: "#3730a3",
        };
    }
    if (t.includes("mcp")) {
        return {
            tag: "MCP TOOL",
            stroke: "#7c3aed",
            fill: "#f5f3ff",
            accent: "#8b5cf6",
            badgeBg: "#ede9fe",
            badgeText: "#5b21b6",
        };
    }
    if (t.includes("guardrail")) {
        return {
            tag: "AI GUARDRAIL",
            stroke: "#be185d",
            fill: "#fdf2f8",
            accent: "#ec4899",
            badgeBg: "#fce7f3",
            badgeText: "#9d174d",
        };
    }
    if (t.includes("llm") || t.includes("ai") || t.includes("training") || t.includes("rag") || t.includes("model registry")) {
        return {
            tag: "AI SYSTEM",
            stroke: "#9333ea",
            fill: "#faf5ff",
            accent: "#a855f7",
            badgeBg: "#f3e8ff",
            badgeText: "#6b21a8",
        };
    }
    if (t.includes("identity") || t.includes("key") || t.includes("hsm") || t.includes("firewall")) {
        return {
            tag: "SECURITY",
            stroke: "#dc2626",
            fill: "#fef2f2",
            accent: "#ef4444",
            badgeBg: "#fee2e2",
            badgeText: "#991b1b",
        };
    }
    return {
        tag: "PROCESS",
        stroke: "#2563eb",
        fill: "#ffffff",
        accent: "#3b82f6",
        badgeBg: "#dbeafe",
        badgeText: "#1e40af",
    };
}

function buildPortGroup(position: "top" | "right" | "bottom" | "left") {
    return {
        position,
        attrs: {
            circle: {
                r: 5,
                magnet: true,
                stroke: "#2563eb",
                strokeWidth: 1.5,
                fill: "#ffffff",
                style: { visibility: "hidden", cursor: "crosshair" },
            },
        },
    };
}

export const ThreatDragonX6Canvas = React.forwardRef<
    ThreatDragonX6CanvasHandle,
    ThreatDragonX6CanvasProps
>(
    (
        {
            components,
            flows,
            riskStatsByComponent,
            onMoveOrResizeComponent,
            onBatchUpdatePositions,
            onConnectComponents,
            onEditFlow,
            onSelectComponent,
            onRemoveComponent,
            onRemoveFlow,
            onAddBoundaryQuick,
            onAutoArrange,
            onSaveSnapshot,
            savingSnapshot,
        },
        ref
    ) => {
        const containerRef = useRef<HTMLDivElement>(null);
        const minimapRef = useRef<HTMLDivElement>(null);
        const graphRef = useRef<Graph | null>(null);
        const isSyncingRef = useRef(false);
        const hasAutoFittedRef = useRef(false);

        const callbacksRef = useRef({
            onMoveOrResizeComponent,
            onBatchUpdatePositions,
            onConnectComponents,
            onEditFlow,
            onSelectComponent,
            components,
            flows,
        });
        callbacksRef.current = {
            onMoveOrResizeComponent,
            onBatchUpdatePositions,
            onConnectComponents,
            onEditFlow,
            onSelectComponent,
            components,
            flows,
        };

        const [selectedCell, setSelectedCell] = useState<{
            kind: "node" | "edge";
            id: number;
            label: string;
        } | null>(null);
        const [undoStack, setUndoStack] = useState<LayoutSnapshotItem[][]>([]);
        const [redoStack, setRedoStack] = useState<LayoutSnapshotItem[][]>([]);
        const [isApplyingHistory, setIsApplyingHistory] = useState(false);
        const [isArranging, setIsArranging] = useState(false);
        const [isExpanded, setIsExpanded] = useState(false);
        const [zoomPct, setZoomPct] = useState(100);

        const captureLayoutSnapshot = useCallback((list: CanvasComponentItem[]): LayoutSnapshotItem[] => {
            return list.map((c, idx) => {
                const meta = parseComponentMeta(c);
                return {
                    id: c.id,
                    x: Math.round(c.x ?? (meta.isBoundary ? 80 : 100 + (idx % 3) * 230)),
                    y: Math.round(c.y ?? (meta.isBoundary ? 70 : 100 + Math.floor(idx / 3) * 145)),
                    ...(meta.isBoundary ? { width: Math.round(meta.width), height: Math.round(meta.height) } : {}),
                };
            });
        }, []);

        const applySnapshotToGraph = useCallback((snapshot: LayoutSnapshotItem[]) => {
            const g = graphRef.current;
            if (!g) return;
            isSyncingRef.current = true;
            try {
                g.cleanSelection();
                snapshot.forEach((item) => {
                    const cell = g.getCellById(`node-${item.id}`);
                    if (cell && cell.isNode()) {
                        cell.position(item.x, item.y);
                        if (item.width !== undefined && item.height !== undefined) {
                            cell.resize(item.width, item.height);
                        }
                    }
                });
            } finally {
                isSyncingRef.current = false;
            }
        }, []);

        const captureLiveGraphSnapshot = useCallback((): LayoutSnapshotItem[] => {
            const g = graphRef.current;
            const list = callbacksRef.current.components;
            return list.map((c, idx) => {
                const meta = parseComponentMeta(c);
                const cell = g?.getCellById(`node-${c.id}`);
                if (cell && cell.isNode()) {
                    const pos = cell.position();
                    const sz = cell.size();
                    return {
                        id: c.id,
                        x: Math.round(pos.x),
                        y: Math.round(pos.y),
                        ...(meta.isBoundary ? { width: Math.round(sz.width), height: Math.round(sz.height) } : {}),
                    };
                }
                return {
                    id: c.id,
                    x: Math.round(c.x ?? (meta.isBoundary ? 80 : 100 + (idx % 3) * 230)),
                    y: Math.round(c.y ?? (meta.isBoundary ? 70 : 100 + Math.floor(idx / 3) * 145)),
                    ...(meta.isBoundary ? { width: Math.round(meta.width), height: Math.round(meta.height) } : {}),
                };
            });
        }, []);

        const handleUndo = useCallback(async () => {
            if (undoStack.length === 0 || isApplyingHistory) return;
            const prevSnapshot = undoStack[undoStack.length - 1];
            const currentSnapshot = captureLiveGraphSnapshot();
            setIsApplyingHistory(true);
            try {
                setUndoStack((s) => s.slice(0, -1));
                setRedoStack((s) => [...s.slice(-29), currentSnapshot]);
                applySnapshotToGraph(prevSnapshot);
                if (callbacksRef.current.onBatchUpdatePositions) {
                    await callbacksRef.current.onBatchUpdatePositions(prevSnapshot);
                } else {
                    for (const item of prevSnapshot) {
                        callbacksRef.current.onMoveOrResizeComponent(item);
                    }
                }
            } finally {
                setIsApplyingHistory(false);
            }
        }, [undoStack, isApplyingHistory, captureLiveGraphSnapshot, applySnapshotToGraph]);

        const handleRedo = useCallback(async () => {
            if (redoStack.length === 0 || isApplyingHistory) return;
            const nextSnapshot = redoStack[redoStack.length - 1];
            const currentSnapshot = captureLiveGraphSnapshot();
            setIsApplyingHistory(true);
            try {
                setRedoStack((s) => s.slice(0, -1));
                setUndoStack((s) => [...s.slice(-29), currentSnapshot]);
                applySnapshotToGraph(nextSnapshot);
                if (callbacksRef.current.onBatchUpdatePositions) {
                    await callbacksRef.current.onBatchUpdatePositions(nextSnapshot);
                } else {
                    for (const item of nextSnapshot) {
                        callbacksRef.current.onMoveOrResizeComponent(item);
                    }
                }
            } finally {
                setIsApplyingHistory(false);
            }
        }, [redoStack, isApplyingHistory, captureLiveGraphSnapshot, applySnapshotToGraph]);

        const handleZoomStep = useCallback((delta: number) => {
            const g = graphRef.current;
            if (!g) return;
            const current = g.zoom();
            const next = Math.min(2.0, Math.max(0.35, Number((current + delta).toFixed(2))));
            g.zoomTo(next);
            setZoomPct(Math.round(next * 100));
        }, []);

        const handleResetZoom = useCallback(() => {
            const g = graphRef.current;
            if (!g) return;
            g.zoomTo(1);
            if (g.getCells().length > 0) {
                g.centerContent();
            }
            setZoomPct(100);
        }, []);

        const handleFitToView = useCallback(() => {
            const g = graphRef.current;
            if (!g || g.getCells().length === 0) return;
            g.zoomToFit({ padding: 48, maxScale: 1.15 });
            g.centerContent();
            setZoomPct(Math.round(g.zoom() * 100));
        }, []);

        const handleAutoArrangeClick = useCallback(async () => {
            if (!onAutoArrange || isArranging || callbacksRef.current.components.length === 0) return;
            const before = captureLayoutSnapshot(callbacksRef.current.components);
            setUndoStack((s) => [...s.slice(-29), before]);
            setRedoStack([]);
            setIsArranging(true);
            try {
                await onAutoArrange();
            } finally {
                setIsArranging(false);
            }
        }, [onAutoArrange, isArranging, captureLayoutSnapshot]);

        const boundaryStats = useMemo(() => {
            const { crossingByFlowId } = detectBoundaryCrossings(components, flows);
            let crossingCount = 0;
            crossingByFlowId.forEach((v) => {
                if (v.crosses) crossingCount++;
            });
            const boundaryCount = components.filter((c) => parseComponentMeta(c).isBoundary).length;
            return { crossingByFlowId, crossingCount, boundaryCount };
        }, [components, flows]);

        const exportGraphPng = (): Promise<string> => {
            return new Promise((resolve, reject) => {
                const g = graphRef.current;
                if (!g) {
                    reject(new Error("Canvas is not initialized"));
                    return;
                }
                g.toPNG(
                    (dataUri: string) => resolve(dataUri),
                    {
                        padding: 28,
                        backgroundColor: "#f8fafc",
                        quality: 1,
                    }
                );
            });
        };

        useImperativeHandle(ref, () => ({
            exportPngDataUrl: exportGraphPng,
            zoomIn: () => handleZoomStep(0.15),
            zoomOut: () => handleZoomStep(-0.15),
            zoomToFit: () => handleFitToView(),
        }), [handleZoomStep, handleFitToView]);

        // Initialize AntV X6 Graph once
        useEffect(() => {
            if (!containerRef.current) return;

            const graph = new Graph({
                container: containerRef.current,
                autoResize: true,
                background: { color: "#f8fafc" },
                grid: {
                    size: 16,
                    visible: true,
                    type: "dot",
                    args: { color: "#cbd5e1", thickness: 1 },
                },
                panning: {
                    enabled: true,
                    modifiers: ["shift", "space"],
                },
                mousewheel: {
                    enabled: true,
                    modifiers: ["ctrl", "meta"],
                    minScale: 0.4,
                    maxScale: 2.2,
                },
                connecting: {
                    router: "manhattan",
                    connector: { name: "rounded", args: { radius: 8 } },
                    anchor: "center",
                    connectionPoint: "boundary",
                    allowBlank: false,
                    allowLoop: false,
                    allowNode: true,
                    allowEdge: false,
                    snap: { radius: 24 },
                    createEdge() {
                        return new Shape.Edge({
                            attrs: {
                                line: {
                                    stroke: "#2563eb",
                                    strokeWidth: 2,
                                    strokeDasharray: "4 3",
                                    targetMarker: { name: "block", width: 10, height: 7 },
                                },
                            },
                            zIndex: 25,
                        });
                    },
                    validateConnection({ sourceCell, targetCell }) {
                        if (!sourceCell || !targetCell || sourceCell === targetCell) return false;
                        const srcData = sourceCell.getData() || {};
                        const tgtData = targetCell.getData() || {};
                        if (srcData.isBoundary || tgtData.isBoundary) return false;
                        return true;
                    },
                },
                highlighting: {
                    magnetAdsorbed: {
                        name: "stroke",
                        args: {
                            attrs: {
                                fill: "#2563eb",
                                stroke: "#1d4ed8",
                                strokeWidth: 2,
                            },
                        },
                    },
                },
            });

            graph.use(new Snapline({ enabled: true }));
            graph.use(
                new Selection({
                    enabled: true,
                    multiple: false,
                    rubberband: false,
                    showNodeSelectionBox: true,
                })
            );
            graph.use(
                new Transform({
                    resizing: {
                        enabled: (node) => Boolean(node?.getData()?.isBoundary),
                        minWidth: 180,
                        minHeight: 130,
                        orthogonal: false,
                    },
                })
            );
            graph.use(new Export());
            if (minimapRef.current) {
                graph.use(
                    new MiniMap({
                        container: minimapRef.current,
                        width: 150,
                        height: 96,
                        padding: 6,
                    })
                );
            }

            const setPortsVisible = (node: any, visible: boolean) => {
                if (node?.getData()?.isBoundary) return;
                const ports = node.getPorts?.() || [];
                ports.forEach((p: any) => {
                    node.portProp(
                        p.id,
                        "attrs/circle/style/visibility",
                        visible ? "visible" : "hidden"
                    );
                });
            };

            graph.on("node:mouseenter", ({ node }) => setPortsVisible(node, true));
            graph.on("node:mouseleave", ({ node }) => setPortsVisible(node, false));

            graph.on("node:moved", ({ node }) => {
                if (isSyncingRef.current) return;
                const data = node.getData() || {};
                if (!data.dbId) return;
                const pos = node.position();
                const size = node.size();
                const nextX = Math.round(pos.x);
                const nextY = Math.round(pos.y);
                const prevComp = callbacksRef.current.components.find((c) => c.id === data.dbId);
                if (prevComp && (Math.round(prevComp.x ?? 0) !== nextX || Math.round(prevComp.y ?? 0) !== nextY)) {
                    const before = captureLayoutSnapshot(callbacksRef.current.components);
                    setUndoStack((s) => [...s.slice(-29), before]);
                    setRedoStack([]);
                }
                callbacksRef.current.onMoveOrResizeComponent({
                    id: data.dbId,
                    x: nextX,
                    y: nextY,
                    ...(data.isBoundary ? { width: Math.round(size.width), height: Math.round(size.height) } : {}),
                });
            });

            graph.on("node:resized", ({ node }) => {
                if (isSyncingRef.current) return;
                const data = node.getData() || {};
                if (!data.dbId) return;
                const pos = node.position();
                const size = node.size();
                const before = captureLayoutSnapshot(callbacksRef.current.components);
                setUndoStack((s) => [...s.slice(-29), before]);
                setRedoStack([]);
                callbacksRef.current.onMoveOrResizeComponent({
                    id: data.dbId,
                    x: Math.round(pos.x),
                    y: Math.round(pos.y),
                    width: Math.round(size.width),
                    height: Math.round(size.height),
                });
            });

            graph.on("edge:connected", ({ isNew, edge }) => {
                if (isSyncingRef.current || !isNew) return;
                const srcId = edge.getSourceCellId();
                const tgtId = edge.getTargetCellId();
                const srcNode = srcId ? graph.getCellById(srcId) : null;
                const tgtNode = tgtId ? graph.getCellById(tgtId) : null;
                const srcDbId = srcNode?.getData()?.dbId;
                const tgtDbId = tgtNode?.getData()?.dbId;
                edge.remove();
                if (srcDbId && tgtDbId && srcDbId !== tgtDbId) {
                    callbacksRef.current.onConnectComponents(srcDbId, tgtDbId);
                }
            });

            graph.on("edge:click", ({ edge }) => {
                const data = edge.getData() || {};
                if (data.flowObj) {
                    setSelectedCell({
                        kind: "edge",
                        id: data.flowObj.id,
                        label: data.flowObj.protocol || "Data Flow",
                    });
                    callbacksRef.current.onEditFlow(data.flowObj);
                }
            });

            graph.on("node:click", ({ node }) => {
                const data = node.getData() || {};
                if (data.dbId) {
                    setSelectedCell({
                        kind: "node",
                        id: data.dbId,
                        label: data.name || "Component",
                    });
                    const found = callbacksRef.current.components.find((c) => c.id === data.dbId) || null;
                    callbacksRef.current.onSelectComponent?.(found);
                }
            });

            graph.on("blank:click", () => {
                setSelectedCell(null);
                callbacksRef.current.onSelectComponent?.(null);
            });

            graph.on("scale", ({ sx }) => {
                setZoomPct(Math.round(sx * 100));
            });

            graphRef.current = graph;
            return () => {
                graph.dispose();
                graphRef.current = null;
            };
        }, []);

        // Sync database components & flows into X6 graph cleanly
        useEffect(() => {
            const graph = graphRef.current;
            if (!graph) return;

            isSyncingRef.current = true;
            try {
                const { crossingByFlowId } = detectBoundaryCrossings(components, flows);
                const cells: any[] = [];

                // 1. Render Trust Boundaries first (lower zIndex)
                components.forEach((comp) => {
                    const meta = parseComponentMeta(comp);
                    if (!meta.isBoundary) return;

                    cells.push({
                        id: `node-${comp.id}`,
                        shape: "rect",
                        x: comp.x ?? 80,
                        y: comp.y ?? 70,
                        width: meta.width,
                        height: meta.height,
                        zIndex: 1,
                        data: { dbId: comp.id, name: comp.name, isBoundary: true },
                        attrs: {
                            body: {
                                fill: "rgba(99, 102, 241, 0.045)",
                                stroke: "#6366f1",
                                strokeWidth: 2,
                                strokeDasharray: "7 4",
                                rx: 12,
                                ry: 12,
                            },
                            label: {
                                text: `Trust Boundary: ${comp.name}`,
                                refX: 14,
                                refY: 16,
                                textAnchor: "start",
                                textVerticalAnchor: "top",
                                fill: "#4338ca",
                                fontSize: 12,
                                fontWeight: 700,
                            },
                        },
                    });
                });

                // 2. Render DFD Components with 4 connection ports
                components.forEach((comp, idx) => {
                    const meta = parseComponentMeta(comp);
                    if (meta.isBoundary) return;

                    const st = getCategoryStyle(comp.type);
                    const safeTitle =
                        comp.name.length > 20 ? `${comp.name.slice(0, 18)}…` : comp.name;
                    const safeSub = `${st.tag} · ${comp.type}`.slice(0, 26);

                    const rStat = riskStatsByComponent?.[comp.name.trim().toLowerCase()];
                    const openRisks = rStat?.open || 0;
                    const mitigatedRisks = rStat?.mitigated || 0;
                    const hasRiskBadge = openRisks > 0 || mitigatedRisks > 0;
                    const badgeLabel =
                        openRisks > 0
                            ? `${openRisks} Open`
                            : mitigatedRisks > 0
                              ? `✓ ${mitigatedRisks} Mitigated`
                              : "";
                    const badgeFill = openRisks > 0 ? "#fef2f2" : "#dcfce7";
                    const badgeStroke = openRisks > 0 ? "#ef4444" : "#16a34a";
                    const badgeText = openRisks > 0 ? "#b91c1c" : "#15803d";

                    cells.push({
                        id: `node-${comp.id}`,
                        shape: "rect",
                        x: comp.x ?? 100 + (idx % 3) * 230,
                        y: comp.y ?? 100 + Math.floor(idx / 3) * 145,
                        width: 192,
                        height: hasRiskBadge ? 84 : 76,
                        zIndex: 10,
                        data: { dbId: comp.id, name: comp.name, type: comp.type, isBoundary: false },
                        ...(hasRiskBadge
                            ? {
                                  markup: [
                                      { tagName: "rect", selector: "body" },
                                      { tagName: "text", selector: "label" },
                                      { tagName: "rect", selector: "riskPill" },
                                      { tagName: "text", selector: "riskLabel" },
                                  ],
                              }
                            : {}),
                        attrs: {
                            body: {
                                fill: st.fill,
                                stroke: st.stroke,
                                strokeWidth: 2,
                                rx: 10,
                                ry: 10,
                                filter: "drop-shadow(0 2px 6px rgba(15, 23, 42, 0.07))",
                            },
                            label: {
                                text: `${safeTitle}\n${safeSub}`,
                                fill: "#0f172a",
                                fontSize: 12,
                                fontWeight: 600,
                                textAnchor: "middle",
                                textVerticalAnchor: "middle",
                                refY: hasRiskBadge ? 34 : "50%",
                                lineHeight: 16,
                            },
                            ...(hasRiskBadge
                                ? {
                                      riskPill: {
                                          x: 42,
                                          y: 58,
                                          width: 108,
                                          height: 18,
                                          rx: 9,
                                          ry: 9,
                                          fill: badgeFill,
                                          stroke: badgeStroke,
                                          strokeWidth: 1,
                                      },
                                      riskLabel: {
                                          text: badgeLabel,
                                          ref: "riskPill",
                                          refX: "50%",
                                          refY: "50%",
                                          x: 0,
                                          y: 0,
                                          textAnchor: "middle",
                                          textVerticalAnchor: "middle",
                                          fontSize: 10,
                                          fontWeight: 700,
                                          fill: badgeText,
                                      },
                                  }
                                : {}),
                        },
                        ports: {
                            groups: {
                                top: buildPortGroup("top"),
                                right: buildPortGroup("right"),
                                bottom: buildPortGroup("bottom"),
                                left: buildPortGroup("left"),
                            },
                            items: [
                                { id: "p-top", group: "top" },
                                { id: "p-right", group: "right" },
                                { id: "p-bottom", group: "bottom" },
                                { id: "p-left", group: "left" },
                            ],
                        },
                    });
                });

                // 3. Render Data Flows with Encryption + Trust Boundary Crossing status
                flows.forEach((flow) => {
                    const crossing = crossingByFlowId.get(flow.id);
                    const crosses = Boolean(crossing?.crosses);
                    const encrypted = Boolean(flow.isEncrypted);

                    const strokeColor = !encrypted
                        ? "#dc2626"
                        : crosses
                          ? "#d97706"
                          : "#2563eb";
                    const labelText = [
                        encrypted ? "🔒" : "⚠",
                        flow.protocol || "HTTPS",
                        crosses ? "· Crossing" : "",
                    ]
                        .filter(Boolean)
                        .join(" ");

                    cells.push({
                        id: `edge-${flow.id}`,
                        shape: "edge",
                        source: { cell: `node-${flow.sourceComponentId}` },
                        target: { cell: `node-${flow.targetComponentId}` },
                        zIndex: 20,
                        data: { flowObj: flow, crosses },
                        router: { name: "manhattan" },
                        connector: { name: "rounded", args: { radius: 8 } },
                        attrs: {
                            line: {
                                stroke: strokeColor,
                                strokeWidth: crosses ? 2.5 : 2,
                                ...(crosses ? { strokeDasharray: "6 3" } : {}),
                                targetMarker: { name: "block", width: 10, height: 7 },
                            },
                        },
                        labels: [
                            {
                                attrs: {
                                    text: {
                                        text: labelText,
                                        fill: strokeColor,
                                        fontSize: 11,
                                        fontWeight: 600,
                                    },
                                    rect: {
                                        fill: "#ffffff",
                                        stroke: strokeColor,
                                        strokeWidth: 1,
                                        rx: 6,
                                        ry: 6,
                                        refWidth: 8,
                                        refHeight: 4,
                                        refX: -4,
                                        refY: -2,
                                    },
                                },
                            },
                        ],
                    });
                });

                graph.cleanSelection();
                graph.fromJSON({ cells });
                if (!hasAutoFittedRef.current && cells.length > 0) {
                    hasAutoFittedRef.current = true;
                    setTimeout(() => {
                        if (graphRef.current && graphRef.current.getCells().length > 0) {
                            graphRef.current.zoomToFit({ padding: 48, maxScale: 1.15 });
                            graphRef.current.centerContent();
                            setZoomPct(Math.round(graphRef.current.zoom() * 100));
                        }
                    }, 60);
                }
            } finally {
                isSyncingRef.current = false;
            }
        }, [components, flows, riskStatsByComponent]);

        // Clear stale selection if the selected component/flow was deleted
        useEffect(() => {
            if (!selectedCell) return;
            if (selectedCell.kind === "node" && !components.some((c) => c.id === selectedCell.id)) {
                setSelectedCell(null);
            } else if (selectedCell.kind === "edge" && !flows.some((f) => f.id === selectedCell.id)) {
                setSelectedCell(null);
            }
        }, [components, flows, selectedCell]);

        // Keyboard shortcuts: Ctrl/Cmd+Z (Undo), Ctrl/Cmd+Y or Ctrl/Cmd+Shift+Z (Redo), Escape (Exit Fullscreen)
        useEffect(() => {
            const onKeyDown = (e: KeyboardEvent) => {
                const target = e.target as HTMLElement | null;
                const isInput =
                    target &&
                    (target.tagName === "INPUT" ||
                        target.tagName === "TEXTAREA" ||
                        target.tagName === "SELECT" ||
                        target.isContentEditable);
                if (e.key === "Escape" && isExpanded) {
                    setIsExpanded(false);
                    return;
                }
                if (isInput) return;
                const mod = e.ctrlKey || e.metaKey;
                if (mod && e.key.toLowerCase() === "z" && !e.shiftKey) {
                    e.preventDefault();
                    handleUndo();
                } else if ((mod && e.key.toLowerCase() === "y") || (mod && e.shiftKey && e.key.toLowerCase() === "z")) {
                    e.preventDefault();
                    handleRedo();
                }
            };
            window.addEventListener("keydown", onKeyDown);
            return () => window.removeEventListener("keydown", onKeyDown);
        }, [isExpanded, handleUndo, handleRedo]);

        const handleCaptureSnapshot = async () => {
            if (!onSaveSnapshot) return;
            const png = await exportGraphPng();
            await onSaveSnapshot(png);
        };

        useEffect(() => {
            if (isExpanded) {
                const prevOverflow = document.body.style.overflow;
                document.body.style.overflow = "hidden";
                const timer = setTimeout(() => {
                    if (graphRef.current && containerRef.current) {
                        const rect = containerRef.current.getBoundingClientRect();
                        if (rect.width > 100 && rect.height > 100) {
                            graphRef.current.resize(rect.width, rect.height);
                            handleFitToView();
                        }
                    }
                }, 90);
                return () => {
                    clearTimeout(timer);
                    document.body.style.overflow = prevOverflow;
                };
            } else {
                const timer = setTimeout(() => {
                    if (graphRef.current && containerRef.current) {
                        const rect = containerRef.current.getBoundingClientRect();
                        if (rect.width > 100 && rect.height > 100) {
                            graphRef.current.resize(rect.width, rect.height);
                            handleFitToView();
                        }
                    }
                }, 90);
                return () => clearTimeout(timer);
            }
        }, [isExpanded, handleFitToView]);

        return (
            <>
            {isExpanded && (
                <div
                    className="fixed inset-0 z-[9998] bg-slate-900/45 backdrop-blur-[1px]"
                    onClick={() => setIsExpanded(false)}
                />
            )}
            <div
                className={
                    isExpanded
                        ? "fixed inset-3 z-[9999] flex flex-col rounded-2xl border border-slate-300 bg-white shadow-2xl overflow-hidden"
                        : "flex flex-col flex-1"
                }
            >
                {/* X6 Canvas Controls Strip */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-white px-4 py-2 text-xs">
                    <div className="flex flex-wrap items-center gap-1.5">
                        {onAddBoundaryQuick && (
                            <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                className="h-7 gap-1.5 border-indigo-200 bg-indigo-50/70 text-indigo-700 hover:bg-indigo-100 text-xs"
                                onClick={onAddBoundaryQuick}
                            >
                                <Shield className="h-3.5 w-3.5" />
                                + Trust Boundary
                            </Button>
                        )}
                        {onAutoArrange && (
                            <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                className="h-7 gap-1 px-2 text-xs"
                                title="Auto-Arrange Nodes & Boundaries"
                                disabled={components.length === 0 || isArranging}
                                onClick={handleAutoArrangeClick}
                            >
                                <LayoutGrid className="h-3.5 w-3.5" />
                                {isArranging ? "Arranging..." : "Auto-Arrange"}
                            </Button>
                        )}
                        <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="h-7 w-7 p-0"
                            title={undoStack.length > 0 ? `Undo layout change (${undoStack.length} available · Ctrl+Z)` : "Nothing to undo yet"}
                            disabled={undoStack.length === 0 || isApplyingHistory}
                            onClick={handleUndo}
                        >
                            <Undo2 className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="h-7 w-7 p-0"
                            title={redoStack.length > 0 ? `Redo layout change (${redoStack.length} available · Ctrl+Y)` : "Nothing to redo"}
                            disabled={redoStack.length === 0 || isApplyingHistory}
                            onClick={handleRedo}
                        >
                            <Redo2 className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="h-7 w-7 p-0"
                            title="Zoom Out"
                            onClick={() => handleZoomStep(-0.15)}
                        >
                            <ZoomOut className="h-3.5 w-3.5" />
                        </Button>
                        <button
                            type="button"
                            onClick={handleResetZoom}
                            title="Click to reset zoom to 100%"
                            className="min-w-[44px] rounded px-1 py-0.5 text-center font-mono text-[11px] text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors"
                        >
                            {zoomPct}%
                        </button>
                        <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="h-7 w-7 p-0"
                            title="Zoom In"
                            onClick={() => handleZoomStep(0.15)}
                        >
                            <ZoomIn className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="h-7 gap-1 px-2 text-xs"
                            title="Fit entire diagram to view"
                            disabled={components.length === 0}
                            onClick={handleFitToView}
                        >
                            <Maximize2 className="h-3 w-3" />
                            Fit
                        </Button>
                        <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="h-7 gap-1 px-2 text-xs border-slate-300 bg-slate-50 text-slate-800 hover:bg-slate-100"
                            onClick={() => setIsExpanded((v) => !v)}
                            title={isExpanded ? "Exit Fullscreen Canvas (Esc)" : "Expand Canvas Fullscreen"}
                        >
                            {isExpanded ? <Minimize2 className="h-3 w-3" /> : <Maximize2 className="h-3 w-3" />}
                            {isExpanded ? "Exit Fullscreen" : "Expand Canvas"}
                        </Button>
                        {selectedCell && (
                            <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                className="h-7 gap-1 border-rose-200 text-rose-700 hover:bg-rose-50 text-xs"
                                onClick={() => {
                                    graphRef.current?.cleanSelection();
                                    if (selectedCell.kind === "node" && onRemoveComponent) {
                                        onRemoveComponent(selectedCell.id);
                                    } else if (selectedCell.kind === "edge" && onRemoveFlow) {
                                        onRemoveFlow(selectedCell.id);
                                    }
                                    setSelectedCell(null);
                                }}
                            >
                                <Trash2 className="h-3 w-3" />
                                Delete {selectedCell.label}
                            </Button>
                        )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        {boundaryStats.boundaryCount > 0 && (
                            <Badge variant="outline" className="bg-indigo-50 text-indigo-700 border-indigo-200 text-[11px]">
                                {boundaryStats.boundaryCount} Trust {boundaryStats.boundaryCount === 1 ? "Boundary" : "Boundaries"}
                            </Badge>
                        )}
                        {boundaryStats.crossingCount > 0 && (
                            <Badge variant="outline" className="bg-amber-50 text-amber-800 border-amber-200 text-[11px]">
                                {boundaryStats.crossingCount} Boundary {boundaryStats.crossingCount === 1 ? "Crossing" : "Crossings"} Detected
                            </Badge>
                        )}
                        {onSaveSnapshot && (
                            <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                disabled={savingSnapshot || components.length === 0}
                                onClick={handleCaptureSnapshot}
                                className="h-7 gap-1.5 border-emerald-200 bg-emerald-50/70 text-emerald-800 hover:bg-emerald-100 text-xs"
                            >
                                <Camera className="h-3.5 w-3.5" />
                                {savingSnapshot ? "Saving..." : "Snapshot to Evidence"}
                            </Button>
                        )}
                    </div>
                </div>

                {/* AntV X6 Canvas Area */}
                <div
                    className={
                        isExpanded
                            ? "relative flex-1 bg-slate-50 overflow-hidden"
                            : "relative flex-1 h-[860px] min-h-[860px] bg-slate-50 overflow-hidden"
                    }
                >
                    <div
                        ref={containerRef}
                        className={isExpanded ? "w-full h-full" : "w-full h-[860px] min-h-[860px]"}
                    />

                    {/* MiniMap Overlay */}
                    <div
                        ref={minimapRef}
                        className="pointer-events-auto absolute bottom-3 right-3 rounded-lg border border-slate-200 bg-white/95 shadow-sm overflow-hidden"
                    />

                    {/* Helper Hint */}
                    <div className="pointer-events-none absolute bottom-3 left-3 rounded-md border border-slate-200/80 bg-white/90 px-2.5 py-1 text-[11px] text-slate-500 shadow-xs">
                        Hover a component to drag connectors from its edge ports · Resize Trust Boundaries with corner handles · Hold Shift + drag to pan
                    </div>
                </div>
            </div>
            </>
        );
    }
);

ThreatDragonX6Canvas.displayName = "ThreatDragonX6Canvas";
