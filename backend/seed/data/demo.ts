/**
 * Development data only. Locations are a hand-made SAMPLE until the real LGD extract arrives
 * (only Karnataka's state code 29 is real). Never load this into production.
 */
export const SAMPLE_LGD = [
  { key: "KA", level: "state", lgdCode: "29", name: "Karnataka", parent: null },
  { key: "D1", level: "district", lgdCode: "SAMPLE-D1", name: "Sample District One", parent: "KA" },
  { key: "D2", level: "district", lgdCode: "SAMPLE-D2", name: "Sample District Two", parent: "KA" },
  { key: "B1", level: "block", lgdCode: "SAMPLE-B1", name: "Sample Block One", parent: "D1" },
  { key: "B2", level: "block", lgdCode: "SAMPLE-B2", name: "Sample ULB Two", parent: "D2" },
  { key: "V1", level: "village", lgdCode: "SAMPLE-V1", name: "Sample GP One", parent: "B1" },
  { key: "V2", level: "village", lgdCode: "SAMPLE-V2", name: "Sample Ward Two", parent: "B2" },
] as const;

export const DEMO_USERS = [
  { role: "cdd_admin", name: "Demo CDD Admin", phone: "+919000000001", at: "KA" },
  { role: "cdd_engineer", name: "Demo CDD Engineer", phone: "+919000000002", at: "KA" },
  { role: "operator", name: "Demo Operator", phone: "+919000000003", at: "V1" },
  { role: "supervisor", name: "Demo Supervisor", phone: "+919000000004", at: "B1" },
  { role: "block_ulb", name: "Demo Block Official", phone: "+919000000005", at: "B1" },
  { role: "district_admin", name: "Demo District Admin", phone: "+919000000006", at: "D1" },
  { role: "state_admin", name: "Demo State Admin", phone: "+919000000007", at: "KA" },
] as const;

/** Module trains, inlet to outlet. Each entry: [module code, chambers]. */
export const DEMO_SYSTEMS = [
  {
    siteCode: "KA-DEMO-0001", name: "Demo DEWATS (full train)", type: "dewats", systemSource: "institution", path: "existing",
    designCapacityKld: 50, loadCaptureMethod: "flow_meter", at: "V1",
    train: [["INL", null], ["REG", null], ["SCR", null], ["BT", null], ["SET", 2], ["ABR", 6], ["AF", 3], ["PGF", null],
      ["CT", null], ["PSF", null], ["ACF", null], ["UV", null], ["TWS", null], ["VNT", null], ["SITE", null]],
  },
  {
    siteCode: "KA-DEMO-0002", name: "Demo greywater system", type: "greywater", systemSource: "housing", path: "commissioned",
    designCapacityKld: 10, loadCaptureMethod: "operator_estimate", at: "V1",
    train: [["GT", null], ["SCR", null], ["ABR", 4], ["AF", 2], ["PGF", null], ["CT", null], ["SITE", null]],
  },
] as const;
