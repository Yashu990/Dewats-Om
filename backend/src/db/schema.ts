import { sql } from "drizzle-orm";
import {
  bigserial, boolean, date, doublePrecision, index, integer, jsonb, numeric, pgSchema, primaryKey, text, timestamp,
  uniqueIndex, uuid,
} from "drizzle-orm/pg-core";
import type {
  EmergencyPlaybook, HandOverRecordV1, LText, ModuleInstanceParams, TaskDefinition,
} from "@dewats/contracts";

/**
 * Database schema v1 (design doc "Core data entities").
 * Everything lives in the `app` schema, not `public`, so Supabase's auto-generated REST API
 * cannot reach it: clients talk only to our Node API.
 */
export const app = pgSchema("app");

// ── Enums (mirror packages in @dewats/contracts/enums) ─────────────
export const roleEnum = app.enum("role", ["cdd_admin", "cdd_engineer", "operator", "supervisor", "block_ulb", "district_admin", "state_admin"]);
export const jurisdictionLevelEnum = app.enum("jurisdiction_level", ["state", "district", "block", "village"]);
export const systemTypeEnum = app.enum("system_type", ["dewats", "greywater"]);
export const systemSourceEnum = app.enum("system_source", ["institution", "community", "cbs", "housing"]);
export const onboardingPathEnum = app.enum("onboarding_path", ["new", "existing", "commissioned"]);
export const systemStatusEnum = app.enum("system_status", ["draft", "registered", "walkthrough", "monitoring_active", "inactive"]);
export const loadMethodEnum = app.enum("load_capture_method", ["flow_meter", "pump_run_hours", "operator_estimate"]);
export const operatingModeEnum = app.enum("operating_mode", ["underloaded", "normal", "overloaded"]);
export const treatmentStageEnum = app.enum("treatment_stage", [
  "conveyance", "preliminary", "primary", "secondary", "primary_secondary", "tertiary", "collection",
  "collection_reuse", "advanced", "disinfection", "ancillary", "general",
]);
export const taskOriginEnum = app.enum("task_origin", ["schedule", "trigger", "emergency", "follow_up"]);
export const occurrenceStatusEnum = app.enum("occurrence_status", [
  "scheduled", "due", "completed", "synced", "reviewed", "returned", "overdue", "closed_with_reason",
]);
export const mediaKindEnum = app.enum("media_kind", [
  "reference_howto", "reference_healthy", "reference_guide", "step_audio", "completion_photo", "voice_note",
  "site_photo", "lab_report", "commissioning_certificate", "service_report", "training_video",
]);
export const photoSlotEnum = app.enum("photo_slot", ["single", "before", "after"]);
export const symptomEnum = app.enum("symptom", ["overflow", "no_inflow", "bad_odour", "storm_damage", "other"]);
export const alertTypeEnum = app.enum("alert_type", [
  "reading_threshold", "problem_flagged", "unusual_flow", "overloaded_mode", "operator_unavailable",
  "device_not_synced", "placard_override", "outside_geofence", "sync_conflict", "reporting_gap", "lead_reminder",
]);
export const channelEnum = app.enum("notification_channel", ["in_app", "whatsapp"]);
export const languageEnum = app.enum("language", ["en", "kn"]);
export const recordSourceEnum = app.enum("record_source", ["manual", "imported", "seed", "system"]);
export const proposalStatusEnum = app.enum("proposal_status", ["pending", "approved", "rejected"]);
export const transcriptStatusEnum = app.enum("transcript_status", ["pending", "done", "failed"]);

const id = () => uuid("id").primaryKey().default(sql`gen_random_uuid()`);
const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const updatedAt = () => timestamp("updated_at", { withTimezone: true }).notNull().defaultNow();
const source = () => recordSourceEnum("source").notNull().default("manual");
const ts = (name: string) => timestamp(name, { withTimezone: true });

// ── Locations and people ────────────────────────────────────────
export const jurisdiction = app.table("jurisdiction", {
  id: id(),
  level: jurisdictionLevelEnum("level").notNull(),
  lgdCode: text("lgd_code").notNull(),
  name: text("name").notNull(),
  parentId: uuid("parent_id"),
  source: source(),
  createdAt: createdAt(),
}, (t) => [uniqueIndex("jurisdiction_level_lgd_uq").on(t.level, t.lgdCode), index("jurisdiction_parent_idx").on(t.parentId)]);

export const appUser = app.table("app_user", {
  id: id(),
  /** Supabase Auth user id (auth.users.id), set on first OTP login. */
  authUserId: uuid("auth_user_id").unique(),
  name: text("name").notNull(),
  phone: text("phone").notNull().unique(),
  role: roleEnum("role").notNull(),
  language: languageEnum("language").notNull().default("en"),
  whatsappConsent: boolean("whatsapp_consent").notNull().default(false),
  whatsappConsentAt: ts("whatsapp_consent_at"),
  active: boolean("active").notNull().default(true),
  /** Incremented by Admin PIN reset. The PIN itself is never stored on the server. */
  pinVersion: integer("pin_version").notNull().default(1),
  jurisdictionId: uuid("jurisdiction_id").references(() => jurisdiction.id),
  source: source(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const userSystem = app.table("user_system", {
  userId: uuid("user_id").notNull().references(() => appUser.id),
  systemId: uuid("system_id").notNull().references(() => system.id),
  createdAt: createdAt(),
}, (t) => [primaryKey({ columns: [t.userId, t.systemId] })]);

export const availability = app.table("availability", {
  id: uuid("id").primaryKey(),
  userId: uuid("user_id").notNull().references(() => appUser.id),
  date: date("date").notNull(),
  available: boolean("available").notNull(),
  reason: text("reason"),
  deviceTime: ts("device_time").notNull(),
  createdAt: createdAt(),
}, (t) => [index("availability_user_date_idx").on(t.userId, t.date)]);

export const device = app.table("device", {
  id: text("id").primaryKey(),
  userId: uuid("user_id").notNull().references(() => appUser.id),
  userAgent: text("user_agent"),
  lastPullAt: ts("last_pull_at"),
  lastPushAt: ts("last_push_at"),
  /** When a PIN was set on this device, and for which pinVersion. */
  pinSetAt: ts("pin_set_at"),
  pinVersion: integer("pin_version"),
  signedOutAt: ts("signed_out_at"),
  createdAt: createdAt(),
});

// ── Catalogue (data, not code) ──────────────────────────────────
export const catalogueVersion = app.table("catalogue_version", {
  version: integer("version").primaryKey(),
  note: text("note"),
  publishedBy: uuid("published_by").references(() => appUser.id),
  publishedAt: createdAt(),
});

export const moduleType = app.table("module_type", {
  code: text("code").primaryKey(),
  name: jsonb("name").$type<LText>().notNull(),
  stage: treatmentStageEnum("stage").notNull(),
  subAssets: jsonb("sub_assets").$type<LText[]>().notNull().default([]),
  guideMediaKey: text("guide_media_key"),
  healthyMediaKey: text("healthy_media_key"),
  anaerobic: boolean("anaerobic").notNull().default(false),
  active: boolean("active").notNull().default(true),
  source: source(),
  updatedAt: updatedAt(),
});

/** Maps codes used by other apps (Construction Monitoring) to ours, if they ever differ. */
export const moduleCodeMapping = app.table("module_code_mapping", {
  id: id(),
  externalApp: text("external_app").notNull(),
  externalCode: text("external_code").notNull(),
  moduleCode: text("module_code").notNull().references(() => moduleType.code),
}, (t) => [uniqueIndex("module_code_mapping_uq").on(t.externalApp, t.externalCode)]);

/** Full task definition as validated JSON (TaskDefinition in contracts). */
export const taskDefinition = app.table("task_definition", {
  code: text("code").primaryKey(),
  definition: jsonb("definition").$type<TaskDefinition>().notNull(),
  catalogueVersion: integer("catalogue_version").notNull().references(() => catalogueVersion.version),
  active: boolean("active").notNull().default(true),
  source: source(),
  updatedAt: updatedAt(),
});

export const taskDefinitionModule = app.table("task_definition_module", {
  taskCode: text("task_code").notNull().references(() => taskDefinition.code),
  moduleCode: text("module_code").notNull().references(() => moduleType.code),
}, (t) => [primaryKey({ columns: [t.taskCode, t.moduleCode] })]);

export const taskProposal = app.table("task_proposal", {
  id: id(),
  taskCode: text("task_code").notNull(),
  definition: jsonb("definition").$type<TaskDefinition>().notNull(),
  status: proposalStatusEnum("status").notNull().default("pending"),
  proposedBy: uuid("proposed_by").notNull().references(() => appUser.id),
  decidedBy: uuid("decided_by").references(() => appUser.id),
  decidedAt: ts("decided_at"),
  rejectReason: text("reject_reason"),
  createdAt: createdAt(),
});

export const emergencyPlaybook = app.table("emergency_playbook", {
  symptom: symptomEnum("symptom").primaryKey(),
  definition: jsonb("definition").$type<EmergencyPlaybook>().notNull(),
  updatedAt: updatedAt(),
});

/** Global defaults; per-system overrides live on system.config_overrides. */
export const configDefault = app.table("config_default", {
  key: text("key").primaryKey(),
  value: jsonb("value").notNull(),
  updatedBy: uuid("updated_by").references(() => appUser.id),
  updatedAt: updatedAt(),
});

// ── Systems and modules ─────────────────────────────────────────
export const system = app.table("system", {
  id: id(),
  /** Unique, stable, never reused (integration key). */
  siteCode: text("site_code").notNull().unique(),
  name: text("name").notNull(),
  type: systemTypeEnum("type").notNull(),
  systemSource: systemSourceEnum("system_source").notNull(),
  path: onboardingPathEnum("path").notNull(),
  status: systemStatusEnum("status").notNull().default("draft"),
  designCapacityKld: numeric("design_capacity_kld", { precision: 10, scale: 2, mode: "number" }).notNull(),
  loadCaptureMethod: loadMethodEnum("load_capture_method").notNull(),
  jurisdictionId: uuid("jurisdiction_id").notNull().references(() => jurisdiction.id),
  operatingMode: operatingModeEnum("operating_mode"),
  geofenceEnabled: boolean("geofence_enabled").notNull().default(false),
  geofenceLat: doublePrecision("geofence_lat"),
  geofenceLng: doublePrecision("geofence_lng"),
  geofenceRadiusM: integer("geofence_radius_m"),
  commissionedOn: date("commissioned_on"),
  handOverDate: date("hand_over_date"),
  cddSupportEndsOn: date("cdd_support_ends_on"),
  activatedAt: ts("activated_at"),
  lastSyncAt: ts("last_sync_at"),
  configOverrides: jsonb("config_overrides").$type<Record<string, unknown>>().notNull().default({}),
  source: source(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [index("system_jurisdiction_idx").on(t.jurisdictionId)]);

/** Site codes are issued from here so a code is never reused, even after a system is deleted. */
export const siteCodeSequence = app.table("site_code_sequence", {
  prefix: text("prefix").primaryKey(),
  last: integer("last").notNull().default(0),
});

export const moduleInstance = app.table("module_instance", {
  id: id(),
  systemId: uuid("system_id").notNull().references(() => system.id),
  moduleCode: text("module_code").notNull().references(() => moduleType.code),
  label: text("label").notNull(),
  sequence: integer("sequence").notNull(),
  chambers: integer("chambers"),
  subAssets: jsonb("sub_assets").$type<string[]>().notNull().default([]),
  params: jsonb("params").$type<ModuleInstanceParams>().notNull().default({}),
  placardRevision: integer("placard_revision").notNull().default(1),
  placardBoundAt: ts("placard_bound_at"),
  siteMediaId: uuid("site_media_id"),
  active: boolean("active").notNull().default(true),
  source: source(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [
  uniqueIndex("module_instance_system_label_uq").on(t.systemId, t.label),
  index("module_instance_system_idx").on(t.systemId),
]);

export const moduleLink = app.table("module_link", {
  upstreamId: uuid("upstream_id").notNull().references(() => moduleInstance.id),
  downstreamId: uuid("downstream_id").notNull().references(() => moduleInstance.id),
}, (t) => [primaryKey({ columns: [t.upstreamId, t.downstreamId] })]);

/** Per-system catalogue binding: switch a task off or change its frequency. */
export const systemTaskBinding = app.table("system_task_binding", {
  systemId: uuid("system_id").notNull().references(() => system.id),
  taskCode: text("task_code").notNull().references(() => taskDefinition.code),
  enabled: boolean("enabled").notNull().default(true),
  frequencyOverride: jsonb("frequency_override").$type<TaskDefinition["frequency"]>(),
  updatedAt: updatedAt(),
}, (t) => [primaryKey({ columns: [t.systemId, t.taskCode] })]);

export const handOverRecord = app.table("hand_over_record", {
  id: id(),
  systemId: uuid("system_id").notNull().unique().references(() => system.id),
  record: jsonb("record").$type<HandOverRecordV1>().notNull(),
  supportPeriodMonths: integer("support_period_months").notNull(),
  createdBy: uuid("created_by").references(() => appUser.id),
  source: source(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const externalReference = app.table("external_reference", {
  id: id(),
  entity: text("entity").notNull(),
  entityId: uuid("entity_id").notNull(),
  sourceApp: text("source_app").notNull(),
  recordId: text("record_id").notNull(),
  createdAt: createdAt(),
}, (t) => [uniqueIndex("external_reference_uq").on(t.sourceApp, t.recordId), index("external_reference_entity_idx").on(t.entity, t.entityId)]);

// ── Tasks ───────────────────────────────────────────────────────
export const taskOccurrence = app.table("task_occurrence", {
  id: id(),
  systemId: uuid("system_id").notNull().references(() => system.id),
  moduleInstanceId: uuid("module_instance_id").notNull().references(() => moduleInstance.id),
  taskCode: text("task_code").notNull().references(() => taskDefinition.code),
  origin: taskOriginEnum("origin").notNull(),
  /** What raised it: rule code, problem flag id, parent occurrence, … */
  originRef: text("origin_ref"),
  status: occurrenceStatusEnum("status").notNull().default("scheduled"),
  dueDate: date("due_date").notNull(),
  dueAt: ts("due_at").notNull(),
  windowStart: ts("window_start"),
  windowEnd: ts("window_end"),
  remindOn: date("remind_on"),
  parentOccurrenceId: uuid("parent_occurrence_id"),
  returnComment: text("return_comment"),
  closedReason: text("closed_reason"),
  reviewedBy: uuid("reviewed_by").references(() => appUser.id),
  reviewedAt: ts("reviewed_at"),
  /** Null = any operator on the system; set by reassign. */
  assignedOperatorId: uuid("assigned_operator_id").references(() => appUser.id),
  /** Highest escalation tier already fired (-1 = none). */
  escalationTier: integer("escalation_tier").notNull().default(-1),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [
  // Scheduler idempotency: one scheduled occurrence per module, task and day.
  uniqueIndex("occurrence_schedule_uq").on(t.moduleInstanceId, t.taskCode, t.dueDate).where(sql`origin = 'schedule'`),
  index("occurrence_system_status_idx").on(t.systemId, t.status),
  index("occurrence_due_idx").on(t.dueDate),
  index("occurrence_updated_idx").on(t.updatedAt),
]);

export const placardOverride = app.table("placard_override", {
  id: id(),
  moduleInstanceId: uuid("module_instance_id").notNull().references(() => moduleInstance.id),
  requestedBy: uuid("requested_by").notNull().references(() => appUser.id),
  photoMediaId: uuid("photo_media_id"),
  requestedAt: ts("requested_at").notNull(),
  validOn: date("valid_on").notNull(),
  approvedBy: uuid("approved_by").references(() => appUser.id),
  approvedAt: ts("approved_at"),
  reason: text("reason"),
});

export const completion = app.table("completion", {
  /** Client-generated; makes push idempotent. */
  id: uuid("id").primaryKey(),
  occurrenceId: uuid("occurrence_id").notNull().references(() => taskOccurrence.id),
  operatorId: uuid("operator_id").notNull().references(() => appUser.id),
  deviceId: text("device_id"),
  /** Completion time = device time (design doc "Task lifecycle"). */
  deviceTime: ts("device_time").notNull(),
  receivedAt: ts("received_at").notNull().defaultNow(),
  qrModuleInstanceId: uuid("qr_module_instance_id"),
  qrScannedAt: ts("qr_scanned_at"),
  qrRaw: text("qr_raw"),
  placardOverrideId: uuid("placard_override_id").references(() => placardOverride.id),
  gpsLat: doublePrecision("gps_lat"),
  gpsLng: doublePrecision("gps_lng"),
  gpsAccuracyM: doublePrecision("gps_accuracy_m"),
  ppeConfirmed: jsonb("ppe_confirmed").$type<string[]>().notNull().default([]),
  preconditionsConfirmed: boolean("preconditions_confirmed").notNull(),
  readings: jsonb("readings").$type<{ code: string; chamber?: number; value: number | string | boolean }[]>().notNull().default([]),
  voiceNoteMediaId: uuid("voice_note_media_id"),
  markedProblem: boolean("marked_problem").notNull().default(false),
  timeSkewFlag: boolean("time_skew_flag").notNull().default(false),
  outsideGeofence: boolean("outside_geofence").notNull().default(false),
  mediaPending: boolean("media_pending").notNull().default(false),
  /** Last write wins; the overwritten completion is kept and points to its replacement. */
  supersededBy: uuid("superseded_by"),
  /** Inbox state for this completion's voice-note. */
  inboxResolvedAt: ts("inbox_resolved_at"),
  inboxResolvedBy: uuid("inbox_resolved_by").references(() => appUser.id),
  inboxResolution: text("inbox_resolution"),
}, (t) => [index("completion_occurrence_idx").on(t.occurrenceId)]);

export const completionPhoto = app.table("completion_photo", {
  completionId: uuid("completion_id").notNull().references(() => completion.id),
  mediaId: uuid("media_id").notNull().references(() => media.id),
  slot: photoSlotEnum("slot").notNull(),
}, (t) => [primaryKey({ columns: [t.completionId, t.mediaId] })]);

export const problemFlag = app.table("problem_flag", {
  id: uuid("id").primaryKey(),
  systemId: uuid("system_id").notNull().references(() => system.id),
  moduleInstanceId: uuid("module_instance_id").notNull().references(() => moduleInstance.id),
  symptom: symptomEnum("symptom").notNull(),
  operatorId: uuid("operator_id").notNull().references(() => appUser.id),
  deviceTime: ts("device_time").notNull(),
  receivedAt: ts("received_at").notNull().defaultNow(),
  photoMediaId: uuid("photo_media_id"),
  voiceNoteMediaId: uuid("voice_note_media_id"),
  gpsLat: doublePrecision("gps_lat"),
  gpsLng: doublePrecision("gps_lng"),
  resolvedAt: ts("resolved_at"),
  resolvedBy: uuid("resolved_by").references(() => appUser.id),
  resolution: text("resolution"),
});

export const inboxItemKindEnum = app.enum("inbox_item_kind", ["voice_note", "problem_flag"]);

/** Supervisor replies on a voice-note or problem flag; each also goes to the operator as a notification. */
export const inboxReply = app.table("inbox_reply", {
  id: id(),
  itemKind: inboxItemKindEnum("item_kind").notNull(),
  /** Completion id (voice_note) or problem flag id. */
  itemId: uuid("item_id").notNull(),
  authorId: uuid("author_id").notNull().references(() => appUser.id),
  message: text("message").notNull(),
  createdAt: createdAt(),
}, (t) => [index("inbox_reply_item_idx").on(t.itemKind, t.itemId)]);

export const disposalLog = app.table("disposal_log", {
  id: uuid("id").primaryKey(),
  afterCompletionId: uuid("after_completion_id").notNull().references(() => completion.id),
  facility: text("facility").notNull(),
  operatorId: uuid("operator_id").notNull().references(() => appUser.id),
  deviceTime: ts("device_time").notNull(),
  receivedAt: ts("received_at").notNull().defaultNow(),
});

export const loadLog = app.table("load_log", {
  id: uuid("id").primaryKey(),
  systemId: uuid("system_id").notNull().references(() => system.id),
  date: date("date").notNull(),
  deviceTime: ts("device_time").notNull(),
  flowMeterKl: numeric("flow_meter_kl", { precision: 10, scale: 2, mode: "number" }),
  pumpRunHours: numeric("pump_run_hours", { precision: 6, scale: 2, mode: "number" }),
  estimate: text("estimate"),
  derivedKld: numeric("derived_kld", { precision: 10, scale: 2, mode: "number" }),
  derivedMode: operatingModeEnum("derived_mode"),
  recordedBy: uuid("recorded_by").notNull().references(() => appUser.id),
  receivedAt: ts("received_at").notNull().defaultNow(),
}, (t) => [index("load_log_system_date_idx").on(t.systemId, t.date)]);

// ── Media and transcripts ───────────────────────────────────────
export const media = app.table("media", {
  id: uuid("id").primaryKey(),
  kind: mediaKindEnum("kind").notNull(),
  /** Reference library key, e.g. "GT.cleaning.step2"; null for evidence. */
  key: text("key"),
  language: languageEnum("language"),
  stateLgdCode: text("state_lgd_code"),
  /** Path in Supabase Storage (bucket/object). */
  storagePath: text("storage_path").notNull(),
  contentType: text("content_type").notNull(),
  bytes: integer("bytes").notNull(),
  sha256: text("sha256"),
  caption: jsonb("caption").$type<Partial<Record<"en" | "kn", string>>>(),
  uploaded: boolean("uploaded").notNull().default(false),
  uploadedBy: uuid("uploaded_by").references(() => appUser.id),
  source: source(),
  createdAt: createdAt(),
}, (t) => [index("media_key_idx").on(t.key)]);

export const transcript = app.table("transcript", {
  mediaId: uuid("media_id").primaryKey().references(() => media.id),
  status: transcriptStatusEnum("status").notNull().default("pending"),
  provider: text("provider"),
  language: languageEnum("language"),
  text: text("text"),
  englishText: text("english_text"),
  confidence: doublePrecision("confidence"),
  lowConfidence: boolean("low_confidence").notNull().default(false),
  correctedText: text("corrected_text"),
  correctedBy: uuid("corrected_by").references(() => appUser.id),
  correctedAt: ts("corrected_at"),
  updatedAt: updatedAt(),
});

// ── Alerts, escalation, notifications ───────────────────────────
export const alert = app.table("alert", {
  id: id(),
  systemId: uuid("system_id").notNull().references(() => system.id),
  occurrenceId: uuid("occurrence_id").references(() => taskOccurrence.id),
  moduleInstanceId: uuid("module_instance_id").references(() => moduleInstance.id),
  type: alertTypeEnum("type").notNull(),
  message: text("message").notNull(),
  data: jsonb("data").$type<Record<string, unknown>>().notNull().default({}),
  createdAt: createdAt(),
  resolvedAt: ts("resolved_at"),
  resolvedBy: uuid("resolved_by").references(() => appUser.id),
  resolution: text("resolution"),
}, (t) => [index("alert_system_open_idx").on(t.systemId, t.resolvedAt)]);

export const escalationEvent = app.table("escalation_event", {
  id: id(),
  occurrenceId: uuid("occurrence_id").notNull().references(() => taskOccurrence.id),
  /** Working day of the ladder: 0..3. */
  tier: integer("tier").notNull(),
  firedAt: ts("fired_at").notNull().defaultNow(),
  recipientIds: jsonb("recipient_ids").$type<string[]>().notNull(),
}, (t) => [uniqueIndex("escalation_event_uq").on(t.occurrenceId, t.tier)]);

export const notification = app.table("notification", {
  id: id(),
  userId: uuid("user_id").notNull().references(() => appUser.id),
  channel: channelEnum("channel").notNull(),
  title: text("title").notNull(),
  body: text("body").notNull(),
  link: text("link"),
  alertId: uuid("alert_id").references(() => alert.id),
  escalationEventId: uuid("escalation_event_id").references(() => escalationEvent.id),
  deliveryStatus: text("delivery_status").notNull().default("queued"),
  error: text("error"),
  createdAt: createdAt(),
  readAt: ts("read_at"),
}, (t) => [index("notification_user_idx").on(t.userId, t.createdAt)]);

/** Meta-approved templates per purpose and language (design doc "WhatsApp layer"). Provider credentials stay in env. */
export const whatsappTemplate = app.table("whatsapp_template", {
  purpose: text("purpose").notNull(),
  language: languageEnum("language").notNull(),
  providerTemplateName: text("provider_template_name").notNull(),
  params: jsonb("params").$type<string[]>().notNull().default([]),
  active: boolean("active").notNull().default(true),
  updatedBy: uuid("updated_by").references(() => appUser.id),
  updatedAt: updatedAt(),
}, (t) => [primaryKey({ columns: [t.purpose, t.language] })]);

export const pushSubscription = app.table("push_subscription", {
  id: id(),
  userId: uuid("user_id").notNull().references(() => appUser.id),
  endpoint: text("endpoint").notNull().unique(),
  p256dh: text("p256dh").notNull(),
  auth: text("auth").notNull(),
  createdAt: createdAt(),
});

// ── Reports ─────────────────────────────────────────────────────
export const performanceReport = app.table("performance_report", {
  id: id(),
  systemId: uuid("system_id").notNull().references(() => system.id),
  mediaId: uuid("media_id").notNull().references(() => media.id),
  sourceLab: text("source_lab").notNull(),
  sampleDate: date("sample_date").notNull(),
  periodFrom: date("period_from").notNull(),
  periodTo: date("period_to").notNull(),
  samplingPoints: jsonb("sampling_points").$type<string[]>().notNull(),
  parameters: jsonb("parameters").$type<Record<string, number>>(),
  uploadedBy: uuid("uploaded_by").notNull().references(() => appUser.id),
  uploadedAt: createdAt(),
}, (t) => [index("performance_report_system_idx").on(t.systemId, t.sampleDate)]);

// ── Audit (append-only; enforced by trigger in migration 0001) ──
export const auditLog = app.table("audit_log", {
  id: bigserial("id", { mode: "number" }).primaryKey(),
  at: ts("at").notNull().defaultNow(),
  actorId: uuid("actor_id"),
  entity: text("entity").notNull(),
  entityId: text("entity_id").notNull(),
  systemId: uuid("system_id"),
  action: text("action").notNull(),
  before: jsonb("before"),
  after: jsonb("after"),
  reason: text("reason"),
  source: source(),
}, (t) => [index("audit_entity_idx").on(t.entity, t.entityId), index("audit_system_idx").on(t.systemId, t.at)]);
