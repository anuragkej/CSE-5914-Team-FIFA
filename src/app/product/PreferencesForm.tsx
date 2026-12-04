"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import {
  DEFAULT_PREFERENCES,
  PREFERENCE_KEY,
  preferencesSchema,
  type Preferences,
} from "@/domain/preferences";
import {
  loadPreferencesAction,
  savePreferencesAction,
} from "./preferenceActions";
export function PreferencesForm() {
  const [value, setValue] = useState<Preferences>(DEFAULT_PREFERENCES);
  const [note, setNote] = useState(""),
    [pending, setPending] = useState(false),
    [ready, setReady] = useState(false);
  useEffect(() => {
    let cancel = false;
    void (async () => {
      try {
        const local = preferencesSchema.safeParse(
          JSON.parse(localStorage.getItem(PREFERENCE_KEY) ?? "null"),
        );
        const remote = await loadPreferencesAction();
        if (!cancel)
          setValue(
            remote ?? (local.success ? local.data : DEFAULT_PREFERENCES),
          );
      } catch {
        if (!cancel)
          setNote("Could not load preferences. You can set them below.");
      } finally {
        if (!cancel) setReady(true);
      }
    })();
    return () => {
      cancel = true;
    };
  }, []);
  async function save(e: React.FormEvent) {
    e.preventDefault();
    const parsed = preferencesSchema.safeParse(value);
    if (!parsed.success) {
      setNote("Check your budget, bedrooms, and distance.");
      return;
    }
    setPending(true);
    try {
      localStorage.setItem(PREFERENCE_KEY, JSON.stringify(parsed.data));
      const result = await savePreferencesAction(parsed.data);
      setNote(
        result === "account"
          ? "Saved to your account and this device."
          : result === "unavailable"
            ? "Saved on this device. Account sync is unavailable."
            : "Saved on this device.",
      );
    } catch {
      setNote("Could not save preferences. Check browser storage and retry.");
    } finally {
      setPending(false);
    }
  }
  return (
    <form
      onSubmit={(e) => void save(e)}
      className="flex max-w-2xl flex-col gap-5 rounded-xl border bg-white p-6"
    >
      <fieldset disabled={!ready || pending} className="flex flex-col gap-5">
        <div className="flex flex-col gap-2">
          <label htmlFor="budget-basis">This budget is for</label>
          <select
            id="budget-basis"
            value={value.budgetBasis}
            onChange={(e) =>
              setValue({
                ...value,
                budgetBasis: e.target.value as "person" | "household",
              })
            }
            className="rounded border p-2"
          >
            <option value="household">Entire household</option>
            <option value="person">Me, per person</option>
          </select>
        </div>
        <label className="flex flex-col gap-2">
          People sharing the listing
          <input
            required
            type="number"
            min="1"
            max="20"
            value={value.householdSize}
            onChange={(e) =>
              setValue({ ...value, householdSize: Number(e.target.value) })
            }
            className="rounded border p-2"
          />
        </label>
        <p className="text-sm text-muted-foreground">
          Per-person recommendations assume equal rent contributions. Listing
          availability does not confirm that the property allows your household
          size. Custom splits are set when reviewing a lease.
        </p>
        <label className="flex flex-col gap-2">
          Maximum monthly rent ($)
          <input
            required
            type="number"
            min="1"
            max="100000"
            value={value.budget}
            onChange={(e) =>
              setValue({ ...value, budget: Number(e.target.value) })
            }
            className="rounded-md border p-2"
          />
        </label>
        <div className="flex flex-col gap-2">
          <label htmlFor="preferred-bedrooms">Bedrooms</label>
          <select
            id="preferred-bedrooms"
            value={value.bedrooms ?? ""}
            onChange={(e) =>
              setValue({
                ...value,
                bedrooms: e.target.value === "" ? null : Number(e.target.value),
              })
            }
            className="rounded-md border p-2"
          >
            <option value="">Any</option>
            {[0, 1, 2, 3, 4, 5, 6].map((n) => (
              <option key={n} value={n}>
                {n === 0 ? "Studio" : n}
              </option>
            ))}
          </select>
        </div>
        <label className="flex flex-col gap-2">
          Maximum distance from OSU (miles)
          <input
            required
            type="number"
            min="0.1"
            max="5"
            step="0.1"
            value={value.distanceMiles}
            onChange={(e) =>
              setValue({ ...value, distanceMiles: Number(e.target.value) })
            }
            className="rounded-md border p-2"
          />
        </label>
        {(["pets", "parking", "furnished"] as const).map((k) => (
          <label key={k} className="flex gap-3">
            <input
              type="checkbox"
              checked={value[k]}
              onChange={(e) => setValue({ ...value, [k]: e.target.checked })}
            />
            {k === "pets"
              ? "Pets allowed required"
              : k === "parking"
                ? "Parking required"
                : "Furnished required"}
          </label>
        ))}
        <p className="text-sm text-muted-foreground">
          Unknown amenities do not satisfy a required preference. Listing prices
          are advertised rent. Lease fees can raise the total.
        </p>
      </fieldset>
      <Button type="submit" disabled={pending || !ready}>
        {pending ? "Saving…" : "Save preferences"}
      </Button>
      <p role="status">{ready ? note : "Loading your preferences…"}</p>
      <Link href="/recommendations" className="text-primary">
        See matching listings →
      </Link>
    </form>
  );
}
