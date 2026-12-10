import { useEffect, useRef, useState, type ReactNode } from "react";
import { useSearchParams } from "react-router";
import type { DemoSystem } from "../../demo/data";

/**
 * Filters for dashboards and lists, kept in the page address (?range=90&area=b:Block%20One&type=dewats)
 * so a filtered view can be bookmarked or sent to a colleague, and survives a reload.
 * One row above the content they scope; everything below re-computes from the same slice.
 */

export const RANGES = [
  { value: "30", label: "Last 30 days", weeks: 4 },
  { value: "90", label: "Last 90 days", weeks: 13 },
  { value: "180", label: "Last 6 months", weeks: 26 },
] as const;

/** Read and write one search param; empty or default values are removed from the address. */
export function useParam(name: string, fallback = ""): [string, (v: string) => void] {
  const [sp, setSp] = useSearchParams();
  const value = sp.get(name) ?? fallback;
  const set = (v: string) => setSp((prev) => {
    const next = new URLSearchParams(prev);
    if (!v || v === fallback) next.delete(name); else next.set(name, v);
    return next;
  }, { replace: true });
  return [value, set];
}

/** Remove several params in one address change (separate setters in one tick would overwrite each other). */
export function useClearParams(names: string[]) {
  const [, setSp] = useSearchParams();
  return () => setSp((prev) => { const next = new URLSearchParams(prev); names.forEach((n) => next.delete(n)); return next; }, { replace: true });
}

export function FilterBar({ children, count, onClear, canClear }: { children: ReactNode; count?: string; onClear?: () => void; canClear?: boolean }) {
  return (
    <div className="filters" role="group" aria-label="Filters">
      {children}
      {canClear && onClear && <button type="button" className="filters__clear" onClick={onClear}>Clear filters</button>}
      {count && <span className="caption filters__count" role="status">{count}</span>}
    </div>
  );
}

export function Select({ label, value, onChange, children }: { label: string; value: string; onChange: (v: string) => void; children: ReactNode }) {
  return (
    <label className="filters__item"><span className="filters__label">{label}</span>
      <select className="input input--sm" value={value} onChange={(e) => onChange(e.target.value)}>{children}</select>
    </label>
  );
}

/**
 * The box keeps its own text and writes it to the address after a short pause: reading every keystroke
 * back from the address lags behind fast typing and drops letters. A change from outside
 * (Clear filters, a shared link) still updates the box.
 */
export function Search({ label, value, onChange, placeholder }: { label: string; value: string; onChange: (v: string) => void; placeholder?: string }) {
  const [text, setText] = useState(value);
  const sent = useRef(value);
  useEffect(() => { if (value !== sent.current) { sent.current = value; setText(value); } }, [value]);
  useEffect(() => {
    if (text === sent.current) return;
    const t = setTimeout(() => { sent.current = text; onChange(text); }, 200);
    return () => clearTimeout(t);
  }, [text, onChange]);
  return (
    <label className="filters__item filters__item--grow"><span className="filters__label">{label}</span>
      <input className="input input--sm" type="search" placeholder={placeholder} value={text} onChange={(e) => setText(e.target.value)} />
    </label>
  );
}

// ── Area: district, block / ULB, GP / ward, from the systems the person can see ──
type AreaLevel = "d" | "b" | "v";
const LEVEL: Record<AreaLevel, { field: keyof DemoSystem; label: string }> = {
  d: { field: "district", label: "District" }, b: { field: "block", label: "Block / ULB" }, v: { field: "village", label: "GP / ward" },
};

export function areaMatch(s: DemoSystem, area: string) {
  if (!area) return true;
  const [lvl, ...rest] = area.split(":") as [AreaLevel, ...string[]];
  return LEVEL[lvl] ? String(s[LEVEL[lvl].field]) === rest.join(":") : true;
}

export function AreaSelect({ systems, value, onChange }: { systems: DemoSystem[]; value: string; onChange: (v: string) => void }) {
  const groups = (["d", "b", "v"] as AreaLevel[])
    .map((l) => ({ l, names: [...new Set(systems.map((s) => String(s[LEVEL[l].field])))].sort() }))
    .filter((g, i, all) => g.names.length > 1 || (i === all.length - 1 && g.names.length > 0));
  return (
    <Select label="Area" value={value} onChange={onChange}>
      <option value="">All areas</option>
      {groups.map((g) => (
        <optgroup key={g.l} label={LEVEL[g.l].label}>
          {g.names.map((n) => <option key={n} value={`${g.l}:${n}`}>{n}</option>)}
        </optgroup>
      ))}
    </Select>
  );
}

/** Range, area and type for a dashboard: returns the filtered systems, the range in weeks and the bar. */
export function useDashboardFilters(scope: DemoSystem[]) {
  const [range, setRange] = useParam("range", "30");
  const [area, setArea] = useParam("area");
  const [type, setType] = useParam("type");
  const clear = useClearParams(["range", "area", "type"]);
  const r = RANGES.find((x) => x.value === range) ?? RANGES[0];
  const systems = scope.filter((s) => areaMatch(s, area) && (!type || s.type === type));
  const bar = (
    <FilterBar count={`${systems.length} of ${scope.length} systems`} canClear={!!(area || type || range !== "30")} onClear={clear}>
      <Select label="Period" value={r.value} onChange={setRange}>{RANGES.map((x) => <option key={x.value} value={x.value}>{x.label}</option>)}</Select>
      <AreaSelect systems={scope} value={area} onChange={setArea} />
      <Select label="Type" value={type} onChange={setType}>
        <option value="">DEWATS and greywater</option><option value="dewats">DEWATS</option><option value="greywater">Greywater</option>
      </Select>
    </FilterBar>
  );
  return { systems, weeks: r.weeks, rangeLabel: r.label.toLowerCase(), bar };
}
