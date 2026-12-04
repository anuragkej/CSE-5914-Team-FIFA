import { afterEach, describe, expect, it, vi } from "vitest";
import { liveProperty, propertyRecord } from "./rentcast";
import { analyze } from "@/domain/analyze";
import { RuleBasedExtractor } from "@/adapters/mock/ruleBasedExtractor";
import { isAnalysis, persistedAnalysis } from "@/domain/savedAnalyses";
import { reportText } from "@/app/product/exportReport";
const found = {
  id: "parcel-1",
  formattedAddress: "1739 N High St, Columbus, OH 43210",
  assessorID: "test-parcel",
};
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});
describe("property records with incomplete owner data", () => {
  it.each([undefined, {}, { names: [] }, { names: ["", "  ", null, 42] }])(
    "preserves a found property when the owner is %j",
    (owner) => {
      expect(propertyRecord({ ...found, owner })).toMatchObject({
        parcelId: "test-parcel",
        siteAddress: found.formattedAddress,
        ownerName: null,
      });
    },
  );
  it("retains nonempty owner names and rejects malformed property responses", () => {
    expect(
      propertyRecord({
        ...found,
        owner: { names: [" Example Owner LLC ", "Other Owner"] },
      })?.ownerName,
    ).toBe("Example Owner LLC / Other Owner");
    expect(propertyRecord(null)).toBeNull();
    expect(propertyRecord({})).toBeNull();
  });
  it("distinguishes an empty provider result from a property lacking names", async () => {
    vi.stubEnv("RENTCAST_API_KEY", "test-only-not-a-real-key");
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify([{ ...found, owner: { names: [] } }])),
      )
      .mockResolvedValueOnce(new Response("[]"));
    vi.stubGlobal("fetch", fetch);
    expect(await liveProperty(found.formattedAddress)).toMatchObject({
      siteAddress: found.formattedAddress,
      ownerName: null,
    });
    expect(await liveProperty("Missing address")).toBeNull();
  });
  it("does not turn provider failure into a successful lookup", async () => {
    vi.stubEnv("RENTCAST_API_KEY", "test-only-not-a-real-key");
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response("{}", { status: 503 })),
    );
    await expect(liveProperty(found.formattedAddress)).rejects.toThrow(
      "provider could not be reached",
    );
  });
  it("keeps the distinction through analysis, saved reports, questions and exports", async () => {
    const record = propertyRecord({ ...found, owner: { names: [] } });
    const result = await analyze(
      {
        text: "Landlord: Example Manager LLC. Premises: 1739 N High St, Columbus, OH 43210. Rent is $1200 per month for a 12 month lease.",
      },
      {
        extractor: new RuleBasedExtractor(),
        market: {
          fairMarketRent: async () => null,
          comparables: async () => [],
        },
        propertyRecords: { findByAddress: async () => record },
      },
    );
    expect(result.ownership.status).toBe("owner_unavailable");
    expect(result.ownership.record?.siteAddress).toBe(found.formattedAddress);
    expect(result.flags.map((f) => f.code)).toContain(
      "OWNER_INFORMATION_UNAVAILABLE",
    );
    expect(result.flags.map((f) => f.code)).not.toContain("NO_PARCEL_RECORD");
    expect(result.flags.map((f) => f.code)).not.toContain("OWNERSHIP_MISMATCH");
    expect(result.questions.join(" ")).toContain("property owner's name");
    const saved = persistedAnalysis(result);
    expect(isAnalysis(JSON.parse(JSON.stringify(saved)))).toBe(true);
    expect(saved.ownership.record?.ownerName).toBeNull();
    expect(reportText(saved)).toContain("A property record was found");
    expect(reportText(saved)).not.toContain("address may be wrong");
  });
});
