import { sharedCosts, DEFAULT_SHARING } from "@/domain/costSharing";
import type { Analysis } from "@/domain/types";
import { money } from "@/app/format";

export function reportText(analysis: Analysis): string {
  return [
    "LeaseLens report",
    analysis.terms.address ?? "Address not provided",
    "",
    analysis.verdict.headline,
    analysis.verdict.summary,
    "",
    "Base rent: " + money(analysis.terms.monthlyRent),
    "Estimated monthly cost: " + money(analysis.cost?.trueMonthlyCost ?? null),
    "Move-in cash: " + money(analysis.cost?.moveInCash ?? null),
    "",
    "Household and your share",
    ...sharingLines(analysis),
    "",
    "Fees",
    ...analysis.terms.fees.map(
      (f) => f.label + " — " + money(f.amount) + " (" + f.cadence + ")",
    ),
    "",
    "Warnings",
    ...analysis.flags.map((f) => f.title + " — " + f.detail),
    "",
    "Ownership",
    analysis.ownership.detail,
    analysis.ownership.record?.source ?? "",
    "",
    "Comparable listings",
    ...analysis.market.comps.map(
      (c) => c.address + " — " + money(c.rent) + " — " + c.source,
    ),
    "",
    "Questions to ask",
    ...analysis.questions.map((q, i) => i + 1 + ". " + q),
    "",
    "Figures reflect the uploaded text and available data. Unknown utilities and optional fees can change the total.",
  ].join("\n");
}
export function downloadReport(analysis: Analysis, format: "txt" | "json") {
  const body =
    format === "json"
      ? JSON.stringify(analysis, null, 2)
      : reportText(analysis);
  const url = URL.createObjectURL(
    new Blob([body], {
      type: format === "json" ? "application/json" : "text/plain;charset=utf-8",
    }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = "leaselens-report." + format;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function sharingLines(analysis: Analysis): string[] {
  const view = sharedCosts(analysis, analysis.sharing ?? DEFAULT_SHARING);
  if (!view) return ["A rent amount is needed to calculate shares."];
  return [
    `${view.settings.people} people; ${view.settings.method} base-rent split; your position: Person ${view.settings.personIndex + 1}.`,
    ...view.rows.map(
      (r) =>
        `${r.label}: household ${money(r.household)}; your share ${money(r.personal)}`,
    ),
    "Other costs are split equally. Extra pennies are assigned to the last people. Unknown utilities and optional charges are additional.",
  ];
}
