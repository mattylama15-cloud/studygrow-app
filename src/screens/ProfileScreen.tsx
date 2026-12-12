import React from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Icon as Ionicons } from '../components/Icon';
import { colors, shadow } from '../theme';
import { supabase } from '../auth/supabase';
import { ScreenScroll, StackHeader } from '../components/ui';
import { useApp } from '../state/AppContext';
import { useNav } from '../navigation/Navigator';
import { formatMinutes } from '../utils';
import { useT } from '../i18n';

// Profil: iniciála, jméno a šest čísel ze studia. Level / XP se neukazuje.
export function ProfileScreen() {
  const { state } = useApp();
  const { t, lang } = useT();
  const nav = useNav();
  const { stats, settings } = state;
  // Stejné jméno jako v Nastavení: vyplněné jméno, jinak začátek e-mailu.
  const [email, setEmail] = React.useState<string | null>(null);
  React.useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setEmail(data.session?.user.email ?? null));
  }, []);
  const name = settings.name?.trim() || (email ? email.split('@')[0] : '') || t('profile.defaultName');

  const tiles: { icon: string; value: string; label: string }[] = [
    { icon: 'checkmark-circle-outline', value: String(stats.streak), label: t('profile.stat.streak') },
    { icon: 'trophy-outline', value: String(stats.bestStreak), label: t('profile.stat.bestStreak') },
    { icon: 'time-outline', value: formatMinutes(stats.totalFocusMinutes, lang), label: t('profile.stat.totalFocus') },
    { icon: 'repeat-outline', value: String(stats.reviewsDone), label: t('profile.stat.reviews') },
    { icon: 'albums-outline', value: String(state.cards.length), label: t('profile.stat.cards') },
    { icon: 'help-circle-outline', value: String(state.savedQuizzes?.length ?? 0), label: t('profile.stat.tests') },
  ];

  return (
    <View style={{ flex: 1 }}>
      <StackHeader title={t('profile.title')} onBack={() => nav.setTab('Home')} />
      <ScreenScroll contentStyle={{ paddingTop: 4 }}>
        {/* identita */}
        <View style={[styles.idCard, styles.raised]}>
          <View style={styles.bigAvatar}><Text style={styles.avatarText}>{name[0].toUpperCase()}</Text></View>
          <Text style={styles.name} numberOfLines={1}>{name}</Text>
          {email ? <Text style={styles.mail} numberOfLines={1}>{email}</Text> : null}
        </View>

        {/* statistiky */}
        <View style={styles.grid}>
          {tiles.map((s) => (
            <View key={s.label} style={[styles.tile, styles.raised]}>
              <Ionicons name={s.icon} size={22} color={colors.primary} />
              <View>
                <Text style={styles.tileValue} numberOfLines={1}>{s.value}</Text>
                <Text style={styles.tileLabel} numberOfLines={1}>{s.label}</Text>
              </View>
            </View>
          ))}
        </View>

        <View style={[styles.group, styles.raised]}>
          <Pressable onPress={() => nav.push('Settings')} accessibilityRole="button"
            style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.surfaceMuted }]}>
            <LinearGradient colors={colors.tile} style={styles.rowIcon}>
              <Ionicons name="settings-outline" size={19} color={colors.primary} />
            </LinearGradient>
            <View style={styles.rowBody}>
              <Text style={styles.rowTitle} numberOfLines={1}>{t('settings.title')}</Text>
              <Ionicons name="chevron-forward" size={15} color={colors.textFaint} />
            </View>
          </Pressable>
        </View>
      </ScreenScroll>
    </View>
  );
}

const styles = StyleSheet.create({
  raised: { backgroundColor: colors.surface, borderWidth: 0.5, borderColor: colors.edge, ...shadow.card },
  idCard: { alignItems: 'center', borderRadius: 18, paddingTop: 22, paddingHorizontal: 16, paddingBottom: 18 },
  // Iniciála „vmáčknutá“ do karty, písmeno v barvě akcentu.
  bigAvatar: { width: 76, height: 76, borderRadius: 38, backgroundColor: colors.bgAlt, alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontSize: 30, fontWeight: '600', color: colors.primary },
  name: { fontSize: 22, fontWeight: '700', color: colors.text, letterSpacing: -0.4, marginTop: 10 },
  mail: { fontSize: 13, color: colors.textMuted, marginTop: 2 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 20 },
  tile: { width: '48.5%', flexGrow: 1, flexBasis: '45%', borderRadius: 16, paddingVertical: 12, paddingHorizontal: 14, minHeight: 84, justifyContent: 'space-between', gap: 8 },
  tileValue: { fontSize: 16, fontWeight: '600', color: colors.text, letterSpacing: -0.3 },
  tileLabel: { fontSize: 13, color: colors.textMuted },
  group: { borderRadius: 16, overflow: 'hidden', marginTop: 20 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingLeft: 14, minHeight: 46 },
  rowIcon: { width: 30, height: 30, borderRadius: 9, alignItems: 'center', justifyContent: 'center', borderWidth: 0.5, borderColor: colors.edge, ...shadow.soft },
  rowBody: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'stretch', paddingRight: 14, minHeight: 46 },
  rowTitle: { flex: 1, fontSize: 17, color: colors.text, letterSpacing: -0.4 },
});
