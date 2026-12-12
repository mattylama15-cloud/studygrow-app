import React, { useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Button, ScreenScroll, StackHeader, EmptyState } from '../components/ui';
import { useApp } from '../state/AppContext';
import { useNav } from '../navigation/Navigator';
import { useT } from '../i18n';
import { shortDate, todayKey } from '../utils';
import { NotebookTile, NewNotebookTile, NotebookModal, ListHeader, ListGroup, ListRow, HeaderButton, ui } from '../components/NotebookUI';

export function NotesScreen() {
  const { state, addNote, addNotebook } = useApp();
  const [nbOpen, setNbOpen] = useState(false);
  const loose = state.notes.filter((n) => !n.notebookId);
  const countIn = (id: string) => state.notes.filter((n) => n.notebookId === id).length + state.decks.filter((d) => d.notebookId === id).length + state.savedQuizzes.filter((q) => q.notebookId === id).length;
  const nav = useNav();
  const { t, lang } = useT();

  const newNote = () => {
    const n = addNote();
    nav.push('NoteEditor', { noteId: n.id });
  };

  return (
    <View style={{ flex: 1 }}>
      <StackHeader title="" onBack={nav.pop} right={<HeaderButton icon="add" raised onPress={newNote} label={t('notes.new')} />} />
      <ScreenScroll contentStyle={{ paddingHorizontal: 0, paddingTop: 0 }}>
        <Text style={ui.navTitle}>{t('notes.title')}</Text>

        <ListHeader title={t('nb.title')} />
        <View style={styles.grid}>
          {state.notebooks.map((nb) => (
            <NotebookTile key={nb.id} nb={nb} count={countIn(nb.id)} onPress={() => nav.push('Notebook', { notebookId: nb.id })} />
          ))}
          <NewNotebookTile onPress={() => setNbOpen(true)} />
        </View>

        {loose.length === 0 && state.notes.length > 0 ? null : loose.length === 0 ? (
          <View style={{ paddingTop: 24, alignItems: 'center' }}>
            <EmptyState icon="document-text-outline" title={t('notes.empty')} subtitle={t('notes.emptySub')} />
            <View style={{ marginTop: 8, width: 220 }}>
              <Button title={t('notes.new')} icon="add" onPress={newNote} />
            </View>
          </View>
        ) : (
          <>
            <ListHeader title={t('nb.otherNotes')} />
            <ListGroup>
              {loose.map((n, i) => (
                <ListRow key={n.id} title={n.title || t('note.untitled')} sub={n.body?.trim() || t('notes.emptyNote')}
                  value={shortDate(todayKey(new Date(n.updatedAt)), lang)} smallValue
                  onPress={() => nav.push('NoteEditor', { noteId: n.id })} last={i === loose.length - 1} />
              ))}
            </ListGroup>
            <View style={[styles.side, { marginTop: 12 }]}>
              <Button title={t('notes.new')} icon="add" variant="secondary" onPress={newNote} />
            </View>
          </>
        )}
      </ScreenScroll>
      <NotebookModal visible={nbOpen} onClose={() => setNbOpen(false)} onSave={(n) => {
        const nb = addNotebook(n);
        setNbOpen(false);
        nav.push('Notebook', { notebookId: nb.id });
      }} />
    </View>
  );
}

const styles = StyleSheet.create({
  side: { marginHorizontal: 16 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 10, paddingHorizontal: 16 },
});
