import { accountDateLocale } from "@/i18n/formatLocale";
import { ui } from "@/i18n/ui";

import React, { useState } from "react";
import { useLocation, useRoute } from "wouter";
import { trpc } from "@/lib/trpc";
import { Button } from "@complianceos/ui/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@complianceos/ui/ui/card";
import { Input } from "@complianceos/ui/ui/input";
import { Label } from "@complianceos/ui/ui/label";
import { Badge } from "@complianceos/ui/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@complianceos/ui/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@complianceos/ui/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@complianceos/ui/ui/select";
import { ArrowLeft, Plus, FlaskConical, FileCheck2, AlertTriangle } from "lucide-react";
import { toast } from "sonner";
import { useTranslation } from "react-i18next";
import DashboardLayout from "@/components/DashboardLayout";
import { BCModuleNav } from "@/components/business-continuity/BCModuleNav";
import { Breadcrumb } from "@/components/Breadcrumb";
import { NIS2_REPORTING_CHAIN_DRILL } from "@/lib/nis2/tabletopTemplates";
import { ExampleDataLabel } from "@/components/demo/ExampleDataLabel";
import { FICTIONAL_LABEL } from "@/lib/demoFictionalLabel";

export default function BCExercisesPage() {
    const [, setLocation] = useLocation();
    const [, params] = useRoute("/clients/:clientId/business-continuity/exercises");
    const clientId = params?.clientId ? parseInt(params.clientId) : 0;
    const { t } = useTranslation("compliance");
    const [dialogOpen, setDialogOpen] = useState(false);

    const publishExerciseEvidence = trpc.businessContinuity.ecosystem.publishBcpEvidence.useMutation({
        onSuccess: (res: any) => {
            toast.success(`Published ${res.evidenceCode} to Audit Evidence Repository`);
        },
        onError: (err: any) => toast.error(err?.message || "Failed to publish exercise evidence"),
    });

    const logExerciseGap = trpc.businessContinuity.ecosystem.recordExerciseFailureActions.useMutation({
        onSuccess: (res: any) => {
            const items: string[] = [];
            if (res.findingId) items.push(`Finding #${res.findingId}`);
            if (res.riskId) items.push(`Risk #${res.riskId}`);
            if (res.taskId) items.push(`Task #${res.taskId}`);
            toast.success(`Logged Exercise Gap → ${items.join(" · ")}`);
        },
        onError: (err: any) => toast.error(err?.message || "Failed to log exercise gap"),
    });
    const [formData, setFormData] = useState({
        planId: "",
        title: "",
        type: "Tabletop",
        date: new Date().toISOString().split('T')[0],
        status: "Scheduled",
        notes: "",
        participants: "",
        lessonsLearned: "",
        exerciseTemplate: "",
        followUp: "",
    });

    const { data: exercises, refetch } = trpc.businessContinuity.exercises.listAll.useQuery({ clientId }, { enabled: !!clientId });
    const { data: plans } = trpc.businessContinuity.plans.list.useQuery({ clientId }, { enabled: !!clientId });

    const createExercise = trpc.businessContinuity.exercises.create.useMutation({
        onSuccess: () => {
            toast.success(t("nis2Ops.saved"));
            setDialogOpen(false);
            refetch();
        }
    });
    const saveTabletop = trpc.nis2Operations.exercises.save.useMutation({
        onSuccess: () => {
            toast.success(t("nis2Ops.saved"));
            setDialogOpen(false);
            refetch();
        },
        onError: (err) => {
            const forbidden = (err as { data?: { code?: string } }).data?.code === "FORBIDDEN";
            if (forbidden && formData.planId) {
                createExercise.mutate({
                    clientId,
                    planId: parseInt(formData.planId),
                    title: formData.title,
                    type: formData.type,
                    date: formData.date,
                    status: formData.status,
                    notes: formData.notes,
                });
                return;
            }
            toast.error(t("nis2Ops.premiumRequired"));
        },
    });

    const handleSave = () => {
        if (!formData.title) return toast.error(t("nis2Ops.titleRequired"));
        const participants = formData.participants.split(",").map((part) => part.trim()).filter(Boolean);
        const followUpTitles = formData.followUp.split(",").map((part) => part.trim()).filter(Boolean);
        saveTabletop.mutate({
            clientId,
            planId: formData.planId ? parseInt(formData.planId) : null,
            title: formData.title,
            type: formData.type,
            startDate: formData.date,
            status: formData.status,
            notes: formData.notes || null,
            participants,
            lessonsLearned: formData.lessonsLearned || null,
            exerciseTemplate: formData.exerciseTemplate || null,
            followUpTitles,
            injects: formData.exerciseTemplate === NIS2_REPORTING_CHAIN_DRILL.id ? NIS2_REPORTING_CHAIN_DRILL.injects : null,
        });
    };

    return (
        <DashboardLayout fullWidth={true}>
            <div className="space-y-6 w-full">
                <BCModuleNav clientId={clientId} active="exercises" />
                {/* Header */}
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div>
                        <Breadcrumb
                            items={[
                                { label: ui("navigation:clients"), href: "/clients" },
                                { label: ui("navigation:businessContinuity"), href: `/clients/${clientId}/business-continuity` },
                                { label: ui("bcpExercisesTesting") },
                            ]}
                        />
                        <h1 className="text-2xl font-bold tracking-tight text-slate-900 mt-1">{ui("bcpExercisesTesting")}</h1>
                        <p className="text-sm text-muted-foreground mt-0.5">{ui("scheduleAndReviewExercisesDrillsTabletopsSimulationsTo")}</p>
                    </div>
                    <Button size="sm" className="bg-[#1C4D8D] hover:bg-[#163e72] text-white h-9" onClick={() => setDialogOpen(true)}>
                        <Plus className="w-4 h-4 mr-2" /> {ui("scheduleExercise")}
                    </Button>
                </div>

                <Card>
                    <CardHeader>
                        <CardTitle>{ui("exerciseLog")}</CardTitle>
                        <CardDescription>{ui("historyOfAllBcpExercisesAcrossDifferentPlans")}</CardDescription>
                    </CardHeader>
                    <CardContent>
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>{ui("training:boardRegister.resolutionTitle")}</TableHead>
                                    <TableHead>{ui("targetPlan")}</TableHead>
                                    <TableHead>{ui("common:common.type")}</TableHead>
                                    <TableHead>{ui("common:common.date")}</TableHead>
                                    <TableHead>{ui("common:common.status")}</TableHead>
                                    <TableHead>{t("nis2Ops.participants")}</TableHead>
                                    <TableHead>{t("nis2Ops.lessons")}</TableHead>
                                    <TableHead className="text-right">Assurance Actions</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {exercises?.map((ex: any) => (
                                    <TableRow key={ex.id}>
                                        <TableCell className="font-medium flex items-center gap-2">
                                            <FlaskConical className="w-4 h-4 text-orange-500" />
                                            {ex.title}
                                            {(ex.title === "Example tabletop" || String(ex.notes || "").includes(FICTIONAL_LABEL)) && <ExampleDataLabel />}
                                        </TableCell>
                                        <TableCell>{ex.planTitle || t("nis2Ops.noPlan")}</TableCell>
                                        <TableCell><Badge variant="outline">{ex.type}</Badge></TableCell>
                                        <TableCell>{new Date(ex.startDate).toLocaleDateString(accountDateLocale())}</TableCell>
                                        <TableCell>
                                            <Badge variant={ex.status === 'Completed' ? 'default' : 'secondary'} className="capitalize">{ex.status}</Badge>
                                        </TableCell>
                                        <TableCell>{Array.isArray(ex.participants) ? ex.participants.join(", ") : ""}</TableCell>
                                        <TableCell>{ex.lessonsLearned}</TableCell>
                                        <TableCell className="text-right">
                                            <div className="flex items-center justify-end gap-1.5">
                                                <Button
                                                    type="button"
                                                    size="sm"
                                                    variant="outline"
                                                    disabled={publishExerciseEvidence.isPending}
                                                    onClick={() => publishExerciseEvidence.mutate({ clientId, artifactKind: "exercise", artifactId: ex.id })}
                                                    className="h-7 text-[11px] gap-1 bg-emerald-50 border-emerald-200 text-emerald-800 hover:bg-emerald-100"
                                                >
                                                    <FileCheck2 className="h-3 w-3" />
                                                    Publish Evidence
                                                </Button>
                                                <Button
                                                    type="button"
                                                    size="sm"
                                                    variant="outline"
                                                    disabled={logExerciseGap.isPending}
                                                    onClick={() => logExerciseGap.mutate({ clientId, exerciseId: ex.id })}
                                                    className="h-7 text-[11px] gap-1 bg-amber-50 border-amber-200 text-amber-900 hover:bg-amber-100"
                                                >
                                                    <AlertTriangle className="h-3 w-3" />
                                                    Log Gap
                                                </Button>
                                            </div>
                                        </TableCell>
                                    </TableRow>
                                ))}
                                {(!exercises || exercises.length === 0) && (
                                    <TableRow>
                                        <TableCell colSpan={8} className="text-center text-muted-foreground py-8">
                                            {ui("noExercisesLogged")}
                                        </TableCell>
                                    </TableRow>
                                )}
                            </TableBody>
                        </Table>
                    </CardContent>
                </Card>

                <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
                    <DialogContent>
                        <DialogHeader>
                            <DialogTitle>{ui("scheduleNewExercise")}</DialogTitle>
                        </DialogHeader>
                        <div className="space-y-4 py-4">
                            <div className="space-y-2">
                                <Label>{t("nis2Ops.planOptional")}</Label>
                                <select
                                    className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm"
                                    value={formData.planId}
                                    onChange={e => setFormData({ ...formData, planId: e.target.value })}
                                >
                                    <option value="">{t("nis2Ops.noPlan")}</option>
                                    {plans?.map((p: any) => (
                                        <option key={p.id} value={p.id}>{p.title} (v{p.version})</option>
                                    ))}
                                </select>
                            </div>
                            <div className="space-y-2">
                                <Label>{ui("exerciseTitle")}</Label>
                                <Input value={formData.title} onChange={e => setFormData({ ...formData, title: e.target.value })} placeholder={ui("eGQ4RansomwareSimulation")} />
                            </div>
                            <div className="space-y-2">
                                <Label>{ui("common:common.type")}</Label>
                                <Select value={formData.type} onValueChange={v => setFormData({ ...formData, type: v })}>
                                    <SelectTrigger><SelectValue /></SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="Walkthrough">{ui("walkthrough")}</SelectItem>
                                        <SelectItem value="Tabletop">{ui("tabletop")}</SelectItem>
                                        <SelectItem value="Drill">{ui("drill")}</SelectItem>
                                        <SelectItem value="Full Scale">{ui("fullScale")}</SelectItem>
                                    </SelectContent>
                                </Select>
                            </div>
                            <div className="grid grid-cols-2 gap-4">
                                <div className="space-y-2">
                                    <Label>{ui("common:common.date")}</Label>
                                    <Input type="date" value={formData.date} onChange={e => setFormData({ ...formData, date: e.target.value })} />
                                </div>
                                <div className="space-y-2">
                                    <Label>{ui("common:common.status")}</Label>
                                    <Select value={formData.status} onValueChange={v => setFormData({ ...formData, status: v })}>
                                        <SelectTrigger><SelectValue /></SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="Scheduled">{ui("scheduled")}</SelectItem>
                                            <SelectItem value="In Progress">{ui("common:common.inProgress")}</SelectItem>
                                            <SelectItem value="Completed">{ui("common:common.completed")}</SelectItem>
                                            <SelectItem value="Review Pending">{ui("reviewPending")}</SelectItem>
                                        </SelectContent>
                                    </Select>
                                </div>
                            </div>
                            <div className="space-y-2">
                                <Label>{t("nis2Ops.template")}</Label>
                                <Select value={formData.exerciseTemplate || "none"} onValueChange={v => setFormData({ ...formData, exerciseTemplate: v === "none" ? "" : v })}>
                                    <SelectTrigger><SelectValue /></SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="none">{t("nis2Ops.noPlan")}</SelectItem>
                                        <SelectItem value={NIS2_REPORTING_CHAIN_DRILL.id}>{NIS2_REPORTING_CHAIN_DRILL.title}</SelectItem>
                                    </SelectContent>
                                </Select>
                                {formData.exerciseTemplate === NIS2_REPORTING_CHAIN_DRILL.id && (
                                    <ul className="text-sm text-muted-foreground" data-testid="tabletop-injects">
                                        {NIS2_REPORTING_CHAIN_DRILL.injects.map((inject) => (
                                            <li key={inject.id}>{inject.id}: {inject.title}</li>
                                        ))}
                                    </ul>
                                )}
                                <Badge variant="outline">{NIS2_REPORTING_CHAIN_DRILL.reviewLabel}</Badge>
                            </div>
                            <div className="space-y-2">
                                <Label>{t("nis2Ops.participants")}</Label>
                                <Input value={formData.participants} onChange={e => setFormData({ ...formData, participants: e.target.value })} />
                            </div>
                            <div className="space-y-2">
                                <Label>{t("nis2Ops.lessons")}</Label>
                                <Input value={formData.lessonsLearned} onChange={e => setFormData({ ...formData, lessonsLearned: e.target.value })} />
                            </div>
                            <div className="space-y-2">
                                <Label>{t("nis2Ops.followUp")}</Label>
                                <Input value={formData.followUp} onChange={e => setFormData({ ...formData, followUp: e.target.value })} />
                            </div>
                            <div className="space-y-2">
                                <Label>{ui("common:common.notes")}</Label>
                                <Input value={formData.notes} onChange={e => setFormData({ ...formData, notes: e.target.value })} placeholder={ui("objectives2")} />
                            </div>
                        </div>
                        <DialogFooter>
                            <Button variant="outline" onClick={() => setDialogOpen(false)}>{ui("common:common.cancel")}</Button>
                            <Button onClick={handleSave}>{ui("schedule")}</Button>
                        </DialogFooter>
                    </DialogContent>
                </Dialog>
            </div>
        </DashboardLayout>
    );
}
