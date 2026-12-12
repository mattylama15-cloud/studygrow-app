import React, { useState } from 'react';
import { View, Text, StyleSheet, Pressable, ScrollView } from 'react-native';
import { Modal } from '../components/Modal';
import { colors } from '../theme';
import { Icon as Ionicons } from '../components/Icon';
import { Button, StackHeader } from '../components/ui';
import { PlanCard } from './PlanScreen';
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
        <View style={{ marginTop: 0 }}>
          {paid.map((p) => {
            const isCurrent = p.id === current;
            return (
              <PlanCard
                key={p.id}
                id={p.id}
                price={p.price}
                desc={t('plan.credits', { n: p.credits })}
                selected={pick === p.id && !isCurrent}
                disabled={isCurrent}
                badge={isCurrent ? t('change.current') : undefined}
                badgeMuted
                onPress={() => setPick(p.id)}
              />
            );
          })}
        </View>

        {notice && (
          <View style={styles.notice}>
            <Ionicons name="information-circle-outline" size={20} color={colors.primary} />
            <Text style={styles.noticeText}>{notice}</Text>
          </View>
        )}

        <View style={{ marginTop: 'auto', paddingTop: 24 }}>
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
            <View style={{ gap: 10, marginTop: 16 }}>
              <Button title={t('change.keep')} onPress={() => setCancelOpen(false)} disabled={busy} />
              <Button title={busy ? '…' : t('change.cancelAction')} variant="danger" disabled={busy}
                onPress={async () => { await apply('free'); setCancelOpen(false); }} />
            </View>
          </View>
        </View>
      </Modal>

      <LegalSheet page={legal} onClose={() => setLegal(null)} />
    </View>
  );
}

const styles = StyleSheet.create({
  scroll: { flexGrow: 1, paddingHorizontal: 16, paddingBottom: 26 },
  notice: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 16, backgroundColor: colors.primarySoft, borderRadius: 14, paddingVertical: 11, paddingHorizontal: 14 },
  noticeText: { flex: 1, fontSize: 14, lineHeight: 19, color: colors.text },
  small: { fontSize: 12, lineHeight: 17, color: colors.textMuted, textAlign: 'center', marginTop: 8 },
  links: { flexDirection: 'row', justifyContent: 'center', flexWrap: 'wrap', gap: 6, marginTop: 8 },
  link: { fontSize: 12, color: colors.primary },
  sep: { fontSize: 12, color: colors.textFaint },
  cancel: { fontSize: 15, color: colors.danger, textAlign: 'center', marginTop: 14, fontWeight: '600', paddingVertical: 8 },
  err: { color: colors.danger, fontSize: 13, textAlign: 'center', marginBottom: 10 },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'center', alignItems: 'center', padding: 28 },
  sheet: { width: '100%', maxWidth: 340, backgroundColor: colors.surface, borderRadius: 22, paddingHorizontal: 18, paddingTop: 20, paddingBottom: 16 },
  sheetTitle: { fontSize: 18, fontWeight: '700', color: colors.text, textAlign: 'center', letterSpacing: -0.3 },
  sheetSub: { fontSize: 15, color: colors.textMuted, marginTop: 6, lineHeight: 21, textAlign: 'center' },
});
