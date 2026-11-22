import React, { useState } from 'react';
import { View, Text, StyleSheet, Pressable, ScrollView, Modal } from 'react-native';
import { colors, radius, spacing } from '../theme';
import { Button, StackHeader } from '../components/ui';
import { LegalSheet } from '../components/LegalSheet';
import { useNav } from '../navigation/Navigator';
import { useT } from '../i18n';
import { PLANS, choosePlan, useCredits, formatRenewDate, type PlanId } from '../credits';

// Změna plánu z Nastavení → Plán a kredity. Texty odpovídají pravidlům obchodů:
// upgrade platí hned (obchod odečte nevyužitou část), downgrade a zrušení až od
// dalšího období, peníze za zaplacené období se nevracejí.
// Platby zatím nejsou spuštěné — změna i zrušení se do té doby provedou hned (dev_set_plan).
const RANK: Record<PlanId, number> = { free: 0, plus: 1, pro: 2 };

export function ChangePlanScreen() {
  const nav = useNav();
  const { t, lang } = useT();
  const c = useCredits();
  const current: PlanId = c?.plan ?? 'free';
  const paid = PLANS.filter((p) => p.id !== 'free');
  const [pick, setPick] = useState<PlanId>(current === 'pro' ? 'plus' : 'pro');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(false);
  const [info, setInfo] = useState<string | null>(null);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [legal, setLegal] = useState<'terms' | 'privacy' | null>(null);

  const date = c ? formatRenewDate(c.renews_at, lang) : '';
  const name = (id: PlanId) => t(`plan.${id}`);
  const notice = pick === current ? null
    : current === 'free' ? t('change.start')
    : RANK[pick] > RANK[current] ? t('change.upgrade', { plan: name(pick), old: name(current) })
    : t('change.downgrade', { plan: name(pick), old: name(current), date });

  const apply = async (plan: PlanId) => {
    setBusy(true);
    setErr(false);
    try { await choosePlan(plan); nav.pop(); }
    catch { setErr(true); }
    setBusy(false);
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <StackHeader title={t('change.title')} onBack={() => nav.pop()} />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={{ gap: 12, marginTop: 8 }}>
          {paid.map((p) => {
            const isCurrent = p.id === current;
            const active = pick === p.id && !isCurrent;
            return (
              <Pressable
                key={p.id}
                disabled={isCurrent}
                onPress={() => setPick(p.id)}
                accessibilityRole="radio"
                accessibilityState={{ selected: active, disabled: isCurrent }}
                style={({ pressed }) => [styles.card, active && styles.cardActive, isCurrent && { opacity: 0.7 }, pressed && { opacity: 0.9 }]}
              >
                {isCurrent && <View style={styles.badge}><Text style={styles.badgeText}>{t('change.current')}</Text></View>}
                <View style={styles.cardTop}>
                  <Text style={styles.name}>{name(p.id)}</Text>
                  <Text style={styles.price}>{p.price}<Text style={styles.per}> {t('plan.perMonth')}</Text></Text>
                </View>
                <Text style={styles.desc}>{t('plan.credits', { n: p.credits })}</Text>
              </Pressable>
            );
          })}
        </View>

        {notice && <View style={styles.notice}><Text style={styles.noticeText}>{notice}</Text></View>}

        <View style={{ marginTop: 'auto', paddingTop: spacing.xl }}>
          {err && <Text style={styles.err}>{t('plan.failed')}</Text>}
          <Button title={busy ? '…' : t('change.go', { plan: name(pick) })} onPress={() => apply(pick)} disabled={busy || pick === current} />
          <Text style={styles.small}>{t('change.autoRenew')}</Text>
          <View style={styles.links}>
            <Text style={styles.link} onPress={() => setLegal('terms')}>{t('settings.terms')}</Text>
            <Text style={styles.sep}>·</Text>
            <Text style={styles.link} onPress={() => setLegal('privacy')}>{t('settings.privacy')}</Text>
            <Text style={styles.sep}>·</Text>
            <Text style={styles.link} onPress={() => setInfo(t('change.restoreNone'))}>{t('change.restore')}</Text>
          </View>
          {info && <Text style={styles.small}>{info}</Text>}
          {current !== 'free' && (
            <Text style={styles.cancel} onPress={() => setCancelOpen(true)}>{t('change.cancel')}</Text>
          )}
        </View>
      </ScrollView>

      <Modal visible={cancelOpen} transparent animationType="fade" onRequestClose={() => !busy && setCancelOpen(false)}>
        <View style={styles.backdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => !busy && setCancelOpen(false)} />
          <View style={styles.sheet}>
            <Text style={styles.sheetTitle}>{t('change.cancelTitle')}</Text>
            <Text style={styles.sheetSub}>{t('change.cancelSub', { plan: name(current), date })}</Text>
            {err && <Text style={styles.err}>{t('plan.failed')}</Text>}
            <View style={{ flexDirection: 'row', gap: 10, marginTop: spacing.lg }}>
              <Button title={t('change.keep')} variant="secondary" onPress={() => setCancelOpen(false)} disabled={busy} style={{ flex: 1 }} />
              <Button title={busy ? '…' : t('change.cancelAction')} variant="danger" disabled={busy}
                onPress={async () => { await apply('free'); setCancelOpen(false); }} style={{ flex: 1 }} />
            </View>
          </View>
        </View>
      </Modal>

      <LegalSheet page={legal} onClose={() => setLegal(null)} />
    </View>
  );
}

const styles = StyleSheet.create({
  scroll: { flexGrow: 1, paddingHorizontal: spacing.lg, paddingBottom: 26 },
  card: { backgroundColor: colors.surface, borderWidth: 0.5, borderColor: colors.border, borderRadius: 14, padding: 16 },
  cardActive: { borderWidth: 1.5, borderColor: colors.primary },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  name: { fontSize: 16, fontWeight: '600', color: colors.text },
  price: { fontSize: 16, fontWeight: '600', color: colors.text },
  per: { fontSize: 12, fontWeight: '400', color: colors.textMuted },
  desc: { fontSize: 13, color: colors.textMuted, marginTop: 4 },
  badge: { position: 'absolute', top: -10, right: 14, backgroundColor: colors.surfaceMuted, borderWidth: 0.5, borderColor: colors.border, borderRadius: 6, paddingHorizontal: 8, paddingVertical: 2 },
  badgeText: { fontSize: 11, fontWeight: '600', color: colors.text },
  notice: { marginTop: spacing.lg, backgroundColor: colors.amberSoft, borderRadius: radius.md, padding: 12 },
  noticeText: { fontSize: 13, lineHeight: 19, color: colors.text },
  small: { fontSize: 12, lineHeight: 17, color: colors.textMuted, textAlign: 'center', marginTop: 10 },
  links: { flexDirection: 'row', justifyContent: 'center', flexWrap: 'wrap', gap: 6, marginTop: 8 },
  link: { fontSize: 12, color: colors.primary, fontWeight: '500' },
  sep: { fontSize: 12, color: colors.textFaint },
  cancel: { fontSize: 14, color: colors.danger, textAlign: 'center', marginTop: spacing.lg, fontWeight: '500' },
  err: { color: colors.danger, fontSize: 13, textAlign: 'center', marginBottom: 10 },
  backdrop: { flex: 1, backgroundColor: 'rgba(10, 14, 20, 0.6)', justifyContent: 'center', padding: spacing.xl },
  sheet: { backgroundColor: colors.surface, borderRadius: radius.lg, padding: spacing.lg, borderWidth: 1, borderColor: colors.accentLine },
  sheetTitle: { fontSize: 18, fontWeight: '600', color: colors.text },
  sheetSub: { fontSize: 13, color: colors.textMuted, marginTop: 6, lineHeight: 19 },
});
