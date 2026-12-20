import React, { useMemo, useState } from "react";
import { Link, useLocation, useParams } from "wouter";
import { formatDistanceToNow } from "date-fns";
import { toast } from "sonner";
import {
    Activity,
    AlertTriangle,
    ArrowRight,
    Bot,
    Building2,
    CheckCircle2,
    ChevronRight,
    ExternalLink,
    FileCheck2,
    FolderKanban,
    GitBranch,
    Layers,
    ListChecks,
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

type ParsedTags = {
    environment: string;
    criticality: string;
    dataSensitivity: string;
    asvsLevel: "L1" | "L2" | "L3" | null;
    aisvsLevel: "L1" | "L2" | "L3" | null;
    aiType: string | null;
    isAiScope: boolean;
    otherTags: string[];
};

function recommendAsvsLevel(criticality: string, dataSensitivity: string, isAi = false): "L1" | "L2" | "L3" {
    const crit = criticality.toLowerCase();
    const sens = dataSensitivity.toLowerCase();
    if (crit === "critical" || sens === "restricted" || sens === "regulated") return "L3";
    if (isAi || crit === "high" || crit === "medium" || sens === "confidential") return "L2";
    return "L1";
}

function parseProjectMeta(techStack?: string[] | null): ParsedTags {
    const tags = Array.isArray(techStack) ? techStack : [];
    let environment = "Production";
    let criticality = "High";
    let dataSensitivity = "Confidential";
    let asvsLevel: "L1" | "L2" | "L3" | null = null;
    let aisvsLevel: "L1" | "L2" | "L3" | null = null;
    let aiType: string | null = null;
    let isAiScope = false;
    const otherTags: string[] = [];

    for (const raw of tags) {
        const tag = String(raw || "");
        if (tag.startsWith("ENV:")) {
            environment = tag.replace("ENV:", "").trim() || environment;
        } else if (tag.startsWith("CRIT:")) {
            criticality = tag.replace("CRIT:", "").trim() || criticality;
        } else if (tag.startsWith("DATA:")) {
            dataSensitivity = tag.replace("DATA:", "").trim() || dataSensitivity;
        } else if (tag.startsWith("ASVS:")) {
            const v = tag.replace("ASVS:", "").trim().toUpperCase();
            if (v === "L1" || v === "L2" || v === "L3") asvsLevel = v;
        } else if (tag.startsWith("AISVS:")) {
            const v = tag.replace("AISVS:", "").trim().toUpperCase();
            if (v === "L1" || v === "L2" || v === "L3") aisvsLevel = v;
            isAiScope = true;
        } else if (tag.startsWith("AI_TYPE:")) {
            aiType = tag.replace("AI_TYPE:", "").trim() || null;
            isAiScope = true;
        } else if (tag.startsWith("AI_SCOPE:") || tag.startsWith("AI_SYS:")) {
            isAiScope = true;
        } else if (tag.trim()) {
            otherTags.push(tag.trim());
        }
    }

    const toTitle = (v: string) =>
        v.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());

    return {
        environment: toTitle(environment),
        criticality: toTitle(criticality),
        dataSensitivity: toTitle(dataSensitivity),
        asvsLevel,
        aisvsLevel,
        aiType,
        isAiScope,
        otherTags,
    };
}

function criticalityBadgeClass(crit: string) {
    const lower = crit.toLowerCase();
    if (lower === "critical") return "bg-rose-50 text-rose-700 border-rose-200";
    if (lower === "high") return "bg-amber-50 text-amber-700 border-amber-200";
    if (lower === "medium") return "bg-sky-50 text-sky-700 border-sky-200";
    return "bg-slate-100 text-slate-700 border-slate-200";
}

function sensitivityBadgeClass(sens: string) {
    const lower = sens.toLowerCase();
    if (lower === "restricted" || lower === "regulated") {
        return "bg-purple-50 text-purple-700 border-purple-200";
    }
    if (lower === "confidential") return "bg-indigo-50 text-indigo-700 border-indigo-200";
    return "bg-slate-100 text-slate-600 border-slate-200";
}

export const DevProjectsList = () => {
    const { selectedClientId } = useClientContext();
    const params = useParams();
    const [location, setLocation] = useLocation();
    const isAiMode = location.includes("/ai-threat-modeling");

    const clientId = params.clientId ? parseInt(params.clientId, 10) : selectedClientId;

    const [isCreateOpen, setIsCreateOpen] = useState(false);
    const [search, setSearch] = useState("");
    const [envFilter, setEnvFilter] = useState<string>("all");
    const [aiOnlyFilter, setAiOnlyFilter] = useState<boolean>(false);

    const [newProject, setNewProject] = useState({
        name: "",
        description: "",
        repositoryUrl: "",
        owner: "",
        environment: "Production",
        criticality: "High",
        dataSensitivity: "Confidential",
        asvsLevel: "L2" as "L1" | "L2" | "L3",
        aiType: "Agentic / Tool-Calling AI",
        techTags: "",
        linkedSecurityProjectId: "",
        linkedAiSystemId: "",
    });
    const [asvsLevelManual, setAsvsLevelManual] = useState(false);

    const { data: clientData } = trpc.clients.get.useQuery(
        { id: clientId || 0 },
        { enabled: !!clientId }
    );

    const {
        data: projects = [],
        isPending,
        refetch,
    } = trpc.devProjects.list.useQuery(
        { clientId: clientId || 0 },
        { enabled: !!clientId }
    );

    const { data: ecosystem } = trpc.devProjects.getCrossModuleContext.useQuery(
        { clientId: clientId || 0 },
        { enabled: !!clientId }
    );

    const [autoGenerateDfd, setAutoGenerateDfd] = useState(true);
    const createModelForSpecMutation = trpc.threatModels.create.useMutation();
    const generateDfdForSpecMutation = trpc.threatModels.generateDfdFromSpec.useMutation();

    const createMutation = trpc.devProjects.create.useMutation({
        onSuccess: async (created: any) => {
            const pastedSpec = newProject.description.trim();
            const shouldAutoDesign = autoGenerateDfd && pastedSpec.length >= 25 && created?.id && clientId;
            setIsCreateOpen(false);
            setNewProject({
                name: "",
                description: "",
                repositoryUrl: "",
                owner: "",
                environment: "Production",
                criticality: "High",
                dataSensitivity: "Confidential",
                asvsLevel: "L2",
                aiType: "Agentic / Tool-Calling AI",
                techTags: "",
                linkedSecurityProjectId: "",
                linkedAiSystemId: "",
            });
            setAsvsLevelManual(false);
            refetch();

            if (shouldAutoDesign) {
                const defaultMethod = isAiMode ? "MAESTRO" : "STRIDE";
                try {
                    const tm = await createModelForSpecMutation.mutateAsync({
                        clientId,
                        devProjectId: created.id,
                        name: `${created.name} — ${isAiMode ? "AI Architecture DFD" : "Architecture DFD"}`,
                        methodology: defaultMethod,
                    });
                    const dfd = await generateDfdForSpecMutation.mutateAsync({
                        clientId,
                        threatModelId: tm.id,
                        specText: pastedSpec,
                        modelName: tm.name,
                        methodology: defaultMethod,
                        applyToModel: true,
                        clearExisting: false,
                    });
                    toast.success(`Created "${created.name}" & designed DFD (${dfd.createdComponents} components, ${dfd.createdFlows} flows)!`);
                    setLocation(`/clients/${clientId}/dev/projects/${created.id}/threat-model/${tm.id}`);
                    return;
                } catch (err: any) {
                    toast.error(`Application created, but auto-DFD failed: ${err?.message || "try again from the hub"}`);
                }
            } else {
                toast.success(`Created project "${created.name}"`);
            }

            if (created?.id && clientId) {
                setLocation(`/clients/${clientId}/dev/projects/${created.id}`);
            }
        },
        onError: (err: any) => {
            toast.error(`Unable to create project: ${err.message}`);
        },
    });

    const deleteMutation = trpc.devProjects.delete.useMutation({
        onSuccess: () => {
            toast.success("Application project deleted");
            refetch();
        },
        onError: (err: any) => {
            toast.error(`Failed to delete project: ${err.message}`);
        },
    });

    const handleCreate = (e: React.FormEvent) => {
        e.preventDefault();
        if (!clientId) return;
        if (!newProject.name.trim()) {
            toast.error("Please enter an application or project name");
            return;
        }

        const customTags = newProject.techTags
            .split(",")
            .map((t) => t.trim())
            .filter(Boolean);

        const techStack = isAiMode
            ? [
                `CRIT:${newProject.criticality.toUpperCase()}`,
                `DATA:${newProject.dataSensitivity.toUpperCase()}`,
                `ENV:${newProject.environment.toUpperCase()}`,
                `AISVS:${newProject.asvsLevel}`,
                `AI_TYPE:${newProject.aiType}`,
                "AI_SCOPE:TRUE",
                ...(newProject.linkedAiSystemId ? [`AI_SYS:${newProject.linkedAiSystemId}`] : []),
                ...customTags,
            ]
            : [
                `CRIT:${newProject.criticality.toUpperCase()}`,
                `DATA:${newProject.dataSensitivity.toUpperCase()}`,
                `ENV:${newProject.environment.toUpperCase()}`,
                `ASVS:${newProject.asvsLevel}`,
                ...(newProject.linkedSecurityProjectId ? [`SEC_PROJ:${newProject.linkedSecurityProjectId}`] : []),
                ...customTags,
            ];

        createMutation.mutate({
            clientId,
            name: newProject.name.trim(),
            description: newProject.description.trim() || undefined,
            repositoryUrl: newProject.repositoryUrl.trim() || undefined,
            owner: newProject.owner.trim() || "Security Architecture",
            techStack,
        });
    };

    const handleSeedFromSecurityProject = (secId: string) => {
        const match = (ecosystem?.securityProjects || []).find(
            (p: any) => String(p.id) === secId
        );
        setNewProject((prev) => ({
            ...prev,
            linkedSecurityProjectId: secId,
            name: prev.name || (match?.name ?? ""),
            description: prev.description || (match?.description ?? ""),
        }));
    };

    const handleSeedFromAiSystem = (aiSysId: string) => {
        const match = (ecosystem?.aiSystems || []).find(
            (s: any) => String(s.id) === aiSysId
        );
        setNewProject((prev) => ({
            ...prev,
            linkedAiSystemId: aiSysId,
            name: prev.name || (match?.name ?? ""),
            description: prev.description || (match?.description ?? ""),
            owner: prev.owner || (match?.owner ?? ""),
        }));
    };

    const filteredProjects = useMemo(() => {
        return projects.filter((p: any) => {
            const meta = parseProjectMeta(p.techStack);
            const matchesEnv =
                envFilter === "all" ||
                meta.environment.toLowerCase() === envFilter.toLowerCase();
            const q = search.trim().toLowerCase();
            const matchesSearch =
                !q ||
                p.name.toLowerCase().includes(q) ||
                (p.description && p.description.toLowerCase().includes(q)) ||
                (p.owner && p.owner.toLowerCase().includes(q)) ||
                (p.repositoryUrl && p.repositoryUrl.toLowerCase().includes(q));
            const isAiTagged =
                Array.isArray(p.techStack) &&
                p.techStack.some((t: string) => /AI_SYS:|AI_SCOPE:|llm|agent|rag|mcp|openai|anthropic|gemini|ml/i.test(String(t))) ||
                /\b(ai|llm|rag|agent|mcp|copilot|model|ml)\b/i.test(`${p.name || ""} ${p.description || ""}`);
            const matchesAi = !isAiMode || !aiOnlyFilter || isAiTagged;
            return matchesEnv && matchesSearch && matchesAi;
        });
    }, [projects, search, envFilter, isAiMode, aiOnlyFilter]);

    const portfolioMetrics = useMemo(() => {
        const totalModels = projects.reduce((s: number, p: any) => s + (p.threatModelCount || 0), 0);
        const completedModels = projects.reduce((s: number, p: any) => s + (p.completedModelCount || 0), 0);
        const totalRisks = projects.reduce((s: number, p: any) => s + (p.riskCount || 0), 0);
        const openRisks = projects.reduce((s: number, p: any) => s + (p.openRiskCount || 0), 0);
        const openTasks = projects.reduce((s: number, p: any) => s + (p.openTaskCount || 0), 0);
        const totalMappings = projects.reduce((s: number, p: any) => s + (p.controlMappingCount || 0), 0);

        const assessed = projects.filter((p: any) => typeof p.healthScore === "number");
        const avgMitigation =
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
            avgMitigation,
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
                            { label: isAiMode ? "AI Threat Modeling" : "Threat Modeling" },
                        ]}
                    />

                    {/* Executive Header */}
                    <div className={`flex flex-col gap-4 rounded-2xl border p-6 shadow-xs ${isAiMode ? "border-purple-200 bg-gradient-to-br from-purple-50/40 via-white to-indigo-50/30" : "border-slate-200 bg-white"}`}>
                        <div className="flex flex-wrap items-center justify-between gap-3">
                            <div className="flex flex-wrap items-center gap-2.5 min-w-0">
                                <div className={`flex h-9 w-9 items-center justify-center rounded-xl border shrink-0 ${isAiMode ? "bg-purple-100 text-purple-700 border-purple-200" : "bg-indigo-50 text-indigo-600 border-indigo-100"}`}>
                                    {isAiMode ? <Bot className="h-5 w-5" /> : <ShieldAlert className="h-5 w-5" />}
                                </div>
                                <h1 className="text-2xl font-bold tracking-tight text-slate-900">
                                    {isAiMode ? "AI Threat Modeling & Agentic Security" : "Threat Modeling & Security Architecture"}
                                </h1>
                                <Badge className={isAiMode ? "bg-purple-100 text-purple-800 border border-purple-200 font-medium whitespace-nowrap" : "bg-indigo-50 text-indigo-700 border border-indigo-200 font-medium whitespace-nowrap"}>
                                    {isAiMode ? "PRO · MAESTRO · STRIDE-AI · OWASP LLM · ATLAS · SAIF · AISVS" : "STRIDE · PASTA · MITRE ATT&CK · LINDDUN"}
                                </Badge>
                            </div>

                            <div className="flex flex-wrap items-center gap-2.5">
                            <Link href={`/clients/${clientId}/projects`}>
                                <Button variant="outline" size="sm" className="gap-1.5 border-slate-200">
                                    <FolderKanban className="h-4 w-4 text-slate-600" />
                                    Security Projects
                                </Button>
                            </Link>
                            <Link href={`/clients/${clientId}/risks/assessments`}>
                                <Button variant="outline" size="sm" className="gap-1.5 border-slate-200">
                                    <Shield className="h-4 w-4 text-slate-600" />
                                    Risk Register
                                </Button>
                            </Link>
                            <PageGuide
                                title="Threat Modeling Guide"
                                description="Continuous security design integrated across Risks, Threats, Controls, Tasks, and Evidence."
                                rationale="Threat Modeling identifies architectural flaws before code ships and automatically links threats into Enterprise Risk Assessments, Threat Intelligence, Compliance Controls, Remediation Tasks, and Audit Evidence."
                                howToUse={[
                                    {
                                        step: "Register Application Scope",
                                        description: "Create an application card with business criticality, environment, data sensitivity, and optional linkage to an existing Security Project.",
                                        targetId: "dev-new-application-btn",
                                    },
                                    {
                                        step: "Review Workspace Inventory Readiness",
                                        description: "Check connected Enterprise Assets, AI Systems, Vendors, Catalog Threats, and Active Controls available to pull directly onto your diagrams.",
                                        targetId: "dev-ecosystem-banner",
                                    },
                                    {
                                        step: "Design Architecture & Trust Boundaries",
                                        description: "Open an application hub and launch the AntV X6 diagram workbench—apply a Blueprint, import Inventory entities, or import an OWASP Threat Dragon v2 JSON model.",
                                    },
                                    {
                                        step: "Analyze STRIDE Risks & Publish Evidence",
                                        description: "Run automated boundary-crossing STRIDE detection, save a PNG diagram snapshot to the Evidence Repository, export Markdown/PDF reports, and commit risks to the Register.",
                                    },
                                ]}
                                scenarios={[
                                    {
                                        title: "Decomposing a Large SaaS Platform (e.g. GRCompliance)",
                                        example: "Split complex platforms into focused threat models under one application hub: (1) Edge, Auth & Multi-Tenant APIs, (2) File Storage & Document Parsers, and (3) External Connectors & AI Orchestrators.",
                                        auditTip: "Auditors look for explicit Trust Boundary definitions separating Public Internet, Application VPC, and Restricted Data Stores—especially unencrypted flows crossing boundaries.",
                                    },
                                    {
                                        title: "ISO 27001 / PCI-DSS / NIS2 Design Review Gate",
                                        example: "Before releasing a payment or PII-handling microservice, capture a PNG diagram snapshot ('Snapshot to Evidence') and download the Markdown/PDF Threat Assessment Report.",
                                        auditTip: "Every verified TM-* record links straight into All Attached Evidence Repository and appears inside Auditor Evidence Packs.",
                                    },
                                    {
                                        title: "Syncing Engineering Threat Dragon Files into GRC",
                                        example: "Developers who author DFDs in OWASP Threat Dragon Desktop or VS Code can import their v2 .json file directly; embedded threats and trust boundaries populate the Risk Register automatically.",
                                        auditTip: "Confirm committed scenarios have clear owners, remediation tasks under Security Projects, and mapped workspace controls.",
                                    },
                                ]}
                                integrations={[
                                    {
                                        name: "Enterprise Risk Register",
                                        description: "Committed threat scenarios sync bidirectionally with Risk Assessments.",
                                        href: `/clients/${clientId}/risks/assessments`,
                                    },
                                    {
                                        name: "Threat Catalog",
                                        description: "Unique verified threats are published to your workspace Threat Intelligence catalog.",
                                        href: `/clients/${clientId}/risks/threats`,
                                    },
                                    {
                                        name: "Evidence Repository",
                                        description: "Completed threat model sign-offs and PNG snapshots generate verified architectural evidence artifacts.",
                                        href: `/clients/${clientId}/evidence`,
                                    },
                                    {
                                        name: "Security Projects & Tasks",
                                        description: "Mitigation tasks flow directly into Security Projects and Team Action queues.",
                                        href: `/clients/${clientId}/projects`,
                                    },
                                ]}
                                resources={[
                                    {
                                        name: "OWASP Threat Dragon v2",
                                        description: "Standard v2.x DFD JSON format supported natively for round-trip import and export.",
                                        href: "https://owasp.org/www-project-threat-dragon/",
                                    },
                                    {
                                        name: "OWASP ASVS Verification Standard",
                                        description: "Control baseline mapped to STRIDE threats during Mitigation planning.",
                                        href: "https://owasp.org/www-project-application-security-verification-standard/",
                                    },
                                ]}
                            />
                            <Dialog open={isCreateOpen} onOpenChange={setIsCreateOpen}>
                                <DialogTrigger asChild>
                                    <Button id="dev-new-application-btn" className={`gap-1.5 text-white shadow-xs ${isAiMode ? "bg-purple-700 hover:bg-purple-800" : "bg-[#1C4D8D] hover:bg-[#163d70]"}`}>
                                        <Plus className="h-4 w-4" />
                                        {isAiMode ? "New AI Application" : "New Application"}
                                    </Button>
                                </DialogTrigger>
                                <DialogContent className="sm:max-w-[620px] max-h-[88vh] overflow-y-auto bg-white">
                                    <DialogHeader>
                                        <DialogTitle>
                                            {isAiMode
                                                ? "Register AI System / Agent for Threat Modeling"
                                                : "Register Application for Threat Modeling"}
                                        </DialogTitle>
                                        <DialogDescription>
                                            {isAiMode
                                                ? "Define the AI architecture, autonomy, and OWASP AISVS tier so MAESTRO, OWASP LLM/Agentic, and MITRE ATLAS models sync accurately across risks, controls, and evidence."
                                                : "Define the architectural scope and classification so threat models sync accurately across risks, controls, and evidence."}
                                        </DialogDescription>
                                    </DialogHeader>
                                    <form onSubmit={handleCreate} className="space-y-4 pt-1">
                                        {isAiMode ? (
                                            (ecosystem?.aiSystems?.length ?? 0) > 0 && (
                                                <div className="rounded-lg border border-purple-200 bg-purple-50/50 p-3 space-y-1.5">
                                                    <Label className="text-xs font-semibold text-purple-900">
                                                        Optional: Link to Existing AI System Inventory
                                                    </Label>
                                                    <select
                                                        className="w-full rounded-md border border-purple-200 bg-white px-3 py-1.5 text-sm text-slate-800 outline-none focus:border-purple-500"
                                                        value={newProject.linkedAiSystemId}
                                                        onChange={(e) => handleSeedFromAiSystem(e.target.value)}
                                                    >
                                                        <option value="">Standalone AI System / Agent</option>
                                                        {ecosystem?.aiSystems.map((ai: any) => (
                                                            <option key={ai.id} value={String(ai.id)}>
                                                                {ai.name}{ai.riskLevel ? ` (${ai.riskLevel})` : ""}
                                                            </option>
                                                        ))}
                                                    </select>
                                                </div>
                                            )
                                        ) : (
                                            (ecosystem?.securityProjects?.length ?? 0) > 0 && (
                                                <div className="rounded-lg border border-indigo-100 bg-indigo-50/50 p-3 space-y-1.5">
                                                    <Label className="text-xs font-semibold text-indigo-900">
                                                        Optional: Link to Existing Security Project
                                                    </Label>
                                                    <select
                                                        className="w-full rounded-md border border-indigo-200 bg-white px-3 py-1.5 text-sm text-slate-800 outline-none focus:border-indigo-500"
                                                        value={newProject.linkedSecurityProjectId}
                                                        onChange={(e) => handleSeedFromSecurityProject(e.target.value)}
                                                    >
                                                        <option value="">Standalone Application Scope</option>
                                                        {ecosystem?.securityProjects.map((sp: any) => (
                                                            <option key={sp.id} value={String(sp.id)}>
                                                                {sp.name} ({sp.status})
                                                            </option>
                                                        ))}
                                                    </select>
                                                </div>
                                            )
                                        )}

                                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                                            <div className="space-y-1.5">
                                                <Label htmlFor="dev-project-name">
                                                    {isAiMode ? "AI System / Agent Name *" : "Application / System Name *"}
                                                </Label>
                                                <Input
                                                    id="dev-project-name"
                                                    placeholder={isAiMode ? "e.g. Support Triage AI Agent" : "e.g. Customer Billing Portal"}
                                                    value={newProject.name}
                                                    onChange={(e) =>
                                                        setNewProject({ ...newProject, name: e.target.value })
                                                    }
                                                    required
                                                />
                                            </div>
                                            <div className="space-y-1.5">
                                                <Label>{isAiMode ? "AI Owner / Team" : "Technical Owner"}</Label>
                                                <DirectorySelect
                                                    clientId={clientId}
                                                    mode="ownerOrDepartment"
                                                    value={newProject.owner}
                                                    onSelect={(val) =>
                                                        setNewProject({ ...newProject, owner: val })
                                                    }
                                                    placeholder="Select owner or team..."
                                                />
                                            </div>
                                        </div>

                                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                                            {isAiMode ? (
                                                <div className="space-y-1.5">
                                                    <Label htmlFor="dev-project-ai-type">AI Architecture Type</Label>
                                                    <select
                                                        id="dev-project-ai-type"
                                                        className="w-full h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 outline-none focus:border-purple-500"
                                                        value={newProject.aiType}
                                                        onChange={(e) =>
                                                            setNewProject({
                                                                ...newProject,
                                                                aiType: e.target.value,
                                                            })
                                                        }
                                                    >
                                                        <option value="Agentic / Tool-Calling AI">Agentic / Tool-Calling AI</option>
                                                        <option value="RAG / Knowledge Pipeline">RAG / Knowledge Pipeline</option>
                                                        <option value="LLM Chatbot / Copilot">LLM Chatbot / Copilot</option>
                                                        <option value="MCP Server / Multi-Agent">MCP Server / Multi-Agent</option>
                                                        <option value="Fine-Tuned / Foundation Model">Fine-Tuned / Foundation Model</option>
                                                    </select>
                                                </div>
                                            ) : (
                                                <div className="space-y-1.5">
                                                    <Label htmlFor="dev-project-env">Environment</Label>
                                                    <select
                                                        id="dev-project-env"
                                                        className="w-full h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 outline-none focus:border-blue-500"
                                                        value={newProject.environment}
                                                        onChange={(e) =>
                                                            setNewProject({
                                                                ...newProject,
                                                                environment: e.target.value,
                                                            })
                                                        }
                                                    >
                                                        <option value="Production">Production</option>
                                                        <option value="Staging">Staging</option>
                                                        <option value="Internal">Internal / Sandbox</option>
                                                    </select>
                                                </div>
                                            )}
                                            <div className="space-y-1.5">
                                                <Label htmlFor="dev-project-crit">
                                                    {isAiMode ? "EU AI Act / Risk Tier" : "Business Criticality"}
                                                </Label>
                                                <select
                                                    id="dev-project-crit"
                                                    className="w-full h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 outline-none focus:border-blue-500"
                                                    value={newProject.criticality}
                                                    onChange={(e) => {
                                                        const nextCrit = e.target.value;
                                                        setNewProject((prev) => ({
                                                            ...prev,
                                                            criticality: nextCrit,
                                                            asvsLevel: asvsLevelManual
                                                                ? prev.asvsLevel
                                                                : recommendAsvsLevel(nextCrit, prev.dataSensitivity, isAiMode),
                                                        }));
                                                    }}
                                                >
                                                    {isAiMode ? (
                                                        <>
                                                            <option value="Critical">Critical · Regulated / Autonomous</option>
                                                            <option value="High">High-Risk AI (EU AI Act)</option>
                                                            <option value="Medium">Limited Risk AI</option>
                                                            <option value="Low">Minimal Risk AI</option>
                                                        </>
                                                    ) : (
                                                        <>
                                                            <option value="Critical">Critical (Tier 0)</option>
                                                            <option value="High">High (Tier 1)</option>
                                                            <option value="Medium">Medium (Tier 2)</option>
                                                            <option value="Low">Low (Tier 3)</option>
                                                        </>
                                                    )}
                                                </select>
                                            </div>
                                            <div className="space-y-1.5">
                                                <Label htmlFor="dev-project-data">
                                                    {isAiMode ? "Prompt / Training Data" : "Data Sensitivity"}
                                                </Label>
                                                <select
                                                    id="dev-project-data"
                                                    className="w-full h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 outline-none focus:border-blue-500"
                                                    value={newProject.dataSensitivity}
                                                    onChange={(e) => {
                                                        const nextSens = e.target.value;
                                                        setNewProject((prev) => ({
                                                            ...prev,
                                                            dataSensitivity: nextSens,
                                                            asvsLevel: asvsLevelManual
                                                                ? prev.asvsLevel
                                                                : recommendAsvsLevel(prev.criticality, nextSens, isAiMode),
                                                        }));
                                                    }}
                                                >
                                                    <option value="Restricted">Restricted (PII / PCI / PHI)</option>
                                                    <option value="Confidential">Confidential</option>
                                                    <option value="Internal">Internal Use</option>
                                                    <option value="Public">Public</option>
                                                </select>
                                            </div>
                                        </div>

                                        {isAiMode ? (
                                            <div className="rounded-xl border border-purple-200 bg-purple-50/50 p-3 space-y-2">
                                                <div className="flex flex-wrap items-center justify-between gap-2">
                                                    <Label htmlFor="dev-project-aisvs" className="text-xs font-semibold text-purple-950">
                                                        Target OWASP AISVS Verification Level
                                                    </Label>
                                                    <span className="text-[11px] text-purple-700">
                                                        {asvsLevelManual ? "Manually selected" : "Auto-recommended from AI risk tier & data"}
                                                    </span>
                                                </div>
                                                <select
                                                    id="dev-project-aisvs"
                                                    className="w-full h-9 rounded-lg border border-purple-200 bg-white px-3 text-xs font-medium text-slate-900 outline-none focus:border-purple-500"
                                                    value={newProject.asvsLevel}
                                                    onChange={(e) => {
                                                        setAsvsLevelManual(true);
                                                        setNewProject({
                                                            ...newProject,
                                                            asvsLevel: e.target.value as "L1" | "L2" | "L3",
                                                        });
                                                    }}
                                                >
                                                    <option value="L1">AISVS Level 1 — Baseline (Internal assistants, read-only LLMs)</option>
                                                    <option value="L2">AISVS Level 2 — Standard (Production RAG, PII-handling LLMs, tool-calling agents)</option>
                                                    <option value="L3">AISVS Level 3 — High-Assurance (Autonomous multi-agent, MCP actions, EU AI Act High-Risk)</option>
                                                </select>
                                            </div>
                                        ) : (
                                            <div className="rounded-xl border border-indigo-200 bg-indigo-50/50 p-3 space-y-2">
                                                <div className="flex flex-wrap items-center justify-between gap-2">
                                                    <Label htmlFor="dev-project-asvs" className="text-xs font-semibold text-indigo-950">
                                                        Target OWASP ASVS 5.0.0 Verification Level
                                                    </Label>
                                                    <span className="text-[11px] text-indigo-700">
                                                        {asvsLevelManual ? "Manually selected" : "Auto-recommended from criticality & data sensitivity"}
                                                    </span>
                                                </div>
                                                <select
                                                    id="dev-project-asvs"
                                                    className="w-full h-9 rounded-lg border border-indigo-200 bg-white px-3 text-xs font-medium text-slate-900 outline-none focus:border-indigo-500"
                                                    value={newProject.asvsLevel}
                                                    onChange={(e) => {
                                                        setAsvsLevelManual(true);
                                                        setNewProject({
                                                            ...newProject,
                                                            asvsLevel: e.target.value as "L1" | "L2" | "L3",
                                                        });
                                                    }}
                                                >
                                                    <option value="L1">Level 1 — Baseline (70 controls · Public/Internal low-risk web apps)</option>
                                                    <option value="L2">Level 2 — Standard (253 controls · SaaS, PII &amp; B2B web/API apps)</option>
                                                    <option value="L3">Level 3 — High-Assurance (345 controls · Critical, regulated, finance/healthcare)</option>
                                                </select>
                                            </div>
                                        )}

                                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                                            <div className="space-y-1.5">
                                                <Label htmlFor="dev-project-repo">
                                                    {isAiMode ? "Repository / Model Card URL" : "Repository URL"}
                                                </Label>
                                                <Input
                                                    id="dev-project-repo"
                                                    placeholder={isAiMode ? "https://github.com/org/ai-agent" : "https://github.com/org/service"}
                                                    value={newProject.repositoryUrl}
                                                    onChange={(e) =>
                                                        setNewProject({
                                                            ...newProject,
                                                            repositoryUrl: e.target.value,
                                                        })
                                                    }
                                                />
                                            </div>
                                            <div className="space-y-1.5">
                                                <Label htmlFor="dev-project-tags">
                                                    {isAiMode ? "Models & AI Stack Tags" : "Architecture Stack Tags"}
                                                </Label>
                                                <Input
                                                    id="dev-project-tags"
                                                    placeholder={isAiMode ? "GPT-4o, Claude, LangGraph, Pinecone, MCP" : "TypeScript, Postgres, AWS ECS"}
                                                    value={newProject.techTags}
                                                    onChange={(e) =>
                                                        setNewProject({
                                                            ...newProject,
                                                            techTags: e.target.value,
                                                        })
                                                    }
                                                />
                                            </div>
                                        </div>

                                        <div className="space-y-1.5">
                                            <Label htmlFor="dev-project-desc">
                                                {isAiMode
                                                    ? "AI System Scope, Tools & Data Boundaries"
                                                    : "Architecture Scope / Technical Specification"}
                                            </Label>
                                            <Textarea
                                                id="dev-project-desc"
                                                rows={4}
                                                placeholder={
                                                    isAiMode
                                                        ? "Describe base model(s), system prompts, RAG vector stores, MCP tools/plugins, guardrails, and human-in-the-loop approvals..."
                                                        : "Paste technical specs, trust boundaries, external integrations, auth model, and databases..."
                                                }
                                                value={newProject.description}
                                                onChange={(e) =>
                                                    setNewProject({
                                                        ...newProject,
                                                        description: e.target.value,
                                                    })
                                                }
                                            />
                                            {newProject.description.trim().length >= 25 && (
                                                <label className="flex items-center gap-2 rounded-lg border border-purple-200 bg-purple-50/60 px-3 py-2 text-xs font-medium text-purple-900 cursor-pointer">
                                                    <input
                                                        type="checkbox"
                                                        checked={autoGenerateDfd}
                                                        onChange={(e) => setAutoGenerateDfd(e.target.checked)}
                                                        className="accent-purple-700"
                                                    />
                                                    <span>
                                                        {isAiMode
                                                            ? "Auto-generate editable AI Architecture DFD (MAESTRO) from this spec immediately"
                                                            : "Auto-generate editable AntV X6 Data Flow Diagram from this spec immediately"}
                                                    </span>
                                                </label>
                                            )}
                                        </div>

                                        <DialogFooter className="pt-2">
                                            <Button
                                                type="button"
                                                variant="outline"
                                                onClick={() => setIsCreateOpen(false)}
                                            >
                                                Cancel
                                            </Button>
                                            <Button
                                                type="submit"
                                                disabled={createMutation.isPending || createModelForSpecMutation.isPending || generateDfdForSpecMutation.isPending}
                                                className={
                                                    autoGenerateDfd && newProject.description.trim().length >= 25
                                                        ? "bg-purple-700 hover:bg-purple-800 text-white"
                                                        : "bg-[#1C4D8D] hover:bg-[#163d70] text-white"
                                                }
                                            >
                                                {createMutation.isPending || createModelForSpecMutation.isPending || generateDfdForSpecMutation.isPending
                                                    ? "Creating & Designing DFD..."
                                                    : autoGenerateDfd && newProject.description.trim().length >= 25
                                                      ? "Create & Auto-Generate DFD"
                                                      : "Create & Open Hub"}
                                            </Button>
                                        </DialogFooter>
                                    </form>
                                </DialogContent>
                            </Dialog>
                            </div>
                        </div>
                        <p className="max-w-4xl text-sm text-slate-600">
                            {isAiMode
                                ? "Model LLM pipelines, RAG stores, MCP servers, and autonomous agents using CSA MAESTRO, OWASP LLM/Agentic Top 10, MITRE ATLAS, and OWASP AISVS — synced directly with your Risk Register, Controls, and Evidence Repository."
                                : "Map data-flow architectures from workspace assets and vendors; generate STRIDE/PASTA threat scenarios; verify against OWASP ASVS 5.0.0 & SCVS; and synchronize findings directly with the Enterprise Risk Register, Remediation Tasks, and Evidence Repository."}
                        </p>
                    </div>

                    {/* Portfolio Telemetry Strip */}
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
                        <Card className="border-slate-200 bg-white shadow-xs">
                            <CardContent className="p-4 flex items-center justify-between">
                                <div>
                                    <p className="text-xs font-medium text-slate-500">Applications</p>
                                    <p className="mt-1 text-2xl font-bold text-slate-900">{projects.length}</p>
                                    <p className="mt-0.5 text-xs text-slate-500">In security scope</p>
                                </div>
                                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100 text-slate-700">
                                    <Layers className="h-5 w-5" />
                                </div>
                            </CardContent>
                        </Card>

                        <Card className="border-slate-200 bg-white shadow-xs">
                            <CardContent className="p-4 flex items-center justify-between">
                                <div>
                                    <p className="text-xs font-medium text-slate-500">Threat Models</p>
                                    <p className="mt-1 text-2xl font-bold text-slate-900">
                                        {portfolioMetrics.totalModels}
                                    </p>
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
                                    <p className="text-xs font-medium text-slate-500">Open Threat Risks</p>
                                    <p className="mt-1 text-2xl font-bold text-slate-900">
                                        {portfolioMetrics.openRisks}
                                    </p>
                                    <p className="mt-0.5 text-xs text-slate-500">
                                        of {portfolioMetrics.totalRisks} synced to Risk Register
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
                                    <p className="text-xs font-medium text-slate-500">Mitigation Posture</p>
                                    <p className="mt-1 text-2xl font-bold text-slate-900">
                                        {portfolioMetrics.avgMitigation !== null
                                            ? `${portfolioMetrics.avgMitigation}%`
                                            : "—"}
                                    </p>
                                    <p className="mt-0.5 text-xs text-slate-500">
                                        {portfolioMetrics.avgMitigation !== null
                                            ? `${portfolioMetrics.totalMappings} controls linked`
                                            : "Awaiting first model"}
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
                                    <p className="mt-1 text-2xl font-bold text-slate-900">
                                        {portfolioMetrics.openTasks}
                                    </p>
                                    <Link
                                        href={`/clients/${clientId}/projects`}
                                        className="mt-0.5 inline-flex items-center gap-1 text-xs font-medium text-[#1C4D8D] hover:underline"
                                    >
                                        Open Security Projects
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
                    {isAiMode && (
                        <div className="rounded-xl border border-purple-200 bg-purple-50/50 p-4 shadow-xs flex flex-col gap-2.5 md:flex-row md:items-center md:justify-between">
                            <div className="flex flex-wrap items-center gap-1.5 text-xs">
                                <span className="font-semibold text-purple-900 mr-1 flex items-center gap-1">
                                    <Bot className="h-3.5 w-3.5 text-purple-700" />
                                    10 AI Threat Frameworks:
                                </span>
                                {["CSA MAESTRO (7-Layer)", "Microsoft STRIDE-AI", "OWASP LLM Top 10", "OWASP Agentic", "MITRE ATLAS", "Google SAIF", "NIST AI 100-2", "OWASP AISVS", "PLOT4ai", "AI Full Suite"].map((fw) => (
                                    <Badge key={fw} variant="outline" className="bg-white border-purple-200 text-purple-800 text-[11px]">
                                        {fw}
                                    </Badge>
                                ))}
                            </div>
                            <Button
                                type="button"
                                size="sm"
                                variant={aiOnlyFilter ? "default" : "outline"}
                                onClick={() => setAiOnlyFilter((v) => !v)}
                                className={`shrink-0 h-7 text-xs ${aiOnlyFilter ? "bg-purple-700 hover:bg-purple-800 text-white" : "bg-white border-purple-200 text-purple-800 hover:bg-purple-100"}`}
                            >
                                {aiOnlyFilter ? "Showing AI-Scoped Apps" : "Filter AI-Scoped Only"}
                            </Button>
                        </div>
                    )}

                    <div id="dev-ecosystem-banner" className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
                        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                            <div className="flex items-center gap-2 text-sm font-medium text-slate-800">
                                <Sparkles className="h-4 w-4 text-indigo-600 shrink-0" />
                                <span>Workspace Context Ready for Threat Modeling:</span>
                            </div>
                            <div className="flex flex-wrap items-center gap-2 text-xs">
                                <Link href={`/clients/${clientId}/assets`}>
                                    <Badge variant="outline" className="gap-1.5 py-1 px-2.5 hover:bg-slate-50 cursor-pointer">
                                        <Server className="h-3.5 w-3.5 text-sky-600" />
                                        {ecosystem?.assets?.length ?? 0} Enterprise Assets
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
                                        <ShieldAlert className="h-3.5 w-3.5 text-rose-600" />
                                        {ecosystem?.threats?.length ?? 0} Catalog Threats
                                    </Badge>
                                </Link>
                                <Link href={`/clients/${clientId}/controls`}>
                                    <Badge variant="outline" className="gap-1.5 py-1 px-2.5 hover:bg-slate-50 cursor-pointer">
                                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                                        {ecosystem?.workspaceControls?.length ?? 0} Active Controls
                                    </Badge>
                                </Link>
                                <Link href={`/clients/${clientId}/evidence`}>
                                    <Badge variant="outline" className="gap-1.5 py-1 px-2.5 hover:bg-slate-50 cursor-pointer">
                                        <FileCheck2 className="h-3.5 w-3.5 text-indigo-600" />
                                        Evidence Sync Enabled
                                    </Badge>
                                </Link>
                            </div>
                        </div>
                    </div>

                    {/* Search & Environment Filter Toolbar */}
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                        <div className="relative w-full max-w-md">
                            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                            <Input
                                placeholder="Search applications, owners, or repositories..."
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                style={{ paddingLeft: "2.5rem" }}
                                className="border-slate-200 bg-white"
                            />
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                            {["all", "Production", "Staging", "Internal"].map((env) => (
                                <Button
                                    key={env}
                                    type="button"
                                    size="sm"
                                    variant={envFilter === env ? "default" : "outline"}
                                    onClick={() => setEnvFilter(env)}
                                    className={
                                        envFilter === env
                                            ? "bg-[#1C4D8D] text-white hover:bg-[#163d70]"
                                            : "border-slate-200 bg-white text-slate-700"
                                    }
                                >
                                    {env === "all" ? "All Environments" : env}
                                </Button>
                            ))}
                        </div>
                    </div>

                    {/* Projects Grid / Empty States */}
                    {isPending ? (
                        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
                            {[1, 2, 3].map((idx) => (
                                <div
                                    key={idx}
                                    className="h-64 animate-pulse rounded-2xl border border-slate-200 bg-white p-6"
                                />
                            ))}
                        </div>
                    ) : filteredProjects.length === 0 ? (
                        <Card className="border-dashed border-2 border-slate-300 bg-white/80">
                            <CardContent className="flex flex-col items-center justify-center py-14 text-center">
                                <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600 mb-4">
                                    <ShieldAlert className="h-7 w-7" />
                                </div>
                                <h3 className="text-lg font-semibold text-slate-900">
                                    {projects.length === 0
                                        ? "No applications registered for threat modeling yet"
                                        : "No matching applications"}
                                </h3>
                                <p className="mt-1.5 max-w-md text-sm text-slate-500">
                                    {projects.length === 0
                                        ? "Register an application or import scope from a Security Project to start building STRIDE diagrams synced with your Risk Register and Evidence Repository."
                                        : "Adjust your search query or environment filter to see other registered applications."}
                                </p>
                                <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                                    {projects.length === 0 ? (
                                        <>
                                            <Button
                                                onClick={() => setIsCreateOpen(true)}
                                                className="gap-1.5 bg-[#1C4D8D] hover:bg-[#163d70] text-white"
                                            >
                                                <Plus className="h-4 w-4" />
                                                Register First Application
                                            </Button>
                                            <Link href={`/clients/${clientId}/projects`}>
                                                <Button variant="outline">View Security Projects</Button>
                                            </Link>
                                        </>
                                    ) : (
                                        <Button
                                            variant="outline"
                                            onClick={() => {
                                                setSearch("");
                                                setEnvFilter("all");
                                            }}
                                        >
                                            Reset Filters
                                        </Button>
                                    )}
                                </div>
                            </CardContent>
                        </Card>
                    ) : (
                        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
                            {filteredProjects.map((project: any) => {
                                const meta = parseProjectMeta(project.techStack);
                                const lastActiveText = project.lastActivityAt
                                    ? formatDistanceToNow(new Date(project.lastActivityAt), { addSuffix: true })
                                    : "Recently created";

                                return (
                                    <Card
                                        key={project.id}
                                        className="group flex flex-col border-slate-200 bg-white shadow-xs transition-all hover:border-indigo-300 hover:shadow-md"
                                    >
                                        <CardHeader className="pb-3 space-y-2.5">
                                            <div className="flex items-start justify-between gap-2">
                                                <div className="flex flex-wrap items-center gap-1.5">
                                                    <Badge
                                                        variant="outline"
                                                        className={criticalityBadgeClass(meta.criticality)}
                                                    >
                                                        {meta.criticality}
                                                    </Badge>
                                                    <Badge
                                                        variant="outline"
                                                        className={sensitivityBadgeClass(meta.dataSensitivity)}
                                                    >
                                                        {meta.dataSensitivity}
                                                    </Badge>
                                                    <Badge
                                                        variant="outline"
                                                        className="bg-slate-50 text-slate-600 border-slate-200"
                                                    >
                                                        {meta.environment}
                                                    </Badge>
                                                    {meta.aisvsLevel ? (
                                                        <Badge
                                                            variant="outline"
                                                            className="bg-purple-50 text-purple-800 border-purple-200"
                                                        >
                                                            AISVS {meta.aisvsLevel}
                                                        </Badge>
                                                    ) : meta.asvsLevel ? (
                                                        <Badge
                                                            variant="outline"
                                                            className="bg-indigo-50 text-indigo-800 border-indigo-200"
                                                        >
                                                            ASVS {meta.asvsLevel}
                                                        </Badge>
                                                    ) : null}
                                                    {meta.aiType && (
                                                        <Badge
                                                            variant="outline"
                                                            className="bg-fuchsia-50 text-fuchsia-800 border-fuchsia-200"
                                                        >
                                                            {meta.aiType}
                                                        </Badge>
                                                    )}
                                                </div>

                                                <AlertDialog>
                                                    <AlertDialogTrigger asChild>
                                                        <Button
                                                            type="button"
                                                            variant="ghost"
                                                            size="icon"
                                                            className="h-7 w-7 text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                                                            title="Delete application"
                                                        >
                                                            <Trash2 className="h-3.5 w-3.5" />
                                                        </Button>
                                                    </AlertDialogTrigger>
                                                    <AlertDialogContent className="bg-white">
                                                        <AlertDialogHeader>
                                                            <AlertDialogTitle>Delete Application?</AlertDialogTitle>
                                                            <AlertDialogDescription>
                                                                This deletes <strong>{project.name}</strong> and its
                                                                associated threat models. Linked risks already pushed to
                                                                the Enterprise Risk Register should be reviewed
                                                                separately.
                                                            </AlertDialogDescription>
                                                        </AlertDialogHeader>
                                                        <AlertDialogFooter>
                                                            <AlertDialogCancel>Cancel</AlertDialogCancel>
                                                            <AlertDialogAction
                                                                className="bg-rose-600 hover:bg-rose-700 text-white"
                                                                onClick={() =>
                                                                    deleteMutation.mutate({
                                                                        clientId: clientId!,
                                                                        id: project.id,
                                                                    })
                                                                }
                                                            >
                                                                Delete Application
                                                            </AlertDialogAction>
                                                        </AlertDialogFooter>
                                                    </AlertDialogContent>
                                                </AlertDialog>
                                            </div>

                                            <div>
                                                <CardTitle className="text-lg font-semibold text-slate-900 group-hover:text-[#1C4D8D] transition-colors">
                                                    <Link href={`/clients/${clientId}/dev/projects/${project.id}`}>
                                                        {project.name}
                                                    </Link>
                                                </CardTitle>
                                                <CardDescription className="mt-1 line-clamp-2 text-xs text-slate-500">
                                                    {project.description || "No architectural description added yet."}
                                                </CardDescription>
                                            </div>
                                        </CardHeader>

                                        <CardContent className="flex-1 space-y-4 pt-0">
                                            {/* Real Cross-Module Telemetry Grid */}
                                            <div className="grid grid-cols-4 gap-2 rounded-xl border border-slate-100 bg-slate-50/70 p-2.5 text-center">
                                                <div>
                                                    <p className="text-[11px] font-medium text-slate-500">Models</p>
                                                    <p className="text-sm font-bold text-slate-900">
                                                        {project.threatModelCount || 0}
                                                    </p>
                                                </div>
                                                <div>
                                                    <p className="text-[11px] font-medium text-slate-500">Open Risks</p>
                                                    <p className="text-sm font-bold text-amber-700">
                                                        {project.openRiskCount || 0}
                                                    </p>
                                                </div>
                                                <div>
                                                    <p className="text-[11px] font-medium text-slate-500">Controls</p>
                                                    <p className="text-sm font-bold text-emerald-700">
                                                        {project.controlMappingCount || 0}
                                                    </p>
                                                </div>
                                                <div>
                                                    <p className="text-[11px] font-medium text-slate-500">Tasks</p>
                                                    <p className="text-sm font-bold text-sky-700">
                                                        {project.openTaskCount || 0}
                                                    </p>
                                                </div>
                                            </div>

                                            {/* Health Bar */}
                                            <div className="space-y-1.5">
                                                <div className="flex items-center justify-between text-xs">
                                                    <span className="font-medium text-slate-600">
                                                        Mitigation Readiness
                                                    </span>
                                                    <span className="font-semibold text-slate-900">
                                                        {typeof project.healthScore === "number"
                                                            ? `${project.healthScore}%`
                                                            : "Not assessed"}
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
                                                            width: `${
                                                                typeof project.healthScore === "number"
                                                                    ? Math.max(project.healthScore, 6)
                                                                    : 0
                                                            }%`,
                                                        }}
                                                    />
                                                </div>
                                            </div>

                                            {/* Meta Row */}
                                            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                                                <span>
                                                    Owner:{" "}
                                                    <strong className="font-medium text-slate-700">
                                                        {project.owner || "Unassigned"}
                                                    </strong>
                                                </span>
                                                {project.repositoryUrl && (
                                                    <a
                                                        href={project.repositoryUrl}
                                                        target="_blank"
                                                        rel="noreferrer"
                                                        className="inline-flex items-center gap-1 text-[#1C4D8D] hover:underline"
                                                    >
                                                        Repository
                                                        <ExternalLink className="h-3 w-3" />
                                                    </a>
                                                )}
                                            </div>
                                        </CardContent>

                                        <CardFooter className="flex items-center justify-between border-t border-slate-100 bg-slate-50/40 px-5 py-3">
                                            <span className="text-[11px] text-slate-500">
                                                Updated {lastActiveText}
                                            </span>
                                            <Link href={`/clients/${clientId}/dev/projects/${project.id}`}>
                                                <Button
                                                    size="sm"
                                                    variant="ghost"
                                                    className="h-8 gap-1 text-xs font-semibold text-[#1C4D8D] hover:bg-indigo-50"
                                                >
                                                    Open Threat Hub
                                                    <ChevronRight className="h-3.5 w-3.5" />
                                                </Button>
                                            </Link>
                                        </CardFooter>
                                    </Card>
                                );
                            })}
                        </div>
                    )}
                </div>
            </div>
        </DashboardLayout>
    );
};

export default DevProjectsList;
