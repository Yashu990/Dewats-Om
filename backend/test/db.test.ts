import { and, eq, sql } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import * as s from "../src/db/schema.js";
import { createTestDb } from "../src/db/test-db.js";
import { SEED_TASKS } from "../seed/data/catalogue.js";
import { MODULE_TYPES } from "../seed/data/module-types.js";
import { PLAYBOOKS } from "../seed/data/playbooks.js";
import { type AnyDb, countRows, seedCatalogue, seedDemo, validateCatalogue } from "../seed/seed.js";

let db: AnyDb;

beforeAll(async () => {
  ({ db } = (await createTestDb()) as unknown as { db: AnyDb });
  await seedCatalogue(db);
  await seedDemo(db);
});

describe("seed catalogue", () => {
  it("has 18 module types and the 33 seed tasks from the design doc", async () => {
    expect(MODULE_TYPES).toHaveLength(18);
    expect(await countRows(db)).toMatchObject({ moduleTypes: 18, seedTasks: 33, tasks: 37, demoSystems: 2 });
  });

  it("cross-references are consistent", () => {
    expect(validateCatalogue(MODULE_TYPES, SEED_TASKS, PLAYBOOKS)).toEqual([]);
  });

  it("validation catches a rule that raises a missing task", () => {
    const broken = structuredClone(SEED_TASKS);
    broken.find((t) => t.code === "GT_INSPECT_SCUM")!.rules[0]!.then = [{ type: "raise_task", taskCode: "NOPE", dueInDays: 0 }];
    expect(validateCatalogue(MODULE_TYPES, broken, PLAYBOOKS)).toContain("GT_INSPECT_SCUM.EXCESS: unknown task NOPE");
  });

  it("is safe to run twice", async () => {
    await seedCatalogue(db);
    await seedDemo(db);
    expect(await countRows(db)).toMatchObject({ tasks: 37, demoSystems: 2 });
  });

  it("never overwrites config an admin has changed", async () => {
    await db.update(s.configDefault).set({ value: 60 }).where(eq(s.configDefault.key, "sludgeTriggerCm"));
    await seedCatalogue(db);
    const [row] = await db.select().from(s.configDefault).where(eq(s.configDefault.key, "sludgeTriggerCm"));
    expect(row!.value).toBe(60);
  });
});

describe("demo systems", () => {
  it("builds the greywater train in order with labels and links", async () => {
    const [sys] = await db.select().from(s.system).where(eq(s.system.siteCode, "KA-DEMO-0002"));
    const modules = await db.select().from(s.moduleInstance).where(eq(s.moduleInstance.systemId, sys!.id)).orderBy(s.moduleInstance.sequence);
    expect(modules.map((m) => m.label)).toEqual(["GT-1", "SCR-1", "ABR-1", "AF-1", "PGF-1", "CT-1", "SITE-1"]);
    const links = await db.select().from(s.moduleLink).where(eq(s.moduleLink.upstreamId, modules[0]!.id));
    expect(links[0]!.downstreamId).toBe(modules[1]!.id);
  });
});

describe("database rules", () => {
  it("audit log is append-only", async () => {
    await db.insert(s.auditLog).values({ entity: "system", entityId: "x", action: "test" });
    await expect(db.update(s.auditLog).set({ action: "changed" })).rejects.toThrow();
    await expect(db.delete(s.auditLog)).rejects.toThrow();
    await expect(db.execute(sql`truncate app.audit_log`)).rejects.toThrow();
  });

  it("allows one scheduled occurrence per module, task and day, but any number of triggered ones", async () => {
    const [mod] = await db.select().from(s.moduleInstance).where(eq(s.moduleInstance.label, "GT-1"));
    const row = { systemId: mod!.systemId, moduleInstanceId: mod!.id, taskCode: "GT_REMOVE_GREASE", dueDate: "2027-01-04", dueAt: new Date("2027-01-04T12:30:00Z") };
    await db.insert(s.taskOccurrence).values({ ...row, origin: "schedule" });
    await expect(db.insert(s.taskOccurrence).values({ ...row, origin: "schedule" })).rejects.toThrow();
    await db.insert(s.taskOccurrence).values({ ...row, origin: "trigger" });
    await db.insert(s.taskOccurrence).values({ ...row, origin: "trigger" });
    const rows = await db.select().from(s.taskOccurrence).where(and(eq(s.taskOccurrence.moduleInstanceId, mod!.id), eq(s.taskOccurrence.dueDate, "2027-01-04")));
    expect(rows).toHaveLength(3);
  });

  it("site codes are unique", async () => {
    const [j] = await db.select().from(s.jurisdiction).limit(1);
    await expect(db.insert(s.system).values({
      siteCode: "KA-DEMO-0001", name: "dup", type: "dewats", systemSource: "community", path: "new",
      designCapacityKld: 5, loadCaptureMethod: "operator_estimate", jurisdictionId: j!.id,
    })).rejects.toThrow();
  });
});
