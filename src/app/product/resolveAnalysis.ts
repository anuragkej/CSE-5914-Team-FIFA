import { listAnalysesAction } from "@/app/savedAnalysisActions";
import { isAnalysis } from "@/domain/savedAnalyses";
import {
  browserAnalysisStore,
  loadAnalysis,
  saveAnalysis,
} from "@/app/journey/analysisStore";
import { localReports } from "./library";

export async function resolveAnalysis() {
  const params = new URLSearchParams(window.location.search);
  const id = params.get("id");
  if (!id) return loadAnalysis(browserAnalysisStore());
  const result =
    params.get("storage") === "account" ? await listAnalysesAction() : null;
  const report =
    result?.kind === "list"
      ? result.records.find((r) => r.id === id)
      : localReports().find((r) => r.id === id);
  if (!report || !isAnalysis(report.analysis)) return null;
  saveAnalysis(browserAnalysisStore(), report.analysis);
  return report.analysis;
}
