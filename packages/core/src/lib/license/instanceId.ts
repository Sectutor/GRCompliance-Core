/**
 * Stable id for this install, sent as instanceId on POST /v1/lease.
 *
 * The license server binds a lease to this UUID. It is not the 32-character
 * machine fingerprint. GRC_INSTANCE_ID wins when it is a UUID. Otherwise the
 * id is created once and stored in the data directory. A new id on every boot
 * makes the next bound lease fail closed.
 */

import { randomUUID } from "crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isLicenseUuid(value: string): boolean {
  return UUID_RE.test(value.trim());
}

export function canonicalUuid(value: string): string {
  return value.trim().toLowerCase();
}

function dataDir(env: NodeJS.ProcessEnv): string {
  const configured = (env.COMPLIANCEOS_DATA_DIR || env.GRC_DATA_DIR || "").trim();
  if (configured) return configured;
  if (env.VITEST === "true") return join(tmpdir(), "grcompliance-test-instance");
  const home = env.HOME || env.USERPROFILE || tmpdir();
  return join(home, ".complianceos");
}

/**
 * Returns the install UUID. Throws invalid_instance_id when GRC_INSTANCE_ID
 * is set to something that is not a UUID. An unwritable data directory still
 * returns a process-local id; the caller should keep the volume writable.
 */
export function resolveInstallInstanceId(env: NodeJS.ProcessEnv = process.env): string {
  const fromEnv = (env.GRC_INSTANCE_ID || "").trim();
  if (fromEnv) {
    if (!UUID_RE.test(fromEnv)) {
      throw new Error("invalid_instance_id");
    }
    return canonicalUuid(fromEnv);
  }

  const file = join(dataDir(env), "instance-id");
  try {
    if (existsSync(file)) {
      const stored = readFileSync(file, "utf8").trim();
      if (UUID_RE.test(stored)) return canonicalUuid(stored);
    }
  } catch {
    // Generate below. A bound lease will not match a lost id.
  }

  const created = randomUUID();
  try {
    mkdirSync(dataDir(env), { recursive: true, mode: 0o700 });
    writeFileSync(file, `${created}\n`, { mode: 0o600 });
  } catch {
    // Used for this process only.
  }
  return created;
}

/** Verifier input. A bad GRC_INSTANCE_ID fails closed against a bound lease. */
export function installInstanceIdForVerify(env: NodeJS.ProcessEnv = process.env): string {
  try {
    return resolveInstallInstanceId(env);
  } catch {
    return "invalid-instance-id";
  }
}
