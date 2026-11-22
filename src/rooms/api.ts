// Vrstva nad Supabase pro spolecne studium (rooms).
// Rooms, members, zpravy a sdileny obsah zijou na serveru.
// Realtime kanaly hlasi zmeny v mistnosti vsem pripojenym.

import { supabase } from '../auth/supabase';

export type RoomRow = {
  id: string;
  code: string;
  name: string;
  emoji: string;
  owner_id: string;
  created_at: string;
};

export type MemberRow = {
  room_id: string;
  user_id: string;
  name: string;
  emoji: string;
  joined_at: string;
};

export type MessageRow = {
  id: string;
  room_id: string;
  user_id: string;
  author: string;
  text: string;
  system: boolean;
  created_at: string;
};

export type SharedDeckRow = {
  id: string;
  room_id: string;
  shared_by: string;
  author: string;
  title: string;
  emoji: string;
  color: string;
  cards: { front: string; back: string }[];
  created_at: string;
};

export type SharedNoteRow = {
  id: string;
  room_id: string;
  shared_by: string;
  author: string;
  title: string;
  body: string;
  created_at: string;
};

// Vygeneruje 6-znakovy kod, ktery pak vlozime jako room.code (unique constraint).
function randCode(): string {
  const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // bez zamenitelnych 0/O/1/I
  let s = ''; for (let i = 0; i < 6; i++) s += A[Math.floor(Math.random() * A.length)];
  return s;
}

// ------------------------- ROOMS -------------------------

export async function createRoom(name: string, emoji: string, memberName: string, memberEmoji: string): Promise<RoomRow> {
  const { data: userData } = await supabase.auth.getUser();
  const uid = userData.user?.id;
  if (!uid) throw new Error('not_authenticated');
  // Zkusime az 5x, kdyby se nahodou kod trefil (pri unique constraint dostaneme 23505).
  for (let attempt = 0; attempt < 5; attempt++) {
    const code = randCode();
    const { data, error } = await supabase.from('rooms')
      .insert({ code, name: name.slice(0, 60), emoji, owner_id: uid })
      .select('*')
      .single();
    if (!error && data) {
      // owner se sam prida jako clen
      await supabase.from('room_members').insert({
        room_id: data.id, user_id: uid, name: (memberName || 'Ty').slice(0, 40), emoji: memberEmoji || '👤',
      });
      return data as RoomRow;
    }
    if (error && (error as any).code !== '23505') throw error;
  }
  throw new Error('could_not_generate_code');
}

// Pripojeni podle kodu — vola RPC funkci join_room v Supabase.
export async function joinRoomByCode(code: string, memberName: string, memberEmoji: string): Promise<RoomRow> {
  const { data: rid, error } = await supabase.rpc('join_room', {
    _code: code.toUpperCase(),
    _name: (memberName || 'Ty').slice(0, 40),
    _emoji: memberEmoji || '👤',
  });
  if (error) throw error;
  const { data: room, error: e2 } = await supabase.from('rooms').select('*').eq('id', rid).single();
  if (e2 || !room) throw e2 || new Error('room_not_found');
  return room as RoomRow;
}

export async function listMyRooms(): Promise<RoomRow[]> {
  // Diky RLS uvidime jen mistnosti, kterych jsme clenem.
  const { data, error } = await supabase.from('rooms').select('*').order('created_at', { ascending: false });
  if (error) throw error;
  return (data as RoomRow[]) || [];
}

export async function leaveRoom(roomId: string) {
  const { data: userData } = await supabase.auth.getUser();
  const uid = userData.user?.id;
  if (!uid) return;
  await supabase.from('room_members').delete().eq('room_id', roomId).eq('user_id', uid);
}

// ------------------------- MEMBERS -------------------------

export async function listMembers(roomId: string): Promise<MemberRow[]> {
  const { data, error } = await supabase.from('room_members').select('*').eq('room_id', roomId).order('joined_at');
  if (error) throw error;
  return (data as MemberRow[]) || [];
}

// ------------------------- MESSAGES -------------------------

export async function listMessages(roomId: string): Promise<MessageRow[]> {
  const { data, error } = await supabase.from('room_messages').select('*').eq('room_id', roomId).order('created_at');
  if (error) throw error;
  return (data as MessageRow[]) || [];
}

export async function postMessage(roomId: string, text: string, author: string, system = false) {
  const { data: userData } = await supabase.auth.getUser();
  const uid = userData.user?.id;
  if (!uid) throw new Error('not_authenticated');
  const trimmed = text.trim().slice(0, 2000);
  if (!trimmed) return;
  // Chybu (např. limit 20 zpráv za minutu) pošleme dál — obrazovka vrátí text do pole.
  const { error } = await supabase.from('room_messages').insert({
    room_id: roomId, user_id: uid, author, text: trimmed, system,
  });
  if (error) throw error;
}

// ------------------------- SHARED CONTENT -------------------------

export async function listSharedDecks(roomId: string): Promise<SharedDeckRow[]> {
  const { data, error } = await supabase.from('room_decks').select('*').eq('room_id', roomId).order('created_at');
  if (error) throw error;
  return (data as SharedDeckRow[]) || [];
}

export async function listSharedNotes(roomId: string): Promise<SharedNoteRow[]> {
  const { data, error } = await supabase.from('room_notes').select('*').eq('room_id', roomId).order('created_at');
  if (error) throw error;
  return (data as SharedNoteRow[]) || [];
}

export async function shareDeck(roomId: string, author: string, deck: { title: string; emoji: string; color: string; cards: { front: string; back: string }[] }) {
  const { data: userData } = await supabase.auth.getUser();
  const uid = userData.user?.id;
  if (!uid) throw new Error('not_authenticated');
  await supabase.from('room_decks').insert({
    room_id: roomId, shared_by: uid, author, ...deck, title: deck.title.slice(0, 120),
  });
}

export async function shareNote(roomId: string, author: string, note: { title: string; body: string }) {
  const { data: userData } = await supabase.auth.getUser();
  const uid = userData.user?.id;
  if (!uid) throw new Error('not_authenticated');
  await supabase.from('room_notes').insert({
    room_id: roomId, shared_by: uid, author, title: note.title.slice(0, 200), body: note.body.slice(0, 50000),
  });
}

export async function deleteSharedDeck(id: string) {
  const { error } = await supabase.from('room_decks').delete().eq('id', id);
  if (error) throw error;
}
export async function deleteSharedNote(id: string) {
  const { error } = await supabase.from('room_notes').delete().eq('id', id);
  if (error) throw error;
}

// ------------------------- MODERACE -------------------------
// Nahlášení, blokování a zásahy zakladatele (SQL: study_together_moderation.sql).

export type ReportReason = 'harassment' | 'inappropriate' | 'spam' | 'other';

// Obsah a autora si server dohledá sám podle id — appka posílá jen co a proč.
export async function reportContent(contentType: 'message' | 'deck' | 'note', contentId: string, reason: ReportReason) {
  const { error } = await supabase.from('room_reports').insert({ content_type: contentType, content_id: contentId, reason });
  if (error) throw error;
}

export type BlockRow = { blocked: string; blocked_name: string; created_at: string };

export async function listBlocked(): Promise<BlockRow[]> {
  const { data, error } = await supabase.from('user_blocks').select('blocked, blocked_name, created_at').order('created_at', { ascending: false });
  if (error) throw error;
  return (data as BlockRow[]) || [];
}

export async function blockUser(userId: string, name: string) {
  const { error } = await supabase.from('user_blocks').upsert({ blocked: userId, blocked_name: name.slice(0, 40) });
  if (error) throw error;
}

export async function unblockUser(userId: string) {
  const { error } = await supabase.from('user_blocks').delete().eq('blocked', userId);
  if (error) throw error;
}

// Vlastní zprávu smaže kdokoli, cizí jen zakladatel místnosti (hlídá RLS).
export async function deleteMessage(id: string) {
  const { error } = await supabase.from('room_messages').delete().eq('id', id);
  if (error) throw error;
}

// Zakladatel odebere člena; stejným kódem se pak už nepřipojí.
export async function kickMember(roomId: string, userId: string) {
  const { error } = await supabase.rpc('kick_member', { _room: roomId, _user: userId });
  if (error) throw error;
}

// ------------------------- REALTIME -------------------------
// Kdyz se cokoli v mistnosti zmeni (nova zprava, novy sdileny obsah, novy clen),
// zavolame `onChange`. Ten si znovu natahne data. Kanal je unsub na cleanup.

export function subscribeRoom(roomId: string, onChange: () => void) {
  const ch = supabase.channel(`room:${roomId}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'room_messages', filter: `room_id=eq.${roomId}` }, onChange)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'room_members',  filter: `room_id=eq.${roomId}` }, onChange)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'room_decks',    filter: `room_id=eq.${roomId}` }, onChange)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'room_notes',    filter: `room_id=eq.${roomId}` }, onChange)
    // Mazání Supabase nefiltruje podle místnosti — při jakémkoli smazání se data
    // jen znovu načtou (smazaná zpráva / odebraný člen zmizí všem hned).
    .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'room_messages' }, onChange)
    .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'room_members' }, onChange)
    .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'room_decks' }, onChange)
    .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'room_notes' }, onChange)
    .subscribe();
  return () => { supabase.removeChannel(ch); };
}
