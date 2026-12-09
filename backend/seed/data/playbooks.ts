import type { EmergencyPlaybook } from "@dewats/contracts";

/** Emergency playbooks (design doc "Emergency playbooks"). Every task is due today. */
export const PLAYBOOKS: EmergencyPlaybook[] = [
  {
    symptom: "overflow",
    likelyCause: { en: "Clogged outlet, garbage, scum, sludge, flood inflow" },
    tasks: [
      { taskCode: "EMG_FREE_FLOW", target: "flagged_and_downstream" },
      // Desludging follows from the sludge rule when > trigger depth.
      { taskCode: "SLUDGE_MEASURE", target: "all_anaerobic" },
    ],
    notify: ["supervisor"],
  },
  {
    symptom: "no_inflow",
    likelyCause: { en: "Clogged inlet or upstream module" },
    tasks: [
      { taskCode: "EMG_CONFIRM_SOURCE", target: "all_of_code", moduleCodes: ["SITE"] },
      { taskCode: "EMG_FREE_FLOW", target: "upstream" },
      { taskCode: "SCR_REMOVE_SOLIDS", target: "all_of_code", moduleCodes: ["SCR"] },
      { taskCode: "PUMP_NO_FLOW", target: "all_of_code", moduleCodes: ["BT", "CT"] },
    ],
    notify: ["supervisor"],
  },
  {
    symptom: "bad_odour",
    likelyCause: { en: "Blocked or damaged vent; scum; harmful chemicals" },
    tasks: [
      { taskCode: "VNT_CHECK", target: "all_of_code", moduleCodes: ["VNT"] },
      { taskCode: "EMG_ASK_CHEMICALS", target: "all_of_code", moduleCodes: ["SITE"] },
      { taskCode: "GT_INSPECT_SCUM", target: "all_of_code", moduleCodes: ["GT"] },
      { taskCode: "SCR_REMOVE_SOLIDS", target: "all_of_code", moduleCodes: ["SCR"] },
    ],
    notify: ["supervisor"],
  },
  {
    symptom: "storm_damage",
    likelyCause: { en: "Debris, broken pipes or structures" },
    tasks: [
      { taskCode: "SITE_WEEDS", target: "all_of_code", moduleCodes: ["SITE"] },
      { taskCode: "SITE_COVERS", target: "all_of_code", moduleCodes: ["SITE"] },
      { taskCode: "SITE_PIPES", target: "all_of_code", moduleCodes: ["SITE"] },
      { taskCode: "SITE_STRUCTURES", target: "all_of_code", moduleCodes: ["SITE"] },
      { taskCode: "EMG_FREE_FLOW", target: "all" },
    ],
    notify: ["supervisor"],
  },
  { symptom: "other", likelyCause: { en: "Described in photo and voice-note" }, tasks: [], notify: ["supervisor"] },
];
