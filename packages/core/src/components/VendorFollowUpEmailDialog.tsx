import React, { useEffect, useMemo, useState } from "react";
import ReactQuill from "react-quill-new";
import "react-quill-new/dist/quill.snow.css";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@complianceos/ui/ui/dialog";
import { Button } from "@complianceos/ui/ui/button";
import { Input } from "@complianceos/ui/ui/input";
import { Label } from "@complianceos/ui/ui/label";
import { Badge } from "@complianceos/ui/ui/badge";
import { Textarea } from "@complianceos/ui/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@complianceos/ui/ui/select";
import {
  AlertCircle,
  CheckSquare,
  Eye,
  Mail,
  Pencil,
  RefreshCw,
  Search,
  Send,
  XCircle,
} from "lucide-react";

export type AdjudicationMode = "request_followup" | "conditionally_approve" | "reject";

interface VendorContactOption {
  id?: number;
  name: string;
  email: string;
  role: string;
}

interface QuestionOption {
  id: string;
  domain: string;
  question: string;
}

interface AnswerOption {
  questionId: string;
  answer: string;
  substantiation: string;
  evidenceSource?: string;
  liveBacked?: boolean;
}

export interface FlaggedAnswerPayload {
  questionId: string;
  reason: string;
  severity: "High" | "Medium" | "Low";
  dueDate: string;
  vendorAnswer?: string;
  vendorSubstantiation?: string;
}

interface VendorFollowUpEmailDialogProps {
  open: boolean;
  mode?: AdjudicationMode;
  onOpenChange: (open: boolean) => void;
  vendorName: string;
  primaryEmail: string;
  vendorContacts: VendorContactOption[];
  questions: QuestionOption[];
  answers?: AnswerOption[];
  isSubmitting: boolean;
  onSubmit: (payload: {
    action: AdjudicationMode;
    approvalNotes?: string;
    flaggedItems: FlaggedAnswerPayload[];
    followupQuestionId: string;
    followupSeverity: "High" | "Medium" | "Low";
    followupDueDate: string;
    followupNote: string;
    recipientEmail: string;
    ccEmails: string;
    emailSubject: string;
    emailBodyHtml: string;
    sendEmailAlert: boolean;
  }) => void;
}

const QUILL_MODULES = {
  toolbar: [
    [{ header: [2, 3, false] }],
    ["bold", "italic", "underline"],
    [{ list: "ordered" }, { list: "bullet" }],
    ["blockquote", "link"],
    ["clean"],
  ],
};

function escapeHtml(str: string): string {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function stripHtmlToPlain(html: string): string {
  return String(html || "")
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/<\/p>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();
}

function defaultReasonForMode(mode: AdjudicationMode, vendorAnswer?: string): string {
  const ans = (vendorAnswer || "").toLowerCase();
  if (mode === "conditionally_approve") {
    return ans === "no"
      ? "Condition for approval: Implement this control or document a formal compensating control with supporting evidence by the due date."
      : "Condition for approval: Close the remaining implementation gap and upload verification evidence (policy, config, or audit excerpt) by the due date.";
  }
  if (mode === "reject") {
    return ans === "no"
      ? "Unacceptable risk / policy deal-breaker: This mandatory security control is not implemented and fails our NIS2 / DORA baseline."
      : "Insufficient assurance: The submitted response and evidence do not meet our mandatory minimum security standard.";
  }
  return ans === "no" || ans === "partial"
    ? "Please clarify the current gap, describe any compensating controls in place, and provide a target remediation date with supporting evidence."
    : "Please provide additional clarification and supporting evidence verifying how this control operates in production.";
}

function answerBadgeClass(answer?: string): string {
  switch ((answer || "").toLowerCase()) {
    case "yes":
      return "bg-emerald-100 text-emerald-800 border-emerald-200";
    case "partial":
      return "bg-amber-100 text-amber-900 border-amber-200";
    case "no":
      return "bg-red-100 text-red-800 border-red-200";
    default:
      return "bg-slate-100 text-slate-700 border-slate-200";
  }
}

export default function VendorFollowUpEmailDialog({
  open,
  mode = "request_followup",
  onOpenChange,
  vendorName,
  primaryEmail,
  vendorContacts,
  questions,
  answers = [],
  isSubmitting,
  onSubmit,
}: VendorFollowUpEmailDialogProps) {
  const defaultDue = useMemo(() => {
    const days = mode === "conditionally_approve" ? 30 : 14;
    return new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);
  }, [mode]);

  const answerByQId = useMemo(() => {
    const map = new Map<string, AnswerOption>();
    for (const a of answers) map.set(a.questionId, a);
    return map;
  }, [answers]);

  const mergedItems = useMemo(() => {
    const seen = new Set<string>();
    const list: Array<{
      id: string;
      domain: string;
      question: string;
      answer?: string;
      substantiation?: string;
      liveBacked?: boolean;
    }> = [];
    for (const q of questions) {
      seen.add(q.id);
      const ans = answerByQId.get(q.id);
      list.push({
        id: q.id,
        domain: q.domain || "Security Control",
        question: q.question || "",
        answer: ans?.answer,
        substantiation: ans?.substantiation,
        liveBacked: ans?.liveBacked,
      });
    }
    for (const a of answers) {
      if (!seen.has(a.questionId)) {
        list.push({
          id: a.questionId,
          domain: "Security Control",
          question: "",
          answer: a.answer,
          substantiation: a.substantiation,
          liveBacked: a.liveBacked,
        });
      }
    }
    return list;
  }, [questions, answers, answerByQId]);

  const contactOptions = useMemo(() => {
    const list: Array<{ label: string; email: string }> = [];
    const seen = new Set<string>();
    if (primaryEmail) {
      seen.add(primaryEmail.toLowerCase());
      list.push({ label: `Primary Supplier Contact (${primaryEmail})`, email: primaryEmail });
    }
    for (const c of vendorContacts || []) {
      if (c.email && !seen.has(c.email.toLowerCase())) {
        seen.add(c.email.toLowerCase());
        list.push({ label: `${c.name} · ${c.role} (${c.email})`, email: c.email });
      }
    }
    return list;
  }, [primaryEmail, vendorContacts]);

  const [searchTerm, setSearchTerm] = useState("");
  const [selectedMap, setSelectedMap] = useState<
    Record<string, { reason: string; severity: "High" | "Medium" | "Low"; dueDate: string }>
  >({});
  const [overallSummary, setOverallSummary] = useState("");
  const [recipientEmail, setRecipientEmail] = useState(contactOptions[0]?.email || primaryEmail || "");
  const [ccEmails, setCcEmails] = useState("");
  const [subject, setSubject] = useState("");
  const [bodyHtml, setBodyHtml] = useState("");
  const [sendEmailAlert, setSendEmailAlert] = useState(true);
  const [viewMode, setViewMode] = useState<"edit" | "preview">("edit");
  const [manualEmailEdited, setManualEmailEdited] = useState(false);

  const selectedItems = useMemo(() => {
    return mergedItems
      .filter((it) => Boolean(selectedMap[it.id]))
      .map((it) => ({
        ...it,
        ...selectedMap[it.id],
      }));
  }, [mergedItems, selectedMap]);

  const buildPointByPointEmail = (
    items = selectedItems,
    summary = overallSummary,
    activeMode = mode
  ) => {
    const count = items.length;
    const dueDates = items.map((i) => i.dueDate).filter(Boolean).sort();
    const earliestDue = dueDates[0] || defaultDue;

    let nextSubject = "";
    let intro = "";
    let outro = "";
    let reasonHeading = "Required Clarification / Evidence";

    if (activeMode === "conditionally_approve") {
      nextSubject = `Conditionally Approved: Security Assessment for ${vendorName} (${count} Condition${count === 1 ? "" : "s"} · Due ${earliestDue})`;
      intro = `<p>Hello ${escapeHtml(vendorName)} Security Team,</p><p>We have completed our review of your security questionnaire and are granting <strong>Conditional Approval</strong> subject to closure of the <strong>${count} specific item(s)</strong> detailed below.</p>`;
      reasonHeading = "Approval Condition / Required Remediation";
      outro = `<p>Please confirm acceptance of these conditions and upload supporting remediation evidence by the target dates above. Failure to close conditional items by their due dates may result in reassessment.</p><p>Best regards,<br/>Information Security &amp; TPRM Team</p>`;
    } else if (activeMode === "reject") {
      nextSubject = `Security Assessment Decision — Not Approved: ${vendorName} (${count} Unresolved Finding${count === 1 ? "" : "s"})`;
      intro = `<p>Hello ${escapeHtml(vendorName)} Team,</p><p>Following our third-party cybersecurity review, we are unable to approve the current assessment due to <strong>${count} specific answer(s)</strong> that do not meet our mandatory security and regulatory baseline:</p>`;
      reasonHeading = "Reason Not Approved";
      outro = `<p>If your team remediates these gaps or implements verifiable compensating controls, please contact us to initiate a fresh reassessment.</p><p>Best regards,<br/>Information Security &amp; TPRM Team</p>`;
    } else {
      nextSubject = `Action Required: Clarification Needed on ${count} Security Questionnaire Answer${count === 1 ? "" : "s"} (Due ${earliestDue})`;
      intro = `<p>Hello ${escapeHtml(vendorName)} Security Team,</p><p>Thank you for submitting your security questionnaire. Before we finalize our risk decision, we require point-by-point clarification and supporting evidence on the <strong>${count} specific answer(s)</strong> below:</p>`;
      reasonHeading = "Information / Evidence Required";
      outro = `<p>Please respond point-by-point via the direct mitigation link below (or inside <strong>GRCompliance &rarr; Incoming Requests</strong>) by <strong>${earliestDue}</strong>.</p><p>Best regards,<br/>Information Security &amp; TPRM Team</p>`;
    }

    const summaryBlock = summary.trim()
      ? `<p><strong>Executive Summary / Context:</strong> ${escapeHtml(summary.trim())}</p>`
      : "";

    const pointsHtml =
      items.length > 0
        ? items
            .map((it, idx) => {
              const vendorQuote = it.substantiation
                ? escapeHtml(it.substantiation.slice(0, 320))
                : "No substantiation provided.";
              const qLine = it.question
                ? `<br/><em>Question:</em> ${escapeHtml(it.question)}`
                : "";
              const duePart = activeMode === "reject" ? "" : ` · Due ${escapeHtml(it.dueDate)}`;
              return (
                `<h3>${idx + 1}. ${escapeHtml(it.id)} — ${escapeHtml(it.domain)} (${escapeHtml(it.severity)} Risk${duePart})</h3>` +
                `<blockquote>` +
                `<strong>Your Submitted Answer:</strong> ${escapeHtml(it.answer || "Unanswered")} — "${vendorQuote}"` +
                `${qLine}` +
                `</blockquote>` +
                `<p><strong>${reasonHeading}:</strong> ${escapeHtml(it.reason)}</p>`
              );
            })
            .join("")
        : `<p><em>Select one or more answers above to populate point-by-point review details.</em></p>`;

    setSubject(nextSubject);
    setBodyHtml(`${intro}${summaryBlock}${pointsHtml}${outro}`);
  };

  // Initialize when dialog opens
  useEffect(() => {
    if (!open) return;
    setSearchTerm("");
    setOverallSummary("");
    setRecipientEmail(contactOptions[0]?.email || primaryEmail || "");
    setCcEmails("");
    setSendEmailAlert(true);
    setViewMode("edit");
    setManualEmailEdited(false);

    // Pre-select up to 3 "No" / "Partial" answers (or first question if all are "Yes")
    const gaps = mergedItems.filter((it) => {
      const a = (it.answer || "").toLowerCase();
      return a === "no" || a === "partial";
    });
    const initialList = gaps.length > 0 ? gaps.slice(0, 3) : mergedItems.slice(0, 1);
    const nextMap: Record<string, { reason: string; severity: "High" | "Medium" | "Low"; dueDate: string }> = {};
    for (const it of initialList) {
      nextMap[it.id] = {
        reason: defaultReasonForMode(mode, it.answer),
        severity: (it.answer || "").toLowerCase() === "no" ? "High" : "Medium",
        dueDate: defaultDue,
      };
    }
    setSelectedMap(nextMap);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, mode, vendorName]);

  // Auto-sync the point-by-point email whenever selection or per-item notes change (unless manually edited)
  useEffect(() => {
    if (!open || manualEmailEdited) return;
    buildPointByPointEmail(selectedItems, overallSummary, mode);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, selectedItems, overallSummary, mode, manualEmailEdited]);

  const filteredItems = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    if (!term) return mergedItems;
    return mergedItems.filter(
      (it) =>
        it.id.toLowerCase().includes(term) ||
        it.domain.toLowerCase().includes(term) ||
        it.question.toLowerCase().includes(term) ||
        (it.answer || "").toLowerCase().includes(term) ||
        (it.substantiation || "").toLowerCase().includes(term)
    );
  }, [mergedItems, searchTerm]);

  const toggleItem = (it: (typeof mergedItems)[number]) => {
    setSelectedMap((prev) => {
      const next = { ...prev };
      if (next[it.id]) {
        delete next[it.id];
      } else {
        next[it.id] = {
          reason: defaultReasonForMode(mode, it.answer),
          severity: (it.answer || "").toLowerCase() === "no" ? "High" : "Medium",
          dueDate: defaultDue,
        };
      }
      return next;
    });
  };

  const selectByFilter = (kind: "gaps" | "unbacked" | "clear") => {
    if (kind === "clear") {
      setSelectedMap({});
      return;
    }
    const matches = mergedItems.filter((it) => {
      if (kind === "gaps") {
        const a = (it.answer || "").toLowerCase();
        return a === "no" || a === "partial";
      }
      return !it.liveBacked;
    });
    const next: typeof selectedMap = {};
    for (const it of matches) {
      next[it.id] = selectedMap[it.id] || {
        reason: defaultReasonForMode(mode, it.answer),
        severity: (it.answer || "").toLowerCase() === "no" ? "High" : "Medium",
        dueDate: defaultDue,
      };
    }
    setSelectedMap(next);
  };

  const modeMeta = {
    request_followup: {
      title: `Request More Information (Point-by-Point) — ${vendorName}`,
      desc: "Select the specific answers requiring clarification or evidence. Opens tracked per-question findings and sends one structured point-by-point email.",
      icon: <Mail className="h-4 w-4 text-indigo-600" />,
      btnLabel: `Open ${selectedItems.length} Finding${selectedItems.length === 1 ? "" : "s"} & Send Point-by-Point Email`,
      btnClass: "bg-indigo-600 hover:bg-indigo-700 text-white",
      accentBorder: "border-indigo-200 bg-indigo-50/50",
    },
    conditionally_approve: {
      title: `Conditionally Approve with Itemized Conditions — ${vendorName}`,
      desc: "Select the specific answers tied to approval conditions / PoAM timelines. Logs Risk Register exceptions, opens CAPA tracking, and emails the exact conditions.",
      icon: <AlertCircle className="h-4 w-4 text-amber-600" />,
      btnLabel: `Conditionally Approve (${selectedItems.length} Condition${selectedItems.length === 1 ? "" : "s"}) & Notify Vendor`,
      btnClass: "bg-amber-600 hover:bg-amber-700 text-white",
      accentBorder: "border-amber-200 bg-amber-50/50",
    },
    reject: {
      title: `Reject Assessment (Point-by-Point Rationale) — ${vendorName}`,
      desc: "Select the specific answers that caused rejection and explain why each failed your security baseline. Logged in the Audit Packet & Risk Register.",
      icon: <XCircle className="h-4 w-4 text-red-600" />,
      btnLabel: `Reject Assessment (${selectedItems.length} Deal-Breaker${selectedItems.length === 1 ? "" : "s"}) & Send Notice`,
      btnClass: "bg-red-600 hover:bg-red-700 text-white",
      accentBorder: "border-red-200 bg-red-50/50",
    },
  }[mode];

  const plainNote = stripHtmlToPlain(bodyHtml);
  const canSubmit =
    selectedItems.length > 0 &&
    plainNote.length >= 10 &&
    subject.trim().length >= 3 &&
    (!sendEmailAlert || recipientEmail.includes("@"));

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl max-h-[92vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base">
            {modeMeta.icon}
            {modeMeta.title}
          </DialogTitle>
          <DialogDescription className="text-xs">{modeMeta.desc}</DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-1">
          {/* ================= STEP 1: PARTIAL MULTI-SELECT ANSWER PICKER ================= */}
          <div className={`rounded-xl border p-3.5 space-y-3 ${modeMeta.accentBorder}`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <CheckSquare className="h-4 w-4 text-slate-700" />
                <span className="text-xs font-semibold text-slate-900">
                  Step 1 · Select Answers to Address Point-by-Point
                </span>
                <Badge className="bg-slate-900 text-white text-[10px]">
                  {selectedItems.length} of {mergedItems.length} selected
                </Badge>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-7 text-[11px] bg-white"
                  onClick={() => selectByFilter("gaps")}
                >
                  Select All &quot;No&quot; / &quot;Partial&quot;
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-7 text-[11px] bg-white"
                  onClick={() => selectByFilter("unbacked")}
                >
                  Select Unbacked
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="h-7 text-[11px]"
                  onClick={() => selectByFilter("clear")}
                >
                  Clear
                </Button>
              </div>
            </div>

            <div className="relative">
              <Search className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-2.5" />
              <Input
                className="h-8 pl-8 text-xs bg-white"
                placeholder="Filter submitted answers by ID, domain, answer (No/Partial/Yes), or keyword…"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </div>

            <div className="max-h-64 overflow-y-auto space-y-2 pr-1">
              {filteredItems.map((it) => {
                const sel = selectedMap[it.id];
                const isChecked = Boolean(sel);
                return (
                  <div
                    key={it.id}
                    className={`rounded-lg border transition p-2.5 space-y-2 ${
                      isChecked
                        ? "border-indigo-400 bg-white shadow-sm"
                        : "border-slate-200 bg-white/80 hover:bg-white"
                    }`}
                  >
                    <label className="flex items-start gap-2.5 cursor-pointer">
                      <input
                        type="checkbox"
                        className="mt-1 h-4 w-4 rounded border-slate-300"
                        checked={isChecked}
                        onChange={() => toggleItem(it)}
                      />
                      <div className="flex-1 min-w-0 space-y-0.5">
                        <div className="flex flex-wrap items-center justify-between gap-1.5">
                          <div className="flex flex-wrap items-center gap-1.5 text-xs">
                            <span className="font-mono font-semibold text-indigo-700">{it.id}</span>
                            <span className="font-medium text-slate-800">{it.domain}</span>
                          </div>
                          <div className="flex items-center gap-1.5">
                            {it.answer && (
                              <span
                                className={`inline-flex items-center rounded border px-1.5 py-0.5 text-[10px] font-semibold ${answerBadgeClass(
                                  it.answer
                                )}`}
                              >
                                Vendor: {it.answer}
                              </span>
                            )}
                            {it.liveBacked ? (
                              <Badge variant="outline" className="text-[10px] text-emerald-700 border-emerald-200">
                                Live-Backed
                              </Badge>
                            ) : (
                              <Badge variant="outline" className="text-[10px] text-slate-500">
                                Self-Declared
                              </Badge>
                            )}
                          </div>
                        </div>
                        {it.substantiation && (
                          <p className="text-[11px] text-slate-600 line-clamp-2">
                            <span className="font-medium text-slate-700">Submitted:</span> &ldquo;{it.substantiation}&rdquo;
                          </p>
                        )}
                      </div>
                    </label>

                    {/* Inline Per-Question Point-by-Point Reason Editor */}
                    {isChecked && sel && (
                      <div className="pl-6 pt-1.5 border-t border-slate-100 space-y-2">
                        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                          <div className="sm:col-span-7 text-[11px] font-semibold text-slate-700">
                            {mode === "conditionally_approve"
                              ? `Condition / PoAM Requirement for ${it.id}:`
                              : mode === "reject"
                                ? `Why ${it.id} is Not Approved:`
                                : `Specific Clarification / Evidence Needed on ${it.id}:`}
                          </div>
                          <div className="sm:col-span-2">
                            <Select
                              value={sel.severity}
                              onValueChange={(val) =>
                                setSelectedMap((prev) => ({
                                  ...prev,
                                  [it.id]: { ...sel, severity: val as "High" | "Medium" | "Low" },
                                }))
                              }
                            >
                              <SelectTrigger className="h-7 text-[11px] bg-white">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="High">High</SelectItem>
                                <SelectItem value="Medium">Medium</SelectItem>
                                <SelectItem value="Low">Low</SelectItem>
                              </SelectContent>
                            </Select>
                          </div>
                          {mode !== "reject" && (
                            <div className="sm:col-span-3">
                              <Input
                                type="date"
                                className="h-7 text-[11px] bg-white"
                                value={sel.dueDate}
                                onChange={(e) =>
                                  setSelectedMap((prev) => ({
                                    ...prev,
                                    [it.id]: { ...sel, dueDate: e.target.value },
                                  }))
                                }
                              />
                            </div>
                          )}
                        </div>
                        <Textarea
                          rows={2}
                          className="text-xs bg-slate-50/70 focus:bg-white"
                          value={sel.reason}
                          onChange={(e) =>
                            setSelectedMap((prev) => ({
                              ...prev,
                              [it.id]: { ...sel, reason: e.target.value },
                            }))
                          }
                          placeholder="Explain specifically what is missing or why this answer is not approved…"
                        />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            <Input
              className="h-8 text-xs bg-white"
              placeholder="Optional overall executive context / summary (appears at the top of the email & Audit Packet)…"
              value={overallSummary}
              onChange={(e) => setOverallSummary(e.target.value)}
            />
          </div>

          {/* ================= STEP 2: EMAIL RECIPIENTS & POINT-BY-POINT COMPOSER ================= */}
          <div className="space-y-2.5 rounded-lg border bg-slate-50/60 p-3">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              <div>
                <Label className="text-xs font-medium text-slate-700">Vendor Contact</Label>
                <div className="mt-1">
                  <Select
                    value={
                      contactOptions.some((o) => o.email === recipientEmail)
                        ? recipientEmail
                        : "__custom__"
                    }
                    onValueChange={(val) => {
                      if (val !== "__custom__") setRecipientEmail(val);
                    }}
                  >
                    <SelectTrigger className="h-9 text-xs bg-white">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {contactOptions.map((opt) => (
                        <SelectItem key={opt.email} value={opt.email}>
                          {opt.label}
                        </SelectItem>
                      ))}
                      <SelectItem value="__custom__">Other / Type custom email…</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div>
                <Label className="text-xs font-medium text-slate-700">To (Email Address)</Label>
                <Input
                  type="email"
                  className="h-9 text-xs bg-white mt-1"
                  placeholder="security@vendor.eu"
                  value={recipientEmail}
                  onChange={(e) => setRecipientEmail(e.target.value)}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              <div>
                <Label className="text-xs font-medium text-slate-700">CC (Optional, comma-separated)</Label>
                <Input
                  className="h-9 text-xs bg-white mt-1"
                  placeholder="ciso@yourcompany.eu, procurement@yourcompany.eu"
                  value={ccEmails}
                  onChange={(e) => setCcEmails(e.target.value)}
                />
              </div>
              <div>
                <Label className="text-xs font-medium text-slate-700">Subject</Label>
                <Input
                  className="h-9 text-xs bg-white mt-1 font-medium"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                />
              </div>
            </div>
          </div>

          {/* Toolbar: Sync Point-by-Point Email + Edit / Preview Toggle */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-slate-700">
                Step 2 · Point-by-Point Email to {vendorName}
              </span>
              {manualEmailEdited && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-7 text-[11px]"
                  onClick={() => {
                    setManualEmailEdited(false);
                    buildPointByPointEmail(selectedItems, overallSummary, mode);
                  }}
                >
                  <RefreshCw className="h-3 w-3 mr-1" /> Re-sync from Selected Answers
                </Button>
              )}
            </div>

            <div className="inline-flex rounded-md border bg-slate-100 p-0.5">
              <button
                type="button"
                onClick={() => setViewMode("edit")}
                className={`inline-flex items-center gap-1 rounded px-2.5 py-1 text-[11px] font-medium ${
                  viewMode === "edit" ? "bg-white text-slate-900 shadow-sm" : "text-slate-600"
                }`}
              >
                <Pencil className="h-3 w-3" /> Edit
              </button>
              <button
                type="button"
                onClick={() => setViewMode("preview")}
                className={`inline-flex items-center gap-1 rounded px-2.5 py-1 text-[11px] font-medium ${
                  viewMode === "preview" ? "bg-white text-slate-900 shadow-sm" : "text-slate-600"
                }`}
              >
                <Eye className="h-3 w-3" /> Preview
              </button>
            </div>
          </div>

          {viewMode === "edit" ? (
            <div className="rounded-lg border bg-white overflow-hidden">
              <ReactQuill
                theme="snow"
                modules={QUILL_MODULES}
                value={bodyHtml}
                onChange={(val) => {
                  setBodyHtml(val);
                  setManualEmailEdited(true);
                }}
                className="min-h-[210px]"
              />
            </div>
          ) : (
            <div className="rounded-lg border bg-white p-4 space-y-2 text-xs">
              <div className="border-b pb-2 space-y-1 text-slate-600">
                <div>
                  <strong>To:</strong> {recipientEmail || "—"}
                  {ccEmails.trim() && (
                    <span className="ml-3">
                      <strong>CC:</strong> {ccEmails}
                    </span>
                  )}
                </div>
                <div>
                  <strong>Subject:</strong> <span className="text-slate-900 font-semibold">{subject}</span>
                </div>
              </div>
              <div
                className="prose prose-sm max-w-none text-slate-800 pt-1"
                dangerouslySetInnerHTML={{ __html: bodyHtml }}
              />
            </div>
          )}

          <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={sendEmailAlert}
              onChange={(e) => setSendEmailAlert(e.target.checked)}
            />
            Send this point-by-point email to <strong>{recipientEmail || "vendor"}</strong> upon submitting
          </label>
        </div>

        <DialogFooter className="gap-2">
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            type="button"
            className={modeMeta.btnClass}
            disabled={!canSubmit || isSubmitting}
            onClick={() => {
              const first = selectedItems[0];
              onSubmit({
                action: mode,
                approvalNotes: overallSummary.trim() || undefined,
                flaggedItems: selectedItems.map((it) => ({
                  questionId: it.id,
                  reason: it.reason.trim() || defaultReasonForMode(mode, it.answer),
                  severity: it.severity,
                  dueDate: it.dueDate,
                  vendorAnswer: it.answer,
                  vendorSubstantiation: it.substantiation,
                })),
                followupQuestionId: first?.id || "NIS2-01",
                followupSeverity: first?.severity || "High",
                followupDueDate: first?.dueDate || defaultDue,
                followupNote: first?.reason || plainNote.slice(0, 950),
                recipientEmail: recipientEmail.trim(),
                ccEmails: ccEmails.trim(),
                emailSubject: subject.trim(),
                emailBodyHtml: bodyHtml,
                sendEmailAlert,
              });
            }}
          >
            <Send className="h-3.5 w-3.5 mr-1.5" />
            {isSubmitting ? "Submitting…" : modeMeta.btnLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
