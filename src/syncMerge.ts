// Čisté funkce synchronizace (bez sítě a úložiště) — dají se testovat samostatně.
import type { AppState } from './types';
import { streakDays } from './utils';

// Co se nahrává: bez citlivých a čistě lokálních věcí a bez fotek z chatu.
export function toSyncable(s: AppState): Partial<AppState> {
  const { apiKey, adminPassHash, geminiKey, ...settings } = s.settings;
  return {
    ...s,
    chat: [],
    settings: settings as AppState['settings'],
    chatThreads: s.chatThreads.map((t) => ({
      ...t,
      messages: t.messages.filter((m) => !m.pending).map(({ images, ...m }) => m),
    })),
  };
}

// Stav ze serveru + lokální nastavení, která se nesynchronizují (API klíč apod.).
export function fromRemote(remote: Partial<AppState>, local: AppState): AppState {
  return {
    ...local,
    ...remote,
    chat: [],
    settings: { ...local.settings, ...(remote.settings ?? {}), apiKey: local.settings.apiKey, geminiKey: local.settings.geminiKey, adminPassHash: local.settings.adminPassHash },
  } as AppState;
}

const activeDaysOf = (s: AppState['stats']) => s.activeDays ?? streakDays(s.streak, s.lastActiveDay);

const stamp = (x: any): number => x?.updatedAt ?? x?.createdAt ?? x?.addedAt ?? x?.ts ?? x?.startedAt ?? 0;

// Sjednotí dva seznamy podle id; při shodě vyhraje novější položka.
function unionById<T extends { id: string }>(a: T[] = [], b: T[] = []): T[] {
  const map = new Map<string, T>();
  for (const x of a) map.set(x.id, x);
  for (const x of b) {
    const prev = map.get(x.id);
    if (!prev || stamp(x) > stamp(prev)) map.set(x.id, x);
  }
  return [...map.values()];
}

// První synchronizace na zařízení: spojí server a telefon tak, aby se nic neztratilo.
export function mergeFirst(remote: Partial<AppState>, local: AppState): AppState {
  const r = fromRemote(remote, local);
  const rs = remote.stats ?? local.stats;
  const ls = local.stats;
  // Jazyk zvolený teď na tomhle zařízení má přednost.
  const lang = local.settings.langChosen ? local.settings.lang : r.settings.lang;
  return {
    ...r,
    decks: unionById(remote.decks, local.decks),
    cards: unionById(remote.cards, local.cards),
    notes: unionById(remote.notes, local.notes),
    sessions: unionById(remote.sessions, local.sessions),
    chatThreads: unionById(remote.chatThreads, local.chatThreads),
    exams: unionById(remote.exams, local.exams),
    tasks: unionById(remote.tasks, local.tasks),
    quizMisses: unionById(remote.quizMisses, local.quizMisses),
    savedQuizzes: unionById(remote.savedQuizzes, local.savedQuizzes),
    notebooks: unionById(remote.notebooks, local.notebooks),
    classrooms: unionById(remote.classrooms, local.classrooms),
    stats: {
      ...rs,
      bestStreak: Math.max(rs.bestStreak, ls.bestStreak),
      activeDays: [...new Set([...activeDaysOf(rs), ...activeDaysOf(ls)])].sort().slice(-60),
      totalFocusMinutes: Math.max(rs.totalFocusMinutes, ls.totalFocusMinutes),
      plantsGrown: Math.max(rs.plantsGrown, ls.plantsGrown),
      reviewsDone: Math.max(rs.reviewsDone, ls.reviewsDone),
      xp: Math.max(rs.xp, ls.xp),
    },
    settings: { ...r.settings, lang, langChosen: local.settings.langChosen || r.settings.langChosen, onboardingDone: true },
  };
}
