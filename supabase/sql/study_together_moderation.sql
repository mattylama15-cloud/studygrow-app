-- ==========================================================================
-- Sapiora — moderace ve Study Together (Apple guideline 1.2)
-- Spusť v SQL Editoru Supabase (Dashboard -> SQL -> New query -> vložit -> Run).
-- Je bezpečné spustit víckrát.
--
--  • Nahlášení zprávy / sdíleného balíčku / poznámky  → tabulka room_reports
--    (uživatel smí jen vložit; číst je smí jen provozovatel v Supabase).
--  • Blokování uživatele → tabulka user_blocks (každý vidí jen svoje bloky).
--  • Zakladatel místnosti smí mazat cizí zprávy a sdílený obsah a odebrat člena;
--    odebraný člen se stejným kódem už nepřipojí (room_bans).
-- ==========================================================================

-- 1) NAHLÁŠENÍ ------------------------------------------------------------
create table if not exists public.room_reports (
  id            uuid primary key default gen_random_uuid(),
  room_id       uuid references public.rooms(id) on delete set null,
  content_type  text not null check (content_type in ('message', 'deck', 'note')),
  content_id    uuid not null,
  reported_user uuid references auth.users(id) on delete set null,
  reporter      uuid not null default auth.uid() references auth.users(id) on delete cascade,
  reason        text not null check (reason in ('harassment', 'inappropriate', 'spam', 'other')),
  content_text  text,                       -- kopie nahlášeného obsahu (vyplní server)
  status        text not null default 'open' check (status in ('open', 'resolved')),
  created_at    timestamptz not null default now()
);
create index if not exists room_reports_status_idx on public.room_reports(status, created_at);

-- Kopii obsahu a autora doplní server podle content_id — appce se nevěří
-- (a obsah zůstane k dispozici, i když ho autor mezitím smaže).
create or replace function public.fill_room_report()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  new.reporter := auth.uid();
  if new.content_type = 'message' then
    select room_id, user_id, left(text, 2000) into new.room_id, new.reported_user, new.content_text
      from public.room_messages where id = new.content_id;
  elsif new.content_type = 'deck' then
    select room_id, shared_by, left(title || E'\n' || cards::text, 5000) into new.room_id, new.reported_user, new.content_text
      from public.room_decks where id = new.content_id;
  else
    select room_id, shared_by, left(title || E'\n' || body, 5000) into new.room_id, new.reported_user, new.content_text
      from public.room_notes where id = new.content_id;
  end if;
  if new.room_id is null or not public.is_room_member(new.room_id) then
    raise exception 'not_found';
  end if;
  return new;
end;
$$;

drop trigger if exists room_reports_fill on public.room_reports;
create trigger room_reports_fill before insert on public.room_reports
  for each row execute function public.fill_room_report();

alter table public.room_reports enable row level security;
drop policy if exists reports_insert on public.room_reports;
create policy reports_insert on public.room_reports
  for insert with check (auth.uid() is not null);
-- Žádné select/update/delete pravidlo → uživatelé nahlášení nečtou; provozovatel je vidí v Table Editoru.

-- 2) BLOKOVÁNÍ ------------------------------------------------------------
create table if not exists public.user_blocks (
  blocker      uuid not null default auth.uid() references auth.users(id) on delete cascade,
  blocked      uuid not null references auth.users(id) on delete cascade,
  blocked_name text not null default '',   -- jméno pro seznam v Nastavení (vidí ho jen ten, kdo blokuje)
  created_at   timestamptz not null default now(),
  primary key (blocker, blocked),
  constraint user_blocks_not_self check (blocker <> blocked),
  constraint user_blocks_name_len check (char_length(blocked_name) <= 40)
);

alter table public.user_blocks enable row level security;
drop policy if exists blocks_select on public.user_blocks;
create policy blocks_select on public.user_blocks for select using (blocker = auth.uid());
drop policy if exists blocks_insert on public.user_blocks;
create policy blocks_insert on public.user_blocks for insert with check (blocker = auth.uid());
drop policy if exists blocks_delete on public.user_blocks;
create policy blocks_delete on public.user_blocks for delete using (blocker = auth.uid());

-- 3) ZAKLADATEL MAŽE CIZÍ OBSAH -------------------------------------------
create or replace function public.is_room_owner(rid uuid)
returns boolean
language sql
security definer
set search_path = public
as $$
  select exists (select 1 from public.rooms where id = rid and owner_id = auth.uid());
$$;

drop policy if exists messages_delete on public.room_messages;
create policy messages_delete on public.room_messages
  for delete using (user_id = auth.uid() or public.is_room_owner(room_id));

drop policy if exists decks_delete on public.room_decks;
create policy decks_delete on public.room_decks
  for delete using (shared_by = auth.uid() or public.is_room_owner(room_id));

drop policy if exists notes_delete on public.room_notes;
create policy notes_delete on public.room_notes
  for delete using (shared_by = auth.uid() or public.is_room_owner(room_id));

-- 4) ODEBRÁNÍ ČLENA + ZÁKAZ NÁVRATU ---------------------------------------
create table if not exists public.room_bans (
  room_id    uuid not null references public.rooms(id) on delete cascade,
  user_id    uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (room_id, user_id)
);
alter table public.room_bans enable row level security;
-- Žádná pravidla → appka tabulku nečte ani nemění; zapisuje jen funkce kick_member.

create or replace function public.kick_member(_room uuid, _user uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_room_owner(_room) then raise exception 'not_owner'; end if;
  if _user = auth.uid() then raise exception 'cannot_kick_self'; end if;
  delete from public.room_members where room_id = _room and user_id = _user;
  insert into public.room_bans (room_id, user_id) values (_room, _user) on conflict do nothing;
end;
$$;
revoke all on function public.kick_member(uuid, uuid) from public, anon;
grant execute on function public.kick_member(uuid, uuid) to authenticated;

-- Připojení kódem odmítne odebrané členy.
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
  if exists (select 1 from public.room_bans where room_id = rid and user_id = auth.uid()) then
    raise exception 'banned';
  end if;
  insert into public.room_members (room_id, user_id, name, emoji)
  values (rid, auth.uid(), left(coalesce(nullif(trim(_name), ''), 'Ty'), 40), coalesce(nullif(_emoji, ''), '👤'))
  on conflict (room_id, user_id) do update set name = excluded.name, emoji = excluded.emoji;
  return rid;
end;
$$;
grant execute on function public.join_room(text, text, text) to authenticated;
