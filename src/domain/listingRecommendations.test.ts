import { describe, expect, it } from "vitest";
import { recommendListings, type Listing } from "./listingRecommendations";
import { DEFAULT_PREFERENCES } from "./preferences";
import { rentalListing, campusDistance } from "@/adapters/live/rentcast";
const listing: Listing = {
  id: "one",
  address: "123 Example St",
  rent: 120000,
  bedrooms: 2,
  bathrooms: 1,
  distanceMiles: 1,
  description: "",
  source: "Test",
  sourceUrl: null,
};
describe("actual listing recommendations", () => {
  it("filters budget, bedrooms, distance and reported fraud; ranks by rent then distance", () => {
    const rows = [
      listing,
      { ...listing, id: "far", distanceMiles: 4 },
      { ...listing, id: "wrongbeds", bedrooms: 3 },
      { ...listing, id: "expensive", rent: 190000 },
      { ...listing, id: "unsafe", fraudStatus: "high risk" },
      { ...listing, id: "unknown", distanceMiles: null },
      { ...listing, id: "cheap", rent: 110000 },
    ];
    expect(
      recommendListings(rows, { ...DEFAULT_PREFERENCES, bedrooms: 2 }).map(
        (l) => l.id,
      ),
    ).toEqual(["cheap", "one"]);
  });
  it("does not treat unknown amenities as confirmed matches", () => {
    expect(
      recommendListings([listing, { ...listing, id: "pets", pets: true }], {
        ...DEFAULT_PREFERENCES,
        pets: true,
      }).map((l) => l.id),
    ).toEqual(["pets"]);
  });
  it("decodes provider dollars into cents and rejects malformed/inactive rentals", () => {
    expect(
      rentalListing({
        id: "x",
        formattedAddress: "123 Example",
        price: 1250.5,
        status: "Active",
        latitude: 40.0067,
        longitude: -83.0305,
      })?.rent,
    ).toBe(125050);
    expect(campusDistance(40.0067, -83.0305)).toBe(0);
    for (const row of [
      null,
      {},
      { id: "x", formattedAddress: "x", price: NaN },
      { id: "x", formattedAddress: "x", price: 1200, status: "Inactive" },
    ])
      expect(rentalListing(row)).toBeNull();
  });
});
