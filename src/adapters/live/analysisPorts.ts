import { RuleBasedExtractor } from "@/adapters/mock/ruleBasedExtractor";
import { sampleDocuments } from "@/adapters/mock/sampleDocuments";
import { createPorts } from "@/adapters";
import type { AnalysisInput, FairMarketRent } from "@/domain/types";
import type { AnalysisPorts } from "@/domain/ports";
import { liveComparables, liveProperty } from "./rentcast";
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
        } catch {
          warnings.push("Nearby rental data could not be loaded.");
          return [];
        }
      },
    },
    propertyRecords: {
      async findByAddress(address) {
        if (!keyPresent) return null;
        try {
          return await liveProperty(address);
        } catch {
          warnings.push(
            "Owner records could not be loaded. Verify the owner independently.",
          );
          return null;
        }
      },
    },
  };
}
