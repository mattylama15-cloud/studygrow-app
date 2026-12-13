import React, { useState, useSyncExternalStore } from 'react';
import { View, Text, StyleSheet, TextInput, Pressable, Platform, Linking } from 'react-native';
import { Modal } from '../components/Modal';
import { LinearGradient } from 'expo-linear-gradient';
import { Icon as Ionicons } from '../components/Icon';
import { colors, shadow, THEME_PRESETS } from '../theme';
import { Button, ScreenScroll, SectionHeader, StackHeader } from '../components/ui';
import { useApp, seed } from '../state/AppContext';
import { useNav } from '../navigation/Navigator';
import { NATURAL_MB, chooseVoice, getVoiceState, naturalSupported, subscribeVoice } from '../voice/engine';
import { useT } from '../i18n';
import { supabase } from '../auth/supabase';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { LegalSheet } from '../components/LegalSheet';
import { listBlocked, unblockUser, type BlockRow } from '../rooms/api';
import { CreditsRing } from '../components/CreditsRing';
import { useCredits, remainingFraction } from '../credits';
import type { Lang } from '../types';

// Názvy jazyků se nepřekládají — každý je ve svém jazyce.
// Místo barevných vlajek zkratka země v dlaždici (jedna barva appky).
const LANG_NAMES: { code: Lang; name: string; cc: string }[] = [
  { code: 'en', name: 'English', cc: 'GB' },
  { code: 'cs', name: 'Čeština', cc: 'CZ' },
  { code: 'de', name: 'Deutsch', cc: 'DE' },
  { code: 'es', name: 'Español', cc: 'ES' },
];


export function SettingsScreen() {
  const { state, updateSettings, resetAll, importBundle } = useApp();
  // Odhlášení / smazání účtu: v zařízení nezůstane nic, ani jazyk a vzhled — další
  // účet začíná od nuly (jazyk si zvolí znovu, jeho vlastní nastavení přijde ze zálohy).
  const wipeForSignOut = () => {
    importBundle(() => seed());
    if (Platform.OS === 'web') {
      try { localStorage.removeItem('studygrow:theme'); localStorage.removeItem('studygrow:mode'); } catch {}
    }
  };
  const { t, lang } = useT();
  const nav = useNav();
  const { settings } = state;
  const [name, setName] = useState(settings.name || '');
  const [resetOpen, setResetOpen] = useState(false);
  const [themeToast, setThemeToast] = useState<string | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [legal, setLegal] = useState<'terms' | 'privacy' | 'licenses' | null>(null);
  const [blockedOpen, setBlockedOpen] = useState(false);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteErr, setDeleteErr] = useState<string | null>(null);
  const [sheet, setSheet] = useState<null | 'name' | 'lang' | 'voice' | 'mode' | 'color'>(null);
  const voice = useSyncExternalStore(subscribeVoice, getVoiceState, getVoiceState);
  const [signOutOpen, setSignOutOpen] = useState(false);
  const [email, setEmail] = useState<string | null>(null);
  const credits = useCredits();
  React.useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setEmail(data.session?.user.email ?? null));
  }, []);
  const displayName = settings.name?.trim() || (email ? email.split('@')[0] : '');
  const modeId = settings.themeMode || 'dark';
  const colorPreset = THEME_PRESETS.find((p) => p.id === (settings.themeColor || 'green')) ?? THEME_PRESETS[0];

  const applyAndReload = () => {
    if (Platform.OS === 'web') {
      setTimeout(() => { try { (window as any).location.reload(); } catch {} }, 250);
    } else {
      setThemeToast(t('settings.themeSavedToast'));
      setTimeout(() => setThemeToast(null), 3500);
    }
  };

  const setTheme = (id: string) => {
    updateSettings({ themeColor: id });
    try { if (typeof localStorage !== 'undefined') localStorage.setItem('studygrow:theme', id); } catch {}
    applyAndReload();
  };

  const setMode = (mode: 'light' | 'dark' | 'system') => {
    if ((settings.themeMode || 'dark') === mode) return;
    updateSettings({ themeMode: mode });
    try { if (typeof localStorage !== 'undefined') localStorage.setItem('studygrow:mode', mode); } catch {}
    applyAndReload();
  };

  const MODES: { id: 'light' | 'dark' | 'system'; icon: any }[] = [
    { id: 'light', icon: 'sunny-outline' },
    { id: 'dark', icon: 'moon-outline' },
    { id: 'system', icon: 'phone-portrait-outline' },
  ];

  return (
    <View style={{ flex: 1 }}>
      <StackHeader title={t('settings.title')} onBack={() => nav.setTab('Home')} />
      <ScreenScroll contentStyle={{ paddingTop: 4 }}>
        {/* Profil */}
        <Pressable onPress={() => { setName(settings.name || ''); setSheet('name'); }} accessibilityRole="button"
          style={({ pressed }) => [styles.group, styles.raised, pressed && { opacity: 0.85 }]}>
          <View style={styles.cardRow}>
            <View style={styles.avatar}><Text style={styles.avatarText}>{(displayName || '?').slice(0, 1).toUpperCase()}</Text></View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.profileName} numberOfLines={1}>{displayName || t('settings.namePlaceholder')}</Text>
              {email ? <Text style={styles.profileMail} numberOfLines={1}>{email}</Text> : null}
            </View>
            <Ionicons name="pencil-outline" size={19} color={colors.primary} />
          </View>
        </Pressable>

        {/* Plán a kredity */}
        <Pressable onPress={() => nav.push('Plan')} accessibilityRole="button"
          style={({ pressed }) => [styles.group, styles.raised, { marginTop: 12 }, pressed && { opacity: 0.85 }]}>
          <View style={[styles.cardRow, { minHeight: 58 }]}>
            <CreditsRing size={30} stroke={4} fraction={remainingFraction(credits)} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.planLine} numberOfLines={1}>{t('credits.planLabel')} <Text style={{ color: colors.primary, fontWeight: '600' }}>{credits ? t(`plan.${credits.plan}`) : '…'}</Text></Text>
              <Text style={styles.profileMail} numberOfLines={1}>
                {!credits ? t('credits.title')
                  : credits.plan === 'free' ? t('credits.trial')
                  : t('credits.leftOf', { n: credits.remaining, m: credits.monthly })}
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={15} color={colors.textFaint} />
          </View>
        </Pressable>

        {/* Přizpůsobení */}
        <SectionHeader title={t('settings.customize')} />
        <View style={[styles.group, styles.raised]}>
          <SettingsRow icon="language-outline" label={t('settings.language')}
            value={LANG_NAMES.find((l) => l.code === lang)?.name} onPress={() => setSheet('lang')} />
          <SettingsRow icon="moon-outline" label={t('settings.mode')}
            value={t(`settings.mode.${modeId}`)} onPress={() => setSheet('mode')} />
          <SettingsRow icon="color-palette-outline" label={t('settings.appColor')}
            right={<View style={[styles.dot, { backgroundColor: colorPreset.swatch }]} />} onPress={() => setSheet('color')} />
          {naturalSupported && (
            <SettingsRow icon="volume-high" label={t('settings.voice')}
              value={t(voice.choice === 'natural' ? 'settings.voice.natural' : 'settings.voice.device')} onPress={() => setSheet('voice')} />
          )}
          {/* Dočasné, dokud AI běží přes Groq — zmizí po přepnutí na Clauda. */}
          <SettingsRow icon="key-outline" label={t('settings.connectAi')} last
            onPress={() => nav.push('AiKey')} />
        </View>

        {/* Účet */}
        <SectionHeader title={t('settings.account')} />
        <View style={[styles.group, styles.raised]}>
          <SettingsRow icon="ban-outline" label={t('settings.blocked')} onPress={() => setBlockedOpen(true)} />
          <SettingsRow icon="log-out-outline" label={t('settings.signOut')} chevron={false} onPress={() => setSignOutOpen(true)} />
          <SettingsRow icon="trash-outline" danger label={t('settings.deleteAccount')} chevron={false} last
            onPress={() => { setDeleteErr(null); setDeleteOpen(true); }} />
        </View>

        {/* Legal a kontakt — pozadovane pro App Store / Play Console */}
        <SectionHeader title={t('settings.about')} />
        <View style={[styles.group, styles.raised]}>
          <SettingsRow icon="shield-checkmark-outline" label={t('settings.privacy')} onPress={() => setLegal('privacy')} />
          <SettingsRow icon="document-text-outline" label={t('settings.terms')} onPress={() => setLegal('terms')} />
          <SettingsRow icon="code-slash-outline" label={t('settings.licenses')} onPress={() => setLegal('licenses')} />
          <SettingsRow icon="mail-outline" label={t('settings.contact')} value="edusapiora@gmail.com" smallValue chevron={false} last
            onPress={() => Linking.openURL('mailto:edusapiora@gmail.com')} />
        </View>

        <Text style={styles.footer}>{t('settings.footer')}</Text>

        {themeToast && (
          <View style={[styles.toast, styles.raised]}>
            <Ionicons name="checkmark-circle" size={19} color={colors.primary} />
            <Text style={styles.toastText}>{themeToast}</Text>
          </View>
        )}
      </ScreenScroll>

      <Modal visible={resetOpen} transparent animationType="fade" onRequestClose={() => setResetOpen(false)}>
        <Pressable style={styles.dialogBg} onPress={() => setResetOpen(false)}>
          <Pressable style={styles.dialog} onPress={(e) => e.stopPropagation()}>
            <Text style={styles.dialogTitle}>{t('settings.wipeConfirmTitle')}</Text>
            <Text style={styles.dialogSub}>{t('settings.wipeConfirmSub')}</Text>
            <View style={{ gap: 10 }}>
              <Button title={t('settings.wipe')} icon="trash" variant="danger" onPress={() => { setResetOpen(false); resetAll(); }} />
              <Button title={t('common.cancel')} variant="secondary" onPress={() => setResetOpen(false)} />
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      <LegalSheet page={legal} onClose={() => setLegal(null)} />
      <BlockedUsersModal visible={blockedOpen} onClose={() => setBlockedOpen(false)} />

      {/* Potvrzení odhlášení */}
      <Modal visible={signOutOpen} transparent animationType="fade" onRequestClose={() => setSignOutOpen(false)}>
        <Pressable style={styles.dialogBg} onPress={() => setSignOutOpen(false)}>
          <Pressable style={styles.dialog} onPress={(e) => e.stopPropagation()}>
            <Text style={styles.dialogTitle}>{t('settings.signOutTitle')}</Text>
            <Text style={styles.dialogSub}>{t('settings.signOutSub')}</Text>
            <View style={{ gap: 10 }}>
              <Button title={t('settings.signOut')} onPress={async () => {
                setSignOutOpen(false);
                try { await supabase.auth.signOut(); } catch {}
                try { await AsyncStorage.removeItem('sapiora:lastUserId'); } catch {}
                wipeForSignOut();
                if (Platform.OS === 'web') setTimeout(() => { try { (window as any).location.reload(); } catch {} }, 150);
              }} />
              <Button title={t('common.cancel')} variant="secondary" onPress={() => setSignOutOpen(false)} />
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      <Modal visible={sheet !== null} transparent animationType="slide" onRequestClose={() => setSheet(null)}>
        <Pressable style={styles.sheetBg} onPress={() => setSheet(null)}>
          <Pressable style={styles.sheet} onPress={(e) => e.stopPropagation()}>
            <View style={styles.grab} />
            {sheet === 'name' && (
              <>
                <Text style={styles.sheetTitle}>{t('settings.editName')}</Text>
                <TextInput value={name} onChangeText={setName} autoFocus maxLength={40}
                  placeholder={t('settings.namePlaceholder')} placeholderTextColor={colors.textFaint} style={[styles.input, { marginTop: 14 }]} />
                <View style={{ flexDirection: 'row', gap: 10, marginTop: 18 }}>
                  <Button title={t('common.cancel')} variant="secondary" onPress={() => setSheet(null)} style={{ flex: 1 }} />
                  <Button title={t('common.save')} onPress={() => { updateSettings({ name: name.trim() }); setSheet(null); }} style={{ flex: 1 }} />
                </View>
              </>
            )}
            {sheet === 'lang' && (
              <>
                <Text style={styles.sheetTitle}>{t('settings.language')}</Text>
                <View style={[styles.sheetGroup, styles.raised]}>
                  {LANG_NAMES.map((l, i) => (
                    <PickRow key={l.code} label={l.name} last={i === LANG_NAMES.length - 1} selected={lang === l.code}
                      lead={<CodeTile code={l.cc} />}
                      onPress={() => { updateSettings({ lang: l.code }); setSheet(null); }} />
                  ))}
                </View>
              </>
            )}
            {sheet === 'voice' && (
              <>
                <Text style={styles.sheetTitle}>{t('settings.voice')}</Text>
                <Text style={styles.sheetSub}>{t('voice.askSub', { mb: NATURAL_MB })}</Text>
                <View style={[styles.sheetGroup, styles.raised]}>
                  <PickRow label={t('settings.voice.natural')} selected={voice.choice === 'natural'} lead={<IconTile icon="volume-high" />}
                    onPress={() => { chooseVoice('natural'); setSheet(null); }} />
                  <PickRow label={t('settings.voice.device')} selected={voice.choice !== 'natural'} lead={<IconTile icon="phone-portrait-outline" />} last
                    onPress={() => { chooseVoice('device'); setSheet(null); }} />
                </View>
              </>
            )}
            {sheet === 'mode' && (
              <>
                <Text style={styles.sheetTitle}>{t('settings.mode')}</Text>
                <View style={[styles.sheetGroup, styles.raised]}>
                  {MODES.map((m, i) => (
                    <PickRow key={m.id} label={t(`settings.mode.${m.id}`)} last={i === MODES.length - 1} selected={modeId === m.id}
                      lead={<IconTile icon={m.icon} />}
                      onPress={() => { setSheet(null); setMode(m.id); }} />
                  ))}
                </View>
              </>
            )}
            {sheet === 'color' && (
              <>
                <Text style={styles.sheetTitle}>{t('settings.appColor')}</Text>
                <Text style={styles.sheetSub}>{t('settings.appColorHelp')}</Text>
                <View style={styles.colorGrid}>
                  {THEME_PRESETS.map((p) => {
                    const active = (settings.themeColor || 'green') === p.id;
                    return (
                      <Pressable key={p.id} onPress={() => { setSheet(null); setTheme(p.id); }} style={styles.swatchWrap}
                        accessibilityRole="radio" accessibilityState={{ selected: active }}>
                        <View style={[styles.swatchRing, active && { borderColor: colors.primary }]}>
                          <View style={[styles.colorSwatch, { backgroundColor: p.swatch }, p.dark && { borderWidth: 3, borderColor: p.primary }]} />
                        </View>
                        <Text style={styles.swatchLabel} numberOfLines={1}>{t(`color.${p.id}`)}</Text>
                      </Pressable>
                    );
                  })}
                </View>
              </>
            )}
          </Pressable>
        </Pressable>
      </Modal>

      <Modal visible={deleteOpen} transparent animationType="fade" onRequestClose={() => !deleteBusy && setDeleteOpen(false)}>
        <Pressable style={styles.dialogBg} onPress={() => !deleteBusy && setDeleteOpen(false)}>
          <Pressable style={styles.dialog} onPress={(e) => e.stopPropagation()}>
            <Text style={styles.dialogTitle}>{t('settings.deleteConfirmTitle')}</Text>
            <Text style={styles.dialogSub}>{t('settings.deleteConfirmSub')}</Text>
            {deleteErr && <Text style={styles.err}>{deleteErr}</Text>}
            <View style={{ gap: 10 }}>
              <Button
                title={deleteBusy ? t('settings.deleting') : t('settings.deleteAccount')}
                icon="trash"
                variant="danger"
                disabled={deleteBusy}
                onPress={async () => {
                  setDeleteBusy(true);
                  setDeleteErr(null);
                  try {
                    // 1) zavolame edge function, ktera service_role klicem smaze uzivatele v Supabase.
                    const { data: sess } = await supabase.auth.getSession();
                    const token = sess.session?.access_token;
                    if (!token) throw new Error('no_session');
                    const { error } = await supabase.functions.invoke('delete-account', {
                      headers: { Authorization: `Bearer ${token}` },
                    });
                    if (error) throw error;
                    // 2) odhlaseni + vymazani lokalnich dat + zpet na uvitaci obrazovku
                    try { await supabase.auth.signOut(); } catch {}
                    try { await AsyncStorage.removeItem('sapiora:lastUserId'); } catch {}
                    wipeForSignOut();
                    setDeleteOpen(false);
                    if (Platform.OS === 'web') setTimeout(() => { try { (window as any).location.reload(); } catch {} }, 150);
                  } catch (e: any) {
                    setDeleteBusy(false);
                    setDeleteErr(t('settings.deleteFailed'));
                  }
                }}
              />
              <Button title={t('common.cancel')} variant="secondary" disabled={deleteBusy} onPress={() => setDeleteOpen(false)} />
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

// Malá vystouplá dlaždice s ikonou v barvě akcentu (jako na Domů).
function IconTile({ icon, danger }: { icon: string; danger?: boolean }) {
  return (
    <LinearGradient colors={colors.tile} style={styles.rowIcon}>
      <Ionicons name={icon} size={19} color={danger ? colors.danger : colors.primary} />
    </LinearGradient>
  );
}

// Dlaždice se zkratkou země místo vlajky.
function CodeTile({ code }: { code: string }) {
  return (
    <LinearGradient colors={colors.tile} style={styles.rowIcon}>
      <Text style={styles.codeText}>{code}</Text>
    </LinearGradient>
  );
}

// Jeden řádek ve skupině nastavení: ikona v dlaždici, popisek, hodnota vpravo, šipka.
function SettingsRow({ icon, label, value, smallValue, right, onPress, danger, chevron = true, last }: {
  icon: keyof typeof Ionicons.glyphMap; label: string; value?: string; smallValue?: boolean; right?: React.ReactNode;
  onPress: () => void; danger?: boolean; chevron?: boolean; last?: boolean;
}) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.surfaceMuted }]}>
      <IconTile icon={icon} danger={danger} />
      <View style={[styles.rowBody, !last && styles.rowSep]}>
        <Text style={[styles.rowLabel, danger && { color: colors.danger }]} numberOfLines={1}>{label}</Text>
        {value ? <Text style={[styles.rowValue, smallValue && { fontSize: 13 }]} numberOfLines={1}>{value}</Text> : null}
        {right}
        {chevron && <Ionicons name="chevron-forward" size={15} color={colors.textFaint} />}
      </View>
    </Pressable>
  );
}

// Řádek výběru ve spodním panelu: dlaždice, název, kolečko vpravo.
function PickRow({ label, lead, selected, onPress, last }: {
  label: string; lead?: React.ReactNode; selected: boolean; onPress: () => void; last?: boolean;
}) {
  return (
    <Pressable onPress={onPress} accessibilityRole="radio" accessibilityState={{ selected }}
      style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.surfaceMuted }]}>
      {lead}
      <View style={[styles.rowBody, !last && styles.rowSep]}>
        <Text style={styles.rowLabel} numberOfLines={1}>{label}</Text>
        <Radio on={selected} />
      </View>
    </Pressable>
  );
}

function Radio({ on }: { on: boolean }) {
  return on
    ? <View style={[styles.radio, { backgroundColor: colors.primary }]}><View style={styles.radioDot} /></View>
    : <View style={[styles.radio, { backgroundColor: colors.bgAlt }]} />;
}

// Seznam zablokovaných uživatelů (blokuje se ve Study Together) s možností odblokovat.
function BlockedUsersModal({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { t } = useT();
  const [rows, setRows] = useState<BlockRow[] | null>(null);
  const [err, setErr] = useState(false);
  const load = async () => {
    setErr(false);
    try { setRows(await listBlocked()); } catch { setRows([]); setErr(true); }
  };
  React.useEffect(() => { if (visible) { setRows(null); load(); } }, [visible]);

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.sheetBg} onPress={onClose}>
        <Pressable style={styles.sheet} onPress={(e) => e.stopPropagation()}>
          <View style={styles.grab} />
          <Text style={styles.sheetTitle}>{t('settings.blocked')}</Text>
          {rows === null ? (
            <Text style={styles.sheetSub}>…</Text>
          ) : err ? (
            <Text style={[styles.sheetSub, { color: colors.danger }]}>{t('classroom.mod.failed')}</Text>
          ) : rows.length === 0 ? (
            <Text style={styles.sheetSub}>{t('settings.blockedEmpty')}</Text>
          ) : (
            <View style={[styles.sheetGroup, styles.raised]}>
              {rows.map((r, i) => (
                <View key={r.blocked} style={[styles.blockedRow, i < rows.length - 1 && styles.rowSep]}>
                  <Text style={styles.rowLabel} numberOfLines={1}>{r.blocked_name || '—'}</Text>
                  <Button title={t('settings.unblock')} small variant="secondary"
                    onPress={async () => { try { await unblockUser(r.blocked); await load(); } catch { setErr(true); } }} />
                </View>
              ))}
            </View>
          )}
          <Button title={t('common.close')} variant="secondary" onPress={onClose} style={{ marginTop: 14 }} />
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  raised: { backgroundColor: colors.surface, borderWidth: 0.5, borderColor: colors.edge, ...shadow.card },
  group: { borderRadius: 16, overflow: 'hidden' },
  cardRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 10 },
  // Iniciála je „vmáčknutá“ do karty, písmeno v barvě akcentu.
  avatar: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.bgAlt, alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontSize: 18, fontWeight: '600', color: colors.primary },
  profileName: { fontSize: 17, fontWeight: '600', color: colors.text, letterSpacing: -0.4 },
  profileMail: { fontSize: 13, color: colors.textMuted, marginTop: 1 },
  planLine: { fontSize: 17, color: colors.text, letterSpacing: -0.4 },

  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingLeft: 14, minHeight: 46 },
  rowIcon: { width: 30, height: 30, borderRadius: 9, alignItems: 'center', justifyContent: 'center', borderWidth: 0.5, borderColor: colors.edge, ...shadow.soft },
  rowBody: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'stretch', paddingRight: 14, minHeight: 46 },
  rowSep: { borderBottomWidth: 0.5, borderBottomColor: colors.border },
  rowLabel: { flex: 1, fontSize: 17, color: colors.text, letterSpacing: -0.4 },
  rowValue: { fontSize: 17, color: colors.textMuted, maxWidth: '50%' },
  codeText: { fontSize: 11, fontWeight: '700', color: colors.textMuted, letterSpacing: 0.3 },
  dot: { width: 20, height: 20, borderRadius: 10 },
  radio: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  radioDot: { width: 9, height: 9, borderRadius: 5, backgroundColor: colors.onPrimary },

  footer: { textAlign: 'center', color: colors.textMuted, fontSize: 13, marginTop: 18, marginBottom: 10 },
  toast: { position: 'absolute' as const, bottom: 20, left: 16, right: 16, flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 14, paddingVertical: 12, paddingHorizontal: 14 },
  toastText: { flex: 1, color: colors.text, fontSize: 14 },
  err: { color: colors.danger, fontSize: 13, marginBottom: 10, textAlign: 'center' },

  // Spodní panel
  sheetBg: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'flex-end' },
  sheet: { width: '100%', maxWidth: 520, alignSelf: 'center', backgroundColor: colors.surface, borderTopLeftRadius: 26, borderTopRightRadius: 26, paddingHorizontal: 16, paddingTop: 8, paddingBottom: 34 },
  grab: { width: 36, height: 5, borderRadius: 3, backgroundColor: colors.borderStrong, alignSelf: 'center', marginBottom: 10 },
  sheetTitle: { fontSize: 20, fontWeight: '700', color: colors.text, letterSpacing: -0.4 },
  sheetSub: { fontSize: 15, color: colors.textMuted, marginTop: 3, lineHeight: 20 },
  sheetGroup: { borderRadius: 16, overflow: 'hidden', marginTop: 12 },
  input: { backgroundColor: colors.bgAlt, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 13, fontSize: 17, color: colors.text },
  blockedRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, minHeight: 52 },

  colorGrid: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 16, rowGap: 14 },
  swatchWrap: { width: '25%', alignItems: 'center', gap: 6 },
  swatchRing: { padding: 2, borderRadius: 999, borderWidth: 2, borderColor: 'transparent' },
  colorSwatch: { width: 30, height: 30, borderRadius: 15 },
  swatchLabel: { fontSize: 11, color: colors.textMuted, textAlign: 'center' },

  // Dialog uprostřed
  dialogBg: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'center', alignItems: 'center', padding: 28 },
  dialog: { width: '100%', maxWidth: 340, backgroundColor: colors.surface, borderRadius: 22, paddingHorizontal: 18, paddingTop: 20, paddingBottom: 16 },
  dialogTitle: { fontSize: 18, fontWeight: '700', color: colors.text, textAlign: 'center', letterSpacing: -0.3 },
  dialogSub: { fontSize: 15, color: colors.textMuted, textAlign: 'center', lineHeight: 21, marginTop: 6, marginBottom: 16 },
});
