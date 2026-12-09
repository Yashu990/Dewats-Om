import { describe, expect, it } from "vitest";
import {
  CONFIG_DEFAULTS, ConfigValues, PERMISSIONS, grantFor, handOverJsonSchema, parseQr, signQr, verifyQr,
} from "../src/index.js";

const SITE = "KA-BLR-0001";
const MOD = "3f1c2a4e-8b7d-4c1a-9e2f-0a1b2c3d4e5f";

describe("QR placards", () => {
  it("signs, parses and verifies", async () => {
    const keys = (await crypto.subtle.generateKey("Ed25519", true, ["sign", "verify"])) as CryptoKeyPair;
    const text = await signQr(keys.privateKey, SITE, MOD);
    const parsed = parseQr(text);
    expect(parsed).toMatchObject({ siteCode: SITE, moduleInstanceId: MOD });
    expect(await verifyQr(keys.publicKey, parsed!)).toBe(true);
  });

  it("rejects a code moved to another module or signed by another key", async () => {
    const keys = (await crypto.subtle.generateKey("Ed25519", true, ["sign", "verify"])) as CryptoKeyPair;
    const other = (await crypto.subtle.generateKey("Ed25519", true, ["sign", "verify"])) as CryptoKeyPair;
    const parsed = parseQr(await signQr(keys.privateKey, SITE, MOD))!;
    expect(await verifyQr(keys.publicKey, { ...parsed, moduleInstanceId: "00000000-0000-4000-8000-000000000000" })).toBe(false);
    expect(await verifyQr(other.publicKey, parsed)).toBe(false);
  });

  it("refuses text that is not a placard", () => {
    expect(parseQr("https://example.com")).toBeNull();
    expect(parseQr(`DWQR1.${SITE}.not-a-uuid.sig`)).toBeNull();
  });
});

describe("permissions", () => {
  it("matches the design doc matrix", () => {
    expect(grantFor("tasks.perform", { role: "operator" })).toBe("full");
    expect(grantFor("tasks.perform", { role: "supervisor" })).toBeNull();
    expect(grantFor("system.register", { role: "cdd_engineer" })).toBe("draft");
    expect(grantFor("catalogue.edit", { role: "cdd_engineer" })).toBe("propose");
    expect(grantFor("audit.view", { role: "supervisor" })).toBe("own");
    expect(grantFor("overrides", { role: "block_ulb" })).toBeNull();
    expect(Object.keys(PERMISSIONS)).toHaveLength(14);
  });

  it("makes CDD roles view-only after the support period, except users and hand-over", () => {
    const past = { systemPastSupport: true };
    expect(grantFor("system.params", { role: "cdd_engineer", ...past })).toBeNull();
    expect(grantFor("system.params", { role: "cdd_admin", ...past })).toBeNull();
    expect(grantFor("users.manage", { role: "cdd_admin", ...past })).toBe("full");
    expect(grantFor("handover.record", { role: "cdd_admin", ...past })).toBe("full");
    expect(grantFor("overrides", { role: "supervisor", ...past })).toBe("full");
  });
});

describe("config and hand-over", () => {
  it("defaults are valid and match the design doc", () => {
    expect(ConfigValues.parse(CONFIG_DEFAULTS)).toBeTruthy();
    expect(CONFIG_DEFAULTS.sludgeTriggerCm).toBe(50);
    expect(CONFIG_DEFAULTS.schedulingHorizonDays).toBe(14);
    expect(CONFIG_DEFAULTS.escalationNonWorkingWeekdays).toEqual([0]);
  });

  it("exports the hand-over JSON schema", () => {
    const schema = handOverJsonSchema() as { required: string[] };
    expect(schema.required).toContain("asBuiltModules");
  });
});

import { PIN_POLICY, hashPin, pinProblem, verifyPin } from "../src/index.js";

describe("app PIN", () => {
  it("refuses weak PINs", () => {
    expect(pinProblem("123")).toBe("length");
    expect(pinProblem("12a4")).toBe("digits");
    expect(pinProblem("0000")).toBe("repeated");
    expect(pinProblem("1234")).toBe("sequence");
    expect(pinProblem("9876")).toBe("sequence");
    expect(pinProblem("2580")).toBeNull();
  });

  it("verifies the right PIN and rejects a wrong one", async () => {
    const salt = crypto.getRandomValues(new Uint8Array(PIN_POLICY.hash.saltBytes));
    const stored = await hashPin("2580", salt);
    expect(await verifyPin("2580", salt, stored)).toBe(true);
    expect(await verifyPin("2581", salt, stored)).toBe(false);
  });
});
