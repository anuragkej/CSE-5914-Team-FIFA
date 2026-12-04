import { sharedCosts } from "./costSharing";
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
  if (/\b(?:legal advice|sue|court|lawyer|is (?:this|it) legal)\b/i.test(q))
    return { kind: "refusal", reason: "legal_advice" };
  if (
    /^(?:what is|show|calculate) (?:my (?:share|personal cost|rent share)|the (?:cost split|per person cost))[?.!]*$/i.test(
      q,
    )
  ) {
    if (!analysis.sharing)
      return {
        kind: "answer",
        topic: "fees",
        citations: ["rent"],
        answer:
          "Set your household size and cost split in the report to calculate your personal share.",
      };
    const view = sharedCosts(analysis, analysis.sharing);
    if (!view)
      return {
        kind: "answer",
        topic: "fees",
        citations: ["rent"],
        answer: "Enter the household rent before calculating a personal share.",
      };
    const row = (label: string) => view.rows.find((r) => r.label === label)!;
    return {
      kind: "answer",
      topic: "fees",
      citations: ["rent", "fees", "deposit", "moveInCash"],
      answer: `For the current ${view.settings.people}-person split, your regular installment is ${money(row("Regular installment").personal)}, your security deposit share is ${money(row("Refundable security deposit").personal)}, and your estimated move-in amount is ${money(row("Move-in total").personal)}. Your estimated monthly cost including spread-out fees is ${money(view.rows.at(-1)!.personal)}. Household base rent remains ${money(analysis.terms.monthlyRent)}. Unknown utilities and optional charges are additional.`,
    };
  }
  if (
    /^(?:what is|how much is) (?:the |my )?(?:security )?deposit[?.!]*$/i.test(
      q,
    )
  )
    return {
      kind: "answer",
      topic: "deposit",
      citations: ["deposit", "moveInCash"],
      answer: `The household security deposit is ${money(analysis.terms.securityDeposit)}. ${analysis.questions.filter((x) => /deposit/i.test(x)).join(" ")}`,
    };
  if (
    /^(?:does anything here look like a scam|what are the risk flags|who is the owner|was ownership checked)[?.!]*$/i.test(
      q,
    )
  )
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
  if (
    /^(?:what (?:clauses|terms) were (?:found|flagged)|show (?:the )?clauses)[?.!]*$/i.test(
      q,
    )
  )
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
  if (
    /^(?:how does (?:the |this )?rent compare (?:to|with) the market|what is the market comparison)[?.!]*$/i.test(
      q,
    )
  )
    return {
      kind: "answer",
      topic: "market",
      citations: ["marketNote"],
      answer: `Market comparison: ${analysis.market.verdict.replaceAll("_", " ")}. Comparable rent median: ${money(analysis.market.compMedian)}. HUD baseline: ${money(analysis.market.fmr)}. ${analysis.market.comps[0]?.source ?? "No comparable listing source is available."}`,
    };
  if (
    /^(?:what is the (?:real |true )?monthly cost|what (?:fees|charges) are (?:included|there)|how much is (?:the )?(?:monthly |base )?rent)[?.!]*$/i.test(
      q,
    )
  ) {
    if (/^what (?:fees|charges)/i.test(q)) {
      const fees = analysis.terms.fees.map(
        (fee) =>
          `${fee.label}: ${money(fee.amount)} (${fee.cadence.replaceAll("_", " ")})`,
      );
      return {
        kind: "answer",
        topic: "fees",
        citations: ["fees"],
        answer:
          (fees.length
            ? fees.join("; ") + "."
            : "No fees were extracted from the document.") +
          " These are the extracted charges, not a guarantee that every conditional charge or utility cost was captured. Check the complete lease.",
      };
    }
    const c = analysis.cost;
    return {
      kind: "answer",
      topic: "fees",
      citations: ["rent", "fees", "trueMonthlyCost", "moveInCash"],
      answer: c
        ? `The base rent is ${money(c.rent)} for the entire household. Recurring fees add ${money(c.recurringFees)} and one-time fees spread across the term add ${money(c.amortizedOneTimeFees)} per month. The calculated total is ${money(c.trueMonthlyCost)} per month, with ${money(c.moveInCash)} due at move-in. Utilities and optional charges may change the amount you pay.`
        : "Monthly rent was not found. Review and enter the rent to calculate the total.",
    };
  }
  if (
    /^(?:what is the verdict|what should I ask (?:the |my )?landlord)[?.!]*$/i.test(
      q,
    )
  )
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
