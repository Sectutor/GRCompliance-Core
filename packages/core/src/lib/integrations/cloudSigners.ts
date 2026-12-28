/**
 * Real cloud request signers. Secrets are used only to obtain a token or a
 * SigV4 signature. They are never placed in an Authorization bearer value
 * and never logged.
 */
import { SignatureV4 } from "@aws-sdk/signature-v4";
import { Sha256 } from "@aws-crypto/sha256-js";
import { HttpRequest } from "@smithy/protocol-http";
import { ClientSecretCredential } from "@azure/identity";
import { JWT } from "google-auth-library";

export interface AwsSignerInput {
  accessKeyId: string;
  secretAccessKey: string;
  sessionToken?: string;
  region: string;
  service: string;
  url: string;
}

export async function signAwsRequest(input: AwsSignerInput): Promise<Record<string, string>> {
  const parsed = new URL(input.url);
  const signer = new SignatureV4({
    credentials: {
      accessKeyId: input.accessKeyId,
      secretAccessKey: input.secretAccessKey,
      sessionToken: input.sessionToken,
    },
    region: input.region,
    service: input.service,
    sha256: Sha256,
  });
  const signed = await signer.sign(new HttpRequest({
    method: "GET",
    protocol: parsed.protocol,
    hostname: parsed.hostname,
    port: parsed.port ? Number(parsed.port) : undefined,
    path: `${parsed.pathname}${parsed.search}`,
    headers: { host: parsed.host },
  }));
  const headers: Record<string, string> = { Accept: "application/json" };
  for (const [key, value] of Object.entries(signed.headers)) {
    if (typeof value === "string") headers[key] = value;
  }
  return headers;
}

export async function azureManagementToken(input: {
  accessToken?: string;
  clientId?: string;
  clientSecret?: string;
  tenantId?: string;
}): Promise<string> {
  if (input.accessToken) return input.accessToken;
  if (!input.clientId || !input.clientSecret || !input.tenantId) {
    throw new Error("Azure client credentials are incomplete");
  }
  const credential = new ClientSecretCredential(input.tenantId, input.clientId, input.clientSecret);
  const token = await credential.getToken("https://management.azure.com/.default");
  if (!token?.token || token.token === input.clientSecret) {
    throw new Error("Azure token request failed");
  }
  return token.token;
}

export async function gcpAccessToken(input: {
  accessToken?: string;
  serviceAccountEmail?: string;
  privateKey?: string;
}): Promise<string> {
  if (input.accessToken) return input.accessToken;
  if (!input.serviceAccountEmail || !input.privateKey) {
    throw new Error("GCP service account credentials are incomplete");
  }
  const client = new JWT({
    email: input.serviceAccountEmail,
    key: input.privateKey.replace(/\\n/g, "\n"),
    scopes: ["https://www.googleapis.com/auth/cloud-platform"],
  });
  const result = await client.getAccessToken();
  const token = result?.token ?? "";
  if (!token || token === input.privateKey) {
    throw new Error("GCP token request failed");
  }
  return token;
}
