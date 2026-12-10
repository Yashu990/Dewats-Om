import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";

/**
 * 360° carousel: the feature banners stand on a 3D ring that turns one step at a time.
 * Accessibility (WCAG 2.2.2, GIGW): a Pause button, pause on hover and focus, no auto-turn when the user asks for
 * reduced motion, keyboard arrows, and only the front slide is exposed to screen readers.
 */

export interface Feature { src: string; w: number; h: number; title: string; text: string }

const STEP_MS = 4000;

function usePrefersReducedMotion() {
  const [reduced, setReduced] = useState(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  useEffect(() => {
    const m = window.matchMedia("(prefers-reduced-motion: reduce)");
    const on = () => setReduced(m.matches);
    m.addEventListener("change", on);
    return () => m.removeEventListener("change", on);
  }, []);
  return reduced;
}

export function FeatureCarousel({ items }: { items: Feature[] }) {
  const n = items.length;
  const angle = 360 / n;
  const reduced = usePrefersReducedMotion();
  // `turn` keeps counting past n so the ring always turns the short way round.
  const [turn, setTurn] = useState(0);
  const [paused, setPaused] = useState(reduced);
  const [hold, setHold] = useState(false); // hover or keyboard focus inside
  const [width, setWidth] = useState(1100);
  const stage = useRef<HTMLDivElement>(null);
  const drag = useRef<number | null>(null);
  const active = ((turn % n) + n) % n;

  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setWidth(e!.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => { if (reduced) setPaused(true); }, [reduced]);

  useEffect(() => {
    if (paused || hold) return;
    const id = window.setInterval(() => { if (!document.hidden) setTurn((t) => t + 1); }, STEP_MS);
    return () => window.clearInterval(id);
  }, [paused, hold]);

  const go = (to: number) => {
    // Shortest way from the current slide to `to`.
    let d = to - active;
    if (d > n / 2) d -= n;
    if (d < -n / 2) d += n;
    setTurn((t) => t + d);
  };

  // Card size and ring radius follow the space available.
  const cardW = Math.round(Math.min(620, width * (width < 640 ? 0.84 : 0.56)));
  const cardH = Math.round(cardW * (496 / 1012));
  const radius = Math.round(cardW / 2 / Math.tan(Math.PI / n) + 24);

  const onKey = (e: KeyboardEvent) => {
    if (e.key === "ArrowRight") { e.preventDefault(); setTurn((t) => t + 1); }
    if (e.key === "ArrowLeft") { e.preventDefault(); setTurn((t) => t - 1); }
  };
  const onDown = (e: PointerEvent) => { drag.current = e.clientX; };
  const onUp = (e: PointerEvent) => {
    if (drag.current === null) return;
    const dx = e.clientX - drag.current;
    drag.current = null;
    if (Math.abs(dx) > 40) setTurn((t) => t + (dx < 0 ? 1 : -1));
  };

  const f = items[active]!;
  return (
    <div className="fc" role="region" aria-roledescription="carousel" aria-label="Features of the system"
      onMouseEnter={() => setHold(true)} onMouseLeave={() => setHold(false)}
      onFocus={() => setHold(true)} onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setHold(false); }}
      onKeyDown={onKey}>
      <div className="fc__stage" ref={stage} style={{ height: cardH + 48 }} onPointerDown={onDown} onPointerUp={onUp} onPointerCancel={() => { drag.current = null; }}>
        <div className="fc__ring" style={{ width: cardW, height: cardH, transform: `translateZ(${-radius}px) rotateY(${-turn * angle}deg)` }}>
          {items.map((it, i) => {
            let d = Math.abs(i - active);
            d = Math.min(d, n - d);
            return (
              <figure key={it.src} className={`fc__slide${i === active ? " is-front" : ""}`} aria-roledescription="slide"
                aria-label={`${i + 1} of ${n}`} aria-hidden={i !== active}
                style={{ width: cardW, height: cardH, transform: `rotateY(${i * angle}deg) translateZ(${radius}px)`, opacity: d === 0 ? 1 : d === 1 ? 0.75 : d === 2 ? 0.4 : 0.12 }}
                onClick={() => i !== active && go(i)}>
                <img src={`/home/${it.src}-640.webp`} srcSet={`/home/${it.src}-640.webp 640w, /home/${it.src}.webp ${it.w}w`} sizes={`${cardW}px`}
                  alt={`${it.title}: ${it.text}`} width={it.w} height={it.h} draggable={false}
                  loading="eager" fetchPriority={d <= 1 ? "high" : "low"} />
              </figure>
            );
          })}
        </div>
      </div>

      <div className="fc__caption" aria-live={paused || hold ? "polite" : "off"}>
        <h3>{f.title}</h3>
        <p>{f.text}</p>
      </div>

      <div className="fc__controls">
        <button type="button" className="fc__arrow fc__prev" onClick={() => setTurn((t) => t - 1)}>
          <span aria-hidden="true">‹</span><span className="sr-only">Previous feature</span>
        </button>
        <div className="fc__dots">
          {items.map((it, i) => (
            <button key={it.src} type="button" className="fc__dot" aria-current={i === active} onClick={() => go(i)}>
              <span className="sr-only">Show {it.title}</span>
            </button>
          ))}
        </div>
        <button type="button" className="fc__arrow fc__next" onClick={() => setTurn((t) => t + 1)}>
          <span aria-hidden="true">›</span><span className="sr-only">Next feature</span>
        </button>
        <button type="button" className="fc__pause" onClick={() => setPaused(!paused)}>
          {paused ? "Play" : "Pause"}
        </button>
      </div>
    </div>
  );
}
