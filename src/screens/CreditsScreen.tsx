import React from 'react';
import { View, Text, StyleSheet, ActivityIndicator } from 'react-native';
import { colors, font, spacing } from '../theme';
import { Button, Card, ScreenScroll, StackHeader } from '../components/ui';
import { CreditsRing } from '../components/CreditsRing';
import { useNav } from '../navigation/Navigator';
import { useT } from '../i18n';
import { useCredits, remainingFraction, formatRenewDate } from '../credits';

// Plán a kredity: kolik zbývá, kdy se obnoví, co se tento měsíc spotřebovalo.
export function CreditsScreen() {
  const nav = useNav();
  const { t, lang } = useT();
  const c = useCredits();
  const free = !c || c.plan === 'free';

  return (
    <View style={{ flex: 1 }}>
      <StackHeader title={t('credits.title')} onBack={() => nav.pop()} />
      <ScreenScroll contentStyle={{ paddingTop: 4 }}>
        {!c ? (
          <ActivityIndicator color={colors.primary} style={{ marginTop: 40 }} />
        ) : (
          <>
            <Card style={{ alignItems: 'center', paddingVertical: spacing.lg }}>
              <CreditsRing
                size={128} stroke={9} fraction={remainingFraction(c)}
                label={free ? t('plan.free') : String(c.remaining)}
                sub={free ? undefined : t('credits.of', { n: c.monthly })}
                labelSize={free ? 18 : 24}
              />
              <Text style={styles.plan}>{t('credits.planLabel')} <Text style={{ color: colors.primary }}>{t(`plan.${c.plan}`)}</Text></Text>
              <Text style={styles.muted}>
                {free
                  ? t('credits.trialLeft', { a: c.trial_cards_left, b: c.trial_quiz_left })
                  : t('credits.renews', { date: formatRenewDate(c.renews_at, lang) })}
              </Text>
            </Card>

            {!free && (
              <Card style={{ marginTop: 10 }}>
                <Text style={styles.cardTitle}>{t('credits.thisMonth')}</Text>
                <View style={styles.row}><Text style={styles.muted}>{t('credits.chatUsed')}</Text><Text style={styles.val}>{c.chat_used}</Text></View>
                <View style={styles.row}><Text style={styles.muted}>{t('credits.photosUsed')}</Text><Text style={styles.val}>{c.photos_used}</Text></View>
              </Card>
            )}

            <Button title={t('credits.change')} variant="secondary" onPress={() => nav.push('PlanPick')} style={{ marginTop: spacing.lg }} />
          </>
        )}
      </ScreenScroll>
    </View>
  );
}

const styles = StyleSheet.create({
  plan: { fontSize: font.body, fontWeight: '600', color: colors.text, marginTop: 12 },
  muted: { fontSize: font.small, color: colors.textMuted, marginTop: 2 },
  cardTitle: { fontSize: font.small, fontWeight: '600', color: colors.text, marginBottom: 6 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 4 },
  val: { fontSize: font.small, color: colors.text, fontWeight: '600' },
});
