import { requestDataClient } from "@/adapters/supabase";

/** A row from the team's existing Supabase `listings` table, shown on the campus listings page. */
export interface StoredListing {
  listingId: string;
  address: string | null;
  city: string | null;
  stateCode: string | null;
  rent: number | null;
  bedrooms: number | null;
  bathrooms: number | null;
  distanceMiles: number | null;
  fraudStatus: string | null;
  description: string | null;
  sourceUrl: string | null;
}

export type Loaded<T> = { kind: "ok"; value: T } | { kind: "not_configured" } | { kind: "unavailable"; cause: string };

const COLUMNS =
  "listing_id, address, city, state_code, rent, bedrooms, bathrooms, distance_miles, fraud_status, description, source_url";

export async function loadListings(limit = 50): Promise<Loaded<StoredListing[]>> {
  const client = await requestDataClient();
  if (!client) return { kind: "not_configured" };
  const { data, error } = await client.from("listings").select(COLUMNS).order("created_at", { ascending: false }).limit(limit);
  if (error) return { kind: "unavailable", cause: error.code ?? error.message };
  return { kind: "ok", value: decodeListings(data) };
}

export function decodeListings(rows: unknown): StoredListing[] {
  if (!Array.isArray(rows)) return [];
  return rows.flatMap((raw) => {
    if (typeof raw !== "object" || raw === null) return [];
    const r = raw as Record<string, unknown>;
    const listingId = str(r.listing_id);
    if (!listingId) return [];
    return [
      {
        listingId,
        address: str(r.address),
        city: str(r.city),
        stateCode: str(r.state_code),
        rent: num(r.rent),
        bedrooms: num(r.bedrooms),
        bathrooms: num(r.bathrooms),
        distanceMiles: num(r.distance_miles),
        fraudStatus: str(r.fraud_status),
        description: str(r.description),
        sourceUrl: str(r.source_url),
      },
    ];
  });
}

function str(value: unknown): string | null {
  return typeof value === "string" ? value : null;
}

function num(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "" && Number.isFinite(Number(value))) return Number(value);
  return null;
}
