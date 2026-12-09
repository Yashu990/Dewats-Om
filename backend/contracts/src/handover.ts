import { z } from "zod";
import { ModuleCode, RecordSource } from "./enums.js";

/**
 * Hand-over contract (design doc "Integration readiness").
 * Fixed and versioned now so the Construction Monitoring app can later send the same record.
 * Do not change v1 fields; add a v2 schema instead.
 */
export const HandOverRecordV1 = z.object({
  schemaVersion: z.literal(1),
  siteCode: z.string().min(1),
  handOverDate: z.iso.date(),
  asBuiltModules: z.array(z.object({
    moduleCode: ModuleCode,
    label: z.string().min(1),
    sequence: z.number().int().positive(),
  })).min(1),
  commissioningCertificateMediaId: z.uuid().nullable(),
  handedOverBy: z.string().min(1),
  receivedBy: z.string().min(1),
  source: RecordSource,
  externalReference: z.object({ sourceApp: z.string(), recordId: z.string() }).optional(),
});
export type HandOverRecordV1 = z.infer<typeof HandOverRecordV1>;

/** JSON Schema for sharing with the Construction Monitoring team. */
export const handOverJsonSchema = () => z.toJSONSchema(HandOverRecordV1);
