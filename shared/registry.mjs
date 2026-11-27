// Client for the rug_registry program. Plain borsh encoding, no Anchor client and no IDL needed.
// Shared by the writer (Node) and the web page (browser): no node: imports.
import { PublicKey, SystemProgram, TransactionInstruction } from '@solana/web3.js';
import bs58 from 'bs58';
import { Buffer } from 'buffer';

// Anchor discriminators: first 8 bytes of sha256("global:<ix>") and sha256("account:<Name>").
// Checked against a fresh computation in writer/test/registry.test.mjs.
export const DISC = {
  initialize: [175, 175, 109, 31, 13, 152, 155, 237],
  attest_mint: [160, 58, 135, 242, 241, 139, 164, 227],
  flag_wallet: [234, 219, 233, 152, 83, 29, 198, 23],
  link_wallet: [86, 92, 31, 146, 228, 51, 209, 230],
  revoke_mint: [184, 115, 142, 0, 226, 134, 25, 212],
  Registry: [47, 174, 110, 246, 184, 182, 252, 218],
  MintRecord: [47, 252, 142, 126, 241, 162, 116, 188],
  WalletRecord: [146, 10, 246, 18, 155, 66, 81, 49],
  Link: [90, 57, 179, 207, 13, 91, 161, 190],
};

export const RULES = {
  0: 'Watcher death rule v1: market cap at or below the threshold, or stuck at the bonding curve floor',
  1: 'Manual review of the on-chain history',
};
export const UNKNOWN_MINUTES = 0xffffffff;

const enc = new TextEncoder();
const pk = (x) => (x instanceof PublicKey ? x : new PublicKey(x));

export function pdas(programId) {
  const pid = pk(programId);
  return {
    registry: () => PublicKey.findProgramAddressSync([enc.encode('registry')], pid)[0],
    mint: (mint) => PublicKey.findProgramAddressSync([enc.encode('mint'), pk(mint).toBytes()], pid)[0],
    wallet: (w) => PublicKey.findProgramAddressSync([enc.encode('wallet'), pk(w).toBytes()], pid)[0],
    link: (w, mint) => PublicKey.findProgramAddressSync([enc.encode('link'), pk(w).toBytes(), pk(mint).toBytes()], pid)[0],
  };
}

// ---------- writing ----------
class W {
  constructor() { this.parts = []; }
  bytes(b, len) {
    const a = Uint8Array.from(b);
    if (len !== undefined && a.length !== len) throw new Error(`expected ${len} bytes, got ${a.length}`);
    this.parts.push(a); return this;
  }
  u8(v) { return this.bytes([v & 0xff]); }
  u32(v) { const b = new Uint8Array(4); new DataView(b.buffer).setUint32(0, v >>> 0, true); return this.bytes(b); }
  u64(v) {
    const n = BigInt(v);
    if (n < 0n || n > 0xffffffffffffffffn) throw new Error(`u64 out of range: ${v}`);
    const b = new Uint8Array(8); new DataView(b.buffer).setBigUint64(0, n, true); return this.bytes(b);
  }
  key(k) { return this.bytes(pk(k).toBytes(), 32); }
  done() {
    const out = new Uint8Array(this.parts.reduce((s, p) => s + p.length, 0));
    let o = 0; for (const p of this.parts) { out.set(p, o); o += p.length; }
    return out;
  }
}

export function signatureBytes(sig) {
  if (!sig) return new Uint8Array(64);
  const b = bs58.decode(sig);
  if (b.length !== 64) throw new Error('alert_tx is not a 64-byte signature');
  return b;
}
export const hexToBytes = (h) => Uint8Array.from(h.match(/../g).map((x) => parseInt(x, 16)));
export const bytesToHex = (b) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');

/** Instruction data for attest_mint. `a` uses plain JS values (see writer/attest.mjs). */
export function encodeAttestMint(mint, a) {
  return new W().bytes(DISC.attest_mint).key(mint)
    .u8(a.rule).u64(a.alertMcapUsd).u64(a.athMcapUsd).u64(a.rugThresholdUsd)
    .u32(a.minutesToDeath ?? UNKNOWN_MINUTES)
    .bytes(signatureBytes(a.alertTx), 64)
    .bytes(hexToBytes(a.evidenceHashHex), 32)
    .bytes(hexToBytes(a.groupTagHex), 32)
    .done();
}

const ix = (programId, keys, data) => new TransactionInstruction({ programId: pk(programId), keys, data: Buffer.from(data) });
const w = (pubkey) => ({ pubkey, isSigner: false, isWritable: true });
const r = (pubkey) => ({ pubkey, isSigner: false, isWritable: false });
const s = (pubkey, writable = true) => ({ pubkey, isSigner: true, isWritable: writable });

export function ixInitialize(programId, authority) {
  const P = pdas(programId);
  return ix(programId, [w(P.registry()), s(pk(authority)), r(SystemProgram.programId)], Uint8Array.from(DISC.initialize));
}
export function ixAttestMint(programId, authority, mint, args) {
  const P = pdas(programId);
  return ix(programId, [w(P.registry()), w(P.mint(mint)), s(pk(authority)), r(SystemProgram.programId)], encodeAttestMint(mint, args));
}
export function ixFlagWallet(programId, authority, wallet) {
  const P = pdas(programId);
  return ix(programId, [w(P.registry()), w(P.wallet(wallet)), s(pk(authority)), r(SystemProgram.programId)],
    new W().bytes(DISC.flag_wallet).key(wallet).done());
}
export function ixLinkWallet(programId, authority, wallet, mint) {
  const P = pdas(programId);
  return ix(programId, [w(P.registry()), w(P.wallet(wallet)), w(P.mint(mint)), w(P.link(wallet, mint)), s(pk(authority)), r(SystemProgram.programId)],
    new W().bytes(DISC.link_wallet).key(wallet).key(mint).done());
}
export function ixRevokeMint(programId, authority, mint, reasonHashHex) {
  const P = pdas(programId);
  return ix(programId, [r(P.registry()), w(P.mint(mint)), s(pk(authority), false)],
    new W().bytes(DISC.revoke_mint).key(mint).bytes(hexToBytes(reasonHashHex), 32).done());
}

// ---------- reading ----------
class R {
  constructor(data) { this.b = Uint8Array.from(data); this.v = new DataView(this.b.buffer); this.o = 0; }
  disc(expected, name) {
    const d = this.b.slice(0, 8);
    if (!expected.every((x, i) => x === d[i])) throw new Error(`not a ${name} account`);
    this.o = 8; return this;
  }
  bytes(n) { const x = this.b.slice(this.o, this.o + n); this.o += n; return x; }
  key() { return new PublicKey(this.bytes(32)).toBase58(); }
  u8() { return this.b[this.o++]; }
  bool() { return this.u8() !== 0; }
  u32() { const x = this.v.getUint32(this.o, true); this.o += 4; return x; }
  u64() { const x = this.v.getBigUint64(this.o, true); this.o += 8; return Number(x); }
  i64() { const x = this.v.getBigInt64(this.o, true); this.o += 8; return Number(x); }
}

export function decodeRegistry(data) {
  const d = new R(data).disc(DISC.Registry, 'Registry');
  return { authority: d.key(), mintCount: d.u64(), walletCount: d.u64(), linkCount: d.u64(), bump: d.u8() };
}
export function decodeMintRecord(data) {
  const d = new R(data).disc(DISC.MintRecord, 'MintRecord');
  const rec = {
    mint: d.key(), rule: d.u8(), alertMcapUsd: d.u64(), athMcapUsd: d.u64(), rugThresholdUsd: d.u64(),
    minutesToDeath: d.u32(), alertTx: d.bytes(64), evidenceHashHex: bytesToHex(d.bytes(32)), groupTagHex: bytesToHex(d.bytes(32)),
    attestedAt: d.i64(), linkedWallets: d.u32(), revoked: d.bool(), revokeReasonHex: bytesToHex(d.bytes(32)), bump: d.u8(),
  };
  rec.alertTx = rec.alertTx.every((x) => x === 0) ? null : bs58.encode(rec.alertTx);
  if (rec.minutesToDeath === UNKNOWN_MINUTES) rec.minutesToDeath = null;
  return rec;
}
export function decodeWalletRecord(data) {
  const d = new R(data).disc(DISC.WalletRecord, 'WalletRecord');
  return { wallet: d.key(), linkedMints: d.u32(), firstSeen: d.i64(), lastSeen: d.i64(), bump: d.u8() };
}
export function decodeLink(data) {
  const d = new R(data).disc(DISC.Link, 'Link');
  return { wallet: d.key(), mint: d.key(), linkedAt: d.i64(), bump: d.u8() };
}

/** getProgramAccounts filter on the account discriminator (memcmp at offset 0). */
export const discFilter = (name) => ({ memcmp: { offset: 0, bytes: bs58.encode(Uint8Array.from(DISC[name])) } });

// ---------- evidence ----------
/** Deterministic JSON: keys sorted at every level, no spaces. The on-chain hash is sha256 of this string. */
export function canonicalJson(v) {
  if (v === null || typeof v !== 'object') return JSON.stringify(v);
  if (Array.isArray(v)) return `[${v.map(canonicalJson).join(',')}]`;
  return `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${canonicalJson(v[k])}`).join(',')}}`;
}
