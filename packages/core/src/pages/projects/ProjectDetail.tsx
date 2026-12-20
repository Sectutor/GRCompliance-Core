import { ui } from "@/i18n/ui";

import React, { useMemo, useState } from "react";
import { Link, useLocation, useParams } from "wouter";
import { toast } from "sonner";
import {
    AlertTriangle,
    ArrowRight,
    ArrowUpRight,
    BarChart3,
    Bot,
    Brain,
    Building2,
    CheckCircle2,
    ChevronLeft,
    ChevronRight,
    Clock,
    FileCheck2,
    FileText,
    FolderKanban,
    GitBranch,
    Link2,
    ListChecks,
    ListTodo,
    Lock,
    Plus,
    Server,
    Shield,
    ShieldAlert,
    Sparkles,
    Target,
} from "lucide-react";
import {
    PolarAngleAxis,
    PolarGrid,
    PolarRadiusAxis,
    Radar,
    RadarChart,
    ResponsiveContainer,
    Tooltip,
} from "recharts";

import DashboardLayout from "@/components/DashboardLayout";
import { Breadcrumb } from "@/components/Breadcrumb";
import { PageGuide } from "@/components/PageGuide";
import { AddRiskAssessmentDialog } from "@/components/risk/AddRiskAssessmentDialog";
import { useClientContext } from "@/contexts/ClientContext";
import { trpc } from "@/lib/trpc";
import { THREAT_METHODOLOGY_CATALOG, ThreatMethodologyId } from "@/lib/threatMethodologies";
import { Button } from "@complianceos/ui/ui/button";
import { Badge } from "@complianceos/ui/ui/badge";
import { Input } from "@complianceos/ui/ui/input";
import { Progress } from "@complianceos/ui/ui/progress";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@complianceos/ui/ui/tabs";
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from "@complianceos/ui/ui/card";

export const ProjectDetail = () => {
    const { selectedClientId } = useClientContext();
    const params = useParams();
    const [, setLocation] = useLocation();
    const projectId = parseInt(params.projectId || "0", 10);
    const clientId = params.clientId ? parseInt(params.clientId, 10) : selectedClientId;

    const [selectedRisk, setSelectedRisk] = useState<any>(null);
    const [isEditOpen, setIsEditOpen] = useState(false);
    const [activeTab, setActiveTab] = useState("overview");
    const [newTaskTitle, setNewTaskTitle] = useState("");
    const [newTaskPriority, setNewTaskPriority] = useState<"low" | "medium" | "high" | "critical">("medium");
    const [selectedModelToLink, setSelectedModelToLink] = useState<string>("");
    const [selectedAppToLink, setSelectedAppToLink] = useState<string>("");
    const [launchMethodology, setLaunchMethodology] = useState<ThreatMethodologyId>("PASTA");

    const { data: project, isPending: projectLoading } = trpc.projects.get.useQuery(
        { id: projectId, clientId: clientId! },
        { enabled: !!projectId && !!clientId }
    );

    const { data: posture, isPending: postureLoading, refetch: refetchPosture } = trpc.projects.getProjectSecurityPosture.useQuery(
        { projectId, clientId: clientId! },
        { enabled: !!projectId && !!clientId }
    );

    const { data: risks, refetch: refetchRisks } = trpc.risks.list.useQuery(
        { clientId: clientId!, projectId, limit: 100 },
        { enabled: !!projectId && !!clientId }
    );

    const { data: ecosystem, refetch: refetchEcosystem } = trpc.projects.getCrossModuleContext.useQuery(
        { clientId: clientId!, projectId },
        { enabled: !!projectId && !!clientId }
    );

    const { data: complianceMappings, refetch: refetchMappings } = trpc.projects.getComplianceMappings.useQuery(
        { projectId },
        { enabled: !!projectId }
    );

    const launchThreatModelMutation = trpc.projects.launchThreatModel.useMutation();
    const linkThreatModelMutation = trpc.projects.linkThreatModel.useMutation();
    const linkDevProjectMutation = trpc.projects.linkDevProject.useMutation();
    const createTaskMutation = trpc.projects.createTask.useMutation();
    const updateTaskStatusMutation = trpc.projects.updateTaskStatus.useMutation();
    const linkControlMutation = trpc.projects.linkControl.useMutation();

    const linkedModels = ecosystem?.threatModels || [];
    const linddunModel = linkedModels.find((m: any) => m.methodology === "LINDDUN");

    const mergedRisks = useMemo(() => {
        const byId = new Map<number, any>();
        for (const r of risks?.items || []) byId.set(r.id, r);
        for (const a of ecosystem?.linkedRiskAssessments || []) {
            if (!byId.has(a.id)) byId.set(a.id, a);
        }
        return Array.from(byId.values());
    }, [risks?.items, ecosystem?.linkedRiskAssessments]);

    const handleLaunchThreatModel = async (
        methodology: ThreatMethodologyId = "STRIDE",
        aiSystemOrOpts?: number | { aiSystemId?: number; blueprintId?: string }
    ) => {
        if (!clientId || !projectId) return;
        const aiSystemId = typeof aiSystemOrOpts === "number" ? aiSystemOrOpts : aiSystemOrOpts?.aiSystemId;
        const blueprintId = typeof aiSystemOrOpts === "object" ? aiSystemOrOpts?.blueprintId : undefined;
        try {
            const res = await launchThreatModelMutation.mutateAsync({
                clientId,
                projectId,
                methodology,
                aiSystemId,
            });
            toast.success(`Launched ${methodology} Threat Model workbench`);
            const params = new URLSearchParams();
            if (aiSystemId) params.set("aiSystemId", String(aiSystemId));
            if (blueprintId) params.set("blueprint", blueprintId);
            const qs = params.toString() ? `?${params.toString()}` : "";
            setLocation(`/clients/${clientId}/dev/projects/${res.devProjectId}/threat-model/${res.threatModelId}${qs}`);
        } catch (err: any) {
            toast.error(err?.message || "Failed to launch threat model");
        }
    };

    const handleLinkExistingModel = async () => {
        if (!clientId || !projectId || !selectedModelToLink) return;
        try {
            await linkThreatModelMutation.mutateAsync({
                clientId,
                projectId,
                threatModelId: Number(selectedModelToLink),
            });
            setSelectedModelToLink("");
            await Promise.all([refetchEcosystem(), refetchPosture(), refetchRisks()]);
            toast.success("Linked Threat Model and synchronized its risks");
        } catch (err: any) {
            toast.error(err?.message || "Failed to link threat model");
        }
    };

    const handleLinkExistingApp = async () => {
        if (!clientId || !projectId || !selectedAppToLink) return;
        try {
            await linkDevProjectMutation.mutateAsync({
                clientId,
                projectId,
                devProjectId: Number(selectedAppToLink),
            });
            setSelectedAppToLink("");
            await Promise.all([refetchEcosystem(), refetchPosture(), refetchRisks()]);
            toast.success("Linked Threat Modeling Application and models");
        } catch (err: any) {
            toast.error(err?.message || "Failed to link application");
        }
    };

    const handleCreateManualTask = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!newTaskTitle.trim() || !clientId) return;
        try {
            await createTaskMutation.mutateAsync({
                clientId,
                projectId,
                title: newTaskTitle.trim(),
                priority: newTaskPriority,
            });
            setNewTaskTitle("");
            refetchEcosystem();
            toast.success("Task added to project remediation queue");
        } catch (err: any) {
            toast.error(err?.message || "Failed to create task");
        }
    };

    const handleCreateTaskFromRisk = async (risk: any) => {
        if (!clientId) return;
        try {
            await createTaskMutation.mutateAsync({
                clientId,
                projectId,
                title: `Remediate Risk: ${risk.title}`,
                description: risk.threatDescription || risk.notes || `Address project risk #${risk.id}`,
                priority: String(risk.inherentRisk || "").toLowerCase().includes("crit")
                    ? "critical"
                    : String(risk.inherentRisk || "").toLowerCase().includes("high")
                      ? "high"
                      : "medium",
            });
            refetchEcosystem();
            toast.success(`Created remediation task for "${risk.title}"`);
        } catch (err: any) {
            toast.error(err?.message || "Failed to create task");
        }
    };

    const handleUpdateTaskStatus = async (taskId: number, status: "backlog" | "todo" | "in_progress" | "review" | "done") => {
        if (!clientId) return;
        try {
            await updateTaskStatusMutation.mutateAsync({ clientId, taskId, status });
            refetchEcosystem();
            toast.success("Task status updated");
        } catch (err: any) {
            toast.error(err?.message || "Failed to update task");
        }
    };

    const handleLinkWorkspaceControl = async (ctrl: any) => {
        if (!clientId) return;
        try {
            await linkControlMutation.mutateAsync({
                clientId,
                projectId,
                clientControlId: ctrl.id,
                controlCode: ctrl.code,
                controlName: ctrl.name,
                framework: ctrl.framework,
                status: "implemented",
            });
            await Promise.all([refetchMappings(), refetchPosture()]);
            toast.success(`Linked control ${ctrl.code} to ${project?.name}`);
        } catch (err: any) {
            toast.error(err?.message || "Failed to link control");
        }
    };

    const handleExportMarkdownReport = () => {
        if (!project) return;
        const lines: string[] = [
            `# Security & Governance Project Report`,
            ``,
            `- **Project:** ${project.name}`,
            `- **Type:** ${project.projectType}`,
            `- **Criticality:** ${project.securityCriticality}`,
            `- **Owner:** ${project.owner || "Unassigned"}`,
            `- **Overall Posture Score:** ${posture?.overallPosture || 0}%`,
            `- **Generated:** ${new Date().toISOString()}`,
            ``,
            `## Linked Threat Models (${linkedModels.length})`,
            ``,
            ...(linkedModels.length > 0
                ? linkedModels.map((m: any) => `- **${m.name}** (${m.methodology || "STRIDE"} · ${m.status})`)
                : [`- No threat models linked yet.`]),
            ``,
            `## Synchronized Risks (${mergedRisks.length})`,
            ``,
            `| Title | Inherent Risk | Residual Risk | Status |`,
            `| --- | --- | --- | --- |`,
            ...mergedRisks.map((r: any) => `| ${String(r.title || "").replace(/\|/g, "/")} | ${r.inherentRisk || "Medium"} | ${r.residualRisk || "—"} | ${r.status || "draft"} |`),
            ``,
            `## Remediation Tasks (${ecosystem?.tasks?.length || 0})`,
            ``,
            ...((ecosystem?.tasks || []).map((t: any) => `- [${t.status === "done" ? "x" : " "}] **${t.title}** (${t.priority || "medium"} · ${t.status})`)),
            ``,
        ];

        const blob = new Blob([lines.join("\n")], { type: "text/markdown;charset=utf-8" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `${project.name.replace(/\s+/g, "_")}_security_report.md`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
        toast.success("Downloaded Security Project Report (.md)");
    };

    if (projectLoading || postureLoading) {
        return (
            <DashboardLayout>
                <div className="flex items-center justify-center min-h-[60vh]">
                    <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
                </div>
            </DashboardLayout>
        );
    }

    if (!project) return <DashboardLayout><div className="p-8 text-slate-500">{ui("projectNotFound")}</div></DashboardLayout>;

    const radarData = posture?.csfStats || [];
    const owaspStats = posture?.owaspStats || [];
    const overallPosture = posture?.overallPosture || 0;

    return (
        <DashboardLayout>
            <div className="min-h-screen bg-slate-50/40">
                <div className="mx-auto max-w-[1440px] space-y-6 p-6 md:p-8">
                    <Breadcrumb
                        items={[
                            { label: "Clients", href: "/clients" },
                            { label: "Security Projects", href: `/clients/${clientId}/projects` },
                            { label: project.name },
                        ]}
                    />

                    {/* Executive Header */}
                    <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                            <div className="flex items-center gap-3 min-w-0">
                                <Button
                                    variant="outline"
                                    size="icon"
                                    onClick={() => setLocation(`/clients/${clientId}/projects`)}
                                    className="rounded-xl shrink-0 border-slate-200"
                                >
                                    <ChevronLeft className="h-5 w-5" />
                                </Button>
                                <div className="flex flex-wrap items-center gap-2 min-w-0">
                                    <h1 className="text-2xl font-bold tracking-tight text-slate-900">{project.name}</h1>
                                    <Badge variant="outline" className="capitalize bg-sky-50 text-[#1C4D8D] border-sky-200">
                                        {project.projectType}
                                    </Badge>
                                    <Badge variant="outline" className="uppercase text-[11px]">
                                        {project.securityCriticality || "medium"}
                                    </Badge>
                                    <Badge variant="outline" className="capitalize text-[11px]">
                                        {project.status || "planning"}
                                    </Badge>
                                </div>
                            </div>

                            <div className="flex flex-wrap gap-2 items-center">
                            <Button
                                id="sec-hub-launch-tm"
                                size="sm"
                                variant="outline"
                                disabled={launchThreatModelMutation.isPending}
                                onClick={() => handleLaunchThreatModel("STRIDE")}
                                className="gap-1.5 border-indigo-200 bg-indigo-50/70 text-indigo-700 hover:bg-indigo-100"
                            >
                                <ShieldAlert className="h-4 w-4" />
                                {launchThreatModelMutation.isPending ? "Launching..." : "Launch Threat Model"}
                            </Button>
                            <Button
                                size="sm"
                                variant="outline"
                                onClick={handleExportMarkdownReport}
                                className="gap-1.5 border-slate-200"
                            >
                                <FileText className="h-4 w-4" />
                                Export Report (.md)
                            </Button>
                            <PageGuide
                                title={`${project.name} — Project Security Hub`}
                                description="Unified governance hub linking organizational security posture, Threat Modeling, Risk Register, Tasks, Controls, and Evidence."
                                rationale="Connects executive project oversight directly to technical AntV X6 threat modeling diagrams, Risk Assessments, Remediation Tasks, and Framework Controls."
                                howToUse={[
                                    {
                                        step: "Launch or Link a Threat Model",
                                        description: "Click Launch Threat Model or open the Threat Modeling tab to draw Trust Boundaries and sync STRIDE/LINDDUN threats into this initiative.",
                                        targetId: "sec-hub-launch-tm",
                                    },
                                    {
                                        step: "Monitor Cross-Module Telemetry",
                                        description: "Track overall posture, synchronized Risk Assessments, open Tasks, Controls Mapped, and TM-* Evidence.",
                                        targetId: "sec-hub-telemetry",
                                    },
                                    {
                                        step: "Perform Risk Assessment",
                                        description: "Document project-specific security or privacy risks directly into the Enterprise Risk Register scoped to this project.",
                                        targetId: "sec-hub-perform-assess",
                                    },
                                    {
                                        step: "Track Remediation & Map Controls",
                                        description: "Use Tasks & Remediation to manage work items and Ecosystem & Controls to link active ISO/SOC 2/NIST controls.",
                                    },
                                ]}
                                scenarios={[
                                    {
                                        title: "Connecting Architecture Threat Modeling to Executive Posture",
                                        example: "Link an application from Threat Modeling or click Launch Threat Model—every committed STRIDE/LINDDUN risk updates this project's Radar & Risk Register automatically.",
                                        auditTip: "Save PNG diagram snapshots (TM-*) inside the Threat Model so Evidence artifacts appear under Ecosystem & Controls.",
                                    },
                                    {
                                        title: "AI & Privacy Project Governance",
                                        example: "For AI/Privacy initiatives, launch a LINDDUN model on the Privacy tab and track NIST CSF & OWASP attack surfaces together.",
                                        auditTip: "Click Export Report (.md) before audit reviews to produce a consolidated posture, risk, and task summary.",
                                    },
                                ]}
                                integrations={[
                                    {
                                        name: "Threat Modeling Workbench",
                                        description: `${linkedModels.length} threat models linked to this initiative.`,
                                        href: `/clients/${clientId}/dev/projects`,
                                    },
                                    {
                                        name: "Enterprise Risk Register",
                                        description: `${mergedRisks.length} project risk assessments synced across the workspace.`,
                                        href: `/clients/${clientId}/risks/assessments`,
                                    },
                                    {
                                        name: "Evidence Repository",
                                        description: `${ecosystem?.projectEvidence?.length ?? 0} verified threat model artifacts stored for audit.`,
                                        href: `/clients/${clientId}/evidence`,
                                    },
                                    {
                                        name: "Compliance Controls",
                                        description: `${complianceMappings?.length ?? 0} workspace controls mapped to this project.`,
                                        href: `/clients/${clientId}/controls`,
                                    },
                                ]}
                            />
                            <Button
                                id="sec-hub-perform-assess"
                                size="sm"
                                onClick={() => {
                                    setSelectedRisk(null);
                                    setIsEditOpen(true);
                                }}
                                className="gap-1.5 bg-[#1C4D8D] hover:bg-[#163d70] text-white"
                            >
                                <Plus className="h-4 w-4" />
                                Perform Assessment
                            </Button>
                            </div>
                        </div>
                        <p className="text-sm text-slate-600">
                            {project.description || "Security and governance initiative hub."}
                        </p>
                    </div>

                    {/* Cross-Module Telemetry Strip */}
                    <div id="sec-hub-telemetry" className="grid grid-cols-2 gap-3 lg:grid-cols-5">
                        <Card className="border-slate-200 bg-white shadow-xs">
                            <CardContent className="p-3.5 flex items-center justify-between">
                                <div>
                                    <p className="text-[11px] font-medium text-slate-500">Overall Posture</p>
                                    <p className="text-xl font-bold text-[#1C4D8D]">{overallPosture}%</p>
                                </div>
                                <BarChart3 className="h-5 w-5 text-[#1C4D8D]" />
                            </CardContent>
                        </Card>
                        <button type="button" onClick={() => setActiveTab("threat-models")} className="text-left">
                            <Card className="border-slate-200 bg-white shadow-xs hover:border-indigo-300 transition-colors cursor-pointer">
                                <CardContent className="p-3.5 flex items-center justify-between">
                                    <div>
                                        <p className="text-[11px] font-medium text-slate-500">Threat Models</p>
                                        <p className="text-xl font-bold text-indigo-700">{linkedModels.length}</p>
                                    </div>
                                    <GitBranch className="h-5 w-5 text-indigo-600" />
                                </CardContent>
                            </Card>
                        </button>
                        <button type="button" onClick={() => setActiveTab("risks")} className="text-left">
                            <Card className="border-slate-200 bg-white shadow-xs hover:border-indigo-300 transition-colors cursor-pointer">
                                <CardContent className="p-3.5 flex items-center justify-between">
                                    <div>
                                        <p className="text-[11px] font-medium text-slate-500">Risk Register Sync</p>
                                        <p className="text-xl font-bold text-amber-700">{mergedRisks.length}</p>
                                    </div>
                                    <Shield className="h-5 w-5 text-amber-600" />
                                </CardContent>
                            </Card>
                        </button>
                        <button type="button" onClick={() => setActiveTab("tasks")} className="text-left">
                            <Card className="border-slate-200 bg-white shadow-xs hover:border-indigo-300 transition-colors cursor-pointer">
                                <CardContent className="p-3.5 flex items-center justify-between">
                                    <div>
                                        <p className="text-[11px] font-medium text-slate-500">Remediation Tasks</p>
                                        <p className="text-xl font-bold text-sky-700">{ecosystem?.tasks?.length ?? 0}</p>
                                    </div>
                                    <ListChecks className="h-5 w-5 text-sky-600" />
                                </CardContent>
                            </Card>
                        </button>
                        <button type="button" onClick={() => setActiveTab("ecosystem")} className="text-left">
                            <Card className="border-slate-200 bg-white shadow-xs hover:border-indigo-300 transition-colors cursor-pointer">
                                <CardContent className="p-3.5 flex items-center justify-between">
                                    <div>
                                        <p className="text-[11px] font-medium text-slate-500">Controls &amp; Evidence</p>
                                        <p className="text-xl font-bold text-emerald-700">
                                            {(complianceMappings?.length ?? 0) + (ecosystem?.projectEvidence?.length ?? 0)}
                                        </p>
                                    </div>
                                    <FileCheck2 className="h-5 w-5 text-emerald-600" />
                                </CardContent>
                            </Card>
                        </button>
                    </div>

                    <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-6">
                        <TabsList className="bg-transparent border-b rounded-none w-full justify-start h-auto p-0 flex-wrap">
                            <TabsTrigger value="overview" className="border-b-2 border-transparent data-[state=active]:border-blue-600 data-[state=active]:shadow-none rounded-none px-2.5 py-2 text-xs sm:text-sm">
                                Overview
                            </TabsTrigger>
                            <TabsTrigger value="threat-models" className="border-b-2 border-transparent data-[state=active]:border-blue-600 data-[state=active]:shadow-none rounded-none px-2.5 py-2 text-xs sm:text-sm">
                                Threat Modeling ({linkedModels.length})
                            </TabsTrigger>
                            <TabsTrigger value="risks" className="border-b-2 border-transparent data-[state=active]:border-blue-600 data-[state=active]:shadow-none rounded-none px-2.5 py-2 text-xs sm:text-sm">
                                Risk Register ({mergedRisks.length})
                            </TabsTrigger>
                            <TabsTrigger value="tasks" className="border-b-2 border-transparent data-[state=active]:border-blue-600 data-[state=active]:shadow-none rounded-none px-2.5 py-2 text-xs sm:text-sm">
                                Tasks ({ecosystem?.tasks?.length ?? 0})
                            </TabsTrigger>
                            <TabsTrigger value="ecosystem" className="border-b-2 border-transparent data-[state=active]:border-blue-600 data-[state=active]:shadow-none rounded-none px-2.5 py-2 text-xs sm:text-sm">
                                Ecosystem &amp; Controls
                            </TabsTrigger>
                            <TabsTrigger value="security" className="border-b-2 border-transparent data-[state=active]:border-blue-600 data-[state=active]:shadow-none rounded-none px-2.5 py-2 text-xs sm:text-sm">
                                NIST &amp; OWASP
                            </TabsTrigger>
                            <TabsTrigger value="privacy" className="border-b-2 border-transparent data-[state=active]:border-blue-600 data-[state=active]:shadow-none rounded-none px-2.5 py-2 text-xs sm:text-sm">
                                Privacy &amp; LINDDUN
                            </TabsTrigger>
                            <TabsTrigger value="ai-governance" className="border-b-2 border-transparent data-[state=active]:border-purple-600 data-[state=active]:text-purple-700 data-[state=active]:shadow-none rounded-none px-2.5 py-2 text-xs sm:text-sm gap-1">
                                <Bot className="h-3.5 w-3.5" />
                                AI &amp; LLM Threats
                            </TabsTrigger>
                        </TabsList>

                        {/* Tab 1: Overview */}
                        <TabsContent value="overview" className="space-y-6">
                            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                                <Card className="lg:col-span-2 shadow-xs border-slate-200 bg-white">
                                    <CardHeader className="flex flex-row items-center justify-between">
                                        <div>
                                            <CardTitle className="text-lg font-bold">Residual Risk &amp; NIST CSF Profile</CardTitle>
                                            <CardDescription>Consolidated security and privacy posture across project assessments and linked Threat Models.</CardDescription>
                                        </div>
                                        <div className="flex gap-2">
                                            <Badge variant="secondary" className="bg-red-50 text-red-700 border-red-100">
                                                {posture?.residualStats?.critical || 0} Critical
                                            </Badge>
                                            <Badge variant="secondary" className="bg-orange-50 text-orange-700 border-orange-100">
                                                {posture?.residualStats?.high || 0} High
                                            </Badge>
                                        </div>
                                    </CardHeader>
                                    <CardContent className="h-[300px]">
                                        <ResponsiveContainer width="100%" height="100%">
                                            <RadarChart cx="50%" cy="50%" outerRadius="80%" data={radarData}>
                                                <PolarGrid stroke="#e2e8f0" />
                                                <PolarAngleAxis dataKey="subject" tick={{ fill: "#64748b", fontSize: 11 }} />
                                                <Radar name="Level" dataKey="A" stroke="#1C4D8D" fill="#3b82f6" fillOpacity={0.45} />
                                                <Tooltip />
                                            </RadarChart>
                                        </ResponsiveContainer>
                                    </CardContent>
                                </Card>

                                <div className="space-y-5">
                                    <Card className="shadow-xs border-slate-200 bg-white">
                                        <CardHeader className="pb-3">
                                            <CardTitle className="text-sm font-bold flex items-center">
                                                <ShieldAlert className="mr-2 h-4 w-4 text-indigo-600" /> Threat Modeling Bridge
                                            </CardTitle>
                                        </CardHeader>
                                        <CardContent className="space-y-3">
                                            <div className="flex justify-between text-sm">
                                                <span className="text-slate-500">Linked Apps</span>
                                                <span className="font-bold">{ecosystem?.linkedDevProjects?.length ?? 0}</span>
                                            </div>
                                            <div className="flex justify-between text-sm">
                                                <span className="text-slate-500">Active Threat Models</span>
                                                <span className="font-bold">{linkedModels.length}</span>
                                            </div>
                                            <Button
                                                variant="outline"
                                                className="w-full text-xs h-9"
                                                onClick={() => setActiveTab("threat-models")}
                                            >
                                                Manage Threat Models
                                            </Button>
                                        </CardContent>
                                    </Card>

                                    <Card className="shadow-xs border-slate-200 bg-white">
                                        <CardHeader className="pb-3">
                                            <CardTitle className="text-sm font-bold flex items-center">
                                                <Lock className="mr-2 h-4 w-4 text-emerald-500" /> Privacy &amp; LINDDUN Health
                                            </CardTitle>
                                        </CardHeader>
                                        <CardContent className="space-y-3">
                                            <div className="flex justify-between items-center text-sm">
                                                <span className="text-slate-500">LINDDUN Analysis</span>
                                                <Badge className={linddunModel ? "bg-emerald-50 text-emerald-700 border-emerald-200" : "bg-slate-50 text-slate-500 border-slate-200"}>
                                                    {linddunModel ? "Linked" : "Pending"}
                                                </Badge>
                                            </div>
                                            <div className="flex justify-between items-center text-sm">
                                                <span className="text-slate-500">Privacy Risks</span>
                                                <span className="font-bold">{posture?.riskStats?.privacyRisks || 0}</span>
                                            </div>
                                            <Button variant="outline" className="w-full text-xs h-9" onClick={() => setActiveTab("privacy")}>
                                                View Privacy Details
                                            </Button>
                                        </CardContent>
                                    </Card>
                                </div>
                            </div>

                            <Card className="shadow-xs border-slate-200 bg-white">
                                <CardHeader className="flex flex-row items-center justify-between">
                                    <CardTitle className="text-lg font-bold">Recent Synchronized Risks</CardTitle>
                                    <Button variant="ghost" size="sm" className="text-[#1C4D8D]" onClick={() => setActiveTab("risks")}>
                                        View Full Register <ArrowUpRight className="ml-1.5 h-4 w-4" />
                                    </Button>
                                </CardHeader>
                                <CardContent>
                                    {mergedRisks.length === 0 ? (
                                        <div className="py-8 text-center text-sm text-slate-500">
                                            No risks linked yet. Perform a risk assessment or launch a Threat Model to populate this register.
                                        </div>
                                    ) : (
                                        <div className="space-y-2">
                                            {mergedRisks.slice(0, 5).map((risk: any) => (
                                                <div
                                                    key={risk.id}
                                                    className="flex items-center justify-between p-3 rounded-xl border border-slate-100 hover:border-blue-200 hover:bg-blue-50/30 transition-all cursor-pointer group"
                                                    onClick={() => {
                                                        setSelectedRisk(risk);
                                                        setIsEditOpen(true);
                                                    }}
                                                >
                                                    <div className="flex items-center gap-3">
                                                        <div
                                                            className={`w-2.5 h-2.5 rounded-full ${
                                                                risk.inherentRisk === "Critical"
                                                                    ? "bg-red-500"
                                                                    : risk.inherentRisk === "High"
                                                                      ? "bg-orange-500"
                                                                      : "bg-yellow-500"
                                                            }`}
                                                        />
                                                        <span className="text-sm font-medium text-slate-700 group-hover:text-blue-700">
                                                            {risk.title}
                                                        </span>
                                                    </div>
                                                    <ChevronRight className="h-4 w-4 text-slate-300 group-hover:text-blue-400" />
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </CardContent>
                            </Card>
                        </TabsContent>

                        {/* Tab 2: Threat Modeling Integration */}
                        <TabsContent value="threat-models" className="space-y-6">
                            <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
                                <Card className="border-slate-200 bg-white shadow-xs">
                                    <CardHeader>
                                        <CardTitle className="text-base">Start or Link Threat Models</CardTitle>
                                        <CardDescription>
                                            Launch an AntV X6 STRIDE/LINDDUN diagram directly for this initiative, or link existing models from the AppSec workbench.
                                        </CardDescription>
                                    </CardHeader>
                                    <CardContent className="space-y-4">
                                        <div className="grid grid-cols-2 gap-2">
                                            <Button
                                                type="button"
                                                disabled={launchThreatModelMutation.isPending}
                                                onClick={() => handleLaunchThreatModel("STRIDE")}
                                                className="h-auto py-2 px-2.5 whitespace-normal text-left justify-start bg-[#1C4D8D] hover:bg-[#163d70] text-white text-xs"
                                            >
                                                <Plus className="mr-1.5 h-3.5 w-3.5 shrink-0" />
                                                <span>New STRIDE</span>
                                            </Button>
                                            <Button
                                                type="button"
                                                variant="outline"
                                                disabled={launchThreatModelMutation.isPending}
                                                onClick={() => handleLaunchThreatModel("LINDDUN")}
                                                className="h-auto py-2 px-2.5 whitespace-normal text-left justify-start text-xs border-emerald-200 text-emerald-700 hover:bg-emerald-50"
                                            >
                                                <Lock className="mr-1.5 h-3.5 w-3.5 shrink-0" />
                                                <span>New LINDDUN</span>
                                            </Button>
                                            <Button
                                                type="button"
                                                variant="outline"
                                                disabled={launchThreatModelMutation.isPending}
                                                onClick={() => handleLaunchThreatModel("OWASP_LLM")}
                                                className="h-auto py-2 px-2.5 whitespace-normal text-left justify-start text-xs border-purple-200 text-purple-700 hover:bg-purple-50"
                                            >
                                                <Bot className="mr-1.5 h-3.5 w-3.5 shrink-0" />
                                                <span>OWASP LLM Top 10</span>
                                            </Button>
                                            <Button
                                                type="button"
                                                variant="outline"
                                                disabled={launchThreatModelMutation.isPending}
                                                onClick={() => handleLaunchThreatModel("OWASP_AGENTIC")}
                                                className="h-auto py-2 px-2.5 whitespace-normal text-left justify-start text-xs border-indigo-200 text-indigo-700 hover:bg-indigo-50"
                                            >
                                                <Sparkles className="mr-1.5 h-3.5 w-3.5 shrink-0" />
                                                <span>Agentic AI (ASI)</span>
                                            </Button>
                                            <Button
                                                type="button"
                                                variant="outline"
                                                disabled={launchThreatModelMutation.isPending}
                                                onClick={() => handleLaunchThreatModel("MITRE_ATLAS")}
                                                className="h-auto py-2 px-2.5 whitespace-normal text-left justify-start text-xs border-amber-200 text-amber-800 hover:bg-amber-50"
                                            >
                                                <Brain className="mr-1.5 h-3.5 w-3.5 shrink-0" />
                                                <span>MITRE ATLAS</span>
                                            </Button>
                                            <Button
                                                type="button"
                                                variant="outline"
                                                disabled={launchThreatModelMutation.isPending}
                                                onClick={() => handleLaunchThreatModel("PASTA")}
                                                className="h-auto py-2 px-2.5 whitespace-normal text-left justify-start text-xs border-sky-200 text-sky-800 hover:bg-sky-50"
                                            >
                                                <Target className="mr-1.5 h-3.5 w-3.5 shrink-0" />
                                                <span>New PASTA</span>
                                            </Button>
                                        </div>

                                        <div className="space-y-2 pt-3 border-t border-slate-100">
                                            <p className="text-xs font-semibold text-slate-700">Launch Any Methodology</p>
                                            <div className="flex gap-2">
                                                <select
                                                    className="flex-1 h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs"
                                                    value={launchMethodology}
                                                    onChange={(e) => setLaunchMethodology(e.target.value as ThreatMethodologyId)}
                                                >
                                                    {THREAT_METHODOLOGY_CATALOG.map((m) => (
                                                        <option key={m.id} value={m.id}>
                                                            {m.name}
                                                        </option>
                                                    ))}
                                                </select>
                                                <Button
                                                    type="button"
                                                    size="sm"
                                                    disabled={launchThreatModelMutation.isPending}
                                                    onClick={() => handleLaunchThreatModel(launchMethodology)}
                                                    className="bg-[#1C4D8D] hover:bg-[#163d70] text-white text-xs shrink-0"
                                                >
                                                    Launch
                                                </Button>
                                            </div>
                                        </div>

                                        {(ecosystem?.availableThreatModels?.length ?? 0) > 0 && (
                                            <div className="space-y-2 pt-3 border-t border-slate-100">
                                                <p className="text-xs font-semibold text-slate-700">Link Existing Threat Model</p>
                                                <div className="flex gap-2">
                                                    <select
                                                        className="flex-1 h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs"
                                                        value={selectedModelToLink}
                                                        onChange={(e) => setSelectedModelToLink(e.target.value)}
                                                    >
                                                        <option value="">Select threat model...</option>
                                                        {ecosystem?.availableThreatModels?.map((m: any) => (
                                                            <option key={m.id} value={String(m.id)}>
                                                                {m.name} ({m.methodology})
                                                            </option>
                                                        ))}
                                                    </select>
                                                    <Button
                                                        type="button"
                                                        size="sm"
                                                        variant="outline"
                                                        disabled={!selectedModelToLink || linkThreatModelMutation.isPending}
                                                        onClick={handleLinkExistingModel}
                                                    >
                                                        Link
                                                    </Button>
                                                </div>
                                            </div>
                                        )}

                                        {(ecosystem?.devProjects?.length ?? 0) > 0 && (
                                            <div className="space-y-2 pt-3 border-t border-slate-100">
                                                <p className="text-xs font-semibold text-slate-700">Link Threat Modeling Application</p>
                                                <div className="flex gap-2">
                                                    <select
                                                        className="flex-1 h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs"
                                                        value={selectedAppToLink}
                                                        onChange={(e) => setSelectedAppToLink(e.target.value)}
                                                    >
                                                        <option value="">Select application...</option>
                                                        {ecosystem?.devProjects?.map((dp: any) => (
                                                            <option key={dp.id} value={String(dp.id)}>
                                                                {dp.name}
                                                            </option>
                                                        ))}
                                                    </select>
                                                    <Button
                                                        type="button"
                                                        size="sm"
                                                        variant="outline"
                                                        disabled={!selectedAppToLink || linkDevProjectMutation.isPending}
                                                        onClick={handleLinkExistingApp}
                                                    >
                                                        Link
                                                    </Button>
                                                </div>
                                            </div>
                                        )}
                                    </CardContent>
                                </Card>

                                <Card className="lg:col-span-2 border-slate-200 bg-white shadow-xs">
                                    <CardHeader className="flex flex-row items-center justify-between">
                                        <div>
                                            <CardTitle className="text-base">Linked Threat Models ({linkedModels.length})</CardTitle>
                                            <CardDescription>Architecture models synchronized into this Security Project&apos;s posture &amp; risk register.</CardDescription>
                                        </div>
                                        <Link href={`/clients/${clientId}/dev/projects`}>
                                            <Button variant="outline" size="sm" className="gap-1.5 text-xs">
                                                All Threat Modeling Apps
                                                <ArrowRight className="h-3.5 w-3.5" />
                                            </Button>
                                        </Link>
                                    </CardHeader>
                                    <CardContent className="space-y-3">
                                        {linkedModels.length === 0 ? (
                                            <div className="rounded-xl border-2 border-dashed border-slate-200 py-12 text-center text-sm text-slate-500">
                                                No threat models linked yet. Click <strong>New STRIDE</strong> or link an existing Threat Model on the left.
                                            </div>
                                        ) : (
                                            linkedModels.map((model: any) => (
                                                <div key={model.id} className="flex flex-col gap-3 rounded-xl border border-slate-200 p-4 sm:flex-row sm:items-center sm:justify-between hover:border-indigo-300 transition-colors">
                                                    <div className="space-y-1">
                                                        <div className="flex flex-wrap items-center gap-2">
                                                            <span className="font-semibold text-slate-900">{model.name}</span>
                                                            <Badge variant="outline" className="text-[11px] bg-indigo-50 text-indigo-700 border-indigo-200">
                                                                {model.methodology || "STRIDE"}
                                                            </Badge>
                                                            <Badge variant="outline" className="text-[11px] capitalize">
                                                                {model.status || "active"}
                                                            </Badge>
                                                        </div>
                                                        <p className="text-xs text-slate-500">
                                                            Evidence Code: <span className="font-mono">TM-{model.id}</span>
                                                        </p>
                                                    </div>
                                                    <div className="flex items-center gap-2 shrink-0">
                                                        <Link href={`/clients/${clientId}/dev/projects/${model.devProjectId || projectId}/threat-model/${model.id}`}>
                                                            <Button size="sm" className="bg-[#1C4D8D] hover:bg-[#163d70] text-white text-xs">
                                                                Open AntV X6 Canvas
                                                            </Button>
                                                        </Link>
                                                    </div>
                                                </div>
                                            ))
                                        )}
                                    </CardContent>
                                </Card>
                            </div>
                        </TabsContent>

                        {/* Tab 3: Risk Register */}
                        <TabsContent value="risks" className="space-y-6">
                            <Card className="shadow-xs border-slate-200 bg-white">
                                <CardHeader className="flex flex-row items-center justify-between border-b border-slate-100 pb-4">
                                    <div>
                                        <CardTitle className="text-xl font-bold">Project Risk Register ({mergedRisks.length})</CardTitle>
                                        <CardDescription>Unified view of direct project assessments and risks committed from linked Threat Models.</CardDescription>
                                    </div>
                                    <Button
                                        className="bg-[#1C4D8D] hover:bg-[#163d70] text-white rounded-xl"
                                        onClick={() => {
                                            setSelectedRisk(null);
                                            setIsEditOpen(true);
                                        }}
                                    >
                                        <Plus className="mr-2 h-4 w-4" /> Add Risk Entry
                                    </Button>
                                </CardHeader>
                                <CardContent className="p-0">
                                    <div className="divide-y divide-slate-100">
                                        {mergedRisks.length === 0 ? (
                                            <div className="text-center py-16 text-slate-400 italic">No risks documented for this project yet.</div>
                                        ) : (
                                            mergedRisks.map((risk: any) => (
                                                <div
                                                    key={risk.id}
                                                    className="flex items-center justify-between p-4 hover:bg-slate-50 transition-colors cursor-pointer group"
                                                    onClick={() => {
                                                        setSelectedRisk(risk);
                                                        setIsEditOpen(true);
                                                    }}
                                                >
                                                    <div className="flex items-center gap-4 min-w-0">
                                                        <div
                                                            className={`w-3 h-3 rounded-full shrink-0 ${
                                                                risk.inherentRisk === "Critical"
                                                                    ? "bg-red-500"
                                                                    : risk.inherentRisk === "High"
                                                                      ? "bg-orange-500"
                                                                      : risk.inherentRisk === "Medium"
                                                                        ? "bg-yellow-500"
                                                                        : "bg-blue-500"
                                                            }`}
                                                        />
                                                        <div className="min-w-0">
                                                            <div className="font-semibold text-slate-900 group-hover:text-blue-600 truncate">
                                                                {risk.title}
                                                            </div>
                                                            <div className="flex flex-wrap gap-2 mt-1">
                                                                <span className="text-xs text-slate-500 flex items-center">
                                                                    <Clock className="w-3 h-3 mr-1" /> {risk.status || "draft"}
                                                                </span>
                                                                {risk.privacyImpact && (
                                                                    <Badge variant="outline" className="text-[10px] bg-emerald-50 text-emerald-700 border-emerald-200">
                                                                        Privacy
                                                                    </Badge>
                                                                )}
                                                                {risk.owaspCategory && (
                                                                    <Badge variant="outline" className="text-[10px] bg-orange-50 text-orange-700 border-orange-200">
                                                                        {risk.owaspCategory}
                                                                    </Badge>
                                                                )}
                                                            </div>
                                                        </div>
                                                    </div>
                                                    <div className="flex items-center gap-3 shrink-0">
                                                        <Button
                                                            type="button"
                                                            size="sm"
                                                            variant="ghost"
                                                            title="Create remediation task"
                                                            onClick={(e) => {
                                                                e.stopPropagation();
                                                                handleCreateTaskFromRisk(risk);
                                                            }}
                                                        >
                                                            <ListTodo className="h-4 w-4 text-sky-600" />
                                                        </Button>
                                                        <div className="text-right hidden sm:block">
                                                            <div className="text-xs font-bold text-slate-900">
                                                                Inherent: {risk.inherentRisk || risk.inherentScore || "—"}
                                                            </div>
                                                            <div className="text-[10px] text-slate-400">
                                                                Residual: {risk.residualRisk || risk.residualScore || "—"}
                                                            </div>
                                                        </div>
                                                        <ChevronRight className="h-4 w-4 text-slate-300" />
                                                    </div>
                                                </div>
                                            ))
                                        )}
                                    </div>
                                </CardContent>
                            </Card>
                        </TabsContent>

                        {/* Tab 4: Tasks & Remediation */}
                        <TabsContent value="tasks" className="space-y-6">
                            <Card className="border-slate-200 bg-white shadow-xs">
                                <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                                    <div>
                                        <CardTitle>Project Remediation &amp; Governance Tasks</CardTitle>
                                        <CardDescription>Action items tracked across this Security Project and any linked Threat Modeling applications.</CardDescription>
                                    </div>
                                    <Link href={`/clients/${clientId}/dev/projects`}>
                                        <Button variant="outline" size="sm" className="gap-1.5">
                                            <ShieldAlert className="h-4 w-4" />
                                            Threat Modeling Hub
                                        </Button>
                                    </Link>
                                </CardHeader>
                                <CardContent className="space-y-4">
                                    <form onSubmit={handleCreateManualTask} className="flex flex-col gap-2 sm:flex-row">
                                        <Input
                                            placeholder="Add governance or remediation task (e.g., Complete DPIA & vendor SOC 2 sign-off)..."
                                            value={newTaskTitle}
                                            onChange={(e) => setNewTaskTitle(e.target.value)}
                                            className="flex-1"
                                        />
                                        <select
                                            className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm"
                                            value={newTaskPriority}
                                            onChange={(e) => setNewTaskPriority(e.target.value as any)}
                                        >
                                            <option value="low">Low Priority</option>
                                            <option value="medium">Medium Priority</option>
                                            <option value="high">High Priority</option>
                                            <option value="critical">Critical Priority</option>
                                        </select>
                                        <Button type="submit" disabled={createTaskMutation.isPending || !newTaskTitle.trim()} className="bg-[#1C4D8D] hover:bg-[#163d70] text-white">
                                            Add Task
                                        </Button>
                                    </form>

                                    <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                                        {(ecosystem?.tasks || []).map((task: any) => (
                                            <div key={task.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                                                <div className="space-y-1">
                                                    <div className="flex items-center gap-2">
                                                        <span className={`font-medium text-sm ${task.status === "done" ? "line-through text-slate-400" : "text-slate-900"}`}>
                                                            {task.title}
                                                        </span>
                                                        <Badge variant="outline" className="text-[11px] capitalize">
                                                            {task.priority || "medium"}
                                                        </Badge>
                                                    </div>
                                                    {task.description && (
                                                        <p className="text-xs text-slate-500 line-clamp-2">{task.description}</p>
                                                    )}
                                                </div>
                                                <select
                                                    className="h-8 rounded-md border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700"
                                                    value={task.status || "todo"}
                                                    onChange={(e) => handleUpdateTaskStatus(task.id, e.target.value as any)}
                                                >
                                                    <option value="todo">To Do</option>
                                                    <option value="in_progress">In Progress</option>
                                                    <option value="review">In Review</option>
                                                    <option value="done">Done</option>
                                                </select>
                                            </div>
                                        ))}
                                        {(!ecosystem?.tasks || ecosystem.tasks.length === 0) && (
                                            <div className="py-10 text-center text-sm text-slate-500">
                                                No tasks created for this project yet. Add one above or create from any Risk Register row.
                                            </div>
                                        )}
                                    </div>
                                </CardContent>
                            </Card>
                        </TabsContent>

                        {/* Tab 5: Ecosystem & Controls */}
                        <TabsContent value="ecosystem" className="space-y-6">
                            <Card className="border-indigo-100 bg-gradient-to-r from-indigo-50/40 via-white to-sky-50/40 shadow-xs">
                                <CardHeader className="pb-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                                    <div>
                                        <CardTitle className="text-base">AppSec Assurance Integration (SCVS · OpenSSF · MASVS)</CardTitle>
                                        <CardDescription>
                                            Live control implementation &amp; continuous CI/CD monitors synchronized with Threat Modeling.
                                        </CardDescription>
                                    </div>
                                    <div className="flex flex-wrap gap-2">
                                        <Button
                                            type="button"
                                            size="sm"
                                            variant="outline"
                                            disabled={launchThreatModelMutation.isPending}
                                            onClick={() => handleLaunchThreatModel("STRIDE", { blueprintId: "mobile-app-masvs" })}
                                            className="h-8 text-xs bg-white border-rose-200 text-rose-700 hover:bg-rose-50"
                                        >
                                            Model Mobile (MASVS)
                                        </Button>
                                        <Button
                                            type="button"
                                            size="sm"
                                            variant="outline"
                                            disabled={launchThreatModelMutation.isPending}
                                            onClick={() => handleLaunchThreatModel("MITRE_ATTACK", { blueprintId: "supply-chain-scvs-openssf" })}
                                            className="h-8 text-xs bg-white border-indigo-200 text-indigo-700 hover:bg-indigo-50"
                                        >
                                            Model Supply Chain (SCVS)
                                        </Button>
                                    </div>
                                </CardHeader>
                                <CardContent className="grid grid-cols-1 md:grid-cols-3 gap-3">
                                    {[
                                        {
                                            slug: "scvs",
                                            title: "Software Supply Chain (SCVS)",
                                            subtitle: `${ecosystem?.scvsMonitors?.length ?? 0} automated CI/CD monitors linked`,
                                            href: `/clients/${clientId}/assurance/scvs`,
                                            barColor: "bg-sky-600",
                                        },
                                        {
                                            slug: "openssf",
                                            title: "OpenSSF Security Hygiene",
                                            subtitle: "OSPS repo, secrets & SAST baseline",
                                            href: `/clients/${clientId}/assurance/openssf`,
                                            barColor: "bg-teal-600",
                                        },
                                        {
                                            slug: "asvs5",
                                            title: "OWASP ASVS 5.0.0 (V1–V17)",
                                            subtitle: "Web, API, auth, JWT, OAuth & crypto",
                                            href: `/clients/${clientId}/assurance/asvs5`,
                                            barColor: "bg-indigo-600",
                                        },
                                        {
                                            slug: "masvs",
                                            title: "Mobile AppSec (MASVS)",
                                            subtitle: "Storage, crypto, auth & TLS pinning",
                                            href: `/clients/${clientId}/assurance/masvs`,
                                            barColor: "bg-rose-600",
                                        },
                                    ].map((fw) => {
                                        const stat = (ecosystem as any)?.assurancePosture?.[fw.slug] || { total: 0, implemented: 0, pct: 0 };
                                        const autoMapped = ((ecosystem as any)?.assuranceMappings || []).filter((m: any) =>
                                            String(m.framework || "").toLowerCase().includes(fw.slug)
                                        ).length;
                                        return (
                                            <Link key={fw.slug} href={fw.href}>
                                                <div className="rounded-xl border border-slate-200 bg-white p-3.5 hover:border-indigo-300 transition-colors cursor-pointer space-y-2">
                                                    <div className="flex items-center justify-between gap-2">
                                                        <span className="text-xs font-bold text-slate-900">{fw.title}</span>
                                                        <Badge variant="outline" className="text-[10px]">
                                                            {stat.total > 0 ? `${stat.pct}%` : "Setup"}
                                                        </Badge>
                                                    </div>
                                                    <Progress value={stat.pct} className="h-1.5" />
                                                    <div className="flex items-center justify-between text-[11px] text-slate-500">
                                                        <span>
                                                            {stat.implemented}/{stat.total} controls · {autoMapped} auto-mapped
                                                        </span>
                                                        <ArrowUpRight className="h-3.5 w-3.5 text-slate-400" />
                                                    </div>
                                                    <p className="text-[10px] text-slate-400">{fw.subtitle}</p>
                                                </div>
                                            </Link>
                                        );
                                    })}
                                </CardContent>
                            </Card>

                            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                                <Card className="border-slate-200 bg-white shadow-xs">
                                    <CardHeader className="flex flex-row items-center justify-between">
                                        <div>
                                            <CardTitle className="text-base">Compliance Controls Linkage</CardTitle>
                                            <CardDescription>Map active ISO 27001 / SOC 2 / NIS2 controls directly to this initiative.</CardDescription>
                                        </div>
                                        <Link href={`/clients/${clientId}/controls`}>
                                            <Button variant="outline" size="sm">View All Controls</Button>
                                        </Link>
                                    </CardHeader>
                                    <CardContent className="space-y-2 max-h-80 overflow-y-auto">
                                        {(ecosystem?.workspaceControls || []).slice(0, 20).map((ctrl: any) => {
                                            const isMapped = (complianceMappings || []).some(
                                                (m: any) => m.requirementId === ctrl.code && m.framework === ctrl.framework
                                            );
                                            return (
                                                <div key={ctrl.id} className="flex items-center justify-between gap-2 rounded-lg border border-slate-100 p-2.5">
                                                    <div className="min-w-0">
                                                        <div className="flex items-center gap-2">
                                                            <Badge variant="outline" className="font-mono text-[11px]">{ctrl.code}</Badge>
                                                            <span className="truncate text-sm font-medium text-slate-800">{ctrl.name}</span>
                                                        </div>
                                                        <p className="text-[11px] text-slate-500 mt-0.5">{ctrl.framework} · {ctrl.status}</p>
                                                    </div>
                                                    <Button
                                                        size="sm"
                                                        variant={isMapped ? "secondary" : "outline"}
                                                        disabled={isMapped || linkControlMutation.isPending}
                                                        onClick={() => handleLinkWorkspaceControl(ctrl)}
                                                        className="shrink-0 h-7 text-xs"
                                                    >
                                                        {isMapped ? "Linked" : "Link"}
                                                    </Button>
                                                </div>
                                            );
                                        })}
                                    </CardContent>
                                </Card>

                                <Card className="border-slate-200 bg-white shadow-xs">
                                    <CardHeader>
                                        <CardTitle className="text-base">Synchronized GRC Outputs &amp; Evidence</CardTitle>
                                        <CardDescription>Cross-module Threat Catalog items, Risk Assessments, and Evidence artifacts linked via Threat Modeling.</CardDescription>
                                    </CardHeader>
                                    <CardContent className="space-y-4">
                                        <div className="grid grid-cols-3 gap-2 text-center">
                                            <Link href={`/clients/${clientId}/risks/assessments`}>
                                                <div className="rounded-lg border border-slate-200 p-3 hover:border-indigo-300 cursor-pointer">
                                                    <p className="text-lg font-bold text-slate-900">{ecosystem?.linkedRiskAssessments?.length ?? 0}</p>
                                                    <p className="text-[11px] text-slate-500">Risk Assessments</p>
                                                </div>
                                            </Link>
                                            <Link href={`/clients/${clientId}/risks/threats`}>
                                                <div className="rounded-lg border border-slate-200 p-3 hover:border-indigo-300 cursor-pointer">
                                                    <p className="text-lg font-bold text-slate-900">{ecosystem?.threats?.length ?? 0}</p>
                                                    <p className="text-[11px] text-slate-500">Catalog Threats</p>
                                                </div>
                                            </Link>
                                            <Link href={`/clients/${clientId}/evidence`}>
                                                <div className="rounded-lg border border-slate-200 p-3 hover:border-indigo-300 cursor-pointer">
                                                    <p className="text-lg font-bold text-slate-900">{ecosystem?.projectEvidence?.length ?? 0}</p>
                                                    <p className="text-[11px] text-slate-500">Evidence Records</p>
                                                </div>
                                            </Link>
                                        </div>

                                        <div className="space-y-2">
                                            <p className="text-xs font-semibold text-slate-700">Linked Threat Model Evidence Artifacts</p>
                                            {(ecosystem?.projectEvidence || []).map((ev: any) => (
                                                <div key={ev.id} className="flex items-center justify-between rounded-lg border border-emerald-100 bg-emerald-50/40 p-2.5 text-xs">
                                                    <div className="min-w-0 pr-2">
                                                        <span className="font-mono font-semibold text-emerald-800 mr-2">{ev.evidenceId}</span>
                                                        <span className="text-slate-700">{ev.description}</span>
                                                    </div>
                                                    <Badge className="bg-emerald-100 text-emerald-800 border-emerald-200 shrink-0">{ev.status}</Badge>
                                                </div>
                                            ))}
                                            {(!ecosystem?.projectEvidence || ecosystem.projectEvidence.length === 0) && (
                                                <p className="text-xs text-slate-500">Launch or link a Threat Model and commit/snapshot it to generate TM-* evidence artifacts.</p>
                                            )}
                                        </div>

                                        <div className="pt-2 border-t border-slate-100 flex flex-wrap gap-2">
                                            <Link href={`/clients/${clientId}/assets`}><Button variant="outline" size="sm" className="text-xs gap-1"><Server className="h-3.5 w-3.5" /> Assets ({ecosystem?.assets?.length ?? 0})</Button></Link>
                                            <Link href={`/clients/${clientId}/ai-governance`}><Button variant="outline" size="sm" className="text-xs gap-1"><Bot className="h-3.5 w-3.5" /> AI Systems ({ecosystem?.aiSystems?.length ?? 0})</Button></Link>
                                            <Link href={`/clients/${clientId}/vendors`}><Button variant="outline" size="sm" className="text-xs gap-1"><Building2 className="h-3.5 w-3.5" /> Vendors ({ecosystem?.vendors?.length ?? 0})</Button></Link>
                                            <Link href={`/clients/${clientId}/integrations`}><Button variant="outline" size="sm" className="text-xs gap-1"><Link2 className="h-3.5 w-3.5" /> Integrations ({ecosystem?.integrations?.length ?? 0})</Button></Link>
                                        </div>
                                    </CardContent>
                                </Card>
                            </div>
                        </TabsContent>

                        {/* Tab 6: NIST & OWASP Security Analysis */}
                        <TabsContent value="security" className="space-y-6">
                            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                                <Card className="lg:col-span-2 shadow-xs border-slate-200 bg-white">
                                    <CardHeader>
                                        <CardTitle>NIST CSF Maturity Breakdown</CardTitle>
                                        <CardDescription>Function-level maturity scores derived from project &amp; linked Threat Model risk assessments.</CardDescription>
                                    </CardHeader>
                                    <CardContent className="h-[380px]">
                                        <ResponsiveContainer width="100%" height="100%">
                                            <RadarChart cx="50%" cy="50%" outerRadius="80%" data={radarData}>
                                                <PolarGrid stroke="#e2e8f0" />
                                                <PolarAngleAxis dataKey="subject" tick={{ fill: "#64748b", fontSize: 12 }} />
                                                <PolarRadiusAxis angle={30} domain={[0, 100]} />
                                                <Radar name="Security" dataKey="A" stroke="#1C4D8D" fill="#3b82f6" fillOpacity={0.55} />
                                                <Tooltip />
                                            </RadarChart>
                                        </ResponsiveContainer>
                                    </CardContent>
                                </Card>

                                <Card className="shadow-xs border-slate-200 bg-white">
                                    <CardHeader>
                                        <CardTitle>OWASP Attack Surface</CardTitle>
                                        <CardDescription>Risk concentration in common application attack vectors.</CardDescription>
                                    </CardHeader>
                                    <CardContent className="space-y-5">
                                        {owaspStats.map((item: any) => (
                                            <div key={item.name} className="space-y-2">
                                                <div className="flex justify-between text-xs font-semibold">
                                                    <span>{item.name}</span>
                                                    <span className="text-slate-500">{item.score}%</span>
                                                </div>
                                                <Progress value={item.score} className="h-1.5" />
                                            </div>
                                        ))}
                                    </CardContent>
                                </Card>
                            </div>
                        </TabsContent>

                        {/* Tab 7: Privacy & LINDDUN */}
                        <TabsContent value="privacy" className="space-y-6">
                            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                                <Card className="shadow-xs border-slate-200 bg-emerald-50/30">
                                    <CardHeader>
                                        <CardTitle className="text-lg flex items-center">
                                            <Lock className="mr-2 h-5 w-5 text-emerald-600" /> LINDDUN Privacy Modeling
                                        </CardTitle>
                                    </CardHeader>
                                    <CardContent className="space-y-4">
                                        <div className="grid grid-cols-2 gap-4">
                                            <div className="p-4 rounded-xl bg-white border border-emerald-100">
                                                <div className="text-xs text-slate-500 font-medium mb-1 uppercase">LINDDUN Models</div>
                                                <div className="text-2xl font-bold text-emerald-700">
                                                    {linkedModels.filter((m: any) => m.methodology === "LINDDUN").length}
                                                </div>
                                            </div>
                                            <div className="p-4 rounded-xl bg-white border border-emerald-100">
                                                <div className="text-xs text-slate-500 font-medium mb-1 uppercase">Privacy Risks</div>
                                                <div className="text-2xl font-bold text-emerald-700">{posture?.riskStats?.privacyRisks || 0}</div>
                                            </div>
                                        </div>
                                        <Button
                                            className="w-full bg-emerald-600 hover:bg-emerald-700 text-white"
                                            disabled={launchThreatModelMutation.isPending}
                                            onClick={() => {
                                                if (linddunModel?.id && linddunModel?.devProjectId) {
                                                    setLocation(`/clients/${clientId}/dev/projects/${linddunModel.devProjectId}/threat-model/${linddunModel.id}`);
                                                } else {
                                                    handleLaunchThreatModel("LINDDUN");
                                                }
                                            }}
                                        >
                                            {linddunModel ? "Open LINDDUN Threat Model" : "Start LINDDUN Analysis"}
                                        </Button>
                                    </CardContent>
                                </Card>

                                <Card className="lg:col-span-2 shadow-xs border-slate-200 bg-white">
                                    <CardHeader>
                                        <CardTitle>Identified Privacy Threats</CardTitle>
                                        <CardDescription>Data protection risks affecting personal information and data subjects.</CardDescription>
                                    </CardHeader>
                                    <CardContent>
                                        <div className="space-y-3">
                                            {mergedRisks.filter((r: any) => r.privacyImpact).length === 0 ? (
                                                <div className="text-center py-12 text-slate-400 text-sm italic border-2 border-dashed rounded-xl">
                                                    No privacy-specific risks identified yet. Launch a LINDDUN model or mark privacy impact on an assessment.
                                                </div>
                                            ) : (
                                                mergedRisks
                                                    .filter((r: any) => r.privacyImpact)
                                                    .map((risk: any) => (
                                                        <div
                                                            key={risk.id}
                                                            className="p-4 rounded-xl border border-emerald-100 bg-emerald-50/20 hover:bg-emerald-50/40 transition-all cursor-pointer flex justify-between items-center group"
                                                            onClick={() => {
                                                                setSelectedRisk(risk);
                                                                setIsEditOpen(true);
                                                            }}
                                                        >
                                                            <div>
                                                                <h4 className="font-bold text-slate-800 text-sm group-hover:text-emerald-700 mb-1">{risk.title}</h4>
                                                                <div className="flex gap-2 items-center">
                                                                    <Badge className="bg-emerald-100 text-emerald-700 text-[10px]">Privacy</Badge>
                                                                    <span className="text-xs text-slate-500">Risk: {risk.inherentRisk}</span>
                                                                </div>
                                                            </div>
                                                            <ChevronRight className="h-4 w-4 text-emerald-400" />
                                                        </div>
                                                    ))
                                            )}
                                        </div>
                                    </CardContent>
                                </Card>
                            </div>
                        </TabsContent>

                        {/* Tab 8: AI & LLM Threat Modeling + NIST AI RMF */}
                        <TabsContent value="ai-governance" className="space-y-6">
                            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                                <Card className="border-purple-200 bg-purple-50/40 shadow-xs">
                                    <CardHeader>
                                        <CardTitle className="text-base flex items-center gap-2">
                                            <Bot className="h-5 w-5 text-purple-700" />
                                            AI Threat Modeling Launchers
                                        </CardTitle>
                                        <CardDescription>
                                            Model prompt injection, RAG poisoning, MCP excessive agency, and adversarial ML aligned with NIST AI RMF &amp; EU AI Act.
                                        </CardDescription>
                                    </CardHeader>
                                    <CardContent className="space-y-2.5">
                                        <Button
                                            type="button"
                                            disabled={launchThreatModelMutation.isPending}
                                            onClick={() => handleLaunchThreatModel("OWASP_LLM")}
                                            className="w-full h-auto min-h-9 py-2 px-3 justify-start text-left whitespace-normal bg-purple-700 hover:bg-purple-800 text-white text-xs"
                                        >
                                            <Bot className="mr-2 h-4 w-4 shrink-0" />
                                            <span>OWASP LLM Top 10 Model</span>
                                        </Button>
                                        <Button
                                            type="button"
                                            variant="outline"
                                            disabled={launchThreatModelMutation.isPending}
                                            onClick={() => handleLaunchThreatModel("OWASP_AGENTIC")}
                                            className="w-full h-auto min-h-9 py-2 px-3 justify-start text-left whitespace-normal border-purple-200 bg-white text-purple-800 hover:bg-purple-50 text-xs"
                                        >
                                            <Sparkles className="mr-2 h-4 w-4 shrink-0" />
                                            <span>OWASP Agentic AI (ASI01-ASI10)</span>
                                        </Button>
                                        <Button
                                            type="button"
                                            variant="outline"
                                            disabled={launchThreatModelMutation.isPending}
                                            onClick={() => handleLaunchThreatModel("MITRE_ATLAS")}
                                            className="w-full h-auto min-h-9 py-2 px-3 justify-start text-left whitespace-normal border-amber-200 bg-white text-amber-900 hover:bg-amber-50 text-xs"
                                        >
                                            <Brain className="mr-2 h-4 w-4 shrink-0" />
                                            <span>MITRE ATLAS Adversarial ML</span>
                                        </Button>
                                        <Button
                                            type="button"
                                            variant="outline"
                                            disabled={launchThreatModelMutation.isPending}
                                            onClick={() => handleLaunchThreatModel("PLOT4AI")}
                                            className="w-full h-auto min-h-9 py-2 px-3 justify-start text-left whitespace-normal border-teal-200 bg-white text-teal-800 hover:bg-teal-50 text-xs"
                                        >
                                            <Shield className="mr-2 h-4 w-4 shrink-0" />
                                            <span>PLOT4AI (8 Holistic AI Hazard Cards)</span>
                                        </Button>
                                        <Button
                                            type="button"
                                            variant="outline"
                                            disabled={launchThreatModelMutation.isPending}
                                            onClick={() => handleLaunchThreatModel("AI_COMBINED")}
                                            className="w-full h-auto min-h-9 py-2 px-3 justify-start text-left whitespace-normal border-slate-200 bg-white text-slate-800 hover:bg-slate-50 text-xs"
                                        >
                                            <ShieldAlert className="mr-2 h-4 w-4 shrink-0 text-indigo-600" />
                                            <span>Full AI Security &amp; Privacy Suite</span>
                                        </Button>
                                    </CardContent>
                                </Card>

                                <Card className="lg:col-span-2 border-slate-200 bg-white shadow-xs">
                                    <CardHeader>
                                        <CardTitle className="text-base">NIST AI RMF &amp; OWASP AI Exposure</CardTitle>
                                        <CardDescription>
                                            Automatic AI risk classification synced from AI Threat Models into the Enterprise Risk Register.
                                        </CardDescription>
                                    </CardHeader>
                                    <CardContent className="space-y-4">
                                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                                            {(posture?.aiRmfStats || []).map((rmf: any) => (
                                                <div key={rmf.name} className="rounded-xl border border-purple-100 bg-purple-50/30 p-3">
                                                    <p className="text-[11px] font-bold uppercase tracking-wider text-purple-700">
                                                        {rmf.name}
                                                    </p>
                                                    <p className="text-2xl font-black text-slate-900 mt-1">{rmf.score}%</p>
                                                    <p className="text-[11px] text-slate-500">
                                                        {rmf.count ?? 0} linked risk{(rmf.count ?? 0) === 1 ? "" : "s"}
                                                    </p>
                                                </div>
                                            ))}
                                        </div>

                                        <div className="space-y-2 pt-2">
                                            <p className="text-xs font-semibold text-slate-700">
                                                AI &amp; Agentic Risks Synced to Project ({mergedRisks.filter((r: any) => r.aiRmfCategory || r.asiTag || r.category === "AI").length})
                                            </p>
                                            {mergedRisks.filter((r: any) => r.aiRmfCategory || r.asiTag || r.category === "AI").length === 0 ? (
                                                <div className="rounded-xl border border-dashed border-slate-200 p-6 text-center text-xs text-slate-500">
                                                    No AI-specific risks synced yet. Launch an OWASP LLM / Agentic AI model or bind an AI System below.
                                                </div>
                                            ) : (
                                                <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                                                    {mergedRisks
                                                        .filter((r: any) => r.aiRmfCategory || r.asiTag || r.category === "AI")
                                                        .slice(0, 12)
                                                        .map((risk: any) => (
                                                            <div
                                                                key={risk.id}
                                                                onClick={() => {
                                                                    setSelectedRisk(risk);
                                                                    setIsEditOpen(true);
                                                                }}
                                                                className="flex items-center justify-between gap-2 rounded-lg border border-purple-100 bg-white p-2.5 hover:border-purple-300 cursor-pointer"
                                                            >
                                                                <div className="min-w-0">
                                                                    <p className="text-xs font-semibold text-slate-900 truncate">{risk.title}</p>
                                                                    <div className="flex flex-wrap gap-1.5 mt-1">
                                                                        {risk.aiRmfCategory && (
                                                                            <Badge variant="outline" className="text-[10px] border-purple-200 text-purple-700">
                                                                                AI RMF: {risk.aiRmfCategory}
                                                                            </Badge>
                                                                        )}
                                                                        {risk.asiTag && (
                                                                            <Badge variant="outline" className="text-[10px] border-amber-200 text-amber-800">
                                                                                {risk.asiTag}
                                                                            </Badge>
                                                                        )}
                                                                        {risk.ai6001Tag && (
                                                                            <Badge variant="outline" className="text-[10px]">
                                                                                {risk.ai6001Tag}
                                                                            </Badge>
                                                                        )}
                                                                    </div>
                                                                </div>
                                                                <Badge variant="outline" className="text-[10px] shrink-0">
                                                                    {risk.inherentRisk || "Medium"}
                                                                </Badge>
                                                            </div>
                                                        ))}
                                                </div>
                                            )}
                                        </div>
                                    </CardContent>
                                </Card>
                            </div>

                            <Card className="border-slate-200 bg-white shadow-xs">
                                <CardHeader className="flex flex-row items-center justify-between">
                                    <div>
                                        <CardTitle className="text-base">Workspace AI Systems &amp; EU AI Act Scope</CardTitle>
                                        <CardDescription>
                                            Launch an AI Threat Model directly against a governed AI System in this workspace.
                                        </CardDescription>
                                    </div>
                                    <Link href={`/clients/${clientId}/ai/systems`}>
                                        <Button size="sm" variant="outline" className="gap-1.5 text-xs">
                                            Open AI Governance <ArrowUpRight className="h-3.5 w-3.5" />
                                        </Button>
                                    </Link>
                                </CardHeader>
                                <CardContent>
                                    {(ecosystem?.aiSystems?.length ?? 0) === 0 ? (
                                        <div className="rounded-xl border border-dashed border-slate-200 p-8 text-center text-sm text-slate-500">
                                            No AI Systems registered in this client workspace yet.
                                        </div>
                                    ) : (
                                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                                            {(ecosystem?.aiSystems || []).map((ai: any) => {
                                                const isBound = (ecosystem?.linkedAiSystems || []).some((l: any) => l.id === ai.id);
                                                return (
                                                    <div key={ai.id} className="rounded-xl border border-slate-200 p-4 flex flex-col justify-between gap-3 bg-slate-50/40">
                                                        <div>
                                                            <div className="flex items-start justify-between gap-2">
                                                                <p className="text-sm font-bold text-slate-900">{ai.name}</p>
                                                                {isBound && (
                                                                    <Badge className="bg-purple-100 text-purple-800 border-purple-200 text-[10px]">
                                                                        Bound
                                                                    </Badge>
                                                                )}
                                                            </div>
                                                            <p className="text-xs text-slate-500 mt-1 line-clamp-2">
                                                                {ai.description || `${ai.type || "AI System"} · ${ai.modelNameVersion || "Model under governance"}`}
                                                            </p>
                                                            <div className="flex flex-wrap gap-1.5 mt-2">
                                                                <Badge variant="outline" className="text-[10px] capitalize">
                                                                    Risk: {ai.riskLevel || "medium"}
                                                                </Badge>
                                                                {ai.euAiActClass && (
                                                                    <Badge variant="outline" className="text-[10px]">
                                                                        EU AI Act: {ai.euAiActClass}
                                                                    </Badge>
                                                                )}
                                                            </div>
                                                        </div>
                                                        <div className="flex gap-2">
                                                            <Button
                                                                type="button"
                                                                size="sm"
                                                                disabled={launchThreatModelMutation.isPending}
                                                                onClick={() => handleLaunchThreatModel("OWASP_LLM", ai.id)}
                                                                className="flex-1 text-[11px] bg-purple-700 hover:bg-purple-800 text-white"
                                                            >
                                                                Model LLM Threats
                                                            </Button>
                                                            <Button
                                                                type="button"
                                                                size="sm"
                                                                variant="outline"
                                                                disabled={launchThreatModelMutation.isPending}
                                                                onClick={() => handleLaunchThreatModel("OWASP_AGENTIC", ai.id)}
                                                                className="flex-1 text-[11px] border-indigo-200 text-indigo-700 hover:bg-indigo-50"
                                                            >
                                                                Model Agentic ASI
                                                            </Button>
                                                        </div>
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    )}
                                </CardContent>
                            </Card>
                        </TabsContent>
                    </Tabs>

                    <AddRiskAssessmentDialog
                        open={isEditOpen}
                        onOpenChange={setIsEditOpen}
                        clientId={clientId!}
                        initialData={selectedRisk}
                        defaultProjectId={projectId}
                        onSuccess={() => {
                            refetchRisks();
                            refetchPosture();
                            refetchEcosystem();
                        }}
                    />
                </div>
            </div>
        </DashboardLayout>
    );
};

export default ProjectDetail;
