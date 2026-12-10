import { capturedLabel, frequencyLabel, tasksForModule } from "../../catalogue/catalogue";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate, useParams } from "react-router";
import { Badge, Button, Card, Chip, EmptyState, Icon } from "../../ui";
import { MODULES, REFERENCE_PICTURES, referenceUrl, type ReferencePicture } from "../../reference/library";
import { useSession } from "../auth/session";
import { useAdmin } from "../../demo/admin";
import { AddPictureForm, ReplacePicture } from "../staff/admin";
import "./help.css";

const KIND_TONE = { howto: "neutral", healthy: "success", guide: "accent", safety: "warning" } as const;

function PictureCard({ p }: { p: ReferencePicture }) {
  const { t } = useTranslation();
  return (
    <Link to={`/help/pictures/${encodeURIComponent(p.key)}`} className="card card--interactive">
      <div className="card__media"><img src={referenceUrl(p.key)} alt={p.title} loading="lazy" /></div>
      <div className="stack-sm">
        <div className="row wrap">
          <Badge tone={KIND_TONE[p.kind]}>{t(`pictures.kind.${p.kind}`)}</Badge>
          {p.modules.map((m) => <span key={m} className="caption">{m}</span>)}
        </div>
        <h3>{p.title}</h3>
        <p className="small muted">{p.shows}</p>
      </div>
    </Link>
  );
}

export function PicturesPage() {
  const { t } = useTranslation();
  const [module, setModule] = useState<string | null>(null);
  useAdmin();
  const admin = useSession().user?.role === "cdd_admin";
  const [adding, setAdding] = useState(false);
  const [msg, setMsg] = useState("");
  const codes = MODULES.map((m) => m.code).filter((c) => REFERENCE_PICTURES.some((p) => p.modules.includes(c)));
  const shown = module ? REFERENCE_PICTURES.filter((p) => p.modules.includes(module)) : REFERENCE_PICTURES;
  return (
    <div className="stack">
      <div className="stack-sm">
        <h1>{t("pictures.title")}</h1>
        <p className="muted">{t("pictures.intro")}</p>
        {admin && !adding && <div><Button icon="plus" onClick={() => { setAdding(true); setMsg(""); }}>Add picture</Button></div>}
      </div>
      {adding && <AddPictureForm onDone={(m) => { setAdding(false); setMsg(m); }} />}
      {msg && <div className="banner banner--ok" role="status">{msg}</div>}
      <div className="row wrap" role="group" aria-label="Filter by module">
        <Chip active={module === null} onClick={() => setModule(null)}>{t("pictures.all")}</Chip>
        {codes.map((c) => <Chip key={c} active={module === c} onClick={() => setModule(c)}>{c}</Chip>)}
      </div>
      <div className="grid-cards">{shown.map((p) => <PictureCard key={p.key} p={p} />)}</div>
    </div>
  );
}

export function PictureDetail() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { key = "" } = useParams();
  useAdmin();
  const admin = useSession().user?.role === "cdd_admin";
  const p = REFERENCE_PICTURES.find((x) => x.key === key);
  if (!p) return <EmptyState icon="picture" title="Not found" />;
  return (
    <div className="stack">
      <div><Button variant="ghost" size="sm" icon="back" onClick={() => navigate(-1)}>{t("common.back")}</Button></div>
      <div className="row wrap">
        <Badge tone={KIND_TONE[p.kind]}>{t(`pictures.kind.${p.kind}`)}</Badge>
        {p.modules.map((m) => <Link key={m} to={`/modules/${m}`} className="chip">{m}</Link>)}
      </div>
      <h1>{p.title}</h1>
      <p className="muted">{p.shows}</p>
      <figure className="pic-full"><img src={referenceUrl(p.key)} alt={p.title} /></figure>
      {admin && <ReplacePicture pictureKey={p.key} title={p.title} />}
      <Card>
        <p className="overline">{t("pictures.usedIn")}</p>
        <ul className="pic-uses">{p.usedIn.map((u) => <li key={u}>{u}</li>)}</ul>
      </Card>
    </div>
  );
}

export function ModulesPage() {
  const { t } = useTranslation();
  return (
    <div className="stack">
      <div className="stack-sm">
        <h1>{t("nav.modules")}</h1>
        <p className="muted">{t("operator.modulesIntro")}</p>
      </div>
      <div className="grid-cards">
        {MODULES.map((m) => {
          const pic = REFERENCE_PICTURES.find((p) => p.modules.includes(m.code) && (p.kind === "guide" || p.kind === "healthy"))
            ?? REFERENCE_PICTURES.find((p) => p.modules.includes(m.code));
          return (
            <Link key={m.code} to={`/modules/${m.code}`} className="card card--interactive">
              <div className="card__media">
                {pic ? <img src={referenceUrl(pic.key)} alt="" loading="lazy" /> : <Icon name="modules" size={40} />}
              </div>
              <div className="stack-sm">
                <span className="overline">{m.code} · {m.stage}</span>
                <h3>{m.name}</h3>
                <span className="caption">{tasksForModule(m.code).length} tasks{m.subAssets.length ? ` · ${m.subAssets.join(", ")}` : ""}</span>
              </div>
            </Link>
          );
        })}
      </div>
    </div>
  );
}

export function ModuleDetail() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { code = "" } = useParams();
  const m = MODULES.find((x) => x.code === code);
  if (!m) return <EmptyState icon="modules" title="Not found" />;
  const pics = REFERENCE_PICTURES.filter((p) => p.modules.includes(m.code));
  const tasks = tasksForModule(m.code);
  return (
    <div className="stack">
      <div><Button variant="ghost" size="sm" icon="back" onClick={() => navigate(-1)}>{t("common.back")}</Button></div>
      <span className="overline">{m.code} · {m.stage}</span>
      <h1>{m.name}</h1>
      {m.subAssets.length > 0 && <p className="small muted">Sub-assets: {m.subAssets.join(", ")}</p>}
      <h2>Tasks on this module</h2>
      {tasks.length === 0 ? <p className="muted small">No seed task for this module type.</p> : (
        <div className="list">
          {tasks.map((task) => (
            <Link key={task.code} to={`/tasks/${task.code}`} className="card card--interactive">
              <div className="row wrap" style={{ justifyContent: "space-between" }}>
                <strong>{task.name.en}</strong>
                <Badge>{frequencyLabel(task.frequency)}</Badge>
              </div>
              <span className="small muted">{capturedLabel(task)}</span>
            </Link>
          ))}
        </div>
      )}
      <h2>Reference pictures</h2>
      {pics.length ? (
        <div className="grid-cards">{pics.map((p) => <PictureCard key={p.key} p={p} />)}</div>
      ) : (
        // Design doc: tasks without a manual picture show the module's site photo until CDD adds one.
        <EmptyState icon="picture" title="No reference picture yet">
          <p className="small">The site photo taken at the walk-through is shown here until CDD adds a picture.</p>
        </EmptyState>
      )}
    </div>
  );
}

export function HelpPage() {
  const { t } = useTranslation();
  return (
    <div className="stack">
      <h1>{t("help.title")}</h1>
      <Card selected>
        <div className="stack-sm">
          <div className="row"><Icon name="shield" /><h2>{t("help.safetyTitle")}</h2></div>
          <p>{t("help.safetyRules")}</p>
        </div>
      </Card>
      <figure className="pic-full"><img src={referenceUrl("SAFETY")} alt={t("help.safetyTitle")} /></figure>
      <Link to="/help/pictures" className="btn btn--secondary btn--lg btn--block"><Icon name="picture" />{t("help.picturesLink")}</Link>
    </div>
  );
}
