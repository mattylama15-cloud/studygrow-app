// Seznam ulozenych testu uzivatele. Klik = spustit test znovu ze stejnych otazek.

import React from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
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

  return (
    <View style={{ flex: 1 }}>
      <StackHeader title={t('savedQuizzes.title')} onBack={nav.pop} />
      <ScreenScroll contentStyle={{ paddingTop: 4 }}>
        {state.savedQuizzes.length === 0 ? (
          <View style={{ paddingTop: 40 }}>
            <EmptyState icon="help-circle-outline" title={t('savedQuizzes.emptyTitle')} subtitle={t('savedQuizzes.emptySub')} />
          </View>
        ) : (
          state.savedQuizzes.map((q) => (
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
          ))
        )}
      </ScreenScroll>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  iconWrap: { width: 40, height: 40, borderRadius: 10, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: font.body, fontWeight: '700', color: colors.text },
  meta: { fontSize: font.tiny, color: colors.textMuted, marginTop: 2 },
  badge: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 12 },
  badgeText: { fontSize: 11, fontWeight: '700' },
});
