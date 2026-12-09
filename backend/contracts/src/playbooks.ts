import type { EmergencyPlaybook, ModuleType, TaskDefinition } from "./catalogue.js";
import type { Symptom } from "./enums.js";

/**
 * Emergency bundle for a problem flag (design doc "Emergency playbooks"): which task goes on which
 * module, all due today. Pure, so the phone can show the bundle straight away (also offline) and the
 * server raises the same occurrences when the flag syncs.
 */

/** A module instance in the system's train, inlet → outlet (SITE-1 is not part of the train). */
export interface TrainModule { label: string; code: string }
export interface BundleTask { taskCode: string; label: string }

export function expandPlaybook(opts: {
  playbook: EmergencyPlaybook;
  /** Ordered train, inlet first. */
  train: TrainModule[];
  /** The module the operator flagged (may be the site, e.g. "SITE-1"). */
  flaggedLabel: string;
  tasks: Pick<TaskDefinition, "code" | "moduleCodes">[];
  moduleTypes: Pick<ModuleType, "code" | "anaerobic">[];
  siteLabel?: string;
}): BundleTask[] {
  const { playbook, train, flaggedLabel, tasks, moduleTypes } = opts;
  const site: TrainModule = { label: opts.siteLabel ?? "SITE-1", code: "SITE" };
  const all = [...train, site];
  const i = train.findIndex((m) => m.label === flaggedLabel);
  const flagged = all.find((m) => m.label === flaggedLabel);
  const anaerobic = new Set(moduleTypes.filter((t) => t.anaerobic).map((t) => t.code));

  const out: BundleTask[] = [];
  const seen = new Set<string>();
  for (const step of playbook.tasks) {
    const task = tasks.find((t) => t.code === step.taskCode);
    if (!task) continue;
    let targets: TrainModule[];
    switch (step.target) {
      case "flagged": targets = flagged ? [flagged] : []; break;
      case "flagged_and_downstream": targets = i >= 0 ? train.slice(i, i + 2) : flagged ? [flagged] : []; break;
      case "upstream": targets = i > 0 ? train.slice(0, i) : []; break;
      case "all_anaerobic": targets = train.filter((m) => anaerobic.has(m.code)); break;
      case "all_of_code": targets = all.filter((m) => step.moduleCodes?.includes(m.code)); break;
      case "all": targets = all; break;
    }
    if (step.moduleCodes && step.target !== "all_of_code") targets = targets.filter((m) => step.moduleCodes!.includes(m.code));
    // A task only goes on modules it is written for.
    for (const m of targets.filter((m) => task.moduleCodes.includes(m.code))) {
      const key = `${step.taskCode}|${m.label}`;
      if (!seen.has(key)) { seen.add(key); out.push({ taskCode: step.taskCode, label: m.label }); }
    }
  }
  return out;
}

export const SYMPTOM_LABEL: Record<Symptom, string> = {
  overflow: "Overflow from a module",
  no_inflow: "No or very little inflow",
  bad_odour: "Bad odour",
  storm_damage: "Storm or external damage",
  other: "Something else",
};
