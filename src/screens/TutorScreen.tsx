import React, { useEffect, useRef, useState } from 'react';
import { View, Text, StyleSheet, Pressable, ScrollView, TextInput, KeyboardAvoidingView, Platform, ActivityIndicator, Image, Linking } from 'react-native';
import { Modal } from '../components/Modal';
import { Icon as Ionicons } from '../components/Icon';
import { LinearGradient } from 'expo-linear-gradient';
import { colors, radius, spacing, shadow } from '../theme';
import { Button } from '../components/ui';
import { useApp, isUntitledChat } from '../state/AppContext';
import { useNav } from '../navigation/Navigator';
import { HorizontalScroll, useSwipeGuard } from '../navigation/swipe';
import { tutorReply, AIError, resolveKey, AI_CAPS } from '../ai/client';
import { pickImages } from '../ai/ocr';
import { pickDocumentText, fileErrorMessage, type ImportedFile } from '../files';

const countKey = (base: string, n: number) => `${base}${n === 1 ? 1 : n >= 2 && n <= 4 ? 2 : 5}`;
import { Markdown } from '../components/Markdown';
import { uid } from '../utils';
import { ChatMessage } from '../types';
import { findContext, buildContextBlock, buildFullContext } from '../rag';
import { useT } from '../i18n';
import { useCredits, creditsKey } from '../credits';

// Předmětové dlaždice — klepnutí pošle chatbotu prompt, ať se zaměří na daný obor.
// Jedna barva pro všechny (akcent appky), předměty rozliší jen ikona.
const SUBJECTS: { icon: keyof typeof Ionicons.glyphMap; nameKey: string; promptKey: string }[] = [
  { icon: 'text', nameKey: 'tutor.subj.czech', promptKey: 'tutor.subjPrompt.czech' },
  { icon: 'calculator', nameKey: 'tutor.subj.math', promptKey: 'tutor.subjPrompt.math' },
  { icon: 'magnet', nameKey: 'tutor.subj.physics', promptKey: 'tutor.subjPrompt.physics' },
  { icon: 'flask', nameKey: 'tutor.subj.chemistry', promptKey: 'tutor.subjPrompt.chemistry' },
  { icon: 'language', nameKey: 'tutor.subj.languages', promptKey: 'tutor.subjPrompt.languages' },
  { icon: 'book', nameKey: 'tutor.subj.history', promptKey: 'tutor.subjPrompt.history' },
];

export function TutorScreen() {
  const { state, addChat, updateChat, newChatThread, switchChatThread, deleteChatThread, renameChatThread } = useApp();
  const nav = useNav();
  const credits = useCredits();
  const { t: tr } = useT();
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [attached, setAttached] = useState<string[]>([]);
  const [attaching, setAttaching] = useState(false);
  // Skryté zaměření na předmět (na pozadí v kontextu, nezobrazuje se jako zpráva).
  const [subjectFocus, setSubjectFocus] = useState<string | null>(null);
  const inputRef = useRef<TextInput | null>(null);
  const [chooserOpen, setChooserOpen] = useState(false);
  const [pickError, setPickError] = useState<string | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const scrollRef = useRef<ScrollView>(null);
  const activeThread = state.chatThreads.find((t) => t.id === state.activeChatId);
  const messages = activeThread?.messages ?? [];

  // Při přepnutí / založení konverzace zrušíme zaměření na předmět — nová
  // konverzace vždy začíná výběrem předmětu, ne zděděným tématem.
  useEffect(() => { setSubjectFocus(null); }, [state.activeChatId]);

  const pick = async (useCamera: boolean) => {
    setAttaching(true);
    setPickError(null);
    try {
      const urls = await pickImages(useCamera);
      if (urls.length) setAttached((prev) => [...prev, ...urls].slice(0, 10));
    } catch (e: any) {
      const msg = e instanceof AIError ? e.message : tr('tutor.err.attach');
      setPickError(msg);
      setTimeout(() => setPickError(null), 4500);
    } finally {
      setAttaching(false);
    }
  };

  // Přiložený PDF / PowerPoint: text se posílá AI jako podklad, dokud ho uživatel neodebere.
  const [doc, setDoc] = useState<ImportedFile | null>(null);
  const pickFile = async () => {
    setChooserOpen(false);
    setAttaching(true);
    setPickError(null);
    try {
      const f = await pickDocumentText();
      if (f) setDoc(f);
    } catch (e) {
      setPickError(fileErrorMessage(tr, e));
      setTimeout(() => setPickError(null), 4500);
    } finally {
      setAttaching(false);
    }
  };

  // Soubor patří ke konverzaci — při přepnutí chatu se odebere.
  useEffect(() => { setDoc(null); }, [state.activeChatId]);
  useSwipeGuard({ blocked: !!input.trim() || attached.length > 0 || !!doc || attaching });

  const attach = () => setChooserOpen(true);
  const chooseSource = (useCamera: boolean) => { setChooserOpen(false); pick(useCamera); };

  const send = async (text: string) => {
    const content = text.trim();
    const imgs = attached;
    if ((!content && imgs.length === 0 && !doc) || sending) return;
    setInput('');
    setAttached([]);
    const userMsg: ChatMessage = { id: uid('m'), role: 'user', text: content || (doc && imgs.length === 0 ? tr('tutor.helpWithDoc', { name: doc.name }) : tr('tutor.helpWithAttachments')), ts: Date.now(), images: imgs.length ? imgs : undefined };
    const pendingId = uid('m');
    addChat(userMsg);
    addChat({ id: pendingId, role: 'assistant', text: '', ts: Date.now(), pending: true });
    setSending(true);
    setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 50);

    try {
      const history = [...messages, userMsg];
      // RAG: look at the latest user text and any short context from previous user turns.
      const ragQuery = content || (history.filter((m) => m.role === 'user').slice(-2).map((m) => m.text).join(' '));
      const hits = ragQuery ? findContext(state, ragQuery, 4) : [];
      // AI vidí ÚPLNĚ VŠECHNO: celkový přehled aplikace (balíčky, zkoušky, úkoly,
      // chyby, streak…) + relevantní úryvky z poznámek/kartiček k dané otázce.
      // Instrukci o jazyce přidává už samotný AI klient (viz ai/provider.ts).
      // Skryté zaměření na předmět (na pozadí, uživatel ho nevidí jako zprávu).
      const subj = SUBJECTS.find((s) => s.nameKey === subjectFocus);
      const focusBlock = subj ? '\n\n' + tr('tutor.subjFocusHint', { subject: tr(subj.nameKey) }) : '';
      // Text přiloženého souboru (zkrácený, ať se vejde do limitu AI).
      const docBlock = doc ? `\n\n${tr('tutor.docContext', { name: doc.name })}\n${doc.text.slice(0, 30000)}` : '';
      const ctx = buildFullContext(state) + buildContextBlock(hits) + focusBlock + docBlock;
      const reply = await tutorReply(history, state.settings.apiKey, state.settings.model, imgs, ctx);
      updateChat(pendingId, { text: reply, pending: false });
    } catch (e: any) {
      const msg = e instanceof AIError ? e.message : tr('tutor.err.generic');
      updateChat(pendingId, { text: msg, pending: false });
    } finally {
      setSending(false);
      setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 50);
    }
  };

  const hasKey = !!resolveKey(state.settings.apiKey);

  const canSend = !((!input.trim() && attached.length === 0 && !doc) || sending);
  const focusSubj = SUBJECTS.find((s) => s.nameKey === subjectFocus);

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={0}>
      {/* hlavička: historie vlevo, název uprostřed, kredity vpravo */}
      <View style={styles.header}>
        <View style={styles.headerSide}>
          <Pressable onPress={() => setHistoryOpen(true)} hitSlop={8} style={styles.iconBtn}
            accessibilityRole="button" accessibilityLabel={tr('tutor.history')}>
            <Ionicons name="list" size={20} color={colors.primary} />
          </Pressable>
        </View>
        <Text style={styles.headerTitle} numberOfLines={1}>{activeThread && isUntitledChat(activeThread.title) ? tr('tutor.newChat') : (activeThread?.title || tr('tutor.title'))}</Text>
        <View style={[styles.headerSide, { justifyContent: 'flex-end' }]}>
          {credits && credits.plan !== 'free' && (
            <Pressable onPress={() => nav.push('Plan')} style={styles.creditsPill} accessibilityRole="button"
              accessibilityLabel={`${tr('credits.title')}: ${tr(creditsKey(credits.remaining), { n: credits.remaining })}`}>
              <Ionicons name="flash" size={15} color={colors.primary} weight="fill" />
              <Text style={styles.creditsPillText}>{credits.remaining}</Text>
            </Pressable>
          )}
        </View>
      </View>

      {/* AI disclaimer — připomínka, že AI může chybovat */}
      <View style={styles.disclaimer}>
        <Ionicons name="information-circle-outline" size={15} color={colors.textMuted} />
        <Text style={styles.disclaimerText}>{tr('tutor.disclaimer')}</Text>
      </View>

      <ScrollView ref={scrollRef} style={{ flex: 1 }} contentContainerStyle={{ paddingVertical: 10, paddingBottom: 16 }}
        keyboardShouldPersistTaps="handled"
        onContentSizeChange={() => scrollRef.current?.scrollToEnd({ animated: true })}>
        {messages.length === 0 && focusSubj ? (
          // Po výběru předmětu: rovnou v chatu, uprostřed nabídka akcí k tématu.
          (() => {
            const actions: { icon: keyof typeof Ionicons.glyphMap; key: string }[] = [
              { icon: 'chatbubble-outline', key: 'tutor.act.explain' },
              { icon: 'checkmark-circle-outline', key: 'tutor.act.solve' },
              { icon: 'help-circle-outline', key: 'tutor.act.quiz' },
              { icon: 'camera-outline', key: 'tutor.act.photo' },
            ];
            return (
              <View>
                <View style={styles.welcome}>
                  <LinearGradient colors={colors.tile} style={styles.heroTile}>
                    <Ionicons name={focusSubj.icon} size={32} color={colors.primary} />
                  </LinearGradient>
                  <Text style={styles.welcomeTitle}>{tr('tutor.focusHero', { subject: tr(focusSubj.nameKey) })}</Text>
                </View>
                <View style={[styles.group, styles.raised, { marginTop: 18 }]}>
                  {actions.map((a, i) => (
                    <Pressable
                      key={a.key}
                      onPress={() => a.key === 'tutor.act.photo' ? attach() : send(tr(a.key))}
                      style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.surfaceMuted }]}
                      accessibilityRole="button"
                    >
                      <LinearGradient colors={colors.tile} style={styles.rowIcon}>
                        <Ionicons name={a.icon} size={19} color={colors.primary} />
                      </LinearGradient>
                      <View style={[styles.rowBody, i < actions.length - 1 && styles.rowSep]}>
                        <Text style={styles.rowTitle} numberOfLines={1}>{tr(a.key)}</Text>
                        <Ionicons name="chevron-forward" size={15} color={colors.textFaint} />
                      </View>
                    </Pressable>
                  ))}
                </View>
                <View style={{ alignItems: 'center', marginTop: 16 }}>
                  <Button title={tr('tutor.focusClear')} icon="close" variant="ghost" small onPress={() => setSubjectFocus(null)} />
                </View>
              </View>
            );
          })()
        ) : messages.length === 0 ? (
          <View>
            <View style={styles.welcome}>
              <LinearGradient colors={colors.tile} style={styles.heroTile}>
                <Ionicons name="chatbubble-outline" size={32} color={colors.primary} />
              </LinearGradient>
              <Text style={styles.welcomeTitle}>{tr('tutor.welcomeHelp')}</Text>
              <Text style={styles.welcomeSub}>{tr('tutor.welcomeHint')}</Text>
            </View>
            <View style={styles.subjGrid}>
              {SUBJECTS.map((s) => (
                <Pressable
                  key={s.nameKey}
                  onPress={() => setSubjectFocus(s.nameKey)}
                  style={({ pressed }) => [styles.subjCard, styles.raised, pressed && { opacity: 0.85 }]}
                  accessibilityRole="button"
                >
                  <Ionicons name={s.icon} size={24} color={colors.primary} />
                  <View>
                    <Text style={styles.subjName} numberOfLines={1}>{tr(s.nameKey)}</Text>
                    <Text style={styles.subjSub} numberOfLines={1}>{tr('tutor.subjAsk')}</Text>
                  </View>
                </Pressable>
              ))}
            </View>
          </View>
        ) : (
          messages.map((m) => <Bubble key={m.id} m={m} />)
        )}
      </ScrollView>

      {/* attachment preview (up to 10) */}
      {attached.length > 0 && (
        <View style={styles.attachWrap}>
          <HorizontalScroll contentContainerStyle={{ gap: 8, paddingHorizontal: 16 }}>
            {attached.map((url, i) => (
              <View key={i} style={styles.attachItem}>
                <Image source={{ uri: url }} style={styles.attachThumb} resizeMode="cover" />
                <Pressable onPress={() => setAttached((prev) => prev.filter((_, idx) => idx !== i))} hitSlop={6} style={styles.attachRemove}>
                  <Ionicons name="close-circle" size={20} color={colors.text} />
                </Pressable>
              </View>
            ))}
          </HorizontalScroll>
          <Text style={styles.attachHint}>{tr(attached.length > 1 ? 'tutor.attachHint.many' : 'tutor.attachHint.one', { n: attached.length })}</Text>
        </View>
      )}

      {pickError && (
        <View style={styles.pickErrBox}>
          <Ionicons name="alert-circle-outline" size={18} color={colors.amber} />
          <Text style={styles.pickErrText}>{pickError}</Text>
        </View>
      )}

      {/* přiložený PDF / PowerPoint — karta souboru nad polem zprávy */}
      {doc && (
        <View style={styles.docWrap}>
          <View style={[styles.docCard, styles.raised]}>
            <LinearGradient colors={colors.tile} style={styles.rowIcon}>
              <Ionicons name={doc.kind === 'pdf' ? 'document-text-outline' : 'easel-outline'} size={19} color={colors.primary} />
            </LinearGradient>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.docName} numberOfLines={1}>{doc.name}</Text>
              <Text style={styles.docMeta} numberOfLines={1}>
                {doc.kind === 'pdf' ? 'PDF' : 'PowerPoint'} · {tr(countKey(doc.kind === 'pdf' ? 'file.pages' : 'file.slides', doc.count), { n: doc.count })}
              </Text>
            </View>
            <Pressable onPress={() => setDoc(null)} hitSlop={10} accessibilityLabel={tr('common.delete')}>
              <Ionicons name="close" size={18} color={colors.textMuted} />
            </Pressable>
          </View>
        </View>
      )}

      {/* pole zprávy: příloha, vmáčknuté pole, kulaté zelené odeslat */}
      <View style={styles.inputBar}>
        {AI_CAPS.vision && (
          <Pressable onPress={attach} disabled={attaching || attached.length >= 10} accessibilityRole="button" accessibilityLabel={tr('tutor.attachTitle')}
            style={[(attaching || attached.length >= 10) && { opacity: 0.5 }]}>
            <LinearGradient colors={colors.tile} style={[styles.round, styles.raisedEdge]}>
              {attaching ? <ActivityIndicator color={colors.primary} size="small" /> : <Ionicons name="add" size={22} color={colors.primary} />}
            </LinearGradient>
          </Pressable>
        )}
        <TextInput
          ref={inputRef}
          value={input}
          onChangeText={setInput}
          placeholder={tr('tutor.placeholder')}
          placeholderTextColor={colors.textFaint}
          style={styles.input}
          onSubmitEditing={() => send(input)}
          returnKeyType="send"
        />
        <Pressable onPress={() => send(input)} disabled={!canSend} accessibilityRole="button"
          style={[styles.round, styles.sendBtn, { opacity: canSend ? 1 : 0.5 }]}>
          {sending ? <ActivityIndicator color={colors.onPrimary} size="small" /> : <Ionicons name="arrow-up" size={20} color={colors.onPrimary} weight="bold" />}
        </Pressable>
      </View>

      {/* attachment source chooser — custom sheet (Alert doesn't work on web) */}
      <Modal visible={chooserOpen} transparent animationType="fade" onRequestClose={() => setChooserOpen(false)}>
        <View style={styles.sheetBackdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setChooserOpen(false)} />
          <View style={styles.sheet}>
            <View style={styles.sheetHandle} />
            <Text style={styles.sheetTitle}>{tr('tutor.attachTitle')}</Text>
            <View style={[styles.group, styles.raised, { marginHorizontal: 0, marginTop: 12 }]}>
              <SheetRow icon="camera-outline" title={tr('tutor.takePhoto')} onPress={() => chooseSource(true)} />
              <SheetRow icon="image-outline" title={tr('tutor.fromGallery')} onPress={() => chooseSource(false)} />
              <SheetRow icon="document-text-outline" title={tr('file.option')} onPress={pickFile} last />
            </View>
            <Button title={tr('common.cancel')} variant="secondary" onPress={() => setChooserOpen(false)} style={{ marginTop: 12 }} />
          </View>
        </View>
      </Modal>

      {/* Historie konverzací — spodní panel */}
      <Modal visible={historyOpen} transparent animationType="slide" onRequestClose={() => setHistoryOpen(false)}>
        <View style={styles.sheetBackdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setHistoryOpen(false)} />
          <View style={[styles.sheet, { maxHeight: '85%' }]}>
            <View style={styles.sheetHandle} />
            <View style={styles.histHeader}>
              <Text style={styles.sheetTitle}>{tr('tutor.history')}</Text>
              <Pressable hitSlop={8} onPress={() => setHistoryOpen(false)} accessibilityLabel={tr('common.cancel')}>
                <Ionicons name="close" size={22} color={colors.textMuted} />
              </Pressable>
            </View>
            <Button title={tr('tutor.newChat')} icon="add" onPress={() => { newChatThread(); setHistoryOpen(false); setInput(''); setAttached([]); setSubjectFocus(null); }} style={{ marginTop: 12, marginBottom: 12 }} />
            <ScrollView style={{ flexGrow: 0 }} contentContainerStyle={{ paddingBottom: 4 }}>
              {state.chatThreads.length === 0 ? (
                <Text style={styles.histEmpty}>{tr('tutor.noChats')}</Text>
              ) : (
                <View style={[styles.group, styles.raised, { marginHorizontal: 0 }]}>
                  {[...state.chatThreads].sort((a, b) => b.updatedAt - a.updatedAt).map((t, i, arr) => {
                    const isActive = t.id === state.activeChatId;
                    const preview = t.messages.length === 0
                      ? tr('tutor.emptyChat')
                      : stripMarkdown(t.messages[t.messages.length - 1].text || '').slice(0, 70);
                    return (
                      <View key={t.id} style={styles.threadRow}>
                        <Pressable style={[styles.threadBody, i < arr.length - 1 && styles.rowSep]} onPress={() => { switchChatThread(t.id); setHistoryOpen(false); setSubjectFocus(null); }}>
                          <View style={{ flex: 1, minWidth: 0 }}>
                            <Text style={[styles.threadTitle, isActive && { color: colors.primary, fontWeight: '600' }]} numberOfLines={1}>{isUntitledChat(t.title) ? tr('tutor.newChat') : t.title}</Text>
                            <Text style={styles.threadPreview} numberOfLines={1}>{preview}</Text>
                          </View>
                          <Pressable hitSlop={8} onPress={() => deleteChatThread(t.id)} accessibilityLabel={tr('common.delete')}>
                            <Ionicons name="trash-outline" size={18} color={colors.textFaint} />
                          </Pressable>
                        </Pressable>
                      </View>
                    );
                  })}
                </View>
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </KeyboardAvoidingView>
  );
}

// Řádek v panelu: ikona v malé vystouplé dlaždici, název, šipka
function SheetRow({ icon, title, onPress, last }: { icon: string; title: string; onPress: () => void; last?: boolean }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.surfaceMuted }]}>
      <LinearGradient colors={colors.tile} style={styles.rowIcon}>
        <Ionicons name={icon} size={19} color={colors.primary} />
      </LinearGradient>
      <View style={[styles.rowBody, !last && styles.rowSep]}>
        <Text style={styles.rowTitle} numberOfLines={1}>{title}</Text>
        <Ionicons name="chevron-forward" size={15} color={colors.textFaint} />
      </View>
    </Pressable>
  );
}

function Bubble({ m }: { m: ChatMessage }) {
  const { t: tr } = useT();
  const isUser = m.role === 'user';
  const [reported, setReported] = useState(false);
  if (m.pending) {
    return (
      <View style={styles.bubbleWrap}>
        <View style={[styles.bubble, styles.assistant]}>
          <Text style={styles.typing}>{tr('tutor.typing')}</Text>
        </View>
      </View>
    );
  }
  const openReport = () => {
    // Prednastaveny e-mail na edusapiora@gmail.com s celym textem zpravy — uzivatel
    // muze pripsat, co je spatne, a odeslat. Lokalne oznacime jako reportovane.
    const subject = encodeURIComponent(tr('tutor.report.mailSubject'));
    const body = encodeURIComponent(`${tr('tutor.report.mailBody')}\n\n---\n${m.text}\n---`);
    Linking.openURL(`mailto:edusapiora@gmail.com?subject=${subject}&body=${body}`).catch(() => {});
    setReported(true);
  };
  return (
    <View style={[styles.bubbleWrap, { alignSelf: isUser ? 'flex-end' : 'flex-start' }]}>
      <View style={[styles.bubble, isUser ? styles.user : styles.assistant]} {...(!isUser ? { dataSet: { selectable: 'true' } } : {}) as any}>
        {m.images && m.images.length ? (
          <View style={styles.bubbleImages}>
            {m.images.map((url, i) => (
              <Image key={i} source={{ uri: url }} style={styles.bubbleImage} resizeMode="cover" />
            ))}
          </View>
        ) : null}
        {m.text ? (
          isUser
            ? <Text style={[styles.bubbleText, { color: colors.onPrimary }]}>{m.text}</Text>
            : <Markdown text={m.text} />
        ) : null}
      </View>
      {!isUser && m.text ? (
        <Pressable onPress={openReport} hitSlop={6} style={styles.reportBtn}>
          <Ionicons name={reported ? 'checkmark-circle-outline' : 'flag-outline'} size={13} color={colors.textMuted} />
          <Text style={styles.reportText}>{reported ? tr('tutor.report.done') : tr('tutor.report.btn')}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

// Plain text for TTS — strips Markdown so the synth doesn't say "hash hash".
function stripMarkdown(s: string): string {
  return s
    .replace(/```[\s\S]*?```/g, '')
    .replace(/`([^`]*)`/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/^#{1,6}\s*/gm, '')
    .replace(/^[-*]\s+/gm, '')
    .replace(/^\d+\.\s+/gm, '')
    .replace(/>\s?/g, '')
    .replace(/\n{3,}/g, '\n\n');
}

const styles = StyleSheet.create({
  raised: { backgroundColor: colors.surface, borderWidth: 0.5, borderColor: colors.edge, ...shadow.card },
  raisedEdge: { borderWidth: 0.5, borderColor: colors.edge, ...shadow.soft },

  // hlavička jako navigační lišta v iOS
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, minHeight: 50, paddingTop: 4, paddingBottom: 4 },
  headerSide: { minWidth: 76, flexDirection: 'row', alignItems: 'center' },
  headerTitle: { flex: 1, fontSize: 17, fontWeight: '600', color: colors.text, textAlign: 'center' },
  iconBtn: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface, borderWidth: 0.5, borderColor: colors.edge, ...shadow.soft },
  creditsPill: { flexDirection: 'row', alignItems: 'center', gap: 5, height: 30, paddingLeft: 9, paddingRight: 12, borderRadius: 15, backgroundColor: colors.surface, borderWidth: 0.5, borderColor: colors.edge, ...shadow.soft },
  creditsPillText: { fontSize: 15, fontWeight: '600', color: colors.text, fontVariant: ['tabular-nums'] },
  disclaimer: { flexDirection: 'row', alignItems: 'center', gap: 6, marginHorizontal: 18, marginTop: 2 },
  disclaimerText: { flex: 1, fontSize: 13, color: colors.textMuted },

  // uvítání
  welcome: { alignItems: 'center', paddingTop: 22, paddingHorizontal: 30 },
  heroTile: { width: 64, height: 64, borderRadius: 18, alignItems: 'center', justifyContent: 'center', marginBottom: 12, borderWidth: 0.5, borderColor: colors.edge, ...shadow.soft },
  welcomeTitle: { fontSize: 19, fontWeight: '600', color: colors.text, textAlign: 'center', letterSpacing: -0.3 },
  welcomeSub: { fontSize: 15, color: colors.textMuted, textAlign: 'center', marginTop: 4, lineHeight: 21 },
  subjGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 20, paddingHorizontal: 16 },
  subjCard: { width: '47%', flexGrow: 1, minHeight: 84, borderRadius: 16, paddingVertical: 12, paddingHorizontal: 14, justifyContent: 'space-between', gap: 8 },
  subjName: { fontSize: 16, fontWeight: '600', color: colors.text, letterSpacing: -0.3 },
  subjSub: { fontSize: 13, color: colors.textMuted, marginTop: 1 },

  // seznam (skupina = jedna karta)
  group: { marginHorizontal: 16, borderRadius: 16, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingLeft: 14, minHeight: 46 },
  rowIcon: { width: 30, height: 30, borderRadius: 9, alignItems: 'center', justifyContent: 'center', borderWidth: 0.5, borderColor: colors.edge, ...shadow.soft },
  rowBody: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'stretch', paddingRight: 14, minHeight: 46 },
  rowSep: { borderBottomWidth: 0.5, borderBottomColor: colors.border },
  rowTitle: { flex: 1, fontSize: 17, color: colors.text, letterSpacing: -0.4 },

  // bubliny
  bubbleWrap: { alignSelf: 'flex-start', maxWidth: '82%', marginHorizontal: 16, marginVertical: 5 },
  bubble: { paddingVertical: 10, paddingHorizontal: 14, borderRadius: 20 },
  user: { backgroundColor: colors.primary, borderBottomRightRadius: 6 },
  assistant: { alignSelf: 'flex-start', backgroundColor: colors.surface, borderBottomLeftRadius: 6, borderWidth: 0.5, borderColor: colors.edge, ...shadow.card },
  reportBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 5, marginLeft: 6, paddingVertical: 2, alignSelf: 'flex-start' },
  reportText: { fontSize: 13, color: colors.textMuted },
  bubbleText: { fontSize: 16, color: colors.text, lineHeight: 22, letterSpacing: -0.2 },
  typing: { fontSize: 16, color: colors.textMuted },
  bubbleImages: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 8 },
  bubbleImage: { width: 120, height: 120, borderRadius: 12 },

  // pole zprávy
  inputBar: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, paddingTop: 8, paddingBottom: 10, backgroundColor: colors.bg },
  input: { flex: 1, minWidth: 0, height: 44, backgroundColor: colors.bgAlt, borderRadius: 22, paddingHorizontal: 16, paddingVertical: 0, fontSize: 16, color: colors.text },
  round: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  sendBtn: { backgroundColor: colors.primary, ...shadow.glow },
  docWrap: { paddingHorizontal: 16, paddingTop: 8, backgroundColor: colors.bg },
  docCard: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 16, paddingHorizontal: 12, paddingVertical: 10 },
  docName: { fontSize: 15, fontWeight: '600', color: colors.text },
  docMeta: { fontSize: 13, color: colors.textMuted, marginTop: 1 },
  attachWrap: { backgroundColor: colors.bg, paddingTop: 8 },
  attachItem: { width: 64, height: 64 },
  attachThumb: { width: 64, height: 64, borderRadius: 12, backgroundColor: colors.bgAlt },
  attachRemove: { position: 'absolute', top: -6, right: -6, backgroundColor: colors.surface, borderRadius: 10 },
  attachHint: { fontSize: 13, color: colors.textMuted, paddingHorizontal: 16, paddingTop: 6 },
  pickErrBox: { flexDirection: 'row', alignItems: 'center', gap: 10, marginHorizontal: 16, marginBottom: 6, paddingVertical: 11, paddingHorizontal: 14, borderRadius: 14, backgroundColor: colors.amberSoft },
  pickErrText: { flex: 1, color: colors.text, fontSize: 14, lineHeight: 19 },

  // spodní panely
  sheetBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: colors.surface, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, paddingHorizontal: 16, paddingTop: 8, paddingBottom: 34 },
  sheetHandle: { width: 36, height: 5, borderRadius: 3, backgroundColor: colors.borderStrong, alignSelf: 'center', marginBottom: 10 },
  sheetTitle: { fontSize: 20, fontWeight: '700', color: colors.text, letterSpacing: -0.4, lineHeight: 26 },
  histHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  histEmpty: { textAlign: 'center', color: colors.textMuted, fontSize: 15, marginTop: spacing.md, lineHeight: 21 },
  threadRow: { paddingLeft: 14 },
  threadBody: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingRight: 14, paddingVertical: 9, minHeight: 56 },
  threadTitle: { fontSize: 17, color: colors.text, letterSpacing: -0.4 },
  threadPreview: { fontSize: 13, color: colors.textMuted, marginTop: 1 },
});
