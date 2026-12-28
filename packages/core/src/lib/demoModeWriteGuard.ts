/**
 * Demo-mode write decisions shared by the tRPC base procedure and Express.
 *
 * In VITE_APP_MODE=demo a writer (owner, admin, or editor) may create and edit
 * records in a workspace they belong to. A mutation is id-addressed only when
 * its name updates or deletes an existing row, or when it is listed in
 * ID_ADDRESSED_MUTATIONS. Those writes are refused unless the handler is on
 * PROVEN_WORKSPACE_SCOPED_MUTATIONS. Foreign keys on a create stay allowed.
 * The template (client 7) is never writable by a non-admin. User 22, the
 * filming login, and DEMO_LOGIN_EMAIL stay read-only for every non-auth
 * write. Login, registration, logout, SSO, and the demo sign-up routes stay
 * open. agentsPreview.run is the one mutation allowed on the template for
 * every other member: it may write the agent-run result tables and an
 * in-app notification only. The shared demo account cannot run it.
 * A suggestion mutation returns generated text and does not save a workspace
 * row. A writer of that workspace may run it. The template and a caller who
 * is not a writer stay refused.
 *
 * The private copy is also named Latore LTD, so the template is identified
 * by its client id, not by that name alone.
 */

import { isDemoTemplateClientId, isLatoreTemplateName } from "./demoWorkspacePolicy";
import { PLATFORM_ADMIN_ROLES } from "./demoRetentionPolicy";
import { httpPathHasDotSegment, normalizeHttpPath } from "./demoHttpPath";
import { procedureWriteClass, restWriteClass } from "./demoWriteRegistry";
import { isPublicDemoVisitor, publicDemoLanguageWrite, publicDemoSessionWrite } from "./publicDemoAccess";

/** Shared demo account that remains read-only after private copies become editable. */
export const DEMO_WRITE_LOCKED_USER_ID = 22;

export const DEMO_LOCKED_USER_MESSAGE = "This account is read-only.";
export const DEMO_TEMPLATE_WRITE_MESSAGE =
  "The shared demo template is read-only. Edit your private demo copy instead.";
export const DEMO_GLOBAL_WRITE_MESSAGE =
  "Demo mode blocks changes to shared configuration.";
export const DEMO_RECORD_WRITE_MESSAGE =
  "Demo mode refuses a write addressed by record id unless that handler scopes the row to your workspace.";
export const DEMO_MALFORMED_ID_MESSAGE =
  "Demo mode refuses a workspace id that is not a plain integer.";
export const DEMO_MEMBERSHIP_MESSAGE =
  "No access to this client workspace. Membership required.";
export const DEMO_UNCLASSIFIED_WRITE_MESSAGE =
  "Demo mode refuses this write until it is classified as a new row in your workspace or a change scoped to your workspace.";
export const DEMO_WORKSPACE_MISMATCH_MESSAGE =
  "Demo mode refuses a write whose workspace id does not match the workspace header.";
export const DEMO_DOT_SEGMENT_MESSAGE =
  "Demo mode refuses a write path that contains a dot segment.";

/**
 * Mutations that update or delete an existing row but are not named
 * update, delete, remove, toggle, move, set*, or mark*.
 */
export const ID_ADDRESSED_MUTATIONS = new Set<string>([
  "risks.upsert",
  "processingActivities.scheduleReview",
  "dpia.saveResponses",
  "regulations.unmapFromArticle",
  "cloudConnections.testConnection",
]);

/**
 * Mutations whose handlers load the existing row, or filter the write by the
 * caller's verified workspace, so the row cannot be changed outside it.
 * Every other id-addressed write is refused in demo mode.
 * webhooks.updateSubscription, webhooks.deleteSubscription, and
 * taskAssignments.remove are not here: they write by id alone.
 */
export const PROVEN_WORKSPACE_SCOPED_MUTATIONS = new Set<string>([
  // risks.upsert reads the row, then authorizeWorkspace on that clientId
  // and assertSameWorkspace against the supplied clientId.
  "risks.upsert",
  // bindRecordWorkspace loads the row clientId, then the write filters on ctx.clientId.
  "remediationTasks.update",
  "vendorContacts.delete",
  "evidenceRequests.updateStatus",
  "mappings.delete",
  "projectTasks.update",
  "projectTasks.delete",
  "universalTasks.update",
  "processingActivities.update",
  "processingActivities.scheduleReview",
  "dpia.delete",
  "dpia.saveResponses",
  "transfers.delete",
  // The write itself is WHERE id AND clientId = the verified workspace id.
  "email.updateDraft",
  "email.move",
  "email.moveToTrash",
  "processingActivities.delete",
  "dataBreaches.update",
  "dataBreaches.delete",
]);

/** Legacy auth prefixes plus the live login, register, logout, and SSO mutations. */
const AUTH_PROCEDURES = new Set([
  "users.login",
  "users.register",
  "users.logout",
  "users.acceptInviteAndSignup",
  "users.acceptInvitation",
  "users.requestPasswordReset",
  "users.completeLocalPasswordReset",
  "sso.callback",
  "sso.startGoogle",
  "sso.startGithub",
  "sso.finishSocial",
  "workspaceSso.redeem",
]);

const SELF_SERVICE_PROCEDURES = new Set([
  "users.completeTour",
  "users.updateMe",
  "users.setLanguage",
  "users.applyMagicLink",
  "users.totpBegin",
  "users.totpConfirm",
  "users.totpDisable",
  "users.totpRegenerateCodes",
  "billing.syncSubscriptionStatus",
]);

/** Creates a new workspace. Does not write the template row. */
const PROVISIONING_PROCEDURES = new Set([
  "clients.create",
  "clients.onboard",
  "clients.autoSetup",
  "clients.createSampleData",
]);

const PUBLIC_FORM_PROCEDURES = new Set(["waitlist.join"]);

/**
 * Mutations the shared demo template may run.
 * agentsPreview.run stays in this set so the template can show a run.
 * That procedure may insert agent_preview_runs and notification_log only.
 * It must not write any other table and it must not send email.
 * The scheduler is outside tRPC and is limited to those rows plus its claim tables.
 * The allow reason remains "non-writing" for the existing demo-run check.
 */
export const DEMO_NON_WRITING_MUTATIONS = new Set(["agentsPreview.run"]);

export function isDemoNonWritingMutation(path: string): boolean {
  return DEMO_NON_WRITING_MUTATIONS.has(path);
}

/** Instance configuration. Refused for non-admins even when a private workspace is selected. */
const GLOBAL_PROCEDURE_PREFIXES = [
  "llm.",
  "emailTemplates.",
  "emailTriggers.",
  "licenses.",
  "globalCrm.",
  "magicLinks.",
];

const GLOBAL_PROCEDURES = new Set([
  "controls.create",
  "controls.update",
  "controls.delete",
  "controls.generateGuidance",
  "policyTemplates.seedNIS2",
  "policyTemplates.upgradeAll",
  "users.updateRole",
  "users.update",
  "users.delete",
  "users.create",
  "users.impersonate",
  "users.resetPassword",
  "users.invite",
  "users.revokeInvitation",
  "users.deleteInvitation",
  "users.assignOrganization",
  "users.removeFromOrganization",
  "gumroad.validateLicense",
  "gumroad.testGumroadConnection",
  "waitlist.remove",
  "waitlist.updateStatus",
  "waitlist.invite",
  "feedback.updateStatus",
  // Caller-chosen to/from. A private clientId must not turn this into a mail relay.
  "notifications.sendEvent",
]);

export type DemoWriteUser = {
  id?: number | string | null;
  role?: string | null;
  email?: string | null;
};

export type DemoWriteAllowReason =
  | "not-demo"
  | "not-write"
  | "auth"
  | "assistant"
  | "platform-admin"
  | "public-form"
  | "provisioning"
  | "self-service"
  | "workspace"
  | "non-writing"
  | "suggestion"
  | "deferred";

export type DemoWriteDenyReason =
  | "locked-user"
  | "template"
  | "global-config"
  | "unscoped"
  | "record-id"
  | "malformed-id"
  | "not-member"
  | "mismatch"
  | "dot-segment"
  | "unclassified";

/**
 * `message` is set only when `allow` is false. It is optional on the type so
 * the server tsconfig, which does not narrow this union, can still read it.
 */
export type DemoWriteDecision = {
  allow: boolean;
  reason: DemoWriteAllowReason | DemoWriteDenyReason;
  message?: string;
};

export type DemoWriteInput = {
  appMode?: string;
  write: boolean;
  procedurePath?: string;
  httpPath?: string;
  httpMethod?: string;
  user?: DemoWriteUser | null;
  rawInput?: unknown;
  contextClientId?: number | string | null;
  env?: Record<string, string | undefined>;
  /**
   * Required before a workspace-targeted write is allowed. Return true only
   * when the caller may write that workspace (owner, admin, or editor).
   * Omit it and the write is refused: input.clientId and x-client-id are
   * not membership. The pre-auth HTTP pass does not call this.
   */
  isWorkspaceMember?: (clientId: number) => Promise<boolean> | boolean;
  /**
   * pre-auth refuses only template ids, global routes, and known-bad shapes.
   * Membership and admin are decided by the full pass after the user exists.
   */
  stage?: "pre-auth" | "full";
};

type ProcedureCall = {
  type?: string;
  path?: string;
  ctx?: {
    user?: DemoWriteUser | null;
    clientId?: number | string | null;
  } | null;
  rawInput?: unknown;
  input?: unknown;
  getRawInput?: () => Promise<unknown>;
};

function allow(reason: DemoWriteAllowReason): DemoWriteDecision {
  return { allow: true, reason };
}

function deny(reason: DemoWriteDenyReason, message: string): DemoWriteDecision {
  return { allow: false, reason, message };
}

function isPlatformAdminRole(role: string | null | undefined): boolean {
  return (PLATFORM_ADMIN_ROLES as readonly string[]).includes(role || "");
}

export function isLockedDemoUser(id: number | string | null | undefined): boolean {
  return Number(id) === DEMO_WRITE_LOCKED_USER_ID;
}

/**
 * A plain positive integer. Strings must be digits only, so "7abc" and "7.0"
 * are refused. Handlers that parseInt or Number() those values would otherwise
 * treat them as client 7.
 */
export function plainPositiveInteger(value: unknown): number | null {
  if (typeof value === "number") {
    return Number.isInteger(value) && value > 0 ? value : null;
  }
  if (typeof value === "string" && /^[1-9]\d*$/.test(value)) {
    const parsed = Number(value);
    return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
  }
  return null;
}

function workspaceValuePresent(value: unknown): boolean {
  return value !== undefined && value !== null && value !== "";
}

function unwrapInput(raw: unknown): unknown {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return raw;
  const envelope = raw as { json?: unknown };
  if (envelope.json && typeof envelope.json === "object") return envelope.json;
  return raw;
}

type IdScan = { ids: number[]; malformed: boolean; recordId: boolean };

const WORKSPACE_CANONICAL = new Set(["clientid", "clientids", "workspaceid", "workspaceids"]);

function canonicalKey(key: string): string {
  return key.replace(/_/g, "").toLowerCase();
}

function isWorkspaceKey(key: string, procedurePath: string): boolean {
  if (WORKSPACE_CANONICAL.has(canonicalKey(key))) return true;
  return procedurePath.startsWith("clients.") && /^ids?$/i.test(key);
}

/**
 * Record keys are id/ids, camelCase *Id / *Ids, snake_case *_id / *_ids,
 * and an uppercase ID / IDS suffix. Workspace ids are not record ids.
 * A create may still send these as foreign keys; that does not make the
 * mutation id-addressed.
 */
export function isRecordIdKey(key: string, procedurePath: string): boolean {
  if (isWorkspaceKey(key, procedurePath)) return false;
  if (/^ids?$/i.test(key)) return true;
  if (/(?:Id|Ids)$/.test(key)) return true;
  if (/(?:_id|_ids)$/i.test(key)) return true;
  if (/(?:ID|IDS)$/.test(key)) return true;
  return false;
}

const ID_ADDRESSED_LEAF = /^(update|delete|remove|toggle|move|set[A-Z]|mark[A-Z])/;

/** True when the procedure updates or deletes an existing row. */
export function isIdAddressedMutation(path: string): boolean {
  if (!path) return false;
  if (ID_ADDRESSED_MUTATIONS.has(path)) return true;
  const leaf = path.split(".").pop() || "";
  return ID_ADDRESSED_LEAF.test(leaf);
}

function noteWorkspaceValue(value: unknown, scan: IdScan): void {
  if (!workspaceValuePresent(value)) return;
  if (Array.isArray(value)) {
    for (const item of value) noteWorkspaceValue(item, scan);
    return;
  }
  const parsed = plainPositiveInteger(value);
  if (parsed) scan.ids.push(parsed);
  else scan.malformed = true;
}

function collectObjectIds(raw: unknown, procedurePath: string, scan: IdScan, depth: number): void {
  if (depth > 8 || !raw || typeof raw !== "object") return;
  if (Array.isArray(raw)) {
    for (const item of raw) collectObjectIds(item, procedurePath, scan, depth + 1);
    return;
  }
  const record = unwrapInput(raw) as Record<string, unknown>;
  if (!record || typeof record !== "object" || Array.isArray(record)) return;
  for (const [key, value] of Object.entries(record)) {
    if (isWorkspaceKey(key, procedurePath)) noteWorkspaceValue(value, scan);
    else if (isRecordIdKey(key, procedurePath) && workspaceValuePresent(value)) scan.recordId = true;
    if (value && typeof value === "object") collectObjectIds(value, procedurePath, scan, depth + 1);
  }
}

function scanProcedureIds(procedurePath: string, rawInput: unknown): IdScan {
  const scan: IdScan = { ids: [], malformed: false, recordId: false };
  collectObjectIds(unwrapInput(rawInput), procedurePath, scan, 0);
  scan.ids = [...new Set(scan.ids)];
  return scan;
}

export function collectProcedureWorkspaceIds(procedurePath: string, rawInput: unknown): number[] {
  return scanProcedureIds(procedurePath, rawInput).ids;
}

function idsFromHttpPath(httpPath: string): number[] {
  const ids: number[] = [];
  const matchers = [
    /\/clients\/(\d+)(?:\/|$)/g,
    /\/client\/(\d+)(?:\/|$)/g,
    /\/workspaces\/(\d+)(?:\/|$)/g,
  ];
  for (const matcher of matchers) {
    for (const match of httpPath.matchAll(matcher)) {
      const parsed = plainPositiveInteger(match[1]);
      if (parsed) ids.push(parsed);
    }
  }
  return ids;
}

function scanHttpIds(httpPath: string, rawInput: unknown): IdScan {
  const scan: IdScan = { ids: idsFromHttpPath(httpPath), malformed: false, recordId: false };
  collectObjectIds(rawInput, "", scan, 0);
  scan.ids = [...new Set(scan.ids)];
  return scan;
}

export function collectHttpWorkspaceIds(httpPath: string, rawInput: unknown): number[] {
  return scanHttpIds(httpPath, rawInput).ids;
}

/** True when the body carries a record id key. That alone does not refuse a create. */
export function inputTargetsRecordById(procedurePath: string, rawInput: unknown): boolean {
  return scanProcedureIds(procedurePath, rawInput).recordId;
}

export function isProvenWorkspaceScopedMutation(path: string): boolean {
  return procedureWriteClass(path) === "scoped";
}

export function isAuthProcedure(path: string): boolean {
  return AUTH_PROCEDURES.has(path);
}

export function isAuthHttpPath(httpPath: string): boolean {
  const path = normalizeHttpPath(httpPath);
  if (path.startsWith("/api/auth/")) return true;
  if (path === "/auth/saml/start") return true;
  return /^\/auth\/saml\/[^/]+\/acs$/.test(path);
}

function isAssistantHttpPath(httpPath: string): boolean {
  return normalizeHttpPath(httpPath) === "/api/agent-chat";
}

function isPublicFormHttpPath(httpPath: string): boolean {
  return normalizeHttpPath(httpPath) === "/api/public/starter-kit";
}

function isGlobalHttpPath(httpPath: string): boolean {
  const path = normalizeHttpPath(httpPath);
  return path === "/api/webhooks" || path.startsWith("/api/webhooks/");
}

export function isGlobalConfigProcedure(path: string, explicitWorkspaceIds: number[]): boolean {
  if (GLOBAL_PROCEDURE_PREFIXES.some((prefix) => path.startsWith(prefix))) return true;
  if (GLOBAL_PROCEDURES.has(path)) return true;
  if (path === "policyTemplates.create" && explicitWorkspaceIds.length === 0) return true;
  return false;
}

function templateMessage(rawInput: unknown): string {
  const record = unwrapInput(rawInput);
  if (record && typeof record === "object" && !Array.isArray(record)) {
    const name = (record as { name?: unknown; clientName?: unknown }).name
      ?? (record as { clientName?: unknown }).clientName;
    if (typeof name === "string" && isLatoreTemplateName(name)) {
      return `The ${name.trim()} demo template is read-only. Edit your private demo copy instead.`;
    }
  }
  return DEMO_TEMPLATE_WRITE_MESSAGE;
}

function targetsTemplate(ids: number[], env: Record<string, string | undefined> | undefined): boolean {
  return ids.some((id) => isDemoTemplateClientId(id, env));
}

function headerMismatch(explicitIds: number[], contextClientId: number | string | null | undefined): boolean {
  const headerId = plainPositiveInteger(contextClientId);
  if (!headerId || explicitIds.length === 0) return false;
  return explicitIds.some((id) => id !== headerId);
}

/**
 * One decision for a tRPC mutation or an Express write.
 * `write` is false for queries and for GET/HEAD/OPTIONS.
 * The pre-auth stage refuses only what it can see without a user.
 */
function visitorEnvFor(input: DemoWriteInput): Record<string, string | undefined> {
  const base = input.env ?? process.env;
  return input.appMode ? { ...base, VITE_APP_MODE: input.appMode } : base;
}

export async function evaluateDemoWrite(input: DemoWriteInput): Promise<DemoWriteDecision> {
  const mode = input.appMode ?? process.env.VITE_APP_MODE;
  const procedurePath = input.procedurePath || "";
  const httpPath = normalizeHttpPath(input.httpPath);
  const visitorEnv = visitorEnvFor(input);
  // Hosted public demo can be on without VITE_APP_MODE=demo. The shared
  // account is still read-only there. Login and logout stay open.
  if (mode !== "demo") {
    if (input.write && isPublicDemoVisitor(input.user, visitorEnv) && !publicDemoSessionWrite(procedurePath, httpPath)) {
      return deny("locked-user", DEMO_LOCKED_USER_MESSAGE);
    }
    return allow("not-demo");
  }
  if (!input.write) return allow("not-write");
  if (httpPathHasDotSegment(input.httpPath)) return deny("dot-segment", DEMO_DOT_SEGMENT_MESSAGE);

  const env = input.env;

  const scan = httpPath
    ? scanHttpIds(httpPath, input.rawInput)
    : scanProcedureIds(procedurePath, input.rawInput);
  if (workspaceValuePresent(input.contextClientId) && !plainPositiveInteger(input.contextClientId)) {
    scan.malformed = true;
  }
  if (scan.malformed) return deny("malformed-id", DEMO_MALFORMED_ID_MESSAGE);

  const explicitIds = scan.ids;
  if (headerMismatch(explicitIds, input.contextClientId)) {
    return deny("mismatch", DEMO_WORKSPACE_MISMATCH_MESSAGE);
  }

  if (input.stage === "pre-auth") {
    if (httpPath && isAuthHttpPath(httpPath)) return allow("auth");
    if (httpPath && isAssistantHttpPath(httpPath)) return allow("assistant");
    if (httpPath && isPublicFormHttpPath(httpPath)) return allow("public-form");
    if (httpPath && isGlobalHttpPath(httpPath)) return deny("global-config", DEMO_GLOBAL_WRITE_MESSAGE);
    const headerId = plainPositiveInteger(input.contextClientId);
    const templateIds = explicitIds.length > 0 ? explicitIds : (headerId ? [headerId] : []);
    if (targetsTemplate(templateIds, env)) return deny("template", templateMessage(input.rawInput));
    return allow("deferred");
  }

  const admin = Boolean(input.user && isPlatformAdminRole(input.user.role));

  if (httpPath && isAuthHttpPath(httpPath)) return allow("auth");
  if (procedurePath && isAuthProcedure(procedurePath)) {
    if (targetsTemplate(explicitIds, env)) return deny("template", templateMessage(input.rawInput));
    return allow("auth");
  }

  // The shared login may save its own UI language. User 22 stays read-only.
  if (
    publicDemoLanguageWrite(procedurePath)
    && input.user
    && isPublicDemoVisitor(input.user, visitorEnv)
    && Number(input.user.id) !== DEMO_WRITE_LOCKED_USER_ID
  ) {
    return allow("self-service");
  }

  if (input.user && (isLockedDemoUser(input.user.id) || isPublicDemoVisitor(input.user, visitorEnv))) {
    return deny("locked-user", DEMO_LOCKED_USER_MESSAGE);
  }

  // After the locked-user refusal, and before the template refusal.
  // A malformed id or a header that disagrees with the body is already denied.
  if (procedurePath && isDemoNonWritingMutation(procedurePath)) return allow("non-writing");

  if (httpPath && isAssistantHttpPath(httpPath)) return allow("assistant");

  if (admin) return allow("platform-admin");

  if (httpPath && isPublicFormHttpPath(httpPath)) return allow("public-form");
  if (procedurePath && PUBLIC_FORM_PROCEDURES.has(procedurePath)) return allow("public-form");

  if (procedurePath && isGlobalConfigProcedure(procedurePath, explicitIds)) {
    return deny("global-config", DEMO_GLOBAL_WRITE_MESSAGE);
  }
  if (httpPath && isGlobalHttpPath(httpPath)) {
    return deny("global-config", DEMO_GLOBAL_WRITE_MESSAGE);
  }

  if (targetsTemplate(explicitIds, env)) return deny("template", templateMessage(input.rawInput));

  if (procedurePath && PROVISIONING_PROCEDURES.has(procedurePath)) return allow("provisioning");
  if (procedurePath && SELF_SERVICE_PROCEDURES.has(procedurePath)) return allow("self-service");

  const contextId = plainPositiveInteger(input.contextClientId);
  if (!explicitIds.length && contextId && isDemoTemplateClientId(contextId, env)) {
    return deny("template", templateMessage(input.rawInput));
  }

  const workspaceIds = explicitIds.length > 0 ? explicitIds : (contextId ? [contextId] : []);
  if (workspaceIds.length === 0) return deny("unscoped", DEMO_GLOBAL_WRITE_MESSAGE);
  if (!input.isWorkspaceMember) return deny("not-member", DEMO_MEMBERSHIP_MESSAGE);
  for (const id of workspaceIds) {
    if (!(await input.isWorkspaceMember(id))) return deny("not-member", DEMO_MEMBERSHIP_MESSAGE);
  }

  const klass = procedurePath
    ? procedureWriteClass(procedurePath)
    : restWriteClass(input.httpMethod || "POST", httpPath);
  if (klass === "create" || klass === "scoped") return allow("workspace");
  if (klass === "suggestion") return allow("suggestion");
  return deny("unclassified", DEMO_UNCLASSIFIED_WRITE_MESSAGE);
}

export async function readProcedureRawInput(opts: ProcedureCall): Promise<unknown> {
  let raw: unknown = opts.rawInput ?? opts.input;
  if (raw === undefined && typeof opts.getRawInput === "function") {
    try {
      raw = await opts.getRawInput();
    } catch {
      raw = undefined;
    }
  }
  return unwrapInput(raw);
}

/** Decision for one tRPC middleware call. Queries are not writes. */
export async function evaluateProcedureCall(
  opts: ProcedureCall,
  env?: Record<string, string | undefined>,
): Promise<DemoWriteDecision> {
  const rawInput = await readProcedureRawInput(opts);
  return evaluateDemoWrite({
    write: opts.type === "mutation",
    procedurePath: opts.path,
    user: opts.ctx?.user ?? null,
    rawInput,
    contextClientId: opts.ctx?.clientId ?? null,
    env,
  });
}

/**
 * How a tRPC mutation is covered when the base procedure runs this guard.
 * Used by the write-path audit. The guard still runs on auth paths; it allows them.
 */
export function trpcWriteCoverage(path: string): string {
  if (isDemoNonWritingMutation(path)) {
    return "base guard allows this preview run on the shared template; it does not write workspace data. User 22 is still refused.";
  }
  if (isProvenWorkspaceScopedMutation(path)) {
    return "proven to scope the row to the caller's workspace; template id still refused";
  }
  if (isAuthProcedure(path)) {
    return "base guard allows this auth mutation; a record id or template id is still refused";
  }
  if (path === "policyTemplates.create") {
    return "base guard refuses a catalog create with no workspace; a private clientId is allowed and the template id is refused";
  }
  if (isGlobalConfigProcedure(path, [])) {
    return "base guard refuses global/admin config for non-admins";
  }
  if (PROVISIONING_PROCEDURES.has(path)) {
    return "base guard allows creating a private workspace; an explicit template id is refused";
  }
  if (SELF_SERVICE_PROCEDURES.has(path)) {
    return "base guard allows the caller's own account; user 22 is refused";
  }
  if (PUBLIC_FORM_PROCEDURES.has(path)) {
    return "base guard allows the public form; user 22 is refused";
  }
  if (path.startsWith("clients.")) {
    return "base guard reads clients.* id as the workspace; template refused, private copy allowed";
  }
  const klass = procedureWriteClass(path);
  if (klass === "create") {
    return "registry create: a workspace writer may insert a new row; linked ids are checked in the handler";
  }
  if (klass === "suggestion") {
    return "registry suggestion: a workspace writer may receive generated text; the handler does not save a workspace row and the template id is still refused";
  }
  if (klass === "deny") {
    return "registry deny: refused for non-admins until the handler is proven";
  }
  return "registry missing: refused for non-admins";
}

export type RestWriteAuditRow = {
  method: string;
  path: string;
  coverage: string;
};

/** Express write routes and the rule that covers each one. */
export const REST_WRITE_AUDIT: RestWriteAuditRow[] = [
  { method: "POST", path: "/api/auth/local-login", coverage: "HTTP guard allows auth" },
  { method: "POST", path: "/api/auth/local-login/totp", coverage: "HTTP guard allows the second step of local sign-in" },
  { method: "POST", path: "/api/auth/demo-viewer", coverage: "HTTP guard allows auth. The handler returns 404 and does not issue a session token. The login button opens the marketing form." },
  { method: "POST", path: "/api/auth/local-register", coverage: "HTTP guard allows auth" },
  { method: "POST", path: "/api/auth/demo-signup", coverage: "HTTP guard allows the demo sign-up flow" },
  { method: "POST", path: "/api/auth/agents-waitlist", coverage: "HTTP guard allows the AI Agents early-access form" },
  { method: "POST", path: "/api/auth/demo-resend", coverage: "HTTP guard allows the demo sign-up flow" },
  { method: "POST", path: "/api/auth/demo-reset", coverage: "HTTP guard allows the demo sign-up flow" },
  { method: "POST", path: "/api/auth/demo-set-password", coverage: "HTTP guard allows the demo sign-up flow" },
  { method: "POST", path: "/auth/saml/start", coverage: "HTTP guard allows SSO login" },
  { method: "POST", path: "/auth/saml/:workspaceId/acs", coverage: "HTTP guard allows SSO login" },
  { method: "POST", path: "/api/public/starter-kit", coverage: "HTTP guard allows the public lead form" },
  { method: "POST", path: "/api/license/*", coverage: "Answered before the demo write guard. Public licence routes are forwarded when LICENSE_UPSTREAM is set and handled by the local preview otherwise. They do not write a workspace." },
  { method: "POST", path: "/api/agent-chat", coverage: "HTTP guard allows the assistant proxy; it does not write a workspace" },
  { method: "POST", path: "/api/v1/*", coverage: "Pre-auth refuses a template id, a malformed id, or a header that disagrees with the body. The API key path then allows the key's own workspace and refuses a template key or a legacy key with no workspace." },
  { method: "PUT", path: "/api/v1/*", coverage: "Same demo HTTP rule as POST /api/v1. The key's workspace is the membership." },
  { method: "PATCH", path: "/api/v1/*", coverage: "Same demo HTTP rule as POST /api/v1. The key's workspace is the membership." },
  { method: "DELETE", path: "/api/v1/*", coverage: "Same demo HTTP rule as POST /api/v1. The key's workspace is the membership." },
  { method: "POST", path: "/api/upload", coverage: "Pre-auth refuses the template. After auth, a platform admin or a writer of that workspace is allowed. User 22 is refused." },
  { method: "POST", path: "/api/ai/generate-stream", coverage: "HTTP guard after auth, workspace id from the body" },
  { method: "POST", path: "/api/ai/translate-records", coverage: "HTTP guard after auth. View-only record translation. It does not write a workspace row. Workspace id comes from the body when one is sent." },
  { method: "POST", path: "/api/jobs/enqueue", coverage: "HTTP guard after auth, workspace id from payload.clientId" },
  { method: "POST", path: "/api/webhooks/gumroad", coverage: "HTTP guard refuses webhook writes as shared configuration" },
  { method: "POST", path: "/api/webhooks/stripe", coverage: "HTTP guard refuses webhook writes as shared configuration" },
  { method: "POST", path: "/mcp/v2", coverage: "HTTP guard skips the MCP protocol. Router-mode tools use tRPC. SQL-mode writes are checked in the SQL gateway." },
  { method: "DELETE", path: "/mcp/v2", coverage: "HTTP guard skips the MCP protocol session delete." },
  { method: "POST", path: "/mcp/v2/admin/api/tokens", coverage: "HTTP guard after auth, workspaceId; template and user 22 refused" },
  { method: "POST", path: "/mcp/v2/admin/api/tokens/:id/revoke", coverage: "HTTP guard after auth, workspaceId" },
  { method: "POST", path: "/mcp/v2/admin/api/confirmations/:id/issue", coverage: "HTTP guard after auth, workspaceId" },
  { method: "POST", path: "/mcp/v2/admin/api/confirmations/:id/apply", coverage: "HTTP guard after auth, workspaceId" },
  { method: "GET", path: "/api/export/*", coverage: "not a write; the HTTP guard ignores GET" },
];
