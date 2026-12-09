/**
 * Seed reference pictures (design doc "Seed reference pictures"), taken from the CDD DEWATS O&M manual.
 * Files live in /public/reference/<key>.jpg and are precached by the service worker, so they show offline.
 * Keys match the mediaKey / guideMediaKey / healthyMediaKey values in the backend seed catalogue.
 * Later the CDD Admin replaces or adds pictures through the reference library API; this list is the built-in fallback.
 */
export type PictureKind = "howto" | "healthy" | "guide" | "safety";

export interface ReferencePicture {
  key: string;
  title: string;
  shows: string;
  kind: PictureKind;
  modules: string[];
  usedIn: string[];
}

export const referenceUrl = (key: string) => `/reference/${key}.jpg`;

export const REFERENCE_PICTURES: ReferencePicture[] = [
  {
    key: "SAFETY", kind: "safety", modules: [], title: "Safety equipment and rules",
    shows: "PPE, first-aid kit, gas alert device.",
    usedIn: ["Safety gate of every task", "Help"],
  },
  {
    key: "MANHOLE", kind: "howto", modules: ["SITE"], title: "Opening and closing a manhole cover",
    shows: "How to open and close a manhole cover safely.",
    usedIn: ["Every task that opens a chamber", "Check manhole covers are intact and closed"],
  },
  {
    key: "GT.CLEANING", kind: "howto", modules: ["GT"], title: "Grease trap: cleaning sequence",
    shows: "Open, skim grease and scum, remove settled solids, close.",
    usedIn: ["Remove grease, scum and solids"],
  },
  {
    key: "GT.SKIM", kind: "healthy", modules: ["GT"], title: "Grease trap: skimming scum into a bucket",
    shows: "Healthy state, and how to skim scum into a bucket.",
    usedIn: ["Inspect grease / scum layer (daily)"],
  },
  {
    key: "FLOW.CHAMBERS", kind: "howto", modules: ["INL", "REG", "ISAF"], title: "Inspection chambers and registers: checking free flow",
    shows: "How to check that water flows freely through chambers and registers.",
    usedIn: ["Ensure free flow (INL, REG, ISAF)"],
  },
  {
    key: "SCR.CLEAN", kind: "healthy", modules: ["SCR"], title: "Screen chamber: clean bar screen",
    shows: "What a clean bar screen looks like.",
    usedIn: ["Screen chamber module page", "Inspect screens"],
  },
  {
    key: "SCR.RAKE", kind: "howto", modules: ["SCR"], title: "Screen: raking trapped solids into a tray",
    shows: "Raking solids off the screen into a tray.",
    usedIn: ["Lift screen and remove solids (daily)"],
  },
  {
    key: "SLUDGE.STICK", kind: "howto", modules: ["SET", "ABR", "AF", "ISAF"], title: "Sludge measuring stick and how to use it",
    shows: "White cloth on a marked stick, lowered to the floor of the chamber.",
    usedIn: ["Measure sludge level per chamber"],
  },
  {
    key: "DESLUDGE", kind: "howto", modules: ["SET", "ABR", "AF", "ISAF"], title: "Desludging by the service provider",
    shows: "Suction from each chamber, leaving about 15 cm of sludge.",
    usedIn: ["Desludge settler", "Desludge ABR, AF, ISAF"],
  },
  {
    key: "AF.MEDIA", kind: "howto", modules: ["AF"], title: "Anaerobic filter: cleaning filter media",
    shows: "Media lifted, washed and put back.",
    usedIn: ["Clean filter media"],
  },
  {
    key: "PGF.SWIVEL", kind: "howto", modules: ["PGF"], title: "PGF outlet chamber: swivel pipe and height mark",
    shows: "The swivel pipe and the height mark in the outlet chamber.",
    usedIn: ["Check swivel-pipe level"],
  },
  {
    key: "PGF.WEEDS", kind: "howto", modules: ["PGF"], title: "PGF: removing weeds and trimming plants",
    shows: "Removing weeds and litter; trimming plants at the surface only.",
    usedIn: ["Remove weeds and trim plants"],
  },
  {
    key: "PP.ALGAE", kind: "howto", modules: ["PP", "SITE"], title: "Pond with algae growth; weeding and litter around modules",
    shows: "Algae in a polishing pond, and clearing weeds and litter around modules.",
    usedIn: ["Polishing pond check", "Weed and clear litter around modules"],
  },
  {
    key: "PUMPS", kind: "howto", modules: ["CT", "TWS", "BT"], title: "Duty and standby pumps",
    shows: "Duty and standby pumps in the collection and storage tanks.",
    usedIn: ["Pump tasks on CT, TWS and BT"],
  },
  {
    key: "FILTERS", kind: "howto", modules: ["PSF", "ACF"], title: "Pressure sand filter and activated carbon filter",
    shows: "The filters with their multiport valves.",
    usedIn: ["Backwash and rinse sand and carbon filters"],
  },
  {
    key: "UV", kind: "howto", modules: ["UV"], title: "UV reactor: operation and sleeve cleaning",
    shows: "How the UV reactor runs, and the steps to clean the quartz sleeve.",
    usedIn: ["Check UV operation", "Clean quartz sleeve"],
  },
  { key: "GUIDE.SET", kind: "guide", modules: ["SET"], title: "How a settler works", shows: "Reference guide for the settler.", usedIn: ["Settler module page"] },
  { key: "GUIDE.ABR", kind: "guide", modules: ["ABR"], title: "How an anaerobic baffled reactor works", shows: "Reference guide for the ABR.", usedIn: ["ABR module page"] },
  { key: "GUIDE.AF", kind: "guide", modules: ["AF", "ISAF"], title: "How an anaerobic filter works", shows: "Reference guide for the AF and ISAF.", usedIn: ["AF and ISAF module pages"] },
  { key: "GUIDE.PGF", kind: "guide", modules: ["PGF"], title: "How a planted gravel filter works", shows: "Reference guide for the PGF.", usedIn: ["PGF module page"] },
];

/** Module types (design doc "Module taxonomy"); the live list comes from the catalogue API later. */
export const MODULES: { code: string; name: string; stage: string }[] = [
  { code: "INL", name: "Inlet / inspection chamber", stage: "Conveyance" },
  { code: "REG", name: "Register / interconnecting pipeline", stage: "Conveyance" },
  { code: "GT", name: "Grease trap", stage: "Preliminary" },
  { code: "SCR", name: "Screen chamber", stage: "Preliminary" },
  { code: "BT", name: "Balancing tank / wet well", stage: "Preliminary" },
  { code: "SET", name: "Settler", stage: "Primary" },
  { code: "ABR", name: "Anaerobic baffled reactor", stage: "Secondary" },
  { code: "AF", name: "Anaerobic filter", stage: "Secondary" },
  { code: "ISAF", name: "Integrated settler + anaerobic filter", stage: "Primary + secondary" },
  { code: "PGF", name: "Horizontal planted gravel filter", stage: "Tertiary" },
  { code: "PP", name: "Polishing pond", stage: "Tertiary" },
  { code: "CT", name: "Collection tank", stage: "Collection" },
  { code: "TWS", name: "Treated water storage tank", stage: "Collection / reuse" },
  { code: "PSF", name: "Pressure sand filter", stage: "Advanced" },
  { code: "ACF", name: "Activated carbon filter", stage: "Advanced" },
  { code: "UV", name: "UV reactor and control panel", stage: "Disinfection" },
  { code: "VNT", name: "Vent pipe", stage: "Ancillary" },
  { code: "SITE", name: "Site and premises", stage: "General" },
];
