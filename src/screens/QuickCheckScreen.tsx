// Rychlá kontrola před hodinou: vybereš poznámku, odhadneš, jak ji umíš,
// odpovíš na 5 otázek za 5 minut a uvidíš odhad vedle skutečnosti
// (spojeno s nápadem „Myslíš, že to umíš?").
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, StyleSheet, Pressable, ScrollView } from 'react-native';
import { Icon as Ionicons } from '../components/Icon';
import { LinearGradient } from 'expo-linear-gradient';
import { colors, spacing, shadow, deckColors } from '../theme';
import { StackHeader, Button, SectionHeader } from '../components/ui';
import { LoadingOverlay } from '../components/LoadingOverlay';
import { useApp } from '../state/AppContext';
import { useNav } from '../navigation/Navigator';
import { useSwipeGuard } from '../navigation/swipe';
import { useQuizVoice } from '../voice/useQuizVoice';
import { useT } from '../i18n';
import { generateQuiz, resolveKey, AIError } from '../ai/client';
import type { GeneratedQuiz } from '../ai/client';
import { relativeDay } from '../utils';

const QUESTIONS = 5;
const SECONDS = 5 * 60;
const GUESSES = [20, 40, 60, 80, 100];

type Phase = 'setup' | 'loading' | 'quiz' | 'result';
type Kind = 'quiz' | 'note' | 'deck';

const shuffle = <T,>(a: T[]): T[] => {
  const b = [...a];
  for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; }
  return b;
};
// 1 / 2–4 / 5+ (čeština); ostatní jazyky mají pro 2 a 5 stejný text
const countKey = (base: string, n: number) => `${base}${n === 1 ? 1 : n >= 2 && n <= 4 ? 2 : 5}`;
const MIN_DECK = 4;

export function QuickCheckScreen() {
  const { state, addDeck, addCards, recordQuizMisses, markActive } = useApp();
  const nav = useNav();
  const { t, lang } = useT();

  const notes = [...state.notes]
    .filter((n) => (n.body || '').trim().length >= 20)
    .sort((a, b) => b.updatedAt - a.updatedAt);

  const quizzes = state.savedQuizzes.filter((q) => q.questions.length > 0);
  const decks = state.decks.map((d) => ({ d, cards: state.cards.filter((c) => c.deckId === d.id) }));
  const [sel, setSel] = useState<{ kind: Kind; id: string } | null>(null);
  const [open, setOpen] = useState<Kind | null>(null);
  const [guess, setGuess] = useState<number | null>(null);
  const [phase, setPhase] = useState<Phase>('setup');
  const [qs, setQs] = useState<GeneratedQuiz[]>([]);
  const [idx, setIdx] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [answers, setAnswers] = useState<(number | null)[]>([]);
  const [left, setLeft] = useState(SECONDS);
  const [err, setErr] = useState<string | null>(null);
  const [deckDone, setDeckDone] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const byVoice = useRef(false); // na další otázku se přejde až po dočtení

  const note = sel?.kind === 'note' ? notes.find((n) => n.id === sel.id) : undefined;
  const label = !sel ? '' : sel.kind === 'quiz'
    ? (quizzes.find((q) => q.id === sel.id)?.title || '')
    : sel.kind === 'note' ? (note?.title?.trim() || t('note.untitled'))
    : (decks.find((x) => x.d.id === sel.id)?.d.title || '');

  // Odpočet 5 minut — po vypršení se kontrola ukončí, nezodpovězené jsou špatně.
  useEffect(() => {
    if (phase !== 'quiz') return;
    timer.current = setInterval(() => setLeft((s) => s - 1), 1000);
    return () => { if (timer.current) clearInterval(timer.current); };
  }, [phase]);
  useEffect(() => {
    if (phase === 'quiz' && left <= 0) finish(answers);
  }, [left]);

  useSwipeGuard({ blocked: phase === 'quiz' || phase === 'loading' });

  const begin = (q: GeneratedQuiz[]) => {
    setQs(q.slice(0, QUESTIONS));
    setAnswers([]);
    setIdx(0);
    setPicked(null);
    setLeft(SECONDS);
    setPhase('quiz');
  };

  const start = async () => {
    setErr(null);
    if (!sel) { setErr(t('quickCheck.pickSource')); return; }
    if (guess == null) { setErr(t('quickCheck.pickGuess')); return; }
    if (sel.kind === 'quiz') {
      const z = quizzes.find((x) => x.id === sel.id);
      if (!z) return;
      begin(shuffle(z.questions).map((x) => ({ question: x.question, options: x.options, answerIndex: x.answerIndex, explanation: x.explanation || '' })));
      return;
    }
    if (sel.kind === 'deck') {
      const cards = decks.find((x) => x.d.id === sel.id)?.cards || [];
      // Otázka = přední strana, možnosti = správná zadní strana + 3 zadní strany jiných kartiček.
      begin(shuffle(cards).slice(0, QUESTIONS).map((c) => {
        const others = shuffle(Array.from(new Set(cards.filter((o) => o.id !== c.id && o.back !== c.back).map((o) => o.back)))).slice(0, 3);
        const opts = shuffle([c.back, ...others]);
        return { question: c.front, options: opts, answerIndex: opts.indexOf(c.back), explanation: '' };
      }));
      return;
    }
    if (!note) return;
    if (!resolveKey(state.settings.apiKey)) { setErr(t('ai.needKey')); return; }
    setPhase('loading');
    try {
      const { questions: q } = await generateQuiz(note.body, QUESTIONS, state.settings.apiKey, state.settings.model);
      if (!q.length) throw new AIError(t('afterClass.err'));
      begin(q);
    } catch (e) {
      setErr(e instanceof AIError ? e.message : t('afterClass.err'));
      setPhase('setup');
    }
  };

  const finish = (all: (number | null)[]) => {
    if (timer.current) clearInterval(timer.current);
    setAnswers(all);
    setPhase('result');
    if (all.some((a) => a != null)) markActive();
    const misses = qs
      .map((q, i) => ({ q, a: all[i] }))
      .filter(({ q, a }) => a !== q.answerIndex)
      .map(({ q }) => ({ question: q.question, correctAnswer: q.options[q.answerIndex] }));
    if (misses.length) recordQuizMisses(misses.map((m) => ({ ...m, source: label || t('quickCheck.title') })));
  };

  const choose = (i: number) => {
    if (picked != null) return;
    setPicked(i);
    // Krátké ukázání správné odpovědi, pak další otázka. Při předčítání se čeká na dočtení.
    if (voice.on) byVoice.current = true; else setTimeout(() => advance(i), 900);
  };
  const advance = (i: number) => {
    const next = [...answers, i];
    if (idx + 1 >= qs.length) { finish(next); return; }
    setAnswers(next);
    setIdx(idx + 1);
    setPicked(null);
  };
  // Vysvětlení se tu neukazuje, proto se ani nečte.
  const plain = (x?: GeneratedQuiz) => (x ? { question: x.question, options: x.options, answerIndex: x.answerIndex } : null);
  const voiceQ = useMemo(() => (phase === 'quiz' ? plain(qs[idx]) : null), [phase, qs, idx]);
  const voice = useQuizVoice({ q: voiceQ, next: plain(qs[idx + 1]), picked, onFeedbackEnd: () => { if (byVoice.current && picked != null) { byVoice.current = false; advance(picked); } } });
  // Předčítání vypnuté uprostřed výsledku → pokračovat jako bez něj.
  useEffect(() => {
    if (voice.on || !byVoice.current || picked == null) return;
    byVoice.current = false;
    const id = setTimeout(() => advance(picked), 900);
    return () => clearTimeout(id);
  }, [voice.on]);

  const makeDeck = () => {
    const wrong = qs.filter((q, i) => answers[i] !== q.answerIndex);
    if (!wrong.length) return;
    const deck = addDeck({
      title: `${label || t('quickCheck.title')} — ${t('quickCheck.deckSuffix')}`,
      subject: t('notes.title'), emoji: '🎯',
      color: deckColors[Math.floor(Math.random() * deckColors.length)],
    });
    addCards(deck.id, wrong.map((q) => ({ front: q.question, back: q.options[q.answerIndex] })));
    setDeckDone(true);
  };

  const mm = `${Math.floor(Math.max(left, 0) / 60)}:${String(Math.max(left, 0) % 60).padStart(2, '0')}`;

  if (phase === 'quiz' && qs[idx]) {
    const q = qs[idx];
    return (
      <View style={{ flex: 1 }}>
        <StackHeader title={t('quickCheck.title')} onBack={() => finish(answers)} right={voice.button} />
        <View style={styles.body}>
          <View style={styles.qTop}>
            <Text style={styles.muted}>{t('quickCheck.question', { n: idx + 1, total: qs.length })}</Text>
            <View style={styles.timer}><Ionicons name="time-outline" size={15} color={left <= 60 ? colors.danger : colors.textMuted} /><Text style={[styles.timerText, left <= 60 && { color: colors.danger }]}>{mm}</Text></View>
          </View>
          <View style={styles.track}><View style={[styles.fill, { width: `${(idx / qs.length) * 100}%` }]} /></View>
          {voice.notice}
          <Text style={[styles.question, voice.reading('q')]}>{q.question}</Text>
          {q.options.map((o, i) => {
            const show = picked != null;
            const correct = i === q.answerIndex;
            const mine = i === picked;
            return (
              <Pressable key={i} onPress={() => choose(i)} accessibilityRole="button"
                style={[styles.opt, show && correct && styles.optOk, show && mine && !correct && styles.optBad, voice.reading(`o${i}`)]}>
                <Text style={styles.optText}>{o}</Text>
                {show && correct && <Ionicons name="checkmark-circle" size={20} color={colors.primary} weight="fill" />}
                {show && mine && !correct && <Ionicons name="close" size={20} color={colors.danger} weight="bold" />}
              </Pressable>
            );
          })}
        </View>
        {voice.dialog}
      </View>
    );
  }

  if (phase === 'result') {
    const correct = qs.filter((q, i) => answers[i] === q.answerIndex).length;
    const real = Math.round((correct / Math.max(qs.length, 1)) * 100);
    const g = guess ?? 0;
    const diff = g - real;
    const verdict = diff >= 20 ? 'over' : diff <= -20 ? 'under' : 'match';
    const tone = verdict === 'over' ? colors.amber : colors.primary;
    const wrong = qs.filter((q, i) => answers[i] !== q.answerIndex);
    const shown = showAll ? wrong : wrong.slice(0, 3);
    return (
      <View style={{ flex: 1 }}>
        <StackHeader title={t('quickCheck.resultTitle')} onBack={nav.pop} />
        <ScrollView contentContainerStyle={{ paddingTop: 4, paddingBottom: 24 }}>
          <View style={[styles.resultCard, styles.raised]}>
            <Text style={styles.resultNum}>{real} %</Text>
            <Text style={styles.resultSub}>{t('quickCheck.correctOf', { n: correct, total: qs.length })}</Text>

            {/* Jeden pruh: výplň = skutečnost, svislá značka = odhad */}
            <View style={styles.barWrap}>
              <Text style={[styles.markLbl, { left: `${g}%` }]}>{t('quickCheck.guessMark', { n: g })}</Text>
              <View style={styles.bar}><View style={[styles.barFill, { width: `${real}%`, backgroundColor: tone }]} /></View>
              <View style={[styles.mark, { left: `${g}%` }]} />
            </View>
            <Text style={[styles.verdictLine, { color: tone }]}>{t(`quickCheck.verdict.${verdict}`, { n: Math.abs(diff) })}</Text>
          </View>

          {wrong.length > 0 && (
            <>
              <SectionHeader title={`${t('quickCheck.review')} · ${wrong.length}`} />
              <View style={[styles.group, styles.raised]}>
                {shown.map((q, i) => (
                  <View key={i} style={styles.liRow}>
                    <View style={[styles.li, i < shown.length - 1 && styles.rowSep]}>
                      <Text style={styles.liQ}>{q.question}</Text>
                      <Text style={styles.liA}>{t('coach.correctAnswer')} <Text style={{ color: colors.text }}>{q.options[q.answerIndex]}</Text></Text>
                    </View>
                  </View>
                ))}
              </View>
              {wrong.length > 3 && !showAll && (
                <View style={{ alignItems: 'center', marginTop: 6 }}>
                  <Button title={t('quickCheck.showMore', { n: wrong.length - 3 })} variant="ghost" small onPress={() => setShowAll(true)} />
                </View>
              )}
            </>
          )}

          <View style={styles.resultBtns}>
            {wrong.length > 0 && (deckDone
              ? <Text style={[styles.muted, { textAlign: 'center' }]}>{t('quickCheck.deckDone')}</Text>
              : <Button title={t('quickCheck.makeDeck', { n: wrong.length })} icon="albums" onPress={makeDeck} />)}
            <Button title={t('quickCheck.done')} variant="secondary" onPress={nav.pop} />
          </View>
        </ScrollView>
      </View>
    );
  }

  const pick = (kind: Kind, id: string) => { setSel({ kind, id }); setOpen(null); setErr(null); };

  const section = (kind: Kind, icon: keyof typeof Ionicons.glyphMap, title: string, count: number, empty: string, rows: React.ReactNode) => {
    const isOpen = open === kind;
    const chosen = sel?.kind === kind;
    return (
      <View style={[styles.sec, styles.raised, chosen && styles.secOn]}>
        <Pressable onPress={() => setOpen(isOpen ? null : kind)} style={styles.secHead} accessibilityRole="button" accessibilityState={{ expanded: isOpen }}>
          <LinearGradient colors={colors.tile} style={styles.secIcon}><Ionicons name={icon} size={19} color={colors.primary} /></LinearGradient>
          <View style={{ flex: 1 }}>
            <Text style={styles.secTitle}>{title}</Text>
            {chosen && !isOpen && <Text style={styles.secPicked} numberOfLines={1}>{label}</Text>}
          </View>
          <Text style={styles.secCount}>{count}</Text>
          <Ionicons name={isOpen ? 'chevron-up' : 'chevron-down'} size={15} color={colors.textFaint} />
        </Pressable>
        {isOpen && (count === 0 ? <Text style={styles.secEmpty}>{empty}</Text> : rows)}
      </View>
    );
  };

  const row = (kind: Kind, id: string, title: string, meta: string, disabled = false) => {
    const on = sel?.kind === kind && sel.id === id;
    return (
      <Pressable key={id} disabled={disabled} onPress={() => pick(kind, id)} style={[styles.item, disabled && { opacity: 0.4 }]}
        accessibilityRole="radio" accessibilityState={{ checked: on, disabled }}>
        <View style={{ flex: 1 }}>
          <Text style={styles.itemTitle} numberOfLines={1}>{title}</Text>
          <Text style={styles.itemMeta}>{meta}</Text>
        </View>
        {!disabled && <View style={[styles.radio, on && styles.radioOn]}>{on && <View style={styles.radioDot} />}</View>}
      </Pressable>
    );
  };

  return (
    <View style={{ flex: 1 }}>
      <StackHeader title={t('quickCheck.title')} onBack={nav.pop} />
      <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 4, paddingBottom: 16, gap: 10 }}>
        {section('quiz', 'checkbox-outline', t('quickCheck.tests'), quizzes.length, t('quickCheck.emptyTests'),
          quizzes.map((q) => row('quiz', q.id, q.title || t('note.untitled'), t(countKey('quickCheck.nQuestions', q.questions.length), { n: q.questions.length }))))}
        {section('note', 'document-text-outline', t('quickCheck.notes'), notes.length, t('quickCheck.emptyNotes'),
          notes.map((n) => row('note', n.id, n.title?.trim() || t('note.untitled'), relativeDay(new Date(n.updatedAt).toISOString().slice(0, 10), lang))))}
        {section('deck', 'albums-outline', t('quickCheck.decks'), decks.length, t('quickCheck.emptyDecks'),
          decks.map(({ d, cards }) => row('deck', d.id, d.title, cards.length < MIN_DECK ? t('quickCheck.tooFew', { n: MIN_DECK }) : t(countKey('quickCheck.nCards', cards.length), { n: cards.length }), cards.length < MIN_DECK)))}

        <Text style={styles.sh}>{t('quickCheck.guessTitle')}</Text>
        <View style={styles.guessRow}>
          {GUESSES.map((g) => (
            <Pressable key={g} onPress={() => setGuess(g)} style={[styles.guess, guess === g && styles.guessOn]} accessibilityRole="radio" accessibilityState={{ checked: guess === g }}>
              <Text style={[styles.guessText, guess === g && { color: colors.onPrimary }]}>{g} %</Text>
            </Pressable>
          ))}
        </View>
        {err && <Text style={styles.err}>{err}</Text>}
      </ScrollView>
      <View style={{ paddingHorizontal: 16, paddingTop: 8, paddingBottom: 16 }}>
        <Button title={t('quickCheck.start')} icon="flash" onPress={start} />
      </View>
      <LoadingOverlay visible={phase === 'loading'} title={t('quickCheck.loading')} icon="flash" />
    </View>
  );
}

const styles = StyleSheet.create({
  raised: { backgroundColor: colors.surface, borderWidth: 0.5, borderColor: colors.edge, ...shadow.card },
  rowSep: { borderBottomWidth: 0.5, borderBottomColor: colors.border },

  // výsledek
  resultCard: { marginHorizontal: 16, marginTop: 8, borderRadius: 18, paddingVertical: 22, paddingHorizontal: 16, alignItems: 'stretch' },
  resultNum: { fontSize: 48, fontWeight: '600', color: colors.text, textAlign: 'center', letterSpacing: -1.5 },
  resultSub: { fontSize: 15, color: colors.textMuted, textAlign: 'center', marginTop: 2 },
  barWrap: { height: 40, marginTop: 16, marginHorizontal: 8, justifyContent: 'flex-end' },
  bar: { height: 6, borderRadius: 3, backgroundColor: colors.bgAlt, overflow: 'hidden', marginBottom: 7 },
  barFill: { height: 6, borderRadius: 3 },
  mark: { position: 'absolute', bottom: 0, width: 2, height: 20, marginLeft: -1, backgroundColor: colors.text },
  markLbl: { position: 'absolute', top: 0, width: 90, marginLeft: -45, textAlign: 'center', fontSize: 13, color: colors.textMuted },
  verdictLine: { fontSize: 15, fontWeight: '600', textAlign: 'center', marginTop: 10 },
  group: { marginHorizontal: 16, borderRadius: 16, overflow: 'hidden' },
  liRow: { paddingLeft: 16 },
  li: { paddingVertical: 10, paddingRight: 14, minHeight: 56, justifyContent: 'center' },
  liQ: { fontSize: 17, color: colors.text, letterSpacing: -0.4, lineHeight: 22 },
  liA: { fontSize: 13, color: colors.textMuted, marginTop: 2, lineHeight: 18 },
  resultBtns: { paddingHorizontal: 16, marginTop: 24, gap: 10 },

  // výběr zdroje
  sec: { borderRadius: 16, overflow: 'hidden' },
  secOn: { borderColor: colors.primary, borderWidth: 1.5 },
  secHead: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, minHeight: 56, paddingVertical: 8 },
  secIcon: { width: 30, height: 30, borderRadius: 9, alignItems: 'center', justifyContent: 'center', borderWidth: 0.5, borderColor: colors.edge, ...shadow.soft },
  secTitle: { fontSize: 17, color: colors.text, letterSpacing: -0.4 },
  secPicked: { fontSize: 13, color: colors.primary, marginTop: 1 },
  secCount: { fontSize: 17, color: colors.textMuted },
  secEmpty: { fontSize: 15, color: colors.textMuted, paddingHorizontal: 14, paddingBottom: 14 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 9, paddingHorizontal: 14, minHeight: 56, borderTopWidth: 0.5, borderTopColor: colors.border },
  itemTitle: { fontSize: 17, color: colors.text, letterSpacing: -0.4 },
  itemMeta: { fontSize: 13, color: colors.textMuted, marginTop: 1 },
  radio: { width: 24, height: 24, borderRadius: 12, backgroundColor: colors.bgAlt, alignItems: 'center', justifyContent: 'center' },
  radioOn: { backgroundColor: colors.primary },
  radioDot: { width: 9, height: 9, borderRadius: 5, backgroundColor: colors.onPrimary },
  sh: { fontSize: 13, color: colors.textMuted, textTransform: 'uppercase', paddingHorizontal: 16, marginTop: 14, marginBottom: -2 },
  guessRow: { flexDirection: 'row', gap: 6 },
  guess: { flex: 1, height: 34, paddingHorizontal: 2, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface, borderWidth: 0.5, borderColor: colors.edge, ...shadow.soft },
  guessOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  guessText: { fontSize: 15, fontWeight: '500', color: colors.text },
  err: { color: colors.danger, fontSize: 15, textAlign: 'center', marginTop: 4 },

  // otázky
  body: { flex: 1, paddingHorizontal: 16, paddingTop: 4 },
  muted: { fontSize: 15, color: colors.textMuted },
  qTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  timer: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  timerText: { fontSize: 15, color: colors.textMuted, fontVariant: ['tabular-nums'] },
  track: { height: 4, borderRadius: 2, backgroundColor: colors.bgAlt, overflow: 'hidden', marginTop: 8 },
  fill: { height: 4, backgroundColor: colors.primary },
  question: { fontSize: 24, fontWeight: '600', color: colors.text, lineHeight: 30, letterSpacing: -0.5, marginTop: 20, marginHorizontal: -6, paddingVertical: 4, paddingHorizontal: 8, borderRadius: 10, overflow: 'hidden' },
  opt: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 10, backgroundColor: colors.surface, borderWidth: 0.5, borderColor: colors.edge, borderRadius: 16, paddingVertical: 14, paddingHorizontal: 16, ...shadow.card },
  optOk: { borderColor: colors.primary, borderWidth: 2, paddingVertical: 12.5, paddingHorizontal: 14.5 },
  optBad: { borderColor: colors.danger, borderWidth: 2, paddingVertical: 12.5, paddingHorizontal: 14.5 },
  optText: { flex: 1, fontSize: 17, color: colors.text, letterSpacing: -0.3, lineHeight: 22 },
});
