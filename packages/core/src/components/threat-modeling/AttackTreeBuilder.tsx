import React, { useMemo, useState } from "react";
import { Button } from "@complianceos/ui/ui/button";
import { Input } from "@complianceos/ui/ui/input";
import { Badge } from "@complianceos/ui/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@complianceos/ui/ui/card";
import { GitFork, Plus, RefreshCw, ShieldCheck, Trash2, AlertTriangle, CheckCircle2 } from "lucide-react";
import {
    AttackTreeData,
    AttackTreeNode,
    buildDefaultAttackTree,
    evaluateAttackTree,
} from "@/lib/threatMethodologies";
import type { ThreatModelComponentLike } from "@/lib/threatDragonSync";

interface AttackTreeBuilderProps {
    modelName: string;
    components: ThreatModelComponentLike[];
    initialTree?: AttackTreeData | null;
    saving?: boolean;
    onSave: (tree: AttackTreeData) => Promise<void> | void;
}

function updateNodeRecursive(
    node: AttackTreeNode,
    targetId: string,
    updater: (n: AttackTreeNode) => AttackTreeNode | null
): AttackTreeNode | null {
    if (node.id === targetId) return updater(node);
    if (!node.children) return node;
    const nextChildren = node.children
        .map((c) => updateNodeRecursive(c, targetId, updater))
        .filter((c): c is AttackTreeNode => c !== null);
    return { ...node, children: nextChildren };
}

export function AttackTreeBuilder({
    modelName,
    components,
    initialTree,
    saving,
    onSave,
}: AttackTreeBuilderProps) {
    const [tree, setTree] = useState<AttackTreeData>(() =>
        initialTree?.root ? initialTree : buildDefaultAttackTree(modelName, components)
    );

    const evaluation = useMemo(() => evaluateAttackTree(tree.root), [tree]);

    const handlePatchNode = (id: string, patch: Partial<AttackTreeNode>) => {
        setTree((prev) => {
            const nextRoot = updateNodeRecursive(prev.root, id, (n) => ({ ...n, ...patch })) || prev.root;
            return { ...prev, root: nextRoot };
        });
    };

    const handleAddChild = (parentId: string) => {
        const newChild: AttackTreeNode = {
            id: `n-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
            label: "New attack step or prerequisite",
            gate: "LEAF",
            cost: "Medium",
            mitigated: false,
            control: "Add compensating security control",
        };
        setTree((prev) => {
            const nextRoot =
                updateNodeRecursive(prev.root, parentId, (n) => ({
                    ...n,
                    gate: n.gate === "LEAF" ? "OR" : n.gate,
                    children: [...(n.children || []), newChild],
                })) || prev.root;
            return { ...prev, root: nextRoot };
        });
    };

    const handleDeleteNode = (id: string) => {
        if (id === tree.root.id) return;
        setTree((prev) => {
            const nextRoot = updateNodeRecursive(prev.root, id, () => null) || prev.root;
            return { ...prev, root: nextRoot };
        });
    };

    const renderNode = (node: AttackTreeNode, depth = 0) => {
        const isLeaf = node.gate === "LEAF" || !(node.children && node.children.length > 0);
        const nodeEval = evaluateAttackTree(node);

        return (
            <div key={node.id} className={depth > 0 ? "ml-6 mt-2 border-l-2 border-slate-200 pl-4" : ""}>
                <div
                    className={`rounded-xl border p-3 transition-all ${
                        node.mitigated || !nodeEval.feasible
                            ? "border-emerald-200 bg-emerald-50/40"
                            : "border-rose-200 bg-white shadow-xs"
                    }`}
                >
                    <div className="flex flex-wrap items-center gap-2">
                        <select
                            value={node.gate}
                            onChange={(e) => handlePatchNode(node.id, { gate: e.target.value as any })}
                            className="h-7 rounded-md border border-slate-200 bg-slate-50 px-2 text-xs font-bold text-slate-700"
                        >
                            <option value="OR">OR (Any path)</option>
                            <option value="AND">AND (All required)</option>
                            <option value="LEAF">LEAF (Action)</option>
                        </select>

                        <Input
                            value={node.label}
                            onChange={(e) => handlePatchNode(node.id, { label: e.target.value })}
                            className="h-7 flex-1 min-w-[200px] text-xs font-medium"
                        />

                        {isLeaf && (
                            <>
                                <select
                                    value={node.cost}
                                    onChange={(e) => handlePatchNode(node.id, { cost: e.target.value as any })}
                                    className="h-7 rounded-md border border-slate-200 bg-white px-2 text-xs"
                                >
                                    <option value="Low">Cost: Low (Easy)</option>
                                    <option value="Medium">Cost: Medium</option>
                                    <option value="High">Cost: High (Hard)</option>
                                </select>
                                <label className="flex items-center gap-1.5 text-xs font-medium cursor-pointer px-2 py-1 rounded border border-slate-200 bg-white">
                                    <input
                                        type="checkbox"
                                        checked={node.mitigated}
                                        onChange={(e) => handlePatchNode(node.id, { mitigated: e.target.checked })}
                                    />
                                    Mitigated
                                </label>
                            </>
                        )}

                        <Badge
                            variant="outline"
                            className={`text-[10px] ${
                                !nodeEval.feasible
                                    ? "bg-emerald-100 text-emerald-800 border-emerald-200"
                                    : "bg-rose-100 text-rose-800 border-rose-200"
                            }`}
                        >
                            {!nodeEval.feasible ? "Blocked" : `Feasible (${nodeEval.lowestCostLabel})`}
                        </Badge>

                        <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => handleAddChild(node.id)}
                            className="h-7 px-2 text-xs gap-1"
                        >
                            <Plus className="h-3 w-3" /> Sub-Step
                        </Button>

                        {depth > 0 && (
                            <Button
                                type="button"
                                size="icon"
                                variant="ghost"
                                onClick={() => handleDeleteNode(node.id)}
                                className="h-7 w-7 text-rose-600 hover:bg-rose-50"
                            >
                                <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                        )}
                    </div>

                    {isLeaf && (
                        <div className="mt-2 flex items-center gap-2">
                            <ShieldCheck className="h-3.5 w-3.5 text-indigo-600 shrink-0" />
                            <Input
                                value={node.control || ""}
                                placeholder="Compensating defense / cut-set control..."
                                onChange={(e) => handlePatchNode(node.id, { control: e.target.value })}
                                className="h-7 text-xs bg-slate-50/70"
                            />
                        </div>
                    )}
                </div>

                {node.children && node.children.length > 0 && (
                    <div className="space-y-1">{node.children.map((child) => renderNode(child, depth + 1))}</div>
                )}
            </div>
        );
    };

    return (
        <Card className="border-indigo-100 shadow-xs">
            <CardHeader className="bg-indigo-50/40 pb-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                        <CardTitle className="text-base flex items-center gap-2">
                            <GitFork className="h-4 w-4 text-indigo-600" />
                            Attack Tree Goal Decomposition &amp; Cut-Set Analyzer
                        </CardTitle>
                        <CardDescription className="text-xs">
                            Model AND/OR exploit paths toward the root attacker objective. Unmitigated feasible leaves feed directly into Risk Analysis.
                        </CardDescription>
                    </div>
                    <div className="flex items-center gap-2">
                        <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => setTree(buildDefaultAttackTree(modelName, components))}
                            className="h-8 text-xs gap-1.5"
                        >
                            <RefreshCw className="h-3.5 w-3.5" />
                            Seed from Diagram
                        </Button>
                        <Button
                            type="button"
                            size="sm"
                            disabled={saving}
                            onClick={() => onSave(tree)}
                            className="h-8 text-xs bg-[#1C4D8D] hover:bg-[#163d70] text-white"
                        >
                            {saving ? "Saving..." : "Save Attack Tree"}
                        </Button>
                    </div>
                </div>
            </CardHeader>
            <CardContent className="pt-4 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                    <div className="flex-1 min-w-[240px]">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Root Attacker Objective</p>
                        <Input
                            value={tree.rootGoal}
                            onChange={(e) => setTree({ ...tree, rootGoal: e.target.value })}
                            className="mt-1 h-8 bg-white text-sm font-semibold"
                        />
                    </div>
                    <div className="flex items-center gap-2">
                        {evaluation.feasible ? (
                            <Badge className="bg-rose-100 text-rose-800 border-rose-200 gap-1 py-1 px-2.5">
                                <AlertTriangle className="h-3.5 w-3.5" />
                                Attack Feasible · Lowest Cost: {evaluation.lowestCostLabel} ({evaluation.totalUnmitigatedLeaves} open leaves)
                            </Badge>
                        ) : (
                            <Badge className="bg-emerald-100 text-emerald-800 border-emerald-200 gap-1 py-1 px-2.5">
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                All Root Paths Blocked by Cut-Set Controls
                            </Badge>
                        )}
                    </div>
                </div>

                {renderNode(tree.root, 0)}
            </CardContent>
        </Card>
    );
}
