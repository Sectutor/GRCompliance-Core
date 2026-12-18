import React, { useState } from "react";
import { Button } from "@complianceos/ui/ui/button";
import { Input } from "@complianceos/ui/ui/input";
import { Badge } from "@complianceos/ui/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@complianceos/ui/ui/card";
import { Grid, Plus, RefreshCw, Trash2, AlertTriangle, CheckCircle2 } from "lucide-react";
import { buildDefaultTrikeMatrix, TrikeMatrixData } from "@/lib/threatMethodologies";
import type { ThreatModelComponentLike } from "@/lib/threatDragonSync";

interface TrikeCrudMatrixProps {
    components: ThreatModelComponentLike[];
    initialMatrix?: TrikeMatrixData | null;
    saving?: boolean;
    onSave: (matrix: TrikeMatrixData) => Promise<void> | void;
}

export function TrikeCrudMatrix({
    components,
    initialMatrix,
    saving,
    onSave,
}: TrikeCrudMatrixProps) {
    const [rows, setRows] = useState<TrikeMatrixData>(() =>
        Array.isArray(initialMatrix) && initialMatrix.length > 0
            ? initialMatrix
            : buildDefaultTrikeMatrix(components)
    );
    const [newActor, setNewActor] = useState("");
    const [newAsset, setNewAsset] = useState("");

    const unauthorizedCount = rows.filter(
        (r) => !r.intended && (r.create || r.read || r.update || r.delete)
    ).length;

    const handleToggle = (idx: number, field: "create" | "read" | "update" | "delete" | "intended") => {
        setRows((prev) => prev.map((r, i) => (i === idx ? { ...r, [field]: !r[field] } : r)));
    };

    const handleAddRow = () => {
        if (!newActor.trim() || !newAsset.trim()) return;
        setRows((prev) => [
            ...prev,
            {
                actor: newActor.trim(),
                asset: newAsset.trim(),
                create: false,
                read: true,
                update: false,
                delete: false,
                intended: true,
            },
        ]);
        setNewActor("");
        setNewAsset("");
    };

    return (
        <Card className="border-amber-100 shadow-xs">
            <CardHeader className="bg-amber-50/40 pb-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                        <CardTitle className="text-base flex items-center gap-2">
                            <Grid className="h-4 w-4 text-amber-700" />
                            Trike Actor × Asset CRUD Authorization Matrix
                        </CardTitle>
                        <CardDescription className="text-xs">
                            Define intended Create/Read/Update/Delete privileges per actor &amp; asset. Unintended privileges trigger Elevation of Privilege threats.
                        </CardDescription>
                    </div>
                    <div className="flex items-center gap-2">
                        <Badge
                            variant="outline"
                            className={
                                unauthorizedCount > 0
                                    ? "bg-rose-50 text-rose-700 border-rose-200"
                                    : "bg-emerald-50 text-emerald-700 border-emerald-200"
                            }
                        >
                            {unauthorizedCount > 0 ? (
                                <>
                                    <AlertTriangle className="h-3 w-3 mr-1" />
                                    {unauthorizedCount} Unintended Access Paths
                                </>
                            ) : (
                                <>
                                    <CheckCircle2 className="h-3 w-3 mr-1" />
                                    All Matrix Paths Intended
                                </>
                            )}
                        </Badge>
                        <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => setRows(buildDefaultTrikeMatrix(components))}
                            className="h-8 text-xs gap-1.5"
                        >
                            <RefreshCw className="h-3.5 w-3.5" />
                            Reset from Diagram
                        </Button>
                        <Button
                            type="button"
                            size="sm"
                            disabled={saving}
                            onClick={() => onSave(rows)}
                            className="h-8 text-xs bg-[#1C4D8D] hover:bg-[#163d70] text-white"
                        >
                            {saving ? "Saving..." : "Save CRUD Matrix"}
                        </Button>
                    </div>
                </div>
            </CardHeader>
            <CardContent className="pt-4 space-y-4">
                <div className="overflow-x-auto rounded-xl border border-slate-200">
                    <table className="w-full text-left text-xs">
                        <thead className="bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500">
                            <tr>
                                <th className="px-3 py-2.5">Actor / Role</th>
                                <th className="px-3 py-2.5">Target Asset</th>
                                <th className="px-3 py-2.5 text-center">Create</th>
                                <th className="px-3 py-2.5 text-center">Read</th>
                                <th className="px-3 py-2.5 text-center">Update</th>
                                <th className="px-3 py-2.5 text-center">Delete</th>
                                <th className="px-3 py-2.5 text-center">Intended by Policy</th>
                                <th className="px-3 py-2.5 text-right">Remove</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 bg-white">
                            {rows.map((row, idx) => {
                                const flagged = !row.intended && (row.create || row.read || row.update || row.delete);
                                return (
                                    <tr key={`${row.actor}-${row.asset}-${idx}`} className={flagged ? "bg-rose-50/50" : ""}>
                                        <td className="px-3 py-2 font-semibold text-slate-900">{row.actor}</td>
                                        <td className="px-3 py-2 text-slate-700">{row.asset}</td>
                                        {(["create", "read", "update", "delete", "intended"] as const).map((col) => (
                                            <td key={col} className="px-3 py-2 text-center">
                                                <input
                                                    type="checkbox"
                                                    checked={row[col]}
                                                    onChange={() => handleToggle(idx, col)}
                                                    className="h-4 w-4 accent-[#1C4D8D] cursor-pointer"
                                                />
                                            </td>
                                        ))}
                                        <td className="px-3 py-2 text-right">
                                            <Button
                                                type="button"
                                                size="icon"
                                                variant="ghost"
                                                onClick={() => setRows((prev) => prev.filter((_, i) => i !== idx))}
                                                className="h-7 w-7 text-rose-600 hover:bg-rose-50"
                                            >
                                                <Trash2 className="h-3.5 w-3.5" />
                                            </Button>
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                    <Input
                        value={newActor}
                        onChange={(e) => setNewActor(e.target.value)}
                        placeholder="Actor (e.g. Support Agent)"
                        className="h-8 w-56 text-xs"
                    />
                    <Input
                        value={newAsset}
                        onChange={(e) => setNewAsset(e.target.value)}
                        placeholder="Asset (e.g. Audit Log Store)"
                        className="h-8 w-56 text-xs"
                    />
                    <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={handleAddRow}
                        disabled={!newActor.trim() || !newAsset.trim()}
                        className="h-8 text-xs gap-1"
                    >
                        <Plus className="h-3.5 w-3.5" /> Add Matrix Row
                    </Button>
                </div>
            </CardContent>
        </Card>
    );
}
