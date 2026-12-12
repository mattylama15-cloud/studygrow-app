import React, { useState, useEffect } from 'react';
import { View, ActivityIndicator, StyleSheet, Platform, useWindowDimensions } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AppProvider, useApp } from './src/state/AppContext';
import { FocusTimerProvider } from './src/state/FocusTimer';
import { Navigator } from './src/navigation/Navigator';
import { PlantGraphic } from './src/components/PlantGraphic';
import { colors } from './src/theme';
import { OnboardingScreen } from './src/screens/OnboardingScreen';
import { LoginScreen } from './src/screens/LoginScreen';
import { RegisterScreen } from './src/screens/RegisterScreen';
import { LanguageScreen } from './src/screens/LanguageScreen';
import { PlanOnboardingScreen } from './src/screens/PlanScreen';
import { SyncManager } from './src/components/SyncManager';
import { supabase } from './src/auth/supabase';

// Web/PWA: zakázat výběr textu jako v prohlížeči (žádné „Kopírovat/Přeložit"
// na tlačítkách a popiscích) a uzamknout na portrét. Text jde vybrat jen tam,
// kde to chceme — prvky s classNamem `selectable` (např. odpovědi AI).
if (Platform.OS === 'web' && typeof document !== 'undefined') {
  const style = document.createElement('style');
  style.innerHTML = `
    * { -webkit-user-select: none; -moz-user-select: none; -ms-user-select: none; user-select: none;
        -webkit-touch-callout: none; }
    input, textarea, [contenteditable="true"],
    [data-selectable="true"], [data-selectable="true"] * {
        -webkit-user-select: text; -moz-user-select: text; -ms-user-select: text; user-select: text;
        -webkit-touch-callout: default; }
    html { touch-action: manipulation; }
    /* Vodorovný pohyb si bere appka (přejíždění), svislý nechává prohlížeči. */
    #swipe-area, #swipe-area * { touch-action: pan-y pinch-zoom; }
    #swipe-area [data-hscroll], #swipe-area [data-hscroll] * { touch-action: auto; }
  `;
  document.head.appendChild(style);
  // Zkusíme i nativní zámek (funguje na Androidu/instalované PWA; iOS ho ignoruje).
  const lockPortrait = () => {
    try { (screen.orientation as any)?.lock?.('portrait').catch(() => {}); } catch {}
  };
  lockPortrait();
  window.addEventListener('orientationchange', lockPortrait);

  // Auto-refresh: appka si hlídá version.json a při nové verzi se sama načte,
  // takže po deployi netřeba čistit cache ani přeinstalovat PWA na telefonu.
  let knownVersion: string | null = null;
  const base = (document.querySelector('base')?.getAttribute('href') || '/studygrow-app/').replace(/\/$/, '');
  const checkVersion = async () => {
    try {
      const res = await fetch(`${base}/version.json?t=${Date.now()}`, { cache: 'no-store' });
      if (!res.ok) return;
      const { v } = await res.json();
      if (!v) return;
      if (knownVersion == null) { knownVersion = v; return; }
      if (v !== knownVersion) { knownVersion = v; window.location.reload(); }
    } catch {}
  };
  checkVersion();
  // Zkontroluj při návratu do appky (přepnutí zpět) a jednou za pár minut.
  document.addEventListener('visibilitychange', () => { if (!document.hidden) checkVersion(); });
  setInterval(checkVersion, 5 * 60 * 1000);
}

// Kam se aktualne dostal nepřihlášený uživatel:
//   welcome  → uvitaci obrazovka
//   login    → prihlaseni
//   register → registrace
// Bez účtu do appky nejde. Po přihlášení / registraci se jednou ukáže výběr
// jazyka (LanguageScreen), pak hlavní aplikace.
type ScreenView = 'welcome' | 'login' | 'register';

function Gate() {
  const { hydrated, state, updateSettings } = useApp();
  const [view, setView] = useState<ScreenView>('welcome');
  const [hasSession, setHasSession] = useState<boolean | null>(null);

  // Dokud si uživatel nevybere jazyk, mluví appka anglicky.
  useEffect(() => {
    if (!hydrated || state.settings.langChosen) return;
    if (state.settings.lang !== 'en') updateSettings({ lang: 'en' });
  }, [hydrated, state.settings.langChosen]);

  // Zjisti, zda ma uzivatel platnou Supabase session (napr. po OAuth / potvrzeni mailu).
  useEffect(() => {
    let mounted = true;
    supabase.auth.getSession().then(({ data }) => {
      if (mounted) setHasSession(!!data.session);
    });
    const sub = supabase.auth.onAuthStateChange((_ev, session) => {
      setHasSession(!!session);
      // Po odhlášení / smazání účtu začni zase od uvítání.
      if (!session) setView('welcome');
      // Po prihlaseni z e-mailoveho odkazu vycisti ?code=... z URL,
      // aby po refreshi nevisel v adrese.
      if (session && Platform.OS === 'web') {
        try {
          const url = new URL(window.location.href);
          if (url.searchParams.has('code') || url.hash.includes('access_token')) {
            window.history.replaceState({}, document.title, url.pathname);
          }
        } catch {}
      }
    });
    return () => { mounted = false; sub.data.subscription.unsubscribe(); };
  }, []);

  // Přihlášený uživatel prošel úvodem — zapamatujeme si to.
  useEffect(() => {
    if (hydrated && hasSession && !state.settings.onboardingDone) updateSettings({ onboardingDone: true });
  }, [hydrated, hasSession, state.settings.onboardingDone]);

  if (!hydrated || hasSession === null) {
    return (
      <View style={styles.loading}>
        <PlantGraphic growth={0.7} size={120} />
        <ActivityIndicator color={colors.primary} style={{ marginTop: 12 }} />
      </View>
    );
  }

  // Jen pro vývoj na webu: ?designpreview otevře appku bez přihlášení,
  // aby šel vzhled zkontrolovat. V buildu pro web ani v appce nefunguje (__DEV__ = false).
  const designPreview = __DEV__ && Platform.OS === 'web' && typeof window !== 'undefined' && window.location.search.includes('designpreview');
  if (designPreview && !window.location.search.includes('designpreview=welcome')) return <Navigator />;

  if (hasSession) {
    // Výběr jazyka se ukáže jednou, hned po prvním přihlášení / registraci.
    // SyncManager stáhne/nahrává data účtu (přežijí i smazání appky).
    return (
      <>
        <SyncManager />
        {!state.settings.langChosen ? <LanguageScreen onDone={() => {}} />
          : !state.settings.planChosen ? <PlanOnboardingScreen />
          : <Navigator />}
      </>
    );
  }

  // Přihlášení i registrace po úspěchu nic nepřepínají — session přijde
  // přes onAuthStateChange a Gate sám ukáže další krok.
  if (view === 'login') {
    return (
      <LoginScreen
        onSignedIn={() => {}}
        onRegister={() => setView('register')}
        onBack={() => setView('welcome')}
      />
    );
  }

  if (view === 'register') {
    return (
      <RegisterScreen
        onRegistered={() => {}}
        onLogin={() => setView('login')}
        onBack={() => setView('welcome')}
      />
    );
  }

  return (
    <OnboardingScreen
      onRegister={() => setView('register')}
      onSignIn={() => setView('login')}
    />
  );
}

function Shell() {
  return (
    <SafeAreaProvider>
      <AppProvider>
        <FocusTimerProvider>
          <StatusBar style="dark" />
          <Gate />
        </FocusTimerProvider>
      </AppProvider>
    </SafeAreaProvider>
  );
}

export default function App() {
  const { width } = useWindowDimensions();
  // On a desktop browser, show the app inside a 9:16 phone frame so it looks like
  // a mobile. On a real phone (narrow) or in Expo Go it fills the screen normally.
  const desktopWeb = Platform.OS === 'web' && width >= 600;

  if (desktopWeb) {
    return (
      <View style={styles.page}>
        <View style={styles.phone}>
          <Shell />
        </View>
      </View>
    );
  }
  return <Shell />;
}

const styles = StyleSheet.create({
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bg },
  page: { flex: 1, backgroundColor: '#0B1220', alignItems: 'center', justifyContent: 'center' },
  phone: {
    height: '96%',
    aspectRatio: 9 / 16,
    maxWidth: '100%',
    backgroundColor: colors.bg,
    overflow: 'hidden',
    borderRadius: 28,
    borderWidth: 8,
    borderColor: '#ffffff',
  },
});
