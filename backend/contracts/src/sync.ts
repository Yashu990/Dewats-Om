import { z } from "zod";
import { ConfigValues } from "./config.js";
import { ModuleType, TaskDefinition } from "./catalogue.js";
import {
  AvailabilityInput, CompletionInput, LoadEntryInput, Media, ModuleInstance, ProblemFlagInput, System, TaskOccurrence,
} from "./entities.js";

/**
 * Sync protocol (PLAN.md §6). Online first: the device pushes at once when it can,
 * otherwise items wait in the outbox. Pull is delta-based after the first call.
 */

export const PullRequest = z.object({
  /** Opaque cursor from the previous pull; omit for a full pull. */
  cursor: z.string().optional(),
  deviceId: z.string().min(8),
});

export const MediaManifestEntry = Media.pick({ id: true, key: true, kind: true, language: true, bytes: true, sha256: true }).extend({
  url: z.url(),
});

export const PullResponse = z.object({
  cursor: z.string(),
  full: z.boolean(),
  serverTime: z.iso.datetime({ offset: true }),
  systems: z.array(System),
  moduleInstances: z.array(ModuleInstance),
  /** Rolling scheduling horizon (default 14 days) plus anything still open. */
  occurrences: z.array(TaskOccurrence),
  /** Ids no longer visible to this device (reassigned, closed). */
  removed: z.object({ occurrenceIds: z.array(z.uuid()), moduleInstanceIds: z.array(z.uuid()), systemIds: z.array(z.uuid()) }),
  catalogue: z.object({ version: z.number().int(), moduleTypes: z.array(ModuleType), tasks: z.array(TaskDefinition) }).nullable(),
  mediaManifest: z.array(MediaManifestEntry),
  config: z.record(z.uuid(), ConfigValues),
  qrPublicKeyJwk: z.record(z.string(), z.unknown()),
  /** If higher than the version the device's PIN was set for, the device must ask for OTP + a new PIN. */
  pinVersion: z.number().int().positive(),
});
export type PullResponse = z.infer<typeof PullResponse>;

export const OutboxItem = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("completion"), clientId: z.uuid(), payload: CompletionInput }),
  z.object({ kind: z.literal("problem_flag"), clientId: z.uuid(), payload: ProblemFlagInput }),
  z.object({ kind: z.literal("load_entry"), clientId: z.uuid(), payload: LoadEntryInput }),
  z.object({ kind: z.literal("availability"), clientId: z.uuid(), payload: AvailabilityInput }),
  z.object({
    kind: z.literal("disposal"),
    clientId: z.uuid(),
    payload: z.object({ id: z.uuid(), afterCompletionId: z.uuid(), facility: z.string(), deviceTime: z.iso.datetime({ offset: true }) }),
  }),
]);
export type OutboxItem = z.infer<typeof OutboxItem>;

export const PushRequest = z.object({
  deviceId: z.string().min(8),
  deviceTime: z.iso.datetime({ offset: true }),
  items: z.array(OutboxItem).max(200),
});

export const PushItemResult = z.discriminatedUnion("status", [
  z.object({ clientId: z.uuid(), status: z.literal("accepted"), messages: z.array(z.string()) }),
  /** Already received earlier; safe to drop from the outbox. */
  z.object({ clientId: z.uuid(), status: z.literal("duplicate") }),
  /** Will never succeed; keep for the user to see, do not retry. */
  z.object({ clientId: z.uuid(), status: z.literal("rejected"), reason: z.string() }),
]);

export const PushResponse = z.object({ results: z.array(PushItemResult), serverTime: z.iso.datetime({ offset: true }) });
export type PushResponse = z.infer<typeof PushResponse>;

export const PresignRequest = z.object({
  mediaId: z.uuid(),
  kind: Media.shape.kind,
  contentType: z.string(),
  bytes: z.number().int().positive(),
});
export const PresignResponse = z.object({ uploadUrl: z.url(), expiresAt: z.iso.datetime({ offset: true }) });
