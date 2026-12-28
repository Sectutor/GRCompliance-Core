import { useState } from "react";
import { trpc } from "@/lib/trpc";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@complianceos/ui/ui/card";
import { Badge } from "@complianceos/ui/ui/badge";
import { Button } from "@complianceos/ui/ui/button";
import { Input } from "@complianceos/ui/ui/input";
import { Label } from "@complianceos/ui/ui/label";
import { Textarea } from "@complianceos/ui/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@complianceos/ui/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@complianceos/ui/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@complianceos/ui/ui/tabs";
import {
  AlertCircle,
  CheckCircle2,
  ClipboardList,
  Download,
  Loader2,
  MessageSquare,
  Plus,
  Send,
  Shuffle,
} from "lucide-react";
import { toast } from "sonner";

const POPULATION_LABELS: Record<string, string> = {
  new_hires: "New Hires (Onboarding)",
  terminated_leavers: "Terminated Leavers (Offboarding)",
  access_reviews: "Access Review Certifications",
  evidence_uploads: "Evidence & Change Artifacts",
};

const PBC_STATUS_STYLES: Record<string, string> = {
  open: "bg-amber-50 text-amber-800 border-amber-200",
  in_progress: "bg-blue-50 text-blue-800 border-blue-200",
  submitted: "bg-indigo-50 text-indigo-800 border-indigo-200",
  accepted: "bg-emerald-50 text-emerald-700 border-emerald-200",
  returned: "bg-rose-50 text-rose-700 border-rose-200",
};

export function AuditSamplingAndPbcPanel({ clientId }: { clientId: number }) {
  const [subTab, setSubTab] = useState<"sampling" | "pbc">("sampling");

  // Population Sampling state
  const [sampleTitle, setSampleTitle] = useState("Q1–Q4 SOC 2 Type II New Hire Sample");
  const [populationType, setPopulationType] = useState<"new_hires" | "terminated_leavers" | "access_reviews" | "evidence_uploads">("new_hires");
  const [sampleFramework, setSampleFramework] = useState("SOC 2 Type II");
  const [periodStart, setPeriodStart] = useState("2026-01-01");
  const [periodEnd, setPeriodEnd] = useState("2026-12-31");
  const [customSize, setCustomSize] = useState("");
  const [activeSampleId, setActiveSampleId] = useState<number | null>(null);

  // PBC Request state
  const [pbcTitle, setPbcTitle] = useState("");
  const [pbcControlCode, setPbcControlCode] = useState("");
  const [pbcFramework, setPbcFramework] = useState("SOC 2 Type II");
  const [pbcPriority, setPbcPriority] = useState<"critical" | "high" | "medium" | "low">("high");
  const [pbcDueDate, setPbcDueDate] = useState("");
  const [pbcAssignedTo, setPbcAssignedTo] = useState("");
  const [pbcDescription, setPbcDescription] = useState("");
  const [commentDrafts, setCommentDrafts] = useState<Record<number, string>>({});

  const { data: samples = [], refetch: refetchSamples, isLoading: loadingSamples } =
    trpc.auditorSampling.listSamples.useQuery({ clientId }, { enabled: clientId > 0 });

  const { data: pbcRequests = [], refetch: refetchPbc, isLoading: loadingPbc } =
    trpc.auditorSampling.listPbcRequests.useQuery({ clientId }, { enabled: clientId > 0 });

  const generateSample = trpc.auditorSampling.generateSample.useMutation({
    onSuccess: (res) => {
      toast.success(`Sampled ${res.sampleSize} items from population of ${res.populationSize}`);
      setActiveSampleId(res.id);
      refetchSamples();
    },
    onError: (err) => toast.error(err.message || "Failed to generate sample"),
  });

  const updateSampleItem = trpc.auditorSampling.updateSampleItem.useMutation({
    onSuccess: () => {
      toast.success("Updated sample test result");
      refetchSamples();
    },
    onError: (err) => toast.error(err.message || "Failed to update sample item"),
  });

  const createPbc = trpc.auditorSampling.createPbcRequest.useMutation({
    onSuccess: (res) => {
      toast.success(`Created PBC Request ${res.pbcCode}`);
      setPbcTitle("");
      setPbcControlCode("");
      setPbcDescription("");
      setPbcAssignedTo("");
      refetchPbc();
    },
    onError: (err) => toast.error(err.message || "Failed to create PBC request"),
  });

  const addComment = trpc.auditorSampling.addPbcComment.useMutation({
    onSuccess: (_res, vars) => {
      setCommentDrafts((prev) => ({ ...prev, [vars.requestId]: "" }));
      refetchPbc();
    },
    onError: (err) => toast.error(err.message || "Failed to post comment"),
  });

  const updatePbcStatus = trpc.auditorSampling.updatePbcStatus.useMutation({
    onSuccess: () => {
      toast.success("PBC request status updated");
      refetchPbc();
    },
    onError: (err) => toast.error(err.message || "Failed to update status"),
  });

  const activeSample = samples.find((s: any) => s.id === activeSampleId) ?? samples[0] ?? null;

  const exportSampleCsv = (sample: any) => {
    const headers = ["Sample Title", "Framework", "Population Type", "Item Key", "Item", "Details", "Event Date", "Test Result", "Auditor Note"];
    const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const lines = [
      headers.join(","),
      ...(sample.items || []).map((it: any) =>
        [sample.title, sample.framework, sample.populationType, it.itemKey, it.label, it.detail, it.eventDate, it.testResult, it.auditorNote]
          .map(esc)
          .join(",")
      ),
    ];
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `audit-sample-${sample.id}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success("Exported audit sampling workpaper CSV");
  };

  return (
    <div className="space-y-5" data-testid="audit-sampling-pbc-panel">
      <Tabs value={subTab} onValueChange={(v) => setSubTab(v as "sampling" | "pbc")}>
        <TabsList className="bg-sky-50 border border-sky-200 p-1 rounded-xl h-10">
          <TabsTrigger
            value="sampling"
            className="rounded-lg text-xs font-semibold data-[state=active]:bg-[#1C4D8D] data-[state=active]:text-white gap-1.5"
          >
            <Shuffle className="h-3.5 w-3.5" />
            Type II Population Sampling ({samples.length})
          </TabsTrigger>
          <TabsTrigger
            value="pbc"
            className="rounded-lg text-xs font-semibold data-[state=active]:bg-[#1C4D8D] data-[state=active]:text-white gap-1.5"
          >
            <ClipboardList className="h-3.5 w-3.5" />
            Threaded PBC Request Queue ({pbcRequests.length})
          </TabsTrigger>
        </TabsList>

        {/* ── TAB 1: POPULATION SAMPLING ────────────────────────────────── */}
        <TabsContent value="sampling" className="space-y-5 mt-4">
          <Card className="border-t-[3px] border-t-[#1C4D8D]">
            <CardHeader className="pb-3">
              <CardTitle className="text-base font-bold flex items-center gap-2">
                <Shuffle className="h-4 w-4 text-[#1C4D8D]" />
                Generate AICPA / SOC 2 Type II Audit Sample
              </CardTitle>
              <CardDescription className="text-xs">
                Automatically pull a random, immutable audit sample from live workspace populations using AICPA sample sizing (or specify a custom count).
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <Label className="text-xs font-semibold">Sample Workpaper Title</Label>
                  <Input value={sampleTitle} onChange={(e) => setSampleTitle(e.target.value)} className="h-9 text-xs" />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs font-semibold">Audit Population</Label>
                  <Select value={populationType} onValueChange={(v: any) => setPopulationType(v)}>
                    <SelectTrigger className="h-9 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="new_hires">New Hires (Onboarding)</SelectItem>
                      <SelectItem value="terminated_leavers">Terminated Leavers (Offboarding)</SelectItem>
                      <SelectItem value="access_reviews">Access Review Certifications</SelectItem>
                      <SelectItem value="evidence_uploads">Evidence & Change Artifacts</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label className="text-xs font-semibold">Framework</Label>
                  <Select value={sampleFramework} onValueChange={setSampleFramework}>
                    <SelectTrigger className="h-9 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="SOC 2 Type II">SOC 2 Type II</SelectItem>
                      <SelectItem value="ISO 27001:2022">ISO 27001:2022</SelectItem>
                      <SelectItem value="NIS2">NIS2</SelectItem>
                      <SelectItem value="DORA">DORA</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
                <div className="space-y-1">
                  <Label className="text-xs font-semibold">Audit Period Start</Label>
                  <Input type="date" value={periodStart} onChange={(e) => setPeriodStart(e.target.value)} className="h-9 text-xs" />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs font-semibold">Audit Period End</Label>
                  <Input type="date" value={periodEnd} onChange={(e) => setPeriodEnd(e.target.value)} className="h-9 text-xs" />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs font-semibold">Sample Size (blank = AICPA auto)</Label>
                  <Input
                    type="number"
                    min={1}
                    max={100}
                    placeholder="Auto (e.g. 5 / 10 / 25)"
                    value={customSize}
                    onChange={(e) => setCustomSize(e.target.value)}
                    className="h-9 text-xs"
                  />
                </div>
                <Button
                  size="sm"
                  className="bg-[#1C4D8D] hover:bg-[#163d70] text-white h-9"
                  disabled={generateSample.isPending || sampleTitle.trim().length < 3}
                  onClick={() =>
                    generateSample.mutate({
                      clientId,
                      title: sampleTitle.trim(),
                      populationType,
                      framework: sampleFramework,
                      periodStart,
                      periodEnd,
                      sampleSize: customSize ? Number(customSize) : undefined,
                    })
                  }
                >
                  {generateSample.isPending ? <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" /> : <Shuffle className="h-3.5 w-3.5 mr-1.5" />}
                  Draw Random Sample
                </Button>
              </div>
            </CardContent>
          </Card>

          {loadingSamples ? (
            <div className="py-8 flex items-center justify-center gap-2 text-xs text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" /> Loading audit samples...
            </div>
          ) : samples.length === 0 ? (
            <Card>
              <CardContent className="py-10 text-center text-sm text-muted-foreground">
                No audit samples generated yet. Click <strong>Draw Random Sample</strong> above to create your first Type II sampling workpaper.
              </CardContent>
            </Card>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              {/* Sample List */}
              <div className="space-y-2">
                {samples.map((s: any) => {
                  const selected = activeSample?.id === s.id;
                  const passed = (s.items || []).filter((i: any) => i.testResult === "pass").length;
                  const exceptions = (s.items || []).filter((i: any) => i.testResult === "exception").length;
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => setActiveSampleId(s.id)}
                      className={`w-full text-left rounded-xl border p-3.5 transition-all cursor-pointer ${
                        selected ? "border-[#1C4D8D] bg-blue-50/50 ring-1 ring-[#1C4D8D]" : "border-slate-200 bg-white hover:border-slate-300"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-sm text-slate-900 truncate">{s.title}</span>
                        <Badge variant="outline" className="text-[10px] shrink-0">
                          {s.sampleSize}/{s.populationSize}
                        </Badge>
                      </div>
                      <p className="text-[11px] text-muted-foreground mt-1">
                        {POPULATION_LABELS[s.populationType] || s.populationType} · {s.framework}
                      </p>
                      <div className="flex items-center gap-2 mt-2 text-[11px]">
                        <span className="text-emerald-700 font-medium">{passed} pass</span>
                        {exceptions > 0 && <span className="text-rose-700 font-medium">{exceptions} exception</span>}
                        <span className="text-slate-400">
                          {s.sampleSize - passed - exceptions} pending
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Active Sample Workpaper */}
              {activeSample && (
                <Card className="lg:col-span-2">
                  <CardHeader className="pb-3 flex flex-row items-start justify-between gap-2">
                    <div>
                      <CardTitle className="text-base font-bold">{activeSample.title}</CardTitle>
                      <CardDescription className="text-xs">
                        Population: {activeSample.populationSize} · Sampled: {activeSample.sampleSize} · {activeSample.framework}
                      </CardDescription>
                    </div>
                    <Button size="sm" variant="outline" className="h-8 text-xs gap-1.5" onClick={() => exportSampleCsv(activeSample)}>
                      <Download className="h-3.5 w-3.5" /> Export Workpaper CSV
                    </Button>
                  </CardHeader>
                  <CardContent className="p-0">
                    {(activeSample.items || []).length === 0 ? (
                      <div className="py-8 text-center text-xs text-muted-foreground">
                        0 records matched this population in the selected date range.
                      </div>
                    ) : (
                      <Table>
                        <TableHeader>
                          <TableRow className="bg-slate-50/80">
                            <TableHead>Sampled Item</TableHead>
                            <TableHead>Date</TableHead>
                            <TableHead>Auditor Result</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {(activeSample.items || []).map((item: any) => (
                            <TableRow key={item.itemKey}>
                              <TableCell>
                                <p className="font-semibold text-xs text-slate-900">{item.label}</p>
                                <p className="text-[11px] text-muted-foreground">{item.detail}</p>
                              </TableCell>
                              <TableCell className="text-xs text-slate-500">{item.eventDate || "—"}</TableCell>
                              <TableCell>
                                <div className="flex items-center gap-1.5">
                                  <Button
                                    size="sm"
                                    variant={item.testResult === "pass" ? "default" : "outline"}
                                    className={`h-7 text-[11px] px-2 ${item.testResult === "pass" ? "bg-emerald-600 hover:bg-emerald-700 text-white" : ""}`}
                                    onClick={() =>
                                      updateSampleItem.mutate({
                                        clientId,
                                        sampleId: activeSample.id,
                                        itemKey: item.itemKey,
                                        testResult: "pass",
                                      })
                                    }
                                  >
                                    <CheckCircle2 className="h-3 w-3 mr-1" /> Pass
                                  </Button>
                                  <Button
                                    size="sm"
                                    variant={item.testResult === "exception" ? "destructive" : "outline"}
                                    className="h-7 text-[11px] px-2"
                                    onClick={() =>
                                      updateSampleItem.mutate({
                                        clientId,
                                        sampleId: activeSample.id,
                                        itemKey: item.itemKey,
                                        testResult: "exception",
                                      })
                                    }
                                  >
                                    <AlertCircle className="h-3 w-3 mr-1" /> Exception
                                  </Button>
                                </div>
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    )}
                  </CardContent>
                </Card>
              )}
            </div>
          )}
        </TabsContent>

        {/* ── TAB 2: THREADED PBC REQUEST QUEUE ─────────────────────────── */}
        <TabsContent value="pbc" className="space-y-5 mt-4">
          <Card className="border-t-[3px] border-t-[#1C4D8D]">
            <CardHeader className="pb-3">
              <CardTitle className="text-base font-bold flex items-center gap-2">
                <Plus className="h-4 w-4 text-[#1C4D8D]" />
                Create Prepared-by-Client (PBC) Request
              </CardTitle>
              <CardDescription className="text-xs">
                Request specific audit artifacts from control owners with due dates, live status tracking, and threaded auditor/client discussions.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                <div className="md:col-span-2 space-y-1">
                  <Label className="text-xs font-semibold">Request Title *</Label>
                  <Input
                    value={pbcTitle}
                    onChange={(e) => setPbcTitle(e.target.value)}
                    placeholder="e.g., Q4 Production Database Backup Restore Test Log"
                    className="h-9 text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs font-semibold">Control Code</Label>
                  <Input
                    value={pbcControlCode}
                    onChange={(e) => setPbcControlCode(e.target.value)}
                    placeholder="e.g., CC7.4 / A.8.13"
                    className="h-9 text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs font-semibold">Priority</Label>
                  <Select value={pbcPriority} onValueChange={(v: any) => setPbcPriority(v)}>
                    <SelectTrigger className="h-9 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="critical">Critical</SelectItem>
                      <SelectItem value="high">High</SelectItem>
                      <SelectItem value="medium">Medium</SelectItem>
                      <SelectItem value="low">Low</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <Label className="text-xs font-semibold">Framework</Label>
                  <Input value={pbcFramework} onChange={(e) => setPbcFramework(e.target.value)} className="h-9 text-xs" />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs font-semibold">Assigned Owner</Label>
                  <Input value={pbcAssignedTo} onChange={(e) => setPbcAssignedTo(e.target.value)} placeholder="e.g., Marco LaTorre" className="h-9 text-xs" />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs font-semibold">Due Date</Label>
                  <Input type="date" value={pbcDueDate} onChange={(e) => setPbcDueDate(e.target.value)} className="h-9 text-xs" />
                </div>
              </div>
              <div className="flex flex-col sm:flex-row gap-3 items-end">
                <div className="flex-1 space-y-1 w-full">
                  <Label className="text-xs font-semibold">Auditor Instructions</Label>
                  <Textarea
                    value={pbcDescription}
                    onChange={(e) => setPbcDescription(e.target.value)}
                    placeholder="Specify required date range, screenshots, or system export format..."
                    className="min-h-[56px] text-xs"
                  />
                </div>
                <Button
                  size="sm"
                  className="bg-[#1C4D8D] hover:bg-[#163d70] text-white h-9 shrink-0"
                  disabled={createPbc.isPending || pbcTitle.trim().length < 3}
                  onClick={() =>
                    createPbc.mutate({
                      clientId,
                      title: pbcTitle.trim(),
                      description: pbcDescription.trim() || undefined,
                      framework: pbcFramework,
                      controlCode: pbcControlCode.trim() || undefined,
                      priority: pbcPriority,
                      dueDate: pbcDueDate || undefined,
                      assignedTo: pbcAssignedTo.trim() || undefined,
                    })
                  }
                >
                  {createPbc.isPending ? <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" /> : <Plus className="h-3.5 w-3.5 mr-1.5" />}
                  Issue PBC Request
                </Button>
              </div>
            </CardContent>
          </Card>

          {loadingPbc ? (
            <div className="py-8 flex items-center justify-center gap-2 text-xs text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" /> Loading PBC queue...
            </div>
          ) : pbcRequests.length === 0 ? (
            <Card>
              <CardContent className="py-10 text-center text-sm text-muted-foreground">
                No PBC requests yet. Issue a request above to start an auditor-to-client evidence thread.
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-3">
              {pbcRequests.map((req: any) => (
                <Card key={req.id}>
                  <CardContent className="p-4 space-y-3">
                    <div className="flex flex-col md:flex-row md:items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge variant="outline" className="font-mono text-xs bg-slate-50">
                            {req.pbcCode}
                          </Badge>
                          <Badge variant="outline" className={`${PBC_STATUS_STYLES[req.status] || ""} capitalize text-xs`}>
                            {String(req.status).replace("_", " ")}
                          </Badge>
                          {req.controlCode && (
                            <Badge variant="secondary" className="text-[10px] font-mono">
                              {req.controlCode}
                            </Badge>
                          )}
                          <span className="text-[11px] text-muted-foreground">{req.framework}</span>
                        </div>
                        <h4 className="font-bold text-sm text-slate-900">{req.title}</h4>
                        {req.description && <p className="text-xs text-slate-600">{req.description}</p>}
                        <p className="text-[11px] text-slate-500">
                          Requested by {req.requestedBy}
                          {req.assignedTo ? ` · Assigned to ${req.assignedTo}` : ""}
                          {req.dueDate ? ` · Due ${new Date(req.dueDate).toLocaleDateString()}` : ""}
                        </p>
                      </div>
                      <Select
                        value={req.status}
                        onValueChange={(status: any) =>
                          updatePbcStatus.mutate({ clientId, requestId: req.id, status })
                        }
                      >
                        <SelectTrigger className="w-36 h-8 text-xs shrink-0">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="open">Open</SelectItem>
                          <SelectItem value="in_progress">In Progress</SelectItem>
                          <SelectItem value="submitted">Submitted</SelectItem>
                          <SelectItem value="accepted">Accepted ✓</SelectItem>
                          <SelectItem value="returned">Returned</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    {/* Comment Thread */}
                    <div className="border-t pt-3 space-y-2">
                      {(req.comments || []).length > 0 && (
                        <div className="space-y-1.5 max-h-40 overflow-y-auto">
                          {(req.comments || []).map((c: any) => (
                            <div key={c.id} className="rounded-lg bg-slate-50 border border-slate-100 px-3 py-2 text-xs">
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-semibold text-slate-800">{c.author}</span>
                                <span className="text-[10px] text-slate-400">
                                  {c.createdAt ? new Date(c.createdAt).toLocaleString() : ""}
                                </span>
                              </div>
                              <p className="text-slate-700 mt-0.5">{c.message}</p>
                            </div>
                          ))}
                        </div>
                      )}
                      <div className="flex items-center gap-2">
                        <MessageSquare className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                        <Input
                          placeholder="Reply in PBC thread (e.g., Uploaded restore log to Evidence #EV-402)..."
                          value={commentDrafts[req.id] || ""}
                          onChange={(e) => setCommentDrafts((prev) => ({ ...prev, [req.id]: e.target.value }))}
                          className="h-8 text-xs"
                          onKeyDown={(e) => {
                            if (e.key === "Enter" && (commentDrafts[req.id] || "").trim()) {
                              addComment.mutate({
                                clientId,
                                requestId: req.id,
                                message: commentDrafts[req.id].trim(),
                                authorRole: "client",
                              });
                            }
                          }}
                        />
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-8 px-2.5 text-xs"
                          disabled={!(commentDrafts[req.id] || "").trim() || addComment.isPending}
                          onClick={() =>
                            addComment.mutate({
                              clientId,
                              requestId: req.id,
                              message: (commentDrafts[req.id] || "").trim(),
                              authorRole: "client",
                            })
                          }
                        >
                          <Send className="h-3 w-3" />
                        </Button>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}
