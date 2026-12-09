import { CONFIG_DEFAULTS, type Rule, type TaskDefinition } from "@dewats/contracts";
import { SEED_TASKS } from "@dewats/contracts/seed";
import { useState } from "react";
import { Link } from "react-router";
import { Chip } from "../../ui";
import {
  CATALOGUE_TASKS, DATA_ENTITIES, MODULE_LIST, PERFORMER_LABEL, STAGE_LABEL, capturedLabel, frequencyLabel, tasksForModule,
} from "../../catalogue/catalogue";
import { REFERENCE_PICTURES, referenceUrl, type PictureKind } from "../../reference/library";
import "./catalogue.css";

/** Design doc "Seed task list" as a table, with a module filter. `linkTo` turns task names into links. */
export function TaskTable({ linkTo, compact }: { linkTo?: (code: string) => string; compact?: boolean }) {
  const [mod, setMod] = useState<string | null>(null);
  const codes = MODULE_LIST.map((m) => m.code).filter((c) => tasksForModule(c).length);
  const rows = mod ? tasksForModule(mod) : CATALOGUE_TASKS;
  return (
    <div className="cat">
      <div className="cat__filters" role="group" aria-label="Filter by module">
        <Chip active={!mod} onClick={() => setMod(null)}>All {CATALOGUE_TASKS.length}</Chip>
        {codes.map((c) => <Chip key={c} active={mod === c} onClick={() => setMod(c)}>{c}</Chip>)}
      </div>
      <div className="cat__table-wrap">
        <table className="cat__table">
          <thead>
            <tr><th>Module</th><th>Task</th><th>Default frequency</th><th>Reading or check captured</th>{!compact && <th>Who</th>}<th>Raised early when</th></tr>
          </thead>
          <tbody>
            {rows.map((t) => (
              <tr key={t.code}>
                <td className="cat__mod">{t.moduleCodes.join(", ")}</td>
                <td className="cat__task">{linkTo ? <Link to={linkTo(t.code)}>{t.name.en}</Link> : t.name.en}</td>
                <td>{frequencyLabel(t.frequency)}</td>
                <td>{capturedLabel(t)}</td>
                {!compact && <td>{PERFORMER_LABEL[t.performer]}</td>}
                <td className="cat__muted">{t.raisedEarlyWhen?.en ?? "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="cat__note">
        Safety rules (protective gear, 30-minute aeration before any entry, no entry into tanks, power isolation for pumps and UV)
        are attached to tasks as must-confirm checklists, not separate tasks.
      </p>
    </div>
  );
}

/** Design doc "Module taxonomy": 18 types with treatment stage, sub-assets and how many seed tasks each brings. */
export function ModuleTaxonomy({ linkTo }: { linkTo?: (code: string) => string }) {
  return (
    <div className="cat__table-wrap">
      <table className="cat__table">
        <thead><tr><th>Code</th><th>Module type</th><th>Treatment stage</th><th>Sub-assets to model</th><th>Tasks</th></tr></thead>
        <tbody>
          {MODULE_LIST.map((m) => (
            <tr key={m.code}>
              <td className="cat__mod">{m.code}</td>
              <td className="cat__task">{linkTo ? <Link to={linkTo(m.code)}>{m.name.en}</Link> : m.name.en}</td>
              <td>{STAGE_LABEL[m.stage]}</td>
              <td className="cat__muted">{m.subAssets.map((a) => a.en).join(", ") || "—"}</td>
              <td>{tasksForModule(m.code).length}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Design doc "Core data entities". */
export function DataEntities() {
  return (
    <div className="cat__entities">
      {DATA_ENTITIES.map((e) => (
        <div key={e.name} className="cat__entity">
          <strong>{e.name}</strong>
          <p>{e.holds}</p>
          <span><b>Links to</b> {e.links}</span>
        </div>
      ))}
    </div>
  );
}

const KIND_LABEL: Record<PictureKind, string> = { howto: "How-to", healthy: "Healthy state", guide: "Module guide", safety: "Safety" };

/** Design doc "Seed reference pictures": all of them, with what each shows and where the app uses it. */
export function ReferenceGallery({ linkTo }: { linkTo?: (key: string) => string }) {
  return (
    <div className="cat__gallery">
      {REFERENCE_PICTURES.map((p) => {
        const body = (
          <>
            <div className="cat__pic"><img src={referenceUrl(p.key)} alt={p.title} loading="lazy" /></div>
            <span className="cat__kind">{KIND_LABEL[p.kind]}</span>
            <strong>{p.title}</strong>
            <span className="cat__muted">{p.usedIn.join(" · ")}</span>
          </>
        );
        return linkTo
          ? <Link key={p.key} to={linkTo(p.key)} className="cat__pic-card">{body}</Link>
          : <div key={p.key} className="cat__pic-card">{body}</div>;
      })}
    </div>
  );
}

// ── Task detail: steps, safety gate, evidence and rules ──────────

const PARAM_TEXT: Record<string, string> = {
  sludgeTriggerCm: `${CONFIG_DEFAULTS.sludgeTriggerCm} cm`,
  residualSludgeBandLowCm: `${CONFIG_DEFAULTS.residualSludgeBandLowCm} cm`,
  residualSludgeBandHighCm: `${CONFIG_DEFAULTS.residualSludgeBandHighCm} cm`,
  swivelTargetCm: "the target set at onboarding (50 or 60 cm)",
};
const RECIPIENT: Record<string, string> = {
  supervisor: "supervisor", cdd_engineer: "CDD Engineer", service_provider: "service provider", cdd_admin: "CDD Admin",
  block_ulb: "Block / ULB", district_admin: "District", state_admin: "State", operator: "operator",
};
const taskName = (code: string) => SEED_TASKS.find((t) => t.code === code)?.name.en ?? code;

function operand(o: { value: unknown } | { param: string }) {
  return "param" in o ? PARAM_TEXT[o.param] ?? o.param : String(o.value);
}

export function ruleText(task: TaskDefinition, r: Rule): { when: string; then: string[] } {
  const label = (code: string) => task.readings.find((x) => x.code === code)?.label.en ?? code;
  const w = r.when;
  const sym = { gt: ">", gte: "≥", lt: "<", lte: "≤", eq: "is", ne: "is not" } as const;
  const when =
    w.op === "in" ? `${label(w.reading)} is ${w.values.join(" or ")}`
    : w.op === "outside_band" ? `${label(w.reading)} outside ${operand(w.low)} – ${operand(w.high)}`
    : w.op === "diff_gte" ? `${label(w.minuend)} minus ${label(w.subtrahend)} ≥ ${operand(w.operand)}`
    : `${label(w.reading)} ${sym[w.op]} ${operand(w.operand)}`;
  const then = r.then.map((a) => {
    switch (a.type) {
      case "raise_task": {
        const due = a.dueInDays ? ` due in ${a.dueInDays} days` : " due today";
        if (!a.taskCodeByModule) return `Raise "${taskName(a.taskCode)}"${due}`;
        // The task raised depends on the module, e.g. SET → desludge settler; ABR, AF, ISAF → desludge.
        const byTask = new Map<string, string[]>();
        for (const mod of task.moduleCodes) {
          const code = a.taskCodeByModule[mod] ?? a.taskCode; // modules not listed use the rule's default task
          byTask.set(code, [...(byTask.get(code) ?? []), mod]);
        }
        return `Raise ${[...byTask].map(([code, mods]) => `"${taskName(code)}" (${mods.join(", ")})`).join(" or ")}${due}`;
      }
      case "alert": return `Alert ${a.notify.map((n) => RECIPIENT[n] ?? n).join(" + ")}`;
      case "prompt": return `Tell the operator: "${a.message.en}"${a.requirePhotoAfter ? " (photo after required)" : ""}`;
      case "follow_up": return `Repeat "${taskName(a.taskCode)}" daily for ${a.days} days; if still unusual, alert ${a.thenNotify.map((n) => RECIPIENT[n] ?? n).join(" + ")}`;
    }
  });
  return { when, then };
}
