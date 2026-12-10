import { spawn } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Lang, SttProvider } from "./stt.js";

/**
 * Bhashini (MeitY, Government of India) speech-to-text and translation.
 *
 * Bhashini's ULCA pipeline API works in two steps:
 *  1. "config": with the account's userID and ulcaApiKey, ask which service runs a task
 *     (asr = speech-to-text, translation) for a language. The answer gives a serviceId, the
 *     inference URL and an inference key. Kept for an hour, so there is one config call per task
 *     and language, not one per voice-note.
 *  2. "compute": send the audio (base64 WAV, 16 kHz mono) or text to the inference URL.
 *
 * Phones record compressed audio (Chrome / Android audio/webm, iPhone audio/mp4), which keeps uploads
 * small on rural networks. The server turns it into 16 kHz mono WAV with ffmpeg before sending it.
 * Bhashini gives no confidence score, so confidence is null and no transcript is labelled
 * "check the audio" for low confidence; the supervisor can still correct any transcript.
 */

export interface BhashiniOptions {
  userId: string;
  apiKey: string;
  /** MeitY's public pipeline unless the account has its own. */
  pipelineId?: string;
  configUrl?: string;
  /** For tests. */
  fetch?: typeof fetch;
  toWav?: (audio: Uint8Array, contentType: string) => Promise<Uint8Array>;
  now?: () => number;
}

export const BHASHINI_CONFIG_URL = "https://meity-auth.ulcacontrib.org/ulca/apis/v0/model/getModelsPipeline";
export const BHASHINI_MEITY_PIPELINE = "64392f96daac500b55c543cd";
const SAMPLE_RATE = 16_000;
const CONFIG_TTL_MS = 60 * 60 * 1000;

interface Endpoint { serviceId: string; url: string; header: string; key: string; at: number }

interface ConfigResponse {
  pipelineResponseConfig?: { taskType: string; config?: { serviceId: string }[] }[];
  pipelineInferenceAPIEndPoint?: { callbackUrl: string; inferenceApiKey: { name: string; value: string } };
}
interface ComputeResponse { pipelineResponse?: { taskType: string; output?: { source?: string; target?: string }[] }[] }

export class BhashiniError extends Error {}

export class BhashiniSttProvider implements SttProvider {
  readonly name = "bhashini";
  private readonly endpoints = new Map<string, Endpoint>();
  private readonly fetch: typeof fetch;
  private readonly toWav: (audio: Uint8Array, contentType: string) => Promise<Uint8Array>;
  private readonly now: () => number;

  constructor(private readonly o: BhashiniOptions) {
    if (!o.userId || !o.apiKey) throw new BhashiniError("Bhashini needs BHASHINI_USER_ID and BHASHINI_API_KEY.");
    this.fetch = o.fetch ?? fetch;
    this.toWav = o.toWav ?? ffmpegToWav;
    this.now = o.now ?? Date.now;
  }

  /**
   * Tries the languages in order (the operator's app language first) and keeps the first that
   * gives text: Bhashini needs the spoken language up front and has no automatic detection here.
   */
  async transcribe(audio: { bytes: Uint8Array; contentType: string }, languages: Lang[]) {
    const wav = /^audio\/(wav|x-wav|wave)$/.test(audio.contentType) ? audio.bytes : await this.toWav(audio.bytes, audio.contentType);
    const durationSeconds = wavSeconds(wav);
    const audioContent = Buffer.from(wav).toString("base64");
    for (const language of languages) {
      const ep = await this.endpoint("asr", language);
      const res = await this.compute(ep, {
        pipelineTasks: [{ taskType: "asr", config: { language: { sourceLanguage: language }, serviceId: ep.serviceId, audioFormat: "wav", samplingRate: SAMPLE_RATE } }],
        inputData: { audio: [{ audioContent }] },
      });
      const text = res.pipelineResponse?.find((p) => p.taskType === "asr")?.output?.[0]?.source?.trim();
      if (text) return { language, text, confidence: null, durationSeconds };
    }
    throw new BhashiniError("Bhashini heard no speech in this voice-note.");
  }

  async translate(text: string, from: Lang, to: "en") {
    const ep = await this.endpoint("translation", from, to);
    const res = await this.compute(ep, {
      pipelineTasks: [{ taskType: "translation", config: { language: { sourceLanguage: from, targetLanguage: to }, serviceId: ep.serviceId } }],
      inputData: { input: [{ source: text }] },
    });
    const out = res.pipelineResponse?.find((p) => p.taskType === "translation")?.output?.[0]?.target?.trim();
    if (!out) throw new BhashiniError("Bhashini returned no translation.");
    return out;
  }

  private async endpoint(task: "asr" | "translation", source: Lang, target?: "en"): Promise<Endpoint> {
    const k = `${task}:${source}:${target ?? ""}`;
    const cached = this.endpoints.get(k);
    if (cached && this.now() - cached.at < CONFIG_TTL_MS) return cached;
    const r = await this.fetch(this.o.configUrl ?? BHASHINI_CONFIG_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", userID: this.o.userId, ulcaApiKey: this.o.apiKey },
      body: JSON.stringify({
        pipelineTasks: [{ taskType: task, config: { language: target ? { sourceLanguage: source, targetLanguage: target } : { sourceLanguage: source } } }],
        pipelineRequestConfig: { pipelineId: this.o.pipelineId ?? BHASHINI_MEITY_PIPELINE },
      }),
    });
    if (!r.ok) throw new BhashiniError(`Bhashini config failed: HTTP ${r.status}${r.status === 401 || r.status === 403 ? " (check the user ID and API key)" : ""}`);
    const body = (await r.json()) as ConfigResponse;
    const serviceId = body.pipelineResponseConfig?.find((c) => c.taskType === task)?.config?.[0]?.serviceId;
    const api = body.pipelineInferenceAPIEndPoint;
    if (!serviceId || !api?.callbackUrl || !api.inferenceApiKey?.value) throw new BhashiniError(`Bhashini has no ${task} service for ${source}${target ? `→${target}` : ""}.`);
    const ep = { serviceId, url: api.callbackUrl, header: api.inferenceApiKey.name || "Authorization", key: api.inferenceApiKey.value, at: this.now() };
    this.endpoints.set(k, ep);
    return ep;
  }

  private async compute(ep: Endpoint, body: unknown): Promise<ComputeResponse> {
    const r = await this.fetch(ep.url, { method: "POST", headers: { "Content-Type": "application/json", [ep.header]: ep.key }, body: JSON.stringify(body) });
    if (!r.ok) {
      // An expired inference key: drop the cached config so the next try fetches a fresh one.
      if (r.status === 401 || r.status === 403) for (const [k, v] of this.endpoints) if (v === ep) this.endpoints.delete(k);
      throw new BhashiniError(`Bhashini compute failed: HTTP ${r.status}`);
    }
    return (await r.json()) as ComputeResponse;
  }
}

/** Length of a PCM WAV from its header (byte rate) and the data chunk size. */
export function wavSeconds(wav: Uint8Array): number {
  const v = new DataView(wav.buffer, wav.byteOffset, wav.byteLength);
  if (wav.byteLength < 44 || v.getUint32(0, false) !== 0x52494646 /* RIFF */) throw new BhashiniError("Not a WAV file.");
  const byteRate = v.getUint32(28, true);
  let off = 12;
  while (off + 8 <= wav.byteLength) {
    const id = v.getUint32(off, false);
    const size = v.getUint32(off + 4, true);
    if (id === 0x64617461 /* data */) return Math.min(size, wav.byteLength - off - 8) / byteRate;
    off += 8 + size + (size % 2);
  }
  throw new BhashiniError("WAV file has no audio data.");
}

/**
 * webm / mp4 / ogg → 16 kHz mono 16-bit WAV with ffmpeg (installed on the server). The input goes
 * through a temporary file: iPhone mp4 recordings cannot always be read from a pipe.
 */
export async function ffmpegToWav(audio: Uint8Array, _contentType: string): Promise<Uint8Array> {
  const dir = await mkdtemp(join(tmpdir(), "dewats-voice-"));
  const input = join(dir, "in");
  try {
    await writeFile(input, audio);
    return await new Promise((resolve, reject) => {
      const p = spawn("ffmpeg", ["-hide_banner", "-loglevel", "error", "-i", input, "-ac", "1", "-ar", String(SAMPLE_RATE), "-sample_fmt", "s16", "-f", "wav", "pipe:1"]);
      const out: Buffer[] = [];
      let err = "";
      p.stdout.on("data", (d: Buffer) => out.push(d));
      p.stderr.on("data", (d: Buffer) => { err += String(d); });
      p.on("error", (e) => reject(new BhashiniError(`ffmpeg is needed on the server to convert voice-notes: ${e.message}`)));
      p.on("close", (code) => (code === 0 ? resolve(new Uint8Array(Buffer.concat(out))) : reject(new BhashiniError(`ffmpeg could not read the voice-note: ${err.trim() || `exit ${code}`}`))));
    });
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
