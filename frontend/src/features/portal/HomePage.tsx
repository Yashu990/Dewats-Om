import { useRef } from "react";
import { Link } from "react-router";
import { Card } from "../../ui";
import { CATALOGUE_TASKS, MODULE_LIST } from "../../catalogue/catalogue";
import { DataEntities } from "../catalogue/components";
import { CountUp, IconCards, PictureViewer, StepTimeline, Track, useRevealOnScroll, type CardItem, type Step, type Stop } from "./visuals";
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

const LOOP: Step[] = [
  { icon: "plus", title: "Register", text: "Each system is registered with its design capacity (KLD) and its chain of modules, inlet to outlet." },
  { icon: "today", title: "Schedule", text: "Each module brings its own O&M tasks; the app schedules them for the operator." },
  { icon: "qr", title: "Work on site", text: "The operator scans the module's QR placard, follows the pictures, and records a photo, readings and a voice-note." },
  { icon: "check", title: "Review", text: "The supervisor compares the photo with the reference picture and accepts it or returns it." },
  { icon: "bell", title: "Escalate", text: "A task not done on time goes up the government hierarchy until someone acts." },
];

const ESCALATION: Stop[] = [
  { tag: "Day 0", icon: "history", title: "Due", text: "Task not done by 18:00 on its due date." },
  { tag: "Day 1", icon: "me", title: "Supervisor", text: "Reminder to the supervisor of the system." },
  { tag: "Day 2", icon: "users", title: "Block / ULB and District", text: "Officials for the area are informed and can act." },
  { tag: "Day 3", icon: "shield", title: "State", text: "State administrators see the task with its full history." },
];

const HANDOVER: Stop[] = [
  { tag: "1", icon: "plus", title: "Onboarding", text: "CDD registers the system, builds its module train and prints the QR placards." },
  { tag: "2", icon: "qr", title: "Walk-through", text: "The supervisor fixes and scans each placard, takes baseline photos and starts monitoring." },
  { tag: "3", icon: "file", title: "Hand-over", text: "Handed over to the Gram Panchayat or urban local body on a recorded date." },
  { tag: "4", icon: "wrench", title: "Support period", text: "CDD supports the system for 12 months by default, with full rights." },
  { tag: "5", icon: "shield", title: "Local ownership", text: "CDD can still view and advise, but no longer changes parameters or closes tasks." },
];

const ROLES: CardItem[] = [
  { icon: "wrench", title: "Operator", text: "Does the scheduled tasks with photos, readings and voice-notes; flags problems; records daily inflow." },
  { icon: "inbox", title: "Supervisor (GP / ULB)", text: "Reviews completed work, answers voice-notes and problem flags, handles escalations on Day 0–1." },
  { icon: "settings", title: "CDD Engineer", text: "Acts on technical alerts, plans desludging and servicing, tunes system parameters." },
  { icon: "users", title: "CDD Admin", text: "Registers systems, owns the task catalogue and reference pictures, manages users." },
  { icon: "dashboard", title: "Block / ULB official", text: "Monitors systems in the block or urban local body; receives escalations from Day 2." },
  { icon: "bell", title: "District administrator", text: "Oversees the district; receives escalations from Day 2 and can override." },
  { icon: "shield", title: "State administrator", text: "Oversees the state; receives escalations from Day 3 and can override." },
];

const PRINCIPLES: CardItem[] = [
  { icon: "qr", title: "Proof at the module", text: "A QR placard on every module confirms the operator is there; photos carry time and location." },
  { icon: "wifiOff", title: "Works without network", text: "Online first, with automatic offline fallback." },
  { icon: "picture", title: "Pictures for every step", text: "Reference pictures from the O&M manual for every module and task, for low-literacy use." },
  { icon: "mic", title: "Voice-notes in the local language", text: "Every voice-note is transcribed, with an English translation." },
  { icon: "history", title: "Complete audit trail", text: "Every completion, override and change is recorded and cannot be edited." },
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
        <div className="gov-section__head reveal">
          <h2 id={`${id}-h`}>{title}</h2>
          {intro && <p className="gov-section__intro">{intro}</p>}
        </div>
        {children}
      </div>
    </section>
  );
}

export function HomePage() {
  const main = useRef<HTMLElement>(null);
  useRevealOnScroll(main);
  return (
    <PortalLayout>
      <main ref={main}>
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
                <li><strong><CountUp to={MODULE_LIST.length} /></strong> module types</li>
                <li><strong><CountUp to={CATALOGUE_TASKS.length} /></strong> maintenance tasks</li>
                <li><strong><CountUp to={REFERENCE_PICTURES.length} /></strong> reference pictures</li>
                <li><strong><CountUp to={ROLES.length} /></strong> user roles</li>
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
          <h3 className="gov-sub reveal">Principles</h3>
          <IconCards items={PRINCIPLES} label="Principles" className="icards--5" />
        </Section>

        <Section id="how" title="How it works" intro="Five steps keep every system cared for. Every step is written to the audit trail.">
          <StepTimeline steps={LOOP} label="How the monitoring system works" />
          <div className="gov-two gov-tracks">
            <div className="reveal">
              <h3 className="gov-sub">When a task is missed</h3>
              <p className="muted small">Escalation counts working days; Sundays are skipped.</p>
              <Track stops={ESCALATION} label="Escalation of a missed task" />
            </div>
            <div className="reveal">
              <h3 className="gov-sub">From construction to local ownership</h3>
              <p className="muted small">How a system moves from CDD to the Gram Panchayat or urban local body.</p>
              <Track stops={HANDOVER} label="From construction to local ownership" />
            </div>
          </div>
        </Section>

        <Section id="roles" title="Who uses it" intro="Each person sees only the systems for their role and area. The same account works on web, Android and iOS.">
          <IconCards items={ROLES} label="Roles" />
        </Section>

        <Section id="pictures" title="Reference pictures"
          intro="From the DEWATS operation and maintenance manual. They are shown with every task, and open on the phone without network. Select a picture to see it larger.">
          <PictureViewer />
        </Section>

        <Section id="data" title="What the system keeps track of"
          intro="The system runs on its own database, hosted in India. Site codes are unique and never reused, so the system can later be linked to the Construction Monitoring app.">
          <DataEntities />
        </Section>

        <Section id="faq" title="Frequently asked questions">
          <div className="gov-faq">
            {FAQ.map((f) => <details key={f.q} className="reveal"><summary>{f.q}</summary><p>{f.a}</p></details>)}
          </div>
        </Section>
      </main>
    </PortalLayout>
  );
}
