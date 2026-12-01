import React, { useState } from 'react';
import { View, Text, StyleSheet, Pressable, ScrollView, TextInput, Modal, Image } from 'react-native';
import { LoadingOverlay } from '../components/LoadingOverlay';
import Ionicons from '@expo/vector-icons/Ionicons';
import { colors, font, radius, spacing } from '../theme';
import { Button, Card, ScreenScroll, StackHeader, SectionHeader, EmptyState } from '../components/ui';
import { useApp } from '../state/AppContext';
import { useNav } from '../navigation/Navigator';
import { extractTextFromImage, AIError, resolveKey, AI_CAPS } from '../ai/client';
import { pickImageDataUrls } from '../ai/ocr';
import { pickDocumentText, fileAddedMessage, fileErrorMessage, fileBlock } from '../files';
import { useT } from '../i18n';

type Source = { kind: 'text'; text: string } | { kind: 'note'; noteId: string } | { kind: 'deck'; deckId: string };

const COUNT_PRESETS = [5, 10, 15, 20] as const;

export function QuizSetupScreen({ params }: { params?: Record<string, any> }) {
  const { state } = useApp();
  const nav = useNav();
  const { t: tr } = useT();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [photoOpen, setPhotoOpen] = useState(false);
  const [photoStep, setPhotoStep] = useState<string | undefined>(undefined);
  const [previewUri, setPreviewUri] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ kind: 'err' | 'ok' | 'info'; text: string } | null>(null);
  // Hlavni body (nepovinne). Startujeme s jednim prazdnym radkem — uzivatel prida dalsi tlacitkem.
  const [bullets, setBullets] = useState<string[]>(['']);
  // Vybrany pocet otazek: buď preset (5/10/15/20) nebo 'custom' + cislo.
  const [count, setCount] = useState<number>(10);
  const [customOpen, setCustomOpen] = useState(false);      // je pouzita vlastni hodnota (chip zeleny)
  const [customCount, setCustomCount] = useState<string>('12');
  const [customModalOpen, setCustomModalOpen] = useState(false);
  const [customDraft, setCustomDraft] = useState('12');

  const addBullet = () => setBullets((b) => [...b, '']);
  const setBullet = (i: number, v: string) => setBullets((b) => b.map((x, k) => k === i ? v : x));
  const removeBullet = (i: number) => setBullets((b) => b.length > 1 ? b.filter((_, k) => k !== i) : ['']);
  const bulletsFocus = () => bullets.map((x) => x.trim()).filter(Boolean).map((x, i) => `${i + 1}. ${x}`).join('\n');
  const effectiveCount = customOpen ? Math.max(1, Math.min(50, parseInt(customCount) || 10)) : count;

  const flash = (kind: 'err' | 'ok' | 'info', t: string) => {
    setMsg({ kind, text: t });
    setTimeout(() => setMsg((m) => (m && m.text === t ? null : m)), 4500);
  };

  const runText = () => {
    const t = text.trim();
    if (t.length < 20) { flash('info', tr('quizSetup.needMoreText')); return; }
    if (!resolveKey(state.settings.apiKey)) { flash('err', tr('ai.needKey')); return; }
    nav.push('Quiz', { notebookId: params?.notebookId, source: t, title: tr('quizSetup.fromTextTitle'), count: effectiveCount, focus: bulletsFocus() });
  };

  const runNote = (noteId: string) => {
    const note = state.notes.find((n) => n.id === noteId);
    if (!note || note.body.trim().length < 20) { flash('info', tr('quizSetup.noteTooShort')); return; }
    if (!resolveKey(state.settings.apiKey)) { flash('err', tr('ai.needKey')); return; }
    nav.push('Quiz', { notebookId: params?.notebookId, source: note.body, title: note.title ? tr('quizSetup.namedTitle', { name: note.title }) : tr('quizSetup.fromNoteTitle'), count: effectiveCount, focus: bulletsFocus() });
  };

  const runDeck = (deckId: string) => {
    const cards = state.cards.filter((c) => c.deckId === deckId);
    if (cards.length < 4) { flash('info', tr('quizSetup.needFourCards')); return; }
    const deck = state.decks.find((d) => d.id === deckId);
    nav.push('Quiz', { notebookId: params?.notebookId, deckId, title: deck?.title || tr('quizSetup.fromDeckTitle') });
  };

  const [fileBusy, setFileBusy] = useState(false);
  const runFile = async () => {
    setPhotoOpen(false);
    setFileBusy(true);
    try {
      const f = await pickDocumentText();
      if (!f) return;
      setText((prev) => (prev.trim() ? prev + '\n\n' + fileBlock(f) : fileBlock(f)));
      flash(f.truncated ? 'info' : 'ok', fileAddedMessage(tr, f));
    } catch (e) {
      flash('err', fileErrorMessage(tr, e));
    } finally {
      setFileBusy(false);
    }
  };

  const runPhoto = async (useCamera: boolean) => {
    setPhotoOpen(false);
    if (!resolveKey(state.settings.apiKey)) { flash('err', tr('ai.needKey')); return; }
    setBusy(true);
    try {
      const urls = await pickImageDataUrls(useCamera);
      if (!urls.length) { setBusy(false); return; }
      setPreviewUri(urls[0]);
      // Fotky se čtou postupně a text každé se připojí za předchozí.
      let added = 0;
      for (let i = 0; i < urls.length; i++) {
        if (urls.length > 1) setPhotoStep(`${i + 1} / ${urls.length}`);
        const out = await extractTextFromImage(urls[i], state.settings.apiKey);
        const clean = (out || '').trim();
        if (!clean) continue;
        added++;
        setText((prev) => (prev.trim() ? prev + '\n\n' + clean : clean));
      }
      if (!added) { flash('err', tr('photo.noText')); return; }
      flash('ok', tr('quizSetup.photoTextAdded'));
    } catch (e: any) {
      flash('err', e instanceof AIError ? e.message : tr('photo.failed'));
    } finally {
      setBusy(false);
      setPhotoStep(undefined);
    }
  };

  return (
    <View style={{ flex: 1 }}>
      <StackHeader
        title={tr('quizSetup.title')}
        onBack={nav.pop}
        right={
          <Pressable
            onPress={() => nav.push('SavedQuizzes')}
            hitSlop={8}
            style={{ width: 40, height: 40, borderRadius: 20, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center', position: 'relative' }}
          >
            <Ionicons name="list" size={18} color={colors.text} />
            {state.savedQuizzes.length > 0 && (
              <View style={{ position: 'absolute', top: -3, right: -3, backgroundColor: colors.primary, minWidth: 16, height: 16, borderRadius: 8, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 3 }}>
                <Text style={{ color: '#fff', fontSize: 9, fontWeight: '700' }}>{state.savedQuizzes.length}</Text>
              </View>
            )}
          </Pressable>
        }
      />
      <ScreenScroll>
        <View style={styles.hero}>
          <View style={styles.heroIcon}><Ionicons name="help-circle-outline" size={30} color={colors.textFaint} /></View>
          <Text style={styles.heroTitle}>{tr('quizSetup.heroTitle')}</Text>
        </View>

        {AI_CAPS.quiz && (
          <Pressable onPress={() => nav.push('QuickCheck')} style={styles.quickCard} accessibilityRole="button">
            <View style={styles.quickIcon}><Ionicons name="flash" size={20} color={colors.primary} /></View>
            <View style={{ flex: 1 }}>
              <Text style={styles.quickTitle}>{tr('quickCheck.entryTitle')}</Text>
              <Text style={styles.quickSub}>{tr('quickCheck.entrySub')}</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.textFaint} />
          </Pressable>
        )}

        {AI_CAPS.quiz && (<>
        <SectionHeader title={tr('quizSetup.ownTextOrPhoto')} />
        <Card>
          <TextInput
            value={text}
            onChangeText={setText}
            multiline
            placeholder={tr('quizSetup.textPlaceholder')}
            placeholderTextColor={colors.textFaint}
            style={styles.input}
            textAlignVertical="top"
          />
          <Button title={tr('quizSetup.photoOrGallery')} icon="attach" variant="secondary" small loading={busy || fileBusy} onPress={() => setPhotoOpen(true)} style={{ marginTop: spacing.sm }} />
        </Card>

        {/* Hlavni body (nepovinne) — ocislovany seznam radku, uzivatel prida "+" */}
        <SectionHeader title={tr('quizSetup.mainPoints')} />
        <Text style={styles.helpText}>{tr('quizSetup.mainPointsHelp')}</Text>
        <Card style={{ padding: 6, paddingHorizontal: 12 }}>
          {bullets.map((b, i) => (
            <View key={i} style={styles.bulletRow}>
              <View style={styles.bulletNo}><Text style={styles.bulletNoText}>{i + 1}</Text></View>
              <TextInput
                value={b}
                onChangeText={(v) => setBullet(i, v)}
                placeholder={tr('quizSetup.bulletPlaceholder')}
                placeholderTextColor={colors.textFaint}
                style={styles.bulletInput}
              />
              {(bullets.length > 1 || b.trim().length > 0) && (
                <Pressable onPress={() => removeBullet(i)} hitSlop={8}>
                  <Ionicons name="close" size={16} color={colors.textFaint} />
                </Pressable>
              )}
            </View>
          ))}
          <Pressable onPress={addBullet} style={styles.addBtnRow}>
            <Ionicons name="add" size={16} color={colors.primary} />
            <Text style={styles.addBtnText}>{tr('quizSetup.addBullet')}</Text>
          </Pressable>
        </Card>

        {/* Pocet otazek — chipy 5/10/15/20 + Vlastni */}
        <SectionHeader title={tr('quizSetup.howMany')} />
        <View style={styles.chipsRow}>
          {COUNT_PRESETS.map((n) => {
            const active = !customOpen && count === n;
            return (
              <Pressable key={n} onPress={() => { setCustomOpen(false); setCount(n); }} style={[styles.chip, active && styles.chipActive]}>
                <Text style={[styles.chipText, active && styles.chipTextActive]}>{n}</Text>
              </Pressable>
            );
          })}
          <Pressable
            onPress={() => { setCustomDraft(customCount); setCustomModalOpen(true); }}
            style={[styles.chip, styles.chipDashed, customOpen && styles.chipActive]}
          >
            <Text style={[styles.chipText, customOpen && styles.chipTextActive]}>
              {customOpen ? customCount : tr('quizSetup.custom')}
            </Text>
          </Pressable>
        </View>

        <Button title={tr('quizSetup.create')} icon="sparkles" onPress={runText} disabled={text.trim().length < 20} style={{ marginTop: spacing.lg }} />
        </>)}

        {AI_CAPS.quiz && state.notes.length > 0 && (
          <>
            <SectionHeader title={tr('quizSetup.fromNotes')} />
            {state.notes.slice(0, 8).map((n) => (
              <Card key={n.id} style={{ marginBottom: 8 }} onPress={() => runNote(n.id)}>
                <View style={styles.row}>
                  <View style={styles.noteIcon}><Ionicons name="document-text-outline" size={18} color={colors.accent} /></View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.rowTitle} numberOfLines={1}>{n.title || tr('note.untitled')}</Text>
                    <Text style={styles.rowSub}>{tr('quizSetup.words', { n: Math.max(1, n.body.split(/\s+/).length) })}</Text>
                  </View>
                  <Ionicons name="chevron-forward" size={18} color={colors.textFaint} />
                </View>
              </Card>
            ))}
          </>
        )}

        {state.decks.length > 0 && (
          <>
            <SectionHeader title={tr('quizSetup.fromDeck')} />
            {state.decks.map((d) => {
              const count = state.cards.filter((c) => c.deckId === d.id).length;
              return (
                <Card key={d.id} style={{ marginBottom: 8 }} onPress={() => runDeck(d.id)}>
                  <View style={styles.row}>
                    <View style={[styles.deckIcon, { backgroundColor: d.color + '22' }]}><Text style={{ fontSize: 18 }}>{d.emoji}</Text></View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.rowTitle} numberOfLines={1}>{d.title}</Text>
                      <Text style={styles.rowSub}>{tr(count === 1 ? 'quizSetup.cards.one' : count < 5 ? 'quizSetup.cards.few' : 'quizSetup.cards.many', { n: count })}{d.subject ? ` · ${d.subject}` : ''}</Text>
                    </View>
                    <Ionicons name="chevron-forward" size={18} color={colors.textFaint} />
                  </View>
                </Card>
              );
            })}
          </>
        )}

        {state.notes.length === 0 && state.decks.length === 0 && (
          <View style={{ marginTop: spacing.lg }}>
            <EmptyState icon="albums-outline" title={tr('quizSetup.empty')} subtitle={tr('quizSetup.emptySub')} />
          </View>
        )}

        {msg && (
          <View style={[styles.banner, msg.kind === 'err' ? styles.bErr : msg.kind === 'ok' ? styles.bOk : styles.bInfo]}>
            <Text style={styles.bannerText}>{msg.text}</Text>
          </View>
        )}
      </ScreenScroll>

      <Modal visible={photoOpen} transparent animationType="fade" onRequestClose={() => setPhotoOpen(false)}>
        <Pressable style={styles.modalBg} onPress={() => setPhotoOpen(false)}>
          <Pressable style={styles.sheet} onPress={(e) => e.stopPropagation()}>
            <Text style={styles.sheetTitle}>{tr('file.addFrom')}</Text>
            <Text style={styles.sheetSub}>{tr('file.addFromQuiz')}</Text>
            {AI_CAPS.vision && (<>
              <Button title={tr('photo.take')} icon="camera" onPress={() => runPhoto(true)} />
              <View style={{ height: 8 }} />
              <Button title={tr('photo.gallery')} icon="images" variant="secondary" onPress={() => runPhoto(false)} />
              <View style={{ height: 8 }} />
            </>)}
            <Button title={tr('file.option')} icon="document-text" variant="secondary" onPress={runFile} />
            <View style={{ height: 8 }} />
            <Button title={tr('common.cancel')} variant="ghost" onPress={() => setPhotoOpen(false)} />
          </Pressable>
        </Pressable>
      </Modal>

      <LoadingOverlay
        visible={busy}
        title={tr('loading.aiPhoto')}
        subtitle={photoStep}
        icon="camera"
      />

      {/* Vlastni pocet otazek — maly modal 1-100 s tlacitkem Ulozit */}
      <Modal visible={customModalOpen} transparent animationType="fade" onRequestClose={() => setCustomModalOpen(false)}>
        <Pressable style={styles.modalBg} onPress={() => setCustomModalOpen(false)}>
          <Pressable style={styles.customSheet} onPress={(e) => e.stopPropagation()}>
            <Text style={styles.sheetTitle}>{tr('quizSetup.howManyLabel')}</Text>
            <Text style={styles.sheetSub}>{tr('quizSetup.customRange')}</Text>
            <TextInput
              value={customDraft}
              onChangeText={(v) => setCustomDraft(v.replace(/[^0-9]/g, '').slice(0, 3))}
              keyboardType="number-pad"
              maxLength={3}
              autoFocus
              style={styles.customBigInput}
            />
            <View style={{ flexDirection: 'row', gap: 10, marginTop: spacing.md }}>
              <Button title={tr('common.cancel')} variant="secondary" onPress={() => setCustomModalOpen(false)} style={{ flex: 1 }} />
              <Button
                title={tr('common.save')}
                icon="checkmark"
                onPress={() => {
                  const n = Math.max(1, Math.min(100, parseInt(customDraft) || 1));
                  setCustomCount(String(n));
                  setCustomOpen(true);
                  setCustomModalOpen(false);
                }}
                style={{ flex: 1 }}
              />
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  quickCard: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.primary, borderRadius: radius.lg, padding: spacing.md, marginBottom: spacing.md },
  quickIcon: { width: 38, height: 38, borderRadius: 10, backgroundColor: colors.iconTint, alignItems: 'center', justifyContent: 'center' },
  quickTitle: { fontSize: font.body, fontWeight: '700', color: colors.text },
  quickSub: { fontSize: font.small, color: colors.textMuted, marginTop: 2 },
  hero: { alignItems: 'center', paddingVertical: spacing.md, gap: 6, marginBottom: spacing.md },
  heroIcon: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginBottom: 8, opacity: 0.7 },
  heroTitle: { fontSize: 16, fontWeight: '600', color: colors.text, lineHeight: 22 },
  heroSub: { fontSize: font.small, color: colors.textMuted, textAlign: 'center', paddingHorizontal: spacing.lg, lineHeight: font.small + 6 },
  input: { backgroundColor: colors.surfaceMuted, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, padding: spacing.md, minHeight: 120, fontSize: font.body, color: colors.text, lineHeight: font.body + 6 },
  previewWrap: { marginTop: spacing.sm, borderRadius: radius.md, overflow: 'hidden', width: 80, height: 80, alignSelf: 'flex-start', position: 'relative' },
  preview: { width: 80, height: 80 },
  previewRemove: { position: 'absolute', top: 4, right: 4, backgroundColor: 'rgba(0,0,0,0.6)', width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  noteIcon: { width: 36, height: 36, borderRadius: 10, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center' },
  deckIcon: { width: 36, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  rowTitle: { fontSize: font.body, fontWeight: '700', color: colors.text, lineHeight: font.body + 6 },
  rowSub: { fontSize: font.tiny, color: colors.textMuted, marginTop: 2, lineHeight: font.tiny + 5 },
  banner: { marginTop: spacing.md, padding: spacing.md, borderRadius: radius.md, borderWidth: 1 },
  bInfo: { backgroundColor: colors.amberSoft, borderColor: colors.amber },
  bErr: { backgroundColor: '#3a1212', borderColor: colors.danger },
  bOk: { backgroundColor: colors.primarySoft, borderColor: colors.primary },
  bannerText: { color: colors.text, fontSize: font.small, fontWeight: '600', lineHeight: font.small + 6 },
  modalBg: { flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'center', alignItems: 'center', padding: spacing.lg },
  sheet: { width: '100%', maxWidth: 420, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.accentLine, borderRadius: radius.xl, padding: spacing.lg },
  sheetTitle: { fontSize: font.h3, fontWeight: '800', color: colors.text, lineHeight: font.h3 + 8 },
  sheetSub: { fontSize: font.small, color: colors.textMuted, marginBottom: spacing.md, lineHeight: font.small + 6 },
  busyOverlay: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.5)', alignItems: 'center', justifyContent: 'center', gap: 12 },
  busyText: { color: '#fff', fontWeight: '700', fontSize: font.body },
  helpText: { fontSize: font.tiny, color: colors.textMuted, marginBottom: 8, marginTop: -4, lineHeight: 17 },
  bulletRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, borderBottomWidth: 0.5, borderBottomColor: colors.border },
  bulletNo: { width: 22, height: 22, borderRadius: 11, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
  bulletNoText: { fontSize: 11, fontWeight: '700', color: colors.primaryDark },
  bulletInput: { flex: 1, fontSize: font.small, color: colors.text, paddingVertical: 0 },
  addBtnRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 12 },
  addBtnText: { fontSize: font.small, fontWeight: '600', color: colors.primary },
  chipsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 16, borderWidth: 0.5, borderColor: colors.border, backgroundColor: 'transparent' },
  chipDashed: { borderStyle: 'dashed' },
  chipActive: { backgroundColor: colors.primary, borderColor: colors.primary, borderStyle: 'solid' },
  chipText: { fontSize: font.small, fontWeight: '500', color: colors.text },
  chipTextActive: { color: '#fff' },
  customRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 10 },
  customLabel: { fontSize: font.small, color: colors.textMuted, flex: 1 },
  customInput: { width: 72, textAlign: 'center', fontSize: font.body, fontWeight: '700', color: colors.text, backgroundColor: colors.surfaceMuted, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, paddingVertical: 10 },
  customSheet: { width: '100%', maxWidth: 300, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.accentLine, borderRadius: radius.xl, padding: spacing.lg },
  customBigInput: { marginTop: spacing.md, backgroundColor: colors.surfaceMuted, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, textAlign: 'center', fontSize: 28, fontWeight: '700', color: colors.text, paddingVertical: 14 },
});
