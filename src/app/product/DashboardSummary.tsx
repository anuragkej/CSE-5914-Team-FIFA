"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { localReports } from "./library";
import { listAnalysesAction } from "@/app/savedAnalysisActions";
import { loadPreferencesAction } from "./preferenceActions";
import { preferencesSchema, PREFERENCE_KEY } from "@/domain/preferences";
export function DashboardSummary() {
  const [count, setCount] = useState<number | null>(null),
    [budget, setBudget] = useState<string | null>(null);
  useEffect(() => {
    let cancel = false;
    void (async () => {
      const local = localReports();
      let records = local;
      try {
        const result = await listAnalysesAction();
        if (result.kind === "list")
          records = [
            ...result.records,
            ...local.filter(
              (l) =>
                !result.records.some(
                  (c) =>
                    JSON.stringify(c.analysis) === JSON.stringify(l.analysis),
                ),
            ),
          ];
      } catch {}
      if (!cancel) setCount(records.length);
      try {
        const saved = preferencesSchema.safeParse(
          JSON.parse(localStorage.getItem(PREFERENCE_KEY) ?? "null"),
        );
        const remote = await loadPreferencesAction();
        if (!cancel) {
          const p = remote ?? (saved.success ? saved.data : null);
          setBudget(
            p
              ? `$${p.budget.toLocaleString()} ${p.budgetBasis === "person" ? "per person" : "per household"}`
              : null,
          );
        }
      } catch {}
    })();
    return () => {
      cancel = true;
    };
  }, []);
  return (
    <div className="grid gap-4 md:grid-cols-3">
      {[
        ["Your reports", count === null ? "Loading…" : String(count), "/saved"],
        [
          "Monthly rent budget",
          budget === null ? "Set your budget" : budget,
          "/preferences",
        ],
        [
          "Campus-area housing",
          "Browse available listings",
          "/recommendations",
        ],
      ].map(([label, value, href]) => (
        <Link
          key={label}
          href={href}
          className="rounded-xl border bg-white p-6"
        >
          <p className="text-muted-foreground">{label}</p>
          <p className="font-heading text-3xl">{value}</p>
        </Link>
      ))}
    </div>
  );
}
