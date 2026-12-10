import { CONFIG_DEFAULTS } from "@dewats/contracts";
import { and, eq } from "drizzle-orm";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import * as s from "../../db/schema.js";

/**
 * Voice-note transcription (design doc "Voice-notes and transcripts"; plan lane B6).
 *
 * After a voice-note reaches the server, a background job sends it to a speech-to-text service through
 * a provider adapter (same pattern as WhatsApp), keeps the transcript in the language spoken plus a
 * machine translation into English, labels low-confidence results "check the audio", and lets the
 * supervisor correct a transcript; the correction is kept beside the original and written to the audit log.
 */

export type Db = PgDatabase<PgQueryResultHKT, typeof s>;
export type Lang = "en" | "kn";

/** Speech-to-text and translation service (Bhashini, Google Cloud, Azure AI Speech… India region). */
export interface SttProvider {
  readonly name: string;
  transcribe(audio: { bytes: Uint8Array; contentType: string }, languages: Lang[]): Promise<{
    language: Lang;
    text: string;
    /** 0–1, as reported by the service; null when the service gives no score (Bhashini). */
    confidence: number | null;
    durationSeconds: number;
  }>;
  translate(text: string, from: Lang, to: "en"): Promise<string>;
}

/** Where uploaded media bytes live (Supabase Storage in production). */
export interface MediaStore {
  read(storagePath: string): Promise<Uint8Array>;
}

export const LOW_CONFIDENCE_BELOW = 0.6;
/** Grace over the 2-minute cap for recorder start/stop jitter. */
const LENGTH_GRACE_SECONDS = 5;

/** Called when a voice-note upload completes: queue it (idempotent). Skipped when transcription is switched off. */
export async function queueTranscript(db: Db, mediaId: string, enabled = CONFIG_DEFAULTS.voiceTranscriptionEnabled) {
  if (!enabled) return;
  await db.insert(s.transcript).values({ mediaId, status: "pending" }).onConflictDoNothing();
}

export interface JobResult { done: number; failed: number; tooLong: number }

/**
 * Transcribe every pending voice-note. Safe to run on a schedule: a row is only picked while pending,
 * and a failure is recorded so the supervisor sees "transcript failed" instead of waiting forever.
 */
export async function transcribePending(db: Db, provider: SttProvider, store: MediaStore, opts: {
  languages?: Lang[]; maxSeconds?: number; lowConfidenceBelow?: number; limit?: number;
} = {}): Promise<JobResult> {
  const languages = opts.languages ?? ["kn", "en"];
  const maxSeconds = opts.maxSeconds ?? CONFIG_DEFAULTS.voiceNoteMaxSeconds;
  const lowBelow = opts.lowConfidenceBelow ?? LOW_CONFIDENCE_BELOW;
  const rows = await db.select({ mediaId: s.transcript.mediaId, storagePath: s.media.storagePath, contentType: s.media.contentType })
    .from(s.transcript).innerJoin(s.media, eq(s.media.id, s.transcript.mediaId))
    .where(and(eq(s.transcript.status, "pending"), eq(s.media.kind, "voice_note"), eq(s.media.uploaded, true)))
    .limit(opts.limit ?? 50);

  const result: JobResult = { done: 0, failed: 0, tooLong: 0 };
  for (const row of rows) {
    try {
      const bytes = await store.read(row.storagePath);
      const heard = await provider.transcribe({ bytes, contentType: row.contentType }, languages);
      if (heard.durationSeconds > maxSeconds + LENGTH_GRACE_SECONDS) {
        // 2-minute cap enforced on the server too: keep cost predictable; the audio is still kept.
        await db.update(s.transcript).set({ status: "failed", provider: provider.name }).where(eq(s.transcript.mediaId, row.mediaId));
        await db.insert(s.auditLog).values({ entity: "transcript", entityId: row.mediaId, action: "rejected_too_long", after: { durationSeconds: heard.durationSeconds, maxSeconds } });
        result.tooLong++;
        continue;
      }
      const englishText = heard.language === "en" ? heard.text : await provider.translate(heard.text, heard.language, "en");
      await db.update(s.transcript).set({
        status: "done", provider: provider.name, language: heard.language, text: heard.text, englishText,
        confidence: heard.confidence, lowConfidence: heard.confidence !== null && heard.confidence < lowBelow,
      }).where(eq(s.transcript.mediaId, row.mediaId));
      result.done++;
    } catch {
      await db.update(s.transcript).set({ status: "failed", provider: provider.name }).where(eq(s.transcript.mediaId, row.mediaId));
      result.failed++;
    }
  }
  return result;
}

/** A failed transcript can be tried again (e.g. after a provider outage). */
export async function retryFailed(db: Db) {
  await db.update(s.transcript).set({ status: "pending" }).where(eq(s.transcript.status, "failed"));
}

/** Supervisor's correction: saved beside the original (never replaces it) and written to the audit log. */
export async function correctTranscript(db: Db, mediaId: string, correctedText: string, by: { userId: string; systemId?: string }) {
  const text = correctedText.trim();
  if (!text) throw new Error("Correction is empty");
  const [before] = await db.select().from(s.transcript).where(eq(s.transcript.mediaId, mediaId));
  if (!before) throw new Error("No transcript for this voice-note");
  const [after] = await db.update(s.transcript)
    .set({ correctedText: text, correctedBy: by.userId, correctedAt: new Date() })
    .where(eq(s.transcript.mediaId, mediaId)).returning();
  await db.insert(s.auditLog).values({
    actorId: by.userId, entity: "transcript", entityId: mediaId, systemId: by.systemId ?? null, action: "correct",
    before: { text: before.text, correctedText: before.correctedText }, after: { correctedText: text },
  });
  return after!;
}
