// Sešity: barevná dlaždice (varianta C) a okno pro založení / úpravu sešitu.
import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, Pressable, Modal, TextInput, KeyboardAvoidingView, Platform } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { colors, font, radius, spacing, isDark } from '../theme';
import { Button } from './ui';
import { useT } from '../i18n';
import type { Notebook } from '../types';

export const NOTEBOOK_COLORS = ['#2563EB', '#DC2626', '#D97706', '#16A34A', '#7C3AED', '#DB2777', '#0891B2', '#475569'];
export const NOTEBOOK_ICONS: (keyof typeof Ionicons.glyphMap)[] = [
  'calculator', 'book', 'flask', 'earth', 'language', 'cog', 'musical-notes', 'color-palette',
  'leaf', 'time', 'code-slash', 'fitness',
];

// Tlumené pozadí v barvě sešitu: ve tmě tmavé, ve světle světlé.
function mix(hex: string, amt: number) {
  const n = parseInt(hex.slice(1), 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  const target = amt < 0 ? 0 : 255;
  const p = Math.abs(amt);
  return '#' + ch.map((c) => Math.round((target - c) * p + c).toString(16).padStart(2, '0')).join('');
}
export const tileBg = (c: string) => (isDark ? mix(c, -0.72) : mix(c, 0.86));
export const tileFg = (c: string) => (isDark ? mix(c, 0.45) : mix(c, -0.25));

export function NotebookTile({ nb, count, onPress }: { nb: Notebook; count: number; onPress: () => void }) {
  const { t } = useT();
  const fg = tileFg(nb.color);
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.tile, { backgroundColor: tileBg(nb.color) }, pressed && { opacity: 0.85 }]} accessibilityRole="button">
      <Ionicons name={(nb.icon as any) || 'book'} size={22} color={fg} />
      <View>
        <Text style={styles.tileName} numberOfLines={1}>{nb.name}</Text>
        <Text style={[styles.tileCount, { color: fg }]}>{t(count === 1 ? 'nb.items1' : count >= 2 && count <= 4 ? 'nb.items2' : 'nb.items5', { n: count })}</Text>
      </View>
    </Pressable>
  );
}

export function NewNotebookTile({ onPress }: { onPress: () => void }) {
  const { t } = useT();
  return (
    <Pressable onPress={onPress} style={[styles.tile, styles.newTile]} accessibilityRole="button">
      <Ionicons name="add" size={22} color={colors.textMuted} />
      <Text style={styles.newText}>{t('nb.new')}</Text>
    </Pressable>
  );
}

export function NotebookModal({ visible, initial, onClose, onSave }: {
  visible: boolean;
  initial?: Partial<Notebook>;
  onClose: () => void;
  onSave: (n: { name: string; color: string; icon: string }) => void;
}) {
  const { t } = useT();
  const [name, setName] = useState('');
  const [color, setColor] = useState(NOTEBOOK_COLORS[0]);
  const [icon, setIcon] = useState<string>(NOTEBOOK_ICONS[0]);
  useEffect(() => {
    if (!visible) return;
    setName(initial?.name ?? '');
    setColor(initial?.color ?? NOTEBOOK_COLORS[0]);
    setIcon(initial?.icon ?? NOTEBOOK_ICONS[0]);
  }, [visible]);

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView style={styles.backdrop} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={styles.sheet}>
          <View style={styles.handle} />
          <Text style={styles.sheetTitle}>{initial?.name ? t('nb.edit') : t('nb.new')}</Text>
          <View style={[styles.preview, { backgroundColor: tileBg(color) }]}>
            <Ionicons name={icon as any} size={22} color={tileFg(color)} />
            <Text style={styles.tileName} numberOfLines={1}>{name.trim() || t('nb.namePlaceholder')}</Text>
          </View>
          <TextInput value={name} onChangeText={setName} placeholder={t('nb.namePlaceholder')} placeholderTextColor={colors.textFaint}
            style={styles.input} maxLength={40} autoFocus />
          <View style={styles.swRow}>
            {NOTEBOOK_COLORS.map((c) => (
              <Pressable key={c} onPress={() => setColor(c)} style={[styles.sw, { backgroundColor: c }, color === c && styles.swOn]} accessibilityRole="radio" accessibilityState={{ checked: color === c }} />
            ))}
          </View>
          <View style={styles.iconGrid}>
            {NOTEBOOK_ICONS.map((ic) => (
              <Pressable key={ic} onPress={() => setIcon(ic)} style={[styles.ic, icon === ic && { backgroundColor: tileBg(color), borderColor: tileFg(color) }]} accessibilityRole="radio" accessibilityState={{ checked: icon === ic }}>
                <Ionicons name={ic} size={20} color={icon === ic ? tileFg(color) : colors.textMuted} />
              </Pressable>
            ))}
          </View>
          <View style={{ flexDirection: 'row', gap: 10, marginTop: spacing.md }}>
            <Button title={t('common.cancel')} variant="secondary" onPress={onClose} style={{ flex: 1 }} />
            <Button title={t('common.save')} icon="checkmark" disabled={!name.trim()} onPress={() => onSave({ name: name.trim(), color, icon })} style={{ flex: 1, opacity: name.trim() ? 1 : 0.5 }} />
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  tile: { width: '48.5%', height: 96, borderRadius: radius.lg, padding: 14, justifyContent: 'space-between' },
  tileName: { fontSize: font.body, fontWeight: '700', color: colors.text },
  tileCount: { fontSize: font.tiny, fontWeight: '600', marginTop: 2 },
  newTile: { borderWidth: 1, borderColor: colors.border, borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 6 },
  newText: { fontSize: font.small, fontWeight: '600', color: colors.textMuted },
  backdrop: { flex: 1, backgroundColor: 'rgba(15,23,42,0.5)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: colors.surface, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, padding: spacing.lg, paddingBottom: spacing.xxl },
  handle: { width: 40, height: 4, borderRadius: 2, backgroundColor: colors.borderStrong, alignSelf: 'center', marginBottom: spacing.md },
  sheetTitle: { fontSize: font.h3, fontWeight: '700', color: colors.text, marginBottom: spacing.md },
  preview: { height: 64, borderRadius: radius.lg, padding: 12, flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: spacing.md },
  input: { backgroundColor: colors.surfaceMuted, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, paddingHorizontal: 14, paddingVertical: 12, fontSize: font.body, color: colors.text },
  swRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: spacing.md },
  sw: { width: 30, height: 30, borderRadius: 15 },
  swOn: { borderWidth: 3, borderColor: colors.text },
  iconGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: spacing.md },
  ic: { width: 44, height: 44, borderRadius: 12, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
});
