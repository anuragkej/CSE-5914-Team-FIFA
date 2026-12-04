"use client";
import { splitCents } from "@/domain/costSharing";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { money } from "@/app/format";
import {
  preferencesSchema,
  DEFAULT_PREFERENCES,
  PREFERENCE_KEY,
  type Preferences,
} from "@/domain/preferences";
import {
  recommendListings,
  type Listing,
} from "@/domain/listingRecommendations";
import { loadPreferencesAction } from "./preferenceActions";
import { browserDraftStore, saveDraft } from "@/app/journey/draft";
export function ListingsPanel({
  recommended = false,
}: {
  recommended?: boolean;
}) {
  const router = useRouter();
  const [listings, setListings] = useState<Listing[]>([]),
    [p, setP] = useState<Preferences>(DEFAULT_PREFERENCES),
    [note, setNote] = useState("Loading available listings…"),
    [loading, setLoading] = useState(true);
  const [preferencesReady, setPreferencesReady] = useState(false);
  const [search, setSearch] = useState("");
  async function refresh() {
    setLoading(true);
    try {
      const response = await fetch("/api/listings");
      if (!response.ok) throw new Error();
      const body = await response.json();
      setListings(Array.isArray(body.listings) ? body.listings : []);
      setNote(
        body.message ||
          "Listings show their source. Confirm availability and fees with the property.",
      );
    } catch {
      setNote("Could not load listings. Retry in a moment.");
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    void Promise.resolve().then(refresh);
    let cancel = false;
    void (async () => {
      try {
        const v = preferencesSchema.safeParse(
          JSON.parse(localStorage.getItem(PREFERENCE_KEY) ?? "null"),
        );
        const remote = await loadPreferencesAction();
        if (!cancel) setP(remote ?? (v.success ? v.data : DEFAULT_PREFERENCES));
      } catch {
      } finally {
        if (!cancel) setPreferencesReady(true);
      }
    })();
    return () => {
      cancel = true;
    };
  }, []);
  const rows = (recommended ? recommendListings(listings, p) : listings).filter(
    (l) => l.address.toLowerCase().includes(search.toLowerCase()),
  );
  function analyze(l: Listing) {
    try {
      saveDraft(browserDraftStore(), {
        text: `Apartment listing. Address: ${l.address}. ${l.bedrooms ?? "Unknown"} bedrooms. Monthly rent: ${money(l.rent)}. ${l.description}`,
        address: l.address,
        bedrooms: l.bedrooms ?? undefined,
        monthlyRent: l.rent,
        sharing: {
          people: p.householdSize,
          method: "equal",
          personIndex: 0,
          rentShares: [],
        },
      });
      router.push("/analyze/review");
    } catch {
      setNote(
        "Could not store the listing. Check browser storage and try again.",
      );
    }
  }
  return (
    <div className="flex flex-col gap-4">
      {recommended && (
        <p>
          Up to ${p.budget.toLocaleString()} rent{" "}
          {p.budgetBasis === "person"
            ? `per person with ${p.householdSize} equal contributors`
            : "for the entire household"}{" "}
          · {p.bedrooms ?? "Any"} bedrooms · Within {p.distanceMiles} miles of
          OSU. Sorted by rent, then distance.
        </p>
      )}
      <div className="flex flex-wrap gap-3">
        <Link href="/preferences" className="p-2 text-primary">
          Edit housing preferences
        </Link>
        <Button
          variant="outline"
          onClick={() => void refresh()}
          disabled={loading}
        >
          Refresh listings
        </Button>
      </div>
      <label>
        Search by address
        <input
          className="ml-3 rounded-md border bg-white p-2"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </label>
      <p role="status">{note}</p>
      {!loading && rows.length === 0 && (
        <p className="rounded-xl border bg-white p-6">
          {listings.length
            ? "No listings meet these filters. Try adjusting preferences or clearing your search."
            : "No available listings were returned. Refresh later or analyze a lease you already have."}
        </p>
      )}
      {rows.map((l) => (
        <article
          key={l.id}
          className="flex flex-col gap-3 rounded-xl border bg-white p-6"
        >
          <h2 className="font-heading text-2xl">{l.address}</h2>
          <p>
            {money(l.rent)} advertised monthly rent · {l.bedrooms ?? "Unknown"}{" "}
            beds ·{" "}
            {l.distanceMiles === null
              ? "Distance unavailable"
              : l.distanceMiles.toFixed(1) + " miles from OSU"}
          </p>
          <p className="text-sm text-muted-foreground">
            {l.source} · Ownership and extra fees require verification.
          </p>
          {recommended && (
            <p className="text-success">
              Within your rent budget and campus radius
              {p.bedrooms !== null
                ? ", and matches your bedroom preference"
                : ""}
              .
            </p>
          )}
          {p.budgetBasis === "person" && (
            <p>
              Estimated personal advertised rent:{" "}
              {money(splitCents(l.rent, p.householdSize)[0])} with{" "}
              {p.householdSize} equal contributors. Fees are additional.
            </p>
          )}
          <details>
            <summary className="cursor-pointer text-primary">
              View listing details
            </summary>
            <p className="mt-3 whitespace-pre-wrap">
              {l.description ||
                "Additional listing details are unavailable. Ask the property for a full lease and fee schedule."}
            </p>
            <p>{l.bathrooms ?? "Unknown"} bathrooms</p>
          </details>
          <div className="flex flex-wrap gap-3">
            <Button disabled={!preferencesReady} onClick={() => analyze(l)}>
              Analyze this listing
            </Button>
            {l.communityId && (
              <Link
                className="p-2 text-primary"
                href={"/listings/" + l.communityId}
              >
                Tenant discussions →
              </Link>
            )}
            {l.sourceUrl && (
              <a
                href={l.sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="p-2 text-primary"
              >
                Original listing ↗
              </a>
            )}
          </div>
        </article>
      ))}
      <Link href="/analyze/upload" className="text-primary">
        Upload your own lease →
      </Link>
    </div>
  );
}
