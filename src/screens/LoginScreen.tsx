import React, { useState } from 'react';
import { View, Text, StyleSheet, Pressable, TextInput, ScrollView, ActivityIndicator, Platform, useColorScheme, Alert } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useT } from '../i18n';
import { supabase } from '../auth/supabase';
import { OfflineBanner } from '../components/OfflineBanner';

const BRAND = '#15803D';
const BRAND_DARK = '#4ADE80';

type Props = {
  onSignedIn: () => void;   // uspesne prihlaseni → do appky
  onRegister: () => void;   // prepnout na registraci
  onBack: () => void;       // zpet na uvitaci obrazovku
};

export function LoginScreen({ onSignedIn, onRegister, onBack }: Props) {
  const { t } = useT();
  // Limity Supabase (moc e-mailů / pokusů za hodinu) → srozumitelná hláška místo anglické chyby.
  const authErr = (e: { code?: string; message: string }) => (e.code?.startsWith('over_') ? t('auth.err.rateLimit') : e.message);
  const scheme = useColorScheme();
  const dark = scheme === 'dark';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState<null | 'email' | 'google' | 'apple'>(null);
  const [err, setErr] = useState<string | null>(null);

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
    setErr(msg);
    if (Platform.OS !== 'web') Alert.alert(t('auth.error.title'), msg);
  };

  const signInEmail = async () => {
    setErr(null);
    if (!email.trim() || !password) { showError(t('auth.err.fields')); return; }
    setBusy('email');
    const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    if (error) {
      setBusy(null);
      showError(error.code === 'email_not_confirmed' ? t('auth.err.notConfirmed') : authErr(error));
      return;
    }
    setBusy(null);
    onSignedIn();
  };

  const signInGoogle = async () => {
    setErr(null);
    setBusy('google');
    const redirectTo = Platform.OS === 'web' ? window.location.origin + window.location.pathname : undefined;
    const { error } = await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo } });
    setBusy(null);
    if (error) showError(authErr(error));
    // Uspech: prohlizec presmeruje, po navratu prihlaseni sedi.
  };

  const signInApple = async () => {
    setErr(null);
    setBusy('apple');
    const redirectTo = Platform.OS === 'web' ? window.location.origin + window.location.pathname : undefined;
    const { error } = await supabase.auth.signInWithOAuth({ provider: 'apple', options: { redirectTo } });
    setBusy(null);
    if (error) showError(authErr(error));
  };

  return (
    <View style={[styles.root, { backgroundColor: bg }]}>
      <OfflineBanner />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">

        {/* horni sipka zpet */}
        <View style={styles.topRow}>
          <Pressable onPress={onBack} hitSlop={12}>
            <Ionicons name="chevron-back" size={26} color={textPrimary} />
          </Pressable>
        </View>

        {/* branding */}
        <View style={styles.brandRow}>
          <Text style={[styles.brand, { color: accent, fontFamily: brandFont }]}>Sapiora</Text>
        </View>

        <Text style={[styles.title, { color: textPrimary }]}>{t('auth.login.title')}</Text>
        <Text style={[styles.sub, { color: textMuted }]}>{t('auth.login.sub')}</Text>

        {/* form */}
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
        </View>

        {err && Platform.OS === 'web' && <Text style={styles.err}>{err}</Text>}

        <Pressable
          onPress={signInEmail}
          disabled={busy !== null}
          style={({ pressed }) => [styles.cta, { backgroundColor: BRAND, opacity: pressed || busy !== null ? 0.85 : 1 }]}
        >
          {busy === 'email' ? <ActivityIndicator color="#fff" /> : <Text style={styles.ctaText}>{t('auth.login.cta')}</Text>}
        </Pressable>

        {/* register */}
        <View style={styles.footer}>
          <Pressable onPress={onRegister}>
            <Text style={[styles.footerLink, { color: accent }]}>{t('auth.needAccount')}</Text>
          </Pressable>
        </View>

      </ScrollView>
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
  cta: { marginTop: 14, paddingVertical: 16, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  ctaText: { color: '#fff', fontSize: 15, fontWeight: '600', letterSpacing: 0.2 },
  divider: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 20, marginBottom: 12 },
  dividerLine: { flex: 1, height: 0.5 },
  dividerText: { fontSize: 12, letterSpacing: 0.5, textTransform: 'uppercase' },
  oauth: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, borderWidth: 0.5, borderRadius: 12, paddingVertical: 14, marginTop: 8 },
  oauthText: { fontSize: 14, fontWeight: '500' },
  footer: { alignItems: 'center', marginTop: 22 },
  footerLink: { fontSize: 14, fontWeight: '500' },
});
