/**
 * Tiny key-value store on the phone (IndexedDB). Unlike memory it survives closing the app,
 * restarting the phone and being offline; unlike localStorage it holds photos and voice-notes.
 */

const DB_NAME = "dewats";
const STORE = "kv";
let db: Promise<IDBDatabase> | null = null;

function open(): Promise<IDBDatabase> {
  db ??= new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => { db = null; reject(req.error ?? new Error("IndexedDB unavailable")); };
  });
  return db;
}

export async function idbGet<T>(key: string): Promise<T | undefined> {
  const d = await open();
  return new Promise((resolve, reject) => {
    const req = d.transaction(STORE).objectStore(STORE).get(key);
    req.onsuccess = () => resolve(req.result as T | undefined);
    req.onerror = () => reject(req.error);
  });
}

/** Resolves only once the write is on disk (transaction complete). */
export async function idbSet(key: string, value: unknown): Promise<void> {
  const d = await open();
  return new Promise((resolve, reject) => {
    const tx = d.transaction(STORE, "readwrite");
    tx.objectStore(STORE).put(value, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error ?? new Error("write aborted"));
  });
}

/** Ask the browser not to clear our storage when the phone is low on space (granted to installed apps). */
export function askToKeepStorage() {
  void navigator.storage?.persist?.().catch(() => undefined);
}
