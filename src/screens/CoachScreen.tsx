import React, { useMemo } from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import { Icon as Ionicons } from '../components/Icon';
import { LinearGradient } from 'expo-linear-gradient';
import { colors, shadow } from '../theme';
import { EmptyState, ScreenScroll, StackHeader, Button, SectionHeader } from '../components/ui';
import { useApp } from '../state/AppContext';
import { useNav } from '../navigation/Navigator';
import { findWeakDecks, findWeakCards, recentQuizMisses } from '../coach';
import { useT } from '../i18n';

export function CoachScreen() {
  const { state, clearQuizMiss, clearAllQuizMisses, addDeck, addCards } = useApp();
  const nav = useNav();
  const { t } = useT();
  const [missesSaved, setMissesSaved] = React.useState(false);

  // Chyby z kvízu → kartičky jedním tapem. Najde (nebo založí) balíček „Moje chyby"
  // a nasype do něj otázky, které jsi zkazil — SRS se pak postará o opakování.
  const saveMissesAsCards = () => {
    const misses = recentQuizMisses(state, 50);
    if (!misses.length) return;
    // Balíček hledáme podle názvu ve všech jazycích, ať se po přepnutí jazyka nezaloží druhý.
    const names = ['Moje chyby', 'My mistakes', t('coach.myMistakesDeck')];
    let deck = state.decks.find((d) => names.includes(d.title));
    if (!deck) deck = addDeck({ title: t('coach.myMistakesDeck'), emoji: '🩹', color: '#EF4444', subject: t('coach.fromQuizzes') });
    addCards(deck.id, misses.map((m) => ({ front: m.question, back: m.correctAnswer })));
    clearAllQuizMisses();
    setMissesSaved(true);
    setTimeout(() => setMissesSaved(false), 3000);
  };

  const weak = useMemo(() => findWeakDecks(state, 5), [state.cards, state.decks]);
  const weakCards = useMemo(() => findWeakCards(state, 20), [state.cards]);
  const misses = useMemo(() => recentQuizMisses(state, 20), [state.quizMisses]);

  const totalCards = state.cards.length;
  const hasAnything = weakCards.length > 0 || misses.length > 0;

  return (
    <View style={{ flex: 1 }}>
      <StackHeader title={t('coach.screenTitle')} onBack={nav.pop} />
      <ScreenScroll contentStyle={{ paddingTop: 4 }}>
        {/* souhrn: ikona žárovky, nadpis a co ti nejde */}
        <View style={[styles.hero, styles.raised]}>
          <LinearGradient colors={colors.tile} style={styles.heroIcon}>
            <Ionicons name="bulb-outline" size={24} color={colors.primary} />
          </LinearGradient>
          <View style={{ flex: 1 }}>
            <Text style={styles.heroTitle}>{t('coach.heroTitle')}</Text>
            <Text style={styles.heroSub}>
              {totalCards === 0 && misses.length === 0
                ? t('coach.heroEmpty')
                : !hasAnything
                  ? t('coach.heroNoWeak')
                  : misses.length
                    ? t('coach.heroSummaryMisses', { n: weakCards.length, m: misses.length })
                    : t('coach.heroSummary', { n: weakCards.length })}
            </Text>
          </View>
        </View>

        {weakCards.length > 0 && (
          <View style={styles.pad}>
            <Button
              title={t('coach.practiceWeak', { n: Math.min(weakCards.length, 20) })}
              icon="flash"
              onPress={() => nav.push('Study', { mode: 'weak' })}
            />
          </View>
        )}

        {misses.length > 0 && (
          <>
            <SectionHeader title={t('coach.quizMistakes', { n: misses.length })} action={t('coach.clearAll')} onAction={clearAllQuizMisses} />
            <View style={{ marginBottom: 10 }}>
              <Button
                title={t('coach.makeCards', { n: misses.length })}
                icon="albums-outline"
                variant="secondary"
                onPress={saveMissesAsCards}
              />
              {missesSaved && <Text style={styles.savedOk}>{t('coach.cardsSaved')}</Text>}
            </View>
            <View style={[styles.group, styles.raised]}>
              {misses.map((m, i) => (
                <View key={m.id} style={styles.missRow}>
                  <View style={[styles.missBody, i < misses.length - 1 && styles.rowSep]}>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={styles.missQ}>{m.question}</Text>
                      <Text style={styles.missA}>
                        {t('coach.correctAnswer')} <Text style={{ color: colors.text }}>{m.correctAnswer}</Text>
                        {m.source ? ` · ${t('coach.fromSource', { name: m.source })}` : ''}
                      </Text>
                    </View>
                    {/* kolečko: vyřešeno = chyba zmizí ze seznamu */}
                    <Pressable onPress={() => clearQuizMiss(m.id)} hitSlop={10} style={styles.check}
                      accessibilityRole="button" accessibilityLabel={t('common.done')} />
                  </View>
                </View>
              ))}
            </View>
          </>
        )}

        {weak.length > 0 && (
          <>
            <SectionHeader title={t('coach.weakDecks')} />
            {weak.map((w) => (
              <Pressable key={w.deck.id} onPress={() => nav.push('DeckDetail', { deckId: w.deck.id })} accessibilityRole="button"
                style={({ pressed }) => [styles.deckCard, styles.raised, pressed && { opacity: 0.85 }]}>
                <View style={styles.row}>
                  <LinearGradient colors={colors.tile} style={styles.deckIcon}>
                    <Text style={[styles.deckLetter, { color: w.deck.color || colors.primary }]}>{(w.deck.title.trim()[0] || '?').toUpperCase()}</Text>
                  </LinearGradient>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.deckTitle} numberOfLines={1}>{w.deck.title}</Text>
                    <Text style={styles.deckMeta} numberOfLines={1}>{t('coach.deckMeta', { pct: Math.round(w.mastery * 100), n: w.weakest.length })}</Text>
                  </View>
                  <View style={styles.practicePill}><Text style={styles.practiceText}>{t('coach.practice')}</Text></View>
                </View>
                {w.weakest.length > 0 && (
                  <View style={styles.weakList}>
                    {w.weakest.slice(0, 3).map((c) => (
                      <Text key={c.id} style={styles.weakText} numberOfLines={1}>· {c.front}</Text>
                    ))}
                    {w.weakest.length > 3 && (
                      <Text style={[styles.weakText, { color: colors.textFaint }]}>{t('coach.more', { n: w.weakest.length - 3 })}</Text>
                    )}
                  </View>
                )}
              </Pressable>
            ))}
          </>
        )}

        {!hasAnything && totalCards === 0 && (
          <EmptyState icon="albums-outline" title={t('coach.noData')} subtitle={t('coach.noDataSub')} />
        )}
      </ScreenScroll>
    </View>
  );
}

const styles = StyleSheet.create({
  raised: { backgroundColor: colors.surface, borderWidth: 0.5, borderColor: colors.edge, ...shadow.card },
  pad: { marginTop: 12 },
  hero: { flexDirection: 'row', alignItems: 'center', gap: 14, marginTop: 8, borderRadius: 18, paddingVertical: 15, paddingHorizontal: 16 },
  heroIcon: { width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center', borderWidth: 0.5, borderColor: colors.edge, ...shadow.soft },
  heroTitle: { fontSize: 19, fontWeight: '600', color: colors.text, letterSpacing: -0.3 },
  heroSub: { fontSize: 15, color: colors.textMuted, marginTop: 2, lineHeight: 20 },
  group: { borderRadius: 16, overflow: 'hidden' },
  rowSep: { borderBottomWidth: 0.5, borderBottomColor: colors.border },
  missRow: { paddingLeft: 16 },
  missBody: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingRight: 14, paddingVertical: 10, minHeight: 56 },
  missQ: { fontSize: 17, color: colors.text, letterSpacing: -0.4, lineHeight: 22 },
  missA: { fontSize: 13, color: colors.textMuted, marginTop: 2, lineHeight: 18 },
  check: { width: 24, height: 24, borderRadius: 12, backgroundColor: colors.bgAlt },
  savedOk: { color: colors.primary, fontSize: 15, marginTop: 10, textAlign: 'center' },
  deckCard: { marginBottom: 10, borderRadius: 18, paddingVertical: 14, paddingHorizontal: 16 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  deckIcon: { width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center', borderWidth: 0.5, borderColor: colors.edge, ...shadow.soft },
  deckLetter: { fontSize: 19, fontWeight: '700' },
  deckTitle: { fontSize: 17, fontWeight: '600', color: colors.text, letterSpacing: -0.3 },
  deckMeta: { fontSize: 13, color: colors.textMuted, marginTop: 1 },
  practicePill: { height: 28, paddingHorizontal: 11, borderRadius: 14, backgroundColor: colors.amberSoft, alignItems: 'center', justifyContent: 'center' },
  practiceText: { fontSize: 13, fontWeight: '600', color: colors.amber },
  weakList: { marginTop: 10, marginLeft: 56, gap: 2 },
  weakText: { fontSize: 13, color: colors.textMuted, lineHeight: 20 },
});
