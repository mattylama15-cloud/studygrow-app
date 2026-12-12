import React from 'react';
import { View, Text, StyleSheet, ActivityIndicator } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Icon as Ionicons } from '../components/Icon';
import { colors, shadow } from '../theme';
import { Button, ScreenScroll, SectionHeader, StackHeader } from '../components/ui';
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
            <View style={[styles.hero, styles.raised]}>
              <CreditsRing
                size={170} stroke={12} fraction={remainingFraction(c)}
                label={free ? t('plan.free') : String(c.remaining)}
                sub={free ? undefined : t('credits.of', { n: c.monthly })}
                labelSize={free ? 24 : 38}
              />
              <Text style={styles.plan}>{t('credits.planLabel')} <Text style={{ color: colors.primary }}>{t(`plan.${c.plan}`)}</Text></Text>
              <Text style={styles.muted}>
                {free
                  ? t('credits.trialLeft', { a: c.trial_cards_left, b: c.trial_quiz_left })
                  : t('credits.renews', { date: formatRenewDate(c.renews_at, lang) })}
              </Text>
            </View>

            {!free && (
              <>
                <SectionHeader title={t('credits.thisMonth')} />
                <View style={[styles.group, styles.raised]}>
                  <UsageRow icon="chatbubble-outline" label={t('credits.chatUsed')} value={c.chat_used} />
                  <UsageRow icon="camera-outline" label={t('credits.photosUsed')} value={c.photos_used} last />
                </View>
              </>
            )}

            <Button title={t('credits.change')} variant="secondary" onPress={() => nav.push('PlanPick')} style={{ marginTop: 20 }} />
          </>
        )}
      </ScreenScroll>
    </View>
  );
}

// Řádek seznamu bez šipky: ikona v dlaždici, popisek, počet vpravo.
function UsageRow({ icon, label, value, last }: { icon: string; label: string; value: number; last?: boolean }) {
  return (
    <View style={styles.row}>
      <LinearGradient colors={colors.tile} style={styles.rowIcon}>
        <Ionicons name={icon} size={19} color={colors.primary} />
      </LinearGradient>
      <View style={[styles.rowBody, !last && styles.rowSep]}>
        <Text style={styles.rowTitle} numberOfLines={1}>{label}</Text>
        <Text style={styles.rowValue}>{value}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  raised: { backgroundColor: colors.surface, borderWidth: 0.5, borderColor: colors.edge, ...shadow.card },
  hero: { alignItems: 'center', borderRadius: 18, paddingTop: 24, paddingHorizontal: 16, paddingBottom: 20 },
  plan: { fontSize: 20, fontWeight: '600', color: colors.text, marginTop: 14, letterSpacing: -0.3 },
  muted: { fontSize: 15, color: colors.textMuted, marginTop: 2, textAlign: 'center' },
  group: { borderRadius: 16, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingLeft: 14, minHeight: 46 },
  rowIcon: { width: 30, height: 30, borderRadius: 9, alignItems: 'center', justifyContent: 'center', borderWidth: 0.5, borderColor: colors.edge, ...shadow.soft },
  rowBody: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'stretch', paddingRight: 14, minHeight: 46 },
  rowSep: { borderBottomWidth: 0.5, borderBottomColor: colors.border },
  rowTitle: { flex: 1, fontSize: 17, color: colors.text, letterSpacing: -0.4 },
  rowValue: { fontSize: 17, color: colors.textMuted },
});
