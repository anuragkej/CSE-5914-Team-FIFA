import { redirect } from "next/navigation";
import { DEV_ACCOUNTS, DEV_PASSWORD, devAuthEnabled } from "@/adapters/devAuth";
import { requestAuth } from "@/adapters/supabase";
import { confirmationNotice, SIGNED_IN_PATH } from "@/domain/auth";
import { AuthForm } from "../../auth/AuthForm";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  if (await (await requestAuth()).session()) redirect(SIGNED_IN_PATH);
  return (
    <>
      <p className="font-mono text-xs tracking-wide text-primary">WELCOME BACK</p>
      <h1 className="font-heading text-4xl leading-tight font-normal">Your next move starts here.</h1>
      <p className="text-lg text-muted-foreground">Log in to keep your lease research together.</p>
      {devAuthEnabled() && (
        <p className="rounded-md border border-border bg-rose px-4 py-3 text-sm">
          Dev login is on. Use {DEV_ACCOUNTS.map((account) => account.email).join(" or ")} with password{" "}
          <code>{DEV_PASSWORD}</code>. Sign up is off.
        </p>
      )}
      <AuthForm mode="sign_in" notice={confirmationNotice(await searchParams)} />
    </>
  );
}
