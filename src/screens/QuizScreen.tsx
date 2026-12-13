import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, Pressable, ScrollView } from 'react-native';
import { LoadingOverlay } from '../components/LoadingOverlay';
import { Icon as Ionicons } from '../components/Icon';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { colors, spacing, shadow } from '../theme';
import { Button, StackHeader, EmptyState } from '../components/ui';
import { useApp } from '../state/AppContext';
import { useNav } from '../navigation/Navigator';
import { useSwipeGuard } from '../navigation/swipe';
import { useQuizVoice } from '../voice/useQuizVoice';
import { generateQuiz, GeneratedQuiz, AIError } from '../ai/client';
import { useT } from '../i18n';

function buildQuizFromCards(cards: { front: string; back: string }[], explainLabel: string): GeneratedQuiz[] {
  const backs = Array.from(new Set(cards.map((c) => c.back)));
  const pick = [...cards].sort(() => Math.random() - 0.5).slice(0, 10);
  return pick.map((c) => {
    const distractors = backs.filter((b) => b !== c.back).sort(() => Math.random() - 0.5).slice(0, 3);
    const options = [c.back, ...distractors].sort(() => Math.random() - 0.5);
    return {
      question: c.front,
      options,
      answerIndex: options.indexOf(c.back),
      explanation: `${explainLabel} ${c.back}`,
    };
  });
}

export function QuizScreen({ params }: { params?: Record<string, any> }) {
  const { state, addXp, recordQuizMisses, addSavedQuiz, recordSavedQuizScore, markActive } = useApp();
  const nav = useNav();
  const { t } = useT();
  // Bez vlastního názvu pojmenuje test AI podle toho, o čem látka je.
  const [aiTitle, setAiTitle] = useState('');
  const title = aiTitle || (params?.title as string) || t('quiz.title');
  const sourceLabel = params?.deckId
    ? state.decks.find((d) => d.id === params.deckId)?.title
    : aiTitle || (params?.title as string);
  const missesRef = React.useRef<{ question: string; correctAnswer: string }[]>([]);
  // ID savedQuiz, aby po dohrani slo zapsat score. Zapisujeme az kdyz je test hotov.
  const savedIdRef = React.useRef<string | null>(params?.savedQuizId ?? null);

  const [questions, setQuestions] = useState<GeneratedQuiz[] | null>(null);
  const [loading, setLoading] = useState<boolean>(!!params?.source);
  const [error, setError] = useState<string | null>(null);

  const deckCards = useMemo(
    () => (params?.deckId ? state.cards.filter((c) => c.deckId === params.deckId) : []),
    []
  );

  useEffect(() => {
    if (params?.deckId) {
      setQuestions(buildQuizFromCards(deckCards, t('coach.correctAnswer')));
    } else if (params?.savedQuizId) {
      // Znovu prehrat drive ulozeny test — bez nove volani AI.
      const sq = state.savedQuizzes.find((q) => q.id === params.savedQuizId);
      if (sq) setQuestions(sq.questions.map((q) => ({ ...q, explanation: q.explanation ?? '' })));
      else setError(t('quiz.err.create'));
    } else if (params?.source) {
      (async () => {
        try {
          const focus = typeof params.focus === 'string' ? params.focus : undefined;
          const { title: named, questions: q } = await generateQuiz(params.source, 'auto', state.settings.apiKey, state.settings.model, focus);
          if (q.length === 0) throw new AIError(t('quiz.err.empty'));
          const finalTitle = (params.autoTitle && named) || title;
          if (params.autoTitle) setAiTitle(named);
          setQuestions(q);
          // Ulozime test hned po uspesnem vygenerovani, aby si ho uzivatel mohl zopakovat.
          const saved = addSavedQuiz({ title: finalTitle, questions: q, notebookId: params?.notebookId });
          savedIdRef.current = saved.id;
        } catch (e: any) {
          setError(e instanceof AIError ? e.message : t('quiz.err.create'));
        } finally {
          setLoading(false);
        }
      })();
    }
  }, []);

  const [index, setIndex] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const [finished, setFinished] = useState(false);
  useSwipeGuard({ blocked: !finished && (index > 0 || selected !== null) });
  const voice = useQuizVoice({ q: finished ? null : questions?.[index], next: questions?.[index + 1], picked: selected });

  if (loading) {
    return (
      <View style={{ flex: 1 }}>
        <StackHeader title={title} onBack={nav.pop} />
        <LoadingOverlay
          visible={true}
          title={t('loading.aiQuiz')}
          icon="help-circle"
        />
      </View>
    );
  }

  if (error || !questions || questions.length === 0) {
    return (
      <View style={{ flex: 1 }}>
        <StackHeader title={title} onBack={nav.pop} />
        <EmptyState icon="alert-circle" title={t('quiz.err.title')} subtitle={error || t('quiz.err.tryAgain')} />
        <View style={{ padding: spacing.lg }}><Button title={t('common.back')} variant="secondary" onPress={nav.pop} /></View>
      </View>
    );
  }

  if (finished) {
    const pct = Math.round((score / questions.length) * 100);
    return (
      <View style={{ flex: 1 }}>
        <StackHeader title={title} onBack={nav.pop} />
        <View style={styles.result}>
          <LinearGradient colors={colors.tile} style={styles.resultTile}>
            <Ionicons name="trophy-outline" size={32} color={colors.primary} />
          </LinearGradient>
          <Text style={styles.resultNum}>{score} / {questions.length}</Text>
          <Text style={styles.resultSub}>{t('quiz.result', { pct, xp: score * 5 })}</Text>
          <Button title={t('common.done')} onPress={nav.pop} style={{ alignSelf: 'stretch', marginTop: 28 }} />
        </View>
      </View>
    );
  }

  const q = questions[index];
  const answered = selected !== null;

  const choose = (i: number) => {
    if (answered) return;
    setSelected(i);
    const correct = i === q.answerIndex;
    if (correct) { setScore((s) => s + 1); Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {}); }
    else {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
      missesRef.current.push({ question: q.question, correctAnswer: q.options[q.answerIndex] });
    }
  };

  const next = () => {
    if (index + 1 >= questions.length) {
      addXp(score * 5);
      markActive();
      if (missesRef.current.length) {
        recordQuizMisses(missesRef.current.map((m) => ({ ...m, source: sourceLabel })));
      }
      // Zapiseme score do ulozeneho testu (pokud existuje), aby se ukazovalo v seznamu.
      if (savedIdRef.current) {
        const pct = Math.round((score / questions.length) * 100);
        recordSavedQuizScore(savedIdRef.current, pct);
      }
      setFinished(true);
    } else { setIndex((i) => i + 1); setSelected(null); }
  };

  return (
    <View style={{ flex: 1 }}>
      <StackHeader title={t('quiz.question', { n: index + 1, total: questions.length })} onBack={nav.pop} right={voice.button} />
      <View style={styles.progressTrack}><View style={[styles.progressFill, { width: `${(index / questions.length) * 100}%` }]} /></View>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 16 }}>
        {voice.notice}
        <Text style={[styles.question, voice.reading('q')]}>{q.question}</Text>
        <View style={{ gap: 10, marginTop: 10 }}>
          {q.options.map((opt, i) => {
            const isCorrect = i === q.answerIndex;
            const isPicked = i === selected;
            // Po odpovědi: správná má zelený okraj, tvoje špatná červený.
            let border = colors.edge, borderWidth = 0.5, icon: any = null;
            if (answered && isCorrect) { border = colors.primary; borderWidth = 2; icon = 'checkmark-circle'; }
            else if (answered && isPicked && !isCorrect) { border = colors.danger; borderWidth = 2; icon = 'close'; }
            return (
              <Pressable key={i} onPress={() => choose(i)} accessibilityRole="button"
                style={({ pressed }) => [styles.option, { borderColor: border, borderWidth, padding: 16 - borderWidth }, voice.reading(`o${i}`), pressed && !answered && { opacity: 0.85 }]}>
                <Text style={styles.optionText}>{opt}</Text>
                {icon && <Ionicons name={icon} size={20} color={isCorrect ? colors.primary : colors.danger} weight={isCorrect ? 'fill' : 'bold'} />}
              </Pressable>
            );
          })}
        </View>
        {answered && q.explanation ? (
          <View style={styles.explain}>
            <Ionicons name="information-circle-outline" size={18} color={colors.primary} />
            <Text style={styles.explainText}>{q.explanation}</Text>
          </View>
        ) : null}
      </ScrollView>
      {answered && (
        <View style={{ paddingHorizontal: 16, paddingTop: 8, paddingBottom: 16 }}>
          <Button title={t(index + 1 >= questions.length ? 'quiz.finish' : 'quiz.nextQuestion')} onPress={next} />
        </View>
      )}
      {voice.dialog}
    </View>
  );
}

const styles = StyleSheet.create({
  progressTrack: { height: 4, backgroundColor: colors.bgAlt, marginHorizontal: 16, borderRadius: 2, overflow: 'hidden' },
  progressFill: { height: 4, backgroundColor: colors.primary, borderRadius: 2 },
  question: { fontSize: 24, fontWeight: '600', color: colors.text, lineHeight: 30, letterSpacing: -0.5, marginTop: 20, marginHorizontal: -6, paddingVertical: 4, paddingHorizontal: 8, borderRadius: 10, overflow: 'hidden' },
  option: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, borderRadius: 16, backgroundColor: colors.surface, ...shadow.card },
  optionText: { fontSize: 17, color: colors.text, flex: 1, letterSpacing: -0.3, lineHeight: 22 },
  explain: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 14, backgroundColor: colors.primarySoft, borderRadius: 14, paddingVertical: 11, paddingHorizontal: 14 },
  explainText: { flex: 1, fontSize: 14, color: colors.text, lineHeight: 19 },
  result: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.xl },
  resultTile: { width: 64, height: 64, borderRadius: 18, alignItems: 'center', justifyContent: 'center', marginBottom: 12, borderWidth: 0.5, borderColor: colors.edge, ...shadow.soft },
  resultNum: { fontSize: 40, fontWeight: '700', color: colors.text, letterSpacing: -1 },
  resultSub: { fontSize: 15, color: colors.textMuted, marginTop: 4 },
});
