import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { OwnershipBody } from "./AnalysisViews";
import { analyze } from "@/domain/analyze";
import { RuleBasedExtractor } from "@/adapters/mock/ruleBasedExtractor";
import type { PropertyRecord } from "@/domain/types";

async function render(record: PropertyRecord | null) {
  const analysis = await analyze(
    {
      address: "123 Test St, Columbus, OH 43201",
      text: "Landlord: NorthSteppe Realty, Inc. Premises: 123 Test St, Columbus, OH 43201. Rent is $1200 per month.",
    },
    {
      extractor: new RuleBasedExtractor(),
      market: { fairMarketRent: async () => null, comparables: async () => [] },
      propertyRecords: { findByAddress: async () => record },
    },
  );
  analysis.ownership.claimedLandlord = "NorthSteppe Realty, Inc.";
  return renderToStaticMarkup(
    createElement(OwnershipBody, { analysis }),
  ).replace(/<[^>]*>/g, "");
}
const found: PropertyRecord = {
  parcelId: "test",
  siteAddress: "123 Test St, Columbus, OH 43201",
  ownerName: null,
  ownerMailingAddress: "",
  lastTransferDate: "",
  source: "Test provider",
};
describe("ownership source display", () => {
  it("does not print an empty source or double punctuation without a record", async () => {
    const text = await render(null);
    expect(text).toContain("Claimed landlord: NorthSteppe Realty, Inc.");
    expect(text).not.toContain("Inc..");
    expect(text).not.toContain("Ownership source");
  });
  it("shows a real source for a found property even when its owner is missing", async () => {
    const text = await render(found);
    expect(text).toContain("Ownership source: Test provider");
    expect(text).toContain("Not supplied by the data source");
    expect(text).not.toContain("Inc..");
  });
  it("hides a whitespace-only source value", async () => {
    expect(await render({ ...found, source: "   " })).not.toContain(
      "Ownership source",
    );
  });
});
