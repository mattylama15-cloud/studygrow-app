import React from 'react';
import {
  View, Text, Pressable, StyleSheet, ViewStyle, TextStyle, ScrollView,
  ActivityIndicator, TextInput, StyleProp, Platform,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Icon as Ionicons } from './Icon';
import * as Haptics from 'expo-haptics';
import { colors, radius, spacing, font, shadow, gradients } from '../theme';

// ---- Screen wrapper ----
export function ScreenScroll({ children, style, contentStyle }: {
  children: React.ReactNode; style?: StyleProp<ViewStyle>; contentStyle?: StyleProp<ViewStyle>;
}) {
  return (
    <ScrollView
      style={[{ flex: 1, backgroundColor: colors.bg }, style]}
      contentContainerStyle={[{ padding: spacing.lg, paddingBottom: 28 }, contentStyle]}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
    >
      {children}
    </ScrollView>
  );
}

// ---- Card ----
export function Card({ children, style, onPress }: {
  children: React.ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void;
}) {
  const inner = <View style={[styles.card, style]}>{children}</View>;
  if (onPress) return <Pressable onPress={onPress} style={({ pressed }) => pressed && { opacity: 0.85, transform: [{ scale: 0.99 }] }}>{inner}</Pressable>;
  return inner;
}

// ╔══════════════════════════════════════════════════════════════════╗
// ║  VZHLED A VELIKOST TLAČÍTEK — tady si je uprav (čísla = pixely).     ║
// ║  Změň číslo → ulož (Ctrl+S) → na mobilu v Expo Go to hned uvidíš.    ║
// ╚══════════════════════════════════════════════════════════════════╝
const BTN = {
  vyska: 13,            // výška velkého tlačítka (víc = vyšší). 13 = 46 bodů jako v návrhu.
  vyskaMale: 9,         // výška malého tlačítka
  sirka: 18,            // vnitřní okraj po stranách (víc = širší mezery)
  zaobleni: 999,        // kulatost rohů: 0 = hranaté, 999 = oválné „pilulka"
  velikostTextu: 16,    // velikost písma v tlačítku
  tloustkaTextu: '600' as TextStyle['fontWeight'], // '400' normální … '700' tučné
};

// ---- Buttons ----
type BtnProps = {
  title: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  icon?: keyof typeof Ionicons.glyphMap;
  gradient?: [string, string];
  loading?: boolean;
  disabled?: boolean;
  small?: boolean;
  style?: StyleProp<ViewStyle>;
};
export function Button({ title, onPress, variant = 'primary', icon, gradient, loading, disabled, small, style }: BtnProps) {
  const handle = () => {
    if (disabled || loading) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    onPress();
  };
  const pad = small ? { paddingVertical: BTN.vyskaMale, paddingHorizontal: 16 } : { paddingVertical: BTN.vyska, paddingHorizontal: BTN.sirka };
  const textColor = variant === 'secondary' || variant === 'ghost' ? colors.text : colors.onPrimary;
  const content = (
    <View style={styles.btnRow}>
      {loading ? <ActivityIndicator color={textColor} /> : icon ? <Ionicons name={icon} size={small ? 16 : 19} color={textColor} /> : null}
      <Text style={[{ color: textColor, fontWeight: BTN.tloustkaTextu, fontSize: small ? font.small : BTN.velikostTextu }]}>{title}</Text>
    </View>
  );

  if (variant === 'primary') {
    return (
      <Pressable onPress={handle} disabled={disabled || loading} style={[{ opacity: disabled ? 0.5 : 1 }, style]}>
        <LinearGradient colors={gradient ?? (gradients.primary as [string, string])} start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }} style={[styles.btn, pad, shadow.glow, styles.btnPrimaryEdge]}>
          {content}
        </LinearGradient>
      </Pressable>
    );
  }
  // Vedlejší tlačítko „vystupuje“ jako karta; ghost je jen text v barvě akcentu.
  // Nebezpečná akce má červený text, ne červený rámeček.
  const fg = variant === 'danger' ? colors.danger : variant === 'ghost' ? colors.primary : colors.text;
  const inner = (
    <View style={styles.btnRow}>
      {loading ? <ActivityIndicator color={fg} /> : icon ? <Ionicons name={icon} size={small ? 16 : 18} color={fg} /> : null}
      <Text style={{ color: fg, fontWeight: BTN.tloustkaTextu, fontSize: small ? font.small : BTN.velikostTextu }}>{title}</Text>
    </View>
  );
  if (variant === 'ghost') {
    return (
      <Pressable onPress={handle} disabled={disabled || loading} style={[styles.btn, pad, { opacity: disabled ? 0.5 : 1 }, style]}>{inner}</Pressable>
    );
  }
  return (
    <Pressable onPress={handle} disabled={disabled || loading} style={[{ opacity: disabled ? 0.5 : 1 }, style]}>
      <LinearGradient colors={colors.tile} start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }} style={[styles.btn, pad, styles.raisedEdge, shadow.soft]}>{inner}</LinearGradient>
    </Pressable>
  );
}

// ---- Icon round button ----
export function IconButton({ icon, onPress, color = colors.primary, bg = colors.surface, size = 20 }: {
  icon: keyof typeof Ionicons.glyphMap; onPress: () => void; color?: string; bg?: string; size?: number;
}) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.iconBtn, { backgroundColor: bg, opacity: pressed ? 0.7 : 1 }]}>
      <Ionicons name={icon} size={size} color={color} />
    </Pressable>
  );
}

// ---- Pill / Chip ----
export function Pill({ label, color = colors.primary, soft = true, icon }: {
  label: string; color?: string; soft?: boolean; icon?: keyof typeof Ionicons.glyphMap;
}) {
  return (
    <View style={[styles.pill, { backgroundColor: soft ? color + '22' : color }]}>
      {icon ? <Ionicons name={icon} size={13} color={soft ? color : '#fff'} /> : null}
      <Text style={{ color: soft ? color : '#fff', fontWeight: '700', fontSize: font.tiny }}>{label}</Text>
    </View>
  );
}

// ---- Section header ----
export function SectionHeader({ title, action, onAction }: { title: string; action?: string; onAction?: () => void }) {
  return (
    <View style={styles.sectionHeader}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {action ? <Pressable onPress={onAction}><Text style={styles.sectionAction}>{action}</Text></Pressable> : null}
    </View>
  );
}

// ---- Text input ----
export function Field({ value, onChangeText, placeholder, multiline, style, autoFocus }: {
  value: string; onChangeText: (t: string) => void; placeholder?: string; multiline?: boolean; style?: StyleProp<ViewStyle>; autoFocus?: boolean;
}) {
  return (
    <TextInput
      value={value}
      onChangeText={onChangeText}
      placeholder={placeholder}
      placeholderTextColor={colors.textFaint}
      multiline={multiline}
      autoFocus={autoFocus}
      style={[styles.input, multiline && { minHeight: 110, textAlignVertical: 'top' }, style]}
    />
  );
}

// ---- Empty state ----
export function EmptyState({ icon, title, subtitle }: { icon: keyof typeof Ionicons.glyphMap; title: string; subtitle?: string }) {
  return (
    <View style={styles.empty}>
      <View style={styles.emptyIcon}><Ionicons name={icon} size={28} color={colors.primary} /></View>
      <Text style={styles.emptyTitle}>{title}</Text>
      {subtitle ? <Text style={styles.emptySub}>{subtitle}</Text> : null}
    </View>
  );
}

// ---- Stack screen header (with back button + language toggle) ----
// Jednotná hlavička pro celou appku. `onBack` zobrazí šipku zpět; `subtitle`
// přidá druhý řádek pod nadpis. Nadpis i šipka mají všude stejnou velikost.
export function StackHeader({ title, subtitle, onBack, right }: {
  title: string; subtitle?: string; onBack?: () => void; right?: React.ReactNode;
}) {
  return (
    <View style={styles.stackHeader}>
      <View style={styles.stackSide}>
        {onBack && (
          <Pressable onPress={onBack} hitSlop={10} style={styles.backBtn} accessibilityRole="button" accessibilityLabel="Back">
            <Ionicons name="chevron-back" size={24} color={colors.primary} />
          </Pressable>
        )}
      </View>
      <View style={styles.stackCenter}>
        <Text style={styles.stackTitle} numberOfLines={1}>{title}</Text>
        {subtitle ? <Text style={styles.stackSubtitle} numberOfLines={1}>{subtitle}</Text> : null}
      </View>
      <View style={[styles.stackSide, styles.stackRight]}>{right}</View>
    </View>
  );
}

// ---- Stat tile ----
export function StatTile({ icon, value, label, color }: { icon: keyof typeof Ionicons.glyphMap; value: string; label: string; color: string }) {
  return (
    <View style={[styles.statTile]}>
      <View style={styles.statIcon}>
        <Ionicons name={icon} size={22} color={colors.primary} />
      </View>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

export const styles = StyleSheet.create({
  // Karta s jemným 3D: světlá hrana a měkký stín pod ní.
  card: { backgroundColor: colors.surface, borderRadius: radius.lg, padding: spacing.lg, borderWidth: 0.5, borderColor: colors.edge, ...shadow.card },
  btn: { borderRadius: BTN.zaobleni, alignItems: 'center', justifyContent: 'center', minHeight: 44 },
  btnPrimaryEdge: { borderBottomWidth: 0 },
  raisedEdge: { borderWidth: 0.5, borderColor: colors.edge },
  btnRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  iconBtn: { width: 40, height: 40, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', borderWidth: 0.5, borderColor: colors.edge, ...shadow.soft },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 9, paddingVertical: 4, borderRadius: radius.pill, alignSelf: 'flex-start' },
  // Nadpis seznamu jako v iOS: malé verzálky, odsazené od kraje karty.
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 8, marginTop: 22, paddingHorizontal: 16 },
  sectionTitle: { fontSize: 13, fontWeight: '400', color: colors.textMuted, textTransform: 'uppercase' },
  sectionAction: { fontSize: 15, fontWeight: '400', color: colors.primary },
  // Pole je „vmáčknuté“ do plochy: tmavší výplň, žádný rámeček.
  input: { backgroundColor: colors.bgAlt, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 13, fontSize: 17, color: colors.text },
  empty: { alignItems: 'center', justifyContent: 'center', padding: spacing.xl, gap: 8 },
  emptyIcon: { width: 56, height: 56, borderRadius: 16, alignItems: 'center', justifyContent: 'center', marginBottom: 6, backgroundColor: colors.surface, borderWidth: 0.5, borderColor: colors.edge, ...shadow.soft },
  emptyTitle: { fontSize: 19, fontWeight: '600', color: colors.text, textAlign: 'center' },
  emptySub: { fontSize: 15, color: colors.textMuted, textAlign: 'center', maxWidth: 280, lineHeight: 21 },
  statTile: { flex: 1, backgroundColor: colors.surface, borderRadius: radius.lg, padding: 14, gap: 6, borderWidth: 0.5, borderColor: colors.edge, ...shadow.card },
  statIcon: { width: 30, height: 30, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  statValue: { fontSize: font.h3, fontWeight: '700', color: colors.text },
  statLabel: { fontSize: 13, color: colors.textMuted, fontWeight: '400' },
  // Zarovnání nahoru: šipka pak leží na řádku nadpisu, ne uprostřed
  // dvouřádkového bloku (nadpis + podtitul).
  // Navigační lišta jako v iOS: šipka zpět vlevo, nadpis uprostřed.
  stackHeader: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, minHeight: 50, paddingTop: 4, paddingBottom: 4 },
  stackSide: { minWidth: 76, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-start', gap: 4 },
  // Pravé tlačítko končí 16 bodů od kraje, stejně jako obsah pod ním.
  stackRight: { justifyContent: 'flex-end', paddingRight: 8 },
  stackCenter: { flex: 1, alignItems: 'center' },
  backBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  stackTitle: { fontSize: 17, fontWeight: '600', color: colors.text, textAlign: 'center' },
  stackSubtitle: { fontSize: 13, color: colors.textMuted, marginTop: 1, textAlign: 'center' },
});
