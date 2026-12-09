import { z } from "zod";
import {
  AlertType, JurisdictionLevel, Language, LoadCaptureMethod, MediaKind, ModuleCode, NotificationChannel,
  OccurrenceStatus, OnboardingPath, OperatingMode, PhotoSlot, Role, SamplingPoint, Symptom, SystemSource,
  SystemStatus, SystemType, TaskOrigin,
} from "./enums.js";
import { ModuleInstanceParams } from "./config.js";

/** API-facing shapes. All ids are UUIDs; all timestamps ISO-8601 UTC. */
const Id = z.uuid();
const Ts = z.iso.datetime({ offset: true });

export const GeoPoint = z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180), accuracyM: z.number().nonnegative().optional() });

export const Jurisdiction = z.object({
  id: Id,
  level: JurisdictionLevel,
  lgdCode: z.string(),
  name: z.string(),
  parentId: Id.nullable(),
});
export type Jurisdiction = z.infer<typeof Jurisdiction>;

export const System = z.object({
  id: Id,
  siteCode: z.string(),
  name: z.string(),
  type: SystemType,
  source: SystemSource,
  path: OnboardingPath,
  status: SystemStatus,
  designCapacityKld: z.number().positive(),
  loadCaptureMethod: LoadCaptureMethod,
  jurisdictionId: Id,
  operatingMode: OperatingMode.nullable(),
  geofence: z.object({ center: GeoPoint, radiusM: z.number().positive() }).nullable(),
  geofenceEnabled: z.boolean(),
  handOverDate: z.iso.date().nullable(),
  cddSupportEndsOn: z.iso.date().nullable(),
  commissionedOn: z.iso.date().nullable(),
  lastSyncAt: Ts.nullable(),
});
export type System = z.infer<typeof System>;

export const ModuleInstance = z.object({
  id: Id,
  systemId: Id,
  moduleCode: ModuleCode,
  /** "ABR-1", unique per system. The global label is "<siteCode>-<label>". */
  label: z.string(),
  sequence: z.number().int().positive(),
  upstreamIds: z.array(Id),
  downstreamIds: z.array(Id),
  chambers: z.number().int().positive().nullable(),
  subAssets: z.array(z.string()),
  params: ModuleInstanceParams,
  placardBoundAt: Ts.nullable(),
  siteMediaId: Id.nullable(),
});
export type ModuleInstance = z.infer<typeof ModuleInstance>;

export const TaskOccurrence = z.object({
  id: Id,
  systemId: Id,
  moduleInstanceId: Id,
  taskCode: z.string(),
  origin: TaskOrigin,
  status: OccurrenceStatus,
  dueDate: z.iso.date(),
  dueAt: Ts,
  windowStart: Ts.nullable(),
  windowEnd: Ts.nullable(),
  /** For yearly_range tasks: reminder date at the range start. */
  remindOn: z.iso.date().nullable(),
  parentOccurrenceId: Id.nullable(),
  returnComment: z.string().nullable(),
  /** Null = any operator assigned to the system; set when a supervisor reassigns the task. */
  assignedOperatorId: Id.nullable(),
});
export type TaskOccurrence = z.infer<typeof TaskOccurrence>;

/** One reading value; chamber is set for per-chamber readings. */
export const ReadingValue = z.object({
  code: z.string(),
  chamber: z.number().int().positive().optional(),
  value: z.union([z.number(), z.string(), z.boolean()]),
});

export const CompletionMediaRef = z.object({ mediaId: Id, slot: PhotoSlot });

export const QrScanRecord = z.object({
  moduleInstanceId: Id,
  scannedAt: Ts,
  raw: z.string(),
});

/** What the device sends when a task is done. Client generates the id. */
export const CompletionInput = z.object({
  id: Id,
  occurrenceId: Id,
  deviceTime: Ts,
  qrScan: QrScanRecord.nullable(),
  /** Set when the supervisor approved a placard override for today. */
  placardOverrideId: Id.nullable(),
  gps: GeoPoint.nullable(),
  ppeConfirmed: z.array(z.string()),
  preconditionsConfirmed: z.boolean(),
  readings: z.array(ReadingValue),
  photos: z.array(CompletionMediaRef),
  voiceNoteMediaId: Id.nullable(),
  markedProblem: z.boolean().default(false),
});
export type CompletionInput = z.infer<typeof CompletionInput>;

export const Completion = CompletionInput.extend({
  operatorId: Id,
  receivedAt: Ts,
  timeSkewFlag: z.boolean(),
  outsideGeofence: z.boolean(),
  mediaPending: z.boolean(),
});
export type Completion = z.infer<typeof Completion>;

export const ProblemFlagInput = z.object({
  id: Id,
  systemId: Id,
  moduleInstanceId: Id,
  symptom: Symptom,
  deviceTime: Ts,
  photoMediaId: Id.nullable(),
  voiceNoteMediaId: Id.nullable(),
  gps: GeoPoint.nullable(),
});
export type ProblemFlagInput = z.infer<typeof ProblemFlagInput>;

export const LoadEntryInput = z.object({
  id: Id,
  systemId: Id,
  date: z.iso.date(),
  deviceTime: Ts,
  flowMeterKl: z.number().nonnegative().optional(),
  pumpRunHours: z.number().nonnegative().optional(),
  estimate: z.enum(["low", "normal", "high"]).optional(),
});
export type LoadEntryInput = z.infer<typeof LoadEntryInput>;

export const AvailabilityInput = z.object({
  id: Id,
  date: z.iso.date(),
  available: z.boolean(),
  reason: z.string().max(200).optional(),
  deviceTime: Ts,
});

export const Media = z.object({
  id: Id,
  kind: MediaKind,
  key: z.string().nullable(),
  language: Language.nullable(),
  stateLgdCode: z.string().nullable(),
  contentType: z.string(),
  bytes: z.number().int().nonnegative(),
  sha256: z.string().nullable(),
  caption: z.record(Language, z.string()).nullable(),
  uploaded: z.boolean(),
});
export type Media = z.infer<typeof Media>;

export const Transcript = z.object({
  mediaId: Id,
  status: z.enum(["pending", "done", "failed"]),
  language: Language.nullable(),
  text: z.string().nullable(),
  englishText: z.string().nullable(),
  lowConfidence: z.boolean(),
  correctedText: z.string().nullable(),
});

export const Alert = z.object({
  id: Id,
  systemId: Id,
  occurrenceId: Id.nullable(),
  moduleInstanceId: Id.nullable(),
  type: AlertType,
  message: z.string(),
  createdAt: Ts,
  resolvedAt: Ts.nullable(),
  resolution: z.string().nullable(),
});
export type Alert = z.infer<typeof Alert>;

export const Notification = z.object({
  id: Id,
  userId: Id,
  channel: NotificationChannel,
  title: z.string(),
  body: z.string(),
  link: z.string().nullable(),
  createdAt: Ts,
  readAt: Ts.nullable(),
});

export const User = z.object({
  id: Id,
  name: z.string(),
  phone: z.string().regex(/^\+\d{10,15}$/),
  role: Role,
  language: Language,
  whatsappConsent: z.boolean(),
  active: z.boolean(),
  jurisdictionId: Id.nullable(),
  systemIds: z.array(Id),
  /** Incremented by an Admin PIN reset; a device holding an older version must sign in again (see pin.ts). */
  pinVersion: z.number().int().positive(),
});
export type User = z.infer<typeof User>;

export const PerformanceReport = z.object({
  id: Id,
  systemId: Id,
  mediaId: Id,
  sourceLab: z.string(),
  sampleDate: z.iso.date(),
  periodFrom: z.iso.date(),
  periodTo: z.iso.date(),
  samplingPoints: z.array(SamplingPoint),
  parameters: z.record(z.string(), z.number()).nullable(),
  uploadedBy: Id,
  uploadedAt: Ts,
});
