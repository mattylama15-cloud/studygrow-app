-- ==========================================================================
-- Sapiora — synchronizace dat uživatele (kartičky, poznámky, plán, chaty, …)
-- Spusť v SQL Editoru Supabase (Dashboard -> SQL -> New query -> vložit -> Run).
-- Je bezpečné spustit víckrát.
--
-- Celý stav appky jednoho uživatele = jeden řádek (JSON). Appka ho při změně
-- nahraje a po přihlášení (třeba po přeinstalaci) stáhne zpátky.
-- ==========================================================================

create table if not exists public.user_state (
  user_id     uuid primary key references auth.users(id) on delete cascade,  -- smazání účtu smaže i data
  data        jsonb not null,
  modified_at bigint not null,            -- čas poslední změny v appce (ms), podle něj se pozná novější verze
  updated_at  timestamptz not null default now(),
  -- pojistka proti zneužití: max ~5 MB na uživatele (běžně ~100–200 kB)
  constraint user_state_size check (octet_length(data::text) < 5000000)
);

alter table public.user_state enable row level security;

-- Každý smí číst, zakládat a měnit JEN svůj řádek. Mazání řeší smazání účtu (cascade).
drop policy if exists user_state_select on public.user_state;
create policy user_state_select on public.user_state
  for select using (user_id = auth.uid());

drop policy if exists user_state_insert on public.user_state;
create policy user_state_insert on public.user_state
  for insert with check (user_id = auth.uid());

drop policy if exists user_state_update on public.user_state;
create policy user_state_update on public.user_state
  for update using (user_id = auth.uid()) with check (user_id = auth.uid());
