"use client";
import { useActionState } from "react";
import { updatePasswordAction } from "@/app/auth/actions";
import { Button } from "@/components/ui/button";
export function UpdatePasswordForm() {
  const [state, action, pending] = useActionState(updatePasswordAction, "");
  return (
    <form action={action} className="flex flex-col gap-4">
      <label>
        New password
        <input
          name="password"
          type="password"
          autoComplete="new-password"
          required
          minLength={8}
          maxLength={128}
          className="mt-2 w-full rounded-md border p-3"
        />
      </label>
      <label>
        Confirm password
        <input
          name="confirm"
          type="password"
          autoComplete="new-password"
          required
          minLength={8}
          maxLength={128}
          className="mt-2 w-full rounded-md border p-3"
        />
      </label>
      <Button type="submit" disabled={pending}>
        {pending ? "Saving…" : "Save new password"}
      </Button>
      <p role="status">{state}</p>
    </form>
  );
}
