import React, { useState, useRef, useEffect, useCallback } from 'react';
import { View, Text, StyleSheet, Pressable, ScrollView, TextInput, Platform, KeyboardAvoidingView, ActivityIndicator } from 'react-native';
import { Modal } from '../components/Modal';
import { Icon as Ionicons } from '../components/Icon';
import * as Haptics from 'expo-haptics';
import * as Clipboard from 'expo-clipboard';
import { LinearGradient } from 'expo-linear-gradient';
import { colors, shadow } from '../theme';
import { Button, EmptyState, StackHeader } from '../components/ui';
import { useApp } from '../state/AppContext';
import { useNav } from '../navigation/Navigator';
import { useSwipeGuard } from '../navigation/swipe';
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
  useSwipeGuard({ blocked: !!draft.trim() });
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
        <StackHeader title={t('classroom.room')} onBack={() => nav.pop()} />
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
      {/* Hlavička: šipka zpět, vpravo pozvat a … */}
      <View style={styles.navBar}>
        <Pressable onPress={() => nav.pop()} hitSlop={10} style={styles.backBtn} accessibilityRole="button" accessibilityLabel="Back">
          <Ionicons name="chevron-back" size={24} color={colors.primary} />
        </Pressable>
        <View style={{ flex: 1 }} />
        <Pressable onPress={() => setInviteOpen(true)} hitSlop={6} style={[styles.iconBtn, styles.raised]}
          accessibilityRole="button" accessibilityLabel={t('classroom.inviteTitle')}>
          <Ionicons name="person-add-outline" size={19} color={colors.primary} />
        </Pressable>
        <Pressable onPress={() => setMenuOpen(true)} hitSlop={6} style={[styles.iconBtn, styles.raised]}
          accessibilityRole="button" accessibilityLabel={t('classroom.mod.more')}>
          <Ionicons name="ellipsis-horizontal" size={19} color={colors.primary} />
        </Pressable>
      </View>

      {/* Ikona, název a počet členů */}
      <View style={styles.roomHead}>
        <LinearGradient colors={colors.tile} style={styles.roomIcon}>
          <Text style={{ fontSize: 22 }}>{room.emoji}</Text>
        </LinearGradient>
        <View style={{ flex: 1 }}>
          <Text style={styles.hTitle} numberOfLines={1}>{room.name}</Text>
          <View style={styles.hStatus}>
            <View style={styles.hDot} />
            <Text style={styles.hStatusText}>{t(memberCount === 1 ? 'together.members1' : 'together.members5', { n: memberCount })}</Text>
          </View>
        </View>
      </View>

      {/* Přepínač Chat / Obsah */}
      <View style={styles.seg}>
        <TabButton label={t('classroom.tabChat')} active={tab === 'chat'} onPress={() => setTab('chat')} />
        <TabButton label={`${t('classroom.tabContent')}${sharedCount ? ` (${sharedCount})` : ''}`} active={tab === 'content'} onPress={() => setTab('content')} />
      </View>

      {tab === 'content' ? (
        <ScrollView contentContainerStyle={{ paddingTop: 14, paddingBottom: 40 }} showsVerticalScrollIndicator={false}>
          {sharedCount === 0 ? (
            <EmptyState icon="cube-outline" title={t('classroom.emptyTitle')} subtitle={t('classroom.emptySub')} />
          ) : (
            <View style={[styles.group, styles.raised]}>
              {visibleDecks.map((d, i) => (
                <ContentRow
                  key={d.id}
                  lead={<Text style={{ fontSize: 16 }}>{d.emoji}</Text>}
                  title={d.title}
                  sub={`${t('classroom.deckMeta', { n: d.cards.length, who: d.author })} · ${timeAgo(new Date(d.created_at).getTime(), lang)}`}
                  last={i === visibleDecks.length - 1 && visibleNotes.length === 0}
                  onMore={() => openMod({ kind: 'deck', id: d.id, userId: d.shared_by, name: d.author })}
                  moreLabel={t('classroom.mod.more')}
                  action={
                    <Button title={t('common.save')} small variant="secondary"
                      onPress={() => importDeck(d.title, d.emoji, d.color, d.cards)} />
                  }
                />
              ))}
              {visibleNotes.map((n, i) => (
                <ContentRow
                  key={n.id}
                  lead={<Ionicons name="document-text-outline" size={19} color={colors.primary} />}
                  title={n.title || t('classroom.untitled')}
                  sub={`${t('classroom.noteMeta', { who: n.author })} · ${timeAgo(new Date(n.created_at).getTime(), lang)}`}
                  preview={n.body}
                  last={i === visibleNotes.length - 1}
                  onMore={() => openMod({ kind: 'note', id: n.id, userId: n.shared_by, name: n.author })}
                  moreLabel={t('classroom.mod.more')}
                />
              ))}
            </View>
          )}
          <View style={{ paddingHorizontal: 16, marginTop: 16 }}>
            <Button title={t('classroom.share')} icon="share-outline" variant="secondary" onPress={() => setPlusOpen(true)} />
          </View>
        </ScrollView>
      ) : (
        <View style={{ flex: 1 }}>
          <ScrollView ref={chatRef} contentContainerStyle={{ paddingTop: 10, paddingBottom: 12 }} showsVerticalScrollIndicator={false}>
            {visibleMessages.length > 0 && <Text style={styles.modHint}>{t('classroom.mod.hint')}</Text>}
            {visibleMessages.length === 0 && (
              <View style={{ paddingTop: 40 }}>
                <EmptyState icon="chatbubbles-outline" title={t('classroom.chatEmptyTitle')} subtitle={t('classroom.chatEmptySub')} />
              </View>
            )}
            {visibleMessages.map((m) => {
              if (m.system) return <Text key={m.id} style={styles.systemMsg}>{m.text}</Text>;
              const mine = m.user_id === myUserId;
              const onLongPress = () => openMod({ kind: 'message', id: m.id, userId: m.user_id, name: m.author });
              if (mine) {
                return (
                  <Pressable key={m.id} onLongPress={onLongPress} delayLongPress={350} style={styles.bubbleMeWrap}>
                    <LinearGradient colors={[colors.primary, colors.primaryDark]} style={[styles.bubble, styles.bubbleMe]}>
                      <Text style={[styles.msgText, { color: colors.onPrimary }]}>{m.text}</Text>
                    </LinearGradient>
                  </Pressable>
                );
              }
              return (
                <Pressable key={m.id} onLongPress={onLongPress} delayLongPress={350}
                  style={[styles.bubble, styles.bubbleOther, styles.raised]}>
                  <Text style={styles.msgAuthor}>{m.author}</Text>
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
              <Pressable onPress={sendMessage} accessibilityRole="button" accessibilityLabel={t('classroom.send')}
                style={({ pressed }) => [pressed && { opacity: 0.85 }]}>
                <LinearGradient colors={[colors.primary, colors.primaryDark]} style={styles.sendBtn}>
                  <Ionicons name="arrow-up" size={20} color={colors.onPrimary} weight="bold" />
                </LinearGradient>
              </Pressable>
            </View>
          </KeyboardAvoidingView>
        </View>
      )}

      {/* Sdílet: balíček / poznámku */}
      <Modal visible={plusOpen} transparent animationType="slide" onRequestClose={() => setPlusOpen(false)}>
        <Pressable style={styles.sheetBackdrop} onPress={() => setPlusOpen(false)}>
          <Pressable style={styles.bottomSheet} onPress={(e) => e.stopPropagation()}>
            <View style={styles.handle} />
            <Text style={[styles.sheetTitle, { marginBottom: 12 }]}>{t('classroom.share')}</Text>
            <View style={[styles.group, styles.raised, { marginHorizontal: 0 }]}>
              <MenuRow icon="albums-outline" label={t('classroom.shareDeck')} onPress={() => { setPlusOpen(false); setShareOpen('deck'); }} />
              <MenuRow icon="document-text-outline" label={t('classroom.shareNote')} last onPress={() => { setPlusOpen(false); setShareOpen('note'); }} />
            </View>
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
          <View style={styles.dialog}>
            <Text style={styles.dialogTitle}>{t('classroom.leaveTitle')}</Text>
            <Text style={styles.dialogSub}>{t('classroom.leaveSub')}</Text>
            <View style={styles.dialogBtns}>
              <Button title={t('classroom.leave')} variant="danger" onPress={async () => { await leaveRoom(roomId); nav.pop(); }} />
              <Button title={t('common.stay')} variant="secondary" onPress={() => setConfirmLeave(false)} />
            </View>
          </View>
        </View>
      </Modal>

      {/* Menu (…) */}
      <Modal visible={menuOpen} transparent animationType="fade" onRequestClose={() => setMenuOpen(false)}>
        <Pressable style={styles.menuBackdrop} onPress={() => setMenuOpen(false)}>
          <Pressable style={styles.menuSheet} onPress={(e) => e.stopPropagation()}>
            <Pressable style={styles.menuItem} onPress={() => { setMenuOpen(false); setConfirmLeave(true); }}>
              <Text style={[styles.menuText, { color: colors.danger }]}>{t('classroom.leave')}</Text>
              <Ionicons name="exit-outline" size={20} color={colors.danger} />
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>

      {/* Moderace: nabídka akcí ke zprávě / sdílenému obsahu */}
      <Modal visible={!!modTarget} transparent animationType="slide" onRequestClose={() => setModTarget(null)}>
        <Pressable style={styles.sheetBackdrop} onPress={() => setModTarget(null)}>
          <Pressable style={styles.bottomSheet} onPress={(e) => e.stopPropagation()}>
            <View style={styles.handle} />
            {modTarget && (() => {
              const mine = modTarget.userId === myUserId;
              const items: { icon: keyof typeof Ionicons.glyphMap; label: string; danger?: boolean; onPress: () => void }[] = [];
              if (!mine) {
                items.push({ icon: 'flag-outline', label: t('classroom.mod.report'), onPress: () => openReport(modTarget) });
                items.push({ icon: 'ban-outline', label: t('classroom.mod.block', { name: modTarget.name }), onPress: () => askBlock(modTarget) });
              }
              if (mine || isOwner) items.push({ icon: 'trash-outline', label: t('classroom.mod.delete'), danger: true, onPress: () => askDelete(modTarget) });
              if (isOwner && !mine) items.push({ icon: 'person-remove-outline', label: t('classroom.mod.kick', { name: modTarget.name }), danger: true, onPress: () => askKick(modTarget) });
              return (
                <View style={[styles.group, styles.raised, { marginHorizontal: 0 }]}>
                  {items.map((it, i) => (
                    <MenuRow key={it.icon} icon={it.icon} label={it.label} danger={it.danger} last={i === items.length - 1} onPress={it.onPress} />
                  ))}
                </View>
              );
            })()}
            <Button title={t('common.cancel')} variant="secondary" onPress={() => setModTarget(null)} style={{ marginTop: 12 }} />
          </Pressable>
        </Pressable>
      </Modal>

      {/* Nahlášení */}
      <Modal visible={!!reportTarget} transparent animationType="slide" onRequestClose={() => setReportTarget(null)}>
        <View style={styles.sheetBackdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => reportState !== 'busy' && setReportTarget(null)} />
          <View style={styles.bottomSheet}>
            <View style={styles.handle} />
            {reportState === 'done' ? (
              <>
                <Text style={styles.sheetTitle}>{t('classroom.mod.reportDoneTitle')}</Text>
                <Text style={styles.sheetSub}>{t('classroom.mod.reportDone')}</Text>
                <Button title={t('common.close')} variant="secondary" onPress={() => setReportTarget(null)} style={{ marginTop: 16 }} />
              </>
            ) : (
              <>
                <Text style={styles.sheetTitle}>{t('classroom.mod.reportTitle')}</Text>
                <Text style={styles.sheetSub}>{t('classroom.mod.reportSub')}</Text>
                <View style={[styles.group, styles.raised, { marginHorizontal: 0, marginTop: 14 }]}>
                  {REPORT_REASONS.map((r, i) => {
                    const active = reportReason === r;
                    return (
                      <Pressable key={r} onPress={() => setReportReason(r)} accessibilityRole="radio" accessibilityState={{ selected: active }}
                        style={({ pressed }) => [styles.reasonRow, pressed && { backgroundColor: colors.surfaceMuted }]}>
                        <View style={[styles.reasonBody, i < REPORT_REASONS.length - 1 && styles.rowSep]}>
                          <Text style={styles.reasonText}>{t(`classroom.mod.reason.${r}`)}</Text>
                          <View style={[styles.radio, active && styles.radioOn]}>
                            {active && <View style={styles.radioDot} />}
                          </View>
                        </View>
                      </Pressable>
                    );
                  })}
                </View>
                {reportState === 'error' && <Text style={styles.modErr}>{t('classroom.mod.failed')}</Text>}
                <View style={{ flexDirection: 'row', gap: 10, marginTop: 16 }}>
                  <Button title={t('common.cancel')} variant="secondary" onPress={() => setReportTarget(null)} style={{ flex: 1 }} />
                  <Button title={reportState === 'busy' ? '…' : t('classroom.mod.reportSend')} onPress={sendReport}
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
          <View style={styles.dialog}>
            <Text style={styles.dialogTitle}>{confirm?.title}</Text>
            <Text style={styles.dialogSub}>{confirm?.sub}</Text>
            {confirmErr && <Text style={[styles.modErr, { marginTop: 0, marginBottom: 10 }]}>{t('classroom.mod.failed')}</Text>}
            <View style={styles.dialogBtns}>
              <Button title={confirmBusy ? '…' : (confirm?.action ?? '')} variant="danger" onPress={runConfirm} disabled={confirmBusy} />
              <Button title={t('common.cancel')} variant="secondary" onPress={() => setConfirm(null)} disabled={confirmBusy} />
            </View>
          </View>
        </View>
      </Modal>

      {/* Invite dialog s kódem */}
      <Modal visible={inviteOpen} transparent animationType="fade" onRequestClose={() => setInviteOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setInviteOpen(false)}>
          <Pressable style={styles.dialog} onPress={(e) => e.stopPropagation()}>
            <Text style={styles.dialogTitle}>{t('classroom.inviteTitle')}</Text>
            <Text style={styles.dialogSub}>{t('classroom.inviteSub')}</Text>
            <View style={styles.inviteCode}>
              <Text style={styles.inviteCodeText}>{room.code}</Text>
            </View>
            <View style={styles.dialogBtns}>
              <Button title={copied ? t('classroom.copied') : t('classroom.copyCode')} icon={copied ? 'checkmark' : 'copy-outline'} onPress={copyCode} />
              <Button title={t('common.close')} variant="secondary" onPress={() => setInviteOpen(false)} />
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

function TabButton({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="tab" accessibilityState={{ selected: active }}
      style={[styles.segBtn, active && styles.segBtnOn]}>
      <Text style={[styles.segText, active && styles.segTextOn]} numberOfLines={1}>{label}</Text>
    </Pressable>
  );
}

// Řádek sdíleného obsahu: ikona v dlaždici, název, popisek, vpravo akce a „…“
function ContentRow({ lead, title, sub, preview, action, onMore, moreLabel, last }: {
  lead: React.ReactNode; title: string; sub: string; preview?: string; action?: React.ReactNode;
  onMore: () => void; moreLabel: string; last?: boolean;
}) {
  return (
    <View style={styles.row}>
      <LinearGradient colors={colors.tile} style={[styles.rowIcon, { marginTop: 12 }]}>{lead}</LinearGradient>
      <View style={[styles.rowBody, !last && styles.rowSep]}>
        <View style={{ flex: 1 }}>
          <Text style={styles.rowTitle} numberOfLines={1}>{title}</Text>
          <Text style={styles.rowSub} numberOfLines={1}>{sub}</Text>
          {preview ? <Text style={styles.rowPreview} numberOfLines={2}>{preview}</Text> : null}
        </View>
        {action}
        <Pressable onPress={onMore} hitSlop={8} accessibilityRole="button" accessibilityLabel={moreLabel} style={styles.moreBtn}>
          <Ionicons name="ellipsis-horizontal" size={18} color={colors.textFaint} />
        </Pressable>
      </View>
    </View>
  );
}

// Řádek nabídky ve spodním panelu
function MenuRow({ icon, label, danger, last, onPress }: {
  icon: keyof typeof Ionicons.glyphMap; label: string; danger?: boolean; last?: boolean; onPress: () => void;
}) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button"
      style={({ pressed }) => [styles.menuRow, pressed && { backgroundColor: colors.surfaceMuted }]}>
      <LinearGradient colors={colors.tile} style={styles.rowIcon}>
        <Ionicons name={icon} size={19} color={danger ? colors.danger : colors.primary} />
      </LinearGradient>
      <View style={[styles.menuRowBody, !last && styles.rowSep]}>
        <Text style={[styles.menuRowText, danger && { color: colors.danger }]} numberOfLines={1}>{label}</Text>
      </View>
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
      <View style={styles.sheetBackdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={styles.bottomSheet}>
          <View style={styles.handle} />
          <Text style={styles.sheetTitle}>{kind === 'deck' ? t('classroom.pickDeck') : t('classroom.pickNote')}</Text>
          <ScrollView style={{ maxHeight: 360, marginTop: 12 }} contentContainerStyle={{ paddingBottom: 4 }}>
            {kind === 'deck' && (decks.length === 0
              ? <Text style={styles.pickerEmpty}>{t('classroom.noDecks')}</Text>
              : (
                <View style={[styles.group, styles.raised, { marginHorizontal: 0 }]}>
                  {decks.map((d, i) => {
                    const count = state.cards.filter((c) => c.deckId === d.id).length;
                    return (
                      <Pressable key={d.id} onPress={() => onPickDeck(d.id)}
                        style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.surfaceMuted }]}>
                        <LinearGradient colors={colors.tile} style={styles.rowIcon}><Text style={{ fontSize: 16 }}>{d.emoji}</Text></LinearGradient>
                        <View style={[styles.rowBody, styles.rowBodyCenter, i < decks.length - 1 && styles.rowSep]}>
                          <View style={{ flex: 1 }}>
                            <Text style={styles.rowTitle} numberOfLines={1}>{d.title}</Text>
                            <Text style={styles.rowSub}>{t('classroom.cardCount', { n: count })}</Text>
                          </View>
                          <Ionicons name="share-outline" size={19} color={colors.primary} />
                        </View>
                      </Pressable>
                    );
                  })}
                </View>
              ))}
            {kind === 'note' && (notes.length === 0
              ? <Text style={styles.pickerEmpty}>{t('classroom.noNotes')}</Text>
              : (
                <View style={[styles.group, styles.raised, { marginHorizontal: 0 }]}>
                  {notes.map((n, i) => (
                    <Pressable key={n.id} onPress={() => onPickNote(n.id)}
                      style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.surfaceMuted }]}>
                      <LinearGradient colors={colors.tile} style={styles.rowIcon}>
                        <Ionicons name="document-text-outline" size={19} color={colors.primary} />
                      </LinearGradient>
                      <View style={[styles.rowBody, styles.rowBodyCenter, i < notes.length - 1 && styles.rowSep]}>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.rowTitle} numberOfLines={1}>{n.title || t('classroom.untitled')}</Text>
                          <Text style={styles.rowSub} numberOfLines={1}>{n.body.slice(0, 50)}</Text>
                        </View>
                        <Ionicons name="share-outline" size={19} color={colors.primary} />
                      </View>
                    </Pressable>
                  ))}
                </View>
              ))}
          </ScrollView>
          <Button title={t('common.close')} variant="secondary" onPress={onClose} style={{ marginTop: 12 }} />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  raised: { backgroundColor: colors.surface, borderWidth: 0.5, borderColor: colors.edge, ...shadow.card },
  navBar: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 8, paddingRight: 16, minHeight: 50, paddingTop: 4, paddingBottom: 4 },
  backBtn: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  iconBtn: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  roomHead: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16 },
  roomIcon: { width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center', borderWidth: 0.5, borderColor: colors.edge, ...shadow.soft },
  hTitle: { fontSize: 22, fontWeight: '700', color: colors.text, letterSpacing: -0.4 },
  hStatus: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 1 },
  hDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.primary },
  hStatusText: { fontSize: 13, color: colors.textMuted },

  seg: { flexDirection: 'row', gap: 2, padding: 3, borderRadius: 12, backgroundColor: colors.bgAlt, marginHorizontal: 16, marginTop: 14 },
  segBtn: { flex: 1, height: 32, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  segBtnOn: { backgroundColor: colors.surface, ...shadow.soft },
  segText: { fontSize: 14, fontWeight: '600', color: colors.textMuted },
  segTextOn: { color: colors.text },

  group: { marginHorizontal: 16, borderRadius: 16, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, paddingLeft: 14 },
  rowIcon: { width: 30, height: 30, borderRadius: 9, alignItems: 'center', justifyContent: 'center', borderWidth: 0.5, borderColor: colors.edge, ...shadow.soft },
  rowBody: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, paddingRight: 12, paddingVertical: 10, minHeight: 56 },
  rowBodyCenter: { alignSelf: 'stretch' },
  rowSep: { borderBottomWidth: 0.5, borderBottomColor: colors.border },
  rowTitle: { fontSize: 17, color: colors.text, letterSpacing: -0.4 },
  rowSub: { fontSize: 13, color: colors.textMuted, marginTop: 1 },
  rowPreview: { fontSize: 13, color: colors.textMuted, marginTop: 4, lineHeight: 18 },
  moreBtn: { width: 28, height: 28, alignItems: 'center', justifyContent: 'center' },

  modHint: { fontSize: 13, color: colors.textMuted, textAlign: 'center', marginHorizontal: 30, marginTop: 4, marginBottom: 4, lineHeight: 18 },
  systemMsg: { fontSize: 13, color: colors.textMuted, textAlign: 'center', marginVertical: 8 },
  bubble: { maxWidth: '80%', paddingVertical: 10, paddingHorizontal: 14, borderRadius: 20, marginVertical: 5, marginHorizontal: 16 },
  bubbleMeWrap: { alignSelf: 'flex-end', maxWidth: '80%', marginHorizontal: 16, marginVertical: 5 },
  bubbleMe: { maxWidth: '100%', marginHorizontal: 0, marginVertical: 0, borderBottomRightRadius: 6 },
  bubbleOther: { alignSelf: 'flex-start', borderBottomLeftRadius: 6 },
  msgAuthor: { fontSize: 12, fontWeight: '600', color: colors.primary, marginBottom: 2 },
  msgText: { fontSize: 16, color: colors.text, lineHeight: 22, letterSpacing: -0.2 },

  composer: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingTop: 8, paddingBottom: 12, backgroundColor: colors.bg },
  composerInput: { flex: 1, minWidth: 0, backgroundColor: colors.bgAlt, borderRadius: 22, paddingHorizontal: 16, paddingVertical: 11, fontSize: 16, color: colors.text },
  sendBtn: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },

  menuBackdrop: { flex: 1 },
  menuSheet: { position: 'absolute', top: 52, right: 14, backgroundColor: colors.surface, borderRadius: 14, borderWidth: 0.5, borderColor: colors.edge, minWidth: 220, overflow: 'hidden', ...shadow.card },
  menuItem: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 12, paddingHorizontal: 16 },
  menuText: { fontSize: 17, color: colors.text },
  menuRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingLeft: 14, minHeight: 46 },
  menuRowBody: { flex: 1, alignSelf: 'stretch', justifyContent: 'center', paddingRight: 14, minHeight: 46 },
  menuRowText: { fontSize: 17, color: colors.text, letterSpacing: -0.4 },

  reasonRow: { paddingLeft: 16 },
  reasonBody: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 46, paddingRight: 14 },
  reasonText: { fontSize: 17, color: colors.text, flex: 1, letterSpacing: -0.4 },
  radio: { width: 24, height: 24, borderRadius: 12, backgroundColor: colors.bgAlt, alignItems: 'center', justifyContent: 'center' },
  radioOn: { backgroundColor: colors.primary },
  radioDot: { width: 9, height: 9, borderRadius: 5, backgroundColor: colors.onPrimary },
  modErr: { color: colors.danger, fontSize: 13, marginTop: 10, fontWeight: '600', textAlign: 'center' },

  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'center', padding: 28 },
  dialog: { backgroundColor: colors.surface, borderRadius: 22, paddingTop: 20, paddingHorizontal: 18, paddingBottom: 16, borderWidth: 0.5, borderColor: colors.edge, ...shadow.card },
  dialogTitle: { fontSize: 18, fontWeight: '700', color: colors.text, letterSpacing: -0.3, textAlign: 'center' },
  dialogSub: { fontSize: 15, color: colors.textMuted, marginTop: 6, marginBottom: 16, lineHeight: 21, textAlign: 'center' },
  dialogBtns: { gap: 8 },
  inviteCode: { backgroundColor: colors.bgAlt, borderRadius: 14, padding: 14, alignItems: 'center', marginBottom: 12 },
  inviteCodeText: { fontSize: 28, fontWeight: '600', letterSpacing: 6, color: colors.text },

  sheetBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'flex-end' },
  bottomSheet: { backgroundColor: colors.surface, borderTopLeftRadius: 26, borderTopRightRadius: 26, paddingHorizontal: 16, paddingTop: 8, paddingBottom: 32 },
  handle: { width: 36, height: 5, borderRadius: 3, backgroundColor: colors.borderStrong, alignSelf: 'center', marginBottom: 14 },
  sheetTitle: { fontSize: 20, fontWeight: '700', color: colors.text, letterSpacing: -0.3 },
  sheetSub: { fontSize: 15, color: colors.textMuted, marginTop: 6, lineHeight: 21 },
  pickerEmpty: { fontSize: 15, color: colors.textMuted, textAlign: 'center', paddingVertical: 20 },
});
