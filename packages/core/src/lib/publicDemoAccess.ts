/**
 * Public demo account: the shared login, the filming login, and user 22.
 *
 * On the hosted public demo (or when VITE_APP_MODE=demo) that account may
 * open only the marked template workspace. Writes, approvals, sends, and
 * deletes are refused. Model calls are refused. Reads stay open.
 *
 * A platform-admin role does not lift the lock when the account is one of
 * these identities. Other users are unchanged.
 */

import { fictionalDemoEmail } from "./demoClientRename";
import { isFilmingUserEmail, isHostedPublicDemo, type DemoEnv } from "./demoRetentionPolicy";
import { isDemoTemplateClientId, resolveDemoTemplateClientId } from "./demoWorkspacePolicy";

/** Same shared account the demo write guard already refuses. */
export const PUBLIC_DEMO_LOCKED_USER_ID = 22;

export const PUBLIC_DEMO_CLIENT_MESSAGE =
  "This demo account can only open the shared demo workspace.";

export const PUBLIC_DEMO_MODEL_MESSAGE =
  "The public demo shows saved agent results. It does not call a model.";

export type PublicDemoIdentity = {
  id?: number | string | null;
  email?: string | null;
  role?: string | null;
};

const SESSION_PROCEDURES = new Set([
  "users.login",
  "users.logout",
  "sso.callback",
  "sso.startGoogle",
  "sso.startGithub",
  "sso.finishSocial",
  "workspaceSso.redeem",
]);

export function publicDemoLockEnabled(env: DemoEnv = process.env): boolean {
  if ((env.VITE_APP_MODE || "").trim() === "demo") return true;
  return isHostedPublicDemo(env);
}

export function isPublicDemoVisitor(
  user: PublicDemoIdentity | null | undefined,
  env: DemoEnv = process.env,
): boolean {
  if (!user || !publicDemoLockEnabled(env)) return false;
  if (Number(user.id) === PUBLIC_DEMO_LOCKED_USER_ID) return true;
  if (isFilmingUserEmail(user.email, env)) return true;
  const login = (env.DEMO_LOGIN_EMAIL || "").trim().toLowerCase();
  const email = (user.email || "").trim().toLowerCase();
  return login.includes("@") && email === login;
}

/**
 * Login, logout, and the caller's UI language stay available.
 * The language write updates that account only. It is not a workspace change.
 * Password reset and every other write stay closed.
 */
export function publicDemoLanguageWrite(procedurePath: string): boolean {
  return procedurePath === "users.setLanguage";
}

export function publicDemoSessionWrite(procedurePath: string, httpPath: string): boolean {
  if (publicDemoLanguageWrite(procedurePath)) return true;
  if (SESSION_PROCEDURES.has(procedurePath)) return true;
  const path = (httpPath || "").split("?")[0].replace(/\/+$/, "") || "/";
  if (path === "/api/auth/local-login" || path === "/api/auth/local-login/totp" || path === "/api/auth/logout") return true;
  if (path === "/auth/saml/start") return true;
  return /^\/auth\/saml\/[^/]+\/acs$/.test(path);
}

/** Client ids a public demo account may be shown. Other callers keep their list. */
export function demoAccountVisibleClientIds(
  user: PublicDemoIdentity | null | undefined,
  clientIds: number[],
  env: DemoEnv = process.env,
): number[] {
  if (!isPublicDemoVisitor(user, env) && !isFilmingUserEmail(user?.email, env)) return clientIds;
  const templateId = resolveDemoTemplateClientId(env);
  return clientIds.filter((id) => id === templateId);
}

/**
 * True when this request must not call a model.
 * A visitor is always refused. While the public-demo lock is on, a call
 * aimed at the template workspace is refused even if the caller was not
 * marked, so a missed check cannot spend a model on client 7.
 */
export function publicDemoModelDenied(input: {
  visitorActive?: boolean;
  user?: PublicDemoIdentity | null;
  clientId?: number | null;
  env?: DemoEnv;
}): boolean {
  const env = input.env ?? process.env;
  if (input.visitorActive) return true;
  if (isPublicDemoVisitor(input.user, env)) return true;
  if (!publicDemoLockEnabled(env)) return false;
  return typeof input.clientId === "number" && isDemoTemplateClientId(input.clientId, env);
}

/**
 * The unscoped assistant route has no workspace. On the public demo it is
 * refused for anonymous callers and for the shared demo account. A signed-in
 * account that is not the demo account keeps it.
 */
export function publicDemoAssistantRouteAllowed(
  user: PublicDemoIdentity | null | undefined,
  env: DemoEnv = process.env,
): boolean {
  if (!publicDemoLockEnabled(env)) return true;
  if (!user || user.email == null || String(user.email).trim() === "") return false;
  return !isPublicDemoVisitor(user, env);
}

/** True when a visitor request must not send mail. Background jobs have no visitor flag. */
export function publicDemoSendBlocked(input: {
  visitorActive?: boolean;
  user?: PublicDemoIdentity | null;
  env?: DemoEnv;
}): boolean {
  if (input.visitorActive) return true;
  return isPublicDemoVisitor(input.user, input.env ?? process.env);
}

/** Password reset is an auth mutation. Mail to the shared demo account is still refused. */
export function publicDemoRecipientBlocked(
  to: string | string[] | null | undefined,
  env: DemoEnv = process.env,
): boolean {
  if (!publicDemoLockEnabled(env)) return false;
  const filming = (env.FILMING_USER_EMAIL || "").trim().toLowerCase();
  const blocked = [...new Set([
    filming,
    fictionalDemoEmail(filming),
    (env.DEMO_LOGIN_EMAIL || "").trim().toLowerCase(),
  ])].filter((email) => email.includes("@"));
  if (blocked.length === 0) return false;
  const recipients = (Array.isArray(to) ? to : [to]).filter((value): value is string => typeof value === "string");
  return recipients.some((value) => {
    const lower = value.toLowerCase();
    return blocked.some((email) => lower.includes(email));
  });
}
