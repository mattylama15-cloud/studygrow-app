import React, { useState } from 'react';
import { View, Text, StyleSheet, Pressable, TextInput, ScrollView, Platform, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Icon as Ionicons } from '../components/Icon';
import { useT } from '../i18n';
import { colors } from '../theme';
import { Button, styles as ui } from '../components/ui';
import { supabase } from '../auth/supabase';
import { OfflineBanner } from '../components/OfflineBanner';

type Props = {
  onSignedIn: () => void;   // uspesne prihlaseni → do appky
  onRegister: () => void;   // prepnout na registraci
  onBack: () => void;       // zpet na uvitaci obrazovku
};

export function LoginScreen({ onSignedIn, onRegister, onBack }: Props) {
  const { t } = useT();
  // Limity Supabase (moc e-mailů / pokusů za hodinu) → srozumitelná hláška místo anglické chyby.
  const authErr = (e: { code?: string; message: string }) => (e.code?.startsWith('over_') ? t('auth.err.rateLimit') : e.message);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState<null | 'email' | 'google' | 'apple'>(null);
  const [err, setErr] = useState<string | null>(null);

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
    <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
      <OfflineBanner />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">

        {/* horni sipka zpet */}
        <View style={styles.topRow}>
          <Pressable onPress={onBack} hitSlop={10} style={styles.backBtn} accessibilityRole="button" accessibilityLabel="Back">
            <Ionicons name="chevron-back" size={24} color={colors.primary} />
          </Pressable>
        </View>

        {/* znacka */}
        <Text style={styles.brand}>Sapiora<Text style={{ color: colors.primary }}>.</Text></Text>

        <Text style={styles.title}>{t('auth.login.title')}</Text>

        {/* form */}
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
          placeholder={t('auth.password')}
          placeholderTextColor={colors.textFaint}
          secureTextEntry
          style={ui.input}
        />

        {err && Platform.OS === 'web' && <Text style={styles.err}>{err}</Text>}

        <Button title={t('auth.login.cta')} onPress={signInEmail} loading={busy === 'email'} disabled={busy !== null && busy !== 'email'} style={{ marginTop: 22 }} />

        {/* register */}
        <View style={styles.footer}>
          <Pressable onPress={onRegister} hitSlop={8}>
            <Text style={styles.footerLink}>{t('auth.needAccount')}</Text>
          </Pressable>
        </View>

      </ScrollView>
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
