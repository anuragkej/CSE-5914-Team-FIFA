import { RuleBasedExtractor } from "@/adapters/mock/ruleBasedExtractor";
import { sampleDocuments } from "@/adapters/mock/sampleDocuments";
import { createPorts } from "@/adapters";
import type { AnalysisInput, FairMarketRent } from "@/domain/types";
import type { AnalysisPorts } from "@/domain/ports";
import {
  liveComparables,
  liveProperty,
  rentalDataFailureMessage,
} from "./rentcast";
import fmr from "@/adapters/mock/fixtures/fmr-columbus-fy2026.json";

export function analysisPorts(
  input: AnalysisInput,
  warnings: string[],
): AnalysisPorts {
  const sample = sampleDocuments.some(
    (s) => s.text.trim() === input.text.trim(),
  );
  if (sample) {
    warnings.push(
      "Sample document selected. Market and ownership records in this sample report are synthetic.",
    );
    return createPorts();
  }
  const keyPresent = Boolean(process.env.RENTCAST_API_KEY?.trim());
  let ownerLookupIssue: string | null = keyPresent
    ? null
    : "Ownership was not checked because live property data is not configured for this deployment.";
  if (!keyPresent)
    warnings.push(
      "Live market and owner lookups are unavailable. Confirm rent comparisons and ownership independently.",
    );
  return {
    extractor: new RuleBasedExtractor(),
    market: {
      async fairMarketRent() {
        return /columbus|432\d{2}/i.test(input.address || input.text)
          ? (fmr as FairMarketRent)
          : null;
      },
      async comparables(query) {
        if (!keyPresent) return [];
        try {
          return await liveComparables(
            query.bedrooms,
            query.address,
            query.limit,
          );
        } catch (error) {
          warnings.push(
            "Nearby rental data could not be loaded. " +
              rentalDataFailureMessage(error),
          );
          return [];
        }
      },
    },
    propertyRecords: {
      unavailableReason: () => ownerLookupIssue,
      async findByAddress(address) {
        if (!keyPresent) return null;
        ownerLookupIssue = null;
        try {
          return await liveProperty(address);
        } catch (error) {
          ownerLookupIssue =
            "Ownership was not checked. " + rentalDataFailureMessage(error);
          warnings.push(ownerLookupIssue);
          return null;
        }
      },
    },
  };
}
