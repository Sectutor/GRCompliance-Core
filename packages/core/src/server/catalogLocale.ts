import { eq } from "drizzle-orm";
import { assertCatalogLocale } from "../lib/i18n/catalogLocale";
import { clients } from "../schema";
import { getDb } from "../db";
import { readWorkspacePremiumDecision } from "./entitlementGuard";

/** Plan label for assertCatalogLocale. Missing workspace stays unpaid. */
export async function workspacePlanTier(clientId?: number | null): Promise<string | null> {
  if (!clientId) return null;
  const db = await getDb();
  if (!db) return null;
  const [row] = await db.select({ planTier: clients.planTier })
    .from(clients)
    .where(eq(clients.id, clientId))
    .limit(1);
  return row?.planTier ?? null;
}

export async function enforcedCatalogLocale(
  clientId: number | null | undefined,
  locale: string | null | undefined,
): Promise<string> {
  if (!clientId) return assertCatalogLocale(locale, null);
  try {
    const decision = await readWorkspacePremiumDecision(clientId);
    return assertCatalogLocale(locale, decision.allowed ? "pro" : null);
  } catch {
    return "en";
  }
}
