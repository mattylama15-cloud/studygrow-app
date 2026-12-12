import React, { useMemo, useState } from 'react';
import { View, Text, StyleSheet, Pressable, TextInput, Platform } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Icon as Ionicons } from '../components/Icon';
import { colors, deckColors, shadow } from '../theme';
import { Button, ScreenScroll, StackHeader, EmptyState, Field } from '../components/ui';
import { ListHeader, ListGroup, ListRow, CheckCircle, IconTile, Sheet, HeaderButton, nbIconColor, ui } from '../components/NotebookUI';
import { useApp } from '../state/AppContext';
import { useNav } from '../navigation/Navigator';
import { todayKey, shortDate, relativeDay, daysBetween } from '../utils';
import { Exam, Task } from '../types';
import { useT } from '../i18n';

const WEEKDAY_KEYS = ['calendar.wd.mon', 'calendar.wd.tue', 'calendar.wd.wed', 'calendar.wd.thu', 'calendar.wd.fri', 'calendar.wd.sat', 'calendar.wd.sun'];
const MONTH_KEYS = ['calendar.month.1', 'calendar.month.2', 'calendar.month.3', 'calendar.month.4', 'calendar.month.5', 'calendar.month.6', 'calendar.month.7', 'calendar.month.8', 'calendar.month.9', 'calendar.month.10', 'calendar.month.11', 'calendar.month.12'];

function pad(n: number) { return String(n).padStart(2, '0'); }
function isoFor(y: number, m: number, d: number) { return `${y}-${pad(m + 1)}-${pad(d)}`; }
function monthMatrix(year: number, month: number): (string | null)[] {
  // 6 rows × 7 cols, Monday-first
  const first = new Date(year, month, 1);
  const firstWeekday = (first.getDay() + 6) % 7; // 0 = Monday
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const cells: (string | null)[] = Array(firstWeekday).fill(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(isoFor(year, month, d));
  while (cells.length < 42) cells.push(null);
  return cells;
}

export function CalendarScreen() {
  const { state, addTask, toggleTask, deleteTask, addExam, deleteExam } = useApp();
  const { t, lang } = useT();
  const nav = useNav();
  const today = todayKey();
  const [cursor, setCursor] = useState(() => { const d = new Date(); return { y: d.getFullYear(), m: d.getMonth() }; });
  const [selectedISO, setSelectedISO] = useState<string>(today);
  const [createOpen, setCreateOpen] = useState(false);

  const matrix = useMemo(() => monthMatrix(cursor.y, cursor.m), [cursor]);

  // Markers by date — number of tasks/exams on that day, used to dot the calendar cell.
  const marks = useMemo(() => {
    const m: Record<string, { tasks: number; exams: number; doneAll: boolean }> = {};
    for (const t of state.tasks) {
      m[t.dateISO] = m[t.dateISO] || { tasks: 0, exams: 0, doneAll: true };
      m[t.dateISO].tasks += 1;
      if (!t.done) m[t.dateISO].doneAll = false;
    }
    for (const e of state.exams) {
      m[e.dateISO] = m[e.dateISO] || { tasks: 0, exams: 0, doneAll: true };
      m[e.dateISO].exams += 1;
    }
    return m;
  }, [state.tasks, state.exams]);

  const dayTasks = state.tasks.filter((t) => t.dateISO === selectedISO);
  const dayExams = state.exams.filter((e) => e.dateISO === selectedISO);
  const upcoming = useMemo(() => state.exams
    .filter((e) => daysBetween(today, e.dateISO) >= 0)
    .sort((a, b) => a.dateISO.localeCompare(b.dateISO))
    .slice(0, 3), [state.exams, today]);

  const prevMonth = () => setCursor((c) => c.m === 0 ? { y: c.y - 1, m: 11 } : { y: c.y, m: c.m - 1 });
  const nextMonth = () => setCursor((c) => c.m === 11 ? { y: c.y + 1, m: 0 } : { y: c.y, m: c.m + 1 });

  const trash = (onPress: () => void) => (
    <Pressable onPress={onPress} hitSlop={10} accessibilityRole="button" accessibilityLabel={t('common.delete')}>
      <Ionicons name="trash-outline" size={20} color={colors.textFaint} />
    </Pressable>
  );
  const dayCount = dayExams.length + dayTasks.length;

  return (
    <View style={{ flex: 1 }}>
      <StackHeader title="" onBack={nav.pop} right={<HeaderButton icon="add" raised onPress={() => setCreateOpen(true)} label={t('common.add')} />} />
      <ScreenScroll contentStyle={{ paddingHorizontal: 0, paddingTop: 0 }}>
        <Text style={ui.navTitle}>{t('calendar.title')}</Text>

        {/* Měsíc v jedné vystouplé kartě */}
        <View style={[ui.raised, styles.monthCard]}>
          <View style={styles.monthBar}>
            <Pressable onPress={prevMonth} hitSlop={8} style={styles.monthBtn} accessibilityRole="button"><Ionicons name="chevron-back" size={20} color={colors.primary} /></Pressable>
            <Text style={styles.monthTitle}>{t(MONTH_KEYS[cursor.m])} {cursor.y}</Text>
            <Pressable onPress={nextMonth} hitSlop={8} style={styles.monthBtn} accessibilityRole="button"><Ionicons name="chevron-forward" size={20} color={colors.primary} /></Pressable>
          </View>

          <View style={styles.weekRow}>
            {WEEKDAY_KEYS.map((w) => (
              <Text key={w} style={styles.weekDay}>{t(w)}</Text>
            ))}
          </View>

          <View style={styles.grid}>
            {/* Prázdné řádky na konci měsíce se nevykreslí. */}
            {matrix.slice(0, Math.ceil((matrix.length - [...matrix].reverse().findIndex((x) => x !== null)) / 7) * 7).map((iso, i) => {
              const isToday = iso === today;
              const isSelected = iso === selectedISO;
              const m = iso ? marks[iso] : undefined;
              const day = iso ? Number(iso.slice(-2)) : '';
              const dots = m ? (
                <View style={styles.cellDots}>
                  {m.exams > 0 && <View style={[styles.dot, { backgroundColor: isSelected ? colors.onPrimary : colors.danger }]} />}
                  {m.tasks > 0 && <View style={[styles.dot, { backgroundColor: isSelected ? colors.onPrimary : (m.doneAll ? colors.success : colors.amber) }]} />}
                </View>
              ) : null;
              return (
                <View key={i} style={styles.cellWrap}>
                  {iso ? (
                    <Pressable onPress={() => setSelectedISO(iso)} accessibilityRole="button" accessibilityState={{ selected: isSelected }}>
                      {isSelected ? (
                        <LinearGradient colors={[colors.primary, colors.primaryDark]} style={styles.cell}>
                          <Text style={[styles.cellDay, styles.cellDaySel]}>{day}</Text>
                          {dots}
                        </LinearGradient>
                      ) : (
                        <View style={[styles.cell, isToday && styles.cellToday]}>
                          <Text style={[styles.cellDay, isToday && styles.cellDayToday]}>{day}</Text>
                          {dots}
                        </View>
                      )}
                    </Pressable>
                  ) : null}
                </View>
              );
            })}
          </View>
        </View>

        {/* Vybraný den */}
        <ListHeader title={`${shortDate(selectedISO, lang)} · ${relativeDay(selectedISO, lang)}`} right={`+ ${t('common.add')}`} onRight={() => setCreateOpen(true)} />

        {dayCount === 0 ? (
          <EmptyState icon="calendar-clear-outline" title={t('calendar.emptyTitle')} subtitle={t('calendar.emptySub')} />
        ) : (
          <ListGroup>
            {dayExams.map((ex, i) => (
              <ListRow key={ex.id} icon="school-outline" iconColor={nbIconColor(ex.color)} title={ex.title} wrap
                sub={ex.subject ? `${ex.subject} · ${t('calendar.examLower')}` : t('calendar.exam')}
                trail={trash(() => deleteExam(ex.id))} last={i === dayCount - 1} />
            ))}
            {dayTasks.map((tk, i) => (
              <ListRow key={tk.id} title={tk.title} sub={tk.note || undefined} wrap
                lead={<Pressable onPress={() => toggleTask(tk.id)} hitSlop={8} accessibilityRole="checkbox" accessibilityState={{ checked: tk.done }}><CheckCircle on={tk.done} /></Pressable>}
                titleStyle={tk.done ? { textDecorationLine: 'line-through', color: colors.textMuted } : undefined}
                trail={trash(() => deleteTask(tk.id))} last={dayExams.length + i === dayCount - 1} />
            ))}
          </ListGroup>
        )}

        {upcoming.length > 0 && (
          <>
            <ListHeader title={t('calendar.upcomingExams')} />
            <ListGroup>
              {upcoming.map((ex, i) => {
                const d = daysBetween(today, ex.dateISO);
                return (
                  <ListRow key={ex.id} icon="school-outline" iconColor={nbIconColor(ex.color)} title={ex.title}
                    sub={`${shortDate(ex.dateISO, lang)} · ${t(d === 1 ? 'calendar.inDays1' : d < 5 ? 'calendar.inDays2' : 'calendar.inDays5', { n: d })}`}
                    onPress={() => { setSelectedISO(ex.dateISO); setCursor({ y: Number(ex.dateISO.slice(0, 4)), m: Number(ex.dateISO.slice(5, 7)) - 1 }); }}
                    last={i === upcoming.length - 1} />
                );
              })}
            </ListGroup>
          </>
        )}
      </ScreenScroll>

      <CreateModal visible={createOpen} initialISO={selectedISO} onClose={() => setCreateOpen(false)}
        onCreateTask={(title, dateISO, note) => { addTask({ title, dateISO, note }); setCreateOpen(false); }}
        onCreateExam={(title, subject, dateISO, color) => { addExam({ title, subject, dateISO, color }); setCreateOpen(false); }} />
    </View>
  );
}

function CreateModal({ visible, initialISO, onClose, onCreateTask, onCreateExam }: {
  visible: boolean; initialISO: string; onClose: () => void;
  onCreateTask: (title: string, dateISO: string, note?: string) => void;
  onCreateExam: (title: string, subject: string | undefined, dateISO: string, color: string) => void;
}) {
  const { t } = useT();
  const [kind, setKind] = useState<'task' | 'exam'>('task');
  const [title, setTitle] = useState('');
  const [subject, setSubject] = useState('');
  const [note, setNote] = useState('');
  const [dateISO, setDateISO] = useState(initialISO);
  const [color, setColor] = useState(deckColors[0]);

  React.useEffect(() => { if (visible) { setKind('task'); setTitle(''); setSubject(''); setNote(''); setDateISO(initialISO); setColor(deckColors[0]); } }, [visible, initialISO]);

  const valid = !!title.trim() && /^\d{4}-\d{2}-\d{2}$/.test(dateISO);
  const create = () => {
    if (!valid) return;
    if (kind === 'task') onCreateTask(title.trim(), dateISO, note.trim() || undefined);
    else onCreateExam(title.trim(), subject.trim() || undefined, dateISO, color);
  };

  return (
    <Sheet visible={visible} onClose={onClose} title={t('common.add')}>
      <View style={styles.seg}>
        {(['task', 'exam'] as const).map((k) => (
          <Pressable key={k} onPress={() => setKind(k)} style={[styles.segItem, kind === k && styles.segItemOn]}
            accessibilityRole="tab" accessibilityState={{ selected: kind === k }}>
            <Text style={[styles.segText, kind === k && styles.segTextOn]} numberOfLines={1}>{k === 'task' ? t('calendar.kindTask') : t('calendar.exam')}</Text>
          </Pressable>
        ))}
      </View>

      <View style={{ height: 14 }} />
      <Field value={title} onChangeText={setTitle} placeholder={kind === 'task' ? t('calendar.taskPlaceholder') : t('calendar.examNamePlaceholder')} autoFocus />
      <View style={{ height: 8 }} />

      {kind === 'exam' ? (
        <Field value={subject} onChangeText={setSubject} placeholder={t('calendar.subjectPlaceholder')} />
      ) : (
        <Field value={note} onChangeText={setNote} placeholder={t('calendar.notePlaceholder')} multiline style={{ minHeight: 64 }} />
      )}
      <DateField value={dateISO} onChange={setDateISO} />

      {kind === 'exam' && (
        <>
          <Text style={styles.pickLabel}>{t('calendar.color')}</Text>
          <View style={{ flexDirection: 'row', gap: 4, flexWrap: 'wrap' }}>
            {deckColors.map((c) => (
              <Pressable key={c} onPress={() => setColor(c)} style={[styles.swRing, color === c && { borderColor: colors.primary }]}
                accessibilityRole="radio" accessibilityState={{ checked: color === c }}>
                <View style={[styles.colorPick, { backgroundColor: c }]} />
              </Pressable>
            ))}
          </View>
        </>
      )}

      <View style={{ flexDirection: 'row', gap: 10, marginTop: 20 }}>
        <Button title={t('common.cancel')} variant="secondary" onPress={onClose} style={{ flex: 1 }} />
        <Button title={t('common.add')} onPress={create} disabled={!valid} style={{ flex: 1 }} />
      </View>
    </Sheet>
  );
}

function DateField({ value, onChange }: { value: string; onChange: (iso: string) => void }) {
  const { t } = useT();
  if (Platform.OS === 'web') {
    return (
      <View>
        <Text style={styles.pickLabel}>{t('calendar.date')}</Text>
        {/* @ts-ignore — RN-web passes <input type> through */}
        <input type="date" value={value} onChange={(e: any) => onChange(e.target.value)}
          style={{ background: colors.bgAlt, border: 0, outline: 'none', borderRadius: 12, padding: '13px 14px', fontSize: 17, color: colors.text, width: '100%', boxSizing: 'border-box', fontFamily: 'inherit' as any, colorScheme: 'light dark' as any }} />
      </View>
    );
  }
  return (
    <View>
      <Text style={styles.pickLabel}>{t('calendar.dateManual')}</Text>
      <TextInput value={value ? formatHuman(value) : ''} onChangeText={(v) => onChange(parseHuman(v))}
        placeholder={t('calendar.datePlaceholder')} placeholderTextColor={colors.textFaint} style={styles.input} keyboardType="numbers-and-punctuation" />
    </View>
  );
}
function formatHuman(iso: string): string { if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso; const [y, m, d] = iso.split('-'); return `${d}.${m}.${y}`; }
function parseHuman(s: string): string { const m = s.match(/^(\d{1,2})[.\/-](\d{1,2})[.\/-](\d{2,4})/); if (!m) return s; let [, d, mo, y] = m; if (y.length === 2) y = '20' + y; return `${y}-${mo.padStart(2, '0')}-${d.padStart(2, '0')}`; }

const styles = StyleSheet.create({
  monthCard: { marginHorizontal: 16, marginTop: 12, borderRadius: 18, paddingVertical: 12, paddingHorizontal: 10 },
  monthBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 6, paddingBottom: 10 },
  monthBtn: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  monthTitle: { fontSize: 17, fontWeight: '600', color: colors.text },
  weekRow: { flexDirection: 'row', paddingBottom: 4 },
  weekDay: { flex: 1, textAlign: 'center', fontSize: 12, color: colors.textMuted },
  grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 4 },
  cellWrap: { width: '14.2857%', height: 40, alignItems: 'center', justifyContent: 'center' },
  cell: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  cellToday: { borderWidth: 1.5, borderColor: colors.primary },
  cellDay: { fontSize: 16, color: colors.text, fontVariant: ['tabular-nums'] },
  cellDaySel: { color: colors.onPrimary, fontWeight: '600' },
  cellDayToday: { color: colors.primary, fontWeight: '600' },
  cellDots: { position: 'absolute', bottom: 4, flexDirection: 'row', gap: 2 },
  dot: { width: 5, height: 5, borderRadius: 3 },
  seg: { flexDirection: 'row', backgroundColor: colors.bgAlt, borderRadius: 12, padding: 3, gap: 2 },
  segItem: { flex: 1, height: 32, alignItems: 'center', justifyContent: 'center', borderRadius: 9, paddingHorizontal: 6 },
  segItemOn: { backgroundColor: colors.surface, ...shadow.soft },
  segText: { fontSize: 14, fontWeight: '600', color: colors.textMuted },
  segTextOn: { color: colors.text },
  input: { backgroundColor: colors.bgAlt, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 13, fontSize: 17, color: colors.text },
  pickLabel: { fontSize: 13, color: colors.textMuted, marginTop: 14, marginBottom: 6, marginHorizontal: 2 },
  swRing: { width: 38, height: 38, borderRadius: 19, borderWidth: 2, borderColor: 'transparent', alignItems: 'center', justifyContent: 'center' },
  colorPick: { width: 30, height: 30, borderRadius: 15 },
});
