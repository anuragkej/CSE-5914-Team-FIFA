import type { Cents, Fee } from "./types";

const AMOUNT = String.raw`\$\s*([\d,]+(?:\.\d{1,2})?)`;
const cents = (raw: string): Cents =>
  Math.round(Number(raw.replaceAll(",", "")) * 100);

/** Read labeled summary fields before searching the lease's general prose. */
export function leaseSummary(source: string) {
  const text = source.replace(/\u00a0/g, " ").replace(/\u00ad/g, "");
  const labeledAddress = text.match(
    /(?:^|\n)\s*(?:property\s+address|address|premises)\s*:\s*([^\n]+)/i,
  )?.[1];
  const address =
    labeledAddress && /^\d{1,6}\s+\S/.test(labeledAddress.trim())
      ? labeledAddress
          .replace(/_/g, "")
          .replace(/\b(Apt|Unit)\.\s*/gi, "$1. ")
          .replace(/\s+/g, " ")
          .trim()
      : null;
  const company =
    text
      .match(
        /(?:^|\n)\s*([A-Z][A-Za-z0-9&.' -]{1,70}?,?\s+(?:Inc\s*\.?|LLC|L\.L\.C\.|Ltd\.?))\s*(?=\(|\n|$)/m,
      )?.[1]
      ?.trim() ?? null;
  const base = text.match(
    new RegExp(
      String.raw`\bBase\s+(?:Lease\s+)?(?:Rate|Rent)\s*(?:Installment\s+Amount\s*)?:?\s*\(?\s*${AMOUNT}`,
      "i",
    ),
  );
  const installments = text.match(
    /\b(\d{1,3})\s+(?:equal\s+)?(?:periodic\s+|monthly\s+)?installment\s+payments?\b/i,
  );
  const deposit = text.match(
    new RegExp(
      String.raw`(?:^|\n)\s*(?:Security\s+)?Deposit\s*:?\s*\(?\s*${AMOUNT}`,
      "i",
    ),
  );
  const total = text.match(
    new RegExp(
      String.raw`\bTotal\s+of\s+Each\s+Rental\s+Installment\s*:?\s*\(?\s*${AMOUNT}`,
      "i",
    ),
  );
  const notes: string[] = [];
  let fees: Fee[] | null = null;
  const allocation = text.match(
    /Allocation\s+of\s+Periodic\s+Installment\s+Payments([\s\S]*?)Total\s+of\s+Each\s+Rental\s+Installment/i,
  )?.[1];
  if (base && total && allocation) {
    const utilities: Fee[] = [];
    for (const row of allocation.matchAll(
      new RegExp(
        String.raw`(?:^|\n)\s*((?:Gas|Electric(?:ity)?|Water\s*(?:&|and)\s*Sewer|Water|Sewer|Trash|Internet)\s+(?:Periodic\s+)?Amount)\s*:?\s*${AMOUNT}`,
        "gi",
      ),
    )) {
      utilities.push({
        label: row[1].replace(/\s+/g, " ").trim(),
        amount: cents(row[2]),
        cadence: "monthly",
        category: "utility",
        refundable: false,
        excerpt: row[0].trim(),
      });
    }
    // A reconciled allocation prevents adding the same utilities twice or reading
    // a nearby deposit / annual permit as part of the recurring rent.
    if (
      cents(base[1]) + utilities.reduce((sum, fee) => sum + fee.amount, 0) ===
      cents(total[1])
    ) {
      fees = utilities;
      const moveIn = text.match(
        /Total\s+due\s+on\s+or\s+before\s+move\s+in\s+date([\s\S]*?)(?=\n\s*\d+\)|$)/i,
      )?.[1];
      const application = moveIn?.match(
        new RegExp(String.raw`\bApplication\s+Fee\s*:?\s*${AMOUNT}`, "i"),
      );
      if (application)
        fees.push({
          label: "Application fee",
          amount: cents(application[1]),
          cadence: "one_time",
          category: "admin",
          refundable: false,
          excerpt: application[0],
        });
      notes.push(
        "The payment table separates base rent from recurring utilities. Only its itemized charges and application fee are included; conditional charges elsewhere need separate review.",
      );
      if (/Electric\s+Periodic\s+Amount\s+tenant\s+pays/i.test(allocation))
        notes.push(
          "Electricity is paid separately; no dollar amount is given, so it is excluded from the calculated total.",
        );
      const parking = moveIn?.match(
        new RegExp(String.raw`Parking\s+Permit\s*${AMOUNT}`, "i"),
      );
      if (parking)
        notes.push(
          `The parking permit is $${(cents(parking[1]) / 100).toLocaleString("en-US")} annually. Confirm whether it applies; it is excluded from the estimate.`,
        );
    } else {
      notes.push(
        "The payment table does not reconcile with its stated installment total. Check the base rent and utility amounts before using the estimate.",
      );
    }
  }
  if (installments)
    notes.push(
      `The lease specifies ${installments[1]} installment payments. This count is used for cost averaging; verify the exact beginning and ending dates separately.`,
    );
  return {
    address,
    company,
    baseRent: base ? cents(base[1]) : null,
    deposit: deposit ? cents(deposit[1]) : null,
    installmentCount: installments ? Number(installments[1]) : null,
    fees,
    notes,
  };
}
