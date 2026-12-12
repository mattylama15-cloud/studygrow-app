import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, Pressable, StyleSheet, BackHandler, Platform, Animated, Easing, Keyboard, PanResponder } from 'react-native';
import { Modal } from '../components/Modal';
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
import { SwipeGuard, SwipeGuardCtx, readTakenTouch } from './swipe';

export type TabName = 'Home' | 'Focus' | 'Decks' | 'Tutor' | 'Profile';
export type Route = { name: string; params?: Record<string, any>; id?: number };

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

// Pořadí karet pro přejíždění. Z Profilu (není v liště) vede přejetí zpět na Domů.
function neighbour(tab: TabName, dir: 1 | -1): TabName | null {
  const i = TABS.findIndex((t) => t.name === tab);
  if (i < 0) return dir === 1 ? 'Home' : null;
  return TABS[i - dir]?.name ?? null;
}

// Web s myší: po tažení prohlížeč ještě pošle klepnutí na prvek pod kurzorem.
function swallowClick() {
  const stop = (ev: Event) => { ev.stopPropagation(); ev.preventDefault(); };
  document.addEventListener('click', stop, true);
  setTimeout(() => document.removeEventListener('click', stop, true), 0);
}

let routeId = 1;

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

  // --- Přejíždění prstem ---
  // `peek` = táhne se otevřená obrazovka doprava a pod ní je vidět předchozí.
  // `side` = táhnou se hlavní karty a z boku přijíždí sousední.
  // Druhá obrazovka se připojí až na začátku gesta, takže vždy ukazuje aktuální data.
  const [width, setWidth] = useState(0);
  const [peek, setPeek] = useState(false);
  const [side, setSide] = useState<{ tab: TabName; dir: 1 | -1 } | null>(null);
  const [landing, setLanding] = useState<TabName | null>(null);
  // Po dokončení se hodnota vymění za novou (nulovou) ve stejném překreslení, ať nic neproblikne.
  const [x, setX] = useState(() => new Animated.Value(0));
  const guards = useRef(new Map<string, { current: SwipeGuard | null }>()).current;
  const guardFor = (key: string) => {
    let g = guards.get(key);
    if (!g) { g = { current: null }; guards.set(key, g); }
    return g;
  };
  const gesture = useRef({ token: 0, busy: false, taken: false, dir: 1 as 1 | -1, kind: null as null | 'back' | 'tab' | 'stuck' }).current;

  const resetSwipe = useCallback(() => {
    gesture.token++;
    gesture.busy = false;
    gesture.kind = null;
    setPeek(false);
    setSide(null);
    setLanding(null);
    setX(new Animated.Value(0));
  }, []);

  const setTab = useCallback((t: TabName) => {
    Haptics.selectionAsync().catch(() => {});
    resetSwipe();
    setStack([]);
    setTabState(t);
  }, []);
  const push = useCallback((name: string, params?: Record<string, any>) => {
    resetSwipe();
    setStack((s) => [...s, { name, params, id: routeId++ }]);
  }, []);
  const pop = useCallback(() => { resetSwipe(); setStack((s) => s.slice(0, -1)); }, []);
  const popToRoot = useCallback(() => { resetSwipe(); setStack([]); }, []);

  const top = stack[stack.length - 1];
  const topKey = top ? `s${top.id ?? 0}` : `t${tab}`;
  const now = useRef({ tab, stack, width, x, topKey });
  now.current = { tab, stack, width, x, topKey };

  const pan = useMemo(() => {
    const settle = (to: number, velocity: number, done: () => void) => {
      const token = gesture.token;
      gesture.busy = true;
      const { width: w, x: v } = now.current;
      Animated.timing(v, {
        toValue: to,
        duration: Math.abs(velocity) > 1 ? 160 : 240,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: Platform.OS !== 'web' && w > 0,
      }).start(() => {
        // Mezitím se mohlo přejít jinam (klepnutí na lištu, dokončený přepis…).
        if (token === gesture.token) done();
      });
    };
    const release = (dx: number, vx: number, cancelled: boolean) => {
      const kind = gesture.kind;
      gesture.kind = null;
      if (!kind) return;
      const { width: w, stack: st, topKey: key } = now.current;
      const dir = gesture.dir;
      const go = !cancelled && dx * dir > 0 && (vx * dir > 0.35 || (dx * dir > w * 0.4 && vx * dir > -0.2));
      if (kind === 'stuck') {
        settle(0, 0, resetSwipe);
        if (!cancelled && dx * dir > 50) guards.get(key)?.current?.onAttempt?.();
        return;
      }
      if (!go) { settle(0, vx, resetSwipe); return; }
      if (kind === 'back') {
        settle(w, vx, () => {
          guards.get(key)?.current?.onLeave?.();
          resetSwipe();
          setStack(st.slice(0, -1));
        });
        return;
      }
      const next = neighbour(now.current.tab, dir);
      if (!next) { settle(0, 0, resetSwipe); return; }
      Haptics.selectionAsync().catch(() => {});
      setLanding(next);
      settle(w * dir, vx, () => { resetSwipe(); setTabState(next); });
    };
    return PanResponder.create({
      onStartShouldSetPanResponderCapture: (e) => {
        // Web s myší: nemá onTouchStart, takže výjimky (psaní, posuvné řady) poznáme podle prvku.
        const ev = e.nativeEvent as any;
        if (Platform.OS === 'web' && ev.type === 'mousedown') {
          gesture.taken = !!ev.target?.closest?.('input, textarea, [contenteditable="true"], [data-selectable="true"], [data-hscroll]');
        }
        return false;
      },
      onMoveShouldSetPanResponder: (_e, g) => {
        if (gesture.busy || gesture.kind || gesture.taken || g.numberActiveTouches !== 1 || !now.current.width) return false;
        const ax = Math.abs(g.dx), ay = Math.abs(g.dy);
        if (ax < 10 && ay < 10) return false;
        // Směr se rozhodne jednou: co začalo jako posouvání stránky, jím zůstane.
        if (ax < ay * 1.5) { gesture.taken = true; return false; }
        const dir = g.dx > 0 ? 1 : -1;
        if (now.current.stack.length ? dir !== 1 : !neighbour(now.current.tab, dir)) return false;
        gesture.dir = dir;
        return true;
      },
      onPanResponderGrant: () => {
        const { stack: st, tab: tb, topKey: key } = now.current;
        if (guards.get(key)?.current?.blocked) { gesture.kind = 'stuck'; return; }
        Keyboard.dismiss();
        if (st.length) { gesture.kind = 'back'; setPeek(true); return; }
        gesture.kind = 'tab';
        setSide({ tab: neighbour(tb, gesture.dir)!, dir: gesture.dir });
      },
      onPanResponderMove: (_e, g) => {
        if (!gesture.kind) return;
        const { width: w, x: v } = now.current;
        const d = Math.min(Math.max(g.dx * gesture.dir, 0), w);
        // Zamčená obrazovka jen mírně povolí, aby bylo znát, že přejetí teď nejde.
        v.setValue(gesture.dir * (gesture.kind === 'stuck' ? Math.min(d * 0.15, 28) : d));
      },
      onPanResponderRelease: (e, g) => {
        if (Platform.OS === 'web' && (e.nativeEvent as any).type === 'mouseup') swallowClick();
        release(g.dx, g.vx, false);
      },
      onPanResponderTerminate: (_e, g) => release(g.dx, g.vx, true),
      onPanResponderTerminationRequest: () => false,
    });
  }, []);

  // Android: tlačítko / systémové gesto Zpět. Běžící nahrávání se nejdřív zeptá, jako šipka.
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      const { stack: st, topKey: key } = now.current;
      if (!st.length) return false;
      const guard = guards.get(key)?.current;
      if (guard?.blocked && guard.onAttempt) { guard.onAttempt(); return true; }
      guard?.onLeave?.();
      pop();
      return true;
    });
    return () => sub.remove();
  }, []);

  const value = useMemo<NavCtx>(() => ({ tab, setTab, push, pop, popToRoot }), [tab, setTab, push, pop, popToRoot]);

  // Prolnutí jen při přepnutí klepnutím; po přejetí už obrazovka na místě je.
  const mounted = useRef(false);
  const prevDepth = useRef(0);
  useEffect(() => { mounted.current = true; prevDepth.current = stack.length; });

  const w = width || 1;
  const under = x.interpolate({ inputRange: [0, w], outputRange: [-w * 0.25, 0], extrapolate: 'clamp' });
  const dim = x.interpolate({ inputRange: [0, w], outputRange: [0.16, 0], extrapolate: 'clamp' });
  const sideX = side ? Animated.add(x, new Animated.Value(-side.dir * w)) : 0;
  const tabs = side ? [tab, side.tab] : [tab];
  const layers = peek ? stack.slice(-2) : stack.slice(-1);
  const overTabs = peek && stack.length === 1;

  return (
    <Ctx.Provider value={value}>
      <View
        nativeID="swipe-area"
        style={{ flex: 1, backgroundColor: colors.bg, overflow: 'hidden' }}
        onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
        onTouchStart={(e) => { const t = readTakenTouch(); if (e.nativeEvent.touches.length <= 1) gesture.taken = t; }}
        {...pan.panHandlers}
      >
        {/* Hlavní karty; při přejíždění i sousední karta vedle. */}
        <Animated.View style={{ flex: 1, transform: [{ translateX: overTabs ? under : 0 }] }}>
          <View style={{ flex: 1 }}>
            {tabs.map((name) => {
              const TabComp = TAB_SCREENS[name];
              return (
                <Animated.View key={name} style={[StyleSheet.absoluteFill, { transform: [{ translateX: name !== tab ? sideX : top ? 0 : x }] }]}>
                  <SafeAreaView style={{ flex: 1 }} edges={['top']}>
                    <Fade animate={mounted.current && !side}>
                      <SwipeGuardCtx.Provider value={guardFor(`t${name}`)}><TabComp /></SwipeGuardCtx.Provider>
                    </Fade>
                  </SafeAreaView>
                </Animated.View>
              );
            })}
          </View>

          {/* Lišta je schovaná, když je otevřená obrazovka; při přejíždění zpět už je vidět. */}
          {(!top || overTabs) && <TabBar tab={landing ?? tab} onSelect={setTab} onMore={() => setMenuOpen(true)} />}
        </Animated.View>
        {overTabs && <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.dim, { opacity: dim }]} />}

        {/* Otevřené obrazovky: vrchní, při přejíždění zpět i ta pod ní. */}
        {layers.map((route) => {
          const StackComp = STACK_SCREENS[route.name];
          if (!StackComp) return null;
          const isTop = route === top;
          const key = `s${route.id ?? 0}`;
          return (
            <Animated.View key={key} style={[StyleSheet.absoluteFill, { transform: [{ translateX: isTop ? x : under }] }]}>
              <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top']}>
                <Fade animate={prevDepth.current > 0 && !peek}>
                  <SwipeGuardCtx.Provider value={guardFor(key)}><StackComp params={route.params} /></SwipeGuardCtx.Provider>
                </Fade>
              </SafeAreaView>
              {!isTop && <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.dim, { opacity: dim }]} />}
            </Animated.View>
          );
        })}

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
  dim: { backgroundColor: '#000' },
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

// Fade: obrazovka otevřená klepnutím se při připojení krátce rozsvítí.
function Fade({ animate, children }: { animate: boolean; children: React.ReactNode }) {
  const opacity = useRef(new Animated.Value(animate ? 0.4 : 1)).current;
  useEffect(() => {
    if (!animate) return;
    Animated.timing(opacity, { toValue: 1, duration: 220, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, []);
  return <Animated.View style={{ flex: 1, opacity }}>{children}</Animated.View>;
}
