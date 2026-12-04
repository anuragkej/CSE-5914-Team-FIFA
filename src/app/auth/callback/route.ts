import { NextResponse } from "next/server";
import { requestDataClient } from "@/adapters/supabase";
export async function GET(request: Request) {
  const url = new URL(request.url),
    code = url.searchParams.get("code");
  const next =
    url.searchParams.get("next") === "/reset-password"
      ? "/reset-password?recovery=1"
      : "/dashboard";
  if (code) {
    const client = await requestDataClient();
    if (client) {
      const { error } = await client.auth.exchangeCodeForSession(code);
      if (!error) return NextResponse.redirect(new URL(next, url.origin));
    }
  }
  return NextResponse.redirect(
    new URL("/login?error_code=invalid_link", url.origin),
  );
}
