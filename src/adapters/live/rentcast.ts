import type { PropertyRecord, Comparable } from "@/domain/types";

export interface RentalListing {
  id: string;
  address: string;
  rent: number;
  bedrooms: number | null;
  bathrooms: number | null;
  distanceMiles: number | null;
  description: string;
  sourceUrl: string | null;
  source: string;
}
const OSU = { latitude: 40.0067, longitude: -83.0305 };
export function campusDistance(latitude: number, longitude: number): number {
  const rad = Math.PI / 180;
  const dlat = (latitude - OSU.latitude) * rad,
    dlon = (longitude - OSU.longitude) * rad;
  const a =
    Math.sin(dlat / 2) ** 2 +
    Math.cos(OSU.latitude * rad) *
      Math.cos(latitude * rad) *
      Math.sin(dlon / 2) ** 2;
  return 3958.8 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}
function number(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}
function string(value: unknown): string {
  return typeof value === "string" ? value : "";
}
export type RentalDataFailure =
  | "subscription_inactive"
  | "invalid_key"
  | "access_denied"
  | "rate_limited"
  | "provider_unavailable";
export class RentCastError extends Error {
  constructor(public readonly kind: RentalDataFailure) {
    super(
      kind === "provider_unavailable"
        ? "The rental data provider could not be reached."
        : rentalDataFailureText(kind),
    );
    this.name = "RentCastError";
  }
}
function rentalDataFailureText(kind: RentalDataFailure): string {
  switch (kind) {
    case "subscription_inactive":
      return "The rental data provider's API plan is inactive. The project administrator must activate an API plan before live lookups can run.";
    case "invalid_key":
      return "The rental data provider rejected this deployment's credentials. The project administrator must check the API key.";
    case "access_denied":
      return "The rental data provider denied access to these records. The project administrator must check API permissions and plan access.";
    case "rate_limited":
      return "The rental data provider's request limit was reached. Retry after the limit resets.";
    case "provider_unavailable":
      return "The rental data provider could not be reached. Retry later.";
  }
}
export function rentalDataFailureMessage(error: unknown): string {
  return rentalDataFailureText(
    error instanceof RentCastError ? error.kind : "provider_unavailable",
  );
}

export async function rentcast(
  path: string,
  params: Record<string, string>,
): Promise<unknown[]> {
  const key = process.env.RENTCAST_API_KEY?.trim();
  if (!key) return [];
  const response = await fetch(
    "https://api.rentcast.io/v1/" + path + "?" + new URLSearchParams(params),
    {
      headers: { "X-Api-Key": key },
      signal: AbortSignal.timeout(10000),
      next: { revalidate: 3600 },
    },
  );
  if (!response.ok) {
    // Inspect provider error codes only to classify the failure. Never expose the
    // response body, request headers, or credentials to users or logs.
    let body = "";
    try {
      body = (await response.text()).slice(0, 4096);
    } catch {}
    const inactive =
      /subscription[\/_ -]*inactive|billing[\/_ -]*subscription|inactive[\s_-]*(?:api[\s_-]*)?(?:plan|subscription)/i.test(
        body,
      );
    throw new RentCastError(
      inactive
        ? "subscription_inactive"
        : response.status === 401
          ? "invalid_key"
          : response.status === 429
            ? "rate_limited"
            : response.status === 403
              ? "access_denied"
              : "provider_unavailable",
    );
  }
  const body: unknown = await response.json();
  if (!Array.isArray(body))
    throw new Error("Unexpected rental provider response.");
  return body;
}
export function rentalListing(value: unknown): RentalListing | null {
  if (!value || typeof value !== "object") return null;
  const r = value as Record<string, unknown>;
  const price = number(r.price),
    address = string(r.formattedAddress),
    id = string(r.id);
  if (
    !id ||
    !address ||
    price === null ||
    price <= 0 ||
    r.status === "Inactive"
  )
    return null;
  const lat = number(r.latitude),
    lon = number(r.longitude);
  return {
    id,
    address,
    rent: Math.round(price * 100),
    bedrooms: number(r.bedrooms),
    bathrooms: number(r.bathrooms),
    distanceMiles:
      lat !== null && lon !== null ? campusDistance(lat, lon) : null,
    description: string(r.description),
    sourceUrl: null,
    source: "RentCast active rental listings",
  };
}
export async function rentalListings(): Promise<RentalListing[]> {
  const rows = await rentcast("listings/rental/long-term", {
    latitude: String(OSU.latitude),
    longitude: String(OSU.longitude),
    radius: "5",
    status: "Active",
    limit: "100",
  });
  return rows.map(rentalListing).filter((r): r is RentalListing => r !== null);
}
export async function liveComparables(
  bedrooms: number,
  address?: string,
  limit = 6,
): Promise<Comparable[]> {
  const params: Record<string, string> = {
    bedrooms: String(bedrooms),
    status: "Active",
    limit: String(limit + 1),
    radius: "2",
  };
  if (address) params.address = address;
  else {
    params.latitude = String(OSU.latitude);
    params.longitude = String(OSU.longitude);
  }
  const rows = await rentcast("listings/rental/long-term", params);
  return rows
    .map(rentalListing)
    .filter(
      (r): r is RentalListing =>
        r !== null && r.address.toLowerCase() !== address?.toLowerCase(),
    )
    .slice(0, limit)
    .map((r) => ({
      id: r.id,
      address: r.address,
      neighborhood: "Columbus",
      bedrooms: r.bedrooms ?? bedrooms,
      bathrooms: r.bathrooms ?? 0,
      sqft: null,
      rent: r.rent,
      source: r.source,
    }));
}
export async function liveProperty(
  address: string,
): Promise<PropertyRecord | null> {
  const rows = await rentcast("properties", { address, limit: "1" });
  return propertyRecord(rows[0]);
}

/** A found property remains a record even when the provider omits owner names. */
export function propertyRecord(value: unknown): PropertyRecord | null {
  if (!value || typeof value !== "object") return null;
  const r = value as Record<string, unknown>;
  const owner = r.owner as
    | { names?: unknown; mailingAddress?: { formattedAddress?: unknown } }
    | undefined;
  const names = Array.isArray(owner?.names)
    ? owner.names
        .filter(
          (n): n is string => typeof n === "string" && n.trim().length > 0,
        )
        .map((n) => n.trim())
    : [];
  if (!string(r.formattedAddress).trim()) return null;
  return {
    parcelId: string(r.assessorID) || string(r.id),
    siteAddress: string(r.formattedAddress),
    ownerName: names.length ? names.join(" / ") : null,
    ownerMailingAddress: string(owner?.mailingAddress?.formattedAddress),
    lastTransferDate: string(r.lastSaleDate),
    source: "RentCast property records (county-derived)",
  };
}
