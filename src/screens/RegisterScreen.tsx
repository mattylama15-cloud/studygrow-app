import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, Pressable, TextInput, ScrollView, ActivityIndicator, Platform, useColorScheme, Alert, AppState as AppStateRN } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useT } from '../i18n';
import { supabase } from '../auth/supabase';
import { OfflineBanner } from '../components/OfflineBanner';
import { LegalSheet } from '../components/LegalSheet';

const BRAND = '#15803D';
const BRAND_DARK = '#4ADE80';

type Props = {
  onRegistered: () => void;   // po uspesne registraci → do appky
  onLogin: () => void;        // prepnout na prihlaseni
  onBack: () => void;
};

export function RegisterScreen({ onRegistered, onLogin, onBack }: Props) {
  const { t, lang } = useT();
  // Limity Supabase (moc e-mailů / pokusů za hodinu) → srozumitelná hláška místo anglické chyby.
  const authErr = (e: { code?: string; message: string }) => (e.code?.startsWith('over_') ? t('auth.err.rateLimit') : e.message);
  const scheme = useColorScheme();
  const dark = scheme === 'dark';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [password2, setPassword2] = useState('');
  // Potvrzení věku 16+ a souhlas s Podmínkami a Zásadami — bez něj účet nevznikne.
  const [consent, setConsent] = useState(false);
  const [legal, setLegal] = useState<'terms' | 'privacy' | null>(null);
  // Po registraci čekáme, až uživatel klikne na odkaz v e-mailu (klidně na jiném
  // zařízení). Pak se sami přihlásíme stejnými údaji — Gate ho pustí do appky.
  const [waiting, setWaiting] = useState(false);

  useEffect(() => {
    if (!waiting) return;
    let stopped = false;
    const tryLogin = async () => {
      if (stopped) return;
      const { data } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
      if (data?.session) stopped = true; // přihlášeno → Gate přepne na další krok
    };
    // Každých 12 s (šetrně k limitům Supabase) a hned po návratu do okna.
    const iv = setInterval(tryLogin, 12_000);
    const onFocus = () => { tryLogin(); };
    const sub = AppStateRN.addEventListener('change', (s) => { if (s === 'active') tryLogin(); });
    if (Platform.OS === 'web' && typeof window !== 'undefined') window.addEventListener('focus', onFocus);
    // Po 30 minutách to vzdáme — uživatel se pak přihlásí ručně.
    const stop = setTimeout(() => { stopped = true; clearInterval(iv); }, 30 * 60_000);
    return () => {
      stopped = true;
      clearInterval(iv);
      clearTimeout(stop);
      sub.remove();
      if (Platform.OS === 'web' && typeof window !== 'undefined') window.removeEventListener('focus', onFocus);
    };
  }, [waiting]);
  const [busy, setBusy] = useState<null | 'email' | 'google' | 'apple'>(null);
  const [err, setErr] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const bg          = dark ? '#0C0F14' : '#FBFBF9';
  const card        = dark ? '#151A21' : '#FFFFFF';
  const border      = dark ? 'rgba(255,255,255,0.10)' : 'rgba(0,0,0,0.10)';
  const textPrimary = dark ? '#FFFFFF' : '#14171C';
  const textMuted   = dark ? 'rgba(255,255,255,0.55)' : '#5B6068';
  const textFaint   = dark ? 'rgba(255,255,255,0.45)' : '#7A7F86';
  const accent      = dark ? BRAND_DARK : BRAND;
  const inputBg     = dark ? '#0F141B' : '#FFFFFF';
  const brandFont   = Platform.select({ web: 'Georgia, "Times New Roman", serif', ios: 'Georgia', android: 'serif', default: 'serif' });

  const showError = (msg: string) => {
    setErr(msg); setInfo(null);
    if (Platform.OS !== 'web') Alert.alert(t('auth.error.title'), msg);
  };
  const showInfo = (msg: string) => {
    setInfo(msg); setErr(null);
    if (Platform.OS !== 'web') Alert.alert(t('auth.info.title'), msg);
  };

  const register = async () => {
    setErr(null); setInfo(null);
    if (!email.trim() || !password || !password2) { showError(t('auth.err.fields')); return; }
    if (password.length < 6) { showError(t('auth.err.short')); return; }
    if (password !== password2) { showError(t('auth.err.mismatch')); return; }
    if (!consent) { showError(t('auth.err.consent')); return; }

    setBusy('email');
    // Souhlas si uložíme k účtu (kdy a v jakém jazyce), ať ho jde kdykoli doložit.
    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: {
        data: { age_16_confirmed: true, terms_accepted_at: new Date().toISOString(), terms_lang: lang },
        // Odkaz v e-mailu potvrdí účet a otevře stránku „E-mail je potvrzený,
        // okno můžeš zavřít" (legal/email-confirmed.html). Appka mezitím čeká níž.
        emailRedirectTo: 'https://mattylama15-cloud.github.io/studygrow/email-confirmed.html',
      },
    });
    if (error) { setBusy(null); showError(authErr(error)); return; }

    // Se zapnutým ověřováním e-mailu nevznikne session hned — uživatel musí
    // nejdřív kliknout na odkaz v e-mailu a pak se přihlásit.
    if (!data.session) {
      setBusy(null);
      showInfo(t('auth.info.checkEmail'));
      setWaiting(true);
      return;
    }
    setBusy(null);
    onRegistered();
  };

  const oauth = async (provider: 'google' | 'apple') => {
    setErr(null);
    setBusy(provider);
    const redirectTo = Platform.OS === 'web' ? window.location.origin + window.location.pathname : undefined;
    const { error } = await supabase.auth.signInWithOAuth({ provider, options: { redirectTo } });
    setBusy(null);
    if (error) showError(authErr(error));
  };

  return (
    <View style={[styles.root, { backgroundColor: bg }]}>
      <OfflineBanner />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">

        <View style={styles.topRow}>
          <Pressable onPress={onBack} hitSlop={12}>
            <Ionicons name="chevron-back" size={26} color={textPrimary} />
          </Pressable>
        </View>

        <View style={styles.brandRow}>
          <Text style={[styles.brand, { color: accent, fontFamily: brandFont }]}>Sapiora</Text>
        </View>

        <Text style={[styles.title, { color: textPrimary }]}>{t('auth.register.title')}</Text>
        <Text style={[styles.sub, { color: textMuted }]}>{t('auth.register.sub')}</Text>

        <View style={{ marginTop: 22, gap: 10 }}>
          <TextInput
            value={email}
            onChangeText={setEmail}
            placeholder={t('auth.email')}
            placeholderTextColor={textFaint}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="email-address"
            style={[styles.input, { backgroundColor: inputBg, borderColor: border, color: textPrimary }]}
          />
          <TextInput
            value={password}
            onChangeText={setPassword}
            placeholder={t('auth.password')}
            placeholderTextColor={textFaint}
            secureTextEntry
            style={[styles.input, { backgroundColor: inputBg, borderColor: border, color: textPrimary }]}
          />
          <TextInput
            value={password2}
            onChangeText={setPassword2}
            placeholder={t('auth.passwordAgain')}
            placeholderTextColor={textFaint}
            secureTextEntry
            style={[styles.input, { backgroundColor: inputBg, borderColor: border, color: textPrimary }]}
          />
        </View>

        <Pressable
          onPress={() => setConsent((c) => !c)}
          accessibilityRole="checkbox"
          accessibilityState={{ checked: consent }}
          style={styles.consentRow}
          hitSlop={6}
        >
          <View style={[styles.box, { borderColor: consent ? BRAND : border, backgroundColor: consent ? BRAND : inputBg }]}>
            {consent && <Ionicons name="checkmark" size={14} color="#fff" />}
          </View>
          <Text style={[styles.consentText, { color: textMuted }]}>
            {t('auth.consent.pre')}
            <Text style={[styles.consentLink, { color: accent }]} onPress={() => setLegal('terms')}>{t('auth.consent.terms')}</Text>
            {t('auth.consent.and')}
            <Text style={[styles.consentLink, { color: accent }]} onPress={() => setLegal('privacy')}>{t('auth.consent.privacy')}</Text>
            {t('auth.consent.post')}
          </Text>
        </Pressable>

        {err  && Platform.OS === 'web' && <Text style={styles.err}>{err}</Text>}
        {info && Platform.OS === 'web' && <Text style={[styles.info, { color: accent }]}>{info}</Text>}

        <Pressable
          onPress={register}
          disabled={busy !== null}
          style={({ pressed }) => [styles.cta, { backgroundColor: BRAND, opacity: pressed || busy !== null ? 0.85 : 1 }]}
        >
          {busy === 'email' ? <ActivityIndicator color="#fff" /> : <Text style={styles.ctaText}>{t('auth.register.cta')}</Text>}
        </Pressable>

        <View style={styles.footer}>
          <Pressable onPress={onLogin}>
            <Text style={[styles.footerLink, { color: accent }]}>{t('auth.haveAccount')}</Text>
          </Pressable>
        </View>

      </ScrollView>
      <LegalSheet page={legal} onClose={() => setLegal(null)} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { flexGrow: 1, paddingHorizontal: 22, paddingTop: 20, paddingBottom: 26 },
  topRow: { paddingVertical: 6 },
  brandRow: { alignItems: 'center', marginTop: 6, marginBottom: 16 },
  brand: { fontSize: 28, fontWeight: '600', letterSpacing: -0.6 },
  title: { fontSize: 26, fontWeight: '600', letterSpacing: -0.5, marginTop: 6 },
  sub: { fontSize: 14, lineHeight: 20, marginTop: 6 },
  input: { borderWidth: 0.5, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 14, fontSize: 15 },
  err: { color: '#DC2626', fontSize: 13, marginTop: 10 },
  info: { fontSize: 13, marginTop: 10 },
  cta: { marginTop: 14, paddingVertical: 16, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  ctaText: { color: '#fff', fontSize: 15, fontWeight: '600', letterSpacing: 0.2 },
  divider: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 20, marginBottom: 12 },
  dividerLine: { flex: 1, height: 0.5 },
  dividerText: { fontSize: 12, letterSpacing: 0.5, textTransform: 'uppercase' },
  oauth: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, borderWidth: 0.5, borderRadius: 12, paddingVertical: 14, marginTop: 8 },
  oauthText: { fontSize: 14, fontWeight: '500' },
  footer: { alignItems: 'center', marginTop: 22 },
  footerLink: { fontSize: 14, fontWeight: '500' },
  consentRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, marginTop: 16 },
  box: { width: 20, height: 20, borderRadius: 5, borderWidth: 1, alignItems: 'center', justifyContent: 'center', marginTop: 1 },
  consentText: { flex: 1, fontSize: 13, lineHeight: 19 },
  consentLink: { fontWeight: '600' },
});
