import { createDecipheriv } from "node:crypto";
import { eq } from "drizzle-orm";
import { credentials, type Database } from "@repo/db";
import { env } from "../env.js";

function decrypt(payload: string, keyHex: string): string {
  const key = Buffer.from(keyHex, "hex");
  if (key.length !== 32) {
    throw new Error("CREDENTIALS_ENCRYPTION_KEY must be 32 bytes (64 hex chars)");
  }

  const parts = payload.split(":");
  if (parts.length !== 3) throw new Error("Invalid encrypted payload format");

  const [ivB64, tagB64, dataB64] = parts as [string, string, string];
  const decipher = createDecipheriv(
    "aes-256-gcm",
    key,
    Buffer.from(ivB64, "base64"),
  );
  decipher.setAuthTag(Buffer.from(tagB64, "base64"));

  return Buffer.concat([
    decipher.update(Buffer.from(dataB64, "base64")),
    decipher.final(),
  ]).toString("utf8");
}

export async function loadCredentialData(
  db: Database,
  credentialId: string,
): Promise<Record<string, unknown>> {
  if (!env.credentialsEncryptionKey) {
    throw new Error("CREDENTIALS_ENCRYPTION_KEY is required to load credentials");
  }

  const [row] = await db
    .select()
    .from(credentials)
    .where(eq(credentials.id, credentialId))
    .limit(1);

  if (!row) {
    throw new Error(`Credential not found: ${credentialId}`);
  }

  return JSON.parse(
    decrypt(row.encryptedData, env.credentialsEncryptionKey),
  ) as Record<string, unknown>;
}
