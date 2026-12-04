# Extraction accuracy eval (held-out)

24 hand-labeled documents (14 leases, 8 listings, 2 subleases) that are **not** used by any unit test or `sampleDocuments.ts`. Scores the extractor wired in `createPorts()` (today: `RuleBasedExtractor`) plus scam signals from the full `analyze()` pipeline.

```bash
npx vite-node --config vitest.config.ts eval/runExtractionEval.ts --json eval/results.json
```

## Results (2026-12-04, main @ f179f73, RuleBasedExtractor)

| Field | Correct (all docs) | Correct when stated | Missed | Wrong value | Invented |
| --- | --- | --- | --- | --- | --- |
| Address | 100% | 19/19 | 0 | 0 | 0 |
| Bedrooms | 96% | 23/24 | 1 | 0 | 0 |
| Landlord | 96% | 17/18 | 1 | 0 | 0 |
| Monthly rent | 88% | 21/24 | 3 | 0 | 0 |
| Security deposit | 83% | 11/15 | 4 | 0 | 0 |
| Lease term | 83% | 14/18 | 3 | 1 | 0 |

- Fees (amount + cadence): precision 93% (13/14), recall 65% (13/20)
- Risky clauses + payment-app signals: precision 100% (10/10), recall 83% (10/12)
- Scam warning: 4/4 scam listings flagged; 1/20 legitimate docs falsely flagged (per-person rent in a 4BR read as "far below market")
- Every core field right: 16/24 docs. Everything right: 12/24.

Key property: when the extractor is wrong it is almost always **silent** (null), not wrong. Only 1 wrong value across 147 stated fields.

## Failure modes found

1. Rent not found: Craigslist header (`$1,100 / 2br`), written-out words, `1.2k`.
2. Deposit missed: amount >40 chars after "security deposit", stated relative to rent ("one month's rent"), or "send the deposit".
3. Term: `TERM` regex matches across a newline, so a ZIP ending in `01` followed by "Monthly rent" on the next line reads as a **1-month** term (bug). Also misses "twelve (12) months" and date ranges.
4. Fees: dotted fee tables, "pet rent", recurring costs without the words fee/charge, a fee split across two sentences.
5. Clauses: phrasing variants ("shall renew automatically", "will not be responsible for").
6. Landlord: `("Lessor")` defined-term style.
7. Ownership check: 19/24 docs get NO_PARCEL_RECORD because the parcel fixture has 3 addresses.

Caveat: labels and texts were written by one person; n=24 is small. Treat as directional.
