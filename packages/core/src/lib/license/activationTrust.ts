/**
 * Which public keys an activation may use.
 *
 * The running app trusts TRUSTED_LICENSE_KEYS only. A test public key from
 * LICENSE_V2_TEST_PUBLIC_KEY is merged only when testKeysPermitted is true:
 * Vitest set VITEST=true, and the edition is not self-hosted. NODE_ENV does
 * not admit a key. The self-hosted image ignores the test env vars and the
 * published grc-test-1 kid no matter how the process is started.
 */

import { isSelfHostedEdition } from "./edition";
import {
  LICENSE_V2_TEST_KID,
  TRUSTED_LICENSE_KEYS,
  testKeysPermitted,
  type VerifyLicenseV2Options,
} from "./v2/verify";

export { testKeysPermitted };

export function activationTrustedKeys(
  env: NodeJS.ProcessEnv = process.env,
): VerifyLicenseV2Options["trustedKeys"] | undefined {
  if (!testKeysPermitted(env) || isSelfHostedEdition()) return undefined;
  const pem = (env.LICENSE_V2_TEST_PUBLIC_KEY || "").trim();
  if (!pem) return undefined;
  const kid = (env.LICENSE_V2_TEST_KID || LICENSE_V2_TEST_KID).trim();
  if (!/^[A-Za-z0-9._-]{1,64}$/.test(kid)) return undefined;
  return { ...TRUSTED_LICENSE_KEYS, [kid]: pem };
}
