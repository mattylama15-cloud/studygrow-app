-- ==========================================================================
-- Sapiora — spolecne studium (rooms + members + messages + shared content)
-- Spust v SQL Editoru Supabase (Dashboard -> SQL -> New query -> vlozit -> Run)
-- Je bezpecne spustit vicekrat, vsechny CREATE maji IF NOT EXISTS.
-- ==========================================================================

-- 1) TABULKY -------------------------------------------------------------

create table if not exists public.rooms (
  id         uuid primary key default gen_random_uuid(),
  code       text not null unique,           -- 6-znakovy sdileny kod
  name       text not null,
  emoji      text not null default '📚',
  owner_id   uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.room_members (
  room_id    uuid not null references public.rooms(id) on delete cascade,
  user_id    uuid not null references auth.users(id) on delete cascade,
  name       text not null,                   -- zobrazovane jmeno v mistnosti (muze se lisit od displayName)
  emoji      text not null default '👤',
  joined_at  timestamptz not null default now(),
  primary key (room_id, user_id)
);

create table if not exists public.room_messages (
  id         uuid primary key default gen_random_uuid(),
  room_id    uuid not null references public.rooms(id) on delete cascade,
  user_id    uuid not null references auth.users(id) on delete cascade,
  author     text not null,                    -- jmeno v case odeslani (pro pripad prejmenovani)
  text       text not null,
  system     boolean not null default false,   -- systemove hlasky (pridani cleneu, sdileni obsahu ...)
  created_at timestamptz not null default now()
);

create table if not exists public.room_decks (
  id         uuid primary key default gen_random_uuid(),
  room_id    uuid not null references public.rooms(id) on delete cascade,
  shared_by  uuid not null references auth.users(id) on delete cascade,
  author     text not null,
  title      text not null,
  emoji      text not null default '📚',
  color      text not null default '#15803D',
  cards      jsonb not null default '[]',      -- [{front, back}, ...]
  created_at timestamptz not null default now()
);

create table if not exists public.room_notes (
  id         uuid primary key default gen_random_uuid(),
  room_id    uuid not null references public.rooms(id) on delete cascade,
  shared_by  uuid not null references auth.users(id) on delete cascade,
  author     text not null,
  title      text not null default '',
  body       text not null default '',
  created_at timestamptz not null default now()
);

-- Indexy pro rychlejsi cteni
create index if not exists rooms_code_idx           on public.rooms(code);
create index if not exists room_messages_room_idx   on public.room_messages(room_id, created_at);
create index if not exists room_decks_room_idx      on public.room_decks(room_id, created_at);
create index if not exists room_notes_room_idx      on public.room_notes(room_id, created_at);

-- 2) POMOCNA FUNKCE — jsem v teto mistnosti? ------------------------------
-- Pouziva se v RLS policies. SECURITY DEFINER, aby si mohla precist
-- room_members i pri restriktivnich RLS.

create or replace function public.is_room_member(rid uuid)
returns boolean
language sql
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.room_members
    where room_id = rid and user_id = auth.uid()
  );
$$;

-- 3) RLS -------------------------------------------------------------

alter table public.rooms          enable row level security;
alter table public.room_members   enable row level security;
alter table public.room_messages  enable row level security;
alter table public.room_decks     enable row level security;
alter table public.room_notes     enable row level security;

-- 3a) ROOMS: kdokoli prihlaseny muze zalozit mistnost. Cist smi kdokoli,
--     kdo je jejim clenem NEBO zna kod (pro join by code jeste pred pridanim).
drop policy if exists rooms_select on public.rooms;
create policy rooms_select on public.rooms
  for select
  using (
    auth.uid() is not null
    and (owner_id = auth.uid() or public.is_room_member(id))
  );

drop policy if exists rooms_insert on public.rooms;
create policy rooms_insert on public.rooms
  for insert
  with check (auth.uid() = owner_id);

drop policy if exists rooms_update on public.rooms;
create policy rooms_update on public.rooms
  for update
  using (owner_id = auth.uid());

drop policy if exists rooms_delete on public.rooms;
create policy rooms_delete on public.rooms
  for delete
  using (owner_id = auth.uid());

-- 3b) ROOM_MEMBERS: cleny smi cist jen clenove teto mistnosti.
--     Pridat sam sebe (join by code) smi kdokoli prihlaseny, kdo ma platny kod
--     (kontrola kodu se resi v public.join_room() RPC).
drop policy if exists members_select on public.room_members;
create policy members_select on public.room_members
  for select
  using (public.is_room_member(room_id) or user_id = auth.uid());

drop policy if exists members_insert on public.room_members;
create policy members_insert on public.room_members
  for insert
  with check (user_id = auth.uid());

drop policy if exists members_delete on public.room_members;
create policy members_delete on public.room_members
  for delete
  using (user_id = auth.uid());

-- 3c) MESSAGES: cist + psat smi jen clenove
drop policy if exists messages_select on public.room_messages;
create policy messages_select on public.room_messages
  for select
  using (public.is_room_member(room_id));

drop policy if exists messages_insert on public.room_messages;
create policy messages_insert on public.room_messages
  for insert
  with check (public.is_room_member(room_id) and user_id = auth.uid());

drop policy if exists messages_delete on public.room_messages;
create policy messages_delete on public.room_messages
  for delete
  using (user_id = auth.uid());

-- 3d) SHARED DECKS + NOTES: cist smi clenove, mazat jen autor sdileni
drop policy if exists decks_select on public.room_decks;
create policy decks_select on public.room_decks
  for select using (public.is_room_member(room_id));

drop policy if exists decks_insert on public.room_decks;
create policy decks_insert on public.room_decks
  for insert with check (public.is_room_member(room_id) and shared_by = auth.uid());

drop policy if exists decks_delete on public.room_decks;
create policy decks_delete on public.room_decks
  for delete using (shared_by = auth.uid());

drop policy if exists notes_select on public.room_notes;
create policy notes_select on public.room_notes
  for select using (public.is_room_member(room_id));

drop policy if exists notes_insert on public.room_notes;
create policy notes_insert on public.room_notes
  for insert with check (public.is_room_member(room_id) and shared_by = auth.uid());

drop policy if exists notes_delete on public.room_notes;
create policy notes_delete on public.room_notes
  for delete using (shared_by = auth.uid());

-- 4) RPC: pripojeni podle kodu -------------------------------------------
-- Zabalene v SECURITY DEFINER, aby si funkce mohla precist rooms i kdyz
-- volajici zatim neni clenem — najdeme podle kodu, pridame ho jako clena.

create or replace function public.join_room(_code text, _name text, _emoji text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  rid uuid;
begin
  if auth.uid() is null then
    raise exception 'not_authenticated';
  end if;
  select id into rid from public.rooms where code = upper(_code);
  if rid is null then
    raise exception 'room_not_found';
  end if;
  insert into public.room_members (room_id, user_id, name, emoji)
  values (rid, auth.uid(), coalesce(nullif(trim(_name), ''), 'Ty'), coalesce(nullif(_emoji, ''), '👤'))
  on conflict (room_id, user_id) do update set name = excluded.name, emoji = excluded.emoji;
  return rid;
end;
$$;

grant execute on function public.join_room(text, text, text) to authenticated;

-- 5) Realtime — nechame Supabase vysilat zmeny -----------------------------
-- Nutne pro live chat a live sdileni.
alter publication supabase_realtime add table public.room_messages;
alter publication supabase_realtime add table public.room_members;
alter publication supabase_realtime add table public.room_decks;
alter publication supabase_realtime add table public.room_notes;
