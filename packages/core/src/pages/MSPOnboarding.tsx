import { useState } from "react";
import { ANNEX_A_COUNT } from "@/lib/iso27001Annex";
import { useLocation } from "wouter";
import { trpc } from "@/lib/trpc";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { motion, AnimatePresence } from "framer-motion";
import DashboardLayout from "@/components/DashboardLayout";
import { Input } from "@complianceos/ui/ui/input";
import { Label } from "@complianceos/ui/ui/label";
import { Textarea } from "@complianceos/ui/ui/textarea";
import {
    Building2, Shield, FileText, CheckCircle2, Check,
    Loader2, Rocket, ArrowLeft, ArrowRight,
    Users, Sparkles, Lock, BarChart3, Info
} from "lucide-react";
import { invitationReviewStatus, riskProfileReview } from "@/lib/onboardingReview";

import { ui } from "@/i18n/ui";
const FRAMEWORKS = [
    {
        id: "iso27001", name: "ISO 27001", icon: "🛡️", color: "blue",
        get desc() { return ui("internationalInformationSecurityManagementStandard"); },
        get badge() { return ui("mostPopular2"); }, controls: ANNEX_A_COUNT
    },
    {
        id: "soc2", get name() { return ui("soc2TypeIi"); }, icon: "🔐", color: "indigo",
        get desc() { return ui("trustServicesCriteriaForSaasCloudServices"); },
        get badge() { return ui("usStandard"); }, controls: 60
    },
    {
        id: "gdpr", name: "GDPR", icon: "🇪🇺", color: "emerald",
        get desc() { return ui("euDataProtectionAndPrivacyRegulation"); },
        get badge() { return ui("euRequired"); }, controls: 45
    },
    {
        id: "nist", get name() { return ui("nistCsf20"); }, icon: "🏛️", color: "purple",
        get desc() { return ui("usCybersecurityFrameworkForCriticalInfrastructure"); },
        badge: "Gov/Fed", controls: 108
    },
    {
        id: "iso27701", name: "ISO 27701", icon: "🔒", color: "rose",
        get desc() { return ui("privacyInformationManagementExtensionToIso27001"); },
        badge: "Privacy", controls: 49
    },
    {
        id: "cmmc", get name() { return ui("cmmc20"); }, icon: "⭐", color: "amber",
        get desc() { return ui("cybersecurityMaturityModelCertificationForDod"); },
        badge: "Defense", controls: 110
    },
];

const INDUSTRIES = [
    ui("fintech"), ui("healthtech"), ui("saas"), "E-commerce", ui("legal"),
    ui("vendors:categories.consulting"), ui("compliance:nis2Ui.sector.manufacturing"), ui("education"), ui("government"), ui("evidence:type.other")
];

const STEPS = [
    { id: 1, get title() { return ui("companyInfo"); }, icon: Building2, get desc() { return ui("clientBasics"); }, get help() { return ui("enterYourClientSBasicInformationToSet"); } },
    { id: 2, get title() { return ui("compliance:frameworks"); }, icon: Shield, desc: "Standards", get help() { return ui("selectWhichComplianceFrameworksYourClientNeedsTo"); } },
    { id: 3, get title() { return ui("dashboard:riskProfile"); }, icon: BarChart3, get desc() { return ui("scopeContext"); }, get help() { return ui("helpUsPrioritiseControlsBasedOnYourClient"); } },
    { id: 4, get title() { return ui("navigation:branding"); }, icon: Sparkles, desc: "White-label", get help() { return ui("customiseHowTheWorkspaceAppearsToYourClient"); } },
    { id: 5, get title() { return ui("inviteClient"); }, icon: Users, get desc() { return ui("onboardContact"); }, get help() { return ui("inviteYourClientContactToAccessTheirWorkspace"); } },
    { id: 6, get title() { return ui("review"); }, icon: FileText, get desc() { return ui("confirmDetails"); }, get help() { return ui("reviewAllDetailsBeforeLaunchingTheWorkspace"); } },
    { id: 7, get title() { return ui("launch"); }, icon: Rocket, get desc() { return ui("goLive"); }, get help() { return ui("yourClientSWorkspaceIsReady"); } },
];

export default function MSPOnboarding() {
    const [, navigate] = useLocation();
    const [step, setStep] = useState(1);
    const [isProcessing, setIsProcessing] = useState(false);
    const [createdClientId, setCreatedClientId] = useState<number | null>(null);

    // Form data
    const [company, setCompany] = useState({
        name: "", industry: "", description: "", website: "", employees: "",
    });
    const [selectedFrameworks, setSelectedFrameworks] = useState<string[]>(["iso27001"]);
    const [riskProfile, setRiskProfile] = useState({
        cloudOnly: true, hasPersonalData: true, regulated: true, notes: "",
    });
    const [branding, setBranding] = useState({
        accentColor: "#6366f1", customName: "", motto: "",
    });
    const [invite, setInvite] = useState({
        contactName: "", contactEmail: "", sendInvite: false,
    });

    const onboard = trpc.clients.onboard.useMutation();
    const updateClient = trpc.clients.update.useMutation();
    const utils = trpc.useUtils();

    const toggleFramework = (id: string) => {
        setSelectedFrameworks(prev =>
            prev.includes(id) ? prev.filter(f => f !== id) : [...prev, id]
        );
    };

    const canNext = () => {
        if (step === 1) return company.name.trim().length > 0 && company.industry.length > 0;
        if (step === 2) return selectedFrameworks.length > 0;
        return true;
    };

    const handleLaunch = async () => {
        setIsProcessing(true);
        try {
            const frameworkMap: Record<string, string> = {
                iso27001: "ISO 27001", soc2: "SOC 2", gdpr: "GDPR",
                nist: "NIST CSF", iso27701: "ISO 27701", cmmc: "CMMC"
            };
            const frameworks = selectedFrameworks.map(f => frameworkMap[f]).filter(Boolean);

            const result = await onboard.mutateAsync({
                name: company.name,
                industry: company.industry,
                frameworks,
                companyName: company.name,
                generatePolicies: true,
            });

            // Persist Step 4 white-label branding choices to the newly created workspace
            if (result?.id && (branding.accentColor || branding.customName?.trim())) {
                try {
                    await updateClient.mutateAsync({
                        id: result.id,
                        brandPrimaryColor: branding.accentColor || undefined,
                        portalTitle: branding.customName?.trim() || `${company.name} Portal`,
                    });
                } catch (brandErr) {
                    console.warn("[MSPOnboarding] Branding persistence skipped:", brandErr);
                }
            }

            setCreatedClientId(result.id);
            utils.clients.list.invalidate();
            toast.success(ui("sWorkspaceIsReady", { name: company.name }));
            setStep(7);
        } catch (err) {
            toast.error(ui("failedToCreateWorkspacePleaseTryAgain"));
            setIsProcessing(false);
        }
    };

    const totalControls = selectedFrameworks
        .map(id => FRAMEWORKS.find(f => f.id === id)?.controls || 0)
        .reduce((a, b) => a + b, 0);

    const inputCls = "mt-2 h-11 w-full rounded-xl border border-slate-200 bg-white px-4 text-[15px] text-slate-900 placeholder:text-slate-400 transition-shadow focus:border-slate-900 focus:outline-none focus:ring-4 focus:ring-slate-900/5";
    const textareaCls = "mt-2 w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-[15px] text-slate-900 placeholder:text-slate-400 transition-shadow focus:border-slate-900 focus:outline-none focus:ring-4 focus:ring-slate-900/5";
    const labelCls = "text-sm font-medium text-slate-900";
    const cardCls = "rounded-3xl border border-slate-200 bg-white p-8 shadow-[0_1px_2px_rgba(0,0,0,0.04)] space-y-6";

    const chipCls = (selected: boolean) =>
        cn(
            "text-left px-4 py-2.5 rounded-xl text-[15px] border transition-all duration-200",
            selected
                ? "border-slate-900 bg-slate-900 text-white"
                : "border-slate-200 bg-white text-slate-700 hover:border-slate-400"
        );

    return (
        <DashboardLayout>
            <div className="mx-auto max-w-2xl px-6 py-10">
                {/* Masthead */}
                <div className="flex items-center justify-between">
                    <button
                        onClick={() => navigate("/clients")}
                        className="flex items-center gap-1.5 text-sm text-slate-400 transition-colors hover:text-slate-900"
                    >
                        <ArrowLeft className="h-4 w-4" />
                        {ui("navigation:clients")}
                    </button>
                    <span className="text-[11px] font-medium uppercase tracking-[0.2em] text-slate-400">
                        {ui("newClientWorkspace")}
                    </span>
                </div>

                {/* Segmented progress */}
                <div className="mt-8 flex items-center gap-2" role="progressbar" aria-valuemin={1} aria-valuemax={STEPS.length} aria-valuenow={step}>
                    {STEPS.map(s => (
                        <div
                            key={s.id}
                            className={cn(
                                "h-1 flex-1 rounded-full transition-colors duration-500",
                                step >= s.id ? "bg-slate-900" : "bg-slate-200"
                            )}
                        />
                    ))}
                </div>
                <div className="mt-2.5 flex items-center justify-between text-xs text-slate-400">
                    <span className="font-medium text-slate-600">{STEPS[step - 1].title}</span>
                    <span>{ui("step")} {step} of {STEPS.length}</span>
                </div>

                {/* Step content */}
                <AnimatePresence mode="wait">
                    <motion.div
                        key={step}
                        initial={{ opacity: 0, y: 16 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -16 }}
                        transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
                        className="mt-10"
                    >
                        {/* Step 1: Company Info */}
                        {step === 1 && (
                            <div>
                                <h1 className="text-4xl font-semibold tracking-tight text-slate-900">{ui("whoSYourClient")}</h1>
                                <p className="mt-2 text-lg text-slate-500">{ui("basicDetailsToSetUpTheirWorkspace")}</p>
                                <div className={cn("mt-8", cardCls)}>
                                    <div>
                                        <Label className={labelCls}>{ui("companyName")}</Label>
                                        <Input
                                            className={inputCls}
                                            placeholder={ui("eGAcmeCorp")}
                                            value={company.name}
                                            onChange={e => setCompany({ ...company, name: e.target.value })}
                                            autoFocus
                                        />
                                    </div>
                                    <div>
                                        <Label className={labelCls}>{ui("industry")}</Label>
                                        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
                                            {INDUSTRIES.map(ind => (
                                                <button key={ind} onClick={() => setCompany({ ...company, industry: ind })} className={chipCls(company.industry === ind)}>
                                                    {ind}
                                                </button>
                                            ))}
                                        </div>
                                    </div>
                                    <div className="grid gap-6 sm:grid-cols-2">
                                        <div>
                                            <Label className={labelCls}>{ui("vendors:contact.website")}</Label>
                                            <Input
                                                className={cn(inputCls, "mt-2")}
                                                placeholder="https://acme.com"
                                                value={company.website}
                                                onChange={e => setCompany({ ...company, website: e.target.value })}
                                            />
                                        </div>
                                        <div>
                                            <Label className={labelCls}>{ui("navigation:employees")}</Label>
                                            <div className="mt-3 grid grid-cols-3 gap-2">
                                                {["1–10", "11–50", "51–200", "201–500", "500+"].map(size => (
                                                    <button
                                                        key={size}
                                                        onClick={() => setCompany({ ...company, employees: size })}
                                                        className={cn(chipCls(company.employees === size), "px-2 py-2 text-center text-sm")}
                                                    >
                                                        {size}
                                                    </button>
                                                ))}
                                            </div>
                                        </div>
                                    </div>
                                    <div>
                                        <Label className={labelCls}>{ui("common:common.description")} <span className="font-normal text-slate-400">{ui("optional2")}</span></Label>
                                        <Textarea
                                            className={textareaCls}
                                            placeholder={ui("briefDescriptionForAiContext")}
                                            rows={2}
                                            value={company.description}
                                            onChange={e => setCompany({ ...company, description: e.target.value })}
                                        />
                                    </div>
                                </div>
                            </div>
                        )}

                        {/* Step 2: Frameworks */}
                        {step === 2 && (
                            <div>
                                <h1 className="text-4xl font-semibold tracking-tight text-slate-900">{ui("complianceFrameworks2")}</h1>
                                <p className="mt-2 text-lg text-slate-500">
                                    {ui("whichStandardsDoes")} {company.name || "your client"} {ui("needToMeet")}
                                </p>
                                <div className="mt-8 grid gap-3 sm:grid-cols-2">
                                    {FRAMEWORKS.map(fw => {
                                        const selected = selectedFrameworks.includes(fw.id);
                                        return (
                                            <button
                                                key={fw.id}
                                                onClick={() => toggleFramework(fw.id)}
                                                className={cn(
                                                    "relative flex flex-col rounded-2xl border p-5 text-left transition-all duration-200",
                                                    selected
                                                        ? "border-slate-900 bg-slate-50 shadow-[0_1px_2px_rgba(0,0,0,0.04)]"
                                                        : "border-slate-200 bg-white hover:border-slate-300"
                                                )}
                                            >
                                                <div className="flex items-start justify-between gap-3">
                                                    <div className="text-[15px] font-semibold text-slate-900">{fw.name}</div>
                                                    <div className={cn(
                                                        "flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition-all",
                                                        selected ? "border-slate-900 bg-slate-900" : "border-slate-300 bg-white"
                                                    )}>
                                                        {selected && <Check className="h-3 w-3 text-white" strokeWidth={3} />}
                                                    </div>
                                                </div>
                                                <div className="mt-1 text-sm leading-snug text-slate-500">{fw.desc}</div>
                                                <div className="mt-4 text-xs text-slate-400">
                                                    {fw.controls} {ui("controls3")} {fw.badge}
                                                </div>
                                            </button>
                                        );
                                    })}
                                </div>
                                {selectedFrameworks.length > 0 && (
                                    <div className="mt-6 flex flex-wrap items-center justify-center gap-x-8 gap-y-1 rounded-2xl bg-slate-50 px-6 py-4 text-sm text-slate-500">
                                        <span>
                                            <strong className="font-semibold text-slate-900">{selectedFrameworks.length}</strong> framework{selectedFrameworks.length !== 1 ? "s" : ""} selected
                                        </span>
                                        <span className="hidden h-4 w-px bg-slate-200 sm:block" />
                                        <span>
                                            <strong className="font-semibold text-slate-900">~{totalControls}</strong> {ui("controlsToImplement")}
                                        </span>
                                    </div>
                                )}
                            </div>
                        )}

                        {/* Step 3: Risk Profile */}
                        {step === 3 && (
                            <div>
                                <h1 className="text-4xl font-semibold tracking-tight text-slate-900">{ui("riskContext")}</h1>
                                <p className="mt-2 text-lg text-slate-500">
                                    {ui("helpsUsPrioritiseControlsFor")} {company.name || "your client"}.
                                </p>
                                <div className={cn("mt-8", cardCls)}>
                                    <div className="space-y-3">
                                        {[
                                            { key: "cloudOnly", label: ui("cloudFirstInfrastructure"), desc: ui("systemsRunPrimarilyInTheCloudAwsAzure") },
                                            { key: "hasPersonalData", label: ui("processesPersonalData"), desc: ui("storesOrProcessesCustomerPiiOrEmployeeData") },
                                            { key: "regulated", label: ui("operatesInARegulatedIndustry"), desc: ui("financeHealthGovernmentOrCriticalInfrastructure") },
                                        ].map(item => {
                                            const on = riskProfile[item.key as keyof typeof riskProfile];
                                            return (
                                                <button
                                                    key={item.key}
                                                    type="button"
                                                    onClick={() => setRiskProfile(prev => ({ ...prev, [item.key]: !prev[item.key as keyof typeof prev] }))}
                                                    className={cn(
                                                        "flex w-full items-center gap-4 rounded-2xl border p-5 text-left transition-all duration-200",
                                                        on ? "border-slate-900 bg-slate-50" : "border-slate-200 bg-white hover:border-slate-300"
                                                    )}
                                                >
                                                    <div className={cn(
                                                        "flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-all",
                                                        on ? "border-slate-900 bg-slate-900" : "border-slate-300 bg-white"
                                                    )}>
                                                        {on && <Check className="h-3 w-3 text-white" strokeWidth={3} />}
                                                    </div>
                                                    <div>
                                                        <div className="text-[15px] font-medium text-slate-900">{item.label}</div>
                                                        <div className="mt-0.5 text-sm text-slate-500">{item.desc}</div>
                                                    </div>
                                                </button>
                                            );
                                        })}
                                    </div>
                                    <div>
                                        <Label className={labelCls}>{ui("additionalContext")} <span className="font-normal text-slate-400">{ui("optional2")}</span></Label>
                                        <Textarea
                                            className={textareaCls}
                                            placeholder={ui("anySpecificComplianceRequirementsIndustryRegulationsOrSecurity")}
                                            rows={3}
                                            value={riskProfile.notes}
                                            onChange={e => setRiskProfile({ ...riskProfile, notes: e.target.value })}
                                        />
                                    </div>
                                </div>
                            </div>
                        )}

                        {/* Step 4: Branding */}
                        {step === 4 && (
                            <div>
                                <h1 className="text-4xl font-semibold tracking-tight text-slate-900">{ui("whiteLabelBranding2")}</h1>
                                <p className="mt-2 text-lg text-slate-500">
                                    {ui("customiseHowTheWorkspaceAppearsTo")} {company.name || "your client"}.
                                </p>
                                <div className={cn("mt-8", cardCls)}>
                                    <div>
                                        <Label className={labelCls}>{ui("workspaceName")}</Label>
                                        <Input
                                            className={inputCls}
                                            placeholder={ui("compliancePortal3", { value1: company.name || "Acme" })}
                                            value={branding.customName}
                                            onChange={e => setBranding({ ...branding, customName: e.target.value })}
                                        />
                                    </div>
                                    <div>
                                        <Label className={labelCls}>{ui("tagline")} <span className="font-normal text-slate-400">{ui("optional2")}</span></Label>
                                        <Input
                                            className={inputCls}
                                            placeholder={ui("secureByDesignCompliantByDefault")}
                                            value={branding.motto}
                                            onChange={e => setBranding({ ...branding, motto: e.target.value })}
                                        />
                                    </div>
                                    <div>
                                        <Label htmlFor="msp-accent-color-picker" className={labelCls}>{ui("accentColour")}</Label>
                                        <div className="mt-3 flex items-center gap-4">
                                            <input
                                                id="msp-accent-color-picker"
                                                type="color"
                                                aria-label={ui("brandAccentColorPicker")}
                                                value={branding.accentColor}
                                                onChange={e => setBranding({ ...branding, accentColor: e.target.value })}
                                                className="h-9 w-9 cursor-pointer rounded-full border border-slate-200 bg-white p-0.5"
                                            />
                                            <div className="flex gap-2.5">
                                                {["#6366f1", "#06b6d4", "#10b981", "#f59e0b", "#ef4444", "#0284c7"].map(color => (
                                                    <button
                                                        key={color}
                                                        aria-label={ui("accentColour2", { color: color })}
                                                        onClick={() => setBranding({ ...branding, accentColor: color })}
                                                        className={cn(
                                                            "h-7 w-7 rounded-full transition-all",
                                                            branding.accentColor === color
                                                                ? "ring-2 ring-slate-900 ring-offset-2"
                                                                : "ring-1 ring-slate-200"
                                                        )}
                                                        style={{ backgroundColor: color }}
                                                    />
                                                ))}
                                            </div>
                                            <span className="font-mono text-sm text-slate-400">{branding.accentColor}</span>
                                        </div>
                                    </div>

                                    {/* Preview */}
                                    <div className="rounded-2xl border border-slate-200 bg-slate-50 p-5">
                                        <div className="text-[11px] font-medium uppercase tracking-[0.2em] text-slate-400">{ui("preview")}</div>
                                        <div className="mt-4 flex items-center gap-3">
                                            <div
                                                className="flex h-10 w-10 items-center justify-center rounded-xl text-sm font-semibold text-white"
                                                style={{ backgroundColor: branding.accentColor }}
                                            >
                                                {(company.name || "A")[0].toUpperCase()}
                                            </div>
                                            <div>
                                                <div className="text-[15px] font-semibold text-slate-900">
                                                    {branding.customName || ui("compliancePortal3", { value1: company.name || "Acme" })}
                                                </div>
                                                <div className="text-sm text-slate-500">
                                                    {branding.motto || ui("poweredByGrcompliance")}
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        )}

                        {/* Step 5: Invite client */}
                        {step === 5 && (
                            <div>
                                <h1 className="text-4xl font-semibold tracking-tight text-slate-900">{ui("inviteYourClientContact")}</h1>
                                <p className="mt-2 text-lg text-slate-500">
                                    {ui("theyLlGetAccessToFillInQuestionnaires")}
                                </p>
                                <div className={cn("mt-8", cardCls)}>
                                    <div className="grid gap-6 sm:grid-cols-2">
                                        <div>
                                            <Label className={labelCls}>{ui("contactName")}</Label>
                                            <Input
                                                className={inputCls}
                                                placeholder={ui("janeSmith")}
                                                value={invite.contactName}
                                                onChange={e => setInvite({ ...invite, contactName: e.target.value })}
                                            />
                                        </div>
                                        <div>
                                            <Label className={labelCls}>{ui("contactEmail")}</Label>
                                            <Input
                                                className={inputCls}
                                                placeholder="jane@acme.com"
                                                type="email"
                                                value={invite.contactEmail}
                                                onChange={e => setInvite({ ...invite, contactEmail: e.target.value })}
                                            />
                                        </div>
                                    </div>

                                    <button
                                        type="button"
                                        onClick={() => setInvite({ ...invite, sendInvite: !invite.sendInvite })}
                                        className={cn(
                                            "flex w-full items-start gap-4 rounded-2xl border p-5 text-left transition-all duration-200",
                                            invite.sendInvite ? "border-slate-900 bg-slate-50" : "border-slate-200 bg-white hover:border-slate-300"
                                        )}
                                    >
                                        <div className={cn(
                                            "mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-all",
                                            invite.sendInvite ? "border-slate-900 bg-slate-900" : "border-slate-300 bg-white"
                                        )}>
                                            {invite.sendInvite && <Check className="h-3 w-3 text-white" strokeWidth={3} />}
                                        </div>
                                        <div>
                                            <div className="text-[15px] font-medium text-slate-900">{ui("sendInvitationEmailImmediately")}</div>
                                            <div className="mt-0.5 text-sm text-slate-500">
                                                {ui("theyLlReceiveASecureLinkToAccess")}
                                            </div>
                                        </div>
                                    </button>

                                    <div className="flex items-center gap-2.5 text-sm text-slate-400">
                                        <Lock className="h-4 w-4" />
                                        <span>{ui("clientCanOnlySeeTheirOwnDataYour")}</span>
                                    </div>

                                    <button
                                        type="button"
                                        onClick={() => {
                                            setInvite(prev => ({ ...prev, sendInvite: false }));
                                            setStep(6);
                                        }}
                                        className="w-full text-center text-[15px] text-slate-400 transition-colors hover:text-slate-900"
                                    >
                                        {ui("skipForNowSetUpLater")}
                                    </button>
                                </div>
                            </div>
                        )}

                        {/* Step 6: Review & Confirm */}
                        {step === 6 && (
                            <div>
                                <h1 className="text-4xl font-semibold tracking-tight text-slate-900">{ui("reviewAmpConfirm")}</h1>
                                <p className="mt-2 text-lg text-slate-500">{ui("doubleCheckEverythingBeforeLaunching")}</p>
                                <div className={cn("mt-8", cardCls, "space-y-0 p-0")}>
                                    <div className="flex items-start gap-4 border-b border-slate-100 p-6">
                                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-slate-100">
                                            <Building2 className="h-5 w-5 text-slate-700" />
                                        </div>
                                        <div>
                                            <div className="text-[15px] font-medium text-slate-900">{company.name}</div>
                                            <div className="mt-0.5 text-sm text-slate-500">{company.industry} • {company.employees || 'N/A'} employees</div>
                                            {company.website && <div className="mt-0.5 text-sm text-slate-400">{company.website}</div>}
                                        </div>
                                    </div>
                                    <div className="flex items-start gap-4 border-b border-slate-100 p-6">
                                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-slate-100">
                                            <Shield className="h-5 w-5 text-slate-700" />
                                        </div>
                                        <div>
                                            <div className="text-[15px] font-medium text-slate-900">
                                                {selectedFrameworks.length} {ui("compliance:chrome.framework")}{selectedFrameworks.length !== 1 ? "s" : ""}
                                            </div>
                                            <div className="mt-0.5 text-sm text-slate-500">
                                                {selectedFrameworks.map(id => FRAMEWORKS.find(f => f.id === id)?.name).join(', ')}
                                            </div>
                                            <div className="mt-1 text-sm font-medium text-slate-700">~{totalControls} {ui("controlsWillBeGenerated")}</div>
                                        </div>
                                    </div>
                                    <div className="flex items-start gap-4 border-b border-slate-100 p-6">
                                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-slate-100">
                                            <BarChart3 className="h-5 w-5 text-slate-700" />
                                        </div>
                                        <div>
                                            <div className="text-[15px] font-medium text-slate-900">{ui("dashboard:riskProfile")}</div>
                                            <div className="mt-1.5 flex flex-wrap gap-2">
                                                {riskProfileReview(riskProfile).map(item => (
                                                    <span
                                                        key={item.key}
                                                        className={cn(
                                                            "rounded-full px-3 py-1 text-xs font-medium",
                                                            item.enabled
                                                                ? "bg-slate-900 text-white"
                                                                : "bg-slate-100 text-slate-500"
                                                        )}
                                                    >
                                                        {item.label}: {item.enabled ? "On" : ui("off")}
                                                    </span>
                                                ))}
                                            </div>
                                            {riskProfile.notes.trim() && (
                                                <div className="mt-2 text-sm text-slate-500">{riskProfile.notes}</div>
                                            )}
                                        </div>
                                    </div>
                                    <div className="flex items-start gap-4 border-b border-slate-100 p-6">
                                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-slate-100">
                                            <Sparkles className="h-5 w-5 text-slate-700" />
                                        </div>
                                        <div>
                                            <div className="text-[15px] font-medium text-slate-900">
                                                {branding.customName || ui("compliancePortal4", { name: company.name })}
                                            </div>
                                            <div className="mt-0.5 text-sm text-slate-500">{branding.motto || 'Default tagline'}</div>
                                            <div className="mt-2 flex items-center gap-2">
                                                <div className="h-4 w-4 rounded-full ring-1 ring-slate-200" style={{ backgroundColor: branding.accentColor }} />
                                                <span className="font-mono text-xs text-slate-400">{branding.accentColor}</span>
                                            </div>
                                        </div>
                                    </div>
                                    <div className="flex items-start gap-4 p-6">
                                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-slate-100">
                                            <Users className="h-5 w-5 text-slate-700" />
                                        </div>
                                        <div>
                                            {invite.contactName ? (
                                                <>
                                                    <div className="text-[15px] font-medium text-slate-900">{invite.contactName}</div>
                                                    <div className="mt-0.5 text-sm text-slate-500">{invite.contactEmail}</div>
                                                    <div className={cn(
                                                        "mt-1 flex items-center gap-1.5 text-sm",
                                                        invite.sendInvite ? "text-emerald-600" : "text-slate-500"
                                                    )}>
                                                        {invite.sendInvite ? <Check className="h-3.5 w-3.5" /> : null}
                                                        {invitationReviewStatus(invite.contactName, invite.sendInvite)}
                                                    </div>
                                                </>
                                            ) : (
                                                <div className="text-sm text-slate-500">{ui("noContactInvitedYet")}</div>
                                            )}
                                        </div>
                                    </div>
                                </div>
                                <div className="mt-4 flex items-center gap-2 text-sm text-slate-400">
                                    <Info className="h-4 w-4" />
                                    <span>{ui("youCanAlwaysUpdateTheseSettingsAfterLaunch")}</span>
                                </div>
                            </div>
                        )}

                        {/* Step 7: Done */}
                        {step === 7 && createdClientId && (
                            <div className="py-8 text-center">
                                <motion.div
                                    initial={{ scale: 0.6, opacity: 0 }}
                                    animate={{ scale: 1, opacity: 1 }}
                                    transition={{ type: "spring", stiffness: 260, damping: 20 }}
                                    className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-emerald-500"
                                >
                                    <CheckCircle2 className="h-10 w-10 text-white" />
                                </motion.div>
                                <h1 className="mt-8 text-4xl font-semibold tracking-tight text-slate-900">{ui("workspaceReady2")}</h1>
                                <p className="mx-auto mt-3 max-w-md text-lg text-slate-500">
                                    <strong className="font-semibold text-slate-900">{company.name}</strong>{ui("sComplianceWorkspaceHasBeenProvisionedWith")} {selectedFrameworks.length} framework{selectedFrameworks.length !== 1 ? "s" : ""} {ui("and3")}{totalControls} {ui("controls")}
                                </p>

                                <div className="mx-auto mt-10 grid max-w-md grid-cols-3 gap-3">
                                    {[
                                        { label: ui("compliance:frameworks"), value: selectedFrameworks.length },
                                        { label: ui("compliance:controls"), value: `~${totalControls}` },
                                        { label: ui("aiPolicies"), value: "Auto" },
                                    ].map(stat => (
                                        <div key={stat.label} className="rounded-2xl border border-slate-200 bg-white p-5">
                                            <div className="text-2xl font-semibold tracking-tight text-slate-900">{stat.value}</div>
                                            <div className="mt-1 text-xs font-medium uppercase tracking-wider text-slate-400">{stat.label}</div>
                                        </div>
                                    ))}
                                </div>

                                <div className="mt-10 flex flex-wrap items-center justify-center gap-3">
                                    <button
                                        onClick={() => navigate("/clients")}
                                        className="h-11 rounded-full border border-slate-300 px-6 text-[15px] font-medium text-slate-900 transition-colors hover:bg-slate-50"
                                    >
                                        {ui("backToClients2")}
                                    </button>
                                    <button
                                        onClick={() => navigate(`/clients/${createdClientId}/settings?tab=onboarding`)}
                                        className="h-11 rounded-full border border-slate-300 px-6 text-[15px] font-medium text-slate-900 transition-colors hover:bg-slate-50"
                                    >
                                        {ui("setupEmployeeOnboarding")}
                                    </button>
                                    <button
                                        onClick={() => navigate(`/clients/${createdClientId}`)}
                                        className="h-11 rounded-full bg-slate-900 px-6 text-[15px] font-medium text-white transition-colors hover:bg-slate-700"
                                    >
                                        {ui("enterWorkspace2")}
                                    </button>
                                </div>
                            </div>
                        )}
                    </motion.div>
                </AnimatePresence>

                {/* Footer navigation (hidden on the success step) */}
                {step < 7 && (
                    <div className="mt-10 flex items-center justify-between border-t border-slate-100 pt-6">
                        <button
                            onClick={() => setStep(prev => Math.max(1, prev - 1))}
                            disabled={step === 1}
                            className="flex items-center gap-1.5 text-[15px] text-slate-500 transition-colors hover:text-slate-900 disabled:pointer-events-none disabled:opacity-30"
                        >
                            <ArrowLeft className="h-4 w-4" />
                            {ui("common:common.back")}
                        </button>

                        {step < 5 ? (
                            <button
                                onClick={() => {
                                    if (!canNext()) {
                                        toast.error(step === 1 ? ui("pleaseEnterACompanyNameAndSelectAn") : ui("pleaseSelectAtLeastOneFramework"));
                                        return;
                                    }
                                    setStep(prev => prev + 1);
                                }}
                                className="flex h-11 items-center gap-2 rounded-full bg-slate-900 px-7 text-[15px] font-medium text-white transition-colors hover:bg-slate-700"
                            >
                                {ui("continue")}
                                <ArrowRight className="h-4 w-4" />
                            </button>
                        ) : step === 5 ? (
                            <button
                                onClick={() => setStep(6)}
                                className="flex h-11 items-center gap-2 rounded-full bg-slate-900 px-7 text-[15px] font-medium text-white transition-colors hover:bg-slate-700"
                            >
                                {ui("continueToReview")}
                                <ArrowRight className="h-4 w-4" />
                            </button>
                        ) : (
                            <button
                                onClick={handleLaunch}
                                disabled={isProcessing}
                                className="flex h-11 min-w-[170px] items-center justify-center gap-2 rounded-full bg-slate-900 px-7 text-[15px] font-medium text-white transition-colors hover:bg-slate-700 disabled:opacity-60"
                            >
                                {isProcessing ? (
                                    <>
                                        <Loader2 className="h-4 w-4 animate-spin" />
                                        {ui("launching")}
                                    </>
                                ) : (
                                    <>
                                        <Rocket className="h-4 w-4" />
                                        {ui("launchWorkspace2")}
                                    </>
                                )}
                            </button>
                        )}
                    </div>
                )}
            </div>
        </DashboardLayout>
    );
}
