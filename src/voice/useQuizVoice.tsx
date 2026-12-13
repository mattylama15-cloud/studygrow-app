import React, { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Icon as Ionicons } from '../components/Icon';
import { Button } from '../components/ui';
import { Dialog } from '../components/NotebookUI';
import { colors, shadow } from '../theme';
import { useT } from '../i18n';
import {
  NATURAL_MB, Line, chooseVoice, deviceCanSpeak, getVoiceState, loadNatural, naturalSupported, readLines, stopReading, subscribeVoice, unlockAudio,
} from './engine';

export type VoiceQuestion = { question: string; options: string[]; answerIndex: number; explanation?: string };

/**
 * Předčítání testu: otázka a možnosti, po odpovědi výsledek a vysvětlení.
 * Zapíná se tlačítkem v hlavičce a drží, dokud ho uživatel nevypne nebo neodejde.
 */
export function useQuizVoice({ q, next, picked, onFeedbackEnd }: {
  q: VoiceQuestion | null | undefined;
  next?: VoiceQuestion | null;
  picked: number | null;
  onFeedbackEnd?: () => void;
}) {
  const { t, lang } = useT();
  const voice = useSyncExternalStore(subscribeVoice, getVoiceState, getVoiceState);
  const [on, setOn] = useState(false);
  const [ask, setAsk] = useState(false);
  const [mark, setMark] = useState<string | null>(null);
  const [noVoice, setNoVoice] = useState(false);
  const endRef = useRef(onFeedbackEnd);
  endRef.current = onFeedbackEnd;

  const questionLines = (x: VoiceQuestion): Line[] => {
    const nth = t('voice.ordinals').split('|');
    return [{ text: x.question, mark: 'q' }, ...x.options.map((o, i) => ({ text: `${nth[i] ?? i + 1}: ${o}`, mark: `o${i}` }))];
  };
  const feedbackLines = (x: VoiceQuestion, right: boolean): Line[] => [
    { text: right ? t('voice.right') : t('voice.wrong', { answer: x.options[x.answerIndex] }), mark: `o${x.answerIndex}` },
    ...(x.explanation ? [{ text: x.explanation, mark: 'e' }] : []),
  ];

  useEffect(() => {
    if (!on || !q) return;
    if (picked === null) {
      readLines(questionLines(q), lang, setMark, [...feedbackLines(q, false), ...feedbackLines(q, true).slice(0, 1), ...(next ? questionLines(next) : [])]);
    } else {
      readLines(feedbackLines(q, picked === q.answerIndex), lang, setMark, next ? questionLines(next) : [], () => endRef.current?.());
    }
  }, [on, q, picked !== null, lang]);

  const off = useCallback(() => { stopReading(); setOn(false); setMark(null); }, []);
  useEffect(() => () => stopReading(), []);
  // Konec testu → ticho.
  useEffect(() => { if (!q && on) off(); }, [q]);

  const start = async () => {
    setNoVoice(false);
    if (getVoiceState().choice !== 'natural' && !(await deviceCanSpeak(lang))) { setNoVoice(true); return; }
    setOn(true);
  };
  const toggle = () => {
    if (on) { off(); return; }
    unlockAudio();
    if (naturalSupported && voice.choice === null) { setAsk(true); return; }
    if (voice.choice === 'natural') loadNatural();
    start();
  };
  const pick = (kind: 'natural' | 'device') => { unlockAudio(); setAsk(false); chooseVoice(kind); start(); };

  const button = (
    <Pressable onPress={toggle} hitSlop={8} accessibilityRole="button" accessibilityState={{ selected: on }}
      accessibilityLabel={t(on ? 'voice.stop' : 'voice.read')} style={({ pressed }) => [styles.btn, on && styles.btnOn, pressed && { opacity: 0.7 }]}>
      <Ionicons name={on ? 'stop' : 'volume-high'} size={on ? 16 : 20} color={on ? colors.onPrimary : colors.primary} />
    </Pressable>
  );

  const msg = noVoice ? t('voice.none')
    : on && voice.choice === 'natural' && voice.natural === 'loading' ? (voice.downloaded ? t('voice.preparing') : t('voice.downloading', { p: voice.progress }))
    : on && voice.choice === 'natural' && voice.natural === 'error' ? t('voice.error') : null;
  const notice = msg ? <Text style={styles.notice} accessibilityLiveRegion="polite">{msg}</Text> : null;

  const dialog = (
    <Dialog visible={ask} onClose={() => setAsk(false)} title={t('voice.askTitle')} sub={t('voice.askSub', { mb: NATURAL_MB })}>
      <Button title={t('voice.askYes')} onPress={() => pick('natural')} />
      <Button title={t('voice.askDevice')} variant="secondary" onPress={() => pick('device')} />
    </Dialog>
  );

  /** Styl prvku, který se zrovna čte. */
  const reading = (m: string) => (on && mark === m ? styles.reading : null);
  return { on, button, notice, dialog, reading };
}

const styles = StyleSheet.create({
  btn: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface, borderWidth: 0.5, borderColor: colors.edge, ...shadow.soft },
  btnOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  notice: { fontSize: 13, color: colors.textMuted, textAlign: 'center', marginTop: 8, marginHorizontal: 16 },
  reading: { backgroundColor: colors.primarySoft },
});
