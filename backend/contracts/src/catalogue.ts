import { z } from "zod";
import {
  AlertType, FrequencyKind, ModuleCode, PPE, ReadingKind, Role, Symptom, TaskPerformer, TaskType, TreatmentStage,
} from "./enums.js";

/** Text in every app language. English is required; other languages fall back to it. */
export const LText = z.object({ en: z.string().min(1), kn: z.string().optional() });
export type LText = z.infer<typeof LText>;

const HHMM = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
export const TimeWindow = z.object({ start: HHMM, end: HHMM });

/** Frequency rules (design doc "Frequency rules"). Long intervals float from last completion. */
export const FrequencyRule = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal(FrequencyKind.enum.daily), window: TimeWindow.optional() }),
  z.object({ kind: z.literal(FrequencyKind.enum.weekly), weekday: z.number().int().min(0).max(6), window: TimeWindow.optional() }),
  z.object({ kind: z.literal(FrequencyKind.enum.every_n_days), n: z.number().int().positive() }),
  z.object({ kind: z.literal(FrequencyKind.enum.monthly), dueDay: z.number().int().min(1).max(28) }),
  z.object({ kind: z.literal(FrequencyKind.enum.every_n_months), n: z.number().int().positive() }),
  /** Reminder at minMonths, due at maxMonths, both from commissioning or last completion. */
  z.object({ kind: z.literal(FrequencyKind.enum.yearly_range), minMonths: z.number().int().positive(), maxMonths: z.number().int().positive() }),
  z.object({ kind: z.literal(FrequencyKind.enum.on_condition) }),
  z.object({ kind: z.literal(FrequencyKind.enum.follow_up) }),
  /** Raised after any task carrying one of these tags completes (e.g. waste disposal after cleaning). */
  z.object({ kind: z.literal(FrequencyKind.enum.after_task), afterTag: z.string() }),
]);
export type FrequencyRule = z.infer<typeof FrequencyRule>;

export const ReadingDefinition = z.object({
  code: z.string().regex(/^[a-z][a-z0-9_]*$/),
  label: LText,
  kind: ReadingKind,
  unit: z.string().optional(),
  choices: z.array(z.object({ value: z.string(), label: LText })).optional(),
  /** Plausible range; values outside are refused as typos (design doc "UX rules"). */
  min: z.number().optional(),
  max: z.number().optional(),
  /** Captured once per chamber of the module instance (e.g. sludge depth). */
  perChamber: z.boolean().default(false),
});
export type ReadingDefinition = z.infer<typeof ReadingDefinition>;

/** A value in a rule: a literal, or a named per-system parameter (config over code). */
export const RuleOperand = z.union([
  z.object({ value: z.union([z.number(), z.string(), z.boolean()]) }),
  z.object({ param: z.string() }),
]);

export const RuleCondition = z.discriminatedUnion("op", [
  z.object({ op: z.enum(["gt", "gte", "lt", "lte", "eq", "ne"]), reading: z.string(), operand: RuleOperand }),
  z.object({ op: z.literal("in"), reading: z.string(), values: z.array(z.string()) }),
  /** True when reading is outside [low, high]. */
  z.object({ op: z.literal("outside_band"), reading: z.string(), low: RuleOperand, high: RuleOperand }),
  /** Difference between two readings, e.g. inlet minus outlet pressure. */
  z.object({ op: z.literal("diff_gte"), minuend: z.string(), subtrahend: z.string(), operand: RuleOperand }),
]);
export type RuleCondition = z.infer<typeof RuleCondition>;

export const AlertRecipient = z.union([Role, z.literal("service_provider")]);

export const RuleAction = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("raise_task"),
    taskCode: z.string(),
    /** When the task to raise depends on the module, e.g. SET → SET_DESLUDGE. Falls back to taskCode. */
    taskCodeByModule: z.record(z.string(), z.string()).optional(),
    dueInDays: z.number().int().min(0),
  }),
  z.object({ type: z.literal("alert"), alertType: AlertType, notify: z.array(AlertRecipient).min(1) }),
  /** Instant on-device message to the operator, e.g. "show adjust step". */
  z.object({ type: z.literal("prompt"), message: LText, requirePhotoAfter: z.boolean().default(false) }),
  /** Repeat a check daily for n days; if still matching on the last day, alert. */
  z.object({
    type: z.literal("follow_up"),
    taskCode: z.string(),
    days: z.number().int().positive(),
    thenNotify: z.array(AlertRecipient),
  }),
]);
export type RuleAction = z.infer<typeof RuleAction>;

export const Rule = z.object({
  code: z.string(),
  when: RuleCondition,
  then: z.array(RuleAction).min(1),
});
export type Rule = z.infer<typeof Rule>;

export const TaskStep = z.object({
  order: z.number().int().positive(),
  text: LText,
  /** Key into the media library; resolved per language/state at runtime. */
  mediaKey: z.string().optional(),
});

export const Evidence = z.object({
  qrScan: z.literal(true).default(true),
  photo: z.enum(["single", "before_after", "service_report"]),
  voiceNoteAllowed: z.boolean().default(true),
});

export const TaskDefinition = z.object({
  code: z.string().regex(/^[A-Z0-9_]+$/),
  moduleCodes: z.array(ModuleCode).min(1),
  name: LText,
  type: TaskType,
  location: LText.optional(),
  purpose: z.array(LText).default([]),
  frequency: FrequencyRule,
  performer: TaskPerformer,
  steps: z.array(TaskStep).default([]),
  equipment: z.array(LText).default([]),
  ppe: z.array(PPE).default([]),
  precautions: z.array(LText).default([]),
  /** Must-confirm items at the safety gate (e.g. "power isolated"). */
  preconditions: z.array(LText).default([]),
  evidence: Evidence,
  readings: z.array(ReadingDefinition).default([]),
  rules: z.array(Rule).default([]),
  /** Free-text "raised early when" hint shown to supervisors. */
  raisedEarlyWhen: LText.optional(),
  /** Tags used by after_task frequencies, e.g. "cleaning". */
  tags: z.array(z.string()).default([]),
});
export type TaskDefinition = z.infer<typeof TaskDefinition>;

export const ModuleType = z.object({
  code: ModuleCode,
  name: LText,
  stage: TreatmentStage,
  subAssets: z.array(LText).default([]),
  /** Reference guide media key ("how a settler works"). */
  guideMediaKey: z.string().optional(),
  healthyMediaKey: z.string().optional(),
  /** Modules whose sludge is measured and that are hit by the overflow playbook. */
  anaerobic: z.boolean().default(false),
});
export type ModuleType = z.infer<typeof ModuleType>;

/** Which modules an emergency task targets, relative to the flagged module. */
export const PlaybookTarget = z.enum(["flagged", "flagged_and_downstream", "upstream", "all_anaerobic", "all_of_code", "all"]);

export const EmergencyPlaybook = z.object({
  symptom: Symptom,
  likelyCause: LText,
  tasks: z.array(z.object({
    taskCode: z.string(),
    target: PlaybookTarget,
    /** For all_of_code; also limits other targets to these codes when set. */
    moduleCodes: z.array(ModuleCode).optional(),
  })),
  notify: z.array(AlertRecipient).min(1),
});
export type EmergencyPlaybook = z.infer<typeof EmergencyPlaybook>;
