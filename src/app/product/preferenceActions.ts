"use server";
import { requestAuth, requestDataClient } from "@/adapters/supabase";
import { preferencesSchema } from "@/domain/preferences";
export async function loadPreferencesAction() {
  const session = await (await requestAuth()).session();
  if (!session) return null;
  const client = await requestDataClient();
  if (!client) return null;
  const { data, error } = await client
    .from("renter_preferences")
    .select("preferences")
    .eq("user_id", session.userId)
    .maybeSingle();
  const parsed = preferencesSchema.safeParse(data?.preferences);
  return !error && parsed.success ? parsed.data : null;
}
export async function savePreferencesAction(value: unknown) {
  const parsed = preferencesSchema.safeParse(value);
  if (!parsed.success) return "invalid";
  const session = await (await requestAuth()).session();
  if (!session) return "device";
  const client = await requestDataClient();
  if (!client) return "unavailable";
  const { error } = await client
    .from("renter_preferences")
    .upsert({
      user_id: session.userId,
      preferences: parsed.data,
      updated_at: new Date().toISOString(),
    });
  return error ? "unavailable" : "account";
}
