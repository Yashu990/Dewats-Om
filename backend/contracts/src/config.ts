import { z } from "zod";

/**
 * Configurable defaults (design doc "Configurable defaults to seed").
 * Stored as data; editable globally by CDD Admin and per system. Nothing here is hard-coded elsewhere.
 */
export const ConfigValues = z.object({
  taskDueTime: z.string().regex(/^\d{2}:\d{2}$/),
  schedulingHorizonDays: z.number().int().positive(),
  photosPerTask: z.number().int().positive(),
  photosPerBeforeAfterTask: z.number().int().positive(),
  geofenceEnabled: z.boolean(),
  geofenceRadiusM: z.number().positive(),
  placardOverrideValidity: z.literal("rest_of_day"),
  voiceTranscriptionEnabled: z.boolean(),
  voiceNoteMaxSeconds: z.number().int().positive(),
  cddSupportPeriodMonths: z.number().int().nonnegative(),
  sludgeTriggerCm: z.number().positive(),
  residualSludgeTargetCm: z.number().nonnegative(),
  residualSludgeBandLowCm: z.number().nonnegative(),
  residualSludgeBandHighCm: z.number().nonnegative(),
  /** Set from drawings at onboarding; null until then. */
  swivelTargetCm: z.number().positive().nullable(),
  pgfRefillLevelCm: z.number().positive().nullable(),
  filterPressureDiffLimitKgCm2: z.number().positive(),
  unusualFlowFollowUpDays: z.number().int().positive(),
  underloadedPct: z.number().positive(),
  underloadedDays: z.number().int().positive(),
  overloadedPct: z.number().positive(),
  overloadedDays: z.number().int().positive(),
  noSyncAlertDays: z.number().int().positive(),
  longTaskLeadReminderDays: z.number().int().positive(),
  /** 0 = Sunday. v1 skips Sundays only; holiday calendar deferred. */
  escalationNonWorkingWeekdays: z.array(z.number().int().min(0).max(6)),
  timeSkewFlagMinutes: z.number().int().positive(),
  reportingGapDays: z.number().int().positive(),
  photoMaxKb: z.number().int().positive(),
  referencePictureMaxKb: z.number().int().positive(),
  timeZone: z.string(),
});
export type ConfigValues = z.infer<typeof ConfigValues>;
export type ConfigKey = keyof ConfigValues;

export const CONFIG_DEFAULTS: ConfigValues = {
  taskDueTime: "18:00",
  schedulingHorizonDays: 14,
  photosPerTask: 1,
  photosPerBeforeAfterTask: 2,
  geofenceEnabled: false,
  geofenceRadiusM: 100,
  placardOverrideValidity: "rest_of_day",
  voiceTranscriptionEnabled: true,
  voiceNoteMaxSeconds: 120,
  cddSupportPeriodMonths: 12,
  sludgeTriggerCm: 50,
  residualSludgeTargetCm: 15,
  residualSludgeBandLowCm: 10,
  residualSludgeBandHighCm: 25,
  swivelTargetCm: null,
  pgfRefillLevelCm: null,
  filterPressureDiffLimitKgCm2: 1,
  unusualFlowFollowUpDays: 3,
  underloadedPct: 50,
  underloadedDays: 7,
  overloadedPct: 100,
  overloadedDays: 3,
  noSyncAlertDays: 3,
  longTaskLeadReminderDays: 30,
  escalationNonWorkingWeekdays: [0],
  timeSkewFlagMinutes: 30,
  reportingGapDays: 180,
  photoMaxKb: 300,
  referencePictureMaxKb: 200,
  timeZone: "Asia/Kolkata",
};

/** Per-module-instance parameters set at onboarding (design doc "Set per-instance parameters"). */
export const ModuleInstanceParams = z.object({
  sludgeTriggerCm: z.number().positive().optional(),
  residualSludgeTargetCm: z.number().nonnegative().optional(),
  swivelTargetCm: z.number().positive().optional(),
  pgfWaterLevelCm: z.number().positive().optional(),
  filterPressureDiffLimitKgCm2: z.number().positive().optional(),
  desludgingIntervalMonths: z.number().int().positive().optional(),
  chambersToMeasure: z.number().int().positive().optional(),
  /** Rated pump flow, for load from pump run-hours. */
  pumpRatedFlowKlph: z.number().positive().optional(),
});
export type ModuleInstanceParams = z.infer<typeof ModuleInstanceParams>;
