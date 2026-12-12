import React, { useState } from 'react';
import { View, Text, StyleSheet, Pressable, ScrollView, KeyboardAvoidingView, Platform } from 'react-native';
import { Modal } from '../components/Modal';
import { Icon as Ionicons } from '../components/Icon';
import { LinearGradient } from 'expo-linear-gradient';
import { colors, shadow, deckColors, deckEmojis } from '../theme';
import { Button, EmptyState, Field, ScreenScroll, SectionHeader } from '../components/ui';
import { useApp } from '../state/AppContext';
import { useNav } from '../navigation/Navigator';
import { HorizontalScroll } from '../navigation/swipe';
import { deckMastery, isDue } from '../srs';
import { useT } from '../i18n';
import { FocusStrip } from '../components/FocusStrip';

// Balíčky mají uložené emoji (data se nemění). Zobrazujeme místo něj ikonu
// v jednotném stylu appky, obarvenou barvou balíčku.
const EMOJI_ICON: Record<string, string> = {
  '📚': 'book', '🧮': 'calculator', '🧪': 'flask', '🧬': 'leaf', '🌍': 'earth', '🗣️': 'language',
  '💻': 'code-slash', '🎨': 'color-palette', '⚖️': 'document-text', '🏛️': 'school', '🩺': 'add-circle', '📐': 'cube',
};
export const deckIcon = (emoji?: string) => (emoji && EMOJI_ICON[emoji]) || 'albums';

// Předměty, které appka zakládá sama, jsou uložené v jazyce platném při
// vzniku balíčku. Při zobrazení je přeložíme do aktuálního jazyka; filtruje
// se dál podle uložené hodnoty, takže starší balíčky zůstanou spárované.
export function subjectLabel(s: string, t: (k: string) => string) {
  const known: Record<string, string> = {
    'Poznámky': 'notes.title', 'Notes': 'notes.title',
    'Z kvízů': 'coach.fromQuizzes', 'From quizzes': 'coach.fromQuizzes',
  };
  return known[s] ? t(known[s]) : s;
}

export function DecksScreen() {
  const { state, addDeck } = useApp();
  const nav = useNav();
  const { t } = useT();
  const [showCreate, setShowCreate] = useState(false);
  const [subjectFilter, setSubjectFilter] = useState<string | null>(null);

  const now = Date.now();
  const totalDue = state.cards.filter((c) => isDue(c, now)).length;
  const showSubject = (s: string) => subjectLabel(s, t);

  // Unique subjects across all decks, sorted alphabetically.
  const subjects = Array.from(new Set(state.decks.map((d) => d.subject).filter((s): s is string => !!s && s.trim().length > 0))).sort();
  const filteredDecks = subjectFilter ? state.decks.filter((d) => d.subject === subjectFilter) : state.decks;

  return (
    <View style={{ flex: 1 }}>
      <ScreenScroll contentStyle={{ paddingHorizontal: 0, paddingTop: 4 }}>
        {/* hlavička: velký nadpis, počet, vpravo nový balíček */}
        <View style={styles.hdr}>
          <View style={{ flex: 1 }}>
            <Text style={styles.lt}>{t('decks.title')}</Text>
            <Text style={styles.sub}>{t('decks.summary', { d: state.decks.length, c: state.cards.length })}</Text>
          </View>
          <Pressable onPress={() => setShowCreate(true)} hitSlop={8} accessibilityRole="button" accessibilityLabel={t('decks.newDeck')}
            style={({ pressed }) => [styles.roundBtn, pressed && { opacity: 0.7 }]}>
            <Ionicons name="add" size={20} color={colors.primary} />
          </Pressable>
        </View>

        <View style={{ paddingHorizontal: 16 }}><FocusStrip /></View>

        {/* k opakování — jen když něco čeká */}
        {totalDue > 0 && (
          <Pressable onPress={() => nav.push('Study', { mode: 'all' })} style={({ pressed }) => [styles.banner, pressed && { opacity: 0.8 }]}>
            <Ionicons name="flash" size={22} color={colors.primary} />
            <View style={{ flex: 1 }}>
              <Text style={styles.bannerTitle}>{t('decks.dueTitle', { n: totalDue })}</Text>
              <Text style={styles.bannerSub}>{t('decks.dueAll')} · {t('home.aboutMin', { n: Math.max(1, Math.ceil(totalDue / 4)) })}</Text>
            </View>
            <Ionicons name="chevron-forward" size={15} color={colors.textFaint} />
          </Pressable>
        )}

        {state.decks.length > 0 && <SectionHeader title={t('decks.yourDecks')} />}

        {subjects.length > 0 && (
          <HorizontalScroll contentContainerStyle={styles.filterRow}>
            <Pressable onPress={() => setSubjectFilter(null)} style={[styles.chip, !subjectFilter && styles.chipActive]}>
              <Text style={[styles.chipText, !subjectFilter && styles.chipTextActive]}>{t('decks.all')}</Text>
            </Pressable>
            {subjects.map((s) => (
              <Pressable key={s} onPress={() => setSubjectFilter(s === subjectFilter ? null : s)}
                style={[styles.chip, subjectFilter === s && styles.chipActive]}>
                <Text style={[styles.chipText, subjectFilter === s && styles.chipTextActive]}>{showSubject(s)}</Text>
              </Pressable>
            ))}
          </HorizontalScroll>
        )}

        {state.decks.length === 0 && (
          <View style={{ paddingTop: 40, alignItems: 'center' }}>
            <EmptyState
              icon="albums-outline"
              title={t('decks.emptyTitle')}
              subtitle={t('decks.emptySub')}
            />
            <View style={{ marginTop: 16, width: 200 }}>
              <Button title={t('decks.newDeck')} icon="add" onPress={() => setShowCreate(true)} />
            </View>
          </View>
        )}

        {/* balíčky: jeden seskupený seznam */}
        {filteredDecks.length > 0 && (
          <View style={[styles.group, styles.raised, { marginTop: 12 }]}>
            {filteredDecks.map((deck, i) => {
              const cards = state.cards.filter((c) => c.deckId === deck.id);
              const due = cards.filter((c) => isDue(c, now)).length;
              const mastery = Math.round(deckMastery(cards) * 100);
              const last = i === filteredDecks.length - 1;
              return (
                <Pressable key={deck.id} onPress={() => nav.push('DeckDetail', { deckId: deck.id })}
                  style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.surfaceMuted }]}>
                  <LinearGradient colors={colors.tile} style={styles.rowIcon}>
                    <Ionicons name={deckIcon(deck.emoji)} size={19} color={deck.color || colors.primary} />
                  </LinearGradient>
                  <View style={[styles.rowBody, !last && styles.rowSep]}>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={styles.rowTitle} numberOfLines={1}>{deck.title}</Text>
                      <Text style={styles.rowSub} numberOfLines={1}>{t('decks.cardCount', { n: cards.length })}{deck.subject ? ` · ${showSubject(deck.subject)}` : ''}</Text>
                    </View>
                    {due > 0 ? (
                      <View style={[styles.pill, { backgroundColor: colors.amberSoft }]}><Text style={[styles.pillText, { color: colors.amber }]}>{t('decks.dueToday', { n: due })}</Text></View>
                    ) : (
                      <View style={[styles.pill, { backgroundColor: colors.primarySoft }]}><Text style={[styles.pillText, { color: colors.primary }]}>{mastery} %</Text></View>
                    )}
                    <Ionicons name="chevron-forward" size={15} color={colors.textFaint} />
                  </View>
                </Pressable>
              );
            })}
          </View>
        )}

        {state.decks.length > 0 && (
          <View style={{ paddingHorizontal: 16, marginTop: 12 }}>
            <Button title={t('decks.newDeck')} icon="add" variant="secondary" onPress={() => setShowCreate(true)} />
          </View>
        )}
      </ScreenScroll>

      <CreateDeckModal visible={showCreate} onClose={() => setShowCreate(false)} onCreate={(d) => { const deck = addDeck(d); setShowCreate(false); nav.push('DeckDetail', { deckId: deck.id }); }} />
    </View>
  );
}

export function CreateDeckModal({ visible, onClose, onCreate }: {
  visible: boolean; onClose: () => void; onCreate: (d: { title: string; subject?: string; emoji: string; color: string }) => void;
}) {
  const { t } = useT();
  const [title, setTitle] = useState('');
  const [subject, setSubject] = useState('');
  const [emoji, setEmoji] = useState(deckEmojis[0]);
  const [color, setColor] = useState(deckColors[0]);

  const create = () => {
    if (!title.trim()) return;
    onCreate({ title: title.trim(), subject: subject.trim() || undefined, emoji, color });
    setTitle(''); setSubject(''); setEmoji(deckEmojis[0]); setColor(deckColors[0]);
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <KeyboardAvoidingView style={styles.modalBackdrop} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={styles.modalSheet}>
          <View style={styles.modalHandle} />
          <Text style={styles.modalTitle}>{t('decks.newDeck')}</Text>
          <Field value={title} onChangeText={setTitle} placeholder={t('decks.namePlaceholder')} autoFocus />
          <View style={{ height: 10 }} />
          <Field value={subject} onChangeText={setSubject} placeholder={t('decks.subjectPlaceholder')} />

          <Text style={styles.pickLabel}>{t('decks.icon')}</Text>
          <HorizontalScroll contentContainerStyle={{ gap: 8, paddingVertical: 4, paddingHorizontal: 2 }}>
            {deckEmojis.map((e) => (
              <Pressable key={e} onPress={() => setEmoji(e)} accessibilityRole="button" accessibilityState={{ selected: emoji === e }}>
                <LinearGradient colors={colors.tile} style={[styles.iconPick, emoji === e && styles.iconPickOn]}>
                  <Ionicons name={deckIcon(e)} size={22} color={color} />
                </LinearGradient>
              </Pressable>
            ))}
          </HorizontalScroll>

          <Text style={styles.pickLabel}>{t('decks.color')}</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {deckColors.map((c) => (
              <Pressable key={c} onPress={() => setColor(c)} style={[styles.colorRing, color === c && { borderColor: colors.primary }]}>
                <View style={[styles.colorPick, { backgroundColor: c }]} />
              </Pressable>
            ))}
          </View>

          <View style={{ flexDirection: 'row', gap: 10, marginTop: 20 }}>
            <Button title={t('common.cancel')} variant="secondary" onPress={onClose} style={{ flex: 1 }} />
            <Button title={t('decks.create')} onPress={create} disabled={!title.trim()} style={{ flex: 1 }} />
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  raised: { backgroundColor: colors.surface, borderWidth: 0.5, borderColor: colors.edge, ...shadow.card },
  hdr: { flexDirection: 'row', alignItems: 'flex-end', paddingHorizontal: 16, gap: 10 },
  lt: { fontSize: 34, fontWeight: '700', color: colors.text, letterSpacing: -0.6, lineHeight: 40 },
  sub: { fontSize: 15, color: colors.textMuted, marginTop: 2 },
  roundBtn: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', marginBottom: 4, backgroundColor: colors.surface, borderWidth: 0.5, borderColor: colors.edge, ...shadow.soft },

  banner: { flexDirection: 'row', alignItems: 'center', gap: 10, marginHorizontal: 16, marginTop: 12, paddingVertical: 11, paddingHorizontal: 14, borderRadius: 14, backgroundColor: colors.primarySoft },
  bannerTitle: { fontSize: 15, fontWeight: '600', color: colors.text },
  bannerSub: { fontSize: 14, color: colors.textMuted, marginTop: 1 },

  filterRow: { gap: 8, paddingHorizontal: 16, paddingTop: 2, paddingBottom: 6 },
  chip: { height: 34, paddingHorizontal: 14, borderRadius: 17, justifyContent: 'center', backgroundColor: colors.surface, borderWidth: 0.5, borderColor: colors.edge, ...shadow.soft },
  chipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { color: colors.text, fontWeight: '500', fontSize: 15 },
  chipTextActive: { color: colors.onPrimary },

  group: { marginHorizontal: 16, borderRadius: 16, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingLeft: 14 },
  rowIcon: { width: 30, height: 30, borderRadius: 9, alignItems: 'center', justifyContent: 'center', borderWidth: 0.5, borderColor: colors.edge, ...shadow.soft },
  rowBody: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'stretch', paddingRight: 14, paddingVertical: 9, minHeight: 58 },
  rowSep: { borderBottomWidth: 0.5, borderBottomColor: colors.border },
  rowTitle: { fontSize: 17, color: colors.text, letterSpacing: -0.4 },
  rowSub: { fontSize: 13, color: colors.textMuted, marginTop: 1 },
  pill: { height: 24, paddingHorizontal: 9, borderRadius: 12, justifyContent: 'center' },
  pillText: { fontSize: 13, fontWeight: '600' },

  modalBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'flex-end' },
  modalSheet: { backgroundColor: colors.surface, borderTopLeftRadius: 26, borderTopRightRadius: 26, paddingHorizontal: 16, paddingTop: 8, paddingBottom: 34 },
  modalHandle: { width: 36, height: 5, borderRadius: 3, backgroundColor: colors.borderStrong, alignSelf: 'center', marginBottom: 10 },
  modalTitle: { fontSize: 20, fontWeight: '700', color: colors.text, letterSpacing: -0.4, marginBottom: 14 },
  pickLabel: { fontSize: 13, color: colors.textMuted, marginTop: 14, marginBottom: 6, marginLeft: 2 },
  iconPick: { width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center', borderWidth: 0.5, borderColor: colors.edge, ...shadow.soft },
  iconPickOn: { borderWidth: 2, borderColor: colors.primary },
  colorRing: { width: 36, height: 36, borderRadius: 18, borderWidth: 2, borderColor: 'transparent', alignItems: 'center', justifyContent: 'center' },
  colorPick: { width: 28, height: 28, borderRadius: 14 },
});
