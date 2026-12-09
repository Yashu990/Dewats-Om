import { z } from "zod";

/** The seven roles in the design doc ("Users, roles and platforms"). */
export const Role = z.enum([
  "cdd_admin",
  "cdd_engineer",
  "operator",
  "supervisor",
  "block_ulb",
  "district_admin",
  "state_admin",
]);
export type Role = z.infer<typeof Role>;

/** The 18 seed module codes. The live list is data (module_type table); this enum covers the seed only. */
export const SEED_MODULE_CODES = [
  "INL", "REG", "GT", "SCR", "BT", "SET", "ABR", "AF", "ISAF",
  "PGF", "PP", "CT", "TWS", "PSF", "ACF", "UV", "VNT", "SITE",
] as const;
/** Module codes are data, so the contract accepts any short upper-case code. */
export const ModuleCode = z.string().regex(/^[A-Z][A-Z0-9]{1,7}$/);
export type ModuleCode = z.infer<typeof ModuleCode>;

export const TreatmentStage = z.enum([
  "conveyance", "preliminary", "primary", "secondary", "primary_secondary",
  "tertiary", "collection", "collection_reuse", "advanced", "disinfection",
  "ancillary", "general",
]);
export type TreatmentStage = z.infer<typeof TreatmentStage>;

export const SystemType = z.enum(["dewats", "greywater"]);
export const SystemSource = z.enum(["institution", "community", "cbs", "housing"]);
export const OnboardingPath = z.enum(["new", "existing", "commissioned"]);
export const SystemStatus = z.enum(["draft", "registered", "walkthrough", "monitoring_active", "inactive"]);
export const LoadCaptureMethod = z.enum(["flow_meter", "pump_run_hours", "operator_estimate"]);
export const OperatingMode = z.enum(["underloaded", "normal", "overloaded"]);

export const TaskType = z.enum(["operational", "maintenance"]);
export const TaskPerformer = z.enum(["operator", "supervisor", "service_provider"]);
export const TaskOrigin = z.enum(["schedule", "trigger", "emergency", "follow_up"]);

/** Task lifecycle (design doc "Task lifecycle"). "returned" reopens as due. */
export const OccurrenceStatus = z.enum([
  "scheduled", "due", "completed", "synced", "reviewed", "returned", "overdue", "closed_with_reason",
]);
export type OccurrenceStatus = z.infer<typeof OccurrenceStatus>;

export const FrequencyKind = z.enum([
  "daily", "weekly", "every_n_days", "monthly", "every_n_months", "yearly_range",
  "on_condition", "follow_up", "after_task",
]);

export const ReadingKind = z.enum(["number", "choice", "boolean", "text_location"]);

export const MediaKind = z.enum([
  "reference_howto", "reference_healthy", "reference_guide", "step_audio",
  "completion_photo", "voice_note", "site_photo", "lab_report", "commissioning_certificate", "service_report", "training_video",
]);

export const PhotoSlot = z.enum(["single", "before", "after"]);

export const Symptom = z.enum(["overflow", "no_inflow", "bad_odour", "storm_damage", "other"]);
export type Symptom = z.infer<typeof Symptom>;

export const AlertType = z.enum([
  "reading_threshold", "problem_flagged", "unusual_flow", "overloaded_mode", "operator_unavailable",
  "device_not_synced", "placard_override", "outside_geofence", "sync_conflict", "reporting_gap", "lead_reminder",
]);
export type AlertType = z.infer<typeof AlertType>;

export const NotificationChannel = z.enum(["in_app", "whatsapp"]);
export const JurisdictionLevel = z.enum(["state", "district", "block", "village"]);
export const SamplingPoint = z.enum(["raw_inlet", "pgf_outlet", "after_sand", "after_carbon", "after_uv"]);
export const Language = z.enum(["en", "kn"]);
export const RecordSource = z.enum(["manual", "imported", "seed", "system"]);
export const PPE = z.enum(["gloves", "boots", "mask", "apron", "helmet", "gas_detector"]);
