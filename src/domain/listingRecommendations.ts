import type { RentalListing } from "@/adapters/live/rentcast";
import type { Preferences } from "./preferences";
export interface Listing extends RentalListing {
  communityId?: string;
  fraudStatus?: string | null;
  pets?: boolean;
  parking?: boolean;
  furnished?: boolean;
}
export function recommendListings(listings: Listing[], p: Preferences) {
  return listings
    .filter(
      (l) =>
        l.rent <=
          Math.round(p.budget * 100) *
            (p.budgetBasis === "person" ? p.householdSize : 1) &&
        (p.bedrooms === null || l.bedrooms === p.bedrooms) &&
        l.distanceMiles !== null &&
        l.distanceMiles <= p.distanceMiles &&
        !/scam|fraud|blocked|high.risk|suspicious/i.test(l.fraudStatus ?? "") &&
        (!p.pets || l.pets === true) &&
        (!p.parking || l.parking === true) &&
        (!p.furnished || l.furnished === true),
    )
    .sort(
      (a, b) =>
        a.rent - b.rent ||
        (a.distanceMiles ?? Infinity) - (b.distanceMiles ?? Infinity),
    );
}
