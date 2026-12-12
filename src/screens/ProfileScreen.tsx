import React from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import { Icon as Ionicons } from '../components/Icon';
import { LinearGradient } from 'expo-linear-gradient';
import { colors, font, radius, spacing, shadow, gradients, isDark } from '../theme';
import { supabase } from '../auth/supabase';
import { Card, ScreenScroll, StatTile, StackHeader } from '../components/ui';
import { useApp } from '../state/AppContext';
import { useNav } from '../navigation/Navigator';
import { formatMinutes, levelFromXp } from '../utils';
import { useT } from '../i18n';

export function ProfileScreen() {
  const { state } = useApp();
  const { t, lang } = useT();
  const nav = useNav();
  const { stats, settings } = state;
  const lvl = levelFromXp(stats.xp);
  // Stejné jméno jako v Nastavení: vyplněné jméno, jinak začátek e-mailu.
  const [email, setEmail] = React.useState<string | null>(null);
  React.useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setEmail(data.session?.user.email ?? null));
  }, []);
  const name = settings.name?.trim() || (email ? email.split('@')[0] : '') || t('profile.defaultName');

  return (
    <View style={{ flex: 1 }}>
      <StackHeader title={t('profile.title')} onBack={() => nav.setTab('Home')} />
      <ScreenScroll>

      {/* identity card */}
      {/* Ve tmavém režimu tmavý přechod, ve světlém bílá karta jako ostatní. */}
      <LinearGradient colors={(isDark ? gradients.night : [colors.surface, colors.surface]) as [string, string]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.idCard, !isDark && styles.idCardLight]}>
        <View style={styles.bigAvatar}><Text style={styles.avatarText}>{name[0].toUpperCase()}</Text></View>
        <Text style={styles.name}>{name}</Text>
        <View style={styles.levelPill}>
          <Ionicons name="star" size={13} color="#FBBF24" />
          <Text style={styles.levelPillText}>{t('profile.levelPill', { level: lvl.level, xp: stats.xp })}</Text>
        </View>
        <View style={styles.xpTrack}><View style={[styles.xpFill, { width: `${lvl.progress * 100}%` }]} /></View>
        <Text style={styles.xpHint}>{t('profile.xpToNext', { n: lvl.needed - lvl.intoLevel, level: lvl.level + 1 })}</Text>
      </LinearGradient>

      {/* stats */}
      <View style={{ flexDirection: 'row', gap: 10, marginTop: spacing.md }}>
        <StatTile icon="flame" value={`${stats.streak}`} label={t('profile.stat.streak')} color={colors.amber} />
        <StatTile icon="trophy" value={`${stats.bestStreak}`} label={t('profile.stat.bestStreak')} color={colors.accent} />
      </View>
      <View style={{ flexDirection: 'row', gap: 10, marginTop: 10 }}>
        <StatTile icon="timer" value={formatMinutes(stats.totalFocusMinutes, lang)} label={t('profile.stat.totalFocus')} color={colors.primary} />
        <StatTile icon="star" value={`${stats.xp}`} label={t('profile.stat.xp')} color={colors.star} />
      </View>
      <View style={{ flexDirection: 'row', gap: 10, marginTop: 10 }}>
        <StatTile icon="albums" value={`${state.cards.length}`} label={t('profile.stat.cards')} color={colors.blue} />
        <StatTile icon="repeat" value={`${stats.reviewsDone}`} label={t('profile.stat.reviews')} color={colors.pink} />
      </View>

      <Card style={{ marginTop: spacing.lg }} onPress={() => nav.push('Settings')}>
        <View style={styles.linkRow}>
          <Ionicons name="settings-outline" size={20} color={colors.text} />
          <Text style={styles.linkText}>{t('settings.title')}</Text>
          <Ionicons name="chevron-forward" size={18} color={colors.textFaint} />
        </View>
      </Card>
    </ScreenScroll>
    </View>
  );
}

const styles = StyleSheet.create({
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.lg },
  h1: { fontSize: font.h1, fontWeight: '700', color: colors.text },
  idCard: { alignItems: 'center', borderRadius: radius.xl, padding: spacing.xl, ...shadow.card },
  idCardLight: { borderWidth: 0.5, borderColor: colors.border },
  bigAvatar: { width: 72, height: 72, borderRadius: radius.pill, backgroundColor: isDark ? 'rgba(255,255,255,0.15)' : colors.primarySoft, alignItems: 'center', justifyContent: 'center', marginBottom: spacing.md },
  avatarText: { fontSize: 30, fontWeight: '600', color: isDark ? '#fff' : colors.primary },
  name: { fontSize: font.h2, fontWeight: '700', color: isDark ? '#fff' : colors.text },
  levelPill: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: isDark ? 'rgba(255,255,255,0.15)' : colors.surfaceMuted, paddingHorizontal: 12, paddingVertical: 6, borderRadius: radius.pill, marginTop: spacing.sm },
  levelPillText: { color: isDark ? '#fff' : colors.text, fontWeight: '700', fontSize: font.small },
  xpTrack: { height: 8, borderRadius: 4, backgroundColor: isDark ? 'rgba(255,255,255,0.2)' : colors.border, overflow: 'hidden', alignSelf: 'stretch', marginTop: spacing.md },
  xpFill: { height: 8, borderRadius: 4, backgroundColor: isDark ? '#34D399' : colors.primary },
  xpHint: { color: isDark ? 'rgba(255,255,255,0.8)' : colors.textMuted, fontSize: font.tiny, marginTop: 6 },
  linkRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  linkText: { flex: 1, fontSize: font.body, fontWeight: '700', color: colors.text },
});
