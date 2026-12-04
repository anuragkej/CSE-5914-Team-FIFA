import { ResetForm } from "@/app/auth/ResetForm";
import { UpdatePasswordForm } from "@/app/product/UpdatePasswordForm";
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const query = await searchParams;
  return (
    <>
      <h1 className="font-heading text-4xl">Reset your password</h1>
      {query.recovery === "1" ? <UpdatePasswordForm /> : <ResetForm />}
    </>
  );
}
