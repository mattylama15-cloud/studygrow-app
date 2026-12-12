// Převod nahrané řeči na text (Whisper přes Groq).
// Jazyk se nevnucuje — přepis má zůstat v jazyce, ve kterém se mluvilo
// (stejně jako čtení textu z fotky).
// Po přepnutí na Clauda půjde tohle volání přes náš server, protože Claude zvuk neumí.

import { Platform } from 'react-native';
import { AIError, getAiLang, isGeminiKey } from './provider';
import { translate } from '../i18n';

const tr = (key: string, vars?: Record<string, string | number>) => translate(getAiLang(), key, vars);

const URL_TRANSCRIBE = 'https://api.groq.com/openai/v1/audio/transcriptions';
const MODEL = 'whisper-large-v3-turbo';
/** Groq bere soubory do 25 MB; při 32 kb/s je to asi 100 minut. */
export const MAX_RECORD_MINUTES = 90;

export async function transcribeAudio(uri: string, userKey: string | null): Promise<string> {
  // Jen Groq — Gemini klíč tady neplatí.
  const key = (!isGeminiKey(userKey) && userKey && userKey.trim()) || null;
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
  return cleanTranscript(String(data?.text ?? ''));
}

// Whisper si při tichu vymýšlí krátké fráze („Thank you.“, titulky z YouTube).
// Když je celý přepis jen taková fráze, bereme ho jako prázdný.
const SILENCE_PHRASES = [
  'thank you', 'thank you very much', 'thanks', 'thank you for watching', 'thanks for watching', 'bye', 'you',
  'děkuji', 'děkuju', 'díky', 'děkuji za pozornost', 'titulky vytvořil johnyx',
  'danke', 'vielen dank', 'danke schön', 'tschüss', 'untertitel der amara.org-community', 'untertitel im auftrag des zdf, 2017',
  'gracias', 'muchas gracias', 'gracias por ver', 'subtítulos realizados por la comunidad de amara.org',
];
// Řádky s titulkovými poděkováními nejsou nikdy skutečná řeč.
const CREDIT_LINE = /(amara\.org|titulky vytvořil|untertitel im auftrag|subtítulos realizados)/i;

const norm = (s: string) => s.toLowerCase().replace(/[.!?¡¿,…"'“”„]/g, ' ').replace(/\s+/g, ' ').trim();

export function cleanTranscript(raw: string): string {
  const text = raw.split('\n').filter((l) => !CREDIT_LINE.test(l)).join('\n').trim();
  const n = norm(text);
  if (!n) return '';
  // Celé je jen jedna (případně opakovaná) fráze z ticha.
  const words = SILENCE_PHRASES.map(norm);
  const onlySilence = n.split(/\s+/).length <= 12 && words.some((p) => {
    const rest = n.split(p).join(' ').trim();
    return n.includes(p) && rest === '';
  });
  return onlySilence ? '' : text;
}
