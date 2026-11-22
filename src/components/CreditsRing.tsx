import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { colors } from '../theme';

// Kolečko zbývajících kreditů (plný kruh = nic nevyčerpáno).
export function CreditsRing({ size, stroke, fraction, label, sub, labelSize }: {
  size: number;
  stroke: number;
  fraction: number;      // 0–1
  label?: string;        // text uprostřed
  sub?: string;          // menší text pod ním
  labelSize?: number;
}) {
  const r = (size - stroke) / 2;
  const len = 2 * Math.PI * r;
  const f = Math.max(0, Math.min(1, fraction));
  return (
    <View style={{ width: size, height: size }}>
      <Svg width={size} height={size}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={colors.border} strokeWidth={stroke} fill="none" />
        {f > 0 && (
          <Circle
            cx={size / 2} cy={size / 2} r={r}
            stroke={colors.primary} strokeWidth={stroke} fill="none"
            strokeDasharray={`${len} ${len}`} strokeDashoffset={len * (1 - f)}
            strokeLinecap="round"
            transform={`rotate(-90 ${size / 2} ${size / 2})`}
          />
        )}
      </Svg>
      {(label || sub) && (
        <View style={[StyleSheet.absoluteFill, styles.center]}>
          {label ? <Text style={[styles.label, { fontSize: labelSize ?? Math.round(size / 4.2) }]} numberOfLines={1}>{label}</Text> : null}
          {sub ? <Text style={styles.sub} numberOfLines={1}>{sub}</Text> : null}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center' },
  label: { fontWeight: '600', color: colors.text },
  sub: { fontSize: 11, color: colors.textMuted, marginTop: 1 },
});
