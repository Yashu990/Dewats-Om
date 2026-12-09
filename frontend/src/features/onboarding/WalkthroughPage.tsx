import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { Badge, Banner, Button, Card, Chip, EmptyState, Icon } from "../../ui";
import { SYSTEMS, systemsFor } from "../../demo/data";
import { activate, bindPlacard, registrationFor } from "../../demo/registry";
import { MODULES } from "../../reference/library";
import { PhotoCapture, QrScanner, type Photo } from "../placards/Camera";
import { checkScan, PLACARDS, type Placard } from "../placards/placards";
import { MOCK_AUTH } from "../auth/session";
import { PageHead } from "../staff/components";
import { useRole } from "../staff/pages";
import "./onboarding.css";

/**
 * Step 7, on site (design doc "Walk-through and activate"): the supervisor fixes each placard on its
 * module, scans it to prove it is on the right module, and takes a baseline photo. When every placard
 * is done, monitoring is switched on.
 */

const nameOf = (p: Placard) => (p.code === "SITE" ? "Site gate" : MODULES.find((m) => m.code === p.code)?.name ?? p.code);

/** Small copy of the baseline photo for the demo store (localStorage is small). */
function thumbnail(dataUrl: string): Promise<string> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const w = 320, h = Math.round((img.height / img.width) * w);
      const c = document.createElement("canvas"); c.width = w; c.height = h;
      c.getContext("2d")!.drawImage(img, 0, 0, w, h);
      resolve(c.toDataURL("image/jpeg", 0.6));
    };
    img.src = dataUrl;
  });
}

export function WalkthroughPage() {
  const { id = "" } = useParams();
  const role = useRole();
  const navigate = useNavigate();
  const s = SYSTEMS.find((x) => x.id === id && systemsFor(role).includes(x));
  const reg = s && registrationFor(s.id);
  const [bound, setBound] = useState(() => ({ ...(reg?.bound ?? {}) }));
  const [pending, setPending] = useState<Placard | null>(null);
  const [msg, setMsg] = useState<{ tone: "error" | "ok"; text: string } | null>(null);

  if (!s) return <EmptyState icon="modules" title="System not found or not in your area" />;
  if (s.status === "monitoring_active") {
    return (
      <div className="stack">
        <PageHead overline={s.siteCode} title="Walk-through" />
        <Banner>{s.siteCode} is already monitoring. Reprint a placard from QR placards if one is damaged.</Banner>
        <div><Link to={`/systems/${s.id}`} className="btn btn--secondary btn--md">Open {s.siteCode}</Link></div>
      </div>
    );
  }
  if (!reg || reg.placards.length === 0) {
    return (
      <div className="stack">
        <PageHead overline={s.siteCode} title="Walk-through" />
        <Banner>The QR placards for {s.siteCode} are not made yet. The CDD Admin finishes the registration first.</Banner>
        {role === "cdd_admin" && <div><Link to={`/onboarding?system=${s.id}`} className="btn btn--primary btn--md">Finish registration</Link></div>}
      </div>
    );
  }

  const placards = reg.placards;
  const left = placards.filter((p) => !bound[p.label]);

  const onCode = async (text: string) => {
    if (pending) return;
    const r = await checkScan(text, s.siteCode);
    if (!r.ok) { setMsg({ tone: "error", text: r.message }); return; }
    if (bound[r.placard.label]) { setMsg({ tone: "error", text: `${r.placard.label} is already done.` }); return; }
    setMsg({ tone: "ok", text: `${r.placard.label} scanned. Now take the baseline photo.` });
    setPending(r.placard);
  };

  const onPhoto = async (photo: Photo) => {
    if (!pending) return;
    const thumb = await thumbnail(photo.dataUrl);
    bindPlacard(s.id, pending.label, thumb);
    setBound((b) => ({ ...b, [pending.label]: { at: photo.takenAt, photo: thumb } }));
    setMsg({ tone: "ok", text: `${pending.label} done.` });
    setPending(null);
  };

  const finish = () => { activate(s.id); navigate(`/systems/${s.id}`); };

  return (
    <div className="stack">
      <PageHead overline={`${s.siteCode} · ${s.name}`} title="Walk-through and activate"
        intro="Fix each placard on its module, scan it, then take a baseline photo of the module. Monitoring starts when every placard is done." />
      <div className="walk">
        <div className="stack">
          {left.length === 0 ? (
            <Card>
              <div className="stack">
                <div className="row"><Icon name="check" size={24} /><strong>All {placards.length} placards are fixed and scanned.</strong></div>
                <div><Button size="lg" icon="play" onClick={finish}>Activate monitoring</Button></div>
              </div>
            </Card>
          ) : pending ? (
            <div className="stack-sm">
              <h2>Baseline photo · {pending.label}</h2>
              <p className="small muted">{nameOf(pending)}. Take the whole module in the frame; this is the picture later photos are compared with.</p>
              <PhotoCapture label={`Take baseline photo of ${pending.label}`} onPhoto={(p) => void onPhoto(p)} />
              <Button variant="ghost" onClick={() => { setPending(null); setMsg(null); }}>Scan a different placard</Button>
            </div>
          ) : (
            <div className="stack-sm">
              <h2>Scan the next placard</h2>
              <p className="small muted">{left.length} of {placards.length} left. Any order is fine.</p>
              <QrScanner onCode={(t) => void onCode(t)} />
            </div>
          )}
          {msg && (msg.tone === "error" ? <Banner tone="error">{msg.text}</Banner> : <p className="small walk-ok" role="status"><Icon name="check" size={16} />{msg.text}</p>)}
          {MOCK_AUTH && import.meta.env.DEV && !pending && left.length > 0 && (
            <Card>
              <div className="stack-sm">
                <span className="overline">Demo only · not in the real app</span>
                <span className="small muted">No camera here? These run the same check on the real placard codes.</span>
                <div className="row wrap">
                  {left.map((p) => <Chip key={p.label} onClick={() => void onCode(p.qr)}>{p.label}</Chip>)}
                  {PLACARDS.find((p) => p.siteCode !== s.siteCode) && <Chip onClick={() => void onCode(PLACARDS.find((p) => p.siteCode !== s.siteCode)!.qr)}>Placard from another site</Chip>}
                </div>
              </div>
            </Card>
          )}
        </div>
        <div className="stack-sm">
          <div className="row" style={{ justifyContent: "space-between" }}>
            <h2>Placards</h2>
            <Badge tone={left.length ? "warning" : "success"}>{placards.length - left.length} / {placards.length} done</Badge>
          </div>
          <div className="walk-list">
            {placards.map((p) => {
              const b = bound[p.label];
              return (
                <div key={p.label} className={`walk-item${b ? " walk-item--done" : ""}`}>
                  <Badge tone={b ? "success" : "neutral"}>{p.label}</Badge>
                  <span className="small">{nameOf(p)}</span>
                  {b ? <img src={b.photo} alt={`Baseline photo of ${p.label}`} /> : <span className="caption" style={{ marginLeft: "auto" }}>To do</span>}
                </div>
              );
            })}
          </div>
          <Link to={`/systems/${s.id}/placards`} className="small">Reprint placards</Link>
        </div>
      </div>
    </div>
  );
}
