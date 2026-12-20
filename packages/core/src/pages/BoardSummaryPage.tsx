import { accountDateLocale } from "@/i18n/formatLocale";
import React, { useState } from 'react';
import DashboardLayout from '@/components/DashboardLayout';
import BoardDashboard from '@/components/admin/BoardDashboard';
import { WeeklyDigestCard } from '@/components/reports/WeeklyDigestCard';
import { trpc } from '@/lib/trpc';
import { useParams, useLocation } from 'wouter';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@complianceos/ui/ui/card';
import { Badge } from '@complianceos/ui/ui/badge';
import { Button } from '@complianceos/ui/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@complianceos/ui/ui/tabs';
import {
    Loader2, FileText, Download, Printer, Sparkles, Shield,
    AlertTriangle, Activity, CheckCircle2, Copy, Layers,
    Clock, RefreshCw, Zap, Lock, Eye, Check, ChevronRight,
    ArrowUpRight, Building, HelpCircle, HardDrive, Calendar
} from 'lucide-react';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';

import { ui } from "@/i18n/ui";
import { openDoraGapNoteKey, type DoraGapSource } from "@/lib/dora/boardSummary";
// Pre-packaged report presets
interface ReportPreset {
    id: string;
    title: string;
    category: string;
    badge: string;
    description: string;
    icon: React.ElementType;
    color: string;
    bgLight: string;
    borderColor: string;
    sections: string[];
    defaultTitle: string;
    targetAudience: string;
}

const REPORT_PRESETS: ReportPreset[] = [
    {
        id: 'board_pack',
        get title() { return ui("boardExecutiveCompliancePack"); },
        get category() { return ui("governanceFiduciary"); },
        get badge() { return ui("cLevelBoard"); },
        get description() { return ui("highLevelMultiFrameworkGovernancePostureResidualRisk"); },
        icon: Shield,
        color: 'text-primary',
        bgLight: 'bg-primary/10',
        borderColor: 'border-primary/20',
        sections: ['executive_summary', 'gap_analysis', 'risks', 'controls', 'strategic_vision'],
        get defaultTitle() { return ui("executiveComplianceCyberPostureBriefing"); },
        get targetAudience() { return ui("boardOfDirectorsAuditCommittee"); }
    },
    {
        id: 'incident_dossier',
        get title() { return ui("incidentResponsePostMortemDossier"); },
        get category() { return ui("cyberResilience"); },
        get badge() { return ui("n24h72hCsirt"); },
        get description() { return ui("comprehensiveLogOfSecurityIncidents24hStatutoryEarly"); },
        icon: Zap,
        color: 'text-rose-600',
        bgLight: 'bg-rose-50/70',
        borderColor: 'border-rose-200',
        sections: ['executive_summary', 'incidents', 'risks', 'controls'],
        get defaultTitle() { return ui("csirtSecurityIncidentInvestigationDossier"); },
        get targetAudience() { return ui("secopsDpoSupervisoryAuthorities"); }
    },
    {
        id: 'bcp_bia_report',
        get title() { return ui("businessContinuityImpactAnalysisBiaBcp"); },
        get category() { return ui("resilienceOperations"); },
        get badge() { return ui("iso22301Nis2"); },
        get description() { return ui("criticalBusinessProcessesRtoRpoTargetsDisasterRecovery"); },
        icon: Activity,
        color: 'text-teal-600',
        bgLight: 'bg-teal-50/70',
        borderColor: 'border-teal-200',
        sections: ['executive_summary', 'bia', 'bcp', 'risks', 'assets'],
        get defaultTitle() { return ui("businessImpactAnalysisContinuityMasterPlan"); },
        get targetAudience() { return ui("operationsItDisasterRecoveryTeams"); }
    },
    {
        id: 'risk_exposure',
        get title() { return ui("enterpriseRiskExposureDossier"); },
        get category() { return ui("enterpriseRisk"); },
        get badge() { return ui("riskCommittee"); },
        get description() { return ui("comprehensiveRiskRegister5x5LikelihoodImpactHeatmapFinancial"); },
        icon: AlertTriangle,
        color: 'text-amber-600',
        bgLight: 'bg-amber-50/70',
        borderColor: 'border-amber-200',
        sections: ['executive_summary', 'risks', 'controls', 'gap_analysis'],
        get defaultTitle() { return ui("enterpriseRiskAssessmentTreatmentDossier"); },
        get targetAudience() { return ui("chiefRiskOfficerRiskCommittee"); }
    },
    {
        id: 'audit_pack',
        get title() { return ui("annualIso27001Nis2Soc2AuditPack"); },
        get category() { return ui("auditCertification"); },
        get badge() { return ui("leadAuditor"); },
        get description() { return ui("statementOfApplicabilityArticle21TechnicalMeasuresControl"); },
        icon: CheckCircle2,
        color: 'text-emerald-600',
        bgLight: 'bg-emerald-50/70',
        borderColor: 'border-emerald-200',
        sections: ['executive_summary', 'gap_analysis', 'controls', 'risks', 'vendors', 'audit'],
        get defaultTitle() { return ui("annualMultiFrameworkAuditAssurancePack"); },
        get targetAudience() { return ui("accreditedExternalAuditorsLeadAssessors"); }
    },
    {
        id: 'privacy_ropa',
        get title() { return ui("privacyGovernanceRopaDossier"); },
        get category() { return ui("dataPrivacy"); },
        get badge() { return ui("gdprCcpaIso27701"); },
        get description() { return ui("article30RecordOfProcessingActivitiesRopaTechnical"); },
        icon: Lock,
        color: 'text-sky-600',
        bgLight: 'bg-sky-50/70',
        borderColor: 'border-sky-200',
        sections: ['executive_summary', 'dpia', 'controls', 'vendors', 'policies'],
        get defaultTitle() { return ui("dataProtectionArticle30RopaRegister"); },
        get targetAudience() { return ui("dataProtectionOfficerLegalCounsel"); }
    },
    {
        id: 'nis2_board_report',
        get title() { return ui("nis2BoardSection"); },
        get category() { return ui("governanceFiduciary"); },
        get badge() { return ui("cLevelBoard"); },
        get description() { return ui("nis2BoardSection"); },
        icon: Shield,
        color: 'text-emerald-700',
        bgLight: 'bg-emerald-50/70',
        borderColor: 'border-emerald-200',
        sections: ['executive_summary', 'incidents', 'controls', 'risks', 'gap_analysis'],
        get defaultTitle() { return ui("nis2BoardSection"); },
        get targetAudience() { return ui("boardOfDirectorsAuditCommittee"); }
    }
];

const AVAILABLE_SECTIONS = [
    { id: 'executive_summary', get name() { return ui("executiveSummaryAiInsights"); }, get desc() { return ui("highLevelSynthesisWithKeyFindingsAndAction"); } },
    { id: 'gap_analysis', get name() { return ui("gapAnalysisPosture"); }, get desc() { return ui("complianceStatusAcrossAdoptedFrameworks"); } },
    { id: 'risks', get name() { return ui("riskLandscapeHeatmap"); }, get desc() { return ui("riskRegisterWithSeverityCardsAndTreatmentStatus"); } },
    { id: 'controls', get name() { return ui("technicalOrganizationalSafeguards"); }, get desc() { return ui("detailedControlImplementationAndVerificationProof"); } },
    { id: 'incidents', get name() { return ui("incidentResponseCsirtTriage"); }, get desc() { return ui("n24hEarlyWarningsOutagesAndRootCauses"); } },
    { id: 'bia', get name() { return ui("businessImpactAnalysisBia"); }, get desc() { return ui("criticalBusinessProcessesRtoAndRpoTargets"); } },
    { id: 'bcp', get name() { return ui("businessContinuityPlansBcp"); }, get desc() { return ui("disasterRecoveryRunbooksAndCrisisWorkflows"); } },
    { id: 'vendors', get name() { return ui("thirdPartyRiskSupplyChain"); }, get desc() { return ui("criticalVendorAuditsCloudSlasAndCertifications"); } },
    { id: 'harmonization_crosswalk', get name() { return ui("multiFrameworkHarmonization"); }, get desc() { return ui("unifiedControlMappingsAcrossStandards"); } },
    { id: 'ai_agent_governance_pack', get name() { return ui("aiAutomatedSystemsGovernance"); }, get desc() { return ui("autonomousAgentRiskAndGuardrailVerification"); } }
];

export default function BoardSummaryPage() {
    const { id } = useParams<{ id: string }>();
    const [, setLocation] = useLocation();
    const clientId = parseInt(id || '0', 10);

    const [activeTab, setActiveTab] = useState<'dashboard' | 'studio' | 'history'>('dashboard');
    const [selectedPreset, setSelectedPreset] = useState<ReportPreset>(REPORT_PRESETS[0]);
    const [reportTitle, setReportTitle] = useState<string>(REPORT_PRESETS[0].defaultTitle);
    const [selectedSections, setSelectedSections] = useState<string[]>(REPORT_PRESETS[0].sections);
    const [isGeneratingDocx, setIsGeneratingDocx] = useState<boolean>(false);
    const [isGeneratingPdf, setIsGeneratingPdf] = useState<boolean>(false);
    const [previewContent, setPreviewContent] = useState<string | null>(null);

    const { data: metrics, isLoading: loadingMetrics } = trpc.complianceExtensions.getBoardMetrics.useQuery(
        { clientId },
        { enabled: !!clientId }
    );

    const { data: client, isLoading: loadingClient } = trpc.clients.get.useQuery(
        { id: clientId },
        { enabled: !!clientId }
    );

    const { data: reportHistory, refetch: refetchHistory } = trpc.reports.getReportHistory.useQuery(
        { clientId, limit: 15 },
        { enabled: !!clientId }
    );

    const generateReportMutation = trpc.reports.generateProfessionalReport.useMutation();

    const handleSelectPreset = (preset: ReportPreset) => {
        setSelectedPreset(preset);
        setReportTitle(preset.defaultTitle);
        setSelectedSections(preset.sections);
        toast.info(`Loaded "${preset.title}" preset template`);
    };

    const toggleSection = (sectionId: string) => {
        if (selectedSections.includes(sectionId)) {
            if (selectedSections.length === 1) {
                toast.warning(ui("atLeastOneSectionMustBeIncludedIn"));
                return;
            }
            setSelectedSections(selectedSections.filter(s => s !== sectionId));
        } else {
            setSelectedSections([...selectedSections, sectionId]);
        }
    };

    const handleExport = async (format: 'docx' | 'pdf') => {
        if (format === 'docx') setIsGeneratingDocx(true);
        else setIsGeneratingPdf(true);

        try {
            toast.loading(`Compiling ${format.toUpperCase()} report with live database telemetry...`, { id: 'generating-report' });
            
            const result = await generateReportMutation.mutateAsync({
                clientId,
                title: reportTitle,
                format,
                includedSections: selectedSections as any,
                branding: {
                    primaryColor: '0F172A',
                }
            });

            // Convert base64 to downloadable blob
            const byteCharacters = atob(result.pdfBase64);
            const byteNumbers = new Array(byteCharacters.length);
            for (let i = 0; i < byteCharacters.length; i++) {
                byteNumbers[i] = byteCharacters.charCodeAt(i);
            }
            const byteArray = new Uint8Array(byteNumbers);
            const blob = new Blob([byteArray], { type: result.contentType });
            const url = URL.createObjectURL(blob);

            if (format === 'pdf') {
                // Open in new tab for immediate print/view
                window.open(url, '_blank');
            } else {
                // Download file directly
                const a = document.createElement('a');
                a.href = url;
                a.download = result.filename;
                document.body.appendChild(a);
                a.click();
                document.body.removeChild(a);
            }

            URL.revokeObjectURL(url);
            toast.success(ui("reportGeneratedSuccessfully2", { value1: format.toUpperCase() }), { id: 'generating-report' });
            refetchHistory();
        } catch (error: any) {
            console.error("Report generation failed:", error);
            toast.error(ui("reportGenerationFailed", { message: error.message }), { id: 'generating-report' });
        } finally {
            setIsGeneratingDocx(false);
            setIsGeneratingPdf(false);
        }
    };

    if (loadingMetrics || loadingClient) {
        return (
            <DashboardLayout>
                <div className="flex items-center justify-center min-h-[60vh]">
                    <Loader2 className="h-8 w-8 animate-spin text-primary" />
                </div>
            </DashboardLayout>
        );
    }

    if (!metrics || !client) {
        return (
            <DashboardLayout>
                <div className="p-8 text-center text-muted-foreground">
                    {ui("unableToLoadBoardMetricsPleaseEnsureThe")}
                </div>
            </DashboardLayout>
        );
    }

    return (
        <DashboardLayout>
            <div className="space-y-6 pb-20">
                {/* Header Section */}
                <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 bg-card p-6 rounded-2xl border border-border shadow-sm overflow-hidden">
                    <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                            <h1 className="text-2xl sm:text-3xl font-black text-foreground">
                                {ui("executiveReportingBoardCenter")}
                            </h1>
                            <Badge className="bg-brand text-white border-none text-xs font-bold">
                                One-Stop-Shop
                            </Badge>
                        </div>
                        <p className="text-muted-foreground text-sm mt-1 font-medium">
                            {ui("comprehensiveReportingEngineFor")} <span className="text-primary font-bold">{client.name}</span>. Produce consulting-grade DOCX and PDF documents across all compliance domains.
                        </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <Button
                            variant={activeTab === 'dashboard' ? 'default' : 'outline'}
                            onClick={() => setActiveTab('dashboard')}
                            className={cn("font-bold text-xs rounded-xl", activeTab === 'dashboard' ? "bg-primary text-primary-foreground" : "border-border")}
                        >
                            <Activity className="w-3.5 h-3.5 mr-1.5" />
                            {ui("liveBoardDashboard")}
                        </Button>
                        <Button
                            variant={activeTab === 'studio' ? 'default' : 'outline'}
                            onClick={() => setActiveTab('studio')}
                            className={cn("font-bold text-xs rounded-xl", activeTab === 'studio' ? "bg-primary text-primary-foreground shadow-md shadow-indigo-200" : "border-border")}
                        >
                            <FileText className="w-3.5 h-3.5 mr-1.5" />
                            {ui("reportGeneratorStudio")}
                        </Button>
                        <Button
                            variant={activeTab === 'history' ? 'default' : 'outline'}
                            onClick={() => setActiveTab('history')}
                            className={cn("font-bold text-xs rounded-xl", activeTab === 'history' ? "bg-primary text-primary-foreground" : "border-border")}
                        >
                            <Clock className="w-3.5 h-3.5 mr-1.5" />
                            {ui("reportVault")}
                        </Button>
                    </div>
                </div>

                {/* TAB 1: LIVE BOARD DASHBOARD */}
                {activeTab === 'dashboard' && (
                    <div className="space-y-6">
                        {metrics.nis2 && (
                            <Nis2BoardCard clientId={clientId} nis2={metrics.nis2} />
                        )}
                        <DoraBoardCard dora={metrics.dora} />
                        <BoardDashboard 
                            data={metrics} 
                            clientName={client.name} 
                            clientId={clientId}
                            onViewRemediation={() => setLocation(`/clients/${clientId}/implementation`)}
                            onDownloadReport={() => setActiveTab('studio')}
                        />
                    </div>
                )}

                {/* TAB 2: ONE-STOP-SHOP REPORT GENERATOR STUDIO */}
                {activeTab === 'studio' && (
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
                        
                        {/* LEFT COLUMN: PRESETS & CONFIGURATOR */}
                        <div className="lg:col-span-5 space-y-6">
                            
                            {/* 1. Pre-Packaged 1-Click Presets */}
                            <Card className="border-border shadow-md rounded-2xl bg-card overflow-hidden">
                                <CardHeader className="bg-muted border-b border-border p-4">
                                    <CardTitle className="text-sm font-bold text-foreground/80 flex items-center justify-between">
                                        <span className="flex items-center gap-1.5">
                                            <Sparkles className="w-4 h-4 text-amber-500" />
                                            {ui("n1ClickPrePackagedTemplates")}
                                        </span>
                                        <Badge variant="outline" className="text-[10px] font-bold text-primary bg-primary/10 border-primary/20">
                                            {ui("n6Presets")}
                                        </Badge>
                                    </CardTitle>
                                    <CardDescription className="text-xs text-muted-foreground">
                                        {ui("selectAPreConfiguredReportProfileOrCustomize")}
                                    </CardDescription>
                                </CardHeader>
                                <CardContent className="p-3 space-y-2">
                                    {REPORT_PRESETS.map((preset) => {
                                        const Icon = preset.icon;
                                        const isSelected = selectedPreset.id === preset.id;
                                        return (
                                            <button
                                                key={preset.id}
                                                onClick={() => handleSelectPreset(preset)}
                                                className={cn(
                                                    "w-full text-left p-3 rounded-xl border transition-all text-xs flex items-start gap-3",
                                                    isSelected
                                                        ? "bg-primary/10 border-primary/30 shadow-sm ring-1 ring-primary/30"
                                                        : "border-border hover:bg-muted/50 text-foreground/80"
                                                )}
                                            >
                                                <div className={cn("p-2 rounded-xl shrink-0 mt-0.5", preset.bgLight, preset.color)}>
                                                    <Icon className="w-4 h-4" />
                                                </div>
                                                <div className="flex-1 min-w-0">
                                                    <div className="flex items-center justify-between gap-1">
                                                        <span className="font-bold text-foreground truncate">{preset.title}</span>
                                                        <Badge variant="outline" className="text-[9px] px-1.5 py-0 border-none font-bold bg-card text-foreground/80 shrink-0">
                                                            {preset.badge}
                                                        </Badge>
                                                    </div>
                                                    <p className="text-[11px] text-muted-foreground mt-0.5 line-clamp-2 leading-relaxed">
                                                        {preset.description}
                                                    </p>
                                                </div>
                                            </button>
                                        );
                                    })}
                                </CardContent>
                            </Card>

                            {/* 2. Custom Section Builder */}
                            <Card className="border-border shadow-md rounded-2xl bg-card overflow-hidden">
                                <CardHeader className="bg-muted border-b border-border p-4">
                                    <CardTitle className="text-sm font-bold text-foreground/80 flex items-center justify-between">
                                        <span className="flex items-center gap-1.5">
                                            <Layers className="w-4 h-4 text-primary" />
                                            {ui("includedReportSections")}
                                        </span>
                                        <span className="text-xs text-muted-foreground font-medium">
                                            {selectedSections.length} of {AVAILABLE_SECTIONS.length} {ui("common:common.active")}
                                        </span>
                                    </CardTitle>
                                </CardHeader>
                                <CardContent className="p-3 space-y-1.5 max-h-[360px] overflow-y-auto">
                                    {AVAILABLE_SECTIONS.map((sec) => {
                                        const isChecked = selectedSections.includes(sec.id);
                                        return (
                                            <div
                                                key={sec.id}
                                                onClick={() => toggleSection(sec.id)}
                                                className={cn(
                                                    "flex items-start gap-2.5 p-2.5 rounded-xl cursor-pointer transition-all border text-xs",
                                                    isChecked
                                                        ? "bg-indigo-50/90 text-slate-900 border-indigo-300 font-medium shadow-xs"
                                                        : "border-border bg-white hover:bg-slate-50 text-slate-700"
                                                )}
                                            >
                                                <div className={cn(
                                                    "w-4 h-4 rounded border flex items-center justify-center shrink-0 mt-0.5",
                                                    isChecked ? "bg-[#1C4D8D] border-[#1C4D8D] text-white" : "border-slate-300 bg-white"
                                                )}>
                                                    {isChecked && <Check className="w-3 h-3 stroke-[3]" />}
                                                </div>
                                                <div className="min-w-0">
                                                    <div className="font-semibold text-slate-900">{sec.name}</div>
                                                    <div className="text-[11px] text-slate-500 mt-0.5 leading-snug">
                                                        {sec.desc}
                                                    </div>
                                                </div>
                                            </div>
                                        );
                                    })}
                                </CardContent>
                            </Card>

                        </div>

                        {/* RIGHT COLUMN: DOCUMENT PREVIEW & ACTION CONTROLS */}
                        <div className="lg:col-span-7 space-y-6">
                            
                            {/* Document Title & Action Bar */}
                            <Card className="border-border shadow-md rounded-2xl bg-card p-6 space-y-5">
                                <div className="space-y-2">
                                    <label htmlFor="board-summary-report-title" className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                                        {ui("reportTitleHeaderOnDocument")}
                                    </label>
                                    <input
                                        id="board-summary-report-title"
                                        type="text"
                                        aria-label={ui("reportTitleHeaderOnDocument")}
                                        value={reportTitle}
                                        onChange={(e) => setReportTitle(e.target.value)}
                                        className="w-full text-base font-bold text-foreground px-4 py-2.5 rounded-xl border border-border focus:outline-none focus:ring-2 focus:ring-ring"
                                        placeholder={ui("eGExecutiveComplianceCyberPostureBriefing")}
                                    />
                                </div>

                                <div className="p-4 rounded-xl bg-muted border border-border flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                                    <div>
                                        <div className="text-xs font-bold text-foreground/80">{ui("targetAudienceProfile")}</div>
                                        <div className="text-sm font-bold text-primary">{selectedPreset.targetAudience}</div>
                                    </div>
                                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                                        <Button
                                            onClick={() => handleExport('docx')}
                                            disabled={isGeneratingDocx || isGeneratingPdf}
                                            className="bg-[#1C4D8D] hover:bg-[#163d70] text-white font-semibold rounded-xl h-10 px-4 text-xs transition-all shadow-sm flex items-center"
                                        >
                                            {isGeneratingDocx ? (
                                                <Loader2 className="w-3.5 h-3.5 animate-spin mr-1.5" />
                                            ) : (
                                                <Download className="w-3.5 h-3.5 mr-1.5 text-sky-300" />
                                            )}
                                            {ui("exportWordDocx")}
                                        </Button>

                                        <Button
                                            onClick={() => handleExport('pdf')}
                                            disabled={isGeneratingDocx || isGeneratingPdf}
                                            variant="outline"
                                            className="bg-white hover:bg-slate-50 text-slate-900 border-slate-300 font-semibold rounded-xl h-10 px-4 text-xs transition-all shadow-xs flex items-center"
                                        >
                                            {isGeneratingPdf ? (
                                                <Loader2 className="w-3.5 h-3.5 animate-spin mr-1.5" />
                                            ) : (
                                                <Printer className="w-3.5 h-3.5 mr-1.5 text-indigo-600" />
                                            )}
                                            {ui("printPdfView")}
                                        </Button>
                                    </div>
                                </div>
                            </Card>

                            {/* Live Consulting Document Preview Sheet */}
                            <Card className="border-border shadow-xl rounded-2xl bg-card overflow-hidden">
                                <CardHeader className="bg-sidebar text-sidebar-foreground p-6 border-b border-sidebar-border">
                                    <div className="flex items-center justify-between">
                                        <div className="flex items-center gap-2">
                                            <Building className="w-5 h-5 text-sidebar-accent" />
                                            <span className="text-xs font-mono uppercase tracking-widest text-muted-foreground">
                                                {ui("documentPreview")} {client.name.toUpperCase()}
                                            </span>
                                        </div>
                                        <Badge className="bg-sidebar-foreground/10 text-sidebar-foreground border-none text-[10px] font-mono">
                                            {ui("confidential2")}
                                        </Badge>
                                    </div>
                                    <h2 className="text-xl sm:text-2xl font-black text-primary-foreground mt-2">
                                        {reportTitle}
                                    </h2>
                                    <p className="text-xs text-muted-foreground font-mono mt-1">
                                        {ui("generatedByGrcomplianceIntelligenceSuite")} {new Date().toLocaleDateString(accountDateLocale())}
                                    </p>
                                </CardHeader>

                                <CardContent className="p-6 space-y-6 text-foreground/80 bg-muted/30">
                                    
                                    {/* AI Executive Summary Block */}
                                    <div className="p-4 rounded-xl bg-amber-50/80 border-l-4 border-amber-500 space-y-2">
                                        <div className="flex items-center gap-1.5 font-bold text-amber-900 text-xs uppercase tracking-wider">
                                            <Sparkles className="w-4 h-4 text-amber-600" />
                                            {ui("aiExecutiveBriefingKeyTakeaways")}
                                        </div>
                                        <p className="text-xs text-foreground/80 leading-relaxed font-medium">
                                            <strong>{ui("keyTakeaway")}</strong> {client.name} {ui("maintainsAnOverallComplianceReadinessScoreOf")} <strong>{metrics.readinessPercent}%</strong> with <strong>{metrics.frameworkPostures.length}</strong> {ui("activeFrameworksMappedResidualRiskStandsAt")} <strong>{metrics.riskScore}</strong> with <strong>{metrics.criticalGaps}</strong> {ui("criticalItemsRequiringBoardAttention")}
                                        </p>
                                        <div className="text-[11px] text-foreground/80 pt-1">
                                            • <strong>{ui("complianceVelocity2")}</strong> {ui("operatingAt")} {metrics.complianceVelocity}{ui("xExecutionCadence")}<br/>
                                            • <strong>Recommendation:</strong> {ui("directImmediateMitigationTowardIdentifiedHighSeverityFindings")}
                                        </div>
                                    </div>

                                    {/* Live KPI Metric Cards (Real Telemetry — Zero Placeholder Claims) */}
                                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                                        <div className="p-3 rounded-xl bg-white border border-slate-200 shadow-xs">
                                            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">{ui("readiness")}</div>
                                            <div className="text-xl font-black text-[#1C4D8D]">{metrics.readinessPercent}%</div>
                                            <div className="text-[10px] text-slate-500 font-medium">
                                                {metrics.readinessPercent >= 80 ? "Audit-Ready Tier" : metrics.readinessPercent >= 50 ? "Developing Tier" : "Foundational Tier"}
                                            </div>
                                        </div>
                                        <div className="p-3 rounded-xl bg-white border border-slate-200 shadow-xs">
                                            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Risk Exposure</div>
                                            <div className="text-xl font-black text-amber-600">{metrics.riskScore}</div>
                                            <div className="text-[10px] text-slate-500 font-medium">
                                                {metrics.riskScore > 0 ? "Active Register Score" : "Low Exposure"}
                                            </div>
                                        </div>
                                        <div className="p-3 rounded-xl bg-white border border-slate-200 shadow-xs">
                                            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">{ui("criticalGaps")}</div>
                                            <div className="text-xl font-black text-rose-600">{metrics.criticalGaps}</div>
                                            <div className="text-[10px] text-rose-600 font-semibold">
                                                {metrics.criticalGaps > 0 ? "Requires Remediation" : "No Critical Gaps"}
                                            </div>
                                        </div>
                                        <div className="p-3 rounded-xl bg-white border border-slate-200 shadow-xs">
                                            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Missing Evidence</div>
                                            <div className="text-xl font-black text-indigo-600">{metrics.missingEvidenceCount}</div>
                                            <div className="text-[10px] text-slate-500 font-medium">Controls needing proof</div>
                                        </div>
                                    </div>

                                    {/* Live Framework Readiness Mini-Chart Preview */}
                                    {metrics.frameworkPostures && metrics.frameworkPostures.length > 0 && (
                                        <div className="p-4 rounded-xl bg-white border border-slate-200 space-y-2.5">
                                            <div className="flex items-center justify-between text-xs">
                                                <span className="font-bold uppercase tracking-wider text-slate-500 text-[10px]">
                                                    Included Framework Readiness Distribution ({metrics.frameworkPostures.length})
                                                </span>
                                                <span className="text-[10px] text-slate-400">Live telemetry</span>
                                            </div>
                                            <div className="space-y-2">
                                                {metrics.frameworkPostures.slice(0, 6).map((fw: any, i: number) => {
                                                    const pct = Math.max(0, Math.min(100, Number(fw.score || 0)));
                                                    return (
                                                        <div key={`${fw.name}-${i}`} className="space-y-1">
                                                            <div className="flex items-center justify-between text-[11px]">
                                                                <span className="font-semibold text-slate-700 truncate pr-2">{fw.name}</span>
                                                                <span className="font-bold text-slate-900 tabular-nums shrink-0">{pct}%</span>
                                                            </div>
                                                            <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                                                                <div
                                                                    className="h-full rounded-full bg-[#1C4D8D]"
                                                                    style={{ width: pct > 0 ? `${Math.max(pct, 2)}%` : '0%' }}
                                                                />
                                                            </div>
                                                        </div>
                                                    );
                                                })}
                                            </div>
                                        </div>
                                    )}

                                    {/* Outline of Included Sections */}
                                    <div className="space-y-3 pt-1">
                                        <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                                            {ui("documentStructure")} ({selectedSections.length + 1} Consulting Chapters)
                                        </h4>
                                        <div className="divide-y divide-slate-200 bg-white rounded-xl border border-slate-200 overflow-hidden text-xs">
                                            {selectedSections.map((secId, idx) => {
                                                const sec = AVAILABLE_SECTIONS.find(s => s.id === secId);
                                                return (
                                                    <div key={secId} className="p-3 flex items-center justify-between gap-2">
                                                        <div className="flex items-center gap-2 min-w-0">
                                                            <span className="font-mono text-slate-400 font-bold">{idx + 1}.</span>
                                                            <span className="font-semibold text-slate-800 truncate">{sec?.name || secId}</span>
                                                        </div>
                                                        <Badge variant="outline" className="text-[10px] border-slate-200 text-slate-600 shrink-0">
                                                            Executive Synthesis + Data
                                                        </Badge>
                                                    </div>
                                                );
                                            })}
                                            <div className="p-3 flex items-center justify-between gap-2 bg-slate-50/70">
                                                <div className="flex items-center gap-2 min-w-0">
                                                    <span className="font-mono text-slate-400 font-bold">{selectedSections.length + 1}.</span>
                                                    <span className="font-semibold text-slate-800 truncate">30 / 60 / 90-Day Remediation Roadmap &amp; Board Sign-Off</span>
                                                </div>
                                                <Badge variant="outline" className="text-[10px] border-emerald-200 bg-emerald-50 text-emerald-700 shrink-0">
                                                    Included Automatically
                                                </Badge>
                                            </div>
                                        </div>
                                    </div>

                                </CardContent>
                            </Card>

                        </div>

                    </div>
                )}

                {/* TAB 3: REPORT HISTORY & VAULT */}
                {activeTab === 'history' && (
                    <Card className="border-border shadow-md rounded-2xl bg-card overflow-hidden">
                        <CardHeader className="bg-muted border-b border-border p-6 flex flex-row items-center justify-between">
                            <div>
                                <CardTitle className="text-lg font-bold text-foreground flex items-center gap-2">
                                    <Clock className="w-5 h-5 text-primary" />
                                    {ui("generatedReportsVaultAuditTrail")}
                                </CardTitle>
                                <CardDescription className="text-xs text-muted-foreground">
                                    {ui("historicalRecordOfAllExecutiveBriefingsBoardPacks")}
                                </CardDescription>
                            </div>
                            <Button
                                variant="outline"
                                size="sm"
                                onClick={() => refetchHistory()}
                                className="border-border font-bold text-xs"
                            >
                                <RefreshCw className="w-3.5 h-3.5 mr-1.5" />
                                {ui("refreshVault")}
                            </Button>
                        </CardHeader>
                        <CardContent className="p-0">
                            {(!reportHistory || reportHistory.length === 0) ? (
                                <div className="p-12 text-center text-muted-foreground space-y-3">
                                    <FileText className="w-12 h-12 mx-auto text-muted-foreground/60" />
                                    <p className="text-sm font-medium">{ui("noReportsGeneratedYetInTheVault")}</p>
                                    <Button
                                        onClick={() => setActiveTab('studio')}
                                        className="bg-primary hover:bg-primary/90 text-primary-foreground font-bold rounded-xl text-xs"
                                    >
                                        {ui("generateFirstReport")}
                                    </Button>
                                </div>
                            ) : (
                                <div className="divide-y divide-border">
                                    {reportHistory.map((report: any) => (
                                        <div key={report.id} className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-muted/50 transition-colors">
                                            <div className="space-y-1">
                                                <div className="flex items-center gap-2">
                                                    <h4 className="font-bold text-foreground text-sm">{report.title}</h4>
                                                    <Badge variant="outline" className="text-[10px] font-bold bg-muted text-foreground/80 border-none">
                                                        {report.version || 'v1.0'}
                                                    </Badge>
                                                </div>
                                                <div className="flex items-center gap-3 text-xs text-muted-foreground flex-wrap">
                                                    <span className="flex items-center gap-1">
                                                        <Calendar className="w-3.5 h-3.5" />
                                                        {new Date(report.generatedAt).toLocaleString(accountDateLocale())}
                                                    </span>
                                                    <span>•</span>
                                                    <span>{Array.isArray(report.includedSections) ? ui("sections3", { length: report.includedSections.length }) : ui("standardPack")}</span>
                                                </div>
                                            </div>

                                            <div className="flex items-center gap-2">
                                                <Button
                                                    variant="outline"
                                                    size="sm"
                                                    onClick={() => handleExport('docx')}
                                                    className="border-border font-bold text-xs"
                                                >
                                                    <Download className="w-3.5 h-3.5 mr-1 text-sky-600" />
                                                    DOCX
                                                </Button>
                                                <Button
                                                    variant="outline"
                                                    size="sm"
                                                    onClick={() => handleExport('pdf')}
                                                    className="border-border font-bold text-xs"
                                                >
                                                    <Printer className="w-3.5 h-3.5 mr-1 text-primary" />
                                                    PDF
                                                </Button>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </CardContent>
                    </Card>
                )}

                <WeeklyDigestCard clientId={clientId} />

            </div>
        </DashboardLayout>
    );
}

function DoraMetricValue({ value }: { value: number | "not_available" | undefined }) {
    if (value == null || value === "not_available") return <>{ui("doraNotAvailable")}</>;
    return <>{value}</>;
}

function criticalFunctionLine(coverage: any): string | null {
    if (coverage == null || coverage === "not_available" || typeof coverage !== "object") return null;
    if (!coverage.criticalFunctions) return ui("doraCriticalFunctionNone");
    return ui("doraCriticalFunctionDetail", {
        covered: coverage.coveredFunctions ?? 0,
        critical: coverage.criticalFunctions,
    });
}

function reportingLine(section: any): string {
    const reporting = section.majorIctReportingStatus;
    if (reporting == null || reporting === "not_available" || typeof reporting !== "object") return ui("doraNotAvailable");
    if (!section.majorIctIncidents) return ui("doraMajorIctNoMajor");
    return ui("doraMajorIctReportingDetail", {
        overdue: reporting.overdue ?? 0,
        due: reporting.due ?? 0,
        pending: reporting.pending ?? 0,
        submitted: reporting.submitted ?? 0,
    });
}

function DoraBoardCard({ dora }: { dora: any }) {
    const section = dora ?? {};
    const coverage = section.criticalFunctionCoverage;
    const coverageNumber = coverage && typeof coverage === "object" ? coverage.servicesSupporting : coverage;
    return (
        <Card data-testid="dora-board-section">
            <CardHeader>
                <CardTitle>{ui("doraBoardSection")}</CardTitle>
                <CardDescription>{ui("doraBoardSourceNote")}</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
                <div>
                    <p className="text-xs font-semibold uppercase text-muted-foreground">{ui("doraCriticalIctProviders")}</p>
                    <p className="text-2xl font-bold"><DoraMetricValue value={section.criticalIctProviders} /></p>
                </div>
                <div>
                    <p className="text-xs font-semibold uppercase text-muted-foreground">{ui("doraCriticalFunctionCoverage")}</p>
                    <p className="text-2xl font-bold"><DoraMetricValue value={coverageNumber} /></p>
                    <p className="text-sm text-muted-foreground">{criticalFunctionLine(coverage)}</p>
                </div>
                <div data-testid="dora-open-gaps">
                    <p className="text-xs font-semibold uppercase text-muted-foreground">{ui("doraOpenGaps")}</p>
                    <p className="text-2xl font-bold">{typeof section.openDoraGaps === "number" ? section.openDoraGaps : 0}</p>
                    <p className="text-sm text-muted-foreground">{ui(openDoraGapNoteKey(section.openDoraGapSource as DoraGapSource | undefined))}</p>
                </div>
                <div>
                    <p className="text-xs font-semibold uppercase text-muted-foreground">{ui("doraMajorIctIncidents")}</p>
                    <p className="text-2xl font-bold"><DoraMetricValue value={section.majorIctIncidents} /></p>
                    <p className="text-sm text-muted-foreground">{ui("doraMajorIctReportingStatus")}: {reportingLine(section)}</p>
                </div>
            </CardContent>
        </Card>
    );
}

function Nis2BoardCard({ clientId, nis2 }: { clientId: number; nis2: any }) {
    const utils = trpc.useUtils();
    const approve = trpc.nis2Operations.resolutions.save.useMutation({
        onSuccess: () => {
            utils.complianceExtensions.getBoardMetrics.invalidate({ clientId });
            toast.success(ui("approveBoardReport"));
        },
        onError: (error) => toast.error(error.message),
    });
    const resolution = nis2.managementBody?.latestResolution;
    const approved = Boolean(resolution?.approvedBy && resolution?.approvedAt);
    const measures = nis2.measures;
    const incidents = nis2.incidents;
    const training = nis2.managementBody?.training;

    return (
        <Card data-testid="nis2-board-section" className="border-emerald-200">
            <CardHeader>
                <CardTitle>{ui("nis2BoardSection")}</CardTitle>
                <CardDescription>
                    {approved
                        ? ui("approvedByOn", {
                            name: resolution.approvedBy,
                            date: new Date(resolution.approvedAt).toLocaleDateString(accountDateLocale()),
                        })
                        : ui("awaitingManagementApproval")}
                </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-4 md:grid-cols-3">
                <div>
                    <p className="text-xs font-semibold uppercase text-muted-foreground">{ui("art21Measures")}</p>
                    <p className="text-2xl font-bold">{measures?.progress ?? 0}%</p>
                    <p className="text-sm text-muted-foreground">{measures?.implemented ?? 0}/{measures?.total ?? 10}</p>
                </div>
                <div>
                    <p className="text-xs font-semibold uppercase text-muted-foreground">{ui("art23Incidents")}</p>
                    <p className="text-sm text-foreground">{ui("significantIncidents12Months")}: {incidents?.significantLast12Months ?? 0}</p>
                    <p className="text-sm text-foreground">{ui("reportedWithin24h")}: {incidents?.reportedWithin24h ?? 0}</p>
                    <p className="text-sm text-foreground">{ui("reportedWithin72h")}: {incidents?.reportedWithin72h ?? 0}</p>
                    <p className="text-sm text-foreground">{ui("reportedWithinOneMonth")}: {incidents?.reportedWithin1Month ?? 0}</p>
                </div>
                <div className="space-y-2">
                    <p className="text-xs font-semibold uppercase text-muted-foreground">{ui("art20ManagementBody")}</p>
                    <p className="text-sm text-foreground">{ui("boardTrainingCompletion")}: {training?.percent ?? 0}% ({training?.completed ?? 0}/{training?.total ?? 0})</p>
                    <p className="text-sm text-foreground">{ui("latestResolution")}: {resolution?.title || "—"}</p>
                    <Button
                        size="sm"
                        onClick={() => approve.mutate({
                            clientId,
                            id: resolution?.relatedReport === "nis2_board_report" ? resolution.id : undefined,
                            title: resolution?.title || ui("nis2BoardSection"),
                            relatedReport: "nis2_board_report",
                            approveBoardReport: true,
                        })}
                        disabled={approve.isPending}
                    >
                        {ui("approveBoardReport")}
                    </Button>
                </div>
            </CardContent>
        </Card>
    );
}
