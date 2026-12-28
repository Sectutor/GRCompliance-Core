export interface NavHistoryEntry {
  path: string;
  label: string;
  visitedAt: number;
}

export interface ReturnAnchor {
  path: string;
  label: string;
  setAt: number;
}

const HISTORY_KEY = "grc_nav_recent_pages_v1";
const ANCHOR_KEY = "grc_nav_return_anchor_v1";
const QUICK_MENU_KEY = "grc_quick_menu_v1";
const NAV_EVENT = "grc-nav-history-updated";
const MAX_HISTORY = 10;
const MAX_QUICK_TRACKED = 30;

export interface QuickMenuItem {
  path: string;
  label: string;
  visitCount: number;
  lastVisitedAt: number;
  pinned?: boolean;
}

const WORKFLOW_HUB_PATTERNS: Array<{ re: RegExp; defaultLabel: (m: RegExpMatchArray) => string }> = [
  { re: /^\/clients\/\d+\/implementation\/plan\/(\d+)/, defaultLabel: (m) => `Implementation Plan #${m[1]}` },
  { re: /^\/clients\/\d+\/implementation\/kanban\/(\d+)/, defaultLabel: (m) => `Plan Kanban #${m[1]}` },
  { re: /^\/clients\/\d+\/implementation\/create/, defaultLabel: () => "Create Implementation Plan" },
  { re: /^\/clients\/\d+\/implementation\/templates/, defaultLabel: () => "Implementation Templates" },
  { re: /^\/clients\/\d+\/implementation/, defaultLabel: () => "Implementation Hub" },
  { re: /^\/clients\/\d+\/first-hour/, defaultLabel: () => "First Hour Setup" },
  { re: /^\/clients\/\d+\/compliance-journey/, defaultLabel: () => "Compliance Journey" },
  { re: /^\/clients\/\d+\/audit-hub/, defaultLabel: () => "Audit Hub" },
  { re: /^\/clients\/\d+\/gap-analysis/, defaultLabel: () => "Gap Analysis" },
  { re: /^\/clients\/\d+\/questionnaires\/(\d+)/, defaultLabel: (m) => `Questionnaire #${m[1]}` },
];

const ROUTE_LABELS: Array<{ re: RegExp; label: (m: RegExpMatchArray) => string }> = [
  ...WORKFLOW_HUB_PATTERNS,
  { re: /^\/clients\/\d+\/dashboard/, label: () => "Dashboard" },
  { re: /^\/clients\/\d+\/controls/, label: () => "Controls" },
  { re: /^\/clients\/\d+\/policies\/(\d+)/, label: (m) => `Policy #${m[1]}` },
  { re: /^\/clients\/\d+\/policies/, label: () => "Policies" },
  { re: /^\/clients\/\d+\/evidence/, label: () => "Evidence Hub" },
  { re: /^\/clients\/\d+\/risks\/assessments\/(\d+)/, label: (m) => `Risk Assessment #${m[1]}` },
  { re: /^\/clients\/\d+\/risks/, label: () => "Risk Register" },
  { re: /^\/clients\/\d+\/vendors\/(\d+)/, label: (m) => `Vendor #${m[1]}` },
  { re: /^\/clients\/\d+\/vendors/, label: () => "Vendors" },
  { re: /^\/clients\/\d+\/questionnaires/, label: () => "Security Questionnaires" },
  { re: /^\/clients\/\d+\/people/, label: () => "People & Team" },
  { re: /^\/clients\/\d+\/tasks/, label: () => "My Tasks" },
  { re: /^\/clients\/\d+\/action-center/, label: () => "Action Center" },
  { re: /^\/clients\/\d+\/business-continuity/, label: () => "Business Continuity" },
  { re: /^\/clients\/\d+\/privacy/, label: () => "Privacy & GDPR" },
  { re: /^\/clients\/\d+\/ai-governance/, label: () => "AI Governance" },
  { re: /^\/clients\/\d+\/agents/, label: () => "AI Compliance Agents" },
  { re: /^\/clients\/\d+\/integrations/, label: () => "Integrations & Connectors" },
  { re: /^\/clients\/\d+\/assurance\/scvs/i, label: () => "Software Supply Chain (SCVS)" },
  { re: /^\/clients\/\d+\/assurance\/openssf/i, label: () => "OpenSSF Hygiene" },
  { re: /^\/clients\/\d+\/assurance\/masvs/i, label: () => "Mobile AppSec (MASVS)" },
  { re: /^\/clients\/\d+\/assurance\/([a-z0-9-]+)/i, label: (m) => `Assurance · ${m[1].toUpperCase()}` },
  { re: /^\/clients\/\d+\/assurance/, label: () => "Assurance Overview" },
  { re: /^\/clients\/\d+\/trust-center/, label: () => "Trust Center" },
  { re: /^\/clients\/\d+\/reports/, label: () => "Reports" },
  { re: /^\/clients\/\d+\/board-summary/, label: () => "Executive Board Summary" },
  { re: /^\/policy-templates/, label: () => "Policy Templates" },
  { re: /^\/admin\/user-management/, label: () => "User Management" },
  { re: /^\/admin\/license/, label: () => "Licence & Subscriptions" },
  { re: /^\/admin/, label: () => "Admin Settings" },
];

export function normalizePath(rawPath: string): string {
  const clean = (rawPath || "/").split("?")[0].split("#")[0];
  return clean.length > 1 && clean.endsWith("/") ? clean.slice(0, -1) : clean;
}

export function labelForRoute(rawPath: string, fallbackTitle?: string): string {
  const path = normalizePath(rawPath);
  for (const entry of ROUTE_LABELS) {
    const match = path.match(entry.re);
    if (match) return entry.label(match);
  }
  if (fallbackTitle && fallbackTitle.trim()) return fallbackTitle.trim();
  const last = path.split("/").filter(Boolean).pop() || "Dashboard";
  return last
    .replace(/[-_]+/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export function isWorkflowHubPath(rawPath: string): boolean {
  const path = normalizePath(rawPath);
  return WORKFLOW_HUB_PATTERNS.some((p) => p.re.test(path));
}

function emitUpdate() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(NAV_EVENT));
  }
}

export function subscribeNavHistory(cb: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  window.addEventListener(NAV_EVENT, cb);
  return () => window.removeEventListener(NAV_EVENT, cb);
}

export function getRecentPages(): NavHistoryEntry[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.sessionStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function getReturnAnchor(): ReturnAnchor | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(ANCHOR_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed.path === "string" && typeof parsed.label === "string") {
      return parsed as ReturnAnchor;
    }
    return null;
  } catch {
    return null;
  }
}

export function setReturnAnchor(path: string, label: string): void {
  if (typeof window === "undefined") return;
  try {
    const normalized = normalizePath(path);
    const anchor: ReturnAnchor = {
      path: normalized,
      label: label.trim() || labelForRoute(normalized),
      setAt: Date.now(),
    };
    window.sessionStorage.setItem(ANCHOR_KEY, JSON.stringify(anchor));
    emitUpdate();
  } catch {
    // ignore storage quota errors
  }
}

export function clearReturnAnchor(): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.removeItem(ANCHOR_KEY);
    emitUpdate();
  } catch {
    // ignore
  }
}

export function recordVisitedPage(rawPath: string, customLabel?: string): void {
  if (typeof window === "undefined") return;
  const path = normalizePath(rawPath);
  if (!path || path === "/login" || path.startsWith("/auth/")) return;

  const label = customLabel?.trim() || labelForRoute(path);
  const current = getRecentPages();
  const prev = current[0];

  // Auto-capture a Return Anchor when leaving a workflow hub for a non-hub page
  if (prev && prev.path !== path && isWorkflowHubPath(prev.path) && !isWorkflowHubPath(path)) {
    const existingAnchor = getReturnAnchor();
    // Preserve an explicit custom label if it already matches prev.path
    if (!existingAnchor || existingAnchor.path !== prev.path) {
      setReturnAnchor(prev.path, prev.label);
    }
  }

  // If the user arrived back at the anchor itself, clear the pill automatically
  const anchor = getReturnAnchor();
  if (anchor && anchor.path === path) {
    clearReturnAnchor();
  }

  const next: NavHistoryEntry[] = [
    { path, label, visitedAt: Date.now() },
    ...current.filter((item) => item.path !== path),
  ].slice(0, MAX_HISTORY);

  try {
    window.sessionStorage.setItem(HISTORY_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }

  // Also update persistent Quick Menu frequency stats in localStorage
  recordQuickMenuVisit(path, label);
  emitUpdate();
}

function extractClientId(path: string): string | null {
  const m = path.match(/^\/clients\/(\d+)(\/|$)/);
  return m ? m[1] : null;
}

function dedupeQuickMenuItems(items: QuickMenuItem[], activeClientId?: string | null): QuickMenuItem[] {
  const byLabel = new Map<string, QuickMenuItem>();
  for (const item of items) {
    const path = normalizePath(item.path);
    const itemClientId = extractClientId(path);
    // If we know the active client, skip client-scoped links from other workspaces
    if (activeClientId && itemClientId && itemClientId !== activeClientId) {
      continue;
    }
    const label = (item.label || labelForRoute(path)).trim();
    const key = label.toLowerCase();
    const existing = byLabel.get(key);
    if (!existing) {
      byLabel.set(key, { ...item, path, label });
    } else {
      // Merge duplicate labels: combine visits, preserve pin, prefer shorter canonical path (or most recent)
      const preferNewPath =
        path.length < existing.path.length ||
        (path.length === existing.path.length && (item.lastVisitedAt || 0) > (existing.lastVisitedAt || 0));
      byLabel.set(key, {
        path: preferNewPath ? path : existing.path,
        label: existing.pinned ? existing.label : label,
        visitCount: (existing.visitCount || 0) + (item.visitCount || 0),
        lastVisitedAt: Math.max(existing.lastVisitedAt || 0, item.lastVisitedAt || 0),
        pinned: Boolean(existing.pinned || item.pinned),
      });
    }
  }
  return Array.from(byLabel.values());
}

export function getQuickMenuItems(limit = 6, currentLocation?: string): QuickMenuItem[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(QUICK_MENU_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const activeClientId = currentLocation ? extractClientId(normalizePath(currentLocation)) : null;
    return dedupeQuickMenuItems(parsed, activeClientId)
      .sort((a: QuickMenuItem, b: QuickMenuItem) => {
        if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
        if ((b.visitCount || 0) !== (a.visitCount || 0)) return (b.visitCount || 0) - (a.visitCount || 0);
        return (b.lastVisitedAt || 0) - (a.lastVisitedAt || 0);
      })
      .slice(0, limit);
  } catch {
    return [];
  }
}

function writeQuickMenuStore(items: QuickMenuItem[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(QUICK_MENU_KEY, JSON.stringify(items.slice(0, MAX_QUICK_TRACKED)));
  } catch {
    // ignore
  }
}

function readAllQuickMenuItems(): QuickMenuItem[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(QUICK_MENU_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function recordQuickMenuVisit(path: string, label: string): void {
  if (typeof window === "undefined") return;
  const all = readAllQuickMenuItems();
  const existing = all.find((item) => item.path === path);
  const now = Date.now();
  let updated: QuickMenuItem[];
  if (existing) {
    updated = all.map((item) =>
      item.path === path
        ? {
            ...item,
            label: item.pinned ? item.label : label,
            visitCount: (item.visitCount || 0) + 1,
            lastVisitedAt: now,
          }
        : item
    );
  } else {
    updated = [
      { path, label, visitCount: 1, lastVisitedAt: now, pinned: false },
      ...all,
    ];
  }
  writeQuickMenuStore(updated);
}

export function toggleQuickMenuPin(rawPath: string, customLabel?: string): void {
  if (typeof window === "undefined") return;
  const path = normalizePath(rawPath);
  const all = readAllQuickMenuItems();
  const existing = all.find((item) => item.path === path);
  if (existing) {
    const updated = all.map((item) =>
      item.path === path ? { ...item, pinned: !item.pinned } : item
    );
    writeQuickMenuStore(updated);
  } else {
    const label = customLabel?.trim() || labelForRoute(path);
    writeQuickMenuStore([
      { path, label, visitCount: 1, lastVisitedAt: Date.now(), pinned: true },
      ...all,
    ]);
  }
  emitUpdate();
}

export function removeQuickMenuItem(rawPath: string): void {
  if (typeof window === "undefined") return;
  const path = normalizePath(rawPath);
  const targetLabel = labelForRoute(path).toLowerCase();
  const all = readAllQuickMenuItems().filter((item) => {
    const p = normalizePath(item.path);
    const l = (item.label || labelForRoute(p)).trim().toLowerCase();
    return p !== path && l !== targetLabel;
  });
  writeQuickMenuStore(all);
  emitUpdate();
}
