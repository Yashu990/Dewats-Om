import { describe, expect, it } from "vitest";
import { BhashiniError, BhashiniSttProvider, wavSeconds } from "../src/modules/voice/index.js";

/** A silent 16 kHz mono 16-bit WAV of the given length. */
function wav(seconds: number) {
  const data = Math.round(seconds * 16000) * 2;
  const b = Buffer.alloc(44 + data);
  b.write("RIFF", 0); b.writeUInt32LE(36 + data, 4); b.write("WAVE", 8);
  b.write("fmt ", 12); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(16000, 24); b.writeUInt32LE(32000, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34);
  b.write("data", 36); b.writeUInt32LE(data, 40);
  return new Uint8Array(b);
}

interface Call { url: string; headers: Record<string, string>; body: any }

/** Stand-in for Bhashini's config and compute endpoints. */
function fakeBhashini(answers: { asr?: Record<string, string>; translation?: string; configStatus?: number; computeStatus?: number[] }) {
  const calls: Call[] = [];
  const computeStatus = [...(answers.computeStatus ?? [])];
  const f = (async (url: string, init: RequestInit) => {
    const body = JSON.parse(String(init.body));
    calls.push({ url, headers: init.headers as Record<string, string>, body });
    const json = (status: number, v: unknown) => new Response(JSON.stringify(v), { status });
    if (url.includes("getModelsPipeline")) {
      if (answers.configStatus) return json(answers.configStatus, {});
      const t = body.pipelineTasks[0];
      return json(200, {
        pipelineResponseConfig: [{ taskType: t.taskType, config: [{ serviceId: `${t.taskType}-${t.config.language.sourceLanguage}` }] }],
        pipelineInferenceAPIEndPoint: { callbackUrl: "https://dhruva.example/compute", inferenceApiKey: { name: "Authorization", value: "infer-key" } },
      });
    }
    const st = computeStatus.shift();
    if (st) return json(st, {});
    const t = body.pipelineTasks[0];
    if (t.taskType === "asr") return json(200, { pipelineResponse: [{ taskType: "asr", output: [{ source: answers.asr?.[t.config.language.sourceLanguage] ?? "" }] }] });
    return json(200, { pipelineResponse: [{ taskType: "translation", output: [{ source: body.inputData.input[0].source, target: answers.translation }] }] });
  }) as unknown as typeof fetch;
  return { f, calls };
}

const toWav = async () => wav(12);

describe("Bhashini speech-to-text", () => {
  it("converts the recording, sends 16 kHz WAV with the account keys, and reads the transcript", async () => {
    const { f, calls } = fakeBhashini({ asr: { kn: "ಗ್ರೀಸ್ ಟ್ರ್ಯಾಪ್ ತುಂಬಿದೆ" } });
    const stt = new BhashiniSttProvider({ userId: "user-1", apiKey: "ulca-key", fetch: f, toWav });
    const r = await stt.transcribe({ bytes: new Uint8Array([1, 2]), contentType: "audio/webm" }, ["kn", "en"]);
    expect(r).toEqual({ language: "kn", text: "ಗ್ರೀಸ್ ಟ್ರ್ಯಾಪ್ ತುಂಬಿದೆ", confidence: null, durationSeconds: 12 });
    expect(calls[0]!.headers).toMatchObject({ userID: "user-1", ulcaApiKey: "ulca-key" });
    expect(calls[0]!.body.pipelineRequestConfig.pipelineId).toBe("64392f96daac500b55c543cd");
    expect(calls[1]!.headers).toMatchObject({ Authorization: "infer-key" });
    expect(calls[1]!.body.pipelineTasks[0].config).toMatchObject({ serviceId: "asr-kn", audioFormat: "wav", samplingRate: 16000 });
    expect(Buffer.from(calls[1]!.body.inputData.audio[0].audioContent, "base64").length).toBe(44 + 12 * 32000);
  });

  it("tries the next language when nothing is heard in the first", async () => {
    const { f } = fakeBhashini({ asr: { kn: "", en: "Pump is making noise" } });
    const stt = new BhashiniSttProvider({ userId: "u", apiKey: "k", fetch: f, toWav });
    expect((await stt.transcribe({ bytes: new Uint8Array([1]), contentType: "audio/mp4" }, ["kn", "en"])).language).toBe("en");
  });

  it("fails clearly when no speech is heard", async () => {
    const { f } = fakeBhashini({ asr: {} });
    const stt = new BhashiniSttProvider({ userId: "u", apiKey: "k", fetch: f, toWav });
    await expect(stt.transcribe({ bytes: new Uint8Array([1]), contentType: "audio/webm" }, ["kn"])).rejects.toThrow("no speech");
  });

  it("translates Kannada to English", async () => {
    const { f, calls } = fakeBhashini({ translation: "Grease trap is full" });
    const stt = new BhashiniSttProvider({ userId: "u", apiKey: "k", fetch: f, toWav });
    expect(await stt.translate("ಗ್ರೀಸ್ ಟ್ರ್ಯಾಪ್ ತುಂಬಿದೆ", "kn", "en")).toBe("Grease trap is full");
    expect(calls[0]!.body.pipelineTasks[0].config.language).toEqual({ sourceLanguage: "kn", targetLanguage: "en" });
  });

  it("asks for the service once per hour, and again after the inference key is refused", async () => {
    let t = 0;
    const { f, calls } = fakeBhashini({ asr: { en: "ok" }, computeStatus: [0, 0, 401] });
    const stt = new BhashiniSttProvider({ userId: "u", apiKey: "k", fetch: f, toWav, now: () => t });
    const audio = { bytes: wav(3), contentType: "audio/wav" };
    await stt.transcribe(audio, ["en"]);
    await stt.transcribe(audio, ["en"]);
    expect(calls.filter((c) => c.url.includes("getModelsPipeline"))).toHaveLength(1);
    await expect(stt.transcribe(audio, ["en"])).rejects.toThrow("HTTP 401");
    await stt.transcribe(audio, ["en"]);
    expect(calls.filter((c) => c.url.includes("getModelsPipeline"))).toHaveLength(2);
    t = 2 * 60 * 60 * 1000;
    await stt.transcribe(audio, ["en"]);
    expect(calls.filter((c) => c.url.includes("getModelsPipeline"))).toHaveLength(3);
  });

  it("explains a refused account key", async () => {
    const { f } = fakeBhashini({ configStatus: 401 });
    const stt = new BhashiniSttProvider({ userId: "u", apiKey: "bad", fetch: f, toWav });
    await expect(stt.translate("x", "kn", "en")).rejects.toThrow("check the user ID and API key");
  });

  it("needs the account keys", () => {
    expect(() => new BhashiniSttProvider({ userId: "", apiKey: "" })).toThrow(BhashiniError);
  });

  it("reads a WAV's length, including ffmpeg's streamed header with an unknown size", () => {
    expect(wavSeconds(wav(2.5))).toBe(2.5);
    const streamed = wav(4);
    Buffer.from(streamed.buffer).writeUInt32LE(0xffffffff, 40);
    expect(wavSeconds(streamed)).toBe(4);
    expect(() => wavSeconds(new Uint8Array(10))).toThrow("Not a WAV");
  });
});
