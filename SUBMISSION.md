# Submission texts (Dev3pack form)

## Project name (max 50)
RUGTRAAK Registry

## One-liner (max 120)
Public Solana registry of pump.fun tokens that died minutes after a tracked wallet bought them, with checkable evidence

## Partner track
Best Solana app using Supabase

## Category
Infrastructure / Dev Tools

## Vibecoded with NoahAI?
No

## When was the project built?
Built before the hackathon and features added during

## Smart Contract / Program Address
6ndvdRezkGR6sEf75j8PnAfeJ6ddjwT5PeXfGSuSMM6L (devnet)

## Description (max 300 words)
On pump.fun, a few wallets launch or bundle-buy tokens that die within minutes, then do it again under a new mint. Before buying, a trader has no shared place to check a wallet's history.

RUGTRAAK is a watcher I built before the hackathon. It follows developer and bundle wallets on mainnet, decodes their pump.fun and PumpSwap buys on-chain, logs every alert to Supabase and tracks each token until it dies.

During the hackathon I added the public, checkable layer:

- rug_registry, an Anchor program on devnet. One account per dead token (market cap at the alert, peak, death threshold, minutes to death, mainnet alert transaction, SHA-256 of the evidence), one per buyer wallet and one per wallet-token link. Only the registry authority writes. Records are never overwritten; a wrong one can be revoked and stays readable.
- A writer script that keeps only tokens whose death time is known, finds the buyer of the mainnet alert transaction, stores the evidence JSON in a public Supabase table (public read through RLS, written once) and writes its hash on devnet.
- A web page that reads the registry from Solana, downloads the evidence from Supabase and recomputes the hash in the browser. Paste a token or a wallet: you get its record, or the wallet's risk profile (dead tokens, median life after its buy, share dead in under 10 minutes, ticker names that repeat).

On devnet today: 507 tokens and 16 buyer wallets. Median time from the alert to death is 1 minute; 95 % died within an hour. One wallet is linked to 279 dead tokens.

A record describes what the watcher observed under a fixed rule, not anyone's intent. No record does not mean a token is safe: the watcher covers only the wallets it follows.

## Tech stack
Rust, Anchor, Solana web3.js, Supabase (Postgres, RLS, REST), Node.js, Vite, JavaScript, Cloudflare Pages

## Links
- Repo: https://github.com/Aaronwwwv/rugtraak-registry
- Live demo: https://rugtraak-registry.pages.dev
- Video: VIDEO_URL

---

# Demo video script (target 2:40, hard limit 3:00)

Record the browser at 1920x1080, with the page already loaded. Speak in English, calmly. Lines in quotes are spoken.

| Time | Screen | Voice |
|---|---|---|
| 0:00-0:15 | Home of the page, cursor still | "On pump.fun, some wallets buy tokens that die within minutes, and the same names keep coming back. There is no shared, checkable place to see that history before you buy." |
| 0:15-0:35 | Scroll slowly to the four figures | "RUGTRAAK, the watcher I built, follows these wallets on mainnet. 507 tokens are now recorded on Solana. Median life after the alert: one minute. 95 percent died within an hour." |
| 0:35-1:05 | Scroll to the wallets list, click the first wallet (3cHs…yQU9) | "Each wallet gets a profile computed from its on-chain records. This one is linked to 279 dead tokens. 82 percent died less than ten minutes after it bought. The same ticker names repeat across the tokens it bought." Point at "Names that repeat". |
| 1:05-1:40 | Click one of its tokens in the list | "Every token has its numbers: market cap at the alert, peak, threshold, time to death, and the mainnet transaction. Here is that trade on Solscan." Open the alert transaction link in a new tab, show it 3 seconds, come back. |
| 1:40-2:05 | Point at the green badge, open "Evidence stored in Supabase" | "The full evidence lives in Supabase. The program stores its SHA-256. The page downloads the evidence and recomputes the hash in your browser: it matches the chain, so the evidence has not changed since it was written. The numbers themselves can be checked against the mainnet transaction." |
| 2:05-2:25 | Click "record account", show Solana Explorer | "This is the record account of our Anchor program on devnet. One account per token, per wallet and per link. Records are never overwritten. A wrong one can only be marked revoked." |
| 2:25-2:40 | Paste a random mint in the search | "A token with no record is not cleared: the watcher only covers the wallets it follows." |

Before recording: close other tabs, hide bookmarks bar, set browser zoom to 100 %, wait for the figures to load.
