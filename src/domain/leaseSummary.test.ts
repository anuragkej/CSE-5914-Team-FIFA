import { describe, expect, it } from "vitest";
import { RuleBasedExtractor } from "@/adapters/mock/ruleBasedExtractor";
import { computeCost } from "./cost";
import { leaseSummary } from "./leaseSummary";

// Synthetic document with the same layout problems as a real multi-column lease.
// No original PDF, tenant names, signatures or other private document data is stored.
import { installmentLease } from "../../tests/fixtures/installmentLease";

describe("installment lease summary", () => {
  it("prefers the leased unit and base rent to an office footer, installment total or permit fee", async () => {
    const terms = await new RuleBasedExtractor().extract({
      text: installmentLease,
    });
    expect(terms.address).toBe("55 W. 11th Apt. ABCD");
    expect(terms.landlordName).toBe("Example Realty, Inc.");
    expect(terms.monthlyRent).toBe(320000);
    expect(terms.securityDeposit).toBe(320000);
    expect(terms.leaseTermMonths).toBe(12);
    expect(terms.bedrooms).toBeNull();
    expect(terms.fees.map((f) => [f.amount, f.cadence])).toEqual([
      [21000, "monthly"],
      [28000, "monthly"],
      [66500, "one_time"],
    ]);
    expect(computeCost(terms)).toMatchObject({
      trueMonthlyCost: 374542,
      moveInCash: 755500,
    });
    expect(leaseSummary(installmentLease).notes.join(" ")).toContain(
      "Electricity is paid separately",
    );
  });
  it("does not silently reconcile an inconsistent payment table", () => {
    const summary = leaseSummary(
      installmentLease.replace(
        "Gas Periodic Amount $210.00",
        "Gas Periodic Amount $999.00",
      ),
    );
    expect(summary.fees).toBeNull();
    expect(summary.notes.join(" ")).toContain("does not reconcile");
  });
  it("does not use an office footer as the rental address", async () => {
    const terms = await new RuleBasedExtractor().extract({
      text: "Example Realty, Inc.\n9876 Main Street, Columbus, OH 43201\nOFFICE: 555-0100",
    });
    expect(terms.address).toBeNull();
  });
  it("does not borrow money from the next fee after a rent label", async () => {
    const terms = await new RuleBasedExtractor().extract({
      text: "Monthly rent is stated in the attached schedule.\nParking permit $300 annual fee.",
    });
    expect(terms.monthlyRent).toBeNull();
  });
});
