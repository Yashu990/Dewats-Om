import { FakeSttProvider } from "./fake.js";
import type { SttProvider } from "./stt.js";

export * from "./stt.js";
export { FakeSttProvider } from "./fake.js";

/**
 * The provider is chosen by configuration, so it can be changed with no code change (design doc).
 * Real adapters (Bhashini, Google Cloud Speech-to-Text, Azure AI Speech; India-region endpoint) are
 * added here once the provider account exists; until then only the fake one runs.
 */
export function sttProviderFromEnv(env: Record<string, string | undefined> = process.env): SttProvider {
  const name = env.STT_PROVIDER ?? "fake";
  if (name === "fake") return new FakeSttProvider();
  throw new Error(`STT provider "${name}" is not set up yet: it needs the provider account and its adapter (bhashini, google or azure).`);
}
