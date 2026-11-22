import React from 'react';
import { View, Text, StyleSheet, Pressable, ScrollView, useColorScheme } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useApp } from '../state/AppContext';
import { useT } from '../i18n';
import { Flag } from '../components/LangToggle';
import type { Lang } from '../types';

const BRAND = '#15803D';
const BRAND_DARK = '#4ADE80';

// Názvy jazyků se záměrně nepřekládají — každý je ve svém jazyce,
// aby ho uživatel poznal, i když zrovna appce nerozumí.
const LANGS: { code: Lang; name: string }[] = [
  { code: 'en', name: 'English' },
  { code: 'cs', name: 'Čeština' },
  { code: 'de', name: 'Deutsch' },
  { code: 'es', name: 'Español' },
];

type Props = { onDone: () => void };

// Výběr jazyka při prvním spuštění (po registraci / přihlášení).
export function LanguageScreen({ onDone }: Props) {
  const { state, updateSettings } = useApp();
  const { t } = useT();
  const dark = useColorScheme() === 'dark';
  const current = state.settings.lang;

  const bg          = dark ? '#0C0F14' : '#FBFBF9';
  const card        = dark ? '#151A21' : '#FFFFFF';
  const border      = dark ? 'rgba(255,255,255,0.10)' : 'rgba(0,0,0,0.10)';
  const textPrimary = dark ? '#FFFFFF' : '#14171C';
  const textMuted   = dark ? 'rgba(255,255,255,0.55)' : '#5B6068';
  const accent      = dark ? BRAND_DARK : BRAND;

  const finish = () => { updateSettings({ langChosen: true }); onDone(); };

  return (
    <View style={[styles.root, { backgroundColor: bg }]}>
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <Text style={[styles.title, { color: textPrimary }]}>{t('langPick.title')}</Text>
        <Text style={[styles.sub, { color: textMuted }]}>{t('langPick.sub')}</Text>

        <View style={{ marginTop: 22, gap: 10 }}>
          {LANGS.map((l) => {
            const active = l.code === current;
            return (
              <Pressable
                key={l.code}
                onPress={() => updateSettings({ lang: l.code })}
                accessibilityRole="radio"
                accessibilityState={{ selected: active }}
                style={({ pressed }) => [
                  styles.row,
                  { backgroundColor: card, borderColor: active ? accent : border, borderWidth: active ? 1.5 : 0.5, opacity: pressed ? 0.85 : 1 },
                ]}
              >
                <Flag lang={l.code} size={28} />
                <Text style={[styles.rowText, { color: textPrimary }]}>{l.name}</Text>
                {active && <Ionicons name="checkmark" size={20} color={accent} />}
              </Pressable>
            );
          })}
        </View>

        <Pressable
          onPress={finish}
          style={({ pressed }) => [styles.cta, { backgroundColor: BRAND, opacity: pressed ? 0.9 : 1 }]}
        >
          <Text style={styles.ctaText}>{t('common.continue')}</Text>
        </Pressable>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { flexGrow: 1, paddingHorizontal: 22, paddingTop: 40, paddingBottom: 26 },
  title: { fontSize: 26, fontWeight: '600', letterSpacing: -0.5 },
  sub: { fontSize: 14, lineHeight: 20, marginTop: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 14, paddingVertical: 14, paddingHorizontal: 14 },
  rowText: { flex: 1, fontSize: 15, fontWeight: '500' },
  cta: { marginTop: 'auto', paddingVertical: 16, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  ctaText: { color: '#fff', fontSize: 15, fontWeight: '600', letterSpacing: 0.2 },
});
