/**
 * App PIN (design doc: "phone-number OTP login" + Admin "reset PINs").
 *
 * - First sign-in on a phone uses an SMS OTP; the user then sets a 4-digit PIN.
 * - Afterwards the PIN unlocks the app, online or offline. It is checked ON THE DEVICE only:
 *   the device stores a salted PBKDF2 hash and the saved session. The server never stores the PIN,
 *   so PINs cannot be guessed against the API.
 * - The server keeps a per-user `pinVersion`. An Admin "reset PIN" increments it and signs the
 *   user out; when a device sees a newer version (on sync or sign-in) it discards the saved session
 *   and asks for OTP + a new PIN.
 * - After PIN_POLICY.maxAttempts wrong PINs the saved session is discarded and OTP is required.
 *   Unsent work in the outbox is never deleted.
 */
export const PIN_POLICY = {
  length: 4,
  maxAttempts: 5,
  hash: { name: "PBKDF2", hash: "SHA-256", iterations: 210_000, saltBytes: 16 },
} as const;

/** Returns a reason the PIN is not allowed, or null if it is fine. */
export function pinProblem(pin: string): "length" | "digits" | "repeated" | "sequence" | null {
  if (pin.length !== PIN_POLICY.length) return "length";
  if (!/^\d+$/.test(pin)) return "digits";
  if (/^(\d)\1+$/.test(pin)) return "repeated";
  const digits = [...pin].map(Number);
  const steps = digits.slice(1).map((d, i) => d - digits[i]!);
  if (steps.every((s) => s === 1) || steps.every((s) => s === -1)) return "sequence";
  return null;
}

/** Hash used on the device. WebCrypto, so it runs in the browser. */
export async function hashPin(pin: string, salt: Uint8Array<ArrayBuffer>): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(pin), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: PIN_POLICY.hash.hash, salt, iterations: PIN_POLICY.hash.iterations },
    key,
    256,
  );
  return new Uint8Array(bits);
}

export async function verifyPin(pin: string, salt: Uint8Array<ArrayBuffer>, expected: Uint8Array): Promise<boolean> {
  const actual = await hashPin(pin, salt);
  if (actual.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < actual.length; i++) diff |= actual[i]! ^ expected[i]!;
  return diff === 0;
}
