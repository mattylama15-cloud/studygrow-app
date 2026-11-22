import React, { useState } from 'react';
import { View, Text, StyleSheet, Pressable, ScrollView } from 'react-native';
import { colors, radius, spacing } from '../theme';
import { useApp } from '../state/AppContext';
import { useT } from '../i18n';
import { PLANS, choosePlan, useCredits, type PlanId } from '../credits';

// Výběr plánu při prvním spuštění (po výběru jazyka). Změna plánu později: ChangePlanScreen.
// Platby zatím nejsou: vybraný plán se rovnou nastaví, ať se dá vyzkoušet.
export function PlanPicker({ onDone, header }: { onDone: () => void; header?: React.ReactNode }) {
  const { t } = useT();
  const credits = useCredits();
  const [pick, setPick] = useState<PlanId>(credits?.plan && credits.plan !== 'free' ? credits.plan : 'pro');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(false);

  const submit = async () => {
    setBusy(true);
    setErr(false);
    try { await choosePlan(pick); onDone(); }
    catch { setErr(true); }
    setBusy(false);
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      {header}
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <Text style={styles.title}>{t('plan.title')}</Text>
        <Text style={styles.sub}>{t('plan.sub')}</Text>

        <View style={{ marginTop: 22, gap: 12 }}>
          {PLANS.map((p) => {
            const active = pick === p.id;
            return (
              <Pressable
                key={p.id}
                onPress={() => setPick(p.id)}
                accessibilityRole="radio"
                accessibilityState={{ selected: active }}
                style={({ pressed }) => [styles.card, active && styles.cardActive, pressed && { opacity: 0.9 }]}
              >
                {p.id === 'pro' && <View style={styles.badge}><Text style={styles.badgeText}>{t('plan.best')}</Text></View>}
                <View style={styles.cardTop}>
                  <Text style={styles.name}>{t(`plan.${p.id}`)}</Text>
                  {p.price ? (
                    <Text style={styles.price}>{p.price}<Text style={styles.per}> {t('plan.perMonth')}</Text></Text>
                  ) : (
                    <Text style={styles.price}>0 €</Text>
                  )}
                </View>
                <Text style={styles.desc}>{p.id === 'free' ? t('plan.freeDesc') : t('plan.credits', { n: p.credits })}</Text>
              </Pressable>
            );
          })}
        </View>

        <View style={{ marginTop: 'auto', paddingTop: spacing.xl }}>
          {err && <Text style={styles.err}>{t('plan.failed')}</Text>}
          <Pressable onPress={submit} disabled={busy} style={({ pressed }) => [styles.cta, (pressed || busy) && { opacity: 0.85 }]}>
            <Text style={styles.ctaText}>{busy ? '…' : t('plan.continue', { plan: t(`plan.${pick}`) })}</Text>
          </Pressable>
          <Text style={styles.note}>{t('plan.freeForNow')}</Text>
        </View>
      </ScrollView>
    </View>
  );
}

// Onboarding: plán se vybírá jednou, pak appka pokračuje na Domů.
export function PlanOnboardingScreen() {
  const { updateSettings } = useApp();
  return <PlanPicker onDone={() => updateSettings({ planChosen: true })} />;
}


const styles = StyleSheet.create({
  scroll: { flexGrow: 1, paddingHorizontal: 22, paddingTop: 40, paddingBottom: 26 },
  title: { fontSize: 26, fontWeight: '600', letterSpacing: -0.5, color: colors.text },
  sub: { fontSize: 14, lineHeight: 20, marginTop: 6, color: colors.textMuted },
  card: { backgroundColor: colors.surface, borderWidth: 0.5, borderColor: colors.border, borderRadius: 14, padding: 16 },
  cardActive: { borderWidth: 1.5, borderColor: colors.primary },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  name: { fontSize: 16, fontWeight: '600', color: colors.text },
  price: { fontSize: 16, fontWeight: '600', color: colors.text },
  per: { fontSize: 12, fontWeight: '400', color: colors.textMuted },
  desc: { fontSize: 13, color: colors.textMuted, marginTop: 4 },
  badge: { position: 'absolute', top: -10, right: 14, backgroundColor: colors.primary, borderRadius: 6, paddingHorizontal: 8, paddingVertical: 2 },
  badgeText: { fontSize: 11, fontWeight: '600', color: colors.onPrimary },
  cta: { backgroundColor: colors.primary, paddingVertical: 16, borderRadius: radius.lg, alignItems: 'center' },
  ctaText: { color: colors.onPrimary, fontSize: 15, fontWeight: '600' },
  note: { textAlign: 'center', fontSize: 12, color: colors.textMuted, marginTop: 10 },
  err: { color: colors.danger, fontSize: 13, textAlign: 'center', marginBottom: 10 },
});
