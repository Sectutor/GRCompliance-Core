import React from "react";
import { useLocation } from "wouter";
import { trpc } from "@/lib/trpc";
import {
    LayoutDashboard,
    Shield,
    Database,
    Activity,
    AlertTriangle,
    Target,
    FileText,
    Phone,
    FlaskConical,
    GraduationCap,
    CheckCircle2,
    Award,
} from "lucide-react";

export type BCStageKey =
    | "overview"
    | "governance"
    | "processes"
    | "bia"
    | "scenarios"
    | "strategies"
    | "plans"
    | "call-tree"
    | "exercises"
    | "training"
    | "iso22301";

interface BCModuleNavProps {
    clientId: number;
    active: BCStageKey;
}

export function BCModuleNav({ clientId, active }: BCModuleNavProps) {
    const [, setLocation] = useLocation();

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

    const hasGovernance = Boolean(program && (program.programName || program.scopeDescription || program.policyStatement));
    const hasProcesses = (processes?.length || 0) > 0;
    const hasBia = (metrics?.totalBIAs || 0) > 0;
    const hasStrategies = (metrics?.totalStrategies || 0) > 0;
    const hasPlans = (metrics?.totalPlans || 0) > 0;
    const hasExercises = (metrics?.totalExercises || 0) > 0;

    const stages: Array<{
        key: BCStageKey;
        num?: string;
        label: string;
        href: string;
        icon: React.ComponentType<{ className?: string }>;
        done?: boolean;
    }> = [
        {
            key: "overview",
            label: "Overview",
            href: `/clients/${clientId}/business-continuity`,
            icon: LayoutDashboard,
        },
        {
            key: "governance",
            num: "1",
            label: "Governance",
            href: `/clients/${clientId}/business-continuity/governance`,
            icon: Shield,
            done: hasGovernance,
        },
        {
            key: "processes",
            num: "2",
            label: "Processes",
            href: `/clients/${clientId}/business-continuity/processes`,
            icon: Database,
            done: hasProcesses,
        },
        {
            key: "bia",
            num: "3",
            label: "BIA",
            href: `/clients/${clientId}/business-continuity/bia`,
            icon: Activity,
            done: hasBia,
        },
        {
            key: "scenarios",
            num: "4",
            label: "Scenarios",
            href: `/clients/${clientId}/business-continuity/scenarios`,
            icon: AlertTriangle,
        },
        {
            key: "strategies",
            num: "5",
            label: "Strategies",
            href: `/clients/${clientId}/business-continuity/strategies`,
            icon: Target,
            done: hasStrategies,
        },
        {
            key: "plans",
            num: "6",
            label: "Recovery Plans",
            href: `/clients/${clientId}/business-continuity/plans`,
            icon: FileText,
            done: hasPlans,
        },
        {
            key: "call-tree",
            num: "7",
            label: "Call Tree",
            href: `/clients/${clientId}/business-continuity/call-tree`,
            icon: Phone,
        },
        {
            key: "exercises",
            num: "8",
            label: "Exercises",
            href: `/clients/${clientId}/business-continuity/exercises`,
            icon: FlaskConical,
            done: hasExercises,
        },
        {
            key: "training",
            label: "Training",
            href: `/clients/${clientId}/business-continuity/training`,
            icon: GraduationCap,
        },
        {
            key: "iso22301",
            label: "ISO 22301",
            href: `/clients/${clientId}/business-continuity/iso22301`,
            icon: Award,
        },
    ];

    const completedCount = [hasGovernance, hasProcesses, hasBia, hasStrategies, hasPlans, hasExercises].filter(Boolean).length;

    return (
        <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                <div className="flex items-center gap-2">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                        ISO 22301 Business Continuity Lifecycle
                    </span>
                    <span className="inline-flex items-center rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                        {completedCount}/6 core stages active
                    </span>
                </div>
                <span className="text-[11px] text-slate-500">
                    Readiness: <strong className="text-slate-800">{metrics?.readinessScore || 0}%</strong>
                </span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
                {stages.map((stage) => {
                    const isActive = active === stage.key;
                    const Icon = stage.icon;
                    return (
                        <button
                            key={stage.key}
                            type="button"
                            onClick={() => setLocation(stage.href)}
                            className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-all cursor-pointer border ${
                                isActive
                                    ? "bg-[#1C4D8D] text-white border-[#1C4D8D] shadow-xs"
                                    : stage.done
                                    ? "bg-emerald-50/70 text-emerald-900 border-emerald-200 hover:bg-emerald-100/70"
                                    : "bg-slate-50/70 text-slate-700 border-slate-200 hover:bg-slate-100 hover:text-slate-900"
                            }`}
                        >
                            {stage.done && !isActive ? (
                                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                            ) : (
                                <Icon className={`h-3.5 w-3.5 shrink-0 ${isActive ? "text-white" : "text-slate-500"}`} />
                            )}
                            {stage.num && (
                                <span className={`text-[10px] font-bold ${isActive ? "text-blue-200" : "text-slate-400"}`}>
                                    {stage.num}.
                                </span>
                            )}
                            <span>{stage.label}</span>
                        </button>
                    );
                })}
            </div>
        </div>
    );
}
