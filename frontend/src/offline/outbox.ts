import { useSyncExternalStore } from "react";
import { idbGet, idbSet } from "./idb";

/**
 * Outbox: everything the operator sends (completed tasks, problem flags, placard-override requests)
 * is first written to the phone, then sent in order when there is a network.
 *
 * Rules:
 * - An item is saved on the phone before the operator sees "Saved".
 * - Items are sent oldest first; a failure stops the round and is retried later (network back,
 *   app reopened, every 30 seconds). Each item carries its own id so the server can ignore repeats.
 * - An unsent item is never deleted. Sent items are kept for the day, then cleared.
 */

export type OutboxKind = "completion" | "flag" | "override";
export interface OutboxItem<P = unknown> {
  id: string;
  kind: OutboxKind;
  at: string; // when it was saved on the phone
  payload: P;
  attempts: number;
  sentAt?: string;
}

/** Sends one item to the server; throws if it could not be sent. */
export type Transport = (item: OutboxItem) => Promise<void>;

const KEY = "outbox";
const RETRY_MS = 30_000;

let items: OutboxItem[] = [];
let sending = false;
/** The phone refused to save (storage full or blocked): the operator must not close the app. */
let saveFailed = false;
let transport: Transport = () => Promise.reject(new Error("No connection to the server yet"));
let loading: Promise<void> | null = null;

export interface OutboxState { items: OutboxItem[]; pending: number; sending: boolean; saveFailed: boolean }
let snapshot: OutboxState = { items, pending: 0, sending, saveFailed };
const listeners = new Set<() => void>();
function emit() {
  snapshot = { items, pending: items.filter((i) => !i.sentAt).length, sending, saveFailed };
  listeners.forEach((l) => l());
}

async function persist() {
  try { await idbSet(KEY, items); saveFailed = false; }
  catch { saveFailed = true; }
  emit();
}

/** Read the outbox from the phone. Sent items from earlier days are cleared; unsent ones always stay. */
export function loadOutbox(): Promise<void> {
  loading ??= (async () => {
    try {
      const stored = (await idbGet<OutboxItem[]>(KEY)) ?? [];
      const today = new Date().toISOString().slice(0, 10);
      // Keep anything added while we were reading.
      items = [...stored.filter((i) => !i.sentAt || i.sentAt.slice(0, 10) === today), ...items.filter((i) => !stored.some((s) => s.id === i.id))];
    } catch { saveFailed = true; }
    emit();
  })();
  return loading;
}

export function setTransport(t: Transport) { transport = t; }

/** Save an item on the phone, then try to send it. Resolves once it is saved (not sent). */
export async function enqueue<P>(kind: OutboxKind, id: string, payload: P): Promise<void> {
  if (items.some((i) => i.id === id)) return;
  items = [...items, { id, kind, at: new Date().toISOString(), payload, attempts: 0 }];
  await persist();
  void flush();
}

/** Send what is waiting, oldest first. Stops at the first failure; the next round retries it. */
export async function flush(): Promise<void> {
  if (sending) return;
  sending = true; emit();
  try {
    for (;;) {
      const next = items.find((i) => !i.sentAt);
      if (!next) break;
      try {
        await transport(next);
        items = items.map((i) => (i.id === next.id ? { ...i, sentAt: new Date().toISOString() } : i));
        await persist();
      } catch {
        items = items.map((i) => (i.id === next.id ? { ...i, attempts: i.attempts + 1 } : i));
        await persist();
        break;
      }
    }
  } finally { sending = false; emit(); }
}

let started = false;
/** Retry when the network comes back, when the app is brought to the front, and every 30 seconds. */
export function startSync() {
  if (started) return;
  started = true;
  window.addEventListener("online", () => void flush());
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") void flush(); });
  window.setInterval(() => { if (snapshot.pending) void flush(); }, RETRY_MS);
  void flush();
}

export const outboxItems = () => items;

const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
export function useOutbox(): OutboxState { return useSyncExternalStore(subscribe, () => snapshot); }
