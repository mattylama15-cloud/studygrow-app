// Rychlá kontrola před hodinou: vybereš poznámku, odhadneš, jak ji umíš,
// odpovíš na 5 otázek za 5 minut a uvidíš odhad vedle skutečnosti
// (spojeno s nápadem „Myslíš, že to umíš?").
import React, { useEffect, useRef, useState } from 'react';
import { View, Text, StyleSheet, Pressable, ScrollView } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { colors, font, radius, spacing, deckColors } from '../theme';
import { StackHeader, Button, EmptyState } from '../components/ui';
import { LoadingOverlay } from '../components/LoadingOverlay';
import { useApp } from '../state/AppContext';
import { useNav } from '../navigation/Navigator';
import { useT } from '../i18n';
import { generateQuiz, resolveKey, AIError } from '../ai/client';
import type { GeneratedQuiz } from '../ai/client';
import { relativeDay } from '../utils';

const QUESTIONS = 5;
const SECONDS = 5 * 60;
const GUESSES = [20, 40, 60, 80, 100];

type Phase = 'setup' | 'loading' | 'quiz' | 'result';

export function QuickCheckScreen() {
  const { state, addDeck, addCards, recordQuizMisses } = useApp();
  const nav = useNav();
  const { t, lang } = useT();

  const notes = [...state.notes]
    .filter((n) => (n.body || '').trim().length >= 20)
    .sort((a, b) => b.updatedAt - a.updatedAt);

  const [noteId, setNoteId] = useState<string | null>(notes[0]?.id ?? null);
  const [guess, setGuess] = useState<number | null>(null);
  const [phase, setPhase] = useState<Phase>('setup');
  const [qs, setQs] = useState<GeneratedQuiz[]>([]);
  const [idx, setIdx] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [answers, setAnswers] = useState<(number | null)[]>([]);
  const [left, setLeft] = useState(SECONDS);
  const [err, setErr] = useState<string | null>(null);
  const [deckDone, setDeckDone] = useState(false);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  const note = notes.find((n) => n.id === noteId);

  // Odpočet 5 minut — po vypršení se kontrola ukončí, nezodpovězené jsou špatně.
  useEffect(() => {
    if (phase !== 'quiz') return;
    timer.current = setInterval(() => setLeft((s) => s - 1), 1000);
    return () => { if (timer.current) clearInterval(timer.current); };
  }, [phase]);
  useEffect(() => {
    if (phase === 'quiz' && left <= 0) finish(answers);
  }, [left]);

  const start = async () => {
    setErr(null);
    if (!note) return;
    if (guess == null) { setErr(t('quickCheck.pickGuess')); return; }
    if (!resolveKey(state.settings.apiKey)) { setErr(t('ai.needKey')); return; }
    setPhase('loading');
    try {
      const q = await generateQuiz(note.body, QUESTIONS, state.settings.apiKey, state.settings.model);
      if (!q.length) throw new AIError(t('afterClass.err'));
      setQs(q.slice(0, QUESTIONS));
      setAnswers([]);
      setIdx(0);
      setPicked(null);
      setLeft(SECONDS);
      setPhase('quiz');
    } catch (e) {
      setErr(e instanceof AIError ? e.message : t('afterClass.err'));
      setPhase('setup');
    }
  };

  const finish = (all: (number | null)[]) => {
    if (timer.current) clearInterval(timer.current);
    setAnswers(all);
    setPhase('result');
    const misses = qs
      .map((q, i) => ({ q, a: all[i] }))
      .filter(({ q, a }) => a !== q.answerIndex)
      .map(({ q }) => ({ question: q.question, correctAnswer: q.options[q.answerIndex] }));
    if (misses.length) recordQuizMisses(misses.map((m) => ({ ...m, source: note?.title || t('quickCheck.title') })));
  };

  const choose = (i: number) => {
    if (picked != null) return;
    setPicked(i);
    // Krátké ukázání správné odpovědi, pak další otázka.
    setTimeout(() => {
      const next = [...answers, i];
      if (idx + 1 >= qs.length) { finish(next); return; }
      setAnswers(next);
      setIdx(idx + 1);
      setPicked(null);
    }, 900);
  };

  const makeDeck = () => {
    const wrong = qs.filter((q, i) => answers[i] !== q.answerIndex);
    if (!wrong.length) return;
    const deck = addDeck({
      title: `${note?.title || t('quickCheck.title')} — ${t('quickCheck.deckSuffix')}`,
      subject: t('notes.title'), emoji: '🎯',
      color: deckColors[Math.floor(Math.random() * deckColors.length)],
    });
    addCards(deck.id, wrong.map((q) => ({ front: q.question, back: q.options[q.answerIndex] })));
    setDeckDone(true);
  };

  const mm = `${Math.floor(Math.max(left, 0) / 60)}:${String(Math.max(left, 0) % 60).padStart(2, '0')}`;

  if (notes.length === 0) {
    return (
      <View style={{ flex: 1 }}>
        <StackHeader title={t('quickCheck.title')} onBack={nav.pop} />
        <EmptyState icon="document-text-outline" title={t('quickCheck.noNotes')} subtitle={t('quickCheck.noNotesSub')} />
      </View>
    );
  }

  if (phase === 'quiz' && qs[idx]) {
    const q = qs[idx];
    return (
      <View style={{ flex: 1 }}>
        <StackHeader title={t('quickCheck.title')} onBack={() => finish(answers)} />
        <View style={styles.body}>
          <View style={styles.qTop}>
            <Text style={styles.muted}>{t('quickCheck.question', { n: idx + 1, total: qs.length })}</Text>
            <View style={styles.timer}><Ionicons name="time-outline" size={15} color={left <= 60 ? colors.danger : colors.text} /><Text style={[styles.timerText, left <= 60 && { color: colors.danger }]}>{mm}</Text></View>
          </View>
          <View style={styles.track}><View style={[styles.fill, { width: `${(idx / qs.length) * 100}%` }]} /></View>
          <Text style={styles.question}>{q.question}</Text>
          {q.options.map((o, i) => {
            const show = picked != null;
            const correct = i === q.answerIndex;
            const mine = i === picked;
            return (
              <Pressable key={i} onPress={() => choose(i)} accessibilityRole="button"
                style={[styles.opt, show && correct && styles.optOk, show && mine && !correct && styles.optBad]}>
                <Text style={styles.optText}>{o}</Text>
                {show && correct && <Ionicons name="checkmark-circle" size={18} color={colors.primary} />}
                {show && mine && !correct && <Ionicons name="close-circle" size={18} color={colors.danger} />}
              </Pressable>
            );
          })}
          <View style={{ flex: 1 }} />
          <Text style={[styles.muted, { textAlign: 'center' }]}>{t('quickCheck.timeHint')}</Text>
        </View>
      </View>
    );
  }

  if (phase === 'result') {
    const correct = qs.filter((q, i) => answers[i] === q.answerIndex).length;
    const real = Math.round((correct / Math.max(qs.length, 1)) * 100);
    const diff = (guess ?? 0) - real;
    const verdict = diff >= 20 ? 'over' : diff <= -20 ? 'under' : 'match';
    const wrong = qs.map((q, i) => ({ q, a: answers[i] })).filter(({ q, a }) => a !== q.answerIndex);
    return (
      <View style={{ flex: 1 }}>
        <StackHeader title={note?.title || t('quickCheck.title')} onBack={nav.pop} />
        <ScrollView contentContainerStyle={{ padding: spacing.lg, gap: spacing.md }}>
          <View style={styles.compare}>
            <View style={{ alignItems: 'center' }}><Text style={styles.muted}>{t('quickCheck.yourGuess')}</Text><Text style={styles.big}>{guess} %</Text></View>
            <View style={{ alignItems: 'center' }}><Text style={styles.muted}>{t('quickCheck.reality')}</Text><Text style={[styles.big, { color: verdict === 'over' ? colors.amber : colors.primary }]}>{real} %</Text></View>
          </View>
          <View style={[styles.verdict, verdict === 'over' && { borderColor: colors.amber }]}>
            <Ionicons name={verdict === 'over' ? 'alert-circle' : verdict === 'under' ? 'trending-up' : 'checkmark-circle'} size={20} color={verdict === 'over' ? colors.amber : colors.primary} />
            <Text style={styles.verdictText}>{t(`quickCheck.verdict.${verdict}`)}</Text>
          </View>
          {wrong.length > 0 && <Text style={styles.section}>{t('quickCheck.review')}</Text>}
          {wrong.map(({ q }, i) => (
            <View key={i} style={styles.miss}>
              <Text style={styles.missQ}>{q.question}</Text>
              <Text style={styles.missA}>{q.options[q.answerIndex]}</Text>
            </View>
          ))}
          {wrong.length > 0 && (deckDone
            ? <Text style={[styles.muted, { textAlign: 'center' }]}>{t('quickCheck.deckDone')}</Text>
            : <Button title={t('quickCheck.makeDeck')} icon="albums" onPress={makeDeck} />)}
          <Button title={t('quickCheck.done')} variant="secondary" onPress={nav.pop} />
        </ScrollView>
      </View>
    );
  }

  return (
    <View style={{ flex: 1 }}>
      <StackHeader title={t('quickCheck.title')} onBack={nav.pop} />
      <ScrollView contentContainerStyle={{ padding: spacing.lg, gap: spacing.sm }}>
        <Text style={styles.section}>{t('quickCheck.whichNote')}</Text>
        {notes.slice(0, 8).map((n) => (
          <Pressable key={n.id} onPress={() => setNoteId(n.id)} style={[styles.noteRow, n.id === noteId && styles.noteRowOn]} accessibilityRole="radio" accessibilityState={{ checked: n.id === noteId }}>
            <View style={{ flex: 1 }}>
              <Text style={styles.noteTitle} numberOfLines={1}>{n.title?.trim() || t('note.untitled')}</Text>
              <Text style={styles.muted}>{relativeDay(new Date(n.updatedAt).toISOString().slice(0, 10), lang)}</Text>
            </View>
            {n.id === noteId && <Ionicons name="checkmark-circle" size={20} color={colors.primary} />}
          </Pressable>
        ))}
        <Text style={[styles.section, { marginTop: spacing.md }]}>{t('quickCheck.guessTitle')}</Text>
        <Text style={styles.muted}>{t('quickCheck.guessSub')}</Text>
        <View style={styles.guessRow}>
          {GUESSES.map((g) => (
            <Pressable key={g} onPress={() => setGuess(g)} style={[styles.guess, guess === g && styles.guessOn]} accessibilityRole="radio" accessibilityState={{ checked: guess === g }}>
              <Text style={[styles.guessText, guess === g && { color: colors.primary }]}>{g} %</Text>
            </Pressable>
          ))}
        </View>
        {err && <Text style={styles.err}>{err}</Text>}
        <Button title={t('quickCheck.start')} icon="flash" onPress={start} style={{ marginTop: spacing.md }} />
      </ScrollView>
      <LoadingOverlay visible={phase === 'loading'} title={t('quickCheck.loading')} subtitle={t('quickCheck.loadingSub')} icon="flash" />
    </View>
  );
}

const styles = StyleSheet.create({
  body: { flex: 1, padding: spacing.lg, gap: spacing.sm },
  muted: { fontSize: font.small, color: colors.textMuted },
  section: { fontSize: font.body, fontWeight: '700', color: colors.text },
  noteRow: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, padding: spacing.md },
  noteRowOn: { borderColor: colors.primary },
  noteTitle: { fontSize: font.body, fontWeight: '600', color: colors.text },
  guessRow: { flexDirection: 'row', gap: 6, marginTop: 4 },
  guess: { flex: 1, alignItems: 'center', paddingVertical: 12, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  guessOn: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  guessText: { fontSize: font.small, fontWeight: '700', color: colors.text },
  err: { color: colors.danger, fontSize: font.small, textAlign: 'center', marginTop: spacing.sm },
  qTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  timer: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  timerText: { fontSize: font.body, fontWeight: '700', color: colors.text, fontVariant: ['tabular-nums'] },
  track: { height: 6, borderRadius: 3, backgroundColor: colors.bgAlt, overflow: 'hidden' },
  fill: { height: 6, backgroundColor: colors.primary },
  question: { fontSize: font.h3, fontWeight: '700', color: colors.text, lineHeight: 26, marginVertical: spacing.md },
  opt: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, padding: spacing.md },
  optOk: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  optBad: { borderColor: colors.danger, backgroundColor: colors.dangerSoft },
  optText: { flex: 1, fontSize: font.body, color: colors.text },
  compare: { flexDirection: 'row', justifyContent: 'space-around', backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, padding: spacing.lg },
  big: { fontSize: 32, fontWeight: '700', color: colors.text, marginTop: 4 },
  verdict: { flexDirection: 'row', gap: 10, alignItems: 'flex-start', backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, padding: spacing.md },
  verdictText: { flex: 1, fontSize: font.small, color: colors.text, lineHeight: 20 },
  miss: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, padding: spacing.md },
  missQ: { fontSize: font.small, color: colors.textMuted },
  missA: { fontSize: font.body, fontWeight: '600', color: colors.text, marginTop: 4 },
});
