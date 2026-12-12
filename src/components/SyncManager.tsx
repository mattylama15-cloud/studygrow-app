import { useEffect, useRef, useState } from 'react';
import { AppState as RNAppState, Platform, View, Text, StyleSheet } from 'react-native';
import { Modal } from './Modal';
import { Icon as Ionicons } from './Icon';
import { useT } from '../i18n';
import { colors, font, radius, spacing } from '../theme';
import { Button } from './ui';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '../auth/supabase';
import { useApp, seed } from '../state/AppContext';
import type { AppState } from '../types';
import {
  fetchRemote, pushRemote, mergeFirst, fromRemote, K_LAST_USER,
  getModified, setModified, isDirty, setDirty, isFirstDone, setFirstDone,
} from '../sync';

// Neviditelná komponenta: běží, jen když je uživatel přihlášený (viz App.tsx).
// Stáhne data ze serveru, nahrává změny a hlídá novější verzi z jiného zařízení.
export function SyncManager() {
  const { state, hydrated, importBundle } = useApp();
  const stateRef = useRef(state);
  stateRef.current = state;
  const uidRef = useRef<string | null>(null);
  const ready = useRef(false);       // první stažení proběhlo → smí se nahrávat
  const applying = useRef(false);    // právě dosazujeme data ze serveru (není to změna uživatele)
  const firstRender = useRef(true);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const busy = useRef(false);
  const { t } = useT();
  const [fullOpen, setFullOpen] = useState(false);

  // Server odmítl zálohu, protože data mají přes 5 MB (pravidlo user_state_size).
  // Upozorníme jen jednou; znovu až poté, co se záloha mezitím zase povede.
  const onPushError = async (e: any) => {
    const full = e?.code === '23514' || /user_state_size/.test(String(e?.message ?? ''));
    if (!full) return;
    if ((await AsyncStorage.getItem(K_FULL_SHOWN)) === '1') return;
    await AsyncStorage.setItem(K_FULL_SHOWN, '1');
    setFullOpen(true);
  };
  const onPushOk = () => AsyncStorage.removeItem(K_FULL_SHOWN);

  const apply = async (next: AppState, modifiedAt: number) => {
    applying.current = true;
    stateRef.current = next;
    importBundle(() => next);
    await setModified(modifiedAt);
  };

  const push = async () => {
    const uid = uidRef.current;
    if (!uid) return;
    try {
      await pushRemote(uid, stateRef.current, await getModified());
      await setDirty(false);
      await onPushOk();
    } catch (e) {
      await setDirty(true); // zkusí se znovu později (offline apod.)
      await onPushError(e);
    }
  };

  // Web: barva a režim se čtou při startu z localStorage — po obnově dat je srovnáme.
  const syncThemeOnWeb = (s: AppState) => {
    if (Platform.OS !== 'web' || typeof localStorage === 'undefined') return;
    try {
      const color = s.settings.themeColor || 'green';
      const mode = s.settings.themeMode || 'dark';
      const changed = localStorage.getItem('studygrow:theme') !== color || (localStorage.getItem('studygrow:mode') || 'dark') !== mode;
      localStorage.setItem('studygrow:theme', color);
      localStorage.setItem('studygrow:mode', mode);
      if (changed) setTimeout(() => window.location.reload(), 800);
    } catch {}
  };

  const syncNow = async (localOverride?: AppState, forceMerge = false) => {
    const uid = uidRef.current;
    if (!uid || busy.current) return;
    busy.current = true;
    try {
      const remote = await fetchRemote(uid);
      const local = localOverride ?? stateRef.current;
      if (forceMerge || !(await isFirstDone(uid))) {
        // Poprvé na tomhle zařízení: sloučit, ať se nic neztratí.
        const now = Date.now();
        const merged = remote ? mergeFirst(remote.data, local) : local;
        if (remote || localOverride) await apply(merged, now); else await setModified(now);
        await pushRemote(uid, merged, now);
        await onPushOk();
        await setFirstDone(uid);
        await setDirty(false);
        if (remote) syncThemeOnWeb(merged);
      } else {
        const localMod = await getModified();
        if (remote && remote.modified_at > localMod) {
          const next = fromRemote(remote.data, local);
          await apply(next, remote.modified_at);
          await setDirty(false);
          syncThemeOnWeb(next);
        } else if (!remote || localMod > remote.modified_at || (await isDirty())) {
          await push();
        }
      }
      ready.current = true;
    } catch (e) {
      console.warn('Sync failed', e);
      await onPushError(e);
      // Bez prvního sloučení nenahráváme nic, ať nepřepíšeme data na serveru.
      ready.current = await isFirstDone(uid);
    } finally {
      busy.current = false;
    }
  };

  // Start: zjistit uživatele, případně vyčistit data předchozího účtu, stáhnout.
  useEffect(() => {
    if (!hydrated) return;
    let alive = true;
    (async () => {
      const { data } = await supabase.auth.getUser();
      const uid = data.user?.id;
      if (!uid || !alive) return;
      uidRef.current = uid;
      const last = await AsyncStorage.getItem(K_LAST_USER);
      await AsyncStorage.setItem(K_LAST_USER, uid);
      if (last && last !== uid) {
        // Přihlásil se jiný účet → data předchozího účtu do něj nesmí proniknout.
        await setModified(0);
        await setDirty(false);
        await syncNow(seed());
      } else {
        // Bez záznamu o posledním uživateli (nové zařízení / po odhlášení) vždy sloučit —
        // prázdný telefon tak nikdy nepřepíše data na serveru.
        await syncNow(undefined, !last);
      }
    })();
    return () => { alive = false; };
  }, [hydrated]);

  // Každá změna od uživatele → poznamenat čas a za chvíli nahrát.
  useEffect(() => {
    if (!hydrated) return;
    if (firstRender.current) { firstRender.current = false; return; }
    if (applying.current) { applying.current = false; return; }
    setModified(Date.now());
    setDirty(true);
    if (!ready.current) return;
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(push, 1500);
  }, [state]);

  // Návrat do appky → zkontrolovat novější data; jednou za minutu dohnat neodeslané.
  useEffect(() => {
    const sub = RNAppState.addEventListener('change', (s) => { if (s === 'active') syncNow(); });
    const iv = setInterval(async () => { if (ready.current && (await isDirty())) push(); }, 60_000);
    return () => {
      sub.remove();
      clearInterval(iv);
      if (timer.current) clearTimeout(timer.current);
    };
  }, []);

  return (
    <Modal visible={fullOpen} transparent animationType="fade" statusBarTranslucent onRequestClose={() => setFullOpen(false)}>
      <View style={styles.bg}>
        <View style={styles.card}>
          <View style={styles.icon}><Ionicons name="cloud-offline-outline" size={26} color={colors.amber} /></View>
          <Text style={styles.title}>{t('sync.full.title')}</Text>
          <Text style={styles.text}>{t('sync.full.text')}</Text>
          <Button title={t('sync.full.ok')} onPress={() => setFullOpen(false)} />
        </View>
      </View>
    </Modal>
  );
}

const K_FULL_SHOWN = 'sapiora:sync:fullShown';

const styles = StyleSheet.create({
  // Stejné ztmavení a rozmazání jako LoadingOverlay.
  bg: { flex: 1, backgroundColor: 'rgba(10, 14, 20, 0.6)', justifyContent: 'center', alignItems: 'center', padding: spacing.lg, ...(Platform.OS === 'web' ? { backdropFilter: 'blur(3px)' as any } : {}) },
  card: { width: '100%', maxWidth: 380, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.accentLine, borderRadius: radius.xl, padding: spacing.lg, alignItems: 'center' },
  icon: { width: 56, height: 56, borderRadius: 28, backgroundColor: colors.amberSoft, alignItems: 'center', justifyContent: 'center', marginBottom: spacing.md },
  title: { fontSize: font.h3, fontWeight: '700', color: colors.text, marginBottom: 6, textAlign: 'center' },
  text: { fontSize: font.small, color: colors.textMuted, lineHeight: 20, textAlign: 'center', marginBottom: spacing.lg },
});
