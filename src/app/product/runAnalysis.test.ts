import { afterEach, describe, expect, it, vi } from "vitest";
import { runAnalysis, validatedInput } from "./runAnalysis";
const text =
  "Landlord: Test Homes LLC. Premises: 123 Test St, Columbus, OH 43201. This is a 2 bedroom apartment. Rent is $1200 per month for a 12 month lease. Security deposit is $1200. Tenant pays a utility fee of $40 per month.";
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});
describe("production analysis input and data coverage", () => {
  it("rejects forged numeric inputs and excessive text before any provider call", () => {
    for (const value of [
      null,
      { text: 42 },
      { text, bedrooms: 9 },
      { text, monthlyRent: -1 },
      { text, monthlyRent: "120000" },
      { text, leaseTermMonths: 0 },
      { text: "x".repeat(50001) },
    ]) {
      expect(() => validatedInput(value)).toThrow();
    }
  });
  it.each([
    [403, "billing/subscription-inactive", "API plan is inactive"],
    [401, "invalid_api_key", "rejected this deployment's credentials"],
    [403, "forbidden", "denied access"],
    [429, "rate_limit", "request limit was reached"],
    [503, "unavailable", "could not be reached"],
  ])(
    "reports provider failure %s/%s as not checked rather than a missing property",
    async (status, code, expected) => {
      vi.stubEnv("RENTCAST_API_KEY", "test-only-not-a-real-key");
      vi.stubGlobal(
        "fetch",
        vi.fn(
          async () =>
            new Response(
              JSON.stringify({ code, message: "secret-must-not-be-exposed" }),
              { status },
            ),
        ),
      );
      const result = await runAnalysis({ text });
      expect(result.ownership.status).toBe("not_checked");
      expect(result.ownership.detail).toContain(expected);
      expect(
        result.flags.some(
          (f) =>
            f.code === "NO_PARCEL_RECORD" || f.code === "OWNERSHIP_MISMATCH",
        ),
      ).toBe(false);
      expect(JSON.stringify(result)).not.toContain(
        "secret-must-not-be-exposed",
      );
    },
  );
  it("reports network timeouts without claiming the property was not found", async () => {
    vi.stubEnv("RENTCAST_API_KEY", "test-only-not-a-real-key");
    vi.stubGlobal(
      "fetch",
      vi.fn().mockRejectedValue(new Error("network timeout")),
    );
    const result = await runAnalysis({ text });
    expect(result.ownership.status).toBe("not_checked");
    expect(result.ownership.detail).toContain("could not be reached");
    expect(result.flags.some((f) => f.code === "NO_PARCEL_RECORD")).toBe(false);
  });
  it("uses reviewed costs and does not invent an owner search or fixture comparables", async () => {
    vi.stubEnv("RENTCAST_API_KEY", "");
    const result = await runAnalysis({
      text,
      monthlyRent: 130000,
      securityDeposit: 150000,
      leaseTermMonths: 10,
    });
    expect(result.cost?.trueMonthlyCost).toBe(134000);
    expect(result.cost?.moveInCash).toBe(284000);
    expect(result.terms.leaseTermMonths).toBe(10);
    expect(result.ownership.status).toBe("not_checked");
    expect(result.market.comps).toEqual([]);
    expect(result.flags.some((f) => f.code === "NO_PARCEL_RECORD")).toBe(false);
    expect(result.flags.some((f) => f.code.startsWith("DATA_COVERAGE"))).toBe(
      true,
    );
  });
});
