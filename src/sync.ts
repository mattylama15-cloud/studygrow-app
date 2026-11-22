// Synchronizace dat uživatele se Supabase (tabulka public.user_state).
//
// Celý stav appky přihlášeného uživatele se ukládá jako jeden JSON řádek.
// Díky tomu po smazání a nové instalaci appky (nebo na jiném zařízení) po
// přihlášení vše naskočí zpátky.
//
// Pravidla:
//  • Poprvé na tomhle zařízení pro daného uživatele → SLOUČENÍ: nic se neztratí
//    ani ze serveru, ani z telefonu (sjednocení podle id).
//  • Potom vyhrává novější verze (podle času poslední změny).
//  • Fotky přiložené v chatu se neukládají (jsou velké) — zůstanou jen v zařízení.

import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from './auth/supabase';
import type { AppState } from './types';

const K_MODIFIED = 'sapiora:sync:modified';          // čas poslední lokální změny (ms)
const K_DIRTY = 'sapiora:sync:dirty';                 // '1' = změna ještě není na serveru
const kFirstDone = (uid: string) => `sapiora:sync:first:${uid}`;
export const K_LAST_USER = 'sapiora:lastUserId';

export type RemoteState = { data: Partial<AppState>; modified_at: number };

export { toSyncable, fromRemote, mergeFirst } from './syncMerge';
import { toSyncable } from './syncMerge';

export async function fetchRemote(uid: string): Promise<RemoteState | null> {
  const { data, error } = await supabase.from('user_state').select('data, modified_at').eq('user_id', uid).maybeSingle();
  if (error) throw error;
  return data ? { data: data.data as Partial<AppState>, modified_at: Number(data.modified_at) } : null;
}

export async function pushRemote(uid: string, state: AppState, modifiedAt: number): Promise<void> {
  const { error } = await supabase.from('user_state').upsert({
    user_id: uid,
    data: toSyncable(state),
    modified_at: modifiedAt,
    updated_at: new Date().toISOString(),
  });
  if (error) throw error;
}

// Drobné pomocníky pro lokální značky.
export const getModified = async () => Number((await AsyncStorage.getItem(K_MODIFIED)) || 0);
export const setModified = (ms: number) => AsyncStorage.setItem(K_MODIFIED, String(ms));
export const isDirty = async () => (await AsyncStorage.getItem(K_DIRTY)) === '1';
export const setDirty = (v: boolean) => (v ? AsyncStorage.setItem(K_DIRTY, '1') : AsyncStorage.removeItem(K_DIRTY));
export const isFirstDone = async (uid: string) => (await AsyncStorage.getItem(kFirstDone(uid))) === '1';
export const setFirstDone = (uid: string) => AsyncStorage.setItem(kFirstDone(uid), '1');
