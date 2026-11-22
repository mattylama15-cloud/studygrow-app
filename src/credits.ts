// Plán a kredity přihlášeného uživatele. Čte se ze Supabase (funkce get_credits
// v supabase/sql/credits.sql); appka si je jen zobrazuje, odečítá je server.

import { useEffect, useState } from 'react';
import { supabase } from './auth/supabase';
import type { Lang } from './types';

export type PlanId = 'free' | 'plus' | 'pro';

export type Credits = {
  plan: PlanId;
  monthly: number;
  used: number;
  remaining: number;
  chat_used: number;
  photos_used: number;
  renews_at: string;          // první den příštího měsíce (YYYY-MM-DD)
  trial_cards_left: number;
  trial_quiz_left: number;
};

export const PLANS: { id: PlanId; price: string | null; credits: number }[] = [
  { id: 'free', price: null, credits: 0 },
  { id: 'plus', price: '5,99 €', credits: 800 },
  { id: 'pro', price: '12,99 €', credits: 3000 },
];

// Jedna sdílená kopie pro celou appku — kolečko na Domů, chat i Nastavení
// ukazují vždy stejné číslo.
let current: Credits | null = null;
const listeners = new Set<(c: Credits | null) => void>();

export async function refreshCredits(): Promise<Credits | null> {
  const { data, error } = await supabase.rpc('get_credits');
  if (!error && data) {
    current = data as Credits;
    listeners.forEach((l) => l(current));
  }
  return current;
}

export function useCredits(): Credits | null {
  const [c, setC] = useState<Credits | null>(current);
  useEffect(() => {
    listeners.add(setC);
    refreshCredits().catch(() => {});
    return () => { listeners.delete(setC); };
  }, []);
  return c;
}

// Zatím bez placení: plán se nastaví hned (dočasná funkce dev_set_plan na serveru).
export async function choosePlan(plan: PlanId) {
  const { error } = await supabase.rpc('dev_set_plan', { _plan: plan });
  if (error) throw error;
  await refreshCredits();
}

// Kolik kreditů zbývá jako podíl 0–1 (u Free podle zbývající zkušební verze).
export function remainingFraction(c: Credits | null): number {
  if (!c) return 0;
  if (c.plan === 'free' || c.monthly <= 0) return (c.trial_cards_left + c.trial_quiz_left) / 2;
  return Math.max(0, Math.min(1, c.remaining / c.monthly));
}

const LOCALES: Record<Lang, string> = { cs: 'cs-CZ', en: 'en-GB', de: 'de-DE', es: 'es-ES' };
export function formatRenewDate(iso: string, lang: Lang): string {
  try { return new Date(iso + 'T12:00:00').toLocaleDateString(LOCALES[lang], { day: 'numeric', month: 'long' }); }
  catch { return iso; }
}

// Čeština má 3 tvary (1 kredit / 2–4 kredity / 5 kreditů), ostatní jazyky 2.
export function creditsKey(n: number): 'credits.n1' | 'credits.n2' | 'credits.n5' {
  if (n === 1) return 'credits.n1';
  if (n >= 2 && n <= 4) return 'credits.n2';
  return 'credits.n5';
}
