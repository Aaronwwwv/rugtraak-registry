# RUGTRAAK Registry

A public Solana record of pump.fun tokens that died minutes after a tracked developer or bundle wallet bought them, with the evidence behind each record.

On devnet today: 507 tokens, 16 buyer wallets. Median time from the alert to death: 1 minute. 95 % died within an hour.

- Program (devnet): `6ndvdRezkGR6sEf75j8PnAfeJ6ddjwT5PeXfGSuSMM6L` ([Explorer](https://explorer.solana.com/address/6ndvdRezkGR6sEf75j8PnAfeJ6ddjwT5PeXfGSuSMM6L?cluster=devnet))
- Registry account (PDA `registry`): `8Aee1ALFWvFp1seJDQAGqe6zkQkB11A77qBuyrEMDi6L`
- Live page: https://rugtraak-registry.pages.dev
- Demo video: VIDEO_URL

![Home](docs/home.jpg)

## The problem

On pump.fun, some wallets launch or bundle-buy a token and let it die within minutes. Before buying, a trader can check the token, but there is no shared, verifiable place that says "this wallet has been involved in N tokens that died right after it bought". Lists that exist are screenshots, Telegram messages or private databases.

## What it does

RUGTRAAK is a watcher I built before the hackathon. It follows groups of Solana wallets (developers that switch wallet at every launch, bundle wallets), decodes their pump.fun and PumpSwap trades on-chain, logs each alert to Supabase and follows the token until it dies (market cap at the alert computed from the transaction, all-time high after the alert, time to death).

During the hackathon I added the part that makes this data public and checkable:

1. **`rug_registry`, an Anchor program on devnet.** One account per dead token (rule, market cap at the alert, ATH, death threshold, minutes to death, signature of the mainnet alert transaction, SHA-256 of the evidence), one per wallet, one per wallet and token pair. Only the registry authority can write. Records are never overwritten: a wrong record can be marked revoked, and it stays readable.
2. **A writer script.** It only reads the watcher's Supabase table (with the service key, which it also needs to write the evidence table), keeps only tokens whose death time is known, finds the wallet that paid for the mainnet alert transaction, stores the evidence JSON in a public Supabase table and writes its hash on devnet.
3. **A verification page.** It reads the registry straight from devnet, fetches the evidence from Supabase, recomputes the SHA-256 in the browser and shows whether it matches the hash stored on-chain. Paste a token or a wallet to check it. Each wallet gets a risk profile computed from its on-chain records: number of dead tokens, median life after its buy, share dead in under 10 minutes, median peak against the alert market cap, distribution of time to death, and ticker names that repeat across the tokens it bought (tickers come from the evidence table, the figures from the on-chain accounts).

A record states an observed pattern under a fixed rule. It is not a claim about anyone's intent.

| Wallet profile | Token record |
|---|---|
| ![Wallet profile](docs/wallet.jpg) | ![Token record](docs/token.jpg) |

## Architecture

```
mainnet (pump.fun / PumpSwap)
   │ trades of tracked wallets
RUGTRAAK watcher (built before, not in this repo) ──► Supabase: ruggs_aaron (private, RLS)
                                                          │ read-only
                                              writer/attest.mjs
                                       ┌──────────┴───────────┐
                    Supabase: registry_evidence          devnet: rug_registry
                    (public read, evidence JSON)          (hash + numbers + links)
                                       └──────────┬───────────┘
                                         web/ (static page)
                                  recomputes sha256, compares with the chain
```

Accounts (all PDAs of the program):

| Seed | Content |
|---|---|
| `registry` | authority, counters |
| `mint`, mint | rule, alert mcap, ATH, threshold, minutes to death, alert tx signature, evidence hash, group tag, revoked flag |
| `wallet`, wallet | number of linked dead tokens, first and last seen |
| `link`, wallet, mint | one per pair, so a pair is never counted twice |

Instructions: `initialize`, `attest_mint`, `flag_wallet`, `link_wallet`, `revoke_mint`.

### Rule used for a record (rule 0)

After the alert, the token's market cap fell to or below the USD threshold captured at the alert (stored in the record), or the token stayed at the pump.fun bonding curve floor. Tokens that reached the watcher's 72-hour safety cap without dying are never recorded.

### Evidence

The evidence object holds the mint, ticker, alert date, mainnet alert transaction, buyer wallet (fee payer of that transaction), market caps, threshold and minutes to death. Its canonical JSON (keys sorted) is hashed with SHA-256. The watcher group name is replaced by an unsalted SHA-256 of it (short labels can be guessed; it only groups records).

## Run it

Requirements: Node 20 or later. The program can be built with Anchor 0.30 or in Solana Playground.

```
npm install
npm test                                   # encoding, discriminators, evidence hash
```

Program:
```
anchor build && anchor deploy --provider.cluster devnet
```
(It was built and deployed with Solana Playground: paste `programs/rug_registry/src/lib.rs` into a new Anchor project. Your deploy gets a new program id: update `declare_id!`, then set `REGISTRY_PROGRAM_ID` for the writer and `VITE_PROGRAM_ID` for the page.)

Supabase: run `supabase/registry_evidence.sql` in the SQL editor.

Writer (devnet keypair only, stored in `writer/.keys/`, git-ignored). It reads the RUGTRAAK watcher's private `ruggs_aaron` table, so it only runs with that project's credentials:
```
npm run keygen -w writer                   # prints the authority public key, fund it with devnet SOL
npm run init -w writer                     # creates the registry, once
node writer/attest.mjs --env <path to a .env with SUPABASE_URL and SUPABASE_SERVICE_KEY> --dry-run
node writer/attest.mjs --env <same> --limit 25
npm run e2e -w writer                      # checks the program's guards on devnet
```

Page:
```
cp web/.env.example web/.env.local         # Supabase URL and publishable key (public by design)
npm run dev -w web
npm run build -w web                       # static files in web/dist
```

## Tests

- `npm test`: discriminators against sha256 of the Anchor names, canonical JSON, evidence hash stable across key order, `attest_mint` encoding size and decode round trip, PDA derivation.
- `npm run e2e -w writer` (devnet): a non-authority key cannot attest, an existing record cannot be attested again, the registry cannot be initialized twice.

## Limits

- The registry lives on devnet; the events it records happened on mainnet. The mainnet transaction signature in each record lets anyone check the original trade.
- A single devnet key held by the watcher's operator writes the records, so the registry is as trustworthy as the watcher's rule and data. Moving to mainnet would need a multisig or several attesters. The evidence and the rule are public so anyone can check a record.
- The buyer wallet is the fee payer of the alert transaction: the wallet that bought, not necessarily the token's creator.
- The hash check proves the evidence has not changed since it was written, not that the numbers are right; the mainnet transaction is there to check them.
- A revoked record stays in a wallet's count.
- The data covers only the wallets the watcher tracks. No record does not mean a token is safe.

## What the data shows

From the 507 records (computed by the page from the devnet accounts):

- One wallet is linked to 279 dead tokens; 82 % of them died less than 10 minutes after its buy.
- The same ticker names come back again and again under new mints (for example `itsmekwek`, checked on Solscan for two different mints).

## Built with

Anchor (Rust), Solana web3.js, Supabase (Postgres, RLS, REST), Vite. The RUGTRAAK watcher was built before the hackathon with AI coding agents; this repository was built during the hackathon the same way.
