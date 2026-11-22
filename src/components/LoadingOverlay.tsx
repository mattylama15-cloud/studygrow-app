// LoadingOverlay: pekny overlay s progres barem misto ActivityIndicator.
// Pouziti:  <LoadingOverlay visible={busy} title="Vytvářím kartičky" subtitle="AI čte poznámku…" />
// Doporuceno pro delsi operace (AI, upload). Pro kratke akce staci klasicky spinner.

import React, { useEffect, useRef } from 'react';
import { View, Text, StyleSheet, Modal, Animated, Easing, Platform } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { colors, radius, spacing } from '../theme';

type Props = {
  visible: boolean;
  title: string;
  subtitle?: string;
  icon?: keyof typeof import('@expo/vector-icons/build/Ionicons').default.glyphMap;
};

export function LoadingOverlay({ visible, title, subtitle, icon = 'sparkles' }: Props) {
  // Fake infinite progress bar (nemusime znat kolik jeste zbyva).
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
          <Ionicons name={icon} size={28} color={colors.primary} />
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
    backgroundColor: 'rgba(10, 14, 20, 0.6)',
    alignItems: 'center',
    justifyContent: 'center',
    ...(Platform.OS === 'web' ? { backdropFilter: 'blur(3px)' as any } : {}),
  },
  card: {
    width: 260,
    backgroundColor: colors.surface,
    borderWidth: 0.5,
    borderColor: colors.border,
    borderRadius: 16,
    paddingVertical: 22,
    paddingHorizontal: 20,
    alignItems: 'center',
    gap: 14,
  },
  title: { fontSize: 14, fontWeight: '600', color: colors.text, textAlign: 'center' },
  track: {
    width: '100%',
    height: 3,
    backgroundColor: colors.border,
    borderRadius: 2,
    overflow: 'hidden',
    position: 'relative',
  },
  fill: {
    position: 'absolute',
    top: 0,
    height: 3,
    backgroundColor: colors.primary,
    borderRadius: 2,
  },
  sub: { fontSize: 12, color: colors.textMuted, textAlign: 'center', lineHeight: 18 },
});
