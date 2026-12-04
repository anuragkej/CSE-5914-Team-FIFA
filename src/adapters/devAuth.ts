import type { AuthClient, AuthResult } from "@/domain/auth";

/** The slice of a cookie jar this needs. Supabase's CookieMethodsServer fits it. */
export interface DevCookies {
  getAll(): { name: string; value: string }[] | null | Promise<{ name: string; value: string }[] | null>;
  setAll?(
    toSet: { name: string; value: string; options: Record<string, unknown> }[],
    headers: Record<string, string>,
  ): void | Promise<void>;
}

/**
 * Hard-coded login for local testing while Supabase is unavailable.
 *
 * On only when LEASELENS_DEV_AUTH=1 and the app is not a production build, so a deploy can never ship it.
 * The session is a plain cookie holding the account id: anyone can forge it, which is fine on localhost and
 * the reason it must never run anywhere else. While it is on, saved analyses and threads use the in-memory
 * stores, because these accounts do not exist in any Supabase auth.users table.
 */

export const DEV_ACCOUNTS = [
  { id: "00000000-0000-4000-8000-00000000000a", email: "tenant-a@osu.edu" },
  { id: "00000000-0000-4000-8000-00000000000b", email: "tenant-b@osu.edu" },
] as const;

export const DEV_PASSWORD = "devpass123";

const COOKIE = "leaselens_dev_user";

export function devAuthEnabled(env: Record<string, string | undefined> = process.env): boolean {
  return env.LEASELENS_DEV_AUTH?.trim() === "1" && env.NODE_ENV !== "production";
}

export function devAuthClient(cookies: DevCookies): AuthClient {
  const write = async (value: string, maxAge: number) =>
    await cookies.setAll?.([{ name: COOKIE, value, options: { path: "/", httpOnly: true, sameSite: "lax", maxAge } }], {});

  return {
    async signInWithPassword({ email, password }): Promise<AuthResult> {
      const account = DEV_ACCOUNTS.find((candidate) => candidate.email === email.trim().toLowerCase());
      if (!account || password !== DEV_PASSWORD) {
        return {
          data: { user: null, session: null },
          error: { name: "AuthApiError", message: "Invalid login credentials", code: "invalid_credentials" },
        };
      }
      await write(account.id, 60 * 60 * 24 * 7);
      return { data: { user: { id: account.id, email: account.email }, session: {} }, error: null };
    },
    async signUp() {
      return {
        data: { user: null, session: null },
        error: { name: "AuthApiError", message: "Dev login is on; sign up is off", code: "dev_auth_signup_disabled" },
      };
    },
    async resetPasswordForEmail() {
      return {
        data: null,
        error: { name: "AuthApiError", message: "Dev login is on; reset is off", code: "dev_auth_reset_disabled" },
      };
    },
    async signOut() {
      await write("", 0);
      return { error: null };
    },
    async getClaims() {
      const id = (await cookies.getAll())?.find((cookie) => cookie.name === COOKIE)?.value;
      const account = DEV_ACCOUNTS.find((candidate) => candidate.id === id);
      return { data: account ? { claims: { sub: account.id, email: account.email } } : null, error: null };
    },
  };
}
