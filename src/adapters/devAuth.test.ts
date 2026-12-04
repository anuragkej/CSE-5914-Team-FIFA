import { describe, expect, it } from "vitest";
import { createAuth } from "@/domain/auth";
import { DEV_ACCOUNTS, DEV_PASSWORD, devAuthClient, devAuthEnabled, type DevCookies } from "./devAuth";

function jar(): DevCookies & { values: Map<string, string> } {
  const values = new Map<string, string>();
  return {
    values,
    getAll: () => [...values].map(([name, value]) => ({ name, value })),
    setAll(toSet) {
      for (const { name, value, options } of toSet) {
        if (options.maxAge === 0) values.delete(name);
        else values.set(name, value);
      }
    },
  };
}

function form(email: string, password: string): FormData {
  const data = new FormData();
  data.set("email", email);
  data.set("password", password);
  return data;
}

describe("devAuthEnabled", () => {
  it("is on only when asked for and never in production", () => {
    expect(devAuthEnabled({ LEASELENS_DEV_AUTH: "1", NODE_ENV: "development" })).toBe(true);
    expect(devAuthEnabled({ LEASELENS_DEV_AUTH: "1", NODE_ENV: "production" })).toBe(false);
    expect(devAuthEnabled({ NODE_ENV: "development" })).toBe(false);
    expect(devAuthEnabled({ LEASELENS_DEV_AUTH: "true", NODE_ENV: "development" })).toBe(false);
  });
});

describe("devAuthClient", () => {
  it("signs in a dev account, keeps the session, and signs out", async () => {
    const cookies = jar();
    const auth = createAuth(devAuthClient(cookies));
    const [tenantA] = DEV_ACCOUNTS;

    expect(await auth.signIn(form(" Tenant-A@osu.edu ", DEV_PASSWORD))).toEqual({
      kind: "signed_in",
      session: { userId: tenantA.id, email: tenantA.email },
    });
    expect(await auth.session()).toEqual({ userId: tenantA.id, email: tenantA.email });

    await auth.signOut();
    expect(await auth.session()).toBeNull();
  });

  it("keeps the two accounts apart", async () => {
    const cookies = jar();
    const auth = createAuth(devAuthClient(cookies));
    await auth.signIn(form(DEV_ACCOUNTS[1].email, DEV_PASSWORD));
    expect((await auth.session())?.userId).toBe(DEV_ACCOUNTS[1].id);
  });

  it("rejects a wrong password, an unknown email, and a forged cookie", async () => {
    const cookies = jar();
    const auth = createAuth(devAuthClient(cookies));
    expect(await auth.signIn(form(DEV_ACCOUNTS[0].email, "wrong"))).toEqual({ kind: "bad_credentials" });
    expect(await auth.signIn(form("someone@osu.edu", DEV_PASSWORD))).toEqual({ kind: "bad_credentials" });

    cookies.values.set("leaselens_dev_user", "not-a-dev-account");
    expect(await auth.session()).toBeNull();
  });

  it("turns sign up off", async () => {
    const auth = createAuth(devAuthClient(jar()));
    const outcome = await auth.signUp(form("new@osu.edu", "longenough1"), new URL("http://localhost/login"));
    expect(outcome).toEqual({ kind: "unavailable", cause: "dev_auth_signup_disabled" });
  });
});
