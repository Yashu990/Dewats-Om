import { useNavigate, useParams, Link } from "react-router";
import { Badge, Button, Card, EmptyState } from "../../ui";
import { referenceUrl, REFERENCE_PICTURES } from "../../reference/library";
import {
  CATALOGUE_TASKS, MODULE_LIST, PERFORMER_LABEL, PPE_LABEL, capturedLabel, frequencyLabel, photoLabel, taskByCode,
} from "../../catalogue/catalogue";
import { TaskTable, ruleText } from "./components";

/** Design doc "Task catalogue" / "Seed task list": every task, open to all roles (read-only). */
export function TaskCataloguePage() {
  return (
    <div className="stack">
      <div className="stack-sm">
        <span className="overline">Task catalogue · {CATALOGUE_TASKS.length} seed tasks across {MODULE_LIST.length} module types</span>
        <h1>Task catalogue</h1>
        <p className="muted">What to do on each module, how often, what is captured as proof, and what raises the task early. Open a task for its steps, safety checks and rules.</p>
      </div>
      <TaskTable linkTo={(c) => `/tasks/${c}`} />
    </div>
  );
}

export function TaskDetailPage() {
  const { code = "" } = useParams();
  const navigate = useNavigate();
  const t = taskByCode(code);
  if (!t) return <EmptyState icon="list" title="Task not found" />;
  const pics = t.steps.filter((s) => s.mediaKey);
  return (
    <div className="stack">
      <div><Button variant="ghost" size="sm" icon="back" onClick={() => navigate(-1)}>Back</Button></div>
      <div className="stack-sm">
        <span className="overline">{t.moduleCodes.map((m) => MODULE_LIST.find((x) => x.code === m)?.name.en ?? m).join(" · ")}</span>
        <h1>{t.name.en}</h1>
        <div className="row wrap">
          <Badge>{frequencyLabel(t.frequency)}</Badge>
          <Badge>{t.type === "maintenance" ? "Maintenance" : "Operational"}</Badge>
          <Badge tone={t.performer === "service_provider" ? "accent" : "neutral"}>{PERFORMER_LABEL[t.performer]}</Badge>
          <Badge>{photoLabel(t)}</Badge>
        </div>
      </div>

      <div className="cols">
        <div className="stack">
          <h2>Steps</h2>
          {t.steps.length === 0 && <p className="muted small">One step: do the check and record it. Step text and pictures are finalised in the Stage 1 content freeze.</p>}
          {t.steps.map((s) => (
            <Card key={s.order}>
              <div className="row" style={{ alignItems: "flex-start" }}>
                <Badge tone="accent">{s.order}</Badge>
                <div className="stack-sm" style={{ flex: 1 }}>
                  <span>{s.text.en}</span>
                  {s.mediaKey && (
                    <Link to={`/help/pictures/${s.mediaKey}`}>
                      <img className="task-step__pic" src={referenceUrl(s.mediaKey)} alt={REFERENCE_PICTURES.find((p) => p.key === s.mediaKey)?.title ?? ""} loading="lazy" />
                    </Link>
                  )}
                </div>
              </div>
            </Card>
          ))}
          {pics.length === 0 && <p className="caption">No manual picture yet: the module's site photo is shown until CDD adds one.</p>}
        </div>

        <div className="stack">
          <h2>Safety gate</h2>
          <Card>
            <dl className="kv">
              <dt>Protective gear</dt><dd>{t.ppe.map((p) => PPE_LABEL[p] ?? p).join(", ") || "—"}</dd>
              <dt>Must confirm</dt><dd>{t.preconditions.map((p) => p.en).join("; ") || "—"}</dd>
              <dt>Precautions</dt><dd>{t.precautions.map((p) => p.en).join("; ") || "—"}</dd>
            </dl>
          </Card>
          <h2>Evidence</h2>
          <Card>
            <dl className="kv">
              <dt>QR scan</dt><dd>The module's placard</dd>
              <dt>Photo</dt><dd>{photoLabel(t)}, with time and GPS</dd>
              <dt>Captured</dt><dd>{capturedLabel(t)}</dd>
              <dt>Voice-note</dt><dd>{t.evidence.voiceNoteAllowed ? "Allowed, transcribed automatically" : "No"}</dd>
            </dl>
          </Card>
          <h2>Rules</h2>
          <Card>
            {t.rules.length === 0 ? <p className="muted small">No reading rule on this task.</p> : (
              <ul className="rule-list">
                {t.rules.map((r) => { const x = ruleText(t, r); return <li key={r.code}><strong>When {x.when}</strong>{x.then.map((a) => <span key={a}>→ {a}</span>)}</li>; })}
              </ul>
            )}
            {t.raisedEarlyWhen && <p className="small" style={{ marginTop: "var(--space-3)" }}><strong>Raised early when:</strong> {t.raisedEarlyWhen.en}</p>}
          </Card>
        </div>
      </div>
    </div>
  );
}
