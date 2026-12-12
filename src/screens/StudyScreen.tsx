import React, { useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, StyleSheet, Pressable, Animated, ScrollView, ActivityIndicator } from 'react-native';
import { Modal } from '../components/Modal';
import { Icon as Ionicons } from '../components/Icon';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { colors, spacing, shadow } from '../theme';
import { Button, StackHeader, EmptyState } from '../components/ui';
import { useApp } from '../state/AppContext';
import { useNav } from '../navigation/Navigator';
import { useSwipeGuard } from '../navigation/swipe';
import { isDue, review } from '../srs';
import { Flashcard } from '../types';
import { findWeakCards } from '../coach';
import { explainCard, AIError, ExplainStyle, AI_CAPS } from '../ai/client';
import { useT } from '../i18n';

export function StudyScreen({ params }: { params?: Record<string, any> }) {
  const { state, updateCard, recordReviews, markActive } = useApp();
  const nav = useNav();
  const { t } = useT();

  // Build the starting pool once. Then we manage a live queue:
  // "Vím" removes the card. "Nevím" pushes it to the back of the queue.
  const startPool = useMemo<Flashcard[]>(() => {
    const now = Date.now();
    let pool: Flashcard[];
    if (params?.mode === 'weak') {
      pool = findWeakCards(state, 20);
    } else if (params?.mode === 'all') {
      pool = state.cards.filter((c) => isDue(c, now));
    } else {
      const deckId = params?.deckId;
      const deckCards = state.cards.filter((c) => c.deckId === deckId);
      const dueCards = deckCards.filter((c) => isDue(c, now));
      pool = dueCards.length > 0 ? dueCards : deckCards;
    }
    return [...pool].sort(() => Math.random() - 0.5).slice(0, 40);
  }, []);

  const [queue, setQueue] = useState<Flashcard[]>(startPool);
  const [showBack, setShowBack] = useState(false);
  const [done, setDone] = useState(0);
  const [explainOpen, setExplainOpen] = useState(false);
  const flip = useRef(new Animated.Value(0)).current;
  // Odpověď se rozsvítí až po vykreslení: animace se spustí, když je zadní
  // strana už na obrazovce (jinak ji odpojení přední strany zastaví).
  useEffect(() => {
    if (showBack) Animated.spring(flip, { toValue: 1, useNativeDriver: true, friction: 8 }).start();
  }, [showBack, flip]);
  // Po dokončení se při odchodu zapisuje počet opakování, stejně jako u tlačítka Hotovo.
  useSwipeGuard({ onLeave: startPool.length > 0 && queue.length === 0 ? () => recordReviews(done) : undefined });


  if (startPool.length === 0) {
    return (
      <View style={{ flex: 1 }}>
        <StackHeader title={t('study.title')} onBack={nav.pop} />
        <EmptyState icon="checkmark-done-circle" title={t('study.nothingToReview')} subtitle={t('study.nothingSub')} />
        <View style={{ padding: spacing.lg }}><Button title={t('common.back')} variant="secondary" onPress={nav.pop} /></View>
      </View>
    );
  }

  const finished = queue.length === 0;
  const card = queue[0];

  const reveal = () => setShowBack(true);
  const answer = (knew: boolean) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    // SRS bookkeeping: "Vím" = good (2), "Nevím" = again (0). Same logic, two buttons.
    const updated = review(card, knew ? 2 : 0);
    updateCard(updated);
    markActive();
    setDone((d) => d + 1);
    flip.setValue(0);
    setShowBack(false);
    setQueue((q) => (knew ? q.slice(1) : [...q.slice(1), q[0]]));
  };

  if (finished) {
    return <FinishView count={done} t={t} onClose={() => { recordReviews(done); nav.pop(); }} onAgain={() => { recordReviews(done); nav.popToRoot(); }} />;
  }

  // Progress = how many unique cards left vs. total seen. Repeats don't reset progress.
  const remaining = queue.length;
  const total = Math.max(remaining, done + remaining);
  const progress = 1 - remaining / total;
  const frontOpacity = flip.interpolate({ inputRange: [0, 0.5, 1], outputRange: [1, 0, 0] });
  const backOpacity = flip.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, 0, 1] });

  return (
    <View style={{ flex: 1 }}>
      <StackHeader title={`${done + 1} / ${total}`} onBack={nav.pop} />
      <View style={styles.progressTrack}><View style={[styles.progressFill, { width: `${progress * 100}%` }]} /></View>

      <View style={styles.cardArea}>
        <Pressable onPress={!showBack ? reveal : undefined} style={{ flex: 1 }}>
          <View style={styles.flashcard}>
            {!showBack ? (
              <Animated.View key="front" style={{ opacity: frontOpacity, flex: 1 }}>
                <Text style={styles.qLabel}>{t('study.question')}</Text>
                <Text style={[styles.front, { marginTop: 'auto' }]}>{card.front}</Text>
                <View style={styles.tapHint}><Ionicons name="hand-left-outline" size={16} color={colors.textMuted} /><Text style={styles.tapHintText}>{t('study.tapForAnswer')}</Text></View>
              </Animated.View>
            ) : (
              <Animated.View key="back" style={{ opacity: backOpacity, flex: 1 }}>
                <Text style={styles.qLabel}>{t('study.answer')}</Text>
                <Text style={[styles.front, { marginTop: 'auto' }]}>{card.front}</Text>
                <Text style={styles.back}>{card.back}</Text>
              </Animated.View>
            )}
          </View>
        </Pressable>
      </View>

      <View style={styles.footer}>
        {!showBack ? (
          <Button title={t('study.showAnswer')} icon="eye" onPress={reveal} />
        ) : (
          <>
          {AI_CAPS.explain && (
            <View style={{ alignItems: 'center', marginBottom: 8 }}>
              <Button title={t('study.explainDifferently')} icon="bulb-outline" variant="ghost" small onPress={() => setExplainOpen(true)} />
            </View>
          )}
          <View style={styles.gradeRow}>
            <Button title={t('study.dontKnow')} icon="close" variant="danger" onPress={() => answer(false)} style={{ flex: 1 }} />
            <Button title={t('study.know')} icon="checkmark" onPress={() => answer(true)} style={{ flex: 1 }} />
          </View>
          </>
        )}
      </View>

      <ExplainModal visible={explainOpen} onClose={() => setExplainOpen(false)} front={card.front} back={card.back} t={t} />
    </View>
  );
}

// "Vysvětli jinak" — AI podá stejnou kartičku 4 různými způsoby, dokud to neklikne.
function ExplainModal({ visible, onClose, front, back, t }: {
  visible: boolean; onClose: () => void; front: string; back: string; t: (k: string, v?: any) => string;
}) {
  const { state } = useApp();
  const [loading, setLoading] = useState<ExplainStyle | null>(null);
  const [text, setText] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => { if (visible) { setText(null); setErr(null); setLoading(null); } }, [visible, front]);

  const run = async (style: ExplainStyle) => {
    setLoading(style); setErr(null); setText(null);
    try {
      setText(await explainCard(front, back, style, state.settings.apiKey, state.settings.model));
    } catch (e: any) {
      setErr(e instanceof AIError ? e.message : t('common.retry'));
    } finally {
      setLoading(null);
    }
  };

  const STYLES: { id: ExplainStyle; label: string }[] = [
    { id: 'simple', label: t('explain.simple') },
    { id: 'analogy', label: t('explain.analogy') },
    { id: 'story', label: t('explain.story') },
    { id: 'mnemonic', label: t('explain.mnemonic') },
  ];

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.45)' }}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={styles.explainSheet}>
          <View style={styles.explainHandle} />
          <Text style={styles.explainTitle}>{t('explain.title')}</Text>
          <Text style={styles.explainSub} numberOfLines={2}>{front}</Text>
          <View style={styles.styleRow}>
            {STYLES.map((s) => (
              <Pressable key={s.id} onPress={() => run(s.id)} disabled={loading !== null}
                style={[styles.styleChip, loading === s.id && styles.styleChipActive]}>
                <Text style={[styles.styleChipText, loading === s.id && { color: colors.onPrimary }]}>{s.label}</Text>
              </Pressable>
            ))}
          </View>
          <ScrollView style={{ maxHeight: 260 }} contentContainerStyle={{ paddingVertical: 4 }}>
            {loading !== null && <ActivityIndicator color={colors.primary} style={{ marginVertical: spacing.lg }} />}
            {err && <Text style={styles.explainErr}>{err}</Text>}
            {text && <View style={styles.explainBox}><Text style={styles.explainText}>{text}</Text></View>}
          </ScrollView>
          <Button title={t('common.close')} variant="secondary" onPress={onClose} style={{ marginTop: spacing.sm }} />
        </View>
      </View>
    </Modal>
  );
}

function FinishView({ count, onClose, onAgain, t }: { count: number; onClose: () => void; onAgain: () => void; t: (k: string, v?: any) => string }) {
  return (
    <View style={{ flex: 1, justifyContent: 'center', padding: 16 }}>
      <View style={{ alignItems: 'center', paddingHorizontal: 14 }}>
        <LinearGradient colors={colors.tile} style={styles.doneIcon}>
          <Ionicons name="checkmark-circle-outline" size={32} color={colors.primary} />
        </LinearGradient>
        <Text style={styles.doneTitle}>{t('study.finished')}</Text>
        <Text style={styles.doneSub}>{t('study.reviewed', { n: count, xp: count * 3 })}</Text>
      </View>
      <View style={{ gap: 10, marginTop: 24 }}>
        <Button title={t('study.homeBtn')} icon="home" onPress={onAgain} />
        <Button title={t('study.backToDeck')} variant="secondary" onPress={onClose} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  progressTrack: { height: 4, backgroundColor: colors.bgAlt, marginHorizontal: 16, borderRadius: 2, overflow: 'hidden' },
  progressFill: { height: 4, backgroundColor: colors.primary, borderRadius: 2 },
  cardArea: { flex: 1, padding: 16 },
  flashcard: { flex: 1, minHeight: 320, backgroundColor: colors.surface, borderRadius: 24, padding: 22, borderWidth: 0.5, borderColor: colors.edge, ...shadow.card },
  qLabel: { fontSize: 12, fontWeight: '600', color: colors.textMuted, letterSpacing: 0.6 },
  front: { fontSize: 24, fontWeight: '600', color: colors.text, letterSpacing: -0.5, lineHeight: 30 },
  back: { fontSize: 20, color: colors.text, lineHeight: 27, marginTop: 14, paddingTop: 14, borderTopWidth: 0.5, borderTopColor: colors.border },
  tapHint: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: 'auto', paddingTop: 20 },
  tapHintText: { fontSize: 14, color: colors.textMuted },
  footer: { paddingHorizontal: 16, paddingTop: 4, paddingBottom: 20 },
  gradeRow: { flexDirection: 'row', gap: 10 },
  doneIcon: { width: 64, height: 64, borderRadius: 18, alignItems: 'center', justifyContent: 'center', marginBottom: 12, borderWidth: 0.5, borderColor: colors.edge, ...shadow.soft },
  doneTitle: { fontSize: 26, fontWeight: '600', color: colors.text, letterSpacing: -0.3 },
  doneSub: { fontSize: 15, color: colors.textMuted, textAlign: 'center', lineHeight: 21, marginTop: 4 },
  explainSheet: { backgroundColor: colors.surface, borderTopLeftRadius: 26, borderTopRightRadius: 26, paddingHorizontal: 16, paddingTop: 8, paddingBottom: 34 },
  explainHandle: { width: 36, height: 5, borderRadius: 3, backgroundColor: colors.borderStrong, alignSelf: 'center', marginBottom: 10 },
  explainTitle: { fontSize: 20, fontWeight: '700', color: colors.text, letterSpacing: -0.4 },
  explainSub: { fontSize: 15, color: colors.textMuted, marginTop: 3, marginBottom: 12 },
  styleRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
  styleChip: { height: 34, paddingHorizontal: 14, borderRadius: 17, justifyContent: 'center', backgroundColor: colors.surface, borderWidth: 0.5, borderColor: colors.edge, ...shadow.soft },
  styleChipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  styleChipText: { fontWeight: '500', color: colors.text, fontSize: 15 },
  explainBox: { backgroundColor: colors.surfaceMuted, borderRadius: 16, padding: 15 },
  explainText: { fontSize: 16, color: colors.text, lineHeight: 23 },
  explainErr: { fontSize: 15, color: colors.danger },
});
