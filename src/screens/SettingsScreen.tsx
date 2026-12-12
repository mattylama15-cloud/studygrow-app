import React, { useState } from 'react';
import { View, Text, StyleSheet, TextInput, Pressable, Modal, Platform, Linking } from 'react-native';
import { Icon as Ionicons } from '../components/Icon';
import { colors, font, radius, spacing, THEME_PRESETS } from '../theme';
import { Button, Card, ScreenScroll, StackHeader } from '../components/ui';
import { useApp, seed } from '../state/AppContext';
import { useNav } from '../navigation/Navigator';
import { useT } from '../i18n';
import { supabase } from '../auth/supabase';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { LegalSheet } from '../components/LegalSheet';
import { listBlocked, unblockUser, type BlockRow } from '../rooms/api';
import { Flag } from '../components/LangToggle';
import { CreditsRing } from '../components/CreditsRing';
import { useCredits, remainingFraction } from '../credits';
import type { Lang } from '../types';

// Názvy jazyků se nepřekládají — každý je ve svém jazyce.
const LANG_NAMES: { code: Lang; name: string }[] = [
  { code: 'en', name: 'English' },
  { code: 'cs', name: 'Čeština' },
  { code: 'de', name: 'Deutsch' },
  { code: 'es', name: 'Español' },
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
  const [sheet, setSheet] = useState<null | 'name' | 'lang' | 'mode' | 'color'>(null);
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
        <Card onPress={() => { setName(settings.name || ''); setSheet('name'); }}>
          <View style={styles.profileRow}>
            <View style={styles.avatar}><Text style={styles.avatarText}>{(displayName || '?').slice(0, 1).toUpperCase()}</Text></View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.profileName} numberOfLines={1}>{displayName || t('settings.namePlaceholder')}</Text>
              {email ? <Text style={styles.profileMail} numberOfLines={1}>{email}</Text> : null}
            </View>
            <Ionicons name="pencil-outline" size={18} color={colors.textMuted} />
          </View>
        </Card>

        {/* Plán a kredity */}
        <Card style={{ marginTop: 10 }} onPress={() => nav.push('Plan')}>
          <View style={styles.profileRow}>
            <CreditsRing size={36} stroke={3.5} fraction={remainingFraction(credits)} />
            <View style={{ flex: 1 }}>
              <Text style={styles.planLine}>{t('credits.planLabel')} <Text style={{ color: colors.primary }}>{credits ? t(`plan.${credits.plan}`) : '…'}</Text></Text>
              <Text style={styles.profileMail}>
                {!credits ? t('credits.title')
                  : credits.plan === 'free' ? t('credits.trial')
                  : t('credits.leftOf', { n: credits.remaining, m: credits.monthly })}
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.textFaint} />
          </View>
        </Card>

        {/* Přizpůsobení */}
        <Text style={styles.section}>{t('settings.customize')}</Text>
        <View style={styles.group}>
          <SettingsRow icon="language-outline" tint={colors.blue} tintBg={colors.blueSoft} label={t('settings.language')}
            value={LANG_NAMES.find((l) => l.code === lang)?.name} onPress={() => setSheet('lang')} />
          <SettingsRow icon="moon-outline" tint={colors.violet} tintBg={colors.violetSoft} label={t('settings.mode')}
            value={t(`settings.mode.${modeId}`)} onPress={() => setSheet('mode')} />
          <SettingsRow icon="color-palette-outline" tint={colors.primary} tintBg={colors.primarySoft} label={t('settings.appColor')}
            right={<View style={[styles.dot, { backgroundColor: colorPreset.swatch }]} />} onPress={() => setSheet('color')} />
          {/* Dočasné, dokud AI běží přes Groq — zmizí po přepnutí na Clauda. */}
          <SettingsRow icon="sparkles-outline" tint={colors.amber} tintBg={colors.amberSoft} label={t('settings.connectAi')}
            onPress={() => nav.push('AiKey')} />
        </View>

        {/* Účet */}
        <Text style={styles.section}>{t('settings.account')}</Text>
        <View style={styles.group}>
          <SettingsRow icon="ban-outline" label={t('settings.blocked')} onPress={() => setBlockedOpen(true)} />
          <SettingsRow icon="log-out-outline" label={t('settings.signOut')} chevron={false} onPress={() => setSignOutOpen(true)} />
          <SettingsRow icon="trash-outline" danger label={t('settings.deleteAccount')} chevron={false}
            onPress={() => { setDeleteErr(null); setDeleteOpen(true); }} />
        </View>

        {/* Legal a kontakt — pozadovane pro App Store / Play Console */}
        <Text style={styles.section}>{t('settings.about')}</Text>
        <View style={styles.group}>
          <SettingsRow icon="shield-checkmark-outline" label={t('settings.privacy')} onPress={() => setLegal('privacy')} />
          <SettingsRow icon="document-text-outline" label={t('settings.terms')} onPress={() => setLegal('terms')} />
          <SettingsRow icon="code-slash-outline" label={t('settings.licenses')} onPress={() => setLegal('licenses')} />
          <SettingsRow icon="mail-outline" label={t('settings.contact')} value="edusapiora@gmail.com" chevron={false}
            onPress={() => Linking.openURL('mailto:edusapiora@gmail.com')} />
        </View>

        <Text style={styles.footer}>{t('settings.footer')}</Text>

        {themeToast && (
          <View style={styles.toast}><Text style={styles.toastText}>{themeToast}</Text></View>
        )}
      </ScreenScroll>

      <Modal visible={resetOpen} transparent animationType="fade" onRequestClose={() => setResetOpen(false)}>
        <Pressable style={styles.modalBg} onPress={() => setResetOpen(false)}>
          <Pressable style={styles.sheet} onPress={(e) => e.stopPropagation()}>
            <Text style={styles.sheetTitle}>{t('settings.wipeConfirmTitle')}</Text>
            <Text style={styles.sheetSub}>{t('settings.wipeConfirmSub')}</Text>
            <Button title={t('settings.wipe')} icon="trash" variant="danger" onPress={() => { setResetOpen(false); resetAll(); }} />
            <View style={{ height: 8 }} />
            <Button title={t('common.cancel')} variant="ghost" onPress={() => setResetOpen(false)} />
          </Pressable>
        </Pressable>
      </Modal>

      {/* Potvrzeni smazani uctu */}
      <LegalSheet page={legal} onClose={() => setLegal(null)} />
      <BlockedUsersModal visible={blockedOpen} onClose={() => setBlockedOpen(false)} />

      {/* Potvrzení odhlášení */}
      <Modal visible={signOutOpen} transparent animationType="fade" onRequestClose={() => setSignOutOpen(false)}>
        <Pressable style={styles.modalBg} onPress={() => setSignOutOpen(false)}>
          <Pressable style={styles.sheet} onPress={(e) => e.stopPropagation()}>
            <Text style={styles.sheetTitle}>{t('settings.signOutTitle')}</Text>
            <Text style={styles.sheetSub}>{t('settings.signOutSub')}</Text>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Button title={t('common.cancel')} variant="secondary" onPress={() => setSignOutOpen(false)} style={{ flex: 1 }} />
              <Button title={t('settings.signOut')} style={{ flex: 1 }} onPress={async () => {
                setSignOutOpen(false);
                try { await supabase.auth.signOut(); } catch {}
                try { await AsyncStorage.removeItem('sapiora:lastUserId'); } catch {}
                wipeForSignOut();
                if (Platform.OS === 'web') setTimeout(() => { try { (window as any).location.reload(); } catch {} }, 150);
              }} />
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      <Modal visible={sheet !== null} transparent animationType="fade" onRequestClose={() => setSheet(null)}>
        <Pressable style={styles.modalBg} onPress={() => setSheet(null)}>
          <Pressable style={styles.sheet} onPress={(e) => e.stopPropagation()}>
            {sheet === 'name' && (
              <>
                <Text style={styles.sheetTitle}>{t('settings.editName')}</Text>
                <TextInput value={name} onChangeText={setName} autoFocus maxLength={40}
                  placeholder={t('settings.namePlaceholder')} placeholderTextColor={colors.textFaint} style={[styles.input, { marginTop: 8 }]} />
                <View style={{ flexDirection: 'row', gap: 10, marginTop: spacing.lg }}>
                  <Button title={t('common.cancel')} variant="secondary" onPress={() => setSheet(null)} style={{ flex: 1 }} />
                  <Button title={t('common.save')} onPress={() => { updateSettings({ name: name.trim() }); setSheet(null); }} style={{ flex: 1 }} />
                </View>
              </>
            )}
            {sheet === 'lang' && (
              <>
                <Text style={styles.sheetTitle}>{t('settings.language')}</Text>
                <View style={{ marginTop: 8 }}>
                  {LANG_NAMES.map((l) => (
                    <Pressable key={l.code} style={styles.pickRow} onPress={() => { updateSettings({ lang: l.code }); setSheet(null); }}>
                      <Flag lang={l.code} size={26} />
                      <Text style={styles.pickText}>{l.name}</Text>
                      {lang === l.code && <Ionicons name="checkmark" size={20} color={colors.primary} />}
                    </Pressable>
                  ))}
                </View>
              </>
            )}
            {sheet === 'mode' && (
              <>
                <Text style={styles.sheetTitle}>{t('settings.mode')}</Text>
                <View style={{ marginTop: 8 }}>
                  {MODES.map((m) => (
                    <Pressable key={m.id} style={styles.pickRow} onPress={() => { setSheet(null); setMode(m.id); }}>
                      <Ionicons name={m.icon} size={20} color={colors.textMuted} />
                      <Text style={styles.pickText}>{t(`settings.mode.${m.id}`)}</Text>
                      {modeId === m.id && <Ionicons name="checkmark" size={20} color={colors.primary} />}
                    </Pressable>
                  ))}
                </View>
              </>
            )}
            {sheet === 'color' && (
              <>
                <Text style={styles.sheetTitle}>{t('settings.appColor')}</Text>
                <View style={[styles.colorGrid, { marginTop: spacing.md }]}>
                  {THEME_PRESETS.map((p) => {
                    const active = (settings.themeColor || 'green') === p.id;
                    return (
                      <Pressable key={p.id} onPress={() => { setSheet(null); setTheme(p.id); }} style={styles.swatchWrap}>
                        <View style={[styles.colorSwatch, { backgroundColor: p.swatch }, p.dark && { borderWidth: 3, borderColor: p.primary }, active && styles.colorSwatchActive]}>
                          {active ? <Ionicons name="checkmark" size={20} color={p.dark ? p.primary : '#fff'} /> : null}
                        </View>
                        <Text style={styles.swatchLabel} numberOfLines={1}>{t(`color.${p.id}`)}</Text>
                      </Pressable>
                    );
                  })}
                </View>
                <Text style={styles.help}>{t('settings.appColorHelp')}</Text>
              </>
            )}
          </Pressable>
        </Pressable>
      </Modal>

      <Modal visible={deleteOpen} transparent animationType="fade" onRequestClose={() => !deleteBusy && setDeleteOpen(false)}>
        <Pressable style={styles.modalBg} onPress={() => !deleteBusy && setDeleteOpen(false)}>
          <Pressable style={styles.sheet} onPress={(e) => e.stopPropagation()}>
            <Text style={styles.sheetTitle}>{t('settings.deleteConfirmTitle')}</Text>
            <Text style={styles.sheetSub}>{t('settings.deleteConfirmSub')}</Text>
            {deleteErr && <Text style={{ color: colors.danger, fontSize: font.small, marginBottom: 8 }}>{deleteErr}</Text>}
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
            <View style={{ height: 8 }} />
            <Button title={t('common.cancel')} variant="ghost" disabled={deleteBusy} onPress={() => setDeleteOpen(false)} />
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

// Jeden řádek ve skupině nastavení: barevná ikona, popisek, hodnota vpravo, šipka.
function SettingsRow({ icon, label, value, right, onPress, danger, chevron = true, tint, tintBg }: {
  icon: keyof typeof Ionicons.glyphMap; label: string; value?: string; right?: React.ReactNode;
  onPress: () => void; danger?: boolean; chevron?: boolean; tint?: string; tintBg?: string;
}) {
  const fg = danger ? colors.danger : (tint ?? colors.textMuted);
  const bg = danger ? colors.dangerSoft : (tintBg ?? colors.surfaceMuted);
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.surfaceMuted }]}>
      <View style={[styles.rowIcon, { backgroundColor: bg }]}><Ionicons name={icon} size={16} color={fg} /></View>
      <Text style={[styles.rowLabel, danger && { color: colors.danger }]} numberOfLines={1}>{label}</Text>
      {value ? <Text style={styles.rowValue} numberOfLines={1}>{value}</Text> : null}
      {right}
      {chevron && <Ionicons name="chevron-forward" size={16} color={colors.textFaint} />}
    </Pressable>
  );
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
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.modalBg} onPress={onClose}>
        <Pressable style={styles.sheet} onPress={(e) => e.stopPropagation()}>
          <Text style={styles.sheetTitle}>{t('settings.blocked')}</Text>
          {rows === null ? (
            <Text style={styles.sheetSub}>…</Text>
          ) : err ? (
            <Text style={[styles.sheetSub, { color: colors.danger }]}>{t('classroom.mod.failed')}</Text>
          ) : rows.length === 0 ? (
            <Text style={styles.sheetSub}>{t('settings.blockedEmpty')}</Text>
          ) : (
            <View style={{ marginBottom: spacing.md }}>
              {rows.map((r) => (
                <View key={r.blocked} style={styles.blockedRow}>
                  <Text style={styles.blockedName} numberOfLines={1}>{r.blocked_name || '—'}</Text>
                  <Button title={t('settings.unblock')} small variant="secondary"
                    onPress={async () => { try { await unblockUser(r.blocked); await load(); } catch { setErr(true); } }} />
                </View>
              ))}
            </View>
          )}
          <Button title={t('common.close')} variant="ghost" onPress={onClose} />
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  profileRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatar: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontSize: 18, fontWeight: '600', color: colors.primary },
  profileName: { fontSize: font.body, fontWeight: '600', color: colors.text },
  profileMail: { fontSize: font.small, color: colors.textMuted, marginTop: 2 },
  planLine: { fontSize: font.body, fontWeight: '600', color: colors.text },
  group: { backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 0.5, borderColor: colors.border, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 12, borderTopWidth: 0.5, borderTopColor: colors.border, marginTop: -0.5 },
  rowIcon: { width: 28, height: 28, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  rowLabel: { flex: 1, fontSize: font.body, color: colors.text },
  rowValue: { fontSize: font.small, color: colors.textMuted, maxWidth: '45%' },
  dot: { width: 14, height: 14, borderRadius: 7 },
  pickRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderBottomWidth: 0.5, borderBottomColor: colors.border },
  pickText: { flex: 1, fontSize: font.body, color: colors.text },
  blockedRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: colors.border },
  blockedName: { flex: 1, fontSize: font.body, color: colors.text },
  section: { fontSize: 11, fontWeight: '600', color: colors.textMuted, textTransform: 'uppercase', letterSpacing: 1, marginTop: spacing.xl, marginBottom: spacing.sm, marginLeft: 4 },
  label: { fontSize: font.small, fontWeight: '700', color: colors.text, marginBottom: 6 },
  help: { fontSize: font.tiny, color: colors.textMuted, marginBottom: spacing.sm, lineHeight: 17 },
  input: { backgroundColor: colors.surfaceMuted, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, paddingHorizontal: 14, paddingVertical: 11, fontSize: font.body, color: colors.text },
  keyRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  eyeBtn: { padding: 8 },
  linkOut: { color: colors.accent, fontSize: font.small, fontWeight: '700', marginTop: spacing.md },
  segment: { flexDirection: 'row', backgroundColor: colors.surfaceMuted, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, padding: 3, gap: 3 },
  segItem: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 9, borderRadius: radius.sm },
  segItemActive: { backgroundColor: colors.primary },
  segText: { fontSize: font.small, fontWeight: '700', color: colors.textMuted },

  colorGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
  swatchWrap: { width: '31%', alignItems: 'center', marginBottom: spacing.md },
  swatchLabel: { fontSize: 11, color: colors.textMuted, fontWeight: '600', marginTop: 5, textAlign: 'center' },
  colorSwatch: { width: 48, height: 48, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  colorSwatchActive: { borderWidth: 3, borderColor: colors.text },
  modelRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 8 },
  adminIcon: { width: 34, height: 34, borderRadius: 10, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center' },
  modelLabel: { fontSize: font.body, fontWeight: '700', color: colors.text },
  modelId: { fontSize: font.tiny, color: colors.textFaint, marginTop: 2 },
  footer: { textAlign: 'center', color: colors.textFaint, fontSize: font.tiny, marginTop: spacing.xxl },
  linkRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12, borderBottomWidth: 0.5, borderBottomColor: colors.border },
  linkText: { fontSize: font.body, color: colors.text, fontWeight: '500' },
  linkHint: { marginLeft: 'auto', fontSize: font.tiny, color: colors.textFaint },
  toast: { position: 'absolute' as const, bottom: 20, left: 16, right: 16, backgroundColor: colors.primarySoft, borderWidth: 1, borderColor: colors.primary, borderRadius: radius.md, padding: spacing.md },
  toastText: { color: colors.primaryDark, fontSize: font.small, fontWeight: '700', textAlign: 'center' },
  modalBg: { flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'center', alignItems: 'center', padding: spacing.lg },
  sheet: { width: '100%', maxWidth: 420, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.accentLine, borderRadius: radius.xl, padding: spacing.lg },
  sheetTitle: { fontSize: font.h3, fontWeight: '700', color: colors.text, marginBottom: 4 },
  sheetSub: { fontSize: font.small, color: colors.textMuted, marginBottom: spacing.md, lineHeight: 19 },
  dataMsgBox: { marginTop: spacing.md, padding: spacing.md, borderRadius: radius.md, borderWidth: 1 },
  dataMsgOk: { backgroundColor: colors.primarySoft, borderColor: colors.primary },
  dataMsgErr: { backgroundColor: '#3a1212', borderColor: colors.danger },
  dataMsgInfo: { backgroundColor: colors.amberSoft, borderColor: colors.amber },
  dataMsgText: { color: colors.text, fontSize: font.small, fontWeight: '600', lineHeight: 19 },
});
