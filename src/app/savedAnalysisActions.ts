"use server";

import {
  listSignedInAnalyses,
  requestAuth,
  saveSignedInAnalysis,
} from "@/adapters/supabase";
import {
  isAnalysis,
  type ListAnalysesResult,
  type SaveAnalysisResult,
} from "@/domain/savedAnalyses";

export async function saveAnalysisAction(
  input: unknown,
): Promise<SaveAnalysisResult> {
  const session = await (await requestAuth()).session();
  if (!session) return { kind: "signed_out" };
  if (!isAnalysis(input)) return { kind: "invalid" };
  try {
    const saved = await saveSignedInAnalysis(session.userId, input);
    return {
      kind: "saved",
      id: saved.record.id,
      createdAt: saved.record.createdAt,
      storage: saved.storage,
    };
  } catch {
    return { kind: "unavailable" };
  }
}

export async function listAnalysesAction(): Promise<ListAnalysesResult> {
  const session = await (await requestAuth()).session();
  if (!session) return { kind: "signed_out" };
  try {
    const listed = await listSignedInAnalyses(session.userId);
    return { kind: "list", records: listed.records, storage: listed.storage };
  } catch {
    return { kind: "unavailable" };
  }
}

export async function deleteAnalysisAction(id: string): Promise<boolean> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return false;
  const session = await (await requestAuth()).session();
  if (!session) return false;
  const { requestDataClient } = await import("@/adapters/supabase");
  const client = await requestDataClient();
  if (!client) return false;
  const { data, error } = await client
    .from("saved_analyses")
    .delete()
    .eq("id", id)
    .eq("user_id", session.userId)
    .select("id");
  return !error && data?.length === 1;
}
