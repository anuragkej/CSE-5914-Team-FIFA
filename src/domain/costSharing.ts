import { computeCost } from "./cost";
import { z } from "zod";
import type { Analysis } from "./types";

export const sharingSchema = z
  .object({
    people: z.number().int().min(1).max(20),
    method: z.enum(["equal", "custom"]),
    personIndex: z.number().int().min(0).max(19),
    rentShares: z
      .array(z.number().int().min(0).max(100_000_000))
      .max(20)
      .default([]),
  })
  .superRefine((s, ctx) => {
    if (s.personIndex >= s.people)
      ctx.addIssue({
        code: "custom",
        message: "Select a person in this household.",
      });
    if (s.method === "custom" && s.rentShares.length !== s.people)
      ctx.addIssue({
        code: "custom",
        message: "Enter a rent amount for each person.",
      });
  });
export type CostSharing = z.infer<typeof sharingSchema>;
export const DEFAULT_SHARING: CostSharing = {
  people: 1,
  method: "equal",
  personIndex: 0,
  rentShares: [],
};
export function validateSharing(
  value: unknown,
  rent: number | null,
): CostSharing {
  const s = sharingSchema.parse(value);
  if (
    s.method === "custom" &&
    (rent === null || s.rentShares.reduce((a, b) => a + b, 0) !== rent)
  )
    throw new Error(
      "Custom rent amounts must add up to the household base rent.",
    );
  return { ...s, rentShares: s.method === "equal" ? [] : s.rentShares };
}
/** Remainder pennies go to the last people, so every household total reconciles. */
export function splitCents(amount: number, people: number): number[] {
  if (
    !Number.isSafeInteger(amount) ||
    amount < 0 ||
    !Number.isInteger(people) ||
    people < 1 ||
    people > 20
  )
    throw new Error("Invalid amount or household size.");
  const base = Math.floor(amount / people),
    remainder = amount % people;
  return Array.from(
    { length: people },
    (_, i) => base + (i >= people - remainder ? 1 : 0),
  );
}
export type CostSource = Pick<Analysis, "terms" | "cost">;
export function sharedCosts(source: CostSource, value: CostSharing) {
  const s = validateSharing(value, source.terms.monthlyRent),
    cost = computeCost(source.terms);
  if (!cost) return null;
  const monthlyFees = source.terms.fees
    .filter(
      (f) =>
        f.cadence === "monthly" && !(f.category === "deposit" && f.refundable),
    )
    .reduce((sum, f) => sum + f.amount, 0);
  const deposit = source.terms.securityDeposit;
  const upfront = cost.moveInCash - cost.rent - monthlyFees - (deposit ?? 0);
  const part = (amount: number) => splitCents(amount, s.people)[s.personIndex];
  const ownRent =
    s.method === "equal" ? part(cost.rent) : s.rentShares[s.personIndex];
  const rows = [
    { label: "Base rent", household: cost.rent, personal: ownRent },
    {
      label: "Monthly charges",
      household: monthlyFees,
      personal: part(monthlyFees),
    },
    {
      label: "Regular installment",
      household: cost.rent + monthlyFees,
      personal: ownRent + part(monthlyFees),
    },
    {
      label: "Refundable security deposit",
      household: deposit,
      personal: deposit === null ? null : part(deposit),
    },
    {
      label: "Other move-in charges",
      household: upfront,
      personal: part(upfront),
    },
    {
      label: "Move-in total",
      household: cost.moveInCash,
      personal:
        ownRent + part(monthlyFees) + part(deposit ?? 0) + part(upfront),
    },
    {
      label: "Estimated monthly cost including spread-out fees",
      household: cost.trueMonthlyCost,
      personal: ownRent + part(cost.trueMonthlyCost - cost.rent),
    },
  ];
  return { settings: s, rows };
}
