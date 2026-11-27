// Creates the devnet authority keypair once (writer/.keys/authority.json, git-ignored). Prints the public key only.
import fs from 'node:fs';
import path from 'node:path';
import { Keypair } from '@solana/web3.js';
import { KEY_PATH } from './config.mjs';

if (fs.existsSync(KEY_PATH)) {
  const kp = Keypair.fromSecretKey(Uint8Array.from(JSON.parse(fs.readFileSync(KEY_PATH, 'utf8'))));
  console.log(`Keypair already exists. Public key: ${kp.publicKey.toBase58()}`);
} else {
  fs.mkdirSync(path.dirname(KEY_PATH), { recursive: true });
  const kp = Keypair.generate();
  fs.writeFileSync(KEY_PATH, JSON.stringify(Array.from(kp.secretKey)));
  console.log(`New devnet authority. Public key: ${kp.publicKey.toBase58()}`);
  console.log('Fund it with devnet SOL only. Never reuse it on mainnet.');
}
