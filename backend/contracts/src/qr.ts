/**
 * QR placard payload: DWQR1.<siteCode>.<moduleInstanceId>.<signature>
 * The signature is Ed25519 over "DWQR1.<siteCode>.<moduleInstanceId>", base64url.
 * The server signs with its private key; devices verify offline with the public key from config.
 * Uses WebCrypto so the same code runs in Node and in the browser.
 */
export const QR_PREFIX = "DWQR1";

export interface QrPayload {
  siteCode: string;
  moduleInstanceId: string;
  signature: string;
}

const SITE_CODE = /^[A-Z0-9-]+$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function qrSignedPart(siteCode: string, moduleInstanceId: string): string {
  return `${QR_PREFIX}.${siteCode}.${moduleInstanceId}`;
}

export function parseQr(text: string): QrPayload | null {
  const parts = text.trim().split(".");
  if (parts.length !== 4 || parts[0] !== QR_PREFIX) return null;
  const [, siteCode, moduleInstanceId, signature] = parts as [string, string, string, string];
  if (!SITE_CODE.test(siteCode) || !UUID.test(moduleInstanceId) || !/^[A-Za-z0-9_-]+$/.test(signature)) return null;
  return { siteCode, moduleInstanceId, signature };
}

const toB64Url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const fromB64Url = (s: string) =>
  Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));

export async function signQr(privateKey: CryptoKey, siteCode: string, moduleInstanceId: string): Promise<string> {
  const data = new TextEncoder().encode(qrSignedPart(siteCode, moduleInstanceId));
  const sig = new Uint8Array(await crypto.subtle.sign("Ed25519", privateKey, data));
  return `${qrSignedPart(siteCode, moduleInstanceId)}.${toB64Url(sig)}`;
}

export async function verifyQr(publicKey: CryptoKey, payload: QrPayload): Promise<boolean> {
  const data = new TextEncoder().encode(qrSignedPart(payload.siteCode, payload.moduleInstanceId));
  try {
    return await crypto.subtle.verify("Ed25519", publicKey, fromB64Url(payload.signature), data);
  } catch {
    return false;
  }
}
