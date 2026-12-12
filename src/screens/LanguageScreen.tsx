import React from 'react';
import { View, Text, StyleSheet, Pressable, ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { useApp } from '../state/AppContext';
import { useT } from '../i18n';
import { colors, shadow } from '../theme';
import { Button } from '../components/ui';
import type { Lang } from '../types';

// Názvy jazyků se záměrně nepřekládají — každý je ve svém jazyce,
// aby ho uživatel poznal, i když zrovna appce nerozumí.
// Místo barevných vlajek zkratka země v dlaždici (jedna barva appky).
const LANGS: { code: Lang; name: string; cc: string }[] = [
  { code: 'en', name: 'English', cc: 'GB' },
  { code: 'cs', name: 'Čeština', cc: 'CZ' },
  { code: 'de', name: 'Deutsch', cc: 'DE' },
  { code: 'es', name: 'Español', cc: 'ES' },
];

type Props = { onDone: () => void };

// Výběr jazyka při prvním spuštění (po registraci / přihlášení).
export function LanguageScreen({ onDone }: Props) {
  const { state, updateSettings } = useApp();
  const { t } = useT();
  const current = state.settings.lang;

  const finish = () => { updateSettings({ langChosen: true }); onDone(); };

  return (
    <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <Text style={styles.title}>{t('langPick.title')}</Text>

        <View style={[styles.group, styles.raised]}>
          {LANGS.map((l, i) => {
            const active = l.code === current;
            return (
              <Pressable
                key={l.code}
                onPress={() => updateSettings({ lang: l.code })}
                accessibilityRole="radio"
                accessibilityState={{ selected: active }}
                style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.surfaceMuted }]}
              >
                <LinearGradient colors={colors.tile} style={styles.tile}>
                  <Text style={styles.code}>{l.cc}</Text>
                </LinearGradient>
                <View style={[styles.rowBody, i < LANGS.length - 1 && styles.rowSep]}>
                  <Text style={styles.rowText}>{l.name}</Text>
                  {active
                    ? <View style={[styles.radio, { backgroundColor: colors.primary }]}><View style={styles.radioDot} /></View>
                    : <View style={[styles.radio, { backgroundColor: colors.bgAlt }]} />}
                </View>
              </Pressable>
            );
          })}
        </View>

        <Button title={t('common.continue')} onPress={finish} style={{ marginTop: 'auto' }} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  scroll: { flexGrow: 1, paddingHorizontal: 16, paddingTop: 30, paddingBottom: 20 },
  title: { fontSize: 28, fontWeight: '700', letterSpacing: -0.5, color: colors.text },
  raised: { backgroundColor: colors.surface, borderWidth: 0.5, borderColor: colors.edge, ...shadow.card },
  group: { borderRadius: 16, overflow: 'hidden', marginTop: 20, marginBottom: 24 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingLeft: 14, minHeight: 46 },
  tile: { width: 30, height: 30, borderRadius: 9, alignItems: 'center', justifyContent: 'center', borderWidth: 0.5, borderColor: colors.edge, ...shadow.soft },
  code: { fontSize: 11, fontWeight: '700', color: colors.textMuted, letterSpacing: 0.3 },
  rowBody: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'stretch', paddingRight: 14, minHeight: 46 },
  rowSep: { borderBottomWidth: 0.5, borderBottomColor: colors.border },
  rowText: { flex: 1, fontSize: 17, color: colors.text, letterSpacing: -0.4 },
  radio: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  radioDot: { width: 9, height: 9, borderRadius: 5, backgroundColor: colors.onPrimary },
});
