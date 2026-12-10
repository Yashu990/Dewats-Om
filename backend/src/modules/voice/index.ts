import { BhashiniSttProvider } from "./bhashini.js";
import { FakeSttProvider } from "./fake.js";
import type { SttProvider } from "./stt.js";

export * from "./stt.js";
export { FakeSttProvider } from "./fake.js";
export { BhashiniSttProvider, BhashiniError, ffmpegToWav, wavSeconds } from "./bhashini.js";

/**
 * The provider is chosen by configuration, so it can be changed with no code change (design doc).
 * STT_PROVIDER=bhashini uses Bhashini (MeitY); "fake" is for development and tests.
 * Google Cloud Speech-to-Text or Azure AI Speech can be added as further adapters behind the same interface.
 */
export function sttProviderFromEnv(env: Record<string, string | undefined> = process.env): SttProvider {
  const name = env.STT_PROVIDER ?? "fake";
  if (name === "fake") return new FakeSttProvider();
  if (name === "bhashini") return new BhashiniSttProvider({ userId: env.BHASHINI_USER_ID ?? "", apiKey: env.BHASHINI_API_KEY ?? "", pipelineId: env.BHASHINI_PIPELINE_ID || undefined });
  throw new Error(`STT provider "${name}" is not supported: use "bhashini" or "fake".`);
}
