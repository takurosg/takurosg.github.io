// 「からだ」と、運動の詳細（ルート・心拍・ラップ）の見た目。HTML の文字列を返すだけで、保存や操作は app.js が持つ。
import * as L from './logic.js';
import * as B from './body.js';

const DOW = '日月火水木金土';
const md = s => { const d = L.toDate(s); return `${d.getMonth() + 1}/${d.getDate()}`; };
const mdw = s => `${md(s)}（${DOW[L.toDate(s).getDay()]}）`;
const hm = ms => { const d = new Date(ms); return `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`; };
const two = n => String(n).padStart(2, '0');
export const clock = s => (s >= 3600 ? `${Math.floor(s / 3600)}:${two(Math.floor(s % 3600 / 60))}:${two(Math.floor(s % 60))}` : `${Math.floor(s / 60)}:${two(Math.floor(s % 60))}`);
const f1 = n => Math.round(n * 10) / 10;

/* ---------- 印 ---------- */

const PATHS = {
  hr: 'M12 20S3.5 15 3.5 9A4.5 4.5 0 0 1 12 7a4.5 4.5 0 0 1 8.5 2c0 6-8.5 11-8.5 11Z',
  rest: 'M3 12h4l2.5-6 4 12 2.5-6h5',
  sleep: 'M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5Z',
  steps: 'M8 3.5c2 0 3 2 3 4.5S10 12 10 13.5H6C6 12 5 10 5 8s1-4.5 3-4.5ZM6 16h4v1a2 2 0 0 1-4 0ZM16 7c2 0 3 2 3 4.5S18 15 18 16.5h-4c0-1.5-1-3-1-5S14 7 16 7Z',
  kcal: 'M12 21a6.5 6.5 0 0 0 6.5-6.5C18.5 10 14 8 13 3c-3 2-4 5-3.5 7.5C8 10 7.5 9 7.5 8 6 10 5.5 12 5.5 14.5A6.5 6.5 0 0 0 12 21Z',
  spo2: 'M12 3.5s6.5 7 6.5 11a6.5 6.5 0 0 1-13 0c0-4 6.5-11 6.5-11Z',
  stress: 'M3 9c3-4 6 4 9 0s6 4 9 0M3 15c3-4 6 4 9 0s6 4 9 0',
  home: 'M4 11 12 4l8 7v9h-5.5v-5.5h-5V20H4Z',
  log: 'M4 6h16v14H4ZM4 10.5h16M8 3.5V7M16 3.5V7',
  grow: 'M4 20h16M7 20v-6M12 20V9M17 20V4',
  set: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 4.5a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5ZM9 14.5a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5Z',
  weight: 'M5 5h14a1.5 1.5 0 0 1 1.5 1.5v12A1.5 1.5 0 0 1 19 20H5a1.5 1.5 0 0 1-1.5-1.5v-12A1.5 1.5 0 0 1 5 5ZM8 9.5a6 6 0 0 1 8 0l-2.5 3h-3Z',
  back: 'M15 5l-7 7 7 7',
};
export const icon = k => `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="${PATHS[k]}"/></svg>`;

/* ---------- 指標 ---------- */

const hours = m => `${Math.floor(m / 60)}<small>時間</small>${two(Math.round(m % 60))}<small>分</small>`;
const hoursText = m => `${Math.floor(m / 60)}時間${Math.round(m % 60)}分`;
export const METRICS = {
  hr: { name: '心拍数', unit: 'bpm', tone: 'hr', kind: 'range' },
  sleep: { name: '睡眠', unit: '', tone: 'sleep', kind: 'stack' },
  steps: { name: '歩数', unit: '歩', tone: 'steps', kind: 'bar' },
  kcal: { name: 'カロリー', unit: 'kcal', tone: 'kcal', kind: 'bar' },
  rest: { name: '安静時心拍', unit: 'bpm', tone: 'hr', kind: 'dot' },
  spo2: { name: '血中酸素', unit: '%', tone: 'spo2', kind: 'range' },
  stress: { name: 'ストレス', unit: '', tone: 'stress', kind: 'range' },
  weight: { name: '体重', unit: 'kg', tone: 'weight', kind: 'dot' },
};
const dig = k => (k === 'weight' ? 1 : 0);
const show = (k, v) => (k === 'sleep' ? hours(v) : `${L.fmt(v, dig(k))}${METRICS[k].unit ? `<small>${METRICS[k].unit}</small>` : ''}`);
const say = (k, v) => (k === 'sleep' ? hoursText(v) : `${L.fmt(v, dig(k))}${METRICS[k].unit === '歩' ? '歩' : METRICS[k].unit && ` ${METRICS[k].unit}`}`);
const rangeText = (k, u) => (k === 'sleep' ? `${f1(u.lo / 60)}〜${f1(u.hi / 60)}時間` : `${L.fmt(u.lo, 0)}〜${L.fmt(u.hi, 0)}`);
const when = l => (l.ago === 0 ? '今日' : l.ago === 1 ? '昨日' : md(l.date));
// 歩数と消費は1日の途中だと必ず少ないので、今日の分は比べない
// 体重は「いつもより多い」と評価せず、数字だけを見せる
const comparable = (k, l) => k !== 'weight' && !(['steps', 'kcal'].includes(k) && l.ago === 0);
const against = (v, u) => (v < u.lo ? 'いつもより少なめ' : v > u.hi ? 'いつもより多め' : 'いつもどおり');
const wordFor = (k, v, u) => ({ hr: 1, rest: 1, stress: 1, spo2: 1 }[k] ? against(v, u).replace('少なめ', '低め').replace('多め', '高め') : k === 'sleep' ? against(v, u).replace('少なめ', '短め').replace('多め', '長め') : against(v, u));

/* ---------- グラフ ---------- */

const W = 340;
const niceStep = span => { const p = 10 ** Math.floor(Math.log10(span / 3)); return [1, 2, 2.5, 5, 10].map(x => x * p).find(s => span / s <= 5); };
const STAGES = [['deep', '深い'], ['light', '浅い'], ['rem', 'レム'], ['awake', '目覚め']];

// cols: [{ label, lo, hi, mid, parts }] 値のない列は null
function plot(cols, { kind, tone, pick, band, ticks, zero, unitOf = x => x, h = 190 }) {
  const have = cols.filter(c => c && c.hi !== undefined);
  let lo = zero ? 0 : Math.min(...have.map(c => c.lo), band ? band.lo : Infinity), hi = Math.max(...have.map(c => c.hi), band ? band.hi : -Infinity);
  if (!zero) { const pad = Math.max(2, (hi - lo) * .12); lo -= pad; hi += pad; }
  const step = unitOf === hoursAxis ? Math.max(60, Math.ceil((hi - lo) / 240) * 60) : niceStep(hi - lo || 1);
  if (zero) hi = Math.max(step, Math.ceil(hi / step) * step);
  if (tone === 'spo2') hi = Math.min(hi, 100);
  const right = 34, w = W - right, top = 8, bottom = 22, ph = h - top - bottom;
  const y = v => f1(top + ph * (1 - (v - lo) / (hi - lo))), cw = w / cols.length, x = i => f1(cw * (i + .5)), bw = Math.max(2, Math.min(22, cw * .62));
  let s = '';
  for (let v = Math.ceil(lo / step) * step; v <= hi + 1e-6; v += step) s += `<line class="grid" x1="0" x2="${w}" y1="${y(v)}" y2="${y(v)}"/><text class="tick" x="${W}" y="${y(v) + 4}" text-anchor="end">${L.fmt(unitOf(v), 1)}</text>`;
  if (band) s += `<rect class="usual" x="0" y="${y(band.hi)}" width="${w}" height="${Math.max(3, y(band.lo) - y(band.hi))}" rx="4"/>`;
  if (cols[pick]) s += `<line class="cursor" x1="${x(pick)}" x2="${x(pick)}" y1="${top}" y2="${top + ph}"/>`;
  if (kind === 'dot') { const pts = cols.map((c, i) => c && c.hi !== undefined && [x(i), y(c.mid)]).filter(Boolean); s += `<polyline class="line" points="${pts.map(p => p.join()).join(' ')}"/>`; }
  cols.forEach((c, i) => {
    if (!c || c.hi === undefined) return;
    const cls = pick === undefined || pick === i ? 'on' : 'off';
    if (kind === 'dot') s += `<circle class="${cls}" cx="${x(i)}" cy="${y(c.mid)}" r="${cols.length > 31 ? 2.5 : 4}"/>`;
    else if (kind === 'range') { const t = y(c.hi), b = Math.max(y(c.lo), t + Math.min(bw, 5)); s += `<rect class="${cls}" x="${f1(x(i) - bw / 2)}" y="${t}" width="${f1(bw)}" height="${f1(b - t)}" rx="${f1(Math.min(bw / 2, 6))}"/>`; }
    else if (kind === 'stack' && c.parts) {
      let v = 0; for (const [k] of STAGES) { const n = c.parts[k] || 0; if (n) { s += `<rect class="${cls} st-${k}" x="${f1(x(i) - bw / 2)}" y="${y(v + n)}" width="${f1(bw)}" height="${f1(Math.max(1, y(v) - y(v + n) - 1))}" rx="1.5"/>`; v += n; } }
    } else { const t = y(c.hi), r = Math.min(4, bw / 2), l = x(i) - bw / 2, b = y(lo); if (b - t > .5) s += `<path class="${cls}" d="M${f1(l)} ${b}V${f1(Math.min(b, t + r))}Q${f1(l)} ${t} ${f1(l + r)} ${t}H${f1(l + bw - r)}Q${f1(l + bw)} ${t} ${f1(l + bw)} ${f1(Math.min(b, t + r))}V${b}Z"/>`; }
  });
  for (const [i, t] of ticks) s += `<text class="tick" x="${Math.max(15, Math.min(w - 12, x(i)))}" y="${h - 4}" text-anchor="middle">${t}</text>`;
  return `<svg class="plot t-${tone}" viewBox="0 0 ${W} ${h}" aria-hidden="true" data-w="${w / W}">${s}</svg>`;
}
const hoursAxis = v => v / 60;

// カードの中の小さな7日グラフ
function spark(days, k, end) {
  const v = Array.from({ length: 7 }, (_, i) => B.valueOf(days[L.addDays(end, i - 6)], k)), have = v.filter(x => x !== null);
  const zero = ['steps', 'kcal', 'sleep'].includes(k), hi = Math.max(...have), lo = zero ? 0 : Math.min(...have) - Math.max(2, (hi - Math.min(...have)) * .3);
  const y = x => f1(34 - 30 * (x - lo) / (hi - lo || 1));
  const body = zero ? v.map((x, i) => (x === null ? `<rect class="none" x="${i * 14}" y="32" width="8" height="2" rx="1"/>` : `<rect class="${i === 6 ? 'on' : 'off'}" x="${i * 14}" y="${y(x)}" width="8" height="${f1(Math.max(2, 34 - y(x)))}" rx="2.5"/>`)).join('')
    : `<polyline class="line" points="${v.map((x, i) => x !== null && `${i * 14 + 4},${y(x)}`).filter(Boolean).join(' ')}"/>${v.map((x, i) => (x === null ? '' : `<circle class="${i === 6 ? 'on' : 'off'}" cx="${i * 14 + 4}" cy="${y(x)}" r="${i === 6 ? 4 : 2.5}"/>`)).join('')}`;
  return `<svg class="spark t-${METRICS[k].tone}" viewBox="-2 0 96 38" aria-hidden="true">${body}</svg>`;
}

const stageBar = s => {
  const parts = STAGES.map(([k, n]) => [k, n, s[k] || 0]).filter(p => p[2]);
  return `<div class="stages" aria-hidden="true">${parts.map(([k, , v]) => `<i class="st-${k}" style="flex:${v}"></i>`).join('')}</div><ul class="stagekeys">${parts.map(([k, n, v]) => `<li><i class="st-${k}"></i>${n}<b>${v >= 60 ? `${Math.floor(v / 60)}時間${v % 60 ? `${v % 60}分` : ''}` : `${v}分`}</b></li>`).join('')}</ul>`;
};

/* ---------- からだ（一覧） ---------- */

const dayCols = d => Array.from({ length: 48 }, (_, i) => { const v = d?.hr?.[i]; return v ? { lo: v[0], hi: v[1], mid: v[2], label: `${Math.floor(i / 2)}:${i % 2 ? '30' : '00'}` } : { label: `${Math.floor(i / 2)}:${i % 2 ? '30' : '00'}` }; });
const DAYTICKS = [[0, '0時'], [12, '6時'], [24, '12時'], [36, '18時']];

// 今日いちばん伝えたいこと1つ。いつもの範囲から外れたものを優先する
export function focus(days, today) {
  const seen = ['sleep', 'rest', 'steps', 'spo2'].map(k => { const l = B.latest(days, k, today, 1); return l && { k, l, u: B.usual(days, k, l.date) }; }).filter(x => x && comparable(x.k, x.l));
  const night = l => (l.ago ? '昨日の' : '昨夜の'), lead = ({ k, l }) => (k === 'sleep' ? `${night(l)}睡眠は${hoursText(l.v)}。` : `${when(l)}の${METRICS[k].name}は${say(k, l.v)}。`);
  const off = seen.filter(x => x.u && (x.l.v < x.u.lo || x.l.v > x.u.hi));
  if (off.length) { const x = off[0]; return [`${lead(x)}`, `${wordFor(x.k, x.l.v, x.u)}です（いつもは${rangeText(x.k, x.u)}${x.k === 'sleep' ? '' : METRICS[x.k].unit}）。`]; }
  if (seen.some(x => x.u)) return [lead(seen.find(x => x.u)), 'どの数字も、いつもの範囲に収まっています。'];
  if (seen.length) return [lead(seen[0]), '7日分たまると、「いつもの範囲」と比べられます。'];
  return null;
}

export function vitals(body, today, guide) {
  const days = body.days, has = Object.keys(METRICS).map(k => [k, B.latest(days, k, today, 60)]).filter(([, l]) => l);
  if (!has.length) return `<section><h2>心拍や睡眠を、ここで見られます</h2>
    <ul class="can">${['hr', 'sleep', 'steps', 'kcal', 'spo2', 'stress'].map(k => `<li class="t-${METRICS[k].tone}">${icon(k)}${METRICS[k].name}</li>`).join('')}</ul>${guide}</section>`;
  const f = focus(days, today), map = Object.fromEntries(has);
  const wide = [];
  if (map.hr) {
    const l = map.hr, h = B.dayHr(days[l.date]);
    wide.push(`<button class="card wide t-hr" data-vital="hr"><span class="cap">${icon('hr')}心拍数<em>${when(l)}</em></span><span class="big">${h.lo}–${h.hi}<small>bpm</small></span>${plot(dayCols(days[l.date]), { kind: 'range', tone: 'hr', ticks: DAYTICKS, h: 120 })}</button>`);
  }
  if (map.sleep) {
    const l = map.sleep, s = days[l.date].sleep, u = B.usual(days, 'sleep', l.date);
    wide.push(`<button class="card wide t-sleep" data-vital="sleep"><span class="cap">${icon('sleep')}睡眠<em>${l.ago ? when(l) : '昨夜'}</em></span><span class="split"><span class="big">${hours(s.min)}</span>${s.bed && s.wake ? `<span class="aside">${hm(s.bed)} – ${hm(s.wake)}</span>` : ''}</span>${s.deep !== undefined ? stageBar(s) : spark(days, 'sleep', l.date)}${u ? `<span class="cmp">${wordFor('sleep', s.min, u)}</span>` : ''}</button>`);
  }
  const small = ['steps', 'kcal', 'rest', 'weight', 'spo2', 'stress'].filter(k => map[k]).map(k => {
    const l = map[k], u = comparable(k, l) && B.usual(days, k, l.date);
    return `<button class="card t-${METRICS[k].tone}" data-vital="${k}"><span class="cap">${icon(k)}${METRICS[k].name}</span><span class="big">${show(k, l.v)}</span>${spark(days, k, l.date)}<span class="cmp">${u ? wordFor(k, l.v, u) : when(l)}${u && l.ago ? `<em>${when(l)}</em>` : ''}</span></button>`;
  });
  return `${f ? `<section class="focus"><p><strong>${f[0]}</strong>${f[1]}</p></section>` : ''}<section class="cards">${wide.join('')}${small.join('')}</section>
    <section><details><summary>データの入れ方</summary>${guide}</details><p class="note">バンドの数値は目安です。気になる症状があるときは、数字にかかわらず医療機関に相談してください。</p></section>`;
}

/* ---------- 指標の詳細 ---------- */

export const SPANS = { day: '日', week: '週', month: '月', quarter: '3か月' };
export function series(body, k, span, today) {
  const days = body.days;
  if (span === 'day') { const l = B.latest(days, 'hr', today, 60); return { date: l?.date, cols: dayCols(days[l?.date]), ticks: DAYTICKS }; }
  const col = (label, list) => {
    const v = list.map(d => B.valueOf(days[d], k)).filter(x => x !== null);
    if (!v.length) return { label };
    const avg = v.reduce((a, b) => a + b, 0) / v.length, kind = METRICS[k].kind;
    if (kind === 'range') { const r = list.map(d => (k === 'hr' ? B.dayHr(days[d]) : days[d]?.[k] && { lo: days[d][k][0], hi: days[d][k][1] })).filter(Boolean); return { label, lo: Math.min(...r.map(x => x.lo)), hi: Math.max(...r.map(x => x.hi)), mid: avg }; }
    const c = { label, lo: avg, hi: avg, mid: avg };
    if (k === 'sleep') { const s = list.map(d => days[d]?.sleep).filter(x => x?.deep !== undefined); if (s.length === v.length) { c.parts = Object.fromEntries(STAGES.map(([p]) => [p, Math.round(s.reduce((a, x) => a + (x[p] || 0), 0) / s.length)])); c.hi = Object.values(c.parts).reduce((a, b) => a + b, 0); } }
    return c;
  };
  if (span === 'quarter') {
    const cur = L.weekStart(today), cols = Array.from({ length: 13 }, (_, i) => { const w = L.addDays(cur, (i - 12) * 7); return { ...col(`${md(w)}からの週の平均`, Array.from({ length: 7 }, (_, j) => L.addDays(w, j))), w }; });
    return { cols, ticks: [0, 4, 8, 12].map(i => [i, md(cols[i].w)]) };
  }
  const n = span === 'week' ? 7 : 30, cols = Array.from({ length: n }, (_, i) => { const d = L.addDays(today, i - n + 1); return { ...col(mdw(d), [d]), d }; });
  return { cols, ticks: n === 7 ? cols.map((c, i) => [i, i === 6 ? '今日' : DOW[L.toDate(c.d).getDay()]]) : [0, 7, 14, 21, 29].map(i => [i, md(cols[i].d)]) };
}
export const lastWith = cols => { for (let i = cols.length - 1; i >= 0; i--) if (cols[i].hi !== undefined) return i; return cols.length - 1; };

export function reading(k, c, span) {
  if (!c || c.hi === undefined) return `<span class="big">–</span><span class="sub2">${c?.label || ''}　記録なし</span>`;
  const main = METRICS[k].kind === 'range' ? `${L.fmt(c.lo, 0)}–${L.fmt(c.hi, 0)}${METRICS[k].unit ? `<small>${METRICS[k].unit}</small>` : ''}` : show(k, c.mid);
  return `<span class="big">${main}</span><span class="sub2">${span === 'day' ? `${c.label} からの30分` : c.label}${METRICS[k].kind === 'range' ? `・平均 ${L.fmt(c.mid, 0)}` : ''}</span>`;
}
export function vitalPlot(body, k, span, pick, today) {
  const { cols, ticks } = series(body, k, span, today), m = METRICS[k], u = span === 'day' || k === 'weight' ? null : B.usual(body.days, k, today);
  return plot(cols, { kind: k === 'sleep' && !cols.some(c => c.parts) ? 'bar' : m.kind, tone: m.tone, pick, ticks, zero: ['bar', 'stack'].includes(m.kind), band: k === 'hr' ? null : u, unitOf: k === 'sleep' ? hoursAxis : undefined, h: 230 });
}
const ABOUT = {
  hr: '棒の上下が、その時間帯の最高と最低です。',
  rest: '落ち着いているときの心拍です。値が届いていない日は、30分平均がいちばん低かった値を使っています。',
  sleep: '起きた日の記録として数えます。',
  steps: '', weight: '測っていない日は点がありません。朝など、同じ時間に測ると比べやすくなります。', kcal: '運動や動作で使ったエネルギーです。何もしなくても使う分は含まないことがあります。',
  spo2: '手首での測定は、着け方や動きで低く出ることがあります。', stress: '心拍のゆらぎからバンドが推定した、1〜100の値です。',
};
export function vital(body, k, span, pick, today) {
  const m = METRICS[k], { cols, date } = series(body, k, span, today), u = k === 'weight' ? null : B.usual(body.days, k, today);
  const vals = cols.filter(c => c.hi !== undefined), spans = Object.keys(SPANS).filter(s => s !== 'day' || k === 'hr');
  const avg = vals.length && vals.reduce((a, c) => a + c.mid, 0) / vals.length;
  const facts = [vals.length && [span === 'day' ? 'この日の平均' : '期間の平均', say(k, avg)], m.kind === 'range' ? vals.length && ['最高', say(k, Math.max(...vals.map(c => c.hi)))] : vals.length && ['最高', say(k, Math.max(...vals.map(c => c.mid)))], vals.length && ['最低', say(k, Math.min(...vals.map(c => (m.kind === 'range' ? c.lo : c.mid))))], u && [`いつもの範囲${k === 'hr' ? '（平均）' : ''}`, rangeText(k, u) + (k === 'sleep' ? '' : ` ${m.unit}`)]].filter(Boolean);
  return `<section class="t-${m.tone}"><div class="seg fill" role="group" aria-label="期間">${spans.map(s => `<button data-span="${s}" aria-pressed="${s === span}">${SPANS[s]}</button>`).join('')}</div>
    <div id="reading" aria-live="polite">${reading(k, cols[pick], span)}</div>
    <div id="scrub" role="slider" tabindex="0" aria-label="${m.name}のグラフ" aria-valuemin="0" aria-valuemax="${cols.length - 1}" aria-valuenow="${pick}" aria-valuetext="${cols[pick]?.label || ''}">${vitalPlot(body, k, span, pick, today)}</div>
    ${date && date !== today ? `<p class="note">${mdw(date)}の記録です。</p>` : ''}
    ${u && span !== 'day' && k !== 'hr' ? `<ul class="keys"><li><i class="usualkey"></i>いつもの範囲（直近28日の真ん中8割）</li></ul>` : ''}
    ${k === 'sleep' && cols[pick]?.parts ? stageBar(cols[pick].parts) : ''}${k === 'weight' ? '<div class="row"><button class="main" data-act="weigh">体重を記録</button></div>' : ''}</section>
  <section><dl class="facts">${facts.map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join('')}</dl>${ABOUT[k] ? `<p class="note">${ABOUT[k]}</p>` : ''}
    <details><summary>表で見る</summary><table><tbody>${[...vals].reverse().map(c => `<tr><th>${c.label}</th><td>${m.kind === 'range' ? `${L.fmt(c.lo, 0)}–${L.fmt(c.hi, 0)}` : say(k, c.mid)}</td></tr>`).join('')}</tbody></table></details></section>`;
}

/* ---------- 今日の画面に出す小さな並び ---------- */

export function strip(body, today, skip = []) {
  const got = ['steps', 'sleep', 'rest', 'hr', 'kcal'].filter(k => !skip.includes(k)).map(k => [k, B.latest(body.days, k, today, 1)]).filter(([k, l]) => l && (l.ago === 0 || k === 'sleep')).slice(0, 3);
  if (!got.length) return '';
  return `<section><h2>今日のからだ</h2><div class="strip">${got.map(([k, l]) => `<button class="t-${METRICS[k].tone}" data-vital="${k}"><span class="cap">${icon(k)}${k === 'rest' ? '安静時' : METRICS[k].name}</span><span class="big">${k === 'sleep' ? `${Math.floor(l.v / 60)}:${two(Math.round(l.v % 60))}` : L.fmt(l.v, 0)}</span></button>`).join('')}</div></section>`;
}

/* ---------- ルート ---------- */

const merc = (lat, z) => { const s = Math.sin(lat * Math.PI / 180); return (.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * 256 * 2 ** z; };
export function route(track, { w = 340, h = 280, map = false, mini = false } = {}) {
  const pts = B.trackPoints(track), pad = mini ? 5 : 30;
  const X = z => pts.map(p => (p.lon + 180) / 360 * 256 * 2 ** z), Y = z => pts.map(p => merc(p.lat, z));
  const x0 = X(0), y0 = Y(0), bw = Math.max(...x0) - Math.min(...x0), bh = Math.max(...y0) - Math.min(...y0);
  const z = Math.min(18, Math.log2(Math.min((w - pad * 2) / (bw || 1e-9), (h - pad * 2) / (bh || 1e-9))));
  const xs = X(z), ys = Y(z), ox = (Math.max(...xs) + Math.min(...xs) - w) / 2, oy = (Math.max(...ys) + Math.min(...ys) - h) / 2;
  const q = pts.map((_, i) => [f1(xs[i] - ox), f1(ys[i] - oy)]), all = q.map(p => p.join()).join(' ');
  if (mini) return `<svg class="mini" viewBox="0 0 ${w} ${h}" aria-hidden="true"><polyline points="${all}"/></svg>`;
  let tiles = '';
  if (map) {
    const tz = Math.min(18, Math.max(5, Math.round(z + .4))), k = 2 ** (z - tz), n = 256 * k;
    for (let tx = Math.floor(ox / n); tx * n < ox + w; tx++) for (let ty = Math.floor(oy / n); ty * n < oy + h; ty++) tiles += `<image href="https://cyberjapandata.gsi.go.jp/xyz/pale/${tz}/${tx}/${ty}.png" x="${f1(tx * n - ox)}" y="${f1(ty * n - oy)}" width="${f1(n + .5)}" height="${f1(n + .5)}"/>`;
  }
  // 速さを5段階に分けて塗る。上下1割は外れ値として端の色に寄せる
  const v = B.speeds(pts), sorted = [...v].sort((a, b) => a - b), a = sorted[Math.floor(v.length * .1)], b = sorted[Math.floor(v.length * .9)];
  const cls = v.map(s => (b - a < .15 ? 2 : Math.max(0, Math.min(4, Math.floor((s - a) / (b - a) * 5)))));
  let lines = '', from = 0;
  for (let i = 1; i < q.length; i++) if (i === q.length - 1 || cls[i] !== cls[from]) { lines += `<polyline class="v${cls[from]}" points="${q.slice(from, i + 1).map(p => p.join()).join(' ')}"/>`; from = i; }
  const every = Math.max(1, Math.ceil(track.km / 10)); let marks = '';
  for (let k = every; k < track.km; k += every) { const i = pts.findIndex(p => p.m >= k * 1000); const far = o => Math.hypot(o[0] - q[i][0], o[1] - q[i][1]) > 17; if (i > 0 && far(q[0]) && far(q.at(-1))) marks += `<g class="km"><circle cx="${q[i][0]}" cy="${q[i][1]}" r="8.5"/><text x="${q[i][0]}" y="${q[i][1] + 3.5}" text-anchor="middle">${k}</text></g>`; }
  const mpp = 40075016.686 * Math.cos(pts[0].lat * Math.PI / 180) / (256 * 2 ** z), len = [50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000].filter(m => m / mpp <= 90).at(-1) || 20;
  const [s, e] = [q[0], q.at(-1)];
  return `<svg class="route ${map ? 'withmap' : ''}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${track.km}kmのルート"><g class="tiles">${tiles}</g><polyline class="under" points="${all}"/>${lines}${marks}<circle class="start" cx="${s[0]}" cy="${s[1]}" r="6"/><rect class="goal" x="${e[0] - 5.5}" y="${e[1] - 5.5}" width="11" height="11" rx="2"/><g class="scale"><path d="M14 ${h - 18}v5H${f1(14 + len / mpp)}v-5"/><text x="${f1(20 + len / mpp)}" y="${h - 11}">${len >= 1000 ? `${len / 1000}km` : `${len}m`}</text></g></svg>`;
}

/* ---------- 運動の詳細 ---------- */

function area(pts, { tone, h = 120, lo, hi, end, fmtY, lines = [] }) {
  const right = 34, w = W - right, top = 8, ph = h - top - 20, x = v => f1(v / end * w), y = v => f1(top + ph * (1 - (v - lo) / (hi - lo)));
  const step = niceStep(hi - lo); let s = '';
  for (let v = Math.ceil(lo / step) * step; v <= hi; v += step) s += `<line class="grid" x1="0" x2="${w}" y1="${y(v)}" y2="${y(v)}"/><text class="tick" x="${W}" y="${y(v) + 4}" text-anchor="end">${fmtY(v)}</text>`;
  const d = pts.map(p => `${x(p[0])},${y(p[1])}`).join(' ');
  return `<svg class="plot t-${tone}" viewBox="0 0 ${W} ${h}" aria-hidden="true">${s}<polygon class="fillarea" points="${x(pts[0][0])},${top + ph} ${d} ${x(pts.at(-1)[0])},${top + ph}"/><polyline class="line" points="${d}"/>${lines.map(([v, t]) => `<text class="tick" x="${Math.max(12, Math.min(w - 14, x(v)))}" y="${h - 3}" text-anchor="middle">${t}</text>`).join('')}</svg>`;
}
const PACE = new Set(['run', 'walk']);
export const paceText = (sec, km) => { const s = Math.round(sec / km); return `${Math.floor(s / 60)}'${two(s % 60)}"`; };

export function activity(item, body, { year, born, map }) {
  const t = body.tracks[item.id], hr = body.hrs[item.id], dist = L.typeOf(item.type).dist, secs = item.min * 60;
  const stats = [
    item.km && ['距離', L.fmt(item.km, 2), 'km'], ['時間', item.min >= 60 ? `${Math.floor(item.min / 60)}:${two(item.min % 60)}` : item.min, item.min >= 60 ? '' : '分'],
    item.km && PACE.has(item.type) && secs / item.km < 1800 && ['平均ペース', paceText(secs, item.km), '/km'],
    item.km && item.type === 'bike' && ['平均速度', L.fmt(item.km / (item.min / 60)), 'km/h'],
    item.hr && ['平均心拍', item.hr, 'bpm'], hr && ['最高心拍', Math.max(...hr.filter((_, i) => i % 2)), 'bpm'],
    item.kcal && ['消費カロリー', L.fmt(item.kcal), 'kcal'], item.steps && ['歩数', L.fmt(item.steps), '歩'], t?.ele && t.up > 0 && ['のぼり', t.up, 'm'],
  ].filter(Boolean);
  let out = t ? `<div class="routebox">${route(t, { map })}</div><div class="routefoot"><span class="speedkey">ゆっくり<i></i>速い</span><button class="plain" data-act="map" aria-pressed="${map}">${map ? '地図を消す' : '地図を重ねる'}</button></div>${map ? '<p class="credit">地図：地理院タイル（国土地理院）</p>' : ''}` : '';
  out += `<section><dl class="stats">${stats.map(([a, b, c]) => `<div><dt>${a}</dt><dd><b>${b}</b>${c ? `<small>${c}</small>` : ''}</dd></div>`).join('')}</dl></section>`;
  if (hr) {
    const pts = []; for (let i = 0; i < hr.length; i += 2) pts.push([hr[i], hr[i + 1]]);
    const v = pts.map(p => p[1]), end = Math.max(secs, pts.at(-1)[0]), every = [5, 10, 15, 30, 60, 120].find(m => end / 60 / m <= 5) || 240;
    out += `<section class="t-hr"><h2>心拍数</h2>${area(pts, { tone: 'hr', h: 150, lo: Math.min(...v) - 8, hi: Math.max(...v) + 8, end, fmtY: x => x, lines: Array.from({ length: Math.floor(end / 60 / every) + 1 }, (_, i) => [i * every * 60, i ? `${i * every}分` : '0']) })}`;
    if (born) {
      const max = 220 - (year - born), z = B.zones(hr, max, secs), sum = z.reduce((a, b) => a + b, 0) || 1;
      out += `<h3>心拍ゾーン</h3><ul class="zones">${B.ZONES.map(([n, f], i) => `<li><span>${n}<small>${i === 0 ? `〜${Math.round(max * .6) - 1}` : i === 4 ? `${Math.round(max * f)}〜` : `${Math.round(max * f)}〜${Math.round(max * (f + .1)) - 1}`}</small></span><span class="zbar"><i class="z${i}" style="--w:${z[i] / sum * 100}%" ${z[i] ? '' : 'hidden'}></i></span><b>${clock(z[i])}</b></li>`).reverse().join('')}</ul><p class="note">最大心拍を ${max}（220−年齢）として分けています。</p>`;
    } else out += '<div class="row"><button class="sub" data-act="born">生まれ年を入れて心拍ゾーンを見る</button></div>';
    out += '</section>';
  }
  if (t?.sp.length > 1 || (t && t.sp[0]?.[0] === 1000)) {
    const v = t.sp.map(([m, s]) => m / s), top = Math.max(...v), full = t.sp.filter(s => s[0] === 1000), best = full.length > 1 ? Math.min(...full.map(s => s[1])) : 0;
    out += `<section><h2>1kmごと</h2><ol class="splits">${t.sp.map(([m, s], i) => `<li><span>${m === 1000 ? i + 1 : L.fmt(m / 1000, 2)}</span><span class="zbar"><i class="${m === 1000 && s === best ? 'best' : ''}" style="--w:${v[i] / top * 100}%"></i></span><b>${item.type === 'bike' ? `${L.fmt(v[i] * 3.6)}<small>km/h</small>` : paceText(s, m / 1000)}</b></li>`).join('')}</ol>${best ? '<p class="note">色の強い棒が、いちばん速かった1kmです。</p>' : ''}</section>`;
  }
  if (t?.ele) {
    const p = B.trackPoints(t), e = p.map(x => x.ele), lo = Math.min(...e), hi = Math.max(...e);
    if (hi - lo >= 5) out += `<section><h2>標高</h2>${area(p.map(x => [x.m, x.ele]), { tone: 'steps', lo: lo - (hi - lo) * .15, hi: hi + (hi - lo) * .1, end: p.at(-1).m, fmtY: x => `${L.fmt(x)}m`, lines: [0, .5, 1].map(f => [f * p.at(-1).m, f ? `${L.fmt(f * p.at(-1).m / 1000)}km` : '0']) })}</section>`;
  }
  if (item.feel || item.memo) out += `<section><h2>メモ</h2><p>${[['', '楽だった', 'ちょうどいい', 'きつかった'][item.feel || 0], item.memo && item.memo.replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`)].filter(Boolean).join('・')}</p></section>`;
  if (!t && dist) out += `<section><h2>ルート</h2><p class="note">GPSのファイル（GPX・TCX）を選ぶと、走った道とラップが出ます。</p><div class="row"><button class="sub" data-act="gpx">ルートを追加する</button></div></section>`;
  return out;
}
