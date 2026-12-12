import React from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import { Modal } from './Modal';
import { colors } from '../theme';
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
  // Barvy z motivu appky, aby panel ladil se zvoleným světlým / tmavým režimem.
  const sheet   = colors.surface;
  const border  = colors.border;
  const handle  = colors.borderStrong;
  const text    = colors.text;
  const accent  = colors.primary;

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
  sheet: { height: '94%', borderTopLeftRadius: 26, borderTopRightRadius: 26, overflow: 'hidden' },
  handle: { width: 36, height: 5, borderRadius: 3, alignSelf: 'center', marginTop: 8 },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 18, paddingTop: 10, paddingBottom: 12, borderBottomWidth: 0.5 },
  title: { flex: 1, fontSize: 20, fontWeight: '700', letterSpacing: -0.3 },
  done: { fontSize: 17, fontWeight: '600' },
});
