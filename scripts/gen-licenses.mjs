// Vygeneruje stránku „Licence open-source" (legal/licenses*.html) pro 4 jazyky.
// Bere jen knihovny, které jsou opravdu ve výsledné appce: udělá web build se
// source mapami a z nich vyčte, ze kterých balíčků v node_modules kód pochází.
// Spuštění: node scripts/gen-licenses.mjs   (po přidání/odebrání knihovny pustit znovu)
import { execSync } from 'node:child_process';
import { readFileSync, writeFileSync, readdirSync, existsSync, mkdtempSync, rmSync, statSync } from 'node:fs';
import { resolve, join, isAbsolute } from 'node:path';
import { tmpdir } from 'node:os';

const root = resolve(import.meta.dirname, '..');
const out = mkdtempSync(join(tmpdir(), 'sapiora-lic-'));

console.log('▶ Web build se source mapami…');
execSync(`npx expo export --platform web --output-dir "${out}" --source-maps`, { cwd: root, stdio: 'inherit' });

// Najde všechny .map soubory v exportu.
function walk(dir) {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? walk(p) : p.endsWith('.map') ? [p] : [];
  });
}

const pkgDirs = new Set();
for (const map of walk(out)) {
  const { sources = [] } = JSON.parse(readFileSync(map, 'utf8'));
  for (const s of sources) {
    const sp = s.replace(/\\/g, '/');
    const m = sp.match(/^(.*node_modules\/(?:@[^/]+\/)?[^/]+)\//);
    if (!m) continue;
    // Metro píše cesty jako „/node_modules/…" — relativně ke kořeni projektu.
    const inRoot = resolve(root, m[1].replace(/^\//, ''));
    const dir = existsSync(inRoot) || !isAbsolute(m[1]) ? inRoot : m[1];
    if (existsSync(join(dir, 'package.json'))) pkgDirs.add(dir);
  }
}
rmSync(out, { recursive: true, force: true });

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const pkgs = new Map();
for (const dir of pkgDirs) {
  const j = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'));
  if (!j.name || j.private && !j.license) continue;
  const key = `${j.name}@${j.version}`;
  if (pkgs.has(key)) continue;
  let lic = j.license || j.licenses;
  if (lic && typeof lic === 'object') lic = Array.isArray(lic) ? lic.map((x) => x.type || x).join(' OR ') : lic.type;
  const file = readdirSync(dir).find((n) => /^(licen[cs]e|copying)/i.test(n));
  // Balíčky z monorepa Expa / React Native nemají LICENSE přiložený — licence
  // platí z hlavního repozitáře, tak vezmeme její text odtamtud.
  const fallback = /^(expo$|expo-|@expo\/)/.test(j.name) ? '@expo/config-plugins/LICENSE'
    : j.name.startsWith('@react-native/') ? 'react-native/LICENSE' : null;
  const text = file ? readFileSync(join(dir, file), 'utf8').trim()
    : fallback ? readFileSync(resolve(root, 'node_modules', fallback), 'utf8').trim() : '';
  const repo = typeof j.repository === 'string' ? j.repository : j.repository?.url;
  const url = j.homepage || (repo || '').replace(/^git\+/, '').replace(/\.git$/, '').replace(/^git:/, 'https:');
  pkgs.set(key, { name: j.name, version: j.version, lic: String(lic || '?'), text, url });
}
// Písmo ikon Ionicons (od Ionic) se přibaluje přes @expo/vector-icons, ale není
// to npm balíček — licenci (MIT) proto uvádíme ručně.
const mit = readFileSync(resolve(root, 'node_modules/@expo/config-plugins/LICENSE'), 'utf8').trim();
pkgs.set('ionicons-font', {
  name: 'Ionicons (font)', version: '', lic: 'MIT', url: 'https://github.com/ionic-team/ionicons',
  text: mit.replace(/Copyright \(c\)[^\n]*/, 'Copyright (c) 2015-present Ionic (http://ionic.io/)'),
});
// pdf.js se nepřibaluje do JS balíku — leží jako samostatné soubory v public/pdfjs
// a načte se až při prvním PDF, proto ho uvádíme ručně.
const pdfjsPkg = JSON.parse(readFileSync(resolve(root, 'node_modules/pdfjs-dist/package.json'), 'utf8'));
pkgs.set('pdfjs-dist', {
  name: 'pdfjs-dist (PDF.js)', version: pdfjsPkg.version, lic: 'Apache-2.0', url: 'https://mozilla.github.io/pdf.js/',
  text: readFileSync(resolve(root, 'node_modules/pdfjs-dist/LICENSE'), 'utf8').trim(),
});
// Přirozený hlas: motor leží v public/tts, modely se stahují z Hugging Face (src/voice/engine.ts).
const extra = (f) => readFileSync(resolve(root, 'scripts/licenses', f), 'utf8').trim();
pkgs.set('onnxruntime-web', { name: 'onnxruntime-web', version: '1.31.1', lic: 'MIT', url: 'https://github.com/microsoft/onnxruntime', text: extra('onnxruntime.txt') });
pkgs.set('supertonic-3', {
  name: 'Supertonic 3 (voice model, © Supertone, Inc.; INT8 version by soniqo)', version: '', lic: 'BigScience Open RAIL-M',
  url: 'https://huggingface.co/Supertone/supertonic-3', text: extra('supertonic-3.txt'),
});
const list = [...pkgs.values()].sort((a, b) => a.name.localeCompare(b.name));
console.log(`▶ ${list.length} balíčků ve výsledné appce`);

const L = {
  cs: { file: 'licenses.html', lang: 'cs', title: 'Licence open-source', intro: 'Aplikace Sapiora používá tyto knihovny s otevřeným zdrojovým kódem. Děkujeme jejich autorům. Níže je u každé knihovny její licence a plné znění licence.', show: 'Zobrazit text licence', none: 'Text licence není přiložen, platí standardní znění licence', count: 'Počet knihoven', back: 'Zpět do aplikace' },
  en: { file: 'licenses.en.html', lang: 'en', title: 'Open-source licenses', intro: 'The Sapiora app uses the following open-source libraries. We thank their authors. Below is each library\'s license and the full license text.', show: 'Show license text', none: 'No license text included; the standard text of the license applies', count: 'Number of libraries', back: 'Back to app' },
  de: { file: 'licenses.de.html', lang: 'de', title: 'Open-Source-Lizenzen', intro: 'Die App Sapiora verwendet die folgenden Open-Source-Bibliotheken. Wir danken ihren Autoren. Unten stehen zu jeder Bibliothek die Lizenz und der vollständige Lizenztext.', show: 'Lizenztext anzeigen', none: 'Kein Lizenztext beigefügt; es gilt der Standardtext der Lizenz', count: 'Anzahl der Bibliotheken', back: 'Zurück zur App' },
  es: { file: 'licenses.es.html', lang: 'es', title: 'Licencias de código abierto', intro: 'La app Sapiora utiliza las siguientes bibliotecas de código abierto. Agradecemos a sus autores. A continuación figura la licencia de cada biblioteca y su texto completo.', show: 'Mostrar el texto de la licencia', none: 'No se incluye el texto de la licencia; se aplica el texto estándar de la licencia', count: 'Número de bibliotecas', back: 'Volver a la app' },
};

for (const t of Object.values(L)) {
  const items = list.map((p) => `<section>
<h2>${esc(p.name)} <span class="muted">${esc(p.version)}</span></h2>
<p class="muted">${esc(p.lic)}${p.url ? ` · <a href="${esc(p.url)}" target="_blank">${esc(p.url.replace(/^https?:\/\//, ''))}</a>` : ''}</p>
${p.text ? `<details><summary>${t.show}</summary><pre>${esc(p.text)}</pre></details>` : `<p class="muted">${t.none} (${esc(p.lic)}).</p>`}
</section>`).join('\n');

  writeFileSync(resolve(root, 'legal', t.file), `<!doctype html>
<html lang="${t.lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${t.title} — Sapiora</title>
<style>
  body{max-width:720px;margin:40px auto;padding:0 20px;font-family:-apple-system,Segoe UI,Roboto,Arial,sans-serif;line-height:1.6;color:#14171C;background:#FBFBF9;}
  h1{font-size:28px;letter-spacing:-0.5px;font-family:Georgia,serif;}
  h2{font-size:15px;margin:24px 0 2px;letter-spacing:-0.2px;}
  p{font-size:15px;color:#3A3F46;margin:4px 0;}
  a{color:#15803D;word-break:break-all;}
  .muted{color:#7A7F86;font-size:13px;font-weight:400;}
  summary{cursor:pointer;font-size:13px;color:#15803D;margin-top:4px;}
  pre{white-space:pre-wrap;font-size:11px;line-height:1.5;background:#F1F3F0;padding:12px;border-radius:8px;color:#3A3F46;}
  section{border-bottom:0.5px solid rgba(0,0,0,0.08);padding-bottom:12px;}
  @media (prefers-color-scheme: dark) {
    body{background:#0C0F14;color:#E8ECF1;}
    p{color:rgba(255,255,255,0.75);}
    a, summary{color:#4ADE80;}
    .muted{color:rgba(255,255,255,0.45);}
    pre{background:#151A21;color:rgba(255,255,255,0.7);}
    section{border-bottom-color:rgba(255,255,255,0.08);}
  }
</style>
</head>
<body>

<h1>${t.title}</h1>
<p>${t.intro}</p>
<p class="muted">${t.count}: ${list.length}</p>

${items}

<p style="margin-top:40px;text-align:center;"><a href="/studygrow/">${t.back}</a></p>
</body>
</html>
`);
  console.log('ok', t.file);
}
