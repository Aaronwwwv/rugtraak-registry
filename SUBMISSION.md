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

Before recording:

- Run `.\scripts\finish.ps1` so the page online is the latest version.
- Open https://rugtraak-registry.pages.dev in Chrome, at 100 % zoom, full screen (F11), and wait until the four figures show 507, 16, 1 min and 95 %.
- Close the other tabs and hide the bookmarks bar.
- Screen: Xbox Game Bar (Win + Alt + R) or OBS, 1920 x 1080, microphone on.
- Phone shots: horizontal, on the tripod, face lit from the front.

Speak calmly, in English. Lines in quotes are what you say.


## 1. Facecam intro (0:00 to 0:15)

Phone, you on camera.

"On pump.fun, some wallets buy a token, and a few minutes later that token is dead. Then the same names come back under a new address. The problem is that, before you buy, there is no shared place where you can check that history and trust what you read."


## 2. The page (0:15 to 0:35)

Screen: the home page, then a slow scroll down to the four figures.

"So I built RUGTRAAK, a watcher that follows these wallets on mainnet. For this hackathon, I put what it found on Solana. Right now there are 507 dead tokens in the registry. Half of them died within one minute of the alert, and 95 percent within an hour."


## 3. A wallet (0:35 to 1:05)

Screen: scroll to the wallets list, then click the first wallet, 3cHs...yQU9.

"Each wallet gets a profile, computed from its records on-chain. This one, for example, bought 279 tokens that all died, and 82 percent of them died less than ten minutes after it bought. On top of that, you can see the same ticker names coming back again and again."

Point at the line "Names that repeat".


## 4. A token (1:05 to 1:40)

Screen: click one of its tokens in the list.

"Now if I open one of these tokens, I get its numbers: the market cap at the alert, the peak, the threshold, and how long it lived. And because every figure comes from a real trade, here is that trade on Solscan, on mainnet."

Open the alert transaction link in a new tab, stay 3 seconds, come back.


## 5. The proof (1:40 to 2:05)

Screen: point at the green badge, then open "Evidence stored in Supabase".

"The full evidence is stored in Supabase, while the program keeps its SHA-256 hash on Solana. When you open a record, the page downloads the evidence and computes the hash again in your browser. It matches the chain, which means the evidence has not changed since it was written. And if you want to check the numbers themselves, the mainnet transaction is right there."


## 6. On Solana (2:05 to 2:25)

Screen: click "record account" and show the Solana Explorer page.

"This is the record account of our Anchor program on devnet. There is one account per token, one per wallet and one per link between them. A record is never overwritten: if one is wrong, it can only be marked as revoked, and it stays visible."


## 7. Facecam outro (2:25 to 2:40)

Phone, you on camera.

"One last thing: a token with no record is not safe for all that, because the watcher only covers the wallets it follows. That's RUGTRAAK Registry. The code is open source, and the page is live. Thanks for watching."
