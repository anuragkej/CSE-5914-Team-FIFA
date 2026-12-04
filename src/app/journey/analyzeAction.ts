"use server";
import { runAnalysis } from "@/app/product/runAnalysis";
export async function analyzeDraftAction(input: unknown) {
  return runAnalysis(input);
}
