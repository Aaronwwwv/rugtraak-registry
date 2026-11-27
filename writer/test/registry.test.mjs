import { test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { Keypair, PublicKey } from '@solana/web3.js';
import bs58 from 'bs58';
import { DISC, encodeAttestMint, canonicalJson, pdas, decodeMintRecord, bytesToHex } from '../../shared/registry.mjs';
import { qualifies, buildEvidence, evidenceHash, toArgs, DURATION_COLUMN } from '../evidence.mjs';

const disc = (s) => Array.from(crypto.createHash('sha256').update(s).digest().subarray(0, 8));

test('discriminators match sha256 of the Anchor names', () => {
  for (const ixName of ['initialize', 'attest_mint', 'flag_wallet', 'link_wallet', 'revoke_mint']) assert.deepEqual(DISC[ixName], disc(`global:${ixName}`));
  for (const acc of ['Registry', 'MintRecord', 'WalletRecord', 'Link']) assert.deepEqual(DISC[acc], disc(`account:${acc}`));
});

test('canonical JSON sorts keys at every level', () => {
  assert.equal(canonicalJson({ b: 1, a: { d: [2, { z: 1, y: 2 }], c: null } }), '{"a":{"c":null,"d":[2,{"y":2,"z":1}]},"b":1}');
});

const sig = bs58.encode(Uint8Array.from({ length: 64 }, (_, i) => i + 1));
const row = { ca: Keypair.generate().publicKey.toBase58(), rugger: 'Bundle 15', date_creation: '2026-10-20', nom_token: 'TEST', mcap_alerte: 5123.4, mcap_au_rug: 3600, tx_alerte: sig, ath_mcap: 9000, [DURATION_COLUMN]: 42, verif: { mcap_alerte: { status: 'verifie' } } };

test('only rows with a known death time qualify', () => {
  assert.equal(qualifies(row), true);
  assert.equal(qualifies({ ...row, [DURATION_COLUMN]: null }), false); // 72 h cap: maybe still alive
  assert.equal(qualifies({ ...row, tx_alerte: null }), false);
});

test('evidence hash is stable when key order changes (jsonb round trip)', () => {
  const ev = buildEvidence(row, 'So11111111111111111111111111111111111111112');
  const shuffled = Object.fromEntries(Object.entries(ev).reverse());
  assert.equal(evidenceHash(ev), evidenceHash(shuffled));
  assert.equal(ev.alert_mcap_usd, 5123);
});

test('attest_mint data has the size the program expects and decodes back', () => {
  const ev = buildEvidence(row, null);
  const a = toArgs(ev);
  const data = encodeAttestMint(row.ca, a);
  assert.equal(data.length, 8 + 32 + 1 + 8 * 3 + 4 + 64 + 32 + 32);
  // Build a MintRecord account image from the same fields and decode it.
  const acc = new Uint8Array(8 + 32 + 1 + 24 + 4 + 64 + 32 + 32 + 8 + 4 + 1 + 32 + 1);
  acc.set(DISC.MintRecord, 0);
  acc.set(data.subarray(8), 8); // mint + args share the record's first fields in the same order
  const rec = decodeMintRecord(acc);
  assert.equal(rec.mint, row.ca);
  assert.equal(rec.alertMcapUsd, 5123);
  assert.equal(rec.minutesToDeath, 42);
  assert.equal(rec.alertTx, sig);
  assert.equal(rec.evidenceHashHex, a.evidenceHashHex);
});

test('PDAs are deterministic and distinct', () => {
  const P = pdas('6ndvdRezkGR6sEf75j8PnAfeJ6ddjwT5PeXfGSuSMM6L');
  const m = Keypair.generate().publicKey;
  assert.ok(P.mint(m).equals(P.mint(m.toBase58())));
  assert.ok(!P.mint(m).equals(P.wallet(m)));
  assert.ok(P.registry() instanceof PublicKey);
});
