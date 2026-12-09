import type { Lang, SttProvider } from "./stt.js";

/**
 * Stand-in speech-to-text for development and tests (plan: "Fake adapter returning canned transcripts"
 * until the STT provider account exists). Returns the transcript registered for the exact audio bytes,
 * so tests can check every branch: Kannada with translation, English, low confidence, too long, failure.
 */
export interface Canned { language: Lang; text: string; english?: string; confidence?: number; durationSeconds?: number; fail?: boolean }

export class FakeSttProvider implements SttProvider {
  readonly name = "fake";
  private readonly byAudio = new Map<string, Canned>();
  private readonly translations = new Map<string, string>();

  /** Register what the service "hears" in this audio. */
  register(audio: Uint8Array, canned: Canned) {
    this.byAudio.set(key(audio), canned);
    if (canned.english) this.translations.set(canned.text, canned.english);
  }

  async transcribe(audio: { bytes: Uint8Array }) {
    const c = this.byAudio.get(key(audio.bytes));
    if (!c || c.fail) throw new Error("fake STT: no transcript for this audio");
    return { language: c.language, text: c.text, confidence: c.confidence ?? 0.9, durationSeconds: c.durationSeconds ?? 20 };
  }

  async translate(text: string) {
    const t = this.translations.get(text);
    if (!t) throw new Error("fake STT: no translation registered");
    return t;
  }
}

const key = (bytes: Uint8Array) => Buffer.from(bytes).toString("base64");
