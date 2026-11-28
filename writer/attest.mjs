// Reads dead tokens from the RUGTRAAK Supabase table (read-only), stores each evidence object in the public
// registry_evidence table, then writes its hash on devnet (attest_mint, flag_wallet, link_wallet).
//
//   node attest.mjs --env C:\dev\RUGTRAAK\.env --dry-run        list what would be written, writes nothing
//   node attest.mjs --env C:\dev\RUGTRAAK\.env --limit 25       write up to 25 new records
//
// Options: --groups "Bundle 15,B17"  only these watcher groups (default: every group except wallet-tracking
// groups wt_* and CONFLUENCE, which follow snipers, not token creators).
import { Connection, PublicKey, Transaction, sendAndConfirmTransaction } from '@solana/web3.js';
import { PROGRAM_ID, DEVNET_RPC, MAINNET_RPC, loadAuthority, readEnvFile, arg } from './config.mjs';
import { pdas, ixAttestMint, ixFlagWallet, ixLinkWallet } from '../shared/registry.mjs';
import { qualifies, buildEvidence, evidenceHash, toArgs, DURATION_COLUMN } from './evidence.mjs';

const envPath = arg('env');
if (!envPath || envPath === true) { console.error('Missing --env <path to the RUGTRAAK .env>'); process.exit(1); }
const env = readEnvFile(envPath);
const SB_URL = env.SUPABASE_URL;
const SB_KEY = env.SUPABASE_SERVICE_KEY;
if (!SB_URL || !SB_KEY) { console.error('SUPABASE_URL or SUPABASE_SERVICE_KEY missing in that file (values are never printed)'); process.exit(1); }

const DRY = Boolean(arg('dry-run', false));
const LIMIT = Number(arg('limit', 25));
const GROUPS = typeof arg('groups') === 'string' ? arg('groups').split(',').map((s) => s.trim()) : null;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function sb(method, pathQuery, body, extraHeaders = {}) {
  const res = await fetch(`${SB_URL}/rest/v1/${pathQuery}`, {
    method,
    headers: { apikey: SB_KEY, Authorization: `Bearer ${SB_KEY}`, 'Content-Type': 'application/json', ...extraHeaders },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`Supabase ${method} ${pathQuery.split('?')[0]} -> HTTP ${res.status}: ${text.slice(0, 200)}`);
  return text ? JSON.parse(text) : null;
}

async function fetchRows() {
  const select = encodeURIComponent(`ca,rugger,date_creation,nom_token,mcap_alerte,mcap_au_rug,tx_alerte,ath_mcap,"${DURATION_COLUMN}",verif`);
  const rows = [];
  for (let from = 0; ; from += 1000) {
    const page = await sb('GET', `ruggs_aaron?select=${select}&tx_alerte=not.is.null&order=date_creation.desc`, undefined, { Range: `${from}-${from + 999}` });
    rows.push(...page);
    if (page.length < 1000) break;
  }
  return rows;
}

const groupAllowed = (g) => (GROUPS ? GROUPS.includes(g) : !/^wt_/i.test(g) && !/^confluence$/i.test(g));

// Raw JSON-RPC: web3.js v1 rejects version 1 transactions (its schema only knows legacy and 0).
async function buyerOf(sig) {
  for (let i = 0; i < 4; i++) {
    try {
      const res = await fetch(MAINNET_RPC, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'getTransaction',
          params: [sig, { encoding: 'jsonParsed', commitment: 'confirmed', maxSupportedTransactionVersion: 1 }] }),
      });
      if (res.status === 429) throw new Error('rate limited');
      const body = await res.json();
      if (body.error) throw new Error(body.error.message);
      const keys = body.result?.transaction?.message?.accountKeys;
      if (!keys?.length) return null;
      return typeof keys[0] === 'string' ? keys[0] : keys[0].pubkey; // fee payer
    } catch (e) {
      if (i === 3) { console.log(`buyer unknown for ${sig.slice(0, 12)}: ${e.message}`); return null; }
      await sleep(1500 * (i + 1));
    }
  }
  return null;
}

const rows = await fetchRows();
const byGroup = {};
for (const r of rows) {
  const k = r.rugger ?? '(none)';
  byGroup[k] ??= { rows: 0, dead: 0, allowed: groupAllowed(k) };
  byGroup[k].rows++; if (qualifies(r)) byGroup[k].dead++;
}
console.log('Rows with an alert tx, by watcher group (dead = death time known):');
console.table(byGroup);

const candidates = rows.filter((r) => groupAllowed(r.rugger ?? '') && qualifies(r));
const devnet = new Connection(DEVNET_RPC, 'confirmed');
const P = pdas(PROGRAM_ID);
const auth = DRY ? null : loadAuthority();

let written = 0, skipped = 0, failed = 0;
for (const row of candidates) {
  if (written >= LIMIT) break;
  const mint = row.ca;
  try { new PublicKey(mint); } catch { console.log(`skip ${mint}: not a valid address`); continue; }
  if (await devnet.getAccountInfo(P.mint(mint))) { skipped++; continue; }

  const buyer = await buyerOf(row.tx_alerte);
  await sleep(300); // public mainnet RPC: stay polite
  const ev = buildEvidence(row, buyer);
  const hash = evidenceHash(ev);
  if (DRY) {
    console.log(`[dry] ${ev.ticker ?? '?'} ${mint} buyer=${buyer ?? 'unknown'} alert=$${ev.alert_mcap_usd} ath=$${ev.ath_mcap_usd} dead after ${ev.minutes_to_death} min hash=${hash.slice(0, 12)}`);
    written++; continue;
  }
  try {
    // 1. Evidence first, so the page always finds the data behind an on-chain hash.
    await sb('POST', 'registry_evidence?on_conflict=mint', [{ mint, evidence: ev, evidence_hash: hash, buyer_wallet: buyer }],
      { Prefer: 'resolution=ignore-duplicates,return=minimal' });
    // 2. On-chain record (+ wallet record and link when the buyer is known), one transaction.
    const tx = new Transaction().add(ixAttestMint(PROGRAM_ID, auth.publicKey, mint, toArgs(ev)));
    if (buyer) {
      if (!(await devnet.getAccountInfo(P.wallet(buyer)))) tx.add(ixFlagWallet(PROGRAM_ID, auth.publicKey, buyer));
      tx.add(ixLinkWallet(PROGRAM_ID, auth.publicKey, buyer, mint));
    }
    const sig = await sendAndConfirmTransaction(devnet, tx, [auth]);
    await sb('PATCH', `registry_evidence?mint=eq.${mint}`, { devnet_tx: sig, attested_at: new Date().toISOString() }, { Prefer: 'return=minimal' });
    written++;
    console.log(`ok ${ev.ticker ?? '?'} ${mint} https://explorer.solana.com/tx/${sig}?cluster=devnet`);
  } catch (e) {
    failed++;
    console.log(`FAILED ${mint}: ${e.message.split('\n')[0]}`);
  }
}
console.log(`\n${DRY ? 'Would write' : 'Written'}: ${written}. Already on-chain: ${skipped}. Failed: ${failed}. Candidates: ${candidates.length}.`);
