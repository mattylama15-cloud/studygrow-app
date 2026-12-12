// Seznam ulozenych testu uzivatele. Klik = spustit test znovu ze stejnych otazek.

import React from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import { Icon as Ionicons } from '../components/Icon';
import { colors, font, radius, spacing } from '../theme';
import { Card, EmptyState, ScreenScroll, StackHeader } from '../components/ui';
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
      <ScreenScroll contentStyle={{ paddingTop: 4 }}>
        {state.savedQuizzes.length === 0 ? (
          <View style={{ paddingTop: 40 }}>
            <EmptyState icon="help-circle-outline" title={t('savedQuizzes.emptyTitle')} subtitle={t('savedQuizzes.emptySub')} />
          </View>
        ) : (
          groups.map((g) => (
            <View key={g.key} style={{ marginBottom: spacing.sm }}>
              <View style={styles.groupHead}>
                {g.color ? <View style={[styles.dot, { backgroundColor: g.color }]} /> : null}
                <Text style={styles.groupTitle}>{g.title}</Text>
                <Text style={styles.groupCount}>{g.items.length}</Text>
              </View>
              {g.items.map((q) => (
            <Card key={q.id} style={{ marginBottom: 10 }} onPress={() => nav.push('Quiz', { savedQuizId: q.id, title: q.title })}>
              <View style={styles.row}>
                <View style={styles.iconWrap}>
                  <Ionicons name="help-circle-outline" size={22} color={colors.primary} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.title} numberOfLines={1}>{q.title || t('savedQuizzes.untitled')}</Text>
                  <Text style={styles.meta}>
                    {t('savedQuizzes.count', { n: q.questions.length })} · {timeAgo(q.createdAt, lang)}
                  </Text>
                </View>
                <View style={[styles.badge, { backgroundColor: scoreBg(q.lastScorePct) }]}>
                  <Text style={[styles.badgeText, { color: scoreColor(q.lastScorePct) }]}>
                    {q.lastScorePct === undefined ? '0 %' : `${Math.round(q.lastScorePct)} %`}
                  </Text>
                </View>
                <Pressable onPress={(e) => { e.stopPropagation?.(); deleteSavedQuiz(q.id); }} hitSlop={8} style={{ marginLeft: 6 }}>
                  <Ionicons name="trash-outline" size={18} color={colors.textFaint} />
                </Pressable>
              </View>
            </Card>
              ))}
            </View>
          ))
        )}
      </ScreenScroll>
    </View>
  );
}

const styles = StyleSheet.create({
  groupHead: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: spacing.sm, marginBottom: spacing.sm },
  dot: { width: 10, height: 10, borderRadius: 5 },
  groupTitle: { flex: 1, fontSize: font.body, fontWeight: '700', color: colors.text },
  groupCount: { fontSize: font.small, color: colors.textFaint, fontWeight: '600' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  iconWrap: { width: 40, height: 40, borderRadius: 10, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: font.body, fontWeight: '700', color: colors.text },
  meta: { fontSize: font.tiny, color: colors.textMuted, marginTop: 2 },
  badge: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 12 },
  badgeText: { fontSize: 11, fontWeight: '700' },
});
