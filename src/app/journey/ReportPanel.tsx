"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { money } from "@/app/format";
import type { Analysis } from "@/domain/types";
import { resolveAnalysis } from "@/app/product/resolveAnalysis";
import { downloadReport } from "@/app/product/exportReport";
import { PersonalCosts } from "@/app/product/CostSharing";
import { SaveAnalysisButton } from "@/app/SaveAnalysisButton";
export function ReportPanel() {
  const [analysis, setAnalysis] = useState<Analysis | null | undefined>();
  useEffect(() => {
    void resolveAnalysis()
      .then(setAnalysis)
      .catch(() => setAnalysis(null));
  }, []);
  if (analysis === undefined) return <p>Loading report…</p>;
  if (!analysis)
    return (
      <Link href="/analyze/upload">Upload a lease to create a report</Link>
    );
  return (
    <section className="flex flex-col gap-4 rounded-xl border bg-white p-6">
      <h2 className="font-heading text-3xl">{analysis.verdict.headline}</h2>
      <p>{analysis.terms.address}</p>
      <p>{analysis.verdict.summary}</p>
      <p className="text-3xl">
        {money(analysis.cost?.trueMonthlyCost ?? null)}
      </p>
      <PersonalCosts analysis={analysis} />
      <div className="flex flex-wrap gap-3">
        <Button onClick={() => downloadReport(analysis, "txt")}>
          Download report
        </Button>
        <Button
          variant="outline"
          onClick={() => downloadReport(analysis, "json")}
        >
          Download JSON
        </Button>
        <Button variant="outline" onClick={() => window.print()}>
          Print / Save PDF
        </Button>
      </div>
      <SaveAnalysisButton analysis={analysis} />
      <Link href="/analysis/overview" className="text-primary">
        Open full report →
      </Link>
    </section>
  );
}
