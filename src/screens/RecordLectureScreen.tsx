// Nahrání přednášky: nahraje zvuk, převede řeč na text a vloží ho do poznámky.
// Z poznámky pak jde udělat kartičky, test nebo shrnutí stávajícími nástroji.
import React, { useEffect, useRef, useState } from 'react';
import { View, Text, StyleSheet, Pressable, Modal } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import {
  useAudioRecorder, useAudioRecorderState, RecordingPresets,
  requestRecordingPermissionsAsync, setAudioModeAsync, RecordingOptions,
} from 'expo-audio';
import { colors, font, radius, spacing } from '../theme';
import { StackHeader, Button } from '../components/ui';
import { LoadingOverlay } from '../components/LoadingOverlay';
import { useApp } from '../state/AppContext';
import { useNav } from '../navigation/Navigator';
import { useT } from '../i18n';
import { AIError } from '../ai/client';
import { transcribeAudio, MAX_RECORD_MINUTES } from '../ai/transcribe';

// Mono, 16 kHz, 32 kb/s — na řeč stačí a 90 minut se vejde pod limit 25 MB.
const OPTIONS: RecordingOptions = {
  ...RecordingPresets.HIGH_QUALITY,
  sampleRate: 16000,
  numberOfChannels: 1,
  bitRate: 32000,
  web: { mimeType: 'audio/webm', bitsPerSecond: 32000 },
};

type Phase = 'idle' | 'recording' | 'paused' | 'working';

const clock = (ms: number) => {
  const s = Math.floor(ms / 1000);
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  const mm = String(m).padStart(h ? 2 : 1, '0'), ss = String(sec).padStart(2, '0');
  return h ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
};

export function RecordLectureScreen({ params }: { params?: Record<string, any> }) {
  const { state, updateNote } = useApp();
  const nav = useNav();
  const { t } = useT();
  const noteId = params?.noteId as string;

  const recorder = useAudioRecorder(OPTIONS);
  const rec = useAudioRecorderState(recorder, 500);
  const [phase, setPhase] = useState<Phase>('idle');
  const [err, setErr] = useState<string | null>(null);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const stoppedAtLimit = useRef(false);

  const elapsed = rec.durationMillis || 0;
  const limitMs = MAX_RECORD_MINUTES * 60 * 1000;

  const start = async () => {
    setErr(null);
    try {
      const perm = await requestRecordingPermissionsAsync();
      if (!perm.granted) { setErr(t('record.noMic')); return; }
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await recorder.prepareToRecordAsync();
      recorder.record();
      setPhase('recording');
    } catch {
      setErr(t('record.failed'));
    }
  };

  const pause = () => { recorder.pause(); setPhase('paused'); };
  const resume = () => { recorder.record(); setPhase('recording'); };

  const finish = async () => {
    setPhase('working');
    try {
      await recorder.stop();
      await setAudioModeAsync({ allowsRecording: false }).catch(() => {});
      const uri = recorder.uri;
      if (!uri) throw new Error('no-uri');
      const text = await transcribeAudio(uri, state.settings.apiKey);
      if (!text) { setErr(t('record.empty')); setPhase('idle'); return; }
      // „Po hodině“ si přepis převezme sám (params.onTranscript), jinak jde do poznámky.
      if (typeof params?.onTranscript === 'function') {
        params.onTranscript(text, elapsed);
        nav.pop();
        return;
      }
      const note = state.notes.find((n) => n.id === noteId);
      const body = note?.body?.trim() ? `${note.body}\n\n${text}` : text;
      updateNote(noteId, { body });
      nav.pop();
    } catch (e) {
      setErr(e instanceof AIError ? e.message : t('record.failed'));
      setPhase('idle');
    }
  };

  // Hlídání maximální délky.
  useEffect(() => {
    if (phase === 'recording' && elapsed >= limitMs && !stoppedAtLimit.current) {
      stoppedAtLimit.current = true;
      finish();
    }
  }, [elapsed, phase]);

  const leave = () => {
    if (phase === 'recording' || phase === 'paused') { setConfirmLeave(true); return; }
    nav.pop();
  };
  const discard = async () => {
    setConfirmLeave(false);
    try { await recorder.stop(); } catch {}
    setAudioModeAsync({ allowsRecording: false }).catch(() => {});
    nav.pop();
  };

  const live = phase === 'recording' || phase === 'paused';

  return (
    <View style={{ flex: 1 }}>
      <StackHeader title={t('record.title')} onBack={leave} />
      <View style={styles.body}>
        <View style={styles.statusRow}>
          {phase === 'recording' && <View style={styles.dot} />}
          <Text style={styles.status}>
            {phase === 'recording' ? t('record.recording') : phase === 'paused' ? t('record.paused') : t('record.ready')}
          </Text>
        </View>
        <Text style={styles.clock}>{clock(elapsed)}</Text>
        <Text style={styles.limit}>{t('record.limit', { n: MAX_RECORD_MINUTES })}</Text>

        <View style={styles.hintCard}>
          <Ionicons name="information-circle-outline" size={18} color={colors.textMuted} />
          <Text style={styles.hint}>{t(typeof params?.onTranscript === 'function' ? 'afterClass.recordHint' : 'record.hint')}</Text>
        </View>

        {err && <Text style={styles.err}>{err}</Text>}

        <View style={{ flex: 1 }} />

        {!live ? (
          <Button title={t('record.start')} icon="mic" onPress={start} />
        ) : (
          <View style={styles.controls}>
            <Pressable onPress={phase === 'recording' ? pause : resume} style={styles.roundBtn}
              accessibilityRole="button" accessibilityLabel={phase === 'recording' ? t('record.pause') : t('record.resume')}>
              <Ionicons name={phase === 'recording' ? 'pause' : 'mic'} size={24} color={colors.text} />
              <Text style={styles.roundLbl}>{phase === 'recording' ? t('record.pause') : t('record.resume')}</Text>
            </Pressable>
            <Pressable onPress={finish} style={[styles.roundBtn, styles.stopBtn]}
              accessibilityRole="button" accessibilityLabel={t('record.stop')}>
              <Ionicons name="stop" size={24} color="#fff" />
              <Text style={[styles.roundLbl, { color: '#fff' }]}>{t('record.stop')}</Text>
            </Pressable>
          </View>
        )}
      </View>

      <LoadingOverlay visible={phase === 'working'} title={t('record.transcribing')} subtitle={t('record.transcribingSub')} icon="mic" />

      <Modal visible={confirmLeave} transparent animationType="fade" onRequestClose={() => setConfirmLeave(false)}>
        <Pressable style={styles.modalBg} onPress={() => setConfirmLeave(false)}>
          <Pressable style={styles.sheet} onPress={(e) => e.stopPropagation()}>
            <Text style={styles.sheetTitle}>{t('record.discardTitle')}</Text>
            <Text style={styles.sheetSub}>{t('record.discardSub')}</Text>
            <Button title={t('record.discard')} icon="trash" variant="secondary" onPress={discard} />
            <View style={{ height: 8 }} />
            <Button title={t('record.keep')} onPress={() => setConfirmLeave(false)} />
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  body: { flex: 1, padding: spacing.lg, paddingBottom: spacing.xl },
  statusRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginTop: spacing.xl },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.danger },
  status: { fontSize: font.small, color: colors.textMuted, fontWeight: '600' },
  clock: { fontSize: 48, fontWeight: '700', color: colors.text, textAlign: 'center', marginTop: spacing.sm, fontVariant: ['tabular-nums'] },
  limit: { fontSize: font.tiny, color: colors.textFaint, textAlign: 'center', marginTop: 2 },
  hintCard: { flexDirection: 'row', gap: 10, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, padding: spacing.md, marginTop: spacing.xl },
  hint: { flex: 1, fontSize: font.small, color: colors.textMuted, lineHeight: 20 },
  err: { color: colors.danger, fontSize: font.small, textAlign: 'center', marginTop: spacing.md },
  controls: { flexDirection: 'row', gap: spacing.md },
  roundBtn: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 4, paddingVertical: 14, borderRadius: radius.lg, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  stopBtn: { backgroundColor: colors.danger, borderColor: colors.danger },
  roundLbl: { fontSize: font.small, fontWeight: '600', color: colors.text },
  modalBg: { flex: 1, backgroundColor: 'rgba(15,23,42,0.5)', justifyContent: 'center', padding: spacing.lg },
  sheet: { backgroundColor: colors.surface, borderRadius: radius.lg, padding: spacing.lg },
  sheetTitle: { fontSize: font.h3, fontWeight: '700', color: colors.text },
  sheetSub: { fontSize: font.small, color: colors.textMuted, marginTop: 4, marginBottom: spacing.md },
});
