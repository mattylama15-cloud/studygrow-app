// Načtení textu z PDF a PowerPointu (.pptx) — přímo v zařízení, bez AI (nic nestojí).
// PowerPoint: .pptx je ZIP s XML snímky → JSZip, funguje na webu i v telefonu.
// PDF: pdf.js, zatím jen na webu (soubory v public/pdfjs, načtou se až při prvním PDF).
//   V nativní appce PDF přečte až Claude na serveru (po přepnutí z Groqu).

import { Platform } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import JSZip from 'jszip';

export const MAX_PDF_PAGES = 30;
export const MAX_SLIDES = 60;
const MAX_BYTES = 25 * 1024 * 1024;

const PDF_MIME = 'application/pdf';
const PPTX_MIME = 'application/vnd.openxmlformats-officedocument.presentationml.presentation';

// Chyby s kódem — obrazovka je přeloží přes i18n klíče file.err.<code>.
export class FileReadError extends Error {
  constructor(public code: 'tooBig' | 'unsupported' | 'scanned' | 'empty' | 'pdfNative' | 'failed') { super(code); }
}

export type ImportedFile = {
  name: string;
  kind: 'pdf' | 'pptx';
  text: string;
  count: number;        // kolik stran / snímků se načetlo
  truncated: boolean;   // soubor byl delší než limit, vzal se jen začátek
};

// Výběr souboru + načtení textu. Vrací null, když uživatel výběr zrušil.
export async function pickDocumentText(): Promise<ImportedFile | null> {
  const res = await DocumentPicker.getDocumentAsync({
    type: [PDF_MIME, PPTX_MIME, '.pdf', '.pptx'],
    copyToCacheDirectory: true,
    multiple: false,
  });
  if (res.canceled || !res.assets?.length) return null;
  const asset = res.assets[0];
  const name = asset.name || 'file';
  const lower = name.toLowerCase();
  const kind: 'pdf' | 'pptx' | null =
    lower.endsWith('.pdf') || asset.mimeType === PDF_MIME ? 'pdf'
    : lower.endsWith('.pptx') || asset.mimeType === PPTX_MIME ? 'pptx'
    : null;
  if (!kind) throw new FileReadError('unsupported');
  if (asset.size && asset.size > MAX_BYTES) throw new FileReadError('tooBig');
  if (kind === 'pdf' && Platform.OS !== 'web') throw new FileReadError('pdfNative');

  let data: ArrayBuffer;
  try {
    data = await readBytes(asset);
  } catch {
    throw new FileReadError('failed');
  }
  if (data.byteLength > MAX_BYTES) throw new FileReadError('tooBig');

  const out = kind === 'pptx' ? await readPptx(data) : await readPdf(data);
  if (!out.text.trim()) throw new FileReadError(kind === 'pdf' ? 'scanned' : 'empty');
  return { name, kind, ...out };
}

async function readBytes(asset: DocumentPicker.DocumentPickerAsset): Promise<ArrayBuffer> {
  if (Platform.OS === 'web' && asset.file) return asset.file.arrayBuffer();
  const res = await fetch(asset.uri);
  return res.arrayBuffer();
}

// ---------- PowerPoint ----------

const XML_ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const decodeXml = (s: string) =>
  s.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e: string) =>
    e[0] === '#' ? String.fromCodePoint(e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10))
    : XML_ENTITIES[e] ?? m);

async function readPptx(data: ArrayBuffer) {
  let zip: JSZip;
  try { zip = await JSZip.loadAsync(data); } catch { throw new FileReadError('failed'); }
  const slides = Object.keys(zip.files)
    .map((p) => ({ p, n: Number(p.match(/^ppt\/slides\/slide(\d+)\.xml$/)?.[1]) }))
    .filter((s) => s.n > 0)
    .sort((a, b) => a.n - b.n);
  const used = slides.slice(0, MAX_SLIDES);
  const parts: string[] = [];
  for (let i = 0; i < used.length; i++) {
    const xml = await zip.files[used[i].p].async('string');
    // Každý odstavec (<a:p>) na vlastní řádek, text je v <a:t>.
    const lines = (xml.match(/<a:p[ >][\s\S]*?<\/a:p>/g) || [])
      .map((para) => [...para.matchAll(/<a:t(?:\s[^>]*)?>([\s\S]*?)<\/a:t>/g)].map((m) => decodeXml(m[1])).join(''))
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length) parts.push(`${i + 1}. ${lines.join('\n')}`);
  }
  return { text: parts.join('\n\n'), count: used.length, truncated: slides.length > MAX_SLIDES };
}

// ---------- PDF (web) ----------

let pdfjsLoading: Promise<any> | null = null;
function loadPdfJs(): Promise<any> {
  const w = window as any;
  if (w.pdfjsLib) return Promise.resolve(w.pdfjsLib);
  if (pdfjsLoading) return pdfjsLoading;
  // Na GitHub Pages běží appka pod /studygrow, lokálně v kořeni.
  const base = location.pathname.startsWith('/studygrow') ? '/studygrow' : '';
  pdfjsLoading = new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = `${base}/pdfjs/pdf.min.js`;
    s.onload = () => {
      w.pdfjsLib.GlobalWorkerOptions.workerSrc = `${base}/pdfjs/pdf.worker.min.js`;
      resolve(w.pdfjsLib);
    };
    s.onerror = () => { pdfjsLoading = null; reject(new Error('pdfjs')); };
    document.head.appendChild(s);
  });
  return pdfjsLoading;
}

async function readPdf(data: ArrayBuffer) {
  let pdf: any;
  try {
    const pdfjs = await loadPdfJs();
    pdf = await pdfjs.getDocument({ data: new Uint8Array(data) }).promise;
  } catch {
    throw new FileReadError('failed');
  }
  const pages = Math.min(pdf.numPages, MAX_PDF_PAGES);
  const parts: string[] = [];
  for (let i = 1; i <= pages; i++) {
    const page = await pdf.getPage(i);
    const content = await page.getTextContent();
    // Řádky stránky i s šířkou, ať jdou spojit do odstavců.
    const lines: { text: string; width: number }[] = [];
    let cur = { text: '', width: 0 };
    for (const item of content.items as { str: string; width?: number; hasEOL?: boolean }[]) {
      cur.text += item.str;
      cur.width += item.width || 0;
      if (item.hasEOL) { lines.push(cur); cur = { text: '', width: 0 }; }
    }
    if (cur.text) lines.push(cur);
    const pageText = joinParagraphs(lines.map((l) => ({ text: l.text.replace(/[\u0000-\u001F]/g, ' ').replace(/\s+/g, ' ').trim(), width: l.width })).filter((l) => l.text));
    if (pageText) parts.push(pageText);
  }
  // Naskenované PDF (jen obrázky) nemá skoro žádný text.
  const text = parts.join('\n\n');
  if (text.replace(/\s/g, '').length < pages * 20) return { text: '', count: pages, truncated: false };
  return { text, count: pages, truncated: pdf.numPages > MAX_PDF_PAGES };
}

// PDF láme text na řádky podle šířky stránky. Řádek, který dojde skoro až k pravému
// okraji, pokračuje na dalším → spojit mezerou. Kratší řádek (nadpis, konec odstavce)
// nebo řádek začínající odrážkou → nový odstavec.
const BULLET = /^([❖•▪●◦‣∙·\-–—*]|\d+[.)]\s|[a-z][.)]\s)/;
function joinParagraphs(lines: { text: string; width: number }[]): string {
  if (!lines.length) return '';
  const full = Math.max(...lines.map((l) => l.width));
  const out: string[] = [];
  let para = '';
  lines.forEach((l, i) => {
    const prev = lines[i - 1];
    const continues = !!prev && full > 0 && prev.width >= full * 0.8 && !BULLET.test(l.text);
    if (continues) {
      // rozdělené slovo „od-\nlitku“ → „odlitku“
      para = /\p{L}-$/u.test(para) ? para.slice(0, -1) + l.text : `${para} ${l.text}`;
    } else {
      if (para) out.push(para);
      para = l.text;
    }
  });
  if (para) out.push(para);
  return out.join('\n\n');
}

// ---------- hlášky pro obrazovky ----------

type T = (key: string, vars?: Record<string, string | number>) => string;

export function fileAddedMessage(t: T, f: ImportedFile): string {
  if (f.truncated) return t(f.kind === 'pdf' ? 'file.truncatedPdf' : 'file.truncatedPptx', { n: f.kind === 'pdf' ? MAX_PDF_PAGES : MAX_SLIDES });
  return t(f.kind === 'pdf' ? 'file.addedPdf' : 'file.addedPptx', { name: f.name, n: f.count });
}

export function fileErrorMessage(t: T, e: unknown): string {
  return t(`file.err.${e instanceof FileReadError ? e.code : 'failed'}`);
}

// Blok textu ze souboru, jak se vloží do poznámky / podkladu.
export const fileBlock = (f: ImportedFile) => `— ${f.name} —\n${f.text}`;
