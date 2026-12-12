import React, { useEffect, useRef, useState } from 'react';
import { View, Text, StyleSheet, Pressable, Modal, KeyboardAvoidingView, Platform, TextInput } from 'react-native';
import { Icon as Ionicons } from '../components/Icon';
import * as Haptics from 'expo-haptics';
import { colors, font, radius, spacing } from '../theme';
import { Button, ScreenScroll, StackHeader } from '../components/ui';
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

  const ringFrom = status === 'failed' ? '#A8A29E' : paused ? colors.amber : (curBlock?.kind === 'break' ? colors.textMuted : colors.primary);
  const ringTo = status === 'failed' ? '#78716C' : paused ? colors.amber : (curBlock?.kind === 'break' ? colors.textFaint : colors.primaryDark);

  return (
    <View style={{ flex: 1 }}>
      <StackHeader
        title={t('focus.title')}
        onBack={() => nav.setTab('Home')}
      />
      <ScreenScroll>

        {/* Timer hero */}
        <View style={styles.card}>
          <View style={{ alignItems: 'center' }}>
            <ProgressRing
              size={172}
              strokeWidth={10}
              progress={!timer.running ? 0 : progress}
              trackColor={colors.accentLine}
              colorFrom={ringFrom}
              colorTo={ringTo}
            >
              <View style={{ alignItems: 'center' }}>
                <Text style={[styles.clock, paused && { color: colors.amber }]}>{formatClock(displayRemaining)}</Text>
                {cycleActive ? (
                  <View style={[styles.cycleChip, { backgroundColor: paused ? colors.amber + '22' : colors.primarySoft }]}>
                    <Ionicons name={curBlock?.kind === 'study' ? 'book' : 'cafe'} size={11} color={paused ? colors.amber : colors.primaryDark} />
                    <Text style={[styles.cycleChipTxt, { color: paused ? colors.amber : colors.primaryDark }]}>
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
                  <Pressable key={p} onPress={() => setMinutes(p)} style={[styles.preset, minutes === p && styles.presetActive]}>
                    <Text style={[styles.presetText, minutes === p && styles.presetTextActive]}>{p} m</Text>
                  </Pressable>
                ))}
              </View>
              <Button title={t('focus.start')} icon="play" onPress={startSingle} />
            </>
          )}

          {/* běžící cyklus: kroky rozvrhu + pozastavit/ukončit */}
          {status === 'running' && cycleActive && (
            <>
              <View style={styles.stepsWrap}>
                {cycleBlocks.map((b, i) => {
                  const active = i === cycleIdx;
                  const doneStep = i < cycleIdx!;
                  return (
                    <View key={b.id} style={[styles.stepRow, active && styles.stepRowActive]}>
                      <View style={[styles.stepDot, active && styles.stepDotActive, doneStep && styles.stepDotDone]}>
                        <Ionicons
                          name={doneStep ? 'checkmark' : b.kind === 'study' ? 'book' : 'cafe'}
                          size={12}
                          color={active ? '#fff' : doneStep ? colors.primary : colors.textFaint}
                        />
                      </View>
                      <Text style={[styles.stepName, active && styles.stepNameActive, doneStep && styles.stepDim]}>
                        {b.kind === 'study' ? t('focus.blockStudy') : t('focus.blockBreak')}
                      </Text>
                      <Text style={[styles.stepMin, active && { color: colors.primary, fontWeight: '700' }, doneStep && styles.stepDim]}>
                        {active ? formatClock(displayRemaining) : t('focus.minutesShort', { n: b.minutes })}
                      </Text>
                    </View>
                  );
                })}
              </View>
              <View style={{ flexDirection: 'row', gap: 10 }}>
                {paused ? (
                  <Button title={t('focus.resume')} icon="play" onPress={resumeTimer} style={{ flex: 1 }} />
                ) : (
                  <Button title={t('focus.pause')} icon="pause" onPress={pauseTimer} style={{ flex: 1 }} />
                )}
                <Button title={t('focus.endCycleShort')} icon="stop" variant="secondary" onPress={giveUp} style={{ flex: 1 }} />
              </View>
            </>
          )}

          {/* běžící jednorázový blok */}
          {status === 'running' && !cycleActive && (
            <View style={{ flexDirection: 'row', gap: 10 }}>
              {paused ? (
                <Button title={t('focus.resume')} icon="play" onPress={resumeTimer} style={{ flex: 1 }} />
              ) : (
                <Button title={t('focus.pause')} icon="pause" variant="secondary" onPress={pauseTimer} style={{ flex: 1 }} />
              )}
              <Button title={t('focus.giveUp')} icon="close-circle" variant="danger" onPress={giveUp} style={{ flex: 1 }} />
            </View>
          )}

          {(status === 'done' || status === 'failed') && (
            <Button title={t('focus.newSession')} icon="refresh" onPress={reset} />
          )}
        </View>

        {/* Rozvrh — kompaktní pilulky. Za běhu cyklu skryté (kroky vidíš nahoře). */}
        {!cycleActive && (
          <View style={styles.section}>
            <View style={styles.sectionHead}>
              <Text style={styles.sectionTitle}>
                {t('focus.schedule')}
                {scheduleTotal > 0 && <Text style={styles.sectionSub}>  ·  {formatMinutes(scheduleTotal, lang)}</Text>}
              </Text>
              {!timer.running && (
                <Pressable onPress={() => setBlockModal(true)} style={styles.addBtn}>
                  <Ionicons name="add" size={15} color={colors.primary} />
                  <Text style={styles.addTxt}>{t('focus.scheduleAdd')}</Text>
                </Pressable>
              )}
            </View>

            {blocks.length === 0 ? (
              <Text style={styles.emptyTxt}>{t('focus.scheduleEmpty')}</Text>
            ) : (
              <>
                {/* Časová osa — kolečka s ikonou a časem. Zalamuje se, max 5 na řádek. */}
                <View style={styles.timeline}>
                  {blocks.map((b, i) => {
                    const isCur = cycleActive && i === cycleIdx;
                    const isStudy = b.kind === 'study';
                    return (
                      <Pressable
                        key={b.id}
                        disabled={timer.running}
                        onPress={() => removeBlock(b.id)}
                        style={styles.timelineNode}
                      >
                        <View style={[
                          styles.timelineDot,
                          isStudy ? styles.timelineDotStudy : styles.timelineDotBreak,
                          isCur && styles.timelineDotCurrent,
                        ]}>
                          <Ionicons
                            name={isStudy ? 'book' : 'cafe'}
                            size={16}
                            color={isCur ? '#fff' : isStudy ? colors.primary : colors.textMuted}
                          />
                        </View>
                        <Text style={[styles.timelineMin, isStudy ? styles.timelineMinStudy : styles.timelineMinBreak]}>{b.minutes} m</Text>
                      </Pressable>
                    );
                  })}
                  {!timer.running && (
                    <Pressable onPress={() => setBlockModal(true)} style={styles.timelineNode}>
                      <View style={styles.timelineAdd}>
                        <Ionicons name="add" size={16} color={colors.textFaint} />
                      </View>
                    </Pressable>
                  )}
                </View>
                {!timer.running && (
                  <>
                    <Button title={t('focus.startSchedule')} icon="play" onPress={startSchedule} />
                    <Text style={styles.tapHint}>{t('focus.tapToRemove')}</Text>
                  </>
                )}
              </>
            )}
          </View>
        )}

        {/* Statistiky — pod rozvrhem, u sebe */}
        <View style={styles.statRow}>
          <View style={styles.statCard}>
            <Text style={styles.statValue}>{formatMinutes(todayMinutes, lang)}</Text>
            <Text style={styles.statLabel}>{t('focus.todayLearned')}</Text>
          </View>
          <View style={styles.statCard}>
            <Text style={styles.statValue}>{streak} <Text style={styles.statUnit}>{dayWord(streak)}</Text></Text>
            <Text style={styles.statLabel}>{t('focus.streakLabel')}</Text>
          </View>
        </View>

        {/* Posledních 7 dní — podrž sloupec a ukáže se čas toho dne (jako iPhone) */}
        {(() => {
          const PLOT_H = 104;          // výška plochy grafu (nad popisky dnů)
          const avgY = (avgMins / maxMins) * PLOT_H; // výška průměru od spodu
          return (
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>{t('focus.last7days')}</Text>

              {/* plocha grafu: mřížka + osa vpravo + sloupce. Nad plochou je místo
                  pro bublinu (BUBBLE_H), která se vždy vykreslí nad drženým sloupcem. */}
              <View style={styles.plotRow}>
                <View style={[styles.plot, { height: PLOT_H + 52 }]}>
                  {/* mřížka — posunutá dolů pod prostor pro bublinu */}
                  <View style={[styles.grid, { top: 52 }]} />
                  <View style={[styles.grid, { top: 52 + PLOT_H / 2 }]} />
                  <View style={[styles.grid, { bottom: 0 }]} />
                  {/* čára průměru */}
                  {avgMins > 0 && <View style={[styles.avgLine, { bottom: avgY }]} />}

                  {/* sloupce */}
                  <View style={styles.bars}>
                    {last7.map((d, i) => {
                      const sel = selectedDay === d.key;
                      const h = Math.max(3, (d.minutes / maxMins) * PLOT_H);
                      // Zarovnání bubliny: u krajů dovnitř, ať nevyčnívá z karty.
                      const bubbleAlign = i <= 1 ? styles.bubbleLeft : i >= 5 ? styles.bubbleRight : styles.bubbleCenter;
                      return (
                        <Pressable
                          key={d.key}
                          style={styles.barCol}
                          onPressIn={() => setSelectedDay(d.key)}
                          onPressOut={() => setSelectedDay(null)}
                        >
                          {/* svislá vodicí čára — od vrcholu sloupce nahoru ke spodku bubliny (pevně nahoře) */}
                          {sel && <View style={[styles.guideLine, { bottom: h, height: Math.max(2, PLOT_H - h + 2) }]} />}
                          {/* bublina — pevně nad grafem, nad daným sloupcem */}
                          {sel && (
                            <View style={[styles.chartBubble, bubbleAlign, { bottom: PLOT_H + 4 }]} pointerEvents="none">
                              <View>
                                <Text style={styles.chartBubbleDay}>{d.fullLabel}</Text>
                                <Text style={styles.chartBubbleDate}>{d.dateLabel}</Text>
                              </View>
                              <Text style={styles.chartBubbleTime}>{formatMinutes(d.minutes, lang)}</Text>
                            </View>
                          )}
                          <View style={[
                            styles.bar,
                            { height: h, backgroundColor: (d.isToday || sel) ? colors.primary : colors.primarySoft },
                          ]} />
                        </Pressable>
                      );
                    })}
                  </View>
                </View>

                {/* osa vpravo — zarovnaná s plochou grafu (pod prostorem pro bublinu) */}
                <View style={{ width: 34, marginLeft: 6, paddingTop: 52 }}>
                  <View style={[styles.axis, { height: PLOT_H }]}>
                    <Text style={styles.axisTop}>{formatMinutes(maxMins, lang)}</Text>
                    {avgMins > 0 && <Text style={styles.axisAvg}>{t('focus.average')}</Text>}
                    <Text style={styles.axisMid}>{formatMinutes(Math.round(maxMins / 2), lang)}</Text>
                    <Text style={styles.axisZero}>0</Text>
                  </View>
                </View>
              </View>

              {/* popisky dnů */}
              <View style={styles.dayRow}>
                {last7.map((d) => (
                  <Text key={d.key} style={[styles.chartLabel, (d.isToday || selectedDay === d.key) && { color: colors.text, fontWeight: '700' }]}>{d.label}</Text>
                ))}
              </View>
            </View>
          );
        })()}
      </ScreenScroll>

      {/* Ukončit / vzdát se */}
      <Modal visible={confirmGiveUp} transparent animationType="fade" onRequestClose={() => setConfirmGiveUp(false)}>
        <View style={styles.backdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setConfirmGiveUp(false)} />
          <View style={styles.sheet}>
            <Text style={styles.sheetTitle}>{cycleActive ? t('focus.endCycle') : t('focus.giveUpTitle')}</Text>
            <Text style={styles.sheetSub}>{t('focus.giveUpSub')}</Text>
            <View style={{ flexDirection: 'row', gap: 10, marginTop: spacing.lg }}>
              <Button title={t('common.continue')} variant="secondary" onPress={() => setConfirmGiveUp(false)} style={{ flex: 1 }} />
              <Button title={cycleActive ? t('focus.endCycle') : t('focus.giveUp')} variant="danger" onPress={doGiveUp} style={{ flex: 1 }} />
            </View>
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
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <KeyboardAvoidingView style={styles.backdrop} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={styles.sheet}>
          <Text style={styles.sheetTitle}>{t('focus.scheduleAdd')}</Text>
          <View style={{ flexDirection: 'row', gap: 8, marginTop: spacing.md }}>
            {(['study', 'break'] as const).map((k) => (
              <Pressable
                key={k}
                onPress={() => { setKind(k); setVal(k === 'study' ? '45' : '15'); }}
                style={[styles.kindChip, kind === k && styles.kindChipActive]}
              >
                <Ionicons name={k === 'study' ? 'book-outline' : 'cafe-outline'} size={16} color={kind === k ? '#fff' : colors.textMuted} />
                <Text style={[styles.kindTxt, kind === k && { color: '#fff' }]}>{k === 'study' ? t('focus.blockStudy') : t('focus.blockBreak')}</Text>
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
          <View style={{ flexDirection: 'row', gap: 10, marginTop: spacing.lg }}>
            <Button title={t('common.cancel')} variant="secondary" onPress={onClose} style={{ flex: 1 }} />
            <Button title={t('common.save')} icon="checkmark" onPress={() => onAdd(kind, n)} style={{ flex: 1 }} />
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, padding: spacing.lg, gap: spacing.md, marginTop: spacing.md },
  clock: { fontSize: 40, fontWeight: '700', color: colors.text, fontVariant: ['tabular-nums'], lineHeight: 46 },
  clockLabel: { fontSize: font.small, color: colors.textMuted, fontWeight: '600', marginTop: 2 },
  cycleChip: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 9, paddingVertical: 2, borderRadius: 10, marginTop: 4 },
  cycleChipTxt: { fontSize: font.tiny, fontWeight: '700' },

  presetRow: { flexDirection: 'row', gap: 8 },
  preset: { flex: 1, paddingVertical: 12, borderRadius: radius.md, backgroundColor: colors.surfaceMuted, alignItems: 'center', borderWidth: 1, borderColor: colors.border },
  presetActive: { backgroundColor: colors.primarySoft, borderColor: colors.primary },
  presetText: { fontWeight: '700', color: colors.textMuted, fontSize: font.small },
  presetTextActive: { color: colors.primaryDark },

  // kroky cyklu
  stepsWrap: { gap: 2 },
  stepRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 7, paddingHorizontal: 10, borderRadius: radius.md },
  stepRowActive: { backgroundColor: colors.primarySoft, borderWidth: 1, borderColor: colors.accentLine },
  stepDot: { width: 24, height: 24, borderRadius: 12, borderWidth: 1.5, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  stepDotActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  stepDotDone: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  stepName: { flex: 1, fontSize: font.small, fontWeight: '600', color: colors.text },
  stepNameActive: { color: colors.primaryDark, fontWeight: '700' },
  stepMin: { fontSize: font.small, color: colors.textMuted },
  stepDim: { color: colors.textFaint },

  statRow: { flexDirection: 'row', gap: 10, marginTop: spacing.md },
  statCard: { flex: 1, backgroundColor: colors.surface, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, paddingVertical: spacing.md, alignItems: 'center' },
  statValue: { fontSize: font.h2, fontWeight: '700', color: colors.text, lineHeight: font.h2 + 4 },
  statUnit: { fontSize: font.small, fontWeight: '700' },
  statLabel: { fontSize: font.tiny, color: colors.textMuted, marginTop: 2 },

  section: { backgroundColor: colors.surface, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, padding: spacing.md, marginTop: spacing.md },
  sectionHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.sm },
  sectionTitle: { fontSize: font.body, fontWeight: '700', color: colors.text, lineHeight: font.body + 4 },
  sectionSub: { fontSize: font.small, fontWeight: '600', color: colors.textMuted },
  addBtn: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  addTxt: { fontSize: font.small, fontWeight: '700', color: colors.primary },
  emptyTxt: { fontSize: font.small, color: colors.textMuted, paddingVertical: spacing.sm },

  timeline: { flexDirection: 'row', flexWrap: 'wrap', marginBottom: spacing.md, rowGap: spacing.md },
  timelineNode: { width: '20%', alignItems: 'center', gap: 5 },
  timelineDot: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  timelineDotStudy: { backgroundColor: colors.primarySoft },
  timelineDotBreak: { backgroundColor: colors.surfaceMuted },
  timelineDotCurrent: { backgroundColor: colors.primary },
  timelineAdd: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.border, borderStyle: 'dashed' },
  timelineMin: { fontSize: font.tiny, fontWeight: '700' },
  timelineMinStudy: { color: colors.text },
  timelineMinBreak: { color: colors.textMuted },
  tapHint: { fontSize: font.tiny, color: colors.textFaint, textAlign: 'center', marginTop: spacing.sm },

  chartBubble: { position: 'absolute', flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.primary, borderRadius: radius.md, paddingHorizontal: 11, paddingVertical: 6, zIndex: 20 },
  bubbleCenter: { left: '50%', transform: [{ translateX: -55 }] },
  bubbleLeft: { left: 0 },
  bubbleRight: { right: 0 },
  chartBubbleDay: { fontSize: font.tiny, fontWeight: '700', color: '#fff', lineHeight: font.tiny + 2 },
  chartBubbleDate: { fontSize: font.tiny, fontWeight: '500', color: 'rgba(255,255,255,0.9)', lineHeight: font.tiny + 2 },
  chartBubbleTime: { fontSize: font.h3, fontWeight: '700', color: '#fff', lineHeight: font.h3 + 2 },
  plotRow: { flexDirection: 'row', marginTop: 4 },
  plot: { flex: 1, position: 'relative' },
  grid: { position: 'absolute', left: 0, right: 0, height: 0, borderTopWidth: 0.5, borderTopColor: colors.border },
  avgLine: { position: 'absolute', left: 0, right: 0, height: 0, borderTopWidth: 1.5, borderTopColor: colors.primary, borderStyle: 'dashed', opacity: 0.7 },
  bars: { position: 'absolute', left: 0, right: 0, bottom: 0, top: 52, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 4 },
  barCol: { flex: 1, height: '100%', justifyContent: 'flex-end', alignItems: 'center', position: 'relative' },
  guideLine: { position: 'absolute', width: 2, backgroundColor: colors.primary, opacity: 0.6 },
  bar: { width: '54%', borderRadius: 3 },
  axis: { width: 34, marginLeft: 6, position: 'relative' },
  axisTop: { position: 'absolute', top: -5, right: 0, fontSize: 9, color: colors.textFaint },
  axisAvg: { position: 'absolute', top: 9, right: 0, fontSize: 9, color: colors.primary, fontWeight: '700' },
  axisMid: { position: 'absolute', top: '50%', right: 0, marginTop: -6, fontSize: 9, color: colors.textFaint },
  axisZero: { position: 'absolute', bottom: -4, right: 0, fontSize: 9, color: colors.textFaint },
  dayRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 4, marginTop: 6, paddingRight: 40 },
  chartLabel: { flex: 1, textAlign: 'center', fontSize: font.tiny, color: colors.textFaint },

  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', padding: spacing.xl },
  sheet: { backgroundColor: colors.surface, borderRadius: radius.lg, padding: spacing.lg, borderWidth: 1, borderColor: colors.accentLine },
  sheetTitle: { fontSize: font.h3, fontWeight: '700', color: colors.text, lineHeight: font.h3 + 6 },
  sheetSub: { fontSize: font.small, color: colors.textMuted, marginTop: 4, lineHeight: font.small + 6 },
  kindChip: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 10, borderRadius: radius.md, backgroundColor: colors.surfaceMuted, borderWidth: 1, borderColor: colors.border },
  kindChipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  kindTxt: { fontWeight: '700', color: colors.textMuted, fontSize: font.small },
  inputRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: spacing.md },
  input: { flex: 1, minWidth: 0, backgroundColor: colors.surfaceMuted, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, paddingHorizontal: 16, paddingVertical: 12, fontSize: font.h2, fontWeight: '700', color: colors.text, textAlign: 'center' },
  inputUnit: { fontSize: font.body, fontWeight: '700', color: colors.textMuted },
});
