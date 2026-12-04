import { test, expect } from "@playwright/test";
import { analyze } from "../../src/domain/analyze";
import { RuleBasedExtractor } from "../../src/adapters/mock/ruleBasedExtractor";
import { propertyRecord } from "../../src/adapters/live/rentcast";

test("a found property without an owner stays found through ownership UI and saved reports", async ({
  page,
}) => {
  const record = propertyRecord({
    id: "test-parcel",
    formattedAddress: "1739 N High St, Columbus, OH 43210",
    owner: { names: [] },
  });
  const analysis = await analyze(
    {
      text: "Landlord: Example Manager LLC. Premises: 1739 N High St, Columbus, OH 43210. Monthly rent is $1200 for a 12 month lease.",
    },
    {
      extractor: new RuleBasedExtractor(),
      market: { fairMarketRent: async () => null, comparables: async () => [] },
      propertyRecords: { findByAddress: async () => record },
    },
  );
  // Seed a synthetic provider result; no external credential or real owner is used.
  await page.addInitScript(
    (value) =>
      sessionStorage.setItem("leaselens-analysis", JSON.stringify(value)),
    analysis,
  );
  await page.goto("/analysis/ownership");
  await expect(
    page.getByText("Not supplied by the data source", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText("1739 N High St, Columbus, OH 43210", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText("Owner information unavailable", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText(/The address may be wrong or outside the county/),
  ).toHaveCount(0);
  await page
    .getByRole("link", { name: "Overview", exact: true })
    .last()
    .click();
  await expect(
    page.getByText("Owner information unavailable", { exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Save on this device", exact: true })
    .click();
  await page.goto("/saved");
  await page.getByRole("button", { name: "Open report", exact: true }).click();
  await page.getByRole("link", { name: "Ownership", exact: true }).click();
  await expect(
    page.getByText("Not supplied by the data source", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText("1739 N High St, Columbus, OH 43210", { exact: true }),
  ).toBeVisible();
});
