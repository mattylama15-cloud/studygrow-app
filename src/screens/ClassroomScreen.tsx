import React, { useState, useRef, useEffect, useCallback } from 'react';
import { View, Text, StyleSheet, Pressable, ScrollView, Modal, TextInput, Platform, KeyboardAvoidingView, ActivityIndicator } from 'react-native';
import { Icon as Ionicons } from '../components/Icon';
import * as Haptics from 'expo-haptics';
import * as Clipboard from 'expo-clipboard';
import { colors, font, radius, spacing, shadow } from '../theme';
import { Button, Card, EmptyState } from '../components/ui';
import { useApp } from '../state/AppContext';
import { useNav } from '../navigation/Navigator';
import { timeAgo } from '../utils';
import { useT } from '../i18n';
import {
  listMembers, listMessages, listSharedDecks, listSharedNotes,
  postMessage, shareDeck, shareNote, deleteSharedDeck, deleteSharedNote,
  leaveRoom, subscribeRoom, listBlocked, blockUser, reportContent, deleteMessage, kickMember,
  type ReportReason, type RoomRow, type MemberRow, type MessageRow, type SharedDeckRow, type SharedNoteRow,
} from '../rooms/api';
import { supabase } from '../auth/supabase';

type Tab = 'chat' | 'content';
// Na co uživatel ťukl v nabídce moderace (zpráva nebo sdílený balíček / poznámka).
type ModTarget = { kind: 'message' | 'deck' | 'note'; id: string; userId: string; name: string };
type Confirm = { title: string; sub: string; action: string; run: () => Promise<void> };
const REPORT_REASONS: ReportReason[] = ['harassment', 'inappropriate', 'spam', 'other'];

export function ClassroomScreen({ params }: { params?: Record<string, any> }) {
  const nav = useNav();
  const { t, lang } = useT();
  const { state, addDeck, addCards } = useApp();

  const roomId: string = params?.roomId;
  const [myEmail, setMyEmail] = useState<string | null>(null);
  const meName = state.settings.name?.trim() || (myEmail ? myEmail.split('@')[0] : 'Student');

  // Barva bublinky podle user_id — stejny user vzdy stejna barva, neopakuji se v prvnich N.
  const MEMBER_COLORS = ['#22C55E', '#3B82F6', '#F59E0B', '#EC4899', '#8B5CF6', '#14B8A6', '#EF4444', '#EAB308'];
  const colorForUser = (uid: string) => {
    let h = 0; for (let i = 0; i < uid.length; i++) h = ((h << 5) - h + uid.charCodeAt(i)) | 0;
    return MEMBER_COLORS[Math.abs(h) % MEMBER_COLORS.length];
  };

  const [room, setRoom] = useState<RoomRow | null>(null);
  const [members, setMembers] = useState<MemberRow[]>([]);
  const [messages, setMessages] = useState<MessageRow[]>([]);
  const [decks, setDecks] = useState<SharedDeckRow[]>([]);
  const [notes, setNotes] = useState<SharedNoteRow[]>([]);
  const [myUserId, setMyUserId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const [tab, setTab] = useState<Tab>('chat');
  const [shareOpen, setShareOpen] = useState<null | 'deck' | 'note'>(null);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [draft, setDraft] = useState('');
  const [copied, setCopied] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [plusOpen, setPlusOpen] = useState(false);
  const [blocked, setBlocked] = useState<Set<string>>(new Set());
  const [modTarget, setModTarget] = useState<ModTarget | null>(null);
  const [reportTarget, setReportTarget] = useState<ModTarget | null>(null);
  const [reportReason, setReportReason] = useState<ReportReason | null>(null);
  const [reportState, setReportState] = useState<'idle' | 'busy' | 'done' | 'error'>('idle');
  const [confirm, setConfirm] = useState<Confirm | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [confirmErr, setConfirmErr] = useState(false);
  const chatRef = useRef<ScrollView>(null);

  const loadAll = useCallback(async () => {
    try {
      const [r, m, ms, ds, ns, bl] = await Promise.all([
        supabase.from('rooms').select('*').eq('id', roomId).maybeSingle(),
        listMembers(roomId),
        listMessages(roomId),
        listSharedDecks(roomId),
        listSharedNotes(roomId),
        listBlocked().catch(() => []),
      ]);
      // Po odebrání zakladatelem RLS místnost skryje → ukáže se „místnost nenalezena".
      setRoom((r.data as RoomRow) ?? null);
      setMembers(m); setMessages(ms); setDecks(ds); setNotes(ns);
      setBlocked(new Set(bl.map((b) => b.blocked)));
    } catch {}
    setLoading(false);
  }, [roomId]);

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      setMyUserId(data.user?.id ?? null);
      setMyEmail(data.user?.email ?? null);
    });
    loadAll();
    const unsub = subscribeRoom(roomId, () => { loadAll(); });
    return () => { unsub(); };
  }, [roomId, loadAll]);

  useEffect(() => {
    if (tab === 'chat') setTimeout(() => chatRef.current?.scrollToEnd({ animated: true }), 60);
  }, [tab, messages.length]);

  if (loading) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }

  if (!room) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg }}>
        <View style={styles.header}>
          <Pressable onPress={() => nav.pop()} hitSlop={10} style={styles.backBtn}>
            <Ionicons name="chevron-back" size={24} color={colors.text} style={{ marginLeft: -3 }} />
          </Pressable>
          <Text style={styles.hTitle}>{t('classroom.room')}</Text>
        </View>
        <EmptyState icon="alert-circle-outline" title={t('classroom.notFound')} subtitle={t('classroom.notFoundSub')} />
      </View>
    );
  }

  const copyCode = async () => {
    await Clipboard.setStringAsync(room.code);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const isOwner = room.owner_id === myUserId;
  // Obsah od zablokovaných lidí se nezobrazuje vůbec.
  const visibleMessages = messages.filter((m) => !blocked.has(m.user_id));
  const visibleDecks = decks.filter((d) => !blocked.has(d.shared_by));
  const visibleNotes = notes.filter((n) => !blocked.has(n.shared_by));
  const sharedCount = visibleDecks.length + visibleNotes.length;

  const openReport = (target: ModTarget) => {
    setModTarget(null);
    setReportReason(null);
    setReportState('idle');
    setReportTarget(target);
  };
  const sendReport = async () => {
    if (!reportTarget || !reportReason) return;
    setReportState('busy');
    try {
      await reportContent(reportTarget.kind, reportTarget.id, reportReason);
      setReportState('done');
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    } catch { setReportState('error'); }
  };
  const ask = (c: Confirm) => { setModTarget(null); setConfirmErr(false); setConfirm(c); };
  const runConfirm = async () => {
    if (!confirm) return;
    setConfirmBusy(true);
    setConfirmErr(false);
    try { await confirm.run(); setConfirm(null); await loadAll(); }
    catch { setConfirmErr(true); }
    setConfirmBusy(false);
  };
  const askBlock = (target: ModTarget) => ask({
    title: t('classroom.mod.blockTitle', { name: target.name }),
    sub: t('classroom.mod.blockSub'),
    action: t('classroom.mod.blockAction'),
    run: () => blockUser(target.userId, target.name),
  });
  const askDelete = (target: ModTarget) => ask({
    title: t('classroom.mod.deleteTitle'),
    sub: t('classroom.mod.deleteSub'),
    action: t('classroom.mod.delete'),
    run: () => (target.kind === 'message' ? deleteMessage(target.id) : target.kind === 'deck' ? deleteSharedDeck(target.id) : deleteSharedNote(target.id)),
  });
  const askKick = (target: ModTarget) => ask({
    title: t('classroom.mod.kickTitle', { name: target.name }),
    sub: t('classroom.mod.kickSub'),
    action: t('classroom.mod.kickAction'),
    run: () => kickMember(roomId, target.userId),
  });
  const openMod = (target: ModTarget) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    setModTarget(target);
  };
  const memberCount = members.length;

  const importDeck = async (title: string, emoji: string, color: string, cards: { front: string; back: string }[]) => {
    const deck = addDeck({ title, emoji, color });
    if (cards.length) addCards(deck.id, cards);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
  };

  const sendMessage = async () => {
    const txt = draft.trim();
    if (!txt) return;
    setDraft('');
    try { await postMessage(roomId, txt, meName); } catch { setDraft(txt); }
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      {/* Vlastni hlavicka: sipka zpet, nazev + pocet clenu, pozvat, ... */}
      <View style={styles.header}>
        <Pressable onPress={() => nav.pop()} hitSlop={10} style={styles.backBtn}>
          <Ionicons name="chevron-back" size={24} color={colors.text} style={{ marginLeft: -3 }} />
        </Pressable>
        <View style={{ flex: 1, marginLeft: 8 }}>
          <Text style={styles.hTitle} numberOfLines={1}>{room.emoji} {room.name}</Text>
          <View style={styles.hStatus}>
            <View style={styles.hDot} />
            <Text style={styles.hStatusText}>{t(memberCount === 1 ? 'together.members1' : 'together.members5', { n: memberCount })}</Text>
          </View>
        </View>
        <Pressable onPress={() => setInviteOpen(true)} hitSlop={10} style={styles.iconBtn}>
          <Ionicons name="person-add-outline" size={18} color={colors.text} />
        </Pressable>
        <Pressable onPress={() => setMenuOpen(true)} hitSlop={10} style={[styles.iconBtn, { marginLeft: 6 }]}>
          <Ionicons name="ellipsis-horizontal" size={18} color={colors.text} />
        </Pressable>
      </View>

      {/* Taby chat/obsah */}
      <View style={styles.tabs}>
        <TabButton label={t('classroom.tabChat')} active={tab === 'chat'} onPress={() => setTab('chat')} />
        <TabButton label={`${t('classroom.tabContent')}${sharedCount ? ` (${sharedCount})` : ''}`} active={tab === 'content'} onPress={() => setTab('content')} />
      </View>

      {tab === 'content' ? (
        <ScrollView contentContainerStyle={{ padding: spacing.lg, paddingBottom: 100 }} showsVerticalScrollIndicator={false}>
          {sharedCount === 0 ? (
            <EmptyState icon="cube-outline" title={t('classroom.emptyTitle')} subtitle={t('classroom.emptySub')} />
          ) : (
            <>
              {visibleDecks.map((d) => (
                <Card key={d.id} style={{ marginBottom: 10 }}>
                  <View style={styles.itemRow}>
                    <Text style={{ fontSize: 26 }}>{d.emoji}</Text>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.itemTitle} numberOfLines={1}>{d.title}</Text>
                      <Text style={styles.itemMeta}>{t('classroom.deckMeta', { n: d.cards.length, who: d.author })} · {timeAgo(new Date(d.created_at).getTime(), lang)}</Text>
                    </View>
                    <Pressable onPress={() => openMod({ kind: 'deck', id: d.id, userId: d.shared_by, name: d.author })} hitSlop={8}
                      accessibilityLabel={t('classroom.mod.more')}>
                      <Ionicons name="ellipsis-horizontal" size={18} color={colors.textFaint} />
                    </Pressable>
                  </View>
                  <Button title={t('classroom.saveToMine')} icon="download" small variant="secondary" style={{ marginTop: 10 }}
                    onPress={() => importDeck(d.title, d.emoji, d.color, d.cards)} />
                </Card>
              ))}
              {visibleNotes.map((n) => (
                <Card key={n.id} style={{ marginBottom: 10 }}>
                  <View style={styles.itemRow}>
                    <Text style={{ fontSize: 26 }}>📝</Text>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.itemTitle} numberOfLines={1}>{n.title || t('classroom.untitled')}</Text>
                      <Text style={styles.itemMeta}>{t('classroom.noteMeta', { who: n.author })} · {timeAgo(new Date(n.created_at).getTime(), lang)}</Text>
                    </View>
                    <Pressable onPress={() => openMod({ kind: 'note', id: n.id, userId: n.shared_by, name: n.author })} hitSlop={8}
                      accessibilityLabel={t('classroom.mod.more')}>
                      <Ionicons name="ellipsis-horizontal" size={18} color={colors.textFaint} />
                    </Pressable>
                  </View>
                  <Text style={styles.notePreview} numberOfLines={3}>{n.body}</Text>
                </Card>
              ))}
            </>
          )}
        </ScrollView>
      ) : (
        <View style={{ flex: 1 }}>
          <ScrollView ref={chatRef} contentContainerStyle={{ padding: spacing.lg, paddingBottom: 12 }} showsVerticalScrollIndicator={false}>
            {visibleMessages.length > 0 && <Text style={styles.modHint}>{t('classroom.mod.hint')}</Text>}
            {visibleMessages.length === 0 && (
              <View style={{ paddingTop: 40 }}>
                <EmptyState icon="chatbubbles-outline" title={t('classroom.chatEmptyTitle')} subtitle={t('classroom.chatEmptySub')} />
              </View>
            )}
            {visibleMessages.map((m) => {
              if (m.system) return <Text key={m.id} style={styles.systemMsg}>{m.text}</Text>;
              const mine = m.user_id === myUserId;
              const c = colorForUser(m.user_id);
              return (
                <Pressable
                  key={m.id}
                  onLongPress={() => openMod({ kind: 'message', id: m.id, userId: m.user_id, name: m.author })}
                  delayLongPress={350}
                  style={[
                    styles.msgBubble,
                    mine ? { alignSelf: 'flex-end' } : { alignSelf: 'flex-start' },
                    { backgroundColor: c + '22', borderColor: c + '55' },
                  ]}
                >
                  {!mine && <Text style={[styles.msgAuthor, { color: c }]}>{m.author}</Text>}
                  <Text style={styles.msgText}>{m.text}</Text>
                </Pressable>
              );
            })}
          </ScrollView>
          <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
            <View style={styles.composer}>
              <TextInput
                value={draft}
                onChangeText={setDraft}
                maxLength={2000}
                placeholder={t('classroom.messagePlaceholder')}
                placeholderTextColor={colors.textFaint}
                style={styles.composerInput}
                onSubmitEditing={sendMessage}
                returnKeyType="send"
              />
              <Pressable onPress={sendMessage} style={styles.sendBtn}>
                <Ionicons name="send" size={18} color={colors.onPrimary} />
              </Pressable>
            </View>
          </KeyboardAvoidingView>
        </View>
      )}

      {/* Plovouci "+" v content tabu */}
      {tab === 'content' && (
        <Pressable onPress={() => setPlusOpen(true)} style={styles.fab}>
          <Ionicons name="add" size={24} color="#fff" />
        </Pressable>
      )}

      {/* + sheet: sdilet balicek / poznamku */}
      <Modal visible={plusOpen} transparent animationType="slide" onRequestClose={() => setPlusOpen(false)}>
        <Pressable style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.4)' }} onPress={() => setPlusOpen(false)}>
          <Pressable style={styles.pickerSheet} onPress={(e) => e.stopPropagation()}>
            <View style={styles.pickerHandle} />
            <Pressable style={styles.menuItem} onPress={() => { setPlusOpen(false); setShareOpen('deck'); }}>
              <Ionicons name="albums-outline" size={20} color={colors.text} />
              <Text style={styles.menuText}>{t('classroom.shareDeck')}</Text>
            </Pressable>
            <View style={styles.menuDivider} />
            <Pressable style={styles.menuItem} onPress={() => { setPlusOpen(false); setShareOpen('note'); }}>
              <Ionicons name="document-text-outline" size={20} color={colors.text} />
              <Text style={styles.menuText}>{t('classroom.shareNote')}</Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>

      {/* Sdileni obsahu (picker mych balicku/poznamek) */}
      <SharePickerModal
        kind={shareOpen}
        onClose={() => setShareOpen(null)}
        onPickDeck={async (deckId) => {
          const deck = state.decks.find((d) => d.id === deckId);
          if (!deck) return;
          const cards = state.cards.filter((c) => c.deckId === deckId).map((c) => ({ front: c.front, back: c.back }));
          try { await shareDeck(roomId, meName, { title: deck.title, emoji: deck.emoji, color: deck.color, cards }); } catch {}
          setShareOpen(null);
        }}
        onPickNote={async (noteId) => {
          const note = state.notes.find((n) => n.id === noteId);
          if (!note) return;
          try { await shareNote(roomId, meName, { title: note.title, body: note.body }); } catch {}
          setShareOpen(null);
        }}
      />

      {/* Potvrzeni odchodu */}
      <Modal visible={confirmLeave} transparent animationType="fade" onRequestClose={() => setConfirmLeave(false)}>
        <View style={styles.backdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setConfirmLeave(false)} />
          <View style={styles.sheet}>
            <Text style={styles.sheetTitle}>{t('classroom.leaveTitle')}</Text>
            <Text style={styles.sheetSub}>{t('classroom.leaveSub')}</Text>
            <View style={{ flexDirection: 'row', gap: 10, marginTop: spacing.lg }}>
              <Button title={t('common.stay')} variant="secondary" onPress={() => setConfirmLeave(false)} style={{ flex: 1 }} />
              <Button title={t('classroom.leave')} variant="danger" onPress={async () => { await leaveRoom(roomId); nav.pop(); }} style={{ flex: 1 }} />
            </View>
          </View>
        </View>
      </Modal>

      {/* Menu (…) */}
      <Modal visible={menuOpen} transparent animationType="fade" onRequestClose={() => setMenuOpen(false)}>
        <Pressable style={styles.menuBackdrop} onPress={() => setMenuOpen(false)}>
          <Pressable style={styles.menuSheet} onPress={(e) => e.stopPropagation()}>
            <Pressable style={styles.menuItem} onPress={() => { setMenuOpen(false); setConfirmLeave(true); }}>
              <Ionicons name="exit-outline" size={20} color={colors.danger} />
              <Text style={[styles.menuText, { color: colors.danger }]}>{t('classroom.leave')}</Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>

      {/* Moderace: nabídka akcí ke zprávě / sdílenému obsahu */}
      <Modal visible={!!modTarget} transparent animationType="slide" onRequestClose={() => setModTarget(null)}>
        <Pressable style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.4)' }} onPress={() => setModTarget(null)}>
          <Pressable style={styles.pickerSheet} onPress={(e) => e.stopPropagation()}>
            <View style={styles.pickerHandle} />
            {modTarget && (() => {
              const mine = modTarget.userId === myUserId;
              const items: { icon: keyof typeof Ionicons.glyphMap; label: string; danger?: boolean; onPress: () => void }[] = [];
              if (!mine) {
                items.push({ icon: 'flag-outline', label: t('classroom.mod.report'), onPress: () => openReport(modTarget) });
                items.push({ icon: 'ban-outline', label: t('classroom.mod.block', { name: modTarget.name }), onPress: () => askBlock(modTarget) });
              }
              if (mine || isOwner) items.push({ icon: 'trash-outline', label: t('classroom.mod.delete'), danger: true, onPress: () => askDelete(modTarget) });
              if (isOwner && !mine) items.push({ icon: 'person-remove-outline', label: t('classroom.mod.kick', { name: modTarget.name }), danger: true, onPress: () => askKick(modTarget) });
              return items.map((it, i) => (
                <React.Fragment key={it.icon}>
                  {i > 0 && <View style={styles.menuDivider} />}
                  <Pressable style={styles.menuItem} onPress={it.onPress}>
                    <Ionicons name={it.icon} size={20} color={it.danger ? colors.danger : colors.text} />
                    <Text style={[styles.menuText, it.danger && { color: colors.danger }]}>{it.label}</Text>
                  </Pressable>
                </React.Fragment>
              ));
            })()}
          </Pressable>
        </Pressable>
      </Modal>

      {/* Nahlášení */}
      <Modal visible={!!reportTarget} transparent animationType="fade" onRequestClose={() => setReportTarget(null)}>
        <View style={styles.backdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => reportState !== 'busy' && setReportTarget(null)} />
          <View style={styles.sheet}>
            {reportState === 'done' ? (
              <>
                <Text style={styles.sheetTitle}>{t('classroom.mod.reportDoneTitle')}</Text>
                <Text style={styles.sheetSub}>{t('classroom.mod.reportDone')}</Text>
                <Button title={t('common.close')} variant="secondary" onPress={() => setReportTarget(null)} style={{ marginTop: spacing.lg }} />
              </>
            ) : (
              <>
                <Text style={styles.sheetTitle}>{t('classroom.mod.reportTitle')}</Text>
                <Text style={styles.sheetSub}>{t('classroom.mod.reportSub')}</Text>
                <View style={{ marginTop: spacing.md, gap: 8 }}>
                  {REPORT_REASONS.map((r) => {
                    const active = reportReason === r;
                    return (
                      <Pressable key={r} onPress={() => setReportReason(r)} style={[styles.reasonRow, active && styles.reasonRowActive]}>
                        <Ionicons name={active ? 'radio-button-on' : 'radio-button-off'} size={20} color={active ? colors.primary : colors.textFaint} />
                        <Text style={styles.reasonText}>{t(`classroom.mod.reason.${r}`)}</Text>
                      </Pressable>
                    );
                  })}
                </View>
                {reportState === 'error' && <Text style={styles.modErr}>{t('classroom.mod.failed')}</Text>}
                <View style={{ flexDirection: 'row', gap: 10, marginTop: spacing.lg }}>
                  <Button title={t('common.cancel')} variant="secondary" onPress={() => setReportTarget(null)} style={{ flex: 1 }} />
                  <Button title={reportState === 'busy' ? '…' : t('classroom.mod.reportSend')} variant="danger" onPress={sendReport}
                    disabled={!reportReason || reportState === 'busy'} style={{ flex: 1 }} />
                </View>
              </>
            )}
          </View>
        </View>
      </Modal>

      {/* Potvrzení blokování / smazání / odebrání */}
      <Modal visible={!!confirm} transparent animationType="fade" onRequestClose={() => !confirmBusy && setConfirm(null)}>
        <View style={styles.backdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => !confirmBusy && setConfirm(null)} />
          <View style={styles.sheet}>
            <Text style={styles.sheetTitle}>{confirm?.title}</Text>
            <Text style={styles.sheetSub}>{confirm?.sub}</Text>
            {confirmErr && <Text style={styles.modErr}>{t('classroom.mod.failed')}</Text>}
            <View style={{ flexDirection: 'row', gap: 10, marginTop: spacing.lg }}>
              <Button title={t('common.cancel')} variant="secondary" onPress={() => setConfirm(null)} disabled={confirmBusy} style={{ flex: 1 }} />
              <Button title={confirmBusy ? '…' : (confirm?.action ?? '')} variant="danger" onPress={runConfirm} disabled={confirmBusy} style={{ flex: 1 }} />
            </View>
          </View>
        </View>
      </Modal>

      {/* Invite dialog s kódem */}
      <Modal visible={inviteOpen} transparent animationType="fade" onRequestClose={() => setInviteOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setInviteOpen(false)}>
          <Pressable style={styles.sheet} onPress={(e) => e.stopPropagation()}>
            <Text style={styles.sheetTitle}>{t('classroom.inviteTitle')}</Text>
            <Text style={styles.sheetSub}>{t('classroom.inviteSub')}</Text>
            <View style={styles.inviteCode}>
              <Text style={styles.inviteCodeText}>{room.code}</Text>
            </View>
            <Button title={copied ? t('classroom.copied') : t('classroom.copyCode')} icon={copied ? 'checkmark' : 'copy'} onPress={copyCode} />
            <View style={{ height: 8 }} />
            <Button title={t('common.close')} variant="ghost" onPress={() => setInviteOpen(false)} />
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

function TabButton({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={[styles.tab, active && styles.tabActive]}>
      <Text style={[styles.tabText, active && styles.tabTextActive]}>{label}</Text>
    </Pressable>
  );
}

function SharePickerModal({ kind, onClose, onPickDeck, onPickNote }: {
  kind: null | 'deck' | 'note';
  onClose: () => void;
  onPickDeck: (id: string) => void;
  onPickNote: (id: string) => void;
}) {
  const { state } = useApp();
  const { t } = useT();
  const visible = kind !== null;
  const decks = state.decks;
  const notes = state.notes;

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={{ flex: 1, justifyContent: 'flex-end' }}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={styles.pickerSheet}>
          <View style={styles.pickerHandle} />
          <Text style={styles.sheetTitle}>{kind === 'deck' ? t('classroom.pickDeck') : t('classroom.pickNote')}</Text>
          <ScrollView style={{ maxHeight: 360, marginTop: spacing.md }}>
            {kind === 'deck' && (decks.length === 0
              ? <Text style={styles.pickerEmpty}>{t('classroom.noDecks')}</Text>
              : decks.map((d) => {
                  const count = state.cards.filter((c) => c.deckId === d.id).length;
                  return (
                    <Pressable key={d.id} onPress={() => onPickDeck(d.id)} style={styles.pickerRow}>
                      <Text style={{ fontSize: 24 }}>{d.emoji}</Text>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.itemTitle}>{d.title}</Text>
                        <Text style={styles.itemMeta}>{t('classroom.cardCount', { n: count })}</Text>
                      </View>
                      <Ionicons name="share-outline" size={20} color={colors.primary} />
                    </Pressable>
                  );
                }))}
            {kind === 'note' && (notes.length === 0
              ? <Text style={styles.pickerEmpty}>{t('classroom.noNotes')}</Text>
              : notes.map((n) => (
                  <Pressable key={n.id} onPress={() => onPickNote(n.id)} style={styles.pickerRow}>
                    <Text style={{ fontSize: 24 }}>📝</Text>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.itemTitle} numberOfLines={1}>{n.title || t('classroom.untitled')}</Text>
                      <Text style={styles.itemMeta} numberOfLines={1}>{n.body.slice(0, 50)}</Text>
                    </View>
                    <Ionicons name="share-outline" size={20} color={colors.primary} />
                  </Pressable>
                )))}
          </ScrollView>
          <Button title={t('common.close')} variant="secondary" onPress={onClose} style={{ marginTop: spacing.md }} />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.md, paddingVertical: 10, borderBottomWidth: 0.5, borderBottomColor: colors.border },
  backBtn: { width: 40, height: 40, borderRadius: 20, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  iconBtn: { width: 40, height: 40, borderRadius: 20, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  hTitle: { fontSize: 15, fontWeight: '700', color: colors.text },
  hStatus: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 2 },
  hDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.primary },
  hStatusText: { fontSize: 11, color: colors.textMuted },
  fab: { position: 'absolute', right: 20, bottom: 28, width: 52, height: 52, borderRadius: 26, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  inviteCode: { backgroundColor: colors.surfaceMuted, borderRadius: 12, padding: 20, alignItems: 'center', marginTop: 14, marginBottom: 12 },
  inviteCodeText: { fontSize: 26, fontWeight: '700', letterSpacing: 6, color: colors.text },
  menuItem: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14, paddingHorizontal: 14 },
  menuText: { fontSize: 14, fontWeight: '500', color: colors.text },
  menuDivider: { height: 0.5, backgroundColor: colors.border },
  menuBackdrop: { flex: 1 },
  menuSheet: { position: 'absolute', top: 56, right: 12, backgroundColor: colors.surface, borderRadius: 12, borderWidth: 0.5, borderColor: colors.border, minWidth: 180, ...shadow.card },
  tabs: { flexDirection: 'row', gap: 8, paddingHorizontal: spacing.lg, marginTop: spacing.md, marginBottom: spacing.sm },
  tab: { flex: 1, paddingVertical: 10, borderRadius: radius.md, alignItems: 'center', backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  tabActive: { backgroundColor: colors.primarySoft, borderColor: colors.primary },
  tabText: { fontWeight: '700', color: colors.textMuted, fontSize: font.small },
  tabTextActive: { color: colors.primaryDark },
  itemRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  itemTitle: { fontSize: font.body, fontWeight: '700', color: colors.text },
  itemMeta: { fontSize: font.tiny, color: colors.textMuted, marginTop: 2 },
  notePreview: { fontSize: font.small, color: colors.textMuted, marginTop: 10, lineHeight: font.small + 5 },
  modHint: { fontSize: font.tiny, color: colors.textFaint, textAlign: 'center', marginBottom: 8 },
  modErr: { color: colors.danger, fontSize: font.small, marginTop: 10, fontWeight: '600' },
  reasonRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12, paddingHorizontal: 12, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surfaceMuted },
  reasonRowActive: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  reasonText: { fontSize: font.small, color: colors.text, flex: 1 },
  systemMsg: { fontSize: font.tiny, color: colors.textFaint, textAlign: 'center', marginVertical: 8, fontStyle: 'italic' },
  msgBubble: { borderWidth: 1, borderRadius: radius.md, padding: 10, marginVertical: 4, maxWidth: '85%' },
  msgMine: { alignSelf: 'flex-end' },
  msgAuthor: { fontSize: font.tiny, fontWeight: '700', marginBottom: 2 },
  msgText: { fontSize: font.small, color: colors.text, lineHeight: font.small + 5 },
  composer: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: spacing.md, borderTopWidth: 1, borderTopColor: colors.border, backgroundColor: colors.surface },
  composerInput: { flex: 1, minWidth: 0, backgroundColor: colors.surfaceMuted, borderWidth: 1, borderColor: colors.border, borderRadius: radius.pill, paddingHorizontal: 16, paddingVertical: 10, fontSize: font.body, color: colors.text },
  sendBtn: { width: 42, height: 42, borderRadius: radius.pill, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', padding: spacing.xl },
  sheet: { backgroundColor: colors.surface, borderRadius: radius.lg, padding: spacing.lg, borderWidth: 1, borderColor: colors.accentLine },
  sheetTitle: { fontSize: font.h3, fontWeight: '700', color: colors.text },
  sheetSub: { fontSize: font.small, color: colors.textMuted, marginTop: 4, lineHeight: font.small + 6 },
  pickerSheet: { backgroundColor: colors.surface, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, borderWidth: 1, borderColor: colors.accentLine, padding: spacing.lg, paddingBottom: spacing.xl },
  pickerHandle: { width: 40, height: 4, borderRadius: 2, backgroundColor: colors.borderStrong, alignSelf: 'center', marginBottom: spacing.md },
  pickerRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: colors.border },
  pickerEmpty: { fontSize: font.small, color: colors.textMuted, textAlign: 'center', paddingVertical: spacing.lg },
});
