// Načtení textu z PDF, PowerPointu (.pptx) a Wordu (.docx) — přímo v zařízení, bez AI (nic nestojí).
// PowerPoint a Word: ZIP s XML → JSZip, funguje na webu i v telefonu.
// PDF: pdf.js, zatím jen na webu (soubory v public/pdfjs, načtou se až při prvním PDF).
//   V nativní appce PDF přečte až Claude na serveru (po přepnutí z Groqu).

import { Platform } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import JSZip from 'jszip';

export const MAX_PDF_PAGES = 30;
export const MAX_SLIDES = 60;
const MAX_DOCX_CHARS = 90_000; // Word nemá v souboru strany; tohle je asi 30 stran
const MAX_BYTES = 25 * 1024 * 1024;

const PDF_MIME = 'application/pdf';
const PPTX_MIME = 'application/vnd.openxmlformats-officedocument.presentationml.presentation';
const DOCX_MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

// Chyby s kódem — obrazovka je přeloží přes i18n klíče file.err.<code>.
export class FileReadError extends Error {
  constructor(public code: 'tooBig' | 'unsupported' | 'oldWord' | 'scanned' | 'empty' | 'pdfNative' | 'failed') { super(code); }
}

type FileKind = 'pdf' | 'pptx' | 'docx';

export type ImportedFile = {
  name: string;
  kind: FileKind;
  text: string;
  count: number;        // kolik stran / snímků / slov (Word) se načetlo
  truncated: boolean;   // soubor byl delší než limit, vzal se jen začátek
};

// Výběr souboru + načtení textu. Vrací null, když uživatel výběr zrušil.
export async function pickDocumentText(): Promise<ImportedFile | null> {
  const res = await DocumentPicker.getDocumentAsync({
    type: [PDF_MIME, PPTX_MIME, DOCX_MIME, '.pdf', '.pptx', '.docx'],
    copyToCacheDirectory: true,
    multiple: false,
  });
  if (res.canceled || !res.assets?.length) return null;
  const asset = res.assets[0];
  const name = asset.name || 'file';
  const lower = name.toLowerCase();
  const kind: FileKind | null =
    lower.endsWith('.pdf') || asset.mimeType === PDF_MIME ? 'pdf'
    : lower.endsWith('.pptx') || asset.mimeType === PPTX_MIME ? 'pptx'
    : lower.endsWith('.docx') || asset.mimeType === DOCX_MIME ? 'docx'
    : null;
  if (!kind && (lower.endsWith('.doc') || asset.mimeType === 'application/msword')) throw new FileReadError('oldWord');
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

  const out = kind === 'pptx' ? await readPptx(data) : kind === 'docx' ? await readDocx(data) : await readPdf(data);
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

// ---------- Word ----------

// Text dokumentu po odstavcích: odrážky dostanou „•“, buňky tabulky se oddělí „ | “.
// Obrázky, záhlaví a poznámky pod čarou se vynechávají.
export function docxXmlToText(xml: string): string {
  const src = xml
    // Textová pole jsou v souboru dvakrát (nové a staré zobrazení) → jen jedno.
    .replace(/<mc:Fallback[ >][\s\S]*?<\/mc:Fallback>/g, '')
    .replace(/<w:pPrChange[ >][\s\S]*?<\/w:pPrChange>/g, '')
    // Vlastnosti odstavce zahodit, zapamatovat si jen, že je to položka seznamu.
    .replace(/<w:pPr>[\s\S]*?<\/w:pPr>/g, (p) => {
      const num = p.match(/<w:numId w:val="(\d+)"/);
      return (num ? num[1] !== '0' : /<w:pStyle w:val="List(Bullet|Number)/.test(p)) ? '<li/>' : '';
    });
  let out = '';
  let cells = 0; // zanoření do buněk tabulky — v nich odstavec nedělá nový řádek
  const token = /<(?:w|m):t(?:\s[^>]*)?>([^<]*)<\/(?:w|m):t>|<(li|w:tab|w:br|w:cr|w:noBreakHyphen)(?:\s[^>]*)?\/>|<(w:tc|w:txbxContent)(?:\s[^>]*)?>|<\/(w:p|w:tc|w:tr)>/g;
  for (const m of src.matchAll(token)) {
    const tag = m[2] || m[4];
    if (m[1] !== undefined) out += decodeXml(m[1]);
    else if (m[3] === 'w:tc') cells++;
    else if (m[3]) out += '\n'; // textové pole začíná na novém řádku
    else if (tag === 'li') out += '• ';
    else if (tag === 'w:tab') out += ' ';
    else if (tag === 'w:noBreakHyphen') out += '-';
    else if (tag === 'w:br' || tag === 'w:cr') out += cells ? ' ' : '\n';
    else if (tag === 'w:p') out += cells ? ' ' : '\n';
    else if (tag === 'w:tc') { cells = Math.max(0, cells - 1); out = `${out.trimEnd()} | `; }
    else if (tag === 'w:tr') out = `${out.replace(/[\s|]+$/, '')}\n`;
  }
  return out
    .split('\n')
    .map((l) => l.replace(/[ \u00A0]+/g, ' ').trim())
    .filter((l) => l !== '•')
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

async function readDocx(data: ArrayBuffer) {
  let zip: JSZip;
  try { zip = await JSZip.loadAsync(data); } catch { throw new FileReadError('failed'); }
  const path = Object.keys(zip.files).find((p) => /^word\/document\d*\.xml$/.test(p));
  if (!path) throw new FileReadError('failed');
  const full = docxXmlToText(await zip.files[path].async('string'));
  const truncated = full.length > MAX_DOCX_CHARS;
  // Zkrátit na konci odstavce, ne uprostřed věty.
  const cut = full.lastIndexOf('\n', MAX_DOCX_CHARS);
  const text = truncated ? full.slice(0, cut > 0 ? cut : MAX_DOCX_CHARS) : full;
  return { text, count: text.split(/\s+/).filter(Boolean).length, truncated };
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
  if (f.kind === 'docx') return f.truncated ? t('file.truncatedDocx') : t('file.addedDocx', { name: f.name, n: f.count });
  if (f.truncated) return t(f.kind === 'pdf' ? 'file.truncatedPdf' : 'file.truncatedPptx', { n: f.kind === 'pdf' ? MAX_PDF_PAGES : MAX_SLIDES });
  return t(f.kind === 'pdf' ? 'file.addedPdf' : 'file.addedPptx', { name: f.name, n: f.count });
}

export function fileErrorMessage(t: T, e: unknown): string {
  return t(`file.err.${e instanceof FileReadError ? e.code : 'failed'}`);
}

// Blok textu ze souboru, jak se vloží do poznámky / podkladu.
export const fileBlock = (f: ImportedFile) => `— ${f.name} —\n${f.text}`;

const countForm = (n: number) => (n === 1 ? 1 : n >= 2 && n <= 4 ? 2 : 5);

// Délka souboru pro štítek: „12 stran“, „8 snímků“, „640 slov“.
export const fileLength = (t: T, f: { kind: FileKind; count: number }) =>
  t(`${f.kind === 'pdf' ? 'file.pages' : f.kind === 'pptx' ? 'file.slides' : 'note.words'}${countForm(f.count)}`, { n: f.count });

export const FILE_LABEL: Record<FileKind, string> = { pdf: 'PDF', pptx: 'PowerPoint', docx: 'Word' };
