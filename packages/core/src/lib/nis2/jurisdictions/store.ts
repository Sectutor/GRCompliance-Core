/**
 * Workspace establishment country and additional countries.
 * Writes replace only this workspace's rows. No other client is touched.
 */

import { eq } from "drizzle-orm";
import { getDb } from "../../../db";
import { clients, nis2EntityJurisdictions } from "../../../schema";

export const JURISDICTION_BASES = ["establishment", "services_provided", "representative"] as const;
export type JurisdictionBasis = (typeof JURISDICTION_BASES)[number];

export interface StoredAdditionalCountry {
  countryCode: string;
  basis: JurisdictionBasis;
  entityClass: string | null;
  sector: string | null;
  profileVersionPinned: string | null;
}

export interface StoredJurisdictionSettings {
  mainCountry: string | null;
  additional: StoredAdditionalCountry[];
}

export function applicableCountryCodes(settings: StoredJurisdictionSettings): string[] {
  const codes: string[] = [];
  if (settings.mainCountry) codes.push(settings.mainCountry);
  for (const row of settings.additional) {
    if (!codes.includes(row.countryCode)) codes.push(row.countryCode);
  }
  return codes;
}

export async function readJurisdictionSettings(clientId: number): Promise<StoredJurisdictionSettings> {
  const db = await getDb();
  if (!db) {
    return { mainCountry: null, additional: [] };
  }
  const [client] = await db
    .select({ nis2MainCountry: clients.nis2MainCountry })
    .from(clients)
    .where(eq(clients.id, clientId))
    .limit(1);
  const rows = await db
    .select()
    .from(nis2EntityJurisdictions)
    .where(eq(nis2EntityJurisdictions.clientId, clientId));
  return {
    mainCountry: client?.nis2MainCountry ?? null,
    additional: rows.map((row) => ({
      countryCode: row.countryCode,
      basis: row.basis as JurisdictionBasis,
      entityClass: row.entityClass ?? null,
      sector: row.sector ?? null,
      profileVersionPinned: row.profileVersionPinned ?? null,
    })),
  };
}

export async function writeJurisdictionSettings(
  clientId: number,
  settings: { mainCountry: string | null; additional: StoredAdditionalCountry[] },
): Promise<StoredJurisdictionSettings> {
  const db = await getDb();
  if (!db) {
    throw new Error("Database is not available");
  }
  await db
    .update(clients)
    .set({ nis2MainCountry: settings.mainCountry, updatedAt: new Date() })
    .where(eq(clients.id, clientId));
  await db.delete(nis2EntityJurisdictions).where(eq(nis2EntityJurisdictions.clientId, clientId));
  if (settings.additional.length > 0) {
    await db.insert(nis2EntityJurisdictions).values(
      settings.additional.map((row) => ({
        clientId,
        countryCode: row.countryCode,
        basis: row.basis,
        entityClass: row.entityClass,
        sector: row.sector,
        profileVersionPinned: row.profileVersionPinned,
        updatedAt: new Date(),
      })),
    );
  }
  return readJurisdictionSettings(clientId);
}
