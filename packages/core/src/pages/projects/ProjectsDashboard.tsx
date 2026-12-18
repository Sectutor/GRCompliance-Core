import React, { useMemo, useState } from "react";
import { Link, useLocation, useParams } from "wouter";
import { formatDistanceToNow } from "date-fns";
import { toast } from "sonner";
import {
    Activity,
    AlertTriangle,
    ArrowRight,
    Bot,
    Brain,
    Building2,
    CheckCircle2,
    ChevronRight,
    FolderKanban,
    GitBranch,
    Layers,
    ListChecks,
    Lock,
    Plus,
    Search,
    Server,
    Shield,
    ShieldAlert,
    Sparkles,
    Trash2,
} from "lucide-react";

import DashboardLayout from "@/components/DashboardLayout";
import { Breadcrumb } from "@/components/Breadcrumb";
import { PageGuide } from "@/components/PageGuide";
import { DirectorySelect } from "@/components/common/DirectorySelect";
import { useClientContext } from "@/contexts/ClientContext";
import { trpc } from "@/lib/trpc";
import { Button } from "@complianceos/ui/ui/button";
import { Input } from "@complianceos/ui/ui/input";
import { Badge } from "@complianceos/ui/ui/badge";
import { Label } from "@complianceos/ui/ui/label";
import { Textarea } from "@complianceos/ui/ui/textarea";
import {
    Card,
    CardContent,
    CardDescription,
    CardFooter,
    CardHeader,
    CardTitle,
} from "@complianceos/ui/ui/card";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
} from "@complianceos/ui/ui/dialog";
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
    AlertDialogTrigger,
} from "@complianceos/ui/ui/alert-dialog";

function getProjectIcon(type: string) {
    switch ((type || "").toLowerCase()) {
        case "ai":
            return <Brain className="h-5 w-5 text-purple-600" />;
        case "infra":
            return <Server className="h-5 w-5 text-sky-600" />;
        case "privacy":
            return <Lock className="h-5 w-5 text-emerald-600" />;
        default:
            return <Shield className="h-5 w-5 text-indigo-600" />;
    }
}

function criticalityBadgeClass(crit: string) {
    const lower = String(crit || "medium").toLowerCase();
    if (lower === "critical") return "bg-rose-50 text-rose-700 border-rose-200";
    if (lower === "high") return "bg-amber-50 text-amber-700 border-amber-200";
    if (lower === "medium") return "bg-sky-50 text-sky-700 border-sky-200";
    return "bg-slate-100 text-slate-700 border-slate-200";
}

function typeLabel(type: string) {
    switch ((type || "it").toLowerCase()) {
        case "ai":
            return "AI Initiative";
        case "infra":
            return "Infrastructure";
        case "privacy":
            return "Privacy & DPIA";
        default:
            return "IT & App Rollout";
    }
}

export const ProjectsDashboard = () => {
    const { selectedClientId } = useClientContext();
    const params = useParams();
    const [, setLocation] = useLocation();
    const clientId = params.clientId ? parseInt(params.clientId, 10) : selectedClientId;

    const [isCreateOpen, setIsCreateOpen] = useState(false);
    const [search, setSearch] = useState("");
    const [typeFilter, setTypeFilter] = useState<string>("all");
    const [projectToDelete, setProjectToDelete] = useState<any | null>(null);

    const [newProject, setNewProject] = useState({
        name: "",
        description: "",
        projectType: "it" as "it" | "ai" | "infra" | "privacy",
        owner: "",
        securityCriticality: "medium" as "low" | "medium" | "high" | "critical",
        startDate: "",
        endDate: "",
    });

    const { data: clientData } = trpc.clients.get.useQuery(
        { id: clientId || 0 },
        { enabled: !!clientId }
    );

    const {
        data: projects = [],
        isPending,
        refetch,
    } = trpc.projects.list.useQuery(
        { clientId: clientId || 0 },
        { enabled: !!clientId }
    );

    const { data: ecosystem } = trpc.projects.getCrossModuleContext.useQuery(
        { clientId: clientId || 0 },
        { enabled: !!clientId }
    );

    const createMutation = trpc.projects.create.useMutation({
        onSuccess: (created: any) => {
            toast.success(`Created security project "${created.name}"`);
            setIsCreateOpen(false);
            setNewProject({
                name: "",
                description: "",
                projectType: "it",
                owner: "",
                securityCriticality: "medium",
                startDate: "",
                endDate: "",
            });
            refetch();
            if (created?.id && clientId) {
                setLocation(`/clients/${clientId}/projects/${created.id}`);
            }
        },
        onError: (err: any) => {
            toast.error(`Unable to create security project: ${err.message}`);
        },
    });

    const deleteMutation = trpc.projects.delete.useMutation({
        onSuccess: () => {
            toast.success("Security project archived");
            setProjectToDelete(null);
            refetch();
        },
        onError: (err: any) => {
            toast.error(`Failed to archive project: ${err.message}`);
        },
    });

    const handleCreate = (e: React.FormEvent) => {
        e.preventDefault();
        if (!clientId) return;
        if (!newProject.name.trim()) {
            toast.error("Please enter a project name");
            return;
        }
        createMutation.mutate({
            clientId,
            name: newProject.name.trim(),
            description: newProject.description.trim() || undefined,
            projectType: newProject.projectType,
            owner: newProject.owner.trim() || "Security Governance",
            securityCriticality: newProject.securityCriticality,
            startDate: newProject.startDate || undefined,
            endDate: newProject.endDate || undefined,
        });
    };

    const filteredProjects = useMemo(() => {
        return projects.filter((p: any) => {
            const matchesType =
                typeFilter === "all" ||
                String(p.projectType || "it").toLowerCase() === typeFilter.toLowerCase();
            const q = search.trim().toLowerCase();
            const matchesSearch =
                !q ||
                p.name.toLowerCase().includes(q) ||
                (p.description && p.description.toLowerCase().includes(q)) ||
                (p.owner && p.owner.toLowerCase().includes(q));
            return matchesType && matchesSearch;
        });
    }, [projects, search, typeFilter]);

    const portfolioMetrics = useMemo(() => {
        const totalModels = projects.reduce((s: number, p: any) => s + (p.threatModelCount || 0), 0);
        const completedModels = projects.reduce((s: number, p: any) => s + (p.completedModelCount || 0), 0);
        const totalRisks = projects.reduce((s: number, p: any) => s + (p.riskCount || 0), 0);
        const openRisks = projects.reduce((s: number, p: any) => s + (p.openRiskCount || 0), 0);
        const openTasks = projects.reduce((s: number, p: any) => s + (p.openTaskCount || 0), 0);
        const totalMappings = projects.reduce((s: number, p: any) => s + (p.controlMappingCount || 0), 0);

        const assessed = projects.filter((p: any) => typeof p.healthScore === "number");
        const avgPosture =
            assessed.length > 0
                ? Math.round(
                      assessed.reduce((s: number, p: any) => s + (p.healthScore || 0), 0) /
                          assessed.length
                  )
                : null;

        return {
            totalModels,
            completedModels,
            totalRisks,
            openRisks,
            openTasks,
            totalMappings,
            avgPosture,
        };
    }, [projects]);

    return (
        <DashboardLayout>
            <div className="min-h-screen bg-slate-50/40">
                <div className="mx-auto max-w-[1440px] space-y-6 p-6 md:p-8">
                    <Breadcrumb
                        items={[
                            { label: "Clients", href: "/clients" },
                            {
                                label: clientData?.name || `Workspace #${clientId}`,
                                href: `/clients/${clientId}`,
                            },
                            { label: "Security Projects" },
                        ]}
                    />

                    {/* Executive Header */}
                    <div className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                            <div className="flex flex-wrap items-center gap-2.5 min-w-0">
                                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-50 text-[#1C4D8D] border border-sky-100 shrink-0">
                                    <FolderKanban className="h-5 w-5" />
                                </div>
                                <h1 className="text-2xl font-bold tracking-tight text-slate-900">
                                    Security &amp; Governance Projects
                                </h1>
                                <Badge className="bg-sky-50 text-[#1C4D8D] border border-sky-200 font-medium whitespace-nowrap">
                                    IT · AI · INFRA · PRIVACY
                                </Badge>
                            </div>

                            <div className="flex flex-wrap items-center gap-2.5">
                                <Link href={`/clients/${clientId}/dev/projects`}>
                                    <Button variant="outline" size="sm" className="gap-1.5 border-slate-200">
                                        <ShieldAlert className="h-4 w-4 text-indigo-600" />
                                        Threat Modeling
                                    </Button>
                                </Link>
                                <Link href={`/clients/${clientId}/risks/assessments`}>
                                    <Button variant="outline" size="sm" className="gap-1.5 border-slate-200">
                                        <Shield className="h-4 w-4 text-slate-600" />
                                        Risk Register
                                    </Button>
                                </Link>
                                <PageGuide
                                    title="Security & Governance Projects Guide"
                                    description="Govern IT, AI, infrastructure, and privacy initiatives connected directly to Threat Modeling, Risk Assessments, Controls, Tasks, and Evidence."
                                    rationale="Security Projects track organizational rollouts and connect business initiatives directly to technical Threat Models, Enterprise Risk Assessments, Remediation Tasks, and Framework Controls."
                                    howToUse={[
                                        {
                                            step: "Launch a Security Project",
                                            description: "Create an initiative for IT rollouts, AI deployments, cloud migrations, or privacy/DPIA programs with criticality and owner.",
                                            targetId: "project-new-btn",
                                        },
                                        {
                                            step: "Review Connected Ecosystem Readiness",
                                            description: "See existing Threat Modeling applications, Assets, AI Systems, Vendors, and Active Controls available to link.",
                                            targetId: "project-ecosystem-banner",
                                        },
                                        {
                                            step: "Link Threat Models & Assess Risks",
                                            description: "Open a project hub to launch an AntV X6 STRIDE/LINDDUN Threat Model directly, perform Risk Assessments, and inspect NIST CSF / OWASP / AI RMF maturity.",
                                        },
                                        {
                                            step: "Assign Tasks & Map Compliance Controls",
                                            description: "Create engineering/governance remediation tasks, map active workspace controls, and export an audit-ready posture report.",
                                        },
                                    ]}
                                    scenarios={[
                                        {
                                            title: "Linking Business Initiatives to Technical Threat Modeling",
                                            example: "Create a '2026 Core Banking Migration' Security Project here, then launch or attach a Threat Model inside the Project Hub so STRIDE boundary-crossing risks roll right into executive posture scores.",
                                            auditTip: "Auditors look for traceability from project charter/risk assessment through technical architecture sign-offs (TM-*) and remediation closure.",
                                        },
                                        {
                                            title: "AI & Privacy Initiative Governance (LINDDUN + AI RMF)",
                                            example: "Classify new AI initiatives as 'ai' or 'privacy' projects to track privacy risks, AI RMF maturity, and LINDDUN threat models in one unified view.",
                                            auditTip: "Export the consolidated Security Project Report for executive steering committees and DPIA evidence packages.",
                                        },
                                    ]}
                                    integrations={[
                                        {
                                            name: "Threat Modeling Workbench",
                                            description: "Launch AntV X6 diagrams and link application threat models directly into project posture.",
                                            href: `/clients/${clientId}/dev/projects`,
                                        },
                                        {
                                            name: "Enterprise Risk Register",
                                            description: "Project assessments and linked threat scenarios synchronize directly with Risk Assessments.",
                                            href: `/clients/${clientId}/risks/assessments`,
                                        },
                                        {
                                            name: "Compliance Controls",
                                            description: "Map active ISO 27001, SOC 2, NIS2, or OWASP controls directly to project scope.",
                                            href: `/clients/${clientId}/controls`,
                                        },
                                        {
                                            name: "Evidence Repository",
                                            description: "Linked Threat Model snapshots (TM-*) and architectural sign-offs surface automatically.",
                                            href: `/clients/${clientId}/evidence`,
                                        },
                                    ]}
                                />
                                <Dialog open={isCreateOpen} onOpenChange={setIsCreateOpen}>
                                    <DialogTrigger asChild>
                                        <Button id="project-new-btn" className="gap-1.5 bg-[#1C4D8D] hover:bg-[#163d70] text-white shadow-xs">
                                            <Plus className="h-4 w-4" />
                                            New Security Project
                                        </Button>
                                    </DialogTrigger>
                                    <DialogContent className="sm:max-w-[600px] max-h-[88vh] overflow-y-auto bg-white">
                                        <DialogHeader>
                                            <DialogTitle>Initialize Security &amp; Governance Project</DialogTitle>
                                            <DialogDescription>
                                                Define scope, criticality, and timeline so risks, threat models, controls, and tasks track in one hub.
                                            </DialogDescription>
                                        </DialogHeader>
                                        <form onSubmit={handleCreate} className="space-y-4 pt-1">
                                            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                                                <div className="space-y-1.5">
                                                    <Label htmlFor="sec-proj-name">Project / Initiative Name *</Label>
                                                    <Input
                                                        id="sec-proj-name"
                                                        placeholder="e.g. Zero Trust Cloud Migration"
                                                        value={newProject.name}
                                                        onChange={(e) => setNewProject({ ...newProject, name: e.target.value })}
                                                        required
                                                    />
                                                </div>
                                                <div className="space-y-1.5">
                                                    <Label>Project Owner</Label>
                                                    <DirectorySelect
                                                        clientId={clientId}
                                                        mode="ownerOrDepartment"
                                                        value={newProject.owner}
                                                        onSelect={(val) => setNewProject({ ...newProject, owner: val })}
                                                        placeholder="Select owner or team..."
                                                    />
                                                </div>
                                            </div>

                                            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                                                <div className="space-y-1.5">
                                                    <Label htmlFor="sec-proj-type">Initiative Type</Label>
                                                    <select
                                                        id="sec-proj-type"
                                                        className="w-full h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 outline-none focus:border-blue-500"
                                                        value={newProject.projectType}
                                                        onChange={(e) => setNewProject({ ...newProject, projectType: e.target.value as any })}
                                                    >
                                                        <option value="it">IT / Application Rollout</option>
                                                        <option value="ai">AI System Deployment</option>
                                                        <option value="infra">Cloud / Infrastructure</option>
                                                        <option value="privacy">Privacy &amp; DPIA Program</option>
                                                    </select>
                                                </div>
                                                <div className="space-y-1.5">
                                                    <Label htmlFor="sec-proj-crit">Security Criticality</Label>
                                                    <select
                                                        id="sec-proj-crit"
                                                        className="w-full h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 outline-none focus:border-blue-500"
                                                        value={newProject.securityCriticality}
                                                        onChange={(e) => setNewProject({ ...newProject, securityCriticality: e.target.value as any })}
                                                    >
                                                        <option value="critical">Critical (Tier 0)</option>
                                                        <option value="high">High (Tier 1)</option>
                                                        <option value="medium">Medium (Tier 2)</option>
                                                        <option value="low">Low (Tier 3)</option>
                                                    </select>
                                                </div>
                                            </div>

                                            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                                                <div className="space-y-1.5">
                                                    <Label htmlFor="sec-proj-start">Start Date</Label>
                                                    <Input
                                                        id="sec-proj-start"
                                                        type="date"
                                                        value={newProject.startDate}
                                                        onChange={(e) => setNewProject({ ...newProject, startDate: e.target.value })}
                                                    />
                                                </div>
                                                <div className="space-y-1.5">
                                                    <Label htmlFor="sec-proj-end">Target Completion Date</Label>
                                                    <Input
                                                        id="sec-proj-end"
                                                        type="date"
                                                        value={newProject.endDate}
                                                        onChange={(e) => setNewProject({ ...newProject, endDate: e.target.value })}
                                                    />
                                                </div>
                                            </div>

                                            <div className="space-y-1.5">
                                                <Label htmlFor="sec-proj-desc">Scope &amp; Governance Objectives</Label>
                                                <Textarea
                                                    id="sec-proj-desc"
                                                    rows={3}
                                                    placeholder="Key deliverables, affected business units, data classification, and regulatory milestones..."
                                                    value={newProject.description}
                                                    onChange={(e) => setNewProject({ ...newProject, description: e.target.value })}
                                                />
                                            </div>

                                            <DialogFooter className="pt-2">
                                                <Button type="button" variant="outline" onClick={() => setIsCreateOpen(false)}>
                                                    Cancel
                                                </Button>
                                                <Button
                                                    type="submit"
                                                    disabled={createMutation.isPending}
                                                    className="bg-[#1C4D8D] hover:bg-[#163d70] text-white"
                                                >
                                                    {createMutation.isPending ? "Creating..." : "Create & Open Hub"}
                                                </Button>
                                            </DialogFooter>
                                        </form>
                                    </DialogContent>
                                </Dialog>
                            </div>
                        </div>

                        <p className="max-w-4xl text-sm text-slate-600">
                            Govern enterprise IT, AI, cloud infrastructure, and privacy initiatives with real-time security posture scoring, direct Threat Modeling integration, Risk Register assessments, Tasks, and Controls mapping.
                        </p>
                    </div>

                    {/* Portfolio Telemetry Strip */}
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
                        <Card className="border-slate-200 bg-white shadow-xs">
                            <CardContent className="p-4 flex items-center justify-between">
                                <div>
                                    <p className="text-xs font-medium text-slate-500">Security Projects</p>
                                    <p className="mt-1 text-2xl font-bold text-slate-900">{projects.length}</p>
                                    <p className="mt-0.5 text-xs text-slate-500">Active governance scope</p>
                                </div>
                                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100 text-slate-700">
                                    <Layers className="h-5 w-5" />
                                </div>
                            </CardContent>
                        </Card>

                        <Card className="border-slate-200 bg-white shadow-xs">
                            <CardContent className="p-4 flex items-center justify-between">
                                <div>
                                    <p className="text-xs font-medium text-slate-500">Linked Threat Models</p>
                                    <p className="mt-1 text-2xl font-bold text-slate-900">{portfolioMetrics.totalModels}</p>
                                    <p className="mt-0.5 text-xs text-emerald-700">
                                        {portfolioMetrics.completedModels} signed off
                                    </p>
                                </div>
                                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                                    <GitBranch className="h-5 w-5" />
                                </div>
                            </CardContent>
                        </Card>

                        <Card className="border-slate-200 bg-white shadow-xs">
                            <CardContent className="p-4 flex items-center justify-between">
                                <div>
                                    <p className="text-xs font-medium text-slate-500">Open Project Risks</p>
                                    <p className="mt-1 text-2xl font-bold text-slate-900">{portfolioMetrics.openRisks}</p>
                                    <p className="mt-0.5 text-xs text-slate-500">
                                        of {portfolioMetrics.totalRisks} synced to Register
                                    </p>
                                </div>
                                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
                                    <AlertTriangle className="h-5 w-5" />
                                </div>
                            </CardContent>
                        </Card>

                        <Card className="border-slate-200 bg-white shadow-xs">
                            <CardContent className="p-4 flex items-center justify-between">
                                <div>
                                    <p className="text-xs font-medium text-slate-500">Governance Posture</p>
                                    <p className="mt-1 text-2xl font-bold text-slate-900">
                                        {portfolioMetrics.avgPosture !== null ? `${portfolioMetrics.avgPosture}%` : "—"}
                                    </p>
                                    <p className="mt-0.5 text-xs text-slate-500">
                                        {portfolioMetrics.avgPosture !== null
                                            ? `${portfolioMetrics.totalMappings} controls linked`
                                            : "Awaiting first assessment"}
                                    </p>
                                </div>
                                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                                    <Activity className="h-5 w-5" />
                                </div>
                            </CardContent>
                        </Card>

                        <Card className="border-slate-200 bg-white shadow-xs">
                            <CardContent className="p-4 flex items-center justify-between">
                                <div>
                                    <p className="text-xs font-medium text-slate-500">Remediation Tasks</p>
                                    <p className="mt-1 text-2xl font-bold text-slate-900">{portfolioMetrics.openTasks}</p>
                                    <Link
                                        href={`/clients/${clientId}/dev/projects`}
                                        className="mt-0.5 inline-flex items-center gap-1 text-xs font-medium text-[#1C4D8D] hover:underline"
                                    >
                                        Open Threat Modeling
                                        <ArrowRight className="h-3 w-3" />
                                    </Link>
                                </div>
                                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-50 text-sky-600">
                                    <ListChecks className="h-5 w-5" />
                                </div>
                            </CardContent>
                        </Card>
                    </div>

                    {/* Connected Workspace Context Banner */}
                    <div id="project-ecosystem-banner" className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
                        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                            <div className="flex items-center gap-2 text-sm font-medium text-slate-800">
                                <Sparkles className="h-4 w-4 text-indigo-600 shrink-0" />
                                <span>Workspace Ecosystem Connected to Security Projects:</span>
                            </div>
                            <div className="flex flex-wrap items-center gap-2 text-xs">
                                <Link href={`/clients/${clientId}/dev/projects`}>
                                    <Badge variant="outline" className="gap-1.5 py-1 px-2.5 hover:bg-slate-50 cursor-pointer">
                                        <ShieldAlert className="h-3.5 w-3.5 text-indigo-600" />
                                        {ecosystem?.devProjects?.length ?? 0} Threat Modeling Apps
                                    </Badge>
                                </Link>
                                <Link href={`/clients/${clientId}/assets`}>
                                    <Badge variant="outline" className="gap-1.5 py-1 px-2.5 hover:bg-slate-50 cursor-pointer">
                                        <Server className="h-3.5 w-3.5 text-sky-600" />
                                        {ecosystem?.assets?.length ?? 0} Assets
                                    </Badge>
                                </Link>
                                <Link href={`/clients/${clientId}/ai-governance`}>
                                    <Badge variant="outline" className="gap-1.5 py-1 px-2.5 hover:bg-slate-50 cursor-pointer">
                                        <Bot className="h-3.5 w-3.5 text-purple-600" />
                                        {ecosystem?.aiSystems?.length ?? 0} AI Systems
                                    </Badge>
                                </Link>
                                <Link href={`/clients/${clientId}/vendors`}>
                                    <Badge variant="outline" className="gap-1.5 py-1 px-2.5 hover:bg-slate-50 cursor-pointer">
                                        <Building2 className="h-3.5 w-3.5 text-amber-600" />
                                        {ecosystem?.vendors?.length ?? 0} Vendors
                                    </Badge>
                                </Link>
                                <Link href={`/clients/${clientId}/risks/threats`}>
                                    <Badge variant="outline" className="gap-1.5 py-1 px-2.5 hover:bg-slate-50 cursor-pointer">
                                        <AlertTriangle className="h-3.5 w-3.5 text-rose-600" />
                                        {ecosystem?.threats?.length ?? 0} Catalog Threats
                                    </Badge>
                                </Link>
                                <Link href={`/clients/${clientId}/controls`}>
                                    <Badge variant="outline" className="gap-1.5 py-1 px-2.5 hover:bg-slate-50 cursor-pointer">
                                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                                        {ecosystem?.workspaceControls?.length ?? 0} Active Controls
                                    </Badge>
                                </Link>
                            </div>
                        </div>
                    </div>

                    {/* Search & Filter Toolbar */}
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                        <div className="relative w-full max-w-md">
                            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                            <Input
                                id="project-search-bar"
                                placeholder="Filter projects by name, owner, or description..."
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                style={{ paddingLeft: "2.5rem" }}
                                className="border-slate-200 bg-white"
                            />
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                            {[
                                { id: "all", label: "All Initiatives" },
                                { id: "it", label: "IT Rollout" },
                                { id: "ai", label: "AI Systems" },
                                { id: "infra", label: "Infrastructure" },
                                { id: "privacy", label: "Privacy / DPIA" },
                            ].map((tab) => (
                                <Button
                                    key={tab.id}
                                    type="button"
                                    size="sm"
                                    variant={typeFilter === tab.id ? "default" : "outline"}
                                    onClick={() => setTypeFilter(tab.id)}
                                    className={
                                        typeFilter === tab.id
                                            ? "bg-[#1C4D8D] text-white hover:bg-[#163d70]"
                                            : "border-slate-200 bg-white text-slate-700"
                                    }
                                >
                                    {tab.label}
                                </Button>
                            ))}
                        </div>
                    </div>

                    {/* Projects Grid */}
                    {isPending ? (
                        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
                            {[1, 2, 3].map((idx) => (
                                <div key={idx} className="h-64 animate-pulse rounded-2xl border border-slate-200 bg-white p-6" />
                            ))}
                        </div>
                    ) : filteredProjects.length === 0 ? (
                        <Card className="border-dashed border-2 border-slate-300 bg-white/80">
                            <CardContent className="flex flex-col items-center justify-center py-14 text-center">
                                <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-sky-50 text-[#1C4D8D] mb-4">
                                    <FolderKanban className="h-7 w-7" />
                                </div>
                                <h3 className="text-lg font-semibold text-slate-900">
                                    {projects.length === 0
                                        ? "No security & governance projects started yet"
                                        : "No matching security projects"}
                                </h3>
                                <p className="mt-1.5 max-w-md text-sm text-slate-500">
                                    {projects.length === 0
                                        ? "Start a security project to unify organizational governance, risk assessments, privacy/AI reviews, and technical Threat Models."
                                        : "Adjust your search query or initiative type filter."}
                                </p>
                                <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                                    {projects.length === 0 ? (
                                        <>
                                            <Button
                                                onClick={() => setIsCreateOpen(true)}
                                                className="gap-1.5 bg-[#1C4D8D] hover:bg-[#163d70] text-white"
                                            >
                                                <Plus className="h-4 w-4" />
                                                Create First Security Project
                                            </Button>
                                            <Link href={`/clients/${clientId}/dev/projects`}>
                                                <Button variant="outline">View Threat Modeling Apps</Button>
                                            </Link>
                                        </>
                                    ) : (
                                        <Button
                                            variant="outline"
                                            onClick={() => {
                                                setSearch("");
                                                setTypeFilter("all");
                                            }}
                                        >
                                            Reset Filters
                                        </Button>
                                    )}
                                </div>
                            </CardContent>
                        </Card>
                    ) : (
                        <div id="project-grid-view" className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
                            {filteredProjects.map((project: any) => {
                                const updatedText = project.updatedAt
                                    ? formatDistanceToNow(new Date(project.updatedAt), { addSuffix: true })
                                    : "Recently created";

                                return (
                                    <Card
                                        key={project.id}
                                        className="group flex flex-col border-slate-200 bg-white shadow-xs transition-all hover:border-indigo-300 hover:shadow-md"
                                    >
                                        <CardHeader className="pb-3 space-y-2.5">
                                            <div className="flex items-start justify-between gap-2">
                                                <div className="flex items-center gap-2.5">
                                                    <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-50 border border-slate-100">
                                                        {getProjectIcon(project.projectType)}
                                                    </div>
                                                    <div className="flex flex-wrap items-center gap-1.5">
                                                        <Badge variant="outline" className={criticalityBadgeClass(project.securityCriticality)}>
                                                            {String(project.securityCriticality || "medium").toUpperCase()}
                                                        </Badge>
                                                        <Badge variant="outline" className="bg-slate-50 text-slate-600 border-slate-200">
                                                            {typeLabel(project.projectType)}
                                                        </Badge>
                                                    </div>
                                                </div>

                                                <Button
                                                    type="button"
                                                    variant="ghost"
                                                    size="icon"
                                                    className="h-7 w-7 text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                                                    title="Archive project"
                                                    onClick={() => setProjectToDelete(project)}
                                                >
                                                    <Trash2 className="h-3.5 w-3.5" />
                                                </Button>
                                            </div>

                                            <div>
                                                <CardTitle className="text-lg font-semibold text-slate-900 group-hover:text-[#1C4D8D] transition-colors">
                                                    <Link href={`/clients/${clientId}/projects/${project.id}`}>
                                                        {project.name}
                                                    </Link>
                                                </CardTitle>
                                                <CardDescription className="mt-1 line-clamp-2 text-xs text-slate-500">
                                                    {project.description || "No governance scope description added yet."}
                                                </CardDescription>
                                            </div>
                                        </CardHeader>

                                        <CardContent className="flex-1 space-y-4 pt-0">
                                            <div className="grid grid-cols-4 gap-2 rounded-xl border border-slate-100 bg-slate-50/70 p-2.5 text-center">
                                                <div>
                                                    <p className="text-[11px] font-medium text-slate-500">Models</p>
                                                    <p className="text-sm font-bold text-slate-900">{project.threatModelCount || 0}</p>
                                                </div>
                                                <div>
                                                    <p className="text-[11px] font-medium text-slate-500">Open Risks</p>
                                                    <p className="text-sm font-bold text-amber-700">{project.openRiskCount || 0}</p>
                                                </div>
                                                <div>
                                                    <p className="text-[11px] font-medium text-slate-500">Controls</p>
                                                    <p className="text-sm font-bold text-emerald-700">{project.controlMappingCount || 0}</p>
                                                </div>
                                                <div>
                                                    <p className="text-[11px] font-medium text-slate-500">Tasks</p>
                                                    <p className="text-sm font-bold text-sky-700">{project.openTaskCount || 0}</p>
                                                </div>
                                            </div>

                                            <div className="space-y-1.5">
                                                <div className="flex items-center justify-between text-xs">
                                                    <span className="font-medium text-slate-600">Governance Readiness</span>
                                                    <span className="font-semibold text-slate-900">
                                                        {typeof project.healthScore === "number" ? `${project.healthScore}%` : "Not assessed"}
                                                    </span>
                                                </div>
                                                <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                                                    <div
                                                        className={`h-full rounded-full transition-all ${
                                                            typeof project.healthScore !== "number"
                                                                ? "bg-slate-300"
                                                                : project.healthScore >= 75
                                                                  ? "bg-emerald-500"
                                                                  : project.healthScore >= 40
                                                                    ? "bg-amber-500"
                                                                    : "bg-rose-500"
                                                        }`}
                                                        style={{
                                                            width: `${typeof project.healthScore === "number" ? Math.max(project.healthScore, 6) : 0}%`,
                                                        }}
                                                    />
                                                </div>
                                            </div>

                                            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                                                <span>
                                                    Owner: <strong className="font-medium text-slate-700">{project.owner || "Unassigned"}</strong>
                                                </span>
                                                <Badge variant="outline" className="capitalize text-[10px]">
                                                    {project.status || "planning"}
                                                </Badge>
                                            </div>
                                        </CardContent>

                                        <CardFooter className="flex items-center justify-between border-t border-slate-100 bg-slate-50/40 px-5 py-3">
                                            <span className="text-[11px] text-slate-500">Updated {updatedText}</span>
                                            <Link href={`/clients/${clientId}/projects/${project.id}`}>
                                                <Button size="sm" variant="ghost" className="h-8 gap-1 text-xs font-semibold text-[#1C4D8D] hover:bg-indigo-50">
                                                    Open Project Hub
                                                    <ChevronRight className="h-3.5 w-3.5" />
                                                </Button>
                                            </Link>
                                        </CardFooter>
                                    </Card>
                                );
                            })}
                        </div>
                    )}

                    <AlertDialog open={!!projectToDelete} onOpenChange={(open) => !open && setProjectToDelete(null)}>
                        <AlertDialogContent className="bg-white">
                            <AlertDialogHeader>
                                <AlertDialogTitle>Archive Security Project?</AlertDialogTitle>
                                <AlertDialogDescription>
                                    This removes <strong>{projectToDelete?.name}</strong> from your active security projects list.
                                    Linked risk assessments and threat models remain preserved in your Enterprise Risk Register and Threat Modeling workspace.
                                </AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                                <AlertDialogCancel>Cancel</AlertDialogCancel>
                                <AlertDialogAction
                                    className="bg-rose-600 hover:bg-rose-700 text-white"
                                    onClick={() =>
                                        projectToDelete &&
                                        clientId &&
                                        deleteMutation.mutate({ id: projectToDelete.id, clientId })
                                    }
                                >
                                    {deleteMutation.isPending ? "Archiving..." : "Archive Project"}
                                </AlertDialogAction>
                            </AlertDialogFooter>
                        </AlertDialogContent>
                    </AlertDialog>
                </div>
            </div>
        </DashboardLayout>
    );
};

export default ProjectsDashboard;
