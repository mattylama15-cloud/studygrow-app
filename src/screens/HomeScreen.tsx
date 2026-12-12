import React from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Circle } from 'react-native-svg';
import { Icon as Ionicons } from '../components/Icon';
import { colors, radius, shadow } from '../theme';
import { Button, ScreenScroll } from '../components/ui';
import { useApp } from '../state/AppContext';
import { useNav } from '../navigation/Navigator';
import { isDue, deckMastery } from '../srs';
import { todayKey, daysBetween, shortDate } from '../utils';
import { findWeakCards } from '../coach';
import { useT } from '../i18n';
import { useCredits, remainingFraction } from '../credits';
import { FocusStrip } from '../components/FocusStrip';

// Datum v hlavičce — den v týdnu a datum. Střízlivé, bez hravých hlášek.
const DAYS_CS = ['Neděle', 'Pondělí', 'Úterý', 'Středa', 'Čtvrtek', 'Pátek', 'Sobota'];
const MONTHS_CS = ['ledna', 'února', 'března', 'dubna', 'května', 'června',
  'července', 'srpna', 'září', 'října', 'listopadu', 'prosince'];
const DAYS_EN = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS_EN = ['January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'];
const DAYS_DE = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];
const MONTHS_DE = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni',
  'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
const DAYS_ES = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const MONTHS_ES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
  'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

function dateLine(lang: string): string {
  const d = new Date();
  if (lang === 'cs') return `${DAYS_CS[d.getDay()]} ${d.getDate()}. ${MONTHS_CS[d.getMonth()]}`;
  if (lang === 'de') return `${DAYS_DE[d.getDay()]}, ${d.getDate()}. ${MONTHS_DE[d.getMonth()]}`;
  // Ve španělštině se den v týdnu i měsíc píší malým písmenem.
  if (lang === 'es') return `${DAYS_ES[d.getDay()]}, ${d.getDate()} de ${MONTHS_ES[d.getMonth()]}`;
  return `${DAYS_EN[d.getDay()]}, ${MONTHS_EN[d.getMonth()]} ${d.getDate()}`;
}

// Čeština má tři tvary (1 / 2–4 / 5+), angličtina a němčina dva.
const plural = (n: number, k1: string, k2: string, k5: string) => (n === 1 ? k1 : n >= 2 && n <= 4 ? k2 : k5);

// Dny aktuálního týdne (Po–Ne): hotovo / dnes / zbytek. Počítá se ze série
// a posledního aktivního dne, jiná historie se neukládá.
function weekState(streak: number, lastActive: string | null) {
  const now = new Date();
  const mondayOffset = (now.getDay() + 6) % 7;
  const today = todayKey();
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - mondayOffset + i);
    const key = todayKey(d);
    const done = !!lastActive && streak > 0 && key <= lastActive && daysBetween(key, lastActive) < streak;
    return { done, isToday: key === today };
  });
}

export function HomeScreen() {
  const { state } = useApp();
  const nav = useNav();
  const { t, lang } = useT();
  const credits = useCredits();
  const { stats } = state;

  const now = Date.now();
  const today = todayKey();
  const activeToday = stats.lastActiveDay === today;
  const week = weekState(stats.streak, stats.lastActiveDay);
  const dayLabels = t('home.weekDays').split(',');
  const creditPct = Math.round(remainingFraction(credits) * 100);

  // Balíček k pokračování = ten s nejvíc kartičkami k opakování.
  const decks = state.decks.map((d) => {
    const cards = state.cards.filter((c) => c.deckId === d.id);
    return { deck: d, cards, due: cards.filter((c) => isDue(c, now)).length };
  }).filter((x) => x.cards.length > 0).sort((a, b) => b.due - a.due);
  const cont = decks[0];

  const nextExam = state.exams
    .filter((e) => daysBetween(today, e.dateISO) >= 0)
    .sort((a, b) => a.dateISO.localeCompare(b.dateISO))[0];
  const weakCount = findWeakCards(state, 99).length;

  return (
    <View style={{ flex: 1 }}>
      <ScreenScroll contentStyle={{ paddingHorizontal: 0, paddingTop: 4 }}>
        {/* hlavička: datum a velký nadpis, vpravo zbývající kredity */}
        <View style={styles.hdr}>
          <View style={{ flex: 1 }}>
            <Text style={styles.date}>{dateLine(lang)}</Text>
            <Text style={styles.lt}>{t('tab.home')}</Text>
          </View>
          <Pressable onPress={() => nav.push('Plan')} hitSlop={8} accessibilityRole="button"
            accessibilityLabel={t('home.creditsLabel', { n: creditPct })} style={[styles.cred, styles.raised]}>
            <MiniRing fraction={credits ? remainingFraction(credits) : 0} />
            <Text style={styles.credText}>{credits ? `${creditPct} %` : '–'}</Text>
          </Pressable>
        </View>

        <View style={{ paddingHorizontal: 16 }}><FocusStrip /></View>

        {/* série: tento týden po dnech */}
        <View style={[styles.streak, styles.raised]}>
          <View style={{ flexShrink: 1 }}>
            <Text style={styles.streakTitle} numberOfLines={1}>
              {stats.streak > 0 ? t(plural(stats.streak, 'home.streakIn1', 'home.streakIn2', 'home.streakIn5'), { n: stats.streak }) : t('home.streakNew')}
            </Text>
            <Text style={styles.streakSub} numberOfLines={1}>
              {stats.streak > 0 ? (activeToday ? t('home.todayDone') : t('home.todayNothing')) : t('home.streakNewSub')}
            </Text>
          </View>
          <View style={styles.week}>
            {week.map((d, i) => (
              <View key={i} style={styles.weekDay}>
                {d.done ? (
                  <LinearGradient colors={[colors.primary, colors.primaryDark]} style={styles.dot}>
                    <Ionicons name="checkmark" size={11} color={colors.onPrimary} weight="bold" />
                  </LinearGradient>
                ) : (
                  <View style={[styles.dot, styles.dotEmpty, d.isToday && styles.dotToday]} />
                )}
                <Text style={styles.weekLabel}>{dayLabels[i]}</Text>
              </View>
            ))}
          </View>
        </View>

        {/* pokračovat: jedna věc, kterou máš dnes udělat */}
        <View style={[styles.hero, styles.raised]}>
          {cont ? (
            <>
              <Text style={styles.heroTitle} numberOfLines={1}>{cont.deck.title}</Text>
              <Text style={styles.heroSub} numberOfLines={1}>
                {[cont.deck.subject,
                  cont.due > 0 ? t(plural(cont.due, 'home.cards1', 'home.cards2', 'home.cards5'), { n: cont.due }) : t('home.allDone'),
                  cont.due > 0 ? t('home.aboutMin', { n: Math.max(1, Math.ceil(cont.due / 4)) }) : null,
                ].filter(Boolean).join(' · ')}
              </Text>
              <View style={styles.progTrack}>
                <LinearGradient colors={[colors.primary, colors.primaryDark]} start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }}
                  style={[styles.progFill, { width: `${Math.max(4, Math.round(deckMastery(cont.cards) * 100))}%` }]} />
              </View>
              <View style={styles.btns}>
                <Button title={cont.due > 0 ? t('home.review') : t('home.practice')} icon="play" style={{ flex: 1 }}
                  onPress={() => nav.push('Study', { deckId: cont.deck.id })} />
                <Button title={t('action.focus.title')} icon="timer-outline" variant="secondary" style={{ flex: 1 }}
                  onPress={() => nav.setTab('Focus')} />
              </View>
            </>
          ) : (
            <>
              <Text style={styles.heroTitle}>{t('home.emptyTitle')}</Text>
              <Text style={[styles.heroSub, { lineHeight: 20 }]}>{t('home.emptySub')}</Text>
              <View style={styles.btns}>
                <Button title={t('home.create')} icon="add" style={{ flex: 1 }} onPress={() => nav.setTab('Decks')} />
                <Button title={t('action.focus.title')} icon="timer-outline" variant="secondary" style={{ flex: 1 }}
                  onPress={() => nav.setTab('Focus')} />
              </View>
            </>
          )}
        </View>

        {/* nástroje: všechno ostatní v jednom klidném seznamu */}
        <Text style={styles.sh}>{t('home.tools')}</Text>
        <View style={[styles.group, styles.raised]}>
          <Row icon="help-circle-outline" title={t('action.quiz.title')} onPress={() => nav.push('QuizSetup')} />
          <Row icon="refresh-outline" title={t('home.weakSpots')} value={weakCount > 0 ? String(weakCount) : undefined} onPress={() => nav.push('Coach')} />
          <Row icon="notebook" title={t('home.notesNotebooks')} value={state.notes.length > 0 ? String(state.notes.length) : undefined} onPress={() => nav.push('Notes')} />
          <Row icon="calendar-outline" title={t('action.calendar.title')} value={nextExam ? shortDate(nextExam.dateISO, lang) : undefined} onPress={() => nav.push('Calendar')} />
          <Row icon="school-outline" title={t('action.afterClass.title')} onPress={() => nav.push('AfterClass')} />
          <Row icon="people-outline" title={t('action.together.title')} onPress={() => nav.push('StudyTogether')} last />
        </View>
      </ScreenScroll>
    </View>
  );
}

// Malé kolečko kreditů v hlavičce
function MiniRing({ fraction }: { fraction: number }) {
  const r = 8, c = 2 * Math.PI * r;
  return (
    <Svg width={20} height={20} style={{ transform: [{ rotate: '-90deg' }] }}>
      <Circle cx={10} cy={10} r={r} stroke={colors.border} strokeWidth={3} fill="none" />
      <Circle cx={10} cy={10} r={r} stroke={colors.primary} strokeWidth={3} fill="none"
        strokeDasharray={`${c}`} strokeDashoffset={c * (1 - fraction)} strokeLinecap="round" />
    </Svg>
  );
}

// Řádek seznamu: ikona v malé vystouplé dlaždici, název, hodnota, šipka
function Row({ icon, title, value, onPress, last }: { icon: string; title: string; value?: string; onPress: () => void; last?: boolean }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.surfaceMuted }]}>
      <LinearGradient colors={colors.tile} style={styles.rowIcon}>
        <Ionicons name={icon} size={19} color={colors.primary} />
      </LinearGradient>
      <View style={[styles.rowBody, !last && styles.rowSep]}>
        <Text style={styles.rowTitle} numberOfLines={1}>{title}</Text>
        {value ? <Text style={styles.rowValue} numberOfLines={1}>{value}</Text> : null}
        <Ionicons name="chevron-forward" size={15} color={colors.textFaint} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  raised: { backgroundColor: colors.surface, borderWidth: 0.5, borderColor: colors.edge, ...shadow.card },
  hdr: { flexDirection: 'row', alignItems: 'flex-end', paddingHorizontal: 16, gap: 10 },
  date: { fontSize: 15, color: colors.textMuted },
  lt: { fontSize: 34, fontWeight: '700', color: colors.text, letterSpacing: -0.6, lineHeight: 40 },
  cred: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 34, paddingLeft: 9, paddingRight: 13, borderRadius: 17, marginBottom: 4 },
  credText: { fontSize: 15, fontWeight: '600', color: colors.text },

  streak: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginHorizontal: 16, marginTop: 14, paddingVertical: 11, paddingHorizontal: 14, borderRadius: 16 },
  streakTitle: { fontSize: 17, fontWeight: '600', color: colors.text },
  streakSub: { fontSize: 14, color: colors.textMuted, marginTop: 1 },
  week: { flexDirection: 'row', gap: 3, flexShrink: 0 },
  weekDay: { width: 20, alignItems: 'center', gap: 3 },
  dot: { width: 18, height: 18, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  dotEmpty: { backgroundColor: colors.bgAlt },
  dotToday: { backgroundColor: 'transparent', borderWidth: 2, borderColor: colors.primary },
  weekLabel: { fontSize: 11, color: colors.textMuted },

  hero: { marginHorizontal: 16, marginTop: 12, borderRadius: radius.lg, paddingHorizontal: 16, paddingTop: 15, paddingBottom: 16 },
  heroTitle: { fontSize: 20, fontWeight: '600', color: colors.text, letterSpacing: -0.3 },
  heroSub: { fontSize: 15, color: colors.textMuted, marginTop: 3 },
  progTrack: { height: 6, borderRadius: 3, backgroundColor: colors.bgAlt, marginTop: 12, overflow: 'hidden' },
  progFill: { height: 6, borderRadius: 3 },
  btns: { flexDirection: 'row', gap: 10, marginTop: 14 },

  sh: { fontSize: 13, color: colors.textMuted, textTransform: 'uppercase', paddingHorizontal: 32, marginTop: 22, marginBottom: 8 },
  group: { marginHorizontal: 16, borderRadius: 16, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingLeft: 14, minHeight: 46 },
  rowIcon: { width: 30, height: 30, borderRadius: 9, alignItems: 'center', justifyContent: 'center', borderWidth: 0.5, borderColor: colors.edge, ...shadow.soft },
  rowBody: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'stretch', paddingRight: 14, minHeight: 46 },
  rowSep: { borderBottomWidth: 0.5, borderBottomColor: colors.border },
  rowTitle: { flex: 1, fontSize: 17, color: colors.text, letterSpacing: -0.4 },
  rowValue: { fontSize: 17, color: colors.textMuted, maxWidth: 140 },
});
