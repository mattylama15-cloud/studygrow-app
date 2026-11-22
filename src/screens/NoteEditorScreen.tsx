import React, { useEffect, useState } from 'react';
import {
  View, Text, StyleSheet, TextInput, ScrollView, Pressable,
  KeyboardAvoidingView, Platform, Alert, ActivityIndicator, Modal,
} from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { colors, font, radius, spacing, deckColors } from '../theme';
import { StackHeader, EmptyState, Button } from '../components/ui';
import { LoadingOverlay } from '../components/LoadingOverlay';
import { useApp } from '../state/AppContext';
import { useNav } from '../navigation/Navigator';
import { generateFlashcards, summarizeToNotes, AIError, resolveKey, extractTextFromImage, AI_CAPS } from '../ai/client';
import { pickImageDataUrl } from '../ai/ocr';
import { pickDocumentText, fileAddedMessage, fileErrorMessage } from '../files';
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

  // PDF / PowerPoint: text se přečte v zařízení a připojí na konec poznámky.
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
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <View style={styles.seg}>
            {(['text', 'summary'] as const).map((m) => (
              <Pressable key={m} onPress={() => setTab(m)} style={[styles.segItem, tab === m && styles.segItemOn]}>
                {m === 'summary' && <Ionicons name="sparkles" size={12} color={tab === m ? colors.primary : colors.textMuted} />}
                <Text style={[styles.segText, tab === m && styles.segTextOn]}>{tr(m === 'text' ? 'note.tab.text' : 'note.tab.summary')}</Text>
              </Pressable>
            ))}
          </View>
          <Pressable onPress={() => setMenuOpen(true)} hitSlop={8} style={styles.moreBtn} accessibilityLabel={tr('note.more')}>
            <Ionicons name="ellipsis-horizontal" size={20} color={colors.textMuted} />
          </Pressable>
        </View>
      } />
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: spacing.lg }} keyboardShouldPersistTaps="handled">
        {tab === 'text' ? (
          <>
            <View style={styles.savedRow}>
              <Ionicons name="cloud-done-outline" size={14} color={colors.textFaint} />
              <Text style={styles.savedText}>{tr('note.saved')} · {tr(countKey('note.words', words), { n: words })}</Text>
            </View>
            <TextInput value={title} onChangeText={onTitle} placeholder={tr('note.namePlaceholder')} placeholderTextColor={colors.textFaint} style={styles.title} />
            {files.length > 0 && (
              <View style={styles.fileRow}>
                {files.map((f, i) => (
                  <View key={i} style={[styles.fileChip, { backgroundColor: f.kind === 'pdf' ? colors.dangerSoft : colors.amberSoft }]}>
                    <Ionicons name={f.kind === 'pdf' ? 'document-text-outline' : 'easel-outline'} size={13} color={f.kind === 'pdf' ? colors.danger : '#EA580C'} />
                    <Text style={[styles.fileChipText, { color: f.kind === 'pdf' ? colors.danger : '#EA580C' }]} numberOfLines={1}>
                      {f.name} · {tr(countKey(f.kind === 'pdf' ? 'file.pages' : 'file.slides', f.count), { n: f.count })}
                    </Text>
                  </View>
                ))}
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
                <Ionicons name="sparkles-outline" size={14} color={colors.textFaint} />
                <Text style={styles.savedText}>{tr('note.summaryMeta', { date: new Date(note.summaryAt ?? note.updatedAt).toLocaleDateString(lang) })}</Text>
              </View>
            ) : null}
            <Text style={styles.title}>{title || tr('note.untitled')}</Text>
            {note.summary ? (
              <View style={{ marginTop: spacing.sm }}><Markdown text={note.summary} /></View>
            ) : (
              <View style={styles.emptySummary}>
                <View style={styles.emptyIcon}><Ionicons name="sparkles" size={22} color={colors.primary} /></View>
                <Text style={styles.emptyTitle}>{tr('note.summaryEmpty')}</Text>
                <Text style={styles.emptySub}>{tr('note.summaryEmptySub')}</Text>
                {AI_CAPS.summarize && <Button title={tr('note.tool.summarize')} icon="sparkles" onPress={makeSummary} style={{ marginTop: spacing.md, alignSelf: 'stretch' }} />}
              </View>
            )}
          </>
        )}
        {msg && (
          <View style={[styles.banner, msg.kind === 'err' ? styles.bErr : msg.kind === 'ok' ? styles.bOk : styles.bInfo]}>
            <Text style={styles.bannerText}>{msg.text}</Text>
          </View>
        )}
      </ScrollView>

      <LoadingOverlay visible={busy === 'file'} title={tr('loading.file')} subtitle={tr('loading.file.sub')} icon="document-text" />
      <LoadingOverlay
        visible={busy === 'cards'}
        title={tr('loading.aiCards')}
        subtitle={tr('loading.aiCards.sub')}
        icon="sparkles"
      />
      <LoadingOverlay
        visible={busy === 'summary'}
        title={tr('loading.aiSummary')}
        subtitle={tr('loading.aiSummary.sub')}
        icon="document-text"
      />
      <LoadingOverlay
        visible={busy === 'photo'}
        title={tr('loading.aiPhoto')}
        subtitle={tr('loading.aiPhoto.sub')}
        icon="camera"
      />

      {tab === 'text' ? (
        <View style={styles.toolbar}>
        <ToolButton icon="attach" muted label={tr('note.tool.photo')} active={busy === 'photo' || busy === 'file'} loading={busy === 'photo' || busy === 'file'} onPress={() => setPhotoChooserOpen(true)} />
        {AI_CAPS.flashcards && <ToolButton icon="sparkles" label={tr('note.tool.cards')} active={busy === 'cards'} loading={busy === 'cards'} onPress={() => makeCards()} />}
        {AI_CAPS.quiz && <ToolButton icon="help-circle" label={tr('note.tool.quiz')} onPress={() => {
          if (body.trim().length < 20) { flash('info', tr('note.needMoreTextQuiz')); return; }
          if (!resolveKey(state.settings.apiKey)) { flash('err', tr('ai.needKey')); return; }
          nav.push('Quiz', { source: body, title: title.trim() || tr('quizSetup.fromNoteTitle') });
        }} />}
        {AI_CAPS.summarize && <ToolButton icon="document-text" label={tr('note.tool.summarize')} active={busy === 'summary'} loading={busy === 'summary'} onPress={makeSummary} />}
        </View>
      ) : note.summary ? (
        <View style={styles.sumBar}>
          {AI_CAPS.summarize && <Button title={tr('note.regen')} icon="refresh" variant="secondary" small loading={busy === 'summary'} onPress={makeSummary} style={{ flex: 1 }} />}
          {AI_CAPS.flashcards && <Button title={tr('note.cardsFromSummary')} icon="albums" loading={busy === 'cards'} small onPress={() => makeCards(note.summary!)} style={{ flex: 1 }} />}
        </View>
      ) : null}

      {/* Foto chooser — Alert.alert nefunguje na webu */}
      <Modal visible={photoChooserOpen} transparent animationType="fade" onRequestClose={() => setPhotoChooserOpen(false)}>
        <Pressable style={styles.modalBg} onPress={() => setPhotoChooserOpen(false)}>
          <Pressable style={styles.sheet} onPress={(e) => e.stopPropagation()}>
            <Text style={styles.sheetTitle}>{tr('file.addFrom')}</Text>
            <Text style={styles.sheetSub}>{tr('file.addFromNote')}</Text>
            {AI_CAPS.vision && (<>
              <Button title={tr('photo.take')} icon="camera" onPress={() => runPhoto(true)} />
              <View style={{ height: 8 }} />
              <Button title={tr('photo.gallery')} icon="images" variant="secondary" onPress={() => runPhoto(false)} />
              <View style={{ height: 8 }} />
            </>)}
            <Button title={tr('file.option')} icon="document-text" variant="secondary" onPress={runFile} />
            <View style={{ height: 8 }} />
            <Button title={tr('record.option')} icon="mic" variant="secondary" onPress={() => {
              setPhotoChooserOpen(false);
              if (!resolveKey(state.settings.apiKey)) { flash('err', tr('record.needKey')); return; }
              nav.push('RecordLecture', { noteId: id });
            }} />
            <View style={{ height: 8 }} />
            <Button title={tr('common.cancel')} variant="ghost" onPress={() => setPhotoChooserOpen(false)} />
          </Pressable>
        </Pressable>
      </Modal>

      {/* Menu pod třemi tečkami */}
      <Modal visible={menuOpen} transparent animationType="fade" onRequestClose={() => setMenuOpen(false)}>
        <Pressable style={{ flex: 1 }} onPress={() => setMenuOpen(false)}>
          <View style={styles.menu}>
            <Pressable style={styles.menuItem} onPress={() => { setMenuOpen(false); setConfirmDeleteOpen(true); }}>
              <Ionicons name="trash-outline" size={18} color={colors.danger} />
              <Text style={[styles.menuText, { color: colors.danger }]}>{tr('note.menuDelete')}</Text>
            </Pressable>
          </View>
        </Pressable>
      </Modal>

      {/* Smazání — vlastní modal místo Alert.alert */}
      <Modal visible={confirmDeleteOpen} transparent animationType="fade" onRequestClose={() => setConfirmDeleteOpen(false)}>
        <Pressable style={styles.modalBg} onPress={() => setConfirmDeleteOpen(false)}>
          <Pressable style={styles.sheet} onPress={(e) => e.stopPropagation()}>
            <Text style={styles.sheetTitle}>{tr('note.deleteTitle')}</Text>
            <Text style={styles.sheetSub}>{tr('note.deleteSub')}</Text>
            <Button title={tr('common.delete')} icon="trash" variant="danger" onPress={() => { setConfirmDeleteOpen(false); deleteNote(id); nav.pop(); }} />
            <View style={{ height: 8 }} />
            <Button title={tr('common.cancel')} variant="ghost" onPress={() => setConfirmDeleteOpen(false)} />
          </Pressable>
        </Pressable>
      </Modal>

      {/* Hotovo – kartičky */}
      <Modal visible={!!doneDeck} transparent animationType="fade" onRequestClose={() => setDoneDeck(null)}>
        <Pressable style={styles.modalBg} onPress={() => setDoneDeck(null)}>
          <Pressable style={styles.sheet} onPress={(e) => e.stopPropagation()}>
            <Text style={styles.sheetTitle}>{tr('note.doneTitle')}</Text>
            <Text style={styles.sheetSub}>{tr('note.doneSub', { n: doneDeck?.count ?? 0 })}</Text>
            <Button title={tr('note.openDeck')} icon="albums" onPress={() => { const d = doneDeck; setDoneDeck(null); if (d) { nav.pop(); nav.push('DeckDetail', { deckId: d.id }); } }} />
            <View style={{ height: 8 }} />
            <Button title={tr('common.stay')} variant="ghost" onPress={() => setDoneDeck(null)} />
          </Pressable>
        </Pressable>
      </Modal>
    </KeyboardAvoidingView>
  );
}

function ToolButton({ icon, label, onPress, loading, active, muted }: {
  icon: keyof typeof Ionicons.glyphMap; label: string; onPress: () => void; loading?: boolean; active?: boolean; muted?: boolean;
}) {
  // Nástroje s AI jsou v barvě appky, „Přidat“ šedé (zezelená jen při práci).
  const tint = muted && !active && !loading ? colors.textMuted : colors.primary;
  return (
    <Pressable onPress={onPress} disabled={loading} style={[styles.toolBtn, { opacity: loading ? 0.6 : 1 }]}>
      {loading ? <ActivityIndicator color={tint} size="small" /> : <Ionicons name={icon} size={20} color={tint} />}
      <Text style={[styles.toolLabel, { color: tint }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 26, fontWeight: '700', color: colors.text, paddingVertical: 6, lineHeight: 32 },
  body: { fontSize: font.body, color: colors.text, lineHeight: 25, minHeight: 300, paddingTop: 8 },
  seg: { flexDirection: 'row', backgroundColor: colors.surfaceMuted, borderRadius: 10, padding: 2 },
  segItem: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 8 },
  segItemOn: { backgroundColor: colors.surface, borderWidth: 0.5, borderColor: colors.border },
  segText: { fontSize: font.small, fontWeight: '600', color: colors.textMuted },
  segTextOn: { color: colors.text },
  moreBtn: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  menu: { position: 'absolute', top: 58, right: spacing.md, minWidth: 190, backgroundColor: colors.surface, borderWidth: 0.5, borderColor: colors.border, borderRadius: radius.md, paddingVertical: 4 },
  menuItem: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 12 },
  menuText: { fontSize: font.body, fontWeight: '600' },
  savedRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginBottom: 2 },
  savedText: { color: colors.textFaint, fontSize: font.tiny, fontWeight: '600' },
  fileRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4, marginBottom: 4 },
  fileChip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 9, paddingVertical: 5, borderRadius: 8, maxWidth: '100%' },
  fileChipText: { fontSize: font.tiny, fontWeight: '600', flexShrink: 1 },
  sumBar: { flexDirection: 'row', gap: spacing.sm, marginHorizontal: spacing.md, marginBottom: spacing.md, marginTop: 4 },
  emptySummary: { alignItems: 'center', marginTop: spacing.xl, paddingHorizontal: spacing.md },
  emptyIcon: { width: 48, height: 48, borderRadius: 24, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center', marginBottom: spacing.md },
  emptyTitle: { fontSize: font.h3, fontWeight: '700', color: colors.text, textAlign: 'center' },
  emptySub: { fontSize: font.small, color: colors.textMuted, textAlign: 'center', marginTop: 4, lineHeight: 19 },
  toolbar: { flexDirection: 'row', marginHorizontal: spacing.md, marginBottom: spacing.md, marginTop: 4, borderWidth: 0.5, borderColor: colors.border, backgroundColor: colors.surface, borderRadius: 16, paddingVertical: 4 },
  toolBtn: { flex: 1, alignItems: 'center', gap: 3, paddingVertical: 8 },
  toolLabel: { fontSize: font.tiny, fontWeight: '700' },
  banner: { marginTop: spacing.md, padding: spacing.md, borderRadius: radius.md, borderWidth: 1 },
  bInfo: { backgroundColor: colors.amberSoft, borderColor: colors.amber },
  bErr: { backgroundColor: '#3a1212', borderColor: colors.danger },
  bOk: { backgroundColor: colors.primarySoft, borderColor: colors.primary },
  bannerText: { color: colors.text, fontSize: font.small, fontWeight: '600', lineHeight: 19 },
  modalBg: { flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'center', alignItems: 'center', padding: spacing.lg },
  sheet: { width: '100%', maxWidth: 420, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.accentLine, borderRadius: radius.xl, padding: spacing.lg, gap: 6 },
  sheetTitle: { fontSize: font.h3, fontWeight: '800', color: colors.text },
  sheetSub: { fontSize: font.small, color: colors.textMuted, marginBottom: spacing.md },
});
