-- ==========================================================================
-- Sapiora — plány, kredity a strop útraty za AI
-- Spusť v SQL Editoru Supabase (Dashboard -> SQL -> New query -> vložit -> Run).
-- Je bezpečné spustit víckrát.
--
-- Kdo co smí:
--  • Uživatel si smí jen PŘEČÍST svůj plán a spotřebu (funkce get_credits).
--  • Zapisovat (odečítat kredity, měnit plán) smí jen server — Edge Function `ai`
--    a později platby — přes service_role klíč. Z appky se kredity přidat nedají.
-- ==========================================================================

-- 1) PLÁNY ----------------------------------------------------------------
create table if not exists public.plans (
  id            text primary key,          -- 'free' | 'plus' | 'pro'
  monthly       int  not null,              -- kreditů za měsíc (free = 0, má jen zkušební verzi)
  chat_max      int,                        -- max zpráv v chatu za měsíc (null = jen podle kreditů)
  photo_max     int,                        -- max fotek za měsíc (null = jen podle kreditů)
  price_eur     numeric(6,2) not null
);

insert into public.plans (id, monthly, chat_max, photo_max, price_eur) values
  ('free',    0,    0,    0,    0.00),
  ('plus',  800, null, null,    5.99),
  ('pro',  3000, null, null,   12.99)
on conflict (id) do update set monthly = excluded.monthly, chat_max = excluded.chat_max,
  photo_max = excluded.photo_max, price_eur = excluded.price_eur;

-- Cena akcí v kreditech (podle ní se odečítá; server navíc nikdy nestrhne méně,
-- než kolik akce skutečně stála v tokenech — viz Edge Function).
create table if not exists public.action_costs (
  action  text primary key,                 -- 'chat' | 'cards' | 'quiz' | 'photo' | 'summary' | 'explain' | 'plan' | 'check'
  credits int  not null
);
insert into public.action_costs (action, credits) values
  ('chat', 1), ('explain', 1), ('cards', 3), ('quiz', 3), ('summary', 3), ('plan', 3), ('check', 3), ('photo', 5)
on conflict (action) do update set credits = excluded.credits;

-- 2) PŘEDPLATNÉ UŽIVATELE (zapisuje jen server / platby) ----------------------
create table if not exists public.subscriptions (
  user_id     uuid primary key references auth.users(id) on delete cascade,
  plan        text not null default 'free' references public.plans(id),
  renews_at   timestamptz,                  -- konec aktuálního placeného období (null = free)
  updated_at  timestamptz not null default now()
);

-- 3) SPOTŘEBA ZA MĚSÍC (zapisuje jen server) ---------------------------------
create table if not exists public.usage (
  user_id      uuid not null references auth.users(id) on delete cascade,
  period       date not null,               -- první den měsíce
  credits_used int  not null default 0,
  chat_used    int  not null default 0,
  photos_used  int  not null default 0,
  cost_usd     numeric(10,5) not null default 0,  -- skutečná cena u Anthropicu (pro kontrolu marže)
  primary key (user_id, period)
);

-- 4) ZKUŠEBNÍ VERZE ZDARMA: 1× kartičky (max 5) + 1× test ---------------------
create table if not exists public.free_trial (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  cards_used int not null default 0,
  quiz_used  int not null default 0
);

-- 5) DENNÍ ÚTRATA ZA AI CELKEM (strop proti zkrachování) ----------------------
create table if not exists public.ai_spend_daily (
  day      date primary key,
  cost_usd numeric(10,5) not null default 0
);

-- RLS: zapnout všude. Uživatel smí číst jen svoje řádky; zápis jen service_role
-- (ten RLS obchází), takže pro insert/update/delete žádná pravidla nejsou.
alter table public.plans          enable row level security;
alter table public.action_costs   enable row level security;
alter table public.subscriptions  enable row level security;
alter table public.usage          enable row level security;
alter table public.free_trial     enable row level security;
alter table public.ai_spend_daily enable row level security;

drop policy if exists plans_read on public.plans;
create policy plans_read on public.plans for select using (true);
drop policy if exists action_costs_read on public.action_costs;
create policy action_costs_read on public.action_costs for select using (true);
drop policy if exists subscriptions_read on public.subscriptions;
create policy subscriptions_read on public.subscriptions for select using (user_id = auth.uid());
drop policy if exists usage_read on public.usage;
create policy usage_read on public.usage for select using (user_id = auth.uid());
drop policy if exists free_trial_read on public.free_trial;
create policy free_trial_read on public.free_trial for select using (user_id = auth.uid());
-- ai_spend_daily: žádné pravidlo → uživatelé ji nevidí vůbec.

-- 6) PŘEHLED PRO APPKU: kolik mám kreditů (kolečko, obrazovka Plán a kredity) ---
create or replace function public.get_credits()
returns json
language sql
stable
security definer
set search_path = public
as $$
  with s as (
    select coalesce(sub.plan, 'free') as plan,
           case when sub.renews_at is not null and sub.renews_at < now() then 'free' else coalesce(sub.plan, 'free') end as active_plan,
           sub.renews_at
    from (select auth.uid() as uid) me
    left join public.subscriptions sub on sub.user_id = me.uid
  ),
  u as (
    select coalesce(credits_used, 0) as credits_used, coalesce(chat_used, 0) as chat_used, coalesce(photos_used, 0) as photos_used
    from (select 1) one
    left join public.usage us on us.user_id = auth.uid() and us.period = date_trunc('month', now())::date
  ),
  t as (
    select coalesce(cards_used, 0) as cards_used, coalesce(quiz_used, 0) as quiz_used
    from (select 1) one left join public.free_trial ft on ft.user_id = auth.uid()
  )
  select json_build_object(
    'plan', s.active_plan,
    'monthly', p.monthly,
    'used', u.credits_used,
    'remaining', greatest(p.monthly - u.credits_used, 0),
    'chat_used', u.chat_used, 'chat_max', p.chat_max,
    'photos_used', u.photos_used, 'photo_max', p.photo_max,
    'renews_at', (date_trunc('month', now()) + interval '1 month')::date,
    'subscription_renews_at', s.renews_at,
    'trial_cards_left', greatest(1 - t.cards_used, 0),
    'trial_quiz_left', greatest(1 - t.quiz_used, 0)
  )
  from s cross join u cross join t join public.plans p on p.id = s.active_plan;
$$;

revoke all on function public.get_credits() from public, anon;
grant execute on function public.get_credits() to authenticated;

-- 7) REZERVACE KREDITŮ — volá jen server (Edge Function `ai`) PŘED dotazem na AI.
--    Kontrola limitu a odečet proběhnou naráz pod zámkem řádku, takže ani dva
--    souběžné dotazy nepřečerpají limit.
create or replace function public.reserve_credits(_user uuid, _action text, _credits int)
returns json
language plpgsql
security definer
set search_path = public
as $$
declare
  per date := date_trunc('month', now())::date;
  pl  public.plans;
  sub public.subscriptions;
  cur public.usage;
  tr  public.free_trial;
  active text;
begin
  select * into sub from public.subscriptions where user_id = _user;
  active := case when sub.plan is null or (sub.renews_at is not null and sub.renews_at < now()) then 'free' else sub.plan end;
  select * into pl from public.plans where id = active;

  -- Zkušební verze zdarma: jen 1× kartičky a 1× test.
  if active = 'free' then
    if _action not in ('cards', 'quiz') then
      return json_build_object('ok', false, 'reason', 'upgrade_required', 'plan', active);
    end if;
    insert into public.free_trial (user_id) values (_user) on conflict do nothing;
    select * into tr from public.free_trial where user_id = _user for update;
    if (_action = 'cards' and tr.cards_used >= 1) or (_action = 'quiz' and tr.quiz_used >= 1) then
      return json_build_object('ok', false, 'reason', 'trial_used', 'plan', active);
    end if;
    update public.free_trial set
      cards_used = cards_used + case when _action = 'cards' then 1 else 0 end,
      quiz_used  = quiz_used  + case when _action = 'quiz'  then 1 else 0 end
    where user_id = _user;
    return json_build_object('ok', true, 'trial', true, 'plan', active);
  end if;

  -- Placený plán: měsíční kredity + případné limity chatu a fotek.
  insert into public.usage (user_id, period) values (_user, per) on conflict do nothing;
  select * into cur from public.usage where user_id = _user and period = per for update;
  if cur.credits_used + _credits > pl.monthly then
    return json_build_object('ok', false, 'reason', 'no_credits', 'plan', active);
  end if;
  if _action = 'chat' and pl.chat_max is not null and cur.chat_used >= pl.chat_max then
    return json_build_object('ok', false, 'reason', 'chat_limit', 'plan', active);
  end if;
  if _action = 'photo' and pl.photo_max is not null and cur.photos_used >= pl.photo_max then
    return json_build_object('ok', false, 'reason', 'photo_limit', 'plan', active);
  end if;
  update public.usage set
    credits_used = credits_used + _credits,
    chat_used    = chat_used + case when _action = 'chat' then 1 else 0 end,
    photos_used  = photos_used + case when _action = 'photo' then 1 else 0 end
  where user_id = _user and period = per;
  return json_build_object('ok', true, 'trial', false, 'plan', active,
    'remaining', pl.monthly - cur.credits_used - _credits);
end;
$$;

-- 8) DOÚČTOVÁNÍ po odpovědi AI: skutečná cena (a případné kredity navíc, když
--    dotaz stál víc tokenů, než pokrývá základní cena akce).
create or replace function public.settle_credits(_user uuid, _extra_credits int, _cost_usd numeric)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare per date := date_trunc('month', now())::date;
begin
  update public.usage set
    credits_used = credits_used + greatest(_extra_credits, 0),
    cost_usd     = cost_usd + _cost_usd
  where user_id = _user and period = per;
  insert into public.ai_spend_daily (day, cost_usd) values (current_date, _cost_usd)
    on conflict (day) do update set cost_usd = public.ai_spend_daily.cost_usd + excluded.cost_usd;
end;
$$;

-- 9) VRÁCENÍ rezervace, když AI selže (uživatel za chybu neplatí).
create or replace function public.refund_credits(_user uuid, _action text, _credits int, _trial boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare per date := date_trunc('month', now())::date;
begin
  if _trial then
    update public.free_trial set
      cards_used = greatest(cards_used - case when _action = 'cards' then 1 else 0 end, 0),
      quiz_used  = greatest(quiz_used  - case when _action = 'quiz'  then 1 else 0 end, 0)
    where user_id = _user;
  else
    update public.usage set
      credits_used = greatest(credits_used - _credits, 0),
      chat_used    = greatest(chat_used - case when _action = 'chat' then 1 else 0 end, 0),
      photos_used  = greatest(photos_used - case when _action = 'photo' then 1 else 0 end, 0)
    where user_id = _user and period = per;
  end if;
end;
$$;

-- Tyhle funkce smí volat JEN server (service_role), nikdy appka.
revoke all on function public.reserve_credits(uuid, text, int) from public, anon, authenticated;
revoke all on function public.settle_credits(uuid, int, numeric) from public, anon, authenticated;
revoke all on function public.refund_credits(uuid, text, int, boolean) from public, anon, authenticated;
grant execute on function public.reserve_credits(uuid, text, int) to service_role;
grant execute on function public.settle_credits(uuid, int, numeric) to service_role;
grant execute on function public.refund_credits(uuid, text, int, boolean) to service_role;

-- 10) DOČASNÉ — jen na testování, dokud nejsou spuštěné platby ------------------
--     Uživatel si plán vybere v appce a hned ho dostane, bez placení.
--     !!! PŘED SPUŠTĚNÍM PLATEB SMAZAT:  drop function public.dev_set_plan(text);
create or replace function public.dev_set_plan(_plan text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  if _plan not in ('free', 'plus', 'pro') then raise exception 'bad_plan'; end if;
  insert into public.subscriptions (user_id, plan, renews_at) values (auth.uid(), _plan, null)
  on conflict (user_id) do update set plan = excluded.plan, renews_at = null, updated_at = now();
end;
$$;
revoke all on function public.dev_set_plan(text) from public, anon;
grant execute on function public.dev_set_plan(text) to authenticated;
