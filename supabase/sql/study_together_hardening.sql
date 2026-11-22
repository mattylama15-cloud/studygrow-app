-- ==========================================================================
-- Sapiora — zabezpečení Study Together (doplněk k study_together.sql)
-- Spusť v SQL Editoru Supabase (Dashboard -> SQL -> New query -> vložit -> Run).
-- Je bezpečné spustit víckrát.
--
-- 1) Jméno autora zprávy / sdíleného balíčku / poznámky doplní server sám
--    podle člena místnosti → nikdo se nemůže vydávat za jiného.
-- 2) Do místnosti se dá přidat jen kódem (funkce join_room) nebo jako její
--    zakladatel — ne „zadními vrátky" přes interní id místnosti.
-- 3) Limity délky textů, ať nikdo nepošle obří zprávy.
-- ==========================================================================

-- 1) AUTOR = jméno člena v místnosti --------------------------------------
create or replace function public.set_room_author()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  member_name text;
begin
  select name into member_name from public.room_members
   where room_id = new.room_id and user_id = auth.uid();
  if member_name is null then
    raise exception 'not_a_member';
  end if;
  new.author := member_name;
  return new;
end;
$$;

drop trigger if exists room_messages_author on public.room_messages;
create trigger room_messages_author before insert on public.room_messages
  for each row execute function public.set_room_author();

drop trigger if exists room_decks_author on public.room_decks;
create trigger room_decks_author before insert on public.room_decks
  for each row execute function public.set_room_author();

drop trigger if exists room_notes_author on public.room_notes;
create trigger room_notes_author before insert on public.room_notes
  for each row execute function public.set_room_author();

-- 2) PŘIDÁNÍ DO MÍSTNOSTI: sám sebe smí přidat jen zakladatel místnosti --
--    (ostatní se přidávají kódem přes join_room, která pravidla obchází bezpečně)
drop policy if exists members_insert on public.room_members;
create policy members_insert on public.room_members
  for insert with check (
    user_id = auth.uid()
    and exists (select 1 from public.rooms r where r.id = room_id and r.owner_id = auth.uid())
  );

-- 3) LIMITY DÉLKY (NOT VALID = platí pro nové záznamy, staré nechá být) ----
alter table public.rooms         drop constraint if exists rooms_len;
alter table public.rooms         add  constraint rooms_len
  check (char_length(name) <= 60 and char_length(emoji) <= 16) not valid;

alter table public.room_members  drop constraint if exists room_members_len;
alter table public.room_members  add  constraint room_members_len
  check (char_length(name) <= 40 and char_length(emoji) <= 16) not valid;

alter table public.room_messages drop constraint if exists room_messages_len;
alter table public.room_messages add  constraint room_messages_len
  check (char_length(text) <= 2000) not valid;

alter table public.room_decks    drop constraint if exists room_decks_len;
alter table public.room_decks    add  constraint room_decks_len
  check (char_length(title) <= 120 and pg_column_size(cards) < 500000) not valid;

alter table public.room_notes    drop constraint if exists room_notes_len;
alter table public.room_notes    add  constraint room_notes_len
  check (char_length(title) <= 200 and char_length(body) <= 50000) not valid;
