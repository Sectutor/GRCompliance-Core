import React from 'react';
import { useParams, useLocation } from "wouter";
import { trpc } from "@/lib/trpc";
import { Button } from "@complianceos/ui/ui/button";
import { Plus, AlertTriangle, Pencil, Trash2, ArrowLeft, RefreshCw } from "lucide-react";
import { Breadcrumb } from "@/components/Breadcrumb";
import DashboardLayout from "@/components/DashboardLayout";
import { BCModuleNav } from "@/components/business-continuity/BCModuleNav";
import { Card, CardContent, CardHeader, CardTitle } from "@complianceos/ui/ui/card";
import { toast } from "sonner";
import { Badge } from "@complianceos/ui/ui/badge";

import { ui } from "@/i18n/ui";
export default function DisruptiveScenariosPage() {
    const params = useParams();
    const clientId = parseInt(params.id || "0");
    const [_, setLocation] = useLocation();

    const { data: scenarios, refetch } = trpc.businessContinuity.scenarios.list.useQuery({ clientId });

    const deleteScenario = trpc.businessContinuity.scenarios.delete.useMutation({
        onSuccess: () => {
            toast.success(ui("scenarioDeleted"));
            refetch();
        }
    });

    const syncToRiskRegister = trpc.businessContinuity.ecosystem.syncScenarioToRiskRegister.useMutation({
        onSuccess: (res: any) => {
            toast.success(
                res.alreadySynced
                    ? `"${res.title}" is already in the Risk Register`
                    : `Synced "${res.title}" to the Enterprise Risk Register`
            );
        },
        onError: (err: any) => toast.error(err?.message || "Failed to sync to Risk Register"),
    });

    return (
        <DashboardLayout fullWidth={true}>
            <div className="space-y-6 w-full">
                <BCModuleNav clientId={clientId} active="scenarios" />
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div>
                        <Breadcrumb
                            items={[
                                { label: ui("navigation:clients"), href: "/clients" },
                                { label: ui("navigation:businessContinuity"), href: `/clients/${clientId}/business-continuity` },
                                { label: ui("navigation:scenarios") },
                            ]}
                        />
                        <h1 className="text-2xl font-bold tracking-tight text-slate-900 mt-1">{ui("disruptiveScenarios")}</h1>
                        <p className="text-sm text-muted-foreground mt-0.5">
                            {ui("identifyAndPlanForPotentialBusinessDisruptions")}
                        </p>
                    </div>
                    <Button
                        className="bg-[#1C4D8D] hover:bg-[#163e72] text-white"
                        size="sm"
                        onClick={() => setLocation(`/clients/${clientId}/business-continuity/scenarios/new`)}
                    >
                        <Plus className="mr-2 h-4 w-4" /> {ui("newScenario")}
                    </Button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {scenarios?.map(s => (
                        <Card key={s.id} className="hover:shadow-md transition-shadow group relative">
                            <CardHeader className="pb-3">
                                <div className="flex justify-between items-start">
                                    <CardTitle className="text-lg font-semibold flex items-center gap-2">
                                        <AlertTriangle className="w-5 h-5 text-amber-500" />
                                        {s.title}
                                    </CardTitle>
                                    <Badge variant={s.likelihood === 'high' ? 'destructive' : s.likelihood === 'medium' ? 'default' : 'outline'}>
                                        {s.likelihood}
                                    </Badge>
                                </div>
                            </CardHeader>
                            <CardContent className="space-y-4">
                                <div>
                                    <p className="text-sm text-gray-700 line-clamp-3">{s.description}</p>
                                </div>
                                {s.mitigationStrategies && (
                                    <div className="bg-slate-50 p-3 rounded text-xs text-muted-foreground border">
                                        <strong>Mitigation:</strong> {s.mitigationStrategies}
                                    </div>
                                )}
                                <div className="pt-2 flex justify-end gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                                    <Button variant="outline" size="sm" onClick={() => setLocation(`/clients/${clientId}/business-continuity/scenarios/${s.id}`)}>
                                        <Pencil className="w-3 h-3 mr-1" /> {ui("common:common.edit")}
                                    </Button>
                                    <Button
                                        variant="outline"
                                        size="sm"
                                        className="text-indigo-700 border-indigo-200 hover:bg-indigo-50"
                                        disabled={syncToRiskRegister.isPending}
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            syncToRiskRegister.mutate({ clientId, scenarioId: s.id });
                                        }}
                                    >
                                        <RefreshCw className="w-3 h-3 mr-1" /> Sync to Risk Register
                                    </Button>
                                    <Button variant="ghost" size="sm" className="text-red-500 hover:text-red-700 hover:bg-red-50" onClick={(e) => {
                                        e.stopPropagation();
                                        if (confirm("Delete this scenario?")) deleteScenario.mutate({ id: s.id });
                                    }}>
                                        <Trash2 className="w-3 h-3 mr-1" /> {ui("common:common.delete")}
                                    </Button>
                                </div>
                            </CardContent>
                        </Card>
                    ))}
                    {scenarios?.length === 0 && (
                        <div className="col-span-full text-center py-12 text-muted-foreground border-2 border-dashed rounded-lg bg-slate-50">
                            <AlertTriangle className="w-12 h-12 mx-auto mb-4 text-slate-300" />
                            <h3 className="text-lg font-medium mb-1">{ui("noScenariosDefined")}</h3>
                            <p className="mb-4">{ui("createYourFirstDisruptiveScenarioToStartPlanning")}</p>
                            <Button
                                variant="outline"
                                onClick={() => setLocation(`/clients/${clientId}/business-continuity/scenarios/new`)}
                            >
                                {ui("createScenario")}
                            </Button>
                        </div>
                    )}
                </div>
            </div>
        </DashboardLayout>
    );
}
