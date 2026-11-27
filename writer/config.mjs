import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Keypair } from '@solana/web3.js';

const here = path.dirname(fileURLToPath(import.meta.url));

// Deployed program (devnet). Overridable for a redeploy: REGISTRY_PROGRAM_ID=...
export const PROGRAM_ID = process.env.REGISTRY_PROGRAM_ID || '6ndvdRezkGR6sEf75j8PnAfeJ6ddjwT5PeXfGSuSMM6L';
// Public endpoints by default: no API key, nothing secret in this file.
export const DEVNET_RPC = process.env.DEVNET_RPC || 'https://api.devnet.solana.com';
export const MAINNET_RPC = process.env.MAINNET_RPC || 'https://api.mainnet-beta.solana.com';
export const KEY_PATH = process.env.AUTHORITY_KEYPAIR || path.join(here, '.keys', 'authority.json');

export function loadAuthority() {
  if (!fs.existsSync(KEY_PATH)) throw new Error(`No authority keypair at ${KEY_PATH}. Run: npm run keygen`);
  return Keypair.fromSecretKey(Uint8Array.from(JSON.parse(fs.readFileSync(KEY_PATH, 'utf8'))));
}

/** Reads KEY=VALUE lines from an env file without printing anything and without touching process.env. */
export function readEnvFile(file) {
  const out = {};
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m) out[m[1]] = m[2].replace(/^['"]|['"]$/g, '');
  }
  return out;
}

export function arg(name, fallback = null) {
  const i = process.argv.indexOf(`--${name}`);
  if (i === -1) return fallback;
  const v = process.argv[i + 1];
  return v === undefined || v.startsWith('--') ? true : v;
}
