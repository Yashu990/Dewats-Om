import { z } from "zod";
import { ModuleType, TaskDefinition } from "./catalogue.js";
import { ConfigValues, ModuleInstanceParams } from "./config.js";
import {
  Alert, Jurisdiction, Media, ModuleInstance, Notification, PerformanceReport, System, TaskOccurrence, Transcript, User,
} from "./entities.js";
import { Language, LoadCaptureMethod, ModuleCode, OnboardingPath, Role, SamplingPoint, SystemSource, SystemType } from "./enums.js";
import { HandOverRecordV1 } from "./handover.js";
import type { Capability } from "./permissions.js";
import { PresignRequest, PresignResponse, PullRequest, PullResponse, PushRequest, PushResponse } from "./sync.js";
import {
  InboxItem, InboxItemKind, InboxReply, LibraryEntry, OccurrenceDetail, ReferenceMediaMeta, ReviewQueueItem, SystemOverview,
  TaskProposal, TemplatePurpose, WhatsAppTemplate,
} from "./views.js";

/**
 * Route table: the single list of API endpoints. Backend lanes implement these;
 * frontend mocks are generated from them. Adding or changing a route is a `contract:` PR (PLAN.md §1).
 *
 * `lane` names the owner (PLAN.md §4). `auth: "public"` routes need no session;
 * `capability` is checked with grantFor(); omit it for routes any signed-in user may call (scoped by VIEW_SCOPE).
 */
export interface RouteDef {
  method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  path: string;
  lane: "B1" | "B2" | "B3" | "B4" | "B5" | "B6";
  auth?: "public";
  capability?: Capability;
  params?: z.ZodType;
  query?: z.ZodType;
  body?: z.ZodType;
  response: z.ZodType;
}

const Id = z.uuid();
const IdParam = z.object({ id: Id });
const Ok = z.object({ ok: z.literal(true) });
const Page = <T extends z.ZodType>(item: T) => z.object({ items: z.array(item), nextCursor: z.string().nullable() });
const PageQuery = z.object({ cursor: z.string().optional(), limit: z.coerce.number().int().min(1).max(200).default(50) });

export const Session = z.object({ accessToken: z.string(), refreshToken: z.string(), expiresAt: z.iso.datetime({ offset: true }), user: User });

export const CreateSystemBody = z.object({
  name: z.string().min(1),
  path: OnboardingPath,
  type: SystemType,
  source: SystemSource,
  jurisdictionId: Id,
  designCapacityKld: z.number().positive(),
  loadCaptureMethod: LoadCaptureMethod,
});

export const TrainBody = z.object({
  modules: z.array(z.object({
    id: Id.optional(),
    moduleCode: ModuleCode,
    sequence: z.number().int().positive(),
    upstreamSequences: z.array(z.number().int().positive()).default([]),
    chambers: z.number().int().positive().nullable().default(null),
    subAssets: z.array(z.string()).default([]),
    params: ModuleInstanceParams.default({}),
  })).min(1),
});

export const BindingBody = z.object({
  overrides: z.array(z.object({
    taskCode: z.string(),
    enabled: z.boolean(),
    frequency: TaskDefinition.shape.frequency.optional(),
  })),
});

export const routes = {
  // ── B1 platform ────────────────────────────────────────────────
  requestOtp: { method: "POST", path: "/auth/otp", lane: "B1", auth: "public", body: z.object({ phone: User.shape.phone }), response: Ok },
  /** Registers the device on success. The app then asks the user to set a PIN (pin.ts) unless one is already set for this user's current pinVersion. */
  verifyOtp: { method: "POST", path: "/auth/otp/verify", lane: "B1", auth: "public", body: z.object({ phone: User.shape.phone, code: z.string().regex(/^\d{4,8}$/), deviceId: z.string().min(8) }), response: Session },
  /** Ends the session on this device (Supabase sign-out). */
  logout: { method: "POST", path: "/auth/logout", lane: "B1", body: z.object({ deviceId: z.string().min(8) }), response: Ok },
  /** Records that a PIN was set on this device; the PIN itself never leaves the device. */
  pinSet: { method: "POST", path: "/me/pin", lane: "B1", body: z.object({ deviceId: z.string().min(8), pinVersion: z.number().int().positive() }), response: Ok },
  refresh: { method: "POST", path: "/auth/refresh", lane: "B1", auth: "public", body: z.object({ refreshToken: z.string() }), response: Session },
  me: { method: "GET", path: "/me", lane: "B1", response: User },
  updateMe: { method: "PATCH", path: "/me", lane: "B1", body: z.object({ language: Language.optional() }), response: User },
  listUsers: { method: "GET", path: "/users", lane: "B1", capability: "users.manage", query: PageQuery.extend({ role: Role.optional() }), response: Page(User) },
  createUser: { method: "POST", path: "/users", lane: "B1", capability: "users.manage", body: User.omit({ id: true, active: true }), response: User },
  updateUser: { method: "PATCH", path: "/users/:id", lane: "B1", capability: "users.manage", params: IdParam, body: User.omit({ id: true }).partial(), response: User },
  /** Increments the user's pinVersion and signs them out everywhere; next use needs OTP and a new PIN. Audited. */
  resetPin: { method: "POST", path: "/users/:id/reset-pin", lane: "B1", capability: "users.manage", params: IdParam, response: z.object({ pinVersion: z.number().int().positive() }) },
  jurisdictions: { method: "GET", path: "/jurisdictions", lane: "B1", query: z.object({ parentId: Id.optional() }), response: z.array(Jurisdiction) },
  auditLog: {
    method: "GET", path: "/audit", lane: "B1", capability: "audit.view",
    query: PageQuery.extend({ systemId: Id.optional(), entity: z.string().optional() }),
    response: Page(z.object({ id: z.number().int(), at: z.string(), actorId: Id.nullable(), entity: z.string(), entityId: z.string(), action: z.string(), before: z.unknown(), after: z.unknown(), reason: z.string().nullable() })),
  },

  // ── B2 catalogue and media ─────────────────────────────────────
  catalogue: { method: "GET", path: "/catalogue", lane: "B2", response: z.object({ version: z.number().int(), moduleTypes: z.array(ModuleType), tasks: z.array(TaskDefinition) }) },
  upsertModuleType: { method: "PUT", path: "/catalogue/module-types/:code", lane: "B2", capability: "catalogue.edit", params: z.object({ code: ModuleCode }), body: ModuleType, response: ModuleType },
  proposeTask: { method: "POST", path: "/catalogue/tasks/proposals", lane: "B2", capability: "catalogue.edit", body: TaskDefinition, response: z.object({ proposalId: Id }) },
  approveProposal: { method: "POST", path: "/catalogue/tasks/proposals/:id/approve", lane: "B2", capability: "catalogue.edit", params: IdParam, response: TaskDefinition },
  presignMedia: { method: "POST", path: "/media/presign", lane: "B2", body: PresignRequest, response: PresignResponse },
  completeMediaUpload: { method: "POST", path: "/media/:id/uploaded", lane: "B2", params: IdParam, response: Media },
  mediaUrl: { method: "GET", path: "/media/:id/url", lane: "B2", params: IdParam, response: z.object({ url: z.url(), expiresAt: z.string() }) },

  // ── B3 systems, onboarding, placards, hand-over ────────────────
  listSystems: { method: "GET", path: "/systems", lane: "B3", query: PageQuery, response: Page(System) },
  getSystem: { method: "GET", path: "/systems/:id", lane: "B3", params: IdParam, response: System.extend({ modules: z.array(ModuleInstance) }) },
  createSystem: { method: "POST", path: "/systems", lane: "B3", capability: "system.register", body: CreateSystemBody, response: System },
  setTrain: { method: "PUT", path: "/systems/:id/train", lane: "B3", capability: "system.register", params: IdParam, body: TrainBody, response: z.array(ModuleInstance) },
  setModuleParams: { method: "PATCH", path: "/modules/:id/params", lane: "B3", capability: "system.params", params: IdParam, body: ModuleInstanceParams, response: ModuleInstance },
  setSystemConfig: { method: "PATCH", path: "/systems/:id/config", lane: "B3", capability: "system.params", params: IdParam, body: ConfigValues.partial(), response: ConfigValues },
  setBinding: { method: "PUT", path: "/systems/:id/catalogue-binding", lane: "B3", capability: "system.register", params: IdParam, body: BindingBody, response: Ok },
  placardsPdf: { method: "GET", path: "/systems/:id/placards.pdf", lane: "B3", capability: "placards.print", params: IdParam, response: z.instanceof(Uint8Array) },
  bindPlacard: { method: "POST", path: "/modules/:id/bind-placard", lane: "B3", capability: "system.walkthrough", params: IdParam, body: z.object({ qr: z.string(), siteMediaId: Id, baselineSludgeCm: z.array(z.number().nonnegative()).optional() }), response: ModuleInstance },
  activate: { method: "POST", path: "/systems/:id/activate", lane: "B3", capability: "system.walkthrough", params: IdParam, response: System },
  recordHandOver: { method: "PUT", path: "/systems/:id/hand-over", lane: "B3", capability: "handover.record", params: IdParam, body: HandOverRecordV1.extend({ supportPeriodMonths: z.number().int().nonnegative() }), response: System },

  // ── B4 scheduler, lifecycle, sync ──────────────────────────────
  syncPull: { method: "POST", path: "/sync/pull", lane: "B4", body: PullRequest, response: PullResponse },
  syncPush: { method: "POST", path: "/sync/push", lane: "B4", body: PushRequest, response: PushResponse },
  listOccurrences: { method: "GET", path: "/systems/:id/occurrences", lane: "B4", params: IdParam, query: PageQuery.extend({ status: z.string().optional() }), response: Page(TaskOccurrence) },
  reviewOccurrence: {
    method: "POST", path: "/occurrences/:id/review", lane: "B4", capability: "tasks.review", params: IdParam,
    body: z.discriminatedUnion("decision", [
      z.object({ decision: z.literal("accept") }),
      z.object({ decision: z.literal("return"), comment: z.string().min(1) }),
      z.object({ decision: z.literal("close"), reason: z.string().min(1) }),
    ]),
    response: TaskOccurrence,
  },
  requestPlacardOverride: { method: "POST", path: "/modules/:id/placard-override", lane: "B4", capability: "tasks.perform", params: IdParam, body: z.object({ photoMediaId: Id, deviceTime: z.string() }), response: z.object({ overrideId: Id, status: z.enum(["pending", "approved"]) }) },
  approvePlacardOverride: { method: "POST", path: "/placard-overrides/:id/approve", lane: "B4", capability: "overrides", params: IdParam, body: z.object({ reason: z.string().min(1) }), response: Ok },
  reschedule: { method: "POST", path: "/occurrences/:id/reschedule", lane: "B4", capability: "overrides", params: IdParam, body: z.object({ dueDate: z.iso.date(), reason: z.string().min(1) }), response: TaskOccurrence },

  // ── B5 rules, alerts, escalation, notifications ────────────────
  listAlerts: { method: "GET", path: "/alerts", lane: "B5", query: PageQuery.extend({ systemId: Id.optional(), open: z.coerce.boolean().optional() }), response: Page(Alert) },
  resolveAlert: { method: "POST", path: "/alerts/:id/resolve", lane: "B5", capability: "alerts.resolve_technical", params: IdParam, body: z.object({ resolution: z.string().min(1) }), response: Alert },
  notifications: { method: "GET", path: "/notifications", lane: "B5", query: PageQuery, response: Page(Notification) },
  registerPush: { method: "POST", path: "/push/subscriptions", lane: "B5", body: z.object({ endpoint: z.url(), keys: z.object({ p256dh: z.string(), auth: z.string() }) }), response: Ok },

  // ── B6 voice, reports, dashboards ──────────────────────────────
  transcript: { method: "GET", path: "/media/:id/transcript", lane: "B6", params: IdParam, response: Transcript },
  correctTranscript: { method: "PUT", path: "/media/:id/transcript", lane: "B6", capability: "tasks.review", params: IdParam, body: z.object({ correctedText: z.string().min(1) }), response: Transcript },
  uploadReport: {
    method: "POST", path: "/systems/:id/reports", lane: "B6", capability: "reports.upload", params: IdParam,
    body: z.object({ mediaId: Id, sourceLab: z.string().min(1), sampleDate: z.iso.date(), periodFrom: z.iso.date(), periodTo: z.iso.date(), samplingPoints: z.array(SamplingPoint).min(1), parameters: z.record(z.string(), z.number()).nullable() }),
    response: PerformanceReport,
  },
  listReports: { method: "GET", path: "/systems/:id/reports", lane: "B6", params: IdParam, response: z.array(PerformanceReport) },
  dashboardSystems: {
    method: "GET", path: "/dashboard/systems", lane: "B6", query: PageQuery,
    response: Page(z.object({ system: System, compliance30d: z.number().min(0).max(1), openProblems: z.number().int(), overdue: z.number().int(), lastSyncAt: z.string().nullable() })),
  },
  escalationQueue: { method: "GET", path: "/dashboard/escalations", lane: "B6", query: PageQuery, response: Page(TaskOccurrence.extend({ ageWorkingDays: z.number().int() })) },
  exportCsv: { method: "GET", path: "/exports/:dataset.csv", lane: "B6", capability: "users.manage", params: z.object({ dataset: z.enum(["systems", "occurrences", "completions", "alerts", "transcripts"]) }), response: z.string() },

  // ── Added: supervisor screens ──────────────────────────────────
  /** Voice-notes and problem flags for the user's systems, newest first (design doc "Inbox"). */
  inbox: {
    method: "GET", path: "/inbox", lane: "B6",
    query: PageQuery.extend({ systemId: Id.optional(), kind: InboxItemKind.optional(), resolved: z.coerce.boolean().optional() }),
    response: Page(InboxItem),
  },
  /** Reply goes to the operator as an in-app notification and is kept on the item. */
  replyInbox: {
    method: "POST", path: "/inbox/:kind/:id/reply", lane: "B6", capability: "tasks.review",
    params: z.object({ kind: InboxItemKind, id: Id }), body: z.object({ message: z.string().min(1).max(1000) }), response: InboxReply,
  },
  resolveInbox: {
    method: "POST", path: "/inbox/:kind/:id/resolve", lane: "B6", capability: "tasks.review",
    params: z.object({ kind: InboxItemKind, id: Id }), body: z.object({ resolution: z.string().min(1) }), response: InboxItem,
  },
  /** System page: module train inlet → outlet with site photo, next due task and last readings. */
  systemOverview: { method: "GET", path: "/systems/:id/overview", lane: "B6", params: IdParam, response: SystemOverview },
  /** Completed tasks waiting for review (status "synced"), oldest first. */
  reviewQueue: {
    method: "GET", path: "/review-queue", lane: "B4", capability: "tasks.review",
    query: PageQuery.extend({ systemId: Id.optional() }), response: Page(ReviewQueueItem),
  },
  /** One task with its completion, photos, voice-note, overwritten versions and reference pictures. */
  occurrenceDetail: { method: "GET", path: "/occurrences/:id", lane: "B4", params: IdParam, response: OccurrenceDetail },
  /** Give an open task to another operator assigned to the same system (escalation queue). */
  reassignOccurrence: {
    method: "POST", path: "/occurrences/:id/reassign", lane: "B4", capability: "overrides", params: IdParam,
    body: z.object({ operatorId: Id, reason: z.string().min(1) }), response: TaskOccurrence,
  },

  // ── Added: admin console ───────────────────────────────────────
  getGlobalConfig: { method: "GET", path: "/config/defaults", lane: "B1", capability: "settings.manage", response: ConfigValues },
  setGlobalConfig: { method: "PATCH", path: "/config/defaults", lane: "B1", capability: "settings.manage", body: ConfigValues.partial(), response: ConfigValues },
  listWhatsAppTemplates: { method: "GET", path: "/whatsapp-templates", lane: "B5", capability: "settings.manage", response: z.array(WhatsAppTemplate) },
  upsertWhatsAppTemplate: {
    method: "PUT", path: "/whatsapp-templates/:purpose/:language", lane: "B5", capability: "settings.manage",
    params: z.object({ purpose: TemplatePurpose, language: Language }), body: WhatsAppTemplate.omit({ purpose: true, language: true }), response: WhatsAppTemplate,
  },
  /** Send a template to the caller's own phone to check it before the pilot. */
  testWhatsAppTemplate: {
    method: "POST", path: "/whatsapp-templates/:purpose/:language/test", lane: "B5", capability: "settings.manage",
    params: z.object({ purpose: TemplatePurpose, language: Language }), response: z.object({ delivered: z.boolean(), error: z.string().nullable() }),
  },
  /** Reference library: list pictures, audio and videos by key. */
  listLibrary: {
    method: "GET", path: "/media/library", lane: "B2",
    query: PageQuery.extend({ key: z.string().optional(), kind: ReferenceMediaMeta.shape.kind.optional(), language: Language.optional() }),
    response: Page(LibraryEntry),
  },
  /** After uploading via presignMedia, file the media in the library (replaces any entry with the same key, kind, language and state). */
  setReferenceMeta: {
    method: "PUT", path: "/media/:id/reference", lane: "B2", capability: "catalogue.edit", params: IdParam, body: ReferenceMediaMeta, response: LibraryEntry,
  },
  /** Admin edits a task directly (the Engineer uses proposeTask instead). */
  upsertTask: {
    method: "PUT", path: "/catalogue/tasks/:code", lane: "B2", capability: "catalogue.edit", params: z.object({ code: z.string() }), body: TaskDefinition, response: TaskDefinition,
  },
  setTaskActive: {
    method: "POST", path: "/catalogue/tasks/:code/active", lane: "B2", capability: "catalogue.edit", params: z.object({ code: z.string() }), body: z.object({ active: z.boolean() }), response: TaskDefinition,
  },
  listProposals: {
    method: "GET", path: "/catalogue/tasks/proposals", lane: "B2", capability: "catalogue.edit",
    query: PageQuery.extend({ status: z.enum(["pending", "approved", "rejected"]).optional() }), response: Page(TaskProposal),
  },
  rejectProposal: {
    method: "POST", path: "/catalogue/tasks/proposals/:id/reject", lane: "B2", capability: "catalogue.edit", params: IdParam,
    body: z.object({ reason: z.string().min(1) }), response: TaskProposal,
  },
} as const satisfies Record<string, RouteDef>;

export type RouteName = keyof typeof routes;
