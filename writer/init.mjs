// Creates the registry account and makes the writer keypair its authority. Run once after deploy.
import { Connection, Transaction, sendAndConfirmTransaction } from '@solana/web3.js';
import { PROGRAM_ID, DEVNET_RPC, loadAuthority } from './config.mjs';
import { ixInitialize, pdas, decodeRegistry } from '../shared/registry.mjs';

const conn = new Connection(DEVNET_RPC, 'confirmed');
const auth = loadAuthority();
const registry = pdas(PROGRAM_ID).registry();
const existing = await conn.getAccountInfo(registry);
if (existing) {
  const r = decodeRegistry(existing.data);
  console.log(`Registry already initialized at ${registry.toBase58()}, authority ${r.authority}`);
  process.exit(r.authority === auth.publicKey.toBase58() ? 0 : 1);
}
const sig = await sendAndConfirmTransaction(conn, new Transaction().add(ixInitialize(PROGRAM_ID, auth.publicKey)), [auth]);
console.log(`Registry ${registry.toBase58()} initialized. Authority ${auth.publicKey.toBase58()}`);
console.log(`https://explorer.solana.com/tx/${sig}?cluster=devnet`);
