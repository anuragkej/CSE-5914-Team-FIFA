"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { resolveAnalysis } from "@/app/product/resolveAnalysis";
export function ChecklistPanel() {
  const [items, setItems] = useState<string[] | null>(null);
  const [checked, setChecked] = useState<Record<string, boolean>>({});
  const [key, setKey] = useState("");
  const [error, setError] = useState("");
  useEffect(() => {
    void resolveAnalysis()
      .then((a) => {
        const k =
          "leaselens-checklist:" +
          JSON.stringify([a?.terms.address, a?.questions]);
        setKey(k);
        setItems(a?.questions ?? []);
        try {
          setChecked(JSON.parse(localStorage.getItem(k) ?? "{}"));
        } catch {
          setError("Checklist storage could not be read.");
        }
      })
      .catch(() => setItems([]));
  }, []);
  if (items === null) return <p>Loading questions…</p>;
  if (!items.length)
    return (
      <Link href="/analyze/upload">
        Analyze a lease to create your checklist
      </Link>
    );
  return (
    <div className="flex flex-col gap-4">
      <p>
        {items.filter((i) => checked[i]).length} of {items.length} checked
      </p>
      {items.map((item) => (
        <label key={item} className="flex gap-3 rounded-xl border bg-white p-4">
          <input
            type="checkbox"
            checked={checked[item] === true}
            onChange={(e) => {
              const next = { ...checked, [item]: e.target.checked };
              setChecked(next);
              try {
                localStorage.setItem(key, JSON.stringify(next));
              } catch {
                setError("Could not save checklist progress on this device.");
              }
            }}
          />
          {item}
        </label>
      ))}
      {error && <p role="alert">{error}</p>}
      <Link href="/report" className="text-primary">
        Download your report →
      </Link>
    </div>
  );
}
