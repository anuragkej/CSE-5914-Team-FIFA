"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { sampleDocuments } from "@/adapters/mock/sampleDocuments";
import { RuleBasedExtractor } from "@/adapters/mock/ruleBasedExtractor";
import { readAnalyzeForm } from "@/app/analyzeInput";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { leaseSummary } from "@/domain/leaseSummary";
import { money } from "@/app/format";
import { computeCost } from "@/domain/cost";
import {
  SharingEditor,
  SharingSummary,
  sharingDraft,
  parseSharingDraft,
} from "@/app/product/CostSharing";
import type { AnalysisInput, ExtractedTerms } from "@/domain/types";
import { browserDraftStore, loadDraft, saveDraft } from "./draft";
import { reviewFields, type ReviewFields } from "./reviewFields";

const EMPTY: ReviewFields = {
  address: "",
  bedrooms: "",
  term: "",
  landlord: "",
  rent: "",
  deposit: "",
};

export function ReviewPanel() {
  const router = useRouter();
  const params = useSearchParams();
  const sample = sampleDocuments.find(
    (item) => item.id === params.get("sample"),
  );
  let draft: AnalysisInput | null = null;
  try {
    if (typeof window !== "undefined") draft = loadDraft(browserDraftStore());
  } catch {
    /* The empty state offers another input method. */
  }
  const text = sample?.text ?? draft?.text ?? null;
  const [fields, setFields] = useState<ReviewFields>(EMPTY);
  const [error, setError] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [split, setSplit] = useState(() => sharingDraft());
  const [terms, setTerms] = useState<ExtractedTerms | null>(null);
  const amount = (value: string) => {
    const n = Number(value.replace(/[$,]/g, ""));
    return value.trim() && Number.isFinite(n) && n >= 0
      ? Math.round(n * 100)
      : null;
  };
  const previewTerms = terms
    ? {
        ...terms,
        monthlyRent: amount(fields.rent),
        securityDeposit: amount(fields.deposit),
        leaseTermMonths: Number(fields.term.replace(" months", "")) || null,
      }
    : null;
  let previewSplit;
  try {
    previewSplit = parseSharingDraft(split, previewTerms?.monthlyRent ?? null);
  } catch {}
  const summary = text ? leaseSummary(text) : null;

  useEffect(() => {
    if (!text) return;
    let cancel = false;
    void new RuleBasedExtractor()
      .extract({ text })
      .then((terms) => {
        if (!cancel) {
          let current: AnalysisInput | null = null;
          try {
            if (!sample) current = loadDraft(browserDraftStore());
          } catch {
            /* Extraction still provides the review fields. */
          }
          setReady(true);
          setTerms(terms);
          setSplit(sharingDraft(current?.sharing));
          setFields(
            reviewFields({
              ...terms,
              address: current?.address?.trim() || terms.address,
              bedrooms: current?.bedrooms ?? terms.bedrooms,
              landlordName: current?.landlordName?.trim() || terms.landlordName,
              monthlyRent: current?.monthlyRent ?? terms.monthlyRent,
              securityDeposit:
                current?.securityDeposit ?? terms.securityDeposit,
              leaseTermMonths:
                current?.leaseTermMonths ?? terms.leaseTermMonths,
            }),
          );
        }
      })
      .catch(() => {
        if (!cancel)
          setError(
            "Could not extract the fields. Go back and try pasting the lease text.",
          );
      });
    return () => {
      cancel = true;
    };
  }, [text, sample]);

  function confirm(formData: FormData) {
    if (!text || !ready) {
      setError("Paste at least a few sentences of the lease or listing.");
      return;
    }
    formData.set("text", text);
    const parsed = readAnalyzeForm(formData);
    if ("error" in parsed) {
      setError(parsed.error);
      return;
    }
    const input: AnalysisInput = parsed.input;
    for (const [field, key] of [
      ["rent", "monthlyRent"],
      ["deposit", "securityDeposit"],
      ["term", "leaseTermMonths"],
    ] as const) {
      const raw = String(formData.get(field) ?? "")
        .trim()
        .replace(/[$,]/g, "");
      if (!raw) continue;
      const value = Number(raw);
      if (
        !Number.isFinite(value) ||
        value < 0 ||
        (key === "leaseTermMonths" &&
          (!Number.isInteger(value) || value < 1 || value > 120))
      ) {
        setError("Enter valid rent, deposit, and lease months.");
        return;
      }
      input[key] = key === "leaseTermMonths" ? value : Math.round(value * 100);
    }
    try {
      input.sharing = parseSharingDraft(
        split,
        input.monthlyRent ?? previewTerms?.monthlyRent ?? null,
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Check the cost split.");
      return;
    }
    try {
      saveDraft(browserDraftStore(), input);
      router.push("/analysis");
    } catch {
      setError("Browser storage is unavailable. Allow storage and try again.");
    }
  }

  if (text === null) {
    return (
      <p className="text-muted-foreground">
        No lease is loaded.{" "}
        <Link href="/analyze/paste" className="text-primary">
          Paste a listing
        </Link>{" "}
        or{" "}
        <Link href="/analyze/upload" className="text-primary">
          upload a lease
        </Link>
        .
      </p>
    );
  }

  return (
    <form action={confirm} className="flex flex-col gap-5">
      {!ready && <p role="status">Reading the lease fields…</p>}
      {ready && (
        <section
          className="rounded-xl border border-border bg-tint p-5"
          aria-label="Extraction notes"
        >
          <h2 className="font-semibold">Check the extraction</h2>
          <p>
            These are suggested values from the document. A blank field means it
            was not found; please enter it if known.
          </p>
          {!fields.bedrooms && (
            <p>
              The bedroom count was not found. Tenant counts and eligibility
              clauses are not bedroom counts.
            </p>
          )}
          {summary?.notes.map((note) => (
            <p key={note} className="mt-2 text-sm">
              {note}
            </p>
          ))}
          {summary?.fees && (
            <ul className="mt-3 list-disc pl-5">
              {summary.fees.map((fee) => (
                <li key={fee.label}>
                  {fee.label}: {money(fee.amount)} (
                  {fee.cadence.replaceAll("_", " ")})
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
      <fieldset
        disabled={!ready}
        className="grid gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(16rem,1fr)]"
      >
        <div className="flex flex-col gap-4 rounded-xl border border-border bg-white p-6">
          <p className="text-sm font-semibold">
            Lease amounts below are for the entire household.
          </p>
          <Field>
            <FieldLabel htmlFor="address">Property address</FieldLabel>
            <Input
              id="address"
              name="address"
              value={fields.address}
              onChange={(e) =>
                setFields({ ...fields, address: e.target.value })
              }
              placeholder="Not found — enter if known"
              className="h-11 bg-white"
            />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field>
              <FieldLabel htmlFor="bedrooms">Bedrooms</FieldLabel>
              <Input
                id="bedrooms"
                name="bedrooms"
                value={fields.bedrooms}
                onChange={(e) =>
                  setFields({ ...fields, bedrooms: e.target.value })
                }
                placeholder="Not found — enter if known"
                className="h-11 bg-white"
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="term">Lease term</FieldLabel>
              <Input
                id="term"
                name="term"
                value={fields.term.replace(" months", "")}
                onChange={(e) => setFields({ ...fields, term: e.target.value })}
                placeholder="Not found — enter if known"
                className="h-11 bg-white"
              />
            </Field>
          </div>
          <p className="text-sm text-muted-foreground">
            Lease term is in months or monthly payment periods. Verify the
            document’s exact start and end dates.
          </p>
          <Field>
            <FieldLabel htmlFor="landlordName">Landlord / company</FieldLabel>
            <Input
              id="landlordName"
              name="landlordName"
              value={fields.landlord}
              onChange={(e) =>
                setFields({ ...fields, landlord: e.target.value })
              }
              placeholder="Not found — enter if known"
              className="h-11 bg-white"
            />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field>
              <FieldLabel htmlFor="rent">Monthly base rent</FieldLabel>
              <Input
                id="rent"
                name="rent"
                value={fields.rent === "—" ? "" : fields.rent}
                onChange={(e) => setFields({ ...fields, rent: e.target.value })}
                placeholder="Not found — enter if known"
                className="h-11 bg-white"
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="deposit">Security deposit</FieldLabel>
              <Input
                id="deposit"
                name="deposit"
                value={fields.deposit === "—" ? "" : fields.deposit}
                onChange={(e) =>
                  setFields({ ...fields, deposit: e.target.value })
                }
                placeholder="Not found — enter if known"
                className="h-11 bg-white"
              />
            </Field>
          </div>
        </div>
        <aside className="flex flex-col gap-3 rounded-xl border border-border bg-tint p-6">
          <h2 className="font-heading text-2xl">Your report will include</h2>
          <ul className="flex flex-col gap-1 text-base">
            <li>✓ True monthly cost</li>
            <li>✓ Hidden & one-time fees</li>
            <li>✓ Columbus market comparison</li>
            <li>✓ Ownership & scam checks</li>
            <li>✓ Clause explanations</li>
            <li>✓ Questions for your landlord</li>
          </ul>
          <p className="text-sm text-muted-foreground">
            Review the extracted text and correct the fields above. Missing
            market and ownership data is identified in your report.
          </p>
        </aside>
      </fieldset>
      {ready && (
        <SharingEditor
          draft={split}
          onChange={setSplit}
          rent={previewTerms?.monthlyRent ?? null}
        />
      )}
      {previewTerms && previewSplit && (
        <SharingSummary
          source={{ terms: previewTerms, cost: computeCost(previewTerms) }}
          settings={previewSplit}
        />
      )}
      <details className="rounded-xl border bg-white p-4">
        <summary>Review extracted lease text</summary>
        <pre className="mt-3 whitespace-pre-wrap text-sm">{text}</pre>
      </details>
      {error && <FieldError>{error}</FieldError>}
      <div className="flex flex-wrap gap-3">
        <Button type="submit" disabled={!ready}>
          Confirm & analyze →
        </Button>
        <Button
          variant="outline"
          nativeButton={false}
          render={<Link href="/analyze/upload" />}
        >
          Back to input
        </Button>
      </div>
    </form>
  );
}
