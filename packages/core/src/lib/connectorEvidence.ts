/**
 * Connector runs that failed before they collected anything must not become
 * evidence rows. The HTTP/API collector used to emit one `status: 'error'`
 * item (`http-api-endpoint-missing`, "Set the endpoint credential…") on every
 * sync when no endpoint was configured. Those rows are developer text.
 */

export interface ConnectorEvidenceRow {
  status?: string | null;
  evidenceId?: string | null;
  description?: string | null;
  title?: string | null;
}

const ENDPOINT_MISSING_ID = "http-api-endpoint-missing";

export function isConnectorConfigErrorEvidence(row: ConnectorEvidenceRow): boolean {
  if (row.status === "error") return true;
  const id = (row.evidenceId ?? "").trim();
  if (id === ENDPOINT_MISSING_ID || id.startsWith(`${ENDPOINT_MISSING_ID}-`)) return true;
  const text = `${row.title ?? ""}\n${row.description ?? ""}`;
  if (/HTTP\/API endpoint not configured/i.test(text)) return true;
  if (/^Set the endpoint credential/im.test(text)) return true;
  return false;
}
