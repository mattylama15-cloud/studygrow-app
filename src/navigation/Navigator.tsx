import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, Pressable, StyleSheet, BackHandler, Platform, Modal, Animated, Easing, Dimensions } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon as Ionicons } from '../components/Icon';
import * as Haptics from 'expo-haptics';
import { colors, radius, shadow, font, spacing } from '../theme';

import { HomeScreen } from '../screens/HomeScreen';
import { FocusScreen } from '../screens/FocusScreen';
import { DecksScreen } from '../screens/DecksScreen';
import { TutorScreen } from '../screens/TutorScreen';
import { ProfileScreen } from '../screens/ProfileScreen';

import { DeckDetailScreen } from '../screens/DeckDetailScreen';
import { StudyScreen } from '../screens/StudyScreen';
import { QuizScreen } from '../screens/QuizScreen';
import { NotesScreen } from '../screens/NotesScreen';
import { NoteEditorScreen } from '../screens/NoteEditorScreen';
import { RecordLectureScreen } from '../screens/RecordLectureScreen';
import { AfterClassScreen } from '../screens/AfterClassScreen';
import { QuickCheckScreen } from '../screens/QuickCheckScreen';
import { NotebookScreen } from '../screens/NotebookScreen';
import { SettingsScreen } from '../screens/SettingsScreen';
import { AiKeyScreen } from '../screens/AiKeyScreen';
import { CreditsScreen } from '../screens/CreditsScreen';
import { ChangePlanScreen } from '../screens/ChangePlanScreen';
import { OnboardingScreen } from '../screens/OnboardingScreen';
import { CoachScreen } from '../screens/CoachScreen';
import { CalendarScreen } from '../screens/CalendarScreen';
import { QuizSetupScreen } from '../screens/QuizSetupScreen';
import { StudyTogetherScreen } from '../screens/StudyTogetherScreen';
import { ClassroomScreen } from '../screens/ClassroomScreen';
import { SavedQuizzesScreen } from '../screens/SavedQuizzesScreen';
import { useT } from '../i18n';

export type TabName = 'Home' | 'Focus' | 'Decks' | 'Tutor' | 'Profile';
export type Route = { name: string; params?: Record<string, any> };

type NavCtx = {
  tab: TabName;
  setTab: (t: TabName) => void;
  push: (name: string, params?: Record<string, any>) => void;
  pop: () => void;
  popToRoot: () => void;
};

const Ctx = createContext<NavCtx | null>(null);
export function useNav() {
  const c = useContext(Ctx);
  if (!c) throw new Error('useNav outside provider');
  return c;
}

const TABS: { name: TabName; icon: keyof typeof Ionicons.glyphMap; labelKey: string }[] = [
  { name: 'Home', icon: 'home', labelKey: 'tab.home' },
  { name: 'Focus', icon: 'timer', labelKey: 'tab.focus' },
  { name: 'Decks', icon: 'albums', labelKey: 'tab.decks' },
  { name: 'Tutor', icon: 'chatbubble', labelKey: 'tab.tutor' },
];

const TAB_SCREENS: Record<TabName, React.ComponentType> = {
  Home: HomeScreen,
  Focus: FocusScreen,
  Decks: DecksScreen,
  Tutor: TutorScreen,
  Profile: ProfileScreen,
};

const STACK_SCREENS: Record<string, React.ComponentType<{ params?: Record<string, any> }>> = {
  DeckDetail: DeckDetailScreen,
  Study: StudyScreen,
  Quiz: QuizScreen,
  Notes: NotesScreen,
  NoteEditor: NoteEditorScreen,
  RecordLecture: RecordLectureScreen,
  AfterClass: AfterClassScreen,
  QuickCheck: QuickCheckScreen,
  Notebook: NotebookScreen,
  Settings: SettingsScreen,
  AiKey: AiKeyScreen,
  Plan: CreditsScreen,
  PlanPick: ChangePlanScreen,
  Coach: CoachScreen,
  Calendar: CalendarScreen,
  QuizSetup: QuizSetupScreen,
  StudyTogether: StudyTogetherScreen,
  Classroom: ClassroomScreen,
  SavedQuizzes: SavedQuizzesScreen,
};

// Jen pro vývoj na webu (?designpreview&tab=Focus&s=DeckDetail&p={...}):
// otevře rovnou danou obrazovku, aby šel vzhled zkontrolovat. V buildu nefunguje.
function devStart(): { tab: TabName; stack: Route[] } {
  try {
    if (__DEV__ && Platform.OS === 'web' && typeof window !== 'undefined' && window.location.search.includes('designpreview')) {
      const q = new URLSearchParams(window.location.search);
      const tab = (q.get('tab') as TabName) || 'Home';
      const s = q.get('s');
      return { tab, stack: s ? [{ name: s, params: q.get('p') ? JSON.parse(q.get('p')!) : undefined }] : [] };
    }
  } catch {}
  return { tab: 'Home', stack: [] };
}

export function Navigator() {
  const { t: tr } = useT();
  const [tab, setTabState] = useState<TabName>(() => devStart().tab);
  const [stack, setStack] = useState<Route[]>(() => devStart().stack);
  const [menuOpen, setMenuOpen] = useState(false);
  // Tab, ze kterého jsme na aktuální tab přišli. Umožní zobrazit šipku zpět
  // na Kartičkách/Focusu, když se tam uživatel proklikl z Domů.
  const insets = useSafeAreaInsets();

  const setTab = useCallback((t: TabName) => {
    Haptics.selectionAsync().catch(() => {});
    setStack([]);
    setTabState(t);
  }, []);
  const push = useCallback((name: string, params?: Record<string, any>) => {
    setStack((s) => [...s, { name, params }]);
  }, []);
  const pop = useCallback(() => setStack((s) => s.slice(0, -1)), []);
  const popToRoot = useCallback(() => setStack([]), []);

  // Android hardware back
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (stack.length > 0) {
        setStack((s) => s.slice(0, -1));
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [stack.length]);

  const value = useMemo<NavCtx>(() => ({ tab, setTab, push, pop, popToRoot }), [tab, setTab, push, pop, popToRoot]);

  const TabComp = TAB_SCREENS[tab];
  const top = stack[stack.length - 1];
  const StackComp = top ? STACK_SCREENS[top.name] : null;


  return (
    <Ctx.Provider value={value}>
      <View style={{ flex: 1, backgroundColor: colors.bg }}>
        {/* base tab screen — fade po zmene tabu, swipe mezi taby kdyz nejsme v podstrance */}
        <SafeAreaView style={{ flex: 1 }} edges={['top']}>
          <FadeSwap swapKey={tab}>
            <TabComp />
          </FadeSwap>
        </SafeAreaView>

        {/* tab bar (hidden while a modal/stack screen is open) */}
        {!top && <TabBar tab={tab} onSelect={setTab} onMore={() => setMenuOpen(true)} />}

        {/* stack overlay — fade pri push/pop + swipe zpet zleva */}
        {StackComp && (
          <View style={StyleSheet.absoluteFill}>
            <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top']}>
              <FadeSwap swapKey={`${stack.length}:${top!.name}`}>
                <StackComp params={top!.params} />
              </FadeSwap>
            </SafeAreaView>
          </View>
        )}

        {/* Jazykové kolečko je teď součástí hlavičky na HomeScreen. */}

        {/* bottom "…" menu (Profil / Nastavení), Duolingo-style */}
        <Modal visible={menuOpen} transparent animationType="slide" onRequestClose={() => setMenuOpen(false)}>
          <View style={{ flex: 1, justifyContent: 'flex-end' }}>
            <Pressable style={StyleSheet.absoluteFill} onPress={() => setMenuOpen(false)} />
            <View style={[styles.menuSheet, { paddingBottom: Math.max(insets.bottom, 16) + 8 }]}>
              <View style={styles.menuHandle} />
              <Pressable style={styles.menuItem} onPress={() => { setMenuOpen(false); setTab('Profile'); }}>
                <Ionicons name="person-outline" size={22} color={colors.primary} />
                <Text style={styles.menuText}>{tr('menu.profile')}</Text>
              </Pressable>
              <View style={styles.menuDivider} />
              <Pressable style={styles.menuItem} onPress={() => { setMenuOpen(false); push('Settings'); }}>
                <Ionicons name="settings-outline" size={22} color={colors.primary} />
                <Text style={styles.menuText}>{tr('menu.settings')}</Text>
              </Pressable>
            </View>
          </View>
        </Modal>
      </View>
    </Ctx.Provider>
  );
}

function TabBar({ tab, onSelect, onMore }: { tab: TabName; onSelect: (t: TabName) => void; onMore: () => void }) {
  const insets = useSafeAreaInsets();
  const { t: tr } = useT();
  const moreActive = tab === 'Profile';
  return (
    <View style={[styles.tabBarWrap, { paddingBottom: Math.max(insets.bottom - 6, 14) }]}>
      <View style={styles.tabBar}>
        {TABS.map((t) => {
          const active = t.name === tab;
          return (
            <Pressable key={t.name} style={[styles.tabItem, active && styles.tabItemActive]} onPress={() => onSelect(t.name)} accessibilityRole="tab" accessibilityState={{ selected: active }}>
              <View style={styles.tabIcon}>
                <Ionicons name={t.icon} weight={active ? 'fill' : 'regular'} size={24} color={active ? colors.primary : colors.textMuted} />
              </View>
              <Text style={[styles.tabLabel, { color: active ? colors.primary : colors.textMuted }]}>{tr(t.labelKey)}</Text>
            </Pressable>
          );
        })}
        {/* "…" — opens Profil / Nastavení menu (replaces the Profile tab) */}
        <Pressable style={[styles.tabItem, moreActive && styles.tabItemActive]} onPress={onMore}>
          <View style={styles.tabIcon}>
            <Ionicons name="ellipsis-horizontal" weight={moreActive ? 'bold' : 'regular'} size={24} color={moreActive ? colors.primary : colors.textMuted} />
          </View>
          <Text style={[styles.tabLabel, { color: moreActive ? colors.primary : colors.textMuted }]}>{tr('tab.more')}</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  // `top` se dopočítá podle bezpečné zóny — přepínač zůstává pevně nad obsahem.
  menuSheet: { backgroundColor: colors.surface, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, paddingTop: spacing.sm, ...shadow.card },
  menuHandle: { width: 36, height: 5, borderRadius: 3, backgroundColor: colors.borderStrong, alignSelf: 'center', marginBottom: spacing.sm },
  menuItem: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 14, paddingHorizontal: spacing.lg, minHeight: 50 },
  menuText: { fontSize: 17, fontWeight: '400', color: colors.text },
  menuDivider: { height: 0.5, backgroundColor: colors.border, marginLeft: 52 },
  // Plovoucí lišta: kapsle nad obsahem, aktivní karta „vystupuje“.
  tabBarWrap: { backgroundColor: colors.bg, paddingHorizontal: 14, paddingTop: 6 },
  tabBar: { flexDirection: 'row', alignItems: 'center', height: 62, borderRadius: 31, paddingHorizontal: 6, backgroundColor: colors.surface, borderWidth: 0.5, borderColor: colors.edge, ...shadow.card },
  tabItem: { flex: 1, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center', gap: 2 },
  tabItemActive: { backgroundColor: colors.surfaceMuted },
  tabIcon: { height: 26, alignItems: 'center', justifyContent: 'center' },
  tabLabel: { fontSize: 10, fontWeight: '500' },
});

// FadeSwap: kdykoli se `swapKey` zmeni, obsah se plynule zesvetli z 0.6 na 1.
// Rychle a nenapadne — cely projekt tim ziska plynule prechody mezi obrazovkami.
function FadeSwap({ swapKey, children }: { swapKey: string | number; children: React.ReactNode }) {
  const opacity = useRef(new Animated.Value(1)).current;
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    opacity.setValue(0.4);
    Animated.timing(opacity, {
      toValue: 1,
      duration: 220,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [swapKey]);
  return (
    <Animated.View style={{ flex: 1, opacity }} key={swapKey}>
      {children}
    </Animated.View>
  );
}
