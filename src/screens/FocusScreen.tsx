import React, { useEffect, useRef, useState } from 'react';
import { View, Text, StyleSheet, Pressable, KeyboardAvoidingView, Platform, TextInput } from 'react-native';
import { Modal } from '../components/Modal';
import { Icon as Ionicons } from '../components/Icon';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { colors, radius, shadow } from '../theme';
import { Button, ScreenScroll, SectionHeader } from '../components/ui';
import { ProgressRing } from '../components/ProgressRing';
import { useApp } from '../state/AppContext';
import { useFocusTimer } from '../state/FocusTimer';
import { useNav } from '../navigation/Navigator';
import { formatClock, formatMinutes, todayKey } from '../utils';
import { useT } from '../i18n';

const PRESETS = [15, 25, 45, 60];

type Status = 'idle' | 'running' | 'done' | 'failed';

// Blok v rozvrhu — uživatel si sám skládá učení/pauzy jako budíky.
type Block = { id: string; kind: 'study' | 'break'; minutes: number };

export function FocusScreen() {
  const { state, addSession, updateSettings } = useApp();
  const { state: timer, remaining, start: startTimer, startCycle, pause: pauseTimer, resume: resumeTimer,
    giveUp: giveUpTimer, reset: resetTimer, onBlockDone } = useFocusTimer();
  const nav = useNav();
  const paused = timer.pausedLeft != null;
  const { t, lang } = useT();
  const [minutes, setMinutes] = useState(25);
  const [status, setStatus] = useState<Status>(timer.running ? 'running' : 'idle');
  const [subject] = useState('');
  const [confirmGiveUp, setConfirmGiveUp] = useState(false);

  // Rozvrh bloků — načtený z uložených nastavení (uživatelův vlastní rozvrh),
  // jinak výchozí 45/15/45/15. Změny se rovnou ukládají do nastavení.
  const DEFAULT_BLOCKS: Block[] = [
    { id: 'b1', kind: 'study', minutes: 45 },
    { id: 'b2', kind: 'break', minutes: 15 },
    { id: 'b3', kind: 'study', minutes: 45 },
    { id: 'b4', kind: 'break', minutes: 15 },
  ];
  const blocks = state.settings.focusBlocks ?? DEFAULT_BLOCKS;
  const setBlocks = (next: Block[]) => updateSettings({ focusBlocks: next });
  const [blockModal, setBlockModal] = useState(false);
  // Který den v grafu je rozkliknutý (zobrazí bublinu s časem). Null = žádný.
  const [selectedDay, setSelectedDay] = useState<string | null>(null);

  // Cyklus žije v timeru (přežije odchod i reload). Obrazovka jen čte.
  const cycleActive = timer.cycle != null;
  const cycleIdx = timer.cycle ? timer.cycle.index : null;

  // Stav obrazovky sladíme s timerem (i po návratu na focus). Když timer sám
  // doběhne (a byli jsme v běhu), přepneme na 'done'.
  const wasRunningRef = useRef(false);
  useEffect(() => {
    if (timer.running) {
      setStatus('running');
      setMinutes(timer.minutes);
      wasRunningRef.current = true;
    } else if (wasRunningRef.current) {
      wasRunningRef.current = false;
      setStatus((s) => (s === 'failed' ? 'failed' : 'done'));
    }
  }, [timer.running, timer.minutes]);

  // Zápis session při dokončení každého bloku — registrujeme jednou, přežije to
  // odchod z obrazovky, takže se session zapíše i mimo focus.
  useEffect(() => {
    onBlockDone((d) => {
      if (d.kind === 'study') {
        const completedMinutes = d.completed ? d.minutes : Math.max(0, Math.round((d.minutes * 60 - d.leftSec) / 60));
        addSession({
          startedAt: d.startedAt,
          plannedMinutes: d.minutes,
          completedMinutes,
          completed: d.completed,
          plant: state.settings.focusTheme,
          subject: subject.trim() || undefined,
        });
      }
      if (d.completed) {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      }
    });
  }, [onBlockDone, addSession, state.settings.focusTheme, subject]);

  const total = (timer.running ? timer.minutes : minutes) * 60;
  const displayRemaining = timer.running ? remaining : total;
  const progress = !timer.running ? 0 : 1 - displayRemaining / total;

  const startSingle = () => {
    setStatus('running');
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    startTimer(minutes);
  };

  const startSchedule = () => {
    if (blocks.length === 0) return;
    setStatus('running');
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    startCycle(blocks);
  };

  const giveUp = () => setConfirmGiveUp(true);
  const doGiveUp = () => {
    setConfirmGiveUp(false);
    giveUpTimer();
    setStatus('failed');
  };
  const reset = () => { setStatus('idle'); resetTimer(); };

  // ---- statistiky ----
  const today = todayKey();
  const todayMinutes = state.sessions
    .filter((s) => todayKey(new Date(s.startedAt)) === today)
    .reduce((sum, s) => sum + s.completedMinutes, 0);
  const streak = state.stats.streak;

  const dayLabels = [t('day.mon'), t('day.tue'), t('day.wed'), t('day.thu'), t('day.fri'), t('day.sat'), t('day.sun')];
  const locale = lang === 'cs' ? 'cs-CZ' : lang === 'de' ? 'de-DE' : lang === 'es' ? 'es-ES' : 'en-US';
  const last7: { key: string; label: string; fullLabel: string; dateLabel: string; minutes: number; isToday: boolean }[] = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const key = todayKey(d);
    const mins = state.sessions
      .filter((s) => todayKey(new Date(s.startedAt)) === key)
      .reduce((sum, s) => sum + s.completedMinutes, 0);
    const jsDow = d.getDay();
    const idx = jsDow === 0 ? 6 : jsDow - 1;
    let fullLabel = dayLabels[idx];
    try { fullLabel = d.toLocaleDateString(locale, { weekday: 'long' }); } catch {}
    const dateLabel = `${d.getDate()}. ${d.getMonth() + 1}.`;
    last7.push({ key, label: dayLabels[idx], fullLabel, dateLabel, minutes: mins, isToday: key === today });
  }
  const maxMins = Math.max(60, ...last7.map((d) => d.minutes));
  // Průměr počítáme jen z dní, kdy se něco odpracovalo (aby ho prázdné dny nesrážely).
  const activeDays = last7.filter((d) => d.minutes > 0);
  const avgMins = activeDays.length ? activeDays.reduce((s, d) => s + d.minutes, 0) / activeDays.length : 0;

  const dayWord = (n: number) => n === 1 ? t('focus.days1') : (n >= 2 && n <= 4) ? t('focus.days2') : t('focus.days5');

  const removeBlock = (id: string) => setBlocks(blocks.filter((x) => x.id !== id));
  const addBlock = (kind: 'study' | 'break', mins: number) => {
    setBlocks([...blocks, { id: 'b' + Date.now(), kind, minutes: mins }]);
    setBlockModal(false);
  };
  const scheduleTotal = blocks.reduce((sum, b) => sum + b.minutes, 0);

  // Aktuální blok a bloky cyklu čteme z timeru (přežije návrat na obrazovku).
  const cycleBlocks = timer.cycle ? timer.cycle.blocks : blocks;
  const curBlock = timer.cycle ? cycleBlocks[timer.cycle.index] : null;
  const cycleLabel = curBlock
    ? t(curBlock.kind === 'study' ? 'focus.cycleStudy' : 'focus.cycleBreak', { i: (cycleIdx ?? 0) + 1, n: cycleBlocks.length })
    : '';

  // Kroužek: akcent; za pauzy jantarová, u pauzy v rozvrhu šedá, po vzdání se vybledlý.
  const ringColor = status === 'failed' ? colors.textFaint : paused ? colors.amber : (curBlock?.kind === 'break' ? colors.textMuted : colors.primary);
  const selDay = last7.find((d) => d.key === selectedDay);

  return (
    <View style={{ flex: 1 }}>
      <ScreenScroll contentStyle={{ paddingHorizontal: 0, paddingTop: 4 }}>
        <Text style={styles.lt}>{t('focus.title')}</Text>

        {/* Časovač */}
        <View style={[styles.raised, styles.timerCard]}>
          <View style={{ alignItems: 'center' }}>
            <ProgressRing
              size={260}
              strokeWidth={10}
              progress={!timer.running ? 1 : 1 - progress}
              trackColor={colors.bgAlt}
              colorFrom={ringColor}
              colorTo={ringColor}
            >
              <View style={{ alignItems: 'center' }}>
                <Text style={[styles.clock, paused && { color: colors.amber }]}>{formatClock(displayRemaining)}</Text>
                {cycleActive ? (
                  <View style={[styles.cycleChip, { backgroundColor: paused ? colors.amberSoft : colors.primarySoft }]}>
                    <Ionicons name={curBlock?.kind === 'study' ? 'book' : 'cafe'} size={13} color={paused ? colors.amber : colors.primary} />
                    <Text style={[styles.cycleChipTxt, { color: paused ? colors.amber : colors.primary }]}>
                      {paused ? t('focus.paused') : cycleLabel}
                    </Text>
                  </View>
                ) : (
                  <Text style={[styles.clockLabel, paused && { color: colors.amber }]}>
                    {paused ? t('focus.paused') : status === 'running' ? t('focus.running') : status === 'done' ? t('focus.done') : status === 'failed' ? t('focus.failed') : t('focus.minutes', { n: minutes })}
                  </Text>
                )}
              </View>
            </ProgressRing>
          </View>

          {/* idle: předvolby + start jednorázově */}
          {status === 'idle' && !timer.running && (
            <>
              <View style={styles.presetRow}>
                {PRESETS.map((p) => (
                  <Pressable key={p} onPress={() => setMinutes(p)} style={[styles.chip, minutes === p && styles.chipOn]}>
                    <Text style={[styles.chipText, minutes === p && styles.chipTextOn]}>{p} m</Text>
                  </Pressable>
                ))}
              </View>
              <Button title={t('focus.start')} icon="play" onPress={startSingle} style={{ marginTop: 16 }} />
            </>
          )}

          {/* běžící cyklus: kroky rozvrhu + pozastavit/ukončit */}
          {status === 'running' && cycleActive && (
            <>
              <View style={styles.steps}>
                {cycleBlocks.map((b, i) => {
                  const active = i === cycleIdx;
                  const doneStep = i < cycleIdx!;
                  return (
                    <View key={b.id} style={[styles.stepRow, active && styles.stepRowActive]}>
                      <View style={[styles.stepDot, active && styles.stepDotActive, doneStep && styles.stepDotDone]}>
                        <Ionicons
                          name={doneStep ? 'checkmark' : b.kind === 'study' ? 'book' : 'cafe'}
                          size={13}
                          color={active ? colors.onPrimary : doneStep ? colors.primary : colors.textFaint}
                        />
                      </View>
                      <Text style={[styles.stepName, active && styles.stepNameActive, doneStep && styles.stepDim]}>
                        {b.kind === 'study' ? t('focus.blockStudy') : t('focus.blockBreak')}
                      </Text>
                      <Text style={[styles.stepMin, active && { color: colors.primary, fontWeight: '600' }, doneStep && styles.stepDim]}>
                        {active ? formatClock(displayRemaining) : t('focus.minutesShort', { n: b.minutes })}
                      </Text>
                    </View>
                  );
                })}
              </View>
              <View style={styles.btns}>
                {paused ? (
                  <Button title={t('focus.resume')} icon="play" onPress={resumeTimer} style={{ flex: 1 }} />
                ) : (
                  <Button title={t('focus.pause')} icon="pause" variant="secondary" onPress={pauseTimer} style={{ flex: 1 }} />
                )}
                <Button title={t('focus.endCycleShort')} icon="stop" variant="danger" onPress={giveUp} style={{ flex: 1 }} />
              </View>
            </>
          )}

          {/* běžící jednorázový blok */}
          {status === 'running' && !cycleActive && (
            <View style={styles.btns}>
              {paused ? (
                <Button title={t('focus.resume')} icon="play" onPress={resumeTimer} style={{ flex: 1 }} />
              ) : (
                <Button title={t('focus.pause')} icon="pause" variant="secondary" onPress={pauseTimer} style={{ flex: 1 }} />
              )}
              <Button title={t('focus.giveUp')} variant="danger" onPress={giveUp} style={{ flex: 1 }} />
            </View>
          )}

          {(status === 'done' || status === 'failed') && (
            <Button title={t('focus.newSession')} icon="refresh" onPress={reset} style={{ marginTop: 16 }} />
          )}
        </View>

        {/* Rozvrh — kolečka bloků. Za běhu cyklu skrytý (kroky jsou nahoře). */}
        {!cycleActive && (
          <>
            <SectionHeader
              title={scheduleTotal > 0 ? `${t('focus.schedule')} · ${formatMinutes(scheduleTotal, lang)}` : t('focus.schedule')}
              action={!timer.running ? `+ ${t('focus.scheduleAdd')}` : undefined}
              onAction={() => setBlockModal(true)}
            />
            <View style={[styles.raised, styles.card]}>
              {blocks.length === 0 ? (
                <Text style={styles.emptyTxt}>{t('focus.scheduleEmpty')}</Text>
              ) : (
                <View style={styles.timeline}>
                  {blocks.map((b, i) => {
                    const isCur = cycleActive && i === cycleIdx;
                    const isStudy = b.kind === 'study';
                    return (
                      <Pressable key={b.id} disabled={timer.running} onPress={() => removeBlock(b.id)} style={styles.node}>
                        {isCur ? (
                          <View style={[styles.nodeIcon, { backgroundColor: colors.primary }]}>
                            <Ionicons name={isStudy ? 'book' : 'cafe'} size={20} color={colors.onPrimary} />
                          </View>
                        ) : (
                          <LinearGradient colors={colors.tile} style={[styles.nodeIcon, styles.nodeRaised]}>
                            <Ionicons name={isStudy ? 'book' : 'cafe'} size={20} color={colors.primary} />
                          </LinearGradient>
                        )}
                        <Text style={styles.nodeMin}>{b.minutes} m</Text>
                      </Pressable>
                    );
                  })}
                  {!timer.running && (
                    <Pressable onPress={() => setBlockModal(true)} style={styles.node} accessibilityLabel={t('focus.scheduleAdd')}>
                      <View style={[styles.nodeIcon, styles.nodeAdd]}>
                        <Ionicons name="add" size={20} color={colors.textMuted} />
                      </View>
                      <Text style={styles.nodeMin}> </Text>
                    </Pressable>
                  )}
                </View>
              )}
              {blocks.length > 0 && !timer.running && (
                <>
                  <Button title={t('focus.startSchedule')} icon="play" variant="secondary" onPress={startSchedule} style={{ marginTop: 14 }} />
                  <Text style={styles.tapHint}>{t('focus.tapToRemove')}</Text>
                </>
              )}
            </View>
          </>
        )}

        {/* Statistiky */}
        <View style={styles.grid2}>
          <View style={[styles.raised, styles.tile]}>
            <Ionicons name="time-outline" size={22} color={colors.primary} />
            <View>
              <Text style={styles.tileValue}>{formatMinutes(todayMinutes, lang)}</Text>
              <Text style={styles.tileLabel}>{t('focus.todayLearned')}</Text>
            </View>
          </View>
          <View style={[styles.raised, styles.tile]}>
            <Ionicons name="checkmark-circle-outline" size={22} color={colors.primary} />
            <View>
              <Text style={styles.tileValue}>{streak} {dayWord(streak)}</Text>
              <Text style={styles.tileLabel}>{t('focus.streakLabel')}</Text>
            </View>
          </View>
        </View>

        {/* Posledních 7 dní — podrž sloupec a pod grafem se ukáže čas toho dne */}
        <SectionHeader title={t('focus.last7days')} />
        <View style={[styles.raised, styles.card]}>
          <View style={styles.bars}>
            {last7.map((d) => {
              const sel = selectedDay === d.key;
              const pct = Math.max(4, Math.round((d.minutes / maxMins) * 100));
              return (
                <Pressable
                  key={d.key}
                  style={styles.barCol}
                  onPressIn={() => setSelectedDay(d.key)}
                  onPressOut={() => setSelectedDay(null)}
                >
                  <View style={styles.barPlot}>
                    <View style={[styles.bar, { height: `${pct}%` }, (d.isToday || sel) ? styles.barOn : styles.barOff]} />
                  </View>
                  <Text style={[styles.barLabel, (d.isToday || sel) && { color: colors.text, fontWeight: '600' }]}>{d.label}</Text>
                </Pressable>
              );
            })}
          </View>
          {selDay ? (
            <Text style={[styles.chartNote, { color: colors.primary, fontWeight: '600' }]} numberOfLines={1}>
              {`${selDay.fullLabel} ${selDay.dateLabel} · ${formatMinutes(selDay.minutes, lang)}`}
            </Text>
          ) : (
            <Text style={styles.chartNote} numberOfLines={1}>
              {avgMins > 0 ? t('focus.avgDaily', { time: formatMinutes(Math.round(avgMins), lang) }) : ' '}
            </Text>
          )}
        </View>
      </ScreenScroll>

      {/* Ukončit / vzdát se */}
      <Modal visible={confirmGiveUp} transparent animationType="fade" onRequestClose={() => setConfirmGiveUp(false)}>
        <View style={styles.dialogBg}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setConfirmGiveUp(false)} />
          <View style={styles.dialog}>
            <Text style={styles.dialogTitle}>{cycleActive ? t('focus.endCycle') : t('focus.giveUpTitle')}</Text>
            <Text style={styles.dialogSub}>{t('focus.giveUpSub')}</Text>
            <Button title={t('common.continue')} onPress={() => setConfirmGiveUp(false)} />
            <View style={{ height: 10 }} />
            <Button title={cycleActive ? t('focus.endCycle') : t('focus.giveUp')} variant="danger" onPress={doGiveUp} />
          </View>
        </View>
      </Modal>

      {/* Přidat blok */}
      <BlockModal visible={blockModal} onClose={() => setBlockModal(false)} onAdd={addBlock} />
    </View>
  );
}

function BlockModal({ visible, onClose, onAdd }: {
  visible: boolean; onClose: () => void; onAdd: (kind: 'study' | 'break', mins: number) => void;
}) {
  const { t } = useT();
  const [kind, setKind] = useState<'study' | 'break'>('study');
  const [val, setVal] = useState('45');
  React.useEffect(() => { if (visible) { setKind('study'); setVal('45'); } }, [visible]);
  const n = Math.max(1, Math.min(180, parseInt(val, 10) || 0));
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView style={styles.sheetBg} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={styles.sheet}>
          <View style={styles.grab} />
          <Text style={styles.sheetTitle}>{t('focus.scheduleAdd')}</Text>
          <View style={styles.seg}>
            {(['study', 'break'] as const).map((k) => (
              <Pressable
                key={k}
                onPress={() => { setKind(k); setVal(k === 'study' ? '45' : '15'); }}
                style={[styles.segBtn, kind === k && styles.segBtnOn]}
              >
                <Ionicons name={k === 'study' ? 'book-outline' : 'cafe-outline'} size={16} color={kind === k ? colors.text : colors.textMuted} />
                <Text style={[styles.segTxt, kind === k && { color: colors.text }]}>{k === 'study' ? t('focus.blockStudy') : t('focus.blockBreak')}</Text>
              </Pressable>
            ))}
          </View>
          <View style={styles.inputRow}>
            <TextInput
              value={val}
              onChangeText={(x) => setVal(x.replace(/[^0-9]/g, '').slice(0, 3))}
              keyboardType="number-pad"
              style={styles.input}
              maxLength={3}
            />
            <Text style={styles.inputUnit}>{t('focus.minShort')}</Text>
          </View>
          <View style={[styles.btns, { marginTop: 18 }]}>
            <Button title={t('common.cancel')} variant="secondary" onPress={onClose} style={{ flex: 1 }} />
            <Button title={t('common.save')} onPress={() => onAdd(kind, n)} style={{ flex: 1 }} />
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  raised: { backgroundColor: colors.surface, borderWidth: 0.5, borderColor: colors.edge, ...shadow.card },
  lt: { fontSize: 34, fontWeight: '700', color: colors.text, letterSpacing: -0.6, lineHeight: 40, paddingHorizontal: 16 },
  card: { marginHorizontal: 16, borderRadius: radius.lg, paddingHorizontal: 16, paddingVertical: 15 },
  timerCard: { marginHorizontal: 16, marginTop: 12, borderRadius: radius.lg, padding: 16, paddingTop: 18, paddingBottom: 18 },
  clock: { fontSize: 58, fontWeight: '300', color: colors.text, letterSpacing: -1.5, fontVariant: ['tabular-nums'], lineHeight: 66 },
  clockLabel: { fontSize: 15, color: colors.textMuted, marginTop: 2 },
  cycleChip: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 9, height: 24, borderRadius: 12, marginTop: 4 },
  cycleChipTxt: { fontSize: 13, fontWeight: '600' },

  presetRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8, marginTop: 16 },
  chip: { height: 34, paddingHorizontal: 14, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface, borderWidth: 0.5, borderColor: colors.edge, ...shadow.soft },
  chipOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { fontSize: 15, fontWeight: '500', color: colors.text },
  chipTextOn: { color: colors.onPrimary },
  btns: { flexDirection: 'row', gap: 10, marginTop: 16 },

  // kroky cyklu
  steps: { marginTop: 14, gap: 2 },
  stepRow: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 40, paddingHorizontal: 10, borderRadius: 12 },
  stepRowActive: { backgroundColor: colors.primarySoft },
  stepDot: { width: 26, height: 26, borderRadius: 13, backgroundColor: colors.bgAlt, alignItems: 'center', justifyContent: 'center' },
  stepDotActive: { backgroundColor: colors.primary },
  stepDotDone: { backgroundColor: colors.primarySoft },
  stepName: { flex: 1, fontSize: 15, color: colors.text },
  stepNameActive: { color: colors.primary, fontWeight: '600' },
  stepMin: { fontSize: 15, color: colors.textMuted, fontVariant: ['tabular-nums'] },
  stepDim: { color: colors.textFaint },

  emptyTxt: { fontSize: 15, color: colors.textMuted },
  timeline: { flexDirection: 'row', flexWrap: 'wrap', gap: 14 },
  node: { alignItems: 'center', gap: 4 },
  nodeIcon: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  nodeRaised: { borderWidth: 0.5, borderColor: colors.edge, ...shadow.soft },
  nodeAdd: { borderWidth: 1.5, borderColor: colors.textFaint, borderStyle: 'dashed' },
  nodeMin: { fontSize: 12, color: colors.textMuted },
  tapHint: { fontSize: 13, color: colors.textMuted, textAlign: 'center', marginTop: 8 },

  grid2: { flexDirection: 'row', gap: 10, paddingHorizontal: 16, marginTop: 20 },
  tile: { flex: 1, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 12, minHeight: 84, justifyContent: 'space-between', gap: 8 },
  tileValue: { fontSize: 16, fontWeight: '600', color: colors.text, letterSpacing: -0.3 },
  tileLabel: { fontSize: 13, color: colors.textMuted },

  bars: { flexDirection: 'row', alignItems: 'flex-end', gap: 10, height: 130, paddingTop: 10, paddingHorizontal: 4 },
  barCol: { flex: 1, height: '100%', justifyContent: 'flex-end', alignItems: 'center' },
  barPlot: { flex: 1, width: '100%', justifyContent: 'flex-end' },
  bar: { width: '100%', borderTopLeftRadius: 6, borderTopRightRadius: 6, borderBottomLeftRadius: 3, borderBottomRightRadius: 3 },
  barOn: { backgroundColor: colors.primary },
  barOff: { backgroundColor: colors.bgAlt },
  barLabel: { fontSize: 11, color: colors.textMuted, marginTop: 6 },
  chartNote: { fontSize: 13, color: colors.textMuted, marginTop: 10 },

  dialogBg: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'center', paddingHorizontal: 28 },
  dialog: { backgroundColor: colors.surface, borderRadius: 22, paddingHorizontal: 18, paddingTop: 20, paddingBottom: 16 },
  dialogTitle: { fontSize: 18, fontWeight: '700', color: colors.text, textAlign: 'center', letterSpacing: -0.3 },
  dialogSub: { fontSize: 15, color: colors.textMuted, textAlign: 'center', lineHeight: 21, marginTop: 6, marginBottom: 16 },

  sheetBg: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: colors.surface, borderTopLeftRadius: 26, borderTopRightRadius: 26, paddingHorizontal: 16, paddingTop: 8, paddingBottom: 34 },
  grab: { width: 36, height: 5, borderRadius: 3, backgroundColor: colors.borderStrong, alignSelf: 'center', marginBottom: 10 },
  sheetTitle: { fontSize: 20, fontWeight: '700', color: colors.text, letterSpacing: -0.4 },
  seg: { flexDirection: 'row', gap: 2, padding: 3, borderRadius: 12, backgroundColor: colors.bgAlt, marginTop: 14 },
  segBtn: { flex: 1, height: 34, borderRadius: 9, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5 },
  segBtnOn: { backgroundColor: colors.surface, ...shadow.soft },
  segTxt: { fontSize: 14, fontWeight: '600', color: colors.textMuted },
  inputRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 14 },
  input: { flex: 1, minWidth: 0, backgroundColor: colors.bgAlt, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 10, fontSize: 28, fontWeight: '600', color: colors.text, textAlign: 'center' },
  inputUnit: { fontSize: 17, color: colors.textMuted },
});
