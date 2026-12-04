import Link from "next/link";
import { requestAuth } from "@/adapters/supabase";
import { WorkspaceFrame } from "@/app/journey/WorkspaceFrame";
import { greetingName } from "@/app/journey/reviewFields";
import { DashboardSummary } from "@/app/product/DashboardSummary";
export default async function Page() {
  const session = await (await requestAuth()).session();
  return (
    <WorkspaceFrame active="overview">
      <h1 className="font-heading text-4xl">
        Hi {greetingName(session?.email ?? null)}. Find your fit.
      </h1>
      <p>
        Understand your lease, compare your options, and find housing near Ohio
        State.
      </p>
      <section className="flex flex-wrap gap-4 rounded-xl bg-primary p-7 text-white">
        <Link href="/analyze/upload" className="rounded-md border px-4 py-3">
          Upload a lease →
        </Link>
        <Link href="/analyze/paste" className="rounded-md border px-4 py-3">
          Paste a listing
        </Link>
        <Link href="/recommendations" className="rounded-md border px-4 py-3">
          Find matching listings
        </Link>
      </section>
      <DashboardSummary />
      <Link href="/saved" className="text-primary">
        Open saved reports →
      </Link>
    </WorkspaceFrame>
  );
}
