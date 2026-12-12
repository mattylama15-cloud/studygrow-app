// Sešity: dlaždice, okno pro založení / úpravu sešitu a společné prvky
// obrazovek Poznámky / Sešit / Kalendář / Po hodině (seskupený seznam,
// spodní panel, dialog, menu) ve vzhledu podle schváleného návrhu.
import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, Pressable, KeyboardAvoidingView, Platform, StyleProp, ViewStyle } from 'react-native';
import { Modal } from './Modal';
import { LinearGradient } from 'expo-linear-gradient';
import { Icon as Ionicons } from './Icon';
import { colors, shadow, isDark } from '../theme';
import { Button, Field } from './ui';
import { useT } from '../i18n';
import type { Notebook } from '../types';

export const NOTEBOOK_COLORS = ['#2563EB', '#DC2626', '#D97706', '#16A34A', '#7C3AED', '#DB2777', '#0891B2', '#475569'];
export const NOTEBOOK_ICONS: (keyof typeof Ionicons.glyphMap)[] = [
  'calculator', 'book', 'flask', 'earth', 'language', 'cog', 'musical-notes', 'color-palette',
  'leaf', 'time', 'code-slash', 'fitness',
];

// Barva sešitu posunutá světleji / tmavěji.
function mix(hex: string, amt: number) {
  const n = parseInt(hex.slice(1), 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  const target = amt < 0 ? 0 : 255;
  const p = Math.abs(amt);
  return '#' + ch.map((c) => Math.round((target - c) * p + c).toString(16).padStart(2, '0')).join('');
}
export const tileBg = (c: string) => (isDark ? mix(c, -0.72) : mix(c, 0.86));
export const tileFg = (c: string) => (isDark ? mix(c, 0.45) : mix(c, -0.25));
// Barva ikony sešitu na bílé / grafitové kartě (ve tmě o kus světlejší, aby byla čitelná).
export const nbIconColor = (c: string) => (isDark ? mix(c, 0.3) : c);

// ---- Společné prvky ----

// Malá vystouplá dlaždice s ikonou (jako řádky na Domů).
export function IconTile({ icon, color = colors.primary, size = 30 }: { icon: string; color?: string; size?: number }) {
  const big = size >= 40;
  return (
    <LinearGradient colors={colors.tile} style={[ui.tile, { width: size, height: size, borderRadius: big ? 12 : 9 }]}>
      <Ionicons name={icon} size={big ? 24 : 19} color={color} />
    </LinearGradient>
  );
}

// Nadpis seskupeného seznamu: verzálky vlevo, vpravo počet nebo akce.
export function ListHeader({ title, right, onRight }: { title: string; right?: string; onRight?: () => void }) {
  return (
    <View style={ui.sh}>
      <Text style={ui.shText} numberOfLines={1}>{title}</Text>
      {right ? (onRight
        ? <Pressable onPress={onRight} hitSlop={8} accessibilityRole="button"><Text style={ui.shAction}>{right}</Text></Pressable>
        : <Text style={ui.shText}>{right}</Text>) : null}
    </View>
  );
}

// Skupina řádků = jedna vystouplá karta.
export function ListGroup({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[ui.raised, ui.group, style]}>{children}</View>;
}

// Řádek seznamu: dlaždice s ikonou (nebo vlastní prvek vlevo), název, podtitul, hodnota, šipka.
export function ListRow({ icon, iconColor, lead, title, sub, value, smallValue, trail, onPress, last, chevron = true, wrap, titleStyle }: {
  icon?: string; iconColor?: string; lead?: React.ReactNode; title: string; sub?: string; value?: string; smallValue?: boolean;
  trail?: React.ReactNode; onPress?: () => void; last?: boolean; chevron?: boolean; wrap?: boolean; titleStyle?: any;
}) {
  const body = (
    <>
      {lead ?? (icon ? <IconTile icon={icon} color={iconColor} /> : null)}
      <View style={[ui.rowBody, !last && ui.rowSep]}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={[ui.rowTitle, titleStyle]} numberOfLines={wrap ? undefined : 1}>{title}</Text>
          {sub ? <Text style={ui.rowSub} numberOfLines={wrap ? undefined : 1}>{sub}</Text> : null}
        </View>
        {value ? <Text style={smallValue ? ui.rowValueSmall : ui.rowValue} numberOfLines={1}>{value}</Text> : null}
        {trail}
        {chevron && onPress ? <Ionicons name="chevron-forward" size={15} color={colors.textFaint} /> : null}
      </View>
    </>
  );
  if (!onPress) return <View style={ui.row}>{body}</View>;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [ui.row, pressed && { backgroundColor: colors.surfaceMuted }]}>
      {body}
    </Pressable>
  );
}

// Zaškrtávací kolečko (úkoly, výběr bodů).
export function CheckCircle({ on }: { on: boolean }) {
  if (on) {
    return (
      <LinearGradient colors={[colors.primary, colors.primaryDark]} style={ui.check}>
        <Ionicons name="checkmark" size={13} color={colors.onPrimary} weight="bold" />
      </LinearGradient>
    );
  }
  return <View style={[ui.check, ui.checkOff]} />;
}

// Spodní panel: úchyt, nadpis, popisek a obsah.
export function Sheet({ visible, onClose, title, sub, children }: {
  visible: boolean; onClose: () => void; title?: string; sub?: string; children: React.ReactNode;
}) {
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView style={ui.sheetBg} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={ui.sheet}>
          <View style={ui.grab} />
          {title ? <Text style={ui.sheetTitle}>{title}</Text> : null}
          {sub ? <Text style={ui.sheetSub}>{sub}</Text> : null}
          <View style={{ marginTop: title || sub ? 14 : 0 }}>{children}</View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

// Dialog uprostřed: nadpis, text a tlačítka pod sebou.
export function Dialog({ visible, onClose, title, sub, children }: {
  visible: boolean; onClose: () => void; title: string; sub?: string; children: React.ReactNode;
}) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={ui.dialogBg} onPress={onClose}>
        <Pressable style={ui.dialog} onPress={(e) => e.stopPropagation()}>
          <Text style={ui.dialogTitle}>{title}</Text>
          {sub ? <Text style={ui.dialogSub}>{sub}</Text> : null}
          <View style={{ gap: 10, marginTop: sub ? 0 : 14 }}>{children}</View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

// Menu pod třemi tečkami vpravo nahoře.
export function DotsMenu({ visible, onClose, items }: {
  visible: boolean; onClose: () => void;
  items: { label: string; icon: string; danger?: boolean; onPress: () => void }[];
}) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={{ flex: 1 }} onPress={onClose}>
        <View style={ui.menu}>
          {items.map((it, i) => (
            <Pressable key={it.label} onPress={it.onPress} accessibilityRole="button"
              style={({ pressed }) => [ui.menuItem, i < items.length - 1 && ui.rowSep, pressed && { backgroundColor: colors.surfaceMuted }]}>
              <Text style={[ui.menuText, it.danger && { color: colors.danger }]}>{it.label}</Text>
              <Ionicons name={it.icon} size={20} color={it.danger ? colors.danger : colors.text} />
            </Pressable>
          ))}
        </View>
      </Pressable>
    </Modal>
  );
}

// Kulaté tlačítko v hlavičce (plus, tři tečky).
export function HeaderButton({ icon, onPress, raised, label }: { icon: string; onPress: () => void; raised?: boolean; label?: string }) {
  return (
    <Pressable onPress={onPress} hitSlop={8} accessibilityRole="button" accessibilityLabel={label}
      style={({ pressed }) => [ui.hdrBtn, raised && ui.raised, pressed && { opacity: 0.7 }]}>
      <Ionicons name={icon} size={20} color={colors.primary} />
    </Pressable>
  );
}

// ---- Sešity ----

export function NotebookTile({ nb, count, onPress }: { nb: Notebook; count: number; onPress: () => void }) {
  const { t } = useT();
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [ui.raised, styles.tile, pressed && { opacity: 0.85 }]} accessibilityRole="button">
      <Ionicons name={(nb.icon as any) || 'book'} size={22} color={nbIconColor(nb.color)} />
      <View>
        <Text style={styles.tileName} numberOfLines={1}>{nb.name}</Text>
        <Text style={styles.tileCount}>{t(count === 1 ? 'nb.items1' : count >= 2 && count <= 4 ? 'nb.items2' : 'nb.items5', { n: count })}</Text>
      </View>
    </Pressable>
  );
}

export function NewNotebookTile({ onPress }: { onPress: () => void }) {
  const { t } = useT();
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.tile, styles.newTile, pressed && { opacity: 0.7 }]} accessibilityRole="button">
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
    <Sheet visible={visible} onClose={onClose} title={initial?.name ? t('nb.edit') : t('nb.new')}>
      <Text style={styles.label}>{t('nb.labelName')}</Text>
      <Field value={name} onChangeText={(v) => setName(v.slice(0, 40))} placeholder={t('nb.namePlaceholder')} autoFocus />
      <Text style={styles.label}>{t('nb.labelColor')}</Text>
      <View style={styles.swRow}>
        {NOTEBOOK_COLORS.map((c) => (
          <Pressable key={c} onPress={() => setColor(c)} style={[styles.swRing, color === c && { borderColor: colors.primary }]}
            accessibilityRole="radio" accessibilityState={{ checked: color === c }}>
            <View style={[styles.sw, { backgroundColor: c }]} />
          </Pressable>
        ))}
      </View>
      <Text style={styles.label}>{t('nb.labelIcon')}</Text>
      <View style={styles.iconGrid}>
        {NOTEBOOK_ICONS.map((ic) => (
          <Pressable key={ic} onPress={() => setIcon(ic)} accessibilityRole="radio" accessibilityState={{ checked: icon === ic }}>
            <LinearGradient colors={colors.tile} style={[styles.ic, icon === ic && styles.icOn]}>
              <Ionicons name={ic} size={20} color={icon === ic ? nbIconColor(color) : colors.textMuted} />
            </LinearGradient>
          </Pressable>
        ))}
      </View>
      <View style={{ flexDirection: 'row', gap: 10, marginTop: 20 }}>
        <Button title={t('common.cancel')} variant="secondary" onPress={onClose} style={{ flex: 1 }} />
        <Button title={t('common.save')} disabled={!name.trim()} onPress={() => onSave({ name: name.trim(), color, icon })} style={{ flex: 1 }} />
      </View>
    </Sheet>
  );
}

// Společné styly (používají je i obrazovky Poznámky, Sešit, Kalendář, Po hodině).
export const ui = StyleSheet.create({
  raised: { backgroundColor: colors.surface, borderWidth: 0.5, borderColor: colors.edge, ...shadow.card },
  tile: { alignItems: 'center', justifyContent: 'center', borderWidth: 0.5, borderColor: colors.edge, ...shadow.soft },
  sh: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 10, paddingHorizontal: 32, marginTop: 22, marginBottom: 8 },
  shText: { fontSize: 13, color: colors.textMuted, textTransform: 'uppercase', flexShrink: 1 },
  shAction: { fontSize: 15, color: colors.primary },
  group: { marginHorizontal: 16, borderRadius: 16, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingLeft: 14, minHeight: 46 },
  rowBody: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'stretch', paddingRight: 14, paddingVertical: 9, minHeight: 46 },
  rowSep: { borderBottomWidth: 0.5, borderBottomColor: colors.border },
  rowTitle: { fontSize: 17, color: colors.text, letterSpacing: -0.4 },
  rowSub: { fontSize: 13, color: colors.textMuted, marginTop: 1, lineHeight: 18 },
  rowValue: { fontSize: 17, color: colors.textMuted, maxWidth: 140 },
  rowValueSmall: { fontSize: 13, color: colors.textMuted },
  check: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  checkOff: { backgroundColor: colors.bgAlt },
  sheetBg: { flex: 1, backgroundColor: isDark ? 'rgba(0,0,0,0.55)' : 'rgba(15,20,30,0.32)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: colors.surface, borderTopLeftRadius: 26, borderTopRightRadius: 26, paddingHorizontal: 16, paddingTop: 8, paddingBottom: 34, width: '100%', maxWidth: 560, alignSelf: 'center' },
  grab: { width: 36, height: 5, borderRadius: 3, backgroundColor: colors.borderStrong, alignSelf: 'center', marginBottom: 10 },
  sheetTitle: { fontSize: 20, fontWeight: '700', color: colors.text, letterSpacing: -0.4 },
  sheetSub: { fontSize: 15, color: colors.textMuted, marginTop: 3, lineHeight: 20 },
  dialogBg: { flex: 1, backgroundColor: isDark ? 'rgba(0,0,0,0.55)' : 'rgba(15,20,30,0.32)', justifyContent: 'center', alignItems: 'center', padding: 28 },
  dialog: { width: '100%', maxWidth: 340, backgroundColor: colors.surface, borderRadius: 22, paddingTop: 20, paddingHorizontal: 18, paddingBottom: 16, ...shadow.card },
  dialogTitle: { fontSize: 18, fontWeight: '700', color: colors.text, textAlign: 'center', letterSpacing: -0.3 },
  dialogSub: { fontSize: 15, color: colors.textMuted, textAlign: 'center', lineHeight: 21, marginTop: 6, marginBottom: 16 },
  menu: { position: 'absolute', top: 56, right: 14, minWidth: 220, backgroundColor: colors.surface, borderRadius: 14, overflow: 'hidden', borderWidth: 0.5, borderColor: colors.edge, ...shadow.card },
  menuItem: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingHorizontal: 16, paddingVertical: 12 },
  menuText: { fontSize: 17, color: colors.text },
  hdrBtn: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  navTitle: { fontSize: 28, fontWeight: '700', color: colors.text, letterSpacing: -0.5, paddingHorizontal: 16, paddingTop: 2 },
});

const styles = StyleSheet.create({
  tile: { width: '48.5%', minHeight: 84, borderRadius: 16, paddingVertical: 12, paddingHorizontal: 14, justifyContent: 'space-between', gap: 8 },
  tileName: { fontSize: 16, fontWeight: '600', color: colors.text, letterSpacing: -0.3 },
  tileCount: { fontSize: 13, color: colors.textMuted, marginTop: 1 },
  newTile: { borderWidth: 1.5, borderColor: colors.textFaint, borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center', gap: 4 },
  newText: { fontSize: 13, color: colors.textMuted },
  label: { fontSize: 13, color: colors.textMuted, marginTop: 14, marginBottom: 6, marginHorizontal: 2 },
  swRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 4 },
  swRing: { width: 38, height: 38, borderRadius: 19, borderWidth: 2, borderColor: 'transparent', alignItems: 'center', justifyContent: 'center' },
  sw: { width: 30, height: 30, borderRadius: 15 },
  iconGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  ic: { width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center', borderWidth: 0.5, borderColor: colors.edge, ...shadow.soft },
  icOn: { borderWidth: 2, borderColor: colors.primary },
});
