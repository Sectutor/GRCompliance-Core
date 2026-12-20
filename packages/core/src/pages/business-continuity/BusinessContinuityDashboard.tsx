import { accountDateLocale } from "@/i18n/formatLocale";
import React from "react";
import { useParams, Link, useLocation } from "wouter";
import { trpc } from "@/lib/trpc";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@complianceos/ui/ui/card";
import { Button } from "@complianceos/ui/ui/button";
import { Badge } from "@complianceos/ui/ui/badge";
import {
    Activity,
    Shield,
    FileText,
    AlertTriangle,
    TrendingUp,
    CheckCircle,
    ArrowRight,
    Database,
    BookOpen,
    Layers,
    FlaskConical,
    Clock,
    AlertCircle,
    Sparkles,
} from "lucide-react";
import DashboardLayout from "@/components/DashboardLayout";
import { BCModuleNav } from "@/components/business-continuity/BCModuleNav";
import { BcpResilienceEcosystemHub } from "@/components/business-continuity/BcpResilienceEcosystemHub";
import { RiskHeatMap } from "@/components/RiskHeatMap";
import { PageGuide } from "@/components/PageGuide";
import { Breadcrumb } from "@/components/Breadcrumb";
import { ui } from "@/i18n/ui";

export default function BusinessContinuityDashboard() {
    const params = useParams();
    const [, setLocation] = useLocation();
    const clientId = parseInt(params.id || "0");

    const { data: metrics } = trpc.businessContinuity.getDashboardMetrics.useQuery(
        { clientId },
        { enabled: clientId > 0 }
    );
    const { data: program } = trpc.businessContinuity.program.get.useQuery(
        { clientId },
        { enabled: clientId > 0 }
    );
    const { data: processes } = trpc.businessContinuity.processes.list.useQuery(
        { clientId },
        { enabled: clientId > 0 }
    );
    const { data: bias } = trpc.businessContinuity.bia.list.useQuery(
        { clientId },
        { enabled: clientId > 0 }
    );
    const { data: recentExercises } = trpc.businessContinuity.exercises.listAll.useQuery(
        { clientId },
        { enabled: clientId > 0 }
    );
    const { data: trainingRecords } = trpc.businessContinuity.program.training.list.useQuery(
        { clientId },
        { enabled: clientId > 0 }
    );

    const hasGovernance = Boolean(
        program && (program.programName || program.scopeDescription || program.policyStatement)
    );

    const heatMapData = React.useMemo(() => {
        if (!processes) return [];
        const tierBase: Record<string, number> = {
            "Tier 1": 18,
            "Tier 2": 13,
            "Tier 3": 8,
            "Tier 4": 4,
        };
        return processes.map((p: any) => {
            const tier = p.criticalityTier || "Tier 4";
            const base = tierBase[tier] ?? 6;
            const rtoPenalty = p.rto ? 0 : 4;
            const rpoPenalty = p.rpo ? 0 : 3;
            return {
                id: p.id,
                label: p.name,
                criticality: tier,
                riskScore: Math.min(25, base + rtoPenalty + rpoPenalty),
            };
        });
    }, [processes]);

    const coverageStats = React.useMemo(() => {
        const list = processes || [];
        const total = list.length;
        const withRto = list.filter((p: any) => p.rto).length;
        const withRpo = list.filter((p: any) => p.rpo).length;
        const withMtpd = list.filter((p: any) => p.mtpd).length;
        const withAll = list.filter((p: any) => p.rto && p.rpo && p.mtpd).length;
        const pct = (n: number) => (total > 0 ? Math.round((n / total) * 100) : 0);
        return {
            total,
            withRto,
            withRpo,
            withMtpd,
            withAll,
            rtoPct: pct(withRto),
            rpoPct: pct(withRpo),
            mtpdPct: pct(withMtpd),
            allPct: pct(withAll),
        };
    }, [processes]);

    // Real actionable gaps
    const actionableGaps = React.useMemo(() => {
        const gaps: Array<{
            id: string;
            severity: "high" | "medium" | "low";
            title: string;
            detail: string;
            cta: string;
            href: string;
        }> = [];

        const procList = processes || [];
        const biaProcessIds = new Set((bias || []).map((b: any) => b.processId).filter(Boolean));
        const missingBiaCount = procList.filter((p: any) => !biaProcessIds.has(p.id)).length;
        const missingTargetsCount = procList.filter((p: any) => !p.rto || !p.rpo || !p.mtpd).length;

        if (!hasGovernance) {
            gaps.push({
                id: "governance",
                severity: "high",
                title: "BCM Governance & Scope not established",
                detail: "Define your program charter, scope boundaries, and executive sponsor (ISO 22301 Clause 5).",
                cta: "Configure Governance",
                href: `/clients/${clientId}/business-continuity/governance`,
            });
        }

        if (procList.length === 0) {
            gaps.push({
                id: "processes",
                severity: "high",
                title: "No critical business processes registered",
                detail: "Catalog core business functions and classify them by criticality tier before running BIAs.",
                cta: "Register Processes",
                href: `/clients/${clientId}/business-continuity/processes/new`,
            });
        } else if (missingBiaCount > 0) {
            gaps.push({
                id: "missing-bia",
                severity: "high",
                title: `${missingBiaCount} process${missingBiaCount === 1 ? "" : "es"} missing a Business Impact Analysis`,
                detail: "Assess operational and financial disruption impacts to justify RTO/RPO/MTPD targets.",
                cta: "Review Processes",
                href: `/clients/${clientId}/business-continuity/processes`,
            });
        }

        if (missingTargetsCount > 0) {
            gaps.push({
                id: "missing-targets",
                severity: "medium",
                title: `${missingTargetsCount} process${missingTargetsCount === 1 ? "" : "es"} missing RTO, RPO, or MTPD`,
                detail: "Complete recovery time objectives so recovery plans can be validated against SLAs.",
                cta: "Set Targets",
                href: `/clients/${clientId}/business-continuity/processes`,
            });
        }

        if ((metrics?.totalPlans || 0) === 0) {
            gaps.push({
                id: "plans",
                severity: "medium",
                title: "No Business Continuity Plans created yet",
                detail: "Compile your BIAs, disruptive scenarios, and continuity strategies into an actionable recovery plan.",
                cta: "Build Recovery Plan",
                href: `/clients/${clientId}/business-continuity/plans/new`,
            });
        } else if ((metrics?.approvedPlans || 0) === 0) {
            gaps.push({
                id: "approve-plans",
                severity: "medium",
                title: `${metrics?.totalPlans} draft plan${metrics?.totalPlans === 1 ? "" : "s"} awaiting formal approval`,
                detail: "Management sign-off is required before ISO 22301 certification audits.",
                cta: "Review Plans",
                href: `/clients/${clientId}/business-continuity/plans`,
            });
        }

        if ((metrics?.completedExercises || 0) === 0) {
            gaps.push({
                id: "exercises",
                severity: "low",
                title: "No recovery exercises completed",
                detail: "Schedule a tabletop or failover drill to validate your recovery procedures and call tree.",
                cta: "Schedule Exercise",
                href: `/clients/${clientId}/business-continuity/exercises`,
            });
        }

        return gaps;
    }, [hasGovernance, processes, bias, metrics, clientId]);

    const lifecycleSteps = [
        {
            step: "Stage 1",
            title: ui("governanceScope"),
            desc: ui("charterTeamAndPolicy"),
            link: `/clients/${clientId}/business-continuity/governance`,
            icon: Shield,
            isComplete: hasGovernance,
        },
        {
            step: "Stage 2",
            title: ui("defineProcesses"),
            desc: ui("registerCriticalBusinessFunctions"),
            link: `/clients/${clientId}/business-continuity/processes`,
            icon: Database,
            isComplete: (processes?.length || 0) > 0,
            targetId: "bcm-step-processes",
        },
        {
            step: "Stage 3",
            title: ui("createBia"),
            desc: ui("analyzeImpactAndSetRtoRpos"),
            link: `/clients/${clientId}/business-continuity/bia`,
            icon: Activity,
            isComplete: (metrics?.totalBIAs || 0) > 0,
            targetId: "bcm-step-assess",
        },
        {
            step: "Stage 4",
            title: ui("strategiesScenarios"),
            desc: ui("defineMitigationAndRecoveryStrategies"),
            link: `/clients/${clientId}/business-continuity/scenarios`,
            icon: AlertTriangle,
            isComplete: (metrics?.totalStrategies || 0) > 0,
        },
        {
            step: "Stage 5",
            title: ui("buildPlan"),
            desc: ui("compileBiasAndStrategiesIntoAPlan"),
            link: `/clients/${clientId}/business-continuity/plans/new`,
            icon: Layers,
            isComplete: (metrics?.totalPlans || 0) > 0,
            targetId: "bcm-step-plan",
        },
        {
            step: "Stage 6",
            title: "Approve & Exercise",
            desc: "Sign off plans and validate via tabletop drills",
            link: `/clients/${clientId}/business-continuity/exercises`,
            icon: CheckCircle,
            isComplete: (metrics?.approvedPlans || 0) > 0 && (metrics?.completedExercises || 0) > 0,
        },
    ];

    return (
        <DashboardLayout fullWidth={true}>
            <div className="space-y-6 w-full">
                <BCModuleNav clientId={clientId} active="overview" />

                {/* Header Row */}
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div>
                        <Breadcrumb
                            items={[
                                { label: ui("navigation:clients"), href: "/clients" },
                                { label: ui("navigation:businessContinuity") },
                            ]}
                        />
                        <div className="flex items-center gap-2.5 mt-1">
                            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
                                Business Continuity Management
                            </h1>
                            <Badge variant="outline" className="border-indigo-200 bg-indigo-50 text-indigo-700 text-[11px] font-semibold">
                                ISO 22301
                            </Badge>
                        </div>
                        <p className="text-sm text-muted-foreground mt-0.5">
                            Manage critical business processes, BIAs, recovery plans, emergency call trees, and resilience drills.
                        </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                        <PageGuide
                            title={ui("businessContinuityIso22301")}
                            description={ui("strategizeAssessAndBuildOrganizationalResilienceAgainstDisruptio")}
                            rationale={ui("businessContinuityManagementBcmEnsuresThatYourOrganization")}
                            howToUse={[
                                {
                                    step: ui("defineProcesses"),
                                    description: ui("startByRegisteringAllCriticalBusinessFunctionsAnd"),
                                    targetId: "bcm-step-processes",
                                },
                                {
                                    step: ui("assessBia"),
                                    description: ui("analyzeTheBusinessImpactOfDisruptionsAndSet"),
                                    targetId: "bcm-step-assess",
                                },
                                {
                                    step: ui("strategyPlan"),
                                    description: ui("defineMitigationStrategiesAndCompileThemIntoA"),
                                    targetId: "bcm-step-plan",
                                },
                                {
                                    step: ui("exerciseValidate"),
                                    description: ui("conductRegularDrillsAndExercisesToTestYour"),
                                    targetId: "bcm-exercises-card",
                                },
                            ]}
                            scenarios={[
                                {
                                    title: ui("totalSiteOutage"),
                                    example: ui("yourPrimaryOfficeIsInaccessibleDueToA"),
                                    auditTip: ui("auditorsCheckForScenarioPlausibilityEnsureYourScenarios"),
                                },
                                {
                                    title: ui("criticalDataLoss"),
                                    example: ui("aDatabaseFailureCausesSignificantDataLossCheck"),
                                    auditTip: ui("iso22301RequiresThatMtpdMaximumTolerablePeriod"),
                                },
                            ]}
                            integrations={[
                                { name: ui("compliance:chrome.riskManagement"), description: ui("biaImpactsFeedDirectlyIntoYourOperationalRisk") },
                                { name: ui("governanceReports"), description: ui("bcpReadinessScoresContributeToYourOverallGrc") },
                            ]}
                        />
                        <Link href={`/clients/${clientId}/business-continuity/program-guide`}>
                            <Button variant="outline" size="sm" className="h-9 text-xs">
                                <BookOpen className="w-3.5 h-3.5 mr-1.5" />
                                Program Guide
                            </Button>
                        </Link>
                        <Link href={`/clients/${clientId}/business-continuity/wizard`}>
                            <Button size="sm" className="h-9 text-xs bg-[#1C4D8D] hover:bg-[#163e72] text-white">
                                <Sparkles className="w-3.5 h-3.5 mr-1.5" />
                                Guided BCP Wizard
                            </Button>
                        </Link>
                    </div>
                </div>

                {/* 4 Executive KPI Cards */}
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    <Card
                        className="bg-white border-slate-200 border-t-2 border-t-[#1C4D8D] shadow-xs hover:shadow-sm cursor-pointer transition-all"
                        onClick={() => setLocation(`/clients/${clientId}/business-continuity/iso22301`)}
                    >
                        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                            <CardTitle className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                                {ui("programReadiness")}
                            </CardTitle>
                            <span className="p-1.5 rounded-lg bg-blue-50 text-[#1C4D8D]">
                                <Shield className="h-4 w-4" />
                            </span>
                        </CardHeader>
                        <CardContent>
                            <div className="text-3xl font-bold text-slate-900 tabular-nums">
                                {metrics?.readinessScore || 0}%
                            </div>
                            <p className="text-xs text-slate-500 mt-1">
                                {metrics?.completedBIAs || 0}/{metrics?.totalBIAs || 0} BIAs completed · ISO 22301
                            </p>
                        </CardContent>
                    </Card>

                    <Card
                        className="bg-white border-slate-200 border-t-2 border-t-amber-500 shadow-xs hover:shadow-sm cursor-pointer transition-all"
                        onClick={() => setLocation(`/clients/${clientId}/business-continuity/processes`)}
                    >
                        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                            <CardTitle className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                                Recovery SLA Coverage
                            </CardTitle>
                            <span className="p-1.5 rounded-lg bg-amber-50 text-amber-600">
                                <Clock className="h-4 w-4" />
                            </span>
                        </CardHeader>
                        <CardContent>
                            <div className="text-3xl font-bold text-slate-900 tabular-nums">
                                {coverageStats.allPct}%
                            </div>
                            <p className="text-xs text-slate-500 mt-1">
                                RTO {coverageStats.rtoPct}% · RPO {coverageStats.rpoPct}% · MTPD {coverageStats.mtpdPct}% ({coverageStats.total} processes)
                            </p>
                        </CardContent>
                    </Card>

                    <Card
                        className="bg-white border-slate-200 border-t-2 border-t-emerald-500 shadow-xs hover:shadow-sm cursor-pointer transition-all"
                        onClick={() => setLocation(`/clients/${clientId}/business-continuity/plans`)}
                    >
                        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                            <CardTitle className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                                {ui("planValidation")}
                            </CardTitle>
                            <span className="p-1.5 rounded-lg bg-emerald-50 text-emerald-600">
                                <FileText className="h-4 w-4" />
                            </span>
                        </CardHeader>
                        <CardContent>
                            <div className="text-3xl font-bold text-slate-900 tabular-nums">
                                {metrics?.approvedPlans || 0}
                                <span className="text-base font-normal text-slate-400"> / {metrics?.totalPlans || 0}</span>
                            </div>
                            <p className="text-xs text-slate-500 mt-1">
                                {ui("approvedPlans2")} · {metrics?.testedPlans || 0} {ui("tested")}
                            </p>
                        </CardContent>
                    </Card>

                    <Card
                        id="bcm-exercises-card"
                        className="bg-white border-slate-200 border-t-2 border-t-teal-500 shadow-xs hover:shadow-sm cursor-pointer transition-all"
                        onClick={() => setLocation(`/clients/${clientId}/business-continuity/exercises`)}
                    >
                        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                            <CardTitle className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                                Drills &amp; Staff Training
                            </CardTitle>
                            <span className="p-1.5 rounded-lg bg-teal-50 text-teal-600">
                                <FlaskConical className="h-4 w-4" />
                            </span>
                        </CardHeader>
                        <CardContent>
                            <div className="text-3xl font-bold text-slate-900 tabular-nums">
                                {metrics?.completedExercises || 0}
                                <span className="text-base font-normal text-slate-400"> drills</span>
                            </div>
                            <p className="text-xs text-slate-500 mt-1">
                                {trainingRecords?.length || 0} staff trained
                                {recentExercises?.[0]?.startDate && (
                                    <span> · Last: {new Date(recentExercises[0].startDate).toLocaleDateString(accountDateLocale())}</span>
                                )}
                            </p>
                        </CardContent>
                    </Card>
                </div>

                {/* Live Cross-Module Resilience Ecosystem (Incidents, Risks, Vendor SPOFs, Audit Evidence) */}
                <BcpResilienceEcosystemHub clientId={clientId} />

                {/* 6-Stage ISO 22301 Implementation Stepper */}
                <Card className="bg-white border-slate-200 shadow-xs">
                    <CardHeader className="border-b border-slate-100 py-4">
                        <CardTitle className="text-base font-semibold text-slate-900">
                            {ui("gettingStartedWithBusinessContinuity")}
                        </CardTitle>
                        <CardDescription className="text-xs text-slate-500">
                            Follow the 6-stage ISO 22301 lifecycle — completed stages update automatically from your workspace data.
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="pt-5">
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
                            {lifecycleSteps.map((item, i) => {
                                const Icon = item.icon;
                                return (
                                    <Link key={i} href={item.link}>
                                        <div
                                            id={item.targetId}
                                            className={`group flex flex-col items-start p-3.5 rounded-xl transition-all cursor-pointer h-full border ${
                                                item.isComplete
                                                    ? "bg-emerald-50/40 border-emerald-200 hover:border-emerald-300"
                                                    : "bg-white border-slate-200 hover:border-[#1C4D8D]/40 hover:bg-slate-50/70"
                                            }`}
                                        >
                                            <div className="flex items-center justify-between w-full mb-2.5">
                                                <div
                                                    className={`w-8 h-8 rounded-lg flex items-center justify-center ${
                                                        item.isComplete
                                                            ? "bg-emerald-100 text-emerald-700"
                                                            : "bg-slate-100 text-[#1C4D8D]"
                                                    }`}
                                                >
                                                    <Icon className="w-4 h-4" />
                                                </div>
                                                {item.isComplete ? (
                                                    <Badge className="bg-emerald-100 text-emerald-700 border-0 text-[10px] px-1.5 py-0">
                                                        Done
                                                    </Badge>
                                                ) : (
                                                    <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                                                        {item.step}
                                                    </span>
                                                )}
                                            </div>
                                            <div className="font-semibold text-slate-900 text-sm mb-1">{item.title}</div>
                                            <div className="text-xs text-slate-500 leading-snug">{item.desc}</div>
                                        </div>
                                    </Link>
                                );
                            })}
                        </div>
                    </CardContent>
                </Card>

                {/* Bottom Split: Actionable Gaps + Process Exposure HeatMap */}
                <div className="grid gap-6 lg:grid-cols-2">
                    <Card className="bg-white border-slate-200 shadow-xs">
                        <CardHeader className="border-b border-slate-100 pb-4">
                            <div className="flex items-center justify-between">
                                <div>
                                    <CardTitle className="text-base font-semibold text-slate-900">
                                        Actionable BCM Gaps
                                    </CardTitle>
                                    <CardDescription className="text-xs text-slate-500">
                                        Priority items needed to reach ISO 22301 audit readiness
                                    </CardDescription>
                                </div>
                                <Badge variant="outline" className="text-xs">
                                    {actionableGaps.length} open
                                </Badge>
                            </div>
                        </CardHeader>
                        <CardContent className="pt-4 space-y-3">
                            {actionableGaps.length === 0 ? (
                                <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-6 text-center">
                                    <CheckCircle className="h-8 w-8 text-emerald-600 mx-auto mb-2" />
                                    <p className="text-sm font-semibold text-emerald-900">All core BCM stages are active</p>
                                    <p className="text-xs text-emerald-700 mt-1">
                                        Keep plans reviewed annually and log upcoming tabletop drills.
                                    </p>
                                </div>
                            ) : (
                                actionableGaps.map((gap) => (
                                    <div
                                        key={gap.id}
                                        className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-lg border border-slate-200 p-3.5 hover:bg-slate-50/70 transition-colors"
                                    >
                                        <div className="flex items-start gap-3">
                                            <AlertCircle
                                                className={`h-4 w-4 mt-0.5 shrink-0 ${
                                                    gap.severity === "high"
                                                        ? "text-rose-600"
                                                        : gap.severity === "medium"
                                                        ? "text-amber-600"
                                                        : "text-blue-600"
                                                }`}
                                            />
                                            <div>
                                                <p className="text-sm font-semibold text-slate-900">{gap.title}</p>
                                                <p className="text-xs text-slate-500 mt-0.5">{gap.detail}</p>
                                            </div>
                                        </div>
                                        <Button
                                            size="sm"
                                            variant="outline"
                                            className="h-8 text-xs shrink-0 self-start sm:self-center"
                                            onClick={() => setLocation(gap.href)}
                                        >
                                            {gap.cta}
                                            <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
                                        </Button>
                                    </div>
                                ))
                            )}
                        </CardContent>
                    </Card>

                    <div>
                        <RiskHeatMap
                            data={heatMapData}
                            description={ui("visualDistributionOfProcessCriticalityVsRiskExposure")}
                        />
                    </div>
                </div>
            </div>
        </DashboardLayout>
    );
}
