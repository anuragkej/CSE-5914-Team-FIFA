"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { browserDraftStore, loadDraft } from "./draft";
import { analyzeDraftAction } from "./analyzeAction";
import { browserAnalysisStore, saveAnalysis } from "./analysisStore";

const STEPS = [
  "Reading the lease text",
  "Adding fees into a true monthly cost",
  "Checking available rental comparisons",
  "Checking available ownership records",
];

type Phase = "working" | "ready" | "missing" | "failed";

export function AnalyzingPanel() {
  const [phase, setPhase] = useState<Phase>("working");
  const [headline, setHeadline] = useState("");

  useEffect(() => {
    let draft;
    try {
      draft = loadDraft(browserDraftStore());
    } catch {
      queueMicrotask(() => setPhase("failed"));
      return;
    }
    if (!draft) {
      queueMicrotask(() => setPhase("missing"));
      return;
    }
    let cancel = false;
    void analyzeDraftAction(draft)
      .then((analysis) => {
        if (cancel) return;
        saveAnalysis(browserAnalysisStore(), analysis);
        setHeadline(analysis.verdict.headline);
        setPhase("ready");
      })
      .catch(() => {
        if (!cancel) setPhase("failed");
      });
    return () => {
      cancel = true;
    };
  }, []);

  if (phase === "missing") {
    return (
      <p className="text-muted-foreground">
        Nothing is waiting to be analyzed.{" "}
        <Link href="/analyze/paste" className="text-primary">
          Paste a listing
        </Link>
        .
      </p>
    );
  }

  return (
    <div className="flex max-w-xl flex-col gap-4 rounded-xl border border-border bg-white p-6">
      <ol className="flex flex-col gap-2">
        {STEPS.map((step) => (
          <li
            key={step}
            className={phase === "ready" ? "text-success" : "text-foreground"}
          >
            {phase === "ready" ? "✓" : "·"} {step}
          </li>
        ))}
      </ol>
      {phase === "working" && (
        <p className="text-muted-foreground">
          Reading your confirmed lease and checking available data.
        </p>
      )}
      {phase === "ready" && (
        <>
          <p className="font-heading text-2xl">{headline}</p>
          <Button
            nativeButton={false}
            render={<Link href="/analysis/overview" />}
          >
            See the overview →
          </Button>
        </>
      )}
      {phase === "failed" && (
        <div role="alert">
          <p>Could not analyze that document or store the result.</p>
          <Link href="/analyze/review" className="text-primary">
            Review details and retry →
          </Link>
        </div>
      )}
    </div>
  );
}
