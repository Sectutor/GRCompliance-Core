import React, { useEffect, useMemo, useRef, useState } from "react";
import { Link, useParams } from "wouter";
import { trpc } from "@/lib/trpc";
import DashboardLayout from "@/components/DashboardLayout";
import QuestionnaireComposer, {
  type ComposerQuestion,
  type ExchangePackItem,
  type QuestionBankItem,
} from "@/components/QuestionnaireComposer";
import MitigationThreadPanel from "@/components/MitigationThreadPanel";
import VendorFollowUpEmailDialog, {
  type AdjudicationMode,
} from "@/components/VendorFollowUpEmailDialog";
import TeamsSlackWebhookDialog from "@/components/TeamsSlackWebhookDialog";
import InherentRiskTriageCard, {
  type EvidenceProofState,
  type TriageResult,
} from "@/components/InherentRiskTriageCard";
import { downloadVendorAuditPacket } from "@/lib/trustCenterPublisher/auditPacketExport";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@complianceos/ui/ui/card";
import { Button } from "@complianceos/ui/ui/button";
import { Input } from "@complianceos/ui/ui/input";
import { Label } from "@complianceos/ui/ui/label";
import { Badge } from "@complianceos/ui/ui/badge";
import { Textarea } from "@complianceos/ui/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@complianceos/ui/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@complianceos/ui/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@complianceos/ui/ui/dialog";
import {
  ShieldCheck,
  ShieldAlert,
  Send,
  Inbox,
  Copy,
  CheckCircle2,
  RefreshCw,
  Sparkles,
  Lock,
  Database,
  AlertTriangle,
  BookOpen,
  MessageSquareWarning,
  FileDown,
  FileSpreadsheet,
  Upload,
  Save,
  Mail,
  Search,
  ChevronDown,
  ChevronUp,
  XCircle,
  AlertCircle,
} from "lucide-react";
import { toast } from "sonner";

type EditableAnswer = {
  questionId: string;
  answer: "Yes" | "Partial" | "No" | "N/A";
  substantiation: string;
  evidenceSource: string;
  liveBacked: boolean;
  vaultMatched?: boolean;
};

export default function QuestionnaireExchangePage() {
  const { id } = useParams<{ id: string }>();
  const clientId = Number(id);

  const overviewQuery = trpc.questionnaireExchange.getOverview.useQuery(
    { clientId },
    { enabled: Number.isFinite(clientId) && clientId > 0 }
  );

  const msspClientsQuery = trpc.questionnaireExchange.listMsspReusableClients.useQuery(
    { clientId },
    { enabled: Number.isFinite(clientId) && clientId > 0 }
  );

  // MSSP Cross-Client Reuse inline state
  const [reuseExchangeId, setReuseExchangeId] = useState<string | null>(null);
  const [selectedTargetClients, setSelectedTargetClients] = useState<number[]>([]);

  const applyMsspMutation = trpc.questionnaireExchange.applyAssessmentToClients.useMutation({
    onSuccess: (res) => {
      toast.success(`Verified supplier assessment applied to ${res.appliedCount} other client workspace(s)!`);
      setReuseExchangeId(null);
      setSelectedTargetClients([]);
    },
    onError: (err) => toast.error(err.message),
  });

  const logGapsMutation = trpc.questionnaireExchange.logGapsToRiskRegister.useMutation({
    onSuccess: (res) => {
      if (res.loggedCount > 0) {
        toast.success(
          `Logged ${res.loggedCount} supplier gap(s) into the Risk Register${res.skippedCount ? ` (${res.skippedCount} already logged)` : ""}!`
        );
      } else {
        toast.info("All supplier gaps for this assessment are already logged in the Risk Register.");
      }
    },
    onError: (err) => toast.error(err.message),
  });

  const syncAllVendorsMutation = trpc.questionnaireExchange.syncAllToVendors.useMutation({
    onSuccess: (res) => {
      toast.success(`Synced ${res.syncedCount} supplier(s) into All Vendors & Vendor Dashboard!`);
    },
    onError: (err) => toast.error(err.message),
  });

  const fileEvidenceMutation = trpc.questionnaireExchange.fileAuditPacketToEvidence.useMutation({
    onSuccess: (res) => {
      toast.success(
        `Filed ${res.evidenceId} to Evidence Repository${res.linkedControlCode ? ` (linked to ${res.linkedControlCode})` : ""}!`
      );
      overviewQuery.refetch();
    },
    onError: (err) => toast.error(err.message),
  });

  const registerAiMutation = trpc.questionnaireExchange.registerVendorAiSystem.useMutation({
    onSuccess: (res) => {
      toast.success(
        res.alreadyExisted
          ? `"${res.name}" is already registered in AI Systems Inventory.`
          : `Registered "${res.name}" in AI Systems Inventory for EU AI Act / FRIA review!`
      );
    },
    onError: (err) => toast.error(err.message),
  });

  const sealAuditBundleMutation = trpc.auditorPortal.sealAuditBundle.useMutation({
    onSuccess: (res) => {
      toast.success(
        `Audit Bundle ${res.bundleId} sealed with Ed25519 (SHA-256: ${res.sha256Manifest.slice(0, 12)}…) — ready for External Auditor sign-off!`
      );
    },
    onError: (err) => toast.error(err.message),
  });

  const handleRiskTierChange = (tier: "tier1_critical" | "tier2_medium" | "tier3_low") => {
    setSupplierRiskTier(tier);
    if (tier === "tier1_critical") {
      setReviewCycleDays(180);
      const deepPack =
        packs.find((p) => p.id === "vsaq_infra_official") ||
        packs.find((p) => p.id === "vsaq_webapp_official");
      if (deepPack && (!deepPack.paidOnly || data?.paidBuyer)) {
        handleSelectPack(deepPack.id);
        toast.info(`Tier 1 (Critical): selected ${deepPack.label} (${deepPack.questionCount} Qs) & Semi-Annual (180d) review.`);
      }
    } else if (tier === "tier2_medium") {
      setReviewCycleDays(365);
      const stdPack = packs.find((p) => p.id === "vsaq_webapp_official") || packs.find((p) => p.id === "mvsp_official");
      if (stdPack) {
        handleSelectPack(stdPack.id);
        toast.info(`Tier 2 (Medium): selected ${stdPack.label} (${stdPack.questionCount} Qs) & Annual (365d) review.`);
      }
    } else {
      setReviewCycleDays(730);
      const basePack = packs.find((p) => p.id === "mvsp_official");
      if (basePack) {
        handleSelectPack(basePack.id);
        toast.info(`Tier 3 (Low): selected MVSP v3.0 Official Baseline (${basePack.questionCount} Qs) & 2-Year (730d) review.`);
      }
    }
  };

  const [activeTab, setActiveTab] = useState<"overview" | "send" | "supplier">("overview");

  // Buyer Send form state
  const [selectedVendorId, setSelectedVendorId] = useState<string>("");
  const [supplierName, setSupplierName] = useState("");
  const [supplierEmail, setSupplierEmail] = useState("");
  const [supplierRiskTier, setSupplierRiskTier] = useState<"tier1_critical" | "tier2_medium" | "tier3_low">("tier2_medium");
  const [triageResult, setTriageResult] = useState<TriageResult | null>(null);
  const [evidenceProof, setEvidenceProof] = useState<EvidenceProofState>({
    iso27001Verified: false,
    soc2Verified: false,
    penTestVerified: false,
    deltaApplied: false,
  });
  const [approvalNotes, setApprovalNotes] = useState("");
  const [packId, setPackId] = useState("mvsp_official");
  const [reviewCycleDays, setReviewCycleDays] = useState(365);
  const [lastSentCode, setLastSentCode] = useState<string | null>(null);

  // Interactive Question Composer state (loaded from DB pack, customizable or user-imported)
  const [draftQuestions, setDraftQuestions] = useState<ComposerQuestion[]>([]);
  const [isComposerModified, setIsComposerModified] = useState(false);
  const [importedMeta, setImportedMeta] = useState<{
    filename: string;
    detectedSource: string;
    detectedSheet: string;
    sanitizedCount: number;
  } | null>(null);

  // Buyer Matrix search/filter/pagination & Master-Detail selection
  const [matrixSearch, setMatrixSearch] = useState("");
  const [matrixDirectionFilter, setMatrixDirectionFilter] = useState<"all" | "outbound" | "inbound">("all");
  const [matrixStatusFilter, setMatrixStatusFilter] = useState<"all" | "needs_attention" | "accepted" | "awaiting">("all");
  const [matrixPage, setMatrixPage] = useState(1);
  const [matrixListCollapsed, setMatrixListCollapsed] = useState(false);
  const MATRIX_PAGE_SIZE = 10;

  // Focused Management Panel triage & delivery state
  const [detailAnswerFilter, setDetailAnswerFilter] = useState<"all" | "Yes" | "Partial" | "No" | "N/A">("all");
  const [detailDomainFilter, setDetailDomainFilter] = useState<string>("all");
  const [detailSearch, setDetailSearch] = useState("");
  const [detailShowAll, setDetailShowAll] = useState(false);

  // Deliver Completed Questionnaire to Client dialog state
  const [deliverDialogExchange, setDeliverDialogExchange] = useState<any | null>(null);
  const [deliverTo, setDeliverTo] = useState("");
  const [deliverCc, setDeliverCc] = useState("");
  const [deliverSubject, setDeliverSubject] = useState("");
  const [deliverCover, setDeliverCover] = useState("");
  const [lastClientDelivery, setLastClientDelivery] = useState<{
    to: string;
    subject: string;
    body: string;
    filename: string;
    sent: boolean;
  } | null>(null);

  // Buyer Point-by-Point Adjudication & Follow-up Email Composer Dialog state
  const [focusedExchangeId, setFocusedExchangeId] = useState<string | null>(null);
  const [followupExchangeId, setFollowupExchangeId] = useState<string | null>(null);
  const [adjudicationMode, setAdjudicationMode] = useState<AdjudicationMode>("request_followup");
  const [showChannelAlertsDialog, setShowChannelAlertsDialog] = useState(false);
  const [lastFollowupEmailDraft, setLastFollowupEmailDraft] = useState<{
    to: string;
    subject: string;
    body: string;
    sent: boolean;
  } | null>(null);

  // Supplier Quarantine & Verify state
  const [incomingCode, setIncomingCode] = useState("");
  const [verifiedPreview, setVerifiedPreview] = useState<any | null>(null);
  const [verifyError, setVerifyError] = useState<string | null>(null);

  // External (Non-GRCompliance) Customer Spreadsheet Import state
  const [extCustomerName, setExtCustomerName] = useState("");
  const [extCustomerEmail, setExtCustomerEmail] = useState("");
  const [extDragging, setExtDragging] = useState(false);
  const [extUploadError, setExtUploadError] = useState<string | null>(null);
  const extFileInputRef = useRef<HTMLInputElement | null>(null);

  // Supplier Answer Editor state
  const [activeInboundId, setActiveInboundId] = useState<string | null>(null);
  const [editedAnswers, setEditedAnswers] = useState<Record<string, EditableAnswer[]>>({});
  const [dirtyInboundIds, setDirtyInboundIds] = useState<Record<string, boolean>>({});
  const [savedToVaultIds, setSavedToVaultIds] = useState<Record<string, boolean>>({});
  const [deltaBanner, setDeltaBanner] = useState<Record<string, string>>({});
  const [inboundSearch, setInboundSearch] = useState<Record<string, string>>({});
  const [inboundShowAll, setInboundShowAll] = useState<Record<string, boolean>>({});

  const sendMutation = trpc.questionnaireExchange.sendToSupplier.useMutation({
    onSuccess: (res) => {
      toast.success("Signed Questionnaire created & sent!");
      setLastSentCode(res.requestJws);
      setSelectedVendorId("");
      setSupplierName("");
      setSupplierEmail("");
      overviewQuery.refetch();
    },
    onError: (err) => toast.error(err.message),
  });

  const verifyMutation = trpc.questionnaireExchange.verifyIncomingCode.useMutation({
    onSuccess: (res) => {
      setVerifyError(null);
      setVerifiedPreview(res);
      toast.success(`Verified GRCompliance sender: ${res.certifiedSender.organizationName}`);
    },
    onError: (err) => {
      setVerifiedPreview(null);
      setVerifyError(err.message);
      toast.error("Ingestion blocked by security check");
    },
  });

  const importMutation = trpc.questionnaireExchange.importVerifiedExchange.useMutation({
    onSuccess: (res) => {
      toast.success(
        `Imported & auto-filled ${res.autoFilledCount} answers (${res.vaultMatches} from Verified Answer Vault) — opened in Vendor Matrix & Reviews!`
      );
      setIncomingCode("");
      setVerifiedPreview(null);
      setActiveInboundId(res.exchangeId);
      setEditedAnswers((prev) => ({ ...prev, [res.exchangeId]: res.answers }));
      setMatrixDirectionFilter("all");
      setFocusedExchangeId(res.exchangeId);
      setMatrixListCollapsed(true);
      setDetailAnswerFilter("all");
      setDetailDomainFilter("all");
      setDetailSearch("");
      setActiveTab("overview");
      overviewQuery.refetch();
    },
    onError: (err) => toast.error(err.message),
  });

  const importSpreadsheetMutation = trpc.questionnaireExchange.importCustomerSpreadsheet.useMutation({
    onSuccess: (res) => {
      toast.success(
        `Auto-filled ${res.autoFilledCount} answers (${res.vaultMatches} from Answer Vault) — opened in Vendor Matrix & Reviews!`
      );
      setExtCustomerName("");
      setExtCustomerEmail("");
      setExtUploadError(null);
      setActiveInboundId(res.exchangeId);
      if (res.answers) {
        setEditedAnswers((prev) => ({ ...prev, [res.exchangeId]: res.answers }));
      }
      setMatrixDirectionFilter("all");
      setFocusedExchangeId(res.exchangeId);
      setMatrixListCollapsed(true);
      setDetailAnswerFilter("all");
      setDetailDomainFilter("all");
      setDetailSearch("");
      setActiveTab("overview");
      overviewQuery.refetch();
    },
    onError: (err) => {
      setExtUploadError(err.message);
      toast.error(err.message);
    },
  });

  const saveInboundMutation = trpc.questionnaireExchange.saveInboundAnswers.useMutation({
    onSuccess: (res, vars) => {
      setSavedToVaultIds((prev) => ({ ...prev, [vars.exchangeId]: true }));
      setDirtyInboundIds((prev) => ({ ...prev, [vars.exchangeId]: false }));
      toast.success(
        `Saved ${res.savedCount} answers & updated ${res.vaultSavedCount} domain(s) in your Verified Answer Vault!`
      );
      overviewQuery.refetch();
    },
    onError: (err) => toast.error(err.message),
  });

  const triggerXlsxDownload = (fileBase64: string, filename: string) => {
    const binary = atob(fileBase64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    const blob = new Blob([bytes], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const exportSpreadsheetMutation = trpc.questionnaireExchange.exportCompletedSpreadsheet.useMutation({
    onSuccess: (res) => {
      try {
        triggerXlsxDownload(res.fileBase64, res.filename);
        toast.success(`Exported ${res.filename} (${res.answeredCount} answers ready to send back)!`);
        overviewQuery.refetch();
      } catch {
        toast.error("Failed to download exported Excel workbook.");
      }
    },
    onError: (err) => toast.error(err.message),
  });

  const deliverToCustomerMutation = trpc.questionnaireExchange.deliverInboundToCustomer.useMutation({
    onSuccess: (res) => {
      if (res.emailSent) {
        toast.success(`Completed workbook (${res.filename}) emailed directly to ${res.recipientEmail}!`);
      } else {
        try {
          triggerXlsxDownload(res.fileBase64, res.filename);
        } catch {
          // Ignore download error
        }
        toast.info(
          `SMTP not configured locally — downloaded ${res.filename}. Use "Open in Email App" to send to ${res.recipientEmail}.`
        );
      }
      setLastClientDelivery({
        to: res.recipientEmail,
        subject: res.subject,
        body: res.coverMessage,
        filename: res.filename,
        sent: Boolean(res.emailSent),
      });
      setDeliverDialogExchange(null);
      overviewQuery.refetch();
    },
    onError: (err) => toast.error(err.message),
  });

  const openDeliverDialog = (ex: any) => {
    const currentAnswers: EditableAnswer[] = editedAnswers[ex.exchangeId] ?? ex.answers ?? [];
    const total = (ex.questions || []).length;
    const yesCnt = currentAnswers.filter((a) => a.answer === "Yes").length;
    const partialCnt = currentAnswers.filter((a) => a.answer === "Partial").length;
    const noCnt = currentAnswers.filter((a) => a.answer === "No").length;
    const liveCnt = currentAnswers.filter((a) => a.liveBacked).length;
    const approvalLine = ex.approvalDecision
      ? `Internal Management Review: ${ex.approvalDecision}${ex.approvedBy ? ` by ${ex.approvedBy}` : ""}`
      : "Internal Review: Completed by Security & Compliance Team";

    setDeliverDialogExchange(ex);
    setDeliverTo(ex.counterpartyEmail || "");
    setDeliverCc("");
    setDeliverSubject(`Completed Security Questionnaire — ${ex.counterpartyName} (${ex.packId || "Security Assessment"})`);
    setDeliverCover(
      [
        `Hello ${ex.counterpartyName} Security & Compliance Team,`,
        "",
        `Please find attached our completed security questionnaire (${total} questions answered, substantiated from our live GRCompliance ISMS).`,
        "",
        `Summary:`,
        `- Total Questions Answered: ${total}`,
        `- Yes: ${yesCnt} | Partial: ${partialCnt} | No: ${noCnt}`,
        `- Live ISMS-Backed Answers: ${liveCnt}/${total}`,
        `- ${approvalLine}`,
        "",
        `The attached Excel workbook contains both our detailed point-by-point responses ("Completed Answers") and our cryptographic publisher verification summary ("Verification Summary").`,
        "",
        `Please reply if you need any supporting ISO/SOC2 evidence or follow-up clarification.`,
        "",
        `Best regards,`,
        `Security & Compliance Team`,
      ].join("\n")
    );
  };

  const handleExternalSpreadsheetFile = (file: File) => {
    setExtUploadError(null);
    if (!/\.(xlsx|xls|csv|txt|json)$/i.test(file.name)) {
      const msg = "Unsupported file type. Please upload .xlsx, .xls, .csv, .txt, or .json.";
      setExtUploadError(msg);
      toast.error(msg);
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      const msg = "File exceeds the 10 MB security limit.";
      setExtUploadError(msg);
      toast.error(msg);
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || "");
      const base64 = dataUrl.includes(",") ? dataUrl.split(",")[1] : dataUrl;
      importSpreadsheetMutation.mutate({
        clientId,
        customerName: extCustomerName.trim(),
        customerEmail: extCustomerEmail.trim(),
        filename: file.name,
        fileBase64: base64,
      });
    };
    reader.onerror = () => {
      setExtUploadError("Could not read file from disk.");
      toast.error("Could not read file from disk.");
    };
    reader.readAsDataURL(file);
  };

  const submitMutation = trpc.questionnaireExchange.submitSupplierAnswers.useMutation({
    onSuccess: (res) => {
      toast.success(`Signed Live-Backed answers submitted & ${res.vaultSavedCount} answers saved to Vault!`);
      overviewQuery.refetch();
    },
    onError: (err) => toast.error(err.message),
  });

  const reviewMutation = trpc.questionnaireExchange.reviewSubmission.useMutation({
    onSuccess: (res: any) => {
      if (res.status === "followup_requested") {
        if (res.emailSent) {
          toast.success(`Risk finding opened & emailed to ${res.recipientEmail}`);
        } else if (res.recipientEmail) {
          toast.info(`Risk finding saved. SMTP not configured — use "Open in Email App" to email ${res.recipientEmail}.`);
        } else {
          toast.success("Risk finding opened.");
        }
        if (res.recipientEmail && res.emailSubject) {
          setLastFollowupEmailDraft({
            to: res.recipientEmail,
            subject: res.emailSubject,
            body: res.emailBodyText || "",
            sent: Boolean(res.emailSent),
          });
        }
      } else if (res.filedEvidenceId) {
        toast.success(`Assessment ${res.approvalDecision || res.status} & filed to Evidence Repository (${res.filedEvidenceId})!`);
      } else {
        toast.success(`Assessment updated: ${res.status}`);
      }
      setFollowupExchangeId(null);
      overviewQuery.refetch();
    },
    onError: (err) => toast.error(err.message),
  });

  const deltaMutation = trpc.questionnaireExchange.refreshDeltaForReReview.useMutation({
    onSuccess: (res, vars) => {
      setEditedAnswers((prev) => ({ ...prev, [vars.exchangeId]: res.answers }));
      setDeltaBanner((prev) => ({
        ...prev,
        [vars.exchangeId]: `Delta computed: ${res.delta.unchangedCount} answers unchanged · ${res.delta.changedIds.length} updated from live controls.`,
      }));
      toast.success("Delta diff refreshed from your live GRCompliance database!");
      overviewQuery.refetch();
    },
    onError: (err) => toast.error(err.message),
  });

  const data = overviewQuery.data;
  const atFreeCap = data && !data.paidBuyer && data.activeOutboundCount >= data.freeSupplierCap;
  const registeredVendors = (data?.vendors || []) as Array<{
    id: number;
    name: string;
    website: string | null;
    criticality: string | null;
    category: string | null;
    primaryEmail: string;
    contacts: Array<{ id: number; name: string; email: string; role: string }>;
  }>;
  const selectedRegisteredVendor = useMemo(
    () => registeredVendors.find((v) => String(v.id) === selectedVendorId) || null,
    [registeredVendors, selectedVendorId]
  );

  const handleSelectRegisteredVendor = (val: string) => {
    setSelectedVendorId(val);
    if (!val || val === "__new__") {
      if (val === "__new__") {
        setSupplierName("");
        setSupplierEmail("");
      }
      return;
    }
    const vendor = registeredVendors.find((v) => String(v.id) === val);
    if (!vendor) return;
    setSupplierName(vendor.name);
    if (vendor.primaryEmail) {
      setSupplierEmail(vendor.primaryEmail);
    } else if (vendor.website) {
      const host = vendor.website.replace(/^https?:\/\//i, "").replace(/^www\./i, "").split("/")[0];
      setSupplierEmail(host ? `security@${host}` : "");
    } else {
      setSupplierEmail("");
    }
    const crit = String(vendor.criticality || "").toLowerCase();
    if (crit === "critical" || crit === "high") {
      handleRiskTierChange("tier1_critical");
    } else if (crit === "medium") {
      handleRiskTierChange("tier2_medium");
    } else if (crit === "low") {
      handleRiskTierChange("tier3_low");
    }
  };

  const packs = (data?.packs || []) as ExchangePackItem[];
  const questionBank = (data?.questionBank || []) as QuestionBankItem[];
  const selectedPack = useMemo(() => packs.find((p) => p.id === packId) ?? packs[0], [packs, packId]);

  // Sync draftQuestions whenever packs load initially or user switches packs
  useEffect(() => {
    if (!selectedPack) return;
    if (importedMeta) return;
    if (!isComposerModified || draftQuestions.length === 0) {
      setDraftQuestions(selectedPack.questions);
    }
  }, [selectedPack?.id, packs.length]);

  // Interop #5: Zero-friction pre-fill handoff from Public Vendor Scanner (/vendor-check)
  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const qVendor = params.get("prefillVendor");
      const qDomain = params.get("prefillDomain");
      const storedRaw = localStorage.getItem("grc_prefill_exchange_vendor");
      const stored = storedRaw ? JSON.parse(storedRaw) : null;
      const vName = qVendor || stored?.vendorName || "";
      const vDomain = qDomain || stored?.domain || "";
      if (vName || vDomain) {
        setActiveTab("send");
        setSelectedVendorId("__new__");
        if (vName) setSupplierName(vName);
        if (vDomain) setSupplierEmail(`security@${vDomain}`);
        localStorage.removeItem("grc_prefill_exchange_vendor");
        toast.success(`Pre-filled ${vName || vDomain} from Vendor Exposure Scanner — ready to sign & send!`);
      }
    } catch {
      // Ignore storage errors
    }
  }, []);

  const handleSelectPack = (nextPackId: string) => {
    setPackId(nextPackId);
    setIsComposerModified(false);
    setImportedMeta(null);
    const nextPack = packs.find((p) => p.id === nextPackId);
    if (nextPack) {
      setDraftQuestions(nextPack.questions);
    }
  };

  const handleResetToPack = () => {
    setIsComposerModified(false);
    setEvidenceProof((prev) => ({ ...prev, deltaApplied: false }));
    if (selectedPack) {
      setDraftQuestions(selectedPack.questions);
    }
  };

  const handleApplyTriage = (res: TriageResult) => {
    setTriageResult(res);
    setReviewCycleDays(res.recommendedCadenceDays);
    if (res.tier === "tier4_minimal") {
      toast.info(
        "Tier 4 (Minimal Risk): No questionnaire is required — a standard contractual confidentiality clause is sufficient."
      );
      return;
    }
    handleRiskTierChange(res.tier);
  };

  const handleApplyEvidenceDelta = () => {
    if (draftQuestions.length <= 12) return;
    const deltaRegex =
      /privacy|gdpr|data|residen|incident|breach|mfa|access|encrypt|subprocessor|exit|audit|ai|retention|transfer|backup/i;
    const matched = draftQuestions.filter((q) =>
      deltaRegex.test(`${q.domain || ""} ${q.question || ""} ${q.framework || ""}`)
    );
    const trimmed = matched.length >= 10 ? matched : draftQuestions.slice(0, Math.max(10, Math.min(20, draftQuestions.length)));
    setDraftQuestions(trimmed);
    setIsComposerModified(true);
    setEvidenceProof((prev) => ({ ...prev, deltaApplied: true }));
    toast.success(
      `Evidence-First Waiver applied: trimmed from ${draftQuestions.length} to ${trimmed.length} targeted delta questions (Privacy, Residency, Incident & Access).`
    );
  };

  const copyText = (val: string, label: string) => {
    navigator.clipboard.writeText(val);
    toast.success(`${label} copied to clipboard`);
  };

  return (
    <DashboardLayout>
      <div className="p-6 max-w-7xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b pb-5">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <Badge className="bg-emerald-600 text-white hover:bg-emerald-700 gap-1">
                <ShieldCheck className="h-3.5 w-3.5" /> Zero-Trust Ed25519 Signed
              </Badge>
              <Badge variant="outline" className="text-xs font-mono">
                Key: {data?.instanceKid || "loading…"}
              </Badge>
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Questionnaire Exchange
            </h1>
            <p className="text-sm text-slate-600 mt-1">
              Send verified, Ed25519-signed NIS2 &amp; DORA-aligned security questionnaires to suppliers, or auto-answer
              incoming customer questionnaires in 3 minutes from your live GRCompliance database &amp; Verified Answer
              Vault.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Button
              variant="outline"
              size="sm"
              className="gap-1.5 border-indigo-200 text-indigo-700 hover:bg-indigo-50"
              onClick={() => setShowChannelAlertsDialog(true)}
            >
              <Sparkles className="h-4 w-4" /> Teams / Slack Alerts
            </Button>
            <Button
              size="sm"
              className="bg-indigo-600 hover:bg-indigo-700 gap-1.5"
              onClick={() => setActiveTab("send")}
            >
              <Send className="h-4 w-4" /> New Questionnaire
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="gap-1.5 border-emerald-300 text-emerald-800 hover:bg-emerald-50"
              disabled={sealAuditBundleMutation.isPending}
              onClick={() => sealAuditBundleMutation.mutate({ clientId })}
            >
              <Lock className="h-4 w-4 text-emerald-600" />
              {sealAuditBundleMutation.isPending ? "Sealing…" : "Seal Audit Bundle"}
            </Button>
            <Link href={`/clients/${clientId}/questionnaire-exchange/guide`}>
              <Button variant="outline" size="sm" className="gap-1.5">
                <BookOpen className="h-4 w-4 text-indigo-600" /> Page Guide
              </Button>
            </Link>
          </div>
        </div>

        {/* Compact Security & KPI Strip */}
        <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-xs text-emerald-950">
          <div className="flex items-center gap-2">
            <Lock className="h-4 w-4 text-emerald-700 shrink-0" />
            <span>
              <strong>Zero-Trust Policy:</strong> Unverified senders &amp; HTML/URL injections are blocked fail-closed
              before entering your workspace.
            </span>
          </div>
          <div className="flex items-center gap-3 text-[11px] font-medium">
            <span>
              Sent: <strong>{data?.activeOutboundCount ?? 0}</strong>
              {!data?.paidBuyer && `/${data?.freeSupplierCap ?? 3}`}
            </span>
            <span>·</span>
            <span>
              Incoming: <strong>{data?.inbound.length ?? 0}</strong>
            </span>
            <span>·</span>
            <span>
              Answer Vault: <strong>{data?.vaultCount ?? 0}</strong>
            </span>
          </div>
        </div>

        <Tabs
          value={activeTab}
          onValueChange={(v) => setActiveTab(v as "overview" | "send" | "supplier")}
          className="space-y-4"
        >
          <TabsList className="grid w-full max-w-3xl grid-cols-3 h-auto p-1.5 rounded-xl bg-slate-200/80 border border-slate-300 gap-1.5">
            <TabsTrigger
              value="overview"
              className="gap-2 py-2.5 px-3 rounded-lg text-xs sm:text-sm font-semibold text-slate-700 hover:bg-white/70 data-[state=active]:bg-[#001A33] data-[state=active]:text-white data-[state=active]:shadow-md transition-all"
            >
              <ShieldCheck className="h-4 w-4 text-emerald-500" /> Vendor Matrix &amp; Reviews (
              {(data?.outbound.length ?? 0) + (data?.inbound.length ?? 0)})
            </TabsTrigger>
            <TabsTrigger
              value="send"
              className="gap-2 py-2.5 px-3 rounded-lg text-xs sm:text-sm font-semibold text-slate-700 hover:bg-white/70 data-[state=active]:bg-[#001A33] data-[state=active]:text-white data-[state=active]:shadow-md transition-all"
            >
              <Send className="h-4 w-4 text-blue-400" /> Send Questionnaire
            </TabsTrigger>
            <TabsTrigger
              value="supplier"
              className="gap-2 py-2.5 px-3 rounded-lg text-xs sm:text-sm font-semibold text-slate-700 hover:bg-white/70 data-[state=active]:bg-[#001A33] data-[state=active]:text-white data-[state=active]:shadow-md transition-all"
            >
              <Inbox className="h-4 w-4 text-violet-400" /> Incoming (Supplier) ({data?.inbound.length ?? 0})
            </TabsTrigger>
          </TabsList>

          {/* ================= TAB 2: SEND NEW QUESTIONNAIRE ================= */}
          <TabsContent value="send" className="space-y-5">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Send Verified &amp; Signed Security Questionnaire</CardTitle>
                <CardDescription>
                  Signs a tamper-proof Ed25519 questionnaire package mapped to NIS2/DORA statutory articles using your
                  registered publisher key and sets an ongoing review cycle.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {atFreeCap && (
                  <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950 flex items-center justify-between gap-3">
                    <div>
                      <strong>Free Forever Buyer Cap Reached (3/3 Suppliers).</strong> Receiving &amp; answering
                      customer questionnaires stays unlimited and free forever. Upgrade to{" "}
                      <strong>Enterprise (MSSP)</strong> for unlimited suppliers, DORA/Custom packs, and automated
                      annual delta re-reviews.
                    </div>
                  </div>
                )}

                {/* Step 1: Supplier, Risk Tier & Review Cycle */}
                <div
                  id="exchange-step1-supplier"
                  className="rounded-xl border-2 border-blue-200 bg-white shadow-sm overflow-hidden scroll-mt-6"
                >
                  <div className="bg-gradient-to-r from-blue-600 to-indigo-600 px-4 py-2.5 text-white flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <span className="w-6 h-6 rounded-full bg-white text-blue-700 font-extrabold text-xs flex items-center justify-center shadow-sm shrink-0">
                        1
                      </span>
                      <span className="text-sm font-bold tracking-tight">
                        Step 1 &middot; Supplier, Risk Tier &amp; Review Cadence
                      </span>
                    </div>
                    {supplierName.trim() && supplierEmail.trim() ? (
                      <Badge className="bg-emerald-400/20 text-emerald-100 border border-emerald-300/50 text-[11px] font-semibold">
                        &check; Supplier Ready
                      </Badge>
                    ) : (
                      <Badge className="bg-amber-400/25 text-amber-100 border border-amber-300/60 text-[11px] font-semibold">
                        Required &middot; Enter Name &amp; Email
                      </Badge>
                    )}
                  </div>
                  <div className="p-4 space-y-4 bg-blue-50/20">
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
                    <div className="space-y-1">
                      <Label className="text-xs block">Supplier Company Name</Label>
                      {registeredVendors.length > 0 ? (
                        <div className="space-y-1.5">
                          <Select
                            value={selectedVendorId || undefined}
                            onValueChange={(val) => handleSelectRegisteredVendor(val)}
                          >
                            <SelectTrigger className="w-full h-10 bg-white">
                              <SelectValue
                                placeholder={`Select from Vendor Register (${registeredVendors.length})…`}
                              />
                            </SelectTrigger>
                            <SelectContent>
                              {registeredVendors.map((v) => (
                                <SelectItem key={v.id} value={String(v.id)}>
                                  {v.name}
                                  {v.criticality ? ` · ${v.criticality}` : ""}
                                </SelectItem>
                              ))}
                              <SelectItem value="__new__">+ New Supplier (Type Manually)</SelectItem>
                            </SelectContent>
                          </Select>
                          {(selectedVendorId === "__new__" || !selectedVendorId) && (
                            <Input
                              id="exchange-supplier-name-input"
                              placeholder="Or type a new supplier name…"
                              value={supplierName}
                              onChange={(e) => {
                                setSupplierName(e.target.value);
                                if (selectedVendorId !== "__new__") setSelectedVendorId("__new__");
                              }}
                            />
                          )}
                        </div>
                      ) : (
                        <Input
                          id="exchange-supplier-name-input"
                          placeholder="e.g. Nordic Cloud Logistics BV"
                          value={supplierName}
                          onChange={(e) => setSupplierName(e.target.value)}
                        />
                      )}
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs block">Supplier Security Email</Label>
                      <Input
                        id="exchange-supplier-email-input"
                        type="email"
                        placeholder="security@supplier.eu"
                        value={supplierEmail}
                        onChange={(e) => setSupplierEmail(e.target.value)}
                      />
                      {selectedRegisteredVendor && selectedRegisteredVendor.contacts.length > 0 && (
                        <div className="flex flex-wrap gap-1 mt-1">
                          {selectedRegisteredVendor.contacts.map((c) => (
                            <button
                              key={c.id}
                              type="button"
                              onClick={() => setSupplierEmail(c.email)}
                              className={`text-[10px] px-1.5 py-0.5 rounded border transition ${
                                supplierEmail === c.email
                                  ? "bg-indigo-600 text-white border-indigo-600"
                                  : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-indigo-50"
                              }`}
                            >
                              {c.name ? `${c.name} (${c.email})` : c.email}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs block">Supplier Risk Tier (Auto-Recommends Pack)</Label>
                      <Select
                        value={supplierRiskTier}
                        onValueChange={(val) => handleRiskTierChange(val as any)}
                      >
                        <SelectTrigger className="w-full h-10 bg-white">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="tier1_critical">Tier 1 · Critical (95 Qs · 180d)</SelectItem>
                          <SelectItem value="tier2_medium">Tier 2 · Medium (73 Qs · 365d)</SelectItem>
                          <SelectItem value="tier3_low">Tier 3 · Low (25 Qs · 730d)</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs block">Ongoing Review Cycle</Label>
                      <Select
                        value={String(reviewCycleDays)}
                        onValueChange={(val) => setReviewCycleDays(Number(val))}
                      >
                        <SelectTrigger className="w-full h-10 bg-white">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="730">Biennial Re-Review (730d)</SelectItem>
                          <SelectItem value="365">Annual Delta Re-Review (365d)</SelectItem>
                          <SelectItem value="180">Semi-Annual Re-Review (180d)</SelectItem>
                          <SelectItem value="90">Quarterly Re-Review (90d)</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                  </div>
                </div>

                {/* Inherent Risk Triage (5 Internal Questions) + Evidence-First Waiver */}
                <InherentRiskTriageCard
                  onApplyTriage={handleApplyTriage}
                  evidenceProof={evidenceProof}
                  onChangeEvidenceProof={setEvidenceProof}
                  onApplyEvidenceDelta={handleApplyEvidenceDelta}
                  currentQuestionCount={draftQuestions.length}
                />

                {/* Steps 2 & 3: Database Pack Library, BYO Importer & Interactive Question Composer */}
                <QuestionnaireComposer
                  clientId={clientId}
                  paidBuyer={Boolean(data?.paidBuyer)}
                  packs={packs}
                  questionBank={questionBank}
                  selectedPackId={packId}
                  onSelectPack={handleSelectPack}
                  draftQuestions={draftQuestions}
                  onChangeDraftQuestions={(qs) => {
                    setDraftQuestions(qs);
                    setIsComposerModified(true);
                  }}
                  isModified={isComposerModified}
                  onResetToPack={handleResetToPack}
                  onPacksChanged={() => overviewQuery.refetch()}
                  importedMeta={importedMeta}
                  onImportedMetaChange={setImportedMeta}
                />

                {/* Step 4: Sign & Send Action Bar */}
                <div className="rounded-xl border-2 border-[#001A33] bg-[#001A33] text-white px-5 py-4 flex flex-wrap items-center justify-between gap-4 shadow-md">
                  <div className="flex items-start gap-3">
                    <span className="w-7 h-7 rounded-full bg-[#00A36C] text-white font-extrabold text-xs flex items-center justify-center shadow-sm shrink-0 mt-0.5">
                      4
                    </span>
                    <div className="text-xs text-slate-200 space-y-1.5">
                      <div>
                        <span className="font-bold text-white uppercase tracking-wider text-[11px] mr-2 text-emerald-300">
                          Step 4 &middot; Sign &amp; Send
                        </span>
                        Ready to sign{" "}
                        <strong className="text-white">
                          {draftQuestions.length} question{draftQuestions.length === 1 ? "" : "s"}
                        </strong>{" "}
                        from{" "}
                        <strong className="text-white">
                          {importedMeta ? importedMeta.filename : selectedPack?.label || packId}
                        </strong>{" "}
                        with Ed25519 key{" "}
                        <code className="font-mono text-[11px] bg-white/10 text-emerald-200 px-1.5 py-0.5 rounded">
                          {data?.instanceKid || "…"}
                        </code>
                        .
                      </div>
                      {atFreeCap ? (
                        <div className="text-[11px] font-semibold text-amber-300">
                          Active supplier cap reached on current tier — upgrade to Enterprise for unlimited suppliers.
                        </div>
                      ) : (!supplierName.trim() || !supplierEmail.trim()) && (
                        <button
                          type="button"
                          onClick={() => {
                            document
                              .getElementById("exchange-step1-supplier")
                              ?.scrollIntoView({ behavior: "smooth", block: "start" });
                            setTimeout(() => {
                              const targetId = !supplierName.trim()
                                ? "exchange-supplier-name-input"
                                : "exchange-supplier-email-input";
                              document.getElementById(targetId)?.focus();
                            }, 250);
                          }}
                          className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-950 bg-amber-300 hover:bg-amber-200 rounded-md px-2.5 py-1 transition shadow-sm"
                        >
                          Missing {!supplierName.trim() && !supplierEmail.trim()
                            ? "Supplier Name & Email"
                            : !supplierName.trim()
                              ? "Supplier Name"
                              : "Supplier Email"} — fill in Step 1 &uarr;
                        </button>
                      )}
                    </div>
                  </div>
                  <Button
                    className="bg-[#00A36C] hover:bg-[#008F5D] text-white font-bold shadow-md disabled:opacity-45"
                    disabled={
                      atFreeCap ||
                      !supplierName ||
                      !supplierEmail ||
                      draftQuestions.length === 0 ||
                      sendMutation.isPending
                    }
                    onClick={() =>
                      sendMutation.mutate({
                        clientId,
                        supplierName,
                        supplierEmail,
                        packId: importedMeta ? "imported_custom" : packId,
                        packLabel: importedMeta
                          ? importedMeta.filename.replace(/\.[^.]+$/, "")
                          : selectedPack?.label,
                        customQuestions: draftQuestions,
                        reviewCycleDays,
                        sendEmailInvite: true,
                        triage: triageResult
                          ? {
                              score: triageResult.score,
                              tier: triageResult.tier,
                              summary: triageResult.summary,
                              aiProcessing: triageResult.aiProcessing,
                              regulatoryScope: triageResult.regulatoryScope,
                            }
                          : undefined,
                        evidenceProof:
                          evidenceProof.iso27001Verified ||
                          evidenceProof.soc2Verified ||
                          evidenceProof.penTestVerified
                            ? evidenceProof
                            : undefined,
                      })
                    }
                  >
                    <Send className="h-4 w-4 mr-2" />
                    {sendMutation.isPending
                      ? "Signing & Sending…"
                      : `Sign & Send Verified Questionnaire (${draftQuestions.length} Qs)`}
                  </Button>
                </div>

                {lastSentCode && (
                  <div className="rounded-lg border border-indigo-200 bg-indigo-50/70 p-3 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-indigo-950">
                        Signed Exchange Code Generated (Ready to share or test in the Supplier tab)
                      </span>
                      <Button size="sm" variant="outline" onClick={() => copyText(lastSentCode, "Exchange Code")}>
                        <Copy className="h-3.5 w-3.5 mr-1.5" /> Copy Code
                      </Button>
                    </div>
                    <div className="font-mono text-[11px] bg-white border rounded p-2 truncate text-slate-700">
                      {lastSentCode}
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* ================= TAB 1: VENDOR MATRIX & REVIEWS (UNIFIED OUTBOUND + INBOUND/IMPORTED) ================= */}
          <TabsContent value="overview" className="space-y-5">
            {(() => {
              const allOutbound = data?.outbound || [];
              const allInbound = data?.inbound || [];
              const allExchanges = [...allOutbound, ...allInbound].sort(
                (a: any, b: any) =>
                  new Date(b.updatedAt || b.createdAt || 0).getTime() -
                  new Date(a.updatedAt || a.createdAt || 0).getTime()
              );

              if (allExchanges.length === 0) {
                return (
                  <Card>
                    <CardContent className="py-10 text-center text-sm text-slate-500 space-y-3">
                      <p>No supplier or imported customer questionnaires yet.</p>
                      <div className="flex flex-wrap items-center justify-center gap-2">
                        <Button size="sm" className="bg-indigo-600 hover:bg-indigo-700" onClick={() => setActiveTab("send")}>
                          <Send className="h-3.5 w-3.5 mr-1.5" /> Send Supplier Questionnaire
                        </Button>
                        <Button size="sm" className="bg-violet-600 hover:bg-violet-700" onClick={() => setActiveTab("supplier")}>
                          <Upload className="h-3.5 w-3.5 mr-1.5" /> Import Customer Excel / CSV
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                );
              }

              const q = matrixSearch.trim().toLowerCase();
              const filteredExchanges = allExchanges.filter((ex: any) => {
                if (matrixDirectionFilter === "outbound" && ex.direction !== "outbound") return false;
                if (matrixDirectionFilter === "inbound" && ex.direction !== "inbound") return false;
                if (q) {
                  const hay = `${ex.counterpartyName || ""} ${ex.counterpartyEmail || ""} ${ex.counterpartyDomain || ""} ${ex.packId || ""}`.toLowerCase();
                  if (!hay.includes(q)) return false;
                }
                if (matrixStatusFilter === "accepted") return ex.status === "accepted";
                if (matrixStatusFilter === "awaiting") return !ex.answers || ex.answers.length === 0;
                if (matrixStatusFilter === "needs_attention") {
                  const flw = Array.isArray(ex.followups) ? ex.followups : [];
                  const hasOpen = flw.some((f: any) => !(f.resolved || f.status === "verified_closed" || f.status === "risk_accepted"));
                  return (
                    hasOpen ||
                    ex.status === "followup_requested" ||
                    ex.status === "submitted" ||
                    ex.status === "imported" ||
                    ex.status === "rereview_due"
                  );
                }
                return true;
              });
              const totalPages = Math.max(1, Math.ceil(filteredExchanges.length / MATRIX_PAGE_SIZE));
              const safePage = Math.min(matrixPage, totalPages);
              const pageSlice = filteredExchanges.slice((safePage - 1) * MATRIX_PAGE_SIZE, safePage * MATRIX_PAGE_SIZE);
              const selectedExchange = allExchanges.find((ex: any) => ex.exchangeId === focusedExchangeId) || null;

              return (
                <>
                  {lastClientDelivery && (
                    <div
                      className={`rounded-xl border-2 p-3.5 text-xs flex flex-wrap items-center justify-between gap-3 shadow-sm ${
                        lastClientDelivery.sent
                          ? "border-emerald-300 bg-emerald-50 text-emerald-950"
                          : "border-indigo-300 bg-indigo-50 text-indigo-950"
                      }`}
                    >
                      <div>
                        {lastClientDelivery.sent ? (
                          <span>
                            <strong>Delivered!</strong> Emailed <code>{lastClientDelivery.filename}</code> directly to{" "}
                            <strong>{lastClientDelivery.to}</strong>.
                          </span>
                        ) : (
                          <span>
                            <strong>Workbook Downloaded ({lastClientDelivery.filename})</strong> — SMTP is not configured
                            locally. Attach the downloaded Excel file and send to <strong>{lastClientDelivery.to}</strong>:
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <a
                          href={`mailto:${encodeURIComponent(lastClientDelivery.to)}?subject=${encodeURIComponent(lastClientDelivery.subject)}&body=${encodeURIComponent(lastClientDelivery.body)}`}
                        >
                          <Button size="sm" className="h-7 text-xs bg-indigo-600 hover:bg-indigo-700 text-white">
                            <Mail className="h-3.5 w-3.5 mr-1.5" /> Open in Email App
                          </Button>
                        </a>
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-7 text-xs bg-white"
                          onClick={() => copyText(lastClientDelivery.body, "Executive Cover Email")}
                        >
                          <Copy className="h-3.5 w-3.5 mr-1.5" /> Copy Cover Email
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-7 text-xs"
                          onClick={() => setLastClientDelivery(null)}
                        >
                          Dismiss
                        </Button>
                      </div>
                    </div>
                  )}

                  <Card className="border-slate-200 shadow-sm overflow-hidden">
                    <CardHeader
                      className={`${
                        matrixListCollapsed
                          ? "py-3 bg-slate-50/90"
                          : "pb-3 space-y-3"
                      }`}
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2.5">
                          <button
                            type="button"
                            onClick={() => setMatrixListCollapsed((v) => !v)}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-[#001A33] hover:bg-[#002B52] text-white px-2.5 py-1.5 text-xs font-semibold shadow-sm transition shrink-0"
                            title={matrixListCollapsed ? "Expand questionnaire list" : "Collapse questionnaire list"}
                          >
                            {matrixListCollapsed ? (
                              <>
                                <ChevronDown className="h-4 w-4 text-emerald-300" />
                                Show List ({allExchanges.length})
                              </>
                            ) : (
                              <>
                                <ChevronUp className="h-4 w-4 text-emerald-300" />
                                Collapse List
                              </>
                            )}
                          </button>
                          <div>
                            <CardTitle className="text-base flex flex-wrap items-center gap-2">
                              <span>
                                Vendor &amp; Questionnaire Matrix ({filteredExchanges.length}
                                {filteredExchanges.length !== allExchanges.length ? ` of ${allExchanges.length}` : ""})
                              </span>
                              {matrixListCollapsed && selectedExchange && (
                                <Badge className="bg-indigo-100 text-indigo-900 hover:bg-indigo-100 border border-indigo-300 text-xs font-semibold">
                                  Managing: {selectedExchange.counterpartyName}
                                </Badge>
                              )}
                            </CardTitle>
                            {!matrixListCollapsed && (
                              <CardDescription className="text-xs">
                                Manage both supplier assessments and imported customer Excel/CSV questionnaires in one place — triage gaps, record management sign-off, export workbooks, and deliver responses to clients.
                              </CardDescription>
                            )}
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <Button
                            variant="outline"
                            size="sm"
                            className="gap-1.5 border-indigo-200 text-indigo-700 hover:bg-indigo-50 bg-white"
                            onClick={() => setShowChannelAlertsDialog(true)}
                          >
                            <Sparkles className="h-4 w-4" /> Teams / Slack Alerts
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-8 text-xs bg-white"
                            disabled={syncAllVendorsMutation.isPending}
                            onClick={() => syncAllVendorsMutation.mutate({ clientId })}
                          >
                            <RefreshCw className="h-3.5 w-3.5 mr-1.5" />
                            {syncAllVendorsMutation.isPending ? "Syncing…" : "Sync to All Vendors"}
                          </Button>
                          <Link href={`/clients/${clientId}/vendors/all`}>
                            <Button size="sm" variant="secondary" className="h-8 text-xs">
                              Open All Vendors &rarr;
                            </Button>
                          </Link>
                        </div>
                      </div>

                      {!matrixListCollapsed && (
                      <>
                      {/* Direction Filter Pills + Search & Status Filter Bar */}
                      <div className="flex flex-wrap items-center gap-2">
                        <div className="inline-flex items-center rounded-lg bg-slate-100 p-1 border border-slate-200 gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              setMatrixDirectionFilter("all");
                              setMatrixPage(1);
                            }}
                            className={`px-2.5 py-1 rounded-md text-xs font-semibold transition ${
                              matrixDirectionFilter === "all"
                                ? "bg-[#001A33] text-white shadow-sm"
                                : "text-slate-700 hover:bg-white"
                            }`}
                          >
                            All ({allExchanges.length})
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setMatrixDirectionFilter("outbound");
                              setMatrixPage(1);
                            }}
                            className={`px-2.5 py-1 rounded-md text-xs font-semibold transition ${
                              matrixDirectionFilter === "outbound"
                                ? "bg-blue-600 text-white shadow-sm"
                                : "text-slate-700 hover:bg-white"
                            }`}
                          >
                            Sent to Suppliers ({allOutbound.length})
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setMatrixDirectionFilter("inbound");
                              setMatrixPage(1);
                            }}
                            className={`px-2.5 py-1 rounded-md text-xs font-semibold transition ${
                              matrixDirectionFilter === "inbound"
                                ? "bg-violet-600 text-white shadow-sm"
                                : "text-slate-700 hover:bg-white"
                            }`}
                          >
                            Imported / Customer Requests ({allInbound.length})
                          </button>
                        </div>

                        <Input
                          className="h-8 max-w-xs text-xs bg-white"
                          placeholder="Search counterparty, email, or sheet…"
                          value={matrixSearch}
                          onChange={(e) => {
                            setMatrixSearch(e.target.value);
                            setMatrixPage(1);
                          }}
                        />
                        <Select
                          value={matrixStatusFilter}
                          onValueChange={(val) => {
                            setMatrixStatusFilter(val as any);
                            setMatrixPage(1);
                          }}
                        >
                          <SelectTrigger className="h-8 w-52 text-xs bg-white">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="all">All Statuses ({allExchanges.length})</SelectItem>
                            <SelectItem value="needs_attention">Needs Review / In Progress</SelectItem>
                            <SelectItem value="accepted">Approved / Accepted</SelectItem>
                            <SelectItem value="awaiting">Awaiting Answers</SelectItem>
                          </SelectContent>
                        </Select>
                        {totalPages > 1 && (
                          <div className="ml-auto flex items-center gap-1.5 text-xs text-slate-600">
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-7 px-2 text-xs"
                              disabled={safePage <= 1}
                              onClick={() => setMatrixPage((p) => Math.max(1, p - 1))}
                            >
                              Prev
                            </Button>
                            <span>
                              Page {safePage} / {totalPages}
                            </span>
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-7 px-2 text-xs"
                              disabled={safePage >= totalPages}
                              onClick={() => setMatrixPage((p) => Math.min(totalPages, p + 1))}
                            >
                              Next
                            </Button>
                          </div>
                        )}
                      </div>
                      </>
                      )}
                    </CardHeader>
                    {!matrixListCollapsed && (
                    <CardContent className="overflow-x-auto pt-0">
                      <table className="w-full text-xs border-collapse">
                        <thead>
                          <tr className="border-b bg-slate-50 text-left text-[11px] text-slate-600">
                            <th className="py-2 px-3 font-semibold">Counterparty &amp; Type</th>
                            <th className="py-2 px-3 font-semibold">Source / Mode</th>
                            <th className="py-2 px-3 font-semibold">Compliance Score</th>
                            <th className="py-2 px-3 font-semibold">Risk Band</th>
                            <th className="py-2 px-3 font-semibold">Open Findings</th>
                            <th className="py-2 px-3 font-semibold">Next Review</th>
                            <th className="py-2 px-3 font-semibold">Status</th>
                            <th className="py-2 px-3 font-semibold text-right">Manage</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y">
                          {pageSlice.map((ex: any) => {
                            const isInbound = ex.direction === "inbound";
                            const isExternalSheet = ex.submissionMode === "external_spreadsheet";
                            const answers = editedAnswers[ex.exchangeId] ?? (Array.isArray(ex.answers) ? ex.answers : []);
                            const yesCnt = answers.filter((a: any) => a.answer === "Yes").length;
                            const partialCnt = answers.filter((a: any) => a.answer === "Partial").length;
                            const noCnt = answers.filter((a: any) => a.answer === "No").length;
                            const scored = yesCnt + partialCnt + noCnt;
                            const gapCount = partialCnt + noCnt;
                            const scorePct =
                              scored > 0 ? Math.round(((yesCnt + partialCnt * 0.5) / scored) * 100) : null;
                            const band =
                              scorePct === null
                                ? "Pending"
                                : scorePct >= 80
                                  ? "Low Risk"
                                  : scorePct >= 50
                                    ? "Medium Risk"
                                    : "High Risk";
                            const today = new Date().toISOString().slice(0, 10);
                            const followups = Array.isArray(ex.followups) ? ex.followups : [];
                            const openFindings = followups.filter(
                              (f: any) =>
                                !(f.resolved || f.status === "verified_closed" || f.status === "risk_accepted")
                            );
                            const overdueCount = openFindings.filter(
                              (f: any) => f.dueDate && String(f.dueDate) < today
                            ).length;
                            const isFocused = focusedExchangeId === ex.exchangeId;

                            const toggleVendorDetail = () => {
                              const nextId = isFocused ? null : ex.exchangeId;
                              setFocusedExchangeId(nextId);
                              setMatrixListCollapsed(Boolean(nextId));
                              setDetailAnswerFilter("all");
                              setDetailDomainFilter("all");
                              setDetailSearch("");
                              setDetailShowAll(false);
                              if (nextId) {
                                setTimeout(() => {
                                  document
                                    .getElementById(`exchange-card-${nextId}`)
                                    ?.scrollIntoView({ behavior: "smooth", block: "start" });
                                }, 60);
                              }
                            };

                            return (
                              <tr
                                key={`matrix-${ex.direction}-${ex.exchangeId}`}
                                onClick={toggleVendorDetail}
                                className={`cursor-pointer transition ${
                                  isFocused ? "bg-indigo-50/90" : "hover:bg-slate-50/90"
                                }`}
                              >
                                <td className="py-2.5 px-3">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <span className="font-semibold text-indigo-700 hover:underline">
                                      {ex.counterpartyName}
                                    </span>
                                    {isInbound ? (
                                      <Badge className="bg-violet-100 text-violet-900 hover:bg-violet-100 border border-violet-200 text-[10px]">
                                        {isExternalSheet ? "Customer · Excel/CSV" : "Customer · Incoming"}
                                      </Badge>
                                    ) : (
                                      <Badge className="bg-blue-100 text-blue-900 hover:bg-blue-100 border border-blue-200 text-[10px]">
                                        Supplier · Outbound
                                      </Badge>
                                    )}
                                  </div>
                                  <div className="text-[11px] text-slate-500">
                                    {ex.counterpartyEmail || ex.counterpartyDomain || ex.packId} · {(ex.questions || []).length} Qs
                                  </div>
                                </td>
                                <td className="py-2.5 px-3">
                                  {isExternalSheet ? (
                                    <Badge className="bg-violet-600 text-white text-[10px]">
                                      <FileSpreadsheet className="h-3 w-3 mr-1" /> Excel / CSV
                                    </Badge>
                                  ) : ex.submissionMode === "grc_live_backed" ? (
                                    <Badge className="bg-emerald-600 text-white text-[10px]">Live-Backed</Badge>
                                  ) : ex.submissionMode === "manual_portal" ? (
                                    <Badge variant="outline" className="text-amber-700 border-amber-300 text-[10px]">
                                      Manual
                                    </Badge>
                                  ) : (
                                    <Badge variant="secondary" className="text-[10px]">Awaiting</Badge>
                                  )}
                                </td>
                                <td className="py-2.5 px-3 font-mono font-semibold text-slate-800">
                                  {scorePct !== null ? `${scorePct}%` : "—"}
                                </td>
                                <td className="py-2.5 px-3">
                                  <Badge
                                    className={
                                      band === "Low Risk"
                                        ? "bg-emerald-100 text-emerald-800 hover:bg-emerald-100 text-[10px]"
                                        : band === "Medium Risk"
                                          ? "bg-amber-100 text-amber-900 hover:bg-amber-100 text-[10px]"
                                          : band === "High Risk"
                                            ? "bg-red-100 text-red-800 hover:bg-red-100 text-[10px]"
                                            : "bg-slate-100 text-slate-600 hover:bg-slate-100 text-[10px]"
                                    }
                                  >
                                    {band}
                                  </Badge>
                                </td>
                                <td className="py-2.5 px-3">
                                  {openFindings.length === 0 ? (
                                    <span className="text-emerald-700 font-medium">0 open</span>
                                  ) : (
                                    <span className="font-semibold text-amber-800">
                                      {openFindings.length} open
                                      {overdueCount > 0 && (
                                        <span className="ml-1 text-red-700">({overdueCount} overdue)</span>
                                      )}
                                    </span>
                                  )}
                                </td>
                                <td className="py-2.5 px-3 text-slate-600">
                                  {ex.nextReviewAt ? new Date(ex.nextReviewAt).toLocaleDateString() : `Every ${ex.reviewCycleDays}d`}
                                </td>
                                <td className="py-2.5 px-3">
                                  <Badge variant="outline" className="uppercase text-[10px]">
                                    {String(ex.status || "sent").replace(/_/g, " ")}
                                  </Badge>
                                </td>
                                <td
                                  className="py-2.5 px-3 text-right"
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                                    <Button
                                      size="sm"
                                      variant={isFocused ? "default" : "outline"}
                                      className={`h-7 px-2.5 text-[11px] ${isFocused ? "bg-indigo-600 hover:bg-indigo-700" : ""}`}
                                      onClick={toggleVendorDetail}
                                    >
                                      {isFocused ? "Close" : "Manage"}
                                    </Button>
                                    {ex.matchedVendorId && (
                                      <Link href={`/clients/${clientId}/vendors/${ex.matchedVendorId}`}>
                                        <Button
                                          size="sm"
                                          variant="outline"
                                          className="h-7 px-2 text-[11px] border-indigo-200 text-indigo-700 hover:bg-indigo-50"
                                        >
                                          Threat Intel &rarr;
                                        </Button>
                                      </Link>
                                    )}
                                    {gapCount > 0 && (
                                      <Button
                                        size="sm"
                                        variant="outline"
                                        className="h-7 px-2 text-[11px] border-red-200 text-red-700 hover:bg-red-50"
                                        disabled={logGapsMutation.isPending}
                                        onClick={() =>
                                          logGapsMutation.mutate({
                                            clientId,
                                            exchangeId: ex.exchangeId,
                                          })
                                        }
                                      >
                                        Log Gaps
                                      </Button>
                                    )}
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </CardContent>
                    )}
                  </Card>

                  {/* Focused Master-Detail Panel: Full Management Console for both Outbound Suppliers AND Inbound/Imported Customer Questionnaires */}
                  {!selectedExchange ? (
                    <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50/70 px-4 py-5 text-center text-xs text-slate-600">
                      Select any row in the matrix above (click a row or <strong>Manage</strong>) to triage answers,
                      log gaps, record management sign-off, export completed Excel workbooks, or email results to the client.
                    </div>
                  ) : (() => {
                    const ex = selectedExchange;
                    const isInboundDetail = ex.direction === "inbound";
                    const isExternalDetail = ex.submissionMode === "external_spreadsheet";
                    const detailAnswers: EditableAnswer[] = isInboundDetail
                      ? editedAnswers[ex.exchangeId] ?? ex.answers ?? []
                      : ex.answers ?? [];
                    const detailVaultCount = detailAnswers.filter((a: any) => a?.vaultMatched).length;
                    const detailDirty = Boolean(dirtyInboundIds[ex.exchangeId]);
                    const detailAlreadyInVault =
                      ex.status !== "imported" ||
                      Boolean(savedToVaultIds[ex.exchangeId]) ||
                      ((ex.questions || []).length > 0 && detailVaultCount >= (ex.questions || []).length);
                    const showDetailSaveVault = isInboundDetail && (!detailAlreadyInVault || detailDirty);
                    const isSavingDetail =
                      saveInboundMutation.isPending &&
                      saveInboundMutation.variables?.exchangeId === ex.exchangeId;
                    const isExportingDetail =
                      exportSpreadsheetMutation.isPending &&
                      exportSpreadsheetMutation.variables?.exchangeId === ex.exchangeId;

                    return (
                      <Card
                        key={ex.exchangeId}
                        id={`exchange-card-${ex.exchangeId}`}
                        className={`shadow-md ${
                          isInboundDetail
                            ? "border-violet-500 ring-2 ring-violet-500/15"
                            : "border-indigo-500 ring-2 ring-indigo-500/15"
                        }`}
                      >
                        <CardHeader className="pb-3 bg-slate-50/80 border-b border-slate-200">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                              <CardTitle className="text-base flex flex-wrap items-center gap-2">
                                {ex.counterpartyName}
                                {isExternalDetail ? (
                                  <Badge className="bg-violet-600 text-white gap-1 text-[11px]">
                                    <FileSpreadsheet className="h-3 w-3" /> Imported Customer Excel / CSV
                                  </Badge>
                                ) : ex.submissionMode === "grc_live_backed" ? (
                                  <Badge className="bg-emerald-600 text-white gap-1 text-[11px]">
                                    <ShieldCheck className="h-3 w-3" /> GRCompliance Live-Backed
                                  </Badge>
                                ) : ex.submissionMode === "manual_portal" ? (
                                  <Badge variant="outline" className="text-amber-700 border-amber-300 text-[11px]">
                                    Self-Declared · Manual Form
                                  </Badge>
                                ) : (
                                  <Badge variant="secondary" className="text-[11px]">
                                    Awaiting Supplier
                                  </Badge>
                                )}
                              </CardTitle>
                              <CardDescription className="text-xs mt-0.5">
                                {ex.counterpartyEmail || ex.counterpartyDomain || "External Client"} · Source: {ex.packId} · Cycle: every {ex.reviewCycleDays}d
                                {ex.nextReviewAt && ` · Next review: ${new Date(ex.nextReviewAt).toLocaleDateString()}`}
                              </CardDescription>
                            </div>
                            <div className="flex flex-wrap items-center gap-2">
                              <Badge variant="outline" className="uppercase text-[10px] bg-white">
                                {ex.status.replace(/_/g, " ")}
                              </Badge>
                              {isInboundDetail && (
                                <>
                                  {showDetailSaveVault && (
                                    <Button
                                      size="sm"
                                      className="bg-amber-500 hover:bg-amber-600 text-white font-semibold shadow-sm"
                                      disabled={isSavingDetail}
                                      onClick={() =>
                                        saveInboundMutation.mutate({
                                          clientId,
                                          exchangeId: ex.exchangeId,
                                          answers: detailAnswers,
                                        })
                                      }
                                    >
                                      <Save className="h-3.5 w-3.5 mr-1.5" />
                                      {isSavingDetail
                                        ? "Saving…"
                                        : detailDirty && detailAlreadyInVault
                                          ? "Save Changes to Vault"
                                          : "Save to Vault"}
                                    </Button>
                                  )}
                                  <Button
                                    size="sm"
                                    className="bg-emerald-600 hover:bg-emerald-700 text-white font-semibold shadow-sm"
                                    disabled={isExportingDetail}
                                    onClick={() =>
                                      exportSpreadsheetMutation.mutate({
                                        clientId,
                                        exchangeId: ex.exchangeId,
                                        answers: detailAnswers,
                                      })
                                    }
                                  >
                                    <FileDown className="h-3.5 w-3.5 mr-1.5" />
                                    {isExportingDetail ? "Exporting…" : "Export Completed Excel"}
                                  </Button>
                                  <Button
                                    size="sm"
                                    className="bg-indigo-600 hover:bg-indigo-700 text-white font-semibold shadow-sm"
                                    onClick={() => openDeliverDialog(ex)}
                                  >
                                    <Mail className="h-3.5 w-3.5 mr-1.5" />
                                    Send Results to Client
                                  </Button>
                                </>
                              )}
                              <Button
                                size="sm"
                                variant="outline"
                                className="border-emerald-300 text-emerald-800 hover:bg-emerald-50 bg-white"
                                onClick={() => {
                                  downloadVendorAuditPacket(ex);
                                  toast.success("Auditor Evidence Packet downloaded (open & Print to PDF).");
                                }}
                              >
                                <FileDown className="h-3.5 w-3.5 mr-1" /> Audit Packet
                              </Button>
                              {ex.filedEvidence ? (
                                <Link href={`/clients/${clientId}/evidence`}>
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    className="border-indigo-300 bg-indigo-50 text-indigo-800 hover:bg-indigo-100 text-xs"
                                  >
                                    <CheckCircle2 className="h-3.5 w-3.5 mr-1 text-emerald-600" />
                                    Filed ({ex.filedEvidence.evidenceId})
                                  </Button>
                                </Link>
                              ) : (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="border-indigo-200 text-indigo-700 hover:bg-indigo-50 bg-white"
                                  disabled={fileEvidenceMutation.isPending}
                                  onClick={() =>
                                    fileEvidenceMutation.mutate({ clientId, exchangeId: ex.exchangeId })
                                  }
                                >
                                  <Database className="h-3.5 w-3.5 mr-1" />
                                  {fileEvidenceMutation.isPending ? "Filing…" : "File to Evidence"}
                                </Button>
                              )}
                              {!isExternalDetail && ex.requestJws && (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="bg-white"
                                  onClick={() => copyText(ex.requestJws, "Signed Exchange Code")}
                                >
                                  <Copy className="h-3.5 w-3.5 mr-1" /> Code
                                </Button>
                              )}
                              <Button
                                size="sm"
                                variant="ghost"
                                className="text-xs text-slate-600"
                                onClick={() => {
                                  setFocusedExchangeId(null);
                                  setMatrixListCollapsed(false);
                                }}
                              >
                                Close &times;
                              </Button>
                            </div>
                          </div>
                        </CardHeader>
                        <CardContent className="space-y-3">
                      {/* Persisted Triage, Independent Evidence & Formal Approval Banner */}
                      {(ex.triage?.tier ||
                        ex.evidenceProof?.iso27001Verified ||
                        ex.evidenceProof?.soc2Verified ||
                        ex.evidenceProof?.penTestVerified ||
                        ex.approvalDecision) && (
                        <div className="flex flex-wrap items-center gap-2 rounded-lg border bg-slate-50/80 px-3 py-2 text-xs">
                          {ex.approvalDecision && (
                            <Badge
                              className={
                                ex.approvalDecision === "Approved"
                                  ? "bg-emerald-600 text-white text-[10px]"
                                  : ex.approvalDecision === "Conditionally Approved"
                                    ? "bg-amber-500 text-white text-[10px]"
                                    : "bg-red-600 text-white text-[10px]"
                              }
                            >
                              Decision: {ex.approvalDecision}
                            </Badge>
                          )}
                          {ex.triage?.tier && (
                            <Badge variant="outline" className="text-[10px]">
                              Triage: {String(ex.triage.tier).replace(/_/g, " ")} ({ex.triage.score}/14)
                            </Badge>
                          )}
                          {ex.evidenceProof?.iso27001Verified && (
                            <Badge className="bg-indigo-100 text-indigo-800 hover:bg-indigo-100 text-[10px]">
                              ISO 27001 + SoA Verified
                            </Badge>
                          )}
                          {ex.evidenceProof?.soc2Verified && (
                            <Badge className="bg-indigo-100 text-indigo-800 hover:bg-indigo-100 text-[10px]">
                              SOC 2 Type II Verified
                            </Badge>
                          )}
                          {ex.evidenceProof?.penTestVerified && (
                            <Badge className="bg-indigo-100 text-indigo-800 hover:bg-indigo-100 text-[10px]">
                              Pen-Test Verified
                            </Badge>
                          )}
                          {ex.approvedBy && (
                            <span className="text-[11px] text-slate-600 ml-auto">
                              Signed off by <strong>{ex.approvedBy}</strong>
                              {ex.approvedAt && ` · ${new Date(ex.approvedAt).toLocaleDateString()}`}
                            </span>
                          )}
                          {ex.approvalNotes && (
                            <div className="w-full text-[11px] text-slate-700 pt-1 border-t border-slate-200/70">
                              <strong>Rationale:</strong> {ex.approvalNotes}
                            </div>
                          )}
                          {/* Moat 3: Assess Once, Comply Everywhere Cross-Framework Control Mesh */}
                          <div className="w-full flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-slate-200/70 text-[11px]">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-semibold text-slate-600">Control Mesh:</span>
                              <Badge variant="outline" className="text-[10px] bg-white">ISO 27001 A.5.19–22</Badge>
                              <Badge variant="outline" className="text-[10px] bg-white">NIS2 Art. 21(2)(d)</Badge>
                              <Badge variant="outline" className="text-[10px] bg-white">DORA Art. 28</Badge>
                              <Badge variant="outline" className="text-[10px] bg-white">GDPR Art. 28</Badge>
                              {Number(ex.triage?.aiProcessing || 0) >= 1 && (
                                <Badge className="bg-purple-100 text-purple-800 hover:bg-purple-100 text-[10px]">
                                  EU AI Act Art. 9
                                </Badge>
                              )}
                            </div>
                            <div className="flex items-center gap-1.5">
                              <Link href={`/clients/${clientId}/dora`}>
                                <Button size="sm" variant="ghost" className="h-6 px-2 text-[11px] text-indigo-700">
                                  DORA RoI &rarr;
                                </Button>
                              </Link>
                              {Number(ex.triage?.aiProcessing || 0) >= 1 && (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="h-6 px-2 text-[11px] border-purple-300 text-purple-800 bg-purple-50 hover:bg-purple-100"
                                  disabled={registerAiMutation.isPending}
                                  onClick={() =>
                                    registerAiMutation.mutate({
                                      clientId,
                                      vendorName: ex.counterpartyName,
                                      vendorId: ex.matchedVendorId ?? undefined,
                                      aiProcessingLevel: Number(ex.triage?.aiProcessing || 2),
                                    })
                                  }
                                >
                                  <Sparkles className="h-3 w-3 mr-1" />
                                  {registerAiMutation.isPending ? "Registering…" : "Register AI System & FRIA"}
                                </Button>
                              )}
                            </div>
                          </div>
                        </div>
                      )}

                      {detailAnswers.length > 0 && (() => {
                        const yesCnt = detailAnswers.filter((a: any) => a.answer === "Yes").length;
                        const partialCnt = detailAnswers.filter((a: any) => a.answer === "Partial").length;
                        const noCnt = detailAnswers.filter((a: any) => a.answer === "No").length;
                        const naCnt = detailAnswers.filter((a: any) => a.answer === "N/A").length;
                        const scored = yesCnt + partialCnt + noCnt;
                        const scorePct = scored > 0 ? Math.round(((yesCnt + partialCnt * 0.5) / scored) * 100) : 0;
                        const gapCount = noCnt + partialCnt;
                        const band = scorePct >= 80 ? "Low Risk" : scorePct >= 50 ? "Medium Risk" : "High Risk";

                        const qList = Array.isArray(ex.questions) ? ex.questions : [];
                        const qById = new Map<string, any>(qList.map((qItem: any) => [qItem.id, qItem]));
                        const allDomains = Array.from(
                          new Set(qList.map((qItem: any) => String(qItem.domain || "General Security")))
                        ).sort();
                        const sQuery = detailSearch.trim().toLowerCase();
                        const indexedRows = detailAnswers.map((a: any, idx: number) => ({
                          a,
                          idx,
                          qMeta: qById.get(a.questionId) || qList[idx] || null,
                        }));
                        const filteredRows = indexedRows.filter(({ a, qMeta }) => {
                          if (detailAnswerFilter !== "all" && a.answer !== detailAnswerFilter) return false;
                          const dom = String(qMeta?.domain || "General Security");
                          if (detailDomainFilter !== "all" && dom !== detailDomainFilter) return false;
                          if (sQuery) {
                            const hay = `${a.questionId || ""} ${dom} ${qMeta?.question || ""} ${a.substantiation || ""}`.toLowerCase();
                            if (!hay.includes(sQuery)) return false;
                          }
                          return true;
                        });
                        const visibleRows = detailShowAll || sQuery || detailAnswerFilter !== "all"
                          ? filteredRows
                          : filteredRows.slice(0, 30);

                        return (
                        <div className="space-y-3 border-t pt-3">
                          {/* Posture Score + Clickable Triage Filter Pills */}
                          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border-2 border-indigo-200 bg-indigo-50/70 px-3.5 py-2.5 text-xs">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-bold text-slate-900">
                                {isInboundDetail ? "Readiness Score:" : "Vendor Score:"}{" "}
                                <span className="font-mono text-sm text-indigo-800">{scorePct}%</span>
                              </span>
                              <Badge
                                className={
                                  band === "Low Risk"
                                    ? "bg-emerald-600 text-white text-[10px]"
                                    : band === "Medium Risk"
                                      ? "bg-amber-500 text-white text-[10px]"
                                      : "bg-red-600 text-white text-[10px]"
                                }
                              >
                                {band}
                              </Badge>
                              <div className="flex flex-wrap items-center gap-1 ml-1">
                                {(
                                  [
                                    { key: "all", label: `All (${detailAnswers.length})`, active: "bg-[#001A33] text-white" },
                                    { key: "Yes", label: `Yes (${yesCnt})`, active: "bg-emerald-600 text-white" },
                                    { key: "Partial", label: `Partial (${partialCnt})`, active: "bg-amber-500 text-white" },
                                    { key: "No", label: `No (${noCnt})`, active: "bg-red-600 text-white" },
                                    ...(naCnt > 0
                                      ? [{ key: "N/A", label: `N/A (${naCnt})`, active: "bg-slate-700 text-white" }]
                                      : []),
                                  ] as Array<{ key: "all" | "Yes" | "Partial" | "No" | "N/A"; label: string; active: string }>
                                ).map((pill) => (
                                  <button
                                    key={pill.key}
                                    type="button"
                                    onClick={() => setDetailAnswerFilter(pill.key)}
                                    className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold border transition ${
                                      detailAnswerFilter === pill.key
                                        ? `${pill.active} border-transparent shadow-sm`
                                        : "bg-white text-slate-700 border-slate-300 hover:bg-slate-100"
                                    }`}
                                  >
                                    {pill.label}
                                  </button>
                                ))}
                              </div>
                            </div>
                            {gapCount > 0 && (
                              <Button
                                size="sm"
                                variant="outline"
                                className="h-7 text-[11px] border-red-300 text-red-700 hover:bg-red-50 bg-white font-semibold"
                                disabled={logGapsMutation.isPending}
                                onClick={() =>
                                  logGapsMutation.mutate({
                                    clientId,
                                    exchangeId: ex.exchangeId,
                                  })
                                }
                              >
                                <AlertTriangle className="h-3.5 w-3.5 mr-1" />
                                {logGapsMutation.isPending
                                  ? "Logging…"
                                  : `Log ${gapCount} Gap${gapCount === 1 ? "" : "s"} to Risk Register`}
                              </Button>
                            )}
                          </div>

                          {/* Search + Domain Filter + Showing Count Bar */}
                          <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl bg-slate-50 border border-slate-200 px-3 py-2">
                            <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[220px]">
                              <div className="relative flex-1 min-w-[180px] max-w-sm">
                                <Search className="h-3.5 w-3.5 text-indigo-600 absolute left-2.5 top-1/2 -translate-y-1/2" />
                                <Input
                                  value={detailSearch}
                                  onChange={(e) => setDetailSearch(e.target.value)}
                                  placeholder="Search questions or answers…"
                                  className="h-8 pl-8 text-xs bg-white border-indigo-200"
                                />
                              </div>
                              {allDomains.length > 1 && (
                                <select
                                  value={detailDomainFilter}
                                  onChange={(e) => setDetailDomainFilter(e.target.value)}
                                  className="h-8 rounded-md border border-indigo-200 bg-white px-2.5 text-xs font-medium text-slate-800 max-w-[220px]"
                                >
                                  <option value="all">All Domains ({allDomains.length})</option>
                                  {allDomains.map((dom) => (
                                    <option key={dom} value={dom}>
                                      {dom}
                                    </option>
                                  ))}
                                </select>
                              )}
                            </div>
                            <div className="flex items-center gap-2">
                              <span className="inline-flex items-center gap-1 rounded-full bg-indigo-600/10 border border-indigo-300 px-3 py-1 text-xs font-bold text-indigo-950">
                                Showing <span className="text-indigo-700">{visibleRows.length}</span> of{" "}
                                <span className="text-indigo-700">{filteredRows.length}</span>
                              </span>
                              {!sQuery && detailAnswerFilter === "all" && filteredRows.length > 30 && (
                                <Button
                                  size="sm"
                                  className="h-8 px-3 text-xs font-semibold bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm"
                                  onClick={() => setDetailShowAll((v) => !v)}
                                >
                                  {detailShowAll ? "Show First 30" : `Show All ${filteredRows.length}`}
                                </Button>
                              )}
                            </div>
                          </div>

                          {/* Answers List (Inline Editable for Inbound/Imported Customer Sheets, Read-Only for Outbound) */}
                          <div className="grid gap-2.5 max-h-[460px] overflow-y-auto pr-1">
                            {visibleRows.map(({ a, idx, qMeta }) => {
                              if (isInboundDetail) {
                                const updateRow = (patch: Partial<EditableAnswer>) => {
                                  const next = [...detailAnswers];
                                  next[idx] = { ...a, ...patch };
                                  setEditedAnswers((prev) => ({ ...prev, [ex.exchangeId]: next }));
                                  setDirtyInboundIds((prev) => ({ ...prev, [ex.exchangeId]: true }));
                                };
                                return (
                                  <div key={`${a.questionId}-${idx}`} className="rounded-lg border border-slate-200 bg-white p-3 space-y-2">
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                      <div className="text-xs font-semibold text-slate-900">
                                        <span className="font-mono text-indigo-700 mr-1.5">{a.questionId}</span>
                                        {qMeta?.domain || "General Security"}{" "}
                                        {qMeta?.framework && (
                                          <span className="font-normal text-slate-500">({qMeta.framework})</span>
                                        )}
                                      </div>
                                      <div className="flex items-center gap-1.5">
                                        {a.vaultMatched ? (
                                          <Badge className="bg-amber-100 text-amber-900 hover:bg-amber-100 text-[10px]">
                                            Vault Match · Reused
                                          </Badge>
                                        ) : a.liveBacked ? (
                                          <Badge className="bg-emerald-100 text-emerald-900 hover:bg-emerald-100 text-[10px]">
                                            Live ISMS Backed
                                          </Badge>
                                        ) : null}
                                        <select
                                          className="h-7 rounded border border-slate-300 bg-white px-2 text-xs font-semibold"
                                          value={a.answer}
                                          onChange={(e) => updateRow({ answer: e.target.value as any })}
                                        >
                                          <option value="Yes">Yes</option>
                                          <option value="Partial">Partial</option>
                                          <option value="No">No</option>
                                          <option value="N/A">N/A</option>
                                        </select>
                                      </div>
                                    </div>
                                    {qMeta?.question && <p className="text-xs text-slate-800">{qMeta.question}</p>}
                                    <Textarea
                                      rows={2}
                                      className="text-xs"
                                      value={a.substantiation}
                                      onChange={(e) => updateRow({ substantiation: e.target.value })}
                                      placeholder="Substantiation & evidence explanation…"
                                    />
                                    <div className="text-[11px] text-slate-500">Source: {a.evidenceSource}</div>
                                  </div>
                                );
                              }

                              return (
                                <div key={`${a.questionId}-${idx}`} className="rounded border bg-slate-50 p-2.5 text-xs">
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="font-mono font-semibold text-slate-800">{a.questionId}</span>
                                    <div className="flex items-center gap-1.5">
                                      <Badge
                                        variant={a.answer === "Yes" ? "default" : "secondary"}
                                        className="text-[10px]"
                                      >
                                        {a.answer}
                                      </Badge>
                                      {a.liveBacked && (
                                        <span className="text-[10px] text-emerald-700 font-medium">
                                          {a.evidenceSource}
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                  {qMeta?.question && (
                                    <p className="text-slate-700 font-medium mt-1">{qMeta.question}</p>
                                  )}
                                  <p className="text-slate-600 mt-1">{a.substantiation}</p>
                                </div>
                              );
                            })}
                          </div>

                          {/* Formal Approval Decision & Lifecycle Actions */}
                          <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 space-y-2.5">
                            <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                              <Input
                                className="h-8 text-xs bg-white flex-1"
                                placeholder="Optional formal approval rationale / conditions (recorded in Audit Packet)…"
                                value={approvalNotes}
                                onChange={(e) => setApprovalNotes(e.target.value)}
                              />
                              <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                                <Button
                                  size="sm"
                                  className="h-8 text-xs bg-emerald-600 hover:bg-emerald-700"
                                  disabled={reviewMutation.isPending}
                                  onClick={() => {
                                    reviewMutation.mutate({
                                      clientId,
                                      exchangeId: ex.exchangeId,
                                      action: "accept",
                                      approvalNotes: approvalNotes.trim() || undefined,
                                    });
                                    setApprovalNotes("");
                                  }}
                                >
                                  <CheckCircle2 className="h-3.5 w-3.5 mr-1" /> Approve
                                </Button>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="h-8 text-xs border-amber-300 text-amber-900 bg-amber-50 hover:bg-amber-100"
                                  disabled={reviewMutation.isPending}
                                  onClick={() => {
                                    setLastFollowupEmailDraft(null);
                                    setAdjudicationMode("conditionally_approve");
                                    setFollowupExchangeId(ex.exchangeId);
                                  }}
                                >
                                  <AlertCircle className="h-3.5 w-3.5 mr-1" /> Conditionally Approve
                                </Button>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="h-8 text-xs border-red-300 text-red-700 bg-red-50 hover:bg-red-100"
                                  disabled={reviewMutation.isPending}
                                  onClick={() => {
                                    setLastFollowupEmailDraft(null);
                                    setAdjudicationMode("reject");
                                    setFollowupExchangeId(ex.exchangeId);
                                  }}
                                >
                                  <XCircle className="h-3.5 w-3.5 mr-1" /> Reject
                                </Button>
                              </div>
                            </div>

                            <div className="flex flex-wrap gap-2 pt-1 border-t border-slate-200/70">
                              <Button
                                size="sm"
                                variant="outline"
                                className="h-8 text-xs bg-white"
                                onClick={() => {
                                  setLastFollowupEmailDraft(null);
                                  setAdjudicationMode("request_followup");
                                  setFollowupExchangeId(ex.exchangeId);
                                }}
                              >
                                <MessageSquareWarning className="h-3.5 w-3.5 mr-1.5" /> Request Question Follow-Up
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                className="h-8 text-xs bg-white"
                                onClick={() =>
                                  reviewMutation.mutate({
                                    clientId,
                                    exchangeId: ex.exchangeId,
                                    action: "trigger_rereview",
                                  })
                                }
                              >
                                <RefreshCw className="h-3.5 w-3.5 mr-1.5" /> Trigger Delta Re-Review
                              </Button>
                              {data?.paidBuyer && (msspClientsQuery.data?.clients?.length ?? 0) > 0 && (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="h-8 text-xs bg-white border-indigo-300 text-indigo-700 hover:bg-indigo-50"
                                  onClick={() => {
                                    setReuseExchangeId(reuseExchangeId === ex.exchangeId ? null : ex.exchangeId);
                                    setSelectedTargetClients([]);
                                  }}
                                >
                                  <Database className="h-3.5 w-3.5 mr-1.5" /> Apply to Other MSSP Clients
                                </Button>
                              )}
                            </div>
                          </div>

                          {reuseExchangeId === ex.exchangeId && (
                            <div className="rounded-lg border border-indigo-200 bg-indigo-50 p-3 space-y-2 mt-2">
                              <div className="text-xs font-semibold text-indigo-950">
                                Enterprise MSSP Reuse — Assess Once, Apply to Selected Client Workspaces
                              </div>
                              <div className="flex flex-wrap gap-2">
                                {(msspClientsQuery.data?.clients || []).map((c: any) => {
                                  const checked = selectedTargetClients.includes(c.id);
                                  return (
                                    <label
                                      key={c.id}
                                      className="inline-flex items-center gap-1.5 rounded border bg-white px-2.5 py-1 text-xs cursor-pointer"
                                    >
                                      <input
                                        type="checkbox"
                                        checked={checked}
                                        onChange={() =>
                                          setSelectedTargetClients((prev) =>
                                            checked ? prev.filter((x) => x !== c.id) : [...prev, c.id]
                                          )
                                        }
                                      />
                                      {c.name}
                                    </label>
                                  );
                                })}
                              </div>
                              <Button
                                size="sm"
                                disabled={selectedTargetClients.length === 0 || applyMsspMutation.isPending}
                                onClick={() =>
                                  applyMsspMutation.mutate({
                                    clientId,
                                    exchangeId: ex.exchangeId,
                                    targetClientIds: selectedTargetClients,
                                  })
                                }
                              >
                                {applyMsspMutation.isPending
                                  ? "Applying…"
                                  : `Apply Verified Assessment to ${selectedTargetClients.length} Client(s)`}
                              </Button>
                            </div>
                          )}

                          <VendorFollowUpEmailDialog
                            open={followupExchangeId === ex.exchangeId}
                            mode={adjudicationMode}
                            onOpenChange={(isOpen) => setFollowupExchangeId(isOpen ? ex.exchangeId : null)}
                            vendorName={ex.counterpartyName}
                            primaryEmail={ex.counterpartyEmail || ""}
                            vendorContacts={ex.vendorContacts || []}
                            questions={ex.questions || []}
                            answers={ex.answers || []}
                            isSubmitting={reviewMutation.isPending}
                            onSubmit={(payload) =>
                              reviewMutation.mutate({
                                clientId,
                                exchangeId: ex.exchangeId,
                                ...payload,
                              })
                            }
                          />

                          {lastFollowupEmailDraft && (
                            <div
                              className={`rounded-lg border p-3 text-xs flex flex-wrap items-center justify-between gap-2 ${
                                lastFollowupEmailDraft.sent
                                  ? "border-emerald-200 bg-emerald-50 text-emerald-950"
                                  : "border-indigo-200 bg-indigo-50 text-indigo-950"
                              }`}
                            >
                              <div>
                                {lastFollowupEmailDraft.sent ? (
                                  <span>
                                    <strong>Email sent</strong> to <strong>{lastFollowupEmailDraft.to}</strong>.
                                  </span>
                                ) : (
                                  <span>
                                    <strong>SMTP not configured locally:</strong> click to send directly to{" "}
                                    <strong>{lastFollowupEmailDraft.to}</strong> from your email client.
                                  </span>
                                )}
                              </div>
                              <div className="flex items-center gap-1.5">
                                <a
                                  href={`mailto:${encodeURIComponent(lastFollowupEmailDraft.to)}?subject=${encodeURIComponent(lastFollowupEmailDraft.subject)}&body=${encodeURIComponent(lastFollowupEmailDraft.body)}`}
                                  className="inline-flex items-center rounded-md bg-indigo-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-indigo-700"
                                >
                                  Open in Email App &rarr;
                                </a>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="h-7 text-[11px] bg-white"
                                  onClick={() =>
                                    copyText(
                                      `To: ${lastFollowupEmailDraft.to}\nSubject: ${lastFollowupEmailDraft.subject}\n\n${lastFollowupEmailDraft.body}`,
                                      "Follow-Up Email Draft"
                                    )
                                  }
                                >
                                  Copy Email
                                </Button>
                              </div>
                            </div>
                          )}

                          <MitigationThreadPanel
                            clientId={clientId}
                            exchangeId={ex.exchangeId}
                            direction="outbound"
                            followups={ex.followups || []}
                            onUpdated={() => overviewQuery.refetch()}
                          />
                        </div>
                        );
                      })()}
                        </CardContent>
                      </Card>
                    );
                  })()}
                </>
              );
            })()}
          </TabsContent>

          {/* ================= SUPPLIER TAB ================= */}
          <TabsContent value="supplier" className="space-y-6">
            {/* Two clear, colour-coded ingestion paths: External Excel/CSV OR GRCompliance Signed Code */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {/* OPTION A: External Customer Excel / CSV / CAIQ / SIG */}
              <Card className="border-2 border-violet-300 shadow-sm overflow-hidden">
                <CardHeader className="bg-violet-50 border-b border-violet-200 py-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <CardTitle className="text-sm font-bold text-violet-950 flex items-center gap-2">
                      <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-violet-600 text-white text-xs font-bold shrink-0">
                        A
                      </span>
                      Customer Sent an Excel / CSV File
                    </CardTitle>
                    <Badge className="bg-violet-600 text-white hover:bg-violet-600 text-[10px]">
                      Any Customer · No Account Needed
                    </Badge>
                  </div>
                  <CardDescription className="text-xs text-violet-900/80">
                    Upload a customer&apos;s CSA CAIQ, SIG, HECVAT, or custom Excel/CSV sheet. GRCompliance
                    auto-fills every question from your live ISMS &amp; Answer Vault so you can export a
                    completed <code>.xlsx</code> back.
                  </CardDescription>
                </CardHeader>
                <CardContent className="pt-4 space-y-3 bg-white">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <Label className="text-xs font-semibold text-slate-700">
                        Customer Company Name <span className="text-slate-400 font-normal">(optional)</span>
                      </Label>
                      <Input
                        placeholder="e.g. Acme Bank (or uses filename)"
                        value={extCustomerName}
                        onChange={(e) => setExtCustomerName(e.target.value)}
                        className="h-9 text-xs"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs font-semibold text-slate-700">
                        Customer Email <span className="text-slate-400 font-normal">(optional)</span>
                      </Label>
                      <Input
                        type="email"
                        placeholder="security@customer.eu"
                        value={extCustomerEmail}
                        onChange={(e) => setExtCustomerEmail(e.target.value)}
                        className="h-9 text-xs"
                      />
                    </div>
                  </div>

                  <input
                    ref={extFileInputRef}
                    type="file"
                    accept=".xlsx,.xls,.csv,.txt,.json"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleExternalSpreadsheetFile(f);
                      e.currentTarget.value = "";
                    }}
                  />

                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => extFileInputRef.current?.click()}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        extFileInputRef.current?.click();
                      }
                    }}
                    onDragOver={(e) => {
                      e.preventDefault();
                      setExtDragging(true);
                    }}
                    onDragLeave={() => setExtDragging(false)}
                    onDrop={(e) => {
                      e.preventDefault();
                      setExtDragging(false);
                      const f = e.dataTransfer.files?.[0];
                      if (f) handleExternalSpreadsheetFile(f);
                    }}
                    className={`rounded-xl border-2 border-dashed p-5 text-center cursor-pointer transition-colors ${
                      extDragging
                        ? "border-violet-600 bg-violet-100/70"
                        : "border-violet-300 bg-violet-50/50 hover:bg-violet-50 hover:border-violet-500"
                    }`}
                  >
                    <div className="mx-auto mb-2 flex h-10 w-10 items-center justify-center rounded-full bg-violet-600 text-white shadow-sm">
                      <FileSpreadsheet className="h-5 w-5" />
                    </div>
                    <p className="text-sm font-semibold text-violet-950">
                      {importSpreadsheetMutation.isPending
                        ? "Parsing & Auto-Filling from Your Live ISMS…"
                        : "Drop Customer Excel / CSV Here or Click to Browse"}
                    </p>
                    <p className="text-[11px] text-violet-800/80 mt-1">
                      Supports <strong>.xlsx, .xls, .csv, .txt, .json</strong> · Sanitized fail-closed &amp; auto-answered in seconds
                    </p>
                    <Button
                      type="button"
                      size="sm"
                      disabled={importSpreadsheetMutation.isPending}
                      className="mt-3 bg-violet-600 hover:bg-violet-700 text-white"
                      onClick={(e) => {
                        e.stopPropagation();
                        extFileInputRef.current?.click();
                      }}
                    >
                      <Upload className="h-3.5 w-3.5 mr-1.5" />
                      {importSpreadsheetMutation.isPending
                        ? "Auto-Filling…"
                        : "Upload Spreadsheet & Auto-Fill"}
                    </Button>
                  </div>

                  {extUploadError && (
                    <div className="rounded-lg border border-red-300 bg-red-50 p-3 text-xs text-red-900 flex items-start gap-2">
                      <ShieldAlert className="h-4 w-4 text-red-600 shrink-0 mt-0.5" />
                      <div>
                        <p className="font-semibold">Spreadsheet Import Failed</p>
                        <p className="mt-0.5">{extUploadError}</p>
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>

              {/* OPTION B: GRCompliance Signed Exchange Code (Ed25519) */}
              <Card className="border-2 border-emerald-300 shadow-sm overflow-hidden">
                <CardHeader className="bg-emerald-50 border-b border-emerald-200 py-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <CardTitle className="text-sm font-bold text-emerald-950 flex items-center gap-2">
                      <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-emerald-600 text-white text-xs font-bold shrink-0">
                        B
                      </span>
                      GRCompliance Signed Exchange Code
                    </CardTitle>
                    <Badge className="bg-emerald-600 text-white hover:bg-emerald-600 text-[10px]">
                      Zero-Trust Ed25519
                    </Badge>
                  </div>
                  <CardDescription className="text-xs text-emerald-900/80">
                    Customer also uses GRCompliance? Paste their Signed Exchange Code below to verify their
                    Ed25519 key in quarantine and submit signed live-backed answers directly.
                  </CardDescription>
                </CardHeader>
                <CardContent className="pt-4 space-y-3 bg-white">
                  <Textarea
                    rows={4}
                    className="font-mono text-xs border-emerald-200 focus-visible:ring-emerald-500"
                    placeholder="Paste Signed Exchange Code (eyJhbGciOiJFZERTQSI…) here…"
                    value={incomingCode}
                    onChange={(e) => {
                      setIncomingCode(e.target.value);
                      setVerifiedPreview(null);
                      setVerifyError(null);
                    }}
                  />
                  <div className="flex items-center gap-2">
                    <Button
                      className="bg-[#001A33] hover:bg-[#002B52] text-white"
                      disabled={!incomingCode.trim() || verifyMutation.isPending}
                      onClick={() => verifyMutation.mutate({ clientId, requestJws: incomingCode.trim() })}
                    >
                      <ShieldCheck className="h-4 w-4 mr-1.5" />
                      {verifyMutation.isPending ? "Verifying Sender Key…" : "1. Verify Sender Signature"}
                    </Button>
                  </div>

                  {verifyError && (
                    <div className="rounded-lg border border-red-300 bg-red-50 p-3 text-xs text-red-900 flex items-start gap-2">
                      <ShieldAlert className="h-4 w-4 text-red-600 shrink-0 mt-0.5" />
                      <div>
                        <p className="font-semibold">Ingestion Blocked — Security Verification Failed</p>
                        <p className="mt-0.5">{verifyError}</p>
                      </div>
                    </div>
                  )}

                  {verifiedPreview && (
                    <div className="rounded-lg border border-emerald-300 bg-emerald-50 p-4 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2">
                            <Badge className="bg-emerald-600 text-white text-[11px]">
                              Verified GRCompliance Sender · Ed25519 Signed
                            </Badge>
                            <span className="font-mono text-[11px] text-emerald-900">
                              {verifiedPreview.certifiedSender.kid}
                            </span>
                          </div>
                          <p className="text-sm font-semibold text-emerald-950 mt-1">
                            {verifiedPreview.certifiedSender.organizationName} ({verifiedPreview.certifiedSender.domain})
                          </p>
                          <p className="text-xs text-emerald-800">
                            {verifiedPreview.questionCount} validated plain-text questions · Expires{" "}
                            {new Date(verifiedPreview.expiresAt).toLocaleDateString()}
                          </p>
                        </div>
                        <Button
                          className="bg-emerald-600 hover:bg-emerald-700"
                          disabled={importMutation.isPending}
                          onClick={() => importMutation.mutate({ clientId, requestJws: incomingCode.trim() })}
                        >
                          <Sparkles className="h-4 w-4 mr-1.5" />
                          {importMutation.isPending
                            ? "Auto-Filling…"
                            : "2. Trust Sender & Auto-Fill from My Database"}
                        </Button>
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>

            {/* Supplier Inbox */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <Inbox className="h-4 w-4 text-indigo-600" />
                  Incoming Customer Questionnaires
                  <Badge variant="secondary" className="text-xs">
                    {data?.inbound.length ?? 0}
                  </Badge>
                </h2>
              </div>

              {!data?.inbound.length ? (
                <Card className="border-dashed border-2 border-slate-200">
                  <CardContent className="py-8 text-center text-sm text-slate-500">
                    No incoming customer questionnaires imported yet. Upload a customer&apos;s Excel/CSV sheet
                    in <strong>Option A</strong> or verify a GRCompliance Exchange Code in <strong>Option B</strong>{" "}
                    above to auto-fill from your live controls &amp; Answer Vault.
                  </CardContent>
                </Card>
              ) : (
                data.inbound.map((ex: any) => {
                  const isExternal = ex.submissionMode === "external_spreadsheet";
                  const currentAnswers: EditableAnswer[] = editedAnswers[ex.exchangeId] ?? ex.answers ?? [];
                  const isOpen = activeInboundId === ex.exchangeId || data.inbound.length === 1;
                  const qFilter = (inboundSearch[ex.exchangeId] || "").trim().toLowerCase();
                  const showAll = Boolean(inboundShowAll[ex.exchangeId]);
                  const indexedQuestions = (ex.questions || []).map((q: any, idx: number) => ({ q, idx }));
                  const filteredQuestions = qFilter
                    ? indexedQuestions.filter(
                        ({ q }: any) =>
                          String(q.id || "").toLowerCase().includes(qFilter) ||
                          String(q.domain || "").toLowerCase().includes(qFilter) ||
                          String(q.question || "").toLowerCase().includes(qFilter)
                      )
                    : indexedQuestions;
                  const visibleQuestions =
                    showAll || qFilter ? filteredQuestions : filteredQuestions.slice(0, 30);
                  const liveBackedCount = currentAnswers.filter((a) => a?.liveBacked).length;
                  const vaultCount = currentAnswers.filter((a) => a?.vaultMatched).length;
                  const hasUnsavedEdits = Boolean(dirtyInboundIds[ex.exchangeId]);
                  const alreadyInVault =
                    ex.status !== "imported" ||
                    Boolean(savedToVaultIds[ex.exchangeId]) ||
                    (ex.questions.length > 0 && vaultCount >= ex.questions.length);
                  const showSaveToVault = !alreadyInVault || hasUnsavedEdits;
                  const isSavingThis =
                    saveInboundMutation.isPending &&
                    saveInboundMutation.variables?.exchangeId === ex.exchangeId;
                  const isExportingThis =
                    exportSpreadsheetMutation.isPending &&
                    exportSpreadsheetMutation.variables?.exchangeId === ex.exchangeId;
                  const isSubmittingThis =
                    submitMutation.isPending &&
                    submitMutation.variables?.exchangeId === ex.exchangeId;

                  return (
                    <Card
                      key={ex.exchangeId}
                      className={`border-l-4 shadow-sm ${
                        isExternal
                          ? "border-l-violet-500 border-violet-200"
                          : "border-l-emerald-500 border-emerald-200"
                      }`}
                    >
                      <CardHeader className="pb-3 bg-slate-50/70 border-b border-slate-100">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <CardTitle className="text-base flex flex-wrap items-center gap-2">
                              <span className="font-bold text-slate-900">{ex.counterpartyName}</span>
                              {isExternal ? (
                                <Badge className="bg-violet-100 text-violet-900 hover:bg-violet-100 border border-violet-300 text-[11px]">
                                  <FileSpreadsheet className="h-3 w-3 mr-1" />
                                  External Excel / CSV
                                </Badge>
                              ) : (
                                <Badge className="bg-emerald-100 text-emerald-900 hover:bg-emerald-100 border border-emerald-300 text-[11px]">
                                  <ShieldCheck className="h-3 w-3 mr-1" />
                                  Ed25519 Signed
                                </Badge>
                              )}
                              <Badge variant="outline" className="text-[11px] font-mono bg-white">
                                {ex.counterpartyDomain || "Verified Sender"}
                              </Badge>
                            </CardTitle>
                            <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                              <span className="inline-flex items-center rounded-full bg-indigo-100 text-indigo-950 border border-indigo-200 px-2.5 py-0.5 font-semibold">
                                {ex.questions.length} Questions
                              </span>
                              <span className="inline-flex items-center rounded-full bg-emerald-100 text-emerald-900 border border-emerald-200 px-2.5 py-0.5 font-semibold">
                                {liveBackedCount} Live ISMS-Backed
                              </span>
                              {vaultCount > 0 && (
                                <span className="inline-flex items-center rounded-full bg-amber-100 text-amber-900 border border-amber-200 px-2.5 py-0.5 font-semibold">
                                  {vaultCount} Answer Vault Reused
                                </span>
                              )}
                              {alreadyInVault && !hasUnsavedEdits && (
                                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-300 px-2.5 py-0.5 font-semibold">
                                  <CheckCircle2 className="h-3 w-3 text-emerald-600" />
                                  Saved in Vault
                                </span>
                              )}
                              <span className="inline-flex items-center rounded-full bg-slate-200/80 text-slate-800 border border-slate-300 px-2.5 py-0.5 font-semibold capitalize">
                                Status: {ex.status.replace(/_/g, " ")}
                              </span>
                            </div>
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            {ex.status === "rereview_due" && (
                              <Button
                                size="sm"
                                className="bg-indigo-600 hover:bg-indigo-700 text-white font-semibold shadow-sm"
                                onClick={() =>
                                  deltaMutation.mutate({ clientId, exchangeId: ex.exchangeId })
                                }
                              >
                                <RefreshCw className="h-3.5 w-3.5 mr-1.5" /> 1-Click Refresh Delta
                              </Button>
                            )}
                            {showSaveToVault && (
                              <Button
                                size="sm"
                                className="bg-amber-500 hover:bg-amber-600 text-white font-semibold shadow-sm"
                                disabled={isSavingThis}
                                onClick={() =>
                                  saveInboundMutation.mutate({
                                    clientId,
                                    exchangeId: ex.exchangeId,
                                    answers: currentAnswers,
                                  })
                                }
                              >
                                <Save className="h-3.5 w-3.5 mr-1.5" />
                                {isSavingThis
                                  ? "Saving…"
                                  : hasUnsavedEdits && alreadyInVault
                                    ? "Save Changes to Vault"
                                    : "Save to Vault"}
                              </Button>
                            )}
                            <Button
                              size="sm"
                              className="bg-indigo-600 hover:bg-indigo-700 text-white font-semibold shadow-sm"
                              onClick={() => {
                                setMatrixDirectionFilter("all");
                                setFocusedExchangeId(ex.exchangeId);
                                setMatrixListCollapsed(true);
                                setDetailAnswerFilter("all");
                                setDetailDomainFilter("all");
                                setDetailSearch("");
                                setActiveTab("overview");
                              }}
                            >
                              Manage in Matrix &rarr;
                            </Button>
                            <Button
                              size="sm"
                              className="bg-emerald-600 hover:bg-emerald-700 text-white font-semibold shadow-sm"
                              disabled={isExportingThis}
                              onClick={() =>
                                exportSpreadsheetMutation.mutate({
                                  clientId,
                                  exchangeId: ex.exchangeId,
                                  answers: currentAnswers,
                                })
                              }
                            >
                              <FileDown className="h-3.5 w-3.5 mr-1.5" />
                              {isExportingThis ? "Exporting…" : "Export Completed Excel"}
                            </Button>
                            <Button
                              size="sm"
                              className={
                                isOpen
                                  ? "bg-slate-700 hover:bg-slate-800 text-white font-semibold shadow-sm"
                                  : "bg-[#001A33] hover:bg-[#002B52] text-white font-semibold shadow-sm"
                              }
                              onClick={() =>
                                setActiveInboundId(isOpen ? null : ex.exchangeId)
                              }
                            >
                              {isOpen ? "Hide Answers" : "Review & Edit Answers"}
                            </Button>
                          </div>
                        </div>
                      </CardHeader>

                      {isOpen && (
                        <CardContent className="space-y-3 pt-4 bg-white">
                          {(ex.followups || []).length > 0 && (
                            <MitigationThreadPanel
                              clientId={clientId}
                              exchangeId={ex.exchangeId}
                              direction="inbound"
                              followups={ex.followups || []}
                              onUpdated={() => overviewQuery.refetch()}
                            />
                          )}

                          {deltaBanner[ex.exchangeId] && (
                            <div className="rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs text-indigo-900 font-medium">
                              {deltaBanner[ex.exchangeId]}
                            </div>
                          )}

                          {/* Highlighted Filter & Question Count Bar for large workbooks */}
                          {ex.questions.length > 15 && (
                            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-indigo-50 border-2 border-indigo-200 px-3.5 py-2.5 shadow-sm">
                              <div className="relative flex-1 min-w-[220px]">
                                <Search className="h-4 w-4 text-indigo-600 absolute left-3 top-1/2 -translate-y-1/2" />
                                <Input
                                  value={inboundSearch[ex.exchangeId] || ""}
                                  onChange={(e) =>
                                    setInboundSearch((prev) => ({
                                      ...prev,
                                      [ex.exchangeId]: e.target.value,
                                    }))
                                  }
                                  placeholder={`Search ${ex.questions.length} questions by ID, domain, or keyword…`}
                                  className="h-9 pl-9 text-xs bg-white border-indigo-300 focus-visible:ring-indigo-500 font-medium"
                                />
                              </div>
                              <div className="flex items-center gap-2.5">
                                <span className="inline-flex items-center gap-1 rounded-full bg-indigo-600/10 border border-indigo-300 px-3 py-1 text-xs font-bold text-indigo-950">
                                  Showing{" "}
                                  <span className="text-indigo-700">{visibleQuestions.length}</span> of{" "}
                                  <span className="text-indigo-700">{filteredQuestions.length}</span>
                                </span>
                                {!qFilter && filteredQuestions.length > 30 && (
                                  <Button
                                    size="sm"
                                    className="h-8 px-3.5 text-xs font-semibold bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm"
                                    onClick={() =>
                                      setInboundShowAll((prev) => ({
                                        ...prev,
                                        [ex.exchangeId]: !showAll,
                                      }))
                                    }
                                  >
                                    {showAll
                                      ? "Show First 30"
                                      : `Show All ${filteredQuestions.length}`}
                                  </Button>
                                )}
                              </div>
                            </div>
                          )}

                          <div className="space-y-3 max-h-[640px] overflow-y-auto pr-1">
                            {visibleQuestions.map(({ q, idx }: { q: any; idx: number }) => {
                              const ans = currentAnswers[idx] ?? {
                                questionId: q.id,
                                answer: "Partial" as const,
                                substantiation: "",
                                evidenceSource: "Manual Edit",
                                liveBacked: false,
                              };
                              const updateRow = (patch: Partial<EditableAnswer>) => {
                                const next = [...currentAnswers];
                                next[idx] = { ...ans, ...patch };
                                setEditedAnswers((prev) => ({ ...prev, [ex.exchangeId]: next }));
                                setDirtyInboundIds((prev) => ({ ...prev, [ex.exchangeId]: true }));
                              };
                              return (
                                <div key={`${q.id}-${idx}`} className="rounded-lg border border-slate-200 p-3 space-y-2 bg-white">
                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <div className="text-xs font-semibold text-slate-900">
                                      <span className="font-mono text-indigo-700 mr-1.5">{q.id}</span>
                                      {q.domain}{" "}
                                      <span className="font-normal text-slate-500">({q.framework})</span>
                                    </div>
                                    <div className="flex items-center gap-1.5">
                                      {ans.vaultMatched ? (
                                        <Badge className="bg-amber-100 text-amber-900 hover:bg-amber-100 text-[10px]">
                                          Vault Match · Reused
                                        </Badge>
                                      ) : ans.liveBacked ? (
                                        <Badge className="bg-emerald-100 text-emerald-900 hover:bg-emerald-100 text-[10px]">
                                          Live ISMS Backed
                                        </Badge>
                                      ) : null}
                                      <select
                                        className="h-7 rounded border px-2 text-xs font-medium"
                                        value={ans.answer}
                                        onChange={(e) => updateRow({ answer: e.target.value as any })}
                                      >
                                        <option value="Yes">Yes</option>
                                        <option value="Partial">Partial</option>
                                        <option value="No">No</option>
                                        <option value="N/A">N/A</option>
                                      </select>
                                    </div>
                                  </div>
                                  <p className="text-xs text-slate-700">{q.question}</p>
                                  <Textarea
                                    rows={2}
                                    className="text-xs"
                                    value={ans.substantiation}
                                    onChange={(e) => updateRow({ substantiation: e.target.value })}
                                    placeholder="Substantiation & evidence explanation (required, min 5 chars)…"
                                  />
                                  <div className="text-[11px] text-slate-500">Source: {ans.evidenceSource}</div>
                                </div>
                              );
                            })}
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-200">
                            <p className="text-xs text-slate-600">
                              Use <strong>Save to Vault</strong> to save progress while reviewing with
                              management, then <strong>Export Completed Excel</strong> when ready to send back.
                            </p>
                            <div className="flex flex-wrap items-center gap-2">
                              {showSaveToVault && (
                                <Button
                                  className="bg-amber-500 hover:bg-amber-600 text-white font-semibold"
                                  disabled={isSavingThis}
                                  onClick={() =>
                                    saveInboundMutation.mutate({
                                      clientId,
                                      exchangeId: ex.exchangeId,
                                      answers: currentAnswers,
                                    })
                                  }
                                >
                                  <Save className="h-4 w-4 mr-1.5" />
                                  {isSavingThis
                                    ? "Saving to Vault…"
                                    : hasUnsavedEdits && alreadyInVault
                                      ? "Save Changes to Vault"
                                      : "Save to Vault"}
                                </Button>
                              )}

                              {isExternal ? (
                                <Button
                                  className="bg-emerald-600 hover:bg-emerald-700 text-white font-semibold"
                                  disabled={isExportingThis}
                                  onClick={() =>
                                    exportSpreadsheetMutation.mutate({
                                      clientId,
                                      exchangeId: ex.exchangeId,
                                      answers: currentAnswers,
                                    })
                                  }
                                >
                                  <FileDown className="h-4 w-4 mr-1.5" />
                                  {isExportingThis
                                    ? "Exporting Excel…"
                                    : "Export Completed Excel (.xlsx)"}
                                </Button>
                              ) : (
                                <>
                                  <Button
                                    variant="outline"
                                    className="border-emerald-300 text-emerald-800 hover:bg-emerald-50"
                                    disabled={isExportingThis}
                                    onClick={() =>
                                      exportSpreadsheetMutation.mutate({
                                        clientId,
                                        exchangeId: ex.exchangeId,
                                        answers: currentAnswers,
                                      })
                                    }
                                  >
                                    <FileDown className="h-4 w-4 mr-1.5" />
                                    {isExportingThis ? "Exporting Excel…" : "Export Completed Excel (.xlsx)"}
                                  </Button>
                                  <Button
                                    className="bg-emerald-600 hover:bg-emerald-700 text-white font-semibold"
                                    disabled={isSubmittingThis}
                                    onClick={() =>
                                      submitMutation.mutate({
                                        clientId,
                                        exchangeId: ex.exchangeId,
                                        answers: currentAnswers,
                                      })
                                    }
                                  >
                                    <ShieldCheck className="h-4 w-4 mr-1.5" />
                                    {isSubmittingThis
                                      ? "Signing & Submitting…"
                                      : "Sign & Submit Live-Backed Answers to Buyer"}
                                  </Button>
                                </>
                              )}
                            </div>
                          </div>
                        </CardContent>
                      )}
                    </Card>
                  );
                })
              )}
            </div>
          </TabsContent>
        </Tabs>
      </div>
      <TeamsSlackWebhookDialog
        clientId={clientId}
        open={showChannelAlertsDialog}
        onOpenChange={setShowChannelAlertsDialog}
      />

      {/* Send Completed Questionnaire Results to Client Dialog */}
      <Dialog
        open={Boolean(deliverDialogExchange)}
        onOpenChange={(open) => {
          if (!open) setDeliverDialogExchange(null);
        }}
      >
        <DialogContent className="sm:max-w-xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base">
              <Mail className="h-5 w-5 text-indigo-600" />
              Send Completed Questionnaire to Client
            </DialogTitle>
            <DialogDescription className="text-xs">
              Email your executive summary and automatically attach the completed 2-sheet Excel workbook (
              <code>Completed Answers</code> + <code>Verification Summary</code>).
            </DialogDescription>
          </DialogHeader>

          {deliverDialogExchange && (
            <div className="space-y-3 py-1">
              <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-950 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <FileSpreadsheet className="h-4 w-4 text-emerald-700 shrink-0" />
                  <span>
                    <strong>Attached Workbook:</strong>{" "}
                    <code>
                      GRCompliance-Completed-
                      {String(deliverDialogExchange.counterpartyName || "Questionnaire")
                        .replace(/[^a-z0-9_-]+/gi, "-")
                        .replace(/^-+|-+$/g, "")
                        .slice(0, 40)}
                      .xlsx
                    </code>{" "}
                    ({(deliverDialogExchange.questions || []).length} questions)
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label className="text-xs font-semibold">Client Recipient Email *</Label>
                  <Input
                    type="email"
                    value={deliverTo}
                    onChange={(e) => setDeliverTo(e.target.value)}
                    placeholder="security@client.com"
                    className="h-9 text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs font-semibold">CC (optional)</Label>
                  <Input
                    value={deliverCc}
                    onChange={(e) => setDeliverCc(e.target.value)}
                    placeholder="ciso@company.com, account@client.com"
                    className="h-9 text-xs"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <Label className="text-xs font-semibold">Email Subject *</Label>
                <Input
                  value={deliverSubject}
                  onChange={(e) => setDeliverSubject(e.target.value)}
                  className="h-9 text-xs"
                />
              </div>

              <div className="space-y-1">
                <Label className="text-xs font-semibold">Executive Cover Message</Label>
                <Textarea
                  rows={9}
                  value={deliverCover}
                  onChange={(e) => setDeliverCover(e.target.value)}
                  className="text-xs font-sans"
                />
              </div>
            </div>
          )}

          <DialogFooter className="flex flex-wrap items-center justify-between gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={!deliverDialogExchange || exportSpreadsheetMutation.isPending}
              onClick={() => {
                if (!deliverDialogExchange) return;
                const currentAns =
                  editedAnswers[deliverDialogExchange.exchangeId] ?? deliverDialogExchange.answers ?? [];
                exportSpreadsheetMutation.mutate({
                  clientId,
                  exchangeId: deliverDialogExchange.exchangeId,
                  answers: currentAns,
                });
              }}
            >
              <FileDown className="h-3.5 w-3.5 mr-1.5" /> Download .xlsx Only
            </Button>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setDeliverDialogExchange(null)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                size="sm"
                className="bg-indigo-600 hover:bg-indigo-700 text-white font-semibold"
                disabled={
                  !deliverDialogExchange ||
                  !deliverTo.trim() ||
                  !deliverSubject.trim() ||
                  deliverToCustomerMutation.isPending
                }
                onClick={() => {
                  if (!deliverDialogExchange) return;
                  const currentAns =
                    editedAnswers[deliverDialogExchange.exchangeId] ?? deliverDialogExchange.answers ?? [];
                  deliverToCustomerMutation.mutate({
                    clientId,
                    exchangeId: deliverDialogExchange.exchangeId,
                    recipientEmail: deliverTo.trim(),
                    ccEmails: deliverCc.trim(),
                    subject: deliverSubject.trim(),
                    coverMessage: deliverCover.trim(),
                    answers: currentAns,
                  });
                }}
              >
                <Send className="h-3.5 w-3.5 mr-1.5" />
                {deliverToCustomerMutation.isPending
                  ? "Sending Package…"
                  : "Send Email with Completed Excel (.xlsx)"}
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </DashboardLayout>
  );
}
