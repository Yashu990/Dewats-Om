import type { DemoSystem } from "./data";

/**
 * SAMPLE weekly compliance history for the dashboard charts, until the backend serves real
 * completions per week. Made from each system's seed figures so every screen agrees: the last
 * 4 weeks average exactly to `compliance30d` and the 4 weeks before to `compliancePrev30d`;
 * older weeks wander from there. Deterministic per system, so charts don't change on reload.
 * Charts built on this say "Sample data".
 */

export const WEEKS_KEPT = 52;

function rng(seed: string) {
  let h = 2166136261;
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => {
    h = (h + 0x6d2b79f5) | 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const clamp = (v: number) => Math.min(1, Math.max(0, v));

/** Weeks around `mean` whose average is exactly `mean` (jitter centred, then clamped and re-centred). */
function around(mean: number, n: number, r: () => number, spread: number) {
  const j = Array.from({ length: n }, () => (r() - 0.5) * 2 * spread);
  const m = j.reduce((a, b) => a + b, 0) / n;
  const v = j.map((x) => clamp(mean + x - m));
  const fix = mean - v.reduce((a, b) => a + b, 0) / n;
  return v.map((x) => clamp(x + fix));
}

const cache = new Map<string, number[]>();

/** Oldest first; the last value is the week ending today. Empty for systems not yet monitoring. */
export function weeklyCompliance(s: DemoSystem): number[] {
  if (s.status !== "monitoring_active") return [];
  const key = `${s.id}:${s.compliance30d}:${s.compliancePrev30d}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const r = rng(s.id);
  const prev = s.compliancePrev30d ?? s.compliance30d;
  const recent = around(s.compliance30d, 4, r, 0.05);
  const before = around(prev, 4, r, 0.05);
  const older: number[] = [];
  let v = prev;
  for (let i = 0; i < WEEKS_KEPT - 8; i++) { v = clamp(v + (r() - 0.48) * 0.06); older.unshift(v); }
  const all = [...older, ...before, ...recent];
  cache.set(key, all);
  return all;
}

const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN);

/** A system's compliance over the last `weeks` weeks, and over the `weeks` before that (null if no history). */
export function complianceOver(s: DemoSystem, weeks: number): { now: number; before: number | null } | null {
  const w = weeklyCompliance(s);
  if (!w.length) return null;
  const now = mean(w.slice(-weeks));
  const prior = w.slice(-2 * weeks, -weeks);
  return { now, before: prior.length === weeks ? mean(prior) : null };
}

/** Week-by-week average across systems, for the trend chart. */
export function weeklyAverage(systems: DemoSystem[], weeks: number): { weekEnding: string; value: number }[] {
  const series = systems.map(weeklyCompliance).filter((w) => w.length);
  if (!series.length) return [];
  const today = Date.now();
  return Array.from({ length: weeks }, (_, i) => {
    const back = weeks - 1 - i;
    const vals = series.map((w) => w[w.length - 1 - back]!).filter((x) => x !== undefined);
    return { weekEnding: new Date(today - back * 7 * 86_400_000).toISOString().slice(0, 10), value: mean(vals) };
  });
}
