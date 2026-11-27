import '@fontsource/syne/700.css';
import '@fontsource/syne/800.css';
import '@fontsource/dm-sans/400.css';
import '@fontsource/dm-sans/500.css';
import '@fontsource/jetbrains-mono/400.css';
import '@fontsource/jetbrains-mono/500.css';
import './style.css';
import { Connection, PublicKey } from '@solana/web3.js';
import bs58 from 'bs58';
import { pdas, decodeRegistry, decodeMintRecord, decodeWalletRecord, decodeLink, discFilter, canonicalJson, RULES } from '../../shared/registry.mjs';
import { startTopo } from './topo.js';

const PROGRAM_ID = import.meta.env.VITE_PROGRAM_ID || '6ndvdRezkGR6sEf75j8PnAfeJ6ddjwT5PeXfGSuSMM6L';
const RPC = import.meta.env.VITE_DEVNET_RPC || 'https://api.devnet.solana.com';
const SB_URL = import.meta.env.VITE_SUPABASE_URL;
const SB_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY;

const conn = new Connection(RPC, 'confirmed');
const pid = new PublicKey(PROGRAM_ID);
const P = pdas(pid);
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const short = (a) => (a ? `${a.slice(0, 4)}…${a.slice(-4)}` : '');
const usd = (n) => (n ? `$${Math.round(n).toLocaleString('en-US')}` : 'n/a');
const mins = (m) => (m === null ? 'unknown' : m < 60 ? `${m} min` : m < 2880 ? `${(m / 60).toFixed(1)} h` : `${(m / 1440).toFixed(1)} d`);
const date = (ts) => new Date(ts * 1000).toISOString().slice(0, 16).replace('T', ' ') + ' UTC';
const exDev = (kind, v) => `https://explorer.solana.com/${kind}/${v}?cluster=devnet`;
const solscan = (kind, v) => `https://solscan.io/${kind}/${v}`;

startTopo($('topo'));
$('program').href = exDev('address', PROGRAM_ID);
$('program').textContent = `devnet · ${short(PROGRAM_ID)}`;

let records = [];        // decoded MintRecords
let links = [];          // decoded Links
const evidenceCache = new Map();

async function sha256Hex(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('');
}

async function evidenceFor(mint) {
  if (!SB_URL || !SB_KEY) return null;
  if (evidenceCache.has(mint)) return evidenceCache.get(mint);
  const res = await fetch(`${SB_URL}/rest/v1/registry_evidence?mint=eq.${encodeURIComponent(mint)}&select=*`, { headers: { apikey: SB_KEY, Authorization: `Bearer ${SB_KEY}` } });
  const row = res.ok ? (await res.json())[0] ?? null : null;
  evidenceCache.set(mint, row);
  return row;
}

async function load() {
  const [regInfo, mintAccs, linkAccs] = await Promise.all([
    conn.getAccountInfo(P.registry()),
    conn.getProgramAccounts(pid, { filters: [discFilter('MintRecord')] }),
    conn.getProgramAccounts(pid, { filters: [discFilter('Link')] }),
  ]);
  if (regInfo) {
    const r = decodeRegistry(regInfo.data);
    $('s-mints').textContent = r.mintCount; $('s-wallets').textContent = r.walletCount; $('s-links').textContent = r.linkCount;
    $('s-auth').textContent = short(r.authority); $('s-auth').href = exDev('address', r.authority);
  } else {
    $('s-mints').textContent = '0'; $('s-wallets').textContent = '0'; $('s-links').textContent = '0'; $('s-auth').textContent = 'not set';
  }
  records = mintAccs.map((a) => decodeMintRecord(a.account.data)).sort((a, b) => b.attestedAt - a.attestedAt);
  links = linkAccs.map((a) => decodeLink(a.account.data));
  renderRows();
}

function walletsOf(mint) { return links.filter((l) => l.mint === mint).map((l) => l.wallet); }

function renderRows() {
  $('rec-count').textContent = `${records.length} on devnet`;
  if (!records.length) { $('rows').innerHTML = '<tr><td colspan="6" class="muted">No record yet</td></tr>'; return; }
  $('rows').innerHTML = records.map((r) => {
    const w = walletsOf(r.mint)[0];
    return `<tr data-mint="${esc(r.mint)}" tabindex="0">
      <td><span class="tick">${esc(short(r.mint))}</span>${r.revoked ? ' <span class="badge bad">revoked</span>' : ''}</td>
      <td class="num">${usd(r.alertMcapUsd)}</td><td class="num">${usd(r.athMcapUsd)}</td><td class="num">${mins(r.minutesToDeath)}</td>
      <td class="mono">${w ? esc(short(w)) : '<span class="muted">unknown</span>'}</td>
      <td class="mono muted">${date(r.attestedAt).slice(0, 10)}</td></tr>`;
  }).join('');
}

async function showMint(mint) {
  const rec = records.find((r) => r.mint === mint) ?? (await (async () => {
    const info = await conn.getAccountInfo(P.mint(mint));
    return info ? decodeMintRecord(info.data) : null;
  })());
  if (!rec) return showNone(mint);
  const ev = await evidenceFor(mint);
  let check = '<span class="badge info">evidence not loaded</span>';
  if (ev) {
    const h = await sha256Hex(canonicalJson(ev.evidence));
    check = h === rec.evidenceHashHex
      ? '<span class="badge ok">evidence hash matches the chain</span>'
      : '<span class="badge bad">evidence hash does not match</span>';
  }
  const wallets = walletsOf(mint);
  const tick = ev?.evidence?.ticker;
  show(`
    <div class="res-head"><h2>${tick ? esc(tick) + ' · ' : ''}${esc(short(mint))}</h2>
      ${rec.revoked ? '<span class="badge bad">revoked</span>' : '<span class="badge ok">recorded</span>'} ${check}</div>
    <dl class="grid2">
      <dt>Mint</dt><dd><a href="${solscan('token', mint)}" target="_blank" rel="noopener">${esc(mint)}</a></dd>
      <dt>Rule</dt><dd>${esc(RULES[rec.rule] ?? `rule ${rec.rule}`)}</dd>
      <dt>Alert market cap</dt><dd>${usd(rec.alertMcapUsd)}</dd>
      <dt>ATH after alert</dt><dd>${usd(rec.athMcapUsd)}</dd>
      <dt>Death threshold</dt><dd>${usd(rec.rugThresholdUsd)}</dd>
      <dt>Dead after</dt><dd>${mins(rec.minutesToDeath)}</dd>
      <dt>Alert transaction</dt><dd>${rec.alertTx ? `<a href="${solscan('tx', rec.alertTx)}" target="_blank" rel="noopener">${esc(short(rec.alertTx))} (mainnet)</a>` : 'n/a'}</dd>
      <dt>Linked wallets</dt><dd>${wallets.length ? wallets.map((w) => `<a href="#" data-wallet="${esc(w)}">${esc(short(w))}</a>`).join(', ') : 'none'}</dd>
      <dt>Recorded</dt><dd>${date(rec.attestedAt)} · <a href="${exDev('address', P.mint(mint).toBase58())}" target="_blank" rel="noopener">account</a>${ev?.devnet_tx ? ` · <a href="${exDev('tx', ev.devnet_tx)}" target="_blank" rel="noopener">transaction</a>` : ''}</dd>
      <dt>Evidence hash</dt><dd>${esc(rec.evidenceHashHex)}</dd>
    </dl>
    ${ev ? `<details><summary>Evidence (Supabase, hashed on-chain)</summary><pre>${esc(JSON.stringify(ev.evidence, null, 2))}</pre></details>` : ''}`);
}

async function showWallet(wallet) {
  const info = await conn.getAccountInfo(P.wallet(wallet));
  if (!info) return showNone(wallet);
  const w = decodeWalletRecord(info.data);
  const mintsOf = links.filter((l) => l.wallet === wallet).map((l) => l.mint);
  show(`
    <div class="res-head"><h2>Wallet ${esc(short(wallet))}</h2><span class="badge bad">linked to ${w.linkedMints} dead token${w.linkedMints > 1 ? 's' : ''}</span></div>
    <dl class="grid2">
      <dt>Address</dt><dd><a href="${solscan('account', wallet)}" target="_blank" rel="noopener">${esc(wallet)}</a></dd>
      <dt>First seen</dt><dd>${date(w.firstSeen)}</dd>
      <dt>Last seen</dt><dd>${date(w.lastSeen)}</dd>
      <dt>Tokens</dt><dd>${mintsOf.map((m) => `<a href="#" data-mint="${esc(m)}">${esc(short(m))}</a>`).join(', ')}</dd>
    </dl>`);
}

function showNone(addr) {
  show(`<div class="res-head"><h2>${esc(short(addr))}</h2><span class="badge info">no record</span></div>
    <p class="muted">The registry has no record for this address. That says nothing about the token or wallet: the watcher only covers the wallets it tracks.</p>`);
}

function show(html) { const el = $('result'); el.innerHTML = html; el.classList.remove('hidden'); el.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }

async function check(addr) {
  let key;
  try { key = new PublicKey(addr.trim()); } catch { return show('<p class="muted">Not a Solana address.</p>'); }
  const a = key.toBase58();
  history.replaceState(null, '', `#${a}`);
  if (records.some((r) => r.mint === a) || (await conn.getAccountInfo(P.mint(a)))) return showMint(a);
  return showWallet(a);
}

$('search').addEventListener('submit', (e) => { e.preventDefault(); check($('q').value); });
$('rows').addEventListener('click', (e) => { const tr = e.target.closest('tr[data-mint]'); if (tr) { $('q').value = tr.dataset.mint; check(tr.dataset.mint); } });
$('rows').addEventListener('keydown', (e) => { if (e.key === 'Enter') { const tr = e.target.closest('tr[data-mint]'); if (tr) check(tr.dataset.mint); } });
$('result').addEventListener('click', (e) => {
  const a = e.target.closest('a[data-mint], a[data-wallet]');
  if (!a) return;
  e.preventDefault();
  const v = a.dataset.mint || a.dataset.wallet; $('q').value = v; check(v);
});
addEventListener('keydown', (e) => { if (e.key === 'Escape') $('result').classList.add('hidden'); });

load().then(() => { const h = location.hash.slice(1); if (h) { $('q').value = h; check(h); } })
  .catch((e) => { $('rows').innerHTML = `<tr><td colspan="6" class="muted">Devnet read failed: ${esc(e.message)}</td></tr>`; });
void bs58;
