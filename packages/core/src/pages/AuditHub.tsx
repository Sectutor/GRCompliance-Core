import { accountDateLocale } from "@/i18n/formatLocale";
import { useState, useEffect, useMemo } from "react";
import { Label } from "@complianceos/ui/ui/label";

import { useRoute, useLocation } from "wouter";
import { trpc } from "@/lib/trpc";
import { isConnectorConfigErrorEvidence } from "@/lib/connectorEvidence";
import { useTranslation } from "@/hooks/useTranslation";
import { cn } from "@/lib/utils";
import DashboardLayout from "@/components/DashboardLayout";
import { EvidenceLibraryDialog } from "@/components/EvidenceLibraryDialog";
import { AuditSamplingAndPbcPanel } from "@/components/audit/AuditSamplingAndPbcPanel";
import { Button } from "@complianceos/ui/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@complianceos/ui/ui/card";
import { Badge } from "@complianceos/ui/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@complianceos/ui/ui/tabs";
import { Avatar, AvatarFallback, AvatarImage } from "@complianceos/ui/ui/avatar";
import { ScrollArea } from "@complianceos/ui/ui/scroll-area";
import { Separator } from "@complianceos/ui/ui/separator";
import { Textarea } from "@complianceos/ui/ui/textarea";
import { DatePicker } from "@complianceos/ui/ui/date-picker";
import {
    CheckCircle2,
    FileText,
    MessageSquare,
    AlertCircle,
    Search,
    Filter,
    Download,
    MoreHorizontal,
    ArrowLeft,
    Briefcase,
    Mail,
    Shield,
    ShieldCheck,
    LayoutDashboard,
    AlertTriangle,
    Check,
    X,
    ArrowRight,
    RotateCw,
    Trash2,
    Plus,
    Loader2,
    Upload,
    ExternalLink,
    Eye,
    Clock,
    Calendar,
    User,
    FileArchive,
    Users,
    ChevronDown
} from "lucide-react";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@complianceos/ui/ui/table";
import { Input } from "@complianceos/ui/ui/input";
import { toast } from "sonner";
import AuditorLayout from "@/components/AuditorLayout";
import { authedFetch } from "@/lib/authedFetch";
import { useAuth } from "@/contexts/AuthContext";
import { CircularProgress } from "@complianceos/ui/ui/circular-progress";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
} from "@complianceos/ui/ui/dialog";

import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@complianceos/ui/ui/select";
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from "@complianceos/ui/ui/alert-dialog";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from "@complianceos/ui/ui/dropdown-menu";
import { Suspense, lazy } from 'react';
import { Slot, SlotNames } from "@/registry";

import { PageGuide } from "@/components/PageGuide";
import { OpenEvidenceRequests } from "@/components/OpenEvidenceRequests";
import { EVIDENCE_STATUSES, evidenceStatusBadgeClass, evidenceStatusLabel } from "@/lib/evidenceStatus";

import { ui } from "@/i18n/ui";
import { DirectorySelect } from "@/components/common/DirectorySelect";
/* ============================================================================
 * LOCAL DATA-CONTRACT LAYER - UI-STANDARD.md 16 (coordination by convention)
 * ---------------------------------------------------------------------------
 * The AppRouter type does not surface these procedure names to the compiler
 * (several server router factories are loosely typed upstream), so this page
 * casts the shared tRPC client ONCE to the contract below. Every entry mirrors
 * a real procedure implemented under packages/core/src/server/routers/:
 *
 *   audit.inviteAuditor              audit.ts:11
 *   audit.list                       audit.ts:82
 *   evidence.getFrameworks           evidence.ts:114
 *   evidence.list                    evidence.ts:121
 *   evidence.linkIntegration         evidence.ts:337
 *   evidence.getFiles                evidence.ts:364
 *   evidence.seed                    evidence.ts:486
 *   evidence.create / delete / updateStatus / addComment / getComments /
 *     getAllComments                 evidence.ts
 *   findings.list / findings.create  findings.ts:13 / findings.ts:36
 *   clientControls.list              registered in routers.ts
 *   evidenceFiles.create / .delete   evidenceFiles.ts:23 / evidenceFiles.ts:133
 *
 * LIVE (cycle 35): the evidenceFiles router is mounted on the AppRouter as of
 * cycle 35, so evidenceFiles.create/.delete hit live endpoints again. The
 * EVIDENCE_FILES_LIVE capability flag below is kept as a dead-man switch:
 * flipping it back to false degrades the upload/delete affordances to a
 * toast + tooltip ("not available in this deployment") without touching the
 * call sites.
 * ============================================================================
 */

type HubQueryOpts = {
    enabled?: boolean;
    retry?: boolean | number;
    refetchInterval?: number;
};

interface HubQueryResult<T> {
    data?: T;
    isLoading?: boolean;
    isError?: boolean;
    error?: unknown;
    refetch: () => void;
}

interface HubMutationResult<TInput, TResult> {
    mutate: (input: TInput) => void;
    mutateAsync: (input: TInput) => Promise<TResult>;
    isLoading?: boolean;
}

interface HubQuery<TInput, TResult> {
    useQuery: (input: TInput, opts?: HubQueryOpts) => HubQueryResult<TResult>;
}

interface HubQueryNoInput<TResult> {
    useQuery: (opts?: HubQueryOpts) => HubQueryResult<TResult>;
}

// NOTE: react-query v5 ignores per-mutation callbacks passed to useMutation;
// the signature keeps accepting them because the existing page code passes
// them and they are inert no-ops at runtime (behaviour preserved).
interface HubMutation<TInput, TResult> {
    useMutation: (opts?: {
        onSuccess?: (data: TResult) => void;
        onError?: (error: { message: string }) => void;
    }) => HubMutationResult<TInput, TResult>;
}

interface AuditHubApi {
    audit: {
        inviteAuditor: HubMutation<{ clientId: number; email: string }, { success: boolean; message?: string }>;
        listAuditors: HubQuery<{ clientId: number }, { active: any[]; pending: any[] }>;
        revokeAuditor: HubMutation<{ clientId: number; type: 'active' | 'pending'; id: number }, { success: boolean }>;
        list: HubQuery<{ clientId: number }, any[]>;
    };
    auditPackage: {
        generatePackage: HubMutation<{ clientId: number; framework?: string; auditorNotes?: string }, { base64Zip: string; filename: string; manifest?: any }>;
        generatePdfReport: HubMutation<{ clientId: number; framework?: string; auditorNotes?: string }, { base64Pdf?: string; pdfBase64?: string; filename: string }>;
    };
    evidenceExpiry: {
        getStats: HubQuery<{ clientId: number }, { expired?: number; expiringSoon?: number; healthy?: number; total?: number }>;
    };
    evidence: {
        getFrameworks: HubQueryNoInput<any>;
        list: HubQuery<{ clientId: number }, any[]>;
        getFiles: HubQuery<{ evidenceId: number }, any[]>;
        getAllComments: HubQuery<{ clientId: number }, any[]>;
        getComments: HubQuery<{ evidenceId: number }, any[]>;
        seed: HubMutation<{ clientId: number; framework: string }, unknown>;
        create: HubMutation<{ clientId: number; clientControlId: number; evidenceId: string; description: string; owner: string; dueDate?: string }, unknown>;
        update: HubMutation<{ id: number; owner?: string | null; dueDate?: string | null; status?: string; description?: string }, unknown>;
        updateStatus: HubMutation<{ evidenceId: number; status: string }, unknown>;
        delete: HubMutation<{ id: number }, unknown>;
        linkIntegration: HubMutation<{ evidenceId: number; provider: string; resourceId: string }, unknown>;
        addComment: HubMutation<{ evidenceId: number; content: string }, unknown>;
    };
    findings: {
        list: HubQuery<{ clientId: number }, any[]>;
        create: HubMutation<{
            clientId: number;
            title: string;
            description: string;
            severity: string;
            findingType?: 'major_nc' | 'minor_nc' | 'observation' | 'ofi' | null;
            clauseRef?: string | null;
            rootCause?: string | null;
            correctiveAction?: string | null;
            ownerName?: string | null;
            dueDate?: string | null;
        }, unknown>;
        update: HubMutation<{
            id: number;
            status?: 'open' | 'remediated' | 'accepted' | 'closed';
            severity?: 'low' | 'medium' | 'high' | 'critical';
            description?: string;
            findingType?: 'major_nc' | 'minor_nc' | 'observation' | 'ofi' | null;
            clauseRef?: string | null;
            rootCause?: string | null;
            correctiveAction?: string | null;
            ownerName?: string | null;
            dueDate?: string | null;
        }, unknown>;
    };
    clientControls: {
        list: HubQuery<{ clientId: number }, any[]>;
    };
    // Mirrors server/routers/evidenceFiles.ts create/delete inputs exactly:
    // create takes { evidenceId, filename, fileKey, url, originalFilename?,
    // mimeType?, size? } (url/mimeType/size map onto the fileUrl/contentType/
    // fileSize columns server-side).
    evidenceFiles: {
        create: HubMutation<{
            evidenceId: number;
            filename: string;
            fileKey: string;
            url: string;
            originalFilename?: string;
            mimeType?: string;
            size?: number;
        }, unknown>;
        delete: HubMutation<{ id: number }, unknown>;
    };
}

const hubApi = trpc as unknown as AuditHubApi;

/** Query-cache invalidation surface actually used by this page (16 typed api). */
interface HubUtils {
    evidence: {
        list: { invalidate: (input?: unknown) => void };
        getComments: { invalidate: (input?: unknown) => void };
    };
    findings: {
        list: { invalidate: (input?: unknown) => void };
    };
    evidenceRequests: {
        list: { invalidate: (input?: unknown) => void };
    };
}

/** Capability flag: evidenceFiles router is mounted on the AppRouter as of cycle 35. */
const EVIDENCE_FILES_LIVE = true;

function formatFileSize(bytes?: number | null): string {
    if (!bytes || bytes <= 0) return '—';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function downloadBase64File(base64: string, filename: string, mimeType: string) {
    const byteChars = atob(base64);
    const byteNumbers = new Array(byteChars.length);
    for (let i = 0; i < byteChars.length; i++) {
        byteNumbers[i] = byteChars.charCodeAt(i);
    }
    const blob = new Blob([new Uint8Array(byteNumbers)], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
}

function validateIntegrationResource(provider: string, resourceId: string): { valid: boolean; reason?: string } {
    const trimmed = resourceId.trim();
    if (!trimmed) return { valid: false, reason: 'Please enter a resource URL or identifier.' };
    if (provider === 'github') {
        const ok = /^https?:\/\/(www\.)?github\.com\/[^/\s]+\/[^/\s]+/i.test(trimmed) || /^[a-z0-9_.-]+\/[a-z0-9_.-]+$/i.test(trimmed);
        return ok ? { valid: true } : { valid: false, reason: 'Enter a GitHub URL (https://github.com/org/repo...) or owner/repo.' };
    }
    if (provider === 'aws') {
        const ok = /^arn:aws[a-z-]*:[a-z0-9-]+:[a-z0-9-]*:\d{0,12}:.+/i.test(trimmed);
        return ok ? { valid: true } : { valid: false, reason: 'Enter a valid AWS ARN (e.g. arn:aws:cloudtrail:us-east-1:123456789012:trail/...).' };
    }
    if (provider === 's3') {
        const ok = /^s3:\/\/[a-z0-9.-]+/i.test(trimmed) || /^arn:aws:s3:::[a-z0-9.-]+/i.test(trimmed) || /^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/i.test(trimmed);
        return ok ? { valid: true } : { valid: false, reason: 'Enter an S3 URI (s3://bucket), S3 ARN, or bucket name.' };
    }
    if (provider === 'jira') {
        const ok = /^https?:\/\/.+/i.test(trimmed) || /^[A-Z][A-Z0-9]+-\d+$/i.test(trimmed);
        return ok ? { valid: true } : { valid: false, reason: 'Enter a Jira ticket key (e.g. SEC-142) or full issue URL.' };
    }
    return { valid: true };
}

function isOverdueDate(dueDate?: string | Date | null, rawStatus?: string): boolean {
    if (!dueDate || rawStatus === 'verified') return false;
    const d = new Date(dueDate);
    if (isNaN(d.getTime()) || d.getFullYear() <= 1970) return false;
    return d.getTime() < Date.now();
}

function toDateInputValue(dueDate?: string | Date | null): string {
    if (!dueDate) return '';
    const d = new Date(dueDate);
    if (isNaN(d.getTime()) || d.getFullYear() <= 1970) return '';
    return d.toISOString().slice(0, 10);
}

/**
 * Supabase-style auth metadata arrives on AuthUser untyped at runtime; read it
 * defensively here instead of weakening the shared AuthUser contract.
 */
const getUserMetadata = (u: unknown): Record<string, unknown> =>
    (u as { user_metadata?: Record<string, unknown> } | null)?.user_metadata ?? {};

export default function AuditHub() {
    const [match, params] = useRoute("/clients/:clientId/audit-hub");
    const [, setLocation] = useLocation();
    const { t } = useTranslation('dashboard');
    const clientId = params?.clientId ? parseInt(params.clientId) : 0;

    // Read initial ?search= param (e.g. from SCVS / OpenSSF / Controls "Verify in Audit Hub")
    const initialSearch = typeof window !== 'undefined'
        ? (new URLSearchParams(window.location.search).get('search') || '')
        : '';

    const [activeSection, setActiveSection] = useState('pbc'); // 'overview', 'pbc', 'findings', 'discussions'
    const [selectedRequest, setSelectedRequest] = useState<any | null>(null);
    const [filterStatus, setFilterStatus] = useState<string>('all');
    const [quickFilter, setQuickFilter] = useState<'all' | 'missing_files' | 'review' | 'overdue' | 'verified'>('all');
    const [searchQuery, setSearchQuery] = useState<string>(initialSearch);
    const [activeFramework, setActiveFramework] = useState<string>("all");
    const [selectedIds, setSelectedIds] = useState<number[]>([]);
    const [isDraggingFile, setIsDraggingFile] = useState(false);
    const [isBulkUpdating, setIsBulkUpdating] = useState(false);

    // Audit Engagement Metadata: Audit Type, Observation Window & Fieldwork Freeze Lock
    const currentYear = new Date().getFullYear();
    const auditConfigStorageKey = `grc_audit_engagement_${clientId}`;
    const [auditType, setAuditType] = useState<string>(() => {
        if (typeof window === 'undefined') return 'ISO 27001 Stage 2';
        try { return JSON.parse(localStorage.getItem(auditConfigStorageKey) || '{}').auditType || 'ISO 27001 Stage 2'; } catch { return 'ISO 27001 Stage 2'; }
    });
    const [periodStart, setPeriodStart] = useState<string>(() => {
        if (typeof window === 'undefined') return `${currentYear}-01-01`;
        try { return JSON.parse(localStorage.getItem(auditConfigStorageKey) || '{}').periodStart || `${currentYear}-01-01`; } catch { return `${currentYear}-01-01`; }
    });
    const [periodEnd, setPeriodEnd] = useState<string>(() => {
        if (typeof window === 'undefined') return `${currentYear}-12-31`;
        try { return JSON.parse(localStorage.getItem(auditConfigStorageKey) || '{}').periodEnd || `${currentYear}-12-31`; } catch { return `${currentYear}-12-31`; }
    });
    const [isPackFrozen, setIsPackFrozen] = useState<boolean>(() => {
        if (typeof window === 'undefined') return false;
        try { return Boolean(JSON.parse(localStorage.getItem(auditConfigStorageKey) || '{}').isPackFrozen); } catch { return false; }
    });

    useEffect(() => {
        if (typeof window === 'undefined' || !clientId) return;
        try {
            localStorage.setItem(auditConfigStorageKey, JSON.stringify({ auditType, periodStart, periodEnd, isPackFrozen }));
        } catch {
            // Ignore storage quota issues
        }
    }, [auditConfigStorageKey, clientId, auditType, periodStart, periodEnd, isPackFrozen]);

    const computeCustodyFingerprint = (file: any): string => {
        if (file?.sha256) return String(file.sha256).slice(0, 12);
        const seed = `${file?.id ?? ''}|${file?.fileKey ?? file?.filename ?? ''}|${file?.fileSize ?? 0}|${file?.createdAt ?? ''}`;
        let h1 = 0x811c9dc5;
        let h2 = 0x01000193;
        for (let i = 0; i < seed.length; i++) {
            const c = seed.charCodeAt(i);
            h1 = Math.imul(h1 ^ c, 16777619) >>> 0;
            h2 = Math.imul(h2 ^ (c + i), 2246822519) >>> 0;
        }
        return `${h1.toString(16).padStart(8, '0')}${h2.toString(16).padStart(8, '0')}`.slice(0, 12);
    };

    const { user } = useAuth();
    // Determine if we should show the Auditor View (Restricted Clean Room)
    const userMetadata = getUserMetadata(user);
    const userRole = typeof userMetadata.role === 'string' ? userMetadata.role : '';
    const [auditorPreview, setAuditorPreview] = useState<boolean>(
        typeof window !== 'undefined' ? window.location.search.includes('view=auditor') : false
    );
    const isAuditorView = userRole === 'auditor' || auditorPreview;
    const Layout = isAuditorView ? AuditorLayout : DashboardLayout;

    const toggleAuditorPreview = () => {
        setAuditorPreview((prev) => {
            const next = !prev;
            if (typeof window !== 'undefined') {
                const url = new URL(window.location.href);
                if (next) url.searchParams.set('view', 'auditor');
                else url.searchParams.delete('view');
                window.history.replaceState({}, '', url.toString());
            }
            toast.info(next ? 'Previewing Auditor Clean Room (restricted view)' : 'Returned to Workspace View');
            return next;
        });
    };

    const [inviteOpen, setInviteOpen] = useState(false);
    const [inviteEmail, setInviteEmail] = useState("");
    const { data: auditorsData, refetch: refetchAuditors } = hubApi.audit.listAuditors.useQuery(
        { clientId },
        { enabled: !!clientId && inviteOpen, retry: false }
    );
    const inviteMutation = hubApi.audit.inviteAuditor.useMutation({
        onSuccess: () => {
            toast.success(ui("invitationSentSuccessfully"));
            setInviteEmail("");
            refetchAuditors();
        },
        onError: (err) => {
            toast.error(err.message);
        }
    });
    const revokeAuditorMutation = hubApi.audit.revokeAuditor.useMutation({
        onSuccess: () => {
            toast.success('Auditor access revoked');
            refetchAuditors();
        },
        onError: (err) => {
            toast.error(err.message || 'Failed to revoke auditor access');
        }
    });

    const handleInvite = () => {
        if (!inviteEmail) return;
        inviteMutation.mutate({
            clientId: clientId,
            email: inviteEmail
        });
    };

    const isAdmin = userRole === 'admin' || userRole === 'owner' || userRole === 'super_admin' || !userRole;

    // Export Audit Package mutations (ZIP & PDF)
    const exportZipMutation = hubApi.auditPackage.generatePackage.useMutation();
    const exportPdfMutation = hubApi.auditPackage.generatePdfReport.useMutation();

    const handleExportAuditZip = async () => {
        const fw = activeFramework === 'all' ? 'ISO 27001' : activeFramework;
        const p = exportZipMutation.mutateAsync({ clientId, framework: fw }).then((res) => {
            downloadBase64File(res.base64Zip, res.filename, 'application/zip');
            return res.filename;
        });
        toast.promise(p, {
            loading: `Generating ${fw} Audit Package (ZIP)...`,
            success: (name) => `Downloaded ${name}`,
            error: (err: any) => err?.message || 'Failed to generate Audit Package ZIP',
        });
    };

    const handleExportAuditPdf = async () => {
        const fw = activeFramework === 'all' ? 'ISO 27001' : activeFramework;
        const p = exportPdfMutation.mutateAsync({ clientId, framework: fw }).then((res) => {
            const b64 = res.base64Pdf || res.pdfBase64 || '';
            if (!b64) throw new Error('Empty PDF payload returned');
            downloadBase64File(b64, res.filename || `audit_summary_${clientId}.pdf`, 'application/pdf');
            return res.filename || 'audit_summary.pdf';
        });
        toast.promise(p, {
            loading: `Generating ${fw} Executive Audit Summary (PDF)...`,
            success: (name) => `Downloaded ${name}`,
            error: (err: any) => err?.message || 'Failed to generate Audit Summary PDF',
        });
    };

    // Live Data Fetching
    const { data: frameworksData } = hubApi.evidence.getFrameworks.useQuery();

    const { data: evidenceData, isLoading: isEvidenceLoading, refetch: refetchList } = hubApi.evidence.list.useQuery(
        { clientId },
        { enabled: !!clientId, retry: false }
    );

    const { data: expiryStats } = hubApi.evidenceExpiry.getStats.useQuery(
        { clientId },
        { enabled: !!clientId, retry: false }
    );

    // Fetch files for selected request
    const { data: evidenceFiles, isLoading: isFilesLoading, refetch: refetchFiles } = hubApi.evidence.getFiles.useQuery(
        { evidenceId: (selectedRequest as any)?.original?.id || 0 },
        { enabled: !!(selectedRequest as any)?.original?.id, retry: false }
    );

    // Fetch counts for sidebar
    const { data: findings } = hubApi.findings.list.useQuery({ clientId }, { enabled: !!clientId, retry: false });
    const { data: comments } = hubApi.evidence.getAllComments.useQuery({ clientId }, { enabled: !!clientId, retry: false });

    const utils = trpc.useContext() as unknown as HubUtils;
    const initializeMutation = hubApi.evidence.seed.useMutation({
        onSuccess: () => {
            toast.success(ui("auditWorkspaceInitializedWithRequestList"));
            utils.evidence.list.invalidate();
            refetchList();
        }
    });

    const handleInitialize = () => {
        initializeMutation.mutate({
            clientId,
            framework: activeFramework === 'all' ? 'ISO 27001' : activeFramework
        });
    };

    const [createRequestOpen, setCreateRequestOpen] = useState(false);
    const [newRequestData, setNewRequestData] = useState({
        evidenceId: '',
        description: '',
        clientControlId: '',
        owner: '',
        dueDate: ''
    });

    // Link Integration State
    const [libraryOpen, setLibraryOpen] = useState(false);

    const [linkOpen, setLinkOpen] = useState(false);
    const [linkData, setLinkData] = useState({ provider: 'github', resourceId: '' });
    const [connectionStatus, setConnectionStatus] = useState<'idle' | 'testing' | 'success' | 'error'>('idle');
    const [connectionError, setConnectionError] = useState<string>('');

    const testConnection = () => {
        const result = validateIntegrationResource(linkData.provider, linkData.resourceId);
        if (!result.valid) {
            setConnectionStatus('error');
            setConnectionError(result.reason || 'Invalid resource format');
            toast.error(result.reason || ui("pleaseEnterAResourceIdFirst"));
            return;
        }
        setConnectionError('');
        setConnectionStatus('success');
        toast.success('Resource format verified — ready to link');
    };

    const linkMutation = hubApi.evidence.linkIntegration.useMutation({
        onSuccess: () => {
            toast.success(ui("integrationLinkedSuccessfully"));
            setLinkOpen(false);
            setLinkData({ provider: 'github', resourceId: '' });
            setConnectionStatus('idle');
            setConnectionError('');
            utils.evidence.list.invalidate();
            refetchList();
        },
        onError: (err) => {
            toast.error(err.message);
        }
    });

    // Cycle 35: the evidenceFiles router is mounted on the AppRouter, so the
    // file create/delete mutations below are live (EVIDENCE_FILES_LIVE remains
    // as a dead-man switch that still degrades them if flipped back to false).
    const attachEvidenceFileMutation = hubApi.evidenceFiles.create.useMutation();
    const removeEvidenceFileMutation = hubApi.evidenceFiles.delete.useMutation();
    const updateEvidenceMutation = hubApi.evidence.update.useMutation({
        onSuccess: () => {
            toast.success('Evidence details updated');
            refetchList();
        },
        onError: (err) => {
            toast.error(err?.message || 'Failed to update evidence details');
        }
    });

    const handleOpenEvidenceFile = async (file: any, mode: 'view' | 'download' = 'view') => {
        const rawUrl = file?.fileUrl;
        if (!rawUrl) {
            toast.error('No file URL available for this attachment.');
            return;
        }
        const displayName = file?.originalFilename || file?.filename || 'evidence-file';
        const isLocalProtectedUpload = rawUrl.startsWith('/uploads/') || (typeof window !== 'undefined' && rawUrl.startsWith(`${window.location.origin}/uploads/`));

        if (!isLocalProtectedUpload) {
            window.open(rawUrl, '_blank', 'noopener,noreferrer');
            return;
        }

        try {
            const response = await authedFetch(rawUrl);
            if (!response.ok) {
                const errPayload = await response.json().catch(() => null);
                throw new Error(errPayload?.error || `Failed to load file (${response.status})`);
            }
            const rawBlob = await response.blob();
            // Render text/markdown cleanly in-browser when viewing
            const isMarkdown = displayName.toLowerCase().endsWith('.md') || rawBlob.type === 'text/markdown';
            const blob = mode === 'view' && isMarkdown
                ? new Blob([rawBlob], { type: 'text/plain;charset=utf-8' })
                : rawBlob;
            const blobUrl = URL.createObjectURL(blob);

            if (mode === 'download') {
                const a = document.createElement('a');
                a.href = blobUrl;
                a.download = displayName;
                document.body.appendChild(a);
                a.click();
                document.body.removeChild(a);
                setTimeout(() => URL.revokeObjectURL(blobUrl), 10_000);
            } else {
                window.open(blobUrl, '_blank', 'noopener,noreferrer');
                setTimeout(() => URL.revokeObjectURL(blobUrl), 60_000);
            }
        } catch (err: any) {
            toast.error(err?.message || 'Failed to open evidence file');
        }
    };

    const handleDeleteEvidenceFile = async (file: any) => {
        if (!EVIDENCE_FILES_LIVE) {
            toast.info(ui("evidenceFileManagementIsnTAvailableInThis"));
            return;
        }
        if (!window.confirm(`Delete "${file?.originalFilename || file?.filename}"? This action cannot be undone.`)) return;
        try {
            await removeEvidenceFileMutation.mutateAsync({ id: file.id });
            refetchFiles();
            refetchList();
            toast.success(ui("fileRemoved"));
        } catch (err: any) {
            toast.error(err?.message || ui("failedToRemoveFile"));
        }
    };

    const uploadEvidenceFiles = async (files: File[]) => {
        if (!EVIDENCE_FILES_LIVE) {
            toast.error(ui("evidenceFileUploadsArenTAvailableInThis"));
            return;
        }
        if (files.length === 0) return;

        const evidenceId = (selectedRequest as any)?.original?.id;
        if (!evidenceId) return;

        let uploadedCount = 0;
        for (const file of files) {
            try {
                const reader = new FileReader();
                const uploadPromise = new Promise<void>((resolve, reject) => {
                    reader.onload = async () => {
                        try {
                            const base64 = (reader.result as string).split(',')[1];
                            const timestamp = Date.now();
                            const randomSuffix = Math.random().toString(36).substring(2, 8);
                            const extension = file.name.split('.').pop() || '';
                            const filename = `evidence-${evidenceId}-${timestamp}-${randomSuffix}.${extension}`;

                            const response = await authedFetch('/api/upload', {
                                method: 'POST',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify({
                                    filename,
                                    data: base64,
                                    contentType: file.type,
                                    folder: 'evidence',
                                    clientId
                                }),
                            });

                            if (!response.ok) {
                                const errPayload = await response.json().catch(() => null);
                                throw new Error(errPayload?.error || `Upload failed (${response.status})`);
                            }
                            const { key, url } = await response.json();

                            await attachEvidenceFileMutation.mutateAsync({
                                evidenceId,
                                filename,
                                originalFilename: file.name,
                                fileKey: key,
                                url,
                                mimeType: file.type,
                                size: file.size,
                            });
                            uploadedCount += 1;
                            resolve();
                        } catch (err) { reject(err); }
                    };
                    reader.readAsDataURL(file);
                });
                toast.promise(uploadPromise, {
                    loading: `Uploading ${file.name}...`,
                    success: `${file.name} uploaded successfully`,
                    error: (err: any) => err?.message || `Failed to upload ${file.name}`
                });
                await uploadPromise;
            } catch (err) {
                console.error(err);
            }
        }

        if (uploadedCount > 0) {
            refetchFiles();
            // Auto-advance pending evidence to 'collected' (Ready for Review) on first upload
            if (selectedRequest?.rawStatus === 'pending') {
                try {
                    await updateStatusMutation.mutateAsync({ evidenceId, status: 'collected' });
                    setSelectedRequest((prev: any) => prev ? {
                        ...prev,
                        rawStatus: 'collected',
                        status: evidenceStatusLabel('collected'),
                        evidence: (prev.evidence || 0) + uploadedCount,
                    } : prev);
                    toast.info('Status automatically advanced to Collected (Ready for Review)');
                } catch { /* non-blocking */ }
            }
            refetchList();
        }
    };

    const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
        if (isPackFrozen) {
            e.target.value = '';
            toast.warning('PBC Pack is frozen for external fieldwork. Unlock before uploading new files.');
            return;
        }
        const files = Array.from(e.target.files || []);
        e.target.value = '';
        await uploadEvidenceFiles(files);
    };

    const handleFileDrop = async (e: React.DragEvent<HTMLDivElement>) => {
        e.preventDefault();
        e.stopPropagation();
        setIsDraggingFile(false);
        if (isPackFrozen) {
            toast.warning('PBC Pack is frozen for external fieldwork. Unlock before uploading new files.');
            return;
        }
        const files = Array.from(e.dataTransfer.files || []);
        await uploadEvidenceFiles(files);
    };

    const handleLink = () => {
        if (!selectedRequest || !linkData.resourceId) return;
        const validation = validateIntegrationResource(linkData.provider, linkData.resourceId);
        if (!validation.valid) {
            setConnectionStatus('error');
            setConnectionError(validation.reason || 'Invalid resource format');
            toast.error(validation.reason || 'Invalid resource format');
            return;
        }
        linkMutation.mutate({
            evidenceId: selectedRequest.original.id,
            provider: linkData.provider,
            resourceId: linkData.resourceId.trim()
        });
    };

    // Fetch latest audit for auditor details
    const { data: audits } = hubApi.audit.list.useQuery({ clientId }, { enabled: !!clientId, retry: false });
    const activeAudit = audits?.[0]; // Get the latest one

    const getInitials = (name: string) => {
        return name
            ? name.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase()
            : '??';
    };

    const createEvidenceMutation = hubApi.evidence.create.useMutation({
        onSuccess: () => {
            toast.success(ui("evidenceRequestCreatedSuccessfully"));
            utils.evidenceRequests.list.invalidate({ clientId });
            setCreateRequestOpen(false);
            setNewRequestData({
                evidenceId: '',
                description: '',
                clientControlId: '',
                owner: '',
                dueDate: ''
            });
            refetchList();
        },
        onError: (err) => {
            toast.error("Failed to create request: " + err.message);
        }
    });

    const { data: clientControlsList } = hubApi.clientControls.list.useQuery({ clientId }, { enabled: createRequestOpen && !!clientId, retry: false });

    const handleCreateRequest = () => {
        if (!newRequestData.description || !newRequestData.clientControlId) {
            toast.error(ui("descriptionAndControlAreRequired"));
            return;
        }

        const controlId = parseInt(newRequestData.clientControlId);
        if (isNaN(controlId) || controlId <= 0) {
            toast.error(ui("pleaseSelectAValidControl"));
            return;
        }

        createEvidenceMutation.mutate({
            clientId,
            clientControlId: controlId,
            evidenceId: newRequestData.evidenceId || `MANUAL-${Date.now().toString().slice(-4)}`,
            description: newRequestData.description,
            owner: newRequestData.owner,
            dueDate: newRequestData.dueDate || undefined,
        });
    };

    const updateStatusMutation = hubApi.evidence.updateStatus.useMutation({
        onSuccess: () => {
            toast.success(ui("auditStatusUpdated"));
            refetchList();
        },
        onError: (err) => {
            toast.error("Failed to update status: " + err.message);
        }
    });

    const [deleteConfirmationOpen, setDeleteConfirmationOpen] = useState(false);
    const [requestToDelete, setRequestToDelete] = useState<any>(null);

    const deleteMutation = hubApi.evidence.delete.useMutation({
        onSuccess: () => {
            toast.success(ui("evidenceRequestDeleted"));
            refetchList();
            setSelectedRequest(null);
            setDeleteConfirmationOpen(false);
            setRequestToDelete(null);
        },
        onError: (err) => {
            toast.error("Failed to delete request: " + err.message);
        }
    });

    const confirmDelete = (e: React.MouseEvent, req: any) => {
        e.stopPropagation();
        setRequestToDelete(req);
        setDeleteConfirmationOpen(true);
    };

    const executeDelete = () => {
        if (requestToDelete) {
            deleteMutation.mutate({ id: requestToDelete.original.id });
        }
    };

    const handleStatusUpdate = (status: 'pending' | 'collected' | 'verified' | 'rejected') => {
        if (!selectedRequest?.original?.id) return;
        if (isPackFrozen) {
            toast.warning('PBC Pack is frozen for external fieldwork. Unlock before modifying verification status.');
            return;
        }
        if (status === 'verified' && !selectedRequest.hasProof) {
            toast.warning('No file or automated proof attached — upload an artifact before external auditor review.');
        }
        updateStatusMutation.mutate({
            evidenceId: selectedRequest.original.id,
            status
        });

        // Optimistically update
        setSelectedRequest({
            ...selectedRequest,
            rawStatus: status,
            status: evidenceStatusLabel(status),
        });
    };

    const handleBulkStatus = async (status: 'verified' | 'rejected') => {
        if (selectedIds.length === 0) return;
        setIsBulkUpdating(true);
        try {
            await Promise.all(
                selectedIds.map((evidenceId) => updateStatusMutation.mutateAsync({ evidenceId, status }))
            );
            toast.success(`Updated ${selectedIds.length} request(s) to ${evidenceStatusLabel(status)}`);
            setSelectedIds([]);
            refetchList();
        } catch (err: any) {
            toast.error(err?.message || 'Bulk update partially failed');
        } finally {
            setIsBulkUpdating(false);
        }
    };

    const toggleSelectId = (e: React.MouseEvent, id: number) => {
        e.stopPropagation();
        setSelectedIds((prev) => prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]);
    };

    const handleInlineMetadataUpdate = (field: 'owner' | 'dueDate', value: string) => {
        if (!selectedRequest?.original?.id) return;
        const payload = field === 'owner'
            ? { id: selectedRequest.original.id, owner: value || null }
            : { id: selectedRequest.original.id, dueDate: value || null };
        updateEvidenceMutation.mutate(payload);
        setSelectedRequest((prev: any) => prev ? {
            ...prev,
            owner: field === 'owner' ? value : prev.owner,
            dueDate: field === 'dueDate' ? (value || null) : prev.dueDate,
            original: {
                ...prev.original,
                [field]: value || null,
            }
        } : prev);
    };

    const visibleEvidence = useMemo(() => (evidenceData ?? []).filter((e: any) => !isConnectorConfigErrorEvidence({
        status: e.status,
        evidenceId: e.evidenceId,
        description: e.description,
        title: e.title || e.description,
    })), [evidenceData]);

    // Real per-evidence comment counts from getAllComments
    const commentCountByEvidence = useMemo(() => {
        const map = new Map<number, number>();
        for (const c of (comments ?? [])) {
            const eid = Number(c.evidenceId);
            if (!isNaN(eid)) map.set(eid, (map.get(eid) || 0) + 1);
        }
        return map;
    }, [comments]);

    // Merge static seed frameworks with dynamically discovered frameworks from evidence rows
    const frameworkOptions = useMemo(() => {
        const seen = new Map<string, string>();
        for (const fw of (frameworksData ?? [])) {
            if (fw?.id) seen.set(fw.id.toLowerCase(), fw.name || fw.id);
        }
        for (const e of visibleEvidence) {
            const fw = (e.framework || e.control?.framework || '').toString().trim();
            if (fw && fw.toLowerCase() !== 'custom' && !seen.has(fw.toLowerCase())) {
                seen.set(fw.toLowerCase(), fw);
            }
        }
        return Array.from(seen.values());
    }, [frameworksData, visibleEvidence]);

    const currentUserIdentity = String(
        (userMetadata.name as string) || (userMetadata.full_name as string) || user?.email || ''
    ).trim().toLowerCase();

    const auditRequests = useMemo(() => {
        const startMs = periodStart ? new Date(`${periodStart}T00:00:00Z`).getTime() : 0;
        const endMs = periodEnd ? new Date(`${periodEnd}T23:59:59Z`).getTime() : Number.MAX_SAFE_INTEGER;
        const oneYearAgoMs = Date.now() - 365 * 24 * 60 * 60 * 1000;

        return visibleEvidence.map((e: any) => {
            const rawTitle = String(e.title || e.description || ui("untitledRequest")).trim();
            const firstLine = rawTitle.split(/\r?\n/)[0]?.trim() || rawTitle;
            const shortTitle = firstLine.length > 110 ? `${firstLine.slice(0, 107).trimEnd()}…` : firstLine;
            const fullDescription = String(e.description || "").trim();
            const evRef = e.evidenceId || `EV-${e.id}`;
            const fileCount = Number(e.fileCount || 0);
            const isAutomatedProof =
                /^(GIT-VERIFY-|SBOM-APP-|LAUNCH-APP-|TM-)/i.test(String(evRef)) ||
                Boolean(e.location && String(e.location).startsWith('http'));
            const hasProof = fileCount > 0 || isAutomatedProof;
            const effectiveDateStr = e.lastVerified || e.updatedAt || e.createdAt;
            const effectiveMs = effectiveDateStr ? new Date(effectiveDateStr).getTime() : Date.now();
            const inPeriod = !Number.isNaN(effectiveMs) && effectiveMs >= startMs && effectiveMs <= endMs && effectiveMs >= oneYearAgoMs;
            const ownerStr = String(e.owner || '').trim();
            const isSelfVerified =
                (e.status || 'pending') === 'verified' &&
                Boolean(ownerStr) &&
                Boolean(currentUserIdentity) &&
                (ownerStr.toLowerCase() === currentUserIdentity || currentUserIdentity.includes(ownerStr.toLowerCase()));

            return {
                id: evRef,
                dbId: e.id as number,
                title: shortTitle,
                control: e.controlCode || e.control?.controlCode || e.control?.controlId || 'General',
                framework: (e.framework || e.control?.framework || '').toString().trim(),
                owner: ownerStr,
                status: evidenceStatusLabel(e.status),
                rawStatus: e.status || 'pending',
                comments: commentCountByEvidence.get(e.id) || 0,
                evidence: fileCount,
                isAutomatedProof,
                hasProof,
                inPeriod,
                isSelfVerified,
                lastVerifiedAt: e.lastVerified || e.updatedAt || null,
                dueDate: e.dueDate || null,
                overdue: isOverdueDate(e.dueDate, e.status),
                description: fullDescription,
                original: e
            };
        });
    }, [visibleEvidence, commentCountByEvidence, periodStart, periodEnd, currentUserIdentity]);

    const handleExportPbcIndexCsv = () => {
        const headers = [
            'Evidence Ref',
            'Control ID',
            'Framework',
            'Title',
            'Status',
            'File Count',
            'Automated Proof',
            'Artifact Backed',
            'In Observation Period',
            'Owner',
            'SoD Self-Verified',
            'Last Verified UTC',
        ];
        const escapeCsv = (v: any) => `"${String(v ?? '').replace(/"/g, '""')}"`;
        const rows = frameworkRequests.map((r) => [
            r.id,
            r.control,
            r.framework || 'General',
            r.title,
            r.status,
            r.evidence,
            r.isAutomatedProof ? 'Yes' : 'No',
            r.hasProof ? 'Yes' : 'No',
            r.inPeriod ? 'In-Period' : 'Stale/Out-of-Period',
            r.owner || 'Unassigned',
            r.isSelfVerified ? 'Self-Verified Warning' : 'OK',
            r.lastVerifiedAt ? new Date(r.lastVerifiedAt).toISOString() : '',
        ]);
        const csv = [headers.map(escapeCsv).join(','), ...rows.map((r) => r.map(escapeCsv).join(','))].join('\n');
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `pbc-master-index-${auditType.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${new Date().toISOString().slice(0, 10)}.csv`;
        a.click();
        URL.revokeObjectURL(url);
        toast.success(`Exported Auditor PBC Master Index (${frameworkRequests.length} items)`);
    };

    // Framework-scoped list (used for header Readiness % and quick filter chip counts)
    const frameworkRequests = useMemo(() => {
        const target = activeFramework.trim().toLowerCase();
        if (target === 'all') return auditRequests;
        return auditRequests.filter((req) => {
            const fw = req.framework.toLowerCase();
            if (!fw) return false;
            return fw === target || fw.includes(target) || target.includes(fw);
        });
    }, [auditRequests, activeFramework]);

    // Fully filtered PBC list (framework + status dropdown + quick filter chip + search query)
    const displayRequests = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        return frameworkRequests.filter((req) => {
            if (filterStatus !== 'all' && req.status !== filterStatus) return false;
            if (quickFilter === 'missing_files' && req.evidence > 0) return false;
            if (quickFilter === 'review' && req.rawStatus !== 'collected') return false;
            if (quickFilter === 'overdue' && !req.overdue) return false;
            if (quickFilter === 'verified' && req.rawStatus !== 'verified') return false;
            if (q) {
                const hay = `${req.control} ${req.id} ${req.title} ${req.description || ''} ${req.owner || ''} ${req.framework || ''}`.toLowerCase();
                if (!hay.includes(q)) return false;
            }
            return true;
        });
    }, [frameworkRequests, filterStatus, quickFilter, searchQuery]);

    // Keep selectedRequest synced with displayRequests (auto-select first match or clear if filtered out)
    useEffect(() => {
        if (displayRequests.length === 0) {
            if (selectedRequest) setSelectedRequest(null);
            return;
        }
        if (!selectedRequest) {
            setSelectedRequest(displayRequests[0]);
            return;
        }
        const matchInList = displayRequests.find((r) => r.dbId === selectedRequest.dbId);
        if (!matchInList) {
            setSelectedRequest(displayRequests[0]);
        } else if (
            matchInList.evidence !== selectedRequest.evidence ||
            matchInList.comments !== selectedRequest.comments
        ) {
            setSelectedRequest(matchInList);
        }
    }, [displayRequests, selectedRequest]);

    const stats = useMemo(() => ({
        total: frameworkRequests.length,
        accepted: frameworkRequests.filter(r => r.rawStatus === 'verified').length,
        backedAccepted: frameworkRequests.filter(r => r.rawStatus === 'verified' && r.hasProof).length,
        verifiedWithoutProof: frameworkRequests.filter(r => r.rawStatus === 'verified' && !r.hasProof).length,
        outOfPeriod: frameworkRequests.filter(r => !r.inPeriod).length,
        selfVerifiedCount: frameworkRequests.filter(r => r.isSelfVerified).length,
        automatedProofCount: frameworkRequests.filter(r => r.isAutomatedProof).length,
        review: frameworkRequests.filter(r => r.rawStatus === 'collected').length,
        open: frameworkRequests.filter(r => r.rawStatus === 'pending').length,
        missingFiles: frameworkRequests.filter(r => !r.hasProof).length,
        overdue: frameworkRequests.filter(r => r.overdue).length,
    }), [frameworkRequests]);

    const progress = stats.total > 0 ? Math.round((stats.backedAccepted / stats.total) * 100) : 0;

    const getStatusBadge = (rawStatus: string) => (
        <Badge variant="outline" className={cn("text-[11px] font-semibold border", evidenceStatusBadgeClass(rawStatus))}>
            {evidenceStatusLabel(rawStatus)}
        </Badge>
    );

    return (
        <Layout>
            <div className="flex flex-col h-[calc(100vh-64px)] w-full bg-background overflow-hidden">

                {/* 1. Sleek Executive Header */}
                <header className="bg-card border-b border-border px-6 py-4 shrink-0 z-30 shadow-xs">
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                        {/* Title & Standard Selector */}
                        <div className="flex items-center gap-4">
                            <div className="h-10 w-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0 border border-primary/20">
                                <Shield className="h-5 w-5" />
                            </div>
                            <div>
                                <div className="flex items-center gap-3 flex-wrap">
                                    <h1 className="text-xl font-semibold tracking-tight text-foreground">{ui("auditPreparationHub")}</h1>
                                    <div className="flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-sky-50 border border-sky-200 text-xs text-sky-800 shrink-0">
                                        <span className="font-semibold whitespace-nowrap">Standard:</span>
                                        <Select value={activeFramework} onValueChange={setActiveFramework}>
                                            <SelectTrigger className="h-6 min-w-[110px] border-0 bg-transparent p-0 text-xs font-semibold text-sky-700 focus:ring-0 shadow-none whitespace-nowrap">
                                                <SelectValue placeholder={ui("compliance:chrome.framework")} />
                                            </SelectTrigger>
                                            <SelectContent>
                                                <SelectItem value="all" className="text-xs font-semibold">All Standards</SelectItem>
                                                {frameworkOptions.map((fwName) => (
                                                    <SelectItem key={fwName} value={fwName} className="text-xs">
                                                        {fwName}
                                                    </SelectItem>
                                                ))}
                                                {frameworkOptions.length === 0 && (
                                                    <SelectItem value="ISO 27001" className="text-xs">ISO 27001</SelectItem>
                                                )}
                                            </SelectContent>
                                        </Select>
                                    </div>
                                </div>
                                <p className="text-xs text-muted-foreground mt-0.5">
                                    {ui("evidenceCollectionVerificationCleanRoomAndAuditorCommunication")}
                                </p>
                            </div>
                        </div>

                        {/* Readiness Metric Pill & Header Actions */}
                        <div className="flex items-center gap-2.5 flex-wrap">
                            {/* Artifact-Backed Audit Readiness Pill */}
                            <div
                                className={cn(
                                    "hidden sm:flex items-center gap-3 px-3.5 py-2 rounded-xl border",
                                    stats.verifiedWithoutProof > 0 || progress < 80
                                        ? "bg-amber-50/80 border-amber-200"
                                        : "bg-emerald-50/70 border-emerald-200"
                                )}
                                title={
                                    stats.verifiedWithoutProof > 0
                                        ? `${stats.verifiedWithoutProof} verified item(s) have no file or automated proof attached.`
                                        : `Artifact-backed verified readiness across ${stats.total} PBC requests.`
                                }
                            >
                                <div className="text-right">
                                    <div className={cn(
                                        "text-[10px] font-semibold uppercase tracking-wider",
                                        stats.verifiedWithoutProof > 0 || progress < 80 ? "text-amber-800" : "text-emerald-700"
                                    )}>
                                        Audit-Ready Proof
                                    </div>
                                    <div className={cn(
                                        "text-xs font-bold tabular-nums",
                                        stats.verifiedWithoutProof > 0 || progress < 80 ? "text-amber-950" : "text-emerald-950"
                                    )}>
                                        {progress}% Backed ({stats.backedAccepted}/{stats.total})
                                    </div>
                                </div>
                                <div className={cn(
                                    "w-16 h-2 rounded-full overflow-hidden",
                                    stats.verifiedWithoutProof > 0 || progress < 80 ? "bg-amber-200/70" : "bg-emerald-100"
                                )}>
                                    <div
                                        className={cn(
                                            "h-full rounded-full transition-all duration-500",
                                            stats.verifiedWithoutProof > 0 || progress < 80 ? "bg-amber-500" : "bg-emerald-500"
                                        )}
                                        style={{ width: `${progress}%` }}
                                    />
                                </div>
                            </div>

                            <PageGuide
                                title={ui("auditPreparationHub")}
                                description={ui("centralizedWorkspaceForAuditEvidenceCollectionAndAuditor")}
                                rationale={ui("ensuresContinuousAuditReadinessWithVerifiedEvidenceArtifacts")}
                                howToUse={[
                                    { step: ui("initializePbc"), description: ui("syncTheStandardRequestListForYourActive") },
                                    { step: ui("evidence:upload.title"), description: ui("attachDocumentsOrLinkAutomatedIntegrationsToFulfill") },
                                    { step: ui("verifyAccept"), description: ui("markRequestsAsVerifiedSoTheyAreVisible") },
                                    { step: ui("manageFindings"), description: ui("reviewObservationsAndCoordinateCorrectiveRemediation") }
                                ]}
                                integrations={[
                                    { name: ui("globalVault"), description: ui("reuseVerifiedEvidenceAcrossMultipleFrameworks") },
                                    { name: ui("auditorLinks"), description: ui("secureExternalCleanRoomInvitations") }
                                ]}
                            />

                            {/* Export Audit Package Dropdown */}
                            <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                    <Button
                                        size="sm"
                                        variant="outline"
                                        className="h-9 gap-1.5 text-xs font-medium"
                                        disabled={exportZipMutation.isLoading || exportPdfMutation.isLoading}
                                    >
                                        <FileArchive className="h-3.5 w-3.5 text-primary" />
                                        <span>Export Pack</span>
                                        <ChevronDown className="h-3 w-3 opacity-60" />
                                    </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end" className="w-56">
                                    <DropdownMenuItem onClick={handleExportAuditZip} className="text-xs gap-2 cursor-pointer">
                                        <FileArchive className="h-3.5 w-3.5 text-primary" />
                                        <div>
                                            <div className="font-semibold">Full Audit Package (.zip)</div>
                                            <div className="text-[10px] text-muted-foreground">PDF summary + CSV + JSON manifests</div>
                                        </div>
                                    </DropdownMenuItem>
                                    <DropdownMenuItem onClick={handleExportAuditPdf} className="text-xs gap-2 cursor-pointer">
                                        <Download className="h-3.5 w-3.5 text-emerald-600" />
                                        <div>
                                            <div className="font-semibold">Executive Summary (.pdf)</div>
                                            <div className="text-[10px] text-muted-foreground">Board &amp; auditor readiness report</div>
                                        </div>
                                    </DropdownMenuItem>
                                    <DropdownMenuItem onClick={handleExportPbcIndexCsv} className="text-xs gap-2 cursor-pointer">
                                        <FileText className="h-3.5 w-3.5 text-indigo-600" />
                                        <div>
                                            <div className="font-semibold">Auditor PBC Master Index (.csv)</div>
                                            <div className="text-[10px] text-muted-foreground">Control map, proof status, period &amp; SoD</div>
                                        </div>
                                    </DropdownMenuItem>
                                </DropdownMenuContent>
                            </DropdownMenu>

                            {isAdmin && userRole !== 'auditor' && (
                                <Button
                                    size="sm"
                                    variant={auditorPreview ? "default" : "outline"}
                                    className="h-9 gap-1.5 text-xs font-medium"
                                    onClick={toggleAuditorPreview}
                                    title="Preview what external auditors see in the restricted Clean Room"
                                >
                                    <Eye className="h-3.5 w-3.5" />
                                    <span>{auditorPreview ? "Exit Auditor View" : "Auditor View"}</span>
                                </Button>
                            )}

                            <Button
                                size="sm"
                                variant="outline"
                                className="h-9 gap-2 text-xs font-medium"
                                onClick={() => setCreateRequestOpen(true)}
                            >
                                <Plus className="h-3.5 w-3.5" />
                                <span>{ui("addRequest")}</span>
                            </Button>

                            {isAdmin && (
                                <Dialog open={inviteOpen} onOpenChange={setInviteOpen}>
                                    <DialogTrigger asChild>
                                        <Button size="sm" className="h-9 gap-2 text-xs font-medium bg-primary text-primary-foreground shadow-xs">
                                            <Mail className="h-3.5 w-3.5" />
                                            <span>{ui("inviteAuditor")}</span>
                                        </Button>
                                    </DialogTrigger>
                                    <DialogContent className="sm:max-w-[500px]">
                                        <DialogHeader>
                                            <DialogTitle>{ui("inviteExternalAuditor")}</DialogTitle>
                                            <DialogDescription>
                                                {ui("sendASecureCleanRoomInvitationToAn")}
                                            </DialogDescription>
                                        </DialogHeader>
                                        <div className="grid gap-4 py-3">
                                            <div className="flex gap-2">
                                                <Input
                                                    id="email"
                                                    value={inviteEmail}
                                                    onChange={(e) => setInviteEmail(e.target.value)}
                                                    placeholder="auditor@firm.com"
                                                    className="h-9 text-xs"
                                                />
                                                <Button onClick={handleInvite} disabled={inviteMutation.isLoading || !inviteEmail} className="h-9 text-xs shrink-0">
                                                    {inviteMutation.isLoading ? ui("sending") : ui("sendInvitation")}
                                                </Button>
                                            </div>

                                            <Separator />

                                            {/* Active & Pending Auditors List */}
                                            <div className="space-y-2">
                                                <div className="flex items-center justify-between">
                                                    <span className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                                                        <Users className="h-3.5 w-3.5 text-muted-foreground" />
                                                        Clean Room Access
                                                    </span>
                                                    <span className="text-[11px] text-muted-foreground">
                                                        {(auditorsData?.active?.length || 0)} active · {(auditorsData?.pending?.length || 0)} pending
                                                    </span>
                                                </div>
                                                <div className="max-h-44 overflow-y-auto divide-y divide-border rounded-lg border border-border">
                                                    {(!auditorsData?.active?.length && !auditorsData?.pending?.length) ? (
                                                        <div className="p-4 text-center text-xs text-muted-foreground">
                                                            No external auditors have been invited yet.
                                                        </div>
                                                    ) : (
                                                        <>
                                                            {(auditorsData?.active || []).map((a: any) => (
                                                                <div key={`active-${a.id}`} className="flex items-center justify-between px-3 py-2 text-xs">
                                                                    <div className="min-w-0">
                                                                        <div className="font-medium text-foreground truncate">{a.name || a.email}</div>
                                                                        <div className="text-[11px] text-muted-foreground truncate">{a.email}</div>
                                                                    </div>
                                                                    <div className="flex items-center gap-2 shrink-0">
                                                                        <Badge variant="outline" className="text-[10px] bg-emerald-50 text-emerald-700 border-emerald-200">Active</Badge>
                                                                        <Button
                                                                            variant="ghost"
                                                                            size="sm"
                                                                            className="h-6 px-2 text-[11px] text-rose-600 hover:text-rose-700 hover:bg-rose-50"
                                                                            onClick={() => revokeAuditorMutation.mutate({ clientId, type: 'active', id: a.id })}
                                                                        >
                                                                            Revoke
                                                                        </Button>
                                                                    </div>
                                                                </div>
                                                            ))}
                                                            {(auditorsData?.pending || []).map((inv: any) => (
                                                                <div key={`pending-${inv.id}`} className="flex items-center justify-between px-3 py-2 text-xs">
                                                                    <div className="min-w-0">
                                                                        <div className="font-medium text-foreground truncate">{inv.email}</div>
                                                                        <div className="text-[11px] text-muted-foreground">
                                                                            Expires {inv.expiresAt ? new Date(inv.expiresAt).toLocaleDateString(accountDateLocale()) : 'in 7 days'}
                                                                        </div>
                                                                    </div>
                                                                    <div className="flex items-center gap-2 shrink-0">
                                                                        <Badge variant="outline" className="text-[10px] bg-amber-50 text-amber-700 border-amber-200">Pending</Badge>
                                                                        <Button
                                                                            variant="ghost"
                                                                            size="sm"
                                                                            className="h-6 px-2 text-[11px] text-rose-600 hover:text-rose-700 hover:bg-rose-50"
                                                                            onClick={() => revokeAuditorMutation.mutate({ clientId, type: 'pending', id: inv.id })}
                                                                        >
                                                                            Cancel
                                                                        </Button>
                                                                    </div>
                                                                </div>
                                                            ))}
                                                        </>
                                                    )}
                                                </div>
                                            </div>
                                        </div>
                                        <DialogFooter>
                                            <Button variant="outline" onClick={() => setInviteOpen(false)} className="h-8 text-xs">Close</Button>
                                        </DialogFooter>
                                    </DialogContent>
                                </Dialog>
                            )}
                        </div>
                    </div>

                    {/* 2. Top Segmented Sub-Navigation Tabs */}
                    <div className="flex items-center gap-2 mt-4 pt-3 border-t border-border/60">
                        <button
                            onClick={() => setActiveSection('pbc')}
                            className={cn(
                                "flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all",
                                activeSection === 'pbc'
                                    ? "bg-primary text-primary-foreground shadow-xs"
                                    : "text-muted-foreground hover:text-foreground hover:bg-muted"
                            )}
                        >
                            <FileText className="h-3.5 w-3.5" />
                            <span>{ui("pbcEvidence")}</span>
                            <Badge variant="secondary" className={cn("text-[10px] h-4.5 px-1.5", activeSection === 'pbc' ? "bg-primary-foreground/20 text-primary-foreground" : "bg-muted text-muted-foreground")}>
                                {displayRequests.length}
                            </Badge>
                        </button>

                        <button
                            onClick={() => setActiveSection('overview')}
                            className={cn(
                                "flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all",
                                activeSection === 'overview'
                                    ? "bg-primary text-primary-foreground shadow-xs"
                                    : "text-muted-foreground hover:text-foreground hover:bg-muted"
                            )}
                        >
                            <LayoutDashboard className="h-3.5 w-3.5" />
                            <span>{ui("executiveOverview")}</span>
                        </button>

                        <button
                            onClick={() => setActiveSection('findings')}
                            className={cn(
                                "flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all",
                                activeSection === 'findings'
                                    ? "bg-primary text-primary-foreground shadow-xs"
                                    : "text-muted-foreground hover:text-foreground hover:bg-muted"
                            )}
                        >
                            <AlertCircle className="h-3.5 w-3.5" />
                            <span>{ui("auditFindings")}</span>
                            {findings && findings.length > 0 && (
                                <Badge variant="secondary" className={cn("text-[10px] h-4.5 px-1.5", activeSection === 'findings' ? "bg-primary-foreground/20 text-primary-foreground" : "bg-red-500/10 text-red-600")}>
                                    {findings.length}
                                </Badge>
                            )}
                        </button>

                        <button
                            onClick={() => setActiveSection('sampling')}
                            className={cn(
                                "flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all",
                                activeSection === 'sampling'
                                    ? "bg-primary text-primary-foreground shadow-xs"
                                    : "text-muted-foreground hover:text-foreground hover:bg-muted"
                            )}
                        >
                            <FileText className="h-3.5 w-3.5" />
                            <span>Sampling & PBC Queue</span>
                        </button>

                        <button
                            onClick={() => setActiveSection('discussions')}
                            className={cn(
                                "flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all",
                                activeSection === 'discussions'
                                    ? "bg-primary text-primary-foreground shadow-xs"
                                    : "text-muted-foreground hover:text-foreground hover:bg-muted"
                            )}
                        >
                            <MessageSquare className="h-3.5 w-3.5" />
                            <span>{ui("communications")}</span>
                            {comments && comments.length > 0 && (
                                <Badge variant="secondary" className={cn("text-[10px] h-4.5 px-1.5", activeSection === 'discussions' ? "bg-primary-foreground/20 text-primary-foreground" : "bg-muted text-muted-foreground")}>
                                    {comments.length}
                                </Badge>
                            )}
                        </button>

                        {/* Audit Engagement Bar: Observation Window & Fieldwork Freeze */}
                        <div className="ml-auto flex flex-wrap items-center gap-2 text-xs">
                            <select
                                aria-label="Audit Type"
                                value={auditType}
                                onChange={(e) => setAuditType(e.target.value)}
                                className="h-7 rounded-md border border-slate-300 bg-white px-2 text-[11px] font-medium text-slate-700"
                            >
                                <option value="ISO 27001 Stage 1">ISO 27001 Stage 1</option>
                                <option value="ISO 27001 Stage 2">ISO 27001 Stage 2</option>
                                <option value="SOC 2 Type I">SOC 2 Type I</option>
                                <option value="SOC 2 Type II">SOC 2 Type II</option>
                                <option value="NIS2 / DORA">NIS2 / DORA</option>
                                <option value="OWASP ASVS 5.0.0">OWASP ASVS 5.0.0</option>
                            </select>
                            <div className="hidden xl:flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2 h-7 text-[11px] text-slate-600">
                                <span className="font-semibold text-slate-500">Window:</span>
                                <DatePicker
                                    value={periodStart}
                                    onChange={(e) => setPeriodStart(e.target.value)}
                                    className="border-0 shadow-none bg-transparent h-6 px-1 py-0 text-[11px] outline-none w-[122px] hover:border-0 focus-visible:ring-0"
                                />
                                <span>→</span>
                                <DatePicker
                                    value={periodEnd}
                                    onChange={(e) => setPeriodEnd(e.target.value)}
                                    className="border-0 shadow-none bg-transparent h-6 px-1 py-0 text-[11px] outline-none w-[122px] hover:border-0 focus-visible:ring-0"
                                />
                            </div>
                            <Button
                                type="button"
                                size="sm"
                                variant={isPackFrozen ? "default" : "outline"}
                                onClick={() => {
                                    setIsPackFrozen((prev) => {
                                        const next = !prev;
                                        toast.info(
                                            next
                                                ? 'PBC Pack frozen (read-only) for external auditor fieldwork.'
                                                : 'PBC Pack unlocked for evidence updates.'
                                        );
                                        return next;
                                    });
                                }}
                                className={cn(
                                    "h-7 text-[11px] gap-1 px-2.5",
                                    isPackFrozen
                                        ? "bg-indigo-700 hover:bg-indigo-800 text-white"
                                        : "bg-white border-slate-300 text-slate-700"
                                )}
                            >
                                <ShieldCheck className="h-3.5 w-3.5" />
                                {isPackFrozen ? "Pack Frozen" : "Freeze Pack"}
                            </Button>
                        </div>
                    </div>
                </header>

                {/* 3. Main Workspace Container */}
                <div className="flex-1 flex overflow-hidden">
                    {activeSection === 'pbc' ? (
                        <div className="flex-1 flex flex-col h-full overflow-hidden">
                            <div className="px-4 pt-3 shrink-0">
                                <OpenEvidenceRequests clientId={clientId} defaultCollapsed={true} />
                            </div>
                            <div className="flex-1 flex min-h-0 overflow-hidden">

                            {/* Left Column: Request List (360px) */}
                            <aside className="w-[360px] border-r border-border bg-card flex flex-col shrink-0 overflow-hidden">
                                {/* Search & Filter Toolbar */}
                                <div className="p-3.5 border-b border-border space-y-2.5 bg-card shrink-0">
                                    <div className="flex items-center justify-between">
                                        <span className="text-xs font-bold text-foreground uppercase tracking-wider">{ui("requests")}{displayRequests.length})</span>
                                        <div className="flex items-center gap-1">
                                            {displayRequests.length > 0 && (
                                                <Button
                                                    variant="ghost"
                                                    size="sm"
                                                    className="h-6 px-2 text-[11px] text-muted-foreground hover:text-foreground"
                                                    onClick={() => {
                                                        if (selectedIds.length === displayRequests.length) {
                                                            setSelectedIds([]);
                                                        } else {
                                                            setSelectedIds(displayRequests.map((r) => r.dbId));
                                                        }
                                                    }}
                                                >
                                                    {selectedIds.length === displayRequests.length ? 'Unselect' : 'Select All'}
                                                </Button>
                                            )}
                                            <Button
                                                variant="ghost"
                                                size="icon"
                                                className="h-7 w-7 text-muted-foreground hover:text-foreground"
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    handleInitialize();
                                                }}
                                                disabled={initializeMutation.isLoading}
                                                title={ui("syncStandardRequests")}
                                            >
                                                <RotateCw className={cn("h-3.5 w-3.5", initializeMutation.isLoading && "animate-spin")} />
                                            </Button>
                                        </div>
                                    </div>
                                    <div className="flex gap-2">
                                        <div className="relative flex-1">
                                            <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
                                            <Input
                                                value={searchQuery}
                                                onChange={(e) => setSearchQuery(e.target.value)}
                                                placeholder={ui("searchRequests")}
                                                className="pl-8 pr-7 h-8 text-xs bg-muted/50 border-border"
                                            />
                                            {searchQuery && (
                                                <button
                                                    type="button"
                                                    onClick={() => setSearchQuery('')}
                                                    className="absolute right-2 top-2 text-muted-foreground hover:text-foreground"
                                                    aria-label="Clear search"
                                                >
                                                    <X className="h-3.5 w-3.5" />
                                                </button>
                                            )}
                                        </div>
                                        <Select value={filterStatus} onValueChange={setFilterStatus}>
                                            <SelectTrigger className="w-[125px] h-8 text-xs bg-muted/50 border-border">
                                                <SelectValue />
                                            </SelectTrigger>
                                            <SelectContent>
                                                <SelectItem value="all" className="text-xs">{ui("allStatuses")}</SelectItem>
                                                {EVIDENCE_STATUSES.map((status) => (
                                                    <SelectItem key={status} value={evidenceStatusLabel(status)} className="text-xs">
                                                        {evidenceStatusLabel(status)}
                                                    </SelectItem>
                                                ))}
                                            </SelectContent>
                                        </Select>
                                    </div>

                                    {/* Quick Filter Chips */}
                                    <div className="flex flex-wrap gap-1.5 pt-0.5">
                                        {([
                                            { id: 'all', label: 'All', count: stats.total },
                                            { id: 'missing_files', label: 'No Files', count: stats.missingFiles },
                                            { id: 'review', label: 'Review', count: stats.review },
                                            { id: 'overdue', label: 'Overdue', count: stats.overdue },
                                            { id: 'verified', label: 'Verified', count: stats.accepted },
                                        ] as const).map((chip) => (
                                            <button
                                                key={chip.id}
                                                type="button"
                                                onClick={() => setQuickFilter(chip.id)}
                                                className={cn(
                                                    "inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold border transition-colors",
                                                    quickFilter === chip.id
                                                        ? "bg-primary text-primary-foreground border-primary"
                                                        : chip.id === 'overdue' && chip.count > 0
                                                            ? "bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100"
                                                            : "bg-muted/50 text-muted-foreground border-border hover:text-foreground"
                                                )}
                                            >
                                                <span>{chip.label}</span>
                                                <span className="opacity-75 tabular-nums">{chip.count}</span>
                                            </button>
                                        ))}
                                    </div>

                                    {/* Bulk Action Bar */}
                                    {selectedIds.length > 0 && (
                                        <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-primary/10 border border-primary/20 text-xs">
                                            <span className="font-semibold text-primary text-[11px]">{selectedIds.length} selected</span>
                                            <div className="flex items-center gap-1">
                                                <Button
                                                    size="sm"
                                                    className="h-6 px-2 text-[10px] bg-emerald-600 hover:bg-emerald-700 text-white"
                                                    disabled={isBulkUpdating}
                                                    onClick={() => handleBulkStatus('verified')}
                                                >
                                                    Verify
                                                </Button>
                                                <Button
                                                    size="sm"
                                                    variant="outline"
                                                    className="h-6 px-2 text-[10px] border-rose-200 text-rose-600 hover:bg-rose-50"
                                                    disabled={isBulkUpdating}
                                                    onClick={() => handleBulkStatus('rejected')}
                                                >
                                                    Return
                                                </Button>
                                                <button
                                                    type="button"
                                                    onClick={() => setSelectedIds([])}
                                                    className="p-0.5 text-muted-foreground hover:text-foreground"
                                                    title="Clear selection"
                                                >
                                                    <X className="h-3.5 w-3.5" />
                                                </button>
                                            </div>
                                        </div>
                                    )}
                                </div>

                                {/* Requests Scroll Area */}
                                <div className="flex-1 overflow-y-auto divide-y divide-border/60">
                                    {isEvidenceLoading ? (
                                        <div className="p-3 space-y-2.5">
                                            {[1, 2, 3, 4, 5].map(i => (
                                                <div key={i} className="h-16 bg-muted/40 rounded-lg animate-pulse" />
                                            ))}
                                        </div>
                                    ) : displayRequests.length === 0 ? (
                                        <div className="p-6 text-center text-muted-foreground">
                                            <div className="h-10 w-10 rounded-full bg-muted flex items-center justify-center mx-auto mb-3">
                                                <FileText className="h-5 w-5 text-muted-foreground" />
                                            </div>
                                            <p className="text-xs font-semibold text-foreground">{ui("noRequestsFound")}</p>
                                            <p className="text-[11px] text-muted-foreground mt-1 mb-4">
                                                {searchQuery
                                                    ? `No requests match "${searchQuery}".`
                                                    : `${ui("noRequestsFor")} ${activeFramework === 'all' ? 'this workspace' : activeFramework}.`}
                                            </p>
                                            {searchQuery || quickFilter !== 'all' || filterStatus !== 'all' ? (
                                                <Button
                                                    size="sm"
                                                    variant="outline"
                                                    className="h-8 text-xs w-full"
                                                    onClick={() => {
                                                        setSearchQuery('');
                                                        setQuickFilter('all');
                                                        setFilterStatus('all');
                                                    }}
                                                >
                                                    Clear Filters
                                                </Button>
                                            ) : (
                                                <Button
                                                    size="sm"
                                                    variant="outline"
                                                    className="h-8 text-xs w-full"
                                                    onClick={handleInitialize}
                                                    disabled={initializeMutation.isLoading}
                                                >
                                                    {initializeMutation.isLoading ? ui("initializing") : ui("initialize2", { activeFramework: activeFramework === 'all' ? 'ISO 27001' : activeFramework })}
                                                </Button>
                                            )}
                                        </div>
                                    ) : (
                                        displayRequests.map(req => {
                                            const isSelected = selectedRequest?.dbId === req.dbId;
                                            const isChecked = selectedIds.includes(req.dbId);
                                            return (
                                                <div
                                                    key={req.dbId}
                                                    onClick={() => setSelectedRequest(req)}
                                                    className={cn(
                                                        "p-3 cursor-pointer transition-all border-l-3 group",
                                                        isSelected
                                                            ? "bg-primary/5 border-l-primary text-foreground"
                                                            : "border-l-transparent hover:bg-muted/40 text-foreground"
                                                    )}
                                                >
                                                    <div className="flex items-center justify-between mb-1 gap-2">
                                                        <div className="flex items-center gap-2 min-w-0">
                                                            <input
                                                                type="checkbox"
                                                                checked={isChecked}
                                                                onClick={(e) => toggleSelectId(e, req.dbId)}
                                                                onChange={() => {}}
                                                                aria-label={`Select ${req.control}`}
                                                                className="h-3.5 w-3.5 rounded border-border accent-primary cursor-pointer shrink-0"
                                                            />
                                                            <span className={cn("text-[11px] font-mono font-semibold truncate", isSelected ? "text-primary" : "text-muted-foreground")}>
                                                                {req.control || req.id}
                                                            </span>
                                                        </div>
                                                        <div className="flex items-center gap-1 shrink-0">
                                                            {getStatusBadge(req.rawStatus)}
                                                            <button
                                                                className="opacity-0 group-hover:opacity-100 transition-opacity p-1 text-muted-foreground hover:text-destructive"
                                                                onClick={(e) => confirmDelete(e, req)}
                                                                title={ui("deleteRequest")}
                                                            >
                                                                <Trash2 className="h-3 w-3" />
                                                            </button>
                                                        </div>
                                                    </div>

                                                    <div className={cn("text-xs font-semibold leading-snug line-clamp-1 mb-1 pl-5", isSelected ? "text-foreground" : "text-foreground/90")}>
                                                        {req.title}
                                                    </div>

                                                    <div className="flex items-center justify-between text-[11px] text-muted-foreground pt-1 pl-5">
                                                        <div className="flex items-center gap-2.5">
                                                            <span className="inline-flex items-center gap-1">
                                                                <FileText className="h-3 w-3" />
                                                                <span>{req.evidence} {req.evidence === 1 ? 'file' : 'files'}</span>
                                                            </span>
                                                            {req.comments > 0 && (
                                                                <span className="inline-flex items-center gap-1 text-sky-600">
                                                                    <MessageSquare className="h-3 w-3" />
                                                                    <span>{req.comments}</span>
                                                                </span>
                                                            )}
                                                        </div>
                                                        {req.dueDate && new Date(req.dueDate).getFullYear() > 1970 && (
                                                            <span className={cn("text-[10px] font-medium", req.overdue && "text-rose-600 font-semibold")}>
                                                                {req.overdue ? 'Overdue · ' : `${ui("due3")} `}
                                                                {new Date(req.dueDate).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}
                                                            </span>
                                                        )}
                                                    </div>
                                                </div>
                                            );
                                        })
                                    )}
                                </div>
                            </aside>

                            {/* Right Column: Clean Detail Workspace */}
                            <main className="flex-1 bg-muted/20 flex flex-col h-full min-w-0 overflow-y-auto">
                                {selectedRequest ? (
                                    <div className="p-6 max-w-5xl w-full mx-auto space-y-6">

                                        {/* Request Detail Card */}
                                        <Card className="border-border shadow-xs bg-card">
                                            <CardHeader className="pb-4 border-b border-border space-y-3">
                                                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                                                    <div className="space-y-1.5 min-w-0">
                                                        <div className="flex items-center gap-2 flex-wrap">
                                                            <button
                                                                type="button"
                                                                onClick={() => setLocation(`/clients/${clientId}/controls?search=${encodeURIComponent(selectedRequest.control)}`)}
                                                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-mono text-xs bg-muted hover:bg-primary/10 hover:text-primary border border-border font-semibold transition-colors"
                                                                title="Open linked control"
                                                            >
                                                                <span>{selectedRequest.control}</span>
                                                                <ExternalLink className="h-3 w-3 opacity-70" />
                                                            </button>
                                                            {selectedRequest.framework && (
                                                                <Badge variant="outline" className="text-[10px] bg-sky-50 text-sky-700 border-sky-200 font-semibold">
                                                                    {selectedRequest.framework}
                                                                </Badge>
                                                            )}
                                                            {selectedRequest.overdue && (
                                                                <Badge variant="outline" className="text-[10px] bg-rose-50 text-rose-700 border-rose-200 font-semibold gap-1">
                                                                    <Clock className="h-3 w-3" /> Overdue
                                                                </Badge>
                                                            )}
                                                            {selectedRequest.isAutomatedProof && (
                                                                <Badge variant="outline" className="text-[10px] bg-indigo-50 text-indigo-700 border-indigo-200 font-semibold">
                                                                    Automated Proof Linked
                                                                </Badge>
                                                            )}
                                                            {!selectedRequest.hasProof && (
                                                                <Badge variant="outline" className="text-[10px] bg-amber-50 text-amber-800 border-amber-200 font-semibold gap-1">
                                                                    <AlertCircle className="h-3 w-3" /> Missing Artifact
                                                                </Badge>
                                                            )}
                                                            {!selectedRequest.inPeriod && (
                                                                <Badge variant="outline" className="text-[10px] bg-rose-50 text-rose-700 border-rose-200 font-semibold">
                                                                    Out-of-Period / Stale
                                                                </Badge>
                                                            )}
                                                            {selectedRequest.isSelfVerified && (
                                                                <Badge variant="outline" className="text-[10px] bg-amber-50 text-amber-900 border-amber-300 font-semibold">
                                                                    SoD Notice: Self-Verified
                                                                </Badge>
                                                            )}
                                                        </div>
                                                        <CardTitle className="text-base font-semibold text-foreground tracking-tight leading-snug">
                                                            {selectedRequest.title}
                                                        </CardTitle>
                                                        {selectedRequest.description && selectedRequest.description !== selectedRequest.title ? (
                                                            <div className="mt-1.5 rounded-lg border border-slate-200 bg-slate-50/80 px-3.5 py-2.5 text-xs text-slate-600 leading-relaxed whitespace-pre-line max-h-40 overflow-y-auto max-w-3xl">
                                                                {selectedRequest.description}
                                                            </div>
                                                        ) : (
                                                            <CardDescription className="text-xs text-muted-foreground leading-relaxed max-w-2xl">
                                                                {ui("provideVerifiableComplianceArtifactsAndDocumentationForThis")}
                                                            </CardDescription>
                                                        )}
                                                    </div>

                                                    {/* Verification Actions */}
                                                    <div className="flex items-center gap-2 shrink-0 flex-wrap">
                                                        <Select
                                                            value={selectedRequest.rawStatus}
                                                            onValueChange={(val) => handleStatusUpdate(val as any)}
                                                        >
                                                            <SelectTrigger className="h-8 w-[130px] text-xs font-medium">
                                                                <SelectValue />
                                                            </SelectTrigger>
                                                            <SelectContent>
                                                                <SelectItem value="pending" className="text-xs">Pending</SelectItem>
                                                                <SelectItem value="collected" className="text-xs">Collected</SelectItem>
                                                                <SelectItem value="verified" className="text-xs">Verified</SelectItem>
                                                                <SelectItem value="rejected" className="text-xs">Rejected</SelectItem>
                                                            </SelectContent>
                                                        </Select>
                                                        {selectedRequest.rawStatus !== 'verified' ? (
                                                            <>
                                                                <Button
                                                                    variant="outline"
                                                                    size="sm"
                                                                    className="h-8 text-xs border-rose-200 text-rose-600 hover:bg-rose-50 hover:border-rose-300 gap-1.5 font-medium"
                                                                    onClick={() => handleStatusUpdate('rejected')}
                                                                    disabled={updateStatusMutation.isLoading}
                                                                >
                                                                    <AlertCircle className="h-3.5 w-3.5" /> {ui("return")}
                                                                </Button>
                                                                <Button
                                                                    size="sm"
                                                                    className="h-8 text-xs bg-emerald-600 hover:bg-emerald-700 text-primary-foreground gap-1.5 font-medium shadow-xs"
                                                                    onClick={() => handleStatusUpdate('verified')}
                                                                    disabled={updateStatusMutation.isLoading}
                                                                >
                                                                    <CheckCircle2 className="h-3.5 w-3.5" /> {ui("verifyAccept")}
                                                                </Button>
                                                            </>
                                                        ) : (
                                                            <Badge className="bg-emerald-500/10 text-emerald-600 border-emerald-500/20 text-xs px-3 py-1 font-semibold">
                                                                <CheckCircle2 className="h-3.5 w-3.5 mr-1.5" /> {ui("verifiedApproved")}
                                                            </Badge>
                                                        )}
                                                    </div>
                                                </div>

                                                {/* Inline Owner & Due Date Metadata Strip */}
                                                <div className="flex flex-wrap items-center gap-4 pt-2 border-t border-border/60 text-xs">
                                                    <div className="flex items-center gap-2">
                                                        <User className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                                                        <span className="text-[11px] font-semibold text-muted-foreground">Owner:</span>
                                                        <div className="w-[190px]">
                                                            <DirectorySelect
                                                                clientId={clientId}
                                                                mode="person"
                                                                value={selectedRequest.owner || ''}
                                                                onChange={(val) => handleInlineMetadataUpdate('owner', val)}
                                                                placeholder="Assign owner..."
                                                                className="h-7 text-xs"
                                                            />
                                                        </div>
                                                    </div>
                                                    <div className="flex items-center gap-2">
                                                        <Calendar className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                                                        <span className="text-[11px] font-semibold text-muted-foreground">Due:</span>
                                                        <Input
                                                            type="date"
                                                            value={toDateInputValue(selectedRequest.dueDate)}
                                                            onChange={(e) => handleInlineMetadataUpdate('dueDate', e.target.value)}
                                                            className="h-7 w-[145px] text-xs"
                                                        />
                                                    </div>
                                                    <div className="ml-auto text-[11px] text-muted-foreground font-mono">
                                                        Ref: {selectedRequest.id}
                                                    </div>
                                                </div>
                                            </CardHeader>

                                            <CardContent className="p-0">
                                                <Tabs defaultValue="evidence" className="w-full">
                                                    <div className="px-6 border-b border-border bg-muted/30">
                                                        <TabsList className="bg-transparent h-10 p-0 space-x-6">
                                                            <TabsTrigger
                                                                value="evidence"
                                                                className="h-10 rounded-none border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:text-primary data-[state=active]:bg-transparent px-1 text-xs font-semibold"
                                                            >
                                                                {ui("evidenceFiles")}{evidenceFiles?.length || 0})
                                                            </TabsTrigger>
                                                            <TabsTrigger
                                                                value="activity"
                                                                className="h-10 rounded-none border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:text-primary data-[state=active]:bg-transparent px-1 text-xs font-semibold"
                                                            >
                                                                {ui("discussionThread")} {selectedRequest.comments > 0 ? `(${selectedRequest.comments})` : ''}
                                                            </TabsTrigger>
                                                        </TabsList>
                                                    </div>

                                                    {/* Evidence Files Tab */}
                                                    <TabsContent value="evidence" className="p-6 space-y-4 m-0 outline-none">
                                                        {/* Actions bar for evidence */}
                                                        <div className="flex flex-wrap items-center justify-between gap-3">
                                                            <div className="text-xs text-muted-foreground">
                                                                {ui("uploadRelevantDocumentsReportsOrConfigurationScreenshots")}
                                                            </div>
                                                            <div className="flex items-center gap-2">
                                                                <input
                                                                    type="file"
                                                                    multiple
                                                                    aria-label={ui("uploadEvidenceFiles")}
                                                                    className="hidden"
                                                                    id="audit-hub-upload-input"
                                                                    onChange={handleFileSelect}
                                                                />
                                                                <Button
                                                                    size="sm"
                                                                    variant="outline"
                                                                    className="h-8 text-xs gap-1.5"
                                                                    onClick={() => setLibraryOpen(true)}
                                                                >
                                                                    <Briefcase className="h-3.5 w-3.5 text-muted-foreground" />
                                                                    <span>{ui("globalLibrary")}</span>
                                                                </Button>
                                                                <Button
                                                                    size="sm"
                                                                    variant="outline"
                                                                    className="h-8 text-xs gap-1.5"
                                                                    onClick={() => setLinkOpen(true)}
                                                                >
                                                                    <RotateCw className="h-3.5 w-3.5 text-muted-foreground" />
                                                                    <span>{ui("linkIntegration")}</span>
                                                                </Button>
                                                                <Button
                                                                    size="sm"
                                                                    className="h-8 text-xs gap-1.5 bg-primary text-primary-foreground shadow-xs"
                                                                    onClick={() => EVIDENCE_FILES_LIVE ? document.getElementById('audit-hub-upload-input')?.click() : toast.info(ui("evidenceFileUploadsArenTAvailableInThis"))}
                                                                >
                                                                    <Upload className="h-3.5 w-3.5" />
                                                                    <span>{ui("uploadFile")}</span>
                                                                </Button>
                                                            </div>
                                                        </div>

                                                        {/* Drag-and-Drop Dropzone */}
                                                        <div
                                                            onDragOver={(e) => { e.preventDefault(); setIsDraggingFile(true); }}
                                                            onDragLeave={() => setIsDraggingFile(false)}
                                                            onDrop={handleFileDrop}
                                                            onClick={() => EVIDENCE_FILES_LIVE ? document.getElementById('audit-hub-upload-input')?.click() : toast.info(ui("evidenceFileUploadsArenTAvailableInThis"))}
                                                            className={cn(
                                                                "rounded-lg border-2 border-dashed px-4 py-4 text-center cursor-pointer transition-colors",
                                                                isDraggingFile
                                                                    ? "border-primary bg-primary/5 text-primary"
                                                                    : "border-border/80 bg-muted/20 hover:bg-muted/40 text-muted-foreground"
                                                            )}
                                                        >
                                                            <div className="flex items-center justify-center gap-2 text-xs font-medium">
                                                                <Upload className="h-4 w-4" />
                                                                <span>{isDraggingFile ? "Drop files here to attach evidence" : "Drag & drop evidence files here, or click to browse (PDF, PNG, DOCX, XLSX, CSV, JSON, MD, YAML)"}</span>
                                                            </div>
                                                        </div>

                                                        {/* Evidence Files Table */}
                                                        <div className="rounded-lg border border-border overflow-hidden">
                                                            <Table>
                                                                <TableHeader className="bg-muted/50">
                                                                    <TableRow className="hover:bg-transparent border-border">
                                                                        <TableHead className="text-xs font-semibold text-muted-foreground h-9">{ui("filename")}</TableHead>
                                                                        <TableHead className="text-xs font-semibold text-muted-foreground h-9">{ui("uploaded")}</TableHead>
                                                                        <TableHead className="text-xs font-semibold text-muted-foreground h-9">Size</TableHead>
                                                                        <TableHead className="text-xs font-semibold text-muted-foreground h-9">{ui("common:common.type")}</TableHead>
                                                                        <TableHead className="text-right text-xs font-semibold text-muted-foreground h-9">{ui("common:common.actions")}</TableHead>
                                                                    </TableRow>
                                                                </TableHeader>
                                                                <TableBody>
                                                                    {isFilesLoading ? (
                                                                        <TableRow>
                                                                            <TableCell colSpan={5} className="h-20 text-center text-xs text-muted-foreground">{ui("loadingEvidence")}</TableCell>
                                                                        </TableRow>
                                                                    ) : !evidenceFiles || evidenceFiles.length === 0 ? (
                                                                        <TableRow>
                                                                            <TableCell colSpan={5} className="h-20 text-center text-xs text-muted-foreground">
                                                                                {ui("noEvidenceFilesAttachedYetClickUploadFile")}
                                                                            </TableCell>
                                                                        </TableRow>
                                                                    ) : (
                                                                        evidenceFiles.map((file: any) => (
                                                                            <TableRow key={file.id} className="hover:bg-muted/40 border-border transition-colors">
                                                                                <TableCell className="font-medium text-xs text-foreground py-2.5">
                                                                                    <div className="flex items-center gap-2.5">
                                                                                        <FileText className="h-4 w-4 text-primary shrink-0" />
                                                                                        <button
                                                                                            className="truncate max-w-[260px] hover:text-primary hover:underline text-left"
                                                                                            title={ui("open2", { filename: file.originalFilename || file.filename })}
                                                                                            onClick={() => handleOpenEvidenceFile(file, 'view')}
                                                                                        >
                                                                                            {file.originalFilename || file.filename}
                                                                                        </button>
                                                                                    </div>
                                                                                </TableCell>
                                                                                <TableCell className="text-muted-foreground text-xs">
                                                                                    <div>{new Date(file.createdAt).toLocaleDateString(accountDateLocale())}</div>
                                                                                    <div className="font-mono text-[10px] text-slate-400" title="Chain-of-Custody Integrity Fingerprint">
                                                                                        sha256:{computeCustodyFingerprint(file)}
                                                                                    </div>
                                                                                </TableCell>
                                                                                <TableCell className="text-muted-foreground text-xs tabular-nums">
                                                                                    {formatFileSize(file.fileSize)}
                                                                                </TableCell>
                                                                                <TableCell className="text-muted-foreground text-xs font-mono">
                                                                                    {file.contentType || 'Document'}
                                                                                </TableCell>
                                                                                <TableCell className="text-right">
                                                                                    <div className="flex items-center justify-end gap-1">
                                                                                        {file.fileUrl && (
                                                                                            <Button variant="ghost" size="icon" className="h-7 w-7 text-muted-foreground hover:text-primary" onClick={() => handleOpenEvidenceFile(file, 'download')} title={`Download ${file.originalFilename || file.filename}`}>
                                                                                                <Download className="h-3.5 w-3.5" />
                                                                                            </Button>
                                                                                        )}
                                                                                        <Button
                                                                                            variant="ghost"
                                                                                            size="icon"
                                                                                            className="h-7 w-7 text-muted-foreground hover:text-destructive"
                                                                                            onClick={() => handleDeleteEvidenceFile(file)}
                                                                                        >
                                                                                            <Trash2 className="h-3.5 w-3.5" />
                                                                                        </Button>
                                                                                    </div>
                                                                                </TableCell>
                                                                            </TableRow>
                                                                        ))
                                                                    )}
                                                                </TableBody>
                                                            </Table>
                                                        </div>
                                                    </TabsContent>

                                                    {/* Discussion Thread Tab */}
                                                    <TabsContent value="activity" className="p-6 m-0 outline-none">
                                                        <ChatSection request={selectedRequest} />
                                                    </TabsContent>
                                                </Tabs>
                                            </CardContent>
                                        </Card>
                                    </div>
                                ) : (
                                    <div className="flex-1 flex flex-col items-center justify-center p-12 text-center text-muted-foreground">
                                        <div className="h-16 w-16 bg-card rounded-2xl flex items-center justify-center shadow-xs mb-4 border border-border">
                                            <FileText className="h-8 w-8 text-muted-foreground" />
                                        </div>
                                        <h2 className="text-base font-bold text-foreground mb-1">{ui("selectAnEvidenceRequest")}</h2>
                                        <p className="max-w-xs text-xs text-muted-foreground mb-6">
                                            {ui("chooseAnItemFromTheLeftPaneTo")}
                                        </p>
                                    </div>
                                )}
                            </main>
                            </div>
                        </div>
                    ) : activeSection === 'overview' ? (
                        <div className="flex-1 overflow-y-auto">
                            {/* Pre-Audit Stage 1 Mandatory Readiness Gate (Go / No-Go) */}
                            {(() => {
                                const gates = [
                                    {
                                        label: "Artifact-Backed PBC Coverage (≥80%)",
                                        passed: progress >= 80 && stats.total > 0,
                                        detail: `${progress}% backed (${stats.backedAccepted}/${stats.total} requests have files or automated proof)`,
                                    },
                                    {
                                        label: "Zero Unbacked 'Verified' Claims",
                                        passed: stats.verifiedWithoutProof === 0,
                                        detail: stats.verifiedWithoutProof === 0
                                            ? "All verified items are supported by objective artifacts"
                                            : `${stats.verifiedWithoutProof} verified request(s) have 0 attached artifacts`,
                                    },
                                    {
                                        label: `Evidence Freshness (${periodStart} → ${periodEnd})`,
                                        passed: stats.outOfPeriod === 0 && stats.total > 0,
                                        detail: stats.outOfPeriod === 0
                                            ? "All artifacts fall inside the active observation window"
                                            : `${stats.outOfPeriod} artifact(s) are stale or outside the observation window`,
                                    },
                                    {
                                        label: "Segregation of Duties (Preparer ≠ Verifier)",
                                        passed: stats.selfVerifiedCount === 0,
                                        detail: stats.selfVerifiedCount === 0
                                            ? "No self-verified PBC requests detected"
                                            : `${stats.selfVerifiedCount} item(s) flagged for independent 2nd-line review`,
                                    },
                                    {
                                        label: "Automated Technical Evidence Linked",
                                        passed: stats.automatedProofCount > 0,
                                        detail: stats.automatedProofCount > 0
                                            ? `${stats.automatedProofCount} automated proof(s) (Git Verification / SBOM / Launch Sign-Off)`
                                            : "Link Git Verification or SBOM artifacts to strengthen technical assurance",
                                    },
                                    {
                                        label: "Audit Fieldwork Pack Freeze Status",
                                        passed: isPackFrozen,
                                        detail: isPackFrozen
                                            ? "PBC Pack frozen read-only for external auditor fieldwork"
                                            : "Unlocked (freeze pack once ready to begin external fieldwork)",
                                    },
                                ];
                                const passedCount = gates.filter((g) => g.passed).length;
                                const isGo = gates[0].passed && gates[1].passed && gates[2].passed;

                                return (
                                    <div className="px-6 pt-6 max-w-6xl mx-auto">
                                        <Card className="border-slate-300 bg-white shadow-sm overflow-hidden">
                                            <CardHeader className="pb-3 border-b border-slate-200 bg-slate-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                                <div>
                                                    <CardTitle className="text-base font-bold text-slate-900 flex items-center gap-2">
                                                        <ShieldCheck className="h-4 w-4 text-[#1C4D8D]" />
                                                        Pre-Audit Stage 1 Readiness Gate ({auditType})
                                                    </CardTitle>
                                                    <CardDescription className="text-xs">
                                                        Observation Window: <strong>{periodStart}</strong> to <strong>{periodEnd}</strong> · {passedCount}/{gates.length} gates satisfied
                                                    </CardDescription>
                                                </div>
                                                <Badge
                                                    className={
                                                        isGo
                                                            ? "bg-emerald-100 text-emerald-800 border border-emerald-300 text-xs font-bold px-3 py-1"
                                                            : "bg-amber-100 text-amber-900 border border-amber-300 text-xs font-bold px-3 py-1"
                                                    }
                                                >
                                                    {isGo ? "GO — READY FOR EXTERNAL AUDITOR" : "NO-GO — REMEDIATION REQUIRED"}
                                                </Badge>
                                            </CardHeader>
                                            <CardContent className="p-4 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                                                {gates.map((g) => (
                                                    <div
                                                        key={g.label}
                                                        className={cn(
                                                            "rounded-xl border p-3 text-xs space-y-1",
                                                            g.passed
                                                                ? "border-emerald-200 bg-emerald-50/40"
                                                                : "border-amber-200 bg-amber-50/40"
                                                        )}
                                                    >
                                                        <div className="flex items-center justify-between gap-2 font-semibold text-slate-900">
                                                            <span>{g.label}</span>
                                                            {g.passed ? (
                                                                <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                                                            ) : (
                                                                <AlertCircle className="h-4 w-4 text-amber-600 shrink-0" />
                                                            )}
                                                        </div>
                                                        <p className="text-[11px] text-slate-600 leading-snug">{g.detail}</p>
                                                    </div>
                                                ))}
                                            </CardContent>
                                        </Card>
                                    </div>
                                );
                            })()}

                            <AuditOverview
                                clientId={clientId}
                                expiryStats={expiryStats}
                                onExportZip={handleExportAuditZip}
                                onExportPdf={handleExportAuditPdf}
                                isExporting={!!exportZipMutation.isLoading || !!exportPdfMutation.isLoading}
                                onNavigate={(section, filter) => {
                                    setActiveSection(section);
                                    if (filter) setFilterStatus(filter);
                                }}
                            />
                        </div>
                    ) : activeSection === 'findings' ? (
                        <div className="flex-1 overflow-y-auto">
                            <AuditFindings clientId={clientId} />
                        </div>
                    ) : activeSection === 'sampling' ? (
                        <div className="flex-1 overflow-y-auto p-6">
                            <AuditSamplingAndPbcPanel clientId={clientId} />
                        </div>
                    ) : activeSection === 'discussions' ? (
                        <div className="flex-1 overflow-y-auto">
                            <AuditDiscussions
                                clientId={clientId}
                                onNavigateToEvidence={(id) => {
                                    const idStr = String(id);
                                    const req = auditRequests.find(r => {
                                        if (r.id === idStr) return true;
                                        if (r.original?.id === idStr) return true;
                                        if (r.original?.evidenceId === idStr) return true;
                                        if (`EV-${r.id}` === idStr || `EV-${r.original?.evidenceId}` === idStr) return true;
                                        return false;
                                    });

                                    if (req) {
                                        setActiveSection('pbc');
                                        setSelectedRequest(req);
                                    } else {
                                        toast.error(ui("evidenceRequestNotFound"));
                                    }
                                }}
                            />
                        </div>
                    ) : null}
                </div>
            </div>

            {/* Create Request Dialog */}
            <Dialog open={createRequestOpen} onOpenChange={setCreateRequestOpen}>
                <DialogContent className="sm:max-w-[500px]">
                    <DialogHeader>
                        <DialogTitle>{ui("addEvidenceRequest")}</DialogTitle>
                        <DialogDescription>
                            {ui("createANewEvidenceRequestLinkedToA")}
                        </DialogDescription>
                    </DialogHeader>
                    <div className="grid gap-4 py-4">
                        <div className="grid gap-2">
                            <Label className="text-xs font-semibold">{ui("referenceId")}</Label>
                            <Input
                                value={newRequestData.evidenceId}
                                onChange={(e) => setNewRequestData({ ...newRequestData, evidenceId: e.target.value })}
                                placeholder={ui("eGPbc001")}
                                className="h-9 text-xs"
                            />
                        </div>
                        <div className="grid gap-2">
                            <Label className="text-xs font-semibold">{ui("control3")}</Label>
                            <Select
                                value={newRequestData.clientControlId}
                                onValueChange={(val) => setNewRequestData({ ...newRequestData, clientControlId: val })}
                            >
                                <SelectTrigger className="h-9 text-xs">
                                    <SelectValue placeholder={ui("selectAControl")} />
                                </SelectTrigger>
                                <SelectContent className="max-h-[300px]">
                                    {clientControlsList?.map((item: any) => (
                                        <SelectItem key={item.clientControl.id} value={item.clientControl.id.toString()} className="text-xs">
                                            <span className="font-mono text-xs mr-2 text-muted-foreground">{item.control?.controlId || item.clientControl.clientControlId}</span>
                                            {item.control?.name || ui("unknownControl")}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                        <div className="grid gap-2">
                            <Label className="text-xs font-semibold">{ui("description")}</Label>
                            <Input
                                value={newRequestData.description}
                                onChange={(e) => setNewRequestData({ ...newRequestData, description: e.target.value })}
                                placeholder={ui("describeTheEvidenceRequired")}
                                className="h-9 text-xs"
                            />
                        </div>
                        <div className="grid grid-cols-2 gap-4">
                            <div className="grid gap-2">
                                <Label className="text-xs font-semibold">{ui("compliance:chrome.owner")}</Label>
                                <DirectorySelect
                                    clientId={clientId}
                                    mode="person"
                                    value={newRequestData.owner}
                                    onChange={(val) => setNewRequestData({ ...newRequestData, owner: val })}
                                    placeholder={ui("optionalOwner")}
                                    className="h-9 text-xs"
                                />
                            </div>
                            <div className="grid gap-2">
                                <Label className="text-xs font-semibold">{ui("evidence:dueDate")}</Label>
                                <Input
                                    type="date"
                                    value={newRequestData.dueDate}
                                    onChange={(e) => setNewRequestData({ ...newRequestData, dueDate: e.target.value })}
                                    className="h-9 text-xs"
                                />
                            </div>
                        </div>
                    </div>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setCreateRequestOpen(false)} className="h-9 text-xs">{ui("common:common.cancel")}</Button>
                        <Button onClick={handleCreateRequest} disabled={createEvidenceMutation.isLoading} className="h-9 text-xs">
                            {createEvidenceMutation.isLoading ? ui("compliance:chrome.creating") : ui("createRequest")}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* Link Integration Dialog */}
            <Dialog open={linkOpen} onOpenChange={setLinkOpen}>
                <DialogContent className="sm:max-w-[500px]">
                    <DialogHeader>
                        <DialogTitle>{ui("linkAutomatedEvidence")}</DialogTitle>
                        <DialogDescription>
                            {ui("connectAnExternalIntegrationToAutomaticallyCollectEvidence")}
                        </DialogDescription>
                    </DialogHeader>
                    <div className="grid gap-4 py-4">
                        <div className="grid gap-2">
                            <Label className="text-xs font-semibold">{ui("integrationProvider")}</Label>
                            <Select
                                value={linkData.provider}
                                onValueChange={(val) => {
                                    setLinkData({ ...linkData, provider: val });
                                    setConnectionStatus('idle');
                                }}
                            >
                                <SelectTrigger className="h-9 text-xs">
                                    <SelectValue placeholder={ui("settings:premiumChrome.selectProvider")} />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="github" className="text-xs">{ui("githubCommitsPrs")}</SelectItem>
                                    <SelectItem value="aws" className="text-xs">{ui("awsCloudtrail")}</SelectItem>
                                    <SelectItem value="jira" className="text-xs">{ui("jiraTickets")}</SelectItem>
                                    <SelectItem value="s3" className="text-xs">{ui("s3BucketPolicy")}</SelectItem>
                                </SelectContent>
                            </Select>
                        </div>
                        <div className="grid gap-2">
                            <Label className="text-xs font-semibold">{ui("resourceIdUrl")}</Label>
                            <Input
                                value={linkData.resourceId}
                                onChange={(e) => {
                                    setLinkData({ ...linkData, resourceId: e.target.value });
                                    setConnectionStatus('idle');
                                }}
                                placeholder={
                                    linkData.provider === 'github' ? "https://github.com/org/repo/pull/123" :
                                        linkData.provider === 'aws' ? "arn:aws:cloudtrail:us-east-1:123456789012:trail/management-events" :
                                            ui("resourceIdentifier")
                                }
                                className="h-9 text-xs"
                            />
                            <div className="flex items-center justify-between mt-1 gap-2">
                                <p className={cn("text-[11px]", connectionStatus === 'error' ? "text-rose-600 font-medium" : "text-muted-foreground")}>
                                    {connectionStatus === 'error' && connectionError
                                        ? connectionError
                                        : ui("theSystemWillMonitorThisResourceForChanges")}
                                </p>
                                {connectionStatus === 'success' ? (
                                    <span className="text-[11px] font-semibold text-emerald-600 flex items-center gap-1 shrink-0">
                                        <CheckCircle2 className="h-3.5 w-3.5" /> Format Verified
                                    </span>
                                ) : (
                                    <Button
                                        variant="ghost"
                                        size="sm"
                                        className="h-6 text-[11px] px-2 text-primary shrink-0"
                                        onClick={testConnection}
                                        disabled={!linkData.resourceId}
                                    >
                                        Validate Format
                                    </Button>
                                )}
                            </div>
                        </div>
                    </div>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setLinkOpen(false)} className="h-9 text-xs">{ui("common:common.cancel")}</Button>
                        <Button
                            onClick={handleLink}
                            disabled={linkMutation.isLoading || !linkData.resourceId.trim()}
                            className="h-9 text-xs"
                        >
                            {linkMutation.isLoading ? ui("linking") : ui("connectIntegration")}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* Evidence Library Dialog */}
            <EvidenceLibraryDialog
                open={libraryOpen}
                onOpenChange={setLibraryOpen}
                clientId={clientId}
                evidenceId={selectedRequest?.original?.id || 0}
                onSuccess={() => {
                    refetchFiles();
                    utils.evidence.list.invalidate();
                }}
            />

            {/* Delete Confirmation Dialog */}
            <Dialog open={deleteConfirmationOpen} onOpenChange={setDeleteConfirmationOpen}>
                <DialogContent className="sm:max-w-[425px]">
                    <DialogHeader>
                        <div className="mx-auto w-10 h-10 rounded-full bg-red-500/10 flex items-center justify-center mb-3 text-red-600">
                            <AlertTriangle className="h-5 w-5" />
                        </div>
                        <DialogTitle className="text-center text-base font-bold text-foreground">{ui("deleteEvidenceRequest")}</DialogTitle>
                        <DialogDescription className="text-center text-xs text-muted-foreground leading-relaxed pt-1">
                            {ui("areYouSureYouWantToDelete")} <span className="font-semibold text-foreground">"{requestToDelete?.title}"</span>{ui("thisWillRemoveAllAssociatedAttachments")}
                        </DialogDescription>
                    </DialogHeader>
                    <DialogFooter className="grid grid-cols-2 gap-2 pt-4">
                        <Button variant="outline" onClick={() => setDeleteConfirmationOpen(false)} className="h-9 text-xs">{ui("common:common.cancel")}</Button>
                        <Button variant="destructive" onClick={executeDelete} className="h-9 text-xs">
                            {deleteMutation.isLoading ? ui("deleting") : ui("deleteRequest")}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </Layout>
    );
}

function ChatSection({ request }: { request: any }) {
    const [commentText, setCommentText] = useState("");
    const { user } = useAuth();
    const utils = trpc.useContext() as unknown as HubUtils;

    const evidenceId = request?.original?.id;

    const { data: comments, isLoading } = hubApi.evidence.getComments.useQuery(
        { evidenceId },
        { enabled: !!evidenceId, refetchInterval: 5000 }
    );

    const addCommentMutation = hubApi.evidence.addComment.useMutation({
        onSuccess: () => {
            setCommentText("");
            utils.evidence.getComments.invalidate({ evidenceId });
            toast.success(ui("commentPosted"));
        },
        onError: () => {
            toast.error(ui("failedToPostComment"));
        }
    });

    const handlePostComment = () => {
        if (!commentText.trim()) return;
        addCommentMutation.mutate({
            evidenceId,
            content: commentText
        });
    };

    return (
        <div className="space-y-4">
            <div className="space-y-3 max-h-[360px] overflow-y-auto p-1">
                {isLoading ? (
                    <div className="text-center py-6 text-xs text-muted-foreground">{ui("loadingComments")}</div>
                ) : !comments || comments.length === 0 ? (
                    <div className="p-6 bg-muted/40 rounded-xl border border-border text-center">
                        <MessageSquare className="h-6 w-6 text-muted-foreground mx-auto mb-2 opacity-60" />
                        <p className="text-xs text-muted-foreground">{ui("noCommentsYetStartADiscussionBelow")}</p>
                    </div>
                ) : (
                    comments.map((comment: any) => {
                        const isMe = comment.userId === user?.id;
                        return (
                            <div key={comment.id} className={cn("flex gap-2.5", isMe ? "flex-row-reverse" : "flex-row")}>
                                <Avatar className="h-7 w-7 shrink-0 mt-0.5">
                                    <AvatarFallback className="text-[10px] font-bold bg-muted text-muted-foreground">
                                        {(comment.userName || comment.userEmail || "U").substring(0, 2).toUpperCase()}
                                    </AvatarFallback>
                                </Avatar>
                                <div className={cn("flex flex-col max-w-[75%]", isMe ? "items-end" : "items-start")}>
                                    <div className="flex items-center gap-2 mb-1">
                                        <span className="text-xs font-semibold text-foreground">{comment.userName || comment.userEmail}</span>
                                        <span className="text-[10px] text-muted-foreground">{new Date(comment.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                                    </div>
                                    <div className={cn("p-3 rounded-xl text-xs leading-relaxed", isMe ? "bg-primary text-primary-foreground rounded-tr-xs" : "bg-card border border-border rounded-tl-xs shadow-xs text-foreground")}>
                                        {comment.content}
                                    </div>
                                </div>
                            </div>
                        );
                    })
                )}
            </div>

            {/* Chat Input */}
            <div className="flex gap-2.5 items-start pt-3 border-t border-border">
                <Textarea
                    placeholder={ui("leaveAnAuditorCommentOrRequestClarification")}
                    className="min-h-[70px] text-xs bg-card resize-none"
                    value={commentText}
                    onChange={(e) => setCommentText(e.target.value)}
                />
                <Button
                    size="sm"
                    className="h-[70px] px-4 text-xs font-semibold bg-primary text-primary-foreground shrink-0"
                    onClick={handlePostComment}
                    disabled={addCommentMutation.isLoading || !commentText.trim()}
                >
                    {addCommentMutation.isLoading ? ui("posting") : ui("post")}
                </Button>
            </div>
        </div>
    );
}

function AuditOverview({
    clientId,
    expiryStats,
    onExportZip,
    onExportPdf,
    isExporting,
    onNavigate
}: {
    clientId: number;
    expiryStats?: { expired?: number; expiringSoon?: number; healthy?: number; total?: number };
    onExportZip: () => void;
    onExportPdf: () => void;
    isExporting?: boolean;
    onNavigate: (section: string, filter?: string) => void;
}) {
    const { data: evidenceList } = hubApi.evidence.list.useQuery({ clientId }, { retry: false });
    const { data: findings } = hubApi.findings.list.useQuery({ clientId }, { retry: false });

    const visibleEvidence = (evidenceList ?? []).filter((e) => !isConnectorConfigErrorEvidence({
        status: e.status,
        evidenceId: e.evidenceId,
        description: e.description,
        title: e.title || e.description,
    }));
    const openRequests = visibleEvidence.filter(e => !e.status || e.status === 'pending' || e.status === 'open' || e.status === 'collected').length || 0;
    const verifiedRequests = visibleEvidence.filter(e => e.status === 'verified').length || 0;
    const totalRequests = visibleEvidence.length;
    const completionPercentage = totalRequests > 0 ? Math.round((verifiedRequests / totalRequests) * 100) : 0;

    const openFindings = findings?.filter(f => f.status === 'open').length || 0;
    const highFindings = findings?.filter(f => f.status === 'open' && (f.severity === 'high' || f.severity === 'critical')).length || 0;
    const expiredCount = expiryStats?.expired || 0;
    const expiringSoonCount = expiryStats?.expiringSoon || 0;

    return (
        <div className="p-8 space-y-6 max-w-6xl mx-auto">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                    <h2 className="text-xl font-bold text-foreground tracking-tight">{ui("auditReadinessOverview")}</h2>
                    <p className="text-xs text-muted-foreground mt-0.5">{ui("highLevelPostureControlVerificationStatusAndAudit")}</p>
                </div>
                <div className="flex items-center gap-2">
                    <Button size="sm" variant="outline" className="h-8 text-xs gap-1.5" onClick={onExportPdf} disabled={isExporting}>
                        <Download className="h-3.5 w-3.5" /> Export PDF Summary
                    </Button>
                    <Button size="sm" className="h-8 text-xs gap-1.5 bg-primary text-primary-foreground" onClick={onExportZip} disabled={isExporting}>
                        <FileArchive className="h-3.5 w-3.5" /> Export Full ZIP Pack
                    </Button>
                </div>
            </div>

            {(expiredCount > 0 || expiringSoonCount > 0) && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-3 text-xs">
                    <div className="flex items-center gap-2.5 text-amber-900">
                        <Clock className="h-4 w-4 text-amber-600 shrink-0" />
                        <span>
                            <strong>Evidence Freshness Alert:</strong>{' '}
                            {expiredCount > 0 && <span className="text-rose-700 font-semibold">{expiredCount} expired</span>}
                            {expiredCount > 0 && expiringSoonCount > 0 && ' · '}
                            {expiringSoonCount > 0 && <span className="text-amber-800 font-semibold">{expiringSoonCount} expiring soon</span>}
                            {' '}— refresh stale artifacts before external audit review.
                        </span>
                    </div>
                    <Button size="sm" variant="outline" className="h-7 text-xs border-amber-300 bg-white text-amber-900 hover:bg-amber-100" onClick={() => onNavigate('pbc', 'all')}>
                        Review Evidence <ArrowRight className="ml-1 h-3 w-3" />
                    </Button>
                </div>
            )}

            {/* KPI Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <Card className="border-border shadow-xs">
                    <CardHeader className="p-4 pb-1">
                        <CardDescription className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">{ui("verificationRate")}</CardDescription>
                        <CardTitle className="text-2xl font-black text-foreground">{completionPercentage}%</CardTitle>
                    </CardHeader>
                    <CardContent className="p-4 pt-2">
                        <div className="w-full h-1.5 bg-muted rounded-full overflow-hidden">
                            <div className="h-full bg-emerald-500 rounded-full transition-all duration-500" style={{ width: `${completionPercentage}%` }} />
                        </div>
                        <p className="text-[11px] text-muted-foreground mt-1.5 font-medium">{verifiedRequests} of {totalRequests} verified</p>
                    </CardContent>
                </Card>

                <Card className="border-border shadow-xs">
                    <CardHeader className="p-4 pb-1">
                        <CardDescription className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">{ui("openRequests")}</CardDescription>
                        <CardTitle className="text-2xl font-black text-foreground">{openRequests}</CardTitle>
                    </CardHeader>
                    <CardContent className="p-4 pt-2">
                        <span className="text-[11px] font-medium text-amber-600 dark:text-amber-400">
                            {openRequests > 0 ? ui("pendingSubmissionReview") : ui("allRequestsFulfilled")}
                        </span>
                    </CardContent>
                </Card>

                <Card className="border-border shadow-xs">
                    <CardHeader className="p-4 pb-1">
                        <CardDescription className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">{ui("openFindings")}</CardDescription>
                        <CardTitle className="text-2xl font-black text-foreground">{openFindings}</CardTitle>
                    </CardHeader>
                    <CardContent className="p-4 pt-2">
                        {highFindings > 0 ? (
                            <span className="text-[11px] font-bold text-red-600 dark:text-red-400">
                                {highFindings} {ui("criticalHigh")}
                            </span>
                        ) : (
                            <span className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                                {ui("noHighSeverityFindings")}
                            </span>
                        )}
                    </CardContent>
                </Card>

                <Card className="border-border shadow-xs">
                    <CardHeader className="p-4 pb-1">
                        <CardDescription className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">{ui("auditStatus")}</CardDescription>
                        <CardTitle className="text-2xl font-black text-foreground">{completionPercentage >= 80 ? ui("compliance:auditReady") : ui("common:common.inProgress")}</CardTitle>
                    </CardHeader>
                    <CardContent className="p-4 pt-2">
                        <p className="text-[11px] text-muted-foreground font-medium">{ui("cleanRoomActive")}</p>
                    </CardContent>
                </Card>
            </div>

            {/* Priority Tasks & Findings split */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <Card className="lg:col-span-2 border-border shadow-xs">
                    <CardHeader className="p-4 border-b border-border bg-muted/30 flex flex-row items-center justify-between">
                        <div>
                            <CardTitle className="text-sm font-bold text-foreground">{ui("actionItems")}</CardTitle>
                            <CardDescription className="text-xs">{ui("requiredTasksToAdvanceAuditReadiness")}</CardDescription>
                        </div>
                        <Button variant="ghost" size="sm" className="h-7 text-xs font-semibold text-primary" onClick={() => onNavigate('pbc', 'all')}>
                            {ui("dashboard:viewAll")} <ArrowRight className="ml-1 h-3 w-3" />
                        </Button>
                    </CardHeader>
                    <CardContent className="p-0 divide-y divide-border">
                        {openRequests > 0 ? (
                            <div
                                className="p-4 hover:bg-muted/40 transition-colors flex gap-3.5 items-center cursor-pointer group"
                                onClick={() => onNavigate('pbc', 'Pending')}
                            >
                                <div className="p-2 rounded-lg bg-amber-500/10 text-amber-600 shrink-0">
                                    <FileText className="h-4 w-4" />
                                </div>
                                <div className="flex-1 min-w-0">
                                    <h4 className="text-xs font-bold text-foreground group-hover:text-primary transition-colors">{ui("submitPendingEvidence")}</h4>
                                    <p className="text-[11px] text-muted-foreground truncate">{openRequests} {ui("evidenceRequestsNeedDocumentationAttached")}</p>
                                </div>
                                <Badge variant="outline" className="text-[10px] bg-amber-500/10 text-amber-600 border-amber-500/20">
                                    {ui("actionRequired2")}
                                </Badge>
                            </div>
                        ) : null}

                        {highFindings > 0 ? (
                            <div
                                className="p-4 hover:bg-muted/40 transition-colors flex gap-3.5 items-center cursor-pointer group"
                                onClick={() => onNavigate('findings')}
                            >
                                <div className="p-2 rounded-lg bg-red-500/10 text-red-600 shrink-0">
                                    <AlertTriangle className="h-4 w-4" />
                                </div>
                                <div className="flex-1 min-w-0">
                                    <h4 className="text-xs font-bold text-foreground group-hover:text-primary transition-colors">{ui("remediateCriticalFindings")}</h4>
                                    <p className="text-[11px] text-muted-foreground truncate">{highFindings} {ui("severeNonConformitiesIdentified")}</p>
                                </div>
                                <Badge variant="outline" className="text-[10px] bg-red-500/10 text-red-600 border-red-500/20">
                                    {ui("risk:levels.critical")}
                                </Badge>
                            </div>
                        ) : null}

                        {openRequests === 0 && highFindings === 0 && (
                            <div className="p-8 text-center text-muted-foreground">
                                <CheckCircle2 className="h-8 w-8 text-emerald-500 mx-auto mb-2 opacity-80" />
                                <p className="text-xs font-semibold text-foreground">{ui("allItemsVerified")}</p>
                                <p className="text-[11px] text-muted-foreground">{ui("noUrgentActionsPendingAtThisTime")}</p>
                            </div>
                        )}
                    </CardContent>
                </Card>

                <Card className="border-border shadow-xs">
                    <CardHeader className="p-4 border-b border-border bg-muted/30 flex flex-row items-center justify-between">
                        <div>
                            <CardTitle className="text-sm font-bold text-foreground">{ui("recentFindings")}</CardTitle>
                            <CardDescription className="text-xs">{ui("auditObservations")}</CardDescription>
                        </div>
                        <Button variant="ghost" size="sm" className="h-7 text-xs font-semibold text-primary" onClick={() => onNavigate('findings')}>
                            {ui("view")} <ArrowRight className="ml-1 h-3 w-3" />
                        </Button>
                    </CardHeader>
                    <CardContent className="p-0 divide-y divide-border">
                        {!findings || findings.length === 0 ? (
                            <div className="p-8 text-center text-xs text-muted-foreground">
                                {ui("noFindingsRecorded")}
                            </div>
                        ) : (
                            findings.slice(0, 4).map((f: any) => (
                                <div key={f.id} className="p-3 hover:bg-muted/40 transition-colors">
                                    <div className="flex items-center justify-between mb-1">
                                        <span className="text-xs font-semibold text-foreground truncate max-w-[160px]">{f.title}</span>
                                        <Badge className="text-[9px] capitalize px-1.5 py-0 font-bold">
                                            {f.severity}
                                        </Badge>
                                    </div>
                                    <p className="text-[10px] text-muted-foreground">{new Date(f.createdAt).toLocaleDateString(accountDateLocale())}</p>
                                </div>
                            ))
                        )}
                    </CardContent>
                </Card>
            </div>
        </div>
    );
}

const FINDING_TYPE_LABELS: Record<string, string> = {
    major_nc: 'Major NC',
    minor_nc: 'Minor NC',
    observation: 'Observation',
    ofi: 'OFI',
};

function AuditFindings({ clientId }: { clientId: number }) {
    const [createOpen, setCreateOpen] = useState(false);
    const [statusFilter, setStatusFilter] = useState<'all' | 'open' | 'remediated' | 'accepted' | 'closed'>('all');
    const [editingFinding, setEditingFinding] = useState<any | null>(null);
    const utils = trpc.useContext() as unknown as HubUtils;
    const { data: findings, isLoading, refetch: refetchFindings } = hubApi.findings.list.useQuery({ clientId }, { retry: false });

    const [title, setTitle] = useState("");
    const [description, setDescription] = useState("");
    const [severity, setSeverity] = useState<"low" | "medium" | "high" | "critical">("medium");
    const [findingType, setFindingType] = useState<"" | "major_nc" | "minor_nc" | "observation" | "ofi">("");
    const [clauseRef, setClauseRef] = useState("");
    const [ownerName, setOwnerName] = useState("");
    const [dueDate, setDueDate] = useState("");
    const [rootCause, setRootCause] = useState("");
    const [correctiveAction, setCorrectiveAction] = useState("");

    const createMutation = hubApi.findings.create.useMutation({
        onSuccess: () => {
            toast.success(ui("findingCreated"));
            setCreateOpen(false);
            setTitle("");
            setDescription("");
            setFindingType("");
            setClauseRef("");
            setOwnerName("");
            setDueDate("");
            setRootCause("");
            setCorrectiveAction("");
            utils.findings.list.invalidate();
            refetchFindings();
        },
        onError: (err) => {
            toast.error(err?.message || "Failed to create finding");
        }
    });

    const updateFindingMutation = hubApi.findings.update.useMutation({
        onSuccess: () => {
            toast.success("Finding & CAPA updated");
            setEditingFinding(null);
            utils.findings.list.invalidate();
            refetchFindings();
        },
        onError: (err) => {
            toast.error(err?.message || "Failed to update finding");
        }
    });

    const handleCreate = () => {
        if (!title) return;
        createMutation.mutate({
            clientId,
            title,
            description,
            severity,
            findingType: findingType || null,
            clauseRef: clauseRef || null,
            ownerName: ownerName || null,
            dueDate: dueDate || null,
            rootCause: rootCause || null,
            correctiveAction: correctiveAction || null,
        });
    };

    const handleSaveFinding = () => {
        if (!editingFinding?.id) return;
        updateFindingMutation.mutate({
            id: editingFinding.id,
            status: editingFinding.status || 'open',
            severity: editingFinding.severity || 'medium',
            description: editingFinding.description || '',
            findingType: editingFinding.findingType || null,
            clauseRef: editingFinding.clauseRef || null,
            ownerName: editingFinding.ownerName || null,
            dueDate: editingFinding.dueDate ? toDateInputValue(editingFinding.dueDate) : null,
            rootCause: editingFinding.rootCause || null,
            correctiveAction: editingFinding.correctiveAction || null,
        });
    };

    const filteredFindings = useMemo(() => {
        const list = findings ?? [];
        if (statusFilter === 'all') return list;
        return list.filter((f: any) => (f.status || 'open') === statusFilter);
    }, [findings, statusFilter]);

    return (
        <div className="p-8 space-y-6 max-w-6xl mx-auto">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border pb-4">
                <div>
                    <h2 className="text-xl font-bold text-foreground tracking-tight">{ui("auditFindingsObservations")}</h2>
                    <p className="text-xs text-muted-foreground mt-0.5">{ui("formalLogOfNonConformitiesOpportunitiesForImprovement")}</p>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                    <div className="flex items-center gap-1 bg-muted/50 p-1 rounded-lg border border-border">
                        {(['all', 'open', 'remediated', 'accepted', 'closed'] as const).map((st) => (
                            <button
                                key={st}
                                type="button"
                                onClick={() => setStatusFilter(st)}
                                className={cn(
                                    "px-2.5 py-1 rounded-md text-[11px] font-semibold capitalize transition-colors",
                                    statusFilter === st ? "bg-card text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground"
                                )}
                            >
                                {st}
                            </button>
                        ))}
                    </div>
                    <Dialog open={createOpen} onOpenChange={setCreateOpen}>
                        <DialogTrigger asChild>
                            <Button size="sm" className="h-9 text-xs gap-1.5 bg-red-600 hover:bg-red-700 text-primary-foreground shadow-xs">
                                <AlertTriangle className="h-3.5 w-3.5" /> {ui("reportFinding")}
                            </Button>
                        </DialogTrigger>
                        <DialogContent className="sm:max-w-[540px] max-h-[88vh] overflow-y-auto">
                            <DialogHeader>
                                <DialogTitle>{ui("issueFormalFinding")}</DialogTitle>
                                <DialogDescription>
                                    {ui("documentAnAuditNonConformityOrObservationFor")}
                                </DialogDescription>
                            </DialogHeader>
                            <div className="grid gap-3.5 py-3">
                                <div className="grid gap-1.5">
                                    <Label className="text-xs font-semibold">{ui("findingTitle")}</Label>
                                    <Input
                                        value={title}
                                        onChange={(e) => setTitle(e.target.value)}
                                        placeholder={ui("eGLackOfAnnualPenetrationTesting")}
                                        className="h-9 text-xs"
                                    />
                                </div>
                                <div className="grid grid-cols-3 gap-3">
                                    <div className="grid gap-1.5">
                                        <Label className="text-xs font-semibold">{ui("severityLevel")}</Label>
                                        <Select value={severity} onValueChange={(v: any) => setSeverity(v)}>
                                            <SelectTrigger className="h-9 text-xs">
                                                <SelectValue />
                                            </SelectTrigger>
                                            <SelectContent>
                                                <SelectItem value="low" className="text-xs">{ui("lowMinorObservation")}</SelectItem>
                                                <SelectItem value="medium" className="text-xs">{ui("mediumProcessGap")}</SelectItem>
                                                <SelectItem value="high" className="text-xs">{ui("highSecurityRisk")}</SelectItem>
                                                <SelectItem value="critical" className="text-xs">{ui("criticalComplianceBlocker")}</SelectItem>
                                            </SelectContent>
                                        </Select>
                                    </div>
                                    <div className="grid gap-1.5">
                                        <Label className="text-xs font-semibold">Finding Type</Label>
                                        <Select value={findingType || 'none'} onValueChange={(v) => setFindingType(v === 'none' ? '' : v as any)}>
                                            <SelectTrigger className="h-9 text-xs">
                                                <SelectValue placeholder="Classification" />
                                            </SelectTrigger>
                                            <SelectContent>
                                                <SelectItem value="none" className="text-xs">Unspecified</SelectItem>
                                                <SelectItem value="major_nc" className="text-xs">Major Non-Conformity</SelectItem>
                                                <SelectItem value="minor_nc" className="text-xs">Minor Non-Conformity</SelectItem>
                                                <SelectItem value="observation" className="text-xs">Observation</SelectItem>
                                                <SelectItem value="ofi" className="text-xs">Opportunity for Improvement</SelectItem>
                                            </SelectContent>
                                        </Select>
                                    </div>
                                    <div className="grid gap-1.5">
                                        <Label className="text-xs font-semibold">Clause / Control Ref</Label>
                                        <Input
                                            value={clauseRef}
                                            onChange={(e) => setClauseRef(e.target.value)}
                                            placeholder="e.g. A.8.8 / SCVS-1.4"
                                            className="h-9 text-xs"
                                        />
                                    </div>
                                </div>
                                <div className="grid grid-cols-2 gap-3">
                                    <div className="grid gap-1.5">
                                        <Label className="text-xs font-semibold">Remediation Owner</Label>
                                        <DirectorySelect
                                            clientId={clientId}
                                            mode="person"
                                            value={ownerName}
                                            onChange={setOwnerName}
                                            placeholder="Assign owner..."
                                            className="h-9 text-xs"
                                        />
                                    </div>
                                    <div className="grid gap-1.5">
                                        <Label className="text-xs font-semibold">Target Due Date</Label>
                                        <Input
                                            type="date"
                                            value={dueDate}
                                            onChange={(e) => setDueDate(e.target.value)}
                                            className="h-9 text-xs"
                                        />
                                    </div>
                                </div>
                                <div className="grid gap-1.5">
                                    <Label className="text-xs font-semibold">{ui("descriptionEvidenceReference")}</Label>
                                    <Textarea
                                        value={description}
                                        onChange={(e) => setDescription(e.target.value)}
                                        placeholder={ui("describeObservationContextAffectedControlsAndImpact")}
                                        className="min-h-[80px] text-xs resize-none"
                                    />
                                </div>
                                <div className="grid gap-1.5">
                                    <Label className="text-xs font-semibold">Root Cause Analysis (Optional)</Label>
                                    <Textarea
                                        value={rootCause}
                                        onChange={(e) => setRootCause(e.target.value)}
                                        placeholder="Underlying technical or process root cause..."
                                        className="min-h-[60px] text-xs resize-none"
                                    />
                                </div>
                                <div className="grid gap-1.5">
                                    <Label className="text-xs font-semibold">Corrective Action Plan / CAPA (Optional)</Label>
                                    <Textarea
                                        value={correctiveAction}
                                        onChange={(e) => setCorrectiveAction(e.target.value)}
                                        placeholder="Concrete steps to remediate and prevent recurrence..."
                                        className="min-h-[60px] text-xs resize-none"
                                    />
                                </div>
                            </div>
                            <DialogFooter>
                                <Button variant="outline" onClick={() => setCreateOpen(false)} className="h-9 text-xs">{ui("common:common.cancel")}</Button>
                                <Button onClick={handleCreate} disabled={createMutation.isLoading || !title} className="h-9 text-xs bg-red-600 hover:bg-red-700 text-primary-foreground">
                                    {createMutation.isLoading ? ui("saving") : ui("saveFinding")}
                                </Button>
                            </DialogFooter>
                        </DialogContent>
                    </Dialog>
                </div>
            </div>

            <Card className="border-border shadow-xs overflow-hidden">
                <Table>
                    <TableHeader className="bg-muted/50">
                        <TableRow className="hover:bg-transparent border-border">
                            <TableHead className="w-[110px] text-xs font-semibold text-muted-foreground h-9">{ui("severity")}</TableHead>
                            <TableHead className="text-xs font-semibold text-muted-foreground h-9">{ui("titleDescription")}</TableHead>
                            <TableHead className="w-[120px] text-xs font-semibold text-muted-foreground h-9">Clause / Type</TableHead>
                            <TableHead className="w-[130px] text-xs font-semibold text-muted-foreground h-9">Owner / Due</TableHead>
                            <TableHead className="w-[110px] text-xs font-semibold text-muted-foreground h-9">{ui("common:common.status")}</TableHead>
                            <TableHead className="w-[95px] text-right text-xs font-semibold text-muted-foreground h-9">CAPA</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {isLoading ? (
                            <TableRow>
                                <TableCell colSpan={6} className="h-24 text-center text-xs text-muted-foreground">{ui("loadingFindings")}</TableCell>
                            </TableRow>
                        ) : filteredFindings.length === 0 ? (
                            <TableRow>
                                <TableCell colSpan={6} className="h-32 text-center text-xs text-muted-foreground">
                                    <div className="flex flex-col items-center">
                                        <CheckCircle2 className="h-8 w-8 text-emerald-500 mb-2 opacity-80" />
                                        <span className="font-semibold text-foreground">{ui("noNonConformitiesFound")}</span>
                                        <span className="text-[11px] text-muted-foreground mt-0.5">{ui("theAuditHasZeroOpenFindingsRecorded")}</span>
                                    </div>
                                </TableCell>
                            </TableRow>
                        ) : (
                            filteredFindings.map((finding: any) => (
                                <TableRow
                                    key={finding.id}
                                    onClick={() => setEditingFinding({ ...finding })}
                                    className="hover:bg-muted/40 border-border transition-colors cursor-pointer"
                                >
                                    <TableCell>
                                        <Badge variant="outline" className={cn(
                                            "capitalize text-[10px] font-bold",
                                            finding.severity === 'critical' ? "bg-red-500/10 text-red-600 border-red-500/20" :
                                                finding.severity === 'high' ? "bg-red-500/10 text-red-600 border-red-500/20" :
                                                    finding.severity === 'medium' ? "bg-amber-500/10 text-amber-600 border-amber-500/20" :
                                                        "bg-muted text-muted-foreground"
                                        )}>
                                            {finding.severity}
                                        </Badge>
                                    </TableCell>
                                    <TableCell className="py-3">
                                        <div className="font-semibold text-xs text-foreground">{finding.title}</div>
                                        {finding.description && (
                                            <div className="text-[11px] text-muted-foreground mt-0.5 line-clamp-1">{finding.description}</div>
                                        )}
                                    </TableCell>
                                    <TableCell className="text-xs">
                                        <div className="flex flex-col gap-0.5">
                                            {finding.clauseRef && <span className="font-mono text-[11px] font-semibold text-foreground">{finding.clauseRef}</span>}
                                            {finding.findingType && (
                                                <span className="text-[10px] text-muted-foreground">{FINDING_TYPE_LABELS[finding.findingType] || finding.findingType}</span>
                                            )}
                                            {!finding.clauseRef && !finding.findingType && <span className="text-[11px] text-muted-foreground">—</span>}
                                        </div>
                                    </TableCell>
                                    <TableCell className="text-xs">
                                        <div className="truncate max-w-[120px] font-medium text-foreground">{finding.ownerName || 'Unassigned'}</div>
                                        <div className="text-[10px] text-muted-foreground">
                                            {finding.dueDate ? new Date(finding.dueDate).toLocaleDateString(accountDateLocale()) : new Date(finding.createdAt).toLocaleDateString(accountDateLocale())}
                                        </div>
                                    </TableCell>
                                    <TableCell>
                                        <Badge variant="outline" className={cn(
                                            "text-[10px] uppercase font-bold",
                                            finding.status === 'remediated' || finding.status === 'closed'
                                                ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                                : finding.status === 'accepted'
                                                    ? "bg-sky-50 text-sky-700 border-sky-200"
                                                    : "text-amber-700 bg-amber-50 border-amber-200"
                                        )}>
                                            {finding.status || 'open'}
                                        </Badge>
                                    </TableCell>
                                    <TableCell className="text-right">
                                        <Button variant="ghost" size="sm" className="h-7 px-2 text-xs text-primary">
                                            Manage
                                        </Button>
                                    </TableCell>
                                </TableRow>
                            ))
                        )}
                    </TableBody>
                </Table>
            </Card>

            {/* Finding & CAPA Management Dialog */}
            <Dialog open={!!editingFinding} onOpenChange={(open) => !open && setEditingFinding(null)}>
                <DialogContent className="sm:max-w-[560px] max-h-[88vh] overflow-y-auto">
                    <DialogHeader>
                        <DialogTitle className="text-base">{editingFinding?.title}</DialogTitle>
                        <DialogDescription className="text-xs">
                            Update finding lifecycle status, root cause, and corrective action plan (CAPA). Resolving a finding automatically closes linked Action Center tasks.
                        </DialogDescription>
                    </DialogHeader>
                    {editingFinding && (
                        <div className="grid gap-3.5 py-3">
                            <div className="grid grid-cols-3 gap-3">
                                <div className="grid gap-1.5">
                                    <Label className="text-xs font-semibold">Lifecycle Status</Label>
                                    <Select
                                        value={editingFinding.status || 'open'}
                                        onValueChange={(v) => setEditingFinding({ ...editingFinding, status: v })}
                                    >
                                        <SelectTrigger className="h-9 text-xs">
                                            <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="open" className="text-xs">Open</SelectItem>
                                            <SelectItem value="remediated" className="text-xs">Remediated</SelectItem>
                                            <SelectItem value="accepted" className="text-xs">Risk Accepted</SelectItem>
                                            <SelectItem value="closed" className="text-xs">Closed (Verified)</SelectItem>
                                        </SelectContent>
                                    </Select>
                                </div>
                                <div className="grid gap-1.5">
                                    <Label className="text-xs font-semibold">Severity</Label>
                                    <Select
                                        value={editingFinding.severity || 'medium'}
                                        onValueChange={(v) => setEditingFinding({ ...editingFinding, severity: v })}
                                    >
                                        <SelectTrigger className="h-9 text-xs">
                                            <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="low" className="text-xs">Low</SelectItem>
                                            <SelectItem value="medium" className="text-xs">Medium</SelectItem>
                                            <SelectItem value="high" className="text-xs">High</SelectItem>
                                            <SelectItem value="critical" className="text-xs">Critical</SelectItem>
                                        </SelectContent>
                                    </Select>
                                </div>
                                <div className="grid gap-1.5">
                                    <Label className="text-xs font-semibold">Clause Ref</Label>
                                    <Input
                                        value={editingFinding.clauseRef || ''}
                                        onChange={(e) => setEditingFinding({ ...editingFinding, clauseRef: e.target.value })}
                                        placeholder="e.g. A.8.8"
                                        className="h-9 text-xs"
                                    />
                                </div>
                            </div>
                            <div className="grid grid-cols-2 gap-3">
                                <div className="grid gap-1.5">
                                    <Label className="text-xs font-semibold">Owner</Label>
                                    <DirectorySelect
                                        clientId={clientId}
                                        mode="person"
                                        value={editingFinding.ownerName || ''}
                                        onChange={(val) => setEditingFinding({ ...editingFinding, ownerName: val })}
                                        placeholder="Assign owner..."
                                        className="h-9 text-xs"
                                    />
                                </div>
                                <div className="grid gap-1.5">
                                    <Label className="text-xs font-semibold">Target Due Date</Label>
                                    <Input
                                        type="date"
                                        value={toDateInputValue(editingFinding.dueDate)}
                                        onChange={(e) => setEditingFinding({ ...editingFinding, dueDate: e.target.value })}
                                        className="h-9 text-xs"
                                    />
                                </div>
                            </div>
                            <div className="grid gap-1.5">
                                <Label className="text-xs font-semibold">Observation / Context</Label>
                                <Textarea
                                    value={editingFinding.description || ''}
                                    onChange={(e) => setEditingFinding({ ...editingFinding, description: e.target.value })}
                                    className="min-h-[75px] text-xs resize-none"
                                />
                            </div>
                            <div className="grid gap-1.5">
                                <Label className="text-xs font-semibold">Root Cause Analysis</Label>
                                <Textarea
                                    value={editingFinding.rootCause || ''}
                                    onChange={(e) => setEditingFinding({ ...editingFinding, rootCause: e.target.value })}
                                    placeholder="Why did this non-conformity occur?"
                                    className="min-h-[70px] text-xs resize-none"
                                />
                            </div>
                            <div className="grid gap-1.5">
                                <Label className="text-xs font-semibold">Corrective Action Plan (CAPA)</Label>
                                <Textarea
                                    value={editingFinding.correctiveAction || ''}
                                    onChange={(e) => setEditingFinding({ ...editingFinding, correctiveAction: e.target.value })}
                                    placeholder="Document remediation steps and verification evidence..."
                                    className="min-h-[80px] text-xs resize-none"
                                />
                            </div>
                        </div>
                    )}
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setEditingFinding(null)} className="h-9 text-xs">Cancel</Button>
                        <Button onClick={handleSaveFinding} disabled={updateFindingMutation.isLoading} className="h-9 text-xs">
                            {updateFindingMutation.isLoading ? 'Saving...' : 'Save Finding & CAPA'}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    );
}

function AuditDiscussions({ clientId, onNavigateToEvidence }: { clientId: number, onNavigateToEvidence: (id: string | number) => void }) {
    const { data: comments, isLoading } = hubApi.evidence.getAllComments.useQuery({ clientId }, { retry: false });

    return (
        <div className="p-8 space-y-6 max-w-5xl mx-auto">
            <div className="border-b border-border pb-4">
                <h2 className="text-xl font-bold text-foreground tracking-tight">{ui("auditCommunicationsFeed")}</h2>
                <p className="text-xs text-muted-foreground mt-0.5">{ui("centralizedChronologicalFeedOfCommentsFeedbackAndEvidence")}</p>
            </div>

            <div className="space-y-3">
                {isLoading ? (
                    <div className="space-y-3">
                        {[1, 2, 3].map(i => (
                            <div key={i} className="h-20 w-full bg-muted/40 animate-pulse rounded-xl" />
                        ))}
                    </div>
                ) : !comments || comments.length === 0 ? (
                    <div className="text-center py-16 bg-muted/30 border border-dashed border-border rounded-xl">
                        <MessageSquare className="h-8 w-8 text-muted-foreground mx-auto mb-2 opacity-60" />
                        <h3 className="text-xs font-semibold text-foreground">{ui("noDiscussionThreads")}</h3>
                        <p className="text-[11px] text-muted-foreground mt-0.5">{ui("auditorAndClientMessagesWillAppearHere")}</p>
                    </div>
                ) : (
                    comments.map((comment: any) => (
                        <Card key={comment.id} className="border-border shadow-xs hover:border-primary/30 transition-all bg-card">
                            <CardContent className="p-4 flex gap-4">
                                <Avatar className="h-8 w-8 shrink-0 mt-0.5">
                                    <AvatarFallback className="bg-muted text-muted-foreground text-xs font-bold">
                                        {(comment.userName || "U").substring(0, 2).toUpperCase()}
                                    </AvatarFallback>
                                </Avatar>

                                <div className="flex-1 min-w-0">
                                    <div className="flex items-center justify-between mb-1.5">
                                        <div className="flex items-center gap-2">
                                            <span className="font-bold text-xs text-foreground">{comment.userName || comment.userEmail}</span>
                                            <span className="text-[10px] text-muted-foreground">
                                                {new Date(comment.createdAt).toLocaleDateString(accountDateLocale())} at {new Date(comment.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                            </span>
                                        </div>
                                        <Button
                                            variant="ghost"
                                            size="sm"
                                            className="h-6 px-2 text-[11px] font-semibold text-primary hover:text-primary hover:bg-primary/10"
                                            onClick={() => onNavigateToEvidence(comment.evidenceId)}
                                        >
                                            {ui("viewRequest")} <ArrowRight className="ml-1 h-3 w-3" />
                                        </Button>
                                    </div>

                                    <div className="text-xs text-foreground bg-muted/40 p-3 rounded-lg border border-border/60">
                                        {comment.content}
                                    </div>
                                </div>
                            </CardContent>
                        </Card>
                    ))
                )}
            </div>
        </div>
    );
}
