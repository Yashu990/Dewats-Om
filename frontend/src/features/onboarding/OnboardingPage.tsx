import { CONFIG_DEFAULTS } from "@dewats/contracts";
import { useId, useState, type ReactNode } from "react";
import { Link, useSearchParams } from "react-router";
import { Badge, Banner, Button, Card, Chip, Field, Icon } from "../../ui";
import { SYSTEMS, USERS, type DemoSystem } from "../../demo/data";
import { labelTrain, nextSiteCode, nextSystemId, registrationFor, saveRegistration, supportEnd, type Registration, type TrainItem } from "../../demo/registry";
import { MODULES } from "../../reference/library";
import { frequencyLabel, tasksForModule } from "../../catalogue/catalogue";
import { PageHead } from "../staff/components";
import { useRole } from "../staff/pages";
import "./onboarding.css";

/**
 * Register a system (design doc "Stage 3 — Onboarding"): seven steps ending in an ordered train of
 * modules bound to their tasks, and one signed QR placard per module. CDD Admin registers and makes
 * the placards; a CDD Engineer saves a draft the admin completes. Step 7 (walk-through) is done on site
 * by the supervisor, from the system page.
 */

const STEPS = ["Register", "Capacity", "Build the train", "Parameters", "Tasks", "People and placards", "Walk-through"];
const CHAMBERED: Record<string, number> = { SET: 2, ABR: 6, AF: 3, ISAF: 3 };
const TYPICAL: Record<DemoSystem["type"], string[]> = {
  dewats: ["INL", "SCR", "SET", "ABR", "AF", "PGF", "CT"],
  greywater: ["GT", "SCR", "ABR", "AF", "PGF", "CT"],
};
const ANAEROBIC = new Set(["SET", "ABR", "AF", "ISAF"]);
const moduleOf = (code: string) => MODULES.find((m) => m.code === code)!;
const newItem = (code: string): Omit<TrainItem, "label"> => ({ code, chambers: CHAMBERED[code], subAssets: moduleOf(code).subAssets });

interface Draft {
  path: Registration["path"];
  name: string; type: DemoSystem["type"]; district: string; block: string; village: string; source: string;
  lat: string; lng: string; certificate: string | null;
  capacity: string;
  train: Omit<TrainItem, "label">[];
  sludgeTriggerCm: string; residualSludgeTargetCm: string; swivelTargetCm: string; pgfRefillLevelCm: string;
  filterPressureDiffLimitKgCm2: string; desludgingIntervalMonths: string;
  tasksOff: string[];
  operator: string; supervisor: string; serviceProvider: string;
  geofenceEnabled: boolean; geofenceRadiusM: string; supportMonths: string;
}

function draftFrom(existing?: DemoSystem): Draft {
  const reg = existing && registrationFor(existing.id);
  const p = reg?.params;
  return {
    path: reg?.path ?? "new",
    name: existing?.name ?? "", type: existing?.type ?? "dewats",
    district: existing?.district ?? "", block: existing?.block ?? "", village: existing?.village ?? "",
    source: reg?.source ?? "", lat: reg?.location ? String(reg.location.lat) : "", lng: reg?.location ? String(reg.location.lng) : "",
    certificate: reg?.certificate ?? null,
    capacity: existing ? String(existing.capacityKld) : "",
    train: reg?.train.map(({ label: _l, ...m }) => m) ?? [],
    sludgeTriggerCm: String(p?.sludgeTriggerCm ?? CONFIG_DEFAULTS.sludgeTriggerCm),
    residualSludgeTargetCm: String(p?.residualSludgeTargetCm ?? CONFIG_DEFAULTS.residualSludgeTargetCm),
    swivelTargetCm: p?.swivelTargetCm != null ? String(p.swivelTargetCm) : "",
    pgfRefillLevelCm: p?.pgfRefillLevelCm != null ? String(p.pgfRefillLevelCm) : "",
    filterPressureDiffLimitKgCm2: String(p?.filterPressureDiffLimitKgCm2 ?? CONFIG_DEFAULTS.filterPressureDiffLimitKgCm2),
    desludgingIntervalMonths: p?.desludgingIntervalMonths != null ? String(p.desludgingIntervalMonths) : "",
    tasksOff: reg?.tasksOff ?? [],
    operator: existing && existing.operator !== "—" ? existing.operator : "",
    supervisor: existing?.supervisor ?? "Demo Supervisor",
    serviceProvider: reg?.serviceProvider ?? "",
    geofenceEnabled: p?.geofenceEnabled ?? CONFIG_DEFAULTS.geofenceEnabled,
    geofenceRadiusM: String(p?.geofenceRadiusM ?? CONFIG_DEFAULTS.geofenceRadiusM),
    supportMonths: String(CONFIG_DEFAULTS.cddSupportPeriodMonths),
  };
}

const num = (s: string) => (s.trim() === "" ? null : Number(s));
const positive = (s: string) => { const n = num(s); return n !== null && Number.isFinite(n) && n > 0; };

export function OnboardingPage() {
  const role = useRole();
  const engineer = role === "cdd_engineer";
  const [params] = useSearchParams();
  const existing = SYSTEMS.find((s) => s.id === params.get("system"));
  const [d, setD] = useState<Draft>(() => draftFrom(existing));
  const [step, setStep] = useState(existing && !registrationFor(existing.id) ? 2 : 0);
  const [tried, setTried] = useState(false);
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState<Registration | null>(null);
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setD((x) => ({ ...x, [k]: v }));

  if (existing && existing.status === "monitoring_active" && !registrationFor(existing.id)) {
    return (
      <div className="stack">
        <PageHead title="Register a system" />
        <Banner>{existing.siteCode} is already registered and monitoring.</Banner>
        <div><Link to={`/systems/${existing.id}`} className="btn btn--secondary btn--md">Open {existing.siteCode}</Link></div>
      </div>
    );
  }

  const siteCode = existing?.siteCode ?? nextSiteCode();
  const train = labelTrain(d.train);
  const has = (code: string) => d.train.some((m) => m.code === code);
  const errors = stepErrors(step, d, has);
  const next = () => { setTried(true); if (!errors.length) { setTried(false); setStep(step + 1); window.scrollTo(0, 0); } };

  const finish = async () => {
    setTried(true);
    if (errors.length) return;
    setSaving(true);
    const system: DemoSystem = {
      id: existing?.id ?? nextSystemId(), siteCode, name: d.name.trim(), type: d.type, capacityKld: Number(d.capacity),
      mode: "normal", lastSyncAt: existing?.lastSyncAt ?? new Date().toISOString(), compliance30d: existing?.compliance30d ?? 0,
      openProblems: 0, overdue: 0, district: d.district.trim(), block: d.block.trim(), village: d.village.trim(),
      status: engineer ? "registered" : "walkthrough", supportEndsOn: supportEnd(Number(d.supportMonths)),
      supervisor: d.supervisor, operator: d.operator || "—", lastReportOn: existing?.lastReportOn ?? null,
    };
    const live = new Set(train.map((m) => m.label).concat("SITE-1"));
    const reg = await saveRegistration({
      system, path: d.path, source: d.source.trim(), certificate: d.certificate, serviceProvider: d.serviceProvider.trim(),
      location: positive(d.lat) || positive(d.lng) ? { lat: Number(d.lat), lng: Number(d.lng) } : null,
      train,
      params: {
        sludgeTriggerCm: Number(d.sludgeTriggerCm), residualSludgeTargetCm: Number(d.residualSludgeTargetCm),
        swivelTargetCm: num(d.swivelTargetCm), pgfRefillLevelCm: num(d.pgfRefillLevelCm),
        filterPressureDiffLimitKgCm2: Number(d.filterPressureDiffLimitKgCm2), desludgingIntervalMonths: num(d.desludgingIntervalMonths),
        geofenceEnabled: d.geofenceEnabled, geofenceRadiusM: Number(d.geofenceRadiusM),
      },
      tasksOff: d.tasksOff.filter((k) => live.has(k.split(":")[0]!)),
    }, !engineer);
    setSaving(false);
    setDone(reg);
  };

  if (done) return <Done reg={done} engineer={engineer} />;

  return (
    <div className="stack">
      <PageHead overline={siteCode} title={engineer ? "Draft a system" : existing ? `Finish ${existing.siteCode}` : "Register a system"}
        intro={engineer ? "Engineers create a draft; the CDD Admin completes the registration and makes the placards." : "Seven steps, ending in an ordered train of modules bound to their tasks, and a QR placard for each module."} />
      <ol className="wiz-steps">
        {STEPS.map((t, i) => (
          <li key={t} className={i === step ? "wiz-steps__on" : i < step ? "wiz-steps__done" : undefined}>
            <button type="button" disabled={i >= step || i === 6} onClick={() => setStep(i)}>
              <span className="wiz-steps__n">{i < step ? <Icon name="check" size={14} /> : i + 1}</span>{t}
            </button>
          </li>
        ))}
      </ol>

      <Card className="wiz-card">
        {step === 0 && <StepRegister d={d} set={set} siteCode={siteCode} />}
        {step === 1 && <StepCapacity d={d} set={set} />}
        {step === 2 && <StepTrain d={d} set={set} train={train} />}
        {step === 3 && <StepParams d={d} set={set} has={has} />}
        {step === 4 && <StepTasks d={d} set={set} train={train} />}
        {step === 5 && <StepPeople d={d} set={set} engineer={engineer} placardCount={train.length + 1} />}
        {tried && errors.length > 0 && <Banner tone="error">{errors.join(" ")}</Banner>}
        <div className="wiz-nav">
          {step > 0 ? <Button variant="ghost" icon="back" onClick={() => setStep(step - 1)}>Back</Button> : <span />}
          {step < 5
            ? <Button onClick={next}>Next: {STEPS[step + 1]}</Button>
            : <Button icon={engineer ? "check" : "qr"} disabled={saving} onClick={() => void finish()}>
                {saving ? "Saving…" : engineer ? "Save draft for CDD Admin" : "Register and make placards"}
              </Button>}
        </div>
      </Card>
    </div>
  );
}

function stepErrors(step: number, d: Draft, has: (c: string) => boolean): string[] {
  const e: string[] = [];
  if (step === 0) {
    if (!d.name.trim()) e.push("Enter the system name.");
    if (!d.district.trim() || !d.block.trim() || !d.village.trim()) e.push("Enter district, block / ULB and GP / ward.");
    if ((d.lat || d.lng) && !(Math.abs(Number(d.lat)) <= 90 && Math.abs(Number(d.lng)) <= 180 && d.lat && d.lng)) e.push("Location needs both latitude and longitude.");
  }
  if (step === 1 && !positive(d.capacity)) e.push("Enter the design flow in KLD.");
  if (step === 2) {
    if (!d.train.length) e.push("Add at least one module.");
    if (d.path === "commissioned" && !d.certificate) e.push("Commissioned systems need the commissioning certificate (PDF).");
    if (d.train.some((m) => m.chambers !== undefined && !(m.chambers >= 1))) e.push("Each chambered module needs at least 1 chamber.");
  }
  if (step === 3) {
    if (!positive(d.sludgeTriggerCm) || !positive(d.residualSludgeTargetCm)) e.push("Sludge trigger and residual target must be above 0.");
    if (has("PGF") && !positive(d.swivelTargetCm)) e.push("Set the swivel-pipe target from the drawings (planted gravel filter).");
    if ((has("PSF") || has("ACF")) && !positive(d.filterPressureDiffLimitKgCm2)) e.push("Set the filter pressure limit.");
  }
  if (step === 5) {
    if (!d.supervisor) e.push("Choose the supervisor.");
    if (!d.operator) e.push("Choose the operator.");
    if (!positive(d.supportMonths)) e.push("Enter the CDD support period.");
    if (d.geofenceEnabled && !positive(d.geofenceRadiusM)) e.push("Enter the geofence radius.");
  }
  return e;
}

type StepProps = { d: Draft; set: <K extends keyof Draft>(k: K, v: Draft[K]) => void };

function StepHead({ n, title, children }: { n: number; title: string; children?: ReactNode }) {
  return <div className="stack-sm"><span className="overline">Step {n} of 7</span><h2>{title}</h2>{children && <p className="muted">{children}</p>}</div>;
}

function Choice<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <div className="field">
      <span className="field__label">{label}</span>
      <div className="row wrap">{options.map(([v, t]) => <Chip key={v} active={value === v} onClick={() => onChange(v)}>{t}</Chip>)}</div>
    </div>
  );
}

function Select({ label, value, options, onChange, hint }: { label: string; value: string; options: string[]; onChange: (v: string) => void; hint?: string }) {
  const id = useId();
  return (
    <div className="field">
      <label className="field__label" htmlFor={id}>{label}</label>
      <select id={id} className="input" value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">Choose…</option>
        {options.map((o) => <option key={o} value={o}>{o}</option>)}
      </select>
      {hint && <span className="field__hint">{hint}</span>}
    </div>
  );
}

function StepRegister({ d, set, siteCode }: StepProps & { siteCode: string }) {
  const [locating, setLocating] = useState(false);
  const locate = () => {
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (p) => { set("lat", p.coords.latitude.toFixed(6)); set("lng", p.coords.longitude.toFixed(6)); setLocating(false); },
      () => setLocating(false), { enableHighAccuracy: true, timeout: 10000 });
  };
  return (
    <div className="stack">
      <StepHead n={1} title="Register">Path, location, system type and source. The site code is given automatically.</StepHead>
      <div className="wiz-code"><span className="caption">Site code</span><strong>{siteCode}</strong></div>
      <Choice label="Path" value={d.path} onChange={(v) => set("path", v)}
        options={[["new", "New (being built)"], ["existing", "Existing (running)"], ["commissioned", "Commissioned (certificate)"]]} />
      <Field label="System name" placeholder="e.g. Govt. Hostel DEWATS" value={d.name} onChange={(e) => set("name", e.target.value)} />
      <Choice label="System type" value={d.type} onChange={(v) => set("type", v)} options={[["dewats", "DEWATS"], ["greywater", "Greywater"]]} />
      <Field label="Source of wastewater" placeholder="e.g. hostel, housing colony, school, community toilet" value={d.source} onChange={(e) => set("source", e.target.value)} />
      <div className="wiz-grid">
        <Field label="District" value={d.district} onChange={(e) => set("district", e.target.value)} />
        <Field label="Block / ULB" value={d.block} onChange={(e) => set("block", e.target.value)} />
        <Field label="GP / ward" value={d.village} onChange={(e) => set("village", e.target.value)} />
      </div>
      <div className="wiz-grid">
        <Field label="Latitude" inputMode="decimal" value={d.lat} onChange={(e) => set("lat", e.target.value)} hint="Used for the geofence" />
        <Field label="Longitude" inputMode="decimal" value={d.lng} onChange={(e) => set("lng", e.target.value)} />
        <div className="field wiz-locate"><Button variant="secondary" icon="flag" disabled={locating} onClick={locate}>{locating ? "Locating…" : "Use my location"}</Button></div>
      </div>
    </div>
  );
}

function StepCapacity({ d, set }: StepProps) {
  return (
    <div className="stack">
      <StepHead n={2} title="Capacity">Design flow from the drawings. Load (under / overloaded) is measured against it.</StepHead>
      <div className="wiz-narrow">
        <Field label="Design flow (KLD)" type="number" min={0} step="0.5" inputMode="decimal" value={d.capacity} onChange={(e) => set("capacity", e.target.value)} />
      </div>
    </div>
  );
}

function StepTrain({ d, set, train }: StepProps & { train: TrainItem[] }) {
  const items = d.train;
  const update = (i: number, m: Partial<Omit<TrainItem, "label">>) => set("train", items.map((x, k) => (k === i ? { ...x, ...m } : x)));
  const move = (i: number, by: number) => {
    const j = i + by; if (j < 0 || j >= items.length) return;
    const a = [...items]; [a[i], a[j]] = [a[j]!, a[i]!]; set("train", a);
  };
  return (
    <div className="stack">
      <StepHead n={3} title="Build the train">Add modules in flow order, inlet to outlet. Numbers (ABR-1, ABR-2) are given in order. The site gate placard (SITE-1) is added for you.</StepHead>
      <div className="row wrap">
        <Button size="sm" variant="secondary" onClick={() => set("train", TYPICAL[d.type].map(newItem))}>Start from a typical {d.type === "dewats" ? "DEWATS" : "greywater"} train</Button>
        {items.length > 0 && <Button size="sm" variant="ghost" onClick={() => set("train", [])}>Clear</Button>}
      </div>
      <div className="wiz-palette">
        {MODULES.filter((m) => m.code !== "SITE").map((m) => (
          <button key={m.code} type="button" className="wiz-palette__item" onClick={() => set("train", [...items, newItem(m.code)])}>
            <Icon name="plus" size={16} /><span><strong>{m.code}</strong> <span className="small muted">{m.name}</span></span>
          </button>
        ))}
      </div>
      {train.length === 0 ? <p className="muted small">No modules yet. Tap a module above to add it.</p> : (
        <ol className="wiz-train">
          {train.map((m, i) => {
            const mod = moduleOf(m.code);
            return (
              <li key={i} className="wiz-train__item">
                <div className="wiz-train__head">
                  <Badge tone="accent">{m.label}</Badge>
                  <strong>{mod.name}</strong>
                  <span className="wiz-train__tools">
                    <Button size="sm" variant="ghost" aria-label="Move up" disabled={i === 0} onClick={() => move(i, -1)}>↑</Button>
                    <Button size="sm" variant="ghost" aria-label="Move down" disabled={i === train.length - 1} onClick={() => move(i, 1)}>↓</Button>
                    <Button size="sm" variant="ghost" onClick={() => set("train", items.filter((_, k) => k !== i))}>Remove</Button>
                  </span>
                </div>
                <div className="row wrap">
                  {m.chambers !== undefined && (
                    <label className="row small">Chambers
                      <input className="input wiz-num" type="number" min={1} max={12} value={m.chambers} onChange={(e) => update(i, { chambers: Number(e.target.value) })} />
                    </label>
                  )}
                  {mod.subAssets.map((a) => (
                    <label key={a} className="row small wiz-check">
                      <input type="checkbox" checked={m.subAssets.includes(a)}
                        onChange={(e) => update(i, { subAssets: e.target.checked ? [...m.subAssets, a] : m.subAssets.filter((x) => x !== a) })} />{a}
                    </label>
                  ))}
                </div>
              </li>
            );
          })}
        </ol>
      )}
      {d.path === "commissioned" && (
        <div className="field">
          <span className="field__label">Commissioning certificate (PDF)</span>
          <input type="file" accept="application/pdf" onChange={(e) => set("certificate", e.target.files?.[0]?.name ?? null)} />
          {d.certificate && <span className="field__hint">Attached: {d.certificate}</span>}
        </div>
      )}
    </div>
  );
}

function StepParams({ d, set, has }: StepProps & { has: (c: string) => boolean }) {
  const anaerobic = d.train.some((m) => ANAEROBIC.has(m.code));
  const n = (k: keyof Draft, label: string, hint?: string) => (
    <Field label={label} type="number" min={0} step="any" inputMode="decimal" hint={hint} value={d[k] as string} onChange={(e) => set(k, e.target.value as never)} />
  );
  return (
    <div className="stack">
      <StepHead n={4} title="Parameters">Defaults come from Settings. Change them only where this system's drawings say otherwise.</StepHead>
      <div className="wiz-grid">
        {anaerobic && n("sludgeTriggerCm", "Sludge trigger depth (cm)", "Desludging is raised at this depth")}
        {anaerobic && n("residualSludgeTargetCm", "Residual sludge after desludging (cm)", `Band ${CONFIG_DEFAULTS.residualSludgeBandLowCm}–${CONFIG_DEFAULTS.residualSludgeBandHighCm} cm`)}
        {anaerobic && n("desludgingIntervalMonths", "Desludging interval (months)", "Optional, from the design")}
        {has("PGF") && n("swivelTargetCm", "Swivel-pipe target (cm)", "Required: from the drawings")}
        {has("PGF") && n("pgfRefillLevelCm", "PGF refill water level (cm)", "Optional")}
        {(has("PSF") || has("ACF")) && n("filterPressureDiffLimitKgCm2", "Filter pressure limit (kg/cm²)", "Backwash is raised above this difference")}
      </div>
      {!anaerobic && !has("PGF") && !has("PSF") && !has("ACF") && <p className="muted small">No module in this train needs its own parameters.</p>}
    </div>
  );
}

function StepTasks({ d, set, train }: StepProps & { train: TrainItem[] }) {
  const all = [...train, { label: "SITE-1", code: "SITE", subAssets: [] }];
  const toggle = (k: string) => set("tasksOff", d.tasksOff.includes(k) ? d.tasksOff.filter((x) => x !== k) : [...d.tasksOff, k]);
  const total = all.reduce((n, m) => n + tasksForModule(m.code).length, 0);
  return (
    <div className="stack">
      <StepHead n={5} title="Tasks">Each module brings its tasks and pictures from the catalogue. Switch off a task that does not apply here.</StepHead>
      <span className="small muted">{total - d.tasksOff.length} of {total} tasks on</span>
      {all.map((m) => (
        <div key={m.label} className="stack-sm">
          <span className="row"><Badge>{m.label}</Badge><strong>{m.code === "SITE" ? "Site and premises" : moduleOf(m.code).name}</strong></span>
          <div className="wiz-tasks">
            {tasksForModule(m.code).map((t) => {
              const k = `${m.label}:${t.code}`; const on = !d.tasksOff.includes(k);
              return (
                <label key={k} className={`wiz-task${on ? "" : " wiz-task--off"}`}>
                  <input type="checkbox" checked={on} onChange={() => toggle(k)} />
                  <span>{t.name.en}</span><span className="caption">{frequencyLabel(t.frequency)}</span>
                </label>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}

function StepPeople({ d, set, engineer, placardCount }: StepProps & { engineer: boolean; placardCount: number }) {
  const names = (r: string) => USERS.filter((u) => u.role === r && u.active).map((u) => u.name);
  return (
    <div className="stack">
      <StepHead n={6} title="People and placards">Who runs the system, the geofence and the hand-over.</StepHead>
      <div className="wiz-grid">
        <Select label="Supervisor" value={d.supervisor} options={names("supervisor")} onChange={(v) => set("supervisor", v)} hint="Does the walk-through and reviews tasks" />
        <Select label="Operator" value={d.operator} options={names("operator")} onChange={(v) => set("operator", v)} />
        <Field label="Service provider" placeholder="Optional: desludging, pump servicing" value={d.serviceProvider} onChange={(e) => set("serviceProvider", e.target.value)} />
      </div>
      <div className="wiz-grid">
        <Choice label="Geofence" value={d.geofenceEnabled ? "on" : "off"} options={[["off", "Off"], ["on", "On"]]} onChange={(v) => set("geofenceEnabled", v === "on")} />
        {d.geofenceEnabled && <Field label="Radius (m)" type="number" min={10} value={d.geofenceRadiusM} onChange={(e) => set("geofenceRadiusM", e.target.value)} />}
        <Field label="CDD support period (months)" type="number" min={0} value={d.supportMonths} onChange={(e) => set("supportMonths", e.target.value)} hint="After hand-over" />
      </div>
      <Card className="wiz-summary">
        <Icon name="qr" />
        <span className="small">
          {engineer
            ? `The CDD Admin makes ${placardCount} QR placards when completing this draft.`
            : `${placardCount} QR placards will be made: one per module plus SITE-1 for the gate. Print them next, then the supervisor fixes and scans each one at the walk-through (step 7).`}
        </span>
      </Card>
    </div>
  );
}

function Done({ reg, engineer }: { reg: Registration; engineer: boolean }) {
  const s = reg.system;
  return (
    <div className="stack">
      <PageHead overline={s.siteCode} title={engineer ? "Draft saved" : "System registered"} />
      <Card className="wiz-card">
        <div className="stack">
          <div className="row"><Icon name="check" size={28} /><h2>{s.siteCode} · {s.name}</h2></div>
          <p className="muted">
            {engineer
              ? "The CDD Admin will check the draft, finish the registration and make the QR placards."
              : `${reg.train.length} modules in the train and ${reg.placards.length} signed QR placards. Next: print the placards, then ${s.supervisor} does the walk-through on site to fix and scan each one and switch on monitoring.`}
          </p>
          <div className="row wrap">
            {!engineer && <Link to={`/systems/${s.id}/placards`} className="btn btn--primary btn--md"><Icon name="qr" />Print QR placards</Link>}
            <Link to={`/systems/${s.id}`} className="btn btn--secondary btn--md">Open {s.siteCode}</Link>
            <Link to="/systems" className="btn btn--ghost btn--md">All systems</Link>
          </div>
        </div>
      </Card>
    </div>
  );
}
