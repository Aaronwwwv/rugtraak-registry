// Devnet checks of the program's guards, run against the deployed program. Apart from a 0.005 SOL
// transfer that funds a throwaway key, every transaction below must be rejected by the program.
//   1. a key that is not the authority cannot attest
//   2. an already recorded mint cannot be attested again (records are never overwritten)
//   3. a second initialize is refused (the registry exists)
import { Connection, Keypair, PublicKey, Transaction, sendAndConfirmTransaction, SystemProgram } from '@solana/web3.js';
import { PROGRAM_ID, DEVNET_RPC, loadAuthority } from './config.mjs';
import { pdas, ixAttestMint, ixInitialize, discFilter, decodeMintRecord } from '../shared/registry.mjs';

const conn = new Connection(DEVNET_RPC, 'confirmed');
const auth = loadAuthority();
const args = { rule: 0, alertMcapUsd: 1, athMcapUsd: 1, rugThresholdUsd: 1, minutesToDeath: 1, alertTx: null, evidenceHashHex: '00'.repeat(32), groupTagHex: '00'.repeat(32) };
let pass = 0, fail = 0;

async function mustFail(label, tx, signers, expect) {
  try {
    await sendAndConfirmTransaction(conn, tx, signers, { skipPreflight: false });
    fail++; console.log(`FAIL ${label}: transaction was accepted`);
  } catch (e) {
    const logs = (e.logs || []).join(' ') + ' ' + e.message;
    if (expect.some((x) => logs.includes(x))) { pass++; console.log(`pass ${label}`); }
    else { fail++; console.log(`FAIL ${label}: rejected for another reason: ${logs.slice(0, 300)}`); }
  }
}

// 1. Stranger: a fresh keypair funded by the authority with just enough for fees and rent.
const stranger = Keypair.generate();
await sendAndConfirmTransaction(conn, new Transaction().add(SystemProgram.transfer({ fromPubkey: auth.publicKey, toPubkey: stranger.publicKey, lamports: 5_000_000 })), [auth]);
await mustFail('non-authority attest is rejected', new Transaction().add(ixAttestMint(PROGRAM_ID, stranger.publicKey, Keypair.generate().publicKey, args)), [stranger], ['NotAuthority', '0x1770']);

// 2. Duplicate: pick a mint already in the registry.
const recs = await conn.getProgramAccounts(new PublicKey(PROGRAM_ID), { filters: [discFilter('MintRecord')] });
if (recs.length) {
  const existing = decodeMintRecord(recs[0].account.data).mint;
  await mustFail('duplicate attest is rejected', new Transaction().add(ixAttestMint(PROGRAM_ID, auth.publicKey, existing, args)), [auth], ['already in use']);
} else console.log('skip duplicate check: registry is empty, run attest.mjs first');

// 3. Second initialize.
await mustFail('second initialize is rejected', new Transaction().add(ixInitialize(PROGRAM_ID, auth.publicKey)), [auth], ['already in use']);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
