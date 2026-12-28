/**
 * Request flag for the public demo account.
 * Set by the tRPC and Express guards after the user is known.
 * Model and mail checks read it so a query cannot call out.
 */

import { AsyncLocalStorage } from "node:async_hooks";

const storage = new AsyncLocalStorage<{ visitor: true }>();

export function publicDemoVisitorActive(): boolean {
  return storage.getStore()?.visitor === true;
}

export function runWithPublicDemoVisitor<T>(work: () => T): T {
  return storage.run({ visitor: true }, work);
}
