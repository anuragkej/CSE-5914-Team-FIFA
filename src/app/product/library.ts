import { isAnalysis, persistedAnalysis } from "@/domain/savedAnalyses";
import type { Analysis } from "@/domain/types";

export interface LocalReport {
  id: string;
  createdAt: string;
  analysis: Analysis;
}
const KEY = "leaselens-library-v1";
export function localReports(): LocalReport[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    if (!Array.isArray(value)) return [];
    return value.filter(
      (r): r is LocalReport =>
        r &&
        typeof r.id === "string" &&
        typeof r.createdAt === "string" &&
        isAnalysis(r.analysis),
    );
  } catch {
    return [];
  }
}
export function storeLocalReport(analysis: Analysis): string {
  const rows = localReports();
  const snapshot = persistedAnalysis(analysis);
  const previous = rows.find(
    (r) => JSON.stringify(r.analysis) === JSON.stringify(snapshot),
  );
  if (previous) return previous.id;
  const id = crypto.randomUUID();
  localStorage.setItem(
    KEY,
    JSON.stringify([
      { id, createdAt: new Date().toISOString(), analysis: snapshot },
      ...rows,
    ]),
  );
  window.dispatchEvent(new Event("leaselens-library"));
  return id;
}
export function removeLocalReport(id: string) {
  localStorage.setItem(
    KEY,
    JSON.stringify(localReports().filter((r) => r.id !== id)),
  );
  window.dispatchEvent(new Event("leaselens-library"));
}
