import { useMemo } from "react";
import { Link, useSearchParams } from "react-router";
import { Badge, Banner, Button, Card, Chip, EmptyState, Icon } from "../../ui";
import { SYSTEMS } from "../../demo/data";
import { OPERATOR_SYSTEM_ID, anyTask, type WorkEntry } from "../../demo/operator";
import { useDemo } from "../../demo/store";
import { MODULES, REFERENCE_PICTURES, referenceUrl } from "../../reference/library";
import "./work.css";

/**
 * "My work": what the operator did, and missed, today and on earlier days, with what the supervisor
 * did with it (waiting, approved, returned with a comment). Phone: list, then one task at a time.
 * Computer: list and the selected task side by side.
 */

const SITE = SYSTEMS.find((s) => s.id === OPERATOR_SYSTEM_ID)!;
const DAY = 86_400_000;

export const STATUS: Record<WorkEntry["status"], { text: string; tone: "neutral" | "success" | "warning" | "error" }> = {
  saved: { text: "Saved on phone", tone: "warning" },
  sent: { text: "Waiting for review", tone: "neutral" },
  approved: { text: "Approved", tone: "success" },
  returned: { text: "Returned", tone: "error" },
  missed: { text: "Not done", tone: "error" },
};

const localDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
/** The day an entry belongs to: when it was done, or when it was due if it was not done. */
const dayOf = (e: WorkEntry) => (e.doneAt ? localDay(new Date(e.doneAt)) : e.dueDate);
const time = (iso: string) => new Date(iso).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });
const dateText = (day: string) => new Date(`${day}T12:00:00`).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" });
function dayLabel(day: string) {
  const today = localDay(new Date());
  if (day === today) return `Today · ${dateText(day)}`;
  if (day === localDay(new Date(Date.now() - DAY))) return `Yesterday · ${dateText(day)}`;
  return dateText(day);
}
const taskName = (e: WorkEntry) => anyTask(e.taskCode)?.name.en ?? e.taskCode;
const moduleName = (label: string) => (label.startsWith("SITE") ? "Site and premises" : MODULES.find((m) => m.code === label.split("-")[0])?.name ?? label);

type Period = "today" | "7" | "30";
type StatusFilter = "all" | "waiting" | "approved" | "returned" | "missed";
const PERIODS: [Period, string][] = [["today", "Today"], ["7", "Last 7 days"], ["30", "Last 30 days"]];
const STATUS_FILTERS: [StatusFilter, string][] = [["all", "All"], ["waiting", "Waiting"], ["approved", "Approved"], ["returned", "Returned"], ["missed", "Not done"]];
const matchesStatus = (e: WorkEntry, f: StatusFilter) =>
  f === "all" || (f === "waiting" ? e.status === "sent" || e.status === "saved" : e.status === f);

/** Counts for a set of entries (used on My work and on Today). */
export function workStats(entries: WorkEntry[]) {
  const done = entries.filter((e) => e.doneAt);
  return {
    done: done.length,
    onTime: done.length ? Math.round((done.filter((e) => !e.late).length / done.length) * 100) : 100,
    returned: entries.filter((e) => e.status === "returned").length,
    missed: entries.filter((e) => e.status === "missed").length,
    waiting: entries.filter((e) => e.status === "sent" || e.status === "saved").length,
  };
}

export function sinceDays(entries: WorkEntry[], days: number) {
  const from = localDay(new Date(Date.now() - (days - 1) * DAY));
  return entries.filter((e) => dayOf(e) >= from);
}

export function MyWorkPage() {
  const demo = useDemo();
  const all = demo.workLog();
  const [params, setParams] = useSearchParams();
  const period = (params.get("period") as Period | null) ?? "7";
  const status = (params.get("status") as StatusFilter | null) ?? "all";
  const module = params.get("module") ?? "";
  const selectedId = params.get("id");
  const set = (k: string, v: string | null) =>
    setParams((prev) => {
      const next = new URLSearchParams(prev);
      if (v) next.set(k, v); else next.delete(k);
      if (k !== "id") next.delete("id");
      return next;
    }, { replace: k !== "id" });

  const inPeriod = period === "today" ? sinceDays(all, 1) : sinceDays(all, Number(period));
  const shown = inPeriod.filter((e) => matchesStatus(e, status) && (!module || e.label === module));
  const stats = workStats(inPeriod);
  const modules = useMemo(() => [...new Set(all.map((e) => e.label))].sort(), [all]);
  const groups = useMemo(() => {
    const m = new Map<string, WorkEntry[]>();
    for (const e of shown) m.set(dayOf(e), [...(m.get(dayOf(e)) ?? []), e]);
    // Latest first within a day; tasks not done go last.
    for (const list of m.values()) list.sort((a, b) => (b.doneAt ?? "").localeCompare(a.doneAt ?? ""));
    return [...m.entries()].sort((a, b) => b[0].localeCompare(a[0]));
  }, [shown]);
  const selected = all.find((e) => e.id === selectedId) ?? null;

  return (
    <div className="stack">
      <div className="stack-sm">
        <span className="overline">{SITE.siteCode} · {SITE.name}</span>
        <h1>My work</h1>
        <span className="small muted">What you did, what you missed, and what your supervisor said.</span>
      </div>

      <div className="work-stats">
        <Stat label="Done" value={String(stats.done)} />
        <Stat label="On time" value={`${stats.onTime}%`} tone={stats.onTime < 90 ? "warning" : undefined} />
        <Stat label="Waiting for review" value={String(stats.waiting)} />
        <Stat label="Returned" value={String(stats.returned)} tone={stats.returned ? "error" : undefined} onClick={() => set("status", "returned")} />
        <Stat label="Not done" value={String(stats.missed)} tone={stats.missed ? "error" : undefined} onClick={() => set("status", "missed")} />
      </div>

      <div className="work-filters">
        <div className="row wrap">{PERIODS.map(([v, t]) => <Chip key={v} active={period === v} onClick={() => set("period", v)}>{t}</Chip>)}</div>
        <div className="row wrap">
          {STATUS_FILTERS.map(([v, t]) => <Chip key={v} active={status === v} onClick={() => set("status", v === "all" ? null : v)}>{t}</Chip>)}
          <select className="input work-filters__module" aria-label="Module" value={module} onChange={(e) => set("module", e.target.value || null)}>
            <option value="">All modules</option>
            {modules.map((m) => <option key={m} value={m}>{m} · {moduleName(m)}</option>)}
          </select>
        </div>
      </div>

      <div className={`work${selected ? " work--open" : ""}`}>
        <div className="work__list">
          {groups.length === 0 && <EmptyState icon="history" title="Nothing here">Try another period or filter.</EmptyState>}
          {groups.map(([day, entries]) => (
            <section key={day} className="stack-sm">
              <h2 className="work__day">{dayLabel(day)} <span className="caption">{entries.filter((e) => e.doneAt).length} done</span></h2>
              <div className="list">
                {entries.map((e) => (
                  <button key={e.id} type="button" className={`work-row card${selected?.id === e.id ? " card--selected" : ""}`} onClick={() => set("id", e.id)}>
                    <span className="work-row__time">{e.doneAt ? time(e.doneAt) : "—"}</span>
                    <span className="work-row__main">
                      <strong>{taskName(e)}</strong>
                      <span className="small muted">{e.label} · {moduleName(e.label)}</span>
                    </span>
                    <span className="work-row__tags">
                      {e.late && <Badge tone="warning">Late</Badge>}
                      <Badge tone={STATUS[e.status].tone}>{STATUS[e.status].text}</Badge>
                    </span>
                  </button>
                ))}
              </div>
            </section>
          ))}
        </div>
        <div className="work__detail">
          {selected ? <WorkDetail e={selected} onBack={() => set("id", null)} /> : (
            <Card className="work__empty"><Icon name="history" size={28} /><span className="small muted">Pick a task on the left to see its readings, photo and review.</span></Card>
          )}
        </div>
      </div>
    </div>
  );
}

function Stat({ label, value, tone, onClick }: { label: string; value: string; tone?: "warning" | "error"; onClick?: () => void }) {
  const body = <><span className="caption">{label}</span><span className={`work-stat__value${tone ? ` work-stat__value--${tone}` : ""}`}>{value}</span></>;
  return onClick ? <button type="button" className="work-stat card card--interactive" onClick={onClick}>{body}</button> : <div className="work-stat card">{body}</div>;
}

function WorkDetail({ e, onBack }: { e: WorkEntry; onBack: () => void }) {
  const t = anyTask(e.taskCode);
  const ref = t?.steps.find((s) => s.mediaKey)?.mediaKey ?? REFERENCE_PICTURES.find((p) => p.modules.includes(e.label.split("-")[0]!))?.key;
  return (
    <Card className="work-detail">
      <div className="stack">
        <Button variant="ghost" size="sm" icon="back" className="work-detail__back" onClick={onBack}>All my work</Button>
        <div className="stack-sm">
          <span className="overline">{e.label} · {moduleName(e.label)}</span>
          <h2>{taskName(e)}</h2>
          <div className="row wrap">
            <Badge tone={STATUS[e.status].tone}>{STATUS[e.status].text}</Badge>
            {e.late && <Badge tone="warning">Done late</Badge>}
            {e.override && <Badge>Placard override</Badge>}
          </div>
        </div>
        {e.status === "returned" && <Banner tone="error">Supervisor: {e.comment ?? "Please do this task again."}</Banner>}
        {e.status === "missed" && <Banner>This task was not done. Your supervisor can see it.</Banner>}
        {e.status === "saved" && <Banner>Saved on this phone. It is sent when the network comes back.</Banner>}
        <dl className="kv">
          <dt>Due</dt><dd>{dateText(e.dueDate)}</dd>
          <dt>Done</dt><dd>{e.doneAt ? `${dateText(localDay(new Date(e.doneAt)))}, ${time(e.doneAt)}` : "Not done"}</dd>
        </dl>
        {e.readings.length > 0 && (
          <div className="stack-sm">
            <span className="field__label">Readings</span>
            <ul className="work-detail__readings">{e.readings.map((r) => <li key={r}>{r}</li>)}</ul>
          </div>
        )}
        {e.doneAt && (
          <figure className="work-detail__photo">
            {e.photoUrl ? <img src={e.photoUrl} alt="Your photo" />
              : ref ? <img src={referenceUrl(ref)} alt="" /> : null}
            <figcaption className="caption">{e.photoUrl ? "Your photo" : "Reference picture. The demo does not keep photos from earlier days."}</figcaption>
          </figure>
        )}
        {e.voice && (
          <div className="stack-sm">
            <span className="field__label">Your voice-note · {e.voice.seconds} s</span>
            <audio controls src={e.voice.url} className="voice__player" />
            <span className="small">{e.voice.transcript ?? <span className="muted">Transcript is made automatically after it is sent.</span>}</span>
          </div>
        )}
        <Link to={`/tasks/${e.taskCode}`} className="small">How this task is done</Link>
      </div>
    </Card>
  );
}
