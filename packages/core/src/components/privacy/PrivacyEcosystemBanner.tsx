import React from "react";
import { trpc } from "@/lib/trpc";
import { useLocation } from "wouter";
import { Badge } from "@complianceos/ui/ui/badge";
import { Button } from "@complianceos/ui/ui/button";
import { toast } from "sonner";
import {
    ShieldCheck,
    AlertTriangle,
    Bot,
    Clock,
    ExternalLink,
    FileCheck2,
    Siren,
    Loader2,
    Building2,
} from "lucide-react";

interface PrivacyEcosystemBannerProps {
    clientId: number;
}

export function PrivacyEcosystemBanner({ clientId }: PrivacyEcosystemBannerProps) {
    const [, setLocation] = useLocation();
    const utils = trpc.useUtils();

    const { data, isLoading } = trpc.privacy.getPrivacyEcosystem.useQuery(
        { clientId },
        { enabled: !!clientId }
    );

    const triggerDpiaMutation = trpc.privacy.triggerDpiaForAiSystem.useMutation({
        onSuccess: (res) => {
            if (res.alreadyExisted) {
                toast.info(`DPIA already exists: ${res.dpia.title}`);
            } else {
                toast.success(`GDPR Art. 35 DPIA created: ${res.dpia.title}`);
            }
            utils.privacy.getPrivacyEcosystem.invalidate({ clientId });
        },
        onError: (err) => toast.error(err.message),
    });

    const escalateBreachMutation = trpc.privacy.escalateBreachToIncident.useMutation({
        onSuccess: (res) => {
            if (res.alreadyExisted) {
                toast.info(`Already linked to Incident #${res.incident.id}`);
            } else {
                toast.success(`Escalated to Incident Response (#${res.incident.id}) with 72h GDPR Art. 33 clock.`);
            }
            utils.privacy.getPrivacyEcosystem.invalidate({ clientId });
        },
        onError: (err) => toast.error(err.message),
    });

    if (isLoading || !data) {
        return null;
    }

    const { subprocessors, aiDpia, breachClocks, ropaSummary } = data;

    return (
        <div className="rounded-2xl border border-border/70 bg-card shadow-sm p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-border/60">
                <div className="flex items-center gap-2.5">
                    <div className="h-9 w-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
                        <ShieldCheck className="h-5 w-5" />
                    </div>
                    <div>
                        <h2 className="text-base font-semibold text-foreground">
                            Privacy & GDPR Cross-Module Governance
                        </h2>
                        <p className="text-xs text-muted-foreground">
                            Live linkage across RoPA ({ropaSummary.dataFlowsCount} data flows, {ropaSummary.crossBorderFlowsCount} cross-border), Vendor Art. 28 DPAs, AI Art. 35 DPIAs, and Art. 33 Incident Clocks.
                        </p>
                    </div>
                </div>
                <div className="flex items-center gap-2">
                    <Button
                        size="sm"
                        variant="outline"
                        className="h-8 text-xs"
                        onClick={() => setLocation(`/clients/${clientId}/privacy/dpia`)}
                    >
                        DPIAs ({ropaSummary.totalDpias})
                        <ExternalLink className="ml-1.5 h-3 w-3" />
                    </Button>
                    <Button
                        size="sm"
                        variant="outline"
                        className="h-8 text-xs"
                        onClick={() => setLocation(`/clients/${clientId}/privacy/breaches`)}
                    >
                        Breach Register ({breachClocks.totalBreaches})
                        <ExternalLink className="ml-1.5 h-3 w-3" />
                    </Button>
                </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                {/* 1. Subprocessors / Art. 28 DPA Coverage */}
                <div className="rounded-xl border border-border/70 bg-muted/20 p-4 flex flex-col justify-between gap-3">
                    <div className="space-y-2">
                        <div className="flex items-center justify-between">
                            <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                                <Building2 className="h-3.5 w-3.5 text-primary" />
                                Subprocessors · Art. 28 DPA
                            </span>
                            <Badge
                                variant={subprocessors.missingDpaCount > 0 ? "destructive" : "secondary"}
                                className="text-[11px]"
                            >
                                {subprocessors.missingDpaCount > 0
                                    ? `${subprocessors.missingDpaCount} Missing DPA`
                                    : "All DPAs Signed"}
                            </Badge>
                        </div>
                        <div className="text-2xl font-bold text-foreground">
                            {subprocessors.signedDpaCount} / {subprocessors.total}
                            <span className="text-xs font-normal text-muted-foreground ml-2">
                                data-processing vendors covered
                            </span>
                        </div>
                        {subprocessors.missingDpaVendors.length > 0 ? (
                            <div className="space-y-1.5 pt-1">
                                {subprocessors.missingDpaVendors.slice(0, 3).map((v) => (
                                    <div
                                        key={v.id}
                                        className="flex items-center justify-between text-xs bg-background rounded-lg px-2.5 py-1.5 border border-border/60"
                                    >
                                        <span className="font-medium truncate max-w-[160px]">{v.name}</span>
                                        <span className="text-[11px] text-amber-600 font-medium">No Signed DPA</span>
                                    </div>
                                ))}
                            </div>
                        ) : (
                            <p className="text-xs text-muted-foreground">
                                Every active vendor handling restricted/confidential data has a signed DPA on file.
                            </p>
                        )}
                    </div>
                    <Button
                        size="sm"
                        variant="outline"
                        className="w-full h-8 text-xs justify-between"
                        onClick={() => setLocation(`/clients/${clientId}/vendors`)}
                    >
                        Manage Vendor DPAs
                        <ExternalLink className="h-3 w-3" />
                    </Button>
                </div>

                {/* 2. AI Systems → GDPR Art. 35 DPIA */}
                <div className="rounded-xl border border-border/70 bg-muted/20 p-4 flex flex-col justify-between gap-3">
                    <div className="space-y-2">
                        <div className="flex items-center justify-between">
                            <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                                <Bot className="h-3.5 w-3.5 text-indigo-600" />
                                AI Systems · Art. 35 DPIA
                            </span>
                            <Badge
                                variant={aiDpia.missingCount > 0 ? "outline" : "secondary"}
                                className={
                                    aiDpia.missingCount > 0
                                        ? "text-[11px] border-amber-300 bg-amber-50 text-amber-700"
                                        : "text-[11px]"
                                }
                            >
                                {aiDpia.missingCount > 0
                                    ? `${aiDpia.missingCount} Need DPIA`
                                    : "AI DPIA Covered"}
                            </Badge>
                        </div>
                        <div className="text-2xl font-bold text-foreground">
                            {aiDpia.coveredCount} / {aiDpia.totalAiSystems}
                            <span className="text-xs font-normal text-muted-foreground ml-2">
                                AI systems with linked DPIA
                            </span>
                        </div>
                        {aiDpia.missingSystems.length > 0 ? (
                            <div className="space-y-1.5 pt-1">
                                {aiDpia.missingSystems.slice(0, 3).map((ai) => (
                                    <div
                                        key={ai.id}
                                        className="flex items-center justify-between gap-2 text-xs bg-background rounded-lg px-2.5 py-1.5 border border-border/60"
                                    >
                                        <span className="font-medium truncate">{ai.name}</span>
                                        <Button
                                            size="sm"
                                            variant="secondary"
                                            className="h-6 px-2 text-[11px] shrink-0"
                                            disabled={triggerDpiaMutation.isPending}
                                            onClick={() =>
                                                triggerDpiaMutation.mutate({ clientId, aiSystemId: ai.id })
                                            }
                                        >
                                            {triggerDpiaMutation.isPending ? (
                                                <Loader2 className="h-3 w-3 animate-spin" />
                                            ) : (
                                                <>
                                                    <FileCheck2 className="h-3 w-3 mr-1" />
                                                    Trigger DPIA
                                                </>
                                            )}
                                        </Button>
                                    </div>
                                ))}
                            </div>
                        ) : (
                            <p className="text-xs text-muted-foreground">
                                {aiDpia.totalAiSystems === 0
                                    ? "No AI systems registered yet. Register AI systems to enforce Art. 35 DPIAs."
                                    : "All registered AI systems have a linked GDPR Art. 35 DPIA."}
                            </p>
                        )}
                    </div>
                    <Button
                        size="sm"
                        variant="outline"
                        className="w-full h-8 text-xs justify-between"
                        onClick={() => setLocation(`/clients/${clientId}/ai/systems`)}
                    >
                        Open AI Systems Inventory
                        <ExternalLink className="h-3 w-3" />
                    </Button>
                </div>

                {/* 3. GDPR Art. 33 72h Breach Clock ↔ Incident Response */}
                <div className="rounded-xl border border-border/70 bg-muted/20 p-4 flex flex-col justify-between gap-3">
                    <div className="space-y-2">
                        <div className="flex items-center justify-between">
                            <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                                <Clock className="h-3.5 w-3.5 text-rose-600" />
                                Art. 33 · 72h Breach Clock
                            </span>
                            <Badge
                                variant={
                                    breachClocks.overdue72hCount > 0
                                        ? "destructive"
                                        : breachClocks.openUnreportedCount > 0
                                            ? "outline"
                                            : "secondary"
                                }
                                className="text-[11px]"
                            >
                                {breachClocks.overdue72hCount > 0
                                    ? `${breachClocks.overdue72hCount} Overdue 72h`
                                    : breachClocks.openUnreportedCount > 0
                                        ? `${breachClocks.openUnreportedCount} Active Clock`
                                        : "No Open Breaches"}
                            </Badge>
                        </div>
                        <div className="text-2xl font-bold text-foreground">
                            {breachClocks.openUnreportedCount}
                            <span className="text-xs font-normal text-muted-foreground ml-2">
                                unreported breaches awaiting DPA filing
                            </span>
                        </div>
                        {breachClocks.openBreaches.length > 0 ? (
                            <div className="space-y-1.5 pt-1">
                                {breachClocks.openBreaches.slice(0, 3).map((b) => (
                                    <div
                                        key={b.id}
                                        className="flex items-center justify-between gap-2 text-xs bg-background rounded-lg px-2.5 py-1.5 border border-border/60"
                                    >
                                        <div className="min-w-0">
                                            <div className="font-medium truncate">{b.description}</div>
                                            <div className={`text-[10px] ${b.isOverdue72h ? "text-red-600 font-semibold" : "text-amber-600"}`}>
                                                {b.isOverdue72h
                                                    ? `Overdue by ${Math.abs(b.hoursRemaining72h)}h`
                                                    : `${b.hoursRemaining72h}h remaining of 72h`}
                                            </div>
                                        </div>
                                        {b.linkedIncidentId ? (
                                            <Button
                                                size="sm"
                                                variant="outline"
                                                className="h-6 px-2 text-[11px] shrink-0"
                                                onClick={() => setLocation(`/clients/${clientId}/incidents`)}
                                            >
                                                Inc #{b.linkedIncidentId}
                                            </Button>
                                        ) : (
                                            <Button
                                                size="sm"
                                                variant="destructive"
                                                className="h-6 px-2 text-[11px] shrink-0"
                                                disabled={escalateBreachMutation.isPending}
                                                onClick={() =>
                                                    escalateBreachMutation.mutate({ clientId, breachId: b.id })
                                                }
                                            >
                                                <Siren className="h-3 w-3 mr-1" />
                                                Escalate
                                            </Button>
                                        )}
                                    </div>
                                ))}
                            </div>
                        ) : (
                            <p className="text-xs text-muted-foreground">
                                All recorded personal data breaches have been reported or no active breaches exist.
                            </p>
                        )}
                    </div>
                    <Button
                        size="sm"
                        variant="outline"
                        className="w-full h-8 text-xs justify-between"
                        onClick={() => setLocation(`/clients/${clientId}/incidents`)}
                    >
                        Open Incident Response Hub
                        <ExternalLink className="h-3 w-3" />
                    </Button>
                </div>
            </div>
        </div>
    );
}
