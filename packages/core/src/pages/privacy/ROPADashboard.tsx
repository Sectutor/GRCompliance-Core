import React, { useState } from 'react';
import { useTranslation } from "@/hooks/useTranslation";
import { useClientContext } from "@/contexts/ClientContext";
import { Button } from "@complianceos/ui/ui/button";
import {
    Plus, Database, ArrowRight, Loader2, ChevronDown, ChevronUp,
    Building2, Clock, Shield, GitBranch, FileText, AlertTriangle, Edit2, Trash2
} from "lucide-react";
import { trpc } from '@/lib/trpc';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@complianceos/ui/ui/table";
import { EnhancedDialog } from "@complianceos/ui/ui/enhanced-dialog";
import { Input } from "@complianceos/ui/ui/input";
import { Label } from "@complianceos/ui/ui/label";
import { Badge } from "@complianceos/ui/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@complianceos/ui/ui/select";
import { Textarea } from "@complianceos/ui/ui/textarea";
import { Separator } from "@complianceos/ui/ui/separator";
import { toast } from "sonner";
import { useLocation } from "wouter";
import { PrivacyEcosystemBanner } from "@/components/privacy/PrivacyEcosystemBanner";
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from "@complianceos/ui/ui/alert-dialog";

import { ui } from "@/i18n/ui";
const CRITICALITY_TIERS = [
    { value: "tier1", get label() { return ui("tier1Critical4HrsImpact"); } },
    { value: "tier2", get label() { return ui("tier2Important24HrsImpact"); } },
    { value: "tier3", get label() { return ui("tier3Normal7DaysImpact"); } },
    { value: "tier4", get label() { return ui("tier4Low7DaysImpact"); } },
];

const DEPARTMENTS = [
    ui("legalCompliance2"), ui("policy:categories.finance"), ui("policy:categories.hr"), ui("itSecurity"),
    ui("navigation:marketing"), ui("sales"), ui("policy:categories.operations"), ui("customerSupport"),
    ui("researchDevelopment"), ui("compliance:categories.management"), ui("procurement"), ui("evidence:type.other")
];

const TIME_OPTIONS = [
    ui("n15Minutes"), ui("n30Minutes"), ui("n1Hour"), ui("n2Hours"), ui("n4Hours"),
    ui("n8Hours"), ui("n12Hours"), ui("n24Hours2"), ui("n48Hours"), ui("n72Hours2"),
    ui("n1Week2"), ui("n2Weeks"), ui("n1Month3")
];

const CRITICALITY_COLOR: Record<string, string> = {
    tier1: "bg-red-100 text-red-700 border-red-200 dark:bg-red-500/15 dark:text-red-400 dark:border-red-500/30",
    tier2: "bg-orange-100 text-orange-700 border-orange-200 dark:bg-orange-500/15 dark:text-orange-400 dark:border-orange-500/30",
    tier3: "bg-yellow-100 text-yellow-700 border-yellow-200 dark:bg-yellow-500/15 dark:text-yellow-400 dark:border-yellow-500/30",
    tier4: "bg-green-100 text-green-700 border-green-200 dark:bg-green-500/15 dark:text-green-400 dark:border-green-500/30",
};

const CRITICALITY_LABEL: Record<string, string> = {
    get tier1() { return ui("t1Critical"); },
    get tier2() { return ui("t2Important"); },
    get tier3() { return ui("t3Normal"); },
    get tier4() { return ui("t4Low"); },
};

interface ProcessFormState {
    name: string;
    description: string;
    department: string;
    criticalityTier: string;
    rto: string;
    rpo: string;
    mtpd: string;
    parentId: string;
}

interface Process {
    id: number;
    name: string;
    description?: string;
    department?: string;
    criticalityTier?: string;
    rto?: string;
    rpo?: string;
    mtpd?: string;
    parentId?: number;
}

const DEFAULT_FORM: ProcessFormState = {
    name: "",
    description: "",
    department: "",
    criticalityTier: "",
    rto: "",
    rpo: "",
    mtpd: "",
    parentId: "",
};

export default function ROPADashboard() {
    const { t } = useTranslation('dashboard');
    const { selectedClientId } = useClientContext();
    const clientId = selectedClientId || 0;
    const [location, setLocation] = useLocation();
    const [createOpen, setCreateOpen] = useState(false);
    const [editOpen, setEditOpen] = useState(false);
    const [editingProcess, setEditingProcess] = useState<Process | null>(null);
    const [processToDelete, setProcessToDelete] = useState<Process | null>(null);
    const [showAdvanced, setShowAdvanced] = useState(false);
    const [form, setForm] = useState<ProcessFormState>(DEFAULT_FORM);

    // Data Flow Dialog State
    const [flowsOpen, setFlowsOpen] = useState(false);
    const [flowsProcess, setFlowsProcess] = useState<Process | null>(null);
    const [flowAssetId, setFlowAssetId] = useState<string>("");
    const [flowDataElements, setFlowDataElements] = useState("");
    const [flowInteractionType, setFlowInteractionType] = useState("");
    const [flowLegalBasis, setFlowLegalBasis] = useState("");
    const [flowPurpose, setFlowPurpose] = useState("");
    const [flowDataSubjectType, setFlowDataSubjectType] = useState("");
    const [flowRecipients, setFlowRecipients] = useState("");
    const [flowIsCrossBorder, setFlowIsCrossBorder] = useState(false);
    const [flowTransferMechanism, setFlowTransferMechanism] = useState("");
    const [flowRetentionPeriod, setFlowRetentionPeriod] = useState("");

    const utils = trpc.useUtils();
    const { data: processes, isLoading } = trpc.businessContinuity.processes.list.useQuery(
        { clientId },
        { enabled: !!clientId }
    );

    const createProcessMutation = trpc.businessContinuity.processes.create.useMutation({
        onSuccess: (data) => {
            toast.success(ui("businessProcessCreatedSuccessfully", { name: data.name }));
            setCreateOpen(false);
            setForm(DEFAULT_FORM);
            setShowAdvanced(false);
            utils.businessContinuity.processes.list.invalidate();
        },
        onError: (err) => toast.error(ui("error", { message: err.message }))
    });

    const updateProcessMutation = trpc.businessContinuity.processes.update.useMutation({
        onSuccess: () => {
            toast.success(ui("businessProcessUpdatedSuccessfully"));
            setEditOpen(false);
            setEditingProcess(null);
            setForm(DEFAULT_FORM);
            setShowAdvanced(false);
            utils.businessContinuity.processes.list.invalidate();
        },
        onError: (err) => toast.error(ui("error", { message: err.message }))
    });

    const deleteProcessMutation = trpc.businessContinuity.processes.delete.useMutation({
        onSuccess: () => {
            toast.success(ui("businessProcessDeletedSuccessfully"));
            setProcessToDelete(null);
            utils.businessContinuity.processes.list.invalidate();
        },
        onError: (err) => toast.error(ui("error", { message: err.message }))
    });

    // Data Flow queries and mutations
    const { data: processFlows } = trpc.privacy.getProcessDataFlows.useQuery(
        { processId: flowsProcess?.id || 0 },
        { enabled: !!flowsProcess?.id }
    );

    const { data: allAssets } = trpc.privacy.getInventory.useQuery(
        { clientId },
        { enabled: !!clientId }
    );

    const addFlowMutation = trpc.privacy.addProcessDataFlow.useMutation({
        onSuccess: () => {
            toast.success(ui("dataFlowAddedSuccessfully"));
            resetFlowForm();
            utils.privacy.getProcessDataFlows.invalidate({ processId: flowsProcess?.id });
        },
        onError: (err) => toast.error(ui("error", { message: err.message }))
    });

    const deleteFlowMutation = trpc.privacy.deleteProcessDataFlow.useMutation({
        onSuccess: () => {
            toast.success(ui("dataFlowRemoved"));
            utils.privacy.getProcessDataFlows.invalidate({ processId: flowsProcess?.id });
        },
        onError: (err) => toast.error(ui("error", { message: err.message }))
    });

    const resetFlowForm = () => {
        setFlowAssetId("");
        setFlowDataElements("");
        setFlowInteractionType("");
        setFlowLegalBasis("");
        setFlowPurpose("");
        setFlowDataSubjectType("");
        setFlowRecipients("");
        setFlowIsCrossBorder(false);
        setFlowTransferMechanism("");
        setFlowRetentionPeriod("");
    };

    const setField = (key: keyof ProcessFormState, value: string) =>
        setForm(prev => ({ ...prev, [key]: value }));

    const handleOpenEdit = (process: Process) => {
        setEditingProcess(process);
        const hasRecoveryData = !!(process.rto || process.rpo || process.mtpd);
        setShowAdvanced(hasRecoveryData);
        setForm({
            name: process.name || "",
            description: process.description || "",
            department: process.department || "",
            criticalityTier: process.criticalityTier || "",
            rto: process.rto || "",
            rpo: process.rpo || "",
            mtpd: process.mtpd || "",
            parentId: process.parentId !== undefined && process.parentId !== null ? String(process.parentId) : "",
        });
        setEditOpen(true);
    };

    const handleOpenFlows = (process: Process) => {
        setFlowsProcess(process);
        setFlowsOpen(true);
        resetFlowForm();
    };

    const handleAddFlow = () => {
        if (!flowAssetId) return toast.error(ui("pleaseSelectADataAsset"));
        addFlowMutation.mutate({
            clientId,
            processId: flowsProcess?.id || 0,
            assetId: Number(flowAssetId),
            dataElements: flowDataElements || undefined,
            interactionType: flowInteractionType || undefined,
            legalBasis: flowLegalBasis || undefined,
            purpose: flowPurpose || undefined,
            dataSubjectType: flowDataSubjectType || undefined,
            recipients: flowRecipients || undefined,
            isCrossBorder: flowIsCrossBorder || undefined,
            transferMechanism: flowTransferMechanism || undefined,
            retentionPeriod: flowRetentionPeriod || undefined
        });
    };

    const handleCreate = () => {
        if (!form.name.trim()) return toast.error(ui("processNameIsRequired"));
        createProcessMutation.mutate({
            clientId,
            name: form.name.trim(),
            description: form.description || undefined,
            department: form.department || undefined,
            criticalityTier: form.criticalityTier || undefined,
            rto: form.rto || undefined,
            rpo: form.rpo || undefined,
            mtpd: form.mtpd || undefined,
            parentId: (form.parentId && form.parentId !== 'none') ? Number(form.parentId) : undefined,
        });
    };

    const handleUpdate = () => {
        if (!form.name.trim() || !editingProcess) return toast.error(ui("processNameIsRequired"));
        updateProcessMutation.mutate({
            id: editingProcess.id,
            clientId,
            name: form.name.trim(),
            description: form.description || undefined,
            department: form.department || undefined,
            criticalityTier: form.criticalityTier || undefined,
            rto: form.rto || undefined,
            rpo: form.rpo || undefined,
            mtpd: form.mtpd || undefined,
            parentId: (form.parentId && form.parentId !== 'none') ? Number(form.parentId) : undefined,
        });
    };

    return (
        <div className="space-y-8">
            {/* Header */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="space-y-1">
                    <h1 className="text-3xl font-bold tracking-tight text-foreground">
                        {t("privacyChrome.ropaTitle")}
                    </h1>
                    <p className="text-muted-foreground text-lg">
                        {ui("maintainAComprehensiveInventoryOfYourBusinessProcesses")}
                    </p>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                    <Button
                        variant="outline"
                        onClick={() => {
                            if (!processes || processes.length === 0) {
                                toast.error(ui("noProcessingActivitiesToExport"));
                                return;
                            }
                            const csvContent = "ID,Activity Name,Department,Criticality,RTO,RPO,Description\n" +
                                processes.map(p => `"${p.id}","${p.name}","${p.department || 'General'}","${p.criticalityTier || 'N/A'}","${p.rto || 'N/A'}","${p.rpo || 'N/A'}","${(p.description || '').replace(/"/g, '""')}"`).join("\n");
                            const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
                            const url = URL.createObjectURL(blob);
                            const link = document.createElement("a");
                            link.setAttribute("href", url);
                            link.setAttribute("download", `ROPA_Article_30_Client_${clientId}.csv`);
                            document.body.appendChild(link);
                            link.click();
                            document.body.removeChild(link);
                            toast.success(ui("article30RopaCsvExportedSuccessfully"));
                        }}
                        className="border-border/70 text-foreground hover:bg-muted font-medium h-10 px-4 rounded-xl shadow-xs transition-all"
                    >
                        <FileText className="mr-2 h-4 w-4 text-primary" />
                        {ui("exportArticle30Csv")}
                    </Button>
                    <Button
                        variant="outline"
                        onClick={() => setLocation(`/clients/${clientId}/evaluations/subprocessors`)}
                        className="border-border/70 text-foreground hover:bg-muted font-medium h-10 px-4 rounded-xl shadow-xs transition-all"
                    >
                        <Shield className="mr-2 h-4 w-4 text-primary" />
                        {ui("verifySubprocessorsArt28")}
                    </Button>
                    <Button
                        onClick={() => setCreateOpen(true)}
                        className="bg-primary hover:bg-primary/90 text-primary-foreground font-semibold h-10 px-5 rounded-xl shadow-sm transition-all active:scale-98"
                    >
                        <Plus className="mr-2 h-4 w-4" /> {ui("addBusinessProcess")}
                    </Button>
                </div>
            </div>

            {/* Cross-Module Privacy & GDPR Governance Banner */}
            {clientId > 0 && <PrivacyEcosystemBanner clientId={clientId} />}

            {/* Process Table */}
            {isLoading ? (
                <div className="flex flex-col items-center justify-center p-24 space-y-4">
                    <Loader2 className="h-10 w-10 animate-spin text-primary" />
                    <p className="text-muted-foreground font-medium animate-pulse">{ui("loadingRopaRegistry")}</p>
                </div>
            ) : (
                <div className="rounded-2xl border border-border/70 shadow-sm overflow-hidden bg-card">
                    <div className="px-6 py-4.5 border-b border-border/60 bg-muted/20 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                        <div>
                            <div className="flex items-center gap-2.5">
                                <h3 className="text-base font-semibold text-foreground">{ui("processingActivities")}</h3>
                                <Badge variant="outline" className="text-xs font-semibold px-2 py-0.5 rounded-md border-border/70 bg-background text-muted-foreground">
                                    {processes?.length ?? 0} {processes?.length === 1 ? 'activity' : 'activities'}
                                </Badge>
                            </div>
                            <p className="text-muted-foreground text-xs mt-0.5">{ui("manageAndAuditYourRopaRegistryPursuantTo")}</p>
                        </div>
                    </div>
                    <Table>
                        <TableHeader>
                            <TableRow className="border-b border-border/60 bg-muted/30 hover:bg-muted/30">
                                <TableHead className="font-semibold text-xs text-muted-foreground uppercase tracking-wider h-11">{ui("processName")}</TableHead>
                                <TableHead className="font-semibold text-xs text-muted-foreground uppercase tracking-wider h-11">{ui("employees:department")}</TableHead>
                                <TableHead className="font-semibold text-xs text-muted-foreground uppercase tracking-wider h-11">{ui("vendors:supplierQuestionnaire.criticality")}</TableHead>
                                <TableHead className="font-semibold text-xs text-muted-foreground uppercase tracking-wider h-11">RTO</TableHead>
                                <TableHead className="font-semibold text-xs text-muted-foreground uppercase tracking-wider h-11">RPO</TableHead>
                                <TableHead className="text-right font-semibold text-xs text-muted-foreground uppercase tracking-wider h-11 px-6">{ui("common:common.actions")}</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {processes && processes.length > 0 ? (
                                processes.map((proc: Process, idx: number) => (
                                    <TableRow
                                        key={proc.id}
                                        className="border-b border-border/40 transition-colors hover:bg-muted/40"
                                    >
                                        <TableCell className="py-3.5">
                                            <div className="flex items-center gap-3">
                                                <div className="h-9 w-9 rounded-lg bg-primary/10 border border-primary/20 flex items-center justify-center text-primary font-semibold text-xs shrink-0">
                                                    {proc.name.charAt(0).toUpperCase()}
                                                </div>
                                                <div>
                                                    <p className="font-medium text-sm text-foreground">{proc.name}</p>
                                                    {proc.description && (
                                                        <p className="text-xs text-muted-foreground truncate max-w-[240px]" title={proc.description}>
                                                            {proc.description}
                                                        </p>
                                                    )}
                                                </div>
                                            </div>
                                        </TableCell>
                                        <TableCell className="py-3.5">
                                            <Badge variant="outline" className="bg-muted/60 text-muted-foreground border-border/60 font-medium text-[11px] px-2 py-0.5 rounded-md">
                                                {proc.department || 'General'}
                                            </Badge>
                                        </TableCell>
                                        <TableCell className="py-3.5">
                                            {proc.criticalityTier ? (
                                                <Badge className={`text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-md border ${CRITICALITY_COLOR[proc.criticalityTier] || 'bg-muted text-muted-foreground'}`}>
                                                    {CRITICALITY_LABEL[proc.criticalityTier] || proc.criticalityTier}
                                                </Badge>
                                            ) : (
                                                <span className="text-muted-foreground/60 text-xs italic">—</span>
                                            )}
                                        </TableCell>
                                        <TableCell className="py-3.5 text-muted-foreground text-xs font-mono">
                                            {proc.rto || <span className="text-muted-foreground/60 font-sans italic">—</span>}
                                        </TableCell>
                                        <TableCell className="py-3.5 text-muted-foreground text-xs font-mono">
                                            {proc.rpo || <span className="text-muted-foreground/60 font-sans italic">—</span>}
                                        </TableCell>
                                        <TableCell className="text-right py-3.5 px-6">
                                            <div className="flex items-center justify-end gap-1">
                                                <Button
                                                    variant="ghost"
                                                    size="sm"
                                                    className="h-8 px-2.5 text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted/70 rounded-lg"
                                                    title={ui("launchDpiaForThisActivity")}
                                                    onClick={() => setLocation(`/clients/${clientId}/privacy/dpia/new?activityId=${proc.id}&activityName=${encodeURIComponent(proc.name)}`)}
                                                >
                                                    {ui("dpia2")}
                                                </Button>
                                                <Button
                                                    variant="ghost"
                                                    size="sm"
                                                    className="h-8 w-8 p-0 text-muted-foreground hover:text-foreground hover:bg-muted/70 rounded-lg"
                                                    onClick={() => handleOpenEdit(proc)}
                                                >
                                                    <Edit2 className="h-3.5 w-3.5" />
                                                </Button>
                                                <Button
                                                    variant="ghost"
                                                    size="sm"
                                                    className="h-8 w-8 p-0 text-muted-foreground hover:text-destructive hover:bg-destructive/10 rounded-lg"
                                                    onClick={() => setProcessToDelete(proc)}
                                                >
                                                    <Trash2 className="h-3.5 w-3.5" />
                                                </Button>
                                                <Button
                                                    variant="ghost"
                                                    size="sm"
                                                    className="text-primary hover:text-primary hover:bg-primary/10 font-medium text-xs rounded-lg transition-colors ml-1"
                                                    onClick={() => handleOpenFlows(proc)}
                                                >
                                                    {ui("configureFlows")} <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
                                                </Button>
                                            </div>
                                        </TableCell>
                                    </TableRow>
                                ))
                            ) : (
                                <TableRow>
                                    <TableCell colSpan={6} className="h-72 text-center text-muted-foreground">
                                        <div className="flex flex-col items-center justify-center space-y-4">
                                            <div className="p-6 bg-muted rounded-2xl">
                                                <Database className="h-12 w-12 text-muted-foreground/70" />
                                            </div>
                                            <div className="space-y-1">
                                                <p className="font-bold text-foreground text-lg">{ui("noProcessesFound3")}</p>
                                                <p className="max-w-xs mx-auto">
                                                    {ui("startByDefiningYourBusinessProcessesToBegin")}
                                                </p>
                                            </div>
                                            <Button
                                                variant="outline"
                                                onClick={() => setCreateOpen(true)}
                                                className="border-border hover:bg-muted font-bold rounded-xl"
                                            >
                                                {ui("initializeRopaRegistry")}
                                            </Button>
                                        </div>
                                    </TableCell>
                                </TableRow>
                            )}
                        </TableBody>
                    </Table>
                </div>
            )}

            {/* Add Business Process Dialog */}
            <EnhancedDialog
                open={createOpen}
                onOpenChange={(open) => {
                    setCreateOpen(open);
                    if (!open) {
                        setForm(DEFAULT_FORM);
                        setShowAdvanced(false);
                    }
                }}
                title={ui("addBusinessProcess")}
                description={ui("defineANewProcessingActivityToMapData")}
                footer={
                    <div className="flex justify-end gap-3 w-full">
                        <Button
                            variant="outline"
                            onClick={() => setCreateOpen(false)}
                            className="rounded-xl border-border font-semibold"
                        >
                            {ui("common:common.cancel")}
                        </Button>
                        <Button
                            onClick={handleCreate}
                            disabled={createProcessMutation.isPending}
                            className="bg-brand-bright hover:bg-brand text-white font-bold h-11 px-6 rounded-xl"
                        >
                            {createProcessMutation.isPending ? (
                                <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> {ui("compliance:chrome.creating")}</>
                            ) : (
                                <><Plus className="mr-2 h-4 w-4" /> {ui("createProcess")}</>
                            )}
                        </Button>
                    </div>
                }
            >
                <div className="grid gap-5 py-2">
                    {/* --- Core Info --- */}
                    <div className="grid gap-2">
                        <Label className="text-foreground font-semibold flex items-center gap-1.5">
                            <FileText className="h-3.5 w-3.5 text-muted-foreground" />
                            {ui("processName")} <span className="text-red-500">*</span>
                        </Label>
                        <Input
                            value={form.name}
                            onChange={e => setField("name", e.target.value)}
                            placeholder={ui("eGEmployeeOnboardingMarketingAnalytics")}
                            className="h-11 rounded-xl border-border focus:border-brand-bright focus:ring-brand-bright/20"
                        />
                    </div>

                    <div className="grid gap-2">
                        <Label className="text-foreground font-semibold flex items-center gap-1.5">
                            <Building2 className="h-3.5 w-3.5 text-muted-foreground" />
                            {ui("employees:department")}
                        </Label>
                        <Select value={form.department} onValueChange={(v) => setField("department", v)}>
                            <SelectTrigger className="h-11 rounded-xl border-border focus:border-brand-bright">
                                <SelectValue placeholder={ui("selectDepartment")} />
                            </SelectTrigger>
                            <SelectContent>
                                {DEPARTMENTS.map(d => (
                                    <SelectItem key={d} value={d}>{d}</SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>

                    <div className="grid gap-2">
                        <Label className="text-foreground font-semibold flex items-center gap-1.5">
                            <Shield className="h-3.5 w-3.5 text-muted-foreground" />
                            {ui("criticalityTier")}
                        </Label>
                        <Select value={form.criticalityTier} onValueChange={(v) => setField("criticalityTier", v)}>
                            <SelectTrigger className="h-11 rounded-xl border-border focus:border-brand-bright">
                                <SelectValue placeholder={ui("selectCriticality")} />
                            </SelectTrigger>
                            <SelectContent>
                                {CRITICALITY_TIERS.map(t => (
                                    <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>

                    <div className="grid gap-2">
                        <Label className="text-foreground font-semibold flex items-center gap-1.5">
                            <FileText className="h-3.5 w-3.5 text-muted-foreground" />
                            {ui("descriptionPurpose")}
                        </Label>
                        <Textarea
                            value={form.description}
                            onChange={e => setField("description", e.target.value)}
                            placeholder={ui("describeThisProcessingActivityItsPurposeAndLegal")}
                            className="rounded-xl border-border focus:border-brand-bright focus:ring-brand-bright/20 resize-none min-h-[80px]"
                        />
                    </div>

                    {/* --- Advanced Toggle --- */}
                    <button
                        type="button"
                        onClick={() => setShowAdvanced(prev => !prev)}
                        className="flex items-center gap-2 text-sm font-semibold text-muted-foreground hover:text-brand-bright transition-colors w-fit"
                    >
                        {showAdvanced ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                        {showAdvanced ? ui("hide") : ui("show")} {ui("recoveryObjectivesAmpAdvancedSettings")}
                    </button>

                    {showAdvanced && (
                        <div className="grid gap-5 p-4 bg-muted/70 rounded-xl border border-border">
                            <p className="text-xs font-bold text-muted-foreground uppercase tracking-widest">{ui("recoveryObjectivesBia")}</p>

                            {/* RTO / RPO / MTPD */}
                            <div className="grid grid-cols-3 gap-3">
                                <div className="grid gap-2">
                                    <Label className="text-foreground font-semibold text-sm flex items-center gap-1">
                                        <Clock className="h-3.5 w-3.5 text-muted-foreground" />
                                        RTO
                                    </Label>
                                    <Select value={form.rto} onValueChange={(v) => setField("rto", v)}>
                                        <SelectTrigger className="h-10 rounded-lg border-border text-sm">
                                            <SelectValue placeholder={ui("recoverBy")} />
                                        </SelectTrigger>
                                        <SelectContent>
                                            {TIME_OPTIONS.map(t => (
                                                <SelectItem key={t} value={t}>{t}</SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                    <p className="text-xs text-muted-foreground">{ui("recoveryTimeObjective")}</p>
                                </div>

                                <div className="grid gap-2">
                                    <Label className="text-foreground font-semibold text-sm flex items-center gap-1">
                                        <Clock className="h-3.5 w-3.5 text-muted-foreground" />
                                        RPO
                                    </Label>
                                    <Select value={form.rpo} onValueChange={(v) => setField("rpo", v)}>
                                        <SelectTrigger className="h-10 rounded-lg border-border text-sm">
                                            <SelectValue placeholder={ui("dataBackTo")} />
                                        </SelectTrigger>
                                        <SelectContent>
                                            {TIME_OPTIONS.map(t => (
                                                <SelectItem key={t} value={t}>{t}</SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                    <p className="text-xs text-muted-foreground">{ui("recoveryPointObjective")}</p>
                                </div>

                                <div className="grid gap-2">
                                    <Label className="text-foreground font-semibold text-sm flex items-center gap-1">
                                        <AlertTriangle className="h-3.5 w-3.5 text-muted-foreground" />
                                        MTPD
                                    </Label>
                                    <Select value={form.mtpd} onValueChange={(v) => setField("mtpd", v)}>
                                        <SelectTrigger className="h-10 rounded-lg border-border text-sm">
                                            <SelectValue placeholder={ui("maxDowntime")} />
                                        </SelectTrigger>
                                        <SelectContent>
                                            {TIME_OPTIONS.map(t => (
                                                <SelectItem key={t} value={t}>{t}</SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                    <p className="text-xs text-muted-foreground">{ui("maxTolerablePeriodOfDisruption")}</p>
                                </div>
                            </div>

                            <Separator />

                            <p className="text-xs font-bold text-muted-foreground uppercase tracking-widest">{ui("organisation")}</p>



                            {processes && processes.length > 0 && (
                                <div className="grid gap-2">
                                    <Label className="text-foreground font-semibold text-sm flex items-center gap-1.5">
                                        <GitBranch className="h-3.5 w-3.5 text-muted-foreground" />
                                        {ui("parentProcessForSubProcesses")}
                                    </Label>
                                    <Select value={form.parentId} onValueChange={(v) => setField("parentId", v)}>
                                        <SelectTrigger className="h-10 rounded-lg border-border text-sm">
                                            <SelectValue placeholder={ui("noneTopLevel")} />
                                        </SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="none">{ui("noneTopLevel")}</SelectItem>
                                            {processes.map((p: Process) => (
                                                <SelectItem key={p.id} value={String(p.id)}>
                                                    {p.name}
                                                </SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                </div>
                            )}
                        </div>
                    )}
                </div>
            </EnhancedDialog>

            {/* Edit Business Process Dialog */}
            <EnhancedDialog
                open={editOpen}
                onOpenChange={(open) => {
                    setEditOpen(open);
                    if (!open) {
                        setEditingProcess(null);
                        setForm(DEFAULT_FORM);
                        setShowAdvanced(false);
                    }
                }}
                title={ui("editBusinessProcess")}
                description={ui("updateTheProcessingActivityDetailsForGdprArticle")}
                footer={
                    <div className="flex justify-end gap-3 w-full">
                        <Button
                            variant="outline"
                            onClick={() => setEditOpen(false)}
                            className="rounded-xl border-border font-semibold"
                        >
                            {ui("common:common.cancel")}
                        </Button>
                        <Button
                            onClick={handleUpdate}
                            disabled={updateProcessMutation.isPending}
                            className="bg-brand-bright hover:bg-brand text-white font-bold h-11 px-6 rounded-xl"
                        >
                            {updateProcessMutation.isPending ? (
                                <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> {ui("saving")}</>
                            ) : (
                                <><FileText className="mr-2 h-4 w-4" /> {ui("settings:save")}</>
                            )}
                        </Button>
                    </div>
                }
            >
                <div className="grid gap-5 py-2">
                    {/* --- Core Info --- */}
                    <div className="grid gap-2">
                        <Label className="text-foreground font-semibold flex items-center gap-1.5">
                            <FileText className="h-3.5 w-3.5 text-muted-foreground" />
                            {ui("processName")} <span className="text-red-500">*</span>
                        </Label>
                        <Input
                            value={form.name}
                            onChange={e => setField("name", e.target.value)}
                            placeholder={ui("eGEmployeeOnboardingMarketingAnalytics")}
                            className="h-11 rounded-xl border-border focus:border-brand-bright focus:ring-brand-bright/20"
                        />
                    </div>

                    <div className="grid gap-2">
                        <Label className="text-foreground font-semibold flex items-center gap-1.5">
                            <Building2 className="h-3.5 w-3.5 text-muted-foreground" />
                            {ui("employees:department")}
                        </Label>
                        <Select value={form.department} onValueChange={(v) => setField("department", v)}>
                            <SelectTrigger className="h-11 rounded-xl border-border focus:border-brand-bright">
                                <SelectValue placeholder={ui("selectDepartment")} />
                            </SelectTrigger>
                            <SelectContent>
                                {DEPARTMENTS.map(d => (
                                    <SelectItem key={d} value={d}>{d}</SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>

                    <div className="grid gap-2">
                        <Label className="text-foreground font-semibold flex items-center gap-1.5">
                            <Shield className="h-3.5 w-3.5 text-muted-foreground" />
                            {ui("criticalityTier")}
                        </Label>
                        <Select value={form.criticalityTier} onValueChange={(v) => setField("criticalityTier", v)}>
                            <SelectTrigger className="h-11 rounded-xl border-border focus:border-brand-bright">
                                <SelectValue placeholder={ui("selectCriticality")} />
                            </SelectTrigger>
                            <SelectContent>
                                {CRITICALITY_TIERS.map(t => (
                                    <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>

                    <div className="grid gap-2">
                        <Label className="text-foreground font-semibold flex items-center gap-1.5">
                            <FileText className="h-3.5 w-3.5 text-muted-foreground" />
                            {ui("descriptionPurpose")}
                        </Label>
                        <Textarea
                            value={form.description}
                            onChange={e => setField("description", e.target.value)}
                            placeholder={ui("describeThisProcessingActivityItsPurposeAndLegal")}
                            className="rounded-xl border-border focus:border-brand-bright focus:ring-brand-bright/20 resize-none min-h-[80px]"
                        />
                    </div>

                    {/* --- Advanced Toggle --- */}
                    <button
                        type="button"
                        onClick={() => setShowAdvanced(prev => !prev)}
                        className="flex items-center gap-2 text-sm font-semibold text-muted-foreground hover:text-brand-bright transition-colors w-fit"
                    >
                        {showAdvanced ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                        {showAdvanced ? ui("hide") : ui("show")} {ui("recoveryObjectivesAmpAdvancedSettings")}
                    </button>

                    {showAdvanced && (
                        <div className="grid gap-5 p-4 bg-muted/70 rounded-xl border border-border">
                            <p className="text-xs font-bold text-muted-foreground uppercase tracking-widest">{ui("recoveryObjectivesBia")}</p>

                            {/* RTO / RPO / MTPD */}
                            <div className="grid grid-cols-3 gap-3">
                                <div className="grid gap-2">
                                    <Label className="text-foreground font-semibold text-sm flex items-center gap-1">
                                        <Clock className="h-3.5 w-3.5 text-muted-foreground" />
                                        RTO
                                    </Label>
                                    <Select value={form.rto} onValueChange={(v) => setField("rto", v)}>
                                        <SelectTrigger className="h-10 rounded-lg border-border text-sm">
                                            <SelectValue placeholder={ui("recoverBy")} />
                                        </SelectTrigger>
                                        <SelectContent>
                                            {TIME_OPTIONS.map(t => (
                                                <SelectItem key={t} value={t}>{t}</SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                    <p className="text-xs text-muted-foreground">{ui("recoveryTimeObjective")}</p>
                                </div>

                                <div className="grid gap-2">
                                    <Label className="text-foreground font-semibold text-sm flex items-center gap-1">
                                        <Clock className="h-3.5 w-3.5 text-muted-foreground" />
                                        RPO
                                    </Label>
                                    <Select value={form.rpo} onValueChange={(v) => setField("rpo", v)}>
                                        <SelectTrigger className="h-10 rounded-lg border-border text-sm">
                                            <SelectValue placeholder={ui("dataBackTo")} />
                                        </SelectTrigger>
                                        <SelectContent>
                                            {TIME_OPTIONS.map(t => (
                                                <SelectItem key={t} value={t}>{t}</SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                    <p className="text-xs text-muted-foreground">{ui("recoveryPointObjective")}</p>
                                </div>

                                <div className="grid gap-2">
                                    <Label className="text-foreground font-semibold text-sm flex items-center gap-1">
                                        <AlertTriangle className="h-3.5 w-3.5 text-muted-foreground" />
                                        MTPD
                                    </Label>
                                    <Select value={form.mtpd} onValueChange={(v) => setField("mtpd", v)}>
                                        <SelectTrigger className="h-10 rounded-lg border-border text-sm">
                                            <SelectValue placeholder={ui("maxDowntime")} />
                                        </SelectTrigger>
                                        <SelectContent>
                                            {TIME_OPTIONS.map(t => (
                                                <SelectItem key={t} value={t}>{t}</SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                    <p className="text-xs text-muted-foreground">{ui("maxTolerablePeriodOfDisruption")}</p>
                                </div>
                            </div>

                            <Separator />

                            <p className="text-xs font-bold text-muted-foreground uppercase tracking-widest">{ui("organisation")}</p>

                            {processes && processes.length > 0 && (
                                <div className="grid gap-2">
                                    <Label className="text-foreground font-semibold text-sm flex items-center gap-1.5">
                                        <GitBranch className="h-3.5 w-3.5 text-muted-foreground" />
                                        {ui("parentProcessForSubProcesses")}
                                    </Label>
                                    <Select value={form.parentId} onValueChange={(v) => setField("parentId", v)}>
                                        <SelectTrigger className="h-10 rounded-lg border-border text-sm">
                                            <SelectValue placeholder={ui("noneTopLevel")} />
                                        </SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="none">{ui("noneTopLevel")}</SelectItem>
                                            {processes
                                                .filter((p: Process) => p.id !== editingProcess?.id)
                                                .map((p: Process) => (
                                                    <SelectItem key={p.id} value={String(p.id)}>
                                                        {p.name}
                                                    </SelectItem>
                                                ))}
                                        </SelectContent>
                                    </Select>
                                </div>
                            )}
                        </div>
                    )}
                </div>
            </EnhancedDialog>

            {/* Delete Confirmation Dialog */}
            <AlertDialog open={!!processToDelete} onOpenChange={(open) => !open && setProcessToDelete(null)}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle className="flex items-center gap-2">
                            <AlertTriangle className="h-5 w-5 text-red-500" />
                            {ui("deleteBusinessProcess")}
                        </AlertDialogTitle>
                        <AlertDialogDescription>
                            {ui("areYouSureYouWantToDelete")} <b>{processToDelete?.name}</b>{ui("thisActionCannotBeUndoneThisProcessingActivity")}
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel className="rounded-xl">{ui("common:common.cancel")}</AlertDialogCancel>
                        <AlertDialogAction
                            onClick={() => processToDelete && deleteProcessMutation.mutate({ id: processToDelete.id, clientId })}
                            disabled={deleteProcessMutation.isPending}
                            className="bg-red-600 hover:bg-red-700 rounded-xl"
                        >
                            {deleteProcessMutation.isPending ? (
                                <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> {ui("deleting")}</>
                            ) : (
                                <><Trash2 className="mr-2 h-4 w-4" /> {ui("deleteProcess")}</>
                            )}
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>

            {/* Data Flows Management Dialog */}
            <EnhancedDialog
                open={flowsOpen}
                onOpenChange={(open) => {
                    setFlowsOpen(open);
                    if (!open) {
                        setFlowsProcess(null);
                        resetFlowForm();
                    }
                }}
                title={ui("dataFlows", { value1: flowsProcess?.name || '' })}
                description={ui("linkPersonalDataAssetsToThisProcessingActivity")}
                footer={
                    <div className="flex gap-3">
                        <Button
                            variant="outline"
                            onClick={() => setFlowsOpen(false)}
                            className="rounded-xl"
                        >
                            {ui("common:common.close")}
                        </Button>
                        <Button
                            onClick={handleAddFlow}
                            disabled={addFlowMutation.isPending || !flowAssetId}
                            className="bg-brand-bright hover:bg-brand rounded-xl"
                        >
                            {addFlowMutation.isPending ? (
                                <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> {ui("adding")}</>
                            ) : (
                                <><Plus className="mr-2 h-4 w-4" /> {ui("addDataFlow")}</>
                            )}
                        </Button>
                    </div>
                }
            >
                <div className="space-y-6">
                    {/* Existing Data Flows */}
                    {processFlows && processFlows.length > 0 && (
                        <div className="space-y-3">
                            <p className="font-semibold text-sm text-foreground">{ui("linkedDataAssets")}</p>
                            <div className="max-h-48 overflow-y-auto space-y-2">
                                {processFlows.map((item: any) => (
                                    <div key={item.flow.id} className="flex items-center justify-between p-3 bg-muted rounded-lg border border-border">
                                        <div className="flex-1">
                                            <p className="font-medium text-sm">{item.assetName || ui("unknownAsset")}</p>
                                            <p className="text-xs text-muted-foreground">
                                                {item.flow.dataElements || ui("noDataElementsSpecified")}
                                                {item.flow.interactionType && ` • ${item.flow.interactionType}`}
                                            </p>
                                        </div>
                                        <Button
                                            variant="ghost"
                                            size="sm"
                                            onClick={() => deleteFlowMutation.mutate({ flowId: item.flow.id, clientId })}
                                            disabled={deleteFlowMutation.isPending}
                                            className="text-red-500 hover:text-red-700 hover:bg-red-50"
                                        >
                                            <Trash2 className="h-4 w-4" />
                                        </Button>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}

                    {/* Add New Data Flow Form */}
                    <div className="space-y-4 p-4 bg-muted rounded-xl border border-border">
                        <p className="font-semibold text-sm text-foreground">{ui("addNewDataFlow")}</p>

                        <div className="grid gap-3">
                            <div className="grid gap-2">
                                <Label className="text-foreground font-semibold text-sm">{ui("dataAsset")}</Label>
                                <Select value={flowAssetId} onValueChange={setFlowAssetId}>
                                    <SelectTrigger className="h-10 rounded-lg border-border text-sm">
                                        <SelectValue placeholder={ui("selectAPersonalDataAsset")} />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {allAssets?.map((asset: any) => (
                                            <SelectItem key={asset.id} value={String(asset.id)}>
                                                {asset.name}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </div>

                            <div className="grid grid-cols-2 gap-3">
                                <div className="grid gap-2">
                                    <Label className="text-foreground font-semibold text-sm">{ui("interactionType")}</Label>
                                    <Select value={flowInteractionType} onValueChange={setFlowInteractionType}>
                                        <SelectTrigger className="h-10 rounded-lg border-border text-sm">
                                            <SelectValue placeholder={ui("compliance:chrome.selectPlaceholder")} />
                                        </SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="Read">{ui("read")}</SelectItem>
                                            <SelectItem value="Write">{ui("write")}</SelectItem>
                                            <SelectItem value="Process">{ui("process")}</SelectItem>
                                            <SelectItem value="Store">{ui("store")}</SelectItem>
                                            <SelectItem value="Transmit">{ui("transmit")}</SelectItem>
                                            <SelectItem value="Delete">{ui("common:common.delete")}</SelectItem>
                                        </SelectContent>
                                    </Select>
                                </div>

                                <div className="grid gap-2">
                                    <Label className="text-foreground font-semibold text-sm">{ui("legalBasis")}</Label>
                                    <Select value={flowLegalBasis} onValueChange={setFlowLegalBasis}>
                                        <SelectTrigger className="h-10 rounded-lg border-border text-sm">
                                            <SelectValue placeholder={ui("compliance:chrome.selectPlaceholder")} />
                                        </SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="Consent">{ui("consent")}</SelectItem>
                                            <SelectItem value="Contract">{ui("contract")}</SelectItem>
                                            <SelectItem value="Legal Obligation">{ui("legalObligation")}</SelectItem>
                                            <SelectItem value="Vital Interests">{ui("vitalInterests")}</SelectItem>
                                            <SelectItem value="Public Task">{ui("publicTask")}</SelectItem>
                                            <SelectItem value="Legitimate Interests">{ui("legitimateInterests")}</SelectItem>
                                        </SelectContent>
                                    </Select>
                                </div>
                            </div>

                            <div className="grid gap-2">
                                <Label className="text-foreground font-semibold text-sm">{ui("dataElements")}</Label>
                                <Input
                                    value={flowDataElements}
                                    onChange={(e) => setFlowDataElements(e.target.value)}
                                    placeholder={ui("eGNameEmailPhoneAddress")}
                                    className="rounded-lg border-border text-sm"
                                />
                            </div>

                            <div className="grid gap-2">
                                <Label className="text-foreground font-semibold text-sm">{ui("purpose")}</Label>
                                <Input
                                    value={flowPurpose}
                                    onChange={(e) => setFlowPurpose(e.target.value)}
                                    placeholder={ui("whyIsThisDataProcessed")}
                                    className="rounded-lg border-border text-sm"
                                />
                            </div>

                            <div className="grid grid-cols-2 gap-3">
                                <div className="grid gap-2">
                                    <Label className="text-foreground font-semibold text-sm">{ui("dataSubjects")}</Label>
                                    <Input
                                        value={flowDataSubjectType}
                                        onChange={(e) => setFlowDataSubjectType(e.target.value)}
                                        placeholder={ui("eGEmployeesCustomers")}
                                        className="rounded-lg border-border text-sm"
                                    />
                                </div>

                                <div className="grid gap-2">
                                    <Label className="text-foreground font-semibold text-sm">{ui("recipients")}</Label>
                                    <Input
                                        value={flowRecipients}
                                        onChange={(e) => setFlowRecipients(e.target.value)}
                                        placeholder={ui("whoReceivesThisData")}
                                        className="rounded-lg border-border text-sm"
                                    />
                                </div>
                            </div>

                            <div className="grid grid-cols-2 gap-3">
                                <div className="grid gap-2">
                                    <Label className="text-foreground font-semibold text-sm">{ui("retentionPeriod")}</Label>
                                    <Input
                                        value={flowRetentionPeriod}
                                        onChange={(e) => setFlowRetentionPeriod(e.target.value)}
                                        placeholder={ui("eG7Years1Year")}
                                        className="rounded-lg border-border text-sm"
                                    />
                                </div>

                                <div className="grid gap-2">
                                    <Label className="text-foreground font-semibold text-sm">{ui("transferMechanism")}</Label>
                                    <Select value={flowTransferMechanism} onValueChange={setFlowTransferMechanism}>
                                        <SelectTrigger className="h-10 rounded-lg border-border text-sm">
                                            <SelectValue placeholder={ui("compliance:chrome.selectPlaceholder")} />
                                        </SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="SCCs">{ui("standardContractualClauses")}</SelectItem>
                                            <SelectItem value="BCRs">{ui("bindingCorporateRules")}</SelectItem>
                                            <SelectItem value="Adequacy">{ui("adequacyDecision")}</SelectItem>
                                            <SelectItem value="None">{ui("noTransfer")}</SelectItem>
                                        </SelectContent>
                                    </Select>
                                </div>
                            </div>

                            <div className="flex items-center gap-2 pt-2">
                                <input
                                    type="checkbox"
                                    id="crossBorder"
                                    checked={flowIsCrossBorder}
                                    onChange={(e) => setFlowIsCrossBorder(e.target.checked)}
                                    className="h-4 w-4 rounded border-border text-brand-bright focus:ring-brand-bright"
                                />
                                <Label htmlFor="crossBorder" className="text-sm font-medium text-foreground cursor-pointer">
                                    {ui("crossBorderTransferOutsideEea")}
                                </Label>
                            </div>
                        </div>
                    </div>

                    {/* Quick Link to Data Inventory */}
                    <Button
                        variant="outline"
                        onClick={() => {
                            setFlowsOpen(false);
                            setLocation(`/clients/${clientId}/privacy/inventory`);
                        }}
                        className="w-full rounded-xl border-border hover:bg-muted"
                    >
                        <Database className="mr-2 h-4 w-4" />
                        {ui("manageDataAssetsInInventory")}
                    </Button>
                </div>
            </EnhancedDialog>
        </div>
    );
}
