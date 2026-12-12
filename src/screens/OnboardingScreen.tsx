import React, { useEffect, useRef } from 'react';
import { View, Text, StyleSheet, Pressable, ScrollView, Platform, useColorScheme, Animated, Easing } from 'react-native';
import { Icon as Ionicons } from '../components/Icon';
import { useT } from '../i18n';

const BRAND = '#15803D';
const BRAND_DARK_ACCENT = '#4ADE80';

type Feature = { icon: keyof typeof Ionicons.glyphMap; titleKey: string; bodyKey: string };
const FEATURES: Feature[] = [
  { icon: 'albums-outline',       titleKey: 'welcome.f1.title', bodyKey: 'welcome.f1.body' },
  { icon: 'calendar-outline',     titleKey: 'welcome.f2.title', bodyKey: 'welcome.f2.body' },
  { icon: 'sparkles-outline',     titleKey: 'welcome.f3.title', bodyKey: 'welcome.f3.body' },
  { icon: 'calendar-number-outline', titleKey: 'welcome.f4.title', bodyKey: 'welcome.f4.body' },
  { icon: 'create-outline',       titleKey: 'welcome.f5.title', bodyKey: 'welcome.f5.body' },
];

type Props = {
  onRegister: () => void;  // jde na registraci
  onSignIn: () => void;    // jde na prihlaseni
};

// Bez účtu do appky nejde — zkušební verze zdarma je vázaná na účet,
// aby se nedala spouštět pořád dokola.
export function OnboardingScreen({ onRegister, onSignIn }: Props) {
  const { t } = useT();
  const scheme = useColorScheme();
  const dark = scheme === 'dark';


  // Barvy podle systémového režimu telefonu / prohlížeče.
  const bg           = dark ? '#0C0F14' : '#FBFBF9';
  const card         = dark ? '#151A21' : '#FFFFFF';
  const border       = dark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.08)';
  const textPrimary  = dark ? '#FFFFFF' : '#14171C';
  const textMuted    = dark ? 'rgba(255,255,255,0.55)' : '#5B6068';
  const textFaint    = dark ? 'rgba(255,255,255,0.45)' : '#7A7F86';
  const iconBg       = dark ? 'rgba(74,222,128,0.15)' : 'rgba(21,128,61,0.10)';
  const accent       = dark ? BRAND_DARK_ACCENT : BRAND;
  const ctaBg        = BRAND;

  // Serifové písmo pro wordmark „Sapiora" — na webu Georgia, jinak systémový serif.
  const brandFont = Platform.select({ web: 'Georgia, "Times New Roman", serif', ios: 'Georgia', android: 'serif', default: 'serif' });

  // Jemna animace: sekce postupne vyplavou zezdola.
  // Poradi bloku: 0=nadpis Sapiora, 1=title+sub, 2..7=6 karet, 8=tlacitka.
  const anims = useRef([...Array(9)].map(() => new Animated.Value(0))).current;
  useEffect(() => {
    // Kratke zpozdeni, aby prvni frame nechytil hned stagnujici stav.
    const seq = Animated.stagger(
      90,
      anims.map((v) =>
        Animated.timing(v, {
          toValue: 1,
          duration: 420,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
      ),
    );
    seq.start();
  }, []);

  const animStyle = (i: number) => ({
    opacity: anims[i],
    transform: [{
      translateY: anims[i].interpolate({ inputRange: [0, 1], outputRange: [14, 0] }),
    }],
  });

  return (
    <View style={[styles.root, { backgroundColor: bg }]}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
      >
        {/* Hlavicka: název aplikace psaný serifem */}
        <Animated.View style={[styles.brandRow, animStyle(0)]}>
          <Text style={[styles.brand, { color: accent, fontFamily: brandFont }]}>Sapiora</Text>
          <Text style={[styles.brandTag, { color: textFaint }]}>{t('welcome.tagline')}</Text>
        </Animated.View>

        {/* Nadpis + slogan */}
        <Animated.View style={[styles.headBlock, animStyle(1)]}>
          <Text style={[styles.title, { color: textPrimary }]}>{t('welcome.title')}</Text>
          <Text style={[styles.sub, { color: textMuted }]}>{t('welcome.sub')}</Text>
        </Animated.View>

        {/* Karty s výhodami — kazda karta ma vlastni delay (2,3,4). */}
        <View style={styles.cards}>
          {FEATURES.map((f, i) => (
            <Animated.View
              key={f.titleKey}
              style={[styles.card, { backgroundColor: card, borderColor: border }, animStyle(2 + i)]}
            >
              <View style={[styles.iconWrap, { backgroundColor: iconBg }]}>
                <Ionicons name={f.icon} size={20} color={accent} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.cardTitle, { color: textPrimary }]}>{t(f.titleKey)}</Text>
                <Text style={[styles.cardBody, { color: textFaint }]}>{t(f.bodyKey)}</Text>
              </View>
            </Animated.View>
          ))}
        </View>

        {/* Spodní tlačítka */}
        <Animated.View style={[styles.footer, animStyle(8)]}>
          <Pressable
            onPress={onRegister}
            style={({ pressed }) => [
              styles.cta,
              { backgroundColor: ctaBg, opacity: pressed ? 0.9 : 1 },
            ]}
          >
            <Text style={styles.ctaText}>{t('welcome.createAccount')}</Text>
          </Pressable>
          <Pressable
            onPress={onSignIn}
            style={({ pressed }) => [
              styles.cta2,
              { backgroundColor: card, borderColor: border, opacity: pressed ? 0.9 : 1 },
            ]}
          >
            <Text style={[styles.cta2Text, { color: textPrimary }]}>{t('welcome.signIn')}</Text>
          </Pressable>
        </Animated.View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: {
    flexGrow: 1,
    paddingHorizontal: 22,
    paddingTop: 30,
    paddingBottom: 22,
  },
  brandRow: {
    alignItems: 'center',
    marginBottom: 6,
  },
  brand: { fontSize: 34, fontWeight: '600', letterSpacing: -0.6 },
  brandTag: { fontSize: 11, fontWeight: '700', letterSpacing: 1.2, textTransform: 'uppercase', marginTop: 4 },

  headBlock: { marginTop: 6 },
  title: {
    fontSize: 26,
    fontWeight: '600',
    letterSpacing: -0.5,
    lineHeight: 32,
  },
  sub: {
    fontSize: 15,
    lineHeight: 22,
    marginTop: 10,
  },

  cards: {
    marginTop: 24,
    gap: 10,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: 14,
    borderWidth: 0.5,
    paddingVertical: 14,
    paddingHorizontal: 14,
  },
  iconWrap: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardTitle: { fontSize: 14, fontWeight: '600' },
  cardBody: { fontSize: 12, marginTop: 2 },

  footer: {
    marginTop: 'auto',
    paddingTop: 26,
    gap: 10,
  },
  cta: {
    paddingVertical: 16,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ctaText: { color: '#fff', fontSize: 15, fontWeight: '600', letterSpacing: 0.2 },
  cta2: {
    paddingVertical: 15,
    borderRadius: 14,
    borderWidth: 0.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cta2Text: { fontSize: 15, fontWeight: '600', letterSpacing: 0.2 },
});
