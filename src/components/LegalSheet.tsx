import React from 'react';
import { Modal, View, Text, Pressable, StyleSheet, useColorScheme } from 'react-native';
import { useT } from '../i18n';
import { legalUrl } from '../utils';
import { LegalFrame } from './LegalFrame';

type Props = {
  page: 'terms' | 'privacy' | 'licenses' | null;   // null = zavřeno
  onClose: () => void;
};

// Okno, které vyjede zespodu a ukáže Podmínky / Zásady přímo v appce.
// „Hotovo" ho zavře a uživatel je zpátky tam, kde byl (třeba v registraci).
export function LegalSheet({ page, onClose }: Props) {
  const { t, lang } = useT();
  const dark = useColorScheme() === 'dark';

  const sheet   = dark ? '#0C0F14' : '#FBFBF9';
  const border  = dark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.08)';
  const handle  = dark ? '#3A3A46' : '#CBD5E1';
  const text    = dark ? '#FFFFFF' : '#14171C';
  const accent  = dark ? '#4ADE80' : '#15803D';

  return (
    <Modal visible={page !== null} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={[styles.sheet, { backgroundColor: sheet }]}>
          <View style={[styles.handle, { backgroundColor: handle }]} />
          <View style={[styles.header, { borderBottomColor: border }]}>
            <Text style={[styles.title, { color: text }]} numberOfLines={1}>
              {page === 'privacy' ? t('settings.privacy') : page === 'licenses' ? t('settings.licenses') : t('settings.terms')}
            </Text>
            <Pressable onPress={onClose} hitSlop={12} accessibilityRole="button">
              <Text style={[styles.done, { color: accent }]}>{t('common.done')}</Text>
            </Pressable>
          </View>
          {page && <LegalFrame url={legalUrl(page, lang)} />}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'flex-end' },
  sheet: { height: '94%', borderTopLeftRadius: 20, borderTopRightRadius: 20, overflow: 'hidden' },
  handle: { width: 36, height: 4, borderRadius: 2, alignSelf: 'center', marginTop: 8 },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 18, paddingTop: 10, paddingBottom: 12, borderBottomWidth: 0.5 },
  title: { flex: 1, fontSize: 16, fontWeight: '600' },
  done: { fontSize: 16, fontWeight: '600' },
});
