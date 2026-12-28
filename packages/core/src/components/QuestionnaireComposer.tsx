import React, { useMemo, useRef, useState } from "react";
import { trpc } from "@/lib/trpc";
import { Button } from "@complianceos/ui/ui/button";
import { Input } from "@complianceos/ui/ui/input";
import { Label } from "@complianceos/ui/ui/label";
import { Badge } from "@complianceos/ui/ui/badge";
import { Textarea } from "@complianceos/ui/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@complianceos/ui/ui/dialog";
import {
  BookOpen,
  Check,
  ChevronDown,
  ChevronUp,
  FileSpreadsheet,
  FolderPlus,
  Layers,
  Pencil,
  Plus,
  RotateCcw,
  Save,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { toast } from "sonner";

export type ComposerQuestion = {
  id: string;
  domain: string;
  framework: string;
  question: string;
  required: boolean;
};

export type ExchangePackItem = {
  id: string;
  label: string;
  description: string;
  standardSource: string;
  licenseName: string;
  attribution: string;
  originType: "open_standard" | "imported" | "custom" | "assessment_template";
  isWorkspaceOwned: boolean;
  paidOnly: boolean;
  questionCount: number;
  questions: ComposerQuestion[];
};

export type QuestionBankItem = ComposerQuestion & {
  standardSource: string;
  licenseName: string;
};

interface QuestionnaireComposerProps {
  clientId: number;
  paidBuyer: boolean;
  packs: ExchangePackItem[];
  questionBank: QuestionBankItem[];
  selectedPackId: string;
  onSelectPack: (packId: string) => void;
  draftQuestions: ComposerQuestion[];
  onChangeDraftQuestions: (questions: ComposerQuestion[]) => void;
  isModified: boolean;
  onResetToPack: () => void;
  onPacksChanged: () => void;
  importedMeta: { filename: string; detectedSource: string; detectedSheet: string; sanitizedCount: number } | null;
  onImportedMetaChange: (
    meta: { filename: string; detectedSource: string; detectedSheet: string; sanitizedCount: number } | null
  ) => void;
}

function originBadgeClass(origin: ExchangePackItem["originType"]): string {
  switch (origin) {
    case "imported":
      return "bg-violet-100 text-violet-800 border-violet-200";
    case "custom":
      return "bg-indigo-100 text-indigo-800 border-indigo-200";
    case "assessment_template":
      return "bg-amber-100 text-amber-800 border-amber-200";
    default:
      return "bg-emerald-100 text-emerald-800 border-emerald-200";
  }
}

export default function QuestionnaireComposer({
  clientId,
  paidBuyer,
  packs,
  questionBank,
  selectedPackId,
  onSelectPack,
  draftQuestions,
  onChangeDraftQuestions,
  isModified,
  onResetToPack,
  onPacksChanged,
  importedMeta,
  onImportedMetaChange,
}: QuestionnaireComposerProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [packFilter, setPackFilter] = useState<"all" | "open_standard" | "workspace" | "assessment_template">("all");
  const [packLibraryCollapsed, setPackLibraryCollapsed] = useState(false);
  const [isDragging, setIsDragging] = useState(false);

  // Composer search & panels
  const [questionSearch, setQuestionSearch] = useState("");
  const [showComposerList, setShowComposerList] = useState(true);
  const [expandAllQuestions, setExpandAllQuestions] = useState(false);
  const [showBankDrawer, setShowBankDrawer] = useState(false);
  const [bankSearch, setBankSearch] = useState("");
  const [bankStandardFilter, setBankStandardFilter] = useState("all");
  const [bankCategoryFilter, setBankCategoryFilter] = useState("all");

  // Clean-Room Framework Generator panel
  const [showFrameworkGen, setShowFrameworkGen] = useState(false);
  const [selectedGenFramework, setSelectedGenFramework] = useState("");
  const [genMode, setGenMode] = useState<"replace" | "append">("replace");

  const frameworksQuery = trpc.questionnaireExchange.listWorkspaceFrameworks.useQuery(
    { clientId },
    { enabled: showFrameworkGen && Number.isFinite(clientId) && clientId > 0 }
  );

  const generateFromFwMutation = trpc.questionnaireExchange.generateFromFrameworkControls.useMutation({
    onSuccess: (res) => {
      if (genMode === "append") {
        const existing = new Set(draftQuestions.map((q) => q.id));
        const fresh = res.questions.filter((q: ComposerQuestion) => !existing.has(q.id));
        onChangeDraftQuestions([...draftQuestions, ...fresh]);
        toast.success(`Appended ${fresh.length} clean-room questions mapped to ${res.framework}`);
      } else {
        onChangeDraftQuestions(res.questions);
        toast.success(`Generated ${res.count} clean-room questions mapped to ${res.framework}`);
      }
      setShowFrameworkGen(false);
    },
    onError: (err) => toast.error(err.message),
  });

  // Add custom question inline form
  const [showAddForm, setShowAddForm] = useState(false);
  const [newQId, setNewQId] = useState("");
  const [newQDomain, setNewQDomain] = useState("");
  const [newQFramework, setNewQFramework] = useState("");
  const [newQText, setNewQText] = useState("");
  const [newQRequired, setNewQRequired] = useState(true);

  // Inline edit state
  const [editingIdx, setEditingIdx] = useState<number | null>(null);
  const [editDraft, setEditDraft] = useState<ComposerQuestion | null>(null);

  // Save as reusable pack state
  const [showSavePackBar, setShowSavePackBar] = useState(false);
  const [showImportSaveDialog, setShowImportSaveDialog] = useState(false);
  const [savePackLabel, setSavePackLabel] = useState("");
  const [savePackDesc, setSavePackDesc] = useState("");

  const importMutation = trpc.questionnaireExchange.importQuestionnaireFile.useMutation({
    onSuccess: (res, vars) => {
      onChangeDraftQuestions(res.questions);
      onImportedMetaChange({
        filename: vars.filename,
        detectedSource: res.detectedSource,
        detectedSheet: res.detectedSheet,
        sanitizedCount: res.sanitizedCount,
      });
      setSavePackLabel(vars.filename.replace(/\.[^.]+$/, ""));
      setSavePackDesc("");
      setShowImportSaveDialog(true);
    },
    onError: (err) => toast.error(err.message),
  });

  const savePackMutation = trpc.questionnaireExchange.saveCustomPack.useMutation({
    onSuccess: (res) => {
      toast.success(`Saved "${savePackLabel.trim() || "Imported Pack"}" (${res.questionCount} questions) to database!`);
      setShowSavePackBar(false);
      setShowImportSaveDialog(false);
      setSavePackLabel("");
      setSavePackDesc("");
      onImportedMetaChange(null);
      onPacksChanged();
      onSelectPack(res.packKey);
      setPackLibraryCollapsed(true);
      setShowComposerList(true);
      setTimeout(() => {
        document
          .getElementById("composer-questions-panel")
          ?.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 60);
    },
    onError: (err) => toast.error(err.message),
  });

  const deletePackMutation = trpc.questionnaireExchange.deleteCustomPack.useMutation({
    onSuccess: () => {
      toast.success("Custom pack removed from workspace library");
      onPacksChanged();
      onSelectPack("mvsp_official");
    },
    onError: (err) => toast.error(err.message),
  });

  const handleFileUpload = (file: File | undefined | null) => {
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      toast.error("File exceeds 10MB limit.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || "");
      const base64 = result.includes(",") ? result.split(",")[1] : result;
      importMutation.mutate({
        clientId,
        filename: file.name,
        fileBase64: base64,
      });
    };
    reader.readAsDataURL(file);
  };

  const filteredPacks = useMemo(() => {
    return packs.filter((p) => {
      if (packFilter === "all") return true;
      if (packFilter === "open_standard") return p.originType === "open_standard";
      if (packFilter === "workspace") return p.originType === "imported" || p.originType === "custom";
      return p.originType === "assessment_template";
    });
  }, [packs, packFilter]);

  const selectedPack = useMemo(
    () => packs.find((p) => p.id === selectedPackId) ?? packs[0],
    [packs, selectedPackId]
  );

  const existingIds = useMemo(() => new Set(draftQuestions.map((q) => q.id)), [draftQuestions]);

  const filteredDraftQuestions = useMemo(() => {
    const term = questionSearch.trim().toLowerCase();
    return draftQuestions
      .map((q, idx) => ({ q, idx }))
      .filter(({ q }) => {
        if (!term) return true;
        return (
          q.id.toLowerCase().includes(term) ||
          q.domain.toLowerCase().includes(term) ||
          q.framework.toLowerCase().includes(term) ||
          q.question.toLowerCase().includes(term)
        );
      });
  }, [draftQuestions, questionSearch]);

  const bankStandards = useMemo(() => {
    const set = new Set<string>();
    for (const b of questionBank) set.add(b.standardSource);
    return Array.from(set).sort();
  }, [questionBank]);

  const bankCategories = useMemo(() => {
    const set = new Set<string>();
    for (const b of questionBank) {
      if (bankStandardFilter !== "all" && b.standardSource !== bankStandardFilter) continue;
      if (b.domain) set.add(b.domain);
    }
    return Array.from(set).sort();
  }, [questionBank, bankStandardFilter]);

  const filteredBank = useMemo(() => {
    const term = bankSearch.trim().toLowerCase();
    return questionBank.filter((b) => {
      if (bankStandardFilter !== "all" && b.standardSource !== bankStandardFilter) return false;
      if (bankCategoryFilter !== "all" && b.domain !== bankCategoryFilter) return false;
      if (!term) return true;
      return (
        b.id.toLowerCase().includes(term) ||
        b.domain.toLowerCase().includes(term) ||
        b.framework.toLowerCase().includes(term) ||
        b.question.toLowerCase().includes(term)
      );
    });
  }, [questionBank, bankSearch, bankStandardFilter, bankCategoryFilter]);

  const handleAddCustomQuestion = () => {
    const text = newQText.trim();
    if (text.length < 6) {
      toast.error("Please enter a question (at least 6 characters).");
      return;
    }
    const cleanId =
      (newQId.trim() || `CUST-${String(draftQuestions.length + 1).padStart(2, "0")}`)
        .replace(/[^A-Za-z0-9_-]+/g, "-")
        .slice(0, 32);
    if (existingIds.has(cleanId)) {
      toast.error(`Question ID "${cleanId}" already exists in this questionnaire.`);
      return;
    }
    const item: ComposerQuestion = {
      id: cleanId,
      domain: newQDomain.trim() || "Custom Security Control",
      framework: newQFramework.trim() || "Custom",
      question: text,
      required: newQRequired,
    };
    onChangeDraftQuestions([...draftQuestions, item]);
    setNewQId("");
    setNewQDomain("");
    setNewQFramework("");
    setNewQText("");
    setShowAddForm(false);
    toast.success(`Added question ${item.id}`);
  };

  const handleAddFromBank = (b: QuestionBankItem) => {
    if (existingIds.has(b.id)) return;
    onChangeDraftQuestions([
      ...draftQuestions,
      {
        id: b.id,
        domain: b.domain,
        framework: b.framework,
        question: b.question,
        required: b.required,
      },
    ]);
    toast.success(`Added ${b.id} from Question Bank`);
  };

  const handleRemoveQuestion = (idx: number) => {
    const removed = draftQuestions[idx];
    const next = draftQuestions.filter((_, i) => i !== idx);
    onChangeDraftQuestions(next);
    if (editingIdx === idx) {
      setEditingIdx(null);
      setEditDraft(null);
    }
    toast.info(`Removed ${removed.id}`);
  };

  const handleSaveEdit = () => {
    if (editingIdx === null || !editDraft) return;
    if (editDraft.question.trim().length < 6) {
      toast.error("Question text must be at least 6 characters.");
      return;
    }
    const cleanId = editDraft.id.trim().replace(/[^A-Za-z0-9_-]+/g, "-").slice(0, 32);
    if (!cleanId) {
      toast.error("Question ID is required.");
      return;
    }
    const next = [...draftQuestions];
    next[editingIdx] = {
      ...editDraft,
      id: cleanId,
      domain: editDraft.domain.trim() || "General Security",
      framework: editDraft.framework.trim() || "Custom",
      question: editDraft.question.trim(),
    };
    onChangeDraftQuestions(next);
    setEditingIdx(null);
    setEditDraft(null);
    toast.success(`Updated ${cleanId}`);
  };

  return (
    <div className="space-y-5">
      {/* ================= STEP 2: PACK LIBRARY & BRING-YOUR-OWN IMPORTER ================= */}
      <div className="rounded-xl border-2 border-violet-200 bg-white shadow-sm overflow-hidden">
        <div className="bg-gradient-to-r from-violet-600 to-indigo-600 px-4 py-2.5 text-white flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => setPackLibraryCollapsed((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#001A33] hover:bg-[#002B52] text-white px-2.5 py-1.5 text-xs font-semibold shadow-sm transition shrink-0"
              title={packLibraryCollapsed ? "Expand pack library" : "Collapse pack library"}
            >
              {packLibraryCollapsed ? (
                <>
                  <ChevronDown className="h-4 w-4 text-emerald-300" />
                  Show Packs ({packs.length})
                </>
              ) : (
                <>
                  <ChevronUp className="h-4 w-4 text-emerald-300" />
                  Collapse Packs
                </>
              )}
            </button>
            <span className="w-6 h-6 rounded-full bg-white text-violet-700 font-extrabold text-xs flex items-center justify-center shadow-sm shrink-0">
              2
            </span>
            <div>
              <div className="text-sm font-bold tracking-tight flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5">
                  <Layers className="h-4 w-4 text-violet-200" />
                  Step 2 &middot; Choose a Database Pack or Import Your Own Questionnaire
                </span>
                {packLibraryCollapsed && (
                  <span className="inline-flex items-center rounded-full bg-white text-violet-900 px-2.5 py-0.5 text-xs font-bold shadow-sm">
                    Selected: {importedMeta ? importedMeta.filename : selectedPack?.label || selectedPackId} ({draftQuestions.length} Qs)
                  </span>
                )}
              </div>
              {!packLibraryCollapsed && (
                <p className="text-[11px] text-violet-100 mt-0.5">
                  Start from an open-standard pack, one of your Assessment Templates, or upload your own CSA CAIQ / SIG / Excel / CSV / JSON workbook.
                </p>
              )}
            </div>
          </div>
          {!packLibraryCollapsed && (
          <div className="flex items-center gap-1 rounded-lg bg-black/20 border border-white/20 p-1 text-xs">
            {(
              [
                { key: "all", label: "All" },
                { key: "open_standard", label: "Open Standards" },
                { key: "workspace", label: "My Imported / Custom" },
                { key: "assessment_template", label: "Templates" },
              ] as const
            ).map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setPackFilter(tab.key)}
                className={`px-3 py-1.5 rounded-md font-semibold transition ${
                  packFilter === tab.key
                    ? "bg-white text-violet-800 shadow-sm"
                    : "text-white/90 hover:bg-white/15"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
          )}
        </div>

        {/* Pack Cards + Upload Dropzone Grid */}
        {!packLibraryCollapsed && (
        <div className="p-4 bg-violet-50/15">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {/* Import Your Own Questionnaire Card */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              handleFileUpload(e.dataTransfer.files?.[0]);
            }}
            onClick={() => fileInputRef.current?.click()}
            className={`group cursor-pointer rounded-xl border-2 border-dashed p-3.5 transition flex flex-col justify-between ${
              isDragging
                ? "border-indigo-500 bg-indigo-50/70"
                : "border-indigo-200 bg-gradient-to-br from-indigo-50/40 via-white to-violet-50/40 hover:border-indigo-400 hover:shadow-sm"
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.xls,.csv,.txt,.json"
              className="hidden"
              onChange={(e) => {
                handleFileUpload(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-700">
                  <Upload className="h-4 w-4" />
                  {importMutation.isPending ? "Parsing Workbook…" : "Import Your Own Questionnaire"}
                </span>
                <Badge variant="outline" className="text-[10px] border-indigo-200 text-indigo-700 bg-white">
                  BYO License
                </Badge>
              </div>
              <p className="text-[11px] text-slate-600 leading-relaxed">
                Drop or browse your own <strong>CSA CAIQ v4</strong>, <strong>SIG</strong>, <strong>HECVAT</strong>, or
                custom spreadsheet (<code>.xlsx</code>, <code>.csv</code>, <code>.json</code>). Auto-parsed &amp;
                sanitized for Zero-Trust signing.
              </p>
            </div>
            <div className="mt-2.5 flex items-center gap-1.5 text-[11px] font-medium text-indigo-600 group-hover:text-indigo-800">
              <FileSpreadsheet className="h-3.5 w-3.5" />
              Click to upload or drag &amp; drop file
            </div>
          </div>

          {/* Database Pack Cards */}
          {filteredPacks.map((pack) => {
            const locked = pack.paidOnly && !paidBuyer;
            const selected = !importedMeta && selectedPackId === pack.id;
            const isImported = pack.originType === "imported" || pack.originType === "custom";
            return (
              <div
                key={pack.id}
                onClick={() => {
                  if (locked) {
                    toast.error("This compliance pack requires an Enterprise license.");
                    return;
                  }
                  onImportedMetaChange(null);
                  onSelectPack(pack.id);
                  setPackLibraryCollapsed(true);
                  setShowComposerList(true);
                  setTimeout(() => {
                    document
                      .getElementById("composer-questions-panel")
                      ?.scrollIntoView({ behavior: "smooth", block: "start" });
                  }, 60);
                }}
                className={`relative rounded-xl border p-3.5 transition flex flex-col justify-between ${
                  locked
                    ? "opacity-60 cursor-not-allowed bg-slate-50 border-slate-200"
                    : selected
                      ? isImported
                        ? "cursor-pointer border-violet-600 ring-2 ring-violet-600/25 bg-violet-50/80 shadow-sm"
                        : "cursor-pointer border-indigo-600 ring-2 ring-indigo-600/20 bg-indigo-50/30 shadow-sm"
                      : isImported
                        ? "cursor-pointer border-violet-200 bg-gradient-to-br from-violet-50/60 via-white to-purple-50/40 hover:border-violet-300 hover:shadow-sm"
                        : "cursor-pointer border-slate-200 bg-white hover:border-slate-300 hover:shadow-sm"
                }`}
              >
                <div className="space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="text-xs font-semibold text-slate-900 leading-snug pr-2">
                      {pack.label}
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <Badge
                        className={
                          pack.questionCount >= 40
                            ? "bg-indigo-700 text-white hover:bg-indigo-700 text-[10px]"
                            : pack.questionCount >= 20
                              ? "bg-slate-100 text-slate-700 hover:bg-slate-100 text-[10px]"
                              : "bg-amber-100 text-amber-900 hover:bg-amber-100 text-[10px]"
                        }
                      >
                        {pack.questionCount >= 40
                          ? "Deep"
                          : pack.questionCount >= 20
                            ? "Baseline"
                            : "Quick Screen"}
                      </Badge>
                      <Badge variant="secondary" className="text-[10px] font-mono">
                        {pack.questionCount} Qs
                      </Badge>
                    </div>
                  </div>
                  <p className="text-[11px] text-slate-600 line-clamp-2 leading-relaxed">
                    {pack.description}
                  </p>
                </div>

                <div className="mt-2.5 pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
                  <span
                    className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-medium ${originBadgeClass(
                      pack.originType
                    )}`}
                  >
                    {pack.licenseName}
                  </span>
                  <div className="flex items-center gap-1">
                    {selected && (
                      <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-indigo-700">
                        <Check className="h-3 w-3" /> Selected
                      </span>
                    )}
                    {locked && (
                      <span className="text-[10px] font-semibold text-amber-700">Enterprise</span>
                    )}
                    {pack.isWorkspaceOwned && (
                      <button
                        type="button"
                        title="Delete custom pack"
                        onClick={(e) => {
                          e.stopPropagation();
                          deletePackMutation.mutate({ clientId, packKey: pack.id });
                        }}
                        className="p-1 rounded text-slate-400 hover:text-red-600 hover:bg-red-50 transition"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
        </div>
        )}

        {/* Clean Rename & Save Dialog — opens immediately on file import */}
        <Dialog open={showImportSaveDialog} onOpenChange={setShowImportSaveDialog}>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2 text-base">
                <FileSpreadsheet className="h-4 w-4 text-emerald-600" />
                Save Imported Questionnaire
              </DialogTitle>
              <DialogDescription className="text-xs">
                Parsed <strong>{draftQuestions.length} questions</strong> from{" "}
                <span className="font-mono">{importedMeta?.filename}</span>
                {importedMeta?.detectedSheet ? ` (Sheet: ${importedMeta.detectedSheet})` : ""}. Rename it if you like and
                save it to your database so it&rsquo;s ready to select anytime.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-3 py-2">
              <div className="space-y-1.5">
                <Label htmlFor="import-pack-name" className="text-xs font-semibold">
                  Questionnaire Name
                </Label>
                <Input
                  id="import-pack-name"
                  autoFocus
                  value={savePackLabel}
                  onChange={(e) => setSavePackLabel(e.target.value)}
                  placeholder="e.g. CSA CAIQ v4.1"
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && savePackLabel.trim() && draftQuestions.length > 0 && !savePackMutation.isPending) {
                      e.preventDefault();
                      savePackMutation.mutate({
                        clientId,
                        label: savePackLabel.trim(),
                        standardSource: importedMeta?.detectedSource || "Custom Pack",
                        originType: "imported",
                        questions: draftQuestions,
                      });
                    }
                  }}
                />
              </div>
            </div>
            <DialogFooter className="gap-2 sm:gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setShowImportSaveDialog(false)}
                disabled={savePackMutation.isPending}
              >
                Cancel
              </Button>
              <Button
                type="button"
                size="sm"
                className="bg-emerald-600 hover:bg-emerald-700 text-white"
                disabled={!savePackLabel.trim() || draftQuestions.length === 0 || savePackMutation.isPending}
                onClick={() =>
                  savePackMutation.mutate({
                    clientId,
                    label: savePackLabel.trim(),
                    standardSource: importedMeta?.detectedSource || "Custom Pack",
                    originType: "imported",
                    questions: draftQuestions,
                  })
                }
              >
                <Save className="h-3.5 w-3.5 mr-1.5" />
                {savePackMutation.isPending ? "Saving…" : "Save to Database"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>

      {/* ================= STEP 3: INTERACTIVE QUESTION COMPOSER ================= */}
      <div className="rounded-xl border-2 border-emerald-200 bg-white shadow-sm overflow-hidden">
        {/* Step 3 Coloured Header */}
        <div className="bg-gradient-to-r from-emerald-600 to-teal-600 px-4 py-2.5 text-white flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="w-6 h-6 rounded-full bg-white text-emerald-700 font-extrabold text-xs flex items-center justify-center shadow-sm shrink-0">
              3
            </span>
            <button
              type="button"
              onClick={() => setShowComposerList((v) => !v)}
              className="inline-flex items-center gap-1.5 text-sm font-bold tracking-tight text-white hover:text-emerald-100"
            >
              {showComposerList ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
              Step 3 &middot; Review &amp; Customize Questions
            </button>
          </div>
          <div className="flex items-center gap-2">
            <Badge className="bg-white text-emerald-800 hover:bg-white text-xs font-extrabold font-mono shadow-sm">
              {draftQuestions.length} Question{draftQuestions.length === 1 ? "" : "s"} Ready
            </Badge>
            {(isModified || importedMeta) && (
              <Badge className="text-[11px] bg-amber-300 text-amber-950 hover:bg-amber-300 font-semibold">
                {importedMeta ? "Imported Draft" : "Customized"}
              </Badge>
            )}
          </div>
        </div>

        {/* Composer Action Toolbar */}
        <div className="bg-emerald-50/50 border-b border-emerald-200 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-medium text-emerald-950">
            Edit, remove, or add questions before signing &amp; sending in Step 4 below.
          </span>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-8 text-xs border-emerald-200 text-emerald-800 hover:bg-emerald-50"
              disabled={!paidBuyer}
              title={!paidBuyer ? "Enterprise feature: generate clean-room questions from any framework" : undefined}
              onClick={() => {
                setShowFrameworkGen((v) => !v);
                setShowBankDrawer(false);
                setShowAddForm(false);
              }}
            >
              <Sparkles className="h-3.5 w-3.5 mr-1.5 text-emerald-600" />
              Generate from Framework
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-8 text-xs"
              onClick={() => {
                setShowBankDrawer((v) => !v);
                setShowAddForm(false);
                setShowFrameworkGen(false);
              }}
            >
              <BookOpen className="h-3.5 w-3.5 mr-1.5 text-indigo-600" />
              Add from Question Bank ({questionBank.length})
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-8 text-xs"
              onClick={() => {
                setShowAddForm((v) => !v);
                setShowBankDrawer(false);
              }}
            >
              <Plus className="h-3.5 w-3.5 mr-1.5 text-emerald-600" />
              New Question
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-8 text-xs border-indigo-200 text-indigo-700 hover:bg-indigo-50"
              disabled={draftQuestions.length === 0}
              onClick={() => {
                setShowSavePackBar((v) => !v);
                if (!savePackLabel && selectedPack) {
                  setSavePackLabel(`${selectedPack.label} (Tailored)`);
                }
              }}
            >
              <FolderPlus className="h-3.5 w-3.5 mr-1.5" />
              Save as Pack
            </Button>
            {(isModified || importedMeta) && (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="h-8 text-xs text-slate-600"
                onClick={() => {
                  onImportedMetaChange(null);
                  onResetToPack();
                }}
              >
                <RotateCcw className="h-3.5 w-3.5 mr-1" /> Reset
              </Button>
            )}
          </div>
        </div>

        {/* Save as Reusable Pack Inline Bar */}
        {showSavePackBar && (
          <div id="composer-save-pack-bar" className="bg-indigo-50/80 border-b border-indigo-200 px-4 py-3 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-indigo-950">
                Save Current {draftQuestions.length} Questions as a Reusable Workspace Pack
              </span>
              <button
                type="button"
                onClick={() => setShowSavePackBar(false)}
                className="text-slate-500 hover:text-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
              <Input
                className="h-8 text-xs bg-white"
                placeholder="Pack Name (e.g. Our CSA CAIQ v4 Cloud Pack)"
                value={savePackLabel}
                onChange={(e) => setSavePackLabel(e.target.value)}
              />
              <Input
                className="h-8 text-xs bg-white"
                placeholder="Short description (optional)"
                value={savePackDesc}
                onChange={(e) => setSavePackDesc(e.target.value)}
              />
              <Button
                type="button"
                size="sm"
                className="h-8 text-xs bg-indigo-600 hover:bg-indigo-700"
                disabled={!savePackLabel.trim() || draftQuestions.length === 0 || savePackMutation.isPending}
                onClick={() =>
                  savePackMutation.mutate({
                    clientId,
                    label: savePackLabel.trim(),
                    description: savePackDesc.trim() || undefined,
                    standardSource: importedMeta?.detectedSource || "Custom Pack",
                    originType: importedMeta ? "imported" : "custom",
                    questions: draftQuestions,
                  })
                }
              >
                <Save className="h-3.5 w-3.5 mr-1.5" />
                {savePackMutation.isPending ? "Saving…" : "Save to Database"}
              </Button>
            </div>
          </div>
        )}

        {/* Add New Custom Question Inline Form */}
        {showAddForm && (
          <div className="bg-emerald-50/70 border-b border-emerald-200 px-4 py-3 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-emerald-950">Add a Custom Security Question</span>
              <button
                type="button"
                onClick={() => setShowAddForm(false)}
                className="text-slate-500 hover:text-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
              <Input
                className="h-8 text-xs bg-white font-mono"
                placeholder={`Code (default: CUST-${String(draftQuestions.length + 1).padStart(2, "0")})`}
                value={newQId}
                onChange={(e) => setNewQId(e.target.value)}
              />
              <Input
                className="h-8 text-xs bg-white"
                placeholder="Domain (e.g. Access Control & MFA)"
                value={newQDomain}
                onChange={(e) => setNewQDomain(e.target.value)}
              />
              <Input
                className="h-8 text-xs bg-white"
                placeholder="Standard / Ref (e.g. NIS2 Art. 21 / Custom)"
                value={newQFramework}
                onChange={(e) => setNewQFramework(e.target.value)}
              />
            </div>
            <Textarea
              rows={2}
              className="text-xs bg-white"
              placeholder="Write your plain-text security question (no HTML/scripts/external URLs)…"
              value={newQText}
              onChange={(e) => setNewQText(e.target.value)}
            />
            <div className="flex items-center justify-between">
              <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={newQRequired}
                  onChange={(e) => setNewQRequired(e.target.checked)}
                />
                Required question
              </label>
              <Button
                type="button"
                size="sm"
                className="h-8 text-xs bg-emerald-600 hover:bg-emerald-700"
                onClick={handleAddCustomQuestion}
              >
                <Plus className="h-3.5 w-3.5 mr-1" /> Add Question
              </Button>
            </div>
          </div>
        )}

        {/* Clean-Room Framework-to-Questionnaire Generator */}
        {showFrameworkGen && (
          <div className="bg-emerald-50/70 border-b border-emerald-200 px-4 py-3 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="text-xs font-semibold text-emerald-950 flex items-center gap-1.5">
                  <Sparkles className="h-3.5 w-3.5 text-emerald-600" />
                  Generate Clean-Room Supplier Questionnaire from Framework Controls
                </div>
                <p className="text-[11px] text-emerald-900/80 mt-0.5">
                  Synthesizes original supplier-facing questions mapped to your framework&apos;s control topics (never
                  copies copyrighted ISO/IEC clause text verbatim).
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowFrameworkGen(false)}
                className="text-slate-500 hover:text-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                className="h-8 rounded-md border bg-white px-2.5 text-xs min-w-[240px]"
                value={selectedGenFramework}
                onChange={(e) => setSelectedGenFramework(e.target.value)}
              >
                <option value="">
                  {frameworksQuery.isLoading ? "Loading workspace frameworks…" : "Select a framework…"}
                </option>
                {(frameworksQuery.data?.frameworks || []).map((f: any) => (
                  <option key={f.framework} value={f.framework}>
                    {f.framework} ({f.controlCount} controls)
                  </option>
                ))}
              </select>
              <select
                className="h-8 rounded-md border bg-white px-2.5 text-xs"
                value={genMode}
                onChange={(e) => setGenMode(e.target.value as "replace" | "append")}
              >
                <option value="replace">Replace current draft</option>
                <option value="append">Append to current draft</option>
              </select>
              <Button
                type="button"
                size="sm"
                className="h-8 text-xs bg-emerald-600 hover:bg-emerald-700"
                disabled={!selectedGenFramework || generateFromFwMutation.isPending}
                onClick={() =>
                  generateFromFwMutation.mutate({
                    clientId,
                    framework: selectedGenFramework,
                    maxQuestions: 150,
                  })
                }
              >
                {generateFromFwMutation.isPending ? "Generating…" : "Generate Questions"}
              </Button>
            </div>
          </div>
        )}

        {/* Searchable Database Question Bank Drawer */}
        {showBankDrawer && (
          <div className="bg-indigo-50/50 border-b border-indigo-200 px-4 py-3 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-indigo-950 flex items-center gap-1.5">
                <BookOpen className="h-3.5 w-3.5 text-indigo-600" />
                Database Question Bank — Open Standards &amp; Workspace Library
              </span>
              <button
                type="button"
                onClick={() => setShowBankDrawer(false)}
                className="text-slate-500 hover:text-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-2.5" />
                <Input
                  className="h-8 pl-8 text-xs bg-white"
                  placeholder="Search bank by keyword, domain, or control code…"
                  value={bankSearch}
                  onChange={(e) => setBankSearch(e.target.value)}
                />
              </div>
              <select
                className="h-8 rounded-md border bg-white px-2.5 text-xs"
                value={bankStandardFilter}
                onChange={(e) => {
                  setBankStandardFilter(e.target.value);
                  setBankCategoryFilter("all");
                }}
              >
                <option value="all">All Standards ({questionBank.length})</option>
                {bankStandards.map((std) => (
                  <option key={std} value={std}>
                    {std}
                  </option>
                ))}
              </select>
              <select
                className="h-8 rounded-md border bg-white px-2.5 text-xs max-w-[200px]"
                value={bankCategoryFilter}
                onChange={(e) => setBankCategoryFilter(e.target.value)}
              >
                <option value="all">All Categories ({bankCategories.length})</option>
                {bankCategories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
              {filteredBank.some((b) => !existingIds.has(b.id)) && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-8 text-xs bg-white border-indigo-300 text-indigo-700"
                  onClick={() => {
                    const toAdd = filteredBank
                      .filter((b) => !existingIds.has(b.id))
                      .map((b) => ({
                        id: b.id,
                        domain: b.domain,
                        framework: b.framework,
                        question: b.question,
                        required: b.required,
                      }));
                    if (toAdd.length === 0) return;
                    onChangeDraftQuestions([...draftQuestions, ...toAdd]);
                    toast.success(`Added ${toAdd.length} question(s) from Question Bank`);
                  }}
                >
                  <Plus className="h-3.5 w-3.5 mr-1" />
                  Add All Matching ({filteredBank.filter((b) => !existingIds.has(b.id)).length})
                </Button>
              )}
            </div>
            <div className="max-h-56 overflow-y-auto space-y-1.5 pr-1">
              {filteredBank.length === 0 ? (
                <div className="text-xs text-slate-500 py-4 text-center">No matching questions in bank.</div>
              ) : (
                filteredBank.map((b) => {
                  const alreadyIn = existingIds.has(b.id);
                  return (
                    <div
                      key={`${b.standardSource}-${b.id}`}
                      className="rounded-lg border bg-white px-3 py-2 flex items-start justify-between gap-3 text-xs"
                    >
                      <div className="space-y-0.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-mono font-semibold text-indigo-700">{b.id}</span>
                          <span className="font-medium text-slate-800">{b.domain}</span>
                          <Badge variant="outline" className="text-[10px]">
                            {b.standardSource}
                          </Badge>
                        </div>
                        <p className="text-slate-600">{b.question}</p>
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        variant={alreadyIn ? "secondary" : "outline"}
                        disabled={alreadyIn}
                        className="h-7 text-[11px] shrink-0"
                        onClick={() => handleAddFromBank(b)}
                      >
                        {alreadyIn ? (
                          <>
                            <Check className="h-3 w-3 mr-1" /> Added
                          </>
                        ) : (
                          <>
                            <Plus className="h-3 w-3 mr-1" /> Add
                          </>
                        )}
                      </Button>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}

        {/* Active Questions List */}
        {showComposerList && (
          <div id="composer-questions-panel" className="p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl bg-indigo-50 border-2 border-indigo-200 px-3.5 py-2.5 shadow-sm">
              <div className="relative flex-1 min-w-[220px] max-w-md">
                <Search className="h-4 w-4 text-indigo-600 absolute left-3 top-1/2 -translate-y-1/2" />
                <Input
                  className="h-9 pl-9 text-xs bg-white border-indigo-300 focus-visible:ring-indigo-500 font-medium"
                  placeholder="Filter outgoing questions…"
                  value={questionSearch}
                  onChange={(e) => setQuestionSearch(e.target.value)}
                />
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                {selectedPack && !importedMeta && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 border border-emerald-300 px-2.5 py-1 text-[11px] font-semibold text-emerald-900">
                    <ShieldCheck className="h-3.5 w-3.5 text-emerald-700" />
                    {selectedPack.attribution || selectedPack.licenseName}
                  </span>
                )}
                <span className="inline-flex items-center gap-1 rounded-full bg-indigo-600/10 border border-indigo-300 px-3 py-1 text-xs font-bold text-indigo-950">
                  Showing <span className="text-indigo-700">{filteredDraftQuestions.length}</span> of{" "}
                  <span className="text-indigo-700">{draftQuestions.length}</span>
                </span>
                {draftQuestions.length > 10 && (
                  <Button
                    type="button"
                    size="sm"
                    className="h-8 px-3.5 text-xs font-semibold bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm"
                    onClick={() => setExpandAllQuestions((v) => !v)}
                  >
                    {expandAllQuestions ? "Compact Scroll" : `Show All ${draftQuestions.length} Questions`}
                  </Button>
                )}
              </div>
            </div>

            {draftQuestions.length === 0 ? (
              <div className="rounded-lg border border-dashed border-slate-300 bg-white py-8 text-center text-xs text-slate-500">
                No questions selected. Pick a pack above, import a file, or add questions from the Question Bank.
              </div>
            ) : (
              <div className={expandAllQuestions ? "space-y-2" : "max-h-[600px] overflow-y-auto space-y-2 pr-1"}>
                {filteredDraftQuestions.map(({ q, idx }) => {
                  const isEditing = editingIdx === idx && editDraft !== null;
                  if (isEditing && editDraft) {
                    return (
                      <div
                        key={`${q.id}-${idx}`}
                        className="rounded-lg border-2 border-indigo-400 bg-white p-3 space-y-2 shadow-sm"
                      >
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                          <Input
                            className="h-8 text-xs font-mono"
                            value={editDraft.id}
                            onChange={(e) => setEditDraft({ ...editDraft, id: e.target.value })}
                            placeholder="ID"
                          />
                          <Input
                            className="h-8 text-xs"
                            value={editDraft.domain}
                            onChange={(e) => setEditDraft({ ...editDraft, domain: e.target.value })}
                            placeholder="Domain"
                          />
                          <Input
                            className="h-8 text-xs"
                            value={editDraft.framework}
                            onChange={(e) => setEditDraft({ ...editDraft, framework: e.target.value })}
                            placeholder="Framework"
                          />
                        </div>
                        <Textarea
                          rows={2}
                          className="text-xs"
                          value={editDraft.question}
                          onChange={(e) => setEditDraft({ ...editDraft, question: e.target.value })}
                        />
                        <div className="flex items-center justify-between">
                          <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={editDraft.required}
                              onChange={(e) => setEditDraft({ ...editDraft, required: e.target.checked })}
                            />
                            Required
                          </label>
                          <div className="flex items-center gap-1.5">
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              className="h-7 text-xs"
                              onClick={() => {
                                setEditingIdx(null);
                                setEditDraft(null);
                              }}
                            >
                              Cancel
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              className="h-7 text-xs bg-indigo-600 hover:bg-indigo-700"
                              onClick={handleSaveEdit}
                            >
                              <Check className="h-3.5 w-3.5 mr-1" /> Save Edit
                            </Button>
                          </div>
                        </div>
                      </div>
                    );
                  }

                  return (
                    <div
                      key={`${q.id}-${idx}`}
                      className="group rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 hover:border-indigo-200 transition flex items-start justify-between gap-3"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5 text-xs">
                          <span className="font-mono font-semibold text-indigo-700 bg-indigo-50 px-1.5 py-0.5 rounded">
                            {q.id}
                          </span>
                          <span className="font-medium text-slate-800">{q.domain}</span>
                          <span className="text-slate-400">·</span>
                          <span className="text-[11px] text-slate-500">{q.framework}</span>
                          {q.required && (
                            <Badge variant="outline" className="text-[9px] px-1.5 py-0 border-slate-200 text-slate-500">
                              Required
                            </Badge>
                          )}
                        </div>
                        <p className="text-xs text-slate-700 leading-relaxed">{q.question}</p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setEditingIdx(idx);
                            setEditDraft({ ...q });
                          }}
                          className="h-7 px-2 text-[11px] gap-1 text-slate-700 hover:text-indigo-700 hover:border-indigo-300"
                        >
                          <Pencil className="h-3 w-3" /> Edit
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => handleRemoveQuestion(idx)}
                          className="h-7 px-2 text-[11px] gap-1 text-slate-600 hover:text-red-700 hover:border-red-300 hover:bg-red-50"
                        >
                          <Trash2 className="h-3 w-3" /> Remove
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
