import { analyze } from "./analyze";
import { createPorts } from "@/adapters";
import { isAnalysis, persistedAnalysis } from "./savedAnalyses";
import { reportText } from "@/app/product/exportReport";
import { reportAnswer } from "./reportAnswer";
import { describe, expect, it } from "vitest";
import { RuleBasedExtractor } from "@/adapters/mock/ruleBasedExtractor";
import { installmentLease } from "../../tests/fixtures/installmentLease";
import { computeCost } from "./cost";
import {
  sharedCosts,
  splitCents,
  validateSharing,
  type CostSharing,
} from "./costSharing";
import { preferencesSchema } from "./preferences";
import { recommendListings, type Listing } from "./listingRecommendations";
const text = installmentLease
  .replaceAll("3,200", "3,000")
  .replaceAll("3,690", "3,490");
const equal: CostSharing = {
  people: 7,
  personIndex: 0,
  method: "equal",
  rentShares: [],
};
describe("household and personal costs", () => {
  it("allocates every penny once, including more people than pennies", () => {
    for (const cents of [0, 1, 7, 101, 300000, 349000, 715500]) {
      const amounts = splitCents(cents, 7);
      expect(amounts.reduce((a, b) => a + b, 0)).toBe(cents);
      expect(Math.max(...amounts) - Math.min(...amounts)).toBeLessThanOrEqual(
        1,
      );
    }
  });
  it("preserves unit amounts, shows seven personal shares, and reconciles each row", async () => {
    const terms = await new RuleBasedExtractor().extract({ text });
    const source = { terms, cost: computeCost(terms) };
    const views = Array.from({ length: 7 }, (_, personIndex) =>
      sharedCosts(source, { ...equal, personIndex })!,
    );
    expect(
      views[0].rows.find((r) => r.label === "Regular installment")?.personal,
    ).toBe(49857);
    expect(
      views[0].rows.find((r) => r.label === "Move-in total")?.personal,
    ).toBe(102214);
    views[0].rows.forEach((row, i) =>
      expect(views.reduce((sum, v) => sum + (v.rows[i].personal ?? 0), 0)).toBe(
        row.household,
      ),
    );
    expect(terms.monthlyRent).toBe(300000);
    expect(source.cost?.moveInCash).toBe(715500);
  });
  it("applies custom base rent while dividing the other charges equally", async () => {
    const terms = await new RuleBasedExtractor().extract({ text });
    const s = {
      people: 2,
      method: "custom" as const,
      personIndex: 1,
      rentShares: [100000, 200000],
    };
    const rows = sharedCosts({ terms, cost: computeCost(terms) }, s)!.rows;
    expect(rows.find((r) => r.label === "Regular installment")?.personal).toBe(
      224500,
    );
    expect(rows.find((r) => r.label === "Move-in total")?.personal).toBe(
      407750,
    );
    expect(() =>
      validateSharing({ ...s, rentShares: [100000, 100000] }, 300000),
    ).toThrow("add up");
    for (const invalid of [
      { ...s, people: 0 },
      { ...s, personIndex: 3 },
      { ...s, rentShares: [100000.5, 199999.5] },
    ])
      expect(() => validateSharing(invalid, 300000)).toThrow();
  });
  it("retains sharing through analysis, persistence, exports and report answers", async () => {
    const analysis = await analyze({ text, sharing: equal }, createPorts());
    const restored = persistedAnalysis(JSON.parse(JSON.stringify(analysis)));
    expect(isAnalysis(restored)).toBe(true);
    expect(restored.sharing).toEqual(equal);
    expect(reportText(restored)).toContain(
      "Regular installment: household $3,490; your share $498.57",
    );
    const answer = reportAnswer("What is my share?", restored);
    expect(answer?.kind === "answer" && answer.answer).toContain("$498.57");
    expect(
      isAnalysis({ ...restored, sharing: { ...equal, personIndex: 9 } }),
    ).toBe(false);
  });
  it("reads older preferences as a household budget and uses a personal budget for actual listings", () => {
    const old = preferencesSchema.parse({
      budget: 600,
      bedrooms: null,
      distanceMiles: 3,
      pets: false,
      parking: false,
      furnished: false,
    });
    expect(old.budgetBasis).toBe("household");
    expect(old.householdSize).toBe(1);
    const listing: Listing = {
      id: "one",
      address: "Test",
      rent: 349000,
      bedrooms: 4,
      bathrooms: 2,
      distanceMiles: 1,
      description: "",
      source: "Test",
      sourceUrl: null,
    };
    expect(recommendListings([listing], old)).toHaveLength(0);
    expect(
      recommendListings([listing], {
        ...old,
        budgetBasis: "person",
        householdSize: 7,
      }),
    ).toHaveLength(1);
    expect(
      recommendListings([listing], {
        ...old,
        budgetBasis: "person",
        householdSize: 2,
      }),
    ).toHaveLength(0);
  });
});
