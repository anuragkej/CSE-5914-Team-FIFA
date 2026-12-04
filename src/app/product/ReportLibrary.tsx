"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { money } from "@/app/format";
import {
  listAnalysesAction,
  deleteAnalysisAction,
} from "@/app/savedAnalysisActions";
import { RecommendationList } from "@/app/RecommendationList";
import { localReports, removeLocalReport, type LocalReport } from "./library";
import {
  browserAnalysisStore,
  saveAnalysis,
} from "@/app/journey/analysisStore";

type Report = LocalReport & { cloud?: boolean };
export function ReportLibrary({ compare = false }: { compare?: boolean }) {
  const router = useRouter();
  const [rows, setRows] = useState<Report[]>([]);
  const [note, setNote] = useState("Loading your reports…");
  const [busy, setBusy] = useState<string | null>(null);
  useEffect(() => {
    let cancel = false;
    async function load() {
      const local = localReports();
      if (!cancel) setRows(local);
      try {
        const result = await listAnalysesAction();
        if (cancel) return;
        const cloud =
          result.kind === "list"
            ? result.records.map((r) => ({ ...r, cloud: true }))
            : [];
        setRows([
          ...cloud,
          ...local.filter(
            (r) =>
              !cloud.some(
                (c) =>
                  JSON.stringify(c.analysis) === JSON.stringify(r.analysis),
              ),
          ),
        ]);
        setNote(
          result.kind === "unavailable"
            ? "Account storage is unavailable. Reports saved on this device are shown below."
            : result.kind === "signed_out"
              ? "Reports saved on this device. Log in to also use account storage."
              : "Your account reports and reports saved on this device.",
        );
      } catch {
        if (!cancel)
          setNote(
            "Account storage could not be reached. Device reports are available.",
          );
      }
    }
    void load();
    return () => {
      cancel = true;
    };
  }, []);
  function open(row: Report) {
    try {
      saveAnalysis(browserAnalysisStore(), row.analysis);
      router.push(
        `/analysis/overview?id=${row.id}&storage=${row.cloud ? "account" : "device"}`,
      );
    } catch {
      setNote(
        "Browser storage is full or disabled. Download a report or allow storage, then try again.",
      );
    }
  }
  async function remove(row: Report) {
    if (!window.confirm("Delete this saved report?")) return;
    setBusy(row.id);
    try {
      if (row.cloud && !(await deleteAnalysisAction(row.id)))
        throw new Error("Could not delete the account report.");
      for (const local of localReports())
        if (JSON.stringify(local.analysis) === JSON.stringify(row.analysis))
          removeLocalReport(local.id);
      setRows((current) => current.filter((r) => r.id !== row.id));
    } catch {
      setNote("Could not delete this report. Try again.");
    } finally {
      setBusy(null);
    }
  }
  const links = Object.fromEntries(
    rows.map((r) => [
      r.id,
      `/analysis/overview?id=${r.id}&storage=${r.cloud ? "account" : "device"}`,
    ]),
  );
  return (
    <div className="flex flex-col gap-5">
      <p role="status" className="text-muted-foreground">
        {note}
      </p>
      {rows.length === 0 && (
        <p>
          Analyze your first lease and select Save on this device or Save to
          account.
        </p>
      )}
      {compare && (
        <RecommendationList
          items={rows}
          links={links}
          blockedLinks={Object.fromEntries(
            rows.map((r) => [
              r.id,
              `/analysis/scam?id=${r.id}&storage=${r.cloud ? "account" : "device"}`,
            ]),
          )}
        />
      )}
      <ul className="flex flex-col gap-3">
        {rows.map((row) => (
          <li
            key={row.id}
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-white p-5"
          >
            <div>
              <h2 className="text-lg font-semibold">
                {row.analysis.terms.address ?? "Untitled lease"}
              </h2>
              <p>
                {money(row.analysis.cost?.trueMonthlyCost ?? null)} monthly ·{" "}
                {row.cloud ? "Account" : "This device"}
              </p>
            </div>
            <div className="flex gap-2">
              <Button onClick={() => open(row)}>Open report</Button>
              <Button
                variant="outline"
                disabled={busy === row.id}
                onClick={() => void remove(row)}
              >
                Delete
              </Button>
            </div>
          </li>
        ))}
      </ul>
      <Link href="/analyze/upload" className="text-primary">
        Analyze another lease →
      </Link>
      {!compare && (
        <Link href="/compare" className="text-primary">
          Compare saved reports →
        </Link>
      )}
    </div>
  );
}
