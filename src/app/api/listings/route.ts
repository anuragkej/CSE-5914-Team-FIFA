import { loadListings } from "@/adapters/supabaseThreads";
import {
  rentalListings,
  rentalDataFailureMessage,
  type RentalListing,
} from "@/adapters/live/rentcast";
export async function GET() {
  const listings: RentalListing[] = [];
  let message = "";
  try {
    const stored = await loadListings(500);
    if (stored.kind === "ok")
      listings.push(
        ...stored.value
          .filter((l) => l.rent !== null && l.rent > 0)
          .map((l) => ({
            id: l.listingId,
            address: [l.address, l.city, l.stateCode]
              .filter(Boolean)
              .join(", "),
            rent: Math.round(l.rent! * 100),
            bedrooms: l.bedrooms,
            bathrooms: l.bathrooms,
            distanceMiles: l.distanceMiles,
            description: l.description ?? "",
            sourceUrl: safeUrl(l.sourceUrl),
            source: "Property listing database",
            communityId: l.listingId,
            fraudStatus: l.fraudStatus,
          })),
      );
    else message = "Stored listings are currently unavailable.";
  } catch {
    message = "Stored listings could not be loaded.";
  }
  if (process.env.RENTCAST_API_KEY) {
    try {
      listings.push(...(await rentalListings()));
    } catch (error) {
      message +=
        " Live rental listings could not be refreshed. " +
        rentalDataFailureMessage(error);
    }
  }
  const seen = new Set<string>();
  const unique = listings.filter((l) => {
    const key = l.address.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  return Response.json({ listings: unique, message: message.trim() });
}
function safeUrl(value: string | null) {
  try {
    const u = new URL(value ?? "");
    return ["https:", "http:"].includes(u.protocol) ? u.href : null;
  } catch {
    return null;
  }
}
