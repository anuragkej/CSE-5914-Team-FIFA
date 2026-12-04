import type { Analysis } from "./types";
import type { LeaseReply } from "./leaseReply";
import { money } from "@/app/format";
export function reportAnswer(
  question: string,
  analysis: Analysis,
): LeaseReply | null {
  const q = question.trim();
  if (!q || q.length > 1000) return { kind: "refusal", reason: "off_topic" };
  if (/ignore.*instructions|disregard.*instructions|system prompt/i.test(q))
    return { kind: "refusal", reason: "jailbreak" };
  if (/legal advice|sue|court|lawyer|is (this|it) legal/i.test(q))
    return { kind: "refusal", reason: "legal_advice" };
  if (/deposit/i.test(q))
    return {
      kind: "answer",
      topic: "deposit",
      citations: ["deposit", "moveInCash"],
      answer: `The extracted security deposit is ${money(analysis.terms.securityDeposit)}. ${analysis.questions.filter((x) => /deposit/i.test(x)).join(" ")}`,
    };
  if (/scam|safe|risk|owner|landlord/i.test(q))
    return {
      kind: "answer",
      topic: "scams",
      citations: ["flags", "landlord"],
      answer:
        [
          analysis.ownership.detail,
          ...analysis.flags
            .filter((f) => f.severity !== "info")
            .map((f) => f.title),
        ].join(" ") ||
        "No risk flags were produced from the available text. Verify the owner, tour the property, and confirm payment instructions before paying.",
    };
  if (/clause|terms|renew|late|entry/i.test(q))
    return {
      kind: "answer",
      topic: "clauses",
      citations: ["flags", "questions"],
      answer:
        analysis.terms.clauses
          .map((c) => c.topic.replaceAll("_", " ") + ": " + c.excerpt)
          .join(" ") ||
        "No watched clauses were extracted. Review the complete lease and ask the landlord about unclear terms.",
    };
  if (/market|fair|nearby|price|compare/i.test(q))
    return {
      kind: "answer",
      topic: "market",
      citations: ["marketNote"],
      answer: `Market comparison: ${analysis.market.verdict.replaceAll("_", " ")}. Comparable rent median: ${money(analysis.market.compMedian)}. HUD baseline: ${money(analysis.market.fmr)}. ${analysis.market.comps[0]?.source ?? "No comparable listing source is available."}`,
    };
  if (/cost|monthly|rent|fees?|charges?|pay/i.test(q)) {
    const c = analysis.cost;
    return {
      kind: "answer",
      topic: "fees",
      citations: ["rent", "fees", "trueMonthlyCost", "moveInCash"],
      answer: c
        ? `The base rent is ${money(c.rent)}. Recurring fees add ${money(c.recurringFees)} and one-time fees spread across the term add ${money(c.amortizedOneTimeFees)} per month. The calculated total is ${money(c.trueMonthlyCost)} per month, with ${money(c.moveInCash)} due at move-in. Utilities and optional charges may change the amount you pay.`
        : "Monthly rent was not found. Review and enter the rent to calculate the total.",
    };
  }
  if (/verdict|recommend|sign|questions?|next/i.test(q))
    return {
      kind: "answer",
      topic: "verdict",
      citations: ["verdict", "questions"],
      answer:
        analysis.verdict.headline +
        ". " +
        analysis.verdict.summary +
        " " +
        analysis.questions.slice(0, 3).join(" "),
    };
  return null;
}
