"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { sampleDocuments } from "@/adapters/mock/sampleDocuments";
import { readLeaseFile } from "@/app/product/readLeaseFile";
import { browserDraftStore, saveDraft } from "./draft";

export function UploadPanel() {
  const router = useRouter();
  const picker = useRef<HTMLInputElement>(null);
  const busy = useRef(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [password, setPassword] = useState("");
  const [filename, setFilename] = useState("");
  const [dragging, setDragging] = useState(false);

  async function open(file?: File) {
    if (!file || busy.current) return;
    busy.current = true;
    setPending(true);
    setError("");
    setFilename(file.name);
    try {
      const text = await readLeaseFile(file, password || undefined);
      saveDraft(browserDraftStore(), { text });
      router.push("/analyze/review");
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : "Could not read this lease. Try another file or paste the text.",
      );
    } finally {
      busy.current = false;
      setPending(false);
      if (picker.current) picker.current.value = "";
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex gap-3">
        <Button onClick={() => picker.current?.click()} disabled={pending}>
          Upload PDF or text
        </Button>
        <Button
          variant="outline"
          nativeButton={false}
          render={<Link href="/analyze/paste" />}
        >
          Paste lease / listing
        </Button>
      </div>
      <section
        className={`flex flex-col gap-4 rounded-xl border-2 border-dashed bg-white p-8 ${dragging ? "border-primary" : "border-border"}`}
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(event) => {
          event.preventDefault();
          setDragging(false);
          if (event.dataTransfer.files.length !== 1)
            setError("Drop one lease at a time.");
          else void open(event.dataTransfer.files[0]);
        }}
      >
        <h2 className="font-heading text-3xl">Drop your lease here</h2>
        <p>PDF or .txt · Up to 10 MB · Up to 100 PDF pages</p>
        <p className="text-muted-foreground">
          Choose a PDF with selectable text. Review the extracted text before
          analysis.
        </p>
        <label htmlFor="lease-file" className="sr-only">
          Lease document
        </label>
        <input
          ref={picker}
          id="lease-file"
          type="file"
          accept=".pdf,.txt,application/pdf,text/plain"
          className="sr-only"
          onChange={(e) => void open(e.target.files?.[0])}
        />
        <Button onClick={() => picker.current?.click()} disabled={pending}>
          {pending ? "Reading document…" : "Choose a file"}
        </Button>
        <label className="flex max-w-sm flex-col gap-1">
          PDF password (if needed)
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="rounded-md border p-2"
            autoComplete="off"
          />
        </label>
        {filename && <p role="status">{filename}</p>}
        {error && (
          <p role="alert" className="text-destructive">
            {error}
          </p>
        )}
      </section>
      <Button
        variant="outline"
        onClick={() => {
          try {
            saveDraft(browserDraftStore(), { text: sampleDocuments[0].text });
            router.push("/analyze/review?sample=" + sampleDocuments[0].id);
          } catch {
            setError(
              "Browser storage is unavailable. Allow storage and try again.",
            );
          }
        }}
      >
        Try a sample lease
      </Button>
      <Link href="/dashboard" className="text-primary">
        Back to dashboard
      </Link>
    </div>
  );
}
