import React, { useEffect, useState, useCallback } from 'react';
import { View, Text, StyleSheet, Pressable, ScrollView, Modal, TextInput, Platform, KeyboardAvoidingView, ActivityIndicator, RefreshControl } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { colors, font, radius, spacing } from '../theme';
import { Button, Card, StackHeader, EmptyState } from '../components/ui';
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
      <StackHeader title={t('together.title')} onBack={() => nav.pop()} />
      <OfflineBanner />
      <ScrollView
        contentContainerStyle={{ padding: spacing.lg, paddingBottom: 28 }}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={reload} tintColor={colors.primary} />}
      >
        <Text style={styles.heroSub}>{t('together.heroSub')}</Text>
        <View style={{ flexDirection: 'row', gap: 10, marginTop: spacing.lg, width: '100%' }}>
          <Pressable onPress={() => setCreateOpen(true)} style={({ pressed }) => [styles.tile, pressed && { opacity: 0.85 }]}>
            <Ionicons name="add-outline" size={22} color={colors.primary} />
            <Text style={styles.tileText}>{t('together.createRoom')}</Text>
          </Pressable>
          <Pressable onPress={() => setJoinOpen(true)} style={({ pressed }) => [styles.tile, pressed && { opacity: 0.85 }]}>
            <Ionicons name="key-outline" size={22} color={colors.primary} />
            <Text style={styles.tileText}>{t('together.joinByCode')}</Text>
          </Pressable>
        </View>

        <Text style={styles.sectionTitle}>{t('together.myRooms')}</Text>
        {loading ? (
          <ActivityIndicator color={colors.primary} style={{ marginTop: 30 }} />
        ) : rooms.length === 0 ? (
          <EmptyState icon="people-outline" title={t('together.emptyTitle')} subtitle={t('together.emptySub')} />
        ) : (
          rooms.map((r) => (
            <Card key={r.id} style={{ marginBottom: 10 }} onPress={() => nav.push('Classroom', { roomId: r.id })}>
              <View style={styles.roomRow}>
                <Text style={styles.roomEmoji}>{r.emoji}</Text>
                <View style={{ flex: 1 }}>
                  <Text style={styles.roomName} numberOfLines={1}>{r.name}</Text>
                  <Text style={styles.roomMeta}>{t('classroom.joinCode')}: {r.code}</Text>
                </View>
                <Ionicons name="chevron-forward" size={20} color={colors.textFaint} />
              </View>
            </Card>
          ))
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
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <KeyboardAvoidingView style={styles.backdrop} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={styles.sheet}>
          <Text style={styles.sheetTitle}>{t('together.newRoomTitle')}</Text>
          <Text style={styles.sheetSub}>{t('together.newRoomSub')}</Text>
          <TextInput
            value={name}
            onChangeText={setName}
            placeholder={t('together.roomNamePlaceholder')}
            placeholderTextColor={colors.textFaint}
            style={styles.input}
            autoFocus
            maxLength={40}
          />
          <View style={styles.emojiRow}>
            {ROOM_EMOJIS.map((e) => (
              <Pressable key={e} onPress={() => setEmoji(e)} style={[styles.emojiBtn, emoji === e && styles.emojiBtnActive]}>
                <Text style={{ fontSize: 22 }}>{e}</Text>
              </Pressable>
            ))}
          </View>
          <View style={{ flexDirection: 'row', gap: 10, marginTop: spacing.lg }}>
            <Button title={t('common.cancel')} variant="secondary" onPress={onClose} style={{ flex: 1 }} />
            <Button title={busy ? '…' : t('together.create')} icon="checkmark" onPress={submit} disabled={busy} style={{ flex: 1 }} />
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
        <View style={styles.sheet}>
          <Text style={styles.sheetTitle}>{t('together.joinTitle')}</Text>
          <Text style={styles.sheetSub}>{t('together.joinSub')}</Text>
          <TextInput
            value={code}
            onChangeText={(v) => { setCode(v.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6)); setErr(null); }}
            placeholder={t('together.codePlaceholder')}
            placeholderTextColor={colors.textFaint}
            style={[styles.input, styles.codeInput]}
            autoFocus
            autoCapitalize="characters"
            maxLength={6}
          />
          {err && <Text style={styles.err}>{err}</Text>}
          <View style={{ flexDirection: 'row', gap: 10, marginTop: spacing.lg }}>
            <Button title={t('common.cancel')} variant="secondary" onPress={onClose} style={{ flex: 1 }} />
            <Button title={busy ? '…' : t('together.join')} icon="enter" onPress={submit} disabled={busy || code.length < 4} style={{ flex: 1 }} />
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  heroSub: { fontSize: 13, color: colors.textMuted, textAlign: 'center', lineHeight: 20, paddingHorizontal: spacing.md },
  tile: {
    flex: 1,
    backgroundColor: colors.surface,
    borderWidth: 0.5,
    borderColor: colors.border,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 20,
    gap: 12,
  },
  tileText: { fontSize: 13, fontWeight: '500', color: colors.text },
  sectionTitle: { fontSize: 11, fontWeight: '600', color: colors.textMuted, letterSpacing: 1, textTransform: 'uppercase', marginTop: 18, marginBottom: 10 },
  roomRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  roomEmoji: { fontSize: 30 },
  roomName: { fontSize: font.body, fontWeight: '700', color: colors.text },
  roomMeta: { fontSize: font.tiny, color: colors.textMuted, marginTop: 2, letterSpacing: 1 },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', padding: spacing.xl },
  sheet: { backgroundColor: colors.surface, borderRadius: radius.lg, padding: spacing.lg, borderWidth: 1, borderColor: colors.accentLine },
  sheetTitle: { fontSize: font.h3, fontWeight: '800', color: colors.text },
  sheetSub: { fontSize: font.small, color: colors.textMuted, marginTop: 4, marginBottom: spacing.md, lineHeight: font.small + 6 },
  input: { backgroundColor: colors.surfaceMuted, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, paddingHorizontal: 14, paddingVertical: 13, fontSize: font.body, color: colors.text },
  codeInput: { fontSize: font.h2, fontWeight: '800', textAlign: 'center', letterSpacing: 6 },
  emojiRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: spacing.md },
  emojiBtn: { width: 44, height: 44, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surfaceMuted, borderWidth: 1, borderColor: colors.border },
  emojiBtnActive: { backgroundColor: colors.primarySoft, borderColor: colors.primary },
  err: { color: colors.danger, fontSize: font.small, marginTop: 8, fontWeight: '600' },
});
