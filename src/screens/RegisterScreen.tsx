import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, Pressable, TextInput, ScrollView, Platform, Alert, AppState as AppStateRN } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Icon as Ionicons } from '../components/Icon';
import { useT } from '../i18n';
import { colors } from '../theme';
import { Button, styles as ui } from '../components/ui';
import { supabase } from '../auth/supabase';
import { OfflineBanner } from '../components/OfflineBanner';
import { LegalSheet } from '../components/LegalSheet';

type Props = {
  onRegistered: () => void;   // po uspesne registraci → do appky
  onLogin: () => void;        // prepnout na prihlaseni
  onBack: () => void;
};

export function RegisterScreen({ onRegistered, onLogin, onBack }: Props) {
  const { t, lang } = useT();
  // Limity Supabase (moc e-mailů / pokusů za hodinu) → srozumitelná hláška místo anglické chyby.
  const authErr = (e: { code?: string; message: string }) => (e.code?.startsWith('over_') ? t('auth.err.rateLimit') : e.message);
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
    <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
      <OfflineBanner />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">

        <View style={styles.topRow}>
          <Pressable onPress={onBack} hitSlop={10} style={styles.backBtn} accessibilityRole="button" accessibilityLabel="Back">
            <Ionicons name="chevron-back" size={24} color={colors.primary} />
          </Pressable>
        </View>

        <Text style={styles.brand}>Sapiora<Text style={{ color: colors.primary }}>.</Text></Text>

        <Text style={styles.title}>{t('auth.register.title')}</Text>

        <Text style={styles.label}>{t('auth.email')}</Text>
        <TextInput
          value={email}
          onChangeText={setEmail}
          placeholder={t('auth.emailPlaceholder')}
          placeholderTextColor={colors.textFaint}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="email-address"
          style={ui.input}
        />
        <Text style={styles.label}>{t('auth.password')}</Text>
        <TextInput
          value={password}
          onChangeText={setPassword}
          placeholder={t('auth.passwordMin')}
          placeholderTextColor={colors.textFaint}
          secureTextEntry
          style={ui.input}
        />
        <Text style={styles.label}>{t('auth.passwordAgain')}</Text>
        <TextInput
          value={password2}
          onChangeText={setPassword2}
          placeholder={t('auth.passwordAgain')}
          placeholderTextColor={colors.textFaint}
          secureTextEntry
          style={ui.input}
        />

        <Pressable
          onPress={() => setConsent((c) => !c)}
          accessibilityRole="checkbox"
          accessibilityState={{ checked: consent }}
          style={styles.consentRow}
          hitSlop={6}
        >
          <View style={[styles.check, { backgroundColor: consent ? colors.primary : colors.bgAlt }]}>
            {consent && <Ionicons name="checkmark" size={14} color={colors.onPrimary} weight="bold" />}
          </View>
          <Text style={styles.consentText}>
            {t('auth.consent.pre')}
            <Text style={styles.consentLink} onPress={() => setLegal('terms')}>{t('auth.consent.terms')}</Text>
            {t('auth.consent.and')}
            <Text style={styles.consentLink} onPress={() => setLegal('privacy')}>{t('auth.consent.privacy')}</Text>
            {t('auth.consent.post')}
          </Text>
        </Pressable>

        {err  && Platform.OS === 'web' && <Text style={styles.err}>{err}</Text>}
        {info && Platform.OS === 'web' && <Text style={styles.info}>{info}</Text>}

        <Button title={t('auth.register.cta')} onPress={register} loading={busy === 'email'} disabled={busy !== null && busy !== 'email'} style={{ marginTop: 22 }} />

        <View style={styles.footer}>
          <Pressable onPress={onLogin} hitSlop={8}>
            <Text style={styles.footerLink}>{t('auth.haveAccount')}</Text>
          </Pressable>
        </View>

      </ScrollView>
      <LegalSheet page={legal} onClose={() => setLegal(null)} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  scroll: { flexGrow: 1, paddingHorizontal: 16, paddingBottom: 26 },
  topRow: { height: 44, justifyContent: 'center', marginLeft: -8 },
  backBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  brand: { fontSize: 30, fontWeight: '700', letterSpacing: -0.8, color: colors.text, marginTop: 20 },
  title: { fontSize: 28, fontWeight: '700', letterSpacing: -0.6, color: colors.text, marginTop: 22 },
  label: { fontSize: 13, color: colors.textMuted, marginTop: 14, marginBottom: 6, marginHorizontal: 2 },
  err: { color: colors.danger, fontSize: 13, marginTop: 12, lineHeight: 18 },
  info: { color: colors.primary, fontSize: 13, marginTop: 12, lineHeight: 18 },
  footer: { alignItems: 'center', marginTop: 18 },
  footerLink: { fontSize: 15, color: colors.primary },
  consentRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, marginTop: 18 },
  check: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  consentText: { flex: 1, fontSize: 14, lineHeight: 20, color: colors.textMuted },
  consentLink: { color: colors.primary },
});
