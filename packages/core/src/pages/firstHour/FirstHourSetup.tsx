import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useParams } from "wouter";
import {
    AlertTriangle,
    Activity,
    ArrowRight,
    BookOpen,
    Bot,
    Building2,
    Check,
    CheckCircle2,
    ChevronDown,
    ChevronRight,
    ChevronUp,
    ClipboardCheck,
    Clock,
    ExternalLink,
    FileText,
    FolderKanban,
    Globe,
    LayoutDashboard,
    Loader2,
    Plug,
    RefreshCw,
    Scale,
    ShieldCheck,
    SkipForward,
    Sparkles,
    Users,
    Zap,
} from "lucide-react";
import DashboardLayout from "@/components/DashboardLayout";
import { WorkspaceRequiredNotice } from "@/components/WorkspaceRequiredNotice";
import { useClientContext } from "@/contexts/ClientContext";
import { ui } from "@/i18n/ui";
import { trpc } from "@/lib/trpc";
import { Badge } from "@complianceos/ui/ui/badge";
import { Button } from "@complianceos/ui/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@complianceos/ui/ui/card";
import { Input } from "@complianceos/ui/ui/input";
import { Label } from "@complianceos/ui/ui/label";
import { Progress } from "@complianceos/ui/ui/progress";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@complianceos/ui/ui/select";
import { EU_COUNTRIES } from "@/lib/nis2/competent-authorities";
import { toast } from "sonner";
import {
    COMPANY_SIZES,
    FIRST_HOUR_STEPS,
    FRAMEWORK_IDS,
    FRAMEWORK_NAMES,
    SECTORS,
    SETUP_REASONS,
    type CompanySize,
    type EvidenceProvider,
    type FirstHourStep,
    type FrameworkId,
    type Sector,
    type SetupAnswers,
    type SetupReason,
} from "@/lib/firstHour/types";

const STEP_LABEL: Record<FirstHourStep, () => string> = {
    questions: () => ui("firstHour.stepQuestions"),
    frameworks: () => ui("firstHour.stepFrameworks"),
    pack: () => ui("firstHour.stepPack"),
    evidence: () => ui("firstHour.stepEvidence"),
    gaps: () => "Implementation Plan",
};

const FRAMEWORK_TO_PLAYBOOK_ID: Record<string, string> = {
    iso27001: "iso27001-2022-readiness",
    soc2: "soc2-type2-readiness",
    nis2: "nis2-directive-full-compliance",
    dora: "nis2-dora-resilience",
    gdpr: "gdpr-privacy-rollout",
    pci_dss: "pci-dss-v4-cde-rollout",
    eu_ai_act: "eu-ai-act-iso42001",
    iso42001: "eu-ai-act-iso42001",
};

const SIZE_LABEL: Record<CompanySize, () => string> = {
    "1-49": () => ui("firstHour.sizeSmall"),
    "50-249": () => ui("firstHour.sizeMid"),
    "250-999": () => ui("firstHour.sizeLarge"),
    "1000+": () => ui("firstHour.sizeEnterprise"),
};

const SECTOR_LABEL: Record<Sector, () => string> = {
    technology: () => ui("firstHour.sectorTechnology"),
    finance: () => ui("firstHour.sectorFinance"),
    health: () => ui("firstHour.sectorHealth"),
    energy: () => ui("firstHour.sectorEnergy"),
    public: () => ui("firstHour.sectorPublic"),
    manufacturing: () => ui("firstHour.sectorManufacturing"),
    other: () => ui("firstHour.sectorOther"),
};

const REASON_LABEL: Record<SetupReason, () => string> = {
    customer_soc2: () => ui("firstHour.reasonSoc2"),
    iso27001: () => ui("firstHour.reasonIso"),
    nis2: () => ui("firstHour.reasonNis2"),
    dora: () => ui("firstHour.reasonDora"),
    unsure: () => ui("firstHour.reasonUnsure"),
};

const ACTION_LABEL: Record<"policy" | "owner" | "evidence", () => string> = {
    policy: () => ui("firstHour.actionPolicy"),
    owner: () => ui("firstHour.actionOwner"),
    evidence: () => ui("firstHour.actionEvidence"),
};

function choiceClass(active: boolean): string {
    return active
        ? "border-blue-900 bg-[#1C4D8D] text-white ring-2 ring-blue-700/30 font-semibold shadow-sm"
        : "border-slate-300 bg-white text-slate-800 hover:border-slate-400 hover:bg-slate-50";
}

export default function FirstHourSetup() {
    const params = useParams<{ id?: string }>();
    const [, setLocation] = useLocation();
    const { selectedClientId } = useClientContext();
    const clientId = Number(params?.id || selectedClientId || 0) || 0;
    const utils = trpc.useUtils();
    const setup = trpc.firstHour.get.useQuery({ clientId }, { enabled: clientId > 0 });
    const playbooksQuery = trpc.implementation.listPlaybooks.useQuery(undefined, { enabled: clientId > 0 });
    const existingPlansQuery = trpc.implementation.list.useQuery({ clientId }, { enabled: clientId > 0 });
    const [launchingPlaybookId, setLaunchingPlaybookId] = useState<string | null>(null);
    const save = trpc.firstHour.save.useMutation();
    const createFromPlaybook = trpc.implementation.createFromPlaybook.useMutation({
        onSuccess: (res: any) => {
            setLaunchingPlaybookId(null);
            toast.success(`Created "${res.title}" (${res.taskCount} PDCA tasks ready)`);
            utils.implementation.list.invalidate({ clientId });
            setLocation(`/clients/${clientId}/implementation/plan/${res.planId}`);
        },
        onError: (err: any) => {
            setLaunchingPlaybookId(null);
            toast.error(err.message || "Failed to create implementation plan");
        },
    });
    const createCustomPlan = trpc.implementation.create.useMutation({
        onSuccess: (plan: any) => {
            setLaunchingPlaybookId(null);
            toast.success(`Created "${plan.title}" with starter PDCA milestones`);
            utils.implementation.list.invalidate({ clientId });
            setLocation(`/clients/${clientId}/implementation/plan/${plan.id}`);
        },
        onError: (err: any) => {
            setLaunchingPlaybookId(null);
            toast.error(err.message || "Failed to create implementation plan");
        },
    });
    const loadPack = trpc.firstHour.load.useMutation();
    const connect = {
        isPending: false,
        mutate: (_args?: any, opts?: any) => {
            toast.info("Automatic cloud collectors are available in Official Business Premium (Free Forever).");
            opts?.onError?.(new Error("Premium feature"));
        },
    };
    const runFirstScan = trpc.automatedMonitors.runChecks.useMutation({
        onSuccess: (res) => {
            setFirstScanResult(res);
            toast.success(`First scan complete: ${res.passing}/${res.evaluated} automated checks passing!`);
            utils.automatedMonitors.list.invalidate({ clientId });
        },
        onError: (err) => toast.error(err.message || "Failed to run automated scan"),
    });
    const [step, setStep] = useState<FirstHourStep>("questions");
    const hrisConfigQuery = trpc.hris.getConfig.useQuery(
        { clientId },
        { enabled: clientId > 0 && step === "evidence", retry: false }
    );
    const [firstScanResult, setFirstScanResult] = useState<{
        evaluated: number;
        passing: number;
        failing: number;
        checkedAt: string;
    } | null>(null);
    const jurisdictionSettings = trpc.nis2Jurisdictions.settings.useQuery(
        { clientId },
        { enabled: clientId > 0, retry: false },
    );
    const saveJurisdiction = trpc.nis2Jurisdictions.saveSettings.useMutation({
        onSuccess: () => {
            utils.nis2Jurisdictions.settings.invalidate({ clientId });
        },
    });

    const [answers, setAnswers] = useState<SetupAnswers>({
        companySize: null,
        inEu: null,
        sector: null,
        reason: null,
    });
    const [picked, setPicked] = useState<FrameworkId[]>([]);
    const [hydrated, setHydrated] = useState(false);
    const [mainCountry, setMainCountry] = useState<string>("EU");
    const [jurisdictionHydrated, setJurisdictionHydrated] = useState(false);
    const isSpecificEuCountry = mainCountry.length === 2 && mainCountry !== "EU" && mainCountry !== "OTHER";
    const jurisdictionStatus = trpc.nis2Jurisdictions.status.useQuery(
        { clientId, countryCode: mainCountry },
        { enabled: clientId > 0 && isSpecificEuCountry, retry: false },
    );
    const [provider, setProvider] = useState<EvidenceProvider>("github");
    const [token, setToken] = useState("");
    const [accessKeyId, setAccessKeyId] = useState("");
    const [secretAccessKey, setSecretAccessKey] = useState("");
    const [region, setRegion] = useState("");
    const [repository, setRepository] = useState("");
    const [azureTenantId, setAzureTenantId] = useState("");
    const [azureClientId, setAzureClientId] = useState("");
    const [azureClientSecret, setAzureClientSecret] = useState("");
    const [azureSubscriptionId, setAzureSubscriptionId] = useState("");
    const [gcpProjectId, setGcpProjectId] = useState("");
    const [gcpServiceAccountJson, setGcpServiceAccountJson] = useState("");
    const [httpEndpointUrl, setHttpEndpointUrl] = useState("");
    const [httpBearerToken, setHttpBearerToken] = useState("");
    const [showGuide, setShowGuide] = useState(false);
    const gapsMarked = useRef(false);
    const autoPackTriggered = useRef(false);

    useEffect(() => {
        if (!setup.data || hydrated) return;
        setStep(setup.data.state.currentStep);
        setAnswers(setup.data.state.answers);
        const initial = setup.data.state.selectedFrameworks.length > 0
            ? setup.data.state.selectedFrameworks
            : setup.data.recommendation.map((item) => item.id);
        setPicked(initial);
        setHydrated(true);
    }, [setup.data, hydrated]);

    useEffect(() => {
        if (!jurisdictionSettings.data || jurisdictionHydrated) return;
        if (jurisdictionSettings.data.mainCountry) {
            setMainCountry(jurisdictionSettings.data.mainCountry);
        } else if (answers.inEu === false) {
            setMainCountry("OTHER");
        } else {
            setMainCountry("EU");
        }
        setJurisdictionHydrated(true);
    }, [jurisdictionSettings.data, jurisdictionHydrated, answers.inEu]);

    const recommendationKey = (setup.data?.recommendation ?? []).map((item) => item.id).join(",");
    useEffect(() => {
        if (step !== "frameworks" || !setup.data) return;
        if (setup.data.state.selectedFrameworks.length > 0) {
            setPicked(setup.data.state.selectedFrameworks);
            return;
        }
        setPicked(setup.data.recommendation.map((item) => item.id));
    }, [step, recommendationKey]);

    useEffect(() => {
        if (step !== "gaps" || !setup.data || gapsMarked.current) return;
        if (setup.data.state.completedSteps.includes("gaps") || setup.data.state.skippedSteps.includes("gaps")) return;
        gapsMarked.current = true;
        save.mutate({ clientId, completeStep: "gaps" }, {
            onSuccess: () => { utils.firstHour.get.invalidate({ clientId }); },
        });
    }, [step, setup.data, clientId, save, utils]);

    async function runLoadPack() {
        try {
            const result = await loadPack.mutateAsync({ clientId });
            if (result.alreadyPresent) {
                toast.success("Controls and starter policies for your selected frameworks are ready.");
            } else {
                toast.success(ui("firstHour.loadedSummary", { controls: result.controlsAdded, policies: result.policiesAdded }));
            }
            await utils.firstHour.get.invalidate({ clientId });
            setStep("evidence");
        } catch {
            toast.error(ui("firstHour.error"));
        }
    }

    useEffect(() => {
        if (step !== "pack" || !setup.data || loadPack.isPending) return;
        const alreadyDone =
            setup.data.state.completedSteps.includes("pack") ||
            setup.data.state.skippedSteps.includes("pack");
        if (alreadyDone || autoPackTriggered.current) return;
        autoPackTriggered.current = true;
        void runLoadPack();
    }, [step, setup.data, loadPack.isPending]);

    if (!clientId) {
        return (
            <DashboardLayout>
                <div className="p-8 max-w-3xl mx-auto">
                    <WorkspaceRequiredNotice />
                </div>
            </DashboardLayout>
        );
    }

    const progress = setup.data?.progress;
    const recommendation = setup.data?.recommendation ?? [];
    const evidence = setup.data?.evidence;

    async function persist(input: Parameters<typeof save.mutateAsync>[0]) {
        const result = await save.mutateAsync(input);
        setStep(result.state.currentStep);
        await utils.firstHour.get.invalidate({ clientId });
        return result;
    }

    function toggleFramework(id: FrameworkId) {
        setPicked((current) => {
            if (current.includes(id)) return current.filter((item) => item !== id);
            return [...current, id];
        });
    }

    const busy = save.isPending || loadPack.isPending || connect.isPending;

    return (
        <DashboardLayout fullWidth={true}>
            <div className="w-full max-w-full p-6 space-y-6 pb-16" data-testid="first-hour-setup">
                <div className="bg-card border border-border rounded-xl p-6 shadow-xs space-y-3">
                    <div className="flex items-center justify-between gap-4 flex-wrap">
                        <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-xl bg-sky-50 border border-sky-200 flex items-center justify-center text-sky-600 shrink-0">
                                <Clock className="h-5 w-5" />
                            </div>
                            <div>
                                <h1 className="text-2xl font-bold text-foreground tracking-tight">{ui("firstHour.title")}</h1>
                                <p className="text-sm text-muted-foreground">Set up your workspace, load your frameworks, and launch your compliance program.</p>
                            </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                            <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                className="h-8 gap-1.5 rounded-full border-[#1C4D8D]/30 text-xs text-[#1C4D8D] hover:bg-[#1C4D8D]/5"
                                onClick={() => setShowGuide((v) => !v)}
                            >
                                <BookOpen className="h-3.5 w-3.5" />
                                Page Guide (400+ Connectors)
                                {showGuide ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                            </Button>
                            <div className="flex items-center gap-2 text-xs font-semibold text-muted-foreground bg-muted/60 border border-border rounded-full px-3 py-1">
                                <span>{ui("firstHour.progress")}</span>
                                <span className="text-foreground">{progress?.percent ?? 0}%</span>
                            </div>
                        </div>
                    </div>
                    <p className="text-xs text-muted-foreground">{ui("firstHour.leaveNote")}</p>
                    <Progress value={progress?.percent ?? 0} className="h-2" />
                </div>

                {showGuide && (
                    <Card className="border-[#1C4D8D]/25 bg-slate-50/80 shadow-xs">
                        <CardHeader className="pb-3">
                            <CardTitle className="text-base flex items-center gap-2">
                                <BookOpen className="h-4 w-4 text-[#1C4D8D]" />
                                First Hour &amp; Auto-Evidence Connectors Guide (400+ Integrations)
                            </CardTitle>
                            <CardDescription className="text-xs">
                                First Hour only asks for 1 starter source so you can generate your initial gap list quickly. You can connect up to 400+ Cloud, Identity, Endpoint, DevOps, and SaaS tools anytime after setup.
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-4 text-xs">
                            <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-5">
                                <div className="rounded-md border bg-white p-3 space-y-1">
                                    <p className="font-semibold text-slate-900">1. Native Direct (8)</p>
                                    <p className="text-slate-600 leading-relaxed">
                                        GitHub, AWS, Microsoft Azure, Google Cloud (GCP), Entra ID, Google Workspace, Okta, and Custom HTTP/API.
                                    </p>
                                </div>
                                <div className="rounded-md border bg-white p-3 space-y-1">
                                    <p className="font-semibold text-slate-900">2. Prowler OCSF</p>
                                    <p className="text-slate-600 leading-relaxed">
                                        1,000+ automated cloud &amp; SaaS checks across AWS, Azure, GCP, M365, Kubernetes, GitHub &amp; Cloudflare.
                                    </p>
                                </div>
                                <div className="rounded-md border bg-white p-3 space-y-1">
                                    <p className="font-semibold text-slate-900">3. Steampipe (140+)</p>
                                    <p className="text-slate-600 leading-relaxed">
                                        Powerpipe benchmarks for GitLab, Jira, Datadog, Snowflake, MongoDB, Slack, Terraform, and 140+ plugins.
                                    </p>
                                </div>
                                <div className="rounded-md border bg-white p-3 space-y-1">
                                    <p className="font-semibold text-slate-900">4. FleetDM / Osquery</p>
                                    <p className="text-slate-600 leading-relaxed">
                                        Endpoint &amp; MDM compliance for macOS, Windows &amp; Linux (disk encryption, firewall, EDR, OS patching).
                                    </p>
                                </div>
                                <div className="rounded-md border bg-white p-3 space-y-1">
                                    <p className="font-semibold text-slate-900">5. n8n Hub (400+ SaaS)</p>
                                    <p className="text-slate-600 leading-relaxed">
                                        Connect CrowdStrike, Jamf, Intune, BambooHR, Rippling, Workday, Snyk, PagerDuty, Jira &amp; 400+ SaaS apps.
                                    </p>
                                </div>
                            </div>
                            <div className="rounded-md border border-blue-200 bg-blue-50/60 p-3 flex flex-wrap items-center justify-between gap-2">
                                <p className="text-slate-800">
                                    <strong>How to add more later:</strong> Open <strong>Integrations → Auto-Evidence Connectors</strong> to create a connector token, download ready-made Prowler / Steampipe / FleetDM / n8n templates, and stream live evidence to <code className="bg-white px-1 py-0.5 rounded border">POST /api/evidence/ingest</code>.
                                </p>
                                <div className="flex items-center gap-3 shrink-0">
                                    <Link href={`/clients/${clientId}/integrations`} className="inline-flex items-center gap-1 font-semibold text-[#1C4D8D] hover:underline">
                                        Open Auto-Evidence Connectors <ExternalLink className="h-3 w-3" />
                                    </Link>
                                    <Link href={`/clients/${clientId}/evidence`} className="inline-flex items-center gap-1 font-semibold text-[#1C4D8D] hover:underline">
                                        IdP &amp; Evidence Hub <ExternalLink className="h-3 w-3" />
                                    </Link>
                                </div>
                            </div>
                        </CardContent>
                    </Card>
                )}

                <ol className="grid gap-2.5 sm:grid-cols-5" data-testid="first-hour-steps">
                    {FIRST_HOUR_STEPS.map((id, index) => {
                        const status = progress?.steps.find((item) => item.id === id)?.status;
                        const current = step === id;
                        return (
                            <li key={id}>
                                <button
                                    type="button"
                                    className={`flex w-full items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-left text-xs font-semibold shadow-xs transition-all cursor-pointer ${
                                        current
                                            ? "border-blue-900 bg-[#1C4D8D] text-white ring-2 ring-blue-700/30 shadow-sm"
                                            : "border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50"
                                    }`}
                                    onClick={() => {
                                        setStep(id);
                                        persist({ clientId, currentStep: id }).catch(() => toast.error(ui("firstHour.error")));
                                    }}
                                >
                                    <span
                                        className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                                            status === "complete"
                                                ? current ? "bg-emerald-500 text-white" : "bg-emerald-100 text-emerald-700"
                                                : current
                                                ? "bg-white text-[#1C4D8D]"
                                                : "bg-slate-100 text-slate-600"
                                        }`}
                                    >
                                        {status === "complete" ? <Check className="h-3.5 w-3.5" /> : index + 1}
                                    </span>
                                    <span className="truncate">{STEP_LABEL[id]()}</span>
                                </button>
                            </li>
                        );
                    })}
                </ol>

                {setup.isLoading && <p className="text-sm text-muted-foreground">{ui("firstHour.loading")}</p>}

                {step === "questions" && (
                    <Card data-testid="first-hour-step-questions" className="bg-card border border-border border-t-[3px] border-t-sky-500 rounded-xl shadow-xs">
                        <CardHeader>
                            <CardTitle className="text-lg font-bold text-foreground">{ui("firstHour.stepQuestions")}</CardTitle>
                            <CardDescription className="text-muted-foreground">{ui("firstHour.coreNote")}</CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-6">
                            <fieldset className="space-y-2">
                                <legend className="text-sm font-semibold text-foreground">{ui("firstHour.companySize")}</legend>
                                <div className="flex flex-wrap gap-2">
                                    {COMPANY_SIZES.map((size) => (
                                        <button key={size} type="button" className={`rounded-xl border px-3.5 py-2 text-sm transition-colors cursor-pointer ${choiceClass(answers.companySize === size)}`} onClick={() => setAnswers({ ...answers, companySize: size })}>
                                            {SIZE_LABEL[size]()}
                                        </button>
                                    ))}
                                </div>
                            </fieldset>
                            <fieldset className="space-y-3">
                                <legend className="text-sm font-semibold text-foreground">{ui("firstHour.country")}</legend>
                                <div className="flex flex-wrap gap-2">
                                    <button
                                        type="button"
                                        className={`rounded-xl border px-3.5 py-2 text-sm transition-colors cursor-pointer ${choiceClass(answers.inEu === true)}`}
                                        onClick={() => {
                                            setAnswers({ ...answers, inEu: true });
                                            if (mainCountry === "OTHER") setMainCountry("EU");
                                        }}
                                    >
                                        {ui("firstHour.inEu")}
                                    </button>
                                    <button
                                        type="button"
                                        className={`rounded-xl border px-3.5 py-2 text-sm transition-colors cursor-pointer ${choiceClass(answers.inEu === false)}`}
                                        onClick={() => {
                                            setAnswers({ ...answers, inEu: false });
                                            setMainCountry("OTHER");
                                        }}
                                    >
                                        {ui("firstHour.outsideEu")}
                                    </button>
                                </div>

                                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-3">
                                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                                        <div className="space-y-0.5">
                                            <Label htmlFor="first-hour-jurisdiction" className="text-xs font-semibold text-slate-800 flex items-center gap-1.5">
                                                <Globe className="h-3.5 w-3.5 text-[#1C4D8D]" />
                                                Primary Country / Regulatory Jurisdiction
                                            </Label>
                                            <p className="text-xs text-muted-foreground">
                                                Automatically configures national incident reporting laws, competent authority, CSIRT, and 24h / 72h / 1-month deadlines.
                                            </p>
                                        </div>
                                        <Select
                                            value={mainCountry}
                                            onValueChange={(value) => {
                                                setMainCountry(value);
                                                setAnswers((prev) => ({
                                                    ...prev,
                                                    inEu: value !== "OTHER",
                                                }));
                                            }}
                                        >
                                            <SelectTrigger
                                                id="first-hour-jurisdiction"
                                                data-testid="first-hour-jurisdiction-select"
                                                className="w-full sm:w-72 bg-white border-slate-300 text-slate-800"
                                            >
                                                <SelectValue placeholder="Select country / jurisdiction" />
                                            </SelectTrigger>
                                            <SelectContent className="max-h-72">
                                                <SelectItem value="EU">EU Directive Baseline (General EU)</SelectItem>
                                                {EU_COUNTRIES.map((country) => (
                                                    <SelectItem key={country.code} value={country.code}>
                                                        {country.name} ({country.code})
                                                    </SelectItem>
                                                ))}
                                                <SelectItem value="OTHER">Outside the EU / Global</SelectItem>
                                            </SelectContent>
                                        </Select>
                                    </div>

                                    {isSpecificEuCountry && jurisdictionStatus.isLoading && (
                                        <div className="flex items-center gap-2 text-xs text-muted-foreground pt-1">
                                            <Loader2 className="h-3.5 w-3.5 animate-spin text-[#1C4D8D]" />
                                            Loading national regulatory profile...
                                        </div>
                                    )}

                                    {isSpecificEuCountry && jurisdictionStatus.data?.statusCard && (
                                        <div
                                            data-testid="first-hour-jurisdiction-preview"
                                            className="rounded-lg border border-blue-200 bg-blue-50/70 p-3 space-y-1.5 text-xs"
                                        >
                                            <div className="flex flex-wrap items-center justify-between gap-2">
                                                <div className="flex items-center gap-1.5 font-semibold text-[#1C4D8D]">
                                                    <Scale className="h-3.5 w-3.5 shrink-0" />
                                                    <span>
                                                        {jurisdictionStatus.data.statusCard.countryName} ({jurisdictionStatus.data.statusCard.code}) — {jurisdictionStatus.data.statusCard.lawNameLocal || jurisdictionStatus.data.statusCard.lawName}
                                                    </span>
                                                </div>
                                                <Badge variant="outline" className="bg-white text-[#1C4D8D] border-blue-200 text-[10px]">
                                                    24h / 72h / 1m NIS2 Clocks Active
                                                </Badge>
                                            </div>
                                            <div className="grid sm:grid-cols-2 gap-x-4 gap-y-1 text-slate-700">
                                                <p>
                                                    <span className="font-medium text-slate-900">Competent Authority:</span>{" "}
                                                    {jurisdictionStatus.data.statusCard.authorities.map((a) => a.name).join("; ") || "—"}
                                                </p>
                                                <p>
                                                    <span className="font-medium text-slate-900">CSIRT:</span>{" "}
                                                    {jurisdictionStatus.data.statusCard.csirts.map((c) => c.name).join("; ") || "—"}
                                                </p>
                                            </div>
                                            <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5 text-[11px] text-slate-600">
                                                {jurisdictionStatus.data.statusCard.portalUrl ? (
                                                    <span>
                                                        Reporting Portal:{" "}
                                                        <a
                                                            href={jurisdictionStatus.data.statusCard.portalUrl}
                                                            target="_blank"
                                                            rel="noreferrer"
                                                            className="font-medium text-[#1C4D8D] underline inline-flex items-center gap-0.5"
                                                        >
                                                            {jurisdictionStatus.data.statusCard.portal ?? jurisdictionStatus.data.statusCard.portalUrl}
                                                            <ExternalLink className="h-2.5 w-2.5" />
                                                        </a>
                                                    </span>
                                                ) : (
                                                    <span>Transposition: {jurisdictionStatus.data.statusCard.transposition}</span>
                                                )}
                                                <Link
                                                    href={`/clients/${clientId}/nis2`}
                                                    className="text-[#1C4D8D] hover:underline font-medium"
                                                >
                                                    Add more EU countries →
                                                </Link>
                                            </div>
                                        </div>
                                    )}
                                </div>
                            </fieldset>
                            <fieldset className="space-y-2">
                                <legend className="text-sm font-semibold text-foreground">{ui("firstHour.sector")}</legend>
                                <div className="flex flex-wrap gap-2">
                                    {SECTORS.map((sector) => (
                                        <button key={sector} type="button" className={`rounded-xl border px-3.5 py-2 text-sm transition-colors cursor-pointer ${choiceClass(answers.sector === sector)}`} onClick={() => setAnswers({ ...answers, sector })}>
                                            {SECTOR_LABEL[sector]()}
                                        </button>
                                    ))}
                                </div>
                            </fieldset>
                            <fieldset className="space-y-2">
                                <legend className="text-sm font-semibold text-foreground">{ui("firstHour.reason")}</legend>
                                <div className="flex flex-wrap gap-2">
                                    {SETUP_REASONS.map((reason) => (
                                        <button key={reason} type="button" className={`rounded-xl border px-3.5 py-2 text-sm transition-colors cursor-pointer ${choiceClass(answers.reason === reason)}`} onClick={() => setAnswers({ ...answers, reason })}>
                                            {REASON_LABEL[reason]()}
                                        </button>
                                    ))}
                                </div>
                            </fieldset>
                            <div className="flex flex-wrap gap-2 pt-2 border-t border-border">
                                <Button
                                    className="bg-blue-600 hover:bg-blue-700 text-white rounded-xl cursor-pointer"
                                    disabled={busy || saveJurisdiction.isPending}
                                    onClick={async () => {
                                        try {
                                            if (mainCountry !== "OTHER") {
                                                try {
                                                    await saveJurisdiction.mutateAsync({
                                                        clientId,
                                                        mainCountry: mainCountry === "EU" ? null : mainCountry,
                                                        additional: (jurisdictionSettings.data?.additional ?? []) as {
                                                            countryCode: string;
                                                            basis: "establishment" | "services_provided" | "representative";
                                                        }[],
                                                    });
                                                    if (isSpecificEuCountry) {
                                                        const countryName = EU_COUNTRIES.find((c) => c.code === mainCountry)?.name ?? mainCountry;
                                                        toast.success(`Primary jurisdiction set to ${countryName} (${mainCountry}) — national incident reporting clocks are now active.`);
                                                    }
                                                } catch {
                                                    // Non-blocking if country pack requires higher tier; continue First Hour setup
                                                }
                                            }
                                            await persist({ clientId, answers, completeStep: "questions" });
                                        } catch {
                                            toast.error(ui("firstHour.error"));
                                        }
                                    }}
                                >
                                    {ui("common:common.next")} <ChevronRight className="ml-1 h-4 w-4" />
                                </Button>
                                <Button variant="outline" className="rounded-xl border-border cursor-pointer" disabled={busy} onClick={() => persist({ clientId, answers, skipStep: "questions" }).catch(() => toast.error(ui("firstHour.error")))}>
                                    <SkipForward className="mr-1 h-4 w-4" /> {ui("firstHour.skip")}
                                </Button>
                            </div>
                        </CardContent>
                    </Card>
                )}

                {step === "frameworks" && (
                    <Card data-testid="first-hour-step-frameworks" className="bg-card border border-border border-t-[3px] border-t-sky-500 rounded-xl shadow-xs">
                        <CardHeader>
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <div>
                                    <CardTitle className="text-lg font-bold text-foreground">{ui("firstHour.recommendTitle")}</CardTitle>
                                    <CardDescription className="text-muted-foreground">
                                        Select one or more frameworks to load into your workspace and generate your baseline gap list.
                                    </CardDescription>
                                </div>
                                <div className="flex items-center gap-2">
                                    <Badge variant="secondary" className="text-xs font-semibold">
                                        {picked.length} selected
                                    </Badge>
                                    {picked.length > 0 && (
                                        <Button type="button" size="sm" variant="ghost" className="h-7 text-xs" onClick={() => setPicked([])}>
                                            Clear
                                        </Button>
                                    )}
                                </div>
                            </div>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            <ul className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                                {(setup.data?.availableFrameworks ?? FRAMEWORK_IDS.map((id) => ({
                                    id,
                                    name: FRAMEWORK_NAMES[id] || id,
                                    isCore: id === "iso27001" || id === "gdpr",
                                }))).map((fw) => {
                                    const id = fw.id as FrameworkId;
                                    const suggested = recommendation.find((item) => item.id === id);
                                    const selected = picked.includes(id);
                                    const isCoreFw = fw.isCore;
                                    return (
                                        <li key={id}>
                                            <button type="button" className={`w-full h-full rounded-xl border p-3.5 text-left transition-colors cursor-pointer ${choiceClass(selected)}`} onClick={() => toggleFramework(id)} data-testid={`framework-${id}`}>
                                                <div className="flex items-start justify-between gap-2">
                                                    <span className="font-semibold text-sm leading-snug">{suggested?.name || fw.name}</span>
                                                    <div className="flex items-center gap-1 shrink-0">
                                                        <Badge
                                                            variant="outline"
                                                            className={
                                                                selected
                                                                    ? "bg-white/20 text-white border-white/30 text-[10px]"
                                                                    : isCoreFw
                                                                        ? "bg-emerald-50 text-emerald-700 border-emerald-200 text-[10px]"
                                                                        : "bg-blue-50 text-[#1C4D8D] border-blue-200 text-[10px]"
                                                            }
                                                        >
                                                            {isCoreFw ? "Core" : "Premium"}
                                                        </Badge>
                                                        {suggested && (
                                                            <Badge
                                                                variant="outline"
                                                                className={selected
                                                                    ? "bg-emerald-500 text-white border-emerald-400 font-semibold text-[10px]"
                                                                    : "bg-emerald-50 text-emerald-700 border-emerald-200 text-[10px]"}
                                                            >
                                                                {ui("firstHour.recommended")}
                                                            </Badge>
                                                        )}
                                                    </div>
                                                </div>
                                                {suggested && (
                                                    <p className={`mt-1.5 text-xs ${selected ? "text-blue-100" : "text-muted-foreground"}`}>
                                                        {suggested.reason}
                                                    </p>
                                                )}
                                            </button>
                                        </li>
                                    );
                                })}
                            </ul>
                            <p className="text-xs text-muted-foreground">{ui("firstHour.changeHint")}</p>
                            <div className="flex flex-wrap gap-2 pt-2 border-t border-border">
                                <Button variant="outline" className="rounded-xl border-border cursor-pointer" disabled={busy} onClick={() => persist({ clientId, currentStep: "questions" }).then(() => setStep("questions")).catch(() => toast.error(ui("firstHour.error")))}>{ui("common:common.back")}</Button>
                                <Button
                                    className="bg-[#1C4D8D] hover:bg-[#163d70] text-white rounded-xl cursor-pointer"
                                    disabled={busy || picked.length === 0}
                                    onClick={async () => {
                                        try {
                                            autoPackTriggered.current = true;
                                            await save.mutateAsync({ clientId, selectedFrameworks: picked, completeStep: "frameworks" });
                                            setStep("pack");
                                            await runLoadPack();
                                        } catch {
                                            toast.error(ui("firstHour.error"));
                                        }
                                    }}
                                >
                                    {busy ? (
                                        <>
                                            <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                                            Loading starter pack...
                                        </>
                                    ) : (
                                        <>
                                            {ui("common:common.next")} ({picked.length}) <ChevronRight className="ml-1 h-4 w-4" />
                                        </>
                                    )}
                                </Button>
                                <Button variant="outline" className="rounded-xl border-border cursor-pointer" disabled={busy} onClick={() => persist({ clientId, skipStep: "frameworks" }).catch(() => toast.error(ui("firstHour.error")))}>{ui("firstHour.skip")}</Button>
                            </div>
                        </CardContent>
                    </Card>
                )}

                {step === "pack" && (
                    <Card data-testid="first-hour-step-pack" className="bg-card border border-border border-t-[3px] border-t-sky-500 rounded-xl shadow-xs">
                        <CardHeader>
                            <CardTitle className="text-lg font-bold text-foreground">{ui("firstHour.loadTitle")}</CardTitle>
                            <CardDescription className="text-muted-foreground">
                                Controls and starter policies for your selected frameworks load automatically — no manual setup required.
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            {loadPack.isPending ? (
                                <div className="flex items-center gap-3 rounded-xl border border-blue-200 bg-blue-50/70 p-4 text-sm text-[#1C4D8D]">
                                    <Loader2 className="h-5 w-5 animate-spin shrink-0" />
                                    <div>
                                        <p className="font-semibold">Loading controls and starter policies automatically...</p>
                                        <p className="text-xs text-slate-600 mt-0.5">You will be taken to Step 4 (Evidence) as soon as your workspace is ready.</p>
                                    </div>
                                </div>
                            ) : (
                                <div className="flex items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 text-sm text-emerald-900">
                                    <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0" />
                                    <div>
                                        <p className="font-semibold">Starter pack loaded</p>
                                        <p className="text-xs text-emerald-800 mt-0.5">
                                            Your selected frameworks ({picked.map((id) => FRAMEWORK_NAMES[id] || id).join(", ") || "default"}) and starter policies are active in this workspace.
                                        </p>
                                    </div>
                                </div>
                            )}
                            <div className="flex flex-wrap gap-2 pt-2 border-t border-border">
                                <Button variant="outline" className="rounded-xl border-border cursor-pointer" disabled={busy} onClick={() => persist({ clientId, currentStep: "frameworks" }).then(() => setStep("frameworks")).catch(() => toast.error(ui("firstHour.error")))}>{ui("common:common.back")}</Button>
                                <Button className="bg-[#1C4D8D] hover:bg-[#163d70] text-white rounded-xl cursor-pointer" disabled={busy} onClick={() => persist({ clientId, currentStep: "evidence" }).then(() => setStep("evidence")).catch(() => toast.error(ui("firstHour.error")))}>
                                    Continue to Evidence <ChevronRight className="ml-1 h-4 w-4" />
                                </Button>
                                <Button variant="outline" className="rounded-xl border-border cursor-pointer" disabled={busy} data-testid="first-hour-load" onClick={() => { void runLoadPack(); }}>
                                    <RefreshCw className="mr-1.5 h-3.5 w-3.5" /> Re-sync starter pack
                                </Button>
                            </div>
                        </CardContent>
                    </Card>
                )}

                {step === "evidence" && (
                    <Card data-testid="first-hour-step-evidence" className="bg-card border border-border border-t-[3px] border-t-sky-500 rounded-xl shadow-xs">
                        <CardHeader>
                            <CardTitle className="text-lg font-bold text-foreground">{ui("firstHour.evidenceTitle")}</CardTitle>
                            <CardDescription className="text-muted-foreground">{evidence?.offerConnection ? ui("firstHour.evidenceHelp") : ui("firstHour.evidenceCore")}</CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-5">
                            {/* Vanta-style Instant Stack Scan & HRIS Kickstart */}
                            <div
                                data-testid="first-hour-instant-scan"
                                className="rounded-xl border border-blue-200 bg-gradient-to-br from-blue-50/70 via-white to-sky-50/40 p-4 space-y-4"
                            >
                                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                                    <div className="space-y-1">
                                        <div className="flex items-center gap-2">
                                            <Activity className="h-4 w-4 text-[#1C4D8D]" />
                                            <h3 className="text-sm font-bold text-slate-900">
                                                Connect Stack & Run First Automated Scan
                                            </h3>
                                            <Badge variant="outline" className="bg-white text-[#1C4D8D] border-blue-200 text-[10px]">
                                                62 Cloud · IdP · DevOps Checks
                                            </Badge>
                                        </div>
                                        <p className="text-xs text-slate-600">
                                            Evaluate your baseline posture across AWS, Azure, GCP, GitHub, Okta, Entra ID, and Google Workspace in seconds — and connect your HRIS to populate the Employee Compliance Scorecard.
                                        </p>
                                    </div>
                                    <Button
                                        type="button"
                                        size="sm"
                                        className="bg-[#1C4D8D] hover:bg-[#163d70] text-white rounded-xl shrink-0 cursor-pointer"
                                        disabled={runFirstScan.isPending || clientId <= 0}
                                        onClick={() => runFirstScan.mutate({ clientId })}
                                    >
                                        {runFirstScan.isPending ? (
                                            <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                                        ) : (
                                            <Zap className="mr-1.5 h-3.5 w-3.5" />
                                        )}
                                        {firstScanResult ? "Re-run 62 Automated Checks" : "Run 62 Automated Checks"}
                                    </Button>
                                </div>

                                {firstScanResult && (
                                    <div className="rounded-lg border border-emerald-200 bg-white p-3.5 space-y-2.5">
                                        <div className="flex flex-wrap items-center justify-between gap-2">
                                            <div className="flex items-center gap-2">
                                                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                                                <span className="text-sm font-bold text-slate-900">
                                                    {Math.round((firstScanResult.passing / Math.max(1, firstScanResult.evaluated)) * 100)}% Initial Pass Rate
                                                </span>
                                                <Badge variant="outline" className="bg-emerald-50 text-emerald-700 border-emerald-200 text-[11px]">
                                                    {firstScanResult.passing} passing
                                                </Badge>
                                                {firstScanResult.failing > 0 && (
                                                    <Badge variant="outline" className="bg-rose-50 text-rose-700 border-rose-200 text-[11px]">
                                                        {firstScanResult.failing} failing
                                                    </Badge>
                                                )}
                                            </div>
                                            <Link
                                                href={`/clients/${clientId}/monitors`}
                                                className="text-xs font-semibold text-[#1C4D8D] hover:underline inline-flex items-center gap-1"
                                            >
                                                Inspect failing resources & create tickets <ArrowRight className="h-3.5 w-3.5" />
                                            </Link>
                                        </div>
                                        <Progress
                                            value={Math.round((firstScanResult.passing / Math.max(1, firstScanResult.evaluated)) * 100)}
                                            className="h-2"
                                        />
                                    </div>
                                )}

                                <div className="grid sm:grid-cols-2 gap-2.5 pt-1">
                                    <div className="rounded-lg border border-slate-200 bg-white px-3 py-2.5 flex items-center justify-between gap-2">
                                        <div className="min-w-0">
                                            <p className="text-xs font-semibold text-slate-900 flex items-center gap-1.5">
                                                <Users className="h-3.5 w-3.5 text-[#1C4D8D]" />
                                                HRIS Sync (BambooHR · HiBob · Rippling)
                                            </p>
                                            <p className="text-[11px] text-muted-foreground truncate">
                                                {hrisConfigQuery.data?.connection?.hasApiKey
                                                    ? `Connected: ${hrisConfigQuery.data.connection.provider.toUpperCase()}`
                                                    : "Sync hires & offboarding leavers into People & Scorecard"}
                                            </p>
                                        </div>
                                        <Link href={`/clients/${clientId}/people?tab=hris`}>
                                            <Button type="button" size="sm" variant="outline" className="h-7 text-xs shrink-0">
                                                {hrisConfigQuery.data?.connection?.hasApiKey ? "Manage" : "Connect"}
                                            </Button>
                                        </Link>
                                    </div>

                                    <div className="rounded-lg border border-slate-200 bg-white px-3 py-2.5 flex items-center justify-between gap-2">
                                        <div className="min-w-0">
                                            <p className="text-xs font-semibold text-slate-900 flex items-center gap-1.5">
                                                <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                                                Employee Compliance Scorecard
                                            </p>
                                            <p className="text-[11px] text-muted-foreground truncate">
                                                Track policy sign-off, training, access reviews & FleetDM
                                            </p>
                                        </div>
                                        <Link href={`/clients/${clientId}/people?tab=scorecard`}>
                                            <Button type="button" size="sm" variant="outline" className="h-7 text-xs shrink-0">
                                                Open
                                            </Button>
                                        </Link>
                                    </div>
                                </div>
                            </div>

                            {evidence?.offerConnection && (
                                <div className="space-y-4" data-testid="first-hour-evidence-form">
                                    <div className="flex flex-wrap gap-2">
                                        <button type="button" className={`rounded-xl border px-3.5 py-2 text-sm transition-colors cursor-pointer ${choiceClass(provider === "github")}`} onClick={() => setProvider("github")}>{ui("firstHour.providerGithub")}</button>
                                        <button type="button" className={`rounded-xl border px-3.5 py-2 text-sm transition-colors cursor-pointer ${choiceClass(provider === "aws")}`} onClick={() => setProvider("aws")}>{ui("firstHour.providerAws")}</button>
                                        <button type="button" className={`rounded-xl border px-3.5 py-2 text-sm transition-colors cursor-pointer ${choiceClass(provider === "azure")}`} onClick={() => setProvider("azure")}>Microsoft Azure</button>
                                        <button type="button" className={`rounded-xl border px-3.5 py-2 text-sm transition-colors cursor-pointer ${choiceClass(provider === "gcp")}`} onClick={() => setProvider("gcp")}>Google Cloud (GCP)</button>
                                        <button type="button" className={`rounded-xl border px-3.5 py-2 text-sm transition-colors cursor-pointer ${choiceClass(provider === "http-api")}`} onClick={() => setProvider("http-api")}>HTTP / Custom API</button>
                                    </div>

                                    {provider === "github" && (
                                        <div className="space-y-3">
                                            <div className="space-y-1">
                                                <Label htmlFor="gh-token">{ui("firstHour.tokenLabel")}</Label>
                                                <Input id="gh-token" type="password" autoComplete="off" value={token} placeholder={ui("firstHour.tokenPlaceholder")} onChange={(event) => setToken(event.target.value)} />
                                            </div>
                                            <div className="space-y-1">
                                                <Label htmlFor="gh-repo">{ui("firstHour.repository")}</Label>
                                                <Input id="gh-repo" value={repository} placeholder={ui("firstHour.repositoryPlaceholder")} onChange={(event) => setRepository(event.target.value)} />
                                            </div>
                                        </div>
                                    )}

                                    {provider === "aws" && (
                                        <div className="space-y-3">
                                            <div className="space-y-1">
                                                <Label htmlFor="aws-key">{ui("firstHour.accessKey")}</Label>
                                                <Input id="aws-key" autoComplete="off" value={accessKeyId} onChange={(event) => setAccessKeyId(event.target.value)} />
                                            </div>
                                            <div className="space-y-1">
                                                <Label htmlFor="aws-secret">{ui("firstHour.secretKey")}</Label>
                                                <Input id="aws-secret" type="password" autoComplete="off" value={secretAccessKey} onChange={(event) => setSecretAccessKey(event.target.value)} />
                                            </div>
                                            <div className="space-y-1">
                                                <Label htmlFor="aws-region">{ui("firstHour.region")}</Label>
                                                <Input id="aws-region" value={region} placeholder={ui("firstHour.regionPlaceholder")} onChange={(event) => setRegion(event.target.value)} />
                                            </div>
                                        </div>
                                    )}

                                    {provider === "azure" && (
                                        <div className="grid gap-3 sm:grid-cols-2">
                                            <div className="space-y-1">
                                                <Label htmlFor="az-tenant">Tenant ID</Label>
                                                <Input id="az-tenant" autoComplete="off" value={azureTenantId} placeholder="00000000-0000-0000-0000-000000000000" onChange={(e) => setAzureTenantId(e.target.value)} />
                                            </div>
                                            <div className="space-y-1">
                                                <Label htmlFor="az-client">Client (App) ID</Label>
                                                <Input id="az-client" autoComplete="off" value={azureClientId} placeholder="Application ID" onChange={(e) => setAzureClientId(e.target.value)} />
                                            </div>
                                            <div className="space-y-1">
                                                <Label htmlFor="az-secret">Client Secret</Label>
                                                <Input id="az-secret" type="password" autoComplete="off" value={azureClientSecret} placeholder="Client secret value" onChange={(e) => setAzureClientSecret(e.target.value)} />
                                            </div>
                                            <div className="space-y-1">
                                                <Label htmlFor="az-sub">Subscription ID</Label>
                                                <Input id="az-sub" autoComplete="off" value={azureSubscriptionId} placeholder="Subscription ID" onChange={(e) => setAzureSubscriptionId(e.target.value)} />
                                            </div>
                                        </div>
                                    )}

                                    {provider === "gcp" && (
                                        <div className="space-y-3">
                                            <div className="space-y-1">
                                                <Label htmlFor="gcp-proj">GCP Project ID</Label>
                                                <Input id="gcp-proj" autoComplete="off" value={gcpProjectId} placeholder="my-prod-project-123" onChange={(e) => setGcpProjectId(e.target.value)} />
                                            </div>
                                            <div className="space-y-1">
                                                <Label htmlFor="gcp-sa">Service Account JSON</Label>
                                                <textarea
                                                    id="gcp-sa"
                                                    className="w-full min-h-24 rounded-md border border-input bg-background px-3 py-2 font-mono text-xs"
                                                    value={gcpServiceAccountJson}
                                                    placeholder='{"type":"service_account","project_id":"..."}'
                                                    onChange={(e) => setGcpServiceAccountJson(e.target.value)}
                                                />
                                            </div>
                                        </div>
                                    )}

                                    {provider === "http-api" && (
                                        <div className="space-y-3">
                                            <div className="space-y-1">
                                                <Label htmlFor="http-url">Endpoint URL</Label>
                                                <Input id="http-url" autoComplete="off" value={httpEndpointUrl} placeholder="https://api.example.com/compliance/status" onChange={(e) => setHttpEndpointUrl(e.target.value)} />
                                            </div>
                                            <div className="space-y-1">
                                                <Label htmlFor="http-token">Bearer Token / API Key (optional)</Label>
                                                <Input id="http-token" type="password" autoComplete="off" value={httpBearerToken} placeholder="Paste API token" onChange={(e) => setHttpBearerToken(e.target.value)} />
                                            </div>
                                        </div>
                                    )}

                                    <Button className="bg-[#1C4D8D] hover:bg-[#163d70] text-white rounded-xl cursor-pointer" disabled={busy} onClick={() => {
                                        const providerNames: Record<EvidenceProvider, string> = {
                                            github: "GitHub",
                                            aws: "AWS",
                                            azure: "Microsoft Azure",
                                            gcp: "Google Cloud (GCP)",
                                            "http-api": "HTTP / Custom API",
                                        };
                                        const credentials: Record<string, string> =
                                            provider === "github"
                                                ? { accessToken: token }
                                                : provider === "aws"
                                                    ? { accessKeyId, secretAccessKey, ...(region ? { region } : {}) }
                                                    : provider === "azure"
                                                        ? { tenantId: azureTenantId, clientId: azureClientId, clientSecret: azureClientSecret, subscriptionId: azureSubscriptionId }
                                                        : provider === "gcp"
                                                            ? { projectId: gcpProjectId, serviceAccountJson: gcpServiceAccountJson }
                                                            : { endpointUrl: httpEndpointUrl, ...(httpBearerToken ? { bearerToken: httpBearerToken } : {}) };
                                        connect.mutate({
                                            clientId,
                                            provider,
                                            name: providerNames[provider],
                                            credentials,
                                            settings: provider === "github" && repository.trim() ? { repos: [repository.trim()] } : {},
                                        }, {
                                            onSuccess: () => {
                                                setToken("");
                                                setSecretAccessKey("");
                                                setAccessKeyId("");
                                                setAzureClientSecret("");
                                                setGcpServiceAccountJson("");
                                                setHttpBearerToken("");
                                                persist({
                                                    clientId,
                                                    evidenceConnected: true,
                                                    evidenceProvider: provider,
                                                    completeStep: "evidence",
                                                }).then(() => toast.success(ui("firstHour.connected"))).catch(() => toast.error(ui("firstHour.error")));
                                            },
                                            onError: () => toast.error(ui("firstHour.error")),
                                        });
                                    }}>{ui("firstHour.connect")}</Button>

                                    <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                                        <div className="flex items-center gap-2 text-slate-700">
                                            <Plug className="h-4 w-4 text-[#1C4D8D] shrink-0" />
                                            <span>
                                                Need <strong>Prowler, Steampipe, FleetDM, n8n (400+ SaaS)</strong> or <strong>Entra ID, Google Workspace &amp; Okta</strong>?
                                            </span>
                                        </div>
                                        <div className="flex flex-wrap gap-2">
                                            <Link href={`/clients/${clientId}/integrations`} className="inline-flex items-center gap-1 font-medium text-[#1C4D8D] hover:underline">
                                                Auto-Evidence Connectors <ExternalLink className="h-3 w-3" />
                                            </Link>
                                            <span className="text-slate-300">|</span>
                                            <Link href={`/clients/${clientId}/evidence`} className="inline-flex items-center gap-1 font-medium text-[#1C4D8D] hover:underline">
                                                IdP &amp; Evidence Hub <ExternalLink className="h-3 w-3" />
                                            </Link>
                                        </div>
                                    </div>
                                </div>
                            )}
                            <div className="flex flex-wrap gap-2 pt-2 border-t border-border">
                                <Button variant="outline" className="rounded-xl border-border cursor-pointer" disabled={busy} onClick={() => persist({ clientId, currentStep: "pack" }).then(() => setStep("pack")).catch(() => toast.error(ui("firstHour.error")))}>{ui("common:common.back")}</Button>
                                <Button variant="outline" className="rounded-xl border-border cursor-pointer" disabled={busy} data-testid="first-hour-skip-evidence" onClick={() => persist({ clientId, skipStep: "evidence" }).catch(() => toast.error(ui("firstHour.error")))}>
                                    {evidence?.offerConnection ? ui("firstHour.skip") : ui("firstHour.continueWithout")}
                                </Button>
                            </div>
                        </CardContent>
                    </Card>
                )}

                {step === "gaps" && (
                    <Card data-testid="first-hour-step-gaps" className="bg-card border border-border border-t-[3px] border-t-emerald-500 rounded-xl shadow-xs">
                        <CardHeader>
                            <div className="flex flex-wrap items-center justify-between gap-3">
                                <div className="flex items-center gap-3">
                                    <div className="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-600 shrink-0">
                                        <CheckCircle2 className="h-5 w-5" />
                                    </div>
                                    <div>
                                        <CardTitle className="text-lg font-bold text-foreground">Your workspace is ready</CardTitle>
                                        <CardDescription className="text-muted-foreground">
                                            Your selected frameworks and starter policies are loaded as unassessed. Choose how you want to continue — nothing is required right now.
                                        </CardDescription>
                                    </div>
                                </div>
                                <Link href={`/clients/${clientId}/dashboard`}>
                                    <Button className="bg-[#1C4D8D] hover:bg-[#163d70] text-white rounded-xl cursor-pointer">
                                        <LayoutDashboard className="mr-1.5 h-4 w-4" />
                                        Go to Dashboard
                                        <ArrowRight className="ml-1.5 h-4 w-4" />
                                    </Button>
                                </Link>
                            </div>
                        </CardHeader>
                        <CardContent className="space-y-6">
                            <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-4 flex flex-wrap items-center justify-between gap-3 text-sm">
                                <div className="space-y-1">
                                    <p className="font-semibold text-emerald-950">Active frameworks loaded</p>
                                    <div className="flex flex-wrap gap-1.5">
                                        {(picked.length > 0 ? picked : (setup.data?.state.selectedFrameworks ?? [])).map((id) => (
                                            <Badge key={id} variant="outline" className="bg-white text-emerald-800 border-emerald-200 text-xs">
                                                {FRAMEWORK_NAMES[id] || id}
                                            </Badge>
                                        ))}
                                        {picked.length === 0 && (setup.data?.state.selectedFrameworks ?? []).length === 0 && (
                                            <span className="text-xs text-emerald-800">No frameworks selected yet — you can add them anytime.</span>
                                        )}
                                    </div>
                                </div>
                                <div className="text-xs text-emerald-900">
                                    {setup.data?.state.evidenceConnected
                                        ? `Evidence source connected (${setup.data.state.evidenceProvider || "active"})`
                                        : "Automated evidence sources can be connected anytime from Integrations"}
                                </div>
                            </div>

                            {/* Featured Final Step: Create Implementation Plan for Selected Standards */}
                            {(() => {
                                const activeFrameworks = picked.length > 0 ? picked : (setup.data?.state.selectedFrameworks ?? []);
                                const matchedIds = Array.from(
                                    new Set(
                                        activeFrameworks
                                            .map((fw) => FRAMEWORK_TO_PLAYBOOK_ID[fw])
                                            .filter(Boolean)
                                    )
                                );
                                const allPlaybooks = playbooksQuery.data ?? [];
                                const recommendedPlaybooks = matchedIds.length > 0
                                    ? allPlaybooks.filter((pb: any) => matchedIds.includes(pb.id))
                                    : allPlaybooks.slice(0, 2);
                                const existingPlans = existingPlansQuery.data ?? [];
                                const isLaunchingAny = createFromPlaybook.isPending || createCustomPlan.isPending;

                                return (
                                    <div className="rounded-xl border-2 border-[#1C4D8D]/25 bg-gradient-to-br from-blue-50/70 via-white to-slate-50/60 p-5 space-y-4">
                                        <div className="flex flex-wrap items-start justify-between gap-3">
                                            <div className="space-y-1">
                                                <div className="flex items-center gap-2">
                                                    <Badge className="bg-[#1C4D8D] text-white text-[10px] font-semibold">
                                                        <Sparkles className="h-3 w-3 mr-1" /> Recommended Final Step
                                                    </Badge>
                                                    <span className="text-xs text-slate-500">Turn your selected standards into a week-by-week PDCA execution plan</span>
                                                </div>
                                                <h3 className="text-base font-bold text-slate-900">
                                                    Create Your Implementation Plan
                                                </h3>
                                                <p className="text-xs text-slate-600 max-w-2xl">
                                                    Now that you know which standards you are implementing, launch an actionable plan with sequenced PDCA phases, deliverables, acceptance criteria, and evidence checklists.
                                                </p>
                                            </div>
                                            <div className="flex flex-wrap items-center gap-2">
                                                <Link href={`/clients/${clientId}/implementation/create`}>
                                                    <Button size="sm" variant="outline" className="rounded-lg bg-white border-[#1C4D8D]/30 text-[#1C4D8D] hover:bg-blue-50 text-xs">
                                                        <FolderKanban className="mr-1.5 h-3.5 w-3.5" /> Custom Plan Builder
                                                    </Button>
                                                </Link>
                                                <Link href={`/clients/${clientId}/implementation`}>
                                                    <Button size="sm" variant="ghost" className="rounded-lg text-xs text-slate-600 hover:text-slate-900">
                                                        Implementation Hub <ArrowRight className="ml-1 h-3.5 w-3.5" />
                                                    </Button>
                                                </Link>
                                            </div>
                                        </div>

                                        {recommendedPlaybooks.length > 0 && (
                                            <div className="grid gap-3 sm:grid-cols-2">
                                                {recommendedPlaybooks.map((pb: any) => {
                                                    const isLaunching = launchingPlaybookId === pb.id && createFromPlaybook.isPending;
                                                    return (
                                                        <div key={pb.id} className="rounded-xl border border-slate-200 bg-white p-4 flex flex-col justify-between gap-3 shadow-2xs">
                                                            <div className="space-y-1.5">
                                                                <div className="flex flex-wrap items-center gap-1.5">
                                                                    <Badge variant="outline" className="bg-blue-50 text-[#1C4D8D] border-blue-200 text-[10px] font-semibold">
                                                                        {pb.framework}
                                                                    </Badge>
                                                                    <span className="text-[11px] text-slate-500">
                                                                        {pb.durationWeeks} weeks · {pb.taskCount} PDCA tasks · {pb.totalEstimatedHours}h
                                                                    </span>
                                                                </div>
                                                                <p className="text-sm font-bold text-slate-900">{pb.title}</p>
                                                                <p className="text-xs text-slate-600 line-clamp-2">{pb.summary}</p>
                                                            </div>
                                                            <Button
                                                                size="sm"
                                                                className="bg-[#1C4D8D] hover:bg-[#163d70] text-white rounded-lg cursor-pointer w-full"
                                                                disabled={isLaunchingAny}
                                                                onClick={() => {
                                                                    setLaunchingPlaybookId(pb.id);
                                                                    createFromPlaybook.mutate({ clientId, playbookId: pb.id });
                                                                }}
                                                            >
                                                                {isLaunching ? (
                                                                    <>
                                                                        <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> Creating Plan...
                                                                    </>
                                                                ) : (
                                                                    <>
                                                                        <Zap className="mr-1.5 h-3.5 w-3.5" /> Launch {pb.framework} Plan
                                                                    </>
                                                                )}
                                                            </Button>
                                                        </div>
                                                    );
                                                })}
                                            </div>
                                        )}

                                        {activeFrameworks.length > 0 && matchedIds.length === 0 && (
                                            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white p-3.5">
                                                <div className="text-xs text-slate-700">
                                                    <strong>Custom Standard Plan:</strong> Generate a 12-week PDCA execution plan tailored for{" "}
                                                    <strong>{activeFrameworks.map((id) => FRAMEWORK_NAMES[id] || id).join(", ")}</strong>.
                                                </div>
                                                <Button
                                                    size="sm"
                                                    className="bg-[#1C4D8D] hover:bg-[#163d70] text-white rounded-lg cursor-pointer shrink-0"
                                                    disabled={isLaunchingAny}
                                                    onClick={() => {
                                                        const fwLabel = activeFrameworks.map((id) => FRAMEWORK_NAMES[id] || id).join(" + ");
                                                        setLaunchingPlaybookId("custom");
                                                        createCustomPlan.mutate({
                                                            clientId,
                                                            title: `${fwLabel} Implementation Plan`,
                                                            description: `12-week PDCA execution plan created from First Hour setup for ${fwLabel}.`,
                                                            linkedFramework: fwLabel.slice(0, 95),
                                                            priority: "high",
                                                            estimatedHours: 80,
                                                            seedStarterMilestones: true,
                                                        });
                                                    }}
                                                >
                                                    {launchingPlaybookId === "custom" && createCustomPlan.isPending ? (
                                                        <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                                                    ) : (
                                                        <Zap className="mr-1.5 h-3.5 w-3.5" />
                                                    )}
                                                    Create Tailored Plan
                                                </Button>
                                            </div>
                                        )}

                                        {existingPlans.length > 0 && (
                                            <div className="pt-2 border-t border-slate-200/80 flex flex-wrap items-center justify-between gap-2 text-xs">
                                                <span className="text-slate-600">
                                                    Active plans in this workspace:{" "}
                                                    <strong className="text-slate-900">{existingPlans.length}</strong>
                                                </span>
                                                <div className="flex flex-wrap gap-2">
                                                    {existingPlans.slice(0, 3).map((plan: any) => (
                                                        <Link
                                                            key={plan.id}
                                                            href={`/clients/${clientId}/implementation/plan/${plan.id}`}
                                                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white border border-slate-200 text-[#1C4D8D] font-semibold hover:bg-blue-50"
                                                        >
                                                            {plan.title} <ArrowRight className="h-3 w-3" />
                                                        </Link>
                                                    ))}
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                );
                            })()}

                            <div className="space-y-2.5">
                                <h3 className="text-sm font-semibold text-foreground">Continue with your next activity (optional)</h3>
                                <p className="text-xs text-muted-foreground">
                                    Real compliance gaps are discovered once you run a Gap Analysis or connect automated scans. Pick any starting point below:
                                </p>
                                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 pt-1">
                                    <Link href={`/clients/${clientId}/gap-analysis`} className="group block rounded-xl border border-border bg-white p-4 hover:border-[#1C4D8D]/50 hover:shadow-xs transition-all">
                                        <div className="flex items-start justify-between gap-2">
                                            <div className="w-8 h-8 rounded-lg bg-blue-50 text-[#1C4D8D] flex items-center justify-center shrink-0">
                                                <ClipboardCheck className="h-4 w-4" />
                                            </div>
                                            <ArrowRight className="h-4 w-4 text-slate-400 group-hover:text-[#1C4D8D] transition-colors" />
                                        </div>
                                        <p className="mt-3 font-semibold text-sm text-foreground">Run Gap Analysis</p>
                                        <p className="mt-1 text-xs text-muted-foreground leading-relaxed">
                                            Assess your loaded controls to discover actual compliance gaps and prioritize remediation.
                                        </p>
                                    </Link>

                                    <Link href={`/clients/${clientId}/policies`} className="group block rounded-xl border border-border bg-white p-4 hover:border-[#1C4D8D]/50 hover:shadow-xs transition-all">
                                        <div className="flex items-start justify-between gap-2">
                                            <div className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-700 flex items-center justify-center shrink-0">
                                                <FileText className="h-4 w-4" />
                                            </div>
                                            <ArrowRight className="h-4 w-4 text-slate-400 group-hover:text-[#1C4D8D] transition-colors" />
                                        </div>
                                        <p className="mt-3 font-semibold text-sm text-foreground">Create &amp; Review Policies</p>
                                        <p className="mt-1 text-xs text-muted-foreground leading-relaxed">
                                            Tailor your starter draft policies, generate new ones with AI, or send them for approval.
                                        </p>
                                    </Link>

                                    <Link href={`/clients/${clientId}/controls`} className="group block rounded-xl border border-border bg-white p-4 hover:border-[#1C4D8D]/50 hover:shadow-xs transition-all">
                                        <div className="flex items-start justify-between gap-2">
                                            <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
                                                <ShieldCheck className="h-4 w-4" />
                                            </div>
                                            <ArrowRight className="h-4 w-4 text-slate-400 group-hover:text-[#1C4D8D] transition-colors" />
                                        </div>
                                        <p className="mt-3 font-semibold text-sm text-foreground">Review Controls &amp; Owners</p>
                                        <p className="mt-1 text-xs text-muted-foreground leading-relaxed">
                                            Browse your framework controls, mark applicability, and assign control owners.
                                        </p>
                                    </Link>

                                    <Link href={`/clients/${clientId}/evidence`} className="group block rounded-xl border border-border bg-white p-4 hover:border-[#1C4D8D]/50 hover:shadow-xs transition-all">
                                        <div className="flex items-start justify-between gap-2">
                                            <div className="w-8 h-8 rounded-lg bg-sky-50 text-sky-700 flex items-center justify-center shrink-0">
                                                <Plug className="h-4 w-4" />
                                            </div>
                                            <ArrowRight className="h-4 w-4 text-slate-400 group-hover:text-[#1C4D8D] transition-colors" />
                                        </div>
                                        <p className="mt-3 font-semibold text-sm text-foreground">Collect Evidence &amp; Scans</p>
                                        <p className="mt-1 text-xs text-muted-foreground leading-relaxed">
                                            Upload audit evidence manually or connect Prowler, Steampipe, AWS, GitHub &amp; 400+ SaaS apps.
                                        </p>
                                    </Link>

                                    <Link href={`/clients/${clientId}/risks`} className="group block rounded-xl border border-border bg-white p-4 hover:border-[#1C4D8D]/50 hover:shadow-xs transition-all">
                                        <div className="flex items-start justify-between gap-2">
                                            <div className="w-8 h-8 rounded-lg bg-amber-50 text-amber-700 flex items-center justify-center shrink-0">
                                                <AlertTriangle className="h-4 w-4" />
                                            </div>
                                            <ArrowRight className="h-4 w-4 text-slate-400 group-hover:text-[#1C4D8D] transition-colors" />
                                        </div>
                                        <p className="mt-3 font-semibold text-sm text-foreground">Build Risk Register</p>
                                        <p className="mt-1 text-xs text-muted-foreground leading-relaxed">
                                            Document key organizational risks, score impact &amp; likelihood, and plan mitigations.
                                        </p>
                                    </Link>

                                    <Link href={`/clients/${clientId}/agents`} className="group block rounded-xl border border-border bg-white p-4 hover:border-[#1C4D8D]/50 hover:shadow-xs transition-all">
                                        <div className="flex items-start justify-between gap-2">
                                            <div className="w-8 h-8 rounded-lg bg-purple-50 text-purple-700 flex items-center justify-center shrink-0">
                                                <Bot className="h-4 w-4" />
                                            </div>
                                            <ArrowRight className="h-4 w-4 text-slate-400 group-hover:text-[#1C4D8D] transition-colors" />
                                        </div>
                                        <p className="mt-3 font-semibold text-sm text-foreground">AI Compliance Agents</p>
                                        <p className="mt-1 text-xs text-muted-foreground leading-relaxed">
                                            Let autonomous agents help draft policies, log risks, and check compliance readiness.
                                        </p>
                                    </Link>

                                    <Link href={`/clients/${clientId}/audit-git-verification`} className="group block rounded-xl border border-border bg-white p-4 hover:border-[#1C4D8D]/50 hover:shadow-xs transition-all">
                                        <div className="flex items-start justify-between gap-2">
                                            <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
                                                <ShieldCheck className="h-4 w-4" />
                                            </div>
                                            <ArrowRight className="h-4 w-4 text-slate-400 group-hover:text-[#1C4D8D] transition-colors" />
                                        </div>
                                        <p className="mt-3 font-semibold text-sm text-foreground">Git Code &amp; SBOM Verification</p>
                                        <p className="mt-1 text-xs text-muted-foreground leading-relaxed">
                                            Verify OWASP ASVS 5.0 / AISVS mitigations directly in GitHub and auto-generate CycloneDX SBOMs.
                                        </p>
                                    </Link>

                                    <Link href={`/clients/${clientId}/business-continuity`} className="group block rounded-xl border border-border bg-white p-4 hover:border-[#1C4D8D]/50 hover:shadow-xs transition-all">
                                        <div className="flex items-start justify-between gap-2">
                                            <div className="w-8 h-8 rounded-lg bg-rose-50 text-rose-700 flex items-center justify-center shrink-0">
                                                <Activity className="h-4 w-4" />
                                            </div>
                                            <ArrowRight className="h-4 w-4 text-slate-400 group-hover:text-[#1C4D8D] transition-colors" />
                                        </div>
                                        <p className="mt-3 font-semibold text-sm text-foreground">BCP Resilience Ecosystem</p>
                                        <p className="mt-1 text-xs text-muted-foreground leading-relaxed">
                                            Link incidents, NIS2/DORA clocks, disruptive scenarios, vendor SPOFs, and continuity exercises.
                                        </p>
                                    </Link>

                                    <Link href={`/clients/${clientId}/settings?tab=automation`} className="group block rounded-xl border border-border bg-white p-4 hover:border-[#1C4D8D]/50 hover:shadow-xs transition-all">
                                        <div className="flex items-start justify-between gap-2">
                                            <div className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-700 flex items-center justify-center shrink-0">
                                                <Zap className="h-4 w-4" />
                                            </div>
                                            <ArrowRight className="h-4 w-4 text-slate-400 group-hover:text-[#1C4D8D] transition-colors" />
                                        </div>
                                        <p className="mt-3 font-semibold text-sm text-foreground">24/7 Autonomous Sentinels &amp; MCP</p>
                                        <p className="mt-1 text-xs text-muted-foreground leading-relaxed">
                                            Configure 9 always-on sentinel bots and connect Claude Desktop, Cursor, or Windsurf via MCP.
                                        </p>
                                    </Link>

                                    <Link href={`/clients/${clientId}/trust-center`} className="group block rounded-xl border border-border bg-white p-4 hover:border-[#1C4D8D]/50 hover:shadow-xs transition-all">
                                        <div className="flex items-start justify-between gap-2">
                                            <div className="w-8 h-8 rounded-lg bg-sky-50 text-sky-700 flex items-center justify-center shrink-0">
                                                <Globe className="h-4 w-4" />
                                            </div>
                                            <ArrowRight className="h-4 w-4 text-slate-400 group-hover:text-[#1C4D8D] transition-colors" />
                                        </div>
                                        <p className="mt-3 font-semibold text-sm text-foreground">Public Trust Center &amp; NDA Gate</p>
                                        <p className="mt-1 text-xs text-muted-foreground leading-relaxed">
                                            Publish live compliance badges, verified SBOM counts, subprocessors, and watermarked assurance reports.
                                        </p>
                                    </Link>
                                </div>
                            </div>

                            <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-border">
                                <div className="flex flex-wrap items-center gap-2">
                                    <Button variant="outline" className="rounded-xl border-border cursor-pointer" disabled={busy} onClick={() => persist({ clientId, currentStep: "evidence" }).then(() => setStep("evidence")).catch(() => toast.error(ui("firstHour.error")))}>{ui("common:common.back")}</Button>
                                    <Link href={`/clients/${clientId}/people`} className="inline-flex items-center gap-1.5 rounded-xl border border-border px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50">
                                        <Users className="h-3.5 w-3.5 text-slate-500" /> Invite Team
                                    </Link>
                                    <Link href={`/clients/${clientId}/vendors`} className="inline-flex items-center gap-1.5 rounded-xl border border-border px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50">
                                        <Building2 className="h-3.5 w-3.5 text-slate-500" /> Add Vendors
                                    </Link>
                                </div>
                                <Link href={`/clients/${clientId}/dashboard`}>
                                    <Button className="bg-[#1C4D8D] hover:bg-[#163d70] text-white rounded-xl cursor-pointer">
                                        Finish Setup &amp; Go to Dashboard <ArrowRight className="ml-1.5 h-4 w-4" />
                                    </Button>
                                </Link>
                            </div>
                        </CardContent>
                    </Card>
                )}
            </div>
        </DashboardLayout>
    );
}
