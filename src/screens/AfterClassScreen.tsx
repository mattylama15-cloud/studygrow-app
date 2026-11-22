// „Po hodině": nahraješ hodinu, vyfotíš sešit a appka najde, co ti chybí
// v zápisu a co nejspíš bude v testu. Výsledek uloží jako poznámku a kartičky.
import React, { useState } from 'react';
import { View, Text, StyleSheet, Pressable, ScrollView } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { colors, font, radius, spacing, deckColors } from '../theme';
import { StackHeader, Button } from '../components/ui';
import { LoadingOverlay } from '../components/LoadingOverlay';
import { useApp } from '../state/AppContext';
import { useNav } from '../navigation/Navigator';
import { useT } from '../i18n';
import { analyzeLesson, generateFlashcards, extractTextFromImage, resolveKey, AIError, AI_CAPS } from '../ai/client';
import type { LessonAnalysis } from '../ai/client';
import { pickImageDataUrl } from '../ai/ocr';

// Navigace drží jen horní obrazovku, takže při nahrávání se tahle obrazovka
// odpojí. Rozpracovaný stav proto žije tady mimo komponentu.
type Draft = {
  transcript: string;
  durationMs: number;
  notesText: string;
  analysis: LessonAnalysis | null;
  picked: boolean[];
};
const empty = (): Draft => ({ transcript: '', durationMs: 0, notesText: '', analysis: null, picked: [] });
let draft: Draft = empty();

const mmss = (ms: number) => {
  const s = Math.round(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

export function AfterClassScreen() {
  const { state, addNote, addDeck, addCards } = useApp();
  const nav = useNav();
  const { t } = useT();
  const [d, setD] = useState<Draft>(draft);
  const [busy, setBusy] = useState<null | 'photo' | 'analyze' | 'save'>(null);
  const [err, setErr] = useState<string | null>(null);

  const update = (patch: Partial<Draft>) => {
    draft = { ...draft, ...patch };
    setD(draft);
  };
  const leave = () => { draft = empty(); nav.pop(); };

  const record = () => {
    setErr(null);
    if (!resolveKey(state.settings.apiKey)) { setErr(t('record.needKey')); return; }
    nav.push('RecordLecture', {
      onTranscript: (text: string, ms: number) => {
        draft = { ...draft, transcript: text, durationMs: ms, analysis: null, picked: [] };
      },
    });
  };

  const photo = async (camera: boolean) => {
    setErr(null);
    if (!resolveKey(state.settings.apiKey)) { setErr(t('note.needKeyPhoto')); return; }
    setBusy('photo');
    try {
      const url = await pickImageDataUrl(camera);
      if (!url) return;
      const text = await extractTextFromImage(url, state.settings.apiKey);
      if (!text.trim()) { setErr(t('photo.noText')); return; }
      // Víc stran sešitu se skládá za sebe.
      update({ notesText: draft.notesText ? `${draft.notesText}\n\n${text.trim()}` : text.trim(), analysis: null, picked: [] });
    } catch (e) {
      setErr(e instanceof AIError ? e.message : t('photo.failed'));
    } finally {
      setBusy(null);
    }
  };

  const analyze = async () => {
    setErr(null);
    setBusy('analyze');
    try {
      const a = await analyzeLesson(draft.transcript, draft.notesText, state.settings.apiKey, state.settings.model);
      update({ analysis: a, picked: a.missing.map(() => true) });
    } catch (e) {
      setErr(e instanceof AIError ? e.message : t('afterClass.err'));
    } finally {
      setBusy(null);
    }
  };

  const save = async () => {
    const a = d.analysis;
    if (!a) return;
    setErr(null);
    setBusy('save');
    try {
      const title = a.title || t('afterClass.noteTitle');
      const chosen = a.missing.filter((_, i) => d.picked[i]);
      const parts: string[] = [];
      if (d.notesText.trim()) parts.push(d.notesText.trim());
      if (chosen.length) parts.push(`${t('afterClass.sectionAdded')}\n${chosen.map((m) => `• ${m.point}`).join('\n')}`);
      if (a.exam.length) parts.push(`${t('afterClass.sectionExam')}\n${a.exam.map((m) => `• ${m.point}`).join('\n')}`);
      parts.push(`${t('afterClass.sectionTranscript')}\n${d.transcript}`);
      const note = addNote({ title, body: parts.join('\n\n') });

      // Kartičky z doplněných bodů a z toho, co bude v testu.
      const source = [...chosen.map((m) => m.point), ...a.exam.map((m) => m.point)].join('\n');
      if (source.trim().length >= 20) {
        const count = Math.min(15, Math.max(4, (chosen.length + a.exam.length) * 2));
        const cards = await generateFlashcards(source, count, state.settings.apiKey, state.settings.model);
        if (cards.length) {
          const deck = addDeck({ title, subject: t('notes.title'), emoji: '📝', color: deckColors[Math.floor(Math.random() * deckColors.length)] });
          addCards(deck.id, cards);
        }
      }
      draft = empty();
      nav.pop();
      nav.push('NoteEditor', { noteId: note.id });
    } catch (e) {
      setErr(e instanceof AIError ? e.message : t('afterClass.err'));
    } finally {
      setBusy(null);
    }
  };

  const a = d.analysis;

  return (
    <View style={{ flex: 1 }}>
      <StackHeader title={a?.title || t('afterClass.title')} onBack={leave} />
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: spacing.lg, gap: spacing.md }}>
        {!a ? (
          <>
            <View style={styles.step}>
              <View style={styles.stepIcon}><Ionicons name="mic" size={18} color={colors.primary} /></View>
              <View style={{ flex: 1 }}>
                <Text style={styles.stepTitle}>{t('afterClass.step1')}</Text>
                {d.transcript
                  ? <Text style={styles.done}>{t('afterClass.recorded', { time: mmss(d.durationMs) })}</Text>
                  : <Text style={styles.stepSub}>{t('afterClass.step1Sub')}</Text>}
              </View>
              {d.transcript ? <Ionicons name="checkmark-circle" size={22} color={colors.primary} /> : null}
            </View>
            <Button title={d.transcript ? t('afterClass.recordAgain') : t('afterClass.record')} icon="mic" variant={d.transcript ? 'secondary' : 'primary'} onPress={record} />

            <View style={[styles.step, { marginTop: spacing.sm }]}>
              <View style={styles.stepIcon}><Ionicons name="camera" size={18} color={colors.primary} /></View>
              <View style={{ flex: 1 }}>
                <Text style={styles.stepTitle}>{t('afterClass.step2')}</Text>
                {d.notesText
                  ? <Text style={styles.done}>{t('afterClass.photoDone')}</Text>
                  : <Text style={styles.stepSub}>{t('afterClass.step2Sub')}</Text>}
              </View>
              {d.notesText ? <Ionicons name="checkmark-circle" size={22} color={colors.primary} /> : null}
            </View>
            {AI_CAPS.vision && (
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <Button title={t('photo.take')} icon="camera" variant="secondary" small onPress={() => photo(true)} style={{ flex: 1 }} />
                <Button title={t('photo.gallery')} icon="images" variant="secondary" small onPress={() => photo(false)} style={{ flex: 1 }} />
              </View>
            )}

            <Text style={styles.hint}>{t('afterClass.hint')}</Text>
            {err && <Text style={styles.err}>{err}</Text>}
            <Button title={t('afterClass.analyze')} icon="sparkles" onPress={analyze} disabled={!d.transcript}
              style={{ marginTop: spacing.sm, opacity: d.transcript ? 1 : 0.5 }} />
          </>
        ) : (
          <>
            {d.notesText ? (
              <>
                <Text style={styles.section}>{t('afterClass.missing', { n: a.missing.length })}</Text>
                {a.missing.length === 0 && <Text style={styles.stepSub}>{t('afterClass.missingNone')}</Text>}
                {a.missing.map((m, i) => (
                  <Pressable key={i} onPress={() => update({ picked: d.picked.map((p, j) => (j === i ? !p : p)) })} style={styles.item}
                    accessibilityRole="checkbox" accessibilityState={{ checked: !!d.picked[i] }}>
                    <Ionicons name={d.picked[i] ? 'checkbox' : 'square-outline'} size={20} color={d.picked[i] ? colors.primary : colors.textFaint} />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.itemText}>{m.point}</Text>
                      {!!m.quote && <Text style={styles.quote}>„{m.quote}“</Text>}
                    </View>
                  </Pressable>
                ))}
              </>
            ) : null}

            <Text style={styles.section}>{t('afterClass.exam', { n: a.exam.length })}</Text>
            {a.exam.length === 0 && <Text style={styles.stepSub}>{t('afterClass.examNone')}</Text>}
            {a.exam.map((m, i) => (
              <View key={i} style={[styles.item, styles.examItem]}>
                <Ionicons name="alert-circle" size={20} color={colors.amber} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.itemText}>{m.point}</Text>
                  {!!m.why && <Text style={styles.quote}>{m.why}</Text>}
                </View>
              </View>
            ))}

            {err && <Text style={styles.err}>{err}</Text>}
            <Button title={t('afterClass.save')} icon="checkmark" onPress={save} style={{ marginTop: spacing.md }} />
          </>
        )}
      </ScrollView>

      <LoadingOverlay visible={busy === 'photo'} title={t('loading.aiPhoto')} subtitle={t('loading.aiPhoto.sub')} icon="camera" />
      <LoadingOverlay visible={busy === 'analyze'} title={t('afterClass.analyzing')} subtitle={t('afterClass.analyzingSub')} icon="sparkles" />
      <LoadingOverlay visible={busy === 'save'} title={t('afterClass.saving')} subtitle={t('afterClass.savingSub')} icon="albums" />
    </View>
  );
}

const styles = StyleSheet.create({
  step: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, padding: spacing.md },
  stepIcon: { width: 36, height: 36, borderRadius: 10, backgroundColor: colors.iconTint, alignItems: 'center', justifyContent: 'center' },
  stepTitle: { fontSize: font.body, fontWeight: '700', color: colors.text },
  stepSub: { fontSize: font.small, color: colors.textMuted, marginTop: 2, lineHeight: 19 },
  done: { fontSize: font.small, color: colors.primary, marginTop: 2, fontWeight: '600' },
  hint: { fontSize: font.small, color: colors.textMuted, lineHeight: 20, marginTop: spacing.sm },
  err: { color: colors.danger, fontSize: font.small, textAlign: 'center' },
  section: { fontSize: font.body, fontWeight: '700', color: colors.text, marginTop: spacing.sm },
  item: { flexDirection: 'row', gap: 10, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, padding: spacing.md },
  examItem: { borderColor: colors.amber },
  itemText: { fontSize: font.small, color: colors.text, lineHeight: 20 },
  quote: { fontSize: font.tiny, color: colors.textMuted, marginTop: 4, lineHeight: 17 },
});
