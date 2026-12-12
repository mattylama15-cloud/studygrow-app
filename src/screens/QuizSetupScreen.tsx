import React, { useState } from 'react';
import { View, Text, StyleSheet, Pressable, ScrollView, TextInput, Image } from 'react-native';
import { Modal } from '../components/Modal';
import { LoadingOverlay } from '../components/LoadingOverlay';
import { Icon as Ionicons } from '../components/Icon';
import { LinearGradient } from 'expo-linear-gradient';
import { colors, radius, spacing, shadow } from '../theme';
import { Button, Field, ScreenScroll, StackHeader, SectionHeader, EmptyState } from '../components/ui';
import { useApp } from '../state/AppContext';
import { useNav } from '../navigation/Navigator';
import { useSwipeGuard } from '../navigation/swipe';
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
  // Na co se zaměřit (nepovinné): volný pokyn pro AI + vzorová fotka (např. starý test).
  const [focusText, setFocusText] = useState('');
  const [refUri, setRefUri] = useState<string | null>(null);
  const [refText, setRefText] = useState('');
  const [refBusy, setRefBusy] = useState(false);
  useSwipeGuard({ blocked: busy || refBusy || !!text.trim() || !!focusText.trim() || !!refText });
  // Vybrany pocet otazek: buď preset (5/10/15/20) nebo 'custom' + cislo.
  const [count, setCount] = useState<number>(10);
  const [customOpen, setCustomOpen] = useState(false);      // je pouzita vlastni hodnota (chip zeleny)
  const [customCount, setCustomCount] = useState<string>('12');
  const [customModalOpen, setCustomModalOpen] = useState(false);
  const [customDraft, setCustomDraft] = useState('12');

  // Pokyn a text ze vzorové fotky jdou AI společně; značka [[REF]] odděluje vzor.
  const buildFocus = () => {
    const f = focusText.trim();
    const r = refText.trim();
    return r ? `${f}\n[[REF]]\n${r.slice(0, 4000)}` : f;
  };
  const removeRef = () => { setRefUri(null); setRefText(''); };
  const attachRef = async () => {
    if (!resolveKey(state.settings.apiKey)) { flash('err', tr('ai.needKey')); return; }
    setRefBusy(true);
    try {
      const urls = await pickImageDataUrls(false);
      if (!urls.length) return;
      const out = ((await extractTextFromImage(urls[0], state.settings.apiKey)) || '').trim();
      if (!out) { flash('err', tr('photo.noText')); return; }
      setRefUri(urls[0]);
      setRefText(out);
    } catch (e: any) {
      flash('err', e instanceof AIError ? e.message : tr('photo.failed'));
    } finally {
      setRefBusy(false);
    }
  };
  const effectiveCount = customOpen ? Math.max(1, Math.min(50, parseInt(customCount) || 10)) : count;

  const flash = (kind: 'err' | 'ok' | 'info', t: string) => {
    setMsg({ kind, text: t });
    setTimeout(() => setMsg((m) => (m && m.text === t ? null : m)), 4500);
  };

  const runText = () => {
    const t = text.trim();
    if (t.length < 20) { flash('info', tr('quizSetup.needMoreText')); return; }
    if (!resolveKey(state.settings.apiKey)) { flash('err', tr('ai.needKey')); return; }
    nav.push('Quiz', { notebookId: params?.notebookId, source: t, title: tr('quizSetup.fromTextTitle'), count: effectiveCount, focus: buildFocus() });
  };

  const runNote = (noteId: string) => {
    const note = state.notes.find((n) => n.id === noteId);
    if (!note || note.body.trim().length < 20) { flash('info', tr('quizSetup.noteTooShort')); return; }
    if (!resolveKey(state.settings.apiKey)) { flash('err', tr('ai.needKey')); return; }
    nav.push('Quiz', { notebookId: params?.notebookId, source: note.body, title: note.title ? tr('quizSetup.namedTitle', { name: note.title }) : tr('quizSetup.fromNoteTitle'), count: effectiveCount, focus: buildFocus() });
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

  const deckCount = (n: number) => tr(n === 1 ? 'quizSetup.cards.one' : n < 5 ? 'quizSetup.cards.few' : 'quizSetup.cards.many', { n });
  const notesShown = state.notes.slice(0, 8);

  return (
    <View style={{ flex: 1 }}>
      <StackHeader
        title={tr('quizSetup.title')}
        onBack={nav.pop}
        right={
          <Pressable
            onPress={() => nav.push('SavedQuizzes')}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={tr('savedQuizzes.title')}
            style={styles.iconBtn}
          >
            <Ionicons name="list" size={20} color={colors.primary} />
            {state.savedQuizzes.length > 0 && (
              <View style={styles.badge}>
                <Text style={styles.badgeText}>{state.savedQuizzes.length}</Text>
              </View>
            )}
          </Pressable>
        }
      />
      <ScreenScroll contentStyle={{ paddingTop: 0 }}>
        <Text style={styles.lt}>{tr('quizSetup.heroTitle')}</Text>

        {AI_CAPS.quiz && (
          <View style={[styles.group, styles.raised, { marginTop: 12 }]}>
            <Pressable onPress={() => nav.push('QuickCheck')} accessibilityRole="button"
              style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.surfaceMuted }]}>
              <LinearGradient colors={colors.tile} style={styles.rowIcon}>
                <Ionicons name="flash-outline" size={19} color={colors.primary} />
              </LinearGradient>
              <View style={styles.rowBody}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.rowTitle} numberOfLines={1}>{tr('quickCheck.entryTitle')}</Text>
                  <Text style={styles.rowSub} numberOfLines={1}>{tr('quickCheck.entrySub')}</Text>
                </View>
                <Ionicons name="chevron-forward" size={15} color={colors.textFaint} />
              </View>
            </Pressable>
          </View>
        )}

        {AI_CAPS.quiz && (<>
        <SectionHeader title={tr('quizSetup.ownTextOrPhoto')} />
        <View style={[styles.card, styles.raised]}>
          <Field value={text} onChangeText={setText} multiline placeholder={tr('quizSetup.textPlaceholder')} />
          <Button title={tr('quizSetup.photoOrGallery')} icon="attach" variant="ghost" small loading={busy || fileBusy} onPress={() => setPhotoOpen(true)} style={styles.ghostBtn} />
        </View>

        {/* Na co se zaměřit — volný pokyn + vzorová fotka */}
        <SectionHeader title={tr('quizSetup.focusTitle')} />
        <View style={[styles.card, styles.raised]}>
          <Field value={focusText} onChangeText={setFocusText} multiline placeholder={tr('quizSetup.focusPlaceholder')} style={{ minHeight: 92 }} />
          {refUri ? (
            <View style={styles.refRow}>
              <Image source={{ uri: refUri }} style={styles.refThumb} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.refTitle}>{tr('quizSetup.refAdded')}</Text>
                <Text style={styles.refSub} numberOfLines={1}>{refText.replace(/\s+/g, ' ')}</Text>
              </View>
              <Pressable onPress={removeRef} hitSlop={8} accessibilityLabel={tr('quizSetup.refRemove')}>
                <Ionicons name="close" size={18} color={colors.textMuted} />
              </Pressable>
            </View>
          ) : AI_CAPS.vision ? (
            <Button title={tr('quizSetup.refAttach')} icon="image-outline" variant="ghost" small loading={refBusy} onPress={attachRef} style={styles.ghostBtn} />
          ) : null}
        </View>

        {/* Pocet otazek — chipy 5/10/15/20 + Vlastni */}
        <SectionHeader title={tr('quizSetup.howMany')} />
        <View style={styles.chipsRow}>
          {COUNT_PRESETS.map((n) => {
            const active = !customOpen && count === n;
            return (
              <Pressable key={n} onPress={() => { setCustomOpen(false); setCount(n); }} style={[styles.chip, active && styles.chipActive]}
                accessibilityRole="radio" accessibilityState={{ checked: active }}>
                <Text style={[styles.chipText, active && styles.chipTextActive]}>{n}</Text>
              </Pressable>
            );
          })}
          <Pressable
            onPress={() => { setCustomDraft(customCount); setCustomModalOpen(true); }}
            style={[styles.chip, customOpen ? styles.chipActive : styles.chipDashed]}
            accessibilityRole="radio" accessibilityState={{ checked: customOpen }}
          >
            <Text style={[styles.chipText, !customOpen && { color: colors.textMuted }, customOpen && styles.chipTextActive]}>
              {customOpen ? customCount : tr('quizSetup.custom')}
            </Text>
          </Pressable>
        </View>

        <Button title={tr('quizSetup.create')} onPress={runText} disabled={text.trim().length < 20} style={{ marginTop: 24 }} />
        </>)}

        {AI_CAPS.quiz && state.notes.length > 0 && (
          <>
            <SectionHeader title={tr('quizSetup.fromNotes')} />
            <View style={[styles.group, styles.raised]}>
              {notesShown.map((n, i) => (
                <Pressable key={n.id} onPress={() => runNote(n.id)} accessibilityRole="button"
                  style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.surfaceMuted }]}>
                  <LinearGradient colors={colors.tile} style={styles.rowIcon}>
                    <Ionicons name="document-text-outline" size={19} color={colors.primary} />
                  </LinearGradient>
                  <View style={[styles.rowBody, i < notesShown.length - 1 && styles.rowSep]}>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={styles.rowTitle} numberOfLines={1}>{n.title || tr('note.untitled')}</Text>
                      <Text style={styles.rowSub} numberOfLines={1}>{tr('quizSetup.words', { n: Math.max(1, n.body.split(/\s+/).length) })}</Text>
                    </View>
                    <Ionicons name="chevron-forward" size={15} color={colors.textFaint} />
                  </View>
                </Pressable>
              ))}
            </View>
          </>
        )}

        {state.decks.length > 0 && (
          <>
            <SectionHeader title={tr('quizSetup.fromDeck')} />
            <View style={[styles.group, styles.raised]}>
              {state.decks.map((d, i) => {
                const count = state.cards.filter((c) => c.deckId === d.id).length;
                return (
                  <Pressable key={d.id} onPress={() => runDeck(d.id)} accessibilityRole="button"
                    style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.surfaceMuted }]}>
                    {/* barva balíčku zvolená uživatelem, místo emoji první písmeno */}
                    <LinearGradient colors={colors.tile} style={styles.rowIcon}>
                      <Text style={[styles.letter, { color: d.color || colors.primary }]}>{(d.title.trim()[0] || '?').toUpperCase()}</Text>
                    </LinearGradient>
                    <View style={[styles.rowBody, i < state.decks.length - 1 && styles.rowSep]}>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={styles.rowTitle} numberOfLines={1}>{d.title}</Text>
                        <Text style={styles.rowSub} numberOfLines={1}>{deckCount(count)}{d.subject ? ` · ${d.subject}` : ''}</Text>
                      </View>
                      <Ionicons name="chevron-forward" size={15} color={colors.textFaint} />
                    </View>
                  </Pressable>
                );
              })}
            </View>
          </>
        )}

        {state.notes.length === 0 && state.decks.length === 0 && (
          <View style={{ marginTop: spacing.lg }}>
            <EmptyState icon="albums-outline" title={tr('quizSetup.empty')} subtitle={tr('quizSetup.emptySub')} />
          </View>
        )}

        {msg && (
          <View style={[styles.banner, msg.kind === 'err' ? styles.bErr : msg.kind === 'ok' ? styles.bOk : styles.bInfo]}>
            <Ionicons
              name={msg.kind === 'err' ? 'alert-circle-outline' : msg.kind === 'ok' ? 'checkmark-circle-outline' : 'information-circle-outline'}
              size={18}
              color={msg.kind === 'err' ? colors.danger : msg.kind === 'ok' ? colors.primary : colors.amber}
            />
            <Text style={styles.bannerText}>{msg.text}</Text>
          </View>
        )}
      </ScreenScroll>

      {/* Přidat z… — spodní panel */}
      <Modal visible={photoOpen} transparent animationType="slide" onRequestClose={() => setPhotoOpen(false)}>
        <View style={styles.sheetBg}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setPhotoOpen(false)} />
          <View style={styles.sheet}>
            <View style={styles.handle} />
            <Text style={styles.sheetTitle}>{tr('file.addFrom')}</Text>
            <Text style={styles.sheetSub}>{tr('file.addFromQuiz')}</Text>
            <View style={[styles.group, styles.raised, { marginTop: 14 }]}>
              {AI_CAPS.vision && (<>
                <SheetRow icon="camera-outline" title={tr('photo.take')} onPress={() => runPhoto(true)} />
                <SheetRow icon="images-outline" title={tr('photo.gallery')} onPress={() => runPhoto(false)} />
              </>)}
              <SheetRow icon="document-text-outline" title={tr('file.option')} onPress={runFile} last />
            </View>
            <Button title={tr('common.cancel')} variant="secondary" onPress={() => setPhotoOpen(false)} style={{ marginTop: 12 }} />
          </View>
        </View>
      </Modal>

      <LoadingOverlay
        visible={busy}
        title={tr('loading.aiPhoto')}
        subtitle={photoStep}
        icon="camera"
      />

      {/* Vlastni pocet otazek — maly dialog 1-100 s tlacitkem Ulozit */}
      <Modal visible={customModalOpen} transparent animationType="fade" onRequestClose={() => setCustomModalOpen(false)}>
        <Pressable style={styles.dialogBg} onPress={() => setCustomModalOpen(false)}>
          <Pressable style={styles.dialog} onPress={(e) => e.stopPropagation()}>
            <Text style={styles.dialogTitle}>{tr('quizSetup.howManyLabel')}</Text>
            <Text style={styles.dialogSub}>{tr('quizSetup.customRange')}</Text>
            <TextInput
              value={customDraft}
              onChangeText={(v) => setCustomDraft(v.replace(/[^0-9]/g, '').slice(0, 3))}
              keyboardType="number-pad"
              maxLength={3}
              autoFocus
              style={styles.customBigInput}
            />
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 14 }}>
              <Button title={tr('common.cancel')} variant="secondary" onPress={() => setCustomModalOpen(false)} style={{ flex: 1 }} />
              <Button
                title={tr('common.save')}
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

const styles = StyleSheet.create({
  raised: { backgroundColor: colors.surface, borderWidth: 0.5, borderColor: colors.edge, ...shadow.card },
  lt: { fontSize: 28, fontWeight: '700', color: colors.text, letterSpacing: -0.5, lineHeight: 34, marginTop: 2 },
  iconBtn: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', marginRight: 8, backgroundColor: colors.surface, borderWidth: 0.5, borderColor: colors.edge, ...shadow.soft },
  badge: { position: 'absolute', top: -6, right: -8, minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 5, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  badgeText: { color: colors.onPrimary, fontSize: 11, fontWeight: '600' },

  card: { borderRadius: 18, padding: 12 },
  ghostBtn: { alignSelf: 'flex-start', marginTop: 6, paddingHorizontal: 6 },
  refRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 10, padding: 8, borderRadius: 12, backgroundColor: colors.bgAlt },
  refThumb: { width: 44, height: 44, borderRadius: 9, backgroundColor: colors.border },
  refTitle: { fontSize: 15, fontWeight: '600', color: colors.text },
  refSub: { fontSize: 13, color: colors.textMuted, marginTop: 1 },

  group: { borderRadius: 16, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingLeft: 14, minHeight: 46 },
  rowIcon: { width: 30, height: 30, borderRadius: 9, alignItems: 'center', justifyContent: 'center', borderWidth: 0.5, borderColor: colors.edge, ...shadow.soft },
  rowBody: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'stretch', paddingRight: 14, paddingVertical: 9, minHeight: 46 },
  rowSep: { borderBottomWidth: 0.5, borderBottomColor: colors.border },
  rowTitle: { flexShrink: 1, fontSize: 17, color: colors.text, letterSpacing: -0.4 },
  rowSub: { fontSize: 13, color: colors.textMuted, marginTop: 1 },
  letter: { fontSize: 15, fontWeight: '700' },

  chipsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { height: 34, paddingHorizontal: 14, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface, borderWidth: 0.5, borderColor: colors.edge, ...shadow.soft },
  chipDashed: { backgroundColor: 'transparent', borderWidth: 1.5, borderStyle: 'dashed', borderColor: colors.textFaint, shadowOpacity: 0, elevation: 0 },
  chipActive: { backgroundColor: colors.primary, borderColor: colors.primary, borderStyle: 'solid' },
  chipText: { fontSize: 15, fontWeight: '500', color: colors.text },
  chipTextActive: { color: colors.onPrimary },

  banner: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 14, paddingVertical: 11, paddingHorizontal: 14, borderRadius: 14 },
  bInfo: { backgroundColor: colors.amberSoft },
  bErr: { backgroundColor: colors.dangerSoft },
  bOk: { backgroundColor: colors.primarySoft },
  bannerText: { flex: 1, color: colors.text, fontSize: 14, lineHeight: 19 },

  sheetBg: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: colors.surface, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, paddingHorizontal: 16, paddingTop: 8, paddingBottom: 34 },
  handle: { width: 36, height: 5, borderRadius: 3, backgroundColor: colors.borderStrong, alignSelf: 'center', marginBottom: 10 },
  sheetTitle: { fontSize: 20, fontWeight: '700', color: colors.text, letterSpacing: -0.4, lineHeight: 26 },
  sheetSub: { fontSize: 15, color: colors.textMuted, marginTop: 3, lineHeight: 20 },

  dialogBg: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'center', alignItems: 'center', padding: 28 },
  dialog: { width: '100%', maxWidth: 320, backgroundColor: colors.surface, borderRadius: 22, paddingTop: 20, paddingHorizontal: 18, paddingBottom: 16, ...shadow.card },
  dialogTitle: { fontSize: 18, fontWeight: '700', color: colors.text, textAlign: 'center', letterSpacing: -0.3 },
  dialogSub: { fontSize: 15, color: colors.textMuted, textAlign: 'center', marginTop: 6 },
  customBigInput: { marginTop: 14, backgroundColor: colors.bgAlt, borderRadius: 12, textAlign: 'center', fontSize: 26, fontWeight: '600', color: colors.text, paddingVertical: 12 },
});
