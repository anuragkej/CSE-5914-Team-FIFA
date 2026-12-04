import { sharingSchema } from "@/domain/costSharing";
import { leaseSummary } from "@/domain/leaseSummary";
import { readAnalyzeForm } from "@/app/analyzeInput";
import { deriveVerdict } from "@/domain/verdict";
import { questionsFor } from "@/domain/questions";
import { evaluateRules } from "@/domain/rules";
import { analyze } from "@/domain/analyze";
import { analysisPorts } from "@/adapters/live/analysisPorts";
import type { AnalysisInput } from "@/domain/types";

export function validatedInput(value: unknown): AnalysisInput {
  if (!value || typeof value !== "object")
    throw new Error("Invalid analysis input.");
  const data = value as Record<string, unknown>;
  const form = new FormData();
  for (const name of ["text", "address", "landlordName"]) {
    if (data[name] !== undefined && typeof data[name] !== "string")
      throw new Error("Invalid " + name + ".");
    if (typeof data[name] === "string") form.set(name, data[name]);
  }
  if (data.bedrooms !== undefined) form.set("bedrooms", String(data.bedrooms));
  const parsed = readAnalyzeForm(form);
  if ("error" in parsed) throw new Error(parsed.error);
  for (const key of [
    "monthlyRent",
    "securityDeposit",
    "leaseTermMonths",
  ] as const) {
    const v = data[key];
    if (v === undefined) continue;
    if (
      typeof v !== "number" ||
      !Number.isSafeInteger(v) ||
      v < 0 ||
      v > (key === "leaseTermMonths" ? 120 : 100_000_000) ||
      (key === "leaseTermMonths" && v === 0)
    )
      throw new Error("Invalid " + key + ".");
    parsed.input[key] = v;
  }
  if (
    (parsed.input.address?.length ?? 0) > 500 ||
    (parsed.input.landlordName?.length ?? 0) > 300
  )
    throw new Error("Address or landlord name is too long.");
  if (data.sharing !== undefined)
    parsed.input.sharing = sharingSchema.parse(data.sharing);
  return parsed.input;
}
export async function runAnalysis(value: unknown) {
  const input = validatedInput(value),
    warnings: string[] = [];
  const result = await analyze(input, analysisPorts(input, warnings));
  if (
    warnings.some((w) =>
      /owner lookups are unavailable|Owner records could not be loaded/.test(w),
    )
  ) {
    result.ownership = {
      status: "not_checked",
      claimedLandlord: result.terms.landlordName,
      record: null,
      detail:
        "Ownership was not checked because the records service is unavailable. Verify the owner independently before paying.",
    };
    result.flags = evaluateRules(result);
    result.verdict = deriveVerdict(result.flags, result.cost);
    result.questions = questionsFor(result);
  }
  warnings.push(...leaseSummary(input.text).notes);
  if (warnings.length) {
    result.flags.push(
      ...warnings.map((detail, i) => ({
        code: "DATA_COVERAGE_" + i,
        severity: "info" as const,
        title: "Data coverage",
        detail,
      })),
    );
  }
  return result;
}
