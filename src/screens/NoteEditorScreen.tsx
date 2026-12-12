import React, { useEffect, useState } from 'react';
import {
  View, Text, StyleSheet, TextInput, ScrollView, Pressable,
  KeyboardAvoidingView, Platform, ActivityIndicator,
} from 'react-native';
import { Icon as Ionicons } from '../components/Icon';
import { colors, shadow, deckColors } from '../theme';
import { StackHeader, EmptyState, Button } from '../components/ui';
import { Sheet, Dialog, DotsMenu, ListGroup, ListRow, IconTile, HeaderButton, ui } from '../components/NotebookUI';
import { LoadingOverlay } from '../components/LoadingOverlay';
import { useApp } from '../state/AppContext';
import { useNav } from '../navigation/Navigator';
import { generateFlashcards, summarizeToNotes, AIError, resolveKey, extractTextFromImage, AI_CAPS } from '../ai/client';
import { pickImageDataUrl } from '../ai/ocr';
import { pickDocumentText, fileAddedMessage, fileErrorMessage, fileLength } from '../files';
import { Markdown } from '../components/Markdown';
import { useT } from '../i18n';
import type { Note, NoteFile } from '../types';

// Starší poznámky měly shrnutí přilepené na konci textu (oddělovač ──────────).
// Přesune ho do záložky Shrnutí a z textu odstraní značky Markdownu (#, **, `- `),
// protože text poznámky je teď vždy jen obyčejný upravitelný text.
const OLD_SUMMARY = /\n*──────────\n+✨[^\n]*\n+([\s\S]*)$/;
const stripMarkdown = (s: string) => s
  .replace(/^#{1,6}\s+/gm, '')
  .replace(/\*\*([^*\n]+)\*\*/g, '$1')
  .replace(/__([^_\n]+)__/g, '$1')
  .replace(/^(\s*)[-*]\s+/gm, '$1• ')
  .replace(/^\s*(---|\*\*\*)\s*$/gm, '');
function migrateNote(n?: Note): { body: string; summary?: string; changed: boolean } {
  if (!n) return { body: '', changed: false };
  let body = n.body || '';
  let summary = n.summary;
  const m = body.match(OLD_SUMMARY);
  if (m) {
    if (!summary) summary = m[1].trim();
    body = body.slice(0, m.index).trimEnd();
  }
  const clean = stripMarkdown(body);
  return { body: clean, summary, changed: clean !== n.body || summary !== n.summary };
}

// 1 / 2–4 / 5+ (čeština); ostatní jazyky mají pro 2 a 5 stejný text
const countKey = (base: string, n: number) => `${base}${n === 1 ? 1 : n >= 2 && n <= 4 ? 2 : 5}`;

export function NoteEditorScreen({ params }: { params?: Record<string, any> }) {
  const { state, updateNote, deleteNote, addDeck, addCards } = useApp();
  const nav = useNav();
  const { t: tr, lang } = useT();

  // The note is always created by the caller and passed by id.
  const id = params?.noteId as string;
  const note = state.notes.find((n) => n.id === id);

  const [title, setTitle] = useState(note?.title || '');
  const [migrated] = useState(() => migrateNote(note));
  const [body, setBody] = useState(migrated.body);
  const [busy, setBusy] = useState<null | 'cards' | 'summary' | 'photo' | 'file'>(null);
  // Záložky: Text (vždy upravitelný) a Shrnutí od AI (jen ke čtení).
  const [tab, setTab] = useState<'text' | 'summary'>('text');
  useEffect(() => {
    if (note && migrated.changed) updateNote(note.id, { body: migrated.body, summary: migrated.summary, summaryAt: note.summaryAt ?? (migrated.summary ? note.updatedAt : undefined) });
  }, []);
  const [msg, setMsg] = useState<{ kind: 'info' | 'err' | 'ok'; text: string } | null>(null);
  const [photoChooserOpen, setPhotoChooserOpen] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [doneDeck, setDoneDeck] = useState<{ id: string; count: number } | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [savedAt, setSavedAt] = useState<number | null>(null);
  // Pole pro text roste s obsahem, celá poznámka se posouvá jako jedna stránka (ne malé okno se svým posuvníkem).
  const [bodyH, setBodyH] = useState(0);

  const flash = (kind: 'info' | 'err' | 'ok', text: string) => {
    setMsg({ kind, text });
    setTimeout(() => setMsg((m) => (m && m.text === text ? null : m)), 4500);
  };

  if (!note) {
    return (
      <View style={{ flex: 1 }}>
        <StackHeader title={tr('note.title')} onBack={nav.pop} />
        <EmptyState icon="document-text-outline" title={tr('note.notFound')} />
      </View>
    );
  }

  const persist = (patch: Partial<Note>) => {
    updateNote(id, patch);
    setSavedAt(Date.now());
  };

  const onTitle = (t: string) => { setTitle(t); persist({ title: t }); };
  const onBody = (t: string) => { setBody(t); persist({ body: t }); };
  const files = note.files ?? [];
  const words = body.trim() ? body.trim().split(/\s+/).length : 0;

  // PDF / PowerPoint / Word: text se přečte v zařízení a připojí na konec poznámky.
  const runFile = async () => {
    setPhotoChooserOpen(false);
    setBusy('file');
    try {
      const f = await pickDocumentText();
      if (!f) return;
      // Text jde do poznámky, soubor se ukáže jako štítek pod názvem.
      const next = body.trim() ? `${body}\n\n${f.text}` : f.text;
      setBody(next);
      persist({ body: next, files: [...files, { name: f.name, kind: f.kind, count: f.count }] });
      flash(f.truncated ? 'info' : 'ok', fileAddedMessage(tr, f));
    } catch (e) {
      flash('err', fileErrorMessage(tr, e));
    } finally {
      setBusy(null);
    }
  };

  const runPhoto = async (useCamera: boolean) => {
    setPhotoChooserOpen(false);
    if (!resolveKey(state.settings.apiKey)) {
      flash('err', tr('note.needKeyPhoto'));
      return;
    }
    setBusy('photo');
    try {
      const url = await pickImageDataUrl(useCamera);
      if (!url) { setBusy(null); return; }
      const text = await extractTextFromImage(url, state.settings.apiKey);
      if (text && text.trim()) {
        const next = body.trim() ? `${body}\n${text.trim()}` : text.trim();
        setBody(next); persist({ body: next });
        flash('ok', tr('note.photoAdded'));
      } else flash('err', tr('photo.noText'));
    } catch (e: any) {
      flash('err', e instanceof AIError ? e.message : tr('photo.failed'));
    } finally {
      setBusy(null);
    }
  };

  const makeCards = async (source: string = body) => {
    if (source.trim().length < 20) { flash('info', tr('note.needMoreTextCards')); return; }
    if (!resolveKey(state.settings.apiKey)) { flash('err', tr('ai.needKey')); return; }
    setBusy('cards');
    try {
      const cards = await generateFlashcards(source, 10, state.settings.apiKey, state.settings.model);
      if (cards.length === 0) throw new AIError(tr('note.err.cards'));
      const color = deckColors[Math.floor(Math.random() * deckColors.length)];
      const deck = addDeck({ title: title.trim() || tr('note.deckFromNote'), subject: tr('notes.title'), emoji: '📝', color });
      addCards(deck.id, cards);
      setDoneDeck({ id: deck.id, count: cards.length });
    } catch (e: any) {
      flash('err', e instanceof AIError ? e.message : tr('note.err.generic'));
    } finally {
      setBusy(null);
    }
  };

  const makeSummary = async () => {
    if (body.trim().length < 20) { flash('info', tr('note.needMoreTextSummary')); return; }
    if (!resolveKey(state.settings.apiKey)) { flash('err', tr('ai.needKey')); return; }
    setBusy('summary');
    try {
      const summary = await summarizeToNotes(body, state.settings.apiKey, state.settings.model);
      persist({ summary: summary.trim(), summaryAt: Date.now() });
      setTab('summary');
      flash('ok', tr('note.summaryAdded'));
    } catch (e: any) {
      flash('err', e instanceof AIError ? e.message : tr('note.err.generic'));
    } finally {
      setBusy(null);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <StackHeader title="" onBack={nav.pop} right={
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <View style={styles.seg}>
            {(['text', 'summary'] as const).map((m) => (
              <Pressable key={m} onPress={() => setTab(m)} style={[styles.segItem, tab === m && styles.segItemOn]}
                accessibilityRole="tab" accessibilityState={{ selected: tab === m }}>
                <Text style={[styles.segText, tab === m && styles.segTextOn]} numberOfLines={1}>{tr(m === 'text' ? 'note.tab.text' : 'note.tab.summary')}</Text>
              </Pressable>
            ))}
          </View>
          <HeaderButton icon="ellipsis-horizontal" onPress={() => setMenuOpen(true)} label={tr('note.more')} />
        </View>
      } />
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 8, paddingBottom: 24 }} keyboardShouldPersistTaps="handled">
        {tab === 'text' ? (
          <>
            <View style={styles.savedRow}>
              <Ionicons name="cloud-done-outline" size={15} color={colors.textMuted} />
              <Text style={styles.savedText}>{tr('note.saved')} · {tr(countKey('note.words', words), { n: words })}</Text>
            </View>
            <TextInput value={title} onChangeText={onTitle} placeholder={tr('note.namePlaceholder')} placeholderTextColor={colors.textFaint} style={styles.title} />
            {files.length > 0 && (
              <View style={styles.fileRow}>
                {files.map((f, i) => {
                  const c = f.kind === 'pdf' ? colors.danger : f.kind === 'pptx' ? colors.amber : colors.primary;
                  return (
                    <View key={i} style={[styles.fileChip, { backgroundColor: f.kind === 'pdf' ? colors.dangerSoft : f.kind === 'pptx' ? colors.amberSoft : colors.primarySoft }]}>
                      <Ionicons name={f.kind === 'pptx' ? 'easel-outline' : 'document-text-outline'} size={13} color={c} />
                      <Text style={[styles.fileChipText, { color: c }]} numberOfLines={1}>
                        {f.name} · {fileLength(tr, f)}
                      </Text>
                    </View>
                  );
                })}
              </View>
            )}
            <TextInput value={body} onChangeText={onBody} placeholder={tr('note.bodyPlaceholder')} placeholderTextColor={colors.textFaint}
              style={[styles.body, { height: Math.max(300, bodyH) }]} multiline scrollEnabled={false} textAlignVertical="top"
              onContentSizeChange={(e) => setBodyH(Math.ceil(e.nativeEvent.contentSize.height))} />
          </>
        ) : (
          <>
            {note.summary ? (
              <View style={styles.savedRow}>
                <Ionicons name="flash-outline" size={15} color={colors.textMuted} />
                <Text style={styles.savedText}>{tr('note.summaryMeta', { date: new Date(note.summaryAt ?? note.updatedAt).toLocaleDateString(lang) })}</Text>
              </View>
            ) : null}
            <Text style={styles.title}>{title || tr('note.untitled')}</Text>
            {note.summary ? (
              <View style={{ marginTop: 8 }}><Markdown text={note.summary} /></View>
            ) : (
              <View style={styles.emptySummary}>
                <IconTile icon="document-text-outline" size={44} />
                <Text style={styles.emptyTitle}>{tr('note.summaryEmpty')}</Text>
                <Text style={styles.emptySub}>{tr('note.summaryEmptySub')}</Text>
                {AI_CAPS.summarize && <Button title={tr('note.tool.summarize')} icon="document-text" onPress={makeSummary} style={{ marginTop: 16, alignSelf: 'stretch' }} />}
              </View>
            )}
          </>
        )}
        {msg && (
          <View style={[styles.banner, msg.kind === 'err' ? styles.bErr : msg.kind === 'ok' ? styles.bOk : styles.bInfo]}>
            <Ionicons name={msg.kind === 'err' ? 'alert-circle' : msg.kind === 'ok' ? 'checkmark-circle' : 'information-circle'} size={20}
              color={msg.kind === 'err' ? colors.danger : msg.kind === 'ok' ? colors.primary : colors.amber} />
            <Text style={styles.bannerText}>{msg.text}</Text>
          </View>
        )}
      </ScrollView>

      <LoadingOverlay visible={busy === 'file'} title={tr('loading.file')} icon="document-text" />
      <LoadingOverlay visible={busy === 'cards'} title={tr('loading.aiCards')} icon="albums" />
      <LoadingOverlay visible={busy === 'summary'} title={tr('loading.aiSummary')} icon="document-text" />
      <LoadingOverlay visible={busy === 'photo'} title={tr('loading.aiPhoto')} icon="camera" />

      {tab === 'text' ? (
        <View style={[ui.raised, styles.toolbar]}>
          <ToolButton icon="attach" label={tr('note.tool.photo')} loading={busy === 'photo' || busy === 'file'} onPress={() => setPhotoChooserOpen(true)} />
          {AI_CAPS.flashcards && <ToolButton icon="albums-outline" label={tr('note.tool.cards')} loading={busy === 'cards'} onPress={() => makeCards()} />}
          {AI_CAPS.quiz && <ToolButton icon="help-circle-outline" label={tr('note.tool.quiz')} onPress={() => {
            if (body.trim().length < 20) { flash('info', tr('note.needMoreTextQuiz')); return; }
            if (!resolveKey(state.settings.apiKey)) { flash('err', tr('ai.needKey')); return; }
            nav.push('Quiz', { source: body, autoTitle: !title.trim(), title: title.trim() || tr('quizSetup.fromNoteTitle') });
          }} />}
          {AI_CAPS.summarize && <ToolButton icon="document-text-outline" label={tr('note.tool.summarize')} loading={busy === 'summary'} onPress={makeSummary} />}
        </View>
      ) : note.summary ? (
        <View style={styles.sumBar}>
          {AI_CAPS.summarize && <Button title={tr('note.regen')} variant="secondary" loading={busy === 'summary'} onPress={makeSummary} style={{ flex: 1 }} />}
          {AI_CAPS.flashcards && <Button title={tr('note.cardsFromSummary')} icon="albums" loading={busy === 'cards'} onPress={() => makeCards(note.summary!)} style={{ flex: 1 }} />}
        </View>
      ) : null}

      {/* Přidat z… — Alert.alert nefunguje na webu */}
      <Sheet visible={photoChooserOpen} onClose={() => setPhotoChooserOpen(false)} title={tr('file.addFrom')} sub={tr('file.addFromNote')}>
        <ListGroup style={{ marginHorizontal: 0 }}>
          {AI_CAPS.vision && <ListRow icon="camera-outline" title={tr('photo.take')} onPress={() => runPhoto(true)} />}
          {AI_CAPS.vision && <ListRow icon="images-outline" title={tr('photo.gallery')} onPress={() => runPhoto(false)} />}
          <ListRow icon="document-text-outline" title={tr('file.option')} onPress={runFile} />
          <ListRow icon="mic-outline" title={tr('record.option')} last onPress={() => {
            setPhotoChooserOpen(false);
            if (!resolveKey(state.settings.apiKey)) { flash('err', tr('record.needKey')); return; }
            nav.push('RecordLecture', { noteId: id });
          }} />
        </ListGroup>
        <Button title={tr('common.cancel')} variant="secondary" onPress={() => setPhotoChooserOpen(false)} style={{ marginTop: 12 }} />
      </Sheet>

      {/* Menu pod třemi tečkami */}
      <DotsMenu visible={menuOpen} onClose={() => setMenuOpen(false)} items={[
        { label: tr('note.menuDelete'), icon: 'trash-outline', danger: true, onPress: () => { setMenuOpen(false); setConfirmDeleteOpen(true); } },
      ]} />

      {/* Smazání — vlastní dialog místo Alert.alert */}
      <Dialog visible={confirmDeleteOpen} onClose={() => setConfirmDeleteOpen(false)} title={tr('note.deleteTitle')} sub={tr('note.deleteSub')}>
        <Button title={tr('common.delete')} variant="danger" onPress={() => { setConfirmDeleteOpen(false); deleteNote(id); nav.pop(); }} />
        <Button title={tr('common.cancel')} variant="secondary" onPress={() => setConfirmDeleteOpen(false)} />
      </Dialog>

      {/* Hotovo – kartičky */}
      <Dialog visible={!!doneDeck} onClose={() => setDoneDeck(null)} title={tr('note.doneTitle')} sub={tr('note.doneSub', { n: doneDeck?.count ?? 0 })}>
        <Button title={tr('note.openDeck')} onPress={() => { const d = doneDeck; setDoneDeck(null); if (d) { nav.pop(); nav.push('DeckDetail', { deckId: d.id }); } }} />
        <Button title={tr('common.stay')} variant="secondary" onPress={() => setDoneDeck(null)} />
      </Dialog>
    </KeyboardAvoidingView>
  );
}

// Akce ve spodní liště: zelená ikona a popisek pod ní.
function ToolButton({ icon, label, onPress, loading }: {
  icon: keyof typeof Ionicons.glyphMap; label: string; onPress: () => void; loading?: boolean;
}) {
  return (
    <Pressable onPress={onPress} disabled={loading} accessibilityRole="button" accessibilityLabel={label}
      style={({ pressed }) => [styles.toolBtn, { opacity: loading ? 0.6 : pressed ? 0.6 : 1 }]}>
      {loading ? <ActivityIndicator color={colors.primary} size="small" style={{ height: 22 }} /> : <Ionicons name={icon} size={22} color={colors.primary} />}
      <Text style={styles.toolLabel} numberOfLines={1}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 28, fontWeight: '700', color: colors.text, letterSpacing: -0.6, paddingVertical: 8, lineHeight: 34 },
  body: { fontSize: 17, color: colors.text, lineHeight: 25, minHeight: 300, paddingTop: 2 },
  seg: { flexDirection: 'row', width: 170, backgroundColor: colors.bgAlt, borderRadius: 12, padding: 3, gap: 2 },
  segItem: { flex: 1, height: 32, alignItems: 'center', justifyContent: 'center', borderRadius: 9, paddingHorizontal: 6 },
  segItemOn: { backgroundColor: colors.surface, ...shadow.soft },
  segText: { fontSize: 14, fontWeight: '600', color: colors.textMuted },
  segTextOn: { color: colors.text },
  savedRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  savedText: { color: colors.textMuted, fontSize: 13 },
  fileRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 2, marginBottom: 10 },
  fileChip: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 9, height: 24, borderRadius: 12, maxWidth: '100%' },
  fileChipText: { fontSize: 13, fontWeight: '600', flexShrink: 1 },
  sumBar: { flexDirection: 'row', gap: 10, marginHorizontal: 16, marginBottom: 16, marginTop: 6 },
  emptySummary: { alignItems: 'center', marginTop: 24, paddingHorizontal: 14 },
  emptyTitle: { fontSize: 19, fontWeight: '600', color: colors.text, textAlign: 'center', marginTop: 12, letterSpacing: -0.3 },
  emptySub: { fontSize: 15, color: colors.textMuted, textAlign: 'center', marginTop: 4, lineHeight: 21 },
  toolbar: { flexDirection: 'row', justifyContent: 'space-around', marginHorizontal: 16, marginBottom: 16, marginTop: 6, borderRadius: 22, paddingVertical: 8, paddingHorizontal: 4 },
  toolBtn: { flex: 1, alignItems: 'center', gap: 3, paddingVertical: 4 },
  toolLabel: { fontSize: 12, color: colors.primary },
  banner: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 12, paddingVertical: 11, paddingHorizontal: 14, borderRadius: 14 },
  bInfo: { backgroundColor: colors.amberSoft },
  bErr: { backgroundColor: colors.dangerSoft },
  bOk: { backgroundColor: colors.primarySoft },
  bannerText: { flex: 1, color: colors.text, fontSize: 14, lineHeight: 19 },
});
