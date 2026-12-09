import { createCipheriv, createDecipheriv, createHash, randomBytes } from "crypto";

/**
 * Field-level encryption for sensitive employee data (Aadhaar, bank details).
 *
 * AES-256-GCM with a random 12-byte IV per value. Stored format:
 *   v1:<iv base64>:<auth tag base64>:<ciphertext base64>
 *
 * The key comes from DATA_ENCRYPTION_KEY (any long random string; it is hashed to 32 bytes).
 * Losing or changing this key makes previously stored values unreadable.
 */

const VERSION = "v1";

export class EncryptionKeyMissingError extends Error {
  constructor() {
    super(
      "DATA_ENCRYPTION_KEY is not set. Add a long random secret to .env before storing Aadhaar or bank details."
    );
    this.name = "EncryptionKeyMissingError";
  }
}

function getKey(): Buffer {
  const secret = process.env.DATA_ENCRYPTION_KEY;
  if (!secret || secret.trim().length < 16) {
    throw new EncryptionKeyMissingError();
  }
  return createHash("sha256").update(secret.trim(), "utf8").digest();
}

export function isEncryptionConfigured(): boolean {
  const secret = process.env.DATA_ENCRYPTION_KEY;
  return Boolean(secret && secret.trim().length >= 16);
}

export function encryptField(plainText: string): string {
  const key = getKey();
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(plainText, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [VERSION, iv.toString("base64"), tag.toString("base64"), encrypted.toString("base64")].join(":");
}

export function decryptField(payload: string): string {
  const [version, ivB64, tagB64, dataB64] = payload.split(":");
  if (version !== VERSION || !ivB64 || !tagB64 || dataB64 === undefined) {
    throw new Error("Unrecognised encrypted payload format");
  }
  const key = getKey();
  const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(ivB64, "base64"));
  decipher.setAuthTag(Buffer.from(tagB64, "base64"));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(dataB64, "base64")),
    decipher.final(),
  ]);
  return decrypted.toString("utf8");
}

export function lastFour(value: string): string {
  const digits = value.replace(/\D/g, "");
  return digits.slice(-4);
}
