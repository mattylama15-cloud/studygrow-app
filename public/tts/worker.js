// Předčítání testů: hlas Supertonic 3 přímo v prohlížeči (onnxruntime-web, WASM).
// Běží mimo hlavní vlákno, aby se appka při tvorbě zvuku nezasekla.
// Postup odpovídá oficiální ukázce supertone-inc/supertonic (MIT).
/* global importScripts, ort */
importScripts('ort.wasm.min.js');
ort.env.wasm.wasmPaths = self.location.href.replace(/[^/]*$/, '');

const CACHE = 'sapiora-voice-v1';
let S = null; // načtené modely
let stopped = 0;

async function getFile(url, size, onBytes) {
  const cache = self.caches ? await caches.open(CACHE) : null;
  const hit = cache && await cache.match(url);
  if (hit) { const b = await hit.arrayBuffer(); if (b.byteLength === size) { onBytes(size); return b; } await cache.delete(url); }
  const res = await fetch(url);
  if (!res.ok) throw new Error('http ' + res.status);
  const out = new Uint8Array(size);
  const reader = res.body.getReader();
  let at = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (at + value.length > size) throw new Error('size');
    out.set(value, at); at += value.length; onBytes(value.length);
  }
  if (at !== size) throw new Error('size');
  if (cache) { try { await cache.put(url, new Response(out.slice())); } catch { /* plné úložiště: hlas pojede, jen se příště stáhne znovu */ } }
  return out.buffer;
}

// Zmenšené modely mají váhy jako INT8 se znaménkem, na které je WASM asi 6× pomalejší
// než na UINT8. Posun vah i nulového bodu o 128 dá přesně stejný výsledek, jen rychle.
// Prochází přímo ONNX (protobuf): ModelProto.graph = 7, GraphProto.initializer = 5,
// TensorProto: dims 1, data_type 2 (INT8 = 3, UINT8 = 2), int32_data 5, raw_data 9.
function toUint8Weights(buffer) {
  const b = new Uint8Array(buffer);
  const fields = (from, to) => {
    const out = [];
    let i = from;
    const varint = () => { let v = 0, m = 1, c; do { c = b[i++]; v += (c & 127) * m; m *= 128; } while (c & 128); return v; };
    while (i < to) {
      const start = i, tag = varint(), wire = tag & 7;
      let val = 0, data = i;
      if (wire === 0) val = varint();
      else if (wire === 2) { const len = varint(); data = i; i += len; }
      else if (wire === 5) i += 4; else if (wire === 1) i += 8; else throw new Error('onnx');
      out.push({ no: Math.floor(tag / 8), wire, val, start, data, end: i });
    }
    return out;
  };
  const enc = (n) => { const o = []; do { const c = n % 128; n = Math.floor(n / 128); o.push(n ? c | 128 : c); } while (n); return o; };
  const wrap = (no, parts) => { const len = parts.reduce((x, p) => x + p.length, 0); return [Uint8Array.from([...enc(no * 8 + 2), ...enc(len)]), ...parts]; };
  const tensor = (f) => {
    const inner = fields(f.data, f.end);
    if (!inner.some((x) => x.no === 2 && x.val === 3)) return [b.subarray(f.start, f.end)];
    return wrap(5, inner.map((x) => {
      if (x.no === 2) return Uint8Array.from([16, 2]);
      if (x.no === 9) { const raw = b.slice(x.start, x.end); for (let i = x.data - x.start; i < raw.length; i++) raw[i] ^= 128; return raw; }
      // Nulový bod je vždycky jedno číslo 0 → 128.
      if (x.no === 5) return Uint8Array.from([40, 128, 1]);
      return b.subarray(x.start, x.end);
    }));
  };
  const parts = fields(0, b.length).flatMap((f) => (f.no !== 7 ? [b.subarray(f.start, f.end)]
    : wrap(7, fields(f.data, f.end).flatMap((g) => (g.no === 5 ? tensor(g) : [b.subarray(g.start, g.end)])))));
  const out = new Uint8Array(parts.reduce((x, p) => x + p.length, 0));
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}

async function load(files) {
  const total = Object.values(files).reduce((a, f) => a + f.size, 0);
  let got = 0, last = -1;
  const bytes = (n) => { got += n; const p = Math.floor(got / total * 100); if (p !== last) { last = p; postMessage({ type: 'progress', p }); } };
  const raw = {};
  // Po jednom, ať telefon nedrží v paměti všechno dvakrát.
  for (const k of Object.keys(files)) raw[k] = await getFile(files[k].url, files[k].size, bytes);
  ort.env.wasm.numThreads = self.crossOriginIsolated ? Math.min(4, navigator.hardwareConcurrency || 1) : 1;
  const mk = async (k) => { const s = await ort.InferenceSession.create(files[k].int8 ? toUint8Weights(raw[k]) : new Uint8Array(raw[k]), { executionProviders: ['wasm'] }); raw[k] = null; return s; };
  const json = (k) => JSON.parse(new TextDecoder().decode(raw[k]));
  const cfg = json('cfg'), st = json('style');
  const ten = (x) => new ort.Tensor('float32', Float32Array.from(x.data.flat(Infinity)), x.dims);
  const s = { idx: json('indexer'), rate: cfg.ae.sample_rate, chunk: cfg.ae.base_chunk_size * cfg.ttl.chunk_compress_factor, dim: cfg.ttl.latent_dim * cfg.ttl.chunk_compress_factor, ttl: ten(st.style_ttl), dp: ten(st.style_dp) };
  s.duration = await mk('duration'); s.text = await mk('text'); s.vector = await mk('vector'); s.vocoder = await mk('vocoder');
  S = s;
}

function prepare(text, lang) {
  let t = text.normalize('NFKD').replace(/\p{Extended_Pictographic}/gu, '')
    .replace(/[–‑—]/g, '-').replace(/[_[\]|/#→←]/g, ' ').replace(/[“”„]/g, '"').replace(/[‘’´`]/g, "'")
    .replace(/[♥☆♡©\\]/g, '').replace(/ ([,.!?;:'])/g, '$1').replace(/\s+/g, ' ').trim();
  if (!/[.!?;:,'")\]}…»]$/.test(t)) t += '.';
  return `<${lang}>${t}</${lang}>`;
}

// WASM počítá bez pauzy; bez tohohle by se `cancel` dostalo na řadu až po celé frontě.
const breathe = () => new Promise((r) => setTimeout(r, 0));

async function speak(id, text, lang, steps, speed) {
  const str = prepare(text, lang);
  const ids = [];
  for (let i = 0; i < str.length; i++) ids.push(BigInt(S.idx[str.charCodeAt(i)] ?? -1));
  const n = ids.length;
  const text_ids = new ort.Tensor('int64', BigInt64Array.from(ids), [1, n]);
  const text_mask = new ort.Tensor('float32', new Float32Array(n).fill(1), [1, 1, n]);
  const first = (o, s) => o[s.outputNames[0]];
  const dur = first(await S.duration.run({ text_ids, style_dp: S.dp, text_mask }), S.duration).data[0] / speed;
  const text_emb = first(await S.text.run({ text_ids, style_ttl: S.ttl, text_mask }), S.text);
  const len = Math.ceil(dur * S.rate / S.chunk);
  const noise = new Float32Array(S.dim * len);
  for (let i = 0; i < noise.length; i++) noise[i] = Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(2 * Math.PI * Math.random());
  let x = new ort.Tensor('float32', noise, [1, S.dim, len]);
  const latent_mask = new ort.Tensor('float32', new Float32Array(len).fill(1), [1, 1, len]);
  const total_step = new ort.Tensor('float32', Float32Array.of(steps), [1]);
  for (let i = 0; i < steps; i++) {
    await breathe();
    if (id <= stopped) return null;
    x = first(await S.vector.run({ noisy_latent: x, text_emb, style_ttl: S.ttl, text_mask, latent_mask, current_step: new ort.Tensor('float32', Float32Array.of(i), [1]), total_step }), S.vector);
  }
  await breathe();
  if (id <= stopped) return null;
  const wav = first(await S.vocoder.run({ latent: x }), S.vocoder).data;
  return wav.slice(0, Math.floor(dur * S.rate));
}

// Požadavky se vyřizují po jednom; `cancel` zahodí všechny, které ještě čekají.
let queue = Promise.resolve();
onmessage = ({ data: m }) => {
  if (m.type === 'cancel') { stopped = m.upTo; return; }
  queue = queue.then(async () => {
    try {
      if (m.type === 'load') { if (!S) await load(m.files); postMessage({ type: 'ready' }); return; }
      await breathe();
      if (m.id <= stopped) { postMessage({ type: 'audio', id: m.id, wav: null }); return; }
      const t = performance.now();
      const wav = await speak(m.id, m.text, m.lang, m.steps, m.speed);
      postMessage({ type: 'audio', id: m.id, wav, rate: S.rate, ms: performance.now() - t }, wav ? [wav.buffer] : []);
    } catch (e) {
      postMessage({ type: 'error', id: m.id ?? 0, message: String(e && e.message || e) });
    }
  });
};
