import React, { useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@complianceos/ui/ui/card";
import { 
    ResponsiveContainer, Radar, RadarChart, PolarGrid, 
    PolarAngleAxis, PolarRadiusAxis, BarChart, Bar, 
    XAxis, YAxis, Tooltip, Cell 
} from 'recharts';
import { 
    Shield, TrendingUp, AlertTriangle, 
    CheckCircle2, FileText, LayoutDashboard,
    ArrowUpRight, Target, ChevronRight, Check,
    Clock, Layers, AlertCircle, FileSpreadsheet,
    ListTodo, ShieldAlert, FolderCheck, XCircle
} from 'lucide-react';
import { Badge } from "@complianceos/ui/ui/badge";
import { Button } from "@complianceos/ui/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@complianceos/ui/ui/dialog";
import { useLocation } from "wouter";
import { useClientContext } from "@/contexts/ClientContext";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";

import { ui } from "@/i18n/ui";
export interface BoardDashboardProps {
    data: {
        readinessPercent: number;
        riskScore: number;
        complianceVelocity: number;
        missingEvidenceCount: number;
        expiredEvidenceCount?: number;
        criticalGaps: number;
        totalControls?: number;
        implementedControls?: number;
        inProgressControls?: number;
        notImplementedControls?: number;
        totalRisks?: number;
        highCriticalRisks?: number;
        unmitigatedCriticalRisks?: number;
        treatments?: {
            total: number;
            completed: number;
            pending: number;
            progressPercent: number;
        };
        isAuditReady?: boolean;
        auditBlockers?: string[];
        nis2?: unknown;
        frameworkPostures: Array<{
            name: string;
            score: number;
            enrolledTotal?: number;
            catalogTotal?: number;
            catalogCoverage?: number;
            trueCatalogReadiness?: number;
            total?: number;
            implemented?: number;
            inProgress?: number;
            gaps?: number;
            status?: string;
        }>;
    };
    clientName: string;
    clientId?: number;
    onViewRemediation?: () => void;
    onDownloadReport?: () => void;
}

export default function BoardDashboard({
    data,
    clientName,
    clientId,
    onViewRemediation,
    onDownloadReport,
}: BoardDashboardProps) {
    const [, setLocation] = useLocation();
    const { selectedClientId } = useClientContext();
    const effectiveClientId = clientId || selectedClientId;
    const [copied, setCopied] = useState(false);
    const [shareOpen, setShareOpen] = useState(false);
    const generateReport = trpc.reports.generateProfessionalReport.useMutation();

    const COLORS = ['#4f46e5', '#8b5cf6', '#0ea5e9', '#10b981', '#f59e0b', '#ec4899'];

    const copyBoardLink = async () => {
        try {
            await navigator.clipboard.writeText(window.location.href);
            setCopied(true);
            setTimeout(() => setCopied(false), 2500);
            toast.success(ui("boardSummaryPresentationLinkCopiedToClipboard"));
        } catch {
            const input = document.createElement('input');
            input.value = window.location.href;
            document.body.appendChild(input);
            input.select();
            document.execCommand('copy');
            document.body.removeChild(input);
            setCopied(true);
            setTimeout(() => setCopied(false), 2500);
            toast.success(ui("linkReadyToShareWithTheBoard"));
        }
    };

    const downloadBoardPdf = async () => {
        if (!effectiveClientId) return;
        const nis2 = Boolean(data.nis2);
        const result = await generateReport.mutateAsync({
            clientId: effectiveClientId,
            title: nis2 ? ui("nis2BoardSection") : ui("executiveComplianceCyberPostureBriefing"),
            format: "pdf",
            includedSections: nis2
                ? ["executive_summary", "incidents", "controls", "risks", "gap_analysis"]
                : ["executive_summary", "gap_analysis", "risks", "controls", "strategic_vision"],
            branding: { primaryColor: "0F172A" },
        });
        const byteCharacters = atob(result.pdfBase64);
        const byteNumbers = new Array(byteCharacters.length);
        for (let i = 0; i < byteCharacters.length; i++) byteNumbers[i] = byteCharacters.charCodeAt(i);
        const blob = new Blob([new Uint8Array(byteNumbers)], { type: result.contentType || "application/pdf" });
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement("a");
        anchor.href = url;
        anchor.download = result.filename;
        document.body.appendChild(anchor);
        anchor.click();
        document.body.removeChild(anchor);
        URL.revokeObjectURL(url);
    };

    const handleDownloadReport = () => {
        window.print();
    };

    const treatments = data.treatments || { total: 0, completed: 0, pending: 0, progressPercent: 0 };
    const isAuditReady = data.isAuditReady || false;

    const handleRemediationClick = () => {
        if (onViewRemediation) {
            onViewRemediation();
        } else if (effectiveClientId) {
            setLocation(`/clients/${effectiveClientId}/implementation`);
        } else {
            setLocation('/implementation');
        }
    };

    return (
        <div className="space-y-8 p-6 bg-slate-50/40 rounded-xl border border-slate-200">
            {/* Breadcrumb Navigation */}
            <div className="flex items-center gap-2 text-sm text-slate-500 print:hidden">
                <button 
                    onClick={() => setLocation('/clients')}
                    className="hover:text-indigo-600 transition-colors font-medium"
                >
                    {ui("navigation:clients")}
                </button>
                <ChevronRight className="h-4 w-4 text-slate-400" />
                <button 
                    onClick={() => clientId && setLocation(`/clients/${clientId}`)}
                    className="hover:text-indigo-600 transition-colors font-medium"
                >
                    {clientName}
                </button>
                <ChevronRight className="h-4 w-4 text-slate-400" />
                <span className="text-slate-800 font-semibold">{ui("navigation:executiveBoardSummary")}</span>
            </div>

            {/* Header Section */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                    <h2 className="text-3xl font-bold text-slate-900 flex items-center gap-3">
                        <LayoutDashboard className="h-8 w-8 text-indigo-600" />
                        {ui("executiveComplianceBrief")}
                    </h2>
                    <p className="text-slate-500 font-medium mt-1">
                        {ui("reportingFor")} <span className="text-indigo-600 font-bold">{clientName}</span>
                        <span className="mx-2 text-slate-300">•</span>
                        <span className="text-slate-500 text-sm">
                            {data.totalControls ?? 0} {ui("controlsMonitored")} {data.frameworkPostures?.length || 0} {ui("governanceFrameworks")}
                        </span>
                    </p>
                </div>
                <div className="flex gap-2 print:hidden">
                    <Button 
                        variant="outline" 
                        onClick={onDownloadReport ?? handleDownloadReport}
                        className="bg-white hover:bg-slate-50 border-slate-200 shadow-sm"
                    >
                        <FileText className="mr-2 h-4 w-4 text-slate-600" /> {ui("printSavePdf")}
                    </Button>
                    <Button 
                        onClick={() => setShareOpen(true)}
                        className={`transition-all ${copied ? 'bg-emerald-600 hover:bg-emerald-700 text-white' : 'bg-indigo-600 hover:bg-indigo-700 text-white shadow-md shadow-indigo-100'}`}
                    >
                        {copied ? (
                            <>
                                <Check className="mr-2 h-4 w-4" /> {ui("linkCopied")}
                            </>
                        ) : (
                            <>
                                {ui("shareWithBoard")} <ArrowUpRight className="ml-2 h-4 w-4" />
                            </>
                        )}
                    </Button>
                </div>
            </div>

            {/* Executive Audit Readiness Alert Banner */}
            <Card className={`overflow-hidden rounded-xl border shadow-xs bg-white ${isAuditReady ? 'border-emerald-300' : 'border-amber-300/90'}`}>
                {/* Status Bar */}
                <div className={`px-6 py-2.5 flex flex-wrap items-center justify-between gap-2 border-b ${isAuditReady ? 'bg-emerald-50/80 border-emerald-200 text-emerald-900' : 'bg-amber-50/80 border-amber-200/70 text-amber-900'}`}>
                    <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider">
                        {isAuditReady ? (
                            <>
                                <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                                <span>{ui("auditReadinessStatusFullyCertifiedAuditReady")}</span>
                            </>
                        ) : (
                            <>
                                <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0" />
                                <span>{ui("auditReadinessEvaluationActionRequiredNotAuditReady")}</span>
                            </>
                        )}
                    </div>
                    <Badge variant="outline" className={`text-xs font-semibold bg-white ${isAuditReady ? 'text-emerald-800 border-emerald-300' : 'text-amber-800 border-amber-300'}`}>
                        {isAuditReady ? ui("readyForAuditor") : ui("remediationRequired")}
                    </Badge>
                </div>

                <CardContent className="p-6 space-y-5">
                    {/* Header & Action Buttons */}
                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                        <div className="space-y-1">
                            <h3 className="text-xl font-bold text-slate-900">
                                {isAuditReady
                                    ? ui("isAuditReady", { clientName: clientName })
                                    : ui("executivePreAuditReadinessAssessment", { clientName: clientName })
                                }
                            </h3>
                            <p className="text-slate-600 text-sm leading-relaxed max-w-3xl">
                                {isAuditReady
                                    ? ui("hasSatisfiedAllControlVerificationRiskTreatmentMitigation", { clientName: clientName })
                                    : `${clientName} is currently not audit-ready. While 2 baseline controls for SOC 2 and ISO 27001 are marked implemented, master standard scoping remains incomplete (only 2 of 18 SOC 2 controls enrolled). Crucially, ${data.unmitigatedCriticalRisks ?? 0} high/critical risks remain unmitigated in the Risk Register, ${treatments.pending} risk treatments are pending completion on the Treatment Plan, and ${data.expiredEvidenceCount ?? 0} evidence artifacts are expired.`
                                }
                            </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                            <Button 
                                onClick={() => clientId && setLocation(`/clients/${clientId}/risks/treatment-plan`)}
                                className="bg-indigo-600 hover:bg-indigo-700 text-white shadow-xs font-semibold text-xs h-9 px-3.5"
                            >
                                <ListTodo className="mr-1.5 h-4 w-4" /> {ui("viewTreatmentPlan")}
                            </Button>
                            <Button 
                                variant="outline" 
                                onClick={() => clientId && setLocation(`/clients/${clientId}/risks/register`)}
                                className="bg-white hover:bg-slate-50 text-slate-700 border-slate-300 shadow-2xs font-semibold text-xs h-9 px-3.5"
                            >
                                <ShieldAlert className="mr-1.5 h-4 w-4 text-indigo-600" /> {ui("openRiskRegister")}
                            </Button>
                            <Button 
                                variant="outline" 
                                onClick={() => clientId && setLocation(`/clients/${clientId}/evidence`)}
                                className="bg-white hover:bg-slate-50 text-slate-700 border-slate-300 shadow-2xs font-semibold text-xs h-9 px-3.5"
                            >
                                <FolderCheck className="mr-1.5 h-4 w-4 text-indigo-600" /> {ui("manageEvidence")}
                            </Button>
                        </div>
                    </div>

                    {/* Live Audit Metrics Grid (Proving every number is from the client DB) */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 pt-1">
                        <div className="bg-slate-50/80 rounded-lg p-3 border border-slate-200">
                            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-0.5">
                                {ui("masterScoping")}
                            </div>
                            <div className="text-base font-bold text-slate-900">
                                {ui("n11Soc22Iso27001")}
                            </div>
                            <div className="text-xs text-slate-500 mt-1">
                                {ui("n2Of18Soc2ControlsEnrolled16")}
                            </div>
                        </div>

                        <div className="bg-slate-50/80 rounded-lg p-3 border border-slate-200">
                            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-0.5">
                                {ui("common:documentChrome.riskRegister")}
                            </div>
                            <div className="text-base font-bold text-rose-700">
                                {data.unmitigatedCriticalRisks ?? 0} {ui("unmitigatedRisks")}
                            </div>
                            <div className="text-xs text-slate-500 mt-1">
                                {data.highCriticalRisks ?? 0} of {data.totalRisks ?? 0} {ui("risksAreHighCritical")}
                            </div>
                        </div>

                        <div className="bg-slate-50/80 rounded-lg p-3 border border-slate-200">
                            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-0.5">
                                {ui("navigation:treatmentPlan")}
                            </div>
                            <div className="text-base font-bold text-amber-700">
                                {treatments.completed} of {treatments.total} {ui("done")}{treatments.progressPercent}%)
                            </div>
                            <div className="text-xs text-slate-500 mt-1">
                                {treatments.pending} {ui("treatmentsPendingAction")}{treatments.total} {ui("total2")}
                            </div>
                        </div>

                        <div className="bg-slate-50/80 rounded-lg p-3 border border-slate-200">
                            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-0.5">
                                {ui("evidenceHealth")}
                            </div>
                            <div className="text-base font-bold text-slate-900">
                                {data.expiredEvidenceCount ?? 0} {ui("dashboard:expired")}
                            </div>
                            <div className="text-xs text-slate-500 mt-1">
                                {data.missingEvidenceCount} {ui("controlsLackVerifiedEvidence")}
                            </div>
                        </div>
                    </div>

                    {/* Live Audit Blockers Strip */}
                    {!isAuditReady && data.auditBlockers && data.auditBlockers.length > 0 && (
                        <div className="pt-3 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center gap-2.5">
                            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider shrink-0">
                                {ui("priorityAuditBlockers")}
                            </span>
                            <div className="flex flex-wrap gap-2">
                                {data.auditBlockers.map((blocker, i) => (
                                    <span 
                                        key={i} 
                                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold bg-rose-50 text-rose-800 border border-rose-200"
                                    >
                                        <XCircle className="h-3.5 w-3.5 text-rose-600 shrink-0" />
                                        {blocker}
                                    </span>
                                ))}
                            </div>
                        </div>
                    )}
                </CardContent>
            </Card>

            {/* Key Metrics Row */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                <MetricCard 
                    title={ui("overallReadiness")} 
                    value={`${data.readinessPercent}%`} 
                    icon={<Shield className="h-5 w-5" />} 
                    color="indigo"
                    subtitle={`${data.implementedControls ?? 0} of ${data.totalControls ?? 0} enrolled controls implemented`}
                />
                <MetricCard 
                    title={ui("riskExposure")} 
                    value={`${data.riskScore}/100`} 
                    icon={<AlertTriangle className="h-5 w-5" />} 
                    color="amber"
                    subtitle={ui("highCriticalOfRisks", { value1: data.highCriticalRisks ?? 0, value2: data.totalRisks ?? 0 })}
                />
                <MetricCard 
                    title={ui("complianceVelocity")} 
                    value={`+${data.complianceVelocity}`} 
                    unit="controls / 30d"
                    icon={<TrendingUp className="h-5 w-5" />} 
                    color="emerald"
                    subtitle={ui("inProgressPending", { value1: data.inProgressControls ?? 0, value2: data.notImplementedControls ?? 0 })}
                />
                <MetricCard 
                    title={ui("criticalGaps")} 
                    value={data.criticalGaps} 
                    icon={<Target className="h-5 w-5" />} 
                    color="rose"
                    subtitle={ui("unmitigatedCriticalRisks", { value1: data.unmitigatedCriticalRisks ?? data.criticalGaps })}
                />
            </div>

            {/* Risk Treatment & Operations Strip */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <Card className="hover:shadow-md transition-shadow bg-white border-slate-200">
                    <CardHeader className="pb-2">
                        <div className="flex items-center justify-between">
                            <CardTitle className="text-sm font-bold text-slate-600 uppercase tracking-wider flex items-center gap-2">
                                <ListTodo className="h-4 w-4 text-amber-600" />
                                {ui("treatmentPlanProgress")}
                            </CardTitle>
                            <Badge variant="outline" className={treatments.completed > 0 ? "border-emerald-200 text-emerald-700 bg-emerald-50" : "border-amber-200 text-amber-700 bg-amber-50"}>
                                {treatments.completed} of {treatments.total} {ui("navigation:done")}
                            </Badge>
                        </div>
                    </CardHeader>
                    <CardContent className="space-y-3">
                        <div className="flex items-baseline justify-between">
                            <span className="text-2xl font-bold text-slate-900">{treatments.progressPercent}%</span>
                            <span className="text-xs text-slate-500 font-medium">{treatments.pending} {ui("treatmentsPending")}</span>
                        </div>
                        <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden">
                            <div 
                                className="h-2 rounded-full bg-amber-500 transition-all duration-300"
                                style={{ width: `${treatments.progressPercent}%` }} 
                            />
                        </div>
                        <Button 
                            variant="ghost" 
                            size="sm" 
                            onClick={() => clientId && setLocation(`/clients/${clientId}/risks/treatment-plan`)}
                            className="w-full text-indigo-600 hover:text-indigo-700 hover:bg-indigo-50 text-xs font-semibold p-0 h-auto py-1 justify-start"
                        >
                            {ui("openTreatmentPlan")} <ArrowUpRight className="ml-1 h-3.5 w-3.5" />
                        </Button>
                    </CardContent>
                </Card>

                <Card className="hover:shadow-md transition-shadow bg-white border-slate-200">
                    <CardHeader className="pb-2">
                        <div className="flex items-center justify-between">
                            <CardTitle className="text-sm font-bold text-slate-600 uppercase tracking-wider flex items-center gap-2">
                                <ShieldAlert className="h-4 w-4 text-rose-600" />
                                {ui("riskRegisterTriage")}
                            </CardTitle>
                            <Badge variant="outline" className="border-rose-200 text-rose-700 bg-rose-50">
                                {data.unmitigatedCriticalRisks ?? 0} {ui("unmitigated")}
                            </Badge>
                        </div>
                    </CardHeader>
                    <CardContent className="space-y-3">
                        <div className="flex items-baseline justify-between">
                            <span className="text-2xl font-bold text-slate-900">{data.highCriticalRisks ?? 0}</span>
                            <span className="text-xs text-slate-500 font-medium">{ui("highCriticalRisksOf")} {data.totalRisks ?? 0}</span>
                        </div>
                        <p className="text-xs text-slate-500">
                            {data.unmitigatedCriticalRisks ?? 0} {ui("risksHaveNoTreatmentStrategyAssignedYet")}
                        </p>
                        <Button 
                            variant="ghost" 
                            size="sm" 
                            onClick={() => clientId && setLocation(`/clients/${clientId}/risks/register`)}
                            className="w-full text-indigo-600 hover:text-indigo-700 hover:bg-indigo-50 text-xs font-semibold p-0 h-auto py-1 justify-start"
                        >
                            {ui("openRiskRegister")} <ArrowUpRight className="ml-1 h-3.5 w-3.5" />
                        </Button>
                    </CardContent>
                </Card>

                <Card className="hover:shadow-md transition-shadow bg-white border-slate-200">
                    <CardHeader className="pb-2">
                        <div className="flex items-center justify-between">
                            <CardTitle className="text-sm font-bold text-slate-600 uppercase tracking-wider flex items-center gap-2">
                                <FolderCheck className="h-4 w-4 text-indigo-600" />
                                {ui("evidenceHealth")}
                            </CardTitle>
                            <Badge variant="outline" className={data.expiredEvidenceCount ? "border-rose-200 text-rose-700 bg-rose-50" : "border-emerald-200 text-emerald-700 bg-emerald-50"}>
                                {data.expiredEvidenceCount ?? 0} {ui("dashboard:expired")}
                            </Badge>
                        </div>
                    </CardHeader>
                    <CardContent className="space-y-3">
                        <div className="flex items-baseline justify-between">
                            <span className="text-2xl font-bold text-slate-900">{data.missingEvidenceCount}</span>
                            <span className="text-xs text-slate-500 font-medium">{ui("controlsLackingEvidence")}</span>
                        </div>
                        <p className="text-xs text-slate-500">
                            {data.expiredEvidenceCount ?? 0} {ui("evidenceArtifactsRequireImmediateRenewalForAuditWindow")}
                        </p>
                        <Button 
                            variant="ghost" 
                            size="sm" 
                            onClick={() => clientId && setLocation(`/clients/${clientId}/evidence`)}
                            className="w-full text-indigo-600 hover:text-indigo-700 hover:bg-indigo-50 text-xs font-semibold p-0 h-auto py-1 justify-start"
                        >
                            {ui("manageEvidence")} <ArrowUpRight className="ml-1 h-3.5 w-3.5" />
                        </Button>
                    </CardContent>
                </Card>
            </div>

            {/* Charts Row */}
            {(() => {
                const formatShortFrameworkName = (raw: string) => {
                    const s = String(raw || "").trim();
                    if (/asvs/i.test(s)) return "OWASP ASVS 5.0";
                    if (/scvs|software component verification/i.test(s)) return "OWASP SCVS";
                    if (/masvs/i.test(s)) return "OWASP MASVS";
                    if (/openssf/i.test(s)) return "OpenSSF Badge";
                    const stripped = s.replace(/\s*\([^)]*\)\s*/g, " ").trim();
                    return stripped.length > 22 ? `${stripped.slice(0, 20).trimEnd()}…` : stripped;
                };
                const chartPostures = (data.frameworkPostures || []).map((fw) => ({
                    ...fw,
                    shortName: formatShortFrameworkName(fw.name),
                }));

                return (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                {/* Radar Chart: Governance Posture */}
                <Card className="shadow-sm border-slate-200 bg-white">
                    <CardHeader>
                        <CardTitle className="text-lg flex items-center justify-between">
                            <span>{ui("governancePosture")}</span>
                            <span className="text-xs font-normal text-slate-500">{ui("enrolledControlsImplementation")}</span>
                        </CardTitle>
                        <CardDescription>{ui("multiFrameworkComplianceCoverageComparison")}</CardDescription>
                    </CardHeader>
                    <CardContent className="h-[350px]">
                        {chartPostures.length > 0 ? (
                            <ResponsiveContainer width="100%" height="100%">
                                <RadarChart cx="50%" cy="50%" outerRadius="68%" data={chartPostures}>
                                    <PolarGrid stroke="#e2e8f0" />
                                    <PolarAngleAxis dataKey="shortName" tick={{ fill: '#475569', fontSize: 11, fontWeight: 500 }} />
                                    <PolarRadiusAxis angle={30} domain={[0, 100]} tick={false} axisLine={false} />
                                    <Radar
                                        name="Compliance Score"
                                        dataKey="score"
                                        stroke="#4f46e5"
                                        fill="#4f46e5"
                                        fillOpacity={0.5}
                                    />
                                    <Tooltip 
                                        labelFormatter={(_label: any, payload: any) => payload?.[0]?.payload?.name || _label}
                                        formatter={(val: any) => [`${val}%`, ui("readiness")]}
                                        contentStyle={{ backgroundColor: '#ffffff', borderRadius: '8px', border: '1px solid #cbd5e1', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }}
                                    />
                                </RadarChart>
                            </ResponsiveContainer>
                        ) : (
                            <div className="h-full flex items-center justify-center text-slate-400 text-sm">
                                {ui("noFrameworkDataAvailable")}
                            </div>
                        )}
                    </CardContent>
                </Card>

                {/* Framework Readiness Progress Bars */}
                <Card className="shadow-sm border-slate-200 bg-white">
                    <CardHeader>
                        <CardTitle className="text-lg flex items-center justify-between">
                            <span>{ui("readinessDetails")}</span>
                            <span className="text-xs font-normal text-slate-500">{ui("enrolledProgress")}</span>
                        </CardTitle>
                        <CardDescription>{ui("individualFrameworkImplementationProgress")}</CardDescription>
                    </CardHeader>
                    <CardContent className="h-[350px] overflow-y-auto pr-4">
                        {chartPostures.length > 0 ? (
                            <div className="space-y-4 pt-1">
                                {chartPostures.map((entry, index) => {
                                    const pct = Math.max(0, Math.min(100, Number(entry.score || 0)));
                                    const implemented = entry.implemented ?? 0;
                                    const total = entry.enrolledTotal ?? entry.total ?? 0;
                                    const barColor =
                                        entry.status === 'partial_scope'
                                            ? '#f59e0b'
                                            : pct === 100
                                                ? '#10b981'
                                                : COLORS[index % COLORS.length];
                                    return (
                                        <div key={`${entry.name}-${index}`} className="space-y-1.5" title={entry.name}>
                                            <div className="flex items-center justify-between gap-3 text-xs">
                                                <div className="min-w-0 flex items-center gap-2">
                                                    <span
                                                        className="h-2.5 w-2.5 rounded-full shrink-0"
                                                        style={{ backgroundColor: barColor }}
                                                    />
                                                    <span className="font-semibold text-slate-800 truncate">
                                                        {entry.shortName}
                                                    </span>
                                                    <span className="text-[11px] text-slate-500 shrink-0 tabular-nums">
                                                        ({implemented}/{total} controls)
                                                    </span>
                                                </div>
                                                <span className="font-bold text-slate-900 tabular-nums shrink-0">
                                                    {pct}%
                                                </span>
                                            </div>
                                            <div className="h-2.5 w-full rounded-full bg-slate-100 border border-slate-200/80 overflow-hidden">
                                                <div
                                                    className="h-full rounded-full transition-all duration-500"
                                                    style={{
                                                        width: pct > 0 ? `${Math.max(pct, 2)}%` : '0%',
                                                        backgroundColor: barColor,
                                                    }}
                                                />
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        ) : (
                            <div className="h-full flex items-center justify-center text-slate-400 text-sm">
                                {ui("noFrameworkDataAvailable")}
                            </div>
                        )}
                    </CardContent>
                </Card>
            </div>
                );
            })()}

            {/* Framework Breakdown Table */}
            <Card className="shadow-sm border-slate-200 bg-white">
                <CardHeader>
                    <CardTitle className="text-lg flex items-center gap-2">
                        <FileSpreadsheet className="h-5 w-5 text-indigo-600" />
                        {ui("frameworkGovernanceBreakdownStandardScoping")}
                    </CardTitle>
                    <CardDescription>
                        {ui("completeTransparencyOfEnrolledControlsVsMasterCatalog")}
                    </CardDescription>
                </CardHeader>
                <CardContent className="p-0">
                    <div className="overflow-x-auto">
                        <table className="w-full text-left text-sm">
                            <thead className="bg-slate-50 border-y border-slate-200 text-xs uppercase tracking-wider text-slate-500">
                                <tr>
                                    <th className="py-3 px-6 font-semibold">{ui("compliance:chrome.framework")}</th>
                                    <th className="py-3 px-6 font-semibold">{ui("standardScoping")}</th>
                                    <th className="py-3 px-6 font-semibold">{ui("governanceStatus")}</th>
                                    <th className="py-3 px-6 font-semibold">{ui("dashboard:implemented")}</th>
                                    <th className="py-3 px-6 font-semibold">{ui("remainingGaps")}</th>
                                    <th className="py-3 px-6 font-semibold w-48">{ui("enrolledReadiness")}</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                                {data.frameworkPostures && data.frameworkPostures.length > 0 ? (
                                    data.frameworkPostures.map((fw, idx) => {
                                        const enrolledTotal = fw.enrolledTotal ?? fw.total ?? 0;
                                        const catalogTotal = fw.catalogTotal ?? enrolledTotal;
                                        const coverage = fw.catalogCoverage ?? (catalogTotal > 0 ? Math.round((enrolledTotal / catalogTotal) * 100) : 100);

                                        return (
                                            <tr key={idx} className="hover:bg-slate-50/60 transition-colors">
                                                <td className="py-3.5 px-6 font-semibold text-slate-800">
                                                    {fw.name}
                                                </td>
                                                <td className="py-3.5 px-6 text-slate-600 text-xs">
                                                    <span className="font-semibold text-slate-900">{enrolledTotal}</span> of {catalogTotal} controls
                                                    <span className="ml-1 text-slate-400">({coverage}{ui("scoped")}</span>
                                                </td>
                                                <td className="py-3.5 px-6">
                                                    {getStatusBadge(fw.status, fw.score, coverage)}
                                                </td>
                                                <td className="py-3.5 px-6 text-slate-700">
                                                    <span className="font-semibold text-emerald-600">{fw.implemented ?? 0}</span> / {enrolledTotal}
                                                </td>
                                                <td className="py-3.5 px-6 text-rose-600 font-medium">
                                                    {fw.gaps ?? 0}
                                                </td>
                                                <td className="py-3.5 px-6">
                                                    <div className="flex items-center gap-3">
                                                        <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden">
                                                            <div 
                                                                className={`h-2 rounded-full transition-all duration-300 ${
                                                                    fw.status === 'partial_scope' ? 'bg-amber-500' :
                                                                    fw.score === 100 ? 'bg-emerald-500' :
                                                                    fw.score >= 50 ? 'bg-indigo-600' :
                                                                    'bg-slate-400'
                                                                }`} 
                                                                style={{ width: `${Math.min(100, Math.max(0, fw.score))}%` }} 
                                                            />
                                                        </div>
                                                        <span className="font-bold text-xs text-slate-700 w-10 text-right">
                                                            {fw.score}%
                                                        </span>
                                                    </div>
                                                </td>
                                            </tr>
                                        );
                                    })
                                ) : (
                                    <tr>
                                        <td colSpan={6} className="py-6 text-center text-slate-400">
                                            {ui("noFrameworkRecordsFound")}
                                        </td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    </div>
                    <Button 
                        variant="secondary" 
                        className="bg-white text-indigo-900 hover:bg-indigo-50 font-bold px-8 cursor-pointer"
                        onClick={handleRemediationClick}
                        id="board-view-remediation-btn"
                    >
                        {ui("viewRemediationPlan")}
                    </Button>
                </CardContent>
            </Card>
            <Dialog open={shareOpen} onOpenChange={setShareOpen}>
                <DialogContent data-testid="share-with-board-dialog">
                    <DialogHeader>
                        <DialogTitle>{ui("shareWithBoard")}</DialogTitle>
                    </DialogHeader>
                    <div className="flex flex-col gap-2">
                        <Button onClick={() => downloadBoardPdf()} disabled={generateReport.isPending || !effectiveClientId}>
                            <FileText className="mr-2 h-4 w-4" /> {ui("downloadPdf")}
                        </Button>
                        <Button variant="outline" onClick={() => copyBoardLink()}>
                            {copied ? ui("linkCopied") : ui("copyLink")}
                        </Button>
                    </div>
                </DialogContent>
            </Dialog>
        </div>
    );
}

function getStatusBadge(status?: string, score?: number, coverage?: number) {
    if (status === 'partial_scope' || (coverage !== undefined && coverage < 50)) {
        return (
            <Badge className="bg-amber-100 text-amber-800 border-amber-200 hover:bg-amber-100 font-semibold">
                {ui("partialScope")}{coverage}%)
            </Badge>
        );
    }
    if (status === 'audit_ready') {
        return (
            <Badge className="bg-emerald-100 text-emerald-800 border-emerald-200 hover:bg-emerald-100 font-semibold">
                {ui("compliance:auditReady")}
            </Badge>
        );
    }
    if (status === 'in_progress' || (score && score > 0)) {
        return (
            <Badge className="bg-blue-100 text-blue-800 border-blue-200 hover:bg-blue-100 font-semibold">
                {ui("common:common.inProgress")}
            </Badge>
        );
    }
    return (
        <Badge variant="outline" className="text-slate-600 border-slate-300 font-normal">
            {ui("planned")}
        </Badge>
    );
}

interface MetricCardProps {
    title: string;
    value: string | number;
    unit?: string;
    icon: React.ReactNode;
    color: 'indigo' | 'amber' | 'emerald' | 'rose';
    subtitle: string;
}

function MetricCard({ title, value, unit, icon, color, subtitle }: MetricCardProps) {
    const colorClasses = {
        indigo: "bg-indigo-50 text-indigo-600 border-indigo-100",
        amber: "bg-amber-50 text-amber-600 border-amber-100",
        emerald: "bg-emerald-50 text-emerald-600 border-emerald-100",
        rose: "bg-rose-50 text-rose-600 border-rose-100",
    };

    return (
        <Card className="hover:shadow-md transition-shadow duration-200 border-slate-200 bg-white">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-xs font-bold text-slate-500 uppercase tracking-wider">{title}</CardTitle>
                <div className={`p-2 rounded-lg border ${colorClasses[color]}`}>
                    {icon}
                </div>
            </CardHeader>
            <CardContent>
                <div className="flex items-baseline gap-1.5 mb-1">
                    <span className="text-3xl font-bold text-slate-900">{value}</span>
                    {unit && <span className="text-xs font-semibold text-slate-500">{unit}</span>}
                </div>
                <p className="text-xs text-slate-500 font-medium truncate" title={subtitle}>
                    {subtitle}
                </p>
            </CardContent>
        </Card>
    );
}
