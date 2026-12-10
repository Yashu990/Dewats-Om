import { CONFIG_DEFAULTS, HandOverRecordV1, TreatmentStage, type ConfigValues, type Role, type TaskDefinition } from "@dewats/contracts";
import { useState, type FormEvent, type ReactNode } from "react";
import { Link } from "react-router";
import { Badge, Button, Card, Chip, EmptyState } from "../../ui";
import {
  AdminError, EDITABLE_SETTINGS, PARAM_FIELDS, SHIPPED_DEFAULTS, addModuleType, addPicture, addTask, extendSupport, handoverFor,
  paramsFor, recordHandover, replacePicture, saveSettings, showSetting, shrinkPicture, tuneParams, useAdmin, type NewTask, type ParamOverrides,
} from "../../demo/admin";
import { SYSTEMS, TRAINS, WHATSAPP_TEMPLATES, systemsFor, type DemoSystem } from "../../demo/data";
import { OVERRIDE_ACTION, useDemo } from "../../demo/store";
import { ROLE_LABEL, showPhone, useAudit, usePeople } from "../../demo/people";
import { CATALOGUE_TASKS, MODULE_LIST, PERFORMER_LABEL, STAGE_LABEL, capturedLabel, frequencyLabel } from "../../catalogue/catalogue";
import type { PictureKind } from "../../reference/library";
import { useSession } from "../auth/session";
import { PageHead, Section, when } from "./components";
import { FilterBar, Search, useParam } from "./filters";

const errText = (e: unknown) => (e instanceof AdminError ? e.message : String(e));
const num = (v: string) => (v.trim() === "" ? null : Number(v));

function readFile(file: File): Promise<string> {
  return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.onerror = () => rej(r.error); r.readAsDataURL(file); });
}

function FormShell({ id, title, intro, error, children, submit, ready, onCancel }: {
  id: string; title: string; intro?: string; error: string | null; children: ReactNode; submit: (e: FormEvent) => void; ready: boolean; onCancel: () => void; }) {
  return (
    <Card>
      <form className="uform" onSubmit={submit} aria-labelledby={id}>
        <h2 id={id} className="uform__title">{title}</h2>
        {intro && <p className="small muted uform__wide" style={{ margin: 0 }}>{intro}</p>}
        {children}
        {error && <p className="field__error uform__wide" role="alert">{error}</p>}
        <div className="row uform__wide">
          <Button type="submit" disabled={!ready}>Save</Button>
          <Button type="button" variant="ghost" onClick={onCancel}>Cancel</Button>
        </div>
      </form>
    </Card>
  );
}

const Reason = ({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) => (
  <label className="field uform__wide"><span className="field__label">Reason (written to the audit trail)</span>
    <input className="input" placeholder={placeholder} value={value} onChange={(e) => onChange(e.target.value)} required /></label>
);

// ── System page: parameters ──────────────────────────────────────
export function ParamsCard({ system, canTune, pastSupport, onMsg }: { system: DemoSystem; canTune: boolean; pastSupport: boolean; onMsg: (m: string) => void }) {
  useAdmin();
  const { user } = useSession();
  const p = paramsFor(system.id);
  const [open, setOpen] = useState(false);
  const [f, setF] = useState<Record<string, string>>({});
  const [geo, setGeo] = useState(p.geofenceEnabled);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const start = () => {
    setF(Object.fromEntries(PARAM_FIELDS.map((x) => [x.key, p[x.key] == null ? "" : String(p[x.key])])));
    setGeo(p.geofenceEnabled); setReason(""); setError(null); setOpen(true);
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    try {
      const changes: ParamOverrides = { geofenceEnabled: geo };
      for (const x of PARAM_FIELDS) (changes as Record<string, unknown>)[x.key] = num(f[x.key] ?? "");
      const n = tuneParams(system.id, changes, user!.name, reason.trim());
      setOpen(false);
      onMsg(`${n} parameter${n === 1 ? "" : "s"} changed for ${system.siteCode}. Alerts and tasks on this system use the new values from now.`);
    } catch (err) { setError(errText(err)); }
  };
  if (open) return (
    <FormShell id="tune-h" title={`Tune parameters · ${system.siteCode}`} intro="These values apply to this system only. Global defaults are in Settings." error={error} submit={submit} ready={!!reason.trim()} onCancel={() => setOpen(false)}>
      {PARAM_FIELDS.map((x) => (
        <label key={x.key} className="field"><span className="field__label">{x.label} ({x.unit})</span>
          <input className="input" type="number" step="any" min="0" inputMode="decimal" value={f[x.key] ?? ""} placeholder={x.optional ? "Not set" : undefined}
            onChange={(e) => { setF((v) => ({ ...v, [x.key]: e.target.value })); setError(null); }} required={!x.optional} /></label>
      ))}
      <label className="check uform__wide"><input type="checkbox" checked={geo} onChange={(e) => setGeo(e.target.checked)} />Geofence on (flags completions made away from the site; never blocks)</label>
      <Reason value={reason} onChange={setReason} placeholder="e.g. as per as-built drawings" />
    </FormShell>
  );
  const unit = (k: keyof typeof p, u: string) => (p[k] == null ? "Not set" : `${p[k]} ${u}`);
  return (
    <Card>
      <dl className="kv">
        <dt>Sludge trigger depth</dt><dd>{unit("sludgeTriggerCm", "cm")}</dd>
        <dt>Residual sludge target</dt><dd>{unit("residualSludgeTargetCm", "cm")} (band {CONFIG_DEFAULTS.residualSludgeBandLowCm}–{CONFIG_DEFAULTS.residualSludgeBandHighCm} cm)</dd>
        <dt>Swivel-pipe target</dt><dd>{unit("swivelTargetCm", "cm")}</dd>
        <dt>PGF refill level</dt><dd>{unit("pgfRefillLevelCm", "cm")}</dd>
        <dt>Filter pressure limit</dt><dd>{unit("filterPressureDiffLimitKgCm2", "kg/cm²")}</dd>
        <dt>Under / overloaded</dt><dd>&lt; {CONFIG_DEFAULTS.underloadedPct}% {CONFIG_DEFAULTS.underloadedDays} d / &gt; {CONFIG_DEFAULTS.overloadedPct}% {CONFIG_DEFAULTS.overloadedDays} d</dd>
        <dt>Geofence</dt><dd>{p.geofenceEnabled ? `On · ${p.geofenceRadiusM} m` : "Off"}</dd>
      </dl>
      {canTune && <div style={{ marginTop: "var(--space-3)" }}><Button size="sm" variant="secondary" icon="settings" onClick={start}>Tune parameters</Button></div>}
      {!canTune && pastSupport && <p className="caption" style={{ marginTop: "var(--space-3)" }}>View only: CDD support has ended.</p>}
    </Card>
  );
}

// ── System page: hand-over and support period ────────────────────
export function HandoverCard({ system, canRecord, onMsg }: { system: DemoSystem; canRecord: boolean; onMsg: (m: string) => void }) {
  useAdmin();
  const { user } = useSession();
  const h = handoverFor(system.id);
  const [mode, setMode] = useState<"idle" | "record" | "extend">("idle");
  const [f, setF] = useState({ date: "", by: "CDD India", to: "", file: null as File | null });
  const [months, setMonths] = useState("6");
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const today = new Date().toISOString().slice(0, 10);
  const ended = new Date(system.supportEndsOn) < new Date();
  const close = () => { setMode("idle"); setError(null); setReason(""); };

  const submitRecord = async (e: FormEvent) => {
    e.preventDefault();
    try {
      const certificate = f.file ? { name: f.file.name, dataUrl: await readFile(f.file) } : null;
      recordHandover(system.id, { date: f.date, handedOverBy: f.by, receivedBy: f.to, certificate }, user!.name);
      close(); onMsg(`Hand-over recorded for ${system.siteCode}.`);
    } catch (err) { setError(errText(err)); }
  };
  const submitExtend = (e: FormEvent) => {
    e.preventDefault();
    try { const until = extendSupport(system.id, Number(months), user!.name, reason); close(); onMsg(`CDD support for ${system.siteCode} now runs until ${until}.`); }
    catch (err) { setError(errText(err)); }
  };

  if (mode === "record") return (
    <FormShell id="ho-h" title={`Record hand-over · ${system.siteCode}`} intro="The record follows the fixed hand-over format (v1) shared with the Construction Monitoring app." error={error} submit={(e) => void submitRecord(e)} ready={!!(f.date && f.by.trim() && f.to.trim())} onCancel={close}>
      <label className="field"><span className="field__label">Hand-over date</span>
        <input className="input" type="date" max={today} value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} required /></label>
      <label className="field"><span className="field__label">Handed over by</span>
        <input className="input" value={f.by} onChange={(e) => setF({ ...f, by: e.target.value })} required /></label>
      <label className="field"><span className="field__label">Received by (GP / ULB)</span>
        <input className="input" placeholder="e.g. GP One, Panchayat Development Officer" value={f.to} onChange={(e) => setF({ ...f, to: e.target.value })} required /></label>
      <label className="field"><span className="field__label">Commissioning certificate (optional)</span>
        <input className="input" type="file" accept="application/pdf,image/*" onChange={(e) => setF({ ...f, file: e.target.files?.[0] ?? null })} />
        <span className="field__hint">PDF or photo, up to 1 MB in this demo.</span></label>
    </FormShell>
  );
  if (mode === "extend") return (
    <FormShell id="ext-h" title={`Extend CDD support · ${system.siteCode}`} intro={`Support now ends on ${system.supportEndsOn}${ended ? " (already ended: the extension runs from today)" : ""}.`} error={error} submit={submitExtend} ready={!!reason.trim()} onCancel={close}>
      <label className="field"><span className="field__label">Extend by</span>
        <select className="input" value={months} onChange={(e) => setMonths(e.target.value)}>
          {[3, 6, 12, 24].map((m) => <option key={m} value={m}>{m} months</option>)}
        </select></label>
      <Reason value={reason} onChange={setReason} placeholder="e.g. new agreement with the GP" />
    </FormShell>
  );
  return (
    <Card>
      <dl className="kv">
        <dt>Hand-over</dt><dd>{h ? `${h.date} · ${h.handedOverBy} → ${h.receivedBy}` : "Not recorded yet"}</dd>
        {h?.certificate && <><dt>Certificate</dt><dd><a href={h.certificate.dataUrl} download={h.certificate.name}>{h.certificate.name}</a></dd></>}
        <dt>CDD support ends</dt><dd>{system.supportEndsOn} {ended ? <Badge tone="warning">Ended</Badge> : null}</dd>
      </dl>
      {canRecord && (
        <div className="row wrap" style={{ marginTop: "var(--space-3)" }}>
          <Button size="sm" variant="secondary" onClick={() => setMode("record")}>{h ? "Update hand-over" : "Record hand-over"}</Button>
          <Button size="sm" variant="ghost" onClick={() => setMode("extend")}>Extend support</Button>
        </div>
      )}
    </Card>
  );
}

// ── Catalogue: add task, module type; Engineer proposes ──────────
type Freq = "daily" | "weekly" | "every_n_days" | "monthly" | "every_n_months" | "on_condition";
const FREQ_LABEL: Record<Freq, string> = { daily: "Daily", weekly: "Weekly", every_n_days: "Every N days", monthly: "Monthly", every_n_months: "Every N months", on_condition: "Only when raised (on condition)" };
const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export function AddTaskForm({ onDone }: { onDone: (msg: string) => void }) {
  useAdmin();
  const { user } = useSession();
  const [f, setF] = useState({ name: "", modules: [] as string[], type: "operational" as TaskDefinition["type"], freq: "weekly" as Freq, n: "7", weekday: "1",
    performer: "operator" as TaskDefinition["performer"], photo: "single" as TaskDefinition["evidence"]["photo"], steps: "", hasReading: false,
    rLabel: "", rUnit: "", rMin: "", rMax: "", early: "" });
  const [error, setError] = useState<string | null>(null);
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => { setF((x) => ({ ...x, [k]: v })); setError(null); };
  const frequency = (): TaskDefinition["frequency"] => {
    const n = Math.max(1, Math.round(Number(f.n) || 1));
    switch (f.freq) {
      case "daily": return { kind: "daily" };
      case "weekly": return { kind: "weekly", weekday: Number(f.weekday) };
      case "every_n_days": return { kind: "every_n_days", n };
      case "monthly": return { kind: "monthly", dueDay: 1 };
      case "every_n_months": return { kind: "every_n_months", n };
      case "on_condition": return { kind: "on_condition" };
    }
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    try {
      const t: NewTask = {
        name: f.name, moduleCodes: f.modules, type: f.type, frequency: frequency(), performer: f.performer, photo: f.photo,
        steps: f.steps.split("\n"), raisedEarlyWhen: f.early,
        reading: f.hasReading ? { label: f.rLabel, unit: f.rUnit, min: num(f.rMin), max: num(f.rMax) } : null,
      };
      if (t.reading && !t.reading.label.trim()) throw new AdminError("Name the reading, or untick it.");
      const def = addTask(t, user!.name);
      onDone(`“${def.name.en}” added to the catalogue (${frequencyLabel(def.frequency)}). It is scheduled on every system with ${def.moduleCodes.join(", ")}.`);
    } catch (err) { setError(errText(err)); }
  };
  return (
    <FormShell id="addtask-h" title="Add a task" intro="Operators see the name and steps exactly as written: short, plain words." error={error} submit={submit}
      ready={!!(f.name.trim() && f.modules.length)} onCancel={() => onDone("")}>
      <label className="field uform__wide"><span className="field__label">Task name</span>
        <input className="input" placeholder="e.g. Check inlet chamber for blockages" value={f.name} onChange={(e) => set("name", e.target.value)} autoFocus required /></label>
      <fieldset className="field uform__wide"><legend className="field__label">Module types</legend>
        <div className="row wrap">{MODULE_LIST.map((m) => (
          <label key={m.code} className="check" title={m.name.en}><input type="checkbox" checked={f.modules.includes(m.code)}
            onChange={(e) => set("modules", e.target.checked ? [...f.modules, m.code] : f.modules.filter((c) => c !== m.code))} />{m.code}</label>
        ))}</div>
      </fieldset>
      <label className="field"><span className="field__label">How often</span>
        <select className="input" value={f.freq} onChange={(e) => set("freq", e.target.value as Freq)}>
          {(Object.keys(FREQ_LABEL) as Freq[]).map((k) => <option key={k} value={k}>{FREQ_LABEL[k]}</option>)}
        </select></label>
      {f.freq === "weekly" && <label className="field"><span className="field__label">Day</span>
        <select className="input" value={f.weekday} onChange={(e) => set("weekday", e.target.value)}>{WEEKDAYS.map((d, i) => <option key={d} value={i}>{d}</option>)}</select></label>}
      {(f.freq === "every_n_days" || f.freq === "every_n_months") && <label className="field"><span className="field__label">N ({f.freq === "every_n_days" ? "days" : "months"})</span>
        <input className="input" type="number" min="1" value={f.n} onChange={(e) => set("n", e.target.value)} required /></label>}
      <label className="field"><span className="field__label">Done by</span>
        <select className="input" value={f.performer} onChange={(e) => set("performer", e.target.value as TaskDefinition["performer"])}>
          {(Object.keys(PERFORMER_LABEL) as TaskDefinition["performer"][]).map((k) => <option key={k} value={k}>{PERFORMER_LABEL[k]}</option>)}
        </select></label>
      <label className="field"><span className="field__label">Type</span>
        <select className="input" value={f.type} onChange={(e) => set("type", e.target.value as TaskDefinition["type"])}>
          <option value="operational">Operational</option><option value="maintenance">Maintenance</option>
        </select></label>
      <label className="field"><span className="field__label">Photo proof</span>
        <select className="input" value={f.photo} onChange={(e) => set("photo", e.target.value as TaskDefinition["evidence"]["photo"])}>
          <option value="single">One photo</option><option value="before_after">Before and after photos</option><option value="service_report">Photo of the service report</option>
        </select></label>
      <label className="field uform__wide"><span className="field__label">Steps (one per line)</span>
        <textarea className="input" rows={4} placeholder={"Open the cover\nLook for blockages\nClose the cover"} value={f.steps} onChange={(e) => set("steps", e.target.value)} /></label>
      <label className="check uform__wide"><input type="checkbox" checked={f.hasReading} onChange={(e) => set("hasReading", e.target.checked)} />The operator enters a number (a reading)</label>
      {f.hasReading && <>
        <label className="field"><span className="field__label">Reading name</span><input className="input" placeholder="e.g. Water depth" value={f.rLabel} onChange={(e) => set("rLabel", e.target.value)} /></label>
        <label className="field"><span className="field__label">Unit</span><input className="input" placeholder="cm" value={f.rUnit} onChange={(e) => set("rUnit", e.target.value)} /></label>
        <label className="field"><span className="field__label">Lowest plausible</span><input className="input" type="number" step="any" value={f.rMin} onChange={(e) => set("rMin", e.target.value)} /></label>
        <label className="field"><span className="field__label">Highest plausible</span><input className="input" type="number" step="any" value={f.rMax} onChange={(e) => set("rMax", e.target.value)} />
          <span className="field__hint">Values outside are refused as typos.</span></label>
      </>}
      <label className="field uform__wide"><span className="field__label">Raised early when (optional)</span>
        <input className="input" placeholder="e.g. after heavy rain" value={f.early} onChange={(e) => set("early", e.target.value)} /></label>
    </FormShell>
  );
}

export function AddModuleTypeForm({ onDone }: { onDone: (msg: string) => void }) {
  const { user } = useSession();
  const [f, setF] = useState({ code: "", name: "", stage: "secondary" as TreatmentStage, subAssets: "", anaerobic: false });
  const [error, setError] = useState<string | null>(null);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    try { const m = addModuleType({ ...f, subAssets: f.subAssets.split(",") }, user!.name); onDone(`${m.code} · ${m.name.en} added. Choose it when building a system's module train, and add its tasks.`); }
    catch (err) { setError(errText(err)); }
  };
  return (
    <FormShell id="addmod-h" title="Add a module type" error={error} submit={submit} ready={!!(f.code.trim() && f.name.trim())} onCancel={() => onDone("")}>
      <label className="field"><span className="field__label">Code</span>
        <input className="input" placeholder="e.g. MBBR" maxLength={8} value={f.code} onChange={(e) => { setF({ ...f, code: e.target.value.toUpperCase() }); setError(null); }} autoFocus required />
        <span className="field__hint">Printed on placards: ABR-1, MBBR-1…</span></label>
      <label className="field"><span className="field__label">Name</span>
        <input className="input" placeholder="e.g. Moving bed biofilm reactor" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} required /></label>
      <label className="field"><span className="field__label">Treatment stage</span>
        <select className="input" value={f.stage} onChange={(e) => setF({ ...f, stage: e.target.value as TreatmentStage })}>
          {TreatmentStage.options.map((s) => <option key={s} value={s}>{STAGE_LABEL[s]}</option>)}
        </select></label>
      <label className="field"><span className="field__label">Sub-assets (comma separated)</span>
        <input className="input" placeholder="e.g. blower, diffuser" value={f.subAssets} onChange={(e) => setF({ ...f, subAssets: e.target.value })} /></label>
      <label className="check uform__wide"><input type="checkbox" checked={f.anaerobic} onChange={(e) => setF({ ...f, anaerobic: e.target.checked })} />Anaerobic (sludge is measured; hit by the overflow playbook)</label>
    </FormShell>
  );
}

export function ProposeChangeForm({ onDone }: { onDone: () => void }) {
  const demo = useDemo();
  const { user } = useSession();
  const [task, setTask] = useState(CATALOGUE_TASKS[0]?.name.en ?? "");
  const [change, setChange] = useState("");
  return (
    <FormShell id="prop-h" title="Propose a change" intro="The CDD Admin approves or rejects it. Nothing changes for operators until then." error={null}
      submit={(e) => { e.preventDefault(); demo.proposeChange(task, change.trim(), user!.name); onDone(); }} ready={!!change.trim()} onCancel={onDone}>
      <label className="field uform__wide"><span className="field__label">Task</span>
        <select className="input" value={task} onChange={(e) => setTask(e.target.value)}>
          <option value="New task">A new task</option>
          {CATALOGUE_TASKS.map((t) => <option key={t.code} value={t.name.en}>{t.moduleCodes.join(", ")} · {t.name.en}</option>)}
        </select></label>
      <label className="field uform__wide"><span className="field__label">What should change, and why</span>
        <textarea className="input" rows={3} placeholder="e.g. Frequency: every 30 days → every 14 days in monsoon, because…" value={change} onChange={(e) => setChange(e.target.value)} required /></label>
    </FormShell>
  );
}

// ── Reference pictures (Admin) ───────────────────────────────────
export function AddPictureForm({ onDone }: { onDone: (msg: string) => void }) {
  const { user } = useSession();
  const [f, setF] = useState({ title: "", shows: "", kind: "howto" as PictureKind, modules: [] as string[], file: null as File | null });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!f.file) return;
    setBusy(true);
    try { const dataUrl = await shrinkPicture(f.file); const p = addPicture({ title: f.title, shows: f.shows, kind: f.kind, modules: f.modules, dataUrl }, user!.name); onDone(`“${p.title}” added to the reference pictures.`); }
    catch (err) { setError(errText(err)); }
    finally { setBusy(false); }
  };
  return (
    <FormShell id="addpic-h" title="Add a reference picture" intro={`Resized on this device to ${CONFIG_DEFAULTS.referencePictureMaxKb} KB or less, so it opens quickly on operators' phones.`}
      error={error} submit={(e) => void submit(e)} ready={!!(f.title.trim() && f.file) && !busy} onCancel={() => onDone("")}>
      <label className="field"><span className="field__label">Picture</span>
        <input className="input" type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => { setF({ ...f, file: e.target.files?.[0] ?? null }); setError(null); }} required /></label>
      <label className="field"><span className="field__label">Title</span>
        <input className="input" placeholder="e.g. Healthy PGF outlet" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} required /></label>
      <label className="field"><span className="field__label">Kind</span>
        <select className="input" value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value as PictureKind })}>
          <option value="howto">How to do it</option><option value="healthy">What healthy looks like</option><option value="guide">How the module works</option><option value="safety">Safety</option>
        </select></label>
      <label className="field"><span className="field__label">What it shows</span>
        <input className="input" value={f.shows} onChange={(e) => setF({ ...f, shows: e.target.value })} /></label>
      <fieldset className="field uform__wide"><legend className="field__label">Module types (none = general)</legend>
        <div className="row wrap">{MODULE_LIST.map((m) => (
          <label key={m.code} className="check"><input type="checkbox" checked={f.modules.includes(m.code)}
            onChange={(e) => setF({ ...f, modules: e.target.checked ? [...f.modules, m.code] : f.modules.filter((c) => c !== m.code) })} />{m.code}</label>
        ))}</div>
      </fieldset>
    </FormShell>
  );
}

export function ReplacePicture({ pictureKey, title }: { pictureKey: string; title: string }) {
  const { user } = useSession();
  const [open, setOpen] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [reason, setReason] = useState("");
  const [msg, setMsg] = useState("");
  const [error, setError] = useState<string | null>(null);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!file) return;
    try { replacePicture(pictureKey, await shrinkPicture(file), user!.name, reason); setOpen(false); setMsg(`Picture replaced. Operators see the new one for “${title}”.`); }
    catch (err) { setError(errText(err)); }
  };
  return open ? (
    <FormShell id="rep-h" title="Replace this picture" error={error} submit={(e) => void submit(e)} ready={!!file && !!reason.trim()} onCancel={() => setOpen(false)}>
      <label className="field"><span className="field__label">New picture</span>
        <input className="input" type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => { setFile(e.target.files?.[0] ?? null); setError(null); }} required /></label>
      <Reason value={reason} onChange={setReason} placeholder="e.g. clearer photo from site visit" />
    </FormShell>
  ) : (
    <div className="stack-sm">
      {msg && <div className="banner banner--ok" role="status">{msg}</div>}
      <div><Button variant="secondary" size="sm" icon="picture" onClick={() => { setOpen(true); setMsg(""); }}>Replace picture</Button></div>
    </div>
  );
}

// ── Settings (Admin) ─────────────────────────────────────────────
export function SettingsPage() {
  useAdmin();
  const { user } = useSession();
  const initial = () => Object.fromEntries(EDITABLE_SETTINGS.map((s) => [s.key, String(CONFIG_DEFAULTS[s.key])]));
  const [f, setF] = useState<Record<string, string>>(initial);
  const [reason, setReason] = useState("");
  const [msg, setMsg] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [tested, setTested] = useState<string | null>(null);
  const dirty = EDITABLE_SETTINGS.some((s) => f[s.key] !== String(CONFIG_DEFAULTS[s.key]));
  const submit = (e: FormEvent) => {
    e.preventDefault();
    try {
      const changes: Partial<ConfigValues> = {};
      for (const s of EDITABLE_SETTINGS) {
        const raw = f[s.key] ?? "";
        (changes as Record<string, unknown>)[s.key] = s.kind === "bool" ? raw === "true" : s.kind === "time" ? raw : Number(raw);
      }
      const n = saveSettings(changes, user!.name, reason.trim());
      setReason(""); setError(null); setF(initial());
      setMsg(`${n} setting${n === 1 ? "" : "s"} saved. Systems without their own value use the new defaults.`);
    } catch (err) { setError(errText(err)); setMsg(""); }
  };
  return (
    <div className="stack">
      <PageHead title="Settings" intro="Global defaults (each system can have its own values), WhatsApp templates and languages. Every change is written to the audit trail." />
      {msg && <div className="banner banner--ok" role="status">{msg}</div>}
      <div className="cols">
        <Section title="Global defaults">
          <Card>
            <form className="sform" onSubmit={submit} aria-label="Global defaults">
              {EDITABLE_SETTINGS.map((s) => {
                const changed = String(CONFIG_DEFAULTS[s.key]) !== String(SHIPPED_DEFAULTS[s.key]);
                return (
                  <label key={s.key} className="sform__row">
                    <span className="sform__label">{s.label}{s.unit && <span className="caption"> · {s.unit}</span>}
                      {changed && <span className="caption sform__was">Default {showSetting(SHIPPED_DEFAULTS[s.key])}</span>}</span>
                    {s.kind === "bool"
                      ? <select className="input input--sm" value={f[s.key]} onChange={(e) => setF({ ...f, [s.key]: e.target.value })}><option value="true">On</option><option value="false">Off</option></select>
                      : <input className="input input--sm" type={s.kind === "time" ? "time" : "number"} step={s.kind === "num" ? "any" : s.kind === "time" ? "60" : "1"} min={s.kind === "time" ? undefined : "1"}
                          value={f[s.key]} onChange={(e) => { setF({ ...f, [s.key]: e.target.value }); setError(null); }} required />}
                  </label>
                );
              })}
              <p className="caption">Fixed in v1: placard override lasts the rest of the day; escalations skip Sundays; time zone Asia/Kolkata.</p>
              {dirty && <Reason value={reason} onChange={setReason} placeholder="e.g. agreed in the quarterly review" />}
              {error && <p className="field__error" role="alert">{error}</p>}
              <div className="row">
                <Button type="submit" disabled={!dirty || !reason.trim()}>Save changes</Button>
                {dirty && <Button type="button" variant="ghost" onClick={() => { setF(initial()); setError(null); }}>Undo</Button>}
              </div>
            </form>
          </Card>
        </Section>
        <div className="stack">
          <Section title="WhatsApp templates">
            {tested && <div className="banner banner--ok" role="status">{tested}</div>}
            <div className="table-wrap"><table className="table">
              <thead><tr><th>Purpose</th><th>Lang</th><th>Meta template</th><th><span className="sr-only">Actions</span></th></tr></thead>
              <tbody>{WHATSAPP_TEMPLATES.map((t) => (
                <tr key={t.purpose + t.language}><td className="small">{t.purpose}</td><td className="small">{t.language}</td><td className="small"><code>{t.name}</code></td>
                  <td>{t.active ? <Button size="sm" variant="ghost" onClick={() => setTested(`Demo: a test of ${t.name} would go to your number ${showPhone(user!.phone)}. Real sending starts when the WhatsApp Business account is connected.`)}>Send test</Button>
                    : <Badge tone="warning">Awaiting Meta approval</Badge>}</td></tr>
              ))}</tbody>
            </table></div>
          </Section>
          <Section title="Voice-notes">
            <Card><dl className="kv">
              <dt>Transcription</dt><dd>{CONFIG_DEFAULTS.voiceTranscriptionEnabled ? "On" : "Off"} · Kannada and English, with English translation</dd>
              <dt>Speech-to-text service</dt><dd>Bhashini (Government of India). Needs the Bhashini account keys on the server.</dd>
              <dt>Longest note</dt><dd>{CONFIG_DEFAULTS.voiceNoteMaxSeconds / 60} minutes</dd>
            </dl></Card>
          </Section>
          <Section title="Languages">
            <Card><div className="row wrap"><Badge tone="success">English</Badge><Badge tone="warning">ಕನ್ನಡ · strings pending</Badge></div></Card>
          </Section>
        </div>
      </div>
    </div>
  );
}

// ── Overrides (Admin, supervisor, district, state) ───────────────
const OVERRIDE_KINDS = Object.values(OVERRIDE_ACTION) as string[];

export function OverridesPage() {
  const { user } = useSession();
  const role = user!.role;
  const audit = useAudit();
  const sites = new Set(systemsFor(role).map((s) => s.siteCode));
  const [kindParam, setKind] = useParam("kind");
  const kind = kindParam || null;
  const [q, setQ] = useParam("q");
  const needle = q.trim().toLowerCase();
  const all = audit.filter((a) => OVERRIDE_KINDS.includes(a.action) && sites.has(a.entity.split(" · ")[0]!)
    && (!needle || `${a.entity} ${a.reason ?? ""} ${a.actor}`.toLowerCase().includes(needle)));
  const rows = kind ? all.filter((a) => a.action === kind) : all;
  return (
    <div className="stack">
      <PageHead title="Overrides" intro="Every time someone stepped outside the normal flow: placard overrides, dismissed alerts, tasks closed, rescheduled or reassigned. Each one carries a reason." />
      <FilterBar count={`${rows.length} shown`}>
        <Search label="Search" placeholder="Site code, task, person or reason" value={q} onChange={setQ} />
      </FilterBar>
      <div className="row wrap" role="group" aria-label="Filter by kind">
        <Chip active={!kind} onClick={() => setKind("")}>All {all.length}</Chip>
        {OVERRIDE_KINDS.map((k) => <Chip key={k} active={kind === k} onClick={() => setKind(k)}>{k} {all.filter((a) => a.action === k).length}</Chip>)}
      </div>
      {rows.length === 0 ? <EmptyState icon="check" title="No overrides" /> : (
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>When</th><th>Who</th><th>Override</th><th>Site and task</th><th>Reason</th></tr></thead>
            <tbody>{rows.map((a, n) => {
              const site = a.entity.split(" · ")[0];
              const sys = SYSTEMS.find((s) => s.siteCode === site);
              return (
                <tr key={n}><td className="small">{when(a.at)}</td><td className="small">{a.actor}</td><td className="strong small">{a.action}</td>
                  <td className="small">{sys ? <Link to={`/systems/${sys.id}`}>{site}</Link> : site}{a.entity.slice(site!.length)}</td>
                  <td className="small">{a.reason ?? "—"}</td></tr>
              );
            })}</tbody>
          </table>
        </div>
      )}
    </div>
  );
}

// ── Data export (Admin) ──────────────────────────────────────────
export function downloadFile(name: string, body: string, type: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([body], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
export function downloadCsv(name: string, rows: (string | number | null | undefined)[][]) {
  const cell = (v: string | number | null | undefined) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  downloadFile(name, "﻿" + rows.map((r) => r.map(cell).join(",")).join("\r\n"), "text/csv;charset=utf-8");
}

/** Hand-over records in the fixed v1 format, checked against the shared schema before export. */
function handoverRecords() {
  return SYSTEMS.flatMap((s) => {
    const h = handoverFor(s.id);
    const train = TRAINS[s.id];
    if (!h || !train?.length) return [];
    const rec = HandOverRecordV1.safeParse({
      schemaVersion: 1, siteCode: s.siteCode, handOverDate: h.date,
      asBuiltModules: train.map((m, i) => ({ moduleCode: m.code, label: m.label, sequence: i + 1 })),
      commissioningCertificateMediaId: null, handedOverBy: h.handedOverBy, receivedBy: h.receivedBy, source: "manual",
    });
    return rec.success ? [rec.data] : [];
  });
}

export function ExportPage() {
  useAdmin();
  const demo = useDemo();
  const people = usePeople();
  const audit = useAudit();
  const day = new Date().toISOString().slice(0, 10);
  const [done, setDone] = useState("");
  const name = (what: string) => `dewats-${what}-${day}.csv`;
  const sets: { what: string; label: string; detail: string; count: number; run: () => void }[] = [
    { what: "systems", label: "Systems", detail: "Site code, location, capacity, status, people, support period and hand-over.", count: SYSTEMS.length,
      run: () => downloadCsv(name("systems"), [["Site code", "Name", "Type", "Capacity KLD", "District", "Block / ULB", "Village / ward", "Status", "Mode", "Compliance 30 d", "Overdue", "Supervisor", "Operator", "CDD support ends", "Hand-over date", "Received by"],
        ...SYSTEMS.map((s) => { const h = handoverFor(s.id); return [s.siteCode, s.name, s.type, s.capacityKld, s.district, s.block, s.village, s.status, s.mode, Math.round(s.compliance30d * 100) + "%", s.overdue, s.supervisor, s.operator, s.supportEndsOn, h?.date, h?.receivedBy]; })]) },
    { what: "users", label: "Users", detail: "Name, phone, role, area, systems, WhatsApp consent and access.", count: people.length,
      run: () => downloadCsv(name("users"), [["Name", "Phone", "Role", "Area", "Systems", "WhatsApp consent", "Access"], ...people.map((p) => [p.name, showPhone(p.phone), ROLE_LABEL[p.role as Role], p.area, p.systems, p.whatsapp ? "Yes" : "No", p.active ? "Active" : "Removed"])]) },
    { what: "tasks", label: "Task catalogue", detail: "Every task with module types, frequency, who does it and what is captured.", count: CATALOGUE_TASKS.length,
      run: () => downloadCsv(name("tasks"), [["Code", "Module types", "Task", "Type", "Frequency", "Done by", "Captured", "Raised early when"], ...CATALOGUE_TASKS.map((t) => [t.code, t.moduleCodes.join(" "), t.name.en, t.type, frequencyLabel(t.frequency), PERFORMER_LABEL[t.performer], capturedLabel(t), t.raisedEarlyWhen?.en])]) },
    { what: "module-types", label: "Module types", detail: "Code, name, treatment stage and sub-assets.", count: MODULE_LIST.length,
      run: () => downloadCsv(name("module-types"), [["Code", "Name", "Stage", "Sub-assets", "Anaerobic"], ...MODULE_LIST.map((m) => [m.code, m.name.en, STAGE_LABEL[m.stage], m.subAssets.map((a) => a.en).join(", "), m.anaerobic ? "Yes" : "No"])]) },
    { what: "lab-reports", label: "Lab reports", detail: "Sample date, lab, sampling points and values. Files stay in the app.", count: demo.reports.length,
      // One row per sampling point, so the values can be charted in Excel.
      run: () => downloadCsv(name("lab-reports"), [["Site code", "Sample date", "Period", "Lab", "Sampling point", "pH", "BOD mg/l", "COD mg/l", "TSS mg/l", "Uploaded by", "Uploaded at"],
        ...demo.reports.flatMap((r) => r.points.map((pt) => { const v = r.values?.[pt]; return [SYSTEMS.find((s) => s.id === r.systemId)?.siteCode, r.sampleDate, r.period, r.lab, pt, v?.ph, v?.bod, v?.cod, v?.tss, r.uploadedBy, r.uploadedAt]; }))]) },
    { what: "overrides", label: "Overrides", detail: "Placard overrides, dismissed alerts, closed, rescheduled and reassigned tasks, with reasons.", count: audit.filter((a) => OVERRIDE_KINDS.includes(a.action)).length,
      run: () => downloadCsv(name("overrides"), [["When", "Who", "Override", "Record", "Reason"], ...audit.filter((a) => OVERRIDE_KINDS.includes(a.action)).map((a) => [a.at, a.actor, a.action, a.entity, a.reason])]) },
    { what: "audit", label: "Audit trail", detail: "Every change, with who, when and why.", count: audit.length,
      run: () => downloadCsv(name("audit"), [["When", "Who", "Action", "Record", "Reason"], ...audit.map((a) => [a.at, a.actor, a.action, a.entity, a.reason])]) },
  ];
  const handovers = handoverRecords();
  return (
    <div className="stack">
      <PageHead title="Data export" intro="Download the records as CSV files that open in Excel. Exports contain phone numbers: share them only with people who need them." />
      {done && <div className="banner banner--ok" role="status">{done}</div>}
      <div className="xgrid">
        {sets.map((s) => (
          <Card key={s.what} className="xcard">
            <div className="stack-sm">
              <strong>{s.label}</strong>
              <span className="small muted">{s.detail}</span>
              <span className="caption">{s.count} row{s.count === 1 ? "" : "s"}</span>
            </div>
            <Button size="sm" variant="secondary" icon="file" onClick={() => { s.run(); setDone(`${s.label} downloaded as ${name(s.what)}.`); }} disabled={!s.count}>Download CSV</Button>
          </Card>
        ))}
        <Card className="xcard">
          <div className="stack-sm">
            <strong>Hand-over records (JSON)</strong>
            <span className="small muted">In the fixed v1 format shared with the Construction Monitoring app.</span>
            <span className="caption">{handovers.length} record{handovers.length === 1 ? "" : "s"}</span>
          </div>
          <Button size="sm" variant="secondary" icon="file" disabled={!handovers.length}
            onClick={() => { downloadFile(`dewats-handovers-${day}.json`, JSON.stringify(handovers, null, 2), "application/json"); setDone(`Hand-over records downloaded as dewats-handovers-${day}.json.`); }}>Download JSON</Button>
        </Card>
      </div>
    </div>
  );
}
