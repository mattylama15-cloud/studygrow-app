import React from 'react';
import { SakuraGraphic } from './SakuraGraphic';
import { PlantGraphic } from './PlantGraphic';

// Dvě SVG grafiky odměny za focus — sakura a zelený strom. Rostou plynule
// s `progress` (0..1), žádná videa ani PNG. Kreslené čistě v react-native-svg.
export type GrowthProps = {
  progress: number;
  failed?: boolean;
  size?: number;
  running?: boolean;
  durationSec?: number;
};

export type GrowthTheme = {
  id: string;
  label: string;
  labelKey: string;
  emoji: string;
  Component: React.ComponentType<{ growth: number; withered?: boolean; size?: number }>;
};

export const GROWTH_THEMES: GrowthTheme[] = [
  { id: 'sakura', label: 'Sakura', labelKey: 'theme.sakura', emoji: '🌸', Component: SakuraGraphic },
  { id: 'tree', label: 'Strom', labelKey: 'theme.tree', emoji: '🌳', Component: PlantGraphic },
];

export function getTheme(id: string | undefined): GrowthTheme {
  return GROWTH_THEMES.find((t) => t.id === id) ?? GROWTH_THEMES[0];
}

export function GrowthGraphic({ themeId, progress, failed, size = 150 }: GrowthProps & { themeId: string }) {
  const T = getTheme(themeId).Component;
  return <T growth={progress} withered={failed} size={size} />;
}

// Statický snímek výsledku — stejná SVG grafika v dané fázi.
export function GrowthStill({ themeId, progress, size = 100 }: { themeId: string; progress: number; size?: number }) {
  const T = getTheme(themeId).Component;
  return <T growth={progress} size={size} />;
}
