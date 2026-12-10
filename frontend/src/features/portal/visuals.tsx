import { useEffect, useRef, useState, type CSSProperties, type RefObject } from "react";
import { Icon, type IconName } from "../../ui";
import { REFERENCE_PICTURES, referenceUrl } from "../../reference/library";

/**
 * Home-page visuals: scroll reveal, count-up figures, the work-loop timeline, step tracks, role and principle
 * cards, a reference-picture viewer and a back-to-top button. All motion is skipped under prefers-reduced-motion.
 */

const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Calls back once when the element first scrolls into view. */
function useSeen<T extends Element>(): [RefObject<T | null>, boolean] {
  const ref = useRef<T>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || seen) return;
    if (!("IntersectionObserver" in window)) { setSeen(true); return; }
    const io = new IntersectionObserver(([e]) => { if (e!.isIntersecting) { setSeen(true); io.disconnect(); } }, { threshold: 0.2 });
    io.observe(el);
    return () => io.disconnect();
  }, [seen]);
  return [ref, seen];
}

/** Sections marked `.reveal` fade and rise into place as they scroll into view. */
export function useRevealOnScroll(root: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const el = root.current;
    if (!el || reducedMotion() || !("IntersectionObserver" in window)) return;
    el.classList.add("reveal-on");
    const io = new IntersectionObserver((entries) => {
      // Shown once in view, or once already scrolled past (a fast jump must never leave content hidden).
      for (const e of entries) if (e.isIntersecting || e.boundingClientRect.bottom < 0) { e.target.classList.add("is-in"); io.unobserve(e.target); }
    }, { threshold: 0.12, rootMargin: "0px 0px -40px 0px" });
    el.querySelectorAll(".reveal").forEach((x) => io.observe(x));
    // Backup for fast jumps: anything at or above the bottom of the screen is shown.
    let raf = 0;
    const sweep = () => {
      raf = 0;
      el.querySelectorAll(".reveal:not(.is-in)").forEach((x) => {
        if (x.getBoundingClientRect().top < window.innerHeight) { x.classList.add("is-in"); io.unobserve(x); }
      });
    };
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(sweep); };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => { io.disconnect(); window.removeEventListener("scroll", onScroll); cancelAnimationFrame(raf); };
  }, [root]);
}

/** A figure that counts up from zero the first time it is seen. Screen readers get the final value. */
export function CountUp({ to }: { to: number }) {
  const [ref, seen] = useSeen<HTMLSpanElement>();
  const [n, setN] = useState(() => (reducedMotion() ? to : 0));
  useEffect(() => {
    if (!seen || reducedMotion()) { if (seen) setN(to); return; }
    let raf = 0;
    const start = performance.now();
    const tick = (t: number) => {
      const p = Math.min(1, (t - start) / 1000);
      setN(Math.round(to * (1 - Math.pow(1 - p, 3))));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [seen, to]);
  return <span ref={ref}><span aria-hidden="true">{n}</span><span className="sr-only">{to}</span></span>;
}

export interface Step { title: string; text: string; icon: IconName }

/** The work loop as connected steps; the line fills as it comes into view. */
export function StepTimeline({ steps, label }: { steps: Step[]; label: string }) {
  const [ref, seen] = useSeen<HTMLOListElement>();
  return (
    <ol ref={ref} className={`tl${seen ? " is-seen" : ""}`} aria-label={label}>
      {steps.map((s, i) => (
        <li key={s.title} className="tl__step" style={{ "--i": i } as CSSProperties}>
          <span className="tl__dot"><Icon name={s.icon} size={22} /></span>
          <span className="tl__num">Step {i + 1}</span>
          <strong className="tl__title">{s.title}</strong>
          <span className="tl__text">{s.text}</span>
        </li>
      ))}
    </ol>
  );
}

export interface Stop { tag: string; title: string; text: string; icon: IconName }

/** A left-to-right track (vertical on phones), e.g. the Day 0 → Day 3 escalation. */
export function Track({ stops, label }: { stops: Stop[]; label: string }) {
  const [ref, seen] = useSeen<HTMLOListElement>();
  return (
    <ol ref={ref} className={`trk${seen ? " is-seen" : ""}`} aria-label={label} style={{ "--n": stops.length } as CSSProperties}>
      {stops.map((s, i) => (
        <li key={s.tag + s.title} className="trk__stop" style={{ "--i": i } as CSSProperties}>
          <span className="trk__tag">{s.tag}</span>
          <span className="trk__icon"><Icon name={s.icon} size={18} /></span>
          <strong>{s.title}</strong>
          <span className="trk__text">{s.text}</span>
        </li>
      ))}
    </ol>
  );
}

export interface CardItem { title: string; text: string; icon: IconName }

/** Icon cards (roles, principles). */
export function IconCards({ items, label, className }: { items: CardItem[]; label: string; className?: string }) {
  return (
    <ul className={`icards${className ? ` ${className}` : ""}`} aria-label={label}>
      {items.map((c, i) => (
        <li key={c.title} className="icards__card reveal" style={{ "--i": i } as CSSProperties}>
          <span className="icards__icon"><Icon name={c.icon} size={22} /></span>
          <strong>{c.title}</strong>
          <span>{c.text}</span>
        </li>
      ))}
    </ul>
  );
}

const KIND: Record<string, string> = { howto: "How-to", healthy: "Healthy state", guide: "Module guide", safety: "Safety" };

/** Reference pictures as thumbnails that open a larger viewer with Previous and Next. */
export function PictureViewer() {
  const [open, setOpen] = useState<number | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const n = REFERENCE_PICTURES.length;

  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    if (open !== null && !d.open) d.showModal();
    if (open === null && d.open) d.close();
  }, [open]);

  const step = (by: number) => setOpen((o) => (o === null ? o : (o + by + n) % n));
  const p = open === null ? null : REFERENCE_PICTURES[open]!;

  return (
    <>
      <ul className="pics">
        {REFERENCE_PICTURES.map((pic, i) => (
          <li key={pic.key} className="reveal" style={{ "--i": i % 4 } as CSSProperties}>
            <button type="button" className="pics__card" onClick={() => setOpen(i)}>
              <span className="pics__img"><img src={referenceUrl(pic.key)} alt="" loading="lazy" decoding="async" /></span>
              <span className="pics__kind">{KIND[pic.kind]}</span>
              <strong>{pic.title}</strong>
              <span className="sr-only">, open larger</span>
            </button>
          </li>
        ))}
      </ul>
      <dialog ref={dialog} className="viewer" aria-labelledby="viewer-title" onClose={() => setOpen(null)}
        onClick={(e) => { if (e.target === dialog.current) setOpen(null); }}
        onKeyDown={(e) => { if (e.key === "ArrowRight") step(1); if (e.key === "ArrowLeft") step(-1); }}>
        {p && (
          <div className="viewer__in">
            <div className="viewer__head">
              <div>
                <span className="pics__kind">{KIND[p.kind]} · {open! + 1} of {n}</span>
                <h3 id="viewer-title">{p.title}</h3>
              </div>
              <button type="button" className="viewer__close" onClick={() => setOpen(null)} autoFocus>
                <span aria-hidden="true">×</span><span className="sr-only">Close</span>
              </button>
            </div>
            <img className="viewer__img" src={referenceUrl(p.key)} alt={`${p.title}. ${p.shows}`} />
            <p className="viewer__shows">{p.shows}</p>
            <div className="viewer__nav">
              <button type="button" className="btn btn--secondary btn--md" onClick={() => step(-1)}>‹ Previous</button>
              <button type="button" className="btn btn--secondary btn--md" onClick={() => step(1)}>Next ›</button>
            </div>
          </div>
        )}
      </dialog>
    </>
  );
}

/** Appears once the reader is well down the page. */
export function BackToTop() {
  const [show, setShow] = useState(false);
  useEffect(() => {
    const on = () => setShow(window.scrollY > 900);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);
  return (
    <button type="button" className={`totop${show ? " is-on" : ""}`} tabIndex={show ? 0 : -1} aria-hidden={!show}
      onClick={() => { window.scrollTo({ top: 0, behavior: reducedMotion() ? "auto" : "smooth" }); document.getElementById("main")?.focus({ preventScroll: true }); }}>
      <span aria-hidden="true">↑</span> Back to top
    </button>
  );
}
