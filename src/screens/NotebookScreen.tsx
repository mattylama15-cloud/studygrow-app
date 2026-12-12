// Obsah jednoho sešitu: poznámky, balíčky kartiček a testy + přidávání.
import React, { useState } from 'react';
import { View, Text, StyleSheet, Pressable, ScrollView, Modal } from 'react-native';
import { Icon as Ionicons } from '../components/Icon';
import { colors, font, radius, spacing } from '../theme';
import { StackHeader, Button, EmptyState } from '../components/ui';
import { NotebookModal, tileBg, tileFg } from '../components/NotebookUI';
import { CreateDeckModal } from './DecksScreen';
import { useApp } from '../state/AppContext';
import { useNav } from '../navigation/Navigator';
import { useT } from '../i18n';

type Kind = 'note' | 'deck' | 'quiz';

export function NotebookScreen({ params }: { params?: Record<string, any> }) {
  const { state, addNote, addDeck, updateNotebook, deleteNotebook, moveToNotebook } = useApp();
  const nav = useNav();
  const { t } = useT();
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
  const fg = tileFg(nb.color);
  const empty = notes.length + decks.length + quizzes.length === 0;
  // 1 / 2–4 / 5+ (čeština); ukazují se jen nenulové počty.
  const plural = (base: string, n: number) => t(`${base}${n === 1 ? 1 : n >= 2 && n <= 4 ? 2 : 5}`, { n });
  const summary = [
    notes.length ? plural('nb.cNotes', notes.length) : '',
    decks.length ? plural('nb.cDecks', decks.length) : '',
    quizzes.length ? plural('nb.cTests', quizzes.length) : '',
  ].filter(Boolean).join(' · ');

  const row = (key: string, icon: keyof typeof Ionicons.glyphMap, title: string, meta: string, onPress: () => void, last: boolean) => (
    <Pressable key={key} onPress={onPress} style={[styles.row, last && { borderBottomWidth: 0 }]} accessibilityRole="button">
      <View style={[styles.rowIcon, { backgroundColor: tileBg(nb.color) }]}><Ionicons name={icon} size={16} color={fg} /></View>
      <View style={{ flex: 1 }}>
        <Text style={styles.rowTitle} numberOfLines={1}>{title}</Text>
        {!!meta && <Text style={styles.rowMeta}>{meta}</Text>}
      </View>
      <Ionicons name="chevron-forward" size={16} color={colors.textFaint} />
    </Pressable>
  );

  const section = (title: string, count: number, children: React.ReactNode) => count === 0 ? null : (
    <>
      <View style={styles.secHead}><Text style={styles.secTitle}>{title}</Text><Text style={styles.secCount}>{count}</Text></View>
      <View style={styles.box}>{children}</View>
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
      <StackHeader title="" onBack={nav.pop} right={
        <Pressable onPress={() => setMenuOpen(true)} hitSlop={8} style={styles.moreBtn} accessibilityLabel={t('note.more')}>
          <Ionicons name="ellipsis-horizontal" size={20} color={colors.textMuted} />
        </Pressable>
      } />
      <ScrollView contentContainerStyle={{ padding: spacing.lg, paddingBottom: 120 }}>
        <View style={styles.hero}>
          <View style={[styles.heroIcon, { backgroundColor: tileBg(nb.color) }]}>
            <Ionicons name={(nb.icon as any) || 'book'} size={28} color={fg} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.heroName} numberOfLines={2}>{nb.name}</Text>
            {!empty && <Text style={styles.heroMeta}>{summary}</Text>}
          </View>
        </View>
        <View style={styles.divider} />

        {empty && <Text style={styles.empty}>{t('nb.empty')}</Text>}

        {section(t('nb.notes'), notes.length, notes.map((n, i) =>
          row(n.id, 'document-text-outline', n.title?.trim() || t('note.untitled'), new Date(n.updatedAt).toLocaleDateString(), () => nav.push('NoteEditor', { noteId: n.id }), i === notes.length - 1)))}
        {section(t('nb.decks'), decks.length, decks.map((d, i) =>
          row(d.id, 'albums-outline', d.title, t('quickCheck.nCards' + (cardCount(d.id) === 1 ? '1' : cardCount(d.id) >= 2 && cardCount(d.id) <= 4 ? '2' : '5'), { n: cardCount(d.id) }), () => nav.push('DeckDetail', { deckId: d.id }), i === decks.length - 1)))}
        {section(t('nb.tests'), quizzes.length, quizzes.map((q, i) =>
          row(q.id, 'checkbox-outline', q.title || t('savedQuizzes.untitled'), t('quickCheck.nQuestions' + (q.questions.length === 1 ? '1' : q.questions.length >= 2 && q.questions.length <= 4 ? '2' : '5'), { n: q.questions.length }), () => nav.push('Quiz', { savedQuizId: q.id, title: q.title }), i === quizzes.length - 1)))}
      </ScrollView>

      <View style={styles.bottom}>
        <Button title={t('nb.add')} icon="add" onPress={() => setAddOpen(true)} />
      </View>

      {/* Přidat: nové věci nebo vložit existující */}
      <Modal visible={addOpen} transparent animationType="fade" onRequestClose={() => setAddOpen(false)}>
        <Pressable style={styles.modalBg} onPress={() => setAddOpen(false)}>
          <Pressable style={styles.sheet} onPress={(e) => e.stopPropagation()}>
            <Text style={styles.sheetTitle}>{t('nb.addTo', { name: nb.name })}</Text>
            <Button title={t('nb.newNote')} icon="document-text" variant="secondary" onPress={() => { setAddOpen(false); const n = addNote({ notebookId: id }); nav.push('NoteEditor', { noteId: n.id }); }} />
            <View style={{ height: 8 }} />
            <Button title={t('nb.newDeck')} icon="albums" variant="secondary" onPress={() => { setAddOpen(false); setDeckOpen(true); }} />
            <View style={{ height: 8 }} />
            <Button title={t('nb.newTest')} icon="checkbox" variant="secondary" onPress={() => { setAddOpen(false); nav.push('QuizSetup', { notebookId: id }); }} />
            <View style={{ height: 8 }} />
            <Button title={t('nb.insertExisting')} icon="folder-open" variant="secondary" onPress={() => { setAddOpen(false); setPickOpen(true); }} />
            <View style={{ height: 8 }} />
            <Button title={t('common.cancel')} variant="ghost" onPress={() => setAddOpen(false)} />
          </Pressable>
        </Pressable>
      </Modal>

      {/* Vložit existující — klepnutím se věc přesune do sešitu */}
      <Modal visible={pickOpen} transparent animationType="slide" onRequestClose={() => setPickOpen(false)}>
        <View style={styles.pickBg}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setPickOpen(false)} />
          <View style={styles.pickSheet}>
            <Text style={styles.sheetTitle}>{t('nb.insertExisting')}</Text>
            {others.length === 0 && <Text style={styles.empty}>{t('nb.nothingToInsert')}</Text>}
            <ScrollView style={{ maxHeight: 380 }}>
              {others.map((o) => (
                <Pressable key={o.kind + o.id} onPress={() => moveToNotebook(o.kind, o.id, id)} style={styles.pickRow} accessibilityRole="button">
                  <Ionicons name={o.icon} size={18} color={colors.textMuted} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.rowTitle} numberOfLines={1}>{o.title}</Text>
                    {o.inOther && <Text style={styles.rowMeta}>{t('nb.movesFrom', { name: nbName(state.notes.find((n) => n.id === o.id)?.notebookId ?? state.decks.find((d) => d.id === o.id)?.notebookId ?? state.savedQuizzes.find((q) => q.id === o.id)?.notebookId) || '' })}</Text>}
                  </View>
                  <Ionicons name="add-circle" size={22} color={colors.primary} />
                </Pressable>
              ))}
            </ScrollView>
            <Button title={t('quickCheck.done')} onPress={() => setPickOpen(false)} style={{ marginTop: spacing.md }} />
          </View>
        </View>
      </Modal>

      <CreateDeckModal visible={deckOpen} onClose={() => setDeckOpen(false)} onCreate={(d) => {
        const deck = addDeck({ ...d, subject: d.subject || nb.name, notebookId: id });
        setDeckOpen(false);
        nav.push('DeckDetail', { deckId: deck.id });
      }} />

      {/* Menu: upravit / smazat sešit */}
      <Modal visible={menuOpen} transparent animationType="fade" onRequestClose={() => setMenuOpen(false)}>
        <Pressable style={{ flex: 1 }} onPress={() => setMenuOpen(false)}>
          <View style={styles.menu}>
            <Pressable style={styles.menuItem} onPress={() => { setMenuOpen(false); setEditOpen(true); }}>
              <Ionicons name="create-outline" size={18} color={colors.text} />
              <Text style={styles.menuText}>{t('nb.edit')}</Text>
            </Pressable>
            <Pressable style={styles.menuItem} onPress={() => { setMenuOpen(false); setConfirmDel(true); }}>
              <Ionicons name="trash-outline" size={18} color={colors.danger} />
              <Text style={[styles.menuText, { color: colors.danger }]}>{t('nb.delete')}</Text>
            </Pressable>
          </View>
        </Pressable>
      </Modal>

      <NotebookModal visible={editOpen} initial={nb} onClose={() => setEditOpen(false)} onSave={(n) => { updateNotebook(id, n); setEditOpen(false); }} />

      <Modal visible={confirmDel} transparent animationType="fade" onRequestClose={() => setConfirmDel(false)}>
        <Pressable style={styles.modalBg} onPress={() => setConfirmDel(false)}>
          <Pressable style={styles.sheet} onPress={(e) => e.stopPropagation()}>
            <Text style={styles.sheetTitle}>{t('nb.deleteTitle', { name: nb.name })}</Text>
            <Text style={styles.sheetSub}>{t('nb.deleteSub')}</Text>
            <Button title={t('nb.delete')} icon="trash" variant="danger" onPress={() => { setConfirmDel(false); deleteNotebook(id); nav.pop(); }} />
            <View style={{ height: 8 }} />
            <Button title={t('common.cancel')} variant="secondary" onPress={() => setConfirmDel(false)} />
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  moreBtn: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  hero: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  heroIcon: { width: 56, height: 56, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  heroName: { fontSize: font.h2, fontWeight: '700', color: colors.text },
  heroMeta: { fontSize: font.small, color: colors.textMuted, marginTop: 3 },
  divider: { height: 1, backgroundColor: colors.border, marginTop: spacing.lg },
  empty: { fontSize: font.small, color: colors.textMuted, textAlign: 'center', marginTop: spacing.xl },
  secHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: spacing.xl, marginBottom: spacing.sm },
  secTitle: { fontSize: font.body, fontWeight: '700', color: colors.text },
  secCount: { fontSize: font.small, color: colors.textFaint, fontWeight: '600' },
  box: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingHorizontal: spacing.md, borderBottomWidth: 1, borderBottomColor: colors.border },
  rowIcon: { width: 30, height: 30, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  rowTitle: { fontSize: font.body, fontWeight: '600', color: colors.text },
  rowMeta: { fontSize: font.tiny, color: colors.textMuted, marginTop: 2 },
  bottom: { position: 'absolute', left: 0, right: 0, bottom: 0, padding: spacing.lg, backgroundColor: colors.bg },
  modalBg: { flex: 1, backgroundColor: 'rgba(15,23,42,0.5)', justifyContent: 'center', padding: spacing.lg },
  sheet: { backgroundColor: colors.surface, borderRadius: radius.lg, padding: spacing.lg },
  sheetTitle: { fontSize: font.h3, fontWeight: '700', color: colors.text, marginBottom: spacing.md },
  sheetSub: { fontSize: font.small, color: colors.textMuted, marginTop: -8, marginBottom: spacing.md, lineHeight: 20 },
  pickBg: { flex: 1, backgroundColor: 'rgba(15,23,42,0.5)', justifyContent: 'flex-end' },
  pickSheet: { backgroundColor: colors.surface, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, padding: spacing.lg, paddingBottom: spacing.xxl },
  pickRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: colors.border },
  menu: { position: 'absolute', top: 56, right: 16, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, paddingVertical: 4, minWidth: 180 },
  menuItem: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12, paddingHorizontal: 14 },
  menuText: { fontSize: font.body, fontWeight: '600', color: colors.text },
});
