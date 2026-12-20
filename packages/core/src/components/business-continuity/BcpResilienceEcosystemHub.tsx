import React, { useState } from "react";
import { Link } from "wouter";
import { toast } from "sonner";
import {
    AlertTriangle,
    ArrowRight,
    Building2,
    CheckCircle2,
    Clock,
    FileCheck2,
    Flame,
    Link2,
    Play,
    RefreshCw,
    ShieldAlert,
    ShieldCheck,
    Siren,
    Sparkles,
} from "lucide-react";
import { trpc } from "@/lib/trpc";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@complianceos/ui/ui/card";
import { Badge } from "@complianceos/ui/ui/badge";
import { Button } from "@complianceos/ui/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@complianceos/ui/ui/tabs";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
} from "@complianceos/ui/ui/dialog";
import { Input } from "@complianceos/ui/ui/input";
import { Label } from "@complianceos/ui/ui/label";
import { Textarea } from "@complianceos/ui/ui/textarea";

interface BcpResilienceEcosystemHubProps {
    clientId: number;
}

export function BcpResilienceEcosystemHub({ clientId }: BcpResilienceEcosystemHubProps) {
    const { data: eco, isLoading, refetch } = trpc.businessContinuity.ecosystem.getOverview.useQuery(
        { clientId },
        { enabled: clientId > 0 }
    );

    const [crisisOpen, setCrisisOpen] = useState(false);
    const [selectedPlanId, setSelectedPlanId] = useState<string>("");
    const [selectedIncidentId, setSelectedIncidentId] = useState<string>("");
    const [newIncidentTitle, setNewIncidentTitle] = useState<string>("");
    const [crisisSeverity, setCrisisSeverity] = useState<"low" | "medium" | "high" | "critical">("critical");
    const [triggerNis2, setTriggerNis2] = useState<boolean>(true);
    const [triggerDora, setTriggerDora] = useState<boolean>(false);
    const [crisisNotes, setCrisisNotes] = useState<string>("");

    const [linkProcId, setLinkProcId] = useState<string>("");
    const [linkVendorId, setLinkVendorId] = useState<string>("");

    const activateMutation = trpc.businessContinuity.ecosystem.activatePlanForIncident.useMutation({
        onSuccess: (res: any) => {
            toast.success(`Activated "${res.planTitle}" — linked to Incident #${res.incidentId}`);
            setCrisisOpen(false);
            setNewIncidentTitle("");
            setCrisisNotes("");
            refetch();
        },
        onError: (err: any) => toast.error(err?.message || "Failed to activate BCP plan"),
    });

    const syncRiskMutation = trpc.businessContinuity.ecosystem.syncScenarioToRiskRegister.useMutation({
        onSuccess: (res: any) => {
            toast.success(
                res.alreadySynced
                    ? `"${res.title}" is already synced to the Risk Register`
                    : `Synced "${res.title}" to the Enterprise Risk Register`
            );
            refetch();
        },
        onError: (err: any) => toast.error(err?.message || "Failed to sync scenario to Risk Register"),
    });

    const publishEvidenceMutation = trpc.businessContinuity.ecosystem.publishBcpEvidence.useMutation({
        onSuccess: (res: any) => {
            toast.success(`Published ${res.evidenceCode} to Audit Evidence Repository`);
            refetch();
        },
        onError: (err: any) => toast.error(err?.message || "Failed to publish BCP evidence"),
    });

    const recordFailureMutation = trpc.businessContinuity.ecosystem.recordExerciseFailureActions.useMutation({
        onSuccess: (res: any) => {
            const parts: string[] = [];
            if (res.findingId) parts.push(`Audit Finding #${res.findingId}`);
            if (res.riskId) parts.push(`Risk #${res.riskId}`);
            if (res.taskId) parts.push(`Task #${res.taskId}`);
            toast.success(`Logged BCP Exercise Gap → ${parts.join(" · ")}`);
            refetch();
        },
        onError: (err: any) => toast.error(err?.message || "Failed to log exercise gap actions"),
    });

    const linkVendorMutation = trpc.businessContinuity.ecosystem.linkVendorToProcess.useMutation({
        onSuccess: () => {
            toast.success("Linked critical vendor to business process (SPOF tracking updated)");
            setLinkProcId("");
            setLinkVendorId("");
            refetch();
        },
        onError: (err: any) => toast.error(err?.message || "Failed to link vendor to process"),
    });

    if (isLoading || !eco) {
        return null;
    }

    const activeTriggered = eco.activeIncidents.filter((i: any) => i.isContinuityTriggered);

    return (
        <div className="space-y-4">
            {/* Live Active Crisis Banner (when any open incident has triggered BCP) */}
            {activeTriggered.length > 0 && (
                <div className="rounded-xl border border-rose-300 bg-rose-50 p-4 flex flex-col md:flex-row md:items-center justify-between gap-3 shadow-xs">
                    <div className="flex items-start gap-3">
                        <div className="h-9 w-9 rounded-lg bg-rose-600 text-white flex items-center justify-center shrink-0">
                            <Siren className="h-5 w-5" />
                        </div>
                        <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                                <span className="text-sm font-bold text-rose-950">
                                    Active Continuity Crisis ({activeTriggered.length} Incident{activeTriggered.length === 1 ? "" : "s"} Triggered BCP)
                                </span>
                                {activeTriggered[0]?.nis2EarlyWarningHoursLeft !== null && (
                                    <Badge className="bg-rose-600 text-white text-[10px]">
                                        NIS2 24h Early Warning: {activeTriggered[0].nis2EarlyWarningHoursLeft}h left
                                    </Badge>
                                )}
                                {activeTriggered[0]?.doraInitialHoursLeft !== null && (
                                    <Badge className="bg-amber-600 text-white text-[10px]">
                                        DORA 4h Initial: {activeTriggered[0].doraInitialHoursLeft}h left
                                    </Badge>
                                )}
                            </div>
                            <p className="text-xs text-rose-900">
                                {activeTriggered.map((i: any) => `#${i.id} ${i.title} (${i.severity.toUpperCase()} · ${i.elapsedHours}h elapsed)`).join(" · ")}
                            </p>
                        </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <Link href={`/clients/${clientId}/business-continuity/call-tree`}>
                            <Button size="sm" variant="outline" className="h-8 text-xs bg-white border-rose-300 text-rose-800 hover:bg-rose-100">
                                Open Call Tree
                            </Button>
                        </Link>
                        <Link href={`/clients/${clientId}/incidents`}>
                            <Button size="sm" className="h-8 text-xs bg-rose-600 hover:bg-rose-700 text-white gap-1">
                                Open Incident War Room
                                <ArrowRight className="h-3.5 w-3.5" />
                            </Button>
                        </Link>
                    </div>
                </div>
            )}

            {/* Cross-Module Resilience Command Center Card */}
            <Card className="border-slate-300 bg-white shadow-sm overflow-hidden">
                <CardHeader className="pb-3 border-b border-slate-200 bg-slate-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                        <CardTitle className="text-base font-bold text-slate-900 flex items-center gap-2">
                            <ShieldCheck className="h-4 w-4 text-[#1C4D8D]" />
                            Connected Resilience Ecosystem (Incident Response · Risk Register · TPRM · Audit)
                        </CardTitle>
                        <CardDescription className="text-xs">
                            Live bidirectional synchronization across ISO 22301, NIS2 Art. 21/23, DORA Operational Resilience, and Audit Evidence.
                        </CardDescription>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <Dialog open={crisisOpen} onOpenChange={setCrisisOpen}>
                            <DialogTrigger asChild>
                                <Button size="sm" className="h-8 text-xs bg-rose-600 hover:bg-rose-700 text-white gap-1.5">
                                    <Flame className="h-3.5 w-3.5" />
                                    Activate BCP / Declare Crisis
                                </Button>
                            </DialogTrigger>
                            <DialogContent className="sm:max-w-[540px] bg-white">
                                <DialogHeader>
                                    <DialogTitle>Activate Business Continuity Plan</DialogTitle>
                                    <DialogDescription>
                                        Link a BCP Recovery Plan to an active Incident (or declare a new Crisis Incident) and start statutory NIS2 / DORA reporting clocks.
                                    </DialogDescription>
                                </DialogHeader>
                                <div className="space-y-4 py-2">
                                    <div className="space-y-1.5">
                                        <Label className="text-xs font-semibold">BCP Recovery Plan *</Label>
                                        <select
                                            value={selectedPlanId}
                                            onChange={(e) => setSelectedPlanId(e.target.value)}
                                            className="block h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
                                        >
                                            <option value="">Select BCP plan to activate...</option>
                                            {eco.plans.map((p: any) => (
                                                <option key={p.id} value={String(p.id)}>
                                                    {p.title} (v{p.version || "1.0"} · {p.status})
                                                </option>
                                            ))}
                                        </select>
                                    </div>

                                    <div className="space-y-1.5">
                                        <Label className="text-xs font-semibold">Target Incident</Label>
                                        <select
                                            value={selectedIncidentId}
                                            onChange={(e) => setSelectedIncidentId(e.target.value)}
                                            className="block h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
                                        >
                                            <option value="">Declare New Crisis Incident</option>
                                            {eco.activeIncidents.map((inc: any) => (
                                                <option key={inc.id} value={String(inc.id)}>
                                                    #{inc.id} {inc.title} ({inc.severity.toUpperCase()})
                                                </option>
                                            ))}
                                        </select>
                                    </div>

                                    {!selectedIncidentId && (
                                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                            <div className="sm:col-span-2 space-y-1.5">
                                                <Label className="text-xs font-semibold">Crisis Incident Title</Label>
                                                <Input
                                                    value={newIncidentTitle}
                                                    onChange={(e) => setNewIncidentTitle(e.target.value)}
                                                    placeholder="e.g. Primary Cloud Region Outage"
                                                    className="h-9 text-sm"
                                                />
                                            </div>
                                            <div className="space-y-1.5">
                                                <Label className="text-xs font-semibold">Severity</Label>
                                                <select
                                                    value={crisisSeverity}
                                                    onChange={(e) => setCrisisSeverity(e.target.value as any)}
                                                    className="block h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-sm"
                                                >
                                                    <option value="critical">Critical</option>
                                                    <option value="high">High</option>
                                                    <option value="medium">Medium</option>
                                                    <option value="low">Low</option>
                                                </select>
                                            </div>
                                        </div>
                                    )}

                                    <div className="flex flex-wrap gap-4 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs">
                                        <label className="inline-flex items-center gap-2 cursor-pointer">
                                            <input type="checkbox" checked={triggerNis2} onChange={(e) => setTriggerNis2(e.target.checked)} />
                                            <span>Start NIS2 Art. 23 Clock (24h Early Warning / 72h Report)</span>
                                        </label>
                                        <label className="inline-flex items-center gap-2 cursor-pointer">
                                            <input type="checkbox" checked={triggerDora} onChange={(e) => setTriggerDora(e.target.checked)} />
                                            <span>Start DORA Major ICT Clock (4h Initial Notification)</span>
                                        </label>
                                    </div>

                                    <div className="space-y-1.5">
                                        <Label className="text-xs font-semibold">Activation Notes / Initial Impact</Label>
                                        <Textarea
                                            rows={3}
                                            value={crisisNotes}
                                            onChange={(e) => setCrisisNotes(e.target.value)}
                                            placeholder="Describe affected business processes, RTO clock, and initial containment steps..."
                                        />
                                    </div>
                                </div>
                                <DialogFooter>
                                    <Button variant="outline" onClick={() => setCrisisOpen(false)}>Cancel</Button>
                                    <Button
                                        disabled={!selectedPlanId || activateMutation.isPending}
                                        onClick={() =>
                                            activateMutation.mutate({
                                                clientId,
                                                planId: Number(selectedPlanId),
                                                incidentId: selectedIncidentId ? Number(selectedIncidentId) : undefined,
                                                newIncidentTitle: newIncidentTitle.trim() || undefined,
                                                severity: crisisSeverity,
                                                triggerNis2Clock: triggerNis2,
                                                triggerDoraClock: triggerDora,
                                                notes: crisisNotes.trim() || undefined,
                                            })
                                        }
                                        className="bg-rose-600 hover:bg-rose-700 text-white"
                                    >
                                        {activateMutation.isPending ? "Activating..." : "Confirm BCP Activation"}
                                    </Button>
                                </DialogFooter>
                            </DialogContent>
                        </Dialog>
                    </div>
                </CardHeader>

                <CardContent className="p-4 space-y-4">
                    {/* Cross-Module Telemetry Strip */}
                    <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
                        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                            <div className="text-[11px] font-semibold text-slate-500">Active Incidents</div>
                            <div className="text-xl font-bold text-slate-900 mt-0.5">{eco.activeIncidents.length}</div>
                            <div className="text-[11px] text-rose-700 font-medium">
                                {eco.continuityTriggeredIncidentsCount} triggered BCP
                            </div>
                        </div>
                        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                            <div className="text-[11px] font-semibold text-slate-500">Continuity Risks</div>
                            <div className="text-xl font-bold text-amber-700 mt-0.5">{eco.openContinuityRisksCount}</div>
                            <div className="text-[11px] text-slate-500">open in Risk Register</div>
                        </div>
                        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                            <div className="text-[11px] font-semibold text-slate-500">Vendor SPOFs</div>
                            <div className="text-xl font-bold text-indigo-700 mt-0.5">{eco.spofCount}</div>
                            <div className="text-[11px] text-slate-500">critical ICT dependencies</div>
                        </div>
                        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                            <div className="text-[11px] font-semibold text-slate-500">Overdue Plan Tests</div>
                            <div className="text-xl font-bold text-rose-700 mt-0.5">{eco.overduePlansCount}</div>
                            <div className="text-[11px] text-slate-500">&gt;12 mo or untested</div>
                        </div>
                        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                            <div className="text-[11px] font-semibold text-slate-500">BCP Audit Evidence</div>
                            <div className="text-xl font-bold text-emerald-700 mt-0.5">{eco.bcpEvidence.length}</div>
                            <div className="text-[11px] text-slate-500">published to Audit Hub</div>
                        </div>
                    </div>

                    <Tabs defaultValue="risks" className="w-full">
                        <TabsList className="flex-wrap h-auto">
                            <TabsTrigger value="risks">
                                Risks &amp; Scenarios Sync ({eco.scenarios.length} Scenarios · {eco.openContinuityRisksCount} Open Risks)
                            </TabsTrigger>
                            <TabsTrigger value="exercises">
                                Exercises → Evidence &amp; Findings ({eco.exercises.length})
                            </TabsTrigger>
                            <TabsTrigger value="vendors">
                                Vendor SPOFs &amp; DORA ({eco.vendorSpofs.length})
                            </TabsTrigger>
                            <TabsTrigger value="evidence">
                                Published BCP Evidence ({eco.bcpEvidence.length})
                            </TabsTrigger>
                        </TabsList>

                        {/* TAB 1: Risk Register & Disruptive Scenarios Sync */}
                        <TabsContent value="risks" className="mt-3 space-y-3">
                            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                                <div className="rounded-xl border border-slate-200 p-3.5 space-y-2.5">
                                    <div className="flex items-center justify-between">
                                        <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                                            <ShieldAlert className="h-4 w-4 text-amber-600" />
                                            Disruptive Scenarios → Risk Register
                                        </span>
                                        <Link href={`/clients/${clientId}/business-continuity/scenarios`} className="text-[11px] font-semibold text-[#1C4D8D] hover:underline">
                                            Manage Scenarios →
                                        </Link>
                                    </div>
                                    {eco.scenarios.length === 0 ? (
                                        <p className="text-xs text-slate-500 py-3">No disruptive scenarios defined yet.</p>
                                    ) : (
                                        <div className="space-y-2 max-h-56 overflow-y-auto">
                                            {eco.scenarios.map((s: any) => (
                                                <div key={s.id} className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50/50 px-3 py-2 text-xs">
                                                    <div className="min-w-0">
                                                        <div className="font-semibold text-slate-800 truncate">{s.title}</div>
                                                        <div className="text-[11px] text-slate-500">Likelihood: {s.likelihood || "Medium"}</div>
                                                    </div>
                                                    <Button
                                                        type="button"
                                                        size="sm"
                                                        variant="outline"
                                                        disabled={syncRiskMutation.isPending}
                                                        onClick={() => syncRiskMutation.mutate({ clientId, scenarioId: s.id })}
                                                        className="h-7 text-[11px] gap-1 shrink-0 bg-white"
                                                    >
                                                        <RefreshCw className="h-3 w-3" />
                                                        Sync to Risk Register
                                                    </Button>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </div>

                                <div className="rounded-xl border border-slate-200 p-3.5 space-y-2.5">
                                    <div className="flex items-center justify-between">
                                        <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                                            <AlertTriangle className="h-4 w-4 text-rose-600" />
                                            Live Continuity &amp; Availability Risks
                                        </span>
                                        <Link href={`/clients/${clientId}/risks`} className="text-[11px] font-semibold text-[#1C4D8D] hover:underline">
                                            Open Risk Register →
                                        </Link>
                                    </div>
                                    {eco.continuityRisks.length === 0 ? (
                                        <p className="text-xs text-slate-500 py-3">No continuity/availability risks in the Risk Register yet.</p>
                                    ) : (
                                        <div className="space-y-2 max-h-56 overflow-y-auto">
                                            {eco.continuityRisks.slice(0, 8).map((r: any) => (
                                                <div key={r.id} className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs">
                                                    <div className="min-w-0">
                                                        <div className="font-semibold text-slate-800 truncate">{r.title}</div>
                                                        <div className="text-[11px] text-slate-500">{r.category} · Score {r.inherentScore}</div>
                                                    </div>
                                                    <div className="flex items-center gap-1.5 shrink-0">
                                                        <Badge variant="outline" className="text-[10px]">{r.inherentRisk}</Badge>
                                                        <Badge variant={r.isOpen ? "secondary" : "default"} className="text-[10px]">{r.status}</Badge>
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            </div>
                        </TabsContent>

                        {/* TAB 2: Exercises -> Audit Evidence or Finding/Risk/Task */}
                        <TabsContent value="exercises" className="mt-3 space-y-2.5">
                            {eco.exercises.length === 0 ? (
                                <div className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-xs text-slate-500">
                                    No continuity exercises recorded yet. Schedule a tabletop or DR failover exercise in{" "}
                                    <Link href={`/clients/${clientId}/business-continuity/exercises`} className="font-semibold text-[#1C4D8D] hover:underline">
                                        BCP Exercises
                                    </Link>.
                                </div>
                            ) : (
                                <div className="space-y-2">
                                    {eco.exercises.slice(0, 10).map((ex: any) => (
                                        <div key={ex.id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs">
                                            <div className="min-w-0">
                                                <div className="flex flex-wrap items-center gap-2">
                                                    <span className="font-semibold text-slate-900">{ex.title}</span>
                                                    <Badge variant="outline" className="text-[10px] uppercase">{ex.type}</Badge>
                                                    <Badge variant="secondary" className="text-[10px]">{ex.status}</Badge>
                                                </div>
                                                {ex.outcome && <p className="text-[11px] text-slate-500 mt-0.5 truncate">{ex.outcome}</p>}
                                            </div>
                                            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                                                <Button
                                                    type="button"
                                                    size="sm"
                                                    variant="outline"
                                                    disabled={publishEvidenceMutation.isPending}
                                                    onClick={() => publishEvidenceMutation.mutate({ clientId, artifactKind: "exercise", artifactId: ex.id })}
                                                    className="h-7 text-[11px] gap-1 bg-emerald-50 border-emerald-200 text-emerald-800 hover:bg-emerald-100"
                                                >
                                                    <FileCheck2 className="h-3 w-3" />
                                                    Pass → Publish Evidence
                                                </Button>
                                                <Button
                                                    type="button"
                                                    size="sm"
                                                    variant="outline"
                                                    disabled={recordFailureMutation.isPending}
                                                    onClick={() => recordFailureMutation.mutate({ clientId, exerciseId: ex.id })}
                                                    className="h-7 text-[11px] gap-1 bg-amber-50 border-amber-200 text-amber-900 hover:bg-amber-100"
                                                >
                                                    <AlertTriangle className="h-3 w-3" />
                                                    Gap → Finding + Risk + Task
                                                </Button>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </TabsContent>

                        {/* TAB 3: Vendor SPOFs & DORA ICT Third-Party Dependencies */}
                        <TabsContent value="vendors" className="mt-3 space-y-3">
                            {eco.processes.length > 0 && eco.vendors.length > 0 && (
                                <div className="flex flex-wrap items-end gap-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                                    <div className="flex-1 min-w-[180px] space-y-1">
                                        <Label className="text-[11px] font-semibold">Business Process</Label>
                                        <select
                                            value={linkProcId}
                                            onChange={(e) => setLinkProcId(e.target.value)}
                                            className="block h-8 w-full rounded-md border border-slate-300 bg-white px-2 text-xs"
                                        >
                                            <option value="">Select process...</option>
                                            {eco.processes.map((p: any) => (
                                                <option key={p.id} value={String(p.id)}>{p.name} (RTO: {p.rto})</option>
                                            ))}
                                        </select>
                                    </div>
                                    <div className="flex-1 min-w-[180px] space-y-1">
                                        <Label className="text-[11px] font-semibold">Critical Vendor (TPRM)</Label>
                                        <select
                                            value={linkVendorId}
                                            onChange={(e) => setLinkVendorId(e.target.value)}
                                            className="block h-8 w-full rounded-md border border-slate-300 bg-white px-2 text-xs"
                                        >
                                            <option value="">Select vendor...</option>
                                            {eco.vendors.map((v: any) => (
                                                <option key={v.id} value={String(v.id)}>{v.name} ({v.criticality})</option>
                                            ))}
                                        </select>
                                    </div>
                                    <Button
                                        type="button"
                                        size="sm"
                                        disabled={!linkProcId || !linkVendorId || linkVendorMutation.isPending}
                                        onClick={() => linkVendorMutation.mutate({ clientId, processId: Number(linkProcId), vendorId: Number(linkVendorId) })}
                                        className="h-8 text-xs bg-[#1C4D8D] hover:bg-[#163d70] text-white gap-1"
                                    >
                                        <Link2 className="h-3.5 w-3.5" />
                                        Link Vendor Dependency
                                    </Button>
                                </div>
                            )}

                            {eco.vendorSpofs.length === 0 ? (
                                <p className="text-xs text-slate-500 py-3">No critical vendors or process vendor dependencies registered yet.</p>
                            ) : (
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                                    {eco.vendorSpofs.map((v: any, idx: number) => (
                                        <div key={`${v.vendorName}-${idx}`} className="rounded-xl border border-slate-200 bg-white p-3 text-xs space-y-1.5">
                                            <div className="flex items-center justify-between gap-2">
                                                <span className="font-semibold text-slate-900 flex items-center gap-1.5">
                                                    <Building2 className="h-3.5 w-3.5 text-indigo-600" />
                                                    {v.vendorName}
                                                </span>
                                                <div className="flex items-center gap-1">
                                                    <Badge variant="outline" className="text-[10px]">{v.criticality}</Badge>
                                                    {v.isSpof && (
                                                        <Badge className="bg-rose-100 text-rose-800 border border-rose-200 text-[10px]">
                                                            SPOF Concentration
                                                        </Badge>
                                                    )}
                                                </div>
                                            </div>
                                            <p className="text-[11px] text-slate-600">
                                                {v.processes.length > 0
                                                    ? `Supports ${v.processes.length} process(es): ${v.processes.map((p: any) => `${p.name} (RTO ${p.rto})`).join(", ")}`
                                                    : "Critical TPRM vendor not yet mapped to a specific BIA process — link above to track RTO alignment."}
                                            </p>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </TabsContent>

                        {/* TAB 4: Publish Approved BCP Plans & View Evidence */}
                        <TabsContent value="evidence" className="mt-3 space-y-3">
                            {eco.plans.length > 0 && (
                                <div className="space-y-2">
                                    <div className="text-xs font-bold text-slate-700">Publish BCP Plans to Audit Evidence Repository</div>
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                                        {eco.plans.slice(0, 6).map((p: any) => (
                                            <div key={p.id} className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs">
                                                <div className="min-w-0">
                                                    <div className="font-semibold text-slate-800 truncate">{p.title}</div>
                                                    <div className="text-[11px] text-slate-500">v{p.version || "1.0"} · {p.status}</div>
                                                </div>
                                                <Button
                                                    type="button"
                                                    size="sm"
                                                    variant="outline"
                                                    disabled={publishEvidenceMutation.isPending}
                                                    onClick={() => publishEvidenceMutation.mutate({ clientId, artifactKind: "plan", artifactId: p.id })}
                                                    className="h-7 text-[11px] gap-1 shrink-0 bg-white"
                                                >
                                                    <Sparkles className="h-3 w-3 text-indigo-600" />
                                                    Publish BCP-PLAN-{p.id}
                                                </Button>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}

                            {eco.bcpEvidence.length > 0 && (
                                <div className="space-y-1.5">
                                    <div className="flex items-center justify-between text-xs">
                                        <span className="font-bold text-slate-700">Published ISO 22301 / BCP Evidence Artifacts</span>
                                        <Link href={`/clients/${clientId}/audit-hub`} className="font-semibold text-[#1C4D8D] hover:underline">
                                            Open Audit Preparation Hub →
                                        </Link>
                                    </div>
                                    {eco.bcpEvidence.map((ev: any) => (
                                        <div key={ev.id} className="flex items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50/40 px-3 py-2 text-xs">
                                            <div className="flex items-center gap-2 min-w-0">
                                                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                                                <Badge variant="outline" className="font-mono text-[10px] bg-white">{ev.evidenceId}</Badge>
                                                <span className="font-medium text-slate-800 truncate">{ev.title}</span>
                                            </div>
                                            <Badge className="bg-emerald-100 text-emerald-800 border border-emerald-200 text-[10px] shrink-0">
                                                {ev.status}
                                            </Badge>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </TabsContent>
                    </Tabs>
                </CardContent>
            </Card>
        </div>
    );
}
