// からだのデータ（心拍・睡眠・歩数など）と GPS ルートの計算。画面には依存しない。テストは body.test.mjs。
import * as L from './logic.js';

export const emptyBody = () => ({ v: 1, days: {}, tracks: {}, hrs: {} });
const SLOT = 30; // 心拍は30分ごとの [最低, 最高, 平均, 件数] にまとめて持つ
const ok = (n, lo, hi) => typeof n === 'number' && Number.isFinite(n) && n >= lo && n <= hi;
const obj = v => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
const sumOf = a => a.reduce((x, y) => x + y, 0);
const isDay = s => /^\d{4}-\d\d-\d\d$/.test(s);

const four = (v, lo, hi) => Array.isArray(v) && v.length === 4 && ok(v[0], lo, hi) && ok(v[1], v[0], hi) && ok(v[2], v[0], v[1]) && ok(v[3], 1, 1e6);
function cleanDay(raw) {
  const r = obj(raw), d = {};
  if (ok(r.steps, 1, 2e5)) d.steps = Math.round(r.steps);
  if (ok(r.kcal, 1, 2e4)) d.kcal = Math.round(r.kcal);
  if (ok(r.rest, 25, 200)) d.rest = Math.round(r.rest);
  for (const [k, lo, hi] of [['spo2', 50, 100], ['stress', 1, 100]]) if (four(r[k], lo, hi)) d[k] = r[k];
  const hr = Object.entries(obj(r.hr)).filter(([k, v]) => ok(Number(k), 0, 1440 / SLOT - 1) && four(v, 25, 250));
  if (hr.length) d.hr = Object.fromEntries(hr);
  if (Array.isArray(r.weight) && ok(r.weight[0], 20, 300) && ok(r.weight[1], 1e12, 1e14)) d.weight = [Math.round(r.weight[0] * 10) / 10, r.weight[1]]; // [kg, 測った時刻]
  const s = obj(r.sleep);
  if (ok(s.min, 10, 1440)) {
    d.sleep = { min: Math.round(s.min) };
    for (const k of ['deep', 'light', 'rem', 'awake']) if (ok(s[k], 0, 1440)) d.sleep[k] = Math.round(s[k]);
    for (const k of ['bed', 'wake']) if (ok(s[k], 1e12, 1e14)) d.sleep[k] = s[k];
  }
  return Object.keys(d).length ? d : null;
}
const ints = (a, step, max) => Array.isArray(a) && a.length >= step * 2 && a.length <= max && a.length % step === 0 && a.every(Number.isFinite);
export function cleanBody(raw) {
  const b = emptyBody(), r = obj(raw);
  for (const [k, v] of Object.entries(obj(r.days))) { const d = isDay(k) && cleanDay(v); if (d) b.days[k] = d; }
  for (const [k, t] of Object.entries(obj(r.tracks))) if (t && ints(t.p, 5, 2000) && ok(t.km, 0.01, 2000) && Array.isArray(t.sp) && t.sp.every(s => Array.isArray(s) && s.length === 2 && s.every(Number.isFinite))) {
    b.tracks[k] = { p: t.p, km: t.km, up: ok(t.up, 0, 2e4) ? t.up : 0, mv: ok(t.mv, 1, 1e6) ? t.mv : 0, sp: t.sp, ele: !!t.ele };
  }
  for (const [k, a] of Object.entries(obj(r.hrs))) if (ints(a, 2, 600)) b.hrs[k] = a;
  return b;
}

/* ---------- まとめる・重ねる ---------- */

// 何度取り込んでも同じ結果になるように、合計は大きい方、測定は件数の多い方を残す
export function mergeDays(a, b) {
  const out = { ...a };
  for (const [date, raw] of Object.entries(obj(b))) {
    const n = isDay(date) && cleanDay(raw);
    if (!n) continue;
    const o = out[date] || {}, d = { ...o };
    for (const k of ['steps', 'kcal']) if (n[k]) d[k] = Math.max(n[k], o[k] || 0);
    if (n.rest) d.rest = n.rest;
    if (n.weight && n.weight[1] >= (o.weight?.[1] || 0)) d.weight = n.weight;
    for (const k of ['spo2', 'stress']) if (n[k] && n[k][3] >= (o[k]?.[3] || 0)) d[k] = n[k];
    if (n.hr) { d.hr = { ...o.hr }; for (const [s, v] of Object.entries(n.hr)) if (v[3] >= (d.hr[s]?.[3] || 0)) d.hr[s] = v; }
    if (n.sleep) { const rich = s => s?.deep !== undefined; if (!o.sleep || rich(n.sleep) > rich(o.sleep) || (rich(n.sleep) === rich(o.sleep) && n.sleep.min >= o.sleep.min)) d.sleep = n.sleep; }
    out[date] = d;
  }
  return out;
}
export const lastDays = (days, n) => Object.fromEntries(Object.entries(days).sort((a, b) => (a[0] < b[0] ? 1 : -1)).slice(0, n));

const band = list => [Math.min(...list), Math.max(...list), Math.round(sumOf(list) / list.length * 10) / 10, list.length];
const group = (list, key) => { const m = new Map(); for (const x of list) { const k = key(x); if (!m.has(k)) m.set(k, []); m.get(k).push(x); } return m; };

// 測定値の並び { hr: [[ms, bpm]], spo2: [[ms, %]], … } を1日ごとにまとめる
export function toDays({ hr = [], spo2 = [], stress = [], rest = [], steps = [], kcal = [], sleep = [], weight = [] }) {
  const days = {}, day = ms => { const k = L.ymd(new Date(ms)); return (days[k] ||= {}); };
  for (const list of group(hr, ([t]) => { const d = new Date(t); return `${L.ymd(d)} ${Math.floor((d.getHours() * 60 + d.getMinutes()) / SLOT)}`; }).values()) {
    const d = new Date(list[0][0]);
    (day(list[0][0]).hr ||= {})[Math.floor((d.getHours() * 60 + d.getMinutes()) / SLOT)] = band(list.map(x => x[1]));
  }
  for (const [k, list] of [['spo2', spo2], ['stress', stress]]) for (const g of group(list, ([t]) => L.ymd(new Date(t))).values()) day(g[0][0])[k] = band(g.map(x => x[1]));
  for (const [t, v] of rest) day(t).rest = v;
  for (const [t, v] of [...weight].sort((a, b) => a[0] - b[0])) day(t).weight = [v, t];
  for (const [k, list] of [['steps', steps], ['kcal', kcal]]) for (const [t, v] of list) { const d = day(t); d[k] = (d[k] || 0) + v; }
  for (const s of sleep) { const d = day(s.wake); if (!d.sleep || s.min > d.sleep.min) d.sleep = s; }
  return Object.fromEntries(Object.entries(days).map(([k, v]) => [k, cleanDay(v)]).filter(([, v]) => v));
}

// 運動中の心拍を切り出す。開始時刻が分かっている記録（バンド由来・GPS由来）だけが対象
export function workoutHr(items, hr) {
  const out = {}, all = [...hr].sort((a, b) => a[0] - b[0]);
  for (const i of items) {
    if (!i.mi) continue;
    const from = L.startedAt(i), own = all.filter(([t]) => t >= from - 30000 && t <= from + i.min * 60000 + 30000);
    if (own.length < 4) continue;
    const step = Math.ceil(own.length / 240), flat = [];
    for (let k = 0; k < own.length; k += step) { const g = own.slice(k, k + step); flat.push(Math.max(0, Math.round((g[0][0] - from) / 1000)), Math.round(sumOf(g.map(x => x[1])) / g.length)); }
    if (flat.length >= 4) out[i.id] = flat;
  }
  return out;
}
export const addHrs = (old, add) => { const out = { ...old }; for (const [k, v] of Object.entries(add)) if (v.length >= (out[k]?.length || 0)) out[k] = v; return out; };

/* ---------- Xiaomi の書き出し hlth_center_fitness_data.csv（Key, Time, Value(JSON)） ---------- */

export function parseFitnessCSV(src) {
  const head = L.parseCSV(src.slice(0, src.indexOf('\n') + 1 || undefined))[0]?.map(h => h.trim().toLowerCase()) || [];
  const col = Object.fromEntries(['sid', 'key', 'time', 'value'].map(n => [n, head.indexOf(n)]));
  if (col.key < 0 || col.time < 0 || col.value < 0 || head.includes('category')) return null;
  const s = { hr: [], spo2: [], stress: [], rest: [], sleep: [], weight: [] }, sums = { steps: new Map(), kcal: new Map() };
  let used = 0;
  for (const r of L.parseCSV(src).slice(1)) {
    let v; try { v = JSON.parse(r[col.value]); } catch { continue; }
    if (!v || typeof v !== 'object') continue;
    const sec = Number(v.time) || Number(r[col.time]), key = r[col.key];
    if (!(sec > 1e9 && sec < 1e10)) continue;
    const ms = sec * 1000, add = (list, n, lo, hi) => { if (ok(Number(n), lo, hi)) { list.push([ms, Number(n)]); used++; } };
    if (key === 'heart_rate' || key === 'single_heart_rate') add(s.hr, v.bpm, 25, 250);
    else if (key === 'resting_heart_rate') add(s.rest, v.bpm, 25, 200);
    else if (key === 'weight') add(s.weight, v.weight, 20, 300);
    else if (key === 'spo2' || key === 'single_spo2') add(s.spo2, v.spo2, 50, 100);
    else if (key === 'stress' || key === 'single_stress') add(s.stress, v.stress, 1, 100);
    else if (key === 'steps' || key === 'calories') {
      // 端末（Sid）ごとに足し、いちばん多い端末の値を使う。スマホとバンドの二重計上を避けるため
      const k = key === 'steps' ? 'steps' : 'kcal', n = Number(v[key]);
      if (!ok(n, 0, 1e5)) continue;
      const id = `${L.ymd(new Date(ms))} ${col.sid < 0 ? '' : r[col.sid]}`;
      sums[k].set(id, (sums[k].get(id) || 0) + n); used++;
    } else if (/(^|_)sleep$/.test(key)) {
      const bed = Number(v.bedtime) * 1000, wake = Number(v.wake_up_time) * 1000, span = (wake - bed) / 60000;
      if (!(span >= 10 && span <= 1440)) continue;
      const st = { deep: Number(v.sleep_deep_duration), light: Number(v.sleep_light_duration), rem: Number(v.sleep_rem_duration), awake: Number(v.sleep_awake_duration) };
      const all = sumOf(Object.values(st).filter(x => x > 0)), unit = all > span * 2 ? 60 : 1; // 秒で入っている場合に備える
      const staged = st.deep > 0 || st.light > 0;
      if (staged) for (const k in st) st[k] = st[k] > 0 ? st[k] / unit : 0;
      s.sleep.push({ bed, wake, min: staged ? st.deep + st.light + st.rem : span - (st.awake > 0 ? st.awake / unit : 0), ...(staged ? st : {}) }); used++;
    }
  }
  const days = toDays(s);
  for (const [k, m] of Object.entries(sums)) for (const [id, n] of m) { const date = id.slice(0, 10), d = (days[date] ||= {}); d[k] = Math.max(d[k] || 0, Math.round(n)); }
  return { days, hr: s.hr, used };
}

/* ---------- ショートカットから届くヘルスケアの値 ---------- */

// 「歩数の日時=」の後ろに日時が、「歩数の値=」の後ろに値が、1行に1つずつ同じ順番で並ぶ
const MARK = /^[ \t]*(歩数|消費|心拍|睡眠|安静時心拍|血中酸素|体重)の(日時|開始|終了|値)[ \t]*[=＝]/m;
const cut = text => { const m = MARK.exec(text); return m ? m.index : text.length; };
export const beforeSamples = text => text.slice(0, cut(text));
const stage = s => (/deep|深/i.test(s) ? 'deep' : /rem|レム/i.test(s) ? 'rem' : /awake|覚醒|目覚/i.test(s) ? 'awake' : /bed|ベッド|就寝/i.test(s) ? 'bed' : /core|light|コア|浅/i.test(s) ? 'light' : 'asleep');
const union = list => { let n = 0, end = -Infinity; for (const [a, b] of [...list].sort((x, y) => x[0] - y[0])) { if (b > end) { n += b - Math.max(a, end); end = b; } } return n / 60000; };

export function parseSamples(text) {
  const parts = text.slice(cut(text)).split(new RegExp(MARK.source, 'm')), got = {}, bad = [];
  for (let i = 1; i < parts.length; i += 3) (got[parts[i]] ||= {})[parts[i + 1] === '開始' ? '日時' : parts[i + 1]] = parts[i + 2].split(/\r?\n/).map(s => s.trim()).filter(Boolean);
  const s = { hr: [], rest: [], spo2: [], steps: [], kcal: [], sleep: [], weight: [] };
  const num = v => Number(/-?\d[\d,]*(\.\d+)?/.exec(v.normalize('NFKC'))?.[0].replace(/,/g, ''));
  let used = 0;
  for (const [name, g] of Object.entries(got)) {
    const at = g.日時 || [], v = g.値 || [], end = g.終了 || [];
    if (!at.length && !v.length) continue;
    if (at.length !== v.length || (name === '睡眠' && end.length !== at.length)) { bad.push(name); continue; }
    const t = at.map(L.parseWhen);
    if (name !== '睡眠') {
      const list = s[{ 歩数: 'steps', 消費: 'kcal', 心拍: 'hr', 安静時心拍: 'rest', 血中酸素: 'spo2', 体重: 'weight' }[name]];
      t.forEach((ms, i) => {
        let n = num(v[i]); if (name === '血中酸素' && n <= 1) n *= 100; if (name === '消費' && /kj/i.test(v[i])) n /= 4.184; if (name === '体重' && /lb|ポンド/i.test(v[i])) n *= .45359237;
        if (ms > 1e12 && n > 0) { list.push([ms, n]); used++; }
      });
      if (!list.length) bad.push(name);
      continue;
    }
    const segs = t.map((a, i) => ({ a, b: L.parseWhen(end[i]), k: stage(v[i]) })).filter(x => x.a > 1e12 && x.b > x.a && x.b - x.a < 864e5).sort((x, y) => x.a - y.a);
    const nights = [];
    for (const x of segs) { const n = nights.at(-1); if (n && x.a - n.end < 2 * 36e5) { n.list.push(x); n.end = Math.max(n.end, x.b); } else nights.push({ list: [x], end: x.b }); }
    for (const n of nights) {
      const of = (...ks) => union(n.list.filter(x => ks.includes(x.k)).map(x => [x.a, x.b]));
      const min = of('deep', 'rem', 'light', 'asleep') || of('bed'), staged = of('deep') + of('rem') > 0;
      if (min >= 10) { s.sleep.push({ bed: n.list[0].a, wake: n.end, min, ...(staged ? { deep: of('deep'), light: of('light', 'asleep'), rem: of('rem'), awake: of('awake') } : {}) }); used++; }
    }
    if (!nights.length) bad.push(name);
  }
  return { days: toDays(s), hr: s.hr, used, bad };
}

/* ---------- GPS（GPX / TCX） ---------- */

const R = 6371000, rad = x => x * Math.PI / 180;
export const meters = (a, b) => {
  const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lon - a.lon) / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
};
const tag = (s, name) => new RegExp(`<(?:[\\w.-]+:)?${name}(?:\\s[^>]*)?>\\s*([^<]+?)\\s*<`, 'i').exec(s)?.[1];

export function parseTrack(src) {
  let pts;
  if (/<gpx[\s>]/i.test(src)) pts = [...src.matchAll(/<trkpt\b([^>]*?)(?:\/>|>([\s\S]*?)<\/trkpt>)/gi)].map(([, attr, inner = '']) => ({
    lat: Number(/lat=["']([^"']+)/.exec(attr)?.[1]), lon: Number(/lon=["']([^"']+)/.exec(attr)?.[1]), ele: Number(tag(inner, 'ele') ?? NaN), t: Date.parse(tag(inner, 'time')), hr: Number(tag(inner, 'hr')) || 0 }));
  else if (/<TrainingCenterDatabase/i.test(src)) pts = [...src.matchAll(/<Trackpoint\b[^>]*>([\s\S]*?)<\/Trackpoint>/gi)].map(([, s]) => ({
    lat: Number(tag(s, 'LatitudeDegrees')), lon: Number(tag(s, 'LongitudeDegrees')), ele: Number(tag(s, 'AltitudeMeters') ?? NaN), t: Date.parse(tag(s, 'Time')), hr: Number(/<HeartRateBpm[^>]*>\s*<Value>\s*(\d+)/i.exec(s)?.[1]) || 0 }));
  else return null;
  const clean = [];
  for (const p of pts) {
    if (!ok(p.lat, -85, 85) || !ok(p.lon, -180, 180) || (!p.lat && !p.lon) || !(p.t > 1e12)) continue;
    const q = clean.at(-1);
    if (q && (p.t <= q.t || meters(q, p) / ((p.t - q.t) / 1000) > 30)) continue; // 時刻の逆戻りと、ありえない瞬間移動を除く
    clean.push(p);
  }
  if (clean.length < 2) return { points: [] };
  const word = `${tag(src, 'type') || ''} ${/<Activity\s+Sport="([^"]+)/i.exec(src)?.[1] || ''} ${tag(src.slice(src.search(/<trk>/i)), 'name') || ''}`;
  return { points: clean, start: clean[0].t, end: clean.at(-1).t, word };
}

export function makeTrack(points, max = 300) {
  const ele = points.filter(p => Number.isFinite(p.ele)).length > points.length / 2;
  const cum = [0]; let mv = 0;
  for (let i = 1; i < points.length; i++) {
    const m = meters(points[i - 1], points[i]), s = (points[i].t - points[i - 1].t) / 1000;
    cum.push(cum[i - 1] + m); if (m / s >= .5 && s <= 120) mv += s;
  }
  const total = cum.at(-1), sp = [];
  // 1km ごとの [区間の長さ m, 秒]。境目の時刻は前後の点から割り出す
  let mark = 1000, from = points[0].t;
  for (let i = 1; i < points.length; i++) while (cum[i] >= mark) {
    const f = (mark - cum[i - 1]) / (cum[i] - cum[i - 1]), t = points[i - 1].t + f * (points[i].t - points[i - 1].t);
    sp.push([1000, Math.round((t - from) / 1000)]); from = t; mark += 1000;
  }
  const rest = total - (mark - 1000);
  if (rest >= 100) sp.push([Math.round(rest), Math.round((points.at(-1).t - from) / 1000)]);
  let up = 0;
  if (ele) { let low = null; for (const p of points) if (Number.isFinite(p.ele)) { if (low === null || p.ele < low) low = p.ele; else if (p.ele - low >= 3) { up += p.ele - low; low = p.ele; } } }
  // 保存用に間引く（距離で等間隔）。差分の整数にして小さくする
  const keep = [0], gap = total / (max - 1);
  for (let i = 1; i < points.length - 1; i++) if (cum[i] - cum[keep.at(-1)] >= gap) keep.push(i);
  keep.push(points.length - 1);
  const p = []; let a = [0, 0, 0, 0];
  for (const i of keep) { const x = points[i], b = [Math.round((x.t - points[0].t) / 1000), Math.round(x.lat * 1e5), Math.round(x.lon * 1e5), Number.isFinite(x.ele) ? Math.round(x.ele) : a[3]]; p.push(...b.map((v, k) => v - a[k]), x.hr || 0); a = b; }
  return { p, km: Math.round(total / 10) / 100, up: Math.round(up), mv: Math.round(mv), sp, ele };
}
export function trackPoints(t) {
  const out = []; let a = [0, 0, 0, 0], m = 0;
  for (let i = 0; i < t.p.length; i += 5) {
    a = a.map((v, k) => v + t.p[i + k]);
    const q = { s: a[0], lat: a[1] / 1e5, lon: a[2] / 1e5, ele: a[3], hr: t.p[i + 4] };
    if (out.length) m += meters(out.at(-1), q);
    out.push({ ...q, m });
  }
  return out;
}
// 前後をならした速さ（m/秒）
export function speeds(pts) {
  return pts.map((_, i) => { const a = pts[Math.max(0, i - 4)], b = pts[Math.min(pts.length - 1, i + 4)]; return b.s > a.s ? (b.m - a.m) / (b.s - a.s) : 0; });
}
export function guessType(word, kmh) {
  const t = L.healthType(word || '');
  if (t !== 'other') return t;
  return kmh < 7.2 ? 'walk' : kmh < 18 ? 'run' : 'bike';
}

// ルートを記録に結びつける。target があればその記録に、なければ時刻の合う記録に、それもなければ新しい記録を作る
export function attachTrack(state, body, src, target) {
  const g = parseTrack(src);
  if (!g) return null;
  if (g.points.length < 10) return { error: 'time' };
  const track = makeTrack(g.points), min = (g.end - g.start) / 60000, date = L.ymd(new Date(g.start));
  if (!(track.km >= .05) || !(min >= 1) || min > 1440) return { error: 'short' };
  const near = i => i.mi && Math.abs(L.startedAt(i) - g.start) <= 10 * 60000;
  const loose = i => !i.mi && i.date === date && L.typeOf(i.type).dist && Math.abs(i.min - min) <= Math.max(5, min * .25);
  const free = state.items.filter(i => L.typeOf(i.type).dist || i.type === 'other');
  const hit = (target && state.items.find(i => i.id === target)) || free.filter(near).sort((a, b) => Math.abs(L.startedAt(a) - g.start) - Math.abs(L.startedAt(b) - g.start))[0] || free.find(loose);
  const own = g.points.filter(p => p.hr >= 25 && p.hr <= 250).map(p => [p.t, p.hr]);
  const avg = own.length ? sumOf(own.map(x => x[1])) / own.length : undefined;
  const extra = { km: hit?.km || track.km, hr: hit?.hr || avg, at: g.start, mi: hit?.mi || `${Math.floor(g.start / 1000)}-gps` };
  if (hit?.mi) extra.at = hit.at;
  const item = L.cleanItem(hit ? { ...hit, ...extra } : { date, type: guessType(g.word, track.km / (min / 60)), min, ...extra });
  const items = hit ? state.items.map(i => (i.id === hit.id ? item : i)) : [...state.items, item];
  return { state: { ...state, items }, body: { ...body, tracks: { ...body.tracks, [item.id]: track }, hrs: addHrs(body.hrs, workoutHr([item], own)) }, item, added: !hit };
}

/* ---------- 見せるための計算 ---------- */

export const dayHr = d => { const v = Object.values(d?.hr || {}); return v.length ? { lo: Math.min(...v.map(x => x[0])), hi: Math.max(...v.map(x => x[1])), avg: Math.round(sumOf(v.map(x => x[2] * x[3])) / sumOf(v.map(x => x[3]))) } : null; };
// 安静時心拍が届いていない日は、30分平均がいちばん低い値で代用する（12枠＝6時間ぶん以上ある日だけ）
export const restOf = d => { if (d?.rest) return d.rest; const v = Object.values(d?.hr || {}).filter(x => x[3] >= 2); return v.length >= 12 ? Math.round(Math.min(...v.map(x => x[2]))) : null; };
export const valueOf = (d, k) => (!d ? null : k === 'hr' ? dayHr(d)?.avg ?? null : k === 'rest' ? restOf(d) : k === 'sleep' ? d.sleep?.min ?? null : k === 'spo2' || k === 'stress' ? (d[k] ? Math.round(d[k][2]) : null) : k === 'weight' ? d.weight?.[0] ?? null : d[k] ?? null);

// いつもの範囲：その日より前の28日のうち、真ん中の8割。7日ぶん揃うまでは出さない
export function usual(days, k, date) {
  const v = [];
  for (let i = 1; i <= 28; i++) { const x = valueOf(days[L.addDays(date, -i)], k); if (x !== null) v.push(x); }
  if (v.length < 7) return null;
  v.sort((a, b) => a - b);
  const q = f => { const p = f * (v.length - 1), i = Math.floor(p); return v[i] + (v[Math.min(i + 1, v.length - 1)] - v[i]) * (p - i); };
  return { lo: Math.round(q(.1)), hi: Math.round(q(.9)), mid: Math.round(q(.5)) };
}
export const latest = (days, k, today, back = 7) => { for (let i = 0; i <= back; i++) { const date = L.addDays(today, -i), v = valueOf(days[date], k); if (v !== null) return { date, v, ago: i }; } return null; };

// 心拍ゾーン：最大心拍（220−年齢）の割合で5つに分け、それぞれの秒数を数える
export const ZONES = [['軽い', .5], ['脂肪燃焼', .6], ['有酸素', .7], ['きつい', .8], ['限界', .9]];
export function zones(flat, max, seconds) {
  const out = [0, 0, 0, 0, 0];
  for (let i = 0; i < flat.length; i += 2) {
    const end = i + 2 < flat.length ? flat[i + 2] : Math.max(flat[i], seconds);
    let z = 0; ZONES.forEach(([, f], k) => { if (flat[i + 1] >= max * f) z = k; });
    out[z] += Math.min(300, end - flat[i]);
  }
  return out;
}
