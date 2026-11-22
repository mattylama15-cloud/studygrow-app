import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { colors, font, radius, spacing } from '../theme';
import { useOnline } from '../hooks';
import { useT } from '../i18n';

// Cerveny prouzek, ktery se objevi, kdyz je zarizeni offline. Vklada se do
// obrazovek co pouzivaji Supabase (login, register, rooms), aby uzivatel
// hned videl, ze pokus o prihlaseni nebo pripojeni do mistnosti neprojde.
export function OfflineBanner() {
  const online = useOnline();
  const { t } = useT();
  if (online) return null;
  return (
    <View style={styles.wrap}>
      <Ionicons name="cloud-offline-outline" size={14} color="#fff" />
      <Text style={styles.text}>{t('common.offline')}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    backgroundColor: colors.danger,
    paddingHorizontal: spacing.md, paddingVertical: 8,
    borderRadius: radius.md,
    marginHorizontal: spacing.lg, marginTop: 8,
  },
  text: { flex: 1, fontSize: font.small, color: '#fff', fontWeight: '600' },
});
