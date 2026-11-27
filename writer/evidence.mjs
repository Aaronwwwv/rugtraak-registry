// Turns one RUGTRAAK data row into the evidence object that gets hashed on-chain. Pure functions (tested).
import crypto from 'node:crypto';
import { canonicalJson } from '../shared/registry.mjs';

export const DURATION_COLUMN = 'duree_avant_rug min';
export const sha256Hex = (s) => crypto.createHash('sha256').update(s, 'utf8').digest('hex');

const num = (v) => (v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));

/**
 * A row qualifies only when the death time is known (the watcher's rule fired). Rows finalized at the
 * 72 h safety cap have no duration: the token may still be alive, so they are never attested.
 */
export function qualifies(row) {
  return Boolean(row.ca && row.tx_alerte && num(row.mcap_alerte) > 0 && num(row[DURATION_COLUMN]) !== null && num(row.mcap_au_rug) > 0);
}

export function buildEvidence(row, buyerWallet) {
  const mcapVerif = row.verif && row.verif.mcap_alerte ? row.verif.mcap_alerte.status ?? null : null;
  return {
    schema: 'rugtraak-evidence/1',
    mint: row.ca,
    ticker: row.nom_token ?? null,
    alert_date: row.date_creation ?? null,
    alert_tx: row.tx_alerte,
    buyer_wallet: buyerWallet ?? null,
    group_tag: sha256Hex(`rugtraak-group:${row.rugger}`),
    alert_mcap_usd: Math.round(num(row.mcap_alerte)),
    ath_mcap_usd: num(row.ath_mcap) === null ? null : Math.round(num(row.ath_mcap)),
    rug_threshold_usd: Math.round(num(row.mcap_au_rug)),
    minutes_to_death: Math.round(num(row[DURATION_COLUMN])),
    alert_mcap_check: mcapVerif,
    rule: 0,
  };
}

export const evidenceHash = (ev) => sha256Hex(canonicalJson(ev));

export function toArgs(ev) {
  return {
    rule: ev.rule,
    alertMcapUsd: ev.alert_mcap_usd,
    athMcapUsd: ev.ath_mcap_usd ?? 0,
    rugThresholdUsd: ev.rug_threshold_usd,
    minutesToDeath: ev.minutes_to_death,
    alertTx: ev.alert_tx,
    evidenceHashHex: evidenceHash(ev),
    groupTagHex: ev.group_tag,
  };
}
