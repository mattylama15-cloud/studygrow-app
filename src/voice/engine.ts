// Předčítání nahlas. Dva hlasy:
//  - „natural“: Supertonic 3 (mužský hlas M3), běží v zařízení, zdarma. Zatím jen na webu
//    (public/tts/worker.js); jednou se stáhne asi 180 MB a pak funguje offline.
//  - „device“: hlas telefonu / prohlížeče přes expo-speech. Funguje všude hned.
// Nativní appka má zatím jen „device“ (Supertonic půjde přidat s prvním EAS buildem).

import { Platform } from 'react-native';
import * as Speech from 'expo-speech';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Lang } from '../types';
import { numbersToWords } from './numbers';

export type VoiceKind = 'natural' | 'device';
export type VoiceState = {
  /** Co si uživatel vybral; null = ještě se ho appka neptala. */
  choice: VoiceKind | null;
  natural: 'off' | 'loading' | 'ready' | 'error';
  /** Průběh stahování 0–100. */
  progress: number;
  /** Hlas už je v zařízení, jen se načítá do paměti. */
  downloaded: boolean;
};

const K_CHOICE = 'sapiora:voice';
const K_HAVE = 'sapiora:voice:downloaded';
const K_TRYING = 'sapiora:voice:loading';
export const NATURAL_MB = 180;

// Zmenšené modely (INT8) jsou od soniqo, výstupní část (vocoder) je původní od Supertone —
// její zmenšená verze čeština nezvládá. Verze jsou přibité na konkrétní commit.
const INT8 = 'https://huggingface.co/soniqo/Supertonic-3-ONNX-INT8/resolve/11f5965fd0bc7dfb191a16d83772fc658a3c03d8';
const FULL = 'https://huggingface.co/Supertone/supertonic-3/resolve/3cadd1ee6394adea1bd021217a0e650ede09a323';
const FILES = {
  cfg: { url: `${FULL}/onnx/tts.json`, size: 8253 },
  indexer: { url: `${FULL}/onnx/unicode_indexer.json`, size: 277676 },
  style: { url: `${FULL}/voice_styles/M3.json`, size: 290198 },
  duration: { url: `${INT8}/onnx/duration_predictor.onnx`, size: 1281963, int8: true },
  text: { url: `${INT8}/onnx/text_encoder.onnx`, size: 9805085, int8: true },
  vector: { url: `${INT8}/onnx/vector_estimator.onnx`, size: 65360765, int8: true },
  vocoder: { url: `${FULL}/onnx/vocoder.onnx`, size: 101424195 },
};
const STEPS = 5; // víc kroků = o trochu čistší zvuk, ale pomalejší
const LOCALE: Record<Lang, string> = { cs: 'cs-CZ', en: 'en-US', de: 'de-DE', es: 'es-ES' };

export const naturalSupported =
  Platform.OS === 'web' && typeof window !== 'undefined' && 'Worker' in window && 'WebAssembly' in window && 'AudioContext' in window;

// ---------- stav pro obrazovky ----------

let state: VoiceState = { choice: null, natural: 'off', progress: 0, downloaded: false };
const listeners = new Set<() => void>();
const setState = (p: Partial<VoiceState>) => { state = { ...state, ...p }; listeners.forEach((l) => l()); };
export const getVoiceState = () => state;
export const subscribeVoice = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };

const restored = (async () => {
  try {
    const [choice, have, trying] = await Promise.all([K_CHOICE, K_HAVE, K_TRYING].map((k) => AsyncStorage.getItem(k)));
    // Minule se při načítání hlasu stránka zavřela (slabší telefon) → nezkoušet to znovu samo.
    const crashed = trying === '1' && have === '1';
    if (trying) await AsyncStorage.removeItem(K_TRYING);
    setState({ choice: crashed ? 'device' : (choice as VoiceKind | null), downloaded: have === '1' });
  } catch {}
})();

export async function chooseVoice(kind: VoiceKind) {
  setState({ choice: kind });
  AsyncStorage.setItem(K_CHOICE, kind).catch(() => {});
  if (kind === 'natural') loadNatural();
}

// ---------- přirozený hlas (web) ----------

type Clip = { wav: Float32Array; rate: number };
let worker: Worker | null = null;
let ctx: AudioContext | null = null;
let source: AudioBufferSourceNode | null = null;
let lastId = 0;
const waiting = new Map<number, (c: Clip | null) => void>();
const clips = new Map<string, Promise<Clip | null>>();
const pending = new Set<string>(); // klíče zvuků, které ještě nejsou hotové

/** Prohlížeč pustí zvuk jen po klepnutí, proto se volá přímo z tlačítka. */
export function unlockAudio() {
  if (!naturalSupported) return;
  ctx = ctx ?? new AudioContext();
  ctx.resume().catch(() => {});
}

export function loadNatural() {
  if (!naturalSupported || state.natural === 'loading' || state.natural === 'ready') return;
  setState({ natural: 'loading', progress: 0 });
  AsyncStorage.setItem(K_TRYING, '1').catch(() => {});
  const base = window.location.pathname.startsWith('/studygrow') ? '/studygrow' : '';
  const fail = () => {
    worker?.terminate();
    worker = null;
    waiting.forEach((r) => r(null));
    waiting.clear();
    clips.clear();
    AsyncStorage.removeItem(K_TRYING).catch(() => {});
    setState({ natural: 'error' });
  };
  try {
    worker = new Worker(`${base}/tts/worker.js`);
  } catch { fail(); return; }
  worker.onerror = fail;
  worker.onmessage = ({ data: m }) => {
    if (m.type === 'progress') setState({ progress: m.p });
    else if (m.type === 'ready') {
      AsyncStorage.multiSet([[K_HAVE, '1']]).catch(() => {});
      AsyncStorage.removeItem(K_TRYING).catch(() => {});
      setState({ natural: 'ready', progress: 100, downloaded: true });
    } else if (m.type === 'audio') {
      waiting.get(m.id)?.(m.wav ? { wav: m.wav, rate: m.rate } : null);
      waiting.delete(m.id);
    } else if (m.type === 'error') {
      if (!m.id) { fail(); return; }
      waiting.get(m.id)?.(null);
      waiting.delete(m.id);
    }
  };
  worker.postMessage({ type: 'load', files: FILES });
}

function clip(text: string, lang: Lang): Promise<Clip | null> {
  const key = `${lang}:${text}`;
  const hit = clips.get(key);
  if (hit) return hit;
  const id = ++lastId;
  pending.add(key);
  const p: Promise<Clip | null> = new Promise<Clip | null>((resolve) => {
    waiting.set(id, resolve);
    worker?.postMessage({ type: 'say', id, text: numbersToWords(text.slice(0, 600), lang), lang, steps: STEPS, speed: 1 });
  }).then((c) => { if (c) pending.delete(key); else if (clips.get(key) === p) { clips.delete(key); pending.delete(key); } return c; });
  clips.set(key, p);
  if (clips.size > 40) clips.delete(clips.keys().next().value!);
  return p;
}

/** Zahodí, co ještě čeká na vytvoření (uživatel už odpověděl nebo odešel). */
function dropPending() {
  if (!waiting.size) return;
  worker?.postMessage({ type: 'cancel', upTo: lastId });
  // Zapomenout hned: stejný text se může vzápětí chtít znovu (výsledek po rychlé odpovědi).
  const dropped = [...waiting.values()];
  waiting.clear();
  pending.forEach((k) => clips.delete(k));
  pending.clear();
  dropped.forEach((resolve) => resolve(null));
}

/** Připraví zvuk dopředu, aby další otázka začala hned. */
function warm(texts: string[], lang: Lang) {
  if (state.choice === 'natural' && state.natural === 'ready') texts.forEach((t) => { clip(t, lang); });
}

function playClip(c: Clip): Promise<void> {
  return new Promise((resolve) => {
    if (!ctx) { resolve(); return; }
    const buf = ctx.createBuffer(1, c.wav.length, c.rate);
    buf.getChannelData(0).set(c.wav);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.connect(ctx.destination);
    src.onended = () => resolve();
    source = src;
    src.start();
  });
}

// ---------- hlas zařízení ----------

// Mužské hlasy podle jména (Apple, Microsoft); systém pohlaví neříká.
const MALE = /\b(antonin|antonín|jakub|daniel|alex|aaron|arthur|gordon|oliver|rishi|tom|evan|nathan|reed|rocko|eddy|david|mark|guy|andrew|brian|christopher|eric|roger|steffan|ryan|george|james|conrad|killian|florian|stefan|markus|martin|yannick|viktor|alvaro|álvaro|pablo|jorge|juan|diego|carlos|male)\b/i;
let voicesP: Promise<Speech.Voice[]> | null = null;
const listVoices = () => (voicesP ??= Promise.race([
  Speech.getAvailableVoicesAsync().catch(() => [] as Speech.Voice[]),
  new Promise<Speech.Voice[]>((r) => setTimeout(() => r([]), 2000)),
]).then((v) => { if (!v.length) voicesP = null; return v; }));

async function deviceVoice(lang: Lang): Promise<Speech.Voice | null> {
  const own = (await listVoices()).filter((v) => v.language?.toLowerCase().startsWith(lang));
  const score = (v: Speech.Voice) => (MALE.test(v.name) && !/female/i.test(v.name) ? 4 : 0) + (v.quality === Speech.VoiceQuality.Enhanced || /natural|premium/i.test(v.name) ? 2 : 0)
    + (v.language?.toLowerCase().replace('_', '-') === LOCALE[lang].toLowerCase() ? 1 : 0);
  return own.sort((a, b) => score(b) - score(a))[0] ?? null;
}

async function speakDevice(text: string, lang: Lang): Promise<void> {
  const voice = await deviceVoice(lang);
  await new Promise<void>((resolve) => {
    // Některé prohlížeče konec řeči neohlásí → pojistka podle délky textu.
    const guard = setTimeout(resolve, 4000 + text.length * 130);
    const end = () => { clearTimeout(guard); resolve(); };
    Speech.speak(text, { language: LOCALE[lang], voice: voice?.identifier, onDone: end, onStopped: end, onError: end });
  });
}

/** Má zařízení vlastní hlas pro tenhle jazyk? (V telefonu řeší jazyk systém.) */
export async function deviceCanSpeak(lang: Lang): Promise<boolean> {
  return Platform.OS !== 'web' || !!(await deviceVoice(lang));
}

// ---------- přehrávání ----------

export type Line = { text: string; mark?: string };
let run = 0;

export function stopReading() {
  run++;
  dropPending();
  try { source?.stop(); } catch {}
  source = null;
  Speech.stop().catch(() => {});
}

function naturalSettled(): Promise<void> {
  return new Promise((resolve) => {
    const check = () => state.natural !== 'loading';
    if (check()) { resolve(); return; }
    const off = subscribeVoice(() => { if (check()) { off(); resolve(); } });
  });
}

// Dlouhé vysvětlení po větách: první věta může začít hrát dřív, než jsou hotové ostatní.
function sentences(l: Line): Line[] {
  const parts = l.text.split(/(?<=[^\s\d.][.!?])\s+(?=[\p{Lu}¿¡„"])/u);
  const out: string[] = [];
  for (const p of parts) {
    const last = out[out.length - 1];
    if (last !== undefined && last.length < 6) out[out.length - 1] = `${last} ${p}`; else out.push(p);
  }
  return out.map((text) => ({ ...l, text }));
}

/**
 * Přečte řádky po sobě. `onMark` hlásí, co se zrovna čte; `onEnd` se zavolá jen po dočtení.
 * `later` = co se bude nejspíš číst pak; zvuk se připraví, až je hotové to aktuální.
 */
export async function readLines(all: Line[], lang: Lang, onMark: (m: string | null) => void, later: Line[] = [], onEnd?: () => void) {
  const lines = all.flatMap(sentences);
  stopReading();
  const me = run;
  await restored;
  // Stažený hlas se jen načítá (pár vteřin) → počkat. Když se teprve stahuje, čte zatím telefon.
  if (state.choice === 'natural' && state.natural === 'loading' && (state.downloaded || !(await deviceCanSpeak(lang)))) await naturalSettled();
  if (me !== run) return;
  warm(lines.map((l) => l.text), lang);
  warm(later.flatMap(sentences).map((l) => l.text), lang);
  for (const l of lines) {
    if (me !== run) return;
    const natural = state.choice === 'natural' && state.natural === 'ready';
    const c = natural ? await clip(l.text, lang) : null;
    if (me !== run) return;
    onMark(l.mark ?? null);
    if (c) await playClip(c); else await speakDevice(l.text, lang);
  }
  if (me !== run) return;
  onMark(null);
  onEnd?.();
}
