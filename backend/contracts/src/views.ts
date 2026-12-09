import { z } from "zod";
import { TaskDefinition } from "./catalogue.js";
import {
  Alert, Completion, Media, ModuleInstance, ReadingValue, System, TaskOccurrence, Transcript,
} from "./entities.js";
import { Language, MediaKind, Symptom } from "./enums.js";

/** Read models for supervisor and admin screens (design doc "Supervisor dashboard"). */

const Id = z.uuid();
const Ts = z.iso.datetime({ offset: true });

// ── Inbox: voice-notes and problem flags ─────────────────────────
export const InboxItemKind = z.enum(["voice_note", "problem_flag"]);
export type InboxItemKind = z.infer<typeof InboxItemKind>;

export const InboxReply = z.object({
  id: Id,
  authorId: Id,
  authorName: z.string(),
  message: z.string(),
  createdAt: Ts,
});

export const InboxItem = z.object({
  kind: InboxItemKind,
  /** Completion id for voice_note, problem flag id for problem_flag. */
  id: Id,
  systemId: Id,
  siteCode: z.string(),
  moduleInstanceId: Id,
  moduleLabel: z.string(),
  operatorId: Id,
  operatorName: z.string(),
  deviceTime: Ts,
  symptom: Symptom.nullable(),
  taskCode: z.string().nullable(),
  photoMediaId: Id.nullable(),
  voiceNoteMediaId: Id.nullable(),
  transcript: Transcript.nullable(),
  replies: z.array(InboxReply),
  resolvedAt: Ts.nullable(),
  resolution: z.string().nullable(),
});
export type InboxItem = z.infer<typeof InboxItem>;

// ── System page: the train drawn inlet to outlet ─────────────────
export const ModuleOverview = ModuleInstance.extend({
  /** Reference library keys from the module type, for the picture beside the site photo. */
  guideMediaKey: z.string().nullable(),
  healthyMediaKey: z.string().nullable(),
  nextDue: TaskOccurrence.nullable(),
  overdueCount: z.number().int().nonnegative(),
  /** Latest value of each reading on this module, e.g. sludge depth per chamber. */
  lastReadings: z.array(ReadingValue.extend({ taskCode: z.string(), at: Ts })),
  openAlerts: z.number().int().nonnegative(),
});

export const SystemOverview = z.object({
  system: System,
  modules: z.array(ModuleOverview),
  openAlerts: z.array(Alert),
  openProblems: z.number().int().nonnegative(),
  compliance30d: z.number().min(0).max(1),
  /** Recent sludge-depth history per module, as numbers (design doc: "sludge depth trend as numbers"). */
  sludgeTrend: z.array(z.object({ moduleInstanceId: Id, at: Ts, chamber: z.number().int().positive().optional(), cm: z.number() })),
});
export type SystemOverview = z.infer<typeof SystemOverview>;

// ── Review: completion beside the reference picture ──────────────
export const CompletionDetail = Completion.extend({
  operatorName: z.string(),
  photos: z.array(z.object({ mediaId: Id, slot: z.enum(["single", "before", "after"]), url: z.url().nullable() })),
  voiceNote: z.object({ mediaId: Id, url: z.url().nullable(), transcript: Transcript.nullable() }).nullable(),
  /** Earlier completions this one overwrote (last write wins; shown to the supervisor). */
  superseded: z.array(Completion),
  placardOverride: z.object({ id: Id, reason: z.string().nullable(), approvedBy: Id.nullable() }).nullable(),
});

export const OccurrenceDetail = z.object({
  occurrence: TaskOccurrence,
  system: System.pick({ id: true, siteCode: true, name: true }),
  module: ModuleInstance.pick({ id: true, label: true, moduleCode: true, siteMediaId: true }),
  task: TaskDefinition,
  /** Reference picture keys used by the task's steps, plus the module's healthy-state picture. */
  referenceMediaKeys: z.array(z.string()),
  completion: CompletionDetail.nullable(),
  alerts: z.array(Alert),
});
export type OccurrenceDetail = z.infer<typeof OccurrenceDetail>;

export const ReviewQueueItem = z.object({
  occurrence: TaskOccurrence,
  siteCode: z.string(),
  moduleLabel: z.string(),
  taskName: z.string(),
  operatorName: z.string(),
  completedAt: Ts,
  photoCount: z.number().int().nonnegative(),
  flags: z.object({ outsideGeofence: z.boolean(), timeSkew: z.boolean(), placardOverride: z.boolean(), mediaPending: z.boolean() }),
});

// ── Admin: reference library, proposals, WhatsApp templates ─────
export const ReferenceMediaMeta = z.object({
  kind: MediaKind.extract(["reference_howto", "reference_healthy", "reference_guide", "step_audio", "training_video"]),
  /** Library key, e.g. "GT.CLEANING"; task steps and module types point to it. */
  key: z.string().regex(/^[A-Z0-9_.]+$/),
  language: Language.nullable(),
  /** Null = all states; set for a state-specific version. */
  stateLgdCode: z.string().nullable(),
  caption: z.record(Language, z.string()).nullable(),
});

export const LibraryEntry = Media.extend({ url: z.url().nullable() });

export const TaskProposal = z.object({
  id: Id,
  taskCode: z.string(),
  definition: TaskDefinition,
  /** Current live definition, for a side-by-side diff; null for a new task. */
  current: TaskDefinition.nullable(),
  status: z.enum(["pending", "approved", "rejected"]),
  proposedBy: Id,
  decidedBy: Id.nullable(),
  decidedAt: Ts.nullable(),
  rejectReason: z.string().nullable(),
  createdAt: Ts,
});

/** What a template is used for: an alert type, or an escalation tier. */
export const TemplatePurpose = z.string().regex(/^(alert\.[a-z_]+|escalation\.day[0-3]|reminder\.[a-z_]+)$/);

export const WhatsAppTemplate = z.object({
  purpose: TemplatePurpose,
  language: Language,
  /** Name of the Meta-approved template at the provider. */
  providerTemplateName: z.string().min(1),
  /** Order of the template's {{1}}, {{2}}… parameters. */
  params: z.array(z.enum(["site_code", "module", "task", "due_date", "link", "message", "recipient_name"])),
  active: z.boolean(),
});
export type WhatsAppTemplate = z.infer<typeof WhatsAppTemplate>;
