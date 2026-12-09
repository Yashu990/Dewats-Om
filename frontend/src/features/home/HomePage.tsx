import { useState } from "react";
import { Link } from "react-router";
import { Icon, type IconName } from "../../ui";
import { referenceUrl } from "../../reference/library";
import { useSession } from "../auth/session";
import { CATALOGUE_TASKS, MODULE_LIST } from "../../catalogue/catalogue";
import { DataEntities, ModuleTaxonomy, ReferenceGallery, TaskTable } from "../catalogue/components";
import "./home.css";

/**
 * Public home page: what the app is, why it exists and who uses it.
 * Every claim follows the design doc v3 (purpose, roles, escalation, hand-over, offline, QR, languages).
 * Staff screenshots in /public/home are real screens of this app with demo data.
 */

const PROBLEMS: { icon: IconName; title: string; text: string }[] = [
  { icon: "alert", title: "Tasks get missed, quietly", text: "Skimming, screen cleaning and sludge checks are small jobs that are easy to skip. Nobody notices until a chamber overflows or the outlet turns bad." },
  { icon: "picture", title: "No proof of what was done", text: "Without photos and readings, a supervisor cannot tell whether work was done properly, or help an operator who is stuck." },
  { icon: "users", title: "Problems climb too slowly", text: "When something breaks, it can take weeks to reach the person who can fix or fund it. Plants built with care slowly stop working." },
];

const LOOP: { icon: IconName; title: string; text: string }[] = [
  { icon: "plus", title: "Register the system", text: "Design capacity in KLD and the chain of modules, inlet to outlet." },
  { icon: "list", title: "Tasks are scheduled", text: "Each module brings its own daily, weekly, monthly and yearly tasks." },
  { icon: "check", title: "Operator does the work", text: "Scan the module's QR placard, follow the picture, add photo and reading." },
  { icon: "users", title: "Supervisor reviews", text: "Photo beside the reference picture: accept, or return with a comment." },
  { icon: "alert", title: "Missed tasks escalate", text: "Late work goes up: supervisor, Block / ULB and District, then State." },
];

const TRAIN: { code: string; name: string; pic?: string }[] = [
  { code: "GT", name: "Grease trap", pic: "GT.CLEANING" },
  { code: "SCR", name: "Screen", pic: "SCR.CLEAN" },
  { code: "SET", name: "Settler", pic: "GUIDE.SET" },
  { code: "ABR", name: "Baffled reactor", pic: "GUIDE.ABR" },
  { code: "AF", name: "Anaerobic filter", pic: "GUIDE.AF" },
  { code: "PGF", name: "Planted gravel filter", pic: "GUIDE.PGF" },
  { code: "CT", name: "Collection tank" },
];

const TASK_STEPS: { icon: IconName; title: string; text: string }[] = [
  { icon: "shield", title: "Scan the placard", text: "The QR label on the module opens its tasks and proves the operator is there." },
  { icon: "lock", title: "Safety first", text: "Protective gear and safety rules are confirmed before a chamber is opened." },
  { icon: "picture", title: "Follow the picture", text: "The manual's reference picture shows the right way and a healthy module." },
  { icon: "file", title: "Photo and reading", text: "Photo with time and location; a reading such as sludge depth, or a voice-note." },
  { icon: "wifiOff", title: "Saved, then sent", text: "No signal? It is kept on the phone and sent automatically later." },
];

const TIERS: { day: string; who: string; text: string }[] = [
  { day: "Day 0", who: "Due", text: "Task not done by 18:00 on its due date." },
  { day: "Day 1", who: "Supervisor", text: "Reminder to the supervisor of the system." },
  { day: "Day 2", who: "Block / ULB and District", text: "Officials for the area are told and can act." },
  { day: "Day 3", who: "State", text: "State administrators see it, with the full history." },
];

type RoleTab = { id: string; label: string; title: string; points: string[]; shot?: string; caption?: string };
const ROLE_TABS: RoleTab[] = [
  { id: "operator", label: "Operator", title: "Today's tasks, one site, big buttons",
    points: ["Scheduled tasks for each module, in order", "Photo, reading or voice-note as proof", "Flag a problem in two taps", "Works offline; Kannada and English"] },
  { id: "supervisor", label: "Supervisor", title: "Are tasks happening on my systems?", shot: "supervisor", caption: "Supervisor · Dashboard",
    points: ["Overdue tasks and the Day 0–1 escalation queue", "Review: operator photo beside the reference picture", "Inbox of voice-notes, transcribed with English translation", "Walk-through to activate a system; lab report upload"] },
  { id: "engineer", label: "CDD Engineer", title: "Is each plant performing?", shot: "engineer", caption: "CDD Engineer · Dashboard",
    points: ["Technical alerts: sludge, filter pressure, unusual flow, pumps, UV", "Desludging and servicing planned 30 days ahead", "Tune per-system parameters", "Propose catalogue changes to the CDD Admin"] },
  { id: "admin", label: "CDD Admin", title: "Set up the programme", shot: "admin", caption: "CDD Admin · Dashboard",
    points: ["Register systems and build their module train", "Own the task catalogue and reference pictures", "Users, roles, areas and PIN resets", "Hand-over, support period, templates, audit and export"] },
  { id: "officials", label: "Block · District · State", title: "Oversight for the whole area", shot: "official", caption: "District administrator · Dashboard",
    points: ["Only the systems in your jurisdiction", "Escalations from Day 2 (Block / ULB, District) or Day 3 (State)", "Compliance, problems acted on, reporting gaps", "District and State can override; Block / ULB monitors"] },
];

const FEATURES: { icon: IconName; title: string; text: string }[] = [
  { icon: "wifiOff", title: "Works without network", text: "Online first, with automatic offline fallback. Nothing is lost when the signal drops." },
  { icon: "picture", title: "A picture for every step", text: "Reference pictures from the O&M manual for every module and task." },
  { icon: "play", title: "Voice-notes, transcribed", text: "Speak instead of type. Every voice-note becomes text, with an English translation." },
  { icon: "shield", title: "Proof at the module", text: "QR placards on each module; photos carry time and location." },
  { icon: "phone", title: "Web, Android and iOS", text: "One account on any device. What you see depends on your role." },
  { icon: "book", title: "Kannada and English", text: "Simple screens and large buttons for low-literacy use." },
  { icon: "bell", title: "Alerts from readings", text: "Rules on readings raise tasks or alerts, such as sludge above its limit." },
  { icon: "list", title: "Complete audit trail", text: "Every completion, override and change is recorded and cannot be edited." },
];

const HANDOVER: { title: string; text: string }[] = [
  { title: "Onboarding", text: "CDD registers the system, builds its train, prints QR placards." },
  { title: "Walk-through", text: "Supervisor scans each placard, takes baseline photos, sets Monitoring Active." },
  { title: "Hand-over", text: "The plant is handed to the GP / ULB on a recorded date." },
  { title: "CDD support", text: "12 months by default, extendable. CDD keeps full rights." },
  { title: "GP / ULB owns it", text: "CDD becomes view-only: dashboards, alerts and advice, no changes." },
];

const FAQ: { q: string; a: string }[] = [
  { q: "Does it work without internet?", a: "Yes. The app works online first and falls back to offline automatically. Tasks, pictures and help open without a signal, and work done offline is sent when the phone reconnects." },
  { q: "How does someone sign in?", a: "With their phone number and a one-time SMS code, once. After that a 4-digit PIN opens the app on that phone. After 5 wrong PIN attempts the SMS code is needed again; the CDD Admin can also reset a PIN." },
  { q: "What if a QR placard is damaged or missing?", a: "The operator can still do the task by overriding the scan for the rest of the day. The supervisor is told, and a task to replace the placard is raised." },
  { q: "Will the app stop an operator who is not at the site?", a: "No. Location checking is optional and loose. When it is switched on, work logged outside the site is flagged to the supervisor, never blocked." },
  { q: "Does the app pass or fail lab reports?", a: "No. Lab reports are stored and shown with their sampling points. The app never scores a report or links it to an operator's task. It only reminds when a report is overdue." },
  { q: "Who decides which tasks a plant gets?", a: "Each module type brings its tasks from the catalogue, owned by the CDD Admin. The CDD Engineer proposes changes, and a task can be switched off or its frequency changed for one system." },
  { q: "What happens when CDD's support period ends?", a: "The GP / ULB supervisor and officials own the system. CDD staff can still see dashboards, alerts and lab reports and give advice, but cannot change parameters, close tasks or override." },
];

/** Operator phone view, drawn in HTML (the live screen is empty until a site syncs). */
function PhoneMock() {
  const tasks = [
    { t: "Inspect grease / scum layer", m: "GT-1 · Grease trap", pic: "GT.SKIM", s: "due" as const },
    { t: "Measure sludge level", m: "SET-1 · Settler", pic: "SLUDGE.STICK", s: "done" as const },
    { t: "Lift screen and remove solids", m: "SCR-1 · Screen", pic: "SCR.RAKE", s: "late" as const },
    { t: "Check swivel-pipe level", m: "PGF-1 · Gravel filter", pic: "PGF.SWIVEL", s: "due" as const },
  ];
  const label = { due: "Due today", done: "Done · sent", late: "1 day late" };
  return (
    <div className="phone" aria-label="Operator's phone: today's tasks">
      <div className="phone__bar"><span className="phone__brand">DEWATS O&amp;M</span><span className="phone__site">KA-DEMO-0001</span></div>
      <div className="phone__body">
        <strong className="phone__title">Today</strong>
        <span className="phone__sub">3 to do · 1 done</span>
        {tasks.map((x) => (
          <div key={x.t} className={`phone__task phone__task--${x.s}`}>
            <img src={referenceUrl(x.pic)} alt="" />
            <div><b>{x.t}</b><span>{x.m}</span><em>{label[x.s]}</em></div>
          </div>
        ))}
        <div className="phone__scan"><Icon name="shield" size={18} />Scan module QR</div>
      </div>
      <div className="phone__tabs">
        {(["today", "modules", "flag", "me"] as IconName[]).map((i) => <span key={i} className={i === "today" ? "on" : ""}><Icon name={i} size={18} /></span>)}
      </div>
    </div>
  );
}

function Frame({ shot, caption }: { shot: string; caption: string }) {
  return (
    <figure className="frame">
      <figcaption className="frame__bar">{caption}</figcaption>
      <img src={`/home/${shot}.jpg`} alt={`${caption} screen`} loading="lazy" />
    </figure>
  );
}

function Head({ over, title, intro }: { over: string; title: string; intro?: string }) {
  return (
    <div className="home__head">
      <p className="overline">{over}</p>
      <h2 className="home__h2">{title}</h2>
      {intro && <p className="home__intro">{intro}</p>}
    </div>
  );
}

export function HomePage() {
  const { status } = useSession();
  const signedIn = status === "unlocked";
  const cta = signedIn ? { to: "/", label: "Open the app" } : { to: "/sign-in", label: "Sign in" };
  const [tab, setTab] = useState(ROLE_TABS[1]!.id);
  const role = ROLE_TABS.find((r) => r.id === tab)!;

  return (
    <div className="home">
      <header className="home__nav">
        <div className="home__wrap home__nav-in">
          <a href="#top" className="home__brand">DEWATS O&amp;M</a>
          <nav className="home__links">
            <a href="#how">How it works</a><a href="#modules">Modules</a><a href="#tasks">Tasks</a><a href="#pictures">Pictures</a><a href="#screens">Screens</a><a href="#faq">FAQ</a>
          </nav>
          <Link to={cta.to} className="btn btn--secondary btn--sm">{cta.label}</Link>
        </div>
      </header>

      {/* Hero */}
      <section className="home__hero" id="top">
        <div className="home__wrap home__hero-in">
          <div className="home__hero-text">
            <p className="overline">DEWATS and greywater systems · Operation and maintenance</p>
            <h1 className="home__title">Keep every treatment plant working, every day.</h1>
            <p className="home__lead">
              The O&amp;M Monitoring App schedules the maintenance tasks of every decentralised wastewater plant,
              guides the operator through each one with pictures from the O&amp;M manual, records photo proof,
              and escalates anything missed up the government hierarchy.
            </p>
            <div className="row wrap">
              <Link to={cta.to} className="btn btn--primary btn--lg">{cta.label}<span className="home__arrow"><Icon name="back" size={18} /></span></Link>
              <a href="#how" className="btn btn--secondary btn--lg">See how it works</a>
            </div>
            <ul className="home__pills">
              <li><Icon name="wifiOff" size={16} />Works offline</li>
              <li><Icon name="phone" size={16} />Web, Android, iOS</li>
              <li><Icon name="book" size={16} />Kannada and English</li>
            </ul>
          </div>
          <div className="home__hero-visual">
            <Frame shot="supervisor" caption="Supervisor · Dashboard" />
            <div className="home__hero-phone"><PhoneMock /></div>
          </div>
        </div>
      </section>

      {/* Numbers */}
      <section className="home__stats">
        <div className="home__wrap home__stats-in">
          {[["18", "module types in the taxonomy"], ["33", "maintenance tasks in the catalogue"], ["20", "reference pictures from the manual"], ["7", "roles, each with its own screens"], ["Day 0–3", "escalation, Sundays skipped"]].map(([n, l]) => (
            <div key={l}><strong>{n}</strong><span>{l}</span></div>
          ))}
        </div>
      </section>

      {/* Why */}
      <section className="home__section" id="why">
        <div className="home__wrap">
          <Head over="Why this app" title="A plant is only as good as its maintenance"
            intro="Decentralised treatment plants need little energy and few machines, but they do need regular, simple care. When that care stops, the plant fails slowly and silently." />
          <div className="home__grid3">
            {PROBLEMS.map((p) => (
              <div key={p.title} className="card home__card">
                <span className="home__icon home__icon--warn"><Icon name={p.icon} size={20} /></span>
                <h3>{p.title}</h3>
                <p className="small muted">{p.text}</p>
              </div>
            ))}
          </div>
          <div className="home__answer card">
            <strong>What changes with the app</strong>
            <span>Every task has a date, an owner and a picture. Every completion has proof. Every miss reaches someone who can act, within days, not months.</span>
          </div>
        </div>
      </section>

      {/* How */}
      <section className="home__section home__section--tint" id="how">
        <div className="home__wrap">
          <Head over="How it works" title="One loop, from registration to escalation" />
          <ol className="home__loop">
            {LOOP.map((s, i) => (
              <li key={s.title}>
                <span className="home__step-num">{i + 1}</span>
                <span className="home__icon"><Icon name={s.icon} size={20} /></span>
                <h3>{s.title}</h3>
                <p className="small muted">{s.text}</p>
              </li>
            ))}
          </ol>

          <div className="home__sub">
            <h3 className="home__h3">Every plant is a chain of modules</h3>
            <p className="small muted">A typical greywater system: grease trap, screen, settler or baffled reactor, anaerobic filter, planted gravel filter and collection tank. Each module brings its own tasks and pictures.</p>
            <div className="home__train">
              {TRAIN.map((m, i) => (
                <div key={m.code} className="home__train-item">
                  {i > 0 && <span className="home__train-arrow"><Icon name="back" size={16} /></span>}
                  <div className="home__module">
                    <div className="home__module-pic">{m.pic ? <img src={referenceUrl(m.pic)} alt="" loading="lazy" /> : <Icon name="modules" size={28} />}</div>
                    <b>{m.code}</b><span>{m.name}</span>
                  </div>
                </div>
              ))}
            </div>
            <div className="home__train-ends"><span>Inlet</span><span>Treated water</span></div>
          </div>
        </div>
      </section>

      {/* Module taxonomy */}
      <section className="home__section" id="modules">
        <div className="home__wrap">
          <Head over="Module taxonomy" title={`${MODULE_LIST.length} module types, from inlet to outlet`}
            intro="Any plant is an ordered set of these types. The taxonomy is data in a table, so the CDD Admin can add new types without code, and the codes match the Construction Monitoring app." />
          <ModuleTaxonomy />
        </div>
      </section>

      {/* Task catalogue */}
      <section className="home__section home__section--tint" id="tasks">
        <div className="home__wrap">
          <Head over="Task catalogue" title={`${CATALOGUE_TASKS.length} seed tasks across the ${MODULE_LIST.length} module types`}
            intro="Each task says what to do, how often, what is captured as proof and what raises it early. CDD maintains the catalogue after launch; frequencies can be changed per system." />
          <TaskTable compact />
        </div>
      </section>

      {/* A task in the field */}
      <section className="home__section">
        <div className="home__wrap home__split">
          <div>
            <Head over="On site" title="A task, step by step on the operator's phone" />
            <ol className="home__steps">
              {TASK_STEPS.map((s, i) => (
                <li key={s.title}>
                  <span className="home__step-dot">{i + 1}</span>
                  <div><h3>{s.title}</h3><p className="small muted">{s.text}</p></div>
                </li>
              ))}
            </ol>
          </div>
          <figure className="home__manual">
            <img src={referenceUrl("GT.CLEANING")} alt="Grease trap cleaning sequence from the O&M manual" loading="lazy" />
            <figcaption className="caption">Reference picture shown with the task "Remove grease, scum and solids".</figcaption>
          </figure>
        </div>
      </section>

      {/* Reference pictures */}
      <section className="home__section home__section--tint" id="pictures">
        <div className="home__wrap">
          <Head over="Reference pictures" title="Every step shows what to do and what good looks like"
            intro="The seed set comes from the CDD DEWATS O&M manual. Pictures are downloaded with the task list, so they show without network. Where no manual picture exists yet, the module's own site photo is shown." />
          <ReferenceGallery />
        </div>
      </section>

      {/* Escalation */}
      <section className="home__section">
        <div className="home__wrap">
          <Head over="Escalation" title="Nothing missed stays hidden" intro="Counted in working days, with Sundays skipped. Every step is written to the audit trail." />
          <ol className="home__tiers">
            {TIERS.map((t, i) => (
              <li key={t.day} className={`home__tier home__tier--${i}`}>
                <span className="home__tier-day">{t.day}</span>
                <b>{t.who}</b>
                <span className="small muted">{t.text}</span>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Screens by role */}
      <section className="home__section home__section--tint" id="screens">
        <div className="home__wrap">
          <Head over="Who uses it" title="Seven roles, each with its own screens" intro="The same account works on web, Android and iOS. What a person sees comes from their role." />
          <div className="home__tabs" role="tablist">
            {ROLE_TABS.map((r) => (
              <button key={r.id} type="button" role="tab" aria-selected={r.id === tab} className={`home__tab${r.id === tab ? " home__tab--on" : ""}`} onClick={() => setTab(r.id)}>{r.label}</button>
            ))}
          </div>
          <div className="home__role">
            <div className="home__role-text">
              <h3 className="home__h3">{role.title}</h3>
              <ul>{role.points.map((p) => <li key={p}><Icon name="check" size={16} />{p}</li>)}</ul>
            </div>
            <div className="home__role-shot">
              {role.shot ? <Frame shot={role.shot} caption={role.caption!} /> : <PhoneMock />}
            </div>
          </div>
        </div>
      </section>

      {/* Features */}
      <section className="home__section">
        <div className="home__wrap">
          <Head over="Built for the field" title="Made for plant sites, not offices" />
          <div className="home__grid4">
            {FEATURES.map((f) => (
              <div key={f.title} className="home__feature">
                <span className="home__icon"><Icon name={f.icon} size={20} /></span>
                <h3>{f.title}</h3>
                <p className="small muted">{f.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Data */}
      <section className="home__section home__section--tint" id="data">
        <div className="home__wrap">
          <Head over="Core data" title="What the app keeps track of"
            intro="The app runs on its own database. Site codes are unique and never reused, and every record keeps where it came from, so the app can later link to the Construction Monitoring app without a rebuild." />
          <DataEntities />
        </div>
      </section>

      {/* Hand-over */}
      <section className="home__section">
        <div className="home__wrap">
          <Head over="Ownership" title="From construction to local ownership" intro="The app follows each plant from set-up by CDD to day-to-day ownership by the Gram Panchayat or urban local body." />
          <ol className="home__handover">
            {HANDOVER.map((h, i) => (
              <li key={h.title}>
                <span className="home__step-dot">{i + 1}</span>
                <h3>{h.title}</h3>
                <p className="small muted">{h.text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* FAQ */}
      <section className="home__section home__section--tint" id="faq">
        <div className="home__wrap home__faq-wrap">
          <Head over="Questions" title="Frequently asked" />
          <div className="home__faq">
            {FAQ.map((f) => (
              <details key={f.q} className="home__qa">
                <summary>{f.q}<span className="home__qa-icon"><Icon name="plus" size={18} /></span></summary>
                <p>{f.a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* Call to action */}
      <section className="home__cta">
        <div className="home__wrap home__cta-in">
          <div>
            <h2 className="home__h2">Already part of the programme?</h2>
            <p className="home__intro">Sign in with the phone number your CDD Admin registered. You will get a one-time SMS code, then set a 4-digit PIN.</p>
          </div>
          <Link to={cta.to} className="btn btn--primary btn--lg">{cta.label}</Link>
        </div>
      </section>

      <footer className="home__foot">
        <div className="home__wrap home__foot-in">
          <div className="home__foot-brand">
            <span className="home__brand">DEWATS O&amp;M</span>
            <p className="small muted">Operation and maintenance monitoring for DEWATS and greywater treatment systems.</p>
          </div>
          <div>
            <h4>The app</h4>
            <a href="#why">Why this app</a><a href="#how">How it works</a><a href="#screens">Screens by role</a><a href="#faq">FAQ</a>
          </div>
          <div>
            <h4>For staff</h4>
            <Link to={cta.to}>{cta.label}</Link>
            <span className="small muted">Forgot your PIN? Sign in again with your phone number.</span>
            <span className="small muted">No account? Ask your CDD Admin.</span>
          </div>
        </div>
        <div className="home__wrap home__foot-base caption">DEWATS O&amp;M Monitoring App · version 1</div>
      </footer>
    </div>
  );
}
