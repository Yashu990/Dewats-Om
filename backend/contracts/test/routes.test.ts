import { z } from "zod";
import { describe, expect, it } from "vitest";
import { CAPABILITIES, routes, type RouteDef } from "../src/index.js";

const all = Object.entries(routes) as [string, RouteDef][];

describe("route table", () => {
  it("has no two routes with the same method and path shape", () => {
    const seen = new Map<string, string>();
    for (const [name, r] of all) {
      const shape = `${r.method} ${r.path.replace(/:[a-zA-Z]+/g, ":")}`;
      expect(seen.get(shape), `${name} clashes with ${seen.get(shape)}`).toBeUndefined();
      seen.set(shape, name);
    }
  });

  it("declares a params schema for every :param in a path", () => {
    for (const [name, r] of all) {
      const names = [...r.path.matchAll(/:([a-zA-Z]+)/g)].map((m) => m[1]!);
      if (!names.length) continue;
      expect(r.params, name).toBeDefined();
      const keys = Object.keys((r.params as z.ZodObject).shape);
      expect(keys.sort(), name).toEqual(names.sort());
    }
  });

  it("only uses known capabilities", () => {
    for (const [name, r] of all) if (r.capability) expect(CAPABILITIES, name).toContain(r.capability);
  });

  it("includes the supervisor and admin endpoints", () => {
    for (const name of ["inbox", "replyInbox", "resolveInbox", "systemOverview", "reviewQueue", "occurrenceDetail", "reassignOccurrence",
      "getGlobalConfig", "setGlobalConfig", "listWhatsAppTemplates", "upsertWhatsAppTemplate", "listLibrary", "setReferenceMeta",
      "upsertTask", "listProposals", "rejectProposal"]) {
      expect(routes, name).toHaveProperty(name);
    }
  });
});
