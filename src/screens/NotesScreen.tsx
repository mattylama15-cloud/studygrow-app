import React, { useState } from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import { Icon as Ionicons } from '../components/Icon';
import { colors, font, radius, spacing } from '../theme';
import { Button, Card, ScreenScroll, StackHeader, EmptyState } from '../components/ui';
import { useApp } from '../state/AppContext';
import { useNav } from '../navigation/Navigator';
import { useT } from '../i18n';
import { NotebookTile, NewNotebookTile, NotebookModal } from '../components/NotebookUI';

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
      <StackHeader title={t('notes.title')} onBack={nav.pop} right={
        <Pressable
          onPress={newNote}
          hitSlop={8}
          style={{ width: 40, height: 40, borderRadius: 20, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' }}
        >
          <Ionicons name="add" size={20} color={colors.text} />
        </Pressable>
      } />
      <ScreenScroll contentStyle={{ paddingTop: 4 }}>
        <Text style={styles.section}>{t('nb.title')}</Text>
        <View style={styles.grid}>
          {state.notebooks.map((nb) => (
            <NotebookTile key={nb.id} nb={nb} count={countIn(nb.id)} onPress={() => nav.push('Notebook', { notebookId: nb.id })} />
          ))}
          <NewNotebookTile onPress={() => setNbOpen(true)} />
        </View>
        {state.notebooks.length > 0 && loose.length > 0 && <Text style={styles.section}>{t('nb.otherNotes')}</Text>}
        {loose.length === 0 && state.notes.length > 0 ? null : loose.length === 0 ? (
          <View style={{ paddingTop: 40, alignItems: 'center' }}>
            <EmptyState icon="document-text-outline" title={t('notes.empty')} subtitle={t('notes.emptySub')} />
            <View style={{ marginTop: 16, width: 200 }}>
              <Button title={t('notes.new')} icon="add" onPress={newNote} />
            </View>
          </View>
        ) : (
          <>
            {loose.map((n) => (
              <Card key={n.id} style={{ marginBottom: 10 }} onPress={() => nav.push('NoteEditor', { noteId: n.id })}>
                <Text style={styles.noteTitle} numberOfLines={1}>{n.title || t('note.untitled')}</Text>
                <Text style={styles.noteBody} numberOfLines={2}>{n.body || t('notes.emptyNote')}</Text>
                <Text style={styles.noteDate}>{new Date(n.updatedAt).toLocaleDateString(lang)}</Text>
              </Card>
            ))}
            <Button title={t('notes.new')} icon="add" variant="secondary" onPress={newNote} style={{ marginTop: 6 }} />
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
  section: { fontSize: font.body, fontWeight: '700', color: colors.text, marginTop: spacing.md, marginBottom: spacing.sm },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 10, marginBottom: spacing.md },
  noteTitle: { fontSize: font.body, fontWeight: '700', color: colors.text },
  noteBody: { fontSize: font.small, color: colors.textMuted, marginTop: 4, lineHeight: 20 },
  noteDate: { fontSize: font.tiny, color: colors.textFaint, marginTop: 8 },
});
