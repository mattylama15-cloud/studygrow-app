import React, { useEffect, useRef } from 'react';
import { View, Text, StyleSheet, ScrollView, Animated, Easing } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Circle } from 'react-native-svg';
import { Icon as Ionicons } from '../components/Icon';
import { Button } from '../components/ui';
import { colors, shadow } from '../theme';
import { useT } from '../i18n';

type Props = {
  onRegister: () => void;  // jde na registraci
  onSignIn: () => void;    // jde na prihlaseni
};

// Uvítání (verze A z návrhu): nahoře skutečné kousky appky přes sebe
// (Focus, série, kartička), pod nimi krátký nadpis a dvě tlačítka.
// Bez účtu do appky nejde — zkušební verze zdarma je vázaná na účet.
export function OnboardingScreen({ onRegister, onSignIn }: Props) {
  const { t } = useT();

  // Jemné vyplutí: ukázka, text, tlačítka.
  const anims = useRef([0, 1, 2].map(() => new Animated.Value(0))).current;
  useEffect(() => {
    Animated.stagger(120, anims.map((v) => Animated.timing(v, {
      toValue: 1, duration: 450, easing: Easing.out(Easing.cubic), useNativeDriver: true,
    }))).start();
  }, []);
  const fade = (i: number) => ({
    opacity: anims[i],
    transform: [{ translateY: anims[i].interpolate({ inputRange: [0, 1], outputRange: [14, 0] }) }],
  });

  const days = t('home.weekDays').split(',');

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top', 'bottom']}>
      <ScrollView contentContainerStyle={{ flexGrow: 1 }} showsVerticalScrollIndicator={false}>
        {/* ukázka appky */}
        <Animated.View style={[styles.stage, fade(0)]}>
          <View style={[styles.card, styles.focusCard]}>
            <Text style={styles.small}>{t('tab.focus')}</Text>
            <View style={{ alignItems: 'center', marginTop: 8 }}>
              <Ring size={112} />
              <Text style={styles.clock}>16:04</Text>
            </View>
          </View>

          <View style={[styles.card, styles.streakCard]}>
            <Text style={styles.streakTitle} numberOfLines={1}>{t('home.streakIn5', { n: 9 })}</Text>
            <View style={styles.week}>
              {days.slice(0, 6).map((d, i) => (
                <View key={i} style={{ alignItems: 'center', gap: 3, width: 20 }}>
                  {i < 5 ? (
                    <LinearGradient colors={[colors.primary, colors.primaryDark]} style={styles.dot}>
                      <Ionicons name="checkmark" size={11} color={colors.onPrimary} weight="bold" />
                    </LinearGradient>
                  ) : <View style={[styles.dot, styles.dotToday]} />}
                  <Text style={styles.weekLabel}>{d}</Text>
                </View>
              ))}
            </View>
          </View>

          <View style={[styles.card, styles.flashCard]}>
            <Text style={[styles.small, { letterSpacing: 0.5 }]}>{t('study.question')}</Text>
            <Text style={styles.q}>{t('welcome.demoQ')}</Text>
            <Text style={styles.a}>{t('welcome.demoA')}</Text>
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 14 }}>
              <View style={[styles.miniBtn, styles.miniBtnS]}><Text style={[styles.miniBtnText, { color: colors.danger }]} numberOfLines={1}>{t('study.dontKnow')}</Text></View>
              <LinearGradient colors={[colors.primary, colors.primaryDark]} style={styles.miniBtn}>
                <Text style={[styles.miniBtnText, { color: colors.onPrimary }]} numberOfLines={1}>{t('study.know')}</Text>
              </LinearGradient>
            </View>
          </View>
        </Animated.View>

        {/* text */}
        <Animated.View style={[styles.copy, fade(1)]}>
          <Text style={styles.brand}>Sapiora<Text style={{ color: colors.primary }}>.</Text></Text>
          <Text style={styles.title} accessibilityRole="header">{t('welcome.titleA')}</Text>
          <Text style={styles.sub}>{t('welcome.subA')}</Text>
        </Animated.View>

        {/* tlačítka */}
        <Animated.View style={[styles.actions, fade(2)]}>
          <Button title={t('welcome.startFree')} onPress={onRegister} />
          <Button title={t('welcome.haveAccount')} variant="ghost" onPress={onSignIn} />
        </Animated.View>
      </ScrollView>
    </SafeAreaView>
  );
}

function Ring({ size }: { size: number }) {
  const sw = 8, r = (size - sw) / 2, c = 2 * Math.PI * r;
  return (
    <Svg width={size} height={size} style={{ transform: [{ rotate: '-90deg' }] }}>
      <Circle cx={size / 2} cy={size / 2} r={r} stroke={colors.border} strokeWidth={sw} fill="none" />
      <Circle cx={size / 2} cy={size / 2} r={r} stroke={colors.primary} strokeWidth={sw} fill="none"
        strokeDasharray={`${c}`} strokeDashoffset={c * 0.36} strokeLinecap="round" />
    </Svg>
  );
}

const styles = StyleSheet.create({
  stage: { height: 400, marginTop: 4, marginHorizontal: 16, position: 'relative' },
  card: { position: 'absolute', backgroundColor: colors.surface, borderWidth: 0.5, borderColor: colors.edge, ...shadow.card },
  focusCard: { left: 10, top: 30, width: 176, paddingHorizontal: 16, paddingTop: 14, paddingBottom: 16, borderRadius: 22, transform: [{ rotate: '-7deg' }] },
  streakCard: { right: 2, top: 24, width: 176, paddingHorizontal: 14, paddingTop: 12, paddingBottom: 10, borderRadius: 18, transform: [{ rotate: '6deg' }] },
  flashCard: { left: 24, right: 24, top: 176, paddingHorizontal: 20, paddingVertical: 18, borderRadius: 24, transform: [{ rotate: '-1.5deg' }] },
  small: { fontSize: 13, color: colors.textMuted },
  clock: { position: 'absolute', top: 40, fontSize: 24, fontWeight: '300', color: colors.text, letterSpacing: -0.8 },
  streakTitle: { fontSize: 15, fontWeight: '600', color: colors.text },
  week: { flexDirection: 'row', gap: 3, marginTop: 8 },
  dot: { width: 18, height: 18, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  dotToday: { borderWidth: 2, borderColor: colors.primary },
  weekLabel: { fontSize: 11, color: colors.textMuted },
  q: { fontSize: 24, fontWeight: '600', color: colors.text, letterSpacing: -0.5, marginTop: 20 },
  a: { fontSize: 15, color: colors.textMuted, marginTop: 8, paddingTop: 8, borderTopWidth: 0.5, borderTopColor: colors.border },
  miniBtn: { flex: 1, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
  miniBtnS: { backgroundColor: colors.surfaceMuted },
  miniBtnText: { fontSize: 15, fontWeight: '600' },
  copy: { paddingHorizontal: 16 },
  brand: { fontSize: 20, fontWeight: '700', color: colors.text, letterSpacing: -0.5 },
  title: { fontSize: 32, fontWeight: '700', color: colors.text, letterSpacing: -0.9, lineHeight: 36, marginTop: 6 },
  sub: { fontSize: 17, color: colors.textMuted, marginTop: 10, lineHeight: 23 },
  actions: { marginTop: 'auto', paddingHorizontal: 16, paddingTop: 20, paddingBottom: 12, gap: 4 },
});
