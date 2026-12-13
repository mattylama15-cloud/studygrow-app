// Přirozený hlas neumí číst číslice („1939“, „8. května“, „5 %“), proto se před
// předčítáním přepíšou na slova. Bez knihoven, jen pro jazyky appky.

import type { Lang } from '../types';

// ---------- základní číslovky ----------

const CS = {
  ones: ['nula', 'jedna', 'dva', 'tři', 'čtyři', 'pět', 'šest', 'sedm', 'osm', 'devět', 'deset', 'jedenáct', 'dvanáct', 'třináct', 'čtrnáct', 'patnáct', 'šestnáct', 'sedmnáct', 'osmnáct', 'devatenáct'],
  tens: ['', '', 'dvacet', 'třicet', 'čtyřicet', 'padesát', 'šedesát', 'sedmdesát', 'osmdesát', 'devadesát'],
  hundreds: ['', 'sto', 'dvě stě', 'tři sta', 'čtyři sta', 'pět set', 'šest set', 'sedm set', 'osm set', 'devět set'],
};
const EN = {
  ones: ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'],
  tens: ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'],
};
const DE = {
  ones: ['null', 'eins', 'zwei', 'drei', 'vier', 'fünf', 'sechs', 'sieben', 'acht', 'neun', 'zehn', 'elf', 'zwölf', 'dreizehn', 'vierzehn', 'fünfzehn', 'sechzehn', 'siebzehn', 'achtzehn', 'neunzehn'],
  tens: ['', '', 'zwanzig', 'dreißig', 'vierzig', 'fünfzig', 'sechzig', 'siebzig', 'achtzig', 'neunzig'],
};
const ES = {
  ones: ['cero', 'uno', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve', 'diez', 'once', 'doce', 'trece', 'catorce', 'quince', 'dieciséis', 'diecisiete', 'dieciocho', 'diecinueve', 'veinte', 'veintiuno', 'veintidós', 'veintitrés', 'veinticuatro', 'veinticinco', 'veintiséis', 'veintisiete', 'veintiocho', 'veintinueve'],
  tens: ['', '', '', 'treinta', 'cuarenta', 'cincuenta', 'sesenta', 'setenta', 'ochenta', 'noventa'],
  hundreds: ['', 'ciento', 'doscientos', 'trescientos', 'cuatrocientos', 'quinientos', 'seiscientos', 'setecientos', 'ochocientos', 'novecientos'],
};

const form = (n: number, one: string, few: string, many: string) => (n === 1 ? one : n >= 2 && n <= 4 ? few : many);

function below1000(n: number, lang: Lang): string {
  const h = Math.floor(n / 100), r = n % 100, t = Math.floor(r / 10), o = r % 10;
  if (lang === 'cs') {
    const rest = r < 20 ? (r ? CS.ones[r] : '') : `${CS.tens[t]}${o ? ` ${CS.ones[o]}` : ''}`;
    return [CS.hundreds[h], rest].filter(Boolean).join(' ');
  }
  if (lang === 'de') {
    const rest = r < 20 ? (r ? DE.ones[r] : '') : `${o ? `${o === 1 ? 'ein' : DE.ones[o]}und` : ''}${DE.tens[t]}`;
    return `${h ? `${h === 1 ? 'ein' : DE.ones[h]}hundert` : ''}${rest}`;
  }
  if (lang === 'es') {
    if (n === 100) return 'cien';
    const rest = r < 30 ? (r ? ES.ones[r] : '') : `${ES.tens[t]}${o ? ` y ${ES.ones[o]}` : ''}`;
    return [ES.hundreds[h], rest].filter(Boolean).join(' ');
  }
  const rest = r < 20 ? (r ? EN.ones[r] : '') : `${EN.tens[t]}${o ? `-${EN.ones[o]}` : ''}`;
  return [h ? `${EN.ones[h]} hundred` : '', rest].filter(Boolean).join(' ');
}

export function cardinal(n: number, lang: Lang): string {
  if (n === 0) return { cs: 'nula', en: 'zero', de: 'null', es: 'cero' }[lang];
  const b = Math.floor(n / 1e9), m = Math.floor(n / 1e6) % 1000, k = Math.floor(n / 1000) % 1000, r = n % 1000;
  const out: string[] = [];
  const w = (x: number) => below1000(x, lang);
  if (lang === 'cs') {
    if (b) out.push(b === 1 ? 'miliarda' : `${w(b).replace(/dva$/, 'dvě')} ${form(b, '', 'miliardy', 'miliard')}`);
    if (m) out.push(m === 1 ? 'milion' : `${w(m)} ${form(m, '', 'miliony', 'milionů')}`);
    if (k) out.push(k === 1 ? 'tisíc' : `${w(k)} ${form(k, '', 'tisíce', 'tisíc')}`);
  } else if (lang === 'en') {
    if (b) out.push(`${w(b)} billion`);
    if (m) out.push(`${w(m)} million`);
    if (k) out.push(`${w(k)} thousand`);
  } else if (lang === 'de') {
    if (b) out.push(b === 1 ? 'eine Milliarde' : `${w(b)} Milliarden`);
    if (m) out.push(m === 1 ? 'eine Million' : `${w(m)} Millionen`);
    if (k || r) out.push(`${k ? `${k === 1 ? 'ein' : w(k)}tausend` : ''}${r ? w(r) : ''}`);
    return out.join(' ');
  } else {
    const short = (s: string) => s.replace(/veintiuno$/, 'veintiún').replace(/uno$/, 'un');
    if (b) out.push(b === 1 ? 'mil millones' : `${short(w(b))} mil millones`);
    if (m) out.push(m === 1 ? 'un millón' : `${short(w(m))} millones`);
    if (k) out.push(k === 1 ? 'mil' : `${short(w(k))} mil`);
  }
  if (r) out.push(w(r));
  return out.join(' ');
}

/** Letopočet: „devatenáct set třicet devět“, „nineteen thirty-nine“. */
function year(n: number, lang: Lang): string {
  const h = Math.floor(n / 100), r = n % 100;
  if (lang === 'cs' && n < 2000) return `${CS.ones[h]} set${r ? ` ${cardinal(r, lang)}` : ''}`;
  if (lang === 'de' && n < 2000) return `${DE.ones[h]}hundert${r ? cardinal(r, lang) : ''}`;
  if (lang === 'en' && (n < 2000 || n >= 2010)) return `${cardinal(h, lang)} ${r === 0 ? 'hundred' : r < 10 ? `oh ${EN.ones[r]}` : cardinal(r, lang)}`;
  return cardinal(n, lang);
}

// ---------- řadové číslovky ----------

const CS_ORD = ['', 'první', 'druhý', 'třetí', 'čtvrtý', 'pátý', 'šestý', 'sedmý', 'osmý', 'devátý', 'desátý', 'jedenáctý', 'dvanáctý', 'třináctý', 'čtrnáctý', 'patnáctý', 'šestnáctý', 'sedmnáctý', 'osmnáctý', 'devatenáctý'];
const CS_ORD_TENS = ['', '', 'dvacátý', 'třicátý', 'čtyřicátý', 'padesátý', 'šedesátý', 'sedmdesátý', 'osmdesátý', 'devadesátý'];

/** Česká řadová číslovka s koncovkou podle přídavného jména: ý, á, é, ého, ém, ému, ou. */
function ordinalCs(n: number, end: string): string {
  if (n < 1 || n > 100) return cardinal(n, 'cs');
  if (n === 100) return `st${end}`;
  const words = n < 20 ? [CS_ORD[n]] : [CS_ORD_TENS[Math.floor(n / 10)], CS_ORD[n % 10]].filter(Boolean);
  const soft: Record<string, string> = { ého: 'ho', ém: 'm', ému: 'mu', ým: 'm' };
  return words.map((w) => (w.endsWith('í') ? w + (soft[end] ?? '') : w.slice(0, -1) + end)).join(' ');
}
function ordinalEn(n: number): string {
  const irregular: Record<string, string> = { one: 'first', two: 'second', three: 'third', five: 'fifth', eight: 'eighth', nine: 'ninth', twelve: 'twelfth' };
  return cardinal(n, 'en').replace(/[a-z]+$/, (w) => irregular[w] ?? (w.endsWith('y') ? `${w.slice(0, -1)}ieth` : `${w}th`));
}
function ordinalDe(n: number, end: string): string {
  const irregular: Record<number, string> = { 1: 'erst', 3: 'dritt', 7: 'siebt', 8: 'acht' };
  return (irregular[n] ?? `${cardinal(n, 'de')}${n < 20 ? 't' : 'st'}`) + end;
}
const ES_ORD = ['', 'primer', 'segund', 'tercer', 'cuart', 'quint', 'sext', 'séptim', 'octav', 'noven', 'décim'];

// ---------- okolní slova ----------

const MONTH = {
  cs: 'ledna|února|března|dubna|května|června|července|srpna|září|října|listopadu|prosince',
  en: 'January|February|March|April|May|June|July|August|September|October|November|December',
  de: 'Januar|Februar|März|April|Mai|Juni|Juli|August|September|Oktober|November|Dezember',
  es: 'enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre',
};
const RANGE: Record<Lang, string> = { cs: 'až', en: 'to', de: 'bis', es: 'a' };
const MINUS: Record<Lang, string> = { cs: 'mínus', en: 'minus', de: 'minus', es: 'menos' };
const POINT: Record<Lang, string> = { cs: 'celé', en: 'point', de: 'Komma', es: 'coma' };

// [1, 2–4, 5+ (a v ostatních jazycích množné číslo)]; u desetinných čísel česky druhý pád j. č.
const UNITS: Record<Lang, Record<string, [string, string, string, string]>> = {
  cs: {
    '%': ['procento', 'procenta', 'procent', 'procenta'], '°C': ['stupeň Celsia', 'stupně Celsia', 'stupňů Celsia', 'stupně Celsia'], '°': ['stupeň', 'stupně', 'stupňů', 'stupně'],
    km: ['kilometr', 'kilometry', 'kilometrů', 'kilometru'], m: ['metr', 'metry', 'metrů', 'metru'], cm: ['centimetr', 'centimetry', 'centimetrů', 'centimetru'], mm: ['milimetr', 'milimetry', 'milimetrů', 'milimetru'],
    kg: ['kilogram', 'kilogramy', 'kilogramů', 'kilogramu'], g: ['gram', 'gramy', 'gramů', 'gramu'], mg: ['miligram', 'miligramy', 'miligramů', 'miligramu'], l: ['litr', 'litry', 'litrů', 'litru'], ml: ['mililitr', 'mililitry', 'mililitrů', 'mililitru'],
    h: ['hodina', 'hodiny', 'hodin', 'hodiny'], min: ['minuta', 'minuty', 'minut', 'minuty'], s: ['sekunda', 'sekundy', 'sekund', 'sekundy'], Kč: ['koruna', 'koruny', 'korun', 'koruny'], '€': ['euro', 'eura', 'eur', 'eura'], $: ['dolar', 'dolary', 'dolarů', 'dolaru'],
  },
  en: Object.fromEntries(Object.entries({
    '%': 'percent|percent', '°C': 'degree Celsius|degrees Celsius', '°': 'degree|degrees', km: 'kilometer|kilometers', m: 'meter|meters', cm: 'centimeter|centimeters', mm: 'millimeter|millimeters',
    kg: 'kilogram|kilograms', g: 'gram|grams', mg: 'milligram|milligrams', l: 'liter|liters', ml: 'milliliter|milliliters', h: 'hour|hours', min: 'minute|minutes', s: 'second|seconds', '€': 'euro|euros', $: 'dollar|dollars',
  }).map(([k, v]) => { const [a, b] = v.split('|'); return [k, [a, b, b, b]]; })),
  de: Object.fromEntries(Object.entries({
    '%': 'Prozent|Prozent', '°C': 'Grad Celsius|Grad Celsius', '°': 'Grad|Grad', km: 'Kilometer|Kilometer', m: 'Meter|Meter', cm: 'Zentimeter|Zentimeter', mm: 'Millimeter|Millimeter',
    kg: 'Kilogramm|Kilogramm', g: 'Gramm|Gramm', mg: 'Milligramm|Milligramm', l: 'Liter|Liter', ml: 'Milliliter|Milliliter', h: 'Stunde|Stunden', min: 'Minute|Minuten', s: 'Sekunde|Sekunden', '€': 'Euro|Euro', $: 'Dollar|Dollar',
  }).map(([k, v]) => { const [a, b] = v.split('|'); return [k, [a, b, b, b]]; })),
  es: Object.fromEntries(Object.entries({
    '%': 'por ciento|por ciento', '°C': 'grado Celsius|grados Celsius', '°': 'grado|grados', km: 'kilómetro|kilómetros', m: 'metro|metros', cm: 'centímetro|centímetros', mm: 'milímetro|milímetros',
    kg: 'kilogramo|kilogramos', g: 'gramo|gramos', mg: 'miligramo|miligramos', l: 'litro|litros', ml: 'mililitro|mililitros', h: 'hora|horas', min: 'minuto|minutos', s: 'segundo|segundos', '€': 'euro|euros', $: 'dólar|dólares',
  }).map(([k, v]) => { const [a, b] = v.split('|'); return [k, [a, b, b, b]]; })),
};

/** Koncovka české řadové číslovky podle slova za ní a předložky před ní. */
function endingCs(before: string, after: string): string {
  const prep = before.trim().split(/\s+/).pop()?.toLowerCase() ?? '';
  if (new RegExp(`^(${MONTH.cs})$`, 'i').test(after)) return 'ého';
  if (/^(století|tisíciletí|místo|patro|desetiletí|období)$/i.test(after)) {
    if (/^(v|ve|na|o|po|při)$/.test(prep)) return 'ém';
    if (/^(od|do|z|ze|během|kolem|okolo|počátku|začátku|konce|poloviny|polovině|konci|podle)$/.test(prep)) return 'ého';
    return 'é';
  }
  // „od 5. do 7. třídy“
  if (/^(od|do|z|ze|bez|podle|kolem|během|u)$/.test(prep) && (/y$/.test(after) || after === 'do')) return 'é';
  return after.match(/(ého|ém|ému|ým|ou|á|é|ý)$/i)?.[1].toLowerCase() ?? (/^(třída|kapitola|část|otázka|věta|generace|etapa)$/i.test(after) ? 'á' : 'ý');
}

const ROMAN = /^(?=[IVX])(X{0,3})(IX|IV|V?I{0,3})$/;
const fromRoman = (r: string) => [...r].reduce((sum, ch, i, a) => {
  const v = { I: 1, V: 5, X: 10 }[ch] ?? 0;
  const nx = { I: 1, V: 5, X: 10 }[a[i + 1]] ?? 0;
  return sum + (v < nx ? -v : v);
}, 0);

// ---------- hlavní převod ----------

export function numbersToWords(text: string, lang: Lang): string {
  let s = text.replace(/[  ]/g, ' ');

  // „1939–1945“ → „… až …“; minus jen před samostatným číslem.
  s = s.replace(/(\d\.?)\s?[–—-]\s?(?=\d)/g, `$1 ${RANGE[lang]} `);
  s = s.replace(/(^|[\s(=])[-−–](?=\d)/g, `$1${MINUS[lang]} `);
  const POW = { cs: ['na druhou', 'na třetí'], en: ['squared', 'cubed'], de: ['hoch zwei', 'hoch drei'], es: ['al cuadrado', 'al cubo'] }[lang];
  const OPS = { cs: ['plus', 'rovná se', 'krát'], en: ['plus', 'equals', 'times'], de: ['plus', 'gleich', 'mal'], es: ['más', 'igual a', 'por'] }[lang];
  s = s.replace(/²/g, ` ${POW[0]}`).replace(/³/g, ` ${POW[1]}`).replace(/\s*\+\s*(?=[\dA-Z])/g, ` ${OPS[0]} `).replace(/\s*=\s*/g, ` ${OPS[1]} `).replace(/\s*×\s*/g, ` ${OPS[2]} `);
  // Chemické vzorce a označení: „CO2“ → „CO 2“. Dolní indexy stejně.
  s = s.replace(/[₀-₉]/g, (c) => String(c.charCodeAt(0) - 0x2080)).replace(/([A-Z][a-z]?)(\d{1,2})(?=[A-Z\s.,;:!?)]|$)/g, '$1 $2 ');

  // Římské číslice do 39: století, panovníci, války.
  s = s.replace(/(\S+\s+)?\b([IVX]{1,6})\b(\.?)(\s+(\p{L}+))?/gu, (all, pre = '', r: string, dot: string, tail = '', next = '') => {
    if (!ROMAN.test(r)) return all;
    const n = fromRoman(r);
    const prev = pre.trim();
    const named = /^\p{Lu}\p{Ll}+$/u.test(prev);
    if (lang === 'cs') {
      if (dot && next && /^\p{Ll}/u.test(next)) return named && !/(ý|á|é|ého|ém|ou|í)$/.test(next) ? `${pre}${ordinalCs(n, 'ý')}${tail}` : `${pre}${ordinalCs(n, endingCs(prev, next))}${tail}`;
      if (named && (dot || r.length > 1)) return `${pre}${ordinalCs(n, /a$/.test(prev) ? 'á' : 'ý')}${next ? '' : dot}${tail}`;
      return r.length > 1 ? `${pre}${cardinal(n, lang)}${dot}${tail}` : all;
    }
    if (lang === 'de') {
      if (dot && next && !named) return `${pre}${ordinalDe(n, /^(im|am|vom|zum|dem|den|des|seit|bis|ab)$/i.test(prev) ? 'en' : 'e')}${tail}`;
      if (named && (dot || r.length > 1)) return `${pre}der ${ordinalDe(n, 'e')}${next ? '' : dot}${tail}`;
      return r.length > 1 ? `${pre}${cardinal(n, lang)}${dot}${tail}` : all;
    }
    if (lang === 'en') {
      if (r.length < 2) return all;
      return named && !/^(War|Act|Chapter|Part|Type|Phase|Book|Volume|Stage|Class|Title)$/.test(prev) ? `${pre}the ${ordinalEn(n)}${dot}${tail}` : `${pre}${cardinal(n, lang)}${dot}${tail}`;
    }
    if (r.length < 2 && !named) return all;
    if (n <= 10 && !/^(siglo|s\.|capítulo)$/i.test(prev)) {
      const fem = /a$/i.test(next) || /a$/.test(prev);
      const end = n === 1 || n === 3 ? (fem ? 'a' : next && !named ? '' : 'o') : fem ? 'a' : 'o';
      return `${pre}${ES_ORD[n]}${end}${dot}${tail}`;
    }
    return `${pre}${cardinal(n, lang)}${dot}${tail}`;
  });

  // Data a řadové číslovky.
  if (lang === 'cs' || lang === 'de') {
    s = s.replace(/(\S*\s*)\b(\d{1,3})\.\s?(\d{1,2})\.\s?(\d{4})\b/g, (all, pre, d, m, y) => {
      const mi = Number(m) - 1;
      const names = MONTH[lang].split('|');
      if (!names[mi] || Number(d) > 31) return all;
      return lang === 'cs' ? `${pre}${ordinalCs(Number(d), 'ého')} ${names[mi]} ${y}` : `${pre}${ordinalDe(Number(d), /\b(am|vom|zum|dem|den|seit|bis|ab)\s*$/i.test(pre) ? 'en' : 'e')} ${names[mi]} ${y}`;
    });
    s = s.replace(/((?:\p{L}+\s+)?)\b(\d{1,3})\.\s+(\p{L}+)/gu, (all, pre: string, d: string, next: string, at: number, whole: string) => {
      const n = Number(d);
      // Konec věty („… v roce 5. Potom…“) není řadová číslovka.
      if (lang === 'cs' && (/^\p{Lu}/u.test(next) || n > 100)) return all;
      if (lang === 'de' && (n > 100 || (/^\p{Lu}/u.test(next) && !new RegExp(`^(${MONTH.de}|Jahrhunderts?|Weltkriegs?|Klasse|Kapitel|Platz|Stock|Republik|Reich)$`).test(next)))) return all;
      return lang === 'cs' ? `${pre}${ordinalCs(n, endingCs(pre || whole.slice(0, at), next))} ${next}` : `${pre}${ordinalDe(n, /^(im|am|vom|zum|dem|den|des|seit|bis|ab)\s*$/i.test(pre) ? 'en' : 'e')} ${next}`;
    });
  }
  if (lang === 'en') {
    s = s.replace(/\b(\d{1,3})(st|nd|rd|th)\b/g, (_a, d) => ordinalEn(Number(d)));
    s = s.replace(new RegExp(`\\b(\\d{1,2}) (${MONTH.en})\\b`, 'g'), (_a, d, m) => `the ${ordinalEn(Number(d))} of ${m}`);
    s = s.replace(new RegExp(`\\b(${MONTH.en}) (\\d{1,2})\\b(?!\\d|:)`, 'g'), (_a, m, d) => `${m} ${ordinalEn(Number(d))}`);
  }
  if (lang === 'es') {
    s = s.replace(new RegExp(`\\b1 de (${MONTH.es})\\b`, 'gi'), 'primero de $1');
    s = s.replace(/\b(\d{1,2})\.?([ºª])/g, (_a, d, g) => (Number(d) <= 10 ? `${ES_ORD[Number(d)]}${g === 'ª' ? 'a' : 'o'}` : cardinal(Number(d), lang)));
  }

  // Čas 14:30.
  s = s.replace(/\b([01]?\d|2[0-3]):([0-5]\d)\b/g, (_a, h, m) => {
    const mm = Number(m) ? ` ${cardinal(Number(m), lang)}` : '';
    if (lang === 'de') return `${cardinal(Number(h), lang)} Uhr${mm}`;
    return `${cardinal(Number(h), lang)}${mm || { cs: ' hodin', en: " o'clock", es: ' en punto' }[lang]}`;
  });

  // Oddělovače tisíců: cs mezera, en čárka, de/es tečka (mezera všude).
  const group = lang === 'en' ? /\b(\d{1,3})((?:[, ]\d{3})+)\b(?![\d])/g : lang === 'cs' ? /\b(\d{1,3})((?: \d{3})+)\b(?![\d])/g : /\b(\d{1,3})((?:[. ]\d{3})+)\b(?![\d])/g;
  s = s.replace(group, (_a, a, b) => `${a}${b.replace(/\D/g, '')}\u0001`); // značka: není letopočet

  // Měna před číslem: „$5“, „€5“.
  s = s.replace(/([$€])\s?(\d+(?:[.,]\d+)?)/g, '$2 $1');

  // Všechna zbylá čísla, i s jednotkou.
  const dec = lang === 'en' ? '\\.' : ',';
  const unitKeys = Object.keys(UNITS[lang]).sort((a, b) => b.length - a.length).map((u) => u.replace('$', '\\$')).join('|');
  s = s.replace(new RegExp(`(\\d+)(\u0001?)(?:${dec}(\\d+))?(?:\\s?(${unitKeys})(?![\\p{L}\\d]))?`, 'gu'), (_a, int: string, grouped: string, frac: string | undefined, unit: string | undefined) => {
    if (int.length > 12) return [...int].map((c) => cardinal(Number(c), lang)).join(' ');
    const n = Number(int);
    let w: string;
    if (frac) {
      // Česky a španělsky se desetiny čtou jako číslo, anglicky a německy po číslicích.
      const tail = (lang === 'cs' || lang === 'es') && frac.length <= 2 && !frac.startsWith('0') ? cardinal(Number(frac), lang) : [...frac].map((c) => cardinal(Number(c), lang)).join(' ');
      const whole = lang === 'cs' ? cardinal(n, lang).replace(/dva$/, 'dvě') : cardinal(n, lang);
      w = `${whole} ${lang === 'cs' ? (n === 1 || n === 0 ? 'celá' : n < 5 ? 'celé' : 'celých') : POINT[lang]} ${tail}`;
    } else if (!grouped && !unit && int.length === 4 && n >= 1100 && n <= 2099) w = year(n, lang);
    else w = cardinal(n, lang);
    if (!unit) return w;
    const f = UNITS[lang][unit];
    if (!frac && lang === 'cs') {
      const fem = /a$/.test(f[0]), neu = /o$/.test(f[0]);
      if (n === 1) w = fem ? 'jedna' : neu ? 'jedno' : 'jeden';
      if (n === 2 && (fem || neu)) w = 'dvě';
    }
    if (!frac && n === 1 && lang === 'de') w = /(Stunde|Minute|Sekunde)/.test(f[0]) ? 'eine' : 'ein';
    if (!frac && n === 1 && lang === 'es') w = f[0] === 'hora' ? 'una' : f[0] === 'por ciento' ? 'uno' : 'un';
    else if (!frac && lang === 'es' && unit !== '%') w = f[0] === 'hora' ? w.replace(/uno$/, 'una') : w.replace(/veintiuno$/, 'veintiún').replace(/uno$/, 'un');
    return `${w} ${frac ? f[3] : form(n, f[0], f[1], f[2])}`;
  });
  return s.replace(/\u0001/g, '').replace(/ {2,}/g, ' ').replace(/ ([,.;:!?)])/g, '$1').trim();
}
