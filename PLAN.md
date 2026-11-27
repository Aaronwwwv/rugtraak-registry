# Plan (frozen Fri 27 Nov 2026, 19:30 Paris)

Cutoff: Sun 29 Nov 06:00 Paris. Submission repo: this folder, branch `main`, one public GitHub repo.

## Architecture
1. `programs/rug_registry`: Anchor program on devnet. PDAs: `registry` (authority, counters), `mint/<mint>` (one record per dead token: rule, alert mcap, ATH, threshold, minutes to death, mainnet alert tx signature, evidence hash), `wallet/<wallet>`, `link/<wallet>/<mint>`. Append-only, authority-gated, revocable but never deleted.
2. `writer/`: Node script run on the PC. Reads finalized rows from the existing RUGTRAAK Supabase table (read-only), keeps only rows whose death time is known, finds the buyer wallet from the mainnet alert tx, stores the evidence JSON in a public Supabase table, writes its SHA-256 on devnet.
3. `web/`: static page. Reads the registry straight from devnet, fetches the evidence from Supabase, recomputes the hash in the browser and shows whether it matches the chain.
4. `shared/registry.mjs`: borsh encoding, PDAs, decoders, used by writer and page.
5. Source data: RUGTRAAK watcher (built before the hackathon, not part of this repo).

## Demo path (video < 3 min)
1. The problem: tokens bought by tracked dev and bundle wallets that die within minutes.
2. Page: totals, list of records.
3. Click a record: numbers, rule, mainnet alert tx (Solscan), "evidence hash matches the chain".
4. Open the evidence JSON, open the devnet account on Explorer.
5. Paste a wallet: it is linked to N dead tokens.
6. Run `node attest.mjs` live: a new record appears on the page.
7. Paste a random mint: "no record, which says nothing".

## Cut list (drop in this order if late)
Topographic background, wallet page, live attest in the video, e2e script, Supabase evidence (fallback: on-chain only).

## Roles
Aaron: faucet, Supabase SQL, running scripts on the PC, video, form. Claude: everything else.

## Tracks
Main track. Supabase partner track if its requirements fit (to read on the dashboard). No agentic track: no AI does real work here.

## Open questions
Supabase track exact requirements. Whether devnet-only evidence of mainnet events is fine for judges (we say it plainly).
