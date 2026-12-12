import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, TextInput, Pressable, Linking } from 'react-native';
import { Icon as Ionicons } from '../components/Icon';
import * as Clipboard from 'expo-clipboard';
import { LinearGradient } from 'expo-linear-gradient';
import { colors, shadow } from '../theme';
import { Button, ScreenScroll, SectionHeader, StackHeader, styles as ui } from '../components/ui';
import { useApp } from '../state/AppContext';
import { useNav } from '../navigation/Navigator';
import { resolveKey, isGeminiKey } from '../ai/client';
import { useT } from '../i18n';

// Groq keys look like "gsk_" followed by letters/numbers.
const KEY_RE = /gsk_[A-Za-z0-9]{20,}|AQ\.[\w-]{30,}|AIza[\w-]{30,}/;

// Friendly, no-password screen so ANY user can connect their own free Groq key.
// (The password-gated Admin panel still exists for the owner under "Pokročilé".)
export function AiKeyScreen() {
  const { state, updateSettings } = useApp();
  const { t } = useT();
  const nav = useNav();
  const { settings } = state;

  const [apiKey, setApiKey] = useState(isGeminiKey(settings.apiKey) ? '' : settings.apiKey || '');
  const [gKey, setGKey] = useState(settings.geminiKey || (isGeminiKey(settings.apiKey) ? settings.apiKey! : ''));
  const saveGemini = (v: string) => {
    if (/^\s*gsk_/.test(v)) {
      setGKey('');
      setApiKey(v.trim());
      updateSettings({ geminiKey: null, apiKey: v.trim() });
      return;
    }
    setGKey(v);
    updateSettings({ geminiKey: v.trim() || null });
  };
  const [showKey, setShowKey] = useState(false);
  const [clipKey, setClipKey] = useState<string | null>(null); // key spotted in clipboard
  const [pasteMsg, setPasteMsg] = useState<string | null>(null);
  const active = !!resolveKey(apiKey.trim() || settings.apiKey);

  // Každý klíč patří do svého pole; když ho uživatel vloží do druhého, přesuneme ho.
  const save = (v: string) => {
    if (isGeminiKey(v)) {
      const groq = isGeminiKey(settings.apiKey) ? null : settings.apiKey;
      setApiKey(groq || '');
      setGKey(v.trim());
      updateSettings({ apiKey: groq, geminiKey: v.trim() });
      setPasteMsg(t('aikey.geminiOn'));
      return;
    }
    setApiKey(v);
    updateSettings({ apiKey: v.trim() || null });
  };

  // Best-effort: when the screen opens, peek at the clipboard. If it holds a Groq
  // key (the user just copied it on Groq), offer one-tap paste. May be blocked on
  // web without a gesture — then the manual "Vložit ze schránky" button covers it.
  useEffect(() => {
    let alive = true;
    Clipboard.getStringAsync()
      .then((txt) => {
        const found = txt?.match(KEY_RE)?.[0];
        if (alive && found && found !== apiKey.trim() && found !== gKey.trim()) setClipKey(found);
      })
      .catch(() => {});
    return () => { alive = false; };
  }, []);

  const pasteFromClipboard = async () => {
    setPasteMsg(null);
    try {
      const txt = await Clipboard.getStringAsync();
      const found = txt?.match(KEY_RE)?.[0];
      if (found) { setPasteMsg(t('aikey.pasted')); save(found); setClipKey(null); }
      else setPasteMsg(t('aikey.noKeyInClipboard'));
    } catch {
      setPasteMsg(t('aikey.clipboardFailed'));
    }
  };

  const useClipKey = () => { if (clipKey) { setPasteMsg(t('aikey.pasted')); save(clipKey); setClipKey(null); } };

  const STEPS = [
    t('aikey.step1'),
    t('aikey.step2'),
    t('aikey.step3'),
  ];

  return (
    <View style={{ flex: 1 }}>
      <StackHeader title={t('aikey.title')} onBack={nav.pop} />
      <ScreenScroll contentStyle={{ paddingTop: 4 }}>
        <View style={[styles.banner, { backgroundColor: active ? colors.primarySoft : colors.amberSoft }]}>
          <Ionicons name={active ? 'checkmark-circle-outline' : 'alert-circle-outline'} size={20} color={active ? colors.primary : colors.amber} />
          <Text style={styles.bannerText}>
            {active ? t('aikey.statusOn') : t('aikey.statusOff')}
          </Text>
        </View>

        <Text style={styles.lead}>
          {t('aikey.lead')}
        </Text>

        <View style={[styles.card, styles.raised]}>
          {STEPS.map((s, i) => (
            <View key={i} style={styles.stepRow}>
              <LinearGradient colors={colors.tile} style={styles.stepNum}>
                <Text style={styles.stepNumText}>{i + 1}</Text>
              </LinearGradient>
              <Text style={styles.stepText}>{s}</Text>
            </View>
          ))}
          <Button title={t('aikey.getKey')} icon="open-outline"
            onPress={() => Linking.openURL('https://console.groq.com/keys')} />
        </View>

        <SectionHeader title={t('aikey.yourKey')} />

        {clipKey && (
          <Pressable onPress={useClipKey} style={[styles.banner, { backgroundColor: colors.primarySoft, marginTop: 0, marginBottom: 12 }]}>
            <Ionicons name="clipboard-outline" size={20} color={colors.primary} />
            <Text style={styles.bannerText}>{t('aikey.clipFound')}</Text>
            <Ionicons name="chevron-forward" size={15} color={colors.primary} />
          </Pressable>
        )}

        <View style={[styles.card, styles.raised]}>
          <View style={styles.keyRow}>
            <TextInput value={apiKey} onChangeText={save}
              placeholder="gsk_…" placeholderTextColor={colors.textFaint} secureTextEntry={!showKey}
              autoCapitalize="none" autoCorrect={false} style={[ui.input, { flex: 1, minWidth: 0 }]} />
            <Pressable onPress={() => setShowKey((s) => !s)} hitSlop={8} style={styles.eyeBtn}
              accessibilityRole="button" accessibilityLabel={showKey ? 'Hide' : 'Show'}>
              <Ionicons name={showKey ? 'eye-off-outline' : 'eye-outline'} size={20} color={colors.primary} />
            </Pressable>
          </View>
          <Button title={t('aikey.pasteFromClipboard')} icon="copy-outline" variant="secondary" onPress={pasteFromClipboard} style={{ marginTop: 10 }} />
          {pasteMsg ? <Text style={styles.pasteMsg}>{pasteMsg}</Text> : null}
          <View style={styles.helpRow}>
            <Ionicons name="lock-closed-outline" size={15} color={colors.textMuted} />
            <Text style={styles.help}>{t('aikey.privacyHelp')}</Text>
          </View>
        </View>

        {/* Dočasný test Gemini — když je klíč zadaný, má přednost před Groqem */}
        <SectionHeader title={t('aikey.geminiTitle')} />
        <View style={[styles.card, styles.raised]}>
          {!!gKey.trim() && (
            <View style={[styles.banner, { backgroundColor: colors.primarySoft, marginTop: 0, marginBottom: 10 }]}>
              <Ionicons name="checkmark-circle-outline" size={20} color={colors.primary} />
              <Text style={styles.bannerText}>{t('aikey.geminiOn')}</Text>
            </View>
          )}
          <TextInput value={gKey} onChangeText={saveGemini}
            placeholder="AQ.…" placeholderTextColor={colors.textFaint} secureTextEntry={!showKey}
            autoCapitalize="none" autoCorrect={false} style={ui.input} />
          <Button title={t('aikey.geminiGet')} icon="open-outline" variant="secondary" style={{ marginTop: 10 }}
            onPress={() => Linking.openURL('https://aistudio.google.com/apikey')} />
        </View>

        <View style={styles.tipBox}>
          <Ionicons name="bulb-outline" size={18} color={colors.textMuted} />
          <Text style={styles.tipText}>
            {t('aikey.limitTip')}
          </Text>
        </View>

      </ScreenScroll>
    </View>
  );
}

const styles = StyleSheet.create({
  raised: { backgroundColor: colors.surface, borderWidth: 0.5, borderColor: colors.edge, ...shadow.card },
  card: { borderRadius: 18, paddingVertical: 15, paddingHorizontal: 16 },
  // Jemný pruh se stavem: jantarový = ještě nezapnuto, zelený = hotovo.
  banner: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 11, paddingHorizontal: 14, borderRadius: 14 },
  bannerText: { flex: 1, fontSize: 14, lineHeight: 19, color: colors.text },
  lead: { fontSize: 15, color: colors.textMuted, lineHeight: 21, marginTop: 12, marginBottom: 12, paddingHorizontal: 2 },
  stepRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, marginBottom: 12 },
  stepNum: { width: 30, height: 30, borderRadius: 9, alignItems: 'center', justifyContent: 'center', borderWidth: 0.5, borderColor: colors.edge, ...shadow.soft },
  stepNumText: { color: colors.primary, fontWeight: '600', fontSize: 14 },
  stepText: { flex: 1, fontSize: 15, color: colors.text, lineHeight: 21, paddingTop: 4 },
  keyRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  eyeBtn: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  pasteMsg: { fontSize: 13, color: colors.textMuted, marginTop: 8 },
  helpRow: { flexDirection: 'row', gap: 6, marginTop: 10, alignItems: 'flex-start' },
  help: { flex: 1, fontSize: 13, color: colors.textMuted, lineHeight: 18 },
  tipBox: { flexDirection: 'row', gap: 10, alignItems: 'flex-start', paddingHorizontal: 14, paddingVertical: 11, marginTop: 14 },
  tipText: { flex: 1, fontSize: 13, color: colors.textMuted, lineHeight: 18 },
});
