-- Public evidence table for the RUGTRAAK rug registry.
-- Run once in the Supabase SQL editor (project of RUGTRAAK). Safe to re-run.
-- Anyone can read (the data is public on-chain anyway). Only the service key (the writer script) can write.

create table if not exists public.registry_evidence (
  mint          text primary key,
  evidence      jsonb not null,          -- the exact object whose canonical JSON is hashed on-chain
  evidence_hash text  not null,          -- sha256 hex, also stored in the on-chain MintRecord
  buyer_wallet  text,                    -- fee payer of the mainnet alert transaction, when known
  devnet_tx     text,                    -- signature of the devnet attestation transaction
  attested_at   timestamptz,
  created_at    timestamptz not null default now()
);

alter table public.registry_evidence enable row level security;

-- The RUGTRAAK project revokes default privileges from anon, so read access is granted explicitly.
grant select on table public.registry_evidence to anon, authenticated;
revoke insert, update, delete, truncate on table public.registry_evidence from anon, authenticated;

drop policy if exists "registry evidence is public" on public.registry_evidence;
create policy "registry evidence is public" on public.registry_evidence
  for select to anon, authenticated using (true);
-- No insert/update/delete policy: only the service role (writer script) can write.

notify pgrst, 'reload schema';

-- Check: should return the table with RLS enabled and one select policy.
select c.relname, c.relrowsecurity, p.polname, p.polcmd
from pg_class c left join pg_policy p on p.polrelid = c.oid
where c.relname = 'registry_evidence';
