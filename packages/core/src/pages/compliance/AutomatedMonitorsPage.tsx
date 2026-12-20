import { useMemo, useState } from "react";
import { Link, useParams } from "wouter";
import DashboardLayout from "@/components/DashboardLayout";
import { Breadcrumb } from "@/components/Breadcrumb";
import { useClientContext } from "@/contexts/ClientContext";
import { trpc } from "@/lib/trpc";
import { PROVIDER_META, type MonitorProvider } from "@/data/automatedMonitorsCatalog";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@complianceos/ui/ui/card";
import { Badge } from "@complianceos/ui/ui/badge";
import { Button } from "@complianceos/ui/ui/button";
import { Input } from "@complianceos/ui/ui/input";
import { Label } from "@complianceos/ui/ui/label";
import { Textarea } from "@complianceos/ui/ui/textarea";
import { Progress } from "@complianceos/ui/ui/progress";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@complianceos/ui/ui/table";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@complianceos/ui/ui/select";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@complianceos/ui/ui/sheet";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@complianceos/ui/ui/dialog";
import {
  Activity,
  AlertCircle,
  AlertTriangle,
  Bell,
  BellOff,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  Loader2,
  Play,
  Plug,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Ticket,
  Wrench,
} from "lucide-react";
import { toast } from "sonner";

function severityBadgeClass(severity: string) {
  switch (severity) {
    case "critical":
      return "bg-rose-100 text-rose-800 border-rose-200";
    case "high":
      return "bg-orange-100 text-orange-800 border-orange-200";
    case "medium":
      return "bg-amber-100 text-amber-800 border-amber-200";
    default:
      return "bg-slate-100 text-slate-700 border-slate-200";
  }
}

export default function AutomatedMonitorsPage() {
  const params = useParams<{ id?: string }>();
  const { selectedClientId } = useClientContext();
  const clientId = Number(params?.id || selectedClientId || 0) || 0;

  const [providerFilter, setProviderFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [severityFilter, setSeverityFilter] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [selectedMonitorId, setSelectedMonitorId] = useState<string | null>(null);

  // Ticket creation form state inside drilldown sheet
  const [ticketProvider, setTicketProvider] = useState<"jira" | "linear" | "internal">("jira");
  const [ticketProjectKey, setTicketProjectKey] = useState("SEC");
  const [ticketNotes, setTicketNotes] = useState("");

  // Snooze form state inside drilldown sheet
  const [snoozeOpen, setSnoozeOpen] = useState(false);
  const [snoozeDays, setSnoozeDays] = useState("30");
  const [snoozeReason, setSnoozeReason] = useState("");

  // Slack / Teams / Email Alerts Modal state
  const [alertsOpen, setAlertsOpen] = useState(false);
  const [slackUrl, setSlackUrl] = useState("");
  const [teamsUrl, setTeamsUrl] = useState("");
  const [alertEmailsText, setAlertEmailsText] = useState("");
  const [notifyFailure, setNotifyFailure] = useState(true);
  const [notifySla24h, setNotifySla24h] = useState(true);
  const [notifyLeaver, setNotifyLeaver] = useState(true);

  // Live GitHub Posture Collector Modal state
  const [ghPostureOpen, setGhPostureOpen] = useState(false);
  const [ghRepoUrl, setGhRepoUrl] = useState("");
  const [ghToken, setGhToken] = useState("");
  const [ghPostureResult, setGhPostureResult] = useState<any>(null);

  const runLiveGithubPosture = trpc.automatedMonitors.runLiveGithubPostureSync.useMutation({
    onSuccess: (res) => {
      setGhPostureResult(res);
      toast.success(
        res.publishedEvidenceCode
          ? `Live GitHub posture collected (${res.passingCount}/${res.checks.length} passing) & published as ${res.publishedEvidenceCode}`
          : `Live GitHub posture collected (${res.passingCount}/${res.checks.length} passing)`
      );
    },
    onError: (err) => toast.error(err.message || "Failed to collect live GitHub posture"),
  });

  const { data: alertCfg, refetch: refetchAlertCfg } = trpc.automatedMonitors.getAlertSettings.useQuery(
    { clientId },
    { enabled: clientId > 0 && alertsOpen }
  );
  const saveScanSchedule = trpc.automatedMonitors.saveScanSchedule.useMutation({
    onSuccess: (res) => {
      const labels: Record<string, string> = {
        manual: "Manual Only (Auto-scan paused)",
        hourly: "Hourly",
        every_6h: "Every 6 Hours",
        daily: "Daily",
        weekly: "Weekly",
      };
      toast.success(`Scan schedule updated: ${labels[res.schedule] || res.schedule}`);
      utils.automatedMonitors.list.invalidate({ clientId });
    },
    onError: (err) => toast.error(err.message || "Failed to update scan schedule"),
  });

  const saveAlertCfg = trpc.automatedMonitors.saveAlertSettings.useMutation({
    onSuccess: () => {
      toast.success("Saved real-time Slack / Teams / Email alert settings");
      refetchAlertCfg();
      setAlertsOpen(false);
    },
    onError: (err) => toast.error(err.message || "Failed to save alert settings"),
  });
  const testAlert = trpc.automatedMonitors.sendTestAlert.useMutation({
    onSuccess: (res) => {
      const sent = [
        res.slackSent ? "Slack" : null,
        res.teamsSent ? "Teams" : null,
        res.emailsSent > 0 ? `Email (${res.emailsSent})` : null,
      ].filter(Boolean);
      toast.success(sent.length > 0 ? `Test alert delivered to: ${sent.join(", ")}` : "Alert channels checked (add a Slack/Teams webhook or email first)");
    },
    onError: (err) => toast.error(err.message || "Failed to send test alert"),
  });

  const utils = trpc.useUtils();
  const { data: client } = trpc.clients.get.useQuery({ id: clientId }, { enabled: clientId > 0 });
  const { data, isLoading, isFetching } = trpc.automatedMonitors.list.useQuery(
    {
      clientId,
      provider: providerFilter,
      status: statusFilter,
      severity: severityFilter,
      search,
    },
    { enabled: clientId > 0 }
  );

  const runChecks = trpc.automatedMonitors.runChecks.useMutation({
    onSuccess: (res) => {
      toast.success(`Evaluated ${res.evaluated} checks — ${res.passing} passing, ${res.failing} failing`);
      utils.automatedMonitors.list.invalidate({ clientId });
    },
    onError: (err) => toast.error(err.message || "Failed to run automated checks"),
  });

  const createTicket = trpc.automatedMonitors.createRemediationTicket.useMutation({
    onSuccess: (res) => {
      toast.success(
        res.dispatchedLive
          ? `Created live ${res.ticket.provider.toUpperCase()} ticket ${res.ticket.key}`
          : `Created tracked remediation ticket ${res.ticket.key} (${res.ticket.provider.toUpperCase()})`
      );
      setTicketNotes("");
      utils.automatedMonitors.list.invalidate({ clientId });
    },
    onError: (err) => toast.error(err.message || "Failed to create remediation ticket"),
  });

  const snoozeMonitor = trpc.automatedMonitors.snoozeMonitor.useMutation({
    onSuccess: () => {
      toast.success("Monitor snoozed with documented exception");
      setSnoozeOpen(false);
      setSnoozeReason("");
      utils.automatedMonitors.list.invalidate({ clientId });
    },
    onError: (err) => toast.error(err.message || "Failed to snooze monitor"),
  });

  const unsnoozeMonitor = trpc.automatedMonitors.unsnoozeMonitor.useMutation({
    onSuccess: () => {
      toast.success("Monitor exception removed — check re-activated");
      utils.automatedMonitors.list.invalidate({ clientId });
    },
    onError: (err) => toast.error(err.message || "Failed to reactivate monitor"),
  });

  const attachEvidence = trpc.automatedMonitors.attachEvidenceSnapshot.useMutation({
    onSuccess: (res) => {
      toast.success(`Saved verified evidence snapshot ${res.evidenceCode} to Evidence Repository`);
    },
    onError: (err) => toast.error(err.message || "Failed to attach evidence snapshot"),
  });

  const summary = data?.summary;
  const monitors = data?.monitors ?? [];

  const selectedMonitor = useMemo(
    () => monitors.find((m: any) => m.id === selectedMonitorId) ?? null,
    [monitors, selectedMonitorId]
  );

  const handleExportEvidence = (monitor?: any) => {
    const payload = monitor
      ? {
          exportedAt: new Date().toISOString(),
          clientId,
          monitorId: monitor.id,
          provider: monitor.providerLabel,
          title: monitor.title,
          status: monitor.status,
          severity: monitor.severity,
          frameworks: monitor.frameworks,
          controlCodes: monitor.controlCodes,
          checkMethod: monitor.checkMethod,
          resources: monitor.resources,
          ticket: monitor.ticket,
        }
      : {
          exportedAt: new Date().toISOString(),
          clientId,
          summary,
          monitors,
        };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = monitor
      ? `monitor-evidence-${monitor.id}.json`
      : `automated-monitors-snapshot-client-${clientId}.json`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success("Downloaded auditor JSON evidence snapshot");
  };

  return (
    <DashboardLayout>
      <div className="space-y-6" data-testid="automated-monitors-page">
        <Breadcrumb
          items={[
            { label: "Clients", href: "/clients" },
            { label: client?.name || `Client ${clientId}`, href: `/clients/${clientId}` },
            { label: "Automated Monitors" },
          ]}
        />

        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="text-2xl font-bold tracking-tight text-slate-900">
                Automated Tests & Continuous Monitors
              </h1>
              <Badge variant="outline" className="bg-blue-50 text-[#1C4D8D] border-blue-200 font-semibold">
                {summary?.totalMonitors ?? 62} Checks
              </Badge>
              <div className="inline-flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5 text-slate-500" />
                <Select
                  value={summary?.scheduler?.scanSchedule || "daily"}
                  onValueChange={(val: any) => saveScanSchedule.mutate({ clientId, schedule: val })}
                  disabled={saveScanSchedule.isPending || clientId <= 0}
                >
                  <SelectTrigger
                    data-testid="monitor-scan-schedule-select"
                    className="h-7 w-[155px] text-xs bg-white border-slate-200 font-medium"
                  >
                    <SelectValue placeholder="Scan Schedule" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="manual">Manual Only (Off)</SelectItem>
                    <SelectItem value="hourly">Auto: Hourly</SelectItem>
                    <SelectItem value="every_6h">Auto: Every 6 Hours</SelectItem>
                    <SelectItem value="daily">Auto: Daily</SelectItem>
                    <SelectItem value="weekly">Auto: Weekly</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <p className="text-sm text-muted-foreground mt-1">
              Continuous cloud, code, and identity posture verification across AWS, Azure, GCP, GitHub, Okta, Entra ID, and Google Workspace with SLA tracking and Jira/Linear remediation.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link href={`/clients/${clientId}/settings`}>
              <Button variant="outline" size="sm" className="gap-1.5">
                <Plug className="h-3.5 w-3.5" />
                Connect Stack
              </Button>
            </Link>
            <Button
              variant="outline"
              size="sm"
              className="gap-1.5"
              onClick={() => {
                if (alertCfg) {
                  setSlackUrl(alertCfg.slackWebhookUrl || "");
                  setTeamsUrl(alertCfg.teamsWebhookUrl || "");
                  setAlertEmailsText((alertCfg.alertEmails || []).join(", "));
                  setNotifyFailure(alertCfg.notifyOnFailure);
                  setNotifySla24h(alertCfg.notifyOnSla24h);
                  setNotifyLeaver(alertCfg.notifyOnLeaverRisk);
                }
                setAlertsOpen(true);
              }}
            >
              <Bell className="h-3.5 w-3.5" />
              Alerts (Slack / Teams)
            </Button>
            <Button variant="outline" size="sm" className="gap-1.5" onClick={() => setGhPostureOpen(true)}>
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
              Live GitHub Posture
            </Button>
            <Button variant="outline" size="sm" className="gap-1.5" onClick={() => handleExportEvidence()}>
              <Download className="h-3.5 w-3.5" />
              Export Snapshot
            </Button>
            <Button
              size="sm"
              className="bg-[#1C4D8D] hover:bg-[#163d70] text-white gap-1.5"
              disabled={runChecks.isPending || clientId <= 0}
              onClick={() =>
                runChecks.mutate({
                  clientId,
                  provider: providerFilter !== "all" ? providerFilter : undefined,
                })
              }
            >
              {runChecks.isPending ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Play className="h-3.5 w-3.5" />
              )}
              {providerFilter === "all"
                ? "Run All Checks"
                : `Run ${PROVIDER_META[providerFilter as MonitorProvider]?.shortLabel || providerFilter} Checks`}
            </Button>
          </div>
        </div>

        {/* KPI Summary Row */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
          <Card className="border-t-[3px] border-t-[#1C4D8D]">
            <CardContent className="p-4 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Pass Rate
                </span>
                <ShieldCheck className="h-4 w-4 text-emerald-600" />
              </div>
              <div className="flex items-baseline gap-2">
                <span className="text-2xl font-bold text-slate-900">{summary?.passRate ?? 0}%</span>
                <span className="text-xs text-muted-foreground">
                  {summary?.passingCount ?? 0} passing
                </span>
              </div>
              <Progress value={summary?.passRate ?? 0} className="h-1.5" />
            </CardContent>
          </Card>

          <Card className="border-t-[3px] border-t-rose-500">
            <CardContent className="p-4 space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Failing Tests
                </span>
                <ShieldAlert className="h-4 w-4 text-rose-600" />
              </div>
              <div className="flex items-baseline gap-2">
                <span className="text-2xl font-bold text-rose-700">{summary?.failingCount ?? 0}</span>
                <span className="text-xs text-muted-foreground">require remediation</span>
              </div>
              <button
                type="button"
                onClick={() => setStatusFilter(statusFilter === "failing" ? "all" : "failing")}
                className="text-[11px] font-medium text-rose-700 hover:underline cursor-pointer"
              >
                {statusFilter === "failing" ? "Show all tests" : "Filter failing only →"}
              </button>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-4 space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  SLA Watch
                </span>
                <Clock className="h-4 w-4 text-amber-600" />
              </div>
              <div className="flex items-baseline gap-2">
                <span className="text-2xl font-bold text-slate-900">
                  {(summary?.slaBreachedCount ?? 0) + (summary?.slaDueSoonCount ?? 0)}
                </span>
                <span className="text-xs text-muted-foreground">urgent</span>
              </div>
              <p className="text-[11px] text-muted-foreground">
                {summary?.slaBreachedCount ?? 0} breached · {summary?.slaDueSoonCount ?? 0} due ≤ 3d
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-4 space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Exceptions
                </span>
                <BellOff className="h-4 w-4 text-slate-500" />
              </div>
              <div className="flex items-baseline gap-2">
                <span className="text-2xl font-bold text-slate-900">{summary?.snoozedCount ?? 0}</span>
                <span className="text-xs text-muted-foreground">snoozed</span>
              </div>
              <p className="text-[11px] text-muted-foreground">Documented risk acceptances</p>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-4 space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Remediation Tickets
                </span>
                <Ticket className="h-4 w-4 text-indigo-600" />
              </div>
              <div className="flex items-baseline gap-2">
                <span className="text-2xl font-bold text-slate-900">{summary?.openTicketsCount ?? 0}</span>
                <span className="text-xs text-muted-foreground">tracked</span>
              </div>
              <div className="flex items-center gap-1.5">
                <Badge variant="outline" className="text-[10px] px-1.5 py-0">
                  Jira {summary?.jiraConnected ? "Live" : "Ready"}
                </Badge>
                <Badge variant="outline" className="text-[10px] px-1.5 py-0">
                  Linear {summary?.linearConnected ? "Live" : "Ready"}
                </Badge>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Provider Selector Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2">
          <button
            type="button"
            onClick={() => setProviderFilter("all")}
            className={`rounded-xl border p-2.5 text-left transition-all cursor-pointer ${
              providerFilter === "all"
                ? "bg-[#1C4D8D] text-white border-[#1C4D8D] shadow-sm"
                : "bg-white text-slate-800 border-slate-200 hover:border-slate-300"
            }`}
          >
            <div className="text-xs font-bold">All Providers</div>
            <div className={`text-[11px] mt-0.5 ${providerFilter === "all" ? "text-blue-100" : "text-muted-foreground"}`}>
              {summary?.passingCount ?? 0}/{summary?.totalMonitors ?? 62} passing
            </div>
          </button>

          {(summary?.providerBreakdown ?? []).map((p: any) => {
            const active = providerFilter === p.provider;
            return (
              <button
                key={p.provider}
                type="button"
                onClick={() => setProviderFilter(active ? "all" : p.provider)}
                className={`rounded-xl border p-2.5 text-left transition-all cursor-pointer ${
                  active
                    ? "bg-[#1C4D8D] text-white border-[#1C4D8D] shadow-sm"
                    : "bg-white text-slate-800 border-slate-200 hover:border-slate-300"
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs font-bold truncate">{p.label}</span>
                  {p.failing > 0 ? (
                    <span
                      className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full ${
                        active ? "bg-rose-400/30 text-white" : "bg-rose-100 text-rose-700"
                      }`}
                    >
                      {p.failing}
                    </span>
                  ) : (
                    <CheckCircle2 className={`h-3.5 w-3.5 shrink-0 ${active ? "text-emerald-300" : "text-emerald-600"}`} />
                  )}
                </div>
                <div className={`text-[11px] mt-0.5 ${active ? "text-blue-100" : "text-muted-foreground"}`}>
                  {p.passing}/{p.total} pass
                </div>
              </button>
            );
          })}
        </div>

        {/* Monitors Table */}
        <Card>
          <CardHeader className="pb-3">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative w-full sm:w-72">
                  <Search className="h-4 w-4 text-muted-foreground absolute left-2.5 top-2.5" />
                  <Input
                    placeholder="Search test, framework (SOC 2, NIS2), control..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    className="pl-8 h-9 text-sm"
                  />
                </div>
                <Select value={severityFilter} onValueChange={setSeverityFilter}>
                  <SelectTrigger className="w-36 h-9 text-xs">
                    <SelectValue placeholder="Severity" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Severities</SelectItem>
                    <SelectItem value="critical">Critical</SelectItem>
                    <SelectItem value="high">High</SelectItem>
                    <SelectItem value="medium">Medium</SelectItem>
                    <SelectItem value="low">Low</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { key: "all", label: "All" },
                    { key: "failing", label: `Failing (${summary?.failingCount ?? 0})` },
                    { key: "passing", label: `Passing (${summary?.passingCount ?? 0})` },
                    { key: "snoozed", label: `Snoozed (${summary?.snoozedCount ?? 0})` },
                  ] as const
                ).map((st) => (
                  <button
                    key={st.key}
                    type="button"
                    onClick={() => setStatusFilter(st.key)}
                    className={`px-3 py-1 rounded-full text-xs font-medium border transition-colors cursor-pointer ${
                      statusFilter === st.key
                        ? "bg-[#1C4D8D] text-white border-[#1C4D8D]"
                        : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
                    }`}
                  >
                    {st.label}
                  </button>
                ))}
                {isFetching && <RefreshCw className="h-3.5 w-3.5 animate-spin text-muted-foreground ml-1" />}
              </div>
            </div>
          </CardHeader>

          <CardContent className="p-0">
            {isLoading ? (
              <div className="py-12 flex items-center justify-center gap-2 text-sm text-muted-foreground">
                <Loader2 className="h-5 w-5 animate-spin text-[#1C4D8D]" />
                Loading automated monitors...
              </div>
            ) : monitors.length === 0 ? (
              <div className="py-12 text-center text-sm text-muted-foreground">
                No automated monitors match your current filter.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-slate-50/80">
                      <TableHead className="w-[140px]">Status / SLA</TableHead>
                      <TableHead className="min-w-[280px]">Automated Check & Mapped Controls</TableHead>
                      <TableHead>Provider</TableHead>
                      <TableHead>Severity</TableHead>
                      <TableHead>Resources</TableHead>
                      <TableHead>Ticket</TableHead>
                      <TableHead className="text-right">Inspect</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {monitors.map((m: any) => {
                      const pMeta = PROVIDER_META[m.provider as MonitorProvider];
                      return (
                        <TableRow
                          key={m.id}
                          onClick={() => {
                            setSelectedMonitorId(m.id);
                            setSnoozeOpen(false);
                          }}
                          className="cursor-pointer hover:bg-blue-50/30 transition-colors"
                        >
                          <TableCell>
                            <div className="space-y-1">
                              {m.status === "passing" && (
                                <Badge variant="outline" className="bg-emerald-50 text-emerald-700 border-emerald-200 gap-1 text-xs">
                                  <CheckCircle2 className="h-3 w-3" />
                                  Passing
                                </Badge>
                              )}
                              {m.status === "failing" && (
                                <Badge variant="outline" className="bg-rose-50 text-rose-700 border-rose-200 gap-1 text-xs">
                                  <AlertCircle className="h-3 w-3" />
                                  Failing
                                </Badge>
                              )}
                              {m.status === "snoozed" && (
                                <Badge variant="outline" className="bg-slate-100 text-slate-700 border-slate-300 gap-1 text-xs">
                                  <BellOff className="h-3 w-3" />
                                  Snoozed
                                </Badge>
                              )}
                              {m.status === "failing" && m.slaDaysRemaining !== null && (
                                <p
                                  className={`text-[11px] font-medium ${
                                    m.slaBreached
                                      ? "text-rose-700"
                                      : m.slaDaysRemaining <= 3
                                        ? "text-amber-700"
                                        : "text-slate-500"
                                  }`}
                                >
                                  {m.slaBreached
                                    ? `SLA breached (${Math.abs(m.slaDaysRemaining)}d ago)`
                                    : `SLA: ${m.slaDaysRemaining}d left`}
                                </p>
                              )}
                            </div>
                          </TableCell>

                          <TableCell>
                            <div className="space-y-1">
                              <p className="font-semibold text-sm text-slate-900 leading-snug">{m.title}</p>
                              <div className="flex flex-wrap items-center gap-1">
                                <span className="text-[11px] text-muted-foreground mr-1">{m.category}</span>
                                {m.frameworks.slice(0, 3).map((fw: string) => (
                                  <Badge key={fw} variant="secondary" className="text-[10px] px-1.5 py-0 font-normal">
                                    {fw}
                                  </Badge>
                                ))}
                                {m.controlCodes.slice(0, 2).map((code: string) => (
                                  <span key={code} className="text-[10px] font-mono text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded">
                                    {code}
                                  </span>
                                ))}
                              </div>
                            </div>
                          </TableCell>

                          <TableCell>
                            <Badge variant="outline" className={`${pMeta?.bg} ${pMeta?.color} ${pMeta?.border} text-xs font-semibold`}>
                              {m.providerLabel}
                            </Badge>
                          </TableCell>

                          <TableCell>
                            <Badge variant="outline" className={`${severityBadgeClass(m.severity)} capitalize text-xs`}>
                              {m.severity}
                            </Badge>
                          </TableCell>

                          <TableCell>
                            <div className="text-xs">
                              {m.failingCount > 0 ? (
                                <span className="font-semibold text-rose-700">
                                  {m.failingCount} failing
                                </span>
                              ) : (
                                <span className="text-emerald-700 font-medium">
                                  {m.passingCount} passing
                                </span>
                              )}
                              {m.failingCount > 0 && m.passingCount > 0 && (
                                <span className="text-muted-foreground"> · {m.passingCount} ok</span>
                              )}
                            </div>
                          </TableCell>

                          <TableCell onClick={(e) => e.stopPropagation()}>
                            {m.ticket ? (
                              <Badge variant="outline" className="bg-indigo-50 text-indigo-700 border-indigo-200 font-mono text-[11px] gap-1">
                                <Ticket className="h-3 w-3" />
                                {m.ticket.key}
                              </Badge>
                            ) : m.status === "failing" ? (
                              <Button
                                size="sm"
                                variant="ghost"
                                className="h-7 text-xs text-[#1C4D8D] hover:bg-blue-50 px-2"
                                onClick={() => setSelectedMonitorId(m.id)}
                              >
                                + Ticket
                              </Button>
                            ) : (
                              <span className="text-xs text-slate-400">—</span>
                            )}
                          </TableCell>

                          <TableCell className="text-right">
                            <Button size="sm" variant="outline" className="h-7 text-xs">
                              Drilldown
                            </Button>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Failing-Resource Drilldown & Jira/Linear Ticketing Drawer */}
      <Sheet open={Boolean(selectedMonitor)} onOpenChange={(open) => !open && setSelectedMonitorId(null)}>
        <SheetContent className="w-full sm:max-w-2xl overflow-y-auto">
          {selectedMonitor && (
            <div className="space-y-6 pb-8">
              <SheetHeader>
                <div className="flex flex-wrap items-center gap-2 mb-1">
                  <Badge
                    variant="outline"
                    className={`${PROVIDER_META[selectedMonitor.provider as MonitorProvider]?.bg} ${PROVIDER_META[selectedMonitor.provider as MonitorProvider]?.color} ${PROVIDER_META[selectedMonitor.provider as MonitorProvider]?.border}`}
                  >
                    {selectedMonitor.providerLabel}
                  </Badge>
                  <Badge variant="outline" className={`${severityBadgeClass(selectedMonitor.severity)} capitalize`}>
                    {selectedMonitor.severity}
                  </Badge>
                  <Badge variant="outline" className="text-xs">
                    SLA: {selectedMonitor.slaDays}d
                  </Badge>
                  <Badge variant="secondary" className="text-xs">
                    {selectedMonitor.evaluationSource === "live_connector" ? "Live Connector" : "Baseline Evaluation"}
                  </Badge>
                </div>
                <SheetTitle className="text-lg font-bold leading-snug">{selectedMonitor.title}</SheetTitle>
                <SheetDescription>{selectedMonitor.description}</SheetDescription>
              </SheetHeader>

              {/* Quick Actions Bar */}
              <div className="flex flex-wrap items-center gap-2 border-y border-slate-200 py-3">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={runChecks.isPending}
                  onClick={() => runChecks.mutate({ clientId, monitorId: selectedMonitor.id })}
                >
                  {runChecks.isPending ? (
                    <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                  ) : (
                    <RefreshCw className="h-3.5 w-3.5 mr-1.5" />
                  )}
                  Re-run Check
                </Button>
                <Button size="sm" variant="outline" onClick={() => handleExportEvidence(selectedMonitor)}>
                  <Download className="h-3.5 w-3.5 mr-1.5" />
                  Evidence JSON
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  className="border-emerald-200 text-emerald-700 hover:bg-emerald-50"
                  disabled={attachEvidence.isPending}
                  onClick={() => attachEvidence.mutate({ clientId, monitorId: selectedMonitor.id })}
                >
                  {attachEvidence.isPending ? (
                    <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                  ) : (
                    <CheckCircle2 className="h-3.5 w-3.5 mr-1.5" />
                  )}
                  Attach to Evidence
                </Button>
                {selectedMonitor.status === "snoozed" ? (
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={unsnoozeMonitor.isPending}
                    onClick={() => unsnoozeMonitor.mutate({ clientId, monitorId: selectedMonitor.id })}
                  >
                    Re-activate Check
                  </Button>
                ) : (
                  <Button size="sm" variant="outline" onClick={() => setSnoozeOpen((v) => !v)}>
                    <BellOff className="h-3.5 w-3.5 mr-1.5" />
                    Snooze / Exception
                  </Button>
                )}
              </div>

              {/* Snooze Exception Form */}
              {snoozeOpen && (
                <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-4 space-y-3">
                  <p className="text-xs font-semibold text-amber-900">Document Risk Exception / Snooze Monitor</p>
                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <Label className="text-xs">Duration</Label>
                      <Select value={snoozeDays} onValueChange={setSnoozeDays}>
                        <SelectTrigger className="h-8 text-xs bg-white mt-1">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="7">7 days</SelectItem>
                          <SelectItem value="30">30 days</SelectItem>
                          <SelectItem value="90">90 days</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="col-span-2">
                      <Label className="text-xs">Auditor Justification *</Label>
                      <Input
                        className="h-8 text-xs bg-white mt-1"
                        placeholder="e.g., Legacy staging bucket scheduled for decommission Q2"
                        value={snoozeReason}
                        onChange={(e) => setSnoozeReason(e.target.value)}
                      />
                    </div>
                  </div>
                  <div className="flex justify-end gap-2">
                    <Button size="sm" variant="ghost" onClick={() => setSnoozeOpen(false)}>
                      Cancel
                    </Button>
                    <Button
                      size="sm"
                      disabled={snoozeReason.trim().length < 3 || snoozeMonitor.isPending}
                      onClick={() =>
                        snoozeMonitor.mutate({
                          clientId,
                          monitorId: selectedMonitor.id,
                          days: Number(snoozeDays),
                          reason: snoozeReason.trim(),
                        })
                      }
                    >
                      Save Exception
                    </Button>
                  </div>
                </div>
              )}

              {selectedMonitor.status === "snoozed" && selectedMonitor.snoozeReason && (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs space-y-1">
                  <p className="font-semibold text-slate-800">Active Exception / Snooze</p>
                  <p className="text-slate-600">{selectedMonitor.snoozeReason}</p>
                  {selectedMonitor.snoozedUntil && (
                    <p className="text-slate-500">
                      Expires: {new Date(selectedMonitor.snoozedUntil).toLocaleDateString()}
                    </p>
                  )}
                </div>
              )}

              {/* Check Metadata & Mapped Controls */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-2 text-xs">
                <div>
                  <span className="font-semibold text-slate-700">API / Query Method: </span>
                  <code className="bg-white px-1.5 py-0.5 rounded border text-[11px] text-slate-800">
                    {selectedMonitor.checkMethod}
                  </code>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-semibold text-slate-700">Mapped Controls:</span>
                  {selectedMonitor.frameworks.map((fw: string) => (
                    <Badge key={fw} variant="secondary" className="text-[10px]">
                      {fw}
                    </Badge>
                  ))}
                  {selectedMonitor.controlCodes.map((code: string) => (
                    <Badge key={code} variant="outline" className="text-[10px] font-mono bg-white">
                      {code}
                    </Badge>
                  ))}
                </div>
              </div>

              {/* Failing & Passing Resources Drilldown */}
              <div className="space-y-2.5">
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                  <Activity className="h-4 w-4 text-[#1C4D8D]" />
                  Evaluated Resources ({selectedMonitor.resources.length})
                </h3>
                <div className="space-y-2">
                  {selectedMonitor.resources.map((res: any, idx: number) => (
                    <div
                      key={`${res.resourceId}-${idx}`}
                      className={`rounded-xl border p-3 text-xs space-y-1 ${
                        res.status === "fail"
                          ? "border-rose-200 bg-rose-50/50"
                          : "border-emerald-200 bg-emerald-50/40"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-semibold text-slate-900 break-all">{res.resourceName}</p>
                          <p className="font-mono text-[11px] text-slate-500 break-all">{res.resourceId}</p>
                        </div>
                        <Badge
                          variant="outline"
                          className={
                            res.status === "fail"
                              ? "bg-rose-100 text-rose-800 border-rose-200 shrink-0"
                              : "bg-emerald-100 text-emerald-800 border-emerald-200 shrink-0"
                          }
                        >
                          {res.status === "fail" ? "Failing" : "Passing"}
                        </Badge>
                      </div>
                      <p className="text-slate-700">{res.reason}</p>
                      <p className="text-[11px] text-slate-500">
                        {res.resourceType} · Scope: {res.regionOrScope}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Remediation Playbook */}
              <div className="space-y-2">
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                  <Wrench className="h-4 w-4 text-[#1C4D8D]" />
                  Remediation Playbook
                </h3>
                <ol className="list-decimal list-inside space-y-1.5 text-xs text-slate-700 rounded-xl border border-slate-200 bg-white p-3.5">
                  {selectedMonitor.remediationSteps.map((step: string, i: number) => (
                    <li key={i} className="leading-relaxed">
                      {step}
                    </li>
                  ))}
                </ol>
              </div>

              {/* Jira / Linear Ticket Creation Panel */}
              <div className="rounded-xl border border-indigo-200 bg-indigo-50/40 p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                    <Ticket className="h-4 w-4 text-indigo-600" />
                    Remediation Ticketing (Jira / Linear)
                  </h3>
                  {selectedMonitor.ticket && (
                    <Badge variant="outline" className="bg-white text-indigo-700 border-indigo-200 font-mono text-xs">
                      {selectedMonitor.ticket.key}
                    </Badge>
                  )}
                </div>

                {selectedMonitor.ticket ? (
                  <div className="text-xs text-slate-700 flex items-center justify-between bg-white rounded-lg border border-indigo-100 p-3">
                    <div>
                      <p className="font-semibold text-slate-900">
                        Linked {selectedMonitor.ticket.provider.toUpperCase()} Ticket: {selectedMonitor.ticket.key}
                      </p>
                      {selectedMonitor.ticket.createdAt && (
                        <p className="text-slate-500 mt-0.5">
                          Created {new Date(selectedMonitor.ticket.createdAt).toLocaleString()}
                        </p>
                      )}
                    </div>
                    {selectedMonitor.ticket.url && (
                      <a
                        href={selectedMonitor.ticket.url}
                        target={selectedMonitor.ticket.url.startsWith("http") ? "_blank" : undefined}
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-indigo-700 font-semibold hover:underline"
                      >
                        Open Ticket <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <Label className="text-xs">Destination</Label>
                        <Select
                          value={ticketProvider}
                          onValueChange={(v) => setTicketProvider(v as "jira" | "linear" | "internal")}
                        >
                          <SelectTrigger className="h-8 text-xs bg-white mt-1">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="jira">
                              Jira {summary?.jiraConnected ? "(Live API)" : "(Tracked)"}
                            </SelectItem>
                            <SelectItem value="linear">
                              Linear {summary?.linearConnected ? "(Live API)" : "(Tracked)"}
                            </SelectItem>
                            <SelectItem value="internal">Internal Remediation Task</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <div>
                        <Label className="text-xs">
                          {ticketProvider === "jira" ? "Jira Project Key" : ticketProvider === "linear" ? "Linear Team Key" : "Queue"}
                        </Label>
                        <Input
                          className="h-8 text-xs bg-white mt-1"
                          value={ticketProjectKey}
                          onChange={(e) => setTicketProjectKey(e.target.value)}
                          placeholder={ticketProvider === "jira" ? "SEC" : "ENG"}
                        />
                      </div>
                    </div>
                    <div>
                      <Label className="text-xs">Engineer Notes (Optional)</Label>
                      <Textarea
                        className="text-xs bg-white mt-1 min-h-[60px]"
                        placeholder="Add owner context, target sprint, or rollback constraints..."
                        value={ticketNotes}
                        onChange={(e) => setTicketNotes(e.target.value)}
                      />
                    </div>
                    <Button
                      size="sm"
                      className="bg-indigo-600 hover:bg-indigo-700 text-white w-full gap-1.5"
                      disabled={createTicket.isPending}
                      onClick={() =>
                        createTicket.mutate({
                          clientId,
                          monitorId: selectedMonitor.id,
                          provider: ticketProvider,
                          projectKey: ticketProjectKey,
                          teamId: ticketProjectKey,
                          notes: ticketNotes || undefined,
                        })
                      }
                    >
                      {createTicket.isPending ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Ticket className="h-3.5 w-3.5" />
                      )}
                      Create {ticketProvider === "jira" ? "Jira" : ticketProvider === "linear" ? "Linear" : "Remediation"} Ticket
                    </Button>
                  </div>
                )}
              </div>
            </div>
          )}
        </SheetContent>
      </Sheet>

      {/* Slack / Teams / Email Real-Time Alerting Modal */}
      <Dialog open={alertsOpen} onOpenChange={setAlertsOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Bell className="h-4 w-4 text-[#1C4D8D]" />
              Real-Time Monitor & SLA Alerts
            </DialogTitle>
            <DialogDescription className="text-xs">
              Send instant notifications to Slack, Microsoft Teams, or Email whenever a monitor fails, an SLA is within 24h of breach, or an HRIS leaver retains active accounts.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3.5 py-2">
            <div className="space-y-1">
              <Label className="text-xs font-semibold">Slack Incoming Webhook URL</Label>
              <Input
                value={slackUrl}
                onChange={(e) => setSlackUrl(e.target.value)}
                placeholder="https://hooks.slack.com/services/T000/B000/XXXX"
                className="h-9 text-xs"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs font-semibold">Microsoft Teams Webhook URL</Label>
              <Input
                value={teamsUrl}
                onChange={(e) => setTeamsUrl(e.target.value)}
                placeholder="https://outlook.office.com/webhook/..."
                className="h-9 text-xs"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs font-semibold">Alert Email Recipients (comma-separated)</Label>
              <Input
                value={alertEmailsText}
                onChange={(e) => setAlertEmailsText(e.target.value)}
                placeholder="secops@company.com, ciso@company.com"
                className="h-9 text-xs"
              />
            </div>
            <div className="space-y-2 rounded-lg border bg-slate-50 p-3 text-xs">
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={notifyFailure} onChange={(e) => setNotifyFailure(e.target.checked)} className="accent-[#1C4D8D]" />
                Alert on failing Critical / High automated monitors
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={notifySla24h} onChange={(e) => setNotifySla24h(e.target.checked)} className="accent-[#1C4D8D]" />
                Alert when remediation SLA is ≤ 24 hours from breach
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={notifyLeaver} onChange={(e) => setNotifyLeaver(e.target.checked)} className="accent-[#1C4D8D]" />
                Alert on HRIS terminated leavers with active app accounts
              </label>
            </div>
            <div className="flex items-center justify-between gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={testAlert.isPending}
                onClick={() => testAlert.mutate({ clientId })}
              >
                {testAlert.isPending && <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />}
                Send Test Alert
              </Button>
              <div className="flex gap-2">
                <Button type="button" variant="ghost" size="sm" onClick={() => setAlertsOpen(false)}>
                  Cancel
                </Button>
                <Button
                  type="button"
                  size="sm"
                  className="bg-[#1C4D8D] hover:bg-[#163d70] text-white"
                  disabled={saveAlertCfg.isPending}
                  onClick={() =>
                    saveAlertCfg.mutate({
                      clientId,
                      slackWebhookUrl: slackUrl,
                      teamsWebhookUrl: teamsUrl,
                      alertEmails: alertEmailsText.split(",").map((s) => s.trim()).filter(Boolean),
                      notifyOnFailure: notifyFailure,
                      notifyOnSla24h: notifySla24h,
                      notifyOnLeaverRisk: notifyLeaver,
                    })
                  }
                >
                  {saveAlertCfg.isPending && <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />}
                  Save Alert Rules
                </Button>
              </div>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Live GitHub Security Posture & Evidence Sync Dialog */}
      <Dialog open={ghPostureOpen} onOpenChange={setGhPostureOpen}>
        <DialogContent className="sm:max-w-[540px]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-emerald-600" />
              Live GitHub Posture Collector & Evidence Sync
            </DialogTitle>
            <DialogDescription>
              Inspect branch protection, SECURITY.md, Dependabot, and Secret Scanning live via the GitHub API and publish a SHA-256 signed evidence artifact into Audit Preparation Hub.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 pt-2">
            <div className="space-y-1.5">
              <Label className="text-xs font-medium">GitHub Repository URL (optional — auto-detects from registered apps if blank)</Label>
              <Input
                placeholder="https://github.com/owner/repository"
                value={ghRepoUrl}
                onChange={(e) => setGhRepoUrl(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-medium">GitHub PAT (optional — required for private repos or branch protection inspection)</Label>
              <Input
                type="password"
                placeholder="ghp_..."
                value={ghToken}
                onChange={(e) => setGhToken(e.target.value)}
              />
            </div>
            {ghPostureResult && (
              <div className="rounded-xl border border-border/70 bg-muted/30 p-3.5 space-y-2.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-foreground">
                    {ghPostureResult.repository} ({ghPostureResult.defaultBranch})
                  </span>
                  <Badge variant="outline" className="font-mono text-[10px]">
                    {ghPostureResult.snapshotHash}
                  </Badge>
                </div>
                <div className="space-y-1.5">
                  {ghPostureResult.checks?.map((c: any) => (
                    <div key={c.id} className="flex items-start justify-between gap-2 bg-background rounded-lg p-2 border border-border/60">
                      <div>
                        <div className="font-medium text-foreground">{c.label}</div>
                        <div className="text-[11px] text-muted-foreground">{c.detail}</div>
                      </div>
                      <Badge
                        variant={c.status === "passing" ? "secondary" : c.status === "failing" ? "destructive" : "outline"}
                        className="text-[10px] shrink-0 uppercase"
                      >
                        {c.status}
                      </Badge>
                    </div>
                  ))}
                </div>
                {ghPostureResult.publishedEvidenceCode && (
                  <div className="text-[11px] text-emerald-700 font-medium pt-1">
                    Published to Audit Hub Evidence as <span className="font-mono">{ghPostureResult.publishedEvidenceCode}</span>
                  </div>
                )}
              </div>
            )}
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="ghost" size="sm" onClick={() => setGhPostureOpen(false)}>
                Close
              </Button>
              <Button
                size="sm"
                className="bg-[#1C4D8D] hover:bg-[#163d70] text-white gap-1.5"
                disabled={runLiveGithubPosture.isPending || clientId <= 0}
                onClick={() =>
                  runLiveGithubPosture.mutate({
                    clientId,
                    repoUrl: ghRepoUrl || undefined,
                    githubToken: ghToken || undefined,
                    publishEvidence: true,
                  })
                }
              >
                {runLiveGithubPosture.isPending ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Play className="h-3.5 w-3.5" />
                )}
                Collect & Publish Evidence
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </DashboardLayout>
  );
}
