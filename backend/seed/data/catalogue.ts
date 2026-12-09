import type { LText, ReadingDefinition, Rule, TaskDefinition } from "@dewats/contracts";
import { TaskDefinition as TaskDefinitionSchema } from "@dewats/contracts";

/**
 * Seed task catalogue: the 33 tasks in the design doc "Seed task list", plus 4 system tasks
 * the app raises itself (tag "system"; never scheduled).
 *
 * PLACEHOLDERS until the Stage 1 content freeze: step text (one step per task unless the
 * design doc gives the sequence), Kannada text, "non-peak" windows, monthly due day, and
 * the performer of 5-year media cleaning. CDD owns this content afterwards via the Admin console.
 */

const t = (en: string): LText => ({ en });

const choice = (code: string, label: string, values: string[], extra: Partial<ReadingDefinition> = {}): ReadingDefinition => ({
  code, label: t(label), kind: "choice", choices: values.map((v) => ({ value: v, label: t(v) })), perChamber: false, ...extra,
});
const yesNo = (code: string, label: string): ReadingDefinition => ({ code, label: t(label), kind: "boolean", perChamber: false });
const num = (code: string, label: string, unit: string, min: number, max: number, perChamber = false): ReadingDefinition => ({
  code, label: t(label), kind: "number", unit, min, max, perChamber,
});
const location = (code: string, label: string): ReadingDefinition => ({ code, label: t(label), kind: "text_location", perChamber: false });

// ── Placeholders (confirm at Stage 1) ─────────────────────────────
const NON_PEAK = { start: "14:00", end: "17:00" };
const END_OF_SHIFT = { start: "16:00", end: "18:00" };
const MONTHLY_DUE_DAY = 25;
const WEEKLY_DAY = 1; // Monday

// ── Safety, attached as preconditions (design doc: not separate tasks) ──
const AERATION = t("Cover open 30 minutes for aeration before work");
const POWER_ISOLATED = t("Power isolated");
const INFLOW_STOPPED = t("Inflow stopped");
const NO_ENTRY = t("Never enter a tank or chamber");
const CHAMBER_PPE = ["gloves", "boots", "mask", "apron"] as const;

const TECH_ALERT = ["supervisor", "cdd_engineer"] as const;
const PUMP_UV_ALERT = ["supervisor", "cdd_engineer", "service_provider"] as const;

const FLOW = choice("flow", "Flow", ["normal", "low", "high", "dirty"]);
const unusualFlowRule = (taskCode: string): Rule => ({
  code: `${taskCode}.UNUSUAL_FLOW`,
  when: { op: "in", reading: "flow", values: ["low", "high", "dirty"] },
  then: [{ type: "follow_up", taskCode, days: 3, thenNotify: [...TECH_ALERT] }],
});

const residualRule = (code: string): Rule => ({
  code: `${code}.RESIDUAL_BAND`,
  when: { op: "outside_band", reading: "sludge_after_cm", low: { param: "residualSludgeBandLowCm" }, high: { param: "residualSludgeBandHighCm" } },
  then: [{ type: "prompt", message: t("Sludge left is outside the target band (about 15 cm). Check with the service provider."), requirePhotoAfter: false }],
});

type Seed = Omit<TaskDefinition, "purpose" | "equipment" | "precautions" | "preconditions" | "readings" | "rules" | "tags" | "ppe" | "steps" | "evidence"> &
  Partial<Pick<TaskDefinition, "purpose" | "equipment" | "precautions" | "preconditions" | "readings" | "rules" | "tags" | "ppe" | "steps">> & {
    evidence?: Partial<TaskDefinition["evidence"]> & Pick<TaskDefinition["evidence"], "photo">;
  };

const task = (s: Seed): TaskDefinition =>
  TaskDefinitionSchema.parse({
    ...s,
    steps: s.steps ?? [{ order: 1, text: s.name }],
    evidence: { qrScan: true, voiceNoteAllowed: true, ...(s.evidence ?? { photo: "single" }) },
  });

export const SEED_TASKS: TaskDefinition[] = [
  // ── Grease trap ──
  task({
    code: "GT_INSPECT_SCUM", moduleCodes: ["GT"], name: t("Inspect grease / scum layer"), type: "operational",
    frequency: { kind: "daily", window: NON_PEAK }, performer: "operator", ppe: [...CHAMBER_PPE], preconditions: [AERATION],
    steps: [{ order: 1, text: t("Open the cover and look at the grease and scum layer"), mediaKey: "GT.SKIM" }],
    readings: [choice("scum_level", "Scum level", ["normal", "excess"])],
    rules: [{ code: "GT_INSPECT_SCUM.EXCESS", when: { op: "in", reading: "scum_level", values: ["excess"] }, then: [{ type: "raise_task", taskCode: "GT_REMOVE_GREASE", dueInDays: 0 }] }],
    raisedEarlyWhen: t("Overflow, backflow, odour, grease carry-over, reduced flow"),
  }),
  task({
    code: "GT_CHECK_SOLIDS", moduleCodes: ["GT"], name: t("Check settled solids at bottom"), type: "operational",
    frequency: { kind: "weekly", weekday: WEEKLY_DAY }, performer: "operator", ppe: [...CHAMBER_PPE], preconditions: [AERATION],
    readings: [choice("solids_level", "Solids", ["normal", "excess"])],
    rules: [{ code: "GT_CHECK_SOLIDS.EXCESS", when: { op: "in", reading: "solids_level", values: ["excess"] }, then: [{ type: "raise_task", taskCode: "GT_REMOVE_GREASE", dueInDays: 0 }] }],
    raisedEarlyWhen: t("Excess found at daily check"),
  }),
  task({
    code: "GT_CHECK_BLOCKAGE", moduleCodes: ["GT"], name: t("Check inlet and outlet for blockage"), type: "operational",
    frequency: { kind: "daily" }, performer: "operator", ppe: [...CHAMBER_PPE],
    readings: [yesNo("blocked", "Blocked")], raisedEarlyWhen: t("Reduced flow"),
  }),
  task({
    code: "GT_REMOVE_GREASE", moduleCodes: ["GT"], name: t("Remove grease, scum and solids"), type: "maintenance",
    frequency: { kind: "on_condition" }, performer: "operator", ppe: [...CHAMBER_PPE], preconditions: [AERATION], precautions: [NO_ENTRY],
    steps: [
      { order: 1, text: t("Open the cover"), mediaKey: "MANHOLE" },
      { order: 2, text: t("Skim grease and scum into a bucket"), mediaKey: "GT.CLEANING" },
      { order: 3, text: t("Remove settled solids"), mediaKey: "GT.CLEANING" },
      { order: 4, text: t("Close the cover"), mediaKey: "MANHOLE" },
    ],
    evidence: { photo: "before_after" }, tags: ["cleaning"], raisedEarlyWhen: t('Inspection reads "excess"'),
  }),

  // ── Screen chamber ──
  task({
    code: "SCR_REMOVE_SOLIDS", moduleCodes: ["SCR"], name: t("Lift screen and remove solids"), type: "operational",
    frequency: { kind: "daily" }, performer: "operator", ppe: [...CHAMBER_PPE],
    steps: [{ order: 1, text: t("Rake trapped solids into a tray"), mediaKey: "SCR.RAKE" }],
    readings: [choice("solids_removed", "Solids removed", ["none", "some", "heavy"])],
    raisedEarlyWhen: t("Backflow or water standing in manhole; no flow downstream"),
  }),
  task({
    code: "SCR_INSPECT_SCREENS", moduleCodes: ["SCR"], name: t("Inspect screens"), type: "maintenance",
    frequency: { kind: "monthly", dueDay: MONTHLY_DUE_DAY }, performer: "operator", ppe: [...CHAMBER_PPE],
    steps: [{ order: 1, text: t("Check the screens for wear, rust or damage"), mediaKey: "SCR.CLEAN" }],
    readings: [yesNo("damaged", "Wear, rust or damage")], raisedEarlyWhen: t("Damage reported"),
  }),
  task({
    code: "SCR_CLEAN_PIPES", moduleCodes: ["SCR"], name: t("Clean pipes"), type: "maintenance",
    frequency: { kind: "weekly", weekday: WEEKLY_DAY }, performer: "operator", ppe: [...CHAMBER_PPE],
    readings: [yesNo("done", "Done")], tags: ["cleaning"],
  }),

  // ── Conveyance ──
  task({
    code: "FREE_FLOW_INL_REG", moduleCodes: ["INL", "REG"], name: t("Ensure free flow at inlets, outlets, registers and pipe supports"), type: "operational",
    frequency: { kind: "monthly", dueDay: MONTHLY_DUE_DAY }, performer: "operator", ppe: [...CHAMBER_PPE],
    steps: [{ order: 1, text: t("Open each chamber and check the water flows freely"), mediaKey: "FLOW.CHAMBERS" }],
    readings: [FLOW, yesNo("leak_or_displacement", "Leak or displacement")],
    rules: [unusualFlowRule("FREE_FLOW_INL_REG")], raisedEarlyWhen: t("Overflow, reduced or no flow downstream"),
  }),
  task({
    code: "PUMP_NO_FLOW", moduleCodes: ["BT", "CT"], name: t("Check pumps when there is no flow"), type: "operational",
    frequency: { kind: "on_condition" }, performer: "operator", preconditions: [POWER_ISOLATED],
    steps: [{ order: 1, text: t("Check whether the pump is running"), mediaKey: "PUMPS" }],
    readings: [yesNo("pump_running", "Pump running")],
    rules: [{ code: "PUMP_NO_FLOW.NOT_RUNNING", when: { op: "eq", reading: "pump_running", operand: { value: false } }, then: [{ type: "alert", alertType: "reading_threshold", notify: [...PUMP_UV_ALERT] }] }],
    raisedEarlyWhen: t("No flow at screen or downstream"),
  }),
  task({
    code: "VNT_CHECK", moduleCodes: ["VNT"], name: t("Check vent pipes for damage and blockage"), type: "operational",
    frequency: { kind: "monthly", dueDay: MONTHLY_DUE_DAY }, performer: "operator",
    readings: [yesNo("blocked_or_damaged", "Blocked or damaged")], raisedEarlyWhen: t("Effluent or manhole odour"),
  }),

  // ── Anaerobic modules ──
  task({
    code: "SLUDGE_MEASURE", moduleCodes: ["SET", "ABR", "AF", "ISAF"], name: t("Measure sludge level per chamber"), type: "operational",
    frequency: { kind: "every_n_months", n: 6 }, performer: "operator", ppe: [...CHAMBER_PPE], preconditions: [AERATION], precautions: [NO_ENTRY],
    equipment: [t("Marked sludge stick with white cloth")],
    steps: [
      { order: 1, text: t("Wrap white cloth on the marked stick"), mediaKey: "SLUDGE.STICK" },
      { order: 2, text: t("Lower the stick to the floor of the chamber and lift it out"), mediaKey: "SLUDGE.STICK" },
      { order: 3, text: t("Read the height of the dark sludge mark"), mediaKey: "SLUDGE.STICK" },
    ],
    readings: [num("sludge_depth_cm", "Sludge depth", "cm", 0, 300, true)],
    rules: [{
      code: "SLUDGE_MEASURE.ABOVE_TRIGGER",
      when: { op: "gt", reading: "sludge_depth_cm", operand: { param: "sludgeTriggerCm" } },
      then: [
        { type: "raise_task", taskCode: "ANAEROBIC_DESLUDGE", taskCodeByModule: { SET: "SET_DESLUDGE" }, dueInDays: 14 },
        { type: "alert", alertType: "reading_threshold", notify: [...TECH_ALERT] },
      ],
    }],
    raisedEarlyWhen: t("Effluent not clear"),
  }),
  task({
    code: "SET_DESLUDGE", moduleCodes: ["SET"], name: t("Desludge settler"), type: "maintenance",
    frequency: { kind: "every_n_months", n: 12 }, performer: "service_provider", ppe: [...CHAMBER_PPE], preconditions: [AERATION], precautions: [NO_ENTRY],
    steps: [{ order: 1, text: t("Service provider sucks sludge from each chamber, leaving about 15 cm"), mediaKey: "DESLUDGE" }],
    readings: [num("sludge_before_cm", "Sludge depth before", "cm", 0, 300, true), num("sludge_after_cm", "Sludge depth after", "cm", 0, 300, true)],
    rules: [residualRule("SET_DESLUDGE")],
    evidence: { photo: "before_after" }, tags: ["cleaning"], raisedEarlyWhen: t("Sludge > 50 cm"),
  }),
  task({
    code: "ANAEROBIC_DESLUDGE", moduleCodes: ["ABR", "AF", "ISAF"], name: t("Desludge (AF through desludging pipe)"), type: "maintenance",
    frequency: { kind: "yearly_range", minMonths: 12, maxMonths: 36 }, performer: "service_provider", ppe: [...CHAMBER_PPE], preconditions: [AERATION], precautions: [NO_ENTRY],
    steps: [{ order: 1, text: t("Service provider sucks sludge from each chamber, leaving about 15 cm"), mediaKey: "DESLUDGE" }],
    readings: [num("sludge_before_cm", "Sludge depth before", "cm", 0, 300, true), num("sludge_after_cm", "Sludge depth after", "cm", 0, 300, true)],
    rules: [residualRule("ANAEROBIC_DESLUDGE")],
    evidence: { photo: "before_after" }, tags: ["cleaning"], raisedEarlyWhen: t("Sludge > 50 cm"),
  }),
  task({
    code: "AF_CLEAN_MEDIA", moduleCodes: ["AF"], name: t("Clean filter media (jetting + sludge pump)"), type: "maintenance",
    frequency: { kind: "every_n_months", n: 60 }, performer: "operator", ppe: [...CHAMBER_PPE], preconditions: [INFLOW_STOPPED, AERATION], precautions: [NO_ENTRY],
    steps: [{ order: 1, text: t("Lift the media, wash it and put it back"), mediaKey: "AF.MEDIA" }],
    readings: [yesNo("done", "Done"), yesNo("inflow_stopped", "Inflow stopped")],
    evidence: { photo: "before_after" }, tags: ["cleaning"], raisedEarlyWhen: t("Media clogged"),
  }),
  task({
    code: "ISAF_FREE_FLOW", moduleCodes: ["ISAF"], name: t("Ensure free flow"), type: "operational",
    frequency: { kind: "weekly", weekday: WEEKLY_DAY }, performer: "operator", ppe: [...CHAMBER_PPE],
    steps: [{ order: 1, text: t("Open each chamber and check the water flows freely"), mediaKey: "FLOW.CHAMBERS" }],
    readings: [FLOW, yesNo("leak_or_displacement", "Leak or displacement")],
    rules: [unusualFlowRule("ISAF_FREE_FLOW")], raisedEarlyWhen: t("Overflow, reduced or no flow downstream"),
  }),

  // ── Planted gravel filter ──
  task({
    code: "PGF_SWIVEL", moduleCodes: ["PGF"], name: t("Check swivel-pipe level in outlet chamber"), type: "operational",
    frequency: { kind: "every_n_days", n: 30 }, performer: "operator",
    steps: [{ order: 1, text: t("Measure the height of the swivel pipe top against the mark"), mediaKey: "PGF.SWIVEL" }],
    readings: [num("swivel_height_cm", "Swivel top height", "cm", 0, 200)],
    rules: [{
      code: "PGF_SWIVEL.OFF_TARGET",
      when: { op: "ne", reading: "swivel_height_cm", operand: { param: "swivelTargetCm" } },
      then: [{ type: "prompt", message: t("Adjust the swivel pipe to the target height, then take a photo."), requirePhotoAfter: true }],
    }],
    raisedEarlyWhen: t("Water above media, damp media, no plant growth, mosquitoes"),
  }),
  task({
    code: "PGF_WEEDS", moduleCodes: ["PGF"], name: t("Remove weeds and litter; trim plants at surface only"), type: "maintenance",
    frequency: { kind: "monthly", dueDay: MONTHLY_DUE_DAY }, performer: "operator", ppe: ["gloves", "boots"],
    steps: [{ order: 1, text: t("Pull weeds, pick up litter, trim plants at the surface"), mediaKey: "PGF.WEEDS" }],
    evidence: { photo: "before_after" }, tags: ["cleaning"], raisedEarlyWhen: t("Excess weeds or litter"),
  }),
  task({
    code: "PGF_CLEAN_MEDIA", moduleCodes: ["PGF"], name: t("Clean gravel media and replace root bundles"), type: "maintenance",
    frequency: { kind: "every_n_months", n: 60 }, performer: "operator", ppe: ["gloves", "boots"], preconditions: [INFLOW_STOPPED],
    readings: [yesNo("done", "Done"), yesNo("refilled_to_level", "Refilled to set level")],
    evidence: { photo: "before_after" }, tags: ["cleaning"], raisedEarlyWhen: t("Effluent not clear"),
  }),

  // ── Polishing pond ──
  task({
    code: "PP_CHECK", moduleCodes: ["PP"], name: t("Check water level, empty for reuse, inspect algae"), type: "operational",
    frequency: { kind: "daily" }, performer: "operator",
    steps: [{ order: 1, text: t("Check the water level and the algae"), mediaKey: "PP.ALGAE" }],
    readings: [choice("level", "Level", ["ok", "high"]), choice("algae", "Algae", ["none", "some", "heavy"])],
    raisedEarlyWhen: t("Clogging at outlet"),
  }),

  // ── Collection and storage tanks ──
  task({
    code: "TANK_LEVEL", moduleCodes: ["CT", "TWS"], name: t("Check water level and free flow"), type: "operational",
    frequency: { kind: "daily" }, performer: "operator",
    readings: [choice("level", "Level", ["low", "normal", "high"])],
  }),
  task({
    code: "PUMP_DUTY_STANDBY", moduleCodes: ["CT", "TWS"], name: t("Operate duty pump; test standby pump"), type: "operational",
    frequency: { kind: "weekly", weekday: WEEKLY_DAY }, performer: "operator",
    steps: [{ order: 1, text: t("Run the duty pump, then test the standby pump"), mediaKey: "PUMPS" }],
    readings: [yesNo("duty_ok", "Duty pump OK"), yesNo("standby_ok", "Standby pump OK")],
    rules: [
      { code: "PUMP_DUTY_STANDBY.DUTY_FAIL", when: { op: "eq", reading: "duty_ok", operand: { value: false } }, then: [{ type: "alert", alertType: "reading_threshold", notify: [...PUMP_UV_ALERT] }] },
      { code: "PUMP_DUTY_STANDBY.STANDBY_FAIL", when: { op: "eq", reading: "standby_ok", operand: { value: false } }, then: [{ type: "alert", alertType: "reading_threshold", notify: [...PUMP_UV_ALERT] }] },
    ],
    raisedEarlyWhen: t("Reduced flow, pump fault"),
  }),
  task({
    code: "PUMP_VALVE_CHECK", moduleCodes: ["CT", "TWS"], name: t("Check pumps, pipes and valves"), type: "maintenance",
    frequency: { kind: "monthly", dueDay: MONTHLY_DUE_DAY }, performer: "operator",
    readings: [yesNo("noise_vibration_leak", "Noise, vibration or leak")],
  }),
  task({
    code: "TANK_CLEAN", moduleCodes: ["CT", "TWS"], name: t("Clean tanks"), type: "maintenance",
    frequency: { kind: "every_n_months", n: 12 }, performer: "operator", ppe: [...CHAMBER_PPE], preconditions: [AERATION], precautions: [NO_ENTRY],
    evidence: { photo: "before_after" }, tags: ["cleaning"],
  }),
  task({
    code: "PUMP_SERVICING", moduleCodes: ["CT", "BT"], name: t("Pump servicing"), type: "maintenance",
    frequency: { kind: "every_n_months", n: 12 }, performer: "service_provider", preconditions: [POWER_ISOLATED],
    evidence: { photo: "service_report" }, raisedEarlyWhen: t("Pump failure"),
  }),

  // ── Advanced filters ──
  task({
    code: "FILTER_BACKWASH", moduleCodes: ["PSF", "ACF"], name: t("Backwash and rinse sand and carbon filters"), type: "maintenance",
    frequency: { kind: "weekly", weekday: WEEKLY_DAY, window: NON_PEAK }, performer: "operator",
    steps: [{ order: 1, text: t("Set the multiport valve to backwash, then rinse, then filter"), mediaKey: "FILTERS" }],
    readings: [num("inlet_pressure", "Inlet pressure", "kg/cm²", 0, 10), num("outlet_pressure", "Outlet pressure", "kg/cm²", 0, 10)],
    rules: [{
      code: "FILTER_BACKWASH.PRESSURE_DIFF",
      when: { op: "diff_gte", minuend: "inlet_pressure", subtrahend: "outlet_pressure", operand: { param: "filterPressureDiffLimitKgCm2" } },
      then: [
        { type: "raise_task", taskCode: "FILTER_BACKWASH", dueInDays: 0 },
        { type: "alert", alertType: "reading_threshold", notify: [...TECH_ALERT] },
      ],
    }],
    raisedEarlyWhen: t("Pressure difference ≥ 1 kg/cm²; smell or turbidity at outlet"),
  }),
  task({
    code: "FILTER_MEDIA_REPLACE", moduleCodes: ["PSF", "ACF"], name: t("Replace filter media"), type: "maintenance",
    frequency: { kind: "every_n_months", n: 12 }, performer: "service_provider",
    evidence: { photo: "service_report" }, raisedEarlyWhen: t("Loss of efficiency"),
  }),

  // ── UV ──
  task({
    code: "UV_CHECK", moduleCodes: ["UV"], name: t("Check UV operation, panel and alarm"), type: "operational",
    frequency: { kind: "daily" }, performer: "operator",
    steps: [{ order: 1, text: t("Check the lamp is on and the alarm is off"), mediaKey: "UV" }],
    readings: [yesNo("lamp_on", "Lamp on"), yesNo("alarm_on", "Alarm on")],
    rules: [
      { code: "UV_CHECK.LAMP_OFF", when: { op: "eq", reading: "lamp_on", operand: { value: false } }, then: [{ type: "alert", alertType: "reading_threshold", notify: [...PUMP_UV_ALERT] }] },
      { code: "UV_CHECK.ALARM", when: { op: "eq", reading: "alarm_on", operand: { value: true } }, then: [{ type: "alert", alertType: "reading_threshold", notify: [...PUMP_UV_ALERT] }] },
    ],
  }),
  task({
    code: "UV_CLEAN_SLEEVE", moduleCodes: ["UV"], name: t("Clean quartz sleeve"), type: "maintenance",
    frequency: { kind: "every_n_months", n: 3 }, performer: "operator", ppe: ["gloves"], preconditions: [POWER_ISOLATED],
    steps: [{ order: 1, text: t("Switch off power, take out the sleeve, clean it, put it back"), mediaKey: "UV" }],
    evidence: { photo: "before_after" }, tags: ["cleaning"], raisedEarlyWhen: t("Fouling seen"),
  }),

  // ── Site ──
  task({
    code: "SITE_WEEDS", moduleCodes: ["SITE"], name: t("Weed and clear litter around modules"), type: "maintenance",
    frequency: { kind: "monthly", dueDay: MONTHLY_DUE_DAY }, performer: "operator", ppe: ["gloves", "boots"],
    steps: [{ order: 1, text: t("Pull weeds and pick up litter around every module"), mediaKey: "PP.ALGAE" }],
    evidence: { photo: "before_after" }, tags: ["cleaning"], raisedEarlyWhen: t("Storm or debris"),
  }),
  task({
    code: "SITE_COVERS", moduleCodes: ["SITE"], name: t("Check manhole covers are intact and closed"), type: "operational",
    frequency: { kind: "daily", window: END_OF_SHIFT }, performer: "operator",
    steps: [{ order: 1, text: t("Walk round and check every cover is whole and closed"), mediaKey: "MANHOLE" }],
    readings: [yesNo("open_or_broken", "Open or broken cover")],
  }),
  task({
    code: "SITE_PIPES", moduleCodes: ["SITE"], name: t("Check for broken or damaged pipes"), type: "maintenance",
    frequency: { kind: "monthly", dueDay: MONTHLY_DUE_DAY }, performer: "operator",
    readings: [yesNo("damage", "Damage"), location("damage_location", "Where")], raisedEarlyWhen: t("Leak or smell"),
  }),
  task({
    code: "SITE_STRUCTURES", moduleCodes: ["SITE"], name: t("Check for damaged structures"), type: "maintenance",
    frequency: { kind: "monthly", dueDay: MONTHLY_DUE_DAY }, performer: "operator",
    readings: [yesNo("damage", "Damage"), location("damage_location", "Where")], raisedEarlyWhen: t("Storm, flooding"),
  }),
  task({
    code: "SITE_DISPOSAL", moduleCodes: ["SITE"], name: t("Dispose O&M waste to an official facility"), type: "operational",
    frequency: { kind: "after_task", afterTag: "cleaning" }, performer: "operator",
    readings: [yesNo("done", "Done")],
  }),

  // ── System tasks: raised by the app, never scheduled ──
  task({
    code: "SYS_REPLACE_PLACARD", moduleCodes: ["SITE"], name: t("Replace QR placard"), type: "maintenance",
    frequency: { kind: "on_condition" }, performer: "supervisor", tags: ["system"],
  }),
  task({
    code: "EMG_FREE_FLOW", moduleCodes: ["INL", "REG", "GT", "SCR", "BT", "SET", "ABR", "AF", "ISAF", "PGF", "PP", "CT", "TWS", "PSF", "ACF", "UV", "VNT"],
    name: t("Free-flow check"), type: "operational", frequency: { kind: "on_condition" }, performer: "operator", ppe: [...CHAMBER_PPE],
    steps: [{ order: 1, text: t("Open the chamber and check the water flows freely"), mediaKey: "FLOW.CHAMBERS" }],
    readings: [FLOW], tags: ["system"],
  }),
  task({
    code: "EMG_CONFIRM_SOURCE", moduleCodes: ["SITE"], name: t("Confirm wastewater is produced at source"), type: "operational",
    frequency: { kind: "on_condition" }, performer: "operator", readings: [yesNo("produced", "Wastewater produced")], tags: ["system"],
  }),
  task({
    code: "EMG_ASK_CHEMICALS", moduleCodes: ["SITE"], name: t("Ask users about harmful chemicals (voice-note)"), type: "operational",
    frequency: { kind: "on_condition" }, performer: "operator", tags: ["system"],
  }),
];
