-- ==========================================================================
-- Sapiora — limit zpráv ve Study Together (proti zaplavení chatu)
-- Spusť v SQL Editoru Supabase (Dashboard -> SQL -> New query -> vložit -> Run).
-- Je bezpečné spustit víckrát.
--
-- Jeden člověk smí poslat nejvýš 20 zpráv za minutu a sdílet nejvýš
-- 10 balíčků / poznámek za minutu. Při překročení server zprávu odmítne.
-- ==========================================================================

create index if not exists room_messages_user_time_idx on public.room_messages(user_id, created_at);
create index if not exists room_decks_user_time_idx    on public.room_decks(shared_by, created_at);
create index if not exists room_notes_user_time_idx    on public.room_notes(shared_by, created_at);

create or replace function public.room_rate_limit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  recent int;
begin
  if tg_table_name = 'room_messages' then
    select count(*) into recent from public.room_messages
     where user_id = auth.uid() and created_at > now() - interval '1 minute';
    if recent >= 20 then raise exception 'rate_limited'; end if;
  else
    select (select count(*) from public.room_decks where shared_by = auth.uid() and created_at > now() - interval '1 minute')
         + (select count(*) from public.room_notes where shared_by = auth.uid() and created_at > now() - interval '1 minute')
      into recent;
    if recent >= 10 then raise exception 'rate_limited'; end if;
  end if;
  return new;
end;
$$;

drop trigger if exists room_messages_rate on public.room_messages;
create trigger room_messages_rate before insert on public.room_messages
  for each row execute function public.room_rate_limit();

drop trigger if exists room_decks_rate on public.room_decks;
create trigger room_decks_rate before insert on public.room_decks
  for each row execute function public.room_rate_limit();

drop trigger if exists room_notes_rate on public.room_notes;
create trigger room_notes_rate before insert on public.room_notes
  for each row execute function public.room_rate_limit();
