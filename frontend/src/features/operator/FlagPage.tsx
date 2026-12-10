import { SYMPTOM_LABEL, type Symptom } from "@dewats/contracts";
import { PLAYBOOKS } from "@dewats/contracts/seed";
import { useState } from "react";
import { Link } from "react-router";
import { Banner, Button, Icon, type IconName } from "../../ui";
import { SYSTEMS, TRAINS } from "../../demo/data";
import { OPERATOR_SYSTEM_ID, anyTask } from "../../demo/operator";
import { useDemo } from "../../demo/store";
import { useOutbox } from "../../offline/outbox";
import { MODULES, REFERENCE_PICTURES, referenceUrl } from "../../reference/library";
import { PhotoCapture } from "../placards/Camera";
import { VoiceRecorder, type VoiceNote } from "./VoiceNote";
import "./operator.css";

/**
 * Flag a problem (design doc "Operator app flows"): pick a module, pick a symptom, photo, voice-note.
 * Sending raises the emergency bundle for that symptom (design doc "Emergency playbooks") as tasks
 * due today and alerts the supervisor. One decision per screen, big targets.
 */

const SITE = SYSTEMS.find((s) => s.id === OPERATOR_SYSTEM_ID)!;
const SYMPTOMS: { value: Symptom; icon: IconName; hint: string }[] = [
  { value: "overflow", icon: "alert", hint: "Water coming out over the top or from a cover" },
  { value: "no_inflow", icon: "wifiOff", hint: "Little or no wastewater arriving" },
  { value: "bad_odour", icon: "flag", hint: "Strong smell at the site or a manhole" },
  { value: "storm_damage", icon: "wrench", hint: "Rain, flooding, debris, broken pipe or cover" },
  { value: "other", icon: "help", hint: "Describe it in the voice-note" },
];
const nameOf = (label: string) => (label.startsWith("SITE") ? "Whole site / gate" : MODULES.find((m) => m.code === label.split("-")[0])?.name ?? label);
const picOf = (label: string) => REFERENCE_PICTURES.find((p) => p.modules.includes(label.split("-")[0]!) && (p.kind === "guide" || p.kind === "healthy"))?.key
  ?? REFERENCE_PICTURES.find((p) => p.modules.includes(label.split("-")[0]!))?.key;

export function FlagPage() {
  const demo = useDemo();
  const [label, setLabel] = useState<string | null>(null);
  const [symptom, setSymptom] = useState<Symptom | null>(null);
  const [photo, setPhoto] = useState<string | null>(null);
  const [voice, setVoice] = useState<VoiceNote | null>(null);
  const [sent, setSent] = useState<{ added: { taskCode: string; label: string }[]; alreadyOpen: number; outboxId: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const outbox = useOutbox();
  const reset = () => { setLabel(null); setSymptom(null); setPhoto(null); setVoice(null); setSent(null); };
  const modules = [...(TRAINS[OPERATOR_SYSTEM_ID] ?? []).map((m) => m.label), "SITE-1"];

  const head = (step: number, title: string, back?: () => void) => (
    <div className="stack-sm">
      {back && <div><Button variant="ghost" size="sm" icon="back" onClick={back}>Back</Button></div>}
      <span className="overline">{SITE.siteCode} · Flag a problem · {step} of 4</span>
      <h1 className="op-title">{title}</h1>
    </div>
  );

  // Sent
  if (sent) {
    const delivered = outbox.items.some((i) => i.id === sent.outboxId && i.sentAt);
    return (
      <div className="stack">
        <div className="op-done" role="status"><Icon name="check" size={40} /><strong>{delivered ? "Sent to your supervisor" : "Saved on phone"}</strong>
          <span className="small muted">{delivered ? "They can see it now." : navigator.onLine ? "Sending now…" : "It is sent to your supervisor automatically when the network returns."}</span></div>
        {sent.added.length > 0 ? (
          <div className="stack-sm">
            <h2>{sent.added.length} {sent.added.length === 1 ? "task was" : "tasks were"} added to Today</h2>
            <ul className="flag-raised">{sent.added.map((t) => <li key={`${t.taskCode}${t.label}`}><strong>{anyTask(t.taskCode)?.name.en ?? t.taskCode}</strong> <span className="small muted">{t.label}</span></li>)}</ul>
            {sent.alreadyOpen > 0 && <span className="small muted">{sent.alreadyOpen === 1 ? "1 more check was" : `${sent.alreadyOpen} more checks were`} already on your list for today.</span>}
          </div>
        ) : sent.alreadyOpen > 0
          ? <Banner>The checks for this problem are already on your list for today.</Banner>
          : <Banner>No extra tasks for this problem. Your supervisor will look at the photo and voice-note.</Banner>}
        <Link to="/today" className="btn btn--primary btn--lg btn--block">Go to Today</Link>
        <Button variant="ghost" block onClick={reset}>Flag another problem</Button>
      </div>
    );
  }

  // 1. Module
  if (!label) {
    return (
      <div className="stack">
        {head(1, "Where is the problem?")}
        <div className="flag-grid">
          {modules.map((m) => {
            const pic = picOf(m);
            return (
              <button key={m} type="button" className="flag-tile" onClick={() => setLabel(m)}>
                <span className="flag-tile__pic">{pic ? <img src={referenceUrl(pic)} alt="" /> : <Icon name="modules" size={28} />}</span>
                <strong>{m}</strong>
                <span className="small muted">{nameOf(m)}</span>
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  // 2. Symptom
  if (!symptom) {
    return (
      <div className="stack">
        {head(2, `What is wrong at ${label}?`, () => setLabel(null))}
        <div className="op-checks">
          {SYMPTOMS.map((s) => (
            <button key={s.value} type="button" className="op-check flag-symptom" onClick={() => setSymptom(s.value)}>
              <Icon name={s.icon} size={24} />
              <span className="flag-symptom__text"><span>{SYMPTOM_LABEL[s.value]}</span><span className="small muted">{s.hint}</span></span>
            </button>
          ))}
        </div>
      </div>
    );
  }

  // 3. Photo
  if (!photo) {
    return (
      <div className="stack">
        {head(3, "Take a photo of the problem", () => setSymptom(null))}
        <span className="small muted">{label} · {SYMPTOM_LABEL[symptom]}</span>
        <PhotoCapture label="Take photo" onPhoto={(p) => setPhoto(p.dataUrl)} />
      </div>
    );
  }

  // 4. Voice-note and send
  const playbook = PLAYBOOKS.find((p) => p.symptom === symptom)!;
  const send = async () => {
    setSaving(true);
    const r = demo.flagProblem({ label, symptom, photoUrl: photo, voice });
    try { await r.saved; } finally { setSaving(false); }
    setSent(r);
  };
  return (
    <div className="stack">
      {head(4, "Say what you see", () => setPhoto(null))}
      <span className="small muted">{label} · {SYMPTOM_LABEL[symptom]}. Likely cause: {playbook.likelyCause.en}.</span>
      <img className="op-photo op-photo--small" src={photo} alt="Your photo of the problem" />
      <VoiceRecorder value={voice} onChange={setVoice} />
      {symptom === "other" && !voice && <p className="small muted">For "Something else", a voice-note helps your supervisor understand.</p>}
      <Button size="lg" block icon="flag" disabled={saving} onClick={() => void send()}>{saving ? "Saving…" : "Send to supervisor"}</Button>
    </div>
  );
}
