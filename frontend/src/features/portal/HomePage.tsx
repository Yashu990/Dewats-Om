import { Link } from "react-router";
import { Card } from "../../ui";
import { CATALOGUE_TASKS, MODULE_LIST } from "../../catalogue/catalogue";
import { DataEntities, ReferenceGallery } from "../catalogue/components";
import { REFERENCE_PICTURES } from "../../reference/library";
import { FeatureCarousel, type Feature } from "./FeatureCarousel";
import { PortalLayout } from "./PortalLayout";
import { SITE } from "./site";

/**
 * Public home page, government-website style (GIGW 3.0): hero banner, sign-in and notices, the nine
 * features (client artwork in /public/home), then the programme described plainly from the design document v3.
 */

/** Notices are published by the owning department; none yet. */
const NOTICES: { date: string; text: string; href?: string }[] = [];

/** Client artwork; the text in each picture is repeated in its alt text for screen readers. */
const FEATURES: Feature[] = [
  { src: "onboarding", w: 1012, h: 496, title: "System onboarding", text: "Register treatment plants, set capacity (KLD) and configure module trains." },
  { src: "tasks", w: 1010, h: 496, title: "O&M task management", text: "Pre-defined and configurable O&M tasks for each module with frequency and guidance." },
  { src: "qr", w: 1014, h: 496, title: "QR-based on-site verification", text: "Scan module QR placards to open tasks and confirm on-site presence." },
  { src: "evidence", w: 1012, h: 438, title: "Photo and voice evidence", text: "Capture task evidence with photos and voice-notes, automatically transcribed to text." },
  { src: "mode", w: 1010, h: 438, title: "Operating mode and rules", text: "Automatically set operating mode from load and trigger emergency tasks based on rules." },
  { src: "alerts", w: 1014, h: 438, title: "Alerts and escalation", text: "Auto alerts for missed tasks and rule breaches with a clear Day 0–2 escalation flow (in-app and WhatsApp)." },
  { src: "dashboards", w: 1012, h: 494, title: "Role-based dashboards", text: "Real-time view of systems, task completion, alerts and compliance for every role." },
  { src: "lab", w: 1010, h: 494, title: "Lab report repository", text: "Upload and store lab reports (BOD, COD, TSS, etc.) with history and downloads." },
  { src: "offline", w: 1014, h: 494, title: "Online and offline operation", text: "Capture data online and continue offline at the site; records sync automatically when back online." },
];

const LOOP: { title: string; text: string }[] = [
  { title: "Registration", text: "Each treatment system is registered with its design capacity (KLD) and its chain of modules, from inlet to outlet." },
  { title: "Scheduling", text: "Each module brings its own operation and maintenance tasks; the app schedules them for the operator." },
  { title: "Work on site", text: "The operator scans the module's QR placard, follows the reference pictures, and records a photo, readings and an optional voice-note." },
  { title: "Review", text: "The supervisor compares the photo with the reference picture and accepts it or returns it with a comment." },
  { title: "Escalation", text: "A task not done on time is escalated up the government hierarchy until someone acts." },
];

const ESCALATION: [string, string, string][] = [
  ["Day 0", "Due", "Task not done by 18:00 on its due date."],
  ["Day 1", "Supervisor", "Reminder to the supervisor of the system."],
  ["Day 2", "Block / ULB and District", "Officials for the area are informed and can act."],
  ["Day 3", "State", "State administrators see the task with its full history."],
];

const ROLES: [string, string][] = [
  ["Operator", "Does the scheduled tasks with photos, readings and voice-notes; flags problems; records daily inflow."],
  ["Supervisor (GP / ULB)", "Reviews completed work, answers voice-notes and problem flags, handles escalations on Day 0–1, does the site walk-through."],
  ["CDD Engineer", "Acts on technical alerts, plans desludging and servicing, tunes system parameters, supports hand-over."],
  ["CDD Admin", "Registers systems, owns the task catalogue and reference pictures, manages users, records hand-over."],
  ["Block / ULB official", "Monitors systems in the block or urban local body; receives escalations from Day 2."],
  ["District administrator", "Oversees the district; receives escalations from Day 2 and can override."],
  ["State administrator", "Oversees the state; receives escalations from Day 3 and can override."],
];

const HANDOVER: [string, string][] = [
  ["Onboarding", "CDD registers the system, builds its module train and prints the QR placards."],
  ["Walk-through", "The supervisor fixes and scans each placard, takes baseline photos and starts monitoring."],
  ["Hand-over", "The system is handed over to the Gram Panchayat or urban local body on a recorded date."],
  ["Support period", "CDD supports the system for 12 months by default, with full rights."],
  ["Local ownership", "After the support period, CDD can view and advise but cannot change parameters or close tasks."],
];

const FAQ: { q: string; a: string }[] = [
  { q: "Who can use the monitoring app?", a: "Only people registered for the programme by the CDD Admin: operators, supervisors, CDD staff and officials of the area. Members of the public can read these pages but cannot sign in." },
  { q: "Does it work without internet?", a: "Yes. The app works online first and falls back to offline automatically. Work done without network is saved on the phone and sent when the network returns." },
  { q: "How does someone sign in?", a: "With their registered mobile number and a one-time SMS code, once. After that a 4-digit PIN opens the app on that phone. After 5 wrong PIN attempts the SMS code is needed again; the CDD Admin can also reset a PIN." },
  { q: "What if a QR placard is damaged or missing?", a: "The operator asks the supervisor for an override, valid for the rest of the day, and a task to replace the placard is raised." },
  { q: "Does the app judge lab reports?", a: "No. Lab reports are stored and shown with their sampling points. The app never scores a report or links it to an operator's task; it only reminds when a report is overdue." },
  { q: "In which languages is it available?", a: "Kannada and English. More state languages can be added later as configuration." },
];

function Section({ id, title, intro, children }: { id: string; title: string; intro?: string; children: React.ReactNode }) {
  return (
    <section id={id} className="gov-section" aria-labelledby={`${id}-h`}>
      <div className="portal__wrap">
        <h2 id={`${id}-h`}>{title}</h2>
        {intro && <p className="gov-section__intro">{intro}</p>}
        {children}
      </div>
    </section>
  );
}

export function HomePage() {
  return (
    <PortalLayout>
      <main>
        <section className="gov-hero" aria-labelledby="intro-h">
          <picture>
            <source media="(max-width: 767px)" srcSet="/home/hero-phone.webp" type="image/webp" />
            <source srcSet="/home/hero-1440.webp 1440w, /home/hero-2400.webp 2400w" sizes="100vw" type="image/webp" />
            <img className="gov-hero__img" src="/home/hero-1600.jpg" alt="" width={2400} height={431} fetchPriority="high" />
          </picture>
          {/* The banner carries this text on wide screens; on phones it is shown under the photo. */}
          <div className="portal__wrap gov-hero__text">
            <h1 id="intro-h">Digital O&amp;M Monitoring for Decentralized Wastewater Treatment Systems</h1>
            <p>Plan · Operate · Maintain · Monitor · Comply</p>
          </div>
        </section>

        <section className="gov-intro" aria-label="About this website">
          <div className="portal__wrap gov-intro__in">
            <div>
              <p className="gov-intro__lead">
                This system schedules the maintenance tasks of every decentralised wastewater treatment plant in the programme,
                guides operators through each task with pictures from the O&amp;M manual, keeps photo evidence of the work,
                and escalates any task not done on time up the government hierarchy.
              </p>
              <ul className="gov-facts">
                <li><strong>{MODULE_LIST.length}</strong> module types</li>
                <li><strong>{CATALOGUE_TASKS.length}</strong> maintenance tasks</li>
                <li><strong>{REFERENCE_PICTURES.length}</strong> reference pictures</li>
                <li><strong>7</strong> user roles</li>
              </ul>
            </div>
            <div className="gov-side">
              <Card className="gov-panel" aria-labelledby="notices-h">
                <h2 id="notices-h">Notices</h2>
                {NOTICES.length === 0
                  ? <p className="small muted">No notices at present.</p>
                  : <ul>{NOTICES.map((n) => <li key={n.text}><span className="caption">{n.date}</span> {n.href ? <a href={n.href}>{n.text}</a> : n.text}</li>)}</ul>}
              </Card>
              <Card className="gov-panel" aria-labelledby="help-h">
                <h2 id="help-h">Help desk</h2>
                <p className="small muted">Programme staff with a problem in the app should first contact their supervisor or CDD Admin.</p>
                <ul className="gov-panel__links">
                  <li><Link to="/policies/help">Help and installing the app</Link></li>
                  <li><Link to="/policies/contact">Contact us</Link></li>
                  <li><Link to="/policies/feedback">Feedback</Link></li>
                </ul>
              </Card>
            </div>
          </div>
        </section>

        <Section id="features" title="What the system does"
          intro="One app for the whole life of a treatment system: from registering it, through daily work on site, to the dashboards officials use to follow up.">
          <FeatureCarousel items={FEATURES} />
        </Section>

        <Section id="about" title="About the programme"
          intro="Decentralised wastewater treatment systems (DEWATS) and greywater systems need little energy and few machines, but they do need regular, simple care. Where that care stops, a system fails slowly: chambers fill with sludge, outlets turn bad, and nobody notices until it overflows.">
          <div className="gov-two">
            <div>
              <h3>What the monitoring system does</h3>
              <ol className="gov-steps">
                {LOOP.map((l) => <li key={l.title}><strong>{l.title}</strong>{l.text}</li>)}
              </ol>
            </div>
            <div>
              <h3>Principles</h3>
              <ul className="gov-steps">
                <li><strong>Proof at the module</strong>A QR placard on every module confirms the operator is at that module; photos carry time and location.</li>
                <li><strong>Works without network</strong>Online first, with automatic offline fallback.</li>
                <li><strong>Pictures for every step</strong>Reference pictures from the O&amp;M manual for every module and task, for low-literacy use.</li>
                <li><strong>Voice-notes in the local language</strong>Every voice-note is transcribed, with an English translation.</li>
                <li><strong>Complete audit trail</strong>Every completion, override and change is recorded and cannot be edited.</li>
              </ul>
            </div>
          </div>
        </Section>

        <Section id="how" title="How it works" intro="Missed tasks are escalated in working days, with Sundays skipped. Every step is written to the audit trail.">
          <div className="gov-two">
            <div className="gov-table-wrap">
              <table className="gov-table">
                <caption className="caption" style={{ textAlign: "left", paddingBottom: "var(--space-2)" }}>Escalation of a missed task</caption>
                <thead><tr><th scope="col">When</th><th scope="col">Who is informed</th><th scope="col">What happens</th></tr></thead>
                <tbody>{ESCALATION.map(([d, w, t]) => <tr key={d}><td>{d}</td><td>{w}</td><td>{t}</td></tr>)}</tbody>
              </table>
            </div>
            <div className="gov-table-wrap">
              <table className="gov-table">
                <caption className="caption" style={{ textAlign: "left", paddingBottom: "var(--space-2)" }}>From construction to local ownership</caption>
                <thead><tr><th scope="col">Stage</th><th scope="col">What happens</th></tr></thead>
                <tbody>{HANDOVER.map(([s, t]) => <tr key={s}><td>{s}</td><td>{t}</td></tr>)}</tbody>
              </table>
            </div>
          </div>
        </Section>

        <Section id="roles" title="Who uses it" intro="Each person sees only the systems for their role and area. The same account works on web, Android and iOS.">
          <div className="gov-table-wrap">
            <table className="gov-table">
              <thead><tr><th scope="col">Role</th><th scope="col">Responsibilities in the app</th></tr></thead>
              <tbody>{ROLES.map(([r, t]) => <tr key={r}><th scope="row">{r}</th><td>{t}</td></tr>)}</tbody>
            </table>
          </div>
        </Section>

        <Section id="pictures" title="Reference pictures"
          intro="From the DEWATS operation and maintenance manual. They are shown with every task, and open on the phone without network.">
          <ReferenceGallery />
        </Section>

        <Section id="data" title="What the system keeps track of"
          intro="The system runs on its own database, hosted in India. Site codes are unique and never reused, so the system can later be linked to the Construction Monitoring app.">
          <DataEntities />
        </Section>

        <Section id="faq" title="Frequently asked questions">
          <div className="gov-faq">
            {FAQ.map((f) => <details key={f.q}><summary>{f.q}</summary><p>{f.a}</p></details>)}
          </div>
        </Section>
      </main>
    </PortalLayout>
  );
}
