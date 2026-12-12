// LoadingOverlay: překryv s ukazatelem průběhu místo samotného kolečka.
// Použití:  <LoadingOverlay visible={busy} title={t('loading.aiCards')} subtitle={...} />
// Pro delší operace (AI, nahrávání souboru). Na krátké akce stačí obyčejný spinner.

import React, { useEffect, useRef } from 'react';
import { View, Text, StyleSheet, Animated, Easing, Platform } from 'react-native';
import { Modal } from './Modal';
import { LinearGradient } from 'expo-linear-gradient';
import { Icon as Ionicons } from './Icon';
import { colors, shadow, isDark } from '../theme';

type Props = {
  visible: boolean;
  title: string;
  subtitle?: string;
  icon?: keyof typeof import('@expo/vector-icons/build/Ionicons').default.glyphMap;
};

export function LoadingOverlay({ visible, title, subtitle, icon = 'sparkles' }: Props) {
  // Nekonečný ukazatel (nevíme, kolik ještě zbývá).
  const p = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!visible) return;
    p.setValue(0);
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(p, { toValue: 1, duration: 1600, easing: Easing.inOut(Easing.cubic), useNativeDriver: false }),
        Animated.timing(p, { toValue: 0, duration: 1200, easing: Easing.inOut(Easing.cubic), useNativeDriver: false }),
      ]),
    );
    loop.start();
    return () => { loop.stop(); };
  }, [visible]);

  const width = p.interpolate({ inputRange: [0, 0.5, 1], outputRange: ['15%', '75%', '15%'] });
  const left  = p.interpolate({ inputRange: [0, 0.5, 1], outputRange: ['0%', '15%', '85%'] });

  return (
    <Modal visible={visible} transparent animationType="fade" statusBarTranslucent>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <LinearGradient colors={colors.tile} style={styles.icon}>
            <Ionicons name={icon} size={24} color={colors.primary} />
          </LinearGradient>
          <Text style={styles.title}>{title}</Text>
          <View style={styles.track}>
            <Animated.View style={[styles.fill, { width, left }]} />
          </View>
          {subtitle ? <Text style={styles.sub}>{subtitle}</Text> : null}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: isDark ? 'rgba(0,0,0,0.55)' : 'rgba(15,20,30,0.32)',
    alignItems: 'center',
    justifyContent: 'center',
    ...(Platform.OS === 'web' ? { backdropFilter: 'blur(3px)' as any } : {}),
  },
  card: {
    width: 270,
    backgroundColor: colors.surface,
    borderWidth: 0.5,
    borderColor: colors.edge,
    borderRadius: 22,
    paddingTop: 22,
    paddingBottom: 20,
    paddingHorizontal: 20,
    alignItems: 'center',
    gap: 14,
    ...shadow.card,
  },
  icon: { width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center', borderWidth: 0.5, borderColor: colors.edge, ...shadow.soft },
  title: { fontSize: 17, fontWeight: '600', color: colors.text, textAlign: 'center', letterSpacing: -0.3 },
  track: {
    width: '100%',
    height: 6,
    backgroundColor: colors.bgAlt,
    borderRadius: 3,
    overflow: 'hidden',
    position: 'relative',
  },
  fill: {
    position: 'absolute',
    top: 0,
    height: 6,
    backgroundColor: colors.primary,
    borderRadius: 3,
  },
  sub: { fontSize: 13, color: colors.textMuted, textAlign: 'center', lineHeight: 18 },
});
