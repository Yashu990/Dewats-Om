import { parseQr, verifyQr } from "@dewats/contracts";
import data from "../../demo/placards.json";

/**
 * QR placards (design doc "QR placards and presence").
 * Every module instance has a signed placard: DWQR1.<siteCode>.<moduleInstanceId>.<signature>.
 * The phone checks a scan offline: against the module list cached for its own site, and the
 * signature against the public key, so a made-up or copied-from-another-site code is refused.
 *
 * Demo: placards come from src/demo/placards.json (scripts/gen-demo-placards.ts). Later the module
 * list and the public key arrive with sync (lane F2), and printing uses the placardsPdf route.
 */
export interface Placard { systemId: string; siteCode: string; label: string; code: string; moduleInstanceId: string; qr: string }

export const PLACARDS: Placard[] = data.placards;
export const placardsFor = (systemId: string) => PLACARDS.filter((p) => p.systemId === systemId);

let keyPromise: Promise<CryptoKey> | null = null;
function publicKey() {
  keyPromise ??= crypto.subtle.importKey("raw", Uint8Array.from(atob(data.publicKey), (c) => c.charCodeAt(0)), { name: "Ed25519" }, false, ["verify"]);
  return keyPromise;
}

export type ScanResult =
  | { ok: true; placard: Placard }
  | { ok: false; reason: "not_placard" | "other_site" | "bad_signature" | "unknown_module" | "wrong_module"; message: string; placard?: Placard };

/**
 * Check a scanned code for the operator's site. If `expectedLabel` is given (scanning to start a
 * task), a placard of another module is refused with the design doc's message.
 */
export async function checkScan(text: string, siteCode: string, expectedLabel?: string): Promise<ScanResult> {
  const p = parseQr(text);
  if (!p) return { ok: false, reason: "not_placard", message: "This is not a DEWATS placard." };
  if (p.siteCode !== siteCode) return { ok: false, reason: "other_site", message: `This placard is from another site (${p.siteCode}).` };
  if (!(await verifyQr(await publicKey(), p))) return { ok: false, reason: "bad_signature", message: "This placard is not genuine. Ask your supervisor." };
  const placard = PLACARDS.find((x) => x.siteCode === siteCode && x.moduleInstanceId === p.moduleInstanceId);
  if (!placard) return { ok: false, reason: "unknown_module", message: "This placard is not on your site's module list. Sync the app and try again." };
  if (expectedLabel && placard.label !== expectedLabel) {
    const isThis = placard.code === "SITE" ? "the gate placard" : placard.label;
    return { ok: false, reason: "wrong_module", message: `This is ${isThis} — this task is for ${expectedLabel}.`, placard };
  }
  return { ok: true, placard };
}
