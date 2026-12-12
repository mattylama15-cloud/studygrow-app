// Seznam ulozenych testu uzivatele. Klik = spustit test znovu ze stejnych otazek.

import React from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import { Icon as Ionicons } from '../components/Icon';
import { LinearGradient } from 'expo-linear-gradient';
import { colors, shadow } from '../theme';
import { EmptyState, ScreenScroll, StackHeader } from '../components/ui';
import { useApp } from '../state/AppContext';
import { useNav } from '../navigation/Navigator';
import { timeAgo } from '../utils';
import { useT } from '../i18n';

export function SavedQuizzesScreen() {
  const { state, deleteSavedQuiz } = useApp();
  const nav = useNav();
  const { t, lang } = useT();

  const scoreColor = (pct?: number) => {
    if (pct === undefined) return colors.textMuted;
    if (pct >= 70) return colors.primary;
    if (pct >= 40) return colors.amber;
    return colors.danger;
  };
  const scoreBg = (pct?: number) => {
    if (pct === undefined) return colors.surfaceMuted;
    if (pct >= 70) return colors.primarySoft;
    if (pct >= 40) return colors.amberSoft;
    return colors.dangerSoft;
  };

  // Testy podle sešitů (v pořadí sešitů), na konci ty bez sešitu.
  const groups = [
    ...state.notebooks.map((nb) => ({ key: nb.id, title: nb.name, color: nb.color, items: state.savedQuizzes.filter((q) => q.notebookId === nb.id) })),
    { key: 'none', title: t('nb.noNotebook'), color: '', items: state.savedQuizzes.filter((q) => !q.notebookId || !state.notebooks.some((nb) => nb.id === q.notebookId)) },
  ].filter((g) => g.items.length > 0);

  return (
    <View style={{ flex: 1 }}>
      <StackHeader title={t('savedQuizzes.title')} onBack={nav.pop} />
      <ScreenScroll contentStyle={{ paddingTop: 0, paddingHorizontal: 0 }}>
        {state.savedQuizzes.length === 0 ? (
          <View style={{ paddingTop: 40 }}>
            <EmptyState icon="help-circle-outline" title={t('savedQuizzes.emptyTitle')} subtitle={t('savedQuizzes.emptySub')} />
          </View>
        ) : (
          groups.map((g) => (
            <View key={g.key}>
              {/* nadpis sekce: barva sešitu, název a počet */}
              <View style={styles.groupHead}>
                {g.color ? <View style={[styles.dot, { backgroundColor: g.color }]} /> : null}
                <Text style={styles.groupTitle} numberOfLines={1}>{g.title} · {g.items.length}</Text>
              </View>
              <View style={[styles.group, styles.raised]}>
                {g.items.map((q, i) => (
                  <Pressable key={q.id} onPress={() => nav.push('Quiz', { savedQuizId: q.id, title: q.title })} accessibilityRole="button"
                    style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.surfaceMuted }]}>
                    <LinearGradient colors={colors.tile} style={styles.rowIcon}>
                      <Ionicons name="help-circle-outline" size={19} color={colors.primary} />
                    </LinearGradient>
                    <View style={[styles.rowBody, i < g.items.length - 1 && styles.rowSep]}>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={styles.title} numberOfLines={1}>{q.title || t('savedQuizzes.untitled')}</Text>
                        <Text style={styles.meta} numberOfLines={1}>
                          {t('savedQuizzes.count', { n: q.questions.length })} · {timeAgo(q.createdAt, lang)}
                        </Text>
                      </View>
                      <View style={[styles.badge, { backgroundColor: scoreBg(q.lastScorePct) }]}>
                        <Text style={[styles.badgeText, { color: scoreColor(q.lastScorePct) }]}>
                          {q.lastScorePct === undefined ? '0 %' : `${Math.round(q.lastScorePct)} %`}
                        </Text>
                      </View>
                      <Pressable onPress={(e) => { e.stopPropagation?.(); deleteSavedQuiz(q.id); }} hitSlop={8} accessibilityLabel={t('common.delete')}>
                        <Ionicons name="trash-outline" size={18} color={colors.textFaint} />
                      </Pressable>
                    </View>
                  </Pressable>
                ))}
              </View>
            </View>
          ))
        )}
      </ScreenScroll>
    </View>
  );
}

const styles = StyleSheet.create({
  raised: { backgroundColor: colors.surface, borderWidth: 0.5, borderColor: colors.edge, ...shadow.card },
  groupHead: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 32, marginTop: 22, marginBottom: 8 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  groupTitle: { flexShrink: 1, fontSize: 13, color: colors.textMuted, textTransform: 'uppercase' },
  group: { marginHorizontal: 16, borderRadius: 16, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingLeft: 14, minHeight: 46 },
  rowIcon: { width: 30, height: 30, borderRadius: 9, alignItems: 'center', justifyContent: 'center', borderWidth: 0.5, borderColor: colors.edge, ...shadow.soft },
  rowBody: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, alignSelf: 'stretch', paddingRight: 14, paddingVertical: 9, minHeight: 56 },
  rowSep: { borderBottomWidth: 0.5, borderBottomColor: colors.border },
  title: { fontSize: 17, color: colors.text, letterSpacing: -0.4 },
  meta: { fontSize: 13, color: colors.textMuted, marginTop: 1 },
  badge: { height: 24, paddingHorizontal: 9, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  badgeText: { fontSize: 13, fontWeight: '600' },
});
