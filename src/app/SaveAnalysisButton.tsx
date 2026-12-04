"use client";
import { useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { saveAnalysisAction } from "@/app/savedAnalysisActions";
import { storeLocalReport } from "@/app/product/library";
import type { Analysis } from "@/domain/types";

export function SaveAnalysisButton({ analysis }: { analysis: Analysis }) {
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  async function saveCloud() {
    setBusy(true);
    try {
      const result = await saveAnalysisAction(analysis);
      if (result.kind === "saved") updateSavedUrl(result.id, "account");
      setNote(
        result.kind === "saved"
          ? "Saved to your account."
          : result.kind === "signed_out"
            ? "Log in to save to your account, or save on this device."
            : "Account save failed. Save on this device or try again.",
      );
    } catch {
      setNote("Could not reach account storage. Try again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-3">
        <Button
          onClick={() => {
            try {
              const id = storeLocalReport(analysis);
              updateSavedUrl(id, "device");
              setNote("Saved on this device.");
            } catch {
              setNote(
                "Device storage is full or disabled. Try account storage or download the report.",
              );
            }
          }}
        >
          Save on this device
        </Button>
        <Button
          variant="outline"
          disabled={busy}
          onClick={() => void saveCloud()}
        >
          {busy ? "Saving…" : "Save to account"}
        </Button>
        <Link href="/saved" className="p-2 text-primary">
          Saved reports
        </Link>
      </div>
      <p role="status">{note}</p>
      {note.startsWith("Log in") && (
        <Link href="/login" className="text-primary">
          Log in
        </Link>
      )}
    </div>
  );
}

function updateSavedUrl(id: string, storage: "device" | "account") {
  const url = new URL(window.location.href);
  url.searchParams.set("id", id);
  url.searchParams.set("storage", storage);
  window.history.replaceState(window.history.state, "", url);
}
