/**
 * Scores the wired TermsExtractor (createPorts().extractor) and the full analyze()
 * pipeline against eval/heldout.ts.
 *
 * Run: npx vite-node --config vitest.config.ts eval/runExtractionEval.ts [--json out.json]
 */
import { writeFileSync } from "node:fs";
import { createPorts } from "@/adapters";
import { analyze } from "@/domain/analyze";
import type { ExtractedTerms } from "@/domain/types";
import { heldout, type LabeledDoc } from "./heldout";

const SCALAR = ["address", "bedrooms", "landlordName", "monthlyRent", "securityDeposit", "leaseTermMonths"] as const;
type Scalar = (typeof SCALAR)[number];

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

function scalarCorrect(field: Scalar, got: ExtractedTerms, doc: LabeledDoc): boolean {
  const want = doc.truth[field];
  const have = got[field];
  if (want === null || have === null) return want === have;
  if (field === "address") return norm(String(have)).startsWith(norm(String(want)));
  if (field === "landlordName") return norm(String(have)) === norm(String(want));
  return have === want;
}

function setScore(want: string[], got: string[]) {
  const pool = [...want];
  let tp = 0;
  for (const g of got) {
    const i = pool.indexOf(g);
    if (i >= 0) {
      tp++;
      pool.splice(i, 1);
    }
  }
  return { tp, fp: got.length - tp, fn: want.length - tp };
}

async function main() {
  const ports = createPorts();
  const fieldStats = Object.fromEntries(SCALAR.map((f) => [f, { correct: 0, stated: 0, statedCorrect: 0, wrongValue: 0, missed: 0, invented: 0 }]));
  const fee = { tp: 0, fp: 0, fn: 0 };
  const clause = { tp: 0, fp: 0, fn: 0 };
  const scam = { tp: 0, fp: 0, fn: 0, tn: 0 };
  const perDoc: unknown[] = [];

  for (const doc of heldout) {
    const terms = await ports.extractor.extract({ text: doc.text });
    const errors: string[] = [];

    for (const f of SCALAR) {
      const s = fieldStats[f];
      const want = doc.truth[f];
      const have = terms[f];
      const ok = scalarCorrect(f, terms, doc);
      if (ok) s.correct++;
      if (want !== null) {
        s.stated++;
        if (ok) s.statedCorrect++;
        else if (have === null) s.missed++;
        else s.wrongValue++;
      } else if (have !== null) s.invented++;
      if (!ok) errors.push(`${f}: want ${JSON.stringify(want)} got ${JSON.stringify(have)}`);
    }

    const fs = setScore(
      doc.truth.fees.map((x) => `${x.amount}/${x.cadence}`),
      terms.fees.map((x) => `${x.amount}/${x.cadence}`),
    );
    fee.tp += fs.tp; fee.fp += fs.fp; fee.fn += fs.fn;
    if (fs.fp || fs.fn) errors.push(`fees: want ${JSON.stringify(doc.truth.fees)} got ${JSON.stringify(terms.fees.map((x) => ({ amount: x.amount, cadence: x.cadence, label: x.label })))}`);

    const cs = setScore([...doc.truth.clauses].sort(), terms.clauses.map((c) => c.topic).sort());
    clause.tp += cs.tp; clause.fp += cs.fp; clause.fn += cs.fn;
    if (cs.fp || cs.fn) errors.push(`clauses: want ${JSON.stringify(doc.truth.clauses)} got ${JSON.stringify(terms.clauses.map((c) => c.topic))}`);

    const analysis = await analyze({ text: doc.text }, ports);
    // Scam-specific signals only; legal-clause "stop" verdicts are a different, correct outcome.
    const SCAM_CODES = ["P2P_PAYMENT_REQUEST", "RENT_FAR_BELOW_MARKET", "OWNERSHIP_MISMATCH"];
    const warned = analysis.flags.some((f) => SCAM_CODES.includes(f.code));
    if (doc.truth.scam && warned) scam.tp++;
    else if (doc.truth.scam) scam.fn++;
    else if (warned) scam.fp++;
    else scam.tn++;

    perDoc.push({
      id: doc.id,
      kind: doc.kind,
      note: doc.note,
      verdict: analysis.verdict.tone,
      flags: analysis.flags.map((f) => f.code),
      errors,
    });
  }

  const pct = (a: number, b: number) => (b === 0 ? "n/a" : `${((100 * a) / b).toFixed(0)}%`);
  const prf = (x: { tp: number; fp: number; fn: number }) => ({
    precision: pct(x.tp, x.tp + x.fp),
    recall: pct(x.tp, x.tp + x.fn),
    ...x,
  });

  const n = heldout.length;
  const docsAllScalarsRight = perDoc.filter((d: any) => !d.errors.some((e: string) => SCALAR.some((f) => e.startsWith(f + ":")))).length;
  const docsPerfect = perDoc.filter((d: any) => d.errors.length === 0).length;

  const summary = {
    documents: n,
    byKind: Object.fromEntries(["lease", "listing", "sublease"].map((k) => [k, heldout.filter((d) => d.kind === k).length])),
    fields: Object.fromEntries(
      SCALAR.map((f) => {
        const s = fieldStats[f];
        return [f, { accuracy: pct(s.correct, n), whenStated: pct(s.statedCorrect, s.stated), stated: s.stated, missed: s.missed, wrongValue: s.wrongValue, invented: s.invented }];
      }),
    ),
    fees: prf(fee),
    clausesAndPaymentSignals: prf(clause),
    scamWarning: { caught: `${scam.tp}/${scam.tp + scam.fn}`, falseAlarms: `${scam.fp}/${scam.fp + scam.tn}` },
    docsAllCoreFieldsRight: `${docsAllScalarsRight}/${n}`,
    docsPerfect: `${docsPerfect}/${n}`,
  };

  console.log(JSON.stringify(summary, null, 2));
  console.log("\nPer-document errors:");
  for (const d of perDoc as any[]) {
    if (d.errors.length) console.log(`\n[${d.id}] (${d.note}) verdict=${d.verdict}\n  - ${d.errors.join("\n  - ")}`);
  }

  const out = process.argv.indexOf("--json");
  if (out > 0) writeFileSync(process.argv[out + 1], JSON.stringify({ summary, perDoc }, null, 2));
}

main();
