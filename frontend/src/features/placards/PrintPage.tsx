import { grantFor } from "@dewats/contracts";
import QRCode from "qrcode";
import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { Banner, Button, EmptyState } from "../../ui";
import { SYSTEMS, systemsFor } from "../../demo/data";
import { MODULES } from "../../reference/library";
import { useSession } from "../auth/session";
import { placardsFor } from "./placards";
import "./camera.css";

/** A QR code drawn as SVG (sharp when printed). Error correction "M" survives some dirt and scratches. */
function QrSvg({ text }: { text: string }) {
  const [svg, setSvg] = useState("");
  useEffect(() => {
    void QRCode.toString(text, { type: "svg", errorCorrectionLevel: "M", margin: 1, color: { dark: "#1C1917", light: "#FAFAF9" } }).then(setSvg);
  }, [text]);
  // SVG markup produced by the qrcode library from our own placard text, not user input.
  return <div className="placard__qr" dangerouslySetInnerHTML={{ __html: svg }} />;
}

/** Sidebar "QR placards": every system in the user's area, with a print link per system. */
export function PlacardsIndexPage() {
  const { user } = useSession();
  const role = user!.role;
  const systems = systemsFor(role);
  return (
    <div className="stack">
      <div className="stack-sm">
        <span className="overline">Onboarding · walk-through</span>
        <h1>QR placards</h1>
        <p className="muted">Pick a system to print its placards: one per module plus one for the site gate.</p>
      </div>
      <div className="table-wrap">
        <table className="table">
          <thead><tr><th>Site</th><th className="num">Placards</th><th></th></tr></thead>
          <tbody>
            {systems.map((s) => {
              const n = placardsFor(s.id).length;
              const allowed = grantFor("placards.print", { role, systemPastSupport: new Date(s.supportEndsOn) < new Date() }) !== null;
              return (
                <tr key={s.id}>
                  <td><span className="strong">{s.siteCode}</span><div className="caption">{s.name}</div></td>
                  <td className="num">{n || "Not built yet"}</td>
                  <td className="num">
                    {allowed && n > 0
                      ? <Link to={`/systems/${s.id}/placards`} className="btn btn--secondary btn--sm">Open and print</Link>
                      : !allowed ? <span className="caption">Support period ended</span>
                      : grantFor("system.register", { role }) ? <Link to={`/onboarding?system=${s.id}`} className="btn btn--secondary btn--sm">Build the module train</Link>
                      : <span className="caption">CDD builds the module train first</span>}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/** Design doc: "print one QR placard per module instance plus one SITE placard for the gate". */
export function PlacardPrintPage() {
  const { id = "" } = useParams();
  const navigate = useNavigate();
  const { user } = useSession();
  const s = SYSTEMS.find((x) => x.id === id && systemsFor(user!.role).includes(x));
  if (!s) return <EmptyState icon="modules" title="System not found or not in your area" />;
  const pastSupport = new Date(s.supportEndsOn) < new Date();
  if (!grantFor("placards.print", { role: user!.role, systemPastSupport: pastSupport })) {
    return <EmptyState icon="lock" title="You cannot print placards for this system" />;
  }
  const placards = placardsFor(s.id);
  return (
    <div className="stack">
      <div className="row wrap no-print" style={{ justifyContent: "space-between" }}>
        <Button variant="ghost" size="sm" icon="back" onClick={() => navigate(-1)}>Back</Button>
        <Button icon="file" onClick={() => window.print()} disabled={!placards.length}>Print placards</Button>
      </div>
      <div className="stack-sm no-print">
        <span className="overline">{s.siteCode} · {s.name}</span>
        <h1>QR placards</h1>
        <p className="muted">
          One placard per module plus one for the site gate. Print on weatherproof label stock. At the walk-through the supervisor fixes
          each placard on its module and scans it. Each code is signed, so it cannot be typed up, guessed or reused at another site.
          Reprint at any time.
        </p>
      </div>
      {placards.length === 0 ? (
        <Banner>Placards are made once the system's module train is built in onboarding. The demo has placards for KA-DEMO-0001 and KA-DEMO-0002.</Banner>
      ) : (
        <div className="placards">
          {placards.map((p) => (
            <div key={p.moduleInstanceId} className="placard">
              <span className="placard__label">{p.label}</span>
              <span className="placard__name">{p.code === "SITE" ? "Site gate: site-wide tasks" : MODULES.find((m) => m.code === p.code)?.name}</span>
              <QrSvg text={p.qr} />
              <span className="placard__site">{p.siteCode}</span>
              <span className="placard__foot">Scan with the DEWATS O&amp;M app before doing a task on this module</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
