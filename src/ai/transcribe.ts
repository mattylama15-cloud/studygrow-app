// Převod nahrané řeči na text (Whisper přes Groq).
// Jazyk se nevnucuje — přepis má zůstat v jazyce, ve kterém se mluvilo
// (stejně jako čtení textu z fotky).
// Po přepnutí na Clauda půjde tohle volání přes náš server, protože Claude zvuk neumí.

import { Platform } from 'react-native';
import { AIError, getAiLang } from './provider';
import { resolveKey } from './client';
import { translate } from '../i18n';

const tr = (key: string, vars?: Record<string, string | number>) => translate(getAiLang(), key, vars);

const URL_TRANSCRIBE = 'https://api.groq.com/openai/v1/audio/transcriptions';
const MODEL = 'whisper-large-v3-turbo';
/** Groq bere soubory do 25 MB; při 32 kb/s je to asi 100 minut. */
export const MAX_RECORD_MINUTES = 90;

export async function transcribeAudio(uri: string, userKey: string | null): Promise<string> {
  const key = resolveKey(userKey);
  if (!key) throw new AIError(tr('ai.err.noKey'), 'no-key');

  const form = new FormData();
  if (Platform.OS === 'web') {
    const blob = await (await fetch(uri)).blob();
    form.append('file', blob, 'lecture.webm');
  } else {
    form.append('file', { uri, name: 'lecture.m4a', type: 'audio/m4a' } as any);
  }
  form.append('model', MODEL);
  form.append('response_format', 'json');
  form.append('temperature', '0');

  let res: Response;
  try {
    res = await fetch(URL_TRANSCRIBE, { method: 'POST', headers: { authorization: `Bearer ${key}` }, body: form });
  } catch {
    throw new AIError(tr('ai.err.network'), 'network');
  }
  if (!res.ok) {
    let detail = '';
    try { const b = await res.json(); detail = b?.error?.message || JSON.stringify(b); }
    catch { detail = await res.text().catch(() => ''); }
    if (res.status === 401) throw new AIError(tr('ai.err.badKey'), 'bad-key');
    if (res.status === 429) throw new AIError(tr('ai.err.rateLimit'), 'rate-limit');
    if (res.status === 413) throw new AIError(tr('ai.err.tooLarge'), 'too-large');
    throw new AIError(tr('ai.err.http', { status: res.status, detail }), 'http');
  }
  const data = await res.json();
  return String(data?.text ?? '').trim();
}
