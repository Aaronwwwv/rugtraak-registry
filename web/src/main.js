import '@fontsource/dm-sans/300.css';
import '@fontsource/dm-sans/400.css';
import '@fontsource/dm-sans/500.css';
import '@fontsource/dm-sans/600.css';
import '@fontsource/jetbrains-mono/400.css';
import './style.css';
import { Connection, PublicKey } from '@solana/web3.js';
import { pdas, decodeRegistry, decodeMintRecord, decodeWalletRecord, decodeLink, discFilter, canonicalJson, RULES } from '../../shared/registry.mjs';
import gsap from 'gsap';
import Lenis from 'lenis';
import { startBlobs } from './blobs.js';
import { startCoin } from './coin.js';
import { startMarquees } from './marquee.js';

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
const usd = (n) => (!n ? 'n/a' : n >= 1e6 ? `$${(n / 1e6).toFixed(2)}M` : n >= 1e4 ? `$${(n / 1e3).toFixed(1)}k` : `$${Math.round(n).toLocaleString('en-US')}`);
const mins = (m) => (m === null || m === undefined ? 'unknown' : m < 1 ? '< 1 min' : m < 60 ? `${Math.round(m)} min` : m < 2880 ? `${(m / 60).toFixed(1)} h` : `${(m / 1440).toFixed(1)} d`);
const pct = (x) => `${Math.round(x * 100)} %`;
const median = (a) => { const s = [...a].sort((x, y) => x - y); const n = s.length; return n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : null; };
const date = (ts) => new Date(ts * 1000).toISOString().slice(0, 16).replace('T', ' ') + ' UTC';
const exDev = (kind, v) => `https://explorer.solana.com/${kind}/${v}?cluster=devnet`;
const solscan = (kind, v) => `https://solscan.io/${kind}/${v}`;
const BUCKETS = [[0, 1, '<1m'], [1, 5, '5m'], [5, 15, '15m'], [15, 60, '1h'], [60, 360, '6h'], [360, Infinity, '6h+']];

startBlobs($('aurora'));
startCoin($('coin'), $('wallets-section'));
startMarquees([...document.querySelectorAll('.marquee')]);
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
let lenis = null;
if (!reduce) {
  lenis = new Lenis({ duration: 1.25, easing: (t) => 1 - Math.pow(1 - t, 4), wheelMultiplier: 0.9 });
  gsap.ticker.add((time) => lenis.raf(time * 1000));
  gsap.ticker.lagSmoothing(0);
}
// Reveal replays: a block leaves the viewport, it resets, so scrolling back to it plays the transition again.
// threshold 0 + margin: a block taller than the screen (all 507 rows) stays visible while any part of it is on screen.
const io = new IntersectionObserver((es) => es.forEach((e) => e.target.classList.toggle('in', e.isIntersecting)), { threshold: 0, rootMargin: '0px 0px -8% 0px' });
document.querySelectorAll('[data-reveal]').forEach((el) => io.observe(el));

$('program').href = exDev('address', PROGRAM_ID);
$('program').innerHTML = `Devnet<span class="pid"> · ${short(PROGRAM_ID)}</span>`;
$('foot-ids').textContent = `Program ${PROGRAM_ID} · Registry ${P.registry().toBase58()}`;

let records = [], links = [], byMint = new Map(), walletsOf = new Map(), mintsOf = new Map(), tickers = new Map();
const evidenceCache = new Map();

async function sha256Hex(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('');
}
const sb = (q) => fetch(`${SB_URL}/rest/v1/${q}`, { headers: { apikey: SB_KEY } }).then((r) => (r.ok ? r.json() : null));

async function evidenceFor(mint) {
  if (!SB_URL || !SB_KEY) return null;
  if (evidenceCache.has(mint)) return evidenceCache.get(mint);
  const rows = await sb(`registry_evidence?mint=eq.${encodeURIComponent(mint)}&select=*`);
  const row = rows?.[0] ?? null;
  if (rows) evidenceCache.set(mint, row);
  return row;
}

function histogram(ms) {
  const c = BUCKETS.map(([a, b]) => ms.filter((m) => m !== null && m >= a && m < b).length);
  const max = Math.max(1, ...c);
  return { counts: c, html: `<div class="hist">${c.map((v) => `<i style="height:${Math.max(4, (v / max) * 100)}%" title="${v}"></i>`).join('')}</div>` };
}
const axis = () => `<div class="hist-axis">${BUCKETS.map((b) => `<span>${b[2]}</span>`).join('')}</div>`;

function profile(wallet) {
  const ms = (mintsOf.get(wallet) ?? []).map((m) => byMint.get(m)).filter(Boolean);
  const minutes = ms.map((r) => r.minutesToDeath).filter((m) => m !== null);
  const peaks = ms.filter((r) => r.athMcapUsd && r.alertMcapUsd).map((r) => r.athMcapUsd / r.alertMcapUsd);
  return { recs: ms, n: ms.length, minutes, med: median(minutes), fast: minutes.length ? minutes.filter((m) => m < 10).length / minutes.length : 0, peak: median(peaks) };
}

async function load() {
  const [regInfo, mintAccs, linkAccs, ev] = await Promise.all([
    conn.getAccountInfo(P.registry()),
    conn.getProgramAccounts(pid, { filters: [discFilter('MintRecord')] }),
    conn.getProgramAccounts(pid, { filters: [discFilter('Link')] }),
    SB_URL && SB_KEY ? sb('registry_evidence?select=mint,ticker:evidence->>ticker&limit=2000').catch(() => null) : null,
  ]);
  for (const r of ev ?? []) if (r.ticker) tickers.set(r.mint, r.ticker);
  records = mintAccs.map((a) => decodeMintRecord(a.account.data)).sort((a, b) => b.attestedAt - a.attestedAt);
  links = linkAccs.map((a) => decodeLink(a.account.data));
  byMint = new Map(records.map((r) => [r.mint, r]));
  for (const l of links) {
    if (!walletsOf.has(l.mint)) walletsOf.set(l.mint, []); walletsOf.get(l.mint).push(l.wallet);
    if (!mintsOf.has(l.wallet)) mintsOf.set(l.wallet, []); mintsOf.get(l.wallet).push(l.mint);
  }
  const reg = regInfo ? decodeRegistry(regInfo.data) : { mintCount: records.length, walletCount: mintsOf.size };
  const minutes = records.filter((r) => !r.revoked).map((r) => r.minutesToDeath).filter((m) => m !== null);
  $('s-mints').textContent = reg.mintCount;
  $('s-wallets').textContent = reg.walletCount;
  $('s-median').textContent = mins(median(minutes));
  $('s-hour').textContent = pct(minutes.filter((m) => m < 60).length / Math.max(1, minutes.length));
  renderWallets();
  renderRows(12);
}

function renderWallets() {
  const ws = [...mintsOf.keys()].map((w) => ({ w, ...profile(w) })).sort((a, b) => b.n - a.n);
  $('w-title').textContent = `${ws.length} wallets`;
  $('wallets').innerHTML = `<div class="wrow whead"><span>Buyer wallet</span><span class="v">Dead tokens</span><span class="v">Median life</span><span class="v">Dead &lt; 10 min</span><span class="v">Median peak</span><span>Time to death${axis()}</span></div>` +
    ws.map((p) => `<div class="wrow" role="listitem" tabindex="0" data-wallet="${esc(p.w)}">
      <span class="addr">${esc(short(p.w))}</span><span class="v">${p.n}</span><span class="v">${mins(p.med)}</span>
      <span class="v hide-m">${pct(p.fast)}</span><span class="v hide-m">${p.peak ? `×${p.peak.toFixed(2)}` : 'n/a'}</span>
      <span class="hide-m">${histogram(p.minutes).html}</span></div>`).join('');
}

function renderRows(limit) {
  const list = records.slice(0, limit);
  $('rows').innerHTML = list.map((r) => {
    const w = walletsOf.get(r.mint)?.[0];
    const t = tickers.get(r.mint);
    return `<tr data-mint="${esc(r.mint)}" tabindex="0">
      <td><span class="tick">${esc(t ?? short(r.mint))}</span>${t ? `<span class="sub">${esc(short(r.mint))}</span>` : ''}${r.revoked ? ' <span class="badge bad">revoked</span>' : ''}</td>
      <td class="num">${usd(r.alertMcapUsd)}</td><td class="num">${usd(r.athMcapUsd)}</td><td class="num">${mins(r.minutesToDeath)}</td>
      <td class="mono">${w ? esc(short(w)) : '<span class="muted">unknown</span>'}</td></tr>`;
  }).join('') || '<tr><td colspan="5" class="muted">No record yet</td></tr>';
  $('more').textContent = limit < records.length ? `All ${records.length}` : 'Fewer';
  $('more').dataset.limit = limit < records.length ? records.length : 12;
}

async function showMint(mint) {
  const rec = byMint.get(mint) ?? (await conn.getAccountInfo(P.mint(mint)).then((i) => (i ? decodeMintRecord(i.data) : null)));
  if (!rec) return showNone(mint);
  const ev = await evidenceFor(mint);
  let check = '<span class="badge info">evidence not reachable</span>';
  if (ev) {
    const h = await sha256Hex(canonicalJson(ev.evidence));
    check = h === rec.evidenceHashHex ? '<span class="badge ok">evidence matches the on-chain hash</span>' : '<span class="badge bad">evidence does not match the on-chain hash</span>';
  }
  const wallets = walletsOf.get(mint) ?? [];
  const tick = ev?.evidence?.ticker ?? tickers.get(mint);
  show(`
    <div class="res-head"><h2><span class="strong">${esc(tick ?? short(mint))}</span></h2>${rec.revoked ? '<span class="badge bad">revoked</span>' : '<span class="badge ok">recorded</span>'} ${check}</div>
    <div class="res-figs">
      <div class="stat"><span class="fig">${usd(rec.alertMcapUsd)}</span><span class="lbl">Market cap at the alert</span></div>
      <div class="stat"><span class="fig">${usd(rec.athMcapUsd)}</span><span class="lbl">Peak after the alert</span></div>
      <div class="stat"><span class="fig">${mins(rec.minutesToDeath)}</span><span class="lbl">Alert to death</span></div>
      <div class="stat"><span class="fig">${usd(rec.rugThresholdUsd)}</span><span class="lbl">Death threshold</span></div>
    </div>
    <dl class="kv">
      <dt>Mint</dt><dd><a href="${solscan('token', mint)}" target="_blank" rel="noopener">${esc(mint)}</a></dd>
      <dt>Buyer wallet</dt><dd>${wallets.length ? wallets.map((w) => `<a href="#${esc(w)}" data-wallet="${esc(w)}">${esc(w)}</a> (${(mintsOf.get(w) ?? []).length} dead tokens)`).join('<br>') : 'unknown'}</dd>
      <dt>Alert transaction</dt><dd>${rec.alertTx ? `<a href="${solscan('tx', rec.alertTx)}" target="_blank" rel="noopener">${esc(short(rec.alertTx))} on mainnet</a>` : 'n/a'}</dd>
      <dt>Rule</dt><dd>${esc(RULES[rec.rule] ?? `rule ${rec.rule}`)}</dd>
      <dt>On Solana</dt><dd><a href="${exDev('address', P.mint(mint).toBase58())}" target="_blank" rel="noopener">record account</a>${ev?.devnet_tx ? ` · <a href="${exDev('tx', ev.devnet_tx)}" target="_blank" rel="noopener">write transaction</a>` : ''} · ${date(rec.attestedAt)}</dd>
      <dt>Evidence hash</dt><dd>${esc(rec.evidenceHashHex)}</dd>
    </dl>
    ${ev ? `<details><summary>Evidence stored in Supabase</summary><pre>${esc(JSON.stringify(ev.evidence, null, 2))}</pre></details>` : ''}`);
}

async function showWallet(wallet) {
  const info = await conn.getAccountInfo(P.wallet(wallet));
  if (!info) return showNone(wallet);
  const w = decodeWalletRecord(info.data);
  const p = profile(wallet);
  show(`
    <div class="res-head"><h2><span class="strong">${esc(short(wallet))}</span></h2><span class="badge bad">bought ${w.linkedMints} tokens that died</span></div>
    <div class="res-figs">
      <div class="stat"><span class="fig">${w.linkedMints}</span><span class="lbl">Dead tokens</span></div>
      <div class="stat"><span class="fig">${mins(p.med)}</span><span class="lbl">Median life after its buy</span></div>
      <div class="stat"><span class="fig">${pct(p.fast)}</span><span class="lbl">Dead in under 10 min</span></div>
      <div class="stat"><span class="fig">${p.peak ? `×${p.peak.toFixed(2)}` : 'n/a'}</span><span class="lbl">Median peak vs alert</span></div>
    </div>
    <div class="big-hist">${histogram(p.minutes).html.replace('class="hist"', 'class="hist" style="height:120px"')}</div>${axis()}
    <dl class="kv" style="margin-top:24px">
      <dt>Address</dt><dd><a href="${solscan('account', wallet)}" target="_blank" rel="noopener">${esc(wallet)}</a></dd>
      ${reused(p.recs)}
      <dt>Seen</dt><dd>${date(w.firstSeen)} to ${date(w.lastSeen)} (registry write times)</dd>
      <dt>Tokens</dt><dd><div class="tokens" id="tok-list">${chips(p.recs.slice(0, 40))}</div>${p.recs.length > 40 ? `<button class="pill ghost" id="tok-more" type="button" style="margin-top:12px">All ${p.recs.length}</button>` : ''}</dd>
    </dl>`);
  $('tok-more')?.addEventListener('click', (e) => { $('tok-list').innerHTML = chips(p.recs); e.currentTarget.remove(); });
}

// Ticker names that repeat across the tokens this wallet bought.
function reused(recs) {
  const c = new Map();
  for (const r of recs) { const t = tickers.get(r.mint); if (t) c.set(t, (c.get(t) ?? 0) + 1); }
  const top = [...c].filter(([, n]) => n > 1).sort((a, b) => b[1] - a[1]).slice(0, 6);
  return top.length ? `<dt>Names that repeat</dt><dd>${top.map(([t, n]) => `${esc(t)} ×${n}`).join(' · ')}</dd>` : '';
}

const chips = (recs) => recs.map((r) => `<a href="#${esc(r.mint)}" data-mint="${esc(r.mint)}">${esc(tickers.get(r.mint) ?? short(r.mint))} · ${mins(r.minutesToDeath)}</a>`).join('');

function showNone(addr) {
  show(`<div class="res-head"><h2><span class="strong">${esc(short(addr))}</span></h2><span class="badge info">no record</span></div>
    <p class="muted">No record for this address. That does not clear it: the watcher only covers the wallets it follows.</p>`);
}
function show(html) { const el = $('result'); el.innerHTML = html; el.classList.remove('hidden'); if (lenis) lenis.scrollTo(el, { offset: -24 }); else el.scrollIntoView({ block: 'start' }); }

async function check(addr) {
  let a;
  try { a = new PublicKey(String(addr).trim()).toBase58(); } catch { return show('<p class="muted">Not a Solana address.</p>'); }
  if (location.hash.slice(1) !== a) history.replaceState(null, '', `#${a}`);
  $('q').value = a;
  if (byMint.has(a) || (await conn.getAccountInfo(P.mint(a)))) return showMint(a);
  return showWallet(a);
}

$('search').addEventListener('submit', (e) => { e.preventDefault(); check($('q').value); });
const pick = (e) => {
  const el = e.target.closest('[data-mint],[data-wallet]');
  if (!el) return;
  e.preventDefault();
  check(el.dataset.mint || el.dataset.wallet);
};
for (const id of ['rows', 'wallets', 'result']) {
  $(id).addEventListener('click', pick);
  $(id).addEventListener('keydown', (e) => { if (e.key === 'Enter') pick(e); });
}
$('more').addEventListener('click', () => renderRows(Number($('more').dataset.limit)));
addEventListener('keydown', (e) => { if (e.key === 'Escape') $('result').classList.add('hidden'); });
addEventListener('hashchange', () => { const h = location.hash.slice(1); if (h) check(h); });

load().then(() => { const h = location.hash.slice(1); if (h) check(h); })
  .catch((e) => { $('rows').innerHTML = `<tr><td colspan="5" class="muted">Devnet read failed: ${esc(e.message)}. Reload in a few seconds.</td></tr>`; });
