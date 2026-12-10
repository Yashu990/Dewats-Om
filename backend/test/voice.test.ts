import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import * as s from "../src/db/schema.js";
import { createTestDb } from "../src/db/test-db.js";
import { correctTranscript, FakeSttProvider, queueTranscript, retryFailed, sttProviderFromEnv, transcribePending, type Db } from "../src/modules/voice/index.js";

// Design doc "Testing": transcription tests — Kannada and English voice-notes are transcribed and
// translated; one recorded offline is transcribed after it is sent; a supervisor's correction is saved and logged.

let db: Db;
const files = new Map<string, Uint8Array>();
const store = { read: async (p: string) => { const b = files.get(p); if (!b) throw new Error("missing"); return b; } };
const stt = new FakeSttProvider();

async function voiceNote(name: string, audio: number[], uploaded = true) {
  const id = crypto.randomUUID();
  const bytes = new Uint8Array(audio);
  files.set(`voice/${name}.webm`, bytes);
  await db.insert(s.media).values({ id, kind: "voice_note", storagePath: `voice/${name}.webm`, contentType: "audio/webm", bytes: bytes.length, uploaded });
  await queueTranscript(db, id);
  return { id, bytes };
}
const row = async (id: string) => (await db.select().from(s.transcript).where(eq(s.transcript.mediaId, id)))[0]!;

beforeAll(async () => {
  ({ db } = (await createTestDb()) as unknown as { db: Db });
});

describe("voice-note transcription", () => {
  it("Kannada: keeps the spoken text and adds the English translation", async () => {
    const kn = await voiceNote("kn", [1, 2, 3]);
    stt.register(kn.bytes, { language: "kn", text: "ಗ್ರೀಸ್ ಟ್ರ್ಯಾಪ್ ಉಕ್ಕಿ ಹರಿಯುತ್ತಿದೆ", english: "The grease trap is overflowing", confidence: 0.92 });
    expect(await transcribePending(db, stt, store)).toEqual({ done: 1, failed: 0, tooLong: 0 });
    expect(await row(kn.id)).toMatchObject({ status: "done", provider: "fake", language: "kn", text: "ಗ್ರೀಸ್ ಟ್ರ್ಯಾಪ್ ಉಕ್ಕಿ ಹರಿಯುತ್ತಿದೆ", englishText: "The grease trap is overflowing", lowConfidence: false });
  });

  it("English: no translation needed", async () => {
    const en = await voiceNote("en", [4, 5, 6]);
    stt.register(en.bytes, { language: "en", text: "Multiport valve handle is loose" });
    await transcribePending(db, stt, store);
    expect(await row(en.id)).toMatchObject({ status: "done", language: "en", englishText: "Multiport valve handle is loose" });
  });

  it("noisy site recording is labelled check the audio", async () => {
    const noisy = await voiceNote("noisy", [7, 8]);
    stt.register(noisy.bytes, { language: "kn", text: "ವಾಸನೆ ಜಾಸ್ತಿ", english: "Strong smell", confidence: 0.41 });
    await transcribePending(db, stt, store);
    expect((await row(noisy.id)).lowConfidence).toBe(true);
  });

  it("a voice-note recorded offline waits as pending, and is transcribed once it is sent", async () => {
    const off = await voiceNote("offline", [9, 9, 9], false);
    stt.register(off.bytes, { language: "en", text: "Pump is making noise" });
    await transcribePending(db, stt, store);
    expect((await row(off.id)).status).toBe("pending");
    await db.update(s.media).set({ uploaded: true }).where(eq(s.media.id, off.id));
    await transcribePending(db, stt, store);
    expect(await row(off.id)).toMatchObject({ status: "done", text: "Pump is making noise" });
  });

  it("enforces the 2-minute cap on the server and logs it", async () => {
    const long = await voiceNote("long", [10, 11]);
    stt.register(long.bytes, { language: "en", text: "…", durationSeconds: 300 });
    expect(await transcribePending(db, stt, store)).toMatchObject({ tooLong: 1 });
    expect((await row(long.id)).status).toBe("failed");
    const audit = await db.select().from(s.auditLog).where(eq(s.auditLog.entityId, long.id));
    expect(audit[0]!.action).toBe("rejected_too_long");
  });

  it("a provider failure is recorded and can be retried", async () => {
    const bad = await voiceNote("bad", [12]);
    stt.register(bad.bytes, { language: "en", text: "x", fail: true });
    expect(await transcribePending(db, stt, store)).toMatchObject({ failed: 1 });
    stt.register(bad.bytes, { language: "en", text: "Cover is broken" });
    await retryFailed(db);
    await transcribePending(db, stt, store);
    expect(await row(bad.id)).toMatchObject({ status: "done", text: "Cover is broken" });
  });

  it("supervisor correction is saved beside the original and written to the audit log", async () => {
    const note = await voiceNote("fix", [13, 14]);
    stt.register(note.bytes, { language: "en", text: "Screen is damaged" });
    await transcribePending(db, stt, store);
    const [sup] = await db.insert(s.appUser).values({ name: "Supervisor", phone: "+919000000099", role: "supervisor" }).returning();
    await correctTranscript(db, note.id, "Screen is damaged at the left side", { userId: sup!.id });
    expect(await row(note.id)).toMatchObject({ text: "Screen is damaged", correctedText: "Screen is damaged at the left side", correctedBy: sup!.id });
    const audit = await db.select().from(s.auditLog).where(eq(s.auditLog.entityId, note.id));
    expect(audit.at(-1)).toMatchObject({ action: "correct", actorId: sup!.id, after: { correctedText: "Screen is damaged at the left side" } });
    await expect(correctTranscript(db, note.id, "  ", { userId: sup!.id })).rejects.toThrow("empty");
  });

  it("queueing twice does not duplicate; switched off means no transcript", async () => {
    const twice = await voiceNote("twice", [15]);
    await queueTranscript(db, twice.id);
    expect(await db.select().from(s.transcript).where(eq(s.transcript.mediaId, twice.id))).toHaveLength(1);
    const offId = crypto.randomUUID();
    await db.insert(s.media).values({ id: offId, kind: "voice_note", storagePath: "voice/x.webm", contentType: "audio/webm", bytes: 1, uploaded: true });
    await queueTranscript(db, offId, false);
    expect(await db.select().from(s.transcript).where(eq(s.transcript.mediaId, offId))).toHaveLength(0);
  });

  it("provider comes from configuration; real ones need their account first", () => {
    expect(sttProviderFromEnv({}).name).toBe("fake");
    expect(() => sttProviderFromEnv({ STT_PROVIDER: "bhashini" })).toThrow("BHASHINI_USER_ID");
    expect(sttProviderFromEnv({ STT_PROVIDER: "bhashini", BHASHINI_USER_ID: "u", BHASHINI_API_KEY: "k" }).name).toBe("bhashini");
    expect(() => sttProviderFromEnv({ STT_PROVIDER: "other" })).toThrow("not supported");
  });
});
