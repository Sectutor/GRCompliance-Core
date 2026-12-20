import { ui } from "@/i18n/ui";
import { controlStatusLabel } from "@/i18n/enumLabels";

import React, { useState } from "react";
import DashboardLayout from "@/components/DashboardLayout";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@complianceos/ui/ui/card";
import { Button } from "@complianceos/ui/ui/button";
import { Badge } from "@complianceos/ui/ui/badge";
import {
    Shield, BookOpen, CheckCircle2, ListChecks, ArrowRight, Info, ExternalLink, Activity, Clock, AlertCircle, Sparkles, X, Loader2,
    Database, ShieldAlert, AlertTriangle, Lock, Target, Zap, Activity as ActivityIcon, Share2, Users, Layers, ClipboardList, Search, FileText, Settings, Layout, Key, UserCheck, Globe, HardDrive, Smartphone, Cloud, ShieldCheck, Eye
} from "lucide-react";
import { useParams, useLocation } from "wouter";
import { Breadcrumb } from "@/components/Breadcrumb";
import { TECHNICAL_STANDARD_CONTENT } from "./StandardPractices";
import { trpc } from "@/lib/trpc";
import { toast } from "sonner";
import { ScrollArea } from "@complianceos/ui/ui/scroll-area";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@complianceos/ui/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@complianceos/ui/ui/dialog";
import { Label } from "@complianceos/ui/ui/label";
import ReactMarkdown from 'react-markdown';
import { PageGuide } from "@/components/PageGuide";
import { cn } from "@/lib/utils";

const categoryIcons: Record<string, any> = {
    // ISO 27001
    "ISO-MS": ClipboardList,
    "ISO-A.5": Users,
    "ISO-A.6": UserCheck,
    "ISO-A.7": Shield,
    "ISO-A.8": Settings,
    "A.5": Users,
    "A.8": HardDrive,

    // NIST/General
    "GV": Shield,
    "ID": Target,
    "PR": Lock,
    "DE": Eye,
    "RS": Zap,
    "RC": ActivityIcon,

    // SCVS
    "SCVS-V1": Layers,
    "SCVS-V2": Share2,

    // ASVS
    "ASVS-V1": Layout,
    "ASVS-V2": Key,
    "ASVS-V3": ShieldCheck,
    "ASVS-V4": Lock,

    // MASVS
    "MASVS-V1": Smartphone,
    "MASVS-V2": Database,

    // OPENSSF
    "OPENSSF-OSPS": Globe,

    // CCM
    "CCM-V1": Cloud,
};

const categoryColors: Record<string, string> = {
    // ISO 27001
    "ISO-MS": "#3ABEF9",
    "ISO-A.5": "#A78BFA",
    "ISO-A.8": "#60A5FA",
    "A.5": "#A78BFA",
    "A.8": "#60A5FA",

    // NIST
    "GV": "#3ABEF9",
    "ID": "#60A5FA",
    "PR": "#A78BFA",
    "DE": "#FBBF24",
    "RS": "#F87171",
    "RC": "#34D399",

    // SCVS
    "SCVS-V1": "#3ABEF9",
    "SCVS-V2": "#FBBF24",

    // ASVS
    "ASVS-V1": "#3ABEF9",
    "ASVS-V2": "#60A5FA",
    "ASVS-V3": "#A78BFA",
    "ASVS-V4": "#FBBF24",

    // MASVS
    "MASVS-V1": "#FB7185",
    "MASVS-V2": "#3ABEF9",

    // OPENSSF
    "OPENSSF-OSPS": "#2DD4BF",

    // CCM
    "CCM-V1": "#818CF8",
};

const FALLBACK_DOMAIN_COLORS = [
    "#38BDF8", // Sky
    "#60A5FA", // Blue
    "#34D399", // Emerald
    "#2DD4BF", // Teal
    "#A78BFA", // Violet
    "#FBBF24", // Amber
];

const getCategoryMeta = (cat: string, frameworkId?: string) => {
    const normalizedFID = frameworkId?.toUpperCase() || "";

    // Try to find a code like A.5 or V1
    const isoMatch = cat.match(/A\.\d+/);
    const vMatch = cat.match(/V(\d+)/);

    const key = isoMatch ? isoMatch[0] : (vMatch ? `${normalizedFID}-V${vMatch[1]}` : cat);
    const vIndex = vMatch ? Math.max(0, (parseInt(vMatch[1], 10) - 1) % FALLBACK_DOMAIN_COLORS.length) : 0;

    return {
        color: categoryColors[key] || categoryColors[cat] || FALLBACK_DOMAIN_COLORS[vIndex] || "#38BDF8",
        icon: categoryIcons[key] || categoryIcons[cat] || Shield
    };
};

const FrameworkImplementationView: React.FC = () => {
    const { id: clientId, frameworkId } = useParams<{ id: string, frameworkId: string }>();
    const [, setLocation] = useLocation();
    const utils = trpc.useUtils();
    const [selectedPractice, setSelectedPractice] = useState<string | null>(null);

    const normalizedFrameworkSlug = (frameworkId || "").toLowerCase();
    const isAsvs5 = normalizedFrameworkSlug === "asvs5";
    const [asvsTargetLevel, setAsvsTargetLevel] = useState<1 | 2 | 3>(() => {
        if (typeof window === "undefined") return 2;
        const qp = new URLSearchParams(window.location.search).get("level")?.toUpperCase();
        if (qp === "L1" || qp === "1") return 1;
        if (qp === "L2" || qp === "2") return 2;
        if (qp === "L3" || qp === "3") return 3;
        const saved = Number(window.localStorage.getItem(`grc_asvs5_level_${clientId}`));
        return saved === 1 || saved === 2 || saved === 3 ? saved : 2;
    });

    const handleSelectAsvsLevel = (lvl: 1 | 2 | 3) => {
        setAsvsTargetLevel(lvl);
        if (typeof window !== "undefined") {
            window.localStorage.setItem(`grc_asvs5_level_${clientId}`, String(lvl));
        }
    };

    const getControlAsvsLevel = (ctrl: any): 1 | 2 | 3 => {
        const desc = String(ctrl?.description || "");
        if (/^\[L3\]/i.test(desc)) return 3;
        if (/^\[L2\]/i.test(desc)) return 2;
        return 1;
    };
    const frameworkDisplayTitle =
        normalizedFrameworkSlug === "scvs"
            ? "Software Supply Chain (SCVS)"
            : normalizedFrameworkSlug === "openssf"
                ? "OpenSSF Security Hygiene"
                : normalizedFrameworkSlug === "masvs"
                    ? "Mobile AppSec (MASVS)"
                    : normalizedFrameworkSlug === "asvs5"
                        ? "OWASP ASVS 5.0.0 (V1–V17)"
                        : frameworkId?.toUpperCase() || "Standard";

    React.useEffect(() => {
        setSelectedPractice(null);
    }, [frameworkId, clientId]);

    // AI Guidance State
    const [guidanceControl, setGuidanceControl] = useState<any | null>(null);
    const [guidanceContent, setGuidanceContent] = useState<string>("");

    const isAssuranceBridgeFramework = ["scvs", "openssf", "masvs", "asvs5"].includes(normalizedFrameworkSlug);
    const { data: threatBridge } = trpc.frameworks.getAssuranceThreatBridge.useQuery(
        {
            clientId: Number(clientId),
            frameworkId: frameworkId || "",
        },
        {
            enabled: Number(clientId) > 0 && isAssuranceBridgeFramework,
        }
    );

    const launchThreatModelMutation = trpc.frameworks.launchAssuranceThreatModel.useMutation({
        onSuccess: (res: any) => {
            toast.success(`Launched ${frameworkDisplayTitle} Threat Model workbench`);
            setLocation(`/clients/${clientId}/dev/projects/${res.devProjectId}/threat-model/${res.threatModelId}?blueprint=${encodeURIComponent(res.blueprintId)}`);
        },
        onError: (err: any) => {
            toast.error(err?.message || "Failed to launch threat model");
        },
    });

    const getGuidanceMutation = trpc.advisor.getImplementationGuidance.useMutation({
        onSuccess: (data: any) => {
            setGuidanceContent(data.guidance);
        },
        onError: (err: any) => {
            toast.error(ui("failedToGenerateGuidance"));
            console.error(err);
        }
    });

    const handleOpenGuidance = (control: any) => {
        setGuidanceControl(control);
        setGuidanceContent(""); // Clear previous
        getGuidanceMutation.mutate({
            clientId: Number(clientId),
            controlId: control.controlId,
            controlTitle: control.name,
            controlDescription: control.description
        });
    };

    // 1. Fetch live work data for this framework
    const { data: workData, isLoading, isFetching, refetch } = trpc.frameworks.getWorkProcessData.useQuery(
        {
            clientId: Number(clientId),
            frameworkId: frameworkId || ""
        },
        {
            enabled: Number(clientId) > 0 && Boolean(frameworkId),
            refetchOnMount: "always",
        }
    );

    const updateStatus = trpc.clientControls.update.useMutation({
        onSuccess: () => {
            toast.success(ui("controlStatusUpdated"));
            refetch();
            utils.clientControls.list.invalidate();
            utils.compliance.frameworkStats.list.invalidate();
            utils.implementation.getWorkspaceReadiness.invalidate();
        },
        onError: (err: any) => {
            const msg = err?.message || "Failed to update control status.";
            toast.error("Could not update control status", {
                description: msg,
                action: {
                    label: "Attach Evidence",
                    onClick: () => setLocation(`/clients/${clientId}/evidence`),
                },
            });
        },
    });

    // 2. Scope by ASVS 5.0.0 cumulative level (L1 / L2 / L3) & group by category
    const scopedWorkData = React.useMemo(() => {
        if (!workData || !Array.isArray(workData)) return [];
        if (!isAsvs5) return workData;
        return workData.filter((c: any) => getControlAsvsLevel(c) <= asvsTargetLevel);
    }, [workData, isAsvs5, asvsTargetLevel]);

    const groupedControls = React.useMemo(() => {
        return scopedWorkData.reduce((acc: any, curr: any) => {
            const cat = curr?.category || "General";
            if (!acc[cat]) acc[cat] = [];
            acc[cat].push(curr);
            return acc;
        }, {});
    }, [scopedWorkData]);

    const categories = Object.keys(groupedControls).sort((a, b) =>
        a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" })
    );
    const activeCategory = (selectedPractice && groupedControls[selectedPractice]) ? selectedPractice : (categories.length > 0 ? categories[0] : null);
    const activeControls = activeCategory ? (groupedControls[activeCategory] || []) : [];

    // 3. Find Strategic Overlay from StandardPractices.ts
    const getStrategicOverlay = (category: string | undefined) => {
        if (!category) return null;
        const normalizedFID = frameworkId?.toUpperCase() || "";
        const overlays = TECHNICAL_STANDARD_CONTENT[normalizedFID] || [];

        // 1. Try V-pattern (legacy/NIST)
        const match = category.match(/V(\d+):/);
        if (match) {
            const version = match[1];
            const vMatch = overlays.find(o => o.id.includes(`-V${version}`));
            if (vMatch) return vMatch;
        }

        // 2. Try Name Match (ISO and new frameworks)
        // Check if category name is contained within or contains the overlay name
        const nameMatch = overlays.find(o =>
            category.toLowerCase().includes(o.name.toLowerCase().split('(')[0].trim()) ||
            o.name.toLowerCase().includes(category.toLowerCase())
        );

        return nameMatch || null;
    };


    const overlay = getStrategicOverlay(activeCategory ?? undefined);

    if (isLoading) {
        return (
            <DashboardLayout>
                <div className="p-8 flex items-center justify-center min-h-[60vh]">
                    <div className="flex flex-col items-center gap-4">
                        <Activity className="w-12 h-12 text-[#0284c7] animate-pulse" />
                        <p className="text-slate-400 font-bold animate-pulse">{ui("loadingImplementationData")}</p>
                    </div>
                </div>
            </DashboardLayout>
        );
    }

    return (
        <DashboardLayout>
            <div className="p-8 space-y-8">
                <Breadcrumb
                    items={[
                        { label: ui("assurance"), href: `/clients/${clientId}/assurance` },
                        { label: frameworkDisplayTitle }
                    ]}
                />

                <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 bg-white/60 backdrop-blur-xl p-8 rounded-3xl border border-white/40 shadow-premium overflow-hidden relative">
                    <div className="absolute top-0 right-0 w-80 h-80 bg-blue-500/10 rounded-full -mr-40 -mt-40 blur-3xl pointer-events-none" />
                    <div className="absolute bottom-0 left-0 w-64 h-64 bg-emerald-500/10 rounded-full -ml-32 -mb-32 blur-3xl pointer-events-none" />
                    <div className="space-y-4 relative z-10 w-full">
                        <div className="flex items-center gap-5">
                            <div
                                className="p-4 rounded-2xl shadow-lg transition-transform duration-300"
                                style={{ backgroundColor: getCategoryMeta(activeCategory || "", frameworkId).color }}
                            >
                                <Shield className="w-9 h-9 text-black" />
                            </div>
                            <div>
                                <Label className="text-[11px] font-extrabold uppercase tracking-[0.2em] text-[#0284c7]/80 mb-1.5 block leading-none">{ui("implementationPhase")}</Label>
                                <h1 className="text-3xl sm:text-4xl font-black text-slate-900 tracking-tight leading-none mb-2">
                                    {frameworkDisplayTitle} <span className="text-transparent bg-clip-text bg-gradient-to-r from-[#0284c7] to-blue-500">{ui("workProcess")}</span>
                                </h1>
                                <p className="text-slate-500 font-bold text-base max-w-2xl">
                                    {normalizedFrameworkSlug === "scvs"
                                        ? "Software Supply Chain verification (SBOM, build pipelines, package integrity & provenance) — synced directly with your Controls & Evidence Hub."
                                        : ui("dynamicTechnicalImplementationVerification")}
                                </p>
                            </div>
                        </div>
                        {scopedWorkData.length > 0 && (() => {
                            const total = scopedWorkData.length;
                            const impl = scopedWorkData.filter((c: any) => c.status === "implemented").length;
                            const inProg = scopedWorkData.filter((c: any) => c.status === "in_progress").length;
                            const na = scopedWorkData.filter((c: any) => c.status === "not_applicable").length;
                            const denom = Math.max(1, total - na);
                            const pct = Math.round((impl / denom) * 100);
                            return (
                                <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-200/70">
                                    <div className="flex flex-wrap items-center gap-2 text-xs">
                                        <Badge variant="outline" className="bg-emerald-50 text-emerald-700 border-emerald-200 font-bold">
                                            {impl} / {total} Implemented ({pct}%)
                                        </Badge>
                                        <Badge variant="outline" className="bg-amber-50 text-amber-700 border-amber-200 font-semibold">
                                            {inProg} In Progress
                                        </Badge>
                                        {na > 0 && (
                                            <Badge variant="outline" className="bg-slate-100 text-slate-600 border-slate-200">
                                                {na} N/A
                                            </Badge>
                                        )}
                                    </div>
                                    <div className="flex flex-wrap items-center gap-2">
                                        <Button
                                            type="button"
                                            size="sm"
                                            variant="outline"
                                            className="h-8 text-xs rounded-xl bg-white cursor-pointer"
                                            onClick={() => setLocation(`/clients/${clientId}/controls`)}
                                        >
                                            View in Controls <ExternalLink className="ml-1.5 h-3 w-3" />
                                        </Button>
                                        <Button
                                            type="button"
                                            size="sm"
                                            variant="outline"
                                            className="h-8 text-xs rounded-xl bg-white cursor-pointer"
                                            onClick={() => setLocation(`/clients/${clientId}/evidence`)}
                                        >
                                            Attach Evidence <ExternalLink className="ml-1.5 h-3 w-3" />
                                        </Button>
                                    </div>
                                </div>
                            );
                        })()}
                    </div>
                    <div className="relative z-10 p-2">
                        <PageGuide
                            title={ui("frameworkImplementation")}
                            description={ui("interactiveGuideToImplementingTechnicalControls")}
                            rationale={ui("bridgeTheGapBetweenRequirementsAndTechnicalReality")}
                            howToUse={[
                                {
                                    step: ui("selectDomain"),
                                    description: ui("chooseACategoryFromTheSidebarToFocus"),
                                    targetId: "impl-category-sidebar"
                                },
                                {
                                    step: ui("aiGuidance"),
                                    description: ui("clickAiImplementationGuideForTailoredTechnicalAdvice"),
                                    targetId: "impl-ai-button"
                                },
                                {
                                    step: ui("verifyUpdate"),
                                    description: ui("checkStatusInAuditHubAndUpdateThe"),
                                    targetId: "impl-controls-list"
                                }
                            ]}
                            integrations={[
                                { name: ui("navigation:auditHub"), description: ui("directLinkToEvidenceCollection") },
                                { name: "Advisor", description: ui("realTimeAiConsultation") }
                            ]}
                        />
                    </div>
                </div>

                {/* OWASP ASVS 5.0.0 Target Assessment Level Selector (Full-Width Bar) */}
                {isAsvs5 && Array.isArray(workData) && workData.length > 0 && (
                    <div
                        id="asvs5-level-selector"
                        className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 rounded-2xl border border-indigo-200 bg-indigo-50/70 px-5 py-3.5 shadow-xs"
                    >
                        <div className="space-y-0.5">
                            <div className="text-xs font-bold uppercase tracking-wider text-indigo-900">
                                Target OWASP ASVS 5.0.0 Assessment Level
                            </div>
                            <p className="text-xs text-indigo-900/80">
                                {asvsTargetLevel === 1 && "Level 1 (Baseline): Essential opportunistic defenses for all web apps & APIs."}
                                {asvsTargetLevel === 2 && "Level 2 (Standard · L1 + L2): Recommended for SaaS, PII, financial, healthcare & AI-enabled apps."}
                                {asvsTargetLevel === 3 && "Level 3 (High-Assurance · L1 + L2 + L3): Critical infrastructure, regulated finance, defense & high-risk AI."}
                            </p>
                        </div>
                        <div className="inline-flex flex-wrap rounded-xl border border-indigo-200 bg-white p-1 shadow-xs shrink-0 gap-1">
                            {([
                                { lvl: 1 as const, label: "Level 1 · Baseline" },
                                { lvl: 2 as const, label: "Level 2 · Standard" },
                                { lvl: 3 as const, label: "Level 3 · High-Assurance" },
                            ]).map(({ lvl, label }) => {
                                const countForLvl = workData.filter((c: any) => getControlAsvsLevel(c) <= lvl).length;
                                const active = asvsTargetLevel === lvl;
                                return (
                                    <button
                                        key={lvl}
                                        type="button"
                                        onClick={() => handleSelectAsvsLevel(lvl)}
                                        className={cn(
                                            "rounded-lg px-3 py-1.5 text-xs font-semibold transition-all whitespace-nowrap",
                                            active
                                                ? "bg-[#1C4D8D] text-white shadow-xs"
                                                : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                                        )}
                                    >
                                        {label} ({countForLvl})
                                    </button>
                                );
                            })}
                        </div>
                    </div>
                )}

                {isAssuranceBridgeFramework && (
                    <div className="rounded-3xl border border-indigo-200/80 bg-gradient-to-br from-indigo-50/70 via-white to-sky-50/60 p-6 shadow-sm space-y-4">
                        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                            <div>
                                <div className="flex items-center gap-2">
                                    <ShieldAlert className="h-5 w-5 text-indigo-600" />
                                    <h2 className="text-lg font-extrabold text-slate-900">
                                        Threat Modeling, Monitors &amp; Evidence Bridge
                                    </h2>
                                    <Badge variant="outline" className="bg-white text-indigo-700 border-indigo-200 text-[11px]">
                                        {normalizedFrameworkSlug.toUpperCase()} Connected
                                    </Badge>
                                </div>
                                <p className="text-xs text-slate-600 mt-1">
                                    Live synchronization between architectural Threat Models, auto-mapped project controls, automated CI/CD monitors, and verified TM-* evidence artifacts.
                                </p>
                            </div>
                            <div className="flex flex-wrap gap-2">
                                <Button
                                    type="button"
                                    size="sm"
                                    disabled={launchThreatModelMutation.isPending}
                                    onClick={() =>
                                        launchThreatModelMutation.mutate({
                                            clientId: Number(clientId),
                                            frameworkId: frameworkId || "scvs",
                                        })
                                    }
                                    className="bg-[#1C4D8D] hover:bg-[#163d70] text-white text-xs gap-1.5"
                                >
                                    <Zap className="h-3.5 w-3.5" />
                                    {launchThreatModelMutation.isPending
                                        ? "Launching..."
                                        : normalizedFrameworkSlug === "masvs"
                                          ? "Model Mobile App (MASVS)"
                                          : normalizedFrameworkSlug === "asvs5"
                                            ? "Model App Architecture (ASVS 5.0.0)"
                                            : "Model Supply Chain (SCVS / OpenSSF)"}
                                </Button>
                                <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    onClick={() => setLocation(`/clients/${clientId}/dev/projects`)}
                                    className="bg-white text-xs gap-1"
                                >
                                    Threat Models <ArrowRight className="h-3.5 w-3.5" />
                                </Button>
                            </div>
                        </div>

                        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                            <div className="rounded-2xl border border-white/80 bg-white/90 p-3.5 shadow-xs">
                                <p className="text-[11px] font-semibold text-slate-500 uppercase">Matched Architectural Risks</p>
                                <p className="text-2xl font-black text-rose-600 mt-1">{threatBridge?.matchedRisks?.length ?? 0}</p>
                                <p className="text-[11px] text-slate-500">From Threat Modeling &amp; Register</p>
                            </div>
                            <div className="rounded-2xl border border-white/80 bg-white/90 p-3.5 shadow-xs">
                                <p className="text-[11px] font-semibold text-slate-500 uppercase">Mapped Project Controls</p>
                                <p className="text-2xl font-black text-indigo-700 mt-1">{threatBridge?.mappedProjectCount ?? 0}</p>
                                <p className="text-[11px] text-slate-500">Auto-linked to Security / Dev Projects</p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setLocation(`/clients/${clientId}/evidence`)}
                                className="text-left rounded-2xl border border-white/80 bg-white/90 p-3.5 shadow-xs hover:border-emerald-300 transition-colors"
                            >
                                <p className="text-[11px] font-semibold text-slate-500 uppercase">Verified TM-* Evidence</p>
                                <p className="text-2xl font-black text-emerald-700 mt-1">{threatBridge?.tmEvidence?.length ?? 0}</p>
                                <p className="text-[11px] text-slate-500">Diagram snapshots &amp; sign-offs →</p>
                            </button>
                            <button
                                type="button"
                                onClick={() => setLocation(`/clients/${clientId}/monitors`)}
                                className="text-left rounded-2xl border border-white/80 bg-white/90 p-3.5 shadow-xs hover:border-sky-300 transition-colors"
                            >
                                <p className="text-[11px] font-semibold text-slate-500 uppercase">Automated Monitors</p>
                                <p className="text-2xl font-black text-sky-700 mt-1">{threatBridge?.relevantMonitors?.length ?? 0}</p>
                                <p className="text-[11px] text-slate-500">Continuous CI/CD &amp; hygiene checks →</p>
                            </button>
                        </div>

                        {((threatBridge?.matchedRisks?.length ?? 0) > 0 || (threatBridge?.relevantMonitors?.length ?? 0) > 0) && (
                            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 pt-1">
                                {(threatBridge?.matchedRisks?.length ?? 0) > 0 && (
                                    <div className="rounded-2xl border border-slate-200/80 bg-white/90 p-3 space-y-2">
                                        <p className="text-xs font-bold text-slate-800">Open Threat Findings Affecting {normalizedFrameworkSlug.toUpperCase()}</p>
                                        <div className="space-y-1.5 max-h-32 overflow-y-auto pr-1">
                                            {(threatBridge?.matchedRisks || []).slice(0, 6).map((r: any) => (
                                                <div key={r.id} className="flex items-center justify-between gap-2 text-xs rounded-lg border border-slate-100 px-2.5 py-1.5 bg-slate-50/60">
                                                    <span className="truncate font-medium text-slate-800">{r.title}</span>
                                                    <Badge variant="outline" className="text-[10px] shrink-0">
                                                        {r.inherentRisk || "Medium"}
                                                    </Badge>
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                )}
                                {(threatBridge?.relevantMonitors?.length ?? 0) > 0 && (
                                    <div className="rounded-2xl border border-slate-200/80 bg-white/90 p-3 space-y-2">
                                        <p className="text-xs font-bold text-slate-800">Continuous Assurance Monitors</p>
                                        <div className="space-y-1.5 max-h-32 overflow-y-auto pr-1">
                                            {(threatBridge?.relevantMonitors || []).slice(0, 6).map((m: any) => (
                                                <div key={m.id} className="flex items-center justify-between gap-2 text-xs rounded-lg border border-slate-100 px-2.5 py-1.5 bg-slate-50/60">
                                                    <span className="truncate font-medium text-slate-800">{m.name}</span>
                                                    <div className="flex items-center gap-1 shrink-0">
                                                        <Badge variant="outline" className="text-[10px] uppercase">{m.provider}</Badge>
                                                        {m.controlCodes?.[0] && (
                                                            <Badge variant="outline" className="text-[10px] bg-indigo-50 text-indigo-700 border-indigo-200">
                                                                {m.controlCodes[0]}
                                                            </Badge>
                                                        )}
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                )}
                            </div>
                        )}
                    </div>
                )}

                {!isLoading && categories.length === 0 && (
                    <div className="flex flex-col items-center justify-center p-12 text-center space-y-4 bg-slate-50 rounded-3xl border-2 border-dashed border-slate-200">
                        <AlertCircle className="w-12 h-12 text-amber-500" />
                        <div>
                            <h4 className="text-xl font-bold text-slate-700">{ui("frameworkNotConfigured")}</h4>
                            <p className="text-slate-500 max-w-md mx-auto mt-2">
                                {ui("weCouldnTFindAnyControlsForThis")}
                            </p>
                        </div>
                        <Button
                            type="button"
                            className="bg-[#1C4D8D] hover:bg-[#163d70] text-white rounded-xl cursor-pointer"
                            disabled={isFetching}
                            onClick={() => void refetch()}
                        >
                            {isFetching ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                            Load Framework Controls
                        </Button>
                    </div>
                )}

                {categories.length > 0 && (
                    <div className="grid lg:grid-cols-12 gap-8">
                        <div className="lg:col-span-4 space-y-4" id="impl-category-sidebar">
                            <h3 className="text-[11px] font-black text-slate-400 uppercase tracking-widest px-2 drop-shadow-sm">{ui("domainsCategories")}</h3>
                            <ScrollArea className="h-[calc(100vh-350px)] pr-4">
                                <div className="space-y-3">
                                    {categories.map((cat) => {
                                        const meta = getCategoryMeta(cat, frameworkId);
                                        const isActive = activeCategory === cat;
                                        const Icon = meta.icon;

                                        return (
                                            <button
                                                key={cat}
                                                onClick={() => setSelectedPractice(cat)}
                                                className={cn(
                                                    "w-full text-left p-5 rounded-2xl transition-all duration-300 border-2 shadow-sm group relative overflow-hidden",
                                                    isActive
                                                        ? "shadow-xl shadow-blue-500/10 scale-[1.02] border-transparent"
                                                        : "bg-white/80 backdrop-blur-sm border-white/60 text-slate-700 hover:border-blue-300 hover:shadow-md hover:bg-white"
                                                )}
                                                style={isActive ? {
                                                    backgroundColor: meta.color,
                                                    color: "black"
                                                } : {}}
                                            >
                                                {isActive && (
                                                    <div className="absolute inset-0 bg-white/10 w-full h-full animate-shimmer" style={{ backgroundImage: "linear-gradient(90deg, transparent, rgba(255,255,255,0.2), transparent)", transform: "skewX(-20deg)" }} />
                                                )}
                                                <div className="flex justify-between items-start gap-4 relative z-10">
                                                    <div className="flex items-start gap-3.5 flex-1 min-w-0">
                                                        <div className={cn(
                                                            "w-10 h-10 rounded-xl flex items-center justify-center transition-all duration-300 border shrink-0",
                                                            isActive
                                                                ? "bg-black/10 border-black/20 text-black shadow-inner"
                                                                : "bg-slate-50 border-slate-100 text-slate-400 group-hover:border-blue-200 group-hover:text-blue-500"
                                                        )}>
                                                            <Icon className="w-5 h-5" />
                                                        </div>
                                                        <div className="space-y-1 overflow-hidden">
                                                            <h4 className={cn(
                                                                "font-black leading-tight line-clamp-2",
                                                                isActive ? 'text-black' : 'text-slate-800'
                                                            )}>{cat}</h4>
                                                            <div className="flex items-center gap-2">
                                                                <Badge className={cn(
                                                                    "text-[10px] py-0.5 px-2.5 font-bold shadow-sm border-none",
                                                                    isActive ? "bg-black/10 text-black backdrop-blur-md" : "bg-slate-100 text-slate-600"
                                                                )}>
                                                                    {groupedControls[cat].length} {ui("compliance:controls")}
                                                                </Badge>
                                                            </div>
                                                        </div>
                                                    </div>
                                                    <ArrowRight className={cn(
                                                        "w-5 h-5 shrink-0 mt-2.5 transition-transform duration-300",
                                                        isActive ? "translate-x-1 text-black" : "group-hover:translate-x-1 opacity-40 group-hover:text-blue-500 group-hover:opacity-100"
                                                    )} />
                                                </div>
                                            </button>
                                        );
                                    })}
                                </div>
                            </ScrollArea>
                        </div>

                        {/* Content Area */}
                        <div className="lg:col-span-8">
                            {activeCategory ? (
                                <div className="space-y-8 animate-in fade-in slide-in-from-right-4 duration-500">
                                    {/* Strategic Overlay (if exists) */}
                                    {overlay && (
                                        <Card className="border border-white/40 shadow-premium rounded-3xl overflow-hidden bg-white/60 backdrop-blur-xl relative group">
                                            <div className="absolute inset-0 bg-gradient-to-br from-emerald-500/5 to-blue-500/5 opacity-50 pointer-events-none group-hover:opacity-100 transition-opacity duration-500" />
                                            <CardHeader className="p-8 pb-4 relative z-10">
                                                <div className="flex items-center gap-2 mb-3">
                                                    <Badge className="bg-gradient-to-r from-[#0284c7] to-blue-500 text-white border-none font-bold px-3 py-1 uppercase tracking-wider text-[10px] shadow-sm">
                                                        {ui("strategicGuidance")}
                                                    </Badge>
                                                </div>
                                                <CardTitle className="text-3xl font-black text-slate-900 tracking-tight">{overlay.name}</CardTitle>
                                            </CardHeader>
                                            <CardContent className="p-8 pt-0 space-y-6 relative z-10">
                                                <div className="bg-emerald-500/10 rounded-2xl p-6 border border-emerald-500/20 flex gap-5 items-start backdrop-blur-sm shadow-inner group-hover:bg-emerald-500/15 transition-colors">
                                                    <Activity className="w-6 h-6 text-emerald-600 shrink-0 mt-1" />
                                                    <div>
                                                        <h4 className="font-black text-emerald-900 mb-1 tracking-tight">{ui("businessImpact")}</h4>
                                                        <p className="text-emerald-800/90 font-medium leading-relaxed italic text-sm">
                                                            "{overlay.impact}"
                                                        </p>
                                                    </div>
                                                </div>

                                                <div className="grid md:grid-cols-2 gap-6">
                                                    <div className="space-y-4 bg-white/50 p-5 rounded-2xl border border-white focus-within:ring-2 focus-within:ring-[#0284c7]/20 transition-all hover:bg-white/80">
                                                        <h5 className="text-[11px] font-black text-[#0284c7] uppercase tracking-widest flex items-center gap-2">
                                                            <BookOpen className="w-4 h-4" /> {ui("implementationFocus")}
                                                        </h5>
                                                        <ul className="space-y-2.5">
                                                            {overlay.guidance.map((g, i) => (
                                                                <li key={i} className="text-sm text-slate-600 font-medium flex gap-2">
                                                                    <span className="text-[#0284c7]">•</span> {g}
                                                                </li>
                                                            ))}
                                                        </ul>
                                                    </div>
                                                    <div className="space-y-3">
                                                        <h5 className="text-sm font-bold text-slate-400 uppercase tracking-wider flex items-center gap-2">
                                                            <ListChecks className="w-4 h-4" /> {ui("policy:chrome.roadmap")}
                                                        </h5>
                                                        <ul className="space-y-2">
                                                            {overlay.nextSteps.map((s, i) => (
                                                                <li key={i} className="text-sm text-slate-600 font-medium flex gap-2">
                                                                    <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" /> {s}
                                                                </li>
                                                            ))}
                                                        </ul>
                                                    </div>
                                                </div>
                                            </CardContent>
                                        </Card>
                                    )}

                                    {/* Live Controls List */}
                                    <div className="space-y-4">
                                        <h3 className="text-xl font-black text-slate-900 px-2 flex items-center justify-between tracking-tight">
                                            {ui("requirementVerification")}
                                            <span className="text-xs font-bold text-white bg-slate-800 px-3 py-1 rounded-full">{activeControls.length} {ui("found")}</span>
                                        </h3>

                                        {activeControls.map((control: any) => (
                                            <Card key={control.id} className="border-white/40 shadow-premium hover:shadow-xl transition-all duration-300 rounded-3xl bg-white/60 backdrop-blur-xl group hover:-translate-y-1">
                                                <CardContent className="p-6">
                                                    <div className="flex flex-col md:flex-row justify-between gap-6">
                                                        <div className="space-y-3 flex-1">
                                                            <div className="flex items-center gap-3">
                                                                <Badge className="bg-slate-100 text-slate-600 font-mono text-[10px] rounded-md shadow-sm border border-slate-200">
                                                                    {control.controlId}
                                                                </Badge>
                                                                <h4 className="font-extrabold text-slate-900 group-hover:text-[#0284c7] transition-colors">{control.name}</h4>
                                                            </div>
                                                            <p className="text-sm text-slate-600 font-medium leading-relaxed">
                                                                {control.description}
                                                            </p>

                                                            <div className="flex items-center gap-4 pt-4">
                                                                <div className="flex items-center gap-1.5 text-xs font-bold text-slate-400">
                                                                    <Clock className="w-4 h-4" />
                                                                    Status:
                                                                    <Badge className={`ml-1 text-[10px] shadow-sm font-bold border-none ${control.status === 'implemented' ? 'bg-emerald-500 text-white' :
                                                                        control.status === 'in_progress' ? 'bg-amber-400 text-white' :
                                                                            'bg-slate-200 text-slate-600'
                                                                        }`} variant="outline">
                                                                        {controlStatusLabel(control.status)}
                                                                    </Badge>
                                                                </div>
                                                                <div className="flex items-center gap-1.5 text-xs font-bold text-slate-400">
                                                                    <AlertCircle className="w-4 h-4" />
                                                                    Evidence:
                                                                    <span className={(control.evidenceCount || 0) > 0 ? "text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-md" : "text-amber-600 bg-amber-50 px-2 py-0.5 rounded-md"}>
                                                                        {control.evidenceCount || 0} {ui("linked")}
                                                                    </span>
                                                                </div>
                                                            </div>
                                                        </div>

                                                        <div className="flex flex-col gap-3 min-w-[200px]">
                                                            <Select
                                                                value={control.status}
                                                                onValueChange={(val) => updateStatus.mutate({
                                                                    id: control.id,
                                                                    clientId: Number(clientId),
                                                                    status: val as any
                                                                })}
                                                            >
                                                                <SelectTrigger className="w-full rounded-2xl font-bold text-xs h-11 bg-white hover:bg-slate-50 border-slate-200 shadow-sm focus:ring-[#0284c7]/20 transition-all">
                                                                    <SelectValue placeholder={ui("updateStatus")} />
                                                                </SelectTrigger>
                                                                <SelectContent className="rounded-2xl border-slate-200 shadow-xl">
                                                                    <SelectItem value="not_implemented" className="font-medium">{ui("notImplemented2")}</SelectItem>
                                                                    <SelectItem value="in_progress" className="font-medium">{ui("common:common.inProgress")}</SelectItem>
                                                                    <SelectItem value="implemented" className="font-medium">{ui("dashboard:implemented")}</SelectItem>
                                                                    <SelectItem value="not_applicable" className="font-medium">{ui("compliance:status.notApplicable")}</SelectItem>
                                                                </SelectContent>
                                                            </Select>

                                                            <Button
                                                                variant="outline"
                                                                className="w-full rounded-2xl border-slate-200 text-[#0284c7] font-bold text-[11px] uppercase tracking-wider h-11 hover:bg-[#0284c7]/5 hover:border-[#0284c7]/30 shadow-sm transition-all"
                                                                onClick={() => setLocation(`/clients/${clientId}/audit-hub?search=${control.controlId}`)}
                                                            >
                                                                {ui("verifyInAuditHub")}
                                                                <ExternalLink className="w-3.5 h-3.5 ml-2" />
                                                            </Button>

                                                            <Button
                                                                variant="ghost"
                                                                className={`w-full rounded-2xl font-bold text-[11px] uppercase tracking-wider h-11 border transition-all duration-300 shadow-sm
                                                                ${getGuidanceMutation.isLoading && guidanceControl?.id === control.id
                                                                        ? "bg-indigo-100/50 text-indigo-600 border-indigo-200 cursor-wait"
                                                                        : "bg-gradient-to-r hover:from-indigo-50 hover:to-cyan-50 text-indigo-600 border-indigo-100 hover:border-indigo-300"
                                                                    }`}
                                                                onClick={() => handleOpenGuidance(control)}
                                                                disabled={getGuidanceMutation.isLoading}
                                                            >
                                                                {getGuidanceMutation.isLoading && guidanceControl?.id === control.id ? (
                                                                    <>
                                                                        <Loader2 className="w-3.5 h-3.5 mr-2 animate-spin" />
                                                                        {ui("generating")}
                                                                    </>
                                                                ) : (
                                                                    <>
                                                                        <Sparkles className="w-3.5 h-3.5 mr-2 text-indigo-500" />
                                                                        {ui("aiGuidance")}
                                                                    </>
                                                                )}
                                                            </Button>
                                                        </div>
                                                    </div>
                                                </CardContent>
                                            </Card>
                                        ))}
                                    </div>
                                </div>
                            ) : (
                                <div className="h-full flex flex-col items-center justify-center p-12 text-center space-y-4 bg-slate-50 rounded-3xl border-2 border-dashed border-slate-200">
                                    <Info className="w-12 h-12 text-slate-300" />
                                    <div>
                                        <h4 className="text-xl font-bold text-slate-400">{ui("selectACategoryToBegin")}</h4>
                                        <p className="text-slate-400">Select a technical domain from the sidebar to start implementation.</p>
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>
                )}

                {/* AI Guidance Dialog */}
                <Dialog open={!!guidanceControl} onOpenChange={(open) => !open && setGuidanceControl(null)}>
                    <DialogContent className="max-w-3xl max-h-[85vh] overflow-y-auto bg-white/95 backdrop-blur-3xl border-white/50 shadow-2xl rounded-3xl p-8">
                        <DialogHeader>
                            <DialogTitle className="flex items-center gap-3 text-2xl font-black">
                                <div className="p-3 bg-gradient-to-br from-indigo-500 to-cyan-600 rounded-2xl shadow-lg shadow-indigo-500/20">
                                    <Sparkles className="w-6 h-6 text-white" />
                                </div>
                                {ui("implementationGuide")}
                            </DialogTitle>
                            <DialogDescription className="text-slate-500 font-medium text-base ml-1">
                                {ui("aiGeneratedGuidanceTailoredToYourOrganizationS")}
                            </DialogDescription>
                        </DialogHeader>

                        <div className="mt-6 space-y-6">
                            <div className="bg-gradient-to-br from-slate-50 to-white p-6 rounded-2xl border border-slate-200/60 shadow-inner">
                                <h4 className="font-extrabold text-slate-900 mb-2 truncate text-lg pr-4">{guidanceControl?.name}</h4>
                                <p className="text-sm text-slate-600 leading-relaxed font-medium">{guidanceControl?.description}</p>
                            </div>

                            {getGuidanceMutation.isLoading ? (
                                <div className="flex flex-col items-center justify-center py-16 space-y-4">
                                    <div className="relative">
                                        <div className="absolute inset-0 rounded-full blur-xl bg-indigo-500/20 animate-pulse"></div>
                                        <Loader2 className="w-12 h-12 text-indigo-600 animate-spin relative z-10" />
                                    </div>
                                    <p className="text-indigo-600 font-bold animate-pulse">{ui("synthesizingContextualGuidance")}</p>
                                </div>
                            ) : (
                                <div className="prose prose-sm md:prose-base prose-slate max-w-none prose-headings:font-black prose-headings:text-slate-900 prose-a:text-indigo-600 prose-strong:text-slate-800 bg-white p-6 rounded-2xl border border-slate-100 shadow-sm">
                                    <ReactMarkdown>{guidanceContent}</ReactMarkdown>
                                </div>
                            )}
                        </div>

                        <DialogFooter className="mt-8 border-t border-slate-100 pt-6 flex flex-wrap items-center justify-between gap-2 sm:justify-between">
                            <div className="flex flex-wrap items-center gap-2">
                                <Button
                                    type="button"
                                    variant="outline"
                                    disabled={!guidanceContent || getGuidanceMutation.isPending}
                                    onClick={() => {
                                        navigator.clipboard.writeText(guidanceContent);
                                        toast.success("Copied technical playbook to clipboard!");
                                    }}
                                    className="rounded-xl font-semibold text-xs h-10 border-slate-200 cursor-pointer"
                                >
                                    <FileText className="w-3.5 h-3.5 mr-1.5" />
                                    Copy Playbook
                                </Button>
                                <Button
                                    type="button"
                                    className="rounded-xl font-semibold text-xs h-10 bg-[#1C4D8D] hover:bg-[#163d70] text-white cursor-pointer"
                                    onClick={() => {
                                        setGuidanceControl(null);
                                        setLocation(`/clients/${clientId}/evidence`);
                                    }}
                                >
                                    Attach Evidence
                                    <ExternalLink className="w-3.5 h-3.5 ml-1.5" />
                                </Button>
                            </div>
                            <Button
                                variant="outline"
                                onClick={() => setGuidanceControl(null)}
                                className="rounded-xl font-bold h-10 px-6 hover:bg-slate-50 hover:text-slate-900 transition-colors border-slate-200 cursor-pointer"
                            >
                                {ui("closeGuide")}
                            </Button>
                        </DialogFooter>
                    </DialogContent>
                </Dialog>
            </div>
        </DashboardLayout>
    );
};

export default FrameworkImplementationView;
