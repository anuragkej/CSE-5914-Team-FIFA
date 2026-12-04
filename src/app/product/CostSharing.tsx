"use client";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { money } from "@/app/format";
import {
  DEFAULT_SHARING,
  sharedCosts,
  splitCents,
  validateSharing,
  type CostSharing,
  type CostSource,
} from "@/domain/costSharing";
import type { Analysis } from "@/domain/types";

export interface SharingDraft {
  people: string;
  method: "equal" | "custom";
  personIndex: string;
  rentShares: string[];
}
export function sharingDraft(s: CostSharing = DEFAULT_SHARING): SharingDraft {
  return {
    people: String(s.people),
    method: s.method,
    personIndex: String(s.personIndex),
    rentShares: s.rentShares.map((c) => (c / 100).toFixed(2)),
  };
}
export function parseSharingDraft(
  d: SharingDraft,
  rent: number | null,
): CostSharing {
  if (
    d.method === "custom" &&
    d.rentShares.some((v) => !/^\d+(?:\.\d{1,2})?$/.test(v))
  )
    throw new Error(
      "Enter dollars and at most two decimal places for every person.",
    );
  return validateSharing(
    {
      people: Number(d.people),
      method: d.method,
      personIndex: Number(d.personIndex),
      rentShares:
        d.method === "custom"
          ? d.rentShares.map((v) => Math.round(Number(v) * 100))
          : [],
    },
    rent,
  );
}
export function SharingEditor({
  draft,
  onChange,
  rent,
}: {
  draft: SharingDraft;
  onChange: (d: SharingDraft) => void;
  rent: number | null;
}) {
  const count = Number(draft.people),
    validCount = Number.isInteger(count) && count >= 1 && count <= 20;
  function changePeople(raw: string) {
    const n = Number(raw);
    onChange({
      ...draft,
      people: raw,
      personIndex: "0",
      rentShares:
        Number.isInteger(n) && n >= 1 && n <= 20
          ? splitCents(rent ?? 0, n).map((c) => (c / 100).toFixed(2))
          : [],
    });
  }
  function method(value: "equal" | "custom") {
    onChange({
      ...draft,
      method: value,
      rentShares: validCount
        ? splitCents(rent ?? 0, count).map((c) => (c / 100).toFixed(2))
        : [],
    });
  }
  let error = "";
  try {
    parseSharingDraft(draft, rent);
  } catch (e) {
    error =
      e instanceof Error && e.message.includes("household base rent")
        ? e.message
        : "Check the household size and rent amounts. Custom amounts must total the base rent.";
  }
  return (
    <fieldset className="flex flex-col gap-4 rounded-xl border bg-white p-5">
      <legend className="px-2 font-semibold">Household and your share</legend>
      <p>
        The lease amounts remain for the entire unit. Confirm the number of
        people contributing; we do not infer an equal split from tenant names.
      </p>
      <label className="flex flex-col gap-1">
        People splitting the costs
        <input
          type="number"
          min="1"
          max="20"
          required
          value={draft.people}
          onChange={(e) => changePeople(e.target.value)}
          className="rounded border p-2"
        />
      </label>
      <div className="flex flex-col gap-1">
        <label htmlFor="sharing-method">How is base rent split?</label>
        <select
          id="sharing-method"
          value={draft.method}
          onChange={(e) => method(e.target.value as "equal" | "custom")}
          className="rounded border p-2"
        >
          <option value="equal">Equally</option>
          <option value="custom">Custom rent amounts</option>
        </select>
      </div>
      {validCount && (
        <div className="flex flex-col gap-1">
          <label htmlFor="sharing-person">Which person are you?</label>
          <select
            id="sharing-person"
            value={draft.personIndex}
            onChange={(e) =>
              onChange({ ...draft, personIndex: e.target.value })
            }
            className="rounded border p-2"
          >
            {Array.from({ length: count }, (_, i) => (
              <option key={i} value={i}>
                Person {i + 1}
              </option>
            ))}
          </select>
        </div>
      )}
      {draft.method === "custom" && validCount && (
        <div className="grid gap-3 sm:grid-cols-2">
          {Array.from({ length: count }, (_, i) => (
            <label key={i} className="flex flex-col gap-1">
              Person {i + 1} base rent ($)
              <input
                type="text"
                inputMode="decimal"
                value={draft.rentShares[i] ?? ""}
                onChange={(e) =>
                  onChange({
                    ...draft,
                    rentShares: Array.from({ length: count }, (_, j) =>
                      j === i ? e.target.value : (draft.rentShares[j] ?? ""),
                    ),
                  })
                }
                className="rounded border p-2"
              />
            </label>
          ))}
        </div>
      )}
      <p className="text-sm text-muted-foreground">
        {draft.method === "custom"
          ? "Custom amounts apply to base rent. Other shared charges and the security deposit are split equally."
          : "All included costs are split equally."}{" "}
        Any leftover pennies go to the last people. This is a budgeting estimate
        of your arrangement.
      </p>
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
    </fieldset>
  );
}
export function SharingSummary({
  source,
  settings,
}: {
  source: CostSource;
  settings: CostSharing;
}) {
  const view = sharedCosts(source, settings);
  if (!view) return null;
  return (
    <section
      aria-label="Household and personal costs"
      className="overflow-x-auto rounded-xl border bg-white p-5"
    >
      <h2 className="font-heading text-2xl">Household cost and your share</h2>
      <p>
        {settings.people} {settings.people === 1 ? "person" : "people"} ·{" "}
        {settings.method === "equal"
          ? "Equal split"
          : "Custom base rent; other costs split equally"}{" "}
        · You are Person {settings.personIndex + 1}
      </p>
      <table className="mt-4 w-full text-left">
        <thead>
          <tr>
            <th className="p-2">Cost</th>
            <th className="p-2">Entire household</th>
            <th className="p-2">Your share</th>
          </tr>
        </thead>
        <tbody>
          {view.rows.map((row) => (
            <tr key={row.label} className="border-t">
              <th scope="row" className="p-2 font-normal">
                {row.label}
              </th>
              <td className="p-2">{money(row.household)}</td>
              <td className="p-2 font-semibold">{money(row.personal)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-3 text-sm text-muted-foreground">
        Regular installment excludes fees spread across the term. Unknown
        utilities and optional charges are additional. Household amounts and
        market comparisons remain for the entire unit.
      </p>
    </section>
  );
}
export function PersonalCosts({
  analysis,
  onApply,
}: {
  analysis: Analysis;
  onApply?: (a: Analysis) => void;
}) {
  const [editing, setEditing] = useState(false),
    [draft, setDraft] = useState(() => sharingDraft(analysis.sharing)),
    [note, setNote] = useState("");
  const settings = analysis.sharing ?? DEFAULT_SHARING;
  return (
    <div className="flex flex-col gap-3">
      <SharingSummary source={analysis} settings={settings} />
      {onApply && (
        <Button
          variant="outline"
          onClick={() => {
            setDraft(sharingDraft(settings));
            setEditing(!editing);
          }}
        >
          {" "}
          {editing ? "Cancel split changes" : "Set or change your split"}{" "}
        </Button>
      )}
      {editing && (
        <>
          <SharingEditor
            draft={draft}
            onChange={setDraft}
            rent={analysis.terms.monthlyRent}
          />
          <Button
            onClick={() => {
              try {
                const sharing = parseSharingDraft(
                  draft,
                  analysis.terms.monthlyRent,
                );
                onApply?.({ ...analysis, sharing });
                setEditing(false);
                setNote(
                  "Split applied to this report. Save the report to keep this version.",
                );
              } catch (e) {
                setNote(e instanceof Error ? e.message : "Check the split.");
              }
            }}
          >
            Apply split
          </Button>
        </>
      )}
      {note && <p role="status">{note}</p>}
    </div>
  );
}
