// Nahrání přednášky: nahraje zvuk, převede řeč na text a vloží ho do poznámky.
// Z poznámky pak jde udělat kartičky, test nebo shrnutí stávajícími nástroji.
import React, { useEffect, useRef, useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import {
  useAudioRecorder, useAudioRecorderState, RecordingPresets,
  requestRecordingPermissionsAsync, setAudioModeAsync, RecordingOptions,
} from 'expo-audio';
import { colors } from '../theme';
import { StackHeader, Button } from '../components/ui';
import { Dialog } from '../components/NotebookUI';
import { LoadingOverlay } from '../components/LoadingOverlay';
import { useApp } from '../state/AppContext';
import { useNav } from '../navigation/Navigator';
import { useSwipeGuard } from '../navigation/swipe';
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
  // Před každou novou nahrávkou potvrzení, že s ní nahrávaní lidé souhlasí (v Německu § 201 StGB).
  const [askConsent, setAskConsent] = useState(false);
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
  useSwipeGuard({ blocked: phase !== 'idle', onAttempt: phase === 'working' ? undefined : leave });
  const discard = async () => {
    setConfirmLeave(false);
    try { await recorder.stop(); } catch {}
    setAudioModeAsync({ allowsRecording: false }).catch(() => {});
    nav.pop();
  };

  const live = phase === 'recording' || phase === 'paused';

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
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

        {err && <Text style={styles.err}>{err}</Text>}

        <View style={{ flex: 1 }} />

        {!live ? (
          <Button title={t('record.start')} icon="mic" onPress={() => setAskConsent(true)} />
        ) : (
          <View style={styles.controls}>
            <Button title={phase === 'recording' ? t('record.pause') : t('record.resume')} icon={phase === 'recording' ? 'pause' : 'play'}
              variant="secondary" onPress={phase === 'recording' ? pause : resume} style={{ flex: 1 }} />
            <Button title={t('record.stop')} icon="stop" variant="danger" onPress={finish} style={{ flex: 1 }} />
          </View>
        )}
      </View>

      <LoadingOverlay visible={phase === 'working'} title={t('record.transcribing')} icon="mic" />

      <Dialog visible={askConsent} onClose={() => setAskConsent(false)} title={t('record.consentTitle')} sub={t('record.consentSub')}>
        <Button title={t('record.consentYes')} onPress={() => { setAskConsent(false); start(); }} />
        <Button title={t('common.cancel')} variant="secondary" onPress={() => setAskConsent(false)} />
      </Dialog>

      <Dialog visible={confirmLeave} onClose={() => setConfirmLeave(false)} title={t('record.discardTitle')} sub={t('record.discardSub')}>
        <Button title={t('record.discard')} variant="danger" onPress={discard} />
        <Button title={t('record.keep')} variant="secondary" onPress={() => setConfirmLeave(false)} />
      </Dialog>
    </View>
  );
}

const styles = StyleSheet.create({
  body: { flex: 1, paddingHorizontal: 16, paddingBottom: 20 },
  statusRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: 110 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.danger },
  status: { fontSize: 15, color: colors.textMuted },
  clock: { fontSize: 64, fontWeight: '300', color: colors.text, textAlign: 'center', letterSpacing: -2, marginTop: 6, fontVariant: ['tabular-nums'] },
  limit: { fontSize: 13, color: colors.textMuted, textAlign: 'center' },
  err: { color: colors.danger, fontSize: 14, textAlign: 'center', marginTop: 16, marginHorizontal: 16, lineHeight: 19 },
  controls: { flexDirection: 'row', gap: 10 },
});
