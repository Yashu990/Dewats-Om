import { createContext, useContext, useMemo, useState, type ReactNode } from "react";
import { ALERTS, INBOX, OVERDUE, PROPOSALS, REVIEW, daysAgo } from "./data";

/** In-memory demo state so dashboard actions visibly work. Replaced by API calls (TanStack Query) later. */
function useDemoState() {
  const [review, setReview] = useState(REVIEW);
  const [inbox, setInbox] = useState(INBOX);
  const [alerts, setAlerts] = useState(ALERTS);
  const [overdue, setOverdue] = useState(OVERDUE);
  const [proposals, setProposals] = useState(PROPOSALS);
  const [log, setLog] = useState<string[]>([]);
  const note = (s: string) => setLog((l) => [s, ...l].slice(0, 5));

  return useMemo(() => ({
    review, inbox, alerts, overdue, proposals, log,
    decideReview(id: string, decision: "accept" | "return", comment?: string) {
      setReview((r) => r.filter((x) => x.id !== id));
      note(decision === "accept" ? "Task accepted" : `Task returned to operator: ${comment}`);
    },
    replyInbox(id: string, text: string, by: string) {
      setInbox((i) => i.map((x) => (x.id === id ? { ...x, replies: [...x.replies, { by, text, at: daysAgo(0) }] } : x)));
      note("Reply sent to operator");
    },
    resolveInbox(id: string) {
      setInbox((i) => i.map((x) => (x.id === id ? { ...x, resolved: true } : x)));
      note("Marked resolved");
    },
    resolveAlert(id: string, how: string) {
      setAlerts((a) => a.map((x) => (x.id === id ? { ...x, resolved: true } : x)));
      note(`Alert resolved: ${how}`);
    },
    closeOverdue(id: string, reason: string) {
      setOverdue((o) => o.filter((x) => x.id !== id));
      note(`Task closed with reason: ${reason}`);
    },
    reassignOverdue(id: string, to: string) {
      setOverdue((o) => o.filter((x) => x.id !== id));
      note(`Task reassigned to ${to}`);
    },
    decideProposal(id: string, approve: boolean) {
      setProposals((p) => p.filter((x) => x.id !== id));
      note(approve ? "Catalogue change approved" : "Catalogue change rejected");
    },
  }), [review, inbox, alerts, overdue, proposals, log]);
}

type DemoApi = ReturnType<typeof useDemoState>;
const Ctx = createContext<DemoApi | null>(null);

export function DemoProvider({ children }: { children: ReactNode }) {
  return <Ctx.Provider value={useDemoState()}>{children}</Ctx.Provider>;
}

export function useDemo() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useDemo outside DemoProvider");
  return v;
}
