import React, { useEffect, useState, useCallback } from 'react';
import { View, Text, StyleSheet, Pressable, ScrollView, TextInput, Platform, KeyboardAvoidingView, ActivityIndicator, RefreshControl } from 'react-native';
import { Modal } from '../components/Modal';
import { Icon as Ionicons } from '../components/Icon';
import { LinearGradient } from 'expo-linear-gradient';
import { colors, shadow, spacing } from '../theme';
import { Button, StackHeader, EmptyState, Field } from '../components/ui';
import { OfflineBanner } from '../components/OfflineBanner';
import { useApp } from '../state/AppContext';
import { useNav } from '../navigation/Navigator';
import { useT } from '../i18n';
import { createRoom, joinRoomByCode, listMyRooms, type RoomRow } from '../rooms/api';
import { supabase } from '../auth/supabase';

const ROOM_EMOJIS = ['📚', '🧠', '🔬', '📐', '🌍', '🎨', '💻', '⚗️', '📖', '🎯'];

export function StudyTogetherScreen() {
  const { state } = useApp();
  const { t } = useT();
  const nav = useNav();
  const [createOpen, setCreateOpen] = useState(false);
  const [joinOpen, setJoinOpen] = useState(false);
  const [rooms, setRooms] = useState<RoomRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [hasSession, setHasSession] = useState<boolean | null>(null);
  const [myEmail, setMyEmail] = useState<string | null>(null);
  const meName = state.settings.name?.trim() || (myEmail ? myEmail.split('@')[0] : 'Student');

  const reload = useCallback(async () => {
    try { setRooms(await listMyRooms()); } catch {}
    setLoading(false);
  }, []);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setHasSession(!!data.session);
      setMyEmail(data.session?.user.email ?? null);
      if (data.session) reload();
      else setLoading(false);
    });
  }, [reload]);

  if (hasSession === false) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg }}>
        <StackHeader title={t('together.title')} onBack={() => nav.pop()} />
        <View style={{ padding: spacing.lg, alignItems: 'center', paddingTop: 60 }}>
          <EmptyState icon="log-in-outline" title={t('together.needAccountTitle')} subtitle={t('together.needAccountSub')} />
        </View>
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <StackHeader title="" onBack={() => nav.pop()} />
      <OfflineBanner />
      <ScrollView
        contentContainerStyle={{ paddingBottom: 28 }}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={reload} tintColor={colors.primary} />}
      >
        <Text style={styles.lt}>{t('together.title')}</Text>

        <View style={styles.tiles}>
          <Pressable onPress={() => setCreateOpen(true)} accessibilityRole="button"
            style={({ pressed }) => [styles.tile, styles.raised, pressed && { opacity: 0.85 }]}>
            <Ionicons name="add" size={24} color={colors.primary} />
            <Text style={styles.tileText}>{t('together.createRoom')}</Text>
          </Pressable>
          <Pressable onPress={() => setJoinOpen(true)} accessibilityRole="button"
            style={({ pressed }) => [styles.tile, styles.raised, pressed && { opacity: 0.85 }]}>
            <Ionicons name="key-outline" size={24} color={colors.primary} />
            <Text style={styles.tileText}>{t('together.joinByCode')}</Text>
          </Pressable>
        </View>

        <Text style={styles.sh}>{t('together.myRooms')}</Text>
        {loading ? (
          <ActivityIndicator color={colors.primary} style={{ marginTop: 30 }} />
        ) : rooms.length === 0 ? (
          <EmptyState icon="people-outline" title={t('together.emptyTitle')} subtitle={t('together.emptySub')} />
        ) : (
          <View style={[styles.group, styles.raised]}>
            {rooms.map((r, i) => (
              <Pressable key={r.id} onPress={() => nav.push('Classroom', { roomId: r.id })} accessibilityRole="button"
                style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.surfaceMuted }]}>
                {/* Emoji místnosti jsou uložená data, zobrazí se v dlaždici */}
                <LinearGradient colors={colors.tile} style={styles.rowIcon}>
                  <Text style={styles.rowEmoji}>{r.emoji}</Text>
                </LinearGradient>
                <View style={[styles.rowBody, i < rooms.length - 1 && styles.rowSep]}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.rowTitle} numberOfLines={1}>{r.name}</Text>
                    <Text style={styles.rowSub} numberOfLines={1}>{t('together.roomCode', { code: r.code })}</Text>
                  </View>
                  <Ionicons name="chevron-forward" size={15} color={colors.textFaint} />
                </View>
              </Pressable>
            ))}
          </View>
        )}
      </ScrollView>

      <CreateRoomModal
        visible={createOpen}
        onClose={() => setCreateOpen(false)}
        onCreate={async (name, emoji) => {
          try {
            const room = await createRoom(name, emoji, meName, '👤');
            setCreateOpen(false);
            await reload();
            nav.push('Classroom', { roomId: room.id });
          } catch (e) { /* zobrazime v modalu, resi tam */ }
        }}
      />
      <JoinRoomModal
        visible={joinOpen}
        onClose={() => setJoinOpen(false)}
        onJoin={async (code) => {
          try {
            const room = await joinRoomByCode(code, meName, '👤');
            setJoinOpen(false);
            await reload();
            nav.push('Classroom', { roomId: room.id });
            return { ok: true };
          } catch (e: any) {
            const msg = String(e?.message || '');
            if (msg.includes('banned')) return { ok: false, reason: t('together.banned') };
            if (msg.includes('room_not_found')) return { ok: false, reason: t('together.joinFailed') };
            return { ok: false, reason: t('together.joinFailed') };
          }
        }}
      />
    </View>
  );
}

function CreateRoomModal({ visible, onClose, onCreate }: {
  visible: boolean; onClose: () => void; onCreate: (name: string, emoji: string) => Promise<void>;
}) {
  const { t } = useT();
  const [name, setName] = useState('');
  const [emoji, setEmoji] = useState(ROOM_EMOJIS[0]);
  const [busy, setBusy] = useState(false);
  React.useEffect(() => { if (visible) { setName(''); setEmoji(ROOM_EMOJIS[0]); setBusy(false); } }, [visible]);

  const submit = async () => {
    if (!name.trim() || busy) return;
    setBusy(true);
    await onCreate(name.trim(), emoji);
    setBusy(false);
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView style={styles.sheetBackdrop} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={styles.bottomSheet}>
          <View style={styles.handle} />
          <Text style={styles.sheetTitle}>{t('together.newRoomTitle')}</Text>
          <Text style={styles.label}>{t('together.nameLabel')}</Text>
          <Field
            value={name}
            onChangeText={(v) => setName(v.slice(0, 40))}
            placeholder={t('together.roomNamePlaceholder')}
            autoFocus
          />
          <Text style={styles.label}>{t('together.iconLabel')}</Text>
          <View style={styles.emojiRow}>
            {ROOM_EMOJIS.map((e) => (
              <Pressable key={e} onPress={() => setEmoji(e)} style={[styles.emojiBtn, emoji === e && styles.emojiBtnActive]}>
                <Text style={{ fontSize: 20 }}>{e}</Text>
              </Pressable>
            ))}
          </View>
          <View style={{ flexDirection: 'row', gap: 10, marginTop: 20 }}>
            <Button title={t('common.cancel')} variant="secondary" onPress={onClose} style={{ flex: 1 }} />
            <Button title={busy ? '…' : t('together.create')} onPress={submit} disabled={busy || !name.trim()} style={{ flex: 1 }} />
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

function JoinRoomModal({ visible, onClose, onJoin }: {
  visible: boolean; onClose: () => void; onJoin: (code: string) => Promise<{ ok: boolean; reason?: string }>;
}) {
  const { t } = useT();
  const [code, setCode] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  React.useEffect(() => { if (visible) { setCode(''); setErr(null); setBusy(false); } }, [visible]);

  const submit = async () => {
    if (busy) return;
    setBusy(true);
    const res = await onJoin(code);
    setBusy(false);
    if (!res.ok) setErr(res.reason || t('together.joinFailed'));
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <KeyboardAvoidingView style={styles.backdrop} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={styles.dialog}>
          <Text style={styles.dialogTitle}>{t('together.joinTitle')}</Text>
          <Text style={styles.sheetSub}>{t('together.joinSub')}</Text>
          <TextInput
            value={code}
            onChangeText={(v) => { setCode(v.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6)); setErr(null); }}
            placeholder={t('together.codePlaceholder')}
            placeholderTextColor={colors.textFaint}
            style={styles.codeInput}
            autoFocus
            autoCapitalize="characters"
            maxLength={6}
          />
          {err && <Text style={styles.err}>{err}</Text>}
          <View style={{ gap: 8, marginTop: 12 }}>
            <Button title={busy ? '…' : t('together.join')} onPress={submit} disabled={busy || code.length < 4} />
            <Button title={t('common.cancel')} variant="secondary" onPress={onClose} />
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  raised: { backgroundColor: colors.surface, borderWidth: 0.5, borderColor: colors.edge, ...shadow.card },
  lt: { fontSize: 34, fontWeight: '700', color: colors.text, letterSpacing: -0.6, lineHeight: 40, paddingHorizontal: 16 },
  tiles: { flexDirection: 'row', gap: 10, marginTop: 14, paddingHorizontal: 16 },
  tile: { flex: 1, borderRadius: 16, paddingVertical: 12, paddingHorizontal: 14, minHeight: 84, justifyContent: 'space-between', gap: 8 },
  tileText: { fontSize: 16, fontWeight: '600', color: colors.text, letterSpacing: -0.3 },
  sh: { fontSize: 13, color: colors.textMuted, textTransform: 'uppercase', paddingHorizontal: 32, marginTop: 22, marginBottom: 8 },
  group: { marginHorizontal: 16, borderRadius: 16, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingLeft: 14, minHeight: 58 },
  rowIcon: { width: 30, height: 30, borderRadius: 9, alignItems: 'center', justifyContent: 'center', borderWidth: 0.5, borderColor: colors.edge, ...shadow.soft },
  rowEmoji: { fontSize: 16 },
  rowBody: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'stretch', paddingRight: 14, paddingVertical: 9, minHeight: 58 },
  rowSep: { borderBottomWidth: 0.5, borderBottomColor: colors.border },
  rowTitle: { fontSize: 17, color: colors.text, letterSpacing: -0.4 },
  rowSub: { fontSize: 13, color: colors.textMuted, marginTop: 1 },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'center', padding: 28 },
  dialog: { backgroundColor: colors.surface, borderRadius: 22, paddingTop: 20, paddingHorizontal: 18, paddingBottom: 16, borderWidth: 0.5, borderColor: colors.edge, ...shadow.card },
  sheetBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'flex-end' },
  bottomSheet: { backgroundColor: colors.surface, borderTopLeftRadius: 26, borderTopRightRadius: 26, paddingHorizontal: 20, paddingTop: 8, paddingBottom: 32 },
  handle: { width: 36, height: 5, borderRadius: 3, backgroundColor: colors.borderStrong, alignSelf: 'center', marginBottom: 14 },
  sheetTitle: { fontSize: 20, fontWeight: '700', color: colors.text, letterSpacing: -0.3 },
  dialogTitle: { fontSize: 18, fontWeight: '700', color: colors.text, letterSpacing: -0.3, textAlign: 'center' },
  sheetSub: { fontSize: 15, color: colors.textMuted, marginTop: 6, marginBottom: 14, lineHeight: 21, textAlign: 'center' },
  label: { fontSize: 13, color: colors.textMuted, marginTop: 16, marginBottom: 6 },
  codeInput: { backgroundColor: colors.bgAlt, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12, fontSize: 24, fontWeight: '600', textAlign: 'center', letterSpacing: 6, color: colors.text },
  emojiRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  emojiBtn: { width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface, borderWidth: 0.5, borderColor: colors.edge, ...shadow.soft },
  emojiBtnActive: { borderWidth: 2, borderColor: colors.primary },
  err: { color: colors.danger, fontSize: 13, marginTop: 8, fontWeight: '600', textAlign: 'center' },
});
