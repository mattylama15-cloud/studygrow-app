import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Icon as Ionicons } from './Icon';
import { colors } from '../theme';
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
      <Ionicons name="cloud-offline-outline" size={16} color={colors.danger} />
      <Text style={styles.text}>{t('common.offline')}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    backgroundColor: colors.dangerSoft,
    paddingHorizontal: 14, paddingVertical: 10,
    borderRadius: 12,
    marginHorizontal: 16, marginTop: 8,
  },
  text: { flex: 1, fontSize: 13, color: colors.danger, fontWeight: '600' },
});
