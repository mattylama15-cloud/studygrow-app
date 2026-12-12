// „Po hodině": nahraješ hodinu, vyfotíš sešit a appka najde, co ti chybí
// v zápisu a co nejspíš bude v testu. Výsledek uloží jako poznámku a kartičky.
import React, { useState } from 'react';
import { View, Text, StyleSheet, ScrollView } from 'react-native';
import { colors, deckColors } from '../theme';
import { StackHeader, Button } from '../components/ui';
import { IconTile, CheckCircle, ListHeader, ListGroup, ListRow, ui } from '../components/NotebookUI';
import { LoadingOverlay } from '../components/LoadingOverlay';
import { useApp } from '../state/AppContext';
import { useNav } from '../navigation/Navigator';
import { useSwipeGuard } from '../navigation/swipe';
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
  const { state, addNote, addDeck, addCards, markActive } = useApp();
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
  useSwipeGuard({ blocked: !!busy || !!d.transcript || !!d.notesText || !!d.analysis });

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
      markActive();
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
      <ScrollView style={{ flex: 1, backgroundColor: colors.bg }} contentContainerStyle={{ paddingBottom: 120 }}>
        {!a ? (
          <>
            <Text style={styles.intro}>{t('afterClass.intro')}</Text>

            <View style={[ui.raised, styles.card, { marginTop: 20 }]}>
              <View style={styles.stepRow}>
                <IconTile icon="mic-outline" size={44} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.stepTitle}>{t('afterClass.step1')}</Text>
                  {d.transcript ? <Text style={styles.stepSub}>{t('afterClass.recorded', { time: mmss(d.durationMs) })}</Text> : null}
                </View>
                {d.transcript ? <CheckCircle on /> : null}
              </View>
              <Button title={d.transcript ? t('afterClass.recordAgain') : t('afterClass.record')} icon="mic" variant={d.transcript ? 'secondary' : 'primary'}
                onPress={record} style={{ marginTop: 12 }} />
            </View>

            <View style={[ui.raised, styles.card, { marginTop: 12 }]}>
              <View style={styles.stepRow}>
                <IconTile icon="camera-outline" size={44} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.stepTitle}>{t('afterClass.step2')}</Text>
                  <Text style={styles.stepSub}>{d.notesText ? t('afterClass.photoDone') : t('afterClass.step2Sub')}</Text>
                </View>
                {d.notesText ? <CheckCircle on /> : null}
              </View>
              {AI_CAPS.vision && (
                <View style={styles.btns}>
                  <Button title={t('photo.take')} icon="camera" variant="secondary" onPress={() => photo(true)} style={{ flex: 1 }} />
                  <Button title={t('photo.gallery')} icon="images" variant="secondary" onPress={() => photo(false)} style={{ flex: 1 }} />
                </View>
              )}
            </View>

            {err && <Text style={styles.err}>{err}</Text>}
          </>
        ) : (
          <>
            {d.notesText ? (
              <>
                <ListHeader title={t('afterClass.missing', { n: a.missing.length })} />
                {a.missing.length === 0 ? <Text style={styles.none}>{t('afterClass.missingNone')}</Text> : (
                  <ListGroup>
                    {a.missing.map((m, i) => (
                      <ListRow key={i} title={m.point} sub={m.quote ? `„${m.quote}“` : undefined} wrap chevron={false}
                        lead={<CheckCircle on={!!d.picked[i]} />} last={i === a.missing.length - 1}
                        onPress={() => update({ picked: d.picked.map((p, j) => (j === i ? !p : p)) })} />
                    ))}
                  </ListGroup>
                )}
              </>
            ) : null}

            <ListHeader title={t('afterClass.exam', { n: a.exam.length })} />
            {a.exam.length === 0 ? <Text style={styles.none}>{t('afterClass.examNone')}</Text> : (
              <ListGroup>
                {a.exam.map((m, i) => (
                  <ListRow key={i} icon="alert-circle-outline" iconColor={colors.amber} title={m.point} sub={m.why || undefined} wrap
                    last={i === a.exam.length - 1} />
                ))}
              </ListGroup>
            )}

            {err && <Text style={styles.err}>{err}</Text>}
          </>
        )}
      </ScrollView>

      <View style={styles.foot}>
        {!a
          ? <Button title={t('afterClass.analyze')} onPress={analyze} disabled={!d.transcript} />
          : <Button title={t('afterClass.save')} onPress={save} />}
      </View>

      <LoadingOverlay visible={busy === 'photo'} title={t('loading.aiPhoto')} icon="camera" />
      <LoadingOverlay visible={busy === 'analyze'} title={t('afterClass.analyzing')} icon="school" />
      <LoadingOverlay visible={busy === 'save'} title={t('afterClass.saving')} icon="albums" />
    </View>
  );
}

const styles = StyleSheet.create({
  intro: { fontSize: 15, color: colors.textMuted, paddingHorizontal: 16, paddingTop: 2, lineHeight: 21 },
  card: { marginHorizontal: 16, borderRadius: 18, paddingVertical: 15, paddingHorizontal: 16 },
  stepRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  stepTitle: { fontSize: 17, fontWeight: '600', color: colors.text, letterSpacing: -0.3 },
  stepSub: { fontSize: 13, color: colors.textMuted, marginTop: 2, lineHeight: 18 },
  btns: { flexDirection: 'row', gap: 10, marginTop: 12 },
  err: { color: colors.danger, fontSize: 14, textAlign: 'center', marginTop: 16, marginHorizontal: 32, lineHeight: 19 },
  none: { fontSize: 15, color: colors.textMuted, marginHorizontal: 32, lineHeight: 21 },
  foot: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 16, paddingTop: 14, paddingBottom: 20, backgroundColor: colors.bg },
});
