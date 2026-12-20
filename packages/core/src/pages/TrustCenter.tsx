import { accountDateLocale } from "@/i18n/formatLocale";
import { useEffect, useState } from "react";
import { useLocation, useRoute } from "wouter";
import { trpc } from "@/lib/trpc";
import { useAuth } from "@/contexts/AuthContext";
import { useTrustPosture } from "./trustCenterApi";
import { EmptyState } from "@complianceos/ui/ui/EmptyState";
import { Skeleton } from "@complianceos/ui/ui/skeleton";
import { cn } from "@/lib/utils";
import { Button } from "@complianceos/ui/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@complianceos/ui/ui/card";
import { Badge } from "@complianceos/ui/ui/badge";
import { Input } from "@complianceos/ui/ui/input";
import { Label } from "@complianceos/ui/ui/label";
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogDescription,
    DialogFooter
} from "@complianceos/ui/ui/dialog";
import {
    Shield,
    ShieldCheck,
    CheckCircle2,
    Lock,
    FileText,
    Download,
    Globe,
    ExternalLink,
    Mail,
    ArrowLeft,
    ArrowRight,
    Loader2,
    TrendingUp
} from "lucide-react";
import { toast } from "sonner";
import {
    Area,
    AreaChart,
    CartesianGrid,
    ResponsiveContainer,
    Tooltip,
    XAxis,
    YAxis
} from "recharts";

import { ui } from "@/i18n/ui";
import { progressImplementedLabel } from "@/i18n/enumLabels";

function getFrameworkShortCode(raw: string): string {
    const s = String(raw || "").trim();
    const upper = s.toUpperCase();
    if (upper.includes("ASVS")) return "ASVS";
    if (upper.includes("MASVS")) return "MASV";
    if (upper.includes("SCVS")) return "SCVS";
    if (upper.includes("OPENSSF") || upper.includes("CII")) return "OSSF";
    if (upper.includes("ISO") && upper.includes("27001")) return "ISO";
    if (upper.includes("ISO") && upper.includes("42001")) return "42K";
    if (upper.includes("ISO")) return "ISO";
    if (upper.includes("SOC")) return "SOC2";
    if (upper.includes("GDPR")) return "GDPR";
    if (upper.includes("HIPAA")) return "HIPA";
    if (upper.includes("PCI")) return "PCI";
    if (upper.includes("NIS2") || upper.includes("NIS 2")) return "NIS2";
    if (upper.includes("DORA")) return "DORA";
    if (upper.includes("NIST")) return "NIST";
    if (upper.includes("CMMC")) return "CMMC";
    if (upper.includes("AI ACT") || upper.includes("AISVS")) return "AI";
    const words = s
        .replace(/[^a-zA-Z0-9\s]/g, " ")
        .split(/\s+/)
        .filter(Boolean);
    if (words.length === 1) return words[0].slice(0, 4).toUpperCase();
    return words.map((w) => w[0]).join("").slice(0, 4).toUpperCase() || "STD";
}

export default function TrustCenter() {
    const [, setLocation] = useLocation();
    const [, legacyParams] = useRoute("/trust-center/:clientId");
    const [, clientParams] = useRoute("/clients/:id/trust-center");
    const rawId = clientParams?.id || legacyParams?.clientId;
    const clientId = rawId ? parseInt(rawId, 10) : 0;
    const { user } = useAuth();

    // Static Trust Center Export Modal (for Tailscale/VPN self-hosted installs)
    const [isExportModalOpen, setIsExportModalOpen] = useState(false);
    const [exportEmail, setExportEmail] = useState("");
    const [exportIntro, setExportIntro] = useState("");
    const [showPoweredBy, setShowPoweredBy] = useState(true);

    // NDA Flow State
    const [isNDAModalOpen, setIsNDAModalOpen] = useState(false);
    const [ndaStep, setNdaStep] = useState(1); // 1: Identity, 2: NDA, 3: Success
    const [email, setEmail] = useState("");
    const [name, setName] = useState("");
    const [signature, setSignature] = useState("");
    const [company, setCompany] = useState("");
    const [selectedDoc, setSelectedDoc] = useState<any>(null);
    const [visitorId, setVisitorId] = useState<number | null>(null);

    // Queries
    const { data: client } = trpc.clients.get.useQuery(
        { id: clientId },
        { enabled: !!clientId && !isNaN(clientId) && clientId > 0 }
    );
    const { data: readinessData } = trpc.compliance.getReadinessData.useQuery(
        { clientId: clientId },
        { enabled: !!clientId && !isNaN(clientId) && clientId > 0 }
    );
    const { data: frameworkStats } = trpc.compliance.frameworkStats.list.useQuery(
        { clientId: clientId },
        { enabled: !!clientId && !isNaN(clientId) && clientId > 0 }
    );
    const { data: trustDocsData } = trpc.trustCenter.getPublicData.useQuery(
        { clientId: clientId },
        { enabled: !!clientId && !isNaN(clientId) && clientId > 0 }
    );
    const { data: accessStatus } = trpc.trustCenter.getAccessStatus.useQuery(
        { clientId: clientId },
        { enabled: !!clientId && !isNaN(clientId) && clientId > 0 && !!user }
    );

    // Public posture (trustCenter.getPosture, cycle 13) — graceful degradation
    const { data: posture, isLoading: postureLoading, isError: postureError } = useTrustPosture(clientId);

    // Derived State
    const liveDocs = trustDocsData?.documents || [];
    const displayDocs = liveDocs;

    // Safety check: ensure frameworkStats is an array
    const isValidFrameworkStats = Array.isArray(frameworkStats);
    const postureFrameworks = Array.isArray(posture?.frameworks) ? posture.frameworks : [];
    const postureBadges = Array.isArray(posture?.badges) ? posture.badges : [];
    const displayFrameworks = isValidFrameworkStats && frameworkStats.length > 0
        ? frameworkStats
        : postureFrameworks.length > 0
            ? postureFrameworks
            : [];

    // TRPC Mutations
    const requestAccessMutation = trpc.trustCenter.requestAccess.useMutation({
        onSuccess: (data) => {
            setVisitorId(data.visitorId);
            setNdaStep(2);
            toast.success(ui("identityVerified"));
        },
        onError: (err) => {
            toast.error(err.message);
        }
    });

    const signNdaMutation = trpc.trustCenter.signNDA.useMutation({
        onSuccess: () => {
            setNdaStep(3);
            toast.success(ui("ndaSignedSuccessfully"));
        },
        onError: (err) => {
            toast.error(err.message);
        }
    });

    // NDA Gate & Watermarking Settings State
    const [isGateModalOpen, setIsGateModalOpen] = useState(false);
    const { data: gateSettings, refetch: refetchGateSettings } = trpc.trustCenter.getGateSettings.useQuery(
        { clientId },
        { enabled: clientId > 0, retry: false }
    );
    const [gateRequireNda, setGateRequireNda] = useState(true);
    const [gateWatermarkEnabled, setGateWatermarkEnabled] = useState(true);
    const [gateWatermarkTemplate, setGateWatermarkTemplate] = useState(
        "CONFIDENTIAL — Prepared for {{name}} ({{company}} · {{email}}) · NDA #{{ndaId}} · {{date}}"
    );
    const [gateAutoApproveText, setGateAutoApproveText] = useState("");
    const [gateBlockedText, setGateBlockedText] = useState("competitor.com, rival.io");
    const [gateCustomDomain, setGateCustomDomain] = useState("");
    const [dnsVerifyResult, setDnsVerifyResult] = useState<{ verified: boolean; note: string } | null>(null);

    useEffect(() => {
        if (!gateSettings) return;
        setGateRequireNda(gateSettings.requireNda);
        setGateWatermarkEnabled(gateSettings.watermarkEnabled);
        setGateWatermarkTemplate(gateSettings.watermarkTemplate);
        setGateAutoApproveText((gateSettings.autoApproveDomains || []).join(", "));
        setGateBlockedText((gateSettings.blockedDomains || []).join(", "));
        setGateCustomDomain(gateSettings.customDomain || "");
    }, [gateSettings]);

    const saveGateSettingsMutation = trpc.trustCenter.saveGateSettings.useMutation({
        onSuccess: () => {
            toast.success("Saved NDA Gate, Watermarking & Custom Domain settings");
            refetchGateSettings();
            setIsGateModalOpen(false);
        },
        onError: (err) => toast.error(err.message || "Failed to save gate settings"),
    });

    const verifyDomainMutation = trpc.trustCenter.verifyCustomDomain.useMutation({
        onSuccess: (res) => {
            setDnsVerifyResult({ verified: res.verified, note: res.note });
            if (res.verified) toast.success(res.note);
            else toast.info(res.note);
            refetchGateSettings();
        },
        onError: (err) => toast.error(err.message || "DNS verification failed"),
    });

    const downloadWatermarkedMutation = trpc.trustCenter.downloadWatermarkedDocument.useMutation({
        onSuccess: (res) => {
            const binary = atob(res.pdfBase64);
            const bytes = new Uint8Array(binary.length);
            for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
            const blob = new Blob([bytes], { type: res.mimeType || "application/pdf" });
            const url = URL.createObjectURL(blob);
            const a = document.createElement("a");
            a.href = url;
            a.download = res.filename;
            document.body.appendChild(a);
            a.click();
            a.remove();
            URL.revokeObjectURL(url);
            toast.success(`Downloaded watermarked PDF (${res.ndaSignatureId})`);
            refetchGateSettings();
            setIsNDAModalOpen(false);
        },
        onError: (err) => toast.error(err.message || "Failed to generate watermarked PDF"),
    });

    const exportStaticHtmlMutation = trpc.trustCenter.exportStaticHtml.useMutation({
        onError: (err) => {
            toast.error(err.message || ui("failedToExportStaticTrustCenter"));
        }
    });

    const handleExportStatic = (mode: "download" | "preview") => {
        exportStaticHtmlMutation.mutate(
            {
                clientId,
                contactEmail: exportEmail.trim() || undefined,
                customIntro: exportIntro.trim() || undefined,
                showPoweredBy,
            },
            {
                onSuccess: (result) => {
                    const blob = new Blob([result.html], { type: "text/html;charset=utf-8" });
                    const url = URL.createObjectURL(blob);
                    if (mode === "preview") {
                        window.open(url, "_blank", "noopener,noreferrer");
                        toast.success("Opened static Trust Center preview in a new tab");
                    } else {
                        const a = document.createElement("a");
                        a.href = url;
                        a.download = result.filename;
                        document.body.appendChild(a);
                        a.click();
                        a.remove();
                        toast.success(`Downloaded ${result.filename}`);
                        setIsExportModalOpen(false);
                    }
                    setTimeout(() => URL.revokeObjectURL(url), 60_000);
                },
            }
        );
    };

    const handleRequestAccess = (e: React.FormEvent) => {
        e.preventDefault();
        requestAccessMutation.mutate({ clientId, email, name, company });
    };

    const handleSignNDA = () => {
        if (!signature || !visitorId) return;
        signNdaMutation.mutate({
            clientId,
            visitorId,
            signatureText: signature
        });
    };

    const openGatekeeper = (doc: any) => {
        const isLocked = doc.locked || doc.is_locked || doc.isLocked;
        if (!isLocked) {
            toast.success(ui("broadcastingPublicDocument", { name: doc.name }));
            return;
        }

        setSelectedDoc(doc);
        setIsNDAModalOpen(true);

        // If user is already logged in or known, fast-track them
        if (accessStatus?.signed) {
            setNdaStep(3);
            setVisitorId(accessStatus.visitorId || null);
        } else if (accessStatus?.isLoggedIn || accessStatus?.user) {
            const user = accessStatus.user;
            if (user) {
                setEmail(user.email);
                setName(user.name || "");
                setCompany(user.company || "");

                if (accessStatus.visitorId) {
                    setVisitorId(accessStatus.visitorId);
                    setNdaStep(2);
                } else {
                    requestAccessMutation.mutate({
                        clientId,
                        email: user.email,
                        name: user.name || "User",
                        company: user.company || "Internal"
                    });
                }
            } else {
                setNdaStep(1);
            }
        } else {
            setNdaStep(1);
        }
    };

    // Loading & Error States
    const isLoading = !client && !isNaN(clientId) && clientId > 0;
    const isError = (!client && !isLoading && !!clientId);

    if (!clientId || isNaN(clientId) || clientId <= 0 || isError) {
        return (
            <div className="min-h-screen bg-muted flex items-center justify-center p-10">
                <Card className="max-w-md w-full border-0 shadow-2xl p-10 text-center rounded-3xl">
                    <div className="h-20 w-20 bg-red-500/10 rounded-full flex items-center justify-center mx-auto mb-6">
                        <Shield className="h-10 w-10 text-red-400 dark:text-red-300" />
                    </div>
                    <h2 className="text-3xl font-black text-foreground tracking-tighter">{ui("trustCenterNotFound")}</h2>
                    <p className="text-muted-foreground mt-4 leading-relaxed font-medium">
                        {ui("theTrustCenterYouAreLookingForDoes")}
                    </p>
                    <Button
                        variant="outline"
                        className="mt-8 w-full h-12 rounded-xl font-bold border-border"
                        onClick={() => window.location.href = "/"}
                    >
                        {ui("returnHome")}
                    </Button>
                </Card>
            </div>
        );
    }

    if (isLoading) {
        return (
            <div className="min-h-screen bg-muted flex items-center justify-center">
                <div className="text-center">
                    <Loader2 className="h-12 w-12 text-primary animate-spin mx-auto mb-4" />
                    <p className="text-muted-foreground font-bold animate-pulse">{ui("establishingSecureConnection")}</p>
                </div>
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-background font-sans pb-20">
            {/* Hero Section */}
            <div className="bg-[#0B1120] text-muted-foreground pt-6 pb-28 relative overflow-hidden border-b border-white/10">
                <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-sky-400/50 to-transparent" />
                <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,_rgba(56,189,248,0.12),_transparent_60%)] pointer-events-none" />

                <div className="container mx-auto px-6 relative z-10">
                    {/* Top Navigation Bar */}
                    <div className="flex items-center justify-between mb-10">
                        <Button
                            variant="ghost"
                            size="sm"
                            className="text-muted-foreground hover:text-white hover:bg-white/10 h-8 px-2.5 text-xs"
                            onClick={() => setLocation(`/clients/${clientId}/governance`)}
                        >
                            <ArrowLeft className="mr-1.5 h-3.5 w-3.5" /> {ui("backToWorkspace")}
                        </Button>
                        <Button
                            variant="ghost"
                            size="sm"
                            className="text-muted-foreground hover:text-white hover:bg-white/10 h-8 px-2.5 text-xs"
                            onClick={() => setLocation("/dashboard")}
                        >
                            {ui("dashboard:commandCenter")}
                        </Button>
                    </div>

                    <div className="text-center">
                    <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-sky-500/15 text-sky-300 text-xs font-medium mb-5 border border-sky-400/25">
                        <Shield className="h-3.5 w-3.5" />
                        <span>{ui("officialGrcomplianceTrustCenter")}</span>
                    </div>

                    <h1 className="text-4xl md:text-5xl font-bold mb-4 tracking-tight text-white">
                        {client?.name || "Company"} {ui("navigation:security")}
                    </h1>
                    <p className="text-base md:text-lg text-muted-foreground max-w-2xl mx-auto mb-8 leading-relaxed">
                        {ui("transparencyIsAtTheCoreOfOurSecurity")}
                    </p>

                    <div className="flex flex-wrap justify-center gap-3">
                        <Button
                            size="lg"
                            className="bg-primary hover:bg-primary/90 text-primary-foreground border-0 font-semibold h-12 px-6"
                            onClick={() => setIsExportModalOpen(true)}
                        >
                            <Download className="mr-2 h-4 w-4" /> {ui("exportStaticTrustCenterHtml")}
                        </Button>
                        <Button
                            size="lg"
                            variant="secondary"
                            className="bg-card text-foreground hover:bg-muted border border-white/20 font-semibold h-12 px-6 shadow-sm"
                            onClick={() => window.print()}
                        >
                            <FileText className="mr-2 h-4 w-4" /> {ui("printSavePdf")}
                        </Button>
                        <Button
                            size="lg"
                            variant="secondary"
                            className="bg-sky-500/20 text-sky-100 hover:bg-sky-500/30 border border-sky-400/40 font-semibold h-12 px-6"
                            onClick={() => setIsGateModalOpen(true)}
                        >
                            <Lock className="mr-2 h-4 w-4" /> NDA Gate & Watermarking
                        </Button>
                        <Button
                            size="lg"
                            variant="secondary"
                            className="bg-emerald-500/20 text-emerald-100 hover:bg-emerald-500/30 border border-emerald-400/40 font-semibold h-12 px-6"
                            onClick={() => {
                                const slug = (client?.name || String(clientId)).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
                                const url = `${window.location.origin}/trust/${slug || clientId}`;
                                navigator.clipboard.writeText(url);
                                toast.success(`Copied Public Trust Center link: ${url}`);
                            }}
                        >
                            <Globe className="mr-2 h-4 w-4" /> Copy Public Link
                        </Button>
                    </div>

                    <Dialog open={isGateModalOpen} onOpenChange={setIsGateModalOpen}>
                        <DialogContent className="sm:max-w-xl text-left max-h-[85vh] overflow-y-auto">
                            <DialogHeader>
                                <DialogTitle className="flex items-center gap-2">
                                    <Lock className="h-4 w-4 text-[#1C4D8D]" />
                                    NDA Gate, Auto-Approve & Watermarking
                                </DialogTitle>
                                <DialogDescription>
                                    Control self-service access to confidential SOC 2, ISO 27001, and penetration test reports with traceable per-recipient watermarks.
                                </DialogDescription>
                            </DialogHeader>
                            <div className="space-y-4 py-2">
                                <div className="flex items-center justify-between rounded-lg border p-3">
                                    <div>
                                        <p className="text-sm font-semibold">Require Click-Wrap Mutual NDA</p>
                                        <p className="text-xs text-muted-foreground">Visitors must sign the NDA before unlocking restricted assurance reports.</p>
                                    </div>
                                    <input
                                        type="checkbox"
                                        checked={gateRequireNda}
                                        onChange={(e) => setGateRequireNda(e.target.checked)}
                                        className="h-4 w-4 accent-[#1C4D8D]"
                                    />
                                </div>
                                <div className="flex items-center justify-between rounded-lg border p-3">
                                    <div>
                                        <p className="text-sm font-semibold">Dynamic Per-Recipient Watermarking</p>
                                        <p className="text-xs text-muted-foreground">Stamp every downloaded report with recipient name, company, email, NDA ID, and timestamp.</p>
                                    </div>
                                    <input
                                        type="checkbox"
                                        checked={gateWatermarkEnabled}
                                        onChange={(e) => setGateWatermarkEnabled(e.target.checked)}
                                        className="h-4 w-4 accent-[#1C4D8D]"
                                    />
                                </div>
                                <div className="space-y-1.5">
                                    <Label className="text-xs font-semibold">Watermark Stamp Template</Label>
                                    <Input
                                        value={gateWatermarkTemplate}
                                        onChange={(e) => setGateWatermarkTemplate(e.target.value)}
                                        className="text-xs font-mono"
                                    />
                                    <p className="text-[11px] text-muted-foreground">
                                        Tokens: {"{{name}}"}, {"{{company}}"}, {"{{email}}"}, {"{{ndaId}}"}, {"{{date}}"}
                                    </p>
                                </div>
                                <div className="grid sm:grid-cols-2 gap-3">
                                    <div className="space-y-1.5">
                                        <Label className="text-xs font-semibold">Auto-Approve Domains (comma-separated)</Label>
                                        <Input
                                            value={gateAutoApproveText}
                                            onChange={(e) => setGateAutoApproveText(e.target.value)}
                                            placeholder="acme.com, enterprise-client.eu"
                                            className="text-xs"
                                        />
                                    </div>
                                    <div className="space-y-1.5">
                                        <Label className="text-xs font-semibold">Blocked Competitor Domains</Label>
                                        <Input
                                            value={gateBlockedText}
                                            onChange={(e) => setGateBlockedText(e.target.value)}
                                            placeholder="competitor.com, rival.io"
                                            className="text-xs"
                                        />
                                    </div>
                                </div>

                                {/* Custom Domain CNAME Routing */}
                                <div className="rounded-lg border border-blue-200 bg-blue-50/40 p-3.5 space-y-2.5">
                                    <div className="flex items-center justify-between gap-2">
                                        <p className="text-xs font-bold text-[#1C4D8D]">Custom Domain CNAME Routing</p>
                                        {gateSettings?.cnameVerified ? (
                                            <Badge variant="outline" className="bg-emerald-50 text-emerald-700 border-emerald-200 text-[10px]">
                                                DNS Verified
                                            </Badge>
                                        ) : gateCustomDomain ? (
                                            <Badge variant="outline" className="bg-amber-50 text-amber-800 border-amber-200 text-[10px]">
                                                Pending DNS
                                            </Badge>
                                        ) : null}
                                    </div>
                                    <div className="flex gap-2">
                                        <Input
                                            value={gateCustomDomain}
                                            onChange={(e) => setGateCustomDomain(e.target.value)}
                                            placeholder="trust.yourcompany.com"
                                            className="text-xs bg-white h-8"
                                        />
                                        <Button
                                            type="button"
                                            size="sm"
                                            variant="outline"
                                            className="h-8 text-xs shrink-0"
                                            disabled={!gateCustomDomain.trim() || verifyDomainMutation.isPending}
                                            onClick={() => verifyDomainMutation.mutate({ clientId, domain: gateCustomDomain.trim() })}
                                        >
                                            {verifyDomainMutation.isPending ? <Loader2 className="h-3 w-3 animate-spin mr-1" /> : null}
                                            Verify CNAME
                                        </Button>
                                    </div>
                                    <p className="text-[11px] text-slate-600">
                                        Create a DNS <code className="bg-white px-1 rounded border">CNAME</code> record pointing{" "}
                                        <code className="bg-white px-1 rounded border">{gateCustomDomain || "trust.yourcompany.com"}</code> →{" "}
                                        <code className="bg-white px-1 rounded border">{gateSettings?.cnameTarget || "trust-edge.grcompliance.com"}</code>.
                                    </p>
                                    {dnsVerifyResult && (
                                        <p className={`text-[11px] font-medium ${dnsVerifyResult.verified ? "text-emerald-700" : "text-amber-700"}`}>
                                            {dnsVerifyResult.note}
                                        </p>
                                    )}
                                </div>

                                {/* Test Binary PDF Watermarking on any uploaded PDF */}
                                <div className="rounded-lg border p-3 space-y-2">
                                    <div className="flex items-center justify-between gap-2">
                                        <div>
                                            <p className="text-xs font-semibold text-slate-800">Stamp Any PDF Report (Live Test)</p>
                                            <p className="text-[11px] text-muted-foreground">
                                                Upload a SOC 2 / ISO 27001 / Pen Test PDF to test multi-page diagonal binary watermarking via pdf-lib.
                                            </p>
                                        </div>
                                        <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border text-xs font-medium bg-white hover:bg-slate-50 cursor-pointer shrink-0">
                                            <Download className="h-3 w-3 text-[#1C4D8D]" />
                                            Stamp PDF
                                            <input
                                                type="file"
                                                accept="application/pdf,.pdf"
                                                className="hidden"
                                                onChange={async (e) => {
                                                    const file = e.target.files?.[0];
                                                    if (!file) return;
                                                    const buf = await file.arrayBuffer();
                                                    const bytes = new Uint8Array(buf);
                                                    let bin = "";
                                                    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
                                                    downloadWatermarkedMutation.mutate({
                                                        clientId,
                                                        documentName: file.name.replace(/\.pdf$/i, ""),
                                                        documentType: "Uploaded Assurance PDF",
                                                        sourcePdfBase64: btoa(bin),
                                                    });
                                                    e.target.value = "";
                                                }}
                                            />
                                        </label>
                                    </div>
                                </div>

                                {(gateSettings?.recentDownloads?.length ?? 0) > 0 && (
                                    <div className="space-y-2 pt-2 border-t">
                                        <p className="text-xs font-semibold text-slate-800">
                                            Recent Watermarked Downloads ({gateSettings?.recentDownloads.length})
                                        </p>
                                        <div className="max-h-36 overflow-y-auto space-y-1.5">
                                            {gateSettings?.recentDownloads.map((dl: any) => (
                                                <div key={dl.id} className="text-[11px] rounded-md border bg-slate-50 p-2 flex items-center justify-between gap-2">
                                                    <div className="min-w-0">
                                                        <p className="font-semibold text-slate-900 truncate">{dl.documentName}</p>
                                                        <p className="text-muted-foreground truncate">
                                                            {dl.recipientName} ({dl.recipientEmail}) · {dl.ndaSignatureId}
                                                        </p>
                                                    </div>
                                                    <span className="text-slate-400 shrink-0">
                                                        {dl.downloadedAt ? new Date(dl.downloadedAt).toLocaleDateString() : ""}
                                                    </span>
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                )}

                                <div className="flex justify-end gap-2 pt-2">
                                    <Button variant="outline" onClick={() => setIsGateModalOpen(false)}>Cancel</Button>
                                    <Button
                                        className="bg-[#1C4D8D] hover:bg-[#163d70] text-white"
                                        disabled={saveGateSettingsMutation.isPending}
                                        onClick={() =>
                                            saveGateSettingsMutation.mutate({
                                                clientId,
                                                requireNda: gateRequireNda,
                                                watermarkEnabled: gateWatermarkEnabled,
                                                watermarkTemplate: gateWatermarkTemplate,
                                                autoApproveDomains: gateAutoApproveText.split(",").map((s) => s.trim()).filter(Boolean),
                                                blockedDomains: gateBlockedText.split(",").map((s) => s.trim()).filter(Boolean),
                                                customDomain: gateCustomDomain.trim() || undefined,
                                            })
                                        }
                                    >
                                        {saveGateSettingsMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin mr-1.5" /> : null}
                                        Save Gate Settings
                                    </Button>
                                </div>
                            </div>
                        </DialogContent>
                    </Dialog>

                    <Dialog open={isExportModalOpen} onOpenChange={setIsExportModalOpen}>
                        <DialogContent className="sm:max-w-lg text-left">
                            <DialogHeader>
                                <DialogTitle>{ui("exportStaticTrustCenter")}</DialogTitle>
                                <DialogDescription>
                                    {ui("generateASelfContainedHtmlPageZeroExternal")}
                                </DialogDescription>
                            </DialogHeader>
                            <div className="space-y-4 py-2">
                                <div className="space-y-1.5">
                                    <Label htmlFor="trust-contact-email">{ui("securityContactEmailForNdaReportRequests")}</Label>
                                    <Input
                                        id="trust-contact-email"
                                        type="email"
                                        placeholder="security@yourcompany.com"
                                        value={exportEmail}
                                        onChange={(e) => setExportEmail(e.target.value)}
                                    />
                                </div>
                                <div className="space-y-1.5">
                                    <Label htmlFor="trust-intro">{ui("customIntroOptional")}</Label>
                                    <Input
                                        id="trust-intro"
                                        placeholder={ui("shortOverviewOfYourSecurityAndComplianceCommitment")}
                                        value={exportIntro}
                                        onChange={(e) => setExportIntro(e.target.value)}
                                    />
                                </div>
                                <label className="flex items-center gap-2 text-sm text-muted-foreground cursor-pointer select-none">
                                    <input
                                        type="checkbox"
                                        checked={showPoweredBy}
                                        onChange={(e) => setShowPoweredBy(e.target.checked)}
                                        className="rounded border-border"
                                    />
                                    {ui("includeLdquoVerifiedWithGrcomplianceRdquoFooterBadge")}
                                </label>
                            </div>
                            <DialogFooter className="gap-2 sm:gap-2">
                                <Button
                                    type="button"
                                    variant="outline"
                                    disabled={exportStaticHtmlMutation.isPending}
                                    onClick={() => handleExportStatic("preview")}
                                >
                                    <ExternalLink className="mr-2 h-4 w-4" /> {ui("navigation:aiAgentsBadge")}
                                </Button>
                                <Button
                                    type="button"
                                    disabled={exportStaticHtmlMutation.isPending}
                                    onClick={() => handleExportStatic("download")}
                                >
                                    {exportStaticHtmlMutation.isPending ? (
                                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                                    ) : (
                                        <Download className="mr-2 h-4 w-4" />
                                    )}
                                    {ui("downloadHtml")}
                                </Button>
                            </DialogFooter>
                        </DialogContent>
                    </Dialog>
                    </div>
                </div>
            </div>

            {/* Main Content - Floating Cards */}
            <div className="container mx-auto px-6 -mt-16 relative z-20 max-w-6xl">

                {/* Status Grid */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-5 mb-8">
                    <Card className="bg-card border border-border border-t-[3px] border-t-emerald-500 shadow-sm">
                        <CardHeader className="pb-2">
                            <CardTitle className="flex items-center gap-2 text-muted-foreground text-xs font-semibold">
                                <CheckCircle2 className="h-4 w-4 text-emerald-600" /> {ui("infrastructureStatus")}
                            </CardTitle>
                        </CardHeader>
                        <CardContent>
                            <div className="text-2xl font-bold text-foreground tracking-tight">{ui("allSystemsNormal")}</div>
                            <p className="text-muted-foreground text-xs mt-1">{ui("n9999UptimeLast90Days")}</p>
                        </CardContent>
                    </Card>

                    <Card className="bg-card border border-border border-t-[3px] border-t-sky-500 shadow-sm">
                        <CardHeader className="pb-2">
                            <CardTitle className="flex items-center gap-2 text-muted-foreground text-xs font-semibold">
                                <Lock className="h-4 w-4 text-sky-600" /> {ui("dataSovereignty")}
                            </CardTitle>
                        </CardHeader>
                        <CardContent>
                            <div className="text-2xl font-bold text-foreground tracking-tight">{ui("euUsRegions")}</div>
                            <p className="text-muted-foreground text-xs mt-1">{ui("aes256EncryptionAtRest")}</p>
                        </CardContent>
                    </Card>

                    <Card className="bg-card border border-border border-t-[3px] border-t-indigo-500 shadow-sm">
                        <CardHeader className="pb-2">
                            <CardTitle className="flex items-center gap-2 text-muted-foreground text-xs font-semibold">
                                <Globe className="h-4 w-4 text-primary" /> {ui("compliancePosture")}
                            </CardTitle>
                        </CardHeader>
                        <CardContent>
                            {postureError ? (
                                <EmptyState
                                    icon={Globe}
                                    title={ui("connectTheTrustcenterGetpostureApi")}
                                    description={ui("postureDataWillAppearHereOnceThePublic")}
                                />
                            ) : postureLoading ? (
                                <Skeleton className="h-12 w-40 rounded-xl" />
                            ) : (
                                <>
                                    <div className="text-2xl font-bold text-foreground tracking-tight tabular-nums">
                                        {(posture?.complianceScore ?? readinessData?.complianceScore ?? 0)}%
                                    </div>
                                    <div className="flex items-center gap-2 mt-2 flex-wrap">
                                        <Badge className={cn(
                                            "px-2 py-0.5 text-[11px] font-semibold border",
                                            posture?.status === "Strong" ? "bg-emerald-50 text-emerald-700 border-emerald-200" :
                                                posture?.status === "Developing" ? "bg-amber-50 text-amber-800 border-amber-200" :
                                                posture?.status === "At Risk" ? "bg-rose-50 text-rose-700 border-rose-200" :
                                                "bg-muted text-muted-foreground border-border"
                                        )}>
                                            {posture?.status ?? ui("noData")}
                                        </Badge>
                                        <span className="text-muted-foreground text-xs tabular-nums">
                                            {posture?.totalControls
                                                ? ui("controls", { value1: posture.implementedControls ?? readinessData?.implementedControls ?? 0, totalControls: posture.totalControls })
                                                : ui("continuouslyAuditedViaGrcompliance")}
                                        </span>
                                    </div>
                                </>
                            )}
                        </CardContent>
                    </Card>
                </div>

                {/* Live Certifications & Monitored Attestations */}
                {postureBadges.length > 0 && (
                    <div className="mb-10 bg-card border border-border rounded-xl p-5 shadow-xs">
                        <div className="flex items-center justify-between mb-3">
                            <h2 className="text-sm font-semibold text-foreground flex items-center gap-2">
                                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                                {ui("verifiedCertificationsAmpAttestations")}
                            </h2>
                            <span className="text-xs text-muted-foreground tabular-nums">
                                {postureBadges.length} active
                            </span>
                        </div>
                        <div className="flex flex-wrap gap-2.5">
                            {postureBadges.map((b: any) => (
                                <div
                                    key={b.id}
                                    className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-emerald-50/70 border border-emerald-200/80 text-xs"
                                >
                                    <Shield className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                                    <span className="font-semibold text-emerald-950">{b.label}</span>
                                    {b.expiryDate && (
                                        <span className="text-emerald-700/80 tabular-nums">
                                            {ui("middotValidThrough")} {new Date(b.expiryDate).toLocaleDateString(accountDateLocale())}
                                        </span>
                                    )}
                                </div>
                            ))}
                        </div>
                    </div>
                )}

                {/* Documents Grid */}
                <div className="mb-12">
                    <div className="flex items-center justify-between mb-8">
                        <div>
                            <h2 className="text-3xl font-black text-foreground tracking-tight">{ui("securityArtifacts")}</h2>
                            <p className="text-muted-foreground">
                                {liveDocs.length > 0
                                    ? ui("showingLiveSecurityArtifactsFor", { length: liveDocs.length, value2: client?.name || 'this client' })
                                    : ui("accessOurLatestCertificationsAndSecurityAuditReports")}
                            </p>
                        </div>
                        <Badge className="bg-primary/10 text-primary border-none text-xs px-4 py-1.5 font-bold uppercase tracking-tighter">
                            {ui("directDownloadAvailable")}
                        </Badge>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                        {displayDocs.map((doc: any) => (
                            <Card key={doc.id} className="group hover:scale-105 transition-all duration-300 border-0 shadow-lg overflow-hidden bg-card cursor-pointer" onClick={() => openGatekeeper(doc)}>
                                <CardHeader className="pb-1">
                                    <div className="flex justify-between items-start mb-2">
                                        <Badge variant="outline" className="bg-muted border-border text-muted-foreground text-[10px] font-bold px-2">
                                            {doc.category}
                                        </Badge>
                                        {(doc.isLocked || doc.is_locked) ?
                                            <div className="p-1.5 bg-amber-500/10 rounded-lg"><Lock className="h-4 w-4 text-amber-500 dark:text-amber-400 dark:text-amber-300" /></div> :
                                            <div className="p-1.5 bg-green-500/10 rounded-lg"><Globe className="h-4 w-4 text-green-500 dark:text-green-400" /></div>
                                        }
                                    </div>
                                    <CardTitle className="text-lg font-black leading-tight group-hover:text-primary transition-colors">
                                        {doc.name}
                                    </CardTitle>
                                </CardHeader>
                                <CardContent className="pt-4">
                                    <div className="flex items-center justify-between">
                                        <span className="text-xs text-muted-foreground font-bold">{doc.date || (doc.created_at ? new Date(doc.created_at).toLocaleDateString(accountDateLocale()) : ui("common:common.active"))}</span>
                                        <div className="text-primary font-black text-xs flex items-center gap-1 group-hover:gap-2 transition-all">
                                            {(doc.isLocked || doc.is_locked) ? ui("requestAccess") : ui("downloadNow")}
                                            <ArrowRight className="h-4 w-4" />
                                        </div>
                                    </div>
                                </CardContent>
                                {(doc.isLocked || doc.is_locked) && (
                                    <div className="absolute bottom-0 left-0 w-full h-1 bg-amber-500/10 group-hover:bg-amber-500 transition-colors" />
                                )}
                            </Card>
                        ))}
                    </div>
                </div>

                {/* Audit History & Trend */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 mb-12">
                    <Card className="border-0 shadow-xl bg-card overflow-hidden">
                        <CardHeader className="bg-muted/50 border-b border-border">
                            <CardTitle className="text-xl font-black">{ui("activeFrameworks2")}</CardTitle>
                            <CardDescription>{ui("liveStatusOfOurCurrentComplianceStandards")}</CardDescription>
                        </CardHeader>
                        <CardContent className="p-0">
                            {displayFrameworks.length === 0 ? (
                                <div className="p-6">
                                    <div className="h-[220px] flex flex-col items-center justify-center text-center text-muted-foreground border border-dashed border-border rounded-xl bg-muted/50 p-6">
                                        <ShieldCheck className="w-8 h-8 text-muted-foreground mb-2" />
                                        <p className="text-sm font-medium text-foreground">{ui("noFrameworkCoveragePublishedYet")}</p>
                                        <p className="text-xs text-muted-foreground mt-1">{ui("activateControlsInYourWorkspaceToDisplayVerified")}</p>
                                    </div>
                                </div>
                            ) : (
                            <div className="divide-y divide-border">
                                {displayFrameworks.map((item: any) => (
                                    <div key={item.framework || item.name} className="flex items-center justify-between gap-3 p-5 hover:bg-muted/50 transition-colors">
                                        <div className="flex items-center gap-3.5 min-w-0">
                                            <div className="h-11 w-11 shrink-0 rounded-xl flex items-center justify-center bg-card shadow-sm border border-border font-bold text-primary text-[11px] tracking-tight overflow-hidden select-none">
                                                {getFrameworkShortCode(item.framework || item.name)}
                                            </div>
                                            <div className="min-w-0">
                                                <div className="font-bold text-sm text-foreground leading-snug">{item.framework || item.name}</div>
                                                <div className="text-xs text-muted-foreground font-medium">
                                                    {item.percentage !== undefined ? progressImplementedLabel(item.implemented, item.total) : item.date}
                                                </div>
                                            </div>
                                        </div>
                                        <Badge className={cn("px-3 py-1 font-bold text-[10px] uppercase shrink-0",
                                            (item.percentage >= 100 || item.status === 'Compliant') ? 'bg-green-500/10 text-green-700 dark:text-green-400 border-none' :
                                                (item.percentage > 0 || item.status === 'In Progress') ? 'bg-amber-500/10 text-amber-700 dark:text-amber-400 dark:text-amber-300 border-none' : 'bg-muted text-muted-foreground'
                                        )}>
                                            {item.percentage !== undefined ? `${item.percentage}%` : item.status}
                                        </Badge>
                                    </div>
                                ))}
                            </div>
                            )}
                        </CardContent>
                    </Card>

                    <Card className="border border-border shadow-sm bg-card overflow-hidden">
                        <CardHeader className="bg-muted/80 border-b border-border">
                            <CardTitle className="text-lg font-semibold text-foreground">{ui("complianceMaturity")}</CardTitle>
                            <CardDescription className="text-muted-foreground">{ui("liveControlCoverageAcrossActiveFrameworks")}</CardDescription>
                        </CardHeader>
                        <CardContent className="p-6">
                            {displayFrameworks.length === 0 ? (
                                <div className="h-[220px] flex flex-col items-center justify-center text-center text-muted-foreground border border-dashed border-border rounded-xl bg-muted/50 p-6">
                                    <ShieldCheck className="w-8 h-8 text-muted-foreground mb-2" />
                                    <p className="text-sm font-medium text-foreground">{ui("noFrameworkCoveragePublishedYet")}</p>
                                    <p className="text-xs text-muted-foreground mt-1">{ui("activateControlsInYourWorkspaceToDisplayVerified")}</p>
                                </div>
                            ) : (
                                <div className="space-y-4">
                                    {displayFrameworks.map((fw: any, idx: number) => {
                                        const pct = typeof fw.percentage === "number" ? fw.percentage : (fw.status === "Compliant" ? 100 : 0);
                                        return (
                                            <div key={fw.framework || fw.name || idx} className="space-y-1.5">
                                                <div className="flex items-center justify-between text-sm">
                                                    <span className="font-medium text-foreground">{fw.framework || fw.name}</span>
                                                    <span className="font-semibold text-foreground tabular-nums">{pct}%</span>
                                                </div>
                                                <div className="h-2 w-full bg-muted rounded-full overflow-hidden">
                                                    <div
                                                        className="h-full bg-emerald-500 rounded-full transition-all"
                                                        style={{ width: `${Math.min(100, Math.max(0, pct))}%` }}
                                                    />
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            )}
                            <div className="mt-6 flex items-center justify-between pt-5 border-t border-border">
                                <div>
                                    <div className="text-2xl font-bold text-foreground tabular-nums">
                                        {displayFrameworks.length > 0
                                            ? `${Math.round(displayFrameworks.reduce((acc: number, fw: any) => acc + (typeof fw.percentage === "number" ? fw.percentage : 0), 0) / displayFrameworks.length)}%`
                                            : "—"}
                                    </div>
                                    <div className="text-xs text-muted-foreground font-medium uppercase tracking-wider">{ui("averageFrameworkReadiness")}</div>
                                </div>
                                <div className="text-right">
                                    <Badge variant="outline" className="bg-muted text-foreground border-border font-medium">
                                        {displayFrameworks.length} {ui("common:common.active")} {displayFrameworks.length === 1 ? ui("common:documentChrome.framework") : ui("compliance:frameworks")}
                                    </Badge>
                                </div>
                            </div>
                        </CardContent>
                    </Card>
                </div>

                {/* Footer */}
                <div className="text-center text-muted-foreground text-sm mt-20 pt-10 border-t border-border">
                    <div className="flex items-center justify-center gap-2 mb-4">
                        <Shield className="h-5 w-5 text-primary" />
                        <span className="font-black text-muted-foreground tracking-tighter uppercase text-xs">{ui("securedMonitoredByGrcomplianceV40")}</span>
                    </div>
                    <p className="font-medium">{ui("copy2")} {new Date().getFullYear()} {client?.name || "Company"}. Internal Use Only. NDA Restricted.</p>
                </div>
            </div>

            {/* NDA Gatekeeper Modal */}
            <Dialog open={isNDAModalOpen} onOpenChange={setIsNDAModalOpen}>
                <DialogContent className="sm:max-w-[550px] border-0 shadow-2xl p-0 overflow-hidden bg-card rounded-3xl">
                    <div className="bg-sidebar p-10 text-sidebar-foreground relative">
                        <div className="absolute top-0 right-0 w-32 h-32 bg-primary/30 rounded-full blur-3xl -mr-16 -mt-16" />
                        <div className="absolute bottom-0 left-0 w-24 h-24 bg-primary-cta/20 rounded-full blur-2xl -ml-12 -mb-12" />

                        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-card/10 text-primary text-[10px] font-black uppercase mb-4 border border-white/10 backdrop-blur-sm relative z-10">
                            <Lock className="h-3 w-3" />
                            <span>{ui("securityClearanceRequired")}</span>
                        </div>

                        <DialogTitle className="text-3xl font-black tracking-tighter relative z-10 leading-tight">
                            {ui("accessRestrictedArtifact")}
                        </DialogTitle>
                        <DialogDescription className="text-muted-foreground mt-2 font-medium relative z-10">
                            {ui("youAreRequestingSensitiveDocumentation")} <span className="text-primary-foreground font-black">{selectedDoc?.name}</span>
                        </DialogDescription>
                    </div>

                    <div className="p-10">
                        {ndaStep === 1 && (
                            <form onSubmit={handleRequestAccess} className="space-y-6">
                                <div className="space-y-5">
                                    <div className="grid grid-cols-2 gap-4">
                                        <div className="space-y-2">
                                            <Label htmlFor="name" className="text-xs font-black text-muted-foreground uppercase tracking-widest">{ui("employees:fullName")}</Label>
                                            <Input
                                                id="name"
                                                placeholder={ui("aliceAuditor")}
                                                className="h-14 bg-muted border-border font-bold focus:ring-primary rounded-xl"
                                                value={name}
                                                onChange={(e) => setName(e.target.value)}
                                                required
                                            />
                                        </div>
                                        <div className="space-y-2">
                                            <Label htmlFor="company" className="text-xs font-black text-muted-foreground uppercase tracking-widest">{ui("company")}</Label>
                                            <Input
                                                id="company"
                                                placeholder={ui("hsbcBank")}
                                                className="h-14 bg-muted border-border font-bold rounded-xl"
                                                value={company}
                                                onChange={(e) => setCompany(e.target.value)}
                                                required
                                            />
                                        </div>
                                    </div>
                                    <div className="space-y-2">
                                        <Label htmlFor="email" className="text-xs font-black text-muted-foreground uppercase tracking-widest">{ui("workEmail")}</Label>
                                        <div className="relative">
                                            <Input
                                                id="email"
                                                type="email"
                                                placeholder="alice@hsbc.co.uk"
                                                className="h-14 bg-muted border-border font-bold pl-12 rounded-xl"
                                                value={email}
                                                onChange={(e) => setEmail(e.target.value)}
                                                required
                                            />
                                            <Mail className="absolute left-4 top-4.5 h-5 w-5 text-muted-foreground" />
                                        </div>
                                        <p className="text-[10px] text-muted-foreground font-medium italic">{ui("competitionFilterEnabledPersonalEmailsGmailOutlookWill")}</p>
                                    </div>
                                </div>
                                <Button
                                    type="submit"
                                    className="w-full h-14 bg-primary-cta hover:bg-primary-cta-hover text-primary-foreground font-black text-lg shadow-xl shadow-slate-200 rounded-xl"
                                    disabled={requestAccessMutation.isPending}
                                >
                                    {requestAccessMutation.isPending ? <Loader2 className="animate-spin" /> : ui("requestAuthorization")}
                                    <ArrowRight className="ml-2 h-5 w-5" />
                                </Button>
                            </form>
                        )}

                        {ndaStep === 2 && (
                            <div className="space-y-8">
                                <div className="bg-muted border border-border rounded-2xl p-6 h-[220px] overflow-y-auto text-[11px] text-muted-foreground leading-relaxed font-mono shadow-inner">
                                    <h4 className="font-black text-foreground mb-4 uppercase text-xs tracking-tighter">{ui("mutualNonDisclosureAgreementShortForm")}</h4>
                                    {ui("thisMutualNonDisclosureAgreementTheAgreementIs")} <span className="text-primary font-bold">{client?.name || "The Company"}</span> and <span className="text-foreground font-bold">{name} ({company})</span>.
                                    <br /><br />
                                    <span className="font-bold">{ui("n1Confidentiality")}</span> {ui("theRecipientAgreesToHoldAndMaintainThe")}
                                    <br /><br />
                                    <span className="font-bold">{ui("n2DigitalFootprint")}</span> {ui("bySigningThisDocumentYourIpAddressBrowser")}
                                    <br /><br />
                                    <span className="font-bold">{ui("n3Terms")}</span> {ui("thisAgreementRemainsInEffectForThree3")}
                                </div>

                                <div className="space-y-3">
                                    <Label className="text-xs font-black text-muted-foreground uppercase tracking-widest">{ui("typeFullNameToSign")}</Label>
                                    <Input
                                        placeholder={ui("aliceAuditor2")}
                                        className="h-16 bg-card border-border font-serif italic text-2xl text-foreground tracking-tighter px-6 rounded-xl border-2 focus:border-green-500 transition-all"
                                        value={signature}
                                        onChange={(e) => setSignature(e.target.value)}
                                    />
                                    <p className="text-[10px] text-muted-foreground font-medium">{ui("thisSignatureCarriesTheSameLegalWeightAs")}</p>
                                </div>

                                <Button
                                    onClick={handleSignNDA}
                                    className="w-full h-16 bg-green-600 hover:bg-green-700 text-primary-foreground font-black text-xl shadow-2xl shadow-green-100 rounded-xl"
                                    disabled={!signature || signNdaMutation.isPending}
                                >
                                    {signNdaMutation.isPending ? <Loader2 className="animate-spin h-6 w-6" /> : ui("confirmGenerateAccess")}
                                </Button>
                            </div>
                        )}

                        {ndaStep === 3 && (
                            <div className="text-center py-6">
                                <div className="h-24 w-24 bg-green-500/10 rounded-full flex items-center justify-center mx-auto mb-8 shadow-inner">
                                    <CheckCircle2 className="h-12 w-12 text-green-500 dark:text-green-400" />
                                </div>
                                <h3 className="text-3xl font-black text-foreground tracking-tighter">{ui("securityPassIssued")}</h3>
                                <p className="text-muted-foreground mt-2 mb-10 font-medium">
                                    {ui("verificationCompleteAUniqueDownloadTokenHasBeen")}
                                </p>
                                <div className="space-y-3">
                                    <Button
                                        className="w-full h-16 bg-primary-cta hover:bg-primary-cta-hover text-primary-foreground font-black text-lg rounded-xl shadow-xl"
                                        disabled={downloadWatermarkedMutation.isPending}
                                        onClick={() => {
                                            downloadWatermarkedMutation.mutate({
                                                clientId,
                                                documentName: selectedDoc?.name || "SOC 2 Type II Assurance Report",
                                                documentType: selectedDoc?.type || "Assurance Report",
                                                documentFileUrl: selectedDoc?.fileUrl || selectedDoc?.url || undefined,
                                                recipientName: name || accessStatus?.user?.name || undefined,
                                                recipientEmail: email || accessStatus?.user?.email || undefined,
                                                recipientCompany: company || accessStatus?.user?.company || undefined,
                                            });
                                        }}
                                    >
                                        {downloadWatermarkedMutation.isPending ? (
                                            <Loader2 className="mr-2 h-6 w-6 animate-spin" />
                                        ) : (
                                            <Download className="mr-2 h-6 w-6" />
                                        )}
                                        Download Watermarked {selectedDoc?.name || "Report"}
                                    </Button>
                                    <p className="text-[10px] text-muted-foreground font-bold uppercase tracking-widest">{ui("tokenExpiresIn48Hours")}</p>
                                </div>
                            </div>
                        )}
                    </div>
                </DialogContent>
            </Dialog>
        </div>
    );
}
