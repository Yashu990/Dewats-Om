import type { ModuleType } from "@dewats/contracts";

/** Master taxonomy: 18 module types (design doc "Module taxonomy"). Kannada names come with the Stage 1 content freeze. */
export const MODULE_TYPES: ModuleType[] = [
  { code: "INL", name: { en: "Inlet / inspection chamber" }, stage: "conveyance", subAssets: [{ en: "Cover" }], anaerobic: false },
  { code: "REG", name: { en: "Register / interconnecting pipeline" }, stage: "conveyance", subAssets: [{ en: "Registers" }, { en: "Pipe supports" }, { en: "Covers" }], anaerobic: false },
  { code: "GT", name: { en: "Grease trap" }, stage: "preliminary", subAssets: [{ en: "Cover" }], healthyMediaKey: "GT.SKIM", anaerobic: false },
  { code: "SCR", name: { en: "Screen chamber" }, stage: "preliminary", subAssets: [{ en: "Screens" }, { en: "Cover" }], healthyMediaKey: "SCR.CLEAN", anaerobic: false },
  { code: "BT", name: { en: "Balancing tank / wet well" }, stage: "preliminary", subAssets: [{ en: "Pumps" }, { en: "Vent pipe" }], healthyMediaKey: "PUMPS", anaerobic: false },
  { code: "SET", name: { en: "Settler" }, stage: "primary", subAssets: [{ en: "Chambers" }, { en: "Vent pipe" }, { en: "Desludging pipe" }], guideMediaKey: "GUIDE.SET", anaerobic: true },
  { code: "ABR", name: { en: "Anaerobic baffled reactor" }, stage: "secondary", subAssets: [{ en: "Chambers" }, { en: "Vent pipe" }, { en: "Desludging pipe" }], guideMediaKey: "GUIDE.ABR", anaerobic: true },
  { code: "AF", name: { en: "Anaerobic filter" }, stage: "secondary", subAssets: [{ en: "Chambers" }, { en: "Desludging pipe" }, { en: "Filter media" }], guideMediaKey: "GUIDE.AF", anaerobic: true },
  { code: "ISAF", name: { en: "Integrated settler + anaerobic filter" }, stage: "primary_secondary", subAssets: [{ en: "Chambers" }, { en: "Desludging pipe" }, { en: "Filter media" }], guideMediaKey: "GUIDE.AF", anaerobic: true },
  { code: "PGF", name: { en: "Horizontal planted gravel filter" }, stage: "tertiary", subAssets: [{ en: "Swivel pipe" }, { en: "Outlet chamber" }, { en: "Plants" }, { en: "Filter media" }], guideMediaKey: "GUIDE.PGF", anaerobic: false },
  { code: "PP", name: { en: "Polishing pond" }, stage: "tertiary", subAssets: [{ en: "Outlet" }], healthyMediaKey: "PP.ALGAE", anaerobic: false },
  { code: "CT", name: { en: "Collection tank" }, stage: "collection", subAssets: [{ en: "Duty pump" }, { en: "Standby pump" }], healthyMediaKey: "PUMPS", anaerobic: false },
  { code: "TWS", name: { en: "Treated water storage tank" }, stage: "collection_reuse", subAssets: [{ en: "Duty pump" }, { en: "Standby pump" }], healthyMediaKey: "PUMPS", anaerobic: false },
  { code: "PSF", name: { en: "Pressure sand filter" }, stage: "advanced", subAssets: [{ en: "Multiport valve" }, { en: "Pressure gauges" }], healthyMediaKey: "FILTERS", anaerobic: false },
  { code: "ACF", name: { en: "Activated carbon filter" }, stage: "advanced", subAssets: [{ en: "Multiport valve" }, { en: "Pressure gauges" }], healthyMediaKey: "FILTERS", anaerobic: false },
  { code: "UV", name: { en: "UV reactor and control panel" }, stage: "disinfection", subAssets: [{ en: "Lamp" }, { en: "Quartz sleeve" }, { en: "Alarm" }], healthyMediaKey: "UV", anaerobic: false },
  { code: "VNT", name: { en: "Vent pipe" }, stage: "ancillary", subAssets: [], anaerobic: false },
  { code: "SITE", name: { en: "Site and premises" }, stage: "general", subAssets: [{ en: "Covers" }, { en: "Structures" }, { en: "Surroundings" }], anaerobic: false },
];
