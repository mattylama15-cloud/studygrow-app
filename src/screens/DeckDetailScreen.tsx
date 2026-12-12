import React, { useMemo, useState } from 'react';
import { View, Text, StyleSheet, Pressable, KeyboardAvoidingView, Platform, ActivityIndicator } from 'react-native';
import { Modal } from '../components/Modal';
import { Icon as Ionicons } from '../components/Icon';
import { LinearGradient } from 'expo-linear-gradient';
import { colors, radius, shadow } from '../theme';
import { Button, Field, ScreenScroll, StackHeader, EmptyState, SectionHeader } from '../components/ui';
import { deckIcon, subjectLabel } from './DecksScreen';
import { useApp } from '../state/AppContext';
import { useNav } from '../navigation/Navigator';
import { deckMastery, isDue } from '../srs';
import { generateFlashcards, AIError, extractTextFromImage, resolveKey, AI_CAPS } from '../ai/client';
import { pickImageDataUrl } from '../ai/ocr';
import { pickDocumentText, fileErrorMessage } from '../files';
import { Flashcard, DeckSource } from '../types';
import { useT } from '../i18n';

export function DeckDetailScreen({ params }: { params?: Record<string, any> }) {
  const deckId = params?.deckId as string;
  const { state, addCards, deleteCard, deleteDeck, addDeckSource, deleteDeckSource } = useApp();
  const nav = useNav();
  const { t } = useT();
  const [showAdd, setShowAdd] = useState(false);
  const [showAI, setShowAI] = useState(false);
  const [showPhoto, setShowPhoto] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [warning, setWarning] = useState<string | null>(null);

  const deck = state.decks.find((d) => d.id === deckId);
  const cards = useMemo(() => state.cards.filter((c) => c.deckId === deckId), [state.cards, deckId]);
  const sources = deck?.sources ?? [];
  if (!deck) {
    return <View style={{ flex: 1 }}><StackHeader title={t('deck.title')} onBack={nav.pop} /><EmptyState icon="alert-circle" title={t('deck.notFound')} /></View>;
  }

  const due = cards.filter((c) => isDue(c)).length;
  const mastery = Math.round(deckMastery(cards) * 100);

  const confirmDelete = () => setConfirmOpen(true);
  const showWarn = (msg: string) => { setWarning(msg); setTimeout(() => setWarning((w) => (w === msg ? null : w)), 4500); };

  return (
    <View style={{ flex: 1 }}>
      <StackHeader title={deck.title} onBack={nav.pop} right={
        <Pressable onPress={confirmDelete} hitSlop={8} style={styles.trashBtn} accessibilityRole="button" accessibilityLabel={t('deck.deleteTitle')}>
          <Ionicons name="trash-outline" size={20} color={colors.danger} />
        </Pressable>
      } />
      <ScreenScroll contentStyle={{ paddingHorizontal: 0, paddingTop: 4 }}>
        {/* hlavní karta: ikona, název, předmět, tři čísla */}
        <View style={[styles.raised, styles.hero]}>
          <LinearGradient colors={colors.tile} style={styles.heroIcon}>
            <Ionicons name={deckIcon(deck.emoji)} size={32} color={deck.color || colors.primary} />
          </LinearGradient>
          <Text style={styles.title}>{deck.title}</Text>
          {deck.subject ? (
            <View style={styles.grayPill}><Text style={styles.grayPillText}>{subjectLabel(deck.subject, t)}</Text></View>
          ) : null}
          <View style={styles.statsRow}>
            <Stat value={`${cards.length}`} label={t('deck.stat.cards', { n: cards.length })} />
            <Stat value={`${due}`} label={t('deck.stat.due')} sep />
            <Stat value={`${mastery} %`} label={t('deck.stat.mastery')} sep />
          </View>
        </View>

        {/* Nahrané materiály — z nich AI tvoří kartičky. Hromadí se. */}
        {sources.length > 0 && (
          <>
            <SectionHeader title={t('deck.sources')} />
            <View style={[styles.raised, styles.group]}>
              {sources.map((s, i) => (
                <View key={s.id} style={styles.row}>
                  <LinearGradient colors={colors.tile} style={styles.rowIcon}>
                    <Ionicons name="document-text-outline" size={19} color={colors.primary} />
                  </LinearGradient>
                  <View style={[styles.rowBody, i < sources.length - 1 && styles.rowSep]}>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={styles.rowTitle} numberOfLines={1}>{s.name}</Text>
                      <Text style={styles.rowSub}>{t('deck.sourceChars', { n: s.text.length })}</Text>
                    </View>
                    <Pressable onPress={() => deleteDeckSource(deckId, s.id)} hitSlop={10} accessibilityRole="button" accessibilityLabel={t('common.delete')}>
                      <Ionicons name="close" size={18} color={colors.textFaint} />
                    </Pressable>
                  </View>
                </View>
              ))}
            </View>
          </>
        )}

        <View style={styles.btns}>
          <Button title={t('deck.addManual')} icon="add" variant="secondary" onPress={() => setShowAdd(true)} style={{ flex: 1 }} />
          <Button title={t('deck.fromPhoto')} icon="camera" variant="secondary" onPress={() => setShowPhoto(true)} style={{ flex: 1 }} />
        </View>

        <View style={[styles.btns, { marginTop: 10 }]}>
          <Button title={due > 0 ? `${t('deck.study')} (${due})` : t('deck.practice')} icon="play" onPress={() => nav.push('Study', { deckId })}
            style={{ flex: 1 }} />
          {AI_CAPS.flashcards && (
            <Button title={t('deck.aiCards')} icon="flash" variant="secondary" disabled={sources.length === 0}
              onPress={() => setShowAI(true)} style={{ flex: 1 }} />
          )}
        </View>
        {/* Kontrola kartiček je součástí generování — AI si výsledek prověří sama. */}

        <SectionHeader title={t('deck.cardsCount', { n: cards.length })} />
        {cards.length === 0 ? (
          <EmptyState icon="albums-outline" title={t('deck.empty')} subtitle={t('deck.emptySub')} />
        ) : (
          <View style={[styles.raised, styles.group]}>
            {cards.map((c, i) => (
              <View key={c.id} style={styles.cardRow}>
                <View style={[styles.cardBody, i < cards.length - 1 && styles.rowSep]}>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.cardFront} numberOfLines={2}>{c.front}</Text>
                    <Text style={styles.cardBack} numberOfLines={2}>{c.back}</Text>
                  </View>
                  <Pressable onPress={() => deleteCard(c.id)} hitSlop={10} accessibilityRole="button" accessibilityLabel={t('common.delete')}>
                    <Ionicons name="close" size={18} color={colors.textFaint} />
                  </Pressable>
                </View>
              </View>
            ))}
          </View>
        )}
      </ScreenScroll>

      <AddCardModal visible={showAdd} onClose={() => setShowAdd(false)} onAdd={(front, back) => { addCards(deckId, [{ front, back }]); }} />
      <AIGenerateModal visible={showAI} sources={sources} onClose={() => setShowAI(false)}
        onGenerate={(cardsGen) => { addCards(deckId, cardsGen); setShowAI(false); }} />
      <PhotoSourceModal visible={showPhoto} onClose={() => setShowPhoto(false)}
        onAdd={(name, text) => { addDeckSource(deckId, name, text); setShowPhoto(false); }} />

      {warning && (
        <View style={pickerStyles.warnWrap}><View style={pickerStyles.warn}><Text style={pickerStyles.warnText}>{warning}</Text></View></View>
      )}

      <Modal visible={confirmOpen} transparent animationType="fade" onRequestClose={() => setConfirmOpen(false)}>
        <Pressable style={pickerStyles.bg} onPress={() => setConfirmOpen(false)}>
          <Pressable style={pickerStyles.dialog} onPress={(e) => e.stopPropagation()}>
            <Text style={pickerStyles.title}>{t('deck.deleteTitle')}</Text>
            <Text style={pickerStyles.sub}>{t('deck.deleteSub', { title: deck.title, n: cards.length })}</Text>
            <Button title={t('common.delete')} variant="danger" onPress={() => { setConfirmOpen(false); deleteDeck(deck.id); nav.pop(); }} />
            <View style={{ height: 10 }} />
            <Button title={t('common.cancel')} variant="secondary" onPress={() => setConfirmOpen(false)} />
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

function Stat({ value, label, sep }: { value: string; label: string; sep?: boolean }) {
  return (
    <View style={[{ alignItems: 'center', flex: 1 }, sep && styles.statSep]}>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

function AddCardModal({ visible, onClose, onAdd }: { visible: boolean; onClose: () => void; onAdd: (f: string, b: string) => void }) {
  const { t } = useT();
  const [front, setFront] = useState('');
  const [back, setBack] = useState('');
  const save = () => { if (!front.trim() || !back.trim()) return; onAdd(front.trim(), back.trim()); setFront(''); setBack(''); onClose(); };
  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <KeyboardAvoidingView style={styles.backdrop} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={styles.sheet}>
          <View style={styles.handle} />
          <Text style={styles.sheetTitle}>{t('deck.newCard')}</Text>
          <Field value={front} onChangeText={setFront} placeholder={t('deck.front')} autoFocus />
          <View style={{ height: 10 }} />
          <Field value={back} onChangeText={setBack} placeholder={t('deck.back')} multiline />
          <View style={{ flexDirection: 'row', gap: 10, marginTop: 18 }}>
            <Button title={t('common.cancel')} variant="secondary" onPress={onClose} style={{ flex: 1 }} />
            <Button title={t('common.add')} icon="checkmark" onPress={save} disabled={!front.trim() || !back.trim()} style={{ flex: 1 }} />
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

/** Vyfotí (nebo vybere) stránku poznámek, přepíše ji na text a uloží jako materiál. */
function PhotoSourceModal({ visible, onClose, onAdd }: {
  visible: boolean; onClose: () => void; onAdd: (name: string, text: string) => void;
}) {
  const { state } = useApp();
  const { t } = useT();
  const [scanning, setScanning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  React.useEffect(() => { if (visible) setError(null); }, [visible]);

  // PDF / PowerPoint se uloží jako další podklad (materiál) balíčku.
  const runFile = async () => {
    setScanning(true); setError(null);
    try {
      const f = await pickDocumentText();
      if (f) onAdd(f.name, f.text);
    } catch (e) {
      setError(fileErrorMessage(t, e));
    } finally {
      setScanning(false);
    }
  };

  const runScan = async (useCamera: boolean) => {
    const key = resolveKey(state.settings.apiKey);
    if (!key) { setError(t('deck.needKey')); return; }
    setScanning(true); setError(null);
    try {
      const url = await pickImageDataUrl(useCamera);
      if (!url) { setScanning(false); return; }
      const text = await extractTextFromImage(url, key);
      if (text && text.trim()) {
        onAdd(useCamera ? t('deck.sourcePhoto') : t('deck.sourceGallery'), text.trim());
      } else {
        setError(t('deck.ocrNoText'));
      }
    } catch (e: any) {
      setError(e instanceof AIError ? e.message : t('deck.ocrFailed'));
    } finally {
      setScanning(false);
    }
  };

  const opts: { icon: string; label: string; run: () => void }[] = [
    { icon: 'camera-outline', label: t('deck.takePhoto'), run: () => runScan(true) },
    { icon: 'images-outline', label: t('deck.fromGallery'), run: () => runScan(false) },
    { icon: 'document-text-outline', label: t('file.option'), run: runFile },
  ];

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={styles.sheet}>
          <View style={styles.handle} />
          <Text style={styles.sheetTitle}>{t('file.addFrom')}</Text>
          <Text style={styles.sheetSub}>{t('file.addFromDeck')}</Text>
          <View style={styles.sheetGroup}>
            {opts.map((o, i) => (
              <Pressable key={o.icon} onPress={o.run} disabled={scanning} accessibilityRole="button"
                style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.surfaceMuted }, scanning && { opacity: 0.5 }]}>
                <LinearGradient colors={colors.tile} style={styles.rowIcon}>
                  <Ionicons name={o.icon} size={19} color={colors.primary} />
                </LinearGradient>
                <View style={[styles.rowBody, i < opts.length - 1 && styles.rowSep]}>
                  <Text style={[styles.rowTitle, { flex: 1 }]} numberOfLines={1}>{o.label}</Text>
                  <Ionicons name="chevron-forward" size={15} color={colors.textFaint} />
                </View>
              </Pressable>
            ))}
          </View>
          {scanning ? <ActivityIndicator color={colors.primary} style={{ marginTop: 14 }} /> : null}
          {error ? <Text style={styles.error}>{error}</Text> : null}
          <Button title={t('common.cancel')} variant="secondary" onPress={onClose} style={{ marginTop: 12 }} />
        </View>
      </View>
    </Modal>
  );
}

function AIGenerateModal({ visible, onClose, onGenerate, sources }: {
  visible: boolean; onClose: () => void; onGenerate: (cards: { front: string; back: string }[]) => void;
  sources: DeckSource[];
}) {
  const { state } = useApp();
  const { t } = useT();
  const [focus, setFocus] = useState('');
  const [count, setCount] = useState(8);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  React.useEffect(() => { if (visible) { setFocus(''); setError(null); } }, [visible]);

  // AI tvoří ze VŠECH nahraných materiálů dohromady.
  const material = sources.map((s) => s.text).join('\n\n');

  const run = async () => {
    setLoading(true); setError(null);
    try {
      const cards = await generateFlashcards(material, count, state.settings.apiKey, state.settings.model, focus);
      if (cards.length === 0) throw new AIError(t('deck.aiNoCards'));
      onGenerate(cards);
    } catch (e: any) {
      setError(e instanceof AIError ? e.message : t('deck.aiFailed'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <KeyboardAvoidingView style={styles.backdrop} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={styles.sheet}>
          <View style={styles.handle} />
          <Text style={styles.sheetTitle}>{t('deck.aiTitle')}</Text>

          {/* Materiál se nevybírá — je to ten, co uživatel nahrál fotkou. */}
          <Text style={styles.fieldLabel}>{t('deck.fromMaterial')}</Text>
          <View style={styles.sheetGroup}>
            {sources.map((s, i) => (
              <View key={s.id} style={styles.row}>
                <LinearGradient colors={colors.tile} style={styles.rowIcon}>
                  <Ionicons name="document-text-outline" size={19} color={colors.primary} />
                </LinearGradient>
                <View style={[styles.rowBody, i < sources.length - 1 && styles.rowSep]}>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.rowTitle} numberOfLines={1}>{s.name}</Text>
                    <Text style={styles.rowSub}>{t('deck.sourceChars', { n: s.text.length })}</Text>
                  </View>
                </View>
              </View>
            ))}
          </View>

          <Text style={styles.fieldLabel}>{t('deck.focusLabel')}</Text>
          <Field value={focus} onChangeText={setFocus} placeholder={t('deck.focusPlaceholder')} multiline autoFocus />

          <Text style={styles.fieldLabel}>{t('deck.cardCountLabel', { n: count })}</Text>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {[5, 8, 12, 15].map((n) => (
              <Pressable key={n} onPress={() => setCount(n)} style={[styles.chip, count === n && styles.chipOn]}>
                <Text style={[styles.chipText, count === n && { color: colors.onPrimary }]}>{n}</Text>
              </Pressable>
            ))}
          </View>
          {error ? <Text style={styles.error}>{error}</Text> : null}
          <View style={{ flexDirection: 'row', gap: 10, marginTop: 18 }}>
            <Button title={t('common.cancel')} variant="secondary" onPress={onClose} style={{ flex: 1 }} />
            <Button title={t('deck.generate')} onPress={run} loading={loading} disabled={!material.trim()} style={{ flex: 1 }} />
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  raised: { backgroundColor: colors.surface, borderWidth: 0.5, borderColor: colors.edge, ...shadow.card },
  trashBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  hero: { marginHorizontal: 16, borderRadius: radius.lg, paddingHorizontal: 16, paddingTop: 20, paddingBottom: 16, alignItems: 'center' },
  heroIcon: { width: 64, height: 64, borderRadius: 18, alignItems: 'center', justifyContent: 'center', marginBottom: 10, borderWidth: 0.5, borderColor: colors.edge, ...shadow.soft },
  title: { fontSize: 22, fontWeight: '700', color: colors.text, letterSpacing: -0.5, textAlign: 'center' },
  grayPill: { height: 24, paddingHorizontal: 9, borderRadius: 12, justifyContent: 'center', backgroundColor: colors.bgAlt, marginTop: 6 },
  grayPillText: { fontSize: 13, fontWeight: '600', color: colors.textMuted },
  statsRow: { flexDirection: 'row', marginTop: 16, alignSelf: 'stretch' },
  statSep: { borderLeftWidth: 0.5, borderLeftColor: colors.border },
  statValue: { fontSize: 24, fontWeight: '600', color: colors.text, letterSpacing: -0.4, fontVariant: ['tabular-nums'] },
  statLabel: { fontSize: 13, color: colors.textMuted },
  btns: { flexDirection: 'row', gap: 10, paddingHorizontal: 16, marginTop: 12 },

  group: { marginHorizontal: 16, borderRadius: 16, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingLeft: 14 },
  rowIcon: { width: 30, height: 30, borderRadius: 9, alignItems: 'center', justifyContent: 'center', borderWidth: 0.5, borderColor: colors.edge, ...shadow.soft },
  rowBody: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'stretch', paddingRight: 14, paddingVertical: 9, minHeight: 46 },
  rowSep: { borderBottomWidth: 0.5, borderBottomColor: colors.border },
  rowTitle: { fontSize: 17, color: colors.text, letterSpacing: -0.4 },
  rowSub: { fontSize: 13, color: colors.textMuted, marginTop: 1 },
  cardRow: { paddingLeft: 16 },
  cardBody: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingRight: 14, paddingVertical: 10, minHeight: 46 },
  cardFront: { fontSize: 17, color: colors.text, letterSpacing: -0.4 },
  cardBack: { fontSize: 13, color: colors.textMuted, marginTop: 2, lineHeight: 18 },

  fieldLabel: { fontSize: 13, color: colors.textMuted, marginTop: 14, marginBottom: 6, marginLeft: 2 },
  sheetGroup: { backgroundColor: colors.surface, borderRadius: 16, overflow: 'hidden', borderWidth: 0.5, borderColor: colors.edge, ...shadow.soft, marginTop: 4 },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: colors.surface, borderTopLeftRadius: 26, borderTopRightRadius: 26, paddingHorizontal: 16, paddingTop: 8, paddingBottom: 34 },
  handle: { width: 36, height: 5, borderRadius: 3, backgroundColor: colors.borderStrong, alignSelf: 'center', marginBottom: 10 },
  sheetTitle: { fontSize: 20, fontWeight: '700', color: colors.text, letterSpacing: -0.4, marginBottom: 14 },
  sheetSub: { fontSize: 15, color: colors.textMuted, marginTop: -11, marginBottom: 14 },
  chip: { height: 34, paddingHorizontal: 14, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface, borderWidth: 0.5, borderColor: colors.edge, ...shadow.soft },
  chipOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { fontSize: 15, fontWeight: '500', color: colors.text },
  error: { color: colors.danger, fontSize: 15, marginTop: 12 },
});

const pickerStyles = StyleSheet.create({
  bg: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'center', alignItems: 'center', paddingHorizontal: 28 },
  dialog: { width: '100%', maxWidth: 400, backgroundColor: colors.surface, borderRadius: 22, paddingHorizontal: 18, paddingTop: 20, paddingBottom: 16 },
  title: { fontSize: 18, fontWeight: '700', color: colors.text, textAlign: 'center', letterSpacing: -0.3 },
  sub: { fontSize: 15, color: colors.textMuted, textAlign: 'center', lineHeight: 21, marginTop: 6, marginBottom: 16 },
  warnWrap: { position: 'absolute', left: 0, right: 0, top: 60, alignItems: 'center', paddingHorizontal: 16 },
  warn: { backgroundColor: colors.amberSoft, borderRadius: 14, paddingVertical: 12, paddingHorizontal: 14, maxWidth: 420 },
  warnText: { color: colors.text, fontSize: 14, lineHeight: 19 },
});
