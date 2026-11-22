import React, { useEffect, useRef, useState } from 'react';
import {
  View, Text, StyleSheet, Pressable, ScrollView, TextInput,
  KeyboardAvoidingView, Platform, ActivityIndicator, Image, Modal, Linking,
} from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import { colors, font, radius, spacing, shadow, gradients } from '../theme';
import { useApp, isUntitledChat } from '../state/AppContext';
import { useNav } from '../navigation/Navigator';
import { tutorReply, AIError, resolveKey, AI_CAPS } from '../ai/client';
import { pickImages } from '../ai/ocr';
import { pickDocumentText, fileErrorMessage, type ImportedFile } from '../files';

const countKey = (base: string, n: number) => `${base}${n === 1 ? 1 : n >= 2 && n <= 4 ? 2 : 5}`;
import { Markdown } from '../components/Markdown';
import { uid } from '../utils';
import { ChatMessage } from '../types';
import { findContext, buildContextBlock, buildFullContext } from '../rag';
import { useT } from '../i18n';
import { CreditsRing } from '../components/CreditsRing';
import { useCredits, remainingFraction, creditsKey } from '../credits';

// Předmětové dlaždice — klepnutí pošle chatbotu prompt, ať se zaměří na daný obor.
const SUBJECTS: { icon: keyof typeof Ionicons.glyphMap; color: string; nameKey: string; promptKey: string }[] = [
  { icon: 'language', color: '#EC6A8C', nameKey: 'tutor.subj.czech', promptKey: 'tutor.subjPrompt.czech' },
  { icon: 'calculator', color: '#5B9BEE', nameKey: 'tutor.subj.math', promptKey: 'tutor.subjPrompt.math' },
  { icon: 'magnet', color: '#B57BE0', nameKey: 'tutor.subj.physics', promptKey: 'tutor.subjPrompt.physics' },
  { icon: 'flask', color: '#2FB6A8', nameKey: 'tutor.subj.chemistry', promptKey: 'tutor.subjPrompt.chemistry' },
  { icon: 'globe', color: '#4CAF50', nameKey: 'tutor.subj.languages', promptKey: 'tutor.subjPrompt.languages' },
  { icon: 'book', color: '#E0982F', nameKey: 'tutor.subj.history', promptKey: 'tutor.subjPrompt.history' },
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
      updateChat(pendingId, { text: `⚠️ ${msg}`, pending: false });
    } finally {
      setSending(false);
      setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 50);
    }
  };

  const hasKey = !!resolveKey(state.settings.apiKey);

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={0}>
      {/* header */}
      <View style={styles.header}>
        <Pressable onPress={() => setHistoryOpen(true)} hitSlop={10} style={styles.menuBtn}>
          <Ionicons name="menu" size={26} color={colors.text} />
        </Pressable>
        <Text style={styles.headerTitle} numberOfLines={1}>{activeThread && isUntitledChat(activeThread.title) ? tr('tutor.newChat') : (activeThread?.title || tr('tutor.title'))}</Text>
        {credits && credits.plan !== 'free' && (
          <Pressable onPress={() => nav.push('Plan')} style={styles.creditsPill} accessibilityRole="button" accessibilityLabel={tr('credits.title')}>
            <CreditsRing size={18} stroke={2.5} fraction={remainingFraction(credits)} />
            <Text style={styles.creditsPillText}>{tr(creditsKey(credits.remaining), { n: credits.remaining })}</Text>
          </Pressable>
        )}
      </View>

      {/* AI disclaimer — pripominka, ze AI muze chybovat */}
      <View style={styles.disclaimer}>
        <Ionicons name="information-circle-outline" size={14} color={colors.textMuted} />
        <Text style={styles.disclaimerText}>{tr('tutor.disclaimer')}</Text>
      </View>

      <ScrollView ref={scrollRef} style={{ flex: 1 }} contentContainerStyle={{ padding: spacing.lg, gap: 12 }}
        onContentSizeChange={() => scrollRef.current?.scrollToEnd({ animated: true })}>
        {messages.length === 0 && subjectFocus ? (
          // Po výběru předmětu: rovnou v chatu, uprostřed nabídka akcí k tématu.
          (() => {
            const subj = SUBJECTS.find((s) => s.nameKey === subjectFocus)!;
            const actions: { icon: keyof typeof Ionicons.glyphMap; key: string }[] = [
              { icon: 'bulb-outline', key: 'tutor.act.explain' },
              { icon: 'create-outline', key: 'tutor.act.solve' },
              { icon: 'help-circle-outline', key: 'tutor.act.quiz' },
              { icon: 'camera-outline', key: 'tutor.act.photo' },
            ];
            return (
              <View style={styles.welcome}>
                <View style={[styles.focusHeroIcon, { backgroundColor: subj.color + '1f' }]}>
                  <Ionicons name={subj.icon} size={26} color={subj.color} />
                </View>
                <Text style={styles.welcomeTitle}>{tr('tutor.focusHero', { subject: tr(subj.nameKey) })}</Text>
                <Text style={styles.welcomeSub}>{tr('tutor.focusHeroSub')}</Text>
                <View style={{ gap: 8, marginTop: spacing.lg, alignSelf: 'stretch' }}>
                  {actions.map((a) => (
                    <Pressable
                      key={a.key}
                      onPress={() => a.key === 'tutor.act.photo' ? attach() : send(tr(a.key))}
                      style={styles.actionRow}
                    >
                      <Ionicons name={a.icon} size={17} color={subj.color} />
                      <Text style={styles.actionText}>{tr(a.key)}</Text>
                      <Ionicons name="arrow-forward" size={14} color={colors.textFaint} />
                    </Pressable>
                  ))}
                </View>
                <Pressable onPress={() => setSubjectFocus(null)} style={styles.focusClear} hitSlop={6}>
                  <Ionicons name="close" size={13} color={colors.textMuted} />
                  <Text style={styles.focusClearText}>{tr('tutor.focusClear')}</Text>
                </Pressable>
              </View>
            );
          })()
        ) : messages.length === 0 ? (
          <View style={styles.welcome}>
            <LinearGradient colors={gradients.ai as [string, string]} style={styles.welcomeAvatar}><Ionicons name="sparkles" size={28} color="#fff" /></LinearGradient>
            <Text style={styles.welcomeTitle}>{tr('tutor.welcomeTitle')}</Text>
            <Text style={styles.welcomeSub}>{tr('tutor.welcomeSub')}</Text>
            <View style={styles.subjGrid}>
              {SUBJECTS.map((s) => (
                <Pressable
                  key={s.nameKey}
                  onPress={() => setSubjectFocus(s.nameKey)}
                  style={styles.subjCard}
                >
                  <View style={[styles.subjIcon, { backgroundColor: s.color + '26' }]}>
                    <Ionicons name={s.icon} size={21} color={s.color} />
                  </View>
                  <View>
                    <Text style={styles.subjName}>{tr(s.nameKey)}</Text>
                    <Text style={styles.subjSub}>{tr('tutor.subjAsk')}</Text>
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
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: spacing.md }}>
            {attached.map((url, i) => (
              <View key={i} style={styles.attachItem}>
                <Image source={{ uri: url }} style={styles.attachThumb} resizeMode="cover" />
                <Pressable onPress={() => setAttached((prev) => prev.filter((_, idx) => idx !== i))} hitSlop={6} style={styles.attachRemove}>
                  <Ionicons name="close-circle" size={20} color={colors.text} />
                </Pressable>
              </View>
            ))}
          </ScrollView>
          <Text style={styles.attachHint}>{tr(attached.length > 1 ? 'tutor.attachHint.many' : 'tutor.attachHint.one', { n: attached.length })}</Text>
        </View>
      )}

      {pickError && (
        <View style={styles.pickErrBox}><Text style={styles.pickErrText}>⚠️ {pickError}</Text></View>
      )}

      {/* input */}
      {/* přiložený PDF / PowerPoint — karta souboru jako součást spodní lišty */}
      {doc && (
        <View style={styles.docWrap}>
          <View style={styles.docCard}>
            <View style={[styles.docIcon, { backgroundColor: doc.kind === 'pdf' ? colors.dangerSoft : colors.amberSoft }]}>
              <Ionicons name={doc.kind === 'pdf' ? 'document-text-outline' : 'easel-outline'} size={18} color={doc.kind === 'pdf' ? colors.danger : '#EA580C'} />
            </View>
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
      <View style={[styles.inputBar, doc && { borderTopWidth: 0 }]}>
        {AI_CAPS.vision && (
          <Pressable onPress={attach} disabled={attaching || attached.length >= 10}
            style={[styles.plusBtn, (attaching || attached.length >= 10) && { opacity: 0.5 }]}>
            {attaching ? <ActivityIndicator color={colors.accent} size="small" /> : <Ionicons name="add" size={24} color={colors.accent} />}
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
        <Pressable onPress={() => send(input)} disabled={(!input.trim() && attached.length === 0 && !doc) || sending}
          style={[styles.sendBtn, { opacity: (!input.trim() && attached.length === 0 && !doc) || sending ? 0.5 : 1 }]}>
          {sending ? <ActivityIndicator color="#fff" size="small" /> : <Ionicons name="arrow-up" size={20} color="#fff" />}
        </Pressable>
      </View>

      {/* attachment source chooser — custom sheet (Alert doesn't work on web) */}
      <Modal visible={chooserOpen} transparent animationType="fade" onRequestClose={() => setChooserOpen(false)}>
        <View style={styles.chooserBackdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setChooserOpen(false)} />
          <View style={styles.chooserSheet}>
            <View style={styles.chooserHandle} />
            <Text style={styles.chooserTitle}>{tr('tutor.attachTitle')} 📎</Text>
            <Pressable style={styles.chooserItem} onPress={() => chooseSource(true)}>
              <Ionicons name="camera-outline" size={22} color={colors.accent} />
              <Text style={styles.chooserItemText}>{tr('tutor.takePhoto')}</Text>
            </Pressable>
            <Pressable style={styles.chooserItem} onPress={() => chooseSource(false)}>
              <Ionicons name="image-outline" size={22} color={colors.accent} />
              <Text style={styles.chooserItemText}>{tr('tutor.fromGallery')}</Text>
            </Pressable>
            <Pressable style={styles.chooserItem} onPress={pickFile}>
              <Ionicons name="document-text-outline" size={22} color={colors.accent} />
              <Text style={styles.chooserItemText}>{tr('file.option')}</Text>
            </Pressable>
            <Pressable style={styles.chooserCancel} onPress={() => setChooserOpen(false)}>
              <Text style={styles.chooserCancelText}>{tr('common.cancel')}</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      {/* History drawer — list of past conversations */}
      <Modal visible={historyOpen} transparent animationType="slide" onRequestClose={() => setHistoryOpen(false)}>
        <View style={styles.histBg}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setHistoryOpen(false)} />
          <View style={styles.histPanel}>
            <View style={styles.histHeader}>
              <Text style={styles.histTitle}>{tr('tutor.history')}</Text>
              <Pressable hitSlop={8} onPress={() => setHistoryOpen(false)}>
                <Ionicons name="close" size={22} color={colors.text} />
              </Pressable>
            </View>
            <Pressable style={styles.newChatBtn} onPress={() => { newChatThread(); setHistoryOpen(false); setInput(''); setAttached([]); setSubjectFocus(null); }}>
              <Ionicons name="add" size={20} color="#fff" />
              <Text style={styles.newChatText}>{tr('tutor.newChat')}</Text>
            </Pressable>
            <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingVertical: 4 }}>
              {state.chatThreads.length === 0 ? (
                <Text style={styles.histEmpty}>{tr('tutor.noChats')}</Text>
              ) : (
                [...state.chatThreads].sort((a, b) => b.updatedAt - a.updatedAt).map((t) => {
                  const isActive = t.id === state.activeChatId;
                  const preview = t.messages.length === 0
                    ? tr('tutor.emptyChat')
                    : stripMarkdown(t.messages[t.messages.length - 1].text || '').slice(0, 70);
                  return (
                    <View key={t.id} style={[styles.threadRow, isActive && styles.threadRowActive]}>
                      <Pressable style={{ flex: 1 }} onPress={() => { switchChatThread(t.id); setHistoryOpen(false); setSubjectFocus(null); }}>
                        <Text style={styles.threadTitle} numberOfLines={1}>{isUntitledChat(t.title) ? tr('tutor.newChat') : t.title}</Text> 
                        <Text style={styles.threadPreview} numberOfLines={1}>{preview}</Text>
                      </Pressable>
                      <Pressable hitSlop={6} onPress={() => deleteChatThread(t.id)}>
                        <Ionicons name="trash-outline" size={17} color={colors.textFaint} />
                      </Pressable>
                    </View>
                  );
                })
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </KeyboardAvoidingView>
  );
}

function Bubble({ m }: { m: ChatMessage }) {
  const { t: tr, lang } = useT();
  const isUser = m.role === 'user';
  const [reported, setReported] = useState(false);
  if (m.pending) {
    return (
      <View style={[styles.bubble, styles.assistant]}>
        <Text style={styles.typing}>{tr('tutor.typing')}</Text>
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
    <View style={{ alignSelf: isUser ? 'flex-end' : 'flex-start', maxWidth: '85%' }}>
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
            ? <Text style={[styles.bubbleText, { color: '#fff' }]}>{m.text}</Text>
            : <Markdown text={m.text} />
        ) : null}
      </View>
      {!isUser && m.text ? (
        <Pressable onPress={openReport} hitSlop={6} style={styles.reportBtn}>
          <Ionicons name={reported ? 'checkmark-circle-outline' : 'flag-outline'} size={12} color={colors.textFaint} />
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
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: spacing.lg, paddingVertical: spacing.md, borderBottomWidth: 1, borderBottomColor: colors.border, backgroundColor: colors.surface },
  menuBtn: { padding: 4, marginLeft: -4 },
  focusHeroIcon: { width: 52, height: 52, borderRadius: 16, alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
  actionRow: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.surface, borderRadius: radius.md, padding: spacing.md, borderWidth: 1, borderColor: colors.border },
  actionText: { flex: 1, fontSize: font.small, color: colors.text, fontWeight: '600' },
  focusClear: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: spacing.lg, alignSelf: 'center' },
  focusClearText: { fontSize: font.tiny, color: colors.textMuted, fontWeight: '600' },
  creditsPill: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingLeft: 4, paddingRight: 10, paddingVertical: 3, borderRadius: radius.pill, borderWidth: 0.5, borderColor: colors.border, backgroundColor: colors.bg },
  creditsPillText: { fontSize: 12, color: colors.text, fontWeight: '500' },
  headerTitle: { flex: 1, fontSize: font.body, fontWeight: '800', color: colors.text, lineHeight: font.body + 8 },
  keyBanner: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.amberSoft, paddingHorizontal: spacing.lg, paddingVertical: 10 },
  keyBannerText: { color: '#92400E', fontSize: font.small, fontWeight: '600' },
  welcome: { alignItems: 'center', paddingTop: spacing.xxl },
  welcomeAvatar: { width: 64, height: 64, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', marginBottom: spacing.md },
  welcomeTitle: { fontSize: font.h3, fontWeight: '800', color: colors.text, textAlign: 'center' },
  welcomeSub: { fontSize: font.small, color: colors.textMuted, textAlign: 'center', marginTop: 4, maxWidth: 280 },
  disclaimer: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: spacing.lg, paddingVertical: 8, backgroundColor: colors.surfaceMuted, borderBottomWidth: 0.5, borderBottomColor: colors.border },
  disclaimerText: { flex: 1, fontSize: 11, color: colors.textMuted, fontWeight: '500' },
  suggestion: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: colors.surface, borderRadius: radius.md, padding: spacing.md, borderWidth: 1, borderColor: colors.border },
  suggestionText: { fontSize: font.small, color: colors.text, fontWeight: '600', flex: 1 },
  subjGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: spacing.lg, alignSelf: 'stretch' },
  subjCard: { width: '47.8%', flexGrow: 1, height: 116, backgroundColor: colors.surface, borderRadius: radius.lg, padding: spacing.lg, borderWidth: 1, borderColor: colors.border, justifyContent: 'space-between' },
  subjIcon: { width: 34, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  subjName: { fontSize: font.body, fontWeight: '800', color: colors.text },
  subjSub: { fontSize: font.tiny, color: colors.textMuted, marginTop: 1 },
  bubble: { maxWidth: '85%', padding: spacing.md, borderRadius: radius.lg },
  user: { backgroundColor: colors.accent, alignSelf: 'flex-end', borderBottomRightRadius: 4 },
  assistant: { backgroundColor: colors.surface, alignSelf: 'flex-start', borderBottomLeftRadius: 4, ...shadow.soft },
  reportBtn: { flexDirection: 'row', alignItems: 'center', gap: 3, marginTop: 4, marginLeft: 4, paddingVertical: 2, alignSelf: 'flex-start' },
  reportText: { fontSize: 10, color: colors.textFaint, fontWeight: '500' },
  bubbleText: { fontSize: font.body, color: colors.text, lineHeight: 22 },
  typing: { fontSize: font.body, color: colors.textFaint, fontStyle: 'italic' },
  inputBar: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: spacing.md, borderTopWidth: 1, borderTopColor: colors.border, backgroundColor: colors.surface },
  input: { flex: 1, minWidth: 0, height: 44, backgroundColor: colors.bgAlt, borderRadius: radius.pill, paddingHorizontal: 16, paddingVertical: 0, fontSize: font.body, color: colors.text },
  sendBtn: { width: 44, height: 44, borderRadius: radius.pill, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
  plusBtn: { width: 44, height: 44, borderRadius: radius.pill, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center' },
  docWrap: { backgroundColor: colors.surface, borderTopWidth: 1, borderTopColor: colors.border, paddingHorizontal: spacing.md, paddingTop: spacing.md },
  docCard: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.surfaceMuted, borderWidth: 0.5, borderColor: colors.border, borderRadius: radius.md, paddingHorizontal: 10, paddingVertical: 8 },
  docIcon: { width: 36, height: 36, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  docName: { fontSize: 13, fontWeight: '600', color: colors.text },
  docMeta: { fontSize: 12, color: colors.textMuted, marginTop: 1 },
  attachWrap: { backgroundColor: colors.surface, paddingTop: spacing.sm },
  attachItem: { width: 64, height: 64 },
  attachThumb: { width: 64, height: 64, borderRadius: 10, backgroundColor: colors.bgAlt },
  attachRemove: { position: 'absolute', top: -6, right: -6, backgroundColor: colors.surface, borderRadius: 10 },
  attachHint: { fontSize: font.tiny, color: colors.textMuted, fontWeight: '600', paddingHorizontal: spacing.md, paddingTop: 6 },
  bubbleImages: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 8 },
  bubbleImage: { width: 120, height: 120, borderRadius: 10 },
  chooserBackdrop: { flex: 1, backgroundColor: 'rgba(15,23,42,0.45)', justifyContent: 'flex-end' },
  chooserSheet: { backgroundColor: colors.surface, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, padding: spacing.lg, paddingBottom: spacing.xxl },
  chooserHandle: { width: 40, height: 4, borderRadius: 2, backgroundColor: colors.borderStrong, alignSelf: 'center', marginBottom: spacing.md },
  chooserTitle: { fontSize: font.h3, fontWeight: '800', color: colors.text, marginBottom: spacing.sm },
  chooserItem: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: colors.border },
  chooserItemText: { fontSize: font.body, fontWeight: '700', color: colors.text },
  chooserCancel: { paddingVertical: 14, alignItems: 'center', marginTop: spacing.sm },
  chooserCancelText: { fontSize: font.body, fontWeight: '700', color: colors.textMuted },
  pickErrBox: { marginHorizontal: spacing.lg, marginBottom: spacing.sm, padding: spacing.md, borderRadius: radius.md, backgroundColor: colors.amberSoft, borderWidth: 1, borderColor: colors.amber },
  pickErrText: { color: colors.text, fontSize: font.small, fontWeight: '600' },
  histBg: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', flexDirection: 'row' },
  histPanel: { width: '82%', maxWidth: 360, backgroundColor: colors.surface, paddingTop: 60, paddingHorizontal: spacing.lg, paddingBottom: spacing.lg, borderRightWidth: 1, borderRightColor: colors.border },
  histHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing.lg },
  // give the title generous line-height so čáry/diacritics (ě, š, í) don't get clipped on Android/web
  histTitle: { fontSize: font.h3, fontWeight: '800', color: colors.text, lineHeight: font.h3 + 12, includeFontPadding: true },
  newChatBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 14, borderRadius: radius.md, backgroundColor: colors.primary, marginBottom: spacing.md },
  newChatText: { color: '#fff', fontWeight: '800', fontSize: font.body, lineHeight: font.body + 6 },
  histEmpty: { textAlign: 'center', color: colors.textFaint, fontSize: font.small, marginTop: spacing.lg, fontWeight: '600', lineHeight: font.small + 8 },
  threadRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12, paddingHorizontal: 12, borderRadius: radius.md, marginBottom: 6 },
  threadRowActive: { backgroundColor: colors.primarySoft },
  threadTitle: { fontSize: font.small, fontWeight: '700', color: colors.text, lineHeight: font.small + 8 },
  threadPreview: { fontSize: font.tiny, color: colors.textMuted, marginTop: 3, lineHeight: font.tiny + 6 },
});
