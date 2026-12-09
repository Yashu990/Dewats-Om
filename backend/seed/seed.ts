import { CONFIG_DEFAULTS, type EmergencyPlaybook, type ModuleType, type TaskDefinition } from "@dewats/contracts";
import { eq, inArray, sql } from "drizzle-orm";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import * as s from "../src/db/schema.js";
import { SEED_TASKS } from "./data/catalogue.js";
import { DEMO_SYSTEMS, DEMO_USERS, SAMPLE_LGD } from "./data/demo.js";
import { MODULE_TYPES } from "./data/module-types.js";
import { PLAYBOOKS } from "./data/playbooks.js";

export type AnyDb = PgDatabase<PgQueryResultHKT, typeof s>;

export const SEED_CATALOGUE_VERSION = 1;

/** Cross-reference checks the zod schemas cannot do. Returns a list of problems (empty = valid). */
export function validateCatalogue(moduleTypes: ModuleType[], tasks: TaskDefinition[], playbooks: EmergencyPlaybook[]): string[] {
  const problems: string[] = [];
  const codes = new Set(moduleTypes.map((m) => m.code));
  const taskCodes = new Set<string>();
  for (const task of tasks) {
    if (taskCodes.has(task.code)) problems.push(`duplicate task ${task.code}`);
    taskCodes.add(task.code);
  }
  for (const task of tasks) {
    for (const m of task.moduleCodes) if (!codes.has(m)) problems.push(`${task.code}: unknown module ${m}`);
    const readingCodes = new Set(task.readings.map((r) => r.code));
    for (const rule of task.rules) {
      const used = "reading" in rule.when ? [rule.when.reading] : [rule.when.minuend, rule.when.subtrahend];
      for (const r of used) if (!readingCodes.has(r)) problems.push(`${rule.code}: unknown reading ${r}`);
      for (const action of rule.then) {
        if (action.type === "raise_task" || action.type === "follow_up") {
          const targets = [action.taskCode, ...Object.values(action.type === "raise_task" ? action.taskCodeByModule ?? {} : {})];
          for (const c of targets) if (!taskCodes.has(c)) problems.push(`${rule.code}: unknown task ${c}`);
        }
      }
    }
  }
  for (const pb of playbooks) {
    for (const pt of pb.tasks) {
      if (!taskCodes.has(pt.taskCode)) problems.push(`playbook ${pb.symptom}: unknown task ${pt.taskCode}`);
      for (const m of pt.moduleCodes ?? []) if (!codes.has(m)) problems.push(`playbook ${pb.symptom}: unknown module ${m}`);
    }
  }
  return problems;
}

/** Loads the catalogue, playbooks and config defaults. Safe to re-run; never overwrites admin-edited config. */
export async function seedCatalogue(db: AnyDb) {
  const problems = validateCatalogue(MODULE_TYPES, SEED_TASKS, PLAYBOOKS);
  if (problems.length) throw new Error(`Seed catalogue is invalid:\n${problems.join("\n")}`);

  await db.transaction(async (tx) => {
    await tx.insert(s.catalogueVersion).values({ version: SEED_CATALOGUE_VERSION, note: "Seed catalogue from design doc v3" }).onConflictDoNothing();

    for (const m of MODULE_TYPES) {
      const row = { name: m.name, stage: m.stage, subAssets: m.subAssets, guideMediaKey: m.guideMediaKey ?? null, healthyMediaKey: m.healthyMediaKey ?? null, anaerobic: m.anaerobic, source: "seed" as const };
      await tx.insert(s.moduleType).values({ code: m.code, ...row }).onConflictDoUpdate({ target: s.moduleType.code, set: row });
    }

    for (const task of SEED_TASKS) {
      const row = { definition: task, catalogueVersion: SEED_CATALOGUE_VERSION, source: "seed" as const };
      await tx.insert(s.taskDefinition).values({ code: task.code, ...row }).onConflictDoUpdate({ target: s.taskDefinition.code, set: row });
      await tx.insert(s.taskDefinitionModule).values(task.moduleCodes.map((moduleCode) => ({ taskCode: task.code, moduleCode }))).onConflictDoNothing();
    }

    for (const pb of PLAYBOOKS) {
      await tx.insert(s.emergencyPlaybook).values({ symptom: pb.symptom, definition: pb }).onConflictDoUpdate({ target: s.emergencyPlaybook.symptom, set: { definition: pb } });
    }

    await tx.insert(s.configDefault).values(Object.entries(CONFIG_DEFAULTS).map(([key, value]) => ({ key, value: value === null ? sql`'null'::jsonb` : value }))).onConflictDoNothing();
  });
}

/** Development data: sample locations, one user per role, two demo systems. Never run in production. */
export async function seedDemo(db: AnyDb) {
  await db.transaction(async (tx) => {
    const jurisdictionIds = new Map<string, string>();
    for (const j of SAMPLE_LGD) {
      const parentId = j.parent ? jurisdictionIds.get(j.parent)! : null;
      await tx.insert(s.jurisdiction).values({ level: j.level, lgdCode: j.lgdCode, name: j.name, parentId, source: "seed" }).onConflictDoNothing();
      const [row] = await tx.select({ id: s.jurisdiction.id }).from(s.jurisdiction)
        .where(sql`${s.jurisdiction.level} = ${j.level} and ${s.jurisdiction.lgdCode} = ${j.lgdCode}`);
      jurisdictionIds.set(j.key, row!.id);
    }

    for (const u of DEMO_USERS) {
      await tx.insert(s.appUser).values({ name: u.name, phone: u.phone, role: u.role, jurisdictionId: jurisdictionIds.get(u.at)!, source: "seed" }).onConflictDoNothing();
    }
    const users = await tx.select().from(s.appUser).where(inArray(s.appUser.phone, DEMO_USERS.map((u) => u.phone)));
    const assigned = users.filter((u) => u.role === "operator" || u.role === "supervisor");

    for (const d of DEMO_SYSTEMS) {
      const [created] = await tx.insert(s.system).values({
        siteCode: d.siteCode, name: d.name, type: d.type, systemSource: d.systemSource, path: d.path, status: "registered",
        designCapacityKld: d.designCapacityKld, loadCaptureMethod: d.loadCaptureMethod, jurisdictionId: jurisdictionIds.get(d.at)!, source: "seed",
      }).onConflictDoNothing().returning({ id: s.system.id });
      if (!created) continue; // already seeded

      const counts = new Map<string, number>();
      const modules = await tx.insert(s.moduleInstance).values(d.train.map(([code, chambers], i) => {
        const n = (counts.get(code) ?? 0) + 1;
        counts.set(code, n);
        return { systemId: created.id, moduleCode: code, label: `${code}-${n}`, sequence: i + 1, chambers, source: "seed" as const };
      })).returning({ id: s.moduleInstance.id, sequence: s.moduleInstance.sequence, moduleCode: s.moduleInstance.moduleCode });

      // Conveyance chain: each treatment module feeds the next; VNT and SITE sit outside the flow.
      const flow = modules.filter((m) => m.moduleCode !== "VNT" && m.moduleCode !== "SITE").sort((a, b) => a.sequence - b.sequence);
      const links = flow.slice(1).map((m, i) => ({ upstreamId: flow[i]!.id, downstreamId: m.id }));
      if (links.length) await tx.insert(s.moduleLink).values(links);

      await tx.insert(s.userSystem).values(assigned.map((u) => ({ userId: u.id, systemId: created.id })));
    }

    await tx.insert(s.siteCodeSequence).values({ prefix: "KA-DEMO", last: DEMO_SYSTEMS.length })
      .onConflictDoUpdate({ target: s.siteCodeSequence.prefix, set: { last: sql`greatest(${s.siteCodeSequence.last}, ${DEMO_SYSTEMS.length})` } });
  });
}

export async function countRows(db: AnyDb) {
  const [tasks] = await db.select({ n: sql<number>`count(*)::int` }).from(s.taskDefinition);
  const [seedTasks] = await db.select({ n: sql<number>`count(*)::int` }).from(s.taskDefinition)
    .where(sql`not (${s.taskDefinition.definition} -> 'tags') ? 'system'`);
  const [modules] = await db.select({ n: sql<number>`count(*)::int` }).from(s.moduleType);
  const [systems] = await db.select({ n: sql<number>`count(*)::int` }).from(s.system).where(eq(s.system.source, "seed"));
  return { tasks: tasks!.n, seedTasks: seedTasks!.n, moduleTypes: modules!.n, demoSystems: systems!.n };
}
