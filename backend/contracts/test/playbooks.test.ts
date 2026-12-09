import { describe, expect, it } from "vitest";
import { expandPlaybook, EmergencyPlaybook } from "../src/index.js";
import { MODULE_TYPES, PLAYBOOKS, SEED_TASKS } from "../src/seed/index.js";

// KA-DEMO-0001's train, inlet → outlet.
const TRAIN = ["INL-1", "REG-1", "SCR-1", "BT-1", "SET-1", "ABR-1", "AF-1", "PGF-1", "CT-1", "PSF-1", "ACF-1", "UV-1", "TWS-1"]
  .map((label) => ({ label, code: label.split("-")[0]! }));
const bundle = (symptom: string, flaggedLabel: string) =>
  expandPlaybook({ playbook: PLAYBOOKS.find((p) => p.symptom === symptom)!, train: TRAIN, flaggedLabel, tasks: SEED_TASKS, moduleTypes: MODULE_TYPES })
    .map((t) => `${t.taskCode}@${t.label}`);

describe("emergency playbooks", () => {
  it("every seeded playbook is valid and names real tasks", () => {
    for (const p of PLAYBOOKS) {
      expect(EmergencyPlaybook.safeParse(p).success).toBe(true);
      for (const t of p.tasks) expect(SEED_TASKS.some((s) => s.code === t.taskCode)).toBe(true);
    }
    expect(PLAYBOOKS.map((p) => p.symptom).sort()).toEqual(["bad_odour", "no_inflow", "other", "overflow", "storm_damage"]);
  });

  it("overflow: free-flow on the flagged module and the next one, sludge on all anaerobic modules", () => {
    expect(bundle("overflow", "SET-1")).toEqual([
      "EMG_FREE_FLOW@SET-1", "EMG_FREE_FLOW@ABR-1",
      "SLUDGE_MEASURE@SET-1", "SLUDGE_MEASURE@ABR-1", "SLUDGE_MEASURE@AF-1",
    ]);
  });

  it("no inflow: confirm source, free-flow on every upstream module, screen and pumps", () => {
    expect(bundle("no_inflow", "SET-1")).toEqual([
      "EMG_CONFIRM_SOURCE@SITE-1",
      "EMG_FREE_FLOW@INL-1", "EMG_FREE_FLOW@REG-1", "EMG_FREE_FLOW@SCR-1", "EMG_FREE_FLOW@BT-1",
      "SCR_REMOVE_SOLIDS@SCR-1",
      "PUMP_NO_FLOW@BT-1", "PUMP_NO_FLOW@CT-1",
    ]);
  });

  it("flag on the first module has nothing upstream", () => {
    expect(bundle("no_inflow", "INL-1").filter((t) => t.startsWith("EMG_FREE_FLOW"))).toEqual([]);
  });

  it("bad odour skips modules the system does not have (no grease trap, no separate vent)", () => {
    expect(bundle("bad_odour", "ABR-1")).toEqual(["EMG_ASK_CHEMICALS@SITE-1", "SCR_REMOVE_SOLIDS@SCR-1"]);
  });

  it("storm: site checks and free-flow on every module the task applies to", () => {
    const b = bundle("storm_damage", "SITE-1");
    expect(b.slice(0, 4)).toEqual(["SITE_WEEDS@SITE-1", "SITE_COVERS@SITE-1", "SITE_PIPES@SITE-1", "SITE_STRUCTURES@SITE-1"]);
    expect(b.filter((t) => t.startsWith("EMG_FREE_FLOW"))).toHaveLength(TRAIN.length);
  });

  it("other: no tasks, the supervisor is told", () => {
    expect(bundle("other", "CT-1")).toEqual([]);
    expect(PLAYBOOKS.find((p) => p.symptom === "other")!.notify).toContain("supervisor");
  });
});
