// Obsah jednoho sešitu: poznámky, balíčky kartiček a testy + přidávání.
import React, { useState } from 'react';
import { View, Text, StyleSheet, ScrollView } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Icon as Ionicons } from '../components/Icon';
import { colors, shadow } from '../theme';
import { StackHeader, Button, EmptyState } from '../components/ui';
import { NotebookModal, nbIconColor, ListHeader, ListGroup, ListRow, Sheet, Dialog, DotsMenu, HeaderButton } from '../components/NotebookUI';
import { CreateDeckModal } from './DecksScreen';
import { useApp } from '../state/AppContext';
import { useNav } from '../navigation/Navigator';
import { useT } from '../i18n';
import { shortDate, todayKey } from '../utils';

type Kind = 'note' | 'deck' | 'quiz';

export function NotebookScreen({ params }: { params?: Record<string, any> }) {
  const { state, addNote, addDeck, updateNotebook, deleteNotebook, moveToNotebook } = useApp();
  const nav = useNav();
  const { t, lang } = useT();
  const id = params?.notebookId as string;
  const nb = state.notebooks.find((n) => n.id === id);

  const [addOpen, setAddOpen] = useState(false);
  const [pickOpen, setPickOpen] = useState(false);
  const [deckOpen, setDeckOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [confirmDel, setConfirmDel] = useState(false);

  if (!nb) {
    return (
      <View style={{ flex: 1 }}>
        <StackHeader title="" onBack={nav.pop} />
        <EmptyState icon="book-outline" title={t('nb.notFound')} />
      </View>
    );
  }

  const notes = state.notes.filter((n) => n.notebookId === id);
  const decks = state.decks.filter((d) => d.notebookId === id);
  const quizzes = state.savedQuizzes.filter((q) => q.notebookId === id);
  const cardCount = (deckId: string) => state.cards.filter((c) => c.deckId === deckId).length;
  const empty = notes.length + decks.length + quizzes.length === 0;
  // 1 / 2–4 / 5+ (čeština); ukazují se jen nenulové počty.
  const plural = (base: string, n: number) => t(`${base}${n === 1 ? 1 : n >= 2 && n <= 4 ? 2 : 5}`, { n });
  const summary = [
    notes.length ? plural('nb.cNotes', notes.length) : '',
    decks.length ? plural('nb.cDecks', decks.length) : '',
    quizzes.length ? plural('nb.cTests', quizzes.length) : '',
  ].filter(Boolean).join(' · ');

  const row = (key: string, icon: keyof typeof Ionicons.glyphMap, title: string, meta: string, onPress: () => void, last: boolean) => (
    <ListRow key={key} icon={icon} title={title} sub={meta || undefined} onPress={onPress} last={last} />
  );

  const section = (title: string, count: number, children: React.ReactNode) => count === 0 ? null : (
    <>
      <ListHeader title={title} right={String(count)} />
      <ListGroup>{children}</ListGroup>
    </>
  );

  // Věci, které ještě nejsou v tomhle sešitu (pro „Vložit existující“).
  const others: { kind: Kind; id: string; title: string; icon: keyof typeof Ionicons.glyphMap; inOther: boolean }[] = [
    ...state.notes.filter((n) => n.notebookId !== id).map((n) => ({ kind: 'note' as Kind, id: n.id, title: n.title?.trim() || t('note.untitled'), icon: 'document-text-outline' as const, inOther: !!n.notebookId })),
    ...state.decks.filter((d) => d.notebookId !== id).map((d) => ({ kind: 'deck' as Kind, id: d.id, title: d.title, icon: 'albums-outline' as const, inOther: !!d.notebookId })),
    ...state.savedQuizzes.filter((q) => q.notebookId !== id).map((q) => ({ kind: 'quiz' as Kind, id: q.id, title: q.title || t('savedQuizzes.untitled'), icon: 'checkbox-outline' as const, inOther: !!q.notebookId })),
  ];
  const nbName = (itemNb?: string) => state.notebooks.find((n) => n.id === itemNb)?.name;

  return (
    <View style={{ flex: 1 }}>
      <StackHeader title="" onBack={nav.pop} right={<HeaderButton icon="ellipsis-horizontal" onPress={() => setMenuOpen(true)} label={t('note.more')} />} />
      <ScrollView style={{ flex: 1, backgroundColor: colors.bg }} contentContainerStyle={{ paddingTop: 4, paddingBottom: 120 }}>
        <View style={styles.hero}>
          <LinearGradient colors={colors.tile} style={styles.heroIcon}>
            <Ionicons name={(nb.icon as any) || 'book'} size={30} color={nbIconColor(nb.color)} />
          </LinearGradient>
          <View style={{ flex: 1 }}>
            <Text style={styles.heroName} numberOfLines={2}>{nb.name}</Text>
            {!empty && <Text style={styles.heroMeta}>{summary}</Text>}
          </View>
        </View>

        {empty && <Text style={styles.empty}>{t('nb.empty')}</Text>}

        {section(t('nb.notes'), notes.length, notes.map((n, i) =>
          row(n.id, 'document-text-outline', n.title?.trim() || t('note.untitled'), shortDate(todayKey(new Date(n.updatedAt)), lang), () => nav.push('NoteEditor', { noteId: n.id }), i === notes.length - 1)))}
        {section(t('nb.decks'), decks.length, decks.map((d, i) =>
          row(d.id, 'albums-outline', d.title, t('quickCheck.nCards' + (cardCount(d.id) === 1 ? '1' : cardCount(d.id) >= 2 && cardCount(d.id) <= 4 ? '2' : '5'), { n: cardCount(d.id) }), () => nav.push('DeckDetail', { deckId: d.id }), i === decks.length - 1)))}
        {section(t('nb.tests'), quizzes.length, quizzes.map((q, i) =>
          row(q.id, 'help-circle-outline', q.title || t('savedQuizzes.untitled'), t('quickCheck.nQuestions' + (q.questions.length === 1 ? '1' : q.questions.length >= 2 && q.questions.length <= 4 ? '2' : '5'), { n: q.questions.length }), () => nav.push('Quiz', { savedQuizId: q.id, title: q.title }), i === quizzes.length - 1)))}
      </ScrollView>

      <View style={styles.bottom}>
        <Button title={t('nb.add')} icon="add" onPress={() => setAddOpen(true)} />
      </View>

      {/* Přidat: nové věci nebo vložit existující */}
      <Sheet visible={addOpen} onClose={() => setAddOpen(false)} title={t('nb.addTo', { name: nb.name })}>
        <ListGroup style={{ marginHorizontal: 0 }}>
          <ListRow icon="document-text-outline" title={t('nb.newNote')} onPress={() => { setAddOpen(false); const n = addNote({ notebookId: id }); nav.push('NoteEditor', { noteId: n.id }); }} />
          <ListRow icon="albums-outline" title={t('nb.newDeck')} onPress={() => { setAddOpen(false); setDeckOpen(true); }} />
          <ListRow icon="help-circle-outline" title={t('nb.newTest')} onPress={() => { setAddOpen(false); nav.push('QuizSetup', { notebookId: id }); }} />
          <ListRow icon="layers-outline" title={t('nb.insertExisting')} last onPress={() => { setAddOpen(false); setPickOpen(true); }} />
        </ListGroup>
        <Button title={t('common.cancel')} variant="secondary" onPress={() => setAddOpen(false)} style={{ marginTop: 12 }} />
      </Sheet>

      {/* Vložit existující — klepnutím se věc přesune do sešitu */}
      <Sheet visible={pickOpen} onClose={() => setPickOpen(false)} title={t('nb.insertExisting')}>
        {others.length === 0 && <Text style={styles.emptySheet}>{t('nb.nothingToInsert')}</Text>}
        {others.length > 0 && (
          <ListGroup style={{ marginHorizontal: 0 }}>
            <ScrollView style={{ maxHeight: 380 }}>
              {others.map((o, i) => (
                <ListRow key={o.kind + o.id} icon={o.icon} title={o.title} onPress={() => moveToNotebook(o.kind, o.id, id)} chevron={false} last={i === others.length - 1}
                  sub={o.inOther ? t('nb.movesFrom', { name: nbName(state.notes.find((n) => n.id === o.id)?.notebookId ?? state.decks.find((d) => d.id === o.id)?.notebookId ?? state.savedQuizzes.find((q) => q.id === o.id)?.notebookId) || '' }) : undefined}
                  trail={<Ionicons name="add-circle" size={24} color={colors.primary} />} />
              ))}
            </ScrollView>
          </ListGroup>
        )}
        <Button title={t('quickCheck.done')} onPress={() => setPickOpen(false)} style={{ marginTop: 12 }} />
      </Sheet>

      <CreateDeckModal visible={deckOpen} onClose={() => setDeckOpen(false)} onCreate={(d) => {
        const deck = addDeck({ ...d, subject: d.subject || nb.name, notebookId: id });
        setDeckOpen(false);
        nav.push('DeckDetail', { deckId: deck.id });
      }} />

      {/* Menu: upravit / smazat sešit */}
      <DotsMenu visible={menuOpen} onClose={() => setMenuOpen(false)} items={[
        { label: t('nb.edit'), icon: 'pencil-outline', onPress: () => { setMenuOpen(false); setEditOpen(true); } },
        { label: t('nb.delete'), icon: 'trash-outline', danger: true, onPress: () => { setMenuOpen(false); setConfirmDel(true); } },
      ]} />

      <NotebookModal visible={editOpen} initial={nb} onClose={() => setEditOpen(false)} onSave={(n) => { updateNotebook(id, n); setEditOpen(false); }} />

      <Dialog visible={confirmDel} onClose={() => setConfirmDel(false)} title={t('nb.deleteTitle', { name: nb.name })} sub={t('nb.deleteSub')}>
        <Button title={t('nb.delete')} variant="danger" onPress={() => { setConfirmDel(false); deleteNotebook(id); nav.pop(); }} />
        <Button title={t('common.cancel')} variant="secondary" onPress={() => setConfirmDel(false)} />
      </Dialog>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 16 },
  heroIcon: { width: 56, height: 56, borderRadius: 16, alignItems: 'center', justifyContent: 'center', borderWidth: 0.5, borderColor: colors.edge, ...shadow.soft },
  heroName: { fontSize: 28, fontWeight: '700', color: colors.text, letterSpacing: -0.6, lineHeight: 34 },
  heroMeta: { fontSize: 15, color: colors.textMuted, marginTop: 1 },
  empty: { fontSize: 15, color: colors.textMuted, textAlign: 'center', marginTop: 40, marginHorizontal: 32, lineHeight: 21 },
  emptySheet: { fontSize: 15, color: colors.textMuted, textAlign: 'center', marginVertical: 16 },
  bottom: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 16, paddingTop: 14, paddingBottom: 20, backgroundColor: colors.bg },
});
