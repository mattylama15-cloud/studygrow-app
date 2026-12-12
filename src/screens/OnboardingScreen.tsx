import React, { useEffect, useRef, useState } from 'react';
import { View, Text, StyleSheet, Pressable, Animated, Easing, AccessibilityInfo, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import { isDark } from '../theme';
import { useT } from '../i18n';

type Props = {
  onRegister: () => void;  // jde na registraci
  onSignIn: () => void;    // jde na prihlaseni
};

// Uvítání „Značková plocha“ (schválený směr 1): celá obrazovka v barvě
// značky, uprostřed kartička, která se ve 3D otáčí z otázky na odpověď.
// Bez účtu do appky nejde — zkušební verze zdarma je vázaná na účet.

// Barvy plochy: světle sytá smaragdová, tmavě téměř černá se zeleným nádechem.
const BG = isDark ? ['#0F5A47', '#073A2E', '#020C09'] as const : ['#12B48D', '#00876A', '#00563F'] as const;
const CARD = isDark ? '#1E1E21' : '#FFFFFF';
const CARD_TEXT = isDark ? '#FFFFFF' : '#0B0B0D';
const CARD_MUTED = isDark ? 'rgba(235,235,245,0.55)' : 'rgba(60,60,67,0.6)';

export function OnboardingScreen({ onRegister, onSignIn }: Props) {
  const { t } = useT();
  const { height } = useWindowDimensions();
  const small = height < 700; // iPhone SE a menší: menší kartička

  // Otáčení kartičky: otázka → odpověď → otázka, pořád dokola.
  // Při zapnutém „Omezit pohyb“ zůstane kartička v klidu.
  const spin = useRef(new Animated.Value(0)).current;
  const [reduceMotion, setReduceMotion] = useState(false);
  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setReduceMotion).catch(() => {});
  }, []);
  useEffect(() => {
    if (reduceMotion) return;
    const turn = (to: number) => Animated.timing(spin, { toValue: to, duration: 900, easing: Easing.inOut(Easing.cubic), useNativeDriver: true });
    const loop = Animated.loop(Animated.sequence([
      Animated.delay(2400), turn(1), Animated.delay(3200), turn(2), Animated.timing(spin, { toValue: 0, duration: 0, useNativeDriver: true }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [reduceMotion]);
  const front = spin.interpolate({ inputRange: [0, 1, 2], outputRange: ['0deg', '180deg', '360deg'] });
  const back = spin.interpolate({ inputRange: [0, 1, 2], outputRange: ['180deg', '360deg', '540deg'] });
  // Viditelnost stran řídíme i průhledností — skrytí zadní strany (backfaceVisibility)
  // nefunguje spolehlivě ve všech prohlížečích.
  const frontOp = spin.interpolate({ inputRange: [0, 0.5, 0.501, 1.5, 1.501, 2], outputRange: [1, 1, 0, 0, 1, 1] });
  const backOp = spin.interpolate({ inputRange: [0, 0.5, 0.501, 1.5, 1.501, 2], outputRange: [0, 0, 1, 1, 0, 0] });

  // Jemné vyplutí textu a tlačítek po otevření
  const enter = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(enter, { toValue: 1, duration: 600, delay: 150, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, []);
  const rise = { opacity: enter, transform: [{ translateY: enter.interpolate({ inputRange: [0, 1], outputRange: [16, 0] }) }] };

  const cardW = small ? 220 : 258, cardH = small ? 250 : 300;

  return (
    <LinearGradient colors={BG} locations={[0, 0.42, 1]} style={{ flex: 1 }}>
      <StatusBar style="light" />
      <SafeAreaView style={{ flex: 1 }} edges={['top', 'bottom']}>
        {/* kartička */}
        <View style={[styles.stage, { height: cardH + 50 }]}>
          <View style={styles.glow} />
          <View style={[styles.peek, { width: cardW - 28, height: cardH - 10, transform: [{ translateX: -46 }, { rotate: '-8deg' }] }]} />
          <View style={[styles.peek, { width: cardW - 28, height: cardH - 10, transform: [{ translateX: 46 }, { rotate: '8deg' }] }]} />
          <View style={{ width: cardW, height: cardH }} accessible accessibilityLabel={`${t('welcome.demoQ2')} ${t('welcome.demoA2')}`}>
            <Animated.View style={[styles.face, { opacity: frontOp, transform: [{ perspective: 1100 }, { rotateY: front }] }]}>
              <Text style={styles.label}>{t('study.question')}</Text>
              <Text style={[styles.q, small && { fontSize: 26 }]}>{t('welcome.demoQ2')}</Text>
              <Text style={styles.hint}>{t('study.tapForAnswer')}</Text>
            </Animated.View>
            <Animated.View pointerEvents="none" style={[styles.face, { opacity: backOp, transform: [{ perspective: 1100 }, { rotateY: back }] }]}>
              <Text style={styles.label}>{t('study.answer')}</Text>
              <Text style={[styles.a, small && { fontSize: 18, lineHeight: 23 }]}>{t('welcome.demoA2')}</Text>
              <View style={styles.miniRow}>
                <View style={[styles.mini, { backgroundColor: isDark ? '#2A2A2E' : '#F1F2F5' }]}>
                  <Text style={[styles.miniText, { color: isDark ? '#FF6961' : '#D70015' }]} numberOfLines={1}>{t('study.dontKnow')}</Text>
                </View>
                <View style={[styles.mini, { backgroundColor: isDark ? '#14B387' : '#008566' }]}>
                  <Text style={[styles.miniText, { color: isDark ? '#03241A' : '#FFFFFF' }]} numberOfLines={1}>{t('study.know')}</Text>
                </View>
              </View>
            </Animated.View>
          </View>
        </View>

        {/* text */}
        <Animated.View style={[styles.copy, rise]}>
          <Text style={styles.brand}>Sapiora<Text style={{ color: '#A7F3D0' }}>.</Text></Text>
          <Text style={[styles.title, small && { fontSize: 32, lineHeight: 34 }]} accessibilityRole="header">{t('welcome.titleB')}</Text>
          <Text style={styles.sub}>{t('welcome.subB')}</Text>
        </Animated.View>

        {/* tlačítka */}
        <Animated.View style={[styles.actions, rise]}>
          <Pressable onPress={onRegister} accessibilityRole="button" style={({ pressed }) => [styles.cta, pressed && { opacity: 0.88, transform: [{ scale: 0.99 }] }]}>
            <Text style={styles.ctaText}>{t('welcome.startFree')}</Text>
          </Pressable>
          <Pressable onPress={onSignIn} accessibilityRole="button" hitSlop={6} style={styles.ghost}>
            <Text style={styles.ghostText}>{t('welcome.haveAccount')}</Text>
          </Pressable>
        </Animated.View>
      </SafeAreaView>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  stage: { marginTop: 40, alignItems: 'center', justifyContent: 'center' },
  glow: { position: 'absolute', width: 420, height: 320, borderRadius: 210, backgroundColor: 'rgba(255,255,255,0.10)' },
  peek: { position: 'absolute', borderRadius: 26, backgroundColor: 'rgba(255,255,255,0.16)' },
  face: {
    ...StyleSheet.absoluteFillObject, borderRadius: 28, backgroundColor: CARD, padding: 22, backfaceVisibility: 'hidden',
    shadowColor: '#001E14', shadowOffset: { width: 0, height: 24 }, shadowOpacity: isDark ? 0.8 : 0.45, shadowRadius: 30, elevation: 12,
  },
  label: { fontSize: 12, fontWeight: '600', letterSpacing: 0.6, color: CARD_MUTED },
  q: { fontSize: 30, fontWeight: '700', letterSpacing: -0.8, lineHeight: 33, color: CARD_TEXT, marginTop: 'auto' },
  hint: { fontSize: 13, color: CARD_MUTED, textAlign: 'center', marginTop: 'auto' },
  a: { fontSize: 21, lineHeight: 27, fontWeight: '500', color: CARD_TEXT, letterSpacing: -0.3, marginTop: 'auto' },
  miniRow: { flexDirection: 'row', gap: 8, marginTop: 'auto' },
  mini: { flex: 1, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
  miniText: { fontSize: 15, fontWeight: '600' },
  copy: { paddingHorizontal: 24, marginTop: 18 },
  brand: { fontSize: 20, fontWeight: '700', color: '#FFFFFF', letterSpacing: -0.5 },
  title: { fontSize: 38, fontWeight: '700', color: '#FFFFFF', letterSpacing: -1.2, lineHeight: 40, marginTop: 10 },
  sub: { fontSize: 17, lineHeight: 23, color: 'rgba(255,255,255,0.82)', marginTop: 12 },
  actions: { marginTop: 'auto', paddingHorizontal: 20, paddingBottom: 12, paddingTop: 16, gap: 4 },
  cta: {
    height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center', backgroundColor: isDark ? '#22C79A' : '#FFFFFF',
    shadowColor: '#000', shadowOffset: { width: 0, height: 10 }, shadowOpacity: isDark ? 0 : 0.3, shadowRadius: 16, elevation: 6,
  },
  ctaText: { fontSize: 17, fontWeight: '600', color: isDark ? '#03241A' : '#00664E', letterSpacing: -0.3 },
  ghost: { height: 44, alignItems: 'center', justifyContent: 'center' },
  ghostText: { fontSize: 16, fontWeight: '600', color: '#FFFFFF' },
});
