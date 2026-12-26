const encoder = new TextEncoder();

function bytesToHex(bytes: Uint8Array): string {
  let out = "";
  for (let i = 0; i < bytes.length; i++) {
    out += bytes[i].toString(16).padStart(2, "0");
  }
  return out;
}

function hexToBytes(hex: string): Uint8Array | null {
  if (hex.length === 0 || hex.length % 2 !== 0 || !/^[0-9a-fA-F]+$/.test(hex)) {
    return null;
  }
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < bytes.length; i++) {
    bytes[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return bytes;
}

/**
 * Compute lowercase hexadecimal HMAC-SHA256 using the Web Crypto API.
 * Compatible with both Convex's V8 runtime and Node 24+.
 */
export async function signHmacSha256Hex(secret: string, message: string): Promise<string> {
  if (!secret) {
    throw new Error("HMAC secret must be a non-empty string");
  }
  const key = await globalThis.crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const signatureBuffer = await globalThis.crypto.subtle.sign(
    "HMAC",
    key,
    encoder.encode(message)
  );
  return bytesToHex(new Uint8Array(signatureBuffer));
}

/**
 * Compute lowercase hexadecimal SHA-256 digest using the Web Crypto API.
 */
export async function sha256Hex(message: string): Promise<string> {
  const digestBuffer = await globalThis.crypto.subtle.digest(
    "SHA-256",
    encoder.encode(message)
  );
  return bytesToHex(new Uint8Array(digestBuffer));
}

/**
 * Constant-time comparison of two non-empty hexadecimal strings.
 * Rejects empty strings, odd lengths, non-hex characters, and length mismatches.
 */
export function timingSafeEqualHex(a: string, b: string): boolean {
  const bytesA = hexToBytes(a);
  const bytesB = hexToBytes(b);
  if (!bytesA || !bytesB || bytesA.length !== bytesB.length) {
    return false;
  }
  let diff = 0;
  for (let i = 0; i < bytesA.length; i++) {
    diff |= bytesA[i] ^ bytesB[i];
  }
  return diff === 0;
}

/**
 * Verify a hexadecimal HMAC-SHA256 signature in constant time.
 */
export async function verifyHmacSha256Hex(
  secret: string,
  message: string,
  signatureHex: string | null
): Promise<boolean> {
  if (!secret || !signatureHex) {
    return false;
  }
  const expectedHex = await signHmacSha256Hex(secret, message);
  return timingSafeEqualHex(expectedHex, signatureHex);
}

/**
 * Constant-time comparison for UTF-8 strings (e.g., Bearer tokens).
 * Always returns false if either input is empty.
 */
export function timingSafeEqualStrings(a: string, b: string): boolean {
  if (a.length === 0 || b.length === 0) {
    return false;
  }
  const bytesA = encoder.encode(a);
  const bytesB = encoder.encode(b);
  const maxLen = Math.max(bytesA.length, bytesB.length);
  let diff = bytesA.length ^ bytesB.length;
  for (let i = 0; i < maxLen; i++) {
    diff |= (bytesA[i] ?? 0) ^ (bytesB[i] ?? 0);
  }
  return diff === 0;
}
