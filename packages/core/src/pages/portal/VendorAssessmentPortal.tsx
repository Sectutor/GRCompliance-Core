import { accountDateLocale } from "@/i18n/formatLocale";
import { ui } from "@/i18n/ui";

import React, { useState, useEffect } from "react";
import { trpc } from "@/lib/trpc";
import { useParams } from "wouter";
import { Button } from "@complianceos/ui/ui/button";
import { Input } from "@complianceos/ui/ui/input";
import { Textarea } from "@complianceos/ui/ui/textarea";
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
    CardFooter,
} from "@complianceos/ui/ui/card";
import { toast } from "sonner";
import { CheckCircle, AlertCircle, PackageCheck, Upload, Link as LinkIcon, Trash2 } from "lucide-react";
import { Badge } from "@complianceos/ui/ui/badge";

export default function VendorAssessmentPortal() {
    // Extract token from URL (e.g., /portal/assessment/:token)
    // or query param ?token=... depending on routing setup.
    // Let's assume path param for now, or fallback to query param.
    const { token } = useParams<{ token: string }>();

    const [responses, setResponses] = useState<Record<string, any>>({});
    const [isSubmitted, setIsSubmitted] = useState(false);
    const [validationErrors, setValidationErrors] = useState<Record<string, string>>({});

    const { data, isLoading, error } = trpc.vendors.getPublicAssessment.useQuery(
        { token: token! },
        { enabled: !!token, retry: false }
    );

    const submitMutation = trpc.vendors.submitAssessment.useMutation({
        onSuccess: (_res, variables) => {
            if (variables.status === "submitted") {
                setIsSubmitted(true);
                toast.success(ui("assessmentSubmittedSuccessfully"));
            } else {
                toast.success("Draft saved! You can return to this link anytime to finish.");
            }
        },
        onError: (err) => {
            toast.error(ui("submissionFailed", { message: err.message }));
        },
    });

    useEffect(() => {
        if (data?.request?.responses) {
            // Pre-fill existing responses if any (for draft saving)
            setResponses(data.request.responses as Record<string, any>);
        }
    }, [data]);

    const handleInputChange = (questionId: string, value: any) => {
        setResponses((prev) => ({
            ...prev,
            [questionId]: {
                ...(prev[questionId] || {}),
                value,
            },
        }));
        setValidationErrors((prev) => {
            if (!prev[questionId]) return prev;
            const next = { ...prev };
            delete next[questionId];
            return next;
        });
    };

    const handleCommentChange = (questionId: string, comment: string) => {
        setResponses((prev) => ({
            ...prev,
            [questionId]: {
                ...(prev[questionId] || {}),
                comment,
            },
        }));
        if (comment.trim().length >= 10) {
            setValidationErrors((prev) => {
                if (!prev[questionId]) return prev;
                const next = { ...prev };
                delete next[questionId];
                return next;
            });
        }
    };

    const handleEvidenceRefChange = (questionId: string, evidenceRef: string) => {
        setResponses((prev) => ({
            ...prev,
            [questionId]: {
                ...(prev[questionId] || {}),
                evidenceRef,
            },
        }));
    };

    const handleSbomFileUpload = async (file: File | null) => {
        if (!file) return;
        try {
            const text = await file.text();
            const parsed = JSON.parse(text);
            const isCycloneDx = parsed?.bomFormat === "CycloneDX" || Array.isArray(parsed?.components);
            const isSpdx = Boolean(parsed?.spdxVersion) || Array.isArray(parsed?.packages);
            if (!isCycloneDx && !isSpdx) {
                toast.error("Unsupported JSON format. Upload a CycloneDX or SPDX SBOM JSON file.");
                return;
            }
            const format = isCycloneDx ? `CycloneDX ${parsed.specVersion || "1.5"}` : `SPDX ${parsed.spdxVersion || "2.3"}`;
            const rawList = isCycloneDx ? (parsed.components || []) : (parsed.packages || []);
            const sampleComponents = rawList.slice(0, 12).map((c: any) => ({
                name: String(c.name || "unknown"),
                version: String(c.version || c.versionInfo || "unknown"),
                purl: c.purl || undefined,
            }));
            setResponses((prev) => ({
                ...prev,
                __vendorSbom: {
                    fileName: file.name,
                    format,
                    componentCount: rawList.length,
                    uploadedAt: new Date().toISOString(),
                    sampleComponents,
                },
            }));
            toast.success(`Attached ${format} SBOM (${rawList.length} components)`);
        } catch {
            toast.error("Could not parse SBOM JSON file. Please verify the file is valid JSON.");
        }
    };

    const vendorSbom = responses.__vendorSbom as
        | { fileName: string; format: string; componentCount: number; uploadedAt: string }
        | undefined;
    const answeredCount = Object.keys(responses).filter(
        (k) => !k.startsWith("__") && String(responses[k]?.value || "").trim().length > 0
    ).length;

    const handleSubmit = (status: "in_progress" | "submitted") => {
        if (status === "submitted") {
            const sectionsList = (data?.template?.content as any)?.sections || [];
            const errors: Record<string, string> = {};
            for (const section of sectionsList) {
                for (const q of section.questions || []) {
                    const ans = responses[q.id];
                    const val = String(ans?.value || "").trim();
                    const comment = String(ans?.comment || "").trim();
                    const isYesNo = q.type === "yes_no" || q.type === "boolean";

                    if (q.required && !val) {
                        errors[q.id] = "Please select or enter an answer for this required question.";
                    } else if (isYesNo && val && comment.length < 10) {
                        errors[q.id] =
                            val === "Yes"
                                ? "Please describe how this control is implemented (at least 10 characters)."
                                : val === "No"
                                    ? "Please explain the gap, compensating controls, or remediation timeline (at least 10 characters)."
                                    : "Please justify why this control is Not Applicable (at least 10 characters).";
                    }
                }
            }

            if (Object.keys(errors).length > 0) {
                setValidationErrors(errors);
                const firstKey = Object.keys(errors)[0];
                toast.error(
                    `${Object.keys(errors).length} question(s) require an answer or supporting explanation before submission.`
                );
                const el = document.getElementById(`question-${firstKey}`);
                if (el) el.scrollIntoView({ behavior: "smooth", block: "center" });
                return;
            }
            setValidationErrors({});
        }

        submitMutation.mutate({
            token: token!,
            responses: responses,
            status: status,
        });
    };

    if (!token) return <div className="min-h-screen flex items-center justify-center">{ui("settings:chrome.invalidLink")}</div>;
    if (isLoading) return <div className="min-h-screen flex items-center justify-center">{ui("loadingAssessment")}</div>;
    if (error) return <div className="min-h-screen flex items-center justify-center text-red-500">{ui("accessDeniedOrExpired")}</div>;
    if (isSubmitted || data?.request?.status === "submitted" || data?.request?.status === "completed") {
        return (
            <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
                <Card className="max-w-md w-full text-center py-12">
                    <CardContent>
                        <CheckCircle className="h-16 w-16 text-green-500 mx-auto mb-4" />
                        <h2 className="text-2xl font-bold mb-2">{ui("assessmentSubmitted")}</h2>
                        <p className="text-muted-foreground">
                            {ui("thankYouForCompletingTheAssessmentTheCompliance")}
                        </p>
                    </CardContent>
                </Card>
            </div>
        );
    }

    const sections = (data?.template?.content as any)?.sections || [];

    return (
        <div className="min-h-screen bg-slate-50 py-12 px-4 sm:px-6 lg:px-8">
            <div className="max-w-3xl mx-auto space-y-8">
                <div className="text-center">
                    <h1 className="text-3xl font-bold text-slate-900">{data?.template?.name}</h1>
                    <p className="text-lg text-slate-600 mt-2">
                        {ui("requestedBy2")} {data?.vendorName ? ui("complianceTeam") : ui("policy:chrome.clientFallback")} for {data?.vendorName}
                    </p>
                    {data?.request?.dueDate && (
                        <p className="text-sm text-red-500 mt-1">{ui("dueDate2")} {new Date(data.request.dueDate!).toLocaleDateString(accountDateLocale())}</p>
                    )}
                </div>

                {sections.map((section: any, idx: number) => (
                    <Card key={idx}>
                        <CardHeader>
                            <CardTitle>{section.title}</CardTitle>
                            {section.description && <CardDescription>{section.description}</CardDescription>}
                        </CardHeader>
                        <CardContent className="space-y-6">
                            {section.questions.map((q: any) => {
                                const ans = responses[q.id] || {};
                                const val = String(ans.value || "");
                                const comment = String(ans.comment || "");
                                const evidenceRef = String(ans.evidenceRef || "");
                                const errMsg = validationErrors[q.id];
                                const isYesNo = q.type === "yes_no" || q.type === "boolean";
                                const promptLabel =
                                    val === "Yes"
                                        ? "Implementation Details (Required) — Describe how this control is enforced, tools used, and review frequency"
                                        : val === "No"
                                            ? "Gap & Compensating Controls (Required) — Explain why not in place, compensating controls, or target remediation date"
                                            : "Not Applicable Justification (Required) — Explain why this control does not apply to your service";
                                const promptPlaceholder =
                                    val === "Yes"
                                        ? "e.g., Enforced via Okta SSO + quarterly IAM access reviews documented in SOC 2 Type II report Section 4..."
                                        : val === "No"
                                            ? "e.g., Planned for Q3 2026; currently mitigated by network segmentation and weekly manual log reviews..."
                                            : "e.g., We do not store or process customer cardholder or physical facility data...";

                                return (
                                <div
                                    key={q.id}
                                    id={`question-${q.id}`}
                                    className={`space-y-2.5 rounded-xl p-3.5 border transition-colors ${
                                        errMsg
                                            ? "border-rose-300 bg-rose-50/40"
                                            : "border-slate-200/80 bg-slate-50/30"
                                    }`}
                                >
                                    <div className="flex items-start justify-between gap-2">
                                        <label className="text-sm font-medium leading-snug text-slate-900">
                                            {q.text} {q.required && <span className="text-red-500">*</span>}
                                        </label>
                                        {isYesNo && (
                                            <Badge variant="outline" className="text-[10px] shrink-0 bg-white text-slate-600 border-slate-200">
                                                Explanation Required
                                            </Badge>
                                        )}
                                    </div>

                                    {q.type === "text" && (
                                        <Input
                                            value={val}
                                            onChange={(e) => handleInputChange(q.id, e.target.value)}
                                            placeholder={ui("yourAnswer2")}
                                            className="bg-white"
                                        />
                                    )}
                                    {(q.type === "textarea" || q.type === "long_text") && (
                                        <Textarea
                                            value={val}
                                            onChange={(e) => handleInputChange(q.id, e.target.value)}
                                            placeholder={ui("yourAnswer2")}
                                            rows={3}
                                            className="bg-white"
                                        />
                                    )}
                                    {isYesNo && (
                                        <div className="space-y-3">
                                            <div className="flex gap-2">
                                                {["Yes", "No", "N/A"].map((opt) => (
                                                    <Button
                                                        key={opt}
                                                        type="button"
                                                        size="sm"
                                                        variant={val === opt ? "default" : "outline"}
                                                        onClick={() => handleInputChange(q.id, opt)}
                                                    >
                                                        {opt}
                                                    </Button>
                                                ))}
                                            </div>
                                            {val && (
                                                <div className="space-y-2.5 pt-2 border-t border-slate-200/70">
                                                    <div className="space-y-1">
                                                        <label className="text-xs font-medium text-slate-700 block">
                                                            {promptLabel} <span className="text-red-500">*</span>
                                                        </label>
                                                        <Textarea
                                                            value={comment}
                                                            onChange={(e) => handleCommentChange(q.id, e.target.value)}
                                                            placeholder={promptPlaceholder}
                                                            rows={2}
                                                            className="bg-white text-sm"
                                                        />
                                                    </div>
                                                    <div className="space-y-1">
                                                        <label className="text-xs font-medium text-slate-600 flex items-center gap-1">
                                                            <LinkIcon className="h-3 w-3" />
                                                            Supporting Evidence Reference or URL (Optional)
                                                        </label>
                                                        <Input
                                                            value={evidenceRef}
                                                            onChange={(e) => handleEvidenceRefChange(q.id, e.target.value)}
                                                            placeholder="e.g., https://trust.vendor.com/soc2 or Policy DOC-SEC-01 v2.3"
                                                            className="bg-white text-xs h-8"
                                                        />
                                                    </div>
                                                </div>
                                            )}
                                        </div>
                                    )}
                                    {q.type !== "text" && q.type !== "textarea" && q.type !== "long_text" && !isYesNo && (
                                        <Input
                                            value={val}
                                            onChange={(e) => handleInputChange(q.id, e.target.value)}
                                            placeholder={ui("yourAnswer2")}
                                            className="bg-white"
                                        />
                                    )}
                                    {errMsg && (
                                        <p className="text-xs font-medium text-rose-600 flex items-center gap-1.5">
                                            <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                                            {errMsg}
                                        </p>
                                    )}
                                </div>
                                );
                            })}
                        </CardContent>
                    </Card>
                ))}

                {/* Vendor SBOM & Security Attestation Self-Service Intake */}
                <Card className="border-indigo-200/80">
                    <CardHeader>
                        <div className="flex items-center justify-between gap-2">
                            <CardTitle className="flex items-center gap-2 text-base">
                                <PackageCheck className="h-5 w-5 text-indigo-600" />
                                Software Bill of Materials (SBOM) & Security Attestations
                            </CardTitle>
                            <Badge variant="outline" className="text-[11px] bg-indigo-50 text-indigo-700 border-indigo-200">
                                CycloneDX / SPDX
                            </Badge>
                        </div>
                        <CardDescription>
                            Optionally attach your latest CycloneDX or SPDX SBOM JSON and a link to your public Trust Center, SOC 2, or ISO 27001 certificate to accelerate security review.
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-4">
                        <div className="space-y-2">
                            <label className="text-sm font-medium flex items-center gap-1.5">
                                <Upload className="h-3.5 w-3.5 text-muted-foreground" />
                                Upload CycloneDX or SPDX SBOM (.json)
                            </label>
                            {vendorSbom ? (
                                <div className="flex items-center justify-between rounded-lg border border-emerald-200 bg-emerald-50/60 px-3 py-2.5 text-sm">
                                    <div>
                                        <div className="font-medium text-emerald-900">{vendorSbom.fileName}</div>
                                        <div className="text-xs text-emerald-700">
                                            {vendorSbom.format} · {vendorSbom.componentCount} components parsed
                                        </div>
                                    </div>
                                    <Button
                                        type="button"
                                        size="sm"
                                        variant="ghost"
                                        className="text-rose-600 hover:text-rose-700"
                                        onClick={() =>
                                            setResponses((prev) => {
                                                const next = { ...prev };
                                                delete next.__vendorSbom;
                                                return next;
                                            })
                                        }
                                    >
                                        <Trash2 className="h-4 w-4" />
                                    </Button>
                                </div>
                            ) : (
                                <Input
                                    type="file"
                                    accept=".json,application/json"
                                    onChange={(e) => handleSbomFileUpload(e.target.files?.[0] || null)}
                                />
                            )}
                        </div>
                        <div className="space-y-2">
                            <label className="text-sm font-medium flex items-center gap-1.5">
                                <LinkIcon className="h-3.5 w-3.5 text-muted-foreground" />
                                Trust Center / SOC 2 / ISO 27001 Attestation URL (Optional)
                            </label>
                            <Input
                                type="url"
                                value={responses.__vendorAttestationUrl?.value || ""}
                                onChange={(e) => handleInputChange("__vendorAttestationUrl", e.target.value)}
                                placeholder="https://trust.yourcompany.com"
                            />
                        </div>
                    </CardContent>
                </Card>

                <div className="flex justify-end gap-4 sticky bottom-4">
                    {/* Floating Action Bar equivalent */}
                    <Card className="w-full shadow-lg border-t-2 border-primary/20">
                        <CardContent className="flex justify-between items-center p-4">
                            <span className="text-sm text-muted-foreground">
                                {answeredCount} {ui("questionsAnswered2")}
                                {vendorSbom ? ` · SBOM attached (${vendorSbom.componentCount} pkgs)` : ""}
                            </span>
                            <div className="space-x-4">
                                <Button variant="outline" onClick={() => handleSubmit("in_progress")} disabled={submitMutation.isPending}>
                                    {ui("saveDraft")}
                                </Button>
                                <Button onClick={() => handleSubmit("submitted")} disabled={submitMutation.isPending}>
                                    {submitMutation.isPending ? ui("submitting") : ui("submitAssessment")}
                                </Button>
                            </div>
                        </CardContent>
                    </Card>
                </div>
            </div>
        </div>
    );
}
