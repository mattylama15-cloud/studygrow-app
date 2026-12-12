import React, { useState } from 'react';
import { View, Text, StyleSheet, Pressable, ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors, shadow } from '../theme';
import { Button } from '../components/ui';
import { useApp } from '../state/AppContext';
import { useT } from '../i18n';
import { PLANS, choosePlan, useCredits, type PlanId } from '../credits';

// Karta plánu s kolečkem výběru. Vybraná má zelený obrys, odznak sedí na horní hraně.
// Sdílí ji výběr plánu při prvním spuštění i Změna plánu (ChangePlanScreen).
export function PlanCard({ id, price, desc, selected, disabled, badge, badgeMuted, onPress }: {
  id: PlanId; price: string | null; desc: string; selected: boolean; disabled?: boolean;
  badge?: string; badgeMuted?: boolean; onPress: () => void;
}) {
  const { t } = useT();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="radio"
      accessibilityState={{ selected, disabled }}
      style={({ pressed }) => [planStyles.card, selected && planStyles.cardActive, disabled && { opacity: 0.55 }, pressed && { opacity: 0.9 }]}
    >
      {selected
        ? <View style={[planStyles.radio, { backgroundColor: colors.primary }]}><View style={planStyles.radioDot} /></View>
        : <View style={[planStyles.radio, { backgroundColor: colors.bgAlt }]} />}
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={planStyles.name}>{t(`plan.${id}`)}</Text>
        <Text style={planStyles.desc}>{desc}</Text>
      </View>
      <Text style={planStyles.price}>{price ?? '0 €'}{price ? <Text style={planStyles.per}> {t('plan.perMonth')}</Text> : null}</Text>
      {badge ? (
        <View style={[planStyles.badge, badgeMuted ? { backgroundColor: colors.bgAlt } : { backgroundColor: colors.primary }]}>
          <Text style={[planStyles.badgeText, { color: badgeMuted ? colors.textMuted : colors.onPrimary }]}>{badge}</Text>
        </View>
      ) : null}
    </Pressable>
  );
}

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
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top', 'bottom']}>
      {header}
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <Text style={styles.title}>{t('plan.title')}</Text>
        <Text style={styles.sub}>{t('plan.sub')}</Text>

        <View style={{ marginTop: 12 }}>
          {PLANS.map((p) => (
            <PlanCard
              key={p.id}
              id={p.id}
              price={p.price}
              desc={p.id === 'free' ? t('plan.freeDesc') : t('plan.credits', { n: p.credits })}
              selected={pick === p.id}
              badge={p.id === 'pro' ? t('plan.best') : undefined}
              onPress={() => setPick(p.id)}
            />
          ))}
        </View>

        <View style={{ marginTop: 'auto', paddingTop: 24 }}>
          {err && <Text style={styles.err}>{t('plan.failed')}</Text>}
          <Button title={busy ? '…' : t('plan.continue', { plan: t(`plan.${pick}`) })} onPress={submit} disabled={busy} />
          <Text style={styles.note}>{t('plan.freeForNow')}</Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

// Onboarding: plán se vybírá jednou, pak appka pokračuje na Domů.
export function PlanOnboardingScreen() {
  const { updateSettings } = useApp();
  return <PlanPicker onDone={() => updateSettings({ planChosen: true })} />;
}


const styles = StyleSheet.create({
  scroll: { flexGrow: 1, paddingHorizontal: 16, paddingTop: 30, paddingBottom: 20 },
  title: { fontSize: 28, fontWeight: '700', letterSpacing: -0.5, color: colors.text },
  sub: { fontSize: 15, lineHeight: 20, marginTop: 2, color: colors.textMuted },
  note: { textAlign: 'center', fontSize: 12, lineHeight: 17, color: colors.textMuted, marginTop: 8 },
  err: { color: colors.danger, fontSize: 13, textAlign: 'center', marginBottom: 10 },
});

const planStyles = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, borderRadius: 18, marginTop: 12, backgroundColor: colors.surface, borderWidth: 0.5, borderColor: colors.edge, ...shadow.card },
  cardActive: { borderWidth: 2, borderColor: colors.primary, padding: 14.5 },
  radio: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  radioDot: { width: 9, height: 9, borderRadius: 5, backgroundColor: colors.onPrimary },
  name: { fontSize: 18, fontWeight: '600', color: colors.text },
  desc: { fontSize: 13, color: colors.textMuted, marginTop: 2 },
  price: { fontSize: 17, fontWeight: '600', color: colors.text, textAlign: 'right' },
  per: { fontSize: 13, fontWeight: '400', color: colors.textMuted },
  badge: { position: 'absolute', top: -10, right: 14, height: 24, paddingHorizontal: 9, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  badgeText: { fontSize: 13, fontWeight: '600' },
});
