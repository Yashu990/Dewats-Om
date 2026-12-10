import { CONFIG_DEFAULTS, type ReadingDefinition, type Rule, type TaskDefinition } from "@dewats/contracts";
import { useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router";
import { Badge, Banner, Button, Card, Chip, EmptyState, Icon } from "../../ui";
import { PPE_LABEL } from "../../catalogue/catalogue";
import { SYSTEMS } from "../../demo/data";
import { CHAMBERS, OPERATOR_SYSTEM_ID, anyTask, byPriority, urgency, type Occurrence } from "../../demo/operator";
import { useDemo, type NewCompletion } from "../../demo/store";
import { useOutbox } from "../../offline/outbox";
import { MODULES, REFERENCE_PICTURES, referenceUrl } from "../../reference/library";
import { PhotoCapture, QrScanner, type Photo } from "../placards/Camera";
import { checkScan, placardsFor, PLACARDS } from "../placards/placards";
import { MOCK_AUTH } from "../auth/session";
import { sinceDays, workStats } from "./work";
import { VoiceRecorder, type VoiceNote } from "./VoiceNote";
import "./operator.css";

/**
 * Operator daily task flow (design doc "Stage 4 — Operator app flows"):
 * Today → scan the module's placard → safety gate → steps → evidence → submit.
 * A task cannot be submitted without a scan of its own module (or an approved placard override).
 */

const SITE = SYSTEMS.find((s) => s.id === OPERATOR_SYSTEM_ID)!;
const moduleName = (label: string) => (label.startsWith("SITE") ? "Site and premises" : MODULES.find((m) => m.code === label.split("-")[0])?.name ?? label);
const taskPicture = (t: TaskDefinition | undefined, label: string) =>
  t?.steps.find((s) => s.mediaKey)?.mediaKey ?? REFERENCE_PICTURES.find((p) => p.modules.includes(label.split("-")[0]!))?.key;
const URGENCY = { overdue: { tone: "error" as const, text: "Overdue" }, now: { tone: "warning" as const, text: "Due now" }, later: { tone: "neutral" as const, text: "Later today" } };

// ── Today ────────────────────────────────────────────────────────
export function TodayPage() {
  const demo = useDemo();
  const { tasks, completions } = demo;
  const open = tasks.filter((o) => !completions[o.id]).sort(byPriority);
  const done = tasks.filter((o) => completions[o.id]);
  const log = demo.workLog();
  const week = workStats(sinceDays(log, 7));
  const returned = sinceDays(log, 30).filter((e) => e.status === "returned").length;
  return (
    <div className="stack">
      <div className="stack-sm">
        <span className="overline">{SITE.siteCode} · {SITE.name}</span>
        <h1>Today</h1>
        <span className="small muted">{open.length} to do · {done.length} done</span>
      </div>
      {returned > 0 && (
        <Banner tone="error">
          Your supervisor returned {returned === 1 ? "1 task" : `${returned} tasks`} in the last 30 days. <Link to="/work?status=returned&period=30">See why</Link>
        </Banner>
      )}
      <div className="op-today">
        <div className="op-today__main">
          <Link to="/scan" className="btn btn--primary btn--lg btn--block op-today__scan"><Icon name="shield" />Scan module QR</Link>
          <Card className="op-today__desk">
            <Icon name="phone" size={24} />
            <span className="small muted">Tasks are done on the phone at the plant: scanning the placard and taking photos need the phone. Here you can see your tasks and your work.</span>
          </Card>
          <h2>To do</h2>
          {open.length === 0 ? <EmptyState icon="check" title="All done for today" /> : <div className="list">{open.map((o) => <TaskRow key={o.id} o={o} />)}</div>}
        </div>
        <aside className="op-today__side">
          <h2>Done today</h2>
          {done.length === 0 ? <p className="small muted">Nothing done yet today.</p> : <div className="list">{done.map((o) => <TaskRow key={o.id} o={o} />)}</div>}
          <Card>
            <div className="stack-sm">
              <span className="overline">Last 7 days</span>
              <dl className="kv">
                <dt>Done</dt><dd>{week.done}</dd>
                <dt>On time</dt><dd>{week.onTime}%</dd>
                <dt>Returned</dt><dd>{week.returned}</dd>
                <dt>Not done</dt><dd>{week.missed}</dd>
              </dl>
              <Link to="/work" className="btn btn--secondary btn--md"><Icon name="history" />See all my work</Link>
            </div>
          </Card>
        </aside>
      </div>
    </div>
  );
}

function TaskRow({ o }: { o: Occurrence }) {
  const { completions } = useDemo();
  const t = anyTask(o.taskCode);
  const c = completions[o.id];
  const u = URGENCY[urgency(o)];
  const pic = taskPicture(t, o.label);
  return (
    <Link to={`/task/${o.id}`} className={`op-row card card--interactive op-row--${c ? "done" : urgency(o)}`}>
      <div className="op-row__pic">{pic ? <img src={referenceUrl(pic)} alt="" /> : <Icon name="modules" size={28} />}</div>
      <div className="op-row__text">
        <strong>{t?.name.en ?? o.taskCode}</strong>
        <span className="small muted">{o.label} · {moduleName(o.label)}</span>
        <span className="row wrap" style={{ gap: "var(--space-1)" }}>
          {o.origin === "emergency" && <Badge tone="error">Problem flagged</Badge>}
          {c ? <Badge tone={c.sent ? "success" : "warning"}>{c.sent ? "Sent" : "Saved on phone"}</Badge> : <Badge tone={u.tone}>{u.text}</Badge>}
        </span>
      </div>
    </Link>
  );
}

// ── Scan ─────────────────────────────────────────────────────────
/** Live-camera scan. With ?for=<occurrence> it must be that task's module. */
export function ScanPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const demo = useDemo();
  const forOcc = demo.tasks.find((o) => o.id === params.get("for"));
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const onCode = async (text: string) => {
    if (busy) return;
    setBusy(true);
    const r = await checkScan(text, SITE.siteCode, forOcc?.label);
    setBusy(false);
    if (!r.ok) { setMsg(r.message); return; }
    demo.recordScan(r.placard.label);
    navigate(forOcc ? `/task/${forOcc.id}` : `/module/${r.placard.label}`, { replace: true });
  };

  return (
    <div className="stack">
      <div><Button variant="ghost" size="sm" icon="back" onClick={() => navigate(-1)}>Back</Button></div>
      <h1>{forOcc ? `Scan ${forOcc.label}` : "Scan module QR"}</h1>
      <p className="small muted">{forOcc ? `Hold the phone over the placard on ${forOcc.label} (${moduleName(forOcc.label)}).` : "Hold the phone over the placard on the module. Use the gate placard for site-wide tasks."}</p>
      <QrScanner onCode={(t) => void onCode(t)} />
      {msg && <Banner tone="error">{msg}</Banner>}
      <Link to={`/cant-scan${forOcc ? `/${forOcc.label}` : ""}`} className="btn btn--secondary btn--lg btn--block"><Icon name="alert" />Can't scan</Link>
      {import.meta.env.DEV && MOCK_AUTH && <DemoScanButtons onCode={(t) => void onCode(t)} />}
    </div>
  );
}

/** Development only: try the scan checks on a computer without a camera. Each button runs the real check on a real code. */
function DemoScanButtons({ onCode }: { onCode: (text: string) => void }) {
  const own = placardsFor(OPERATOR_SYSTEM_ID);
  const other = PLACARDS.find((p) => p.systemId !== OPERATOR_SYSTEM_ID)!;
  const forged = own[0]!.qr.slice(0, -6) + "AAAAAA";
  return (
    <Card>
      <div className="stack-sm">
        <span className="overline">Demo only · not in the real app</span>
        <span className="small muted">No camera here? These run the same check on real placard codes.</span>
        <div className="row wrap">
          {own.map((p) => <Chip key={p.label} onClick={() => onCode(p.qr)}>{p.label}</Chip>)}
          <Chip onClick={() => onCode(other.qr)}>Placard from {other.siteCode}</Chip>
          <Chip onClick={() => onCode(forged)}>Forged code</Chip>
        </div>
      </div>
    </Card>
  );
}

// ── Module card (opened by a scan) ───────────────────────────────
export function ModuleCardPage() {
  const { label = "" } = useParams();
  const demo = useDemo();
  const navigate = useNavigate();
  const code = label.split("-")[0]!;
  const due = demo.tasks.filter((o) => o.label === label && !demo.completions[o.id]).sort(byPriority);
  const pic = REFERENCE_PICTURES.find((p) => p.modules.includes(code) && (p.kind === "guide" || p.kind === "healthy")) ?? REFERENCE_PICTURES.find((p) => p.modules.includes(code));
  return (
    <div className="stack">
      <div><Button variant="ghost" size="sm" icon="back" onClick={() => navigate("/today")}>Today</Button></div>
      <Banner><Icon name="check" size={16} /> You are at <strong>{label}</strong> · {moduleName(label)}</Banner>
      {pic && <img className="op-module__pic" src={referenceUrl(pic.key)} alt={pic.title} />}
      <h1>{label}</h1>
      <h2>Tasks due on this module</h2>
      {due.length === 0 ? <EmptyState icon="check" title="Nothing due on this module today" /> : (
        <div className="list">{due.map((o) => <TaskRow key={o.id} o={o} />)}</div>
      )}
    </div>
  );
}

// ── Can't scan → placard override ────────────────────────────────
export function CantScanPage() {
  const { label: given } = useParams();
  const demo = useDemo();
  const navigate = useNavigate();
  const [label, setLabel] = useState(given ?? "");
  const [photo, setPhoto] = useState<Photo | null>(null);
  const ovr = label ? demo.overrides[label] : undefined;
  const outbox = useOutbox();
  return (
    <div className="stack">
      <div><Button variant="ghost" size="sm" icon="back" onClick={() => navigate(-1)}>Back</Button></div>
      <h1>Can't scan the placard</h1>
      <p className="small muted">If the placard is damaged or missing, take a photo of the module and ask your supervisor for an override for today. A "replace placard" task is raised automatically.</p>
      {!given && (
        <div className="stack-sm">
          <span className="field__label">Which module?</span>
          <div className="row wrap">{placardsFor(OPERATOR_SYSTEM_ID).map((p) => <Chip key={p.label} active={label === p.label} onClick={() => setLabel(p.label)}>{p.label}</Chip>)}</div>
        </div>
      )}
      {ovr?.status === "approved" ? (
        <>
          <Banner><Icon name="check" size={16} /> Override approved: you can do tasks on {label} for the rest of today.</Banner>
          <Link to={`/module/${label}`} className="btn btn--primary btn--lg btn--block">Open {label}</Link>
        </>
      ) : ovr?.status === "pending" ? (
        <Banner>{outbox.items.some((i) => i.id === ovr.alertId && !i.sentAt) ? `Request saved on the phone. It is sent to your supervisor when the network returns; you can continue once they approve the override for ${label}.` : `Waiting for your supervisor to approve the override for ${label}. You will be able to continue once it is approved.`}</Banner>
      ) : label ? (
        photo ? (
          <>
            <img className="op-photo" src={photo.dataUrl} alt={`Photo of ${label}`} />
            <Button size="lg" block icon="alert" onClick={() => void demo.requestOverride(label)}>Ask supervisor for override</Button>
            <Button variant="ghost" block onClick={() => setPhoto(null)}>Retake photo</Button>
          </>
        ) : <PhotoCapture label={`Take photo of ${label}`} onPhoto={setPhoto} />
      ) : null}
    </div>
  );
}

// ── Task run ─────────────────────────────────────────────────────
type Values = Record<string, string | number[]>;

export function TaskRunPage() {
  const { id = "" } = useParams();
  const demo = useDemo();
  const navigate = useNavigate();
  const occ = demo.tasks.find((o) => o.id === id);
  const t = occ ? anyTask(occ.taskCode) : undefined;
  const [stage, setStage] = useState<"safety" | "before" | "steps" | "evidence" | "done">("safety");
  const [stepIdx, setStepIdx] = useState(0);
  const [checked, setChecked] = useState<Set<string>>(new Set());
  const [values, setValues] = useState<Values>({});
  const [photos, setPhotos] = useState<{ label: string; dataUrl: string }[]>([]);
  const [messages, setMessages] = useState<string[]>([]);
  const [voice, setVoice] = useState<VoiceNote | null>(null);
  const [retakeBefore, setRetakeBefore] = useState(false);
  const [saving, setSaving] = useState(false);
  if (!occ || !t) return <EmptyState icon="today" title="Task not found" />;

  const done = demo.completions[occ.id];
  const atModule = demo.atModule(occ.label);
  const beforeAfter = t.evidence.photo === "before_after";

  if (done && stage !== "done") {
    return (
      <div className="stack">
        <Header t={t} occ={occ} />
        <Banner><Icon name="check" size={16} /> Done {new Date(done.at).toLocaleTimeString()} · {done.sent ? "sent" : "saved on phone"}</Banner>
        {done.readings.length > 0 && <p className="small">{done.readings.join(" · ")}</p>}
        <Link to="/today" className="btn btn--secondary btn--lg btn--block">Back to Today</Link>
      </div>
    );
  }

  // 1. Must be at the module: scan its placard (or an approved override)
  if (!atModule) {
    const ovr = demo.overrides[occ.label];
    return (
      <div className="stack">
        <Header t={t} occ={occ} />
        <Card>
          <div className="stack-sm">
            <strong>Go to {occ.label} and scan its placard</strong>
            <span className="small muted">The task opens only after you scan the QR placard on {moduleName(occ.label)}. This shows you are at the right module.</span>
          </div>
        </Card>
        {ovr?.status === "pending" && <Banner>Override requested for {occ.label}: waiting for your supervisor.</Banner>}
        <Link to={`/scan?for=${occ.id}`} className="btn btn--primary btn--lg btn--block"><Icon name="shield" />Scan {occ.label}</Link>
        <Link to={`/cant-scan/${occ.label}`} className="btn btn--secondary btn--lg btn--block"><Icon name="alert" />Can't scan</Link>
      </div>
    );
  }

  // 2. Safety gate: protective gear and must-confirm items
  const gate = [...t.ppe.map((p) => `ppe:${p}`), ...t.preconditions.map((p) => `pre:${p.en}`)];
  // No safety items on this task: go straight on.
  const st = stage === "safety" && !gate.length ? (beforeAfter ? "before" : "steps") : stage;
  if (st === "safety") {
    const all = gate.every((g) => checked.has(g));
    const toggle = (g: string) => setChecked((s) => { const n = new Set(s); n.has(g) ? n.delete(g) : n.add(g); return n; });
    return (
      <div className="stack">
        <Header t={t} occ={occ} />
        <h2>Safety first</h2>
        <img className="op-module__pic" src={referenceUrl("SAFETY")} alt="Safety equipment and rules" />
        <div className="op-checks">
          {t.ppe.map((p) => <CheckRow key={p} on={checked.has(`ppe:${p}`)} onClick={() => toggle(`ppe:${p}`)}>Wearing {PPE_LABEL[p]?.toLowerCase()}</CheckRow>)}
          {t.preconditions.map((p) => <CheckRow key={p.en} on={checked.has(`pre:${p.en}`)} onClick={() => toggle(`pre:${p.en}`)}>{p.en}</CheckRow>)}
        </div>
        {t.precautions.map((p) => <Banner key={p.en}>{p.en}</Banner>)}
        <Button size="lg" block disabled={!all} onClick={() => setStage(beforeAfter ? "before" : "steps")}>Continue</Button>
      </div>
    );
  }
  // 3. Before photo (cleaning and maintenance tasks)
  if (st === "before") {
    return (
      <div className="stack">
        <Header t={t} occ={occ} />
        <h2>Photo before the work</h2>
        <PhotoCapture label="Take photo before" onPhoto={(p) => { setPhotos([{ label: "before", dataUrl: p.dataUrl }]); setStage("steps"); }} />
      </div>
    );
  }

  // 4. Steps: one per card, with the reference picture
  if (st === "steps") {
    const step = t.steps[stepIdx];
    const pic = step?.mediaKey ?? taskPicture(t, occ.label);
    return (
      <div className="stack">
        <Header t={t} occ={occ} />
        <span className="overline">Step {Math.min(stepIdx + 1, Math.max(1, t.steps.length))} of {Math.max(1, t.steps.length)}</span>
        {pic && <img className="op-module__pic" src={referenceUrl(pic)} alt="" />}
        <p className="op-step">{step?.text.en ?? t.name.en}</p>
        <div className="row">
          {stepIdx > 0 && <Button variant="secondary" size="lg" icon="back" onClick={() => setStepIdx((i) => i - 1)}>Back</Button>}
          <Button size="lg" block onClick={() => (stepIdx + 1 < t.steps.length ? setStepIdx((i) => i + 1) : setStage("evidence"))}>
            {stepIdx + 1 < t.steps.length ? "Next step" : "Record"}
          </Button>
        </div>
      </div>
    );
  }

  // 5. Evidence: readings (pick-lists and number steppers), photo
  if (st === "evidence") {
    const chambers = CHAMBERS[occ.label] ?? 1;
    const readingsDone = t.readings.every((r) => isFilled(r, values[r.code], chambers));
    const photoLabel = t.evidence.photo === "before_after" ? "after" : t.evidence.photo === "service_report" ? "service report" : "photo";
    const hasPhoto = photos.some((p) => p.label === photoLabel);
    const submit = async () => {
      const readings = t.readings.map((r) => readingText(r, values[r.code], chambers));
      const msgs = ruleMessages(t, values);
      const c: NewCompletion = {
        at: new Date().toISOString(), readings, photos,
        scan: demo.lastScan?.label === occ.label ? demo.lastScan : { override: true },
        voiceNote: voice ?? undefined,
      };
      setSaving(true);
      try { await demo.completeTask(occ, c); } finally { setSaving(false); }
      setMessages(msgs);
      setStage("done");
    };
    return (
      <div className="stack">
        <Header t={t} occ={occ} />
        {t.readings.map((r) => <ReadingInput key={r.code} r={r} chambers={chambers} value={values[r.code]} onChange={(v) => setValues((s) => ({ ...s, [r.code]: v }))} />)}
        {beforeAfter && (() => {
          const before = photos.find((p) => p.label === "before");
          return (
            <div className="stack-sm">
              <h2>Photo before the work</h2>
              {retakeBefore || !before
                ? <PhotoCapture label="Take photo before" onPhoto={(p) => { setPhotos((s) => [{ label: "before", dataUrl: p.dataUrl }, ...s.filter((x) => x.label !== "before")]); setRetakeBefore(false); }} />
                : <>
                    <img className="op-photo op-photo--small" src={before.dataUrl} alt="Photo before the work" />
                    <Button variant="ghost" block onClick={() => setRetakeBefore(true)}>Retake before photo</Button>
                  </>}
            </div>
          );
        })()}
        <h2>{t.evidence.photo === "service_report" ? "Photo of the service report" : t.evidence.photo === "before_after" ? "Photo after the work" : "Photo"}</h2>
        {hasPhoto ? (
          <>
            <img className="op-photo" src={photos.find((p) => p.label === photoLabel)!.dataUrl} alt="" />
            <Button variant="ghost" block onClick={() => setPhotos((p) => p.filter((x) => x.label !== photoLabel))}>Retake photo</Button>
          </>
        ) : <PhotoCapture label={`Take ${photoLabel === "photo" ? "photo" : `${photoLabel} photo`}`} onPhoto={(p) => setPhotos((s) => [...s, { label: photoLabel, dataUrl: p.dataUrl }])} />}
        {t.evidence.voiceNoteAllowed && <>
          <h2>Voice-note <span className="caption">optional</span></h2>
          <VoiceRecorder value={voice} onChange={setVoice} />
        </>}
        {(() => {
          const missing = [!readingsDone && "readings", beforeAfter && !photos.some((p) => p.label === "before") && "before photo", !hasPhoto && (photoLabel === "photo" ? "photo" : `${photoLabel} photo`)].filter(Boolean);
          return missing.length > 0 && <p className="small muted">To submit, add: {missing.join(", ")}.</p>;
        })()}
        <Button size="lg" block icon="check" disabled={saving || !readingsDone || !hasPhoto || (beforeAfter && !photos.some((p) => p.label === "before"))} onClick={() => void submit()}>{saving ? "Saving…" : "Submit"}</Button>
      </div>
    );
  }

  // 6. Done
  const c = demo.completions[occ.id];
  return (
    <div className="stack">
      <Header t={t} occ={occ} />
      <div className="op-done" role="status"><Icon name="check" size={40} /><strong>{c?.sent ? "Sent" : "Saved on phone"}</strong>
        <span className="small muted">{c?.sent ? "Your supervisor can see it now." : navigator.onLine ? "Sending now…" : "It will be sent automatically when the network returns."}</span></div>
      {messages.map((m) => <Banner key={m}>{m}</Banner>)}
      <Link to="/today" className="btn btn--primary btn--lg btn--block">Back to Today</Link>
    </div>
  );
}

function Header({ t, occ }: { t: TaskDefinition; occ: Occurrence }) {
  return (
    <div className="stack-sm">
      <span className="overline">{occ.label} · {moduleName(occ.label)}</span>
      <h1 className="op-title">{t.name.en}</h1>
    </div>
  );
}

function CheckRow({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" className={`op-check${on ? " op-check--on" : ""}`} onClick={onClick} aria-pressed={on}>
      <span className="op-check__box">{on && <Icon name="check" size={18} />}</span>{children}
    </button>
  );
}

// ── Readings ─────────────────────────────────────────────────────
function isFilled(r: ReadingDefinition, v: Values[string] | undefined, chambers: number) {
  if (r.kind === "number") return Array.isArray(v) && v.length === (r.perChamber ? chambers : 1) && v.every((n) => Number.isFinite(n));
  return typeof v === "string" && v !== "";
}

function readingText(r: ReadingDefinition, v: Values[string] | undefined, chambers: number) {
  if (r.kind === "number" && Array.isArray(v)) {
    return r.perChamber && chambers > 1 ? v.map((n, i) => `Chamber ${i + 1}: ${n} ${r.unit ?? ""}`.trim()).join(", ") : `${r.label.en}: ${v[0]} ${r.unit ?? ""}`.trim();
  }
  const label = r.choices?.find((c) => c.value === v)?.label.en ?? String(v);
  return `${r.label.en}: ${label}`;
}

function ReadingInput({ r, chambers, value, onChange }: { r: ReadingDefinition; chambers: number; value: Values[string] | undefined; onChange: (v: Values[string]) => void }) {
  if (r.kind === "number") {
    const n = r.perChamber ? chambers : 1;
    const arr = Array.isArray(value) ? value : Array<number>(n).fill(NaN);
    const set = (i: number, x: number) => { const next = [...arr]; next[i] = x; onChange(next); };
    return (
      <div className="stack-sm">
        <span className="field__label">{r.label.en}{r.unit ? ` (${r.unit})` : ""}</span>
        {arr.map((x, i) => {
          const bad = Number.isFinite(x) && ((r.min !== undefined && x < r.min) || (r.max !== undefined && x > r.max));
          return (
            <div key={i} className="op-stepper">
              {n > 1 && <span className="small">Chamber {i + 1}</span>}
              <Button variant="secondary" size="lg" aria-label="Less" onClick={() => set(i, Math.max(r.min ?? 0, (Number.isFinite(x) ? x : 0) - 1))}>−</Button>
              <input className="input op-stepper__input" inputMode="decimal" type="number" min={r.min} max={r.max} value={Number.isFinite(x) ? x : ""}
                onChange={(e) => set(i, e.target.value === "" ? NaN : Number(e.target.value))} aria-label={`${r.label.en}${n > 1 ? ` chamber ${i + 1}` : ""}`} />
              <Button variant="secondary" size="lg" aria-label="More" onClick={() => set(i, Math.min(r.max ?? 9999, (Number.isFinite(x) ? x : 0) + 1))}>+</Button>
              {bad && <span className="small" style={{ color: "var(--color-error)" }}>Check the number: allowed {r.min}–{r.max}</span>}
            </div>
          );
        })}
      </div>
    );
  }
  const options = r.kind === "choice" ? (r.choices ?? []).map((c) => ({ value: c.value, label: c.label.en }))
    : r.kind === "boolean" ? [{ value: "yes", label: "Yes" }, { value: "no", label: "No" }]
    : [...placardsFor(OPERATOR_SYSTEM_ID).map((p) => ({ value: p.label, label: p.label })), { value: "other", label: "Other place" }];
  return (
    <div className="stack-sm">
      <span className="field__label">{r.label.en}</span>
      <div className="op-picks">{options.map((o) => <button key={o.value} type="button" className={`op-pick${value === o.value ? " op-pick--on" : ""}`} onClick={() => onChange(o.value)}>{o.label}</button>)}</div>
    </div>
  );
}

// ── On-device rule messages (design doc: "Sludge above 50 cm — supervisor informed") ──
const PARAMS: Record<string, number | null> = {
  sludgeTriggerCm: CONFIG_DEFAULTS.sludgeTriggerCm, residualSludgeBandLowCm: CONFIG_DEFAULTS.residualSludgeBandLowCm,
  residualSludgeBandHighCm: CONFIG_DEFAULTS.residualSludgeBandHighCm, swivelTargetCm: 50,
};
const num = (o: { value: unknown } | { param: string }) => Number("param" in o ? PARAMS[o.param] : o.value);

function ruleMessages(t: TaskDefinition, values: Values): string[] {
  const nums = (code: string) => { const v = values[code]; return Array.isArray(v) ? v : []; };
  const val = (code: string) => { const v = values[code]; return typeof v === "string" ? v : undefined; };
  const hit = (r: Rule): boolean => {
    const w = r.when;
    switch (w.op) {
      case "in": return w.values.includes(val(w.reading) ?? "");
      case "outside_band": return nums(w.reading).some((x) => x < num(w.low) || x > num(w.high));
      case "diff_gte": return (nums(w.minuend)[0] ?? 0) - (nums(w.subtrahend)[0] ?? 0) >= num(w.operand);
      case "eq": case "ne": {
        const v = val(w.reading) ?? nums(w.reading)[0]; const o = "value" in w.operand ? w.operand.value : num(w.operand);
        const eq = String(v) === String(o === true ? "yes" : o === false ? "no" : o);
        return w.op === "eq" ? eq : !eq;
      }
      default: {
        const o = num(w.operand); const cmp = { gt: (x: number) => x > o, gte: (x: number) => x >= o, lt: (x: number) => x < o, lte: (x: number) => x <= o }[w.op];
        return nums(w.reading).some(cmp);
      }
    }
  };
  const label = (code: string) => t.readings.find((r) => r.code === code)?.label.en ?? code;
  return t.rules.filter(hit).flatMap((r) => r.then.map((a) => {
    const what = "reading" in r.when ? label(r.when.reading) : "Reading";
    switch (a.type) {
      case "alert": return `${what} out of range — ${a.notify.includes("supervisor") ? "supervisor informed" : "team informed"}.`;
      case "raise_task": return `${what}: a follow-up task has been raised${a.dueInDays ? ` (due in ${a.dueInDays} days)` : " for today"}.`;
      case "prompt": return a.message.en;
      case "follow_up": return `${what} is unusual: please repeat the check daily for ${a.days} days.`;
    }
  }));
}
