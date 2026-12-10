import { useEffect, useRef, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Link, NavLink, useLocation } from "react-router";
import { LANGUAGES, setLanguage } from "../../i18n";
import { useSession } from "../auth/session";
import { LAST_UPDATED, SITE } from "./site";
import { BackToTop } from "./visuals";
import "./portal.css";

/**
 * Public website frame following GIGW 3.0 (Guidelines for Indian Government Websites):
 * skip link, screen-reader access, text size, high contrast and language at the top; owner identity
 * in the header; policies, help, contact, owner and last-updated date in the footer.
 */

type Size = "sm" | "md" | "lg";
const SIZE_KEY = "portal.textSize";
const CONTRAST_KEY = "portal.contrast";

/** Accessibility menu (GIGW): text size, contrast, language and screen reader access, opened from the header. */
function A11yMenu({ size, setSize, contrast, setContrast }: { size: Size; setSize: (s: Size) => void; contrast: boolean; setContrast: (c: boolean) => void }) {
  const { i18n } = useTranslation();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const btn = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: globalThis.KeyboardEvent) => { if (e.key === "Escape") { setOpen(false); btn.current?.focus(); } };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("mousedown", onDown); document.removeEventListener("keydown", onKey); };
  }, [open]);
  return (
    <div className="a11y" ref={box}>
      <button ref={btn} type="button" className="a11y__btn" aria-expanded={open} aria-controls="a11y-panel" onClick={() => setOpen(!open)}>
        <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="4.5" r="1.6" /><path d="M5 8.5l7 1.5 7-1.5M12 10v4.5m0 0l-3 6m3-6l3 6" />
        </svg>
        <span className="a11y__label">Accessibility</span>
      </button>
      {open && (
        <div id="a11y-panel" className="a11y__panel">
          <div className="a11y__row">
            <span>Text size</span>
            <div className="portal__group" role="group" aria-label="Text size">
              <button type="button" aria-pressed={size === "sm"} onClick={() => setSize("sm")}>A<sup>-</sup><span className="sr-only"> smaller text</span></button>
              <button type="button" aria-pressed={size === "md"} onClick={() => setSize("md")}>A<span className="sr-only"> normal text</span></button>
              <button type="button" aria-pressed={size === "lg"} onClick={() => setSize("lg")}>A<sup>+</sup><span className="sr-only"> larger text</span></button>
            </div>
          </div>
          <div className="a11y__row">
            <span>Contrast</span>
            <button type="button" className="portal__toggle" aria-pressed={contrast} onClick={() => setContrast(!contrast)}>
              {contrast ? "Normal contrast" : "High contrast"}
            </button>
          </div>
          <div className="a11y__row">
            <span>Language</span>
            <div className="portal__group" role="group" aria-label="Language">
              {LANGUAGES.map((l) => (
                <button key={l.code} type="button" lang={l.code} aria-pressed={i18n.language === l.code} onClick={() => setLanguage(l.code)}>{l.label}</button>
              ))}
            </div>
          </div>
          <Link to="/policies/screen-reader" className="a11y__link">Screen reader access</Link>
        </div>
      )}
    </div>
  );
}

/** Official logos appear only once supplied with permission; until then nothing is shown. */
function Logo({ src, label }: { src: string | null; label: string }) {
  return src ? <img className="portal__logo" src={src} alt={label} /> : null;
}

const NAV: { to: string; label: string }[] = [
  { to: "/", label: "Home" },
  { to: "/#features", label: "Features" },
  { to: "/#how", label: "How it works" },
  { to: "/modules-and-tasks", label: "Modules and tasks" },
  { to: "/#faq", label: "FAQ" },
  { to: "/policies/contact", label: "Contact us" },
];

export function PortalLayout({ children }: { children: ReactNode }) {
  const { i18n } = useTranslation();
  const { status } = useSession();
  const { pathname, hash } = useLocation();
  const [size, setSizeState] = useState<Size>(() => (localStorage.getItem(SIZE_KEY) as Size | null) ?? "md");
  const [contrast, setContrastState] = useState(() => localStorage.getItem(CONTRAST_KEY) === "1");
  const setSize = (s: Size) => { localStorage.setItem(SIZE_KEY, s); setSizeState(s); };
  const setContrast = (c: boolean) => { localStorage.setItem(CONTRAST_KEY, c ? "1" : "0"); setContrastState(c); };
  const signedIn = status === "unlocked";
  const [menuOpen, setMenuOpen] = useState(false);

  // In-page links (/#about) scroll to their section, also when arriving from another page.
  useEffect(() => {
    setMenuOpen(false);
    if (!hash) { window.scrollTo(0, 0); return; }
    document.getElementById(hash.slice(1))?.scrollIntoView();
  }, [pathname, hash]);

  return (
    <div className={`portal portal--${size}${contrast ? " portal--contrast" : ""}`}>
      <a href="#main" className="portal__skip">Skip to main content</a>
      <header className="portal__head">
        <div className="portal__wrap portal__head-in">
          <Logo src={SITE.emblemSrc} label="State emblem" />
          <Link to="/" className="portal__brand" aria-label="DEWATS O&M Monitoring, home">
            <img src="/brand/dewats-om-logo.png" alt="" width={139} height={56} fetchPriority="high" />
            <span className="sr-only">DEWATS O&amp;M Monitoring</span>
          </Link>
          {SITE.department && <span className="portal__dept">{SITE.department}</span>}
          <Logo src={SITE.logoSrc} label="Department logo" />
          <nav className="portal__nav" aria-label="Main">
            <button type="button" className="portal__menu-btn" aria-expanded={menuOpen} aria-controls="portal-menu" onClick={() => setMenuOpen(!menuOpen)}>
              <span className="portal__menu-icon" aria-hidden="true" />Menu
            </button>
            <ul id="portal-menu" className={menuOpen ? "is-open" : undefined}>
              {NAV.map((n) => (
                <li key={n.to}>
                  {n.to.includes("#")
                    ? <Link to={n.to} className={pathname === "/" && hash === n.to.slice(1) ? "portal__nav--on" : undefined}>{n.label}</Link>
                    : <NavLink to={n.to} end className={({ isActive }) => (isActive && !hash ? "portal__nav--on" : undefined)}>{n.label}</NavLink>}
                </li>
              ))}
            </ul>
          </nav>
          {pathname !== "/sign-in" && <Link to={signedIn ? "/" : "/sign-in"} className="btn btn--primary btn--sm portal__signin">{signedIn ? "Open the app" : "Staff login"}</Link>}
          <A11yMenu size={size} setSize={setSize} contrast={contrast} setContrast={setContrast} />
        </div>
      </header>
      {i18n.language === "kn" && (
        <div className="portal__notice" role="status" lang="en">
          <div className="portal__wrap">Kannada text for these pages is being prepared with the content freeze. English is shown until then.</div>
        </div>
      )}
      <div id="main" tabIndex={-1} className="portal__main">{children}</div>
      <BackToTop />
      <footer className="portal__foot">
        <div className="portal__wrap portal__foot-brand">
          <img src="/brand/dewats-om-logo.png" alt="DEWATS O&M — Operation and Maintenance" width={119} height={48} loading="lazy" />
          <p>Digital operation and maintenance monitoring for decentralised wastewater and greywater treatment systems: plan, operate, maintain, monitor and comply.</p>
        </div>
        <div className="portal__wrap portal__foot-cols">
          <div>
            <h2>Website policies</h2>
            <ul>
              <li><Link to="/policies/copyright">Copyright policy</Link></li>
              <li><Link to="/policies/hyperlinking">Hyperlinking policy</Link></li>
              <li><Link to="/policies/privacy">Privacy policy</Link></li>
              <li><Link to="/policies/terms">Terms and conditions</Link></li>
              <li><Link to="/policies/accessibility">Accessibility statement</Link></li>
            </ul>
          </div>
          <div>
            <h2>Help</h2>
            <ul>
              <li><Link to="/policies/help">Help</Link></li>
              <li><Link to="/policies/screen-reader">Screen reader access</Link></li>
              <li><Link to="/policies/sitemap">Sitemap</Link></li>
              <li><Link to="/policies/contact">Contact us</Link></li>
              <li><Link to="/policies/feedback">Feedback</Link></li>
            </ul>
          </div>
          <div>
            <h2>For programme staff</h2>
            <ul>
              <li><Link to={signedIn ? "/" : "/sign-in"}>{signedIn ? "Open the app" : "Staff login"}</Link></li>
              <li>Forgot your PIN? Log in again with your phone number.</li>
              <li>No account? Ask your CDD Admin.</li>
            </ul>
          </div>
        </div>
        <div className="portal__wrap portal__foot-base">
          <p>
            {SITE.department && <>Content owned by {SITE.department}. </>}
            {SITE.programmeBy && <>Programme run by {SITE.programmeBy}. </>}
            {SITE.developedBy && <>Developed by {SITE.developedBy}. </>}
            Hosted on {SITE.hostedOn}.
          </p>
          <p>
            Last updated: <time dateTime={LAST_UPDATED}>{new Date(`${LAST_UPDATED}T12:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" })}</time>
            {" "}· Works on current Chrome, Edge, Firefox and Safari, and on Android and iOS phones.
          </p>
        </div>
      </footer>
    </div>
  );
}
