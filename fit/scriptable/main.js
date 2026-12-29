// tsuzuku-main（build.mjs が作るファイル。直すときは main.src.js か logic.js を）
const VERSION = 'd2d4bc5ff8f6';
const L = (() => {
// 画面に依存しない計算だけを置く。テストは logic.test.mjs。

const TYPES = [
  { id: 'walk', name: 'ウォーキング', dist: true },
  { id: 'run', name: 'ランニング', dist: true },
  { id: 'bike', name: 'サイクリング', dist: true },
  { id: 'gym', name: '筋トレ' },
  { id: 'yoga', name: 'ストレッチ・ヨガ' },
  { id: 'swim', name: '水泳', dist: true },
  { id: 'other', name: 'その他' },
];
const TYPE_IDS = new Set(TYPES.map(t => t.id));
const typeOf = id => TYPES.find(t => t.id === id) || TYPES[TYPES.length - 1];
const nameOf = item => (item.type === 'other' && item.name) || typeOf(item.type).name;

/* ---------- 日付（すべて端末のローカル日付 'YYYY-MM-DD'） ---------- */

const pad = n => String(n).padStart(2, '0');
const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const toDate = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d, 12); };
const addDays = (s, n) => { const d = toDate(s); d.setDate(d.getDate() + n); return ymd(d); };
const weekStart = s => addDays(s, -((toDate(s).getDay() + 6) % 7)); // 月曜始まり
const daysBetween = (a, b) => Math.round((toDate(b) - toDate(a)) / 864e5);
const isDate = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && ymd(toDate(s)) === s;

/* ---------- 状態 ---------- */

const emptyState = () => ({ v: 1, goals: [], items: [], skip: [], backupAt: 0, backupCount: 0 });
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

const pos = (v, max) => { const n = Number(v); return Number.isFinite(n) && n > 0 && n <= max ? n : undefined; };
const text = (v, max) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : undefined);

function cleanItem(raw) {
  if (!raw || typeof raw !== 'object' || !isDate(raw.date)) return null;
  const min = pos(raw.min, 1440);
  if (!min) return null;
  const item = {
    id: text(raw.id, 60) || newId(),
    date: raw.date,
    type: TYPE_IDS.has(raw.type) ? raw.type : 'other',
    min: Math.max(1, Math.round(min)),
    at: pos(raw.at, 1e14) || Date.now(),
  };
  const extra = {
    name: text(raw.name, 40),
    km: pos(raw.km, 1000),
    kcal: pos(raw.kcal, 20000),
    hr: pos(raw.hr, 250),
    steps: pos(raw.steps, 200000),
    feel: [1, 2, 3].includes(raw.feel) ? raw.feel : undefined,
    memo: text(raw.memo, 200),
    mi: text(raw.mi, 80),
  };
  if (extra.km) extra.km = Math.round(extra.km * 100) / 100 || undefined;
  for (const k of ['kcal', 'hr', 'steps']) if (extra[k]) extra[k] = Math.round(extra[k]) || undefined;
  for (const [k, v] of Object.entries(extra)) if (v !== undefined) item[k] = v;
  return item;
}

function cleanState(raw) {
  const s = emptyState();
  if (!raw || typeof raw !== 'object') return s;
  s.items = (Array.isArray(raw.items) ? raw.items : []).map(cleanItem).filter(Boolean);
  s.goals = (Array.isArray(raw.goals) ? raw.goals : [])
    .filter(g => g && isDate(g.from) && Number.isInteger(g.days) && g.days >= 1 && g.days <= 7)
    .map(g => ({ from: g.from, days: g.days }))
    .sort((a, b) => (a.from < b.from ? -1 : 1));
  s.skip = (Array.isArray(raw.skip) ? raw.skip : []).filter(x => typeof x === 'string');
  s.backupAt = pos(raw.backupAt, 1e14) || 0;
  s.backupCount = pos(raw.backupCount, 1e7) || 0;
  return s;
}

/* ---------- 週の目標と連続 ---------- */

const DEFAULT_GOAL = 3;
function goalFor(goals, week) {
  let days = goals[0]?.days ?? DEFAULT_GOAL;
  for (const g of goals) if (g.from <= week) days = g.days;
  return days;
}
// 目標の変更は今週から効く。過去の週の達成は書き換えない。
function setGoal(goals, days, today) {
  const from = weekStart(today);
  return [...goals.filter(g => g.from < from), { from, days }];
}

function weekTotals(items) {
  const by = new Map();
  for (const i of items) {
    const w = weekStart(i.date);
    if (!by.has(w)) by.set(w, { days: new Set(), min: 0, km: 0, count: 0 });
    const t = by.get(w);
    t.days.add(i.date); t.min += i.min; t.km += i.km || 0; t.count++;
  }
  return by;
}

function weekStats(state, today) {
  const by = weekTotals(state.items);
  const cur = weekStart(today);
  const met = w => (by.get(w)?.days.size || 0) >= goalFor(state.goals, w);
  const done = by.get(cur)?.days.size || 0;
  const goal = goalFor(state.goals, cur);

  let streak = 0;
  for (let w = addDays(cur, -7); met(w); w = addDays(w, -7)) streak++;
  if (met(cur)) streak++; // 今週がまだでも、連続は途切れない

  let best = 0, total = 0, run = 0;
  const first = [...by.keys()].sort()[0];
  if (first) for (let w = first; w <= cur; w = addDays(w, 7)) {
    if (met(w)) { run++; total++; best = Math.max(best, run); } else if (w !== cur) run = 0;
  }
  return { by, cur, done, goal, met: done >= goal, streak, best, total };
}

/* ---------- 節目 ---------- */

const STEPS = {
  count: [1, 5, 10, 20, 30, 50, 75, 100, 150, 200, 300, 365, 500, 700, 1000],
  km: [5, 10, 21.0975, 42.195, 100, 200, 300, 500, 1000, 2000, 3000, 5000],
  hours: [1, 5, 10, 24, 50, 100, 200, 300, 500, 1000],
  weeks: [1, 2, 4, 8, 12, 26, 52, 104],
};
const TRACKS = [
  { id: 'count', name: '記録した回数', unit: '回' },
  { id: 'km', name: '累計の距離', unit: 'km' },
  { id: 'hours', name: '累計の時間', unit: '時間' },
  { id: 'weeks', name: '目標の連続達成', unit: '週' },
];
function totals(items) {
  let min = 0, km = 0;
  for (const i of items) { min += i.min; km += i.km || 0; }
  return { count: items.length, min, km, hours: min / 60 };
}
function milestones(state, today) {
  const t = totals(state.items);
  const value = { count: t.count, km: t.km, hours: t.hours, weeks: weekStats(state, today).best };
  return TRACKS.map(track => {
    const steps = STEPS[track.id], v = value[track.id];
    const reached = steps.filter(s => v + 1e-9 >= s);
    return { ...track, value: v, reached, next: steps[reached.length] };
  });
}
const stepLabel = (id, step) =>
  id === 'km' && step === 42.195 ? 'フルマラソン' : id === 'km' && step === 21.0975 ? 'ハーフマラソン' : '';

/* ---------- 自己ベスト ---------- */

function personalBests(items, item) {
  const prior = items.filter(i => i.type === item.type && nameOf(i) === nameOf(item) && i.id !== item.id);
  const out = [];
  if (prior.length && item.min > Math.max(...prior.map(i => i.min))) out.push('min');
  const kms = prior.filter(i => i.km).map(i => i.km);
  if (item.km && kms.length && item.km > Math.max(...kms)) out.push('km');
  return out;
}

/* ---------- 保存したあとの言葉 ---------- */

function celebrate(before, after, item, today) {
  const a = weekStats(before, today), b = weekStats(after, today);
  const thisWeek = weekStart(item.date) === b.cur;
  const lines = [];
  let title = `${after.items.length}回目の記録`;

  const last = before.items.reduce((m, i) => (i.date < item.date && i.date > m ? i.date : m), '');
  const gap = last ? daysBetween(last, item.date) : 0;

  if (!before.items.length) title = '最初の1回、記録しました';
  else if (!a.met && b.met) title = '今週の目標、達成';
  else if (gap >= 10 && item.date === today) title = 'おかえりなさい';

  if (title === 'おかえりなさい') lines.push(`${gap}日ぶりの1回。ここからまた始められます。`);
  if (!a.met && b.met && b.streak > 1) lines.push(`${b.streak}週連続で達成しています。`);
  for (const pb of personalBests(before.items, item)) {
    lines.push(pb === 'min' ? `${nameOf(item)}の最長時間を更新：${item.min}分` : `${nameOf(item)}の最長距離を更新：${item.km}km`);
  }
  const old = milestones(before, today);
  milestones(after, today).forEach((m, i) => {
    if (m.id === 'weeks' || (m.id === 'count' && m.reached.length === 1)) return;
    if (m.reached.length > old[i].reached.length) {
      const step = m.reached[m.reached.length - 1], label = stepLabel(m.id, step);
      lines.push(`${m.name}が${fmt(step)}${m.unit}に到達${label ? `（${label}）` : ''}`);
    }
  });
  if (thisWeek && !b.met) lines.push(`今週の目標まで、あと${b.goal - b.done}日。`);
  if (thisWeek && a.met) lines.push('今週の目標は達成済み。ここからは全部おまけです。');
  return { title, lines };
}

const fmt = (n, digits = 1) => {
  if (n === 42.195) return '42.195';
  if (n === 21.0975) return '21.1';
  return (Math.round(n * 10 ** digits) / 10 ** digits).toLocaleString('ja-JP');
};

/* ---------- よく使う組み合わせ ---------- */

function favourites(items, n = 2) {
  const recent = [...items].sort((a, b) => b.at - a.at).slice(0, 30);
  const m = new Map();
  recent.forEach((i, idx) => {
    const key = `${i.type}|${i.name || ''}|${i.min}`;
    const e = m.get(key) || { type: i.type, name: i.name, min: i.min, n: 0, idx };
    e.n++; m.set(key, e);
  });
  return [...m.values()].sort((a, b) => b.n - a.n || a.idx - b.idx).slice(0, n);
}

/* ---------- Mi Fitness の取り込み ---------- */

function parseCSV(src) {
  const s = src.replace(/^\uFEFF/, '');
  const rows = [];
  let row = [], cell = '', q = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) {
      if (c !== '"') cell += c;
      else if (s[i + 1] === '"') { cell += '"'; i++; } else q = false;
    } else if (c === '"') q = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
    else if (c !== '\r') cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

function bandType(key, category) {
  const k = `${key} ${category}`.toLowerCase();
  if (/run|treadmill/.test(k)) return 'run';
  if (/walk|hik|trek/.test(k)) return 'walk';
  if (/cycl|riding|bike|biking|spinning/.test(k)) return 'bike';
  if (/swim/.test(k)) return 'swim';
  if (/yoga|pilates|stretch|flexib/.test(k)) return 'yoga';
  if (/strength|dumbbell|barbell|weight|muscle|abdom|sit_up|push_up|pull_up|squat|core_/.test(k)) return 'gym';
  return 'other';
}

// hlth_center_sport_record.csv: Uid,Sid,Key,Time,Category,Value(JSON),UpdateTime
// Value: start_time は UNIX 秒、duration は秒、distance は m、calories は kcal、avg_hrm は bpm
function parseBandCSV(src) {
  const rows = parseCSV(src);
  const head = (rows[0] || []).map(h => h.trim().toLowerCase());
  const col = Object.fromEntries(['key', 'time', 'category', 'value'].map(n => [n, head.indexOf(n)]));
  if (Object.values(col).some(i => i < 0)) return null;
  const items = [];
  let unreadable = 0;
  for (const r of rows.slice(1)) {
    if (r.length === 1 && !r[0]) continue;
    let v;
    try { v = JSON.parse(r[col.value]); } catch { unreadable++; continue; }
    const start = Number(v?.start_time) || Number(r[col.time]);
    const sec = Number(v?.duration);
    if (!(start > 1e9 && start < 1e10) || !(sec >= 60)) { unreadable++; continue; }
    const key = r[col.key], type = bandType(key, r[col.category]);
    const item = cleanItem({
      date: ymd(new Date(start * 1000)), at: start * 1000, type, min: sec / 60,
      name: type === 'other' ? key.replace(/_/g, ' ') : undefined,
      km: v.distance / 1000, kcal: v.calories, hr: v.avg_hrm, steps: v.steps,
      mi: `${start}-${key}`,
    });
    if (item) items.push(item); else unreadable++;
  }
  return { items, unreadable };
}

// mi は「開始時刻（UNIX秒）-出どころ」。CSV とヘルスケアの両方から同じ運動が来ても、開始が2分以内なら同じとみなす
const startOf = mi => Number(/^\d{9,11}(?=-)/.exec(mi)?.[0]) || 0;
function knownStarts(state) {
  const list = [...state.items.map(i => i.mi).filter(Boolean), ...state.skip];
  const ids = new Set(list), starts = list.map(startOf).filter(Boolean);
  return {
    has: mi => ids.has(mi) || (startOf(mi) > 0 && starts.some(s => Math.abs(s - startOf(mi)) <= 120)),
    add: mi => { ids.add(mi); if (startOf(mi)) starts.push(startOf(mi)); },
  };
}
const newBand = (state, incoming) => { const k = knownStarts(state); return incoming.filter(b => !k.has(b.mi)); };

// 同じ日・同じ種目の手入力があれば重複させず、数値だけバンドの値にする（メモ・きつさは残す）
function mergeBand(state, incoming) {
  const items = state.items.map(i => ({ ...i }));
  const known = knownStarts(state);
  let added = 0, merged = 0, already = 0;
  for (const b of incoming) {
    if (known.has(b.mi)) { already++; continue; }
    known.add(b.mi);
    const near = items
      .filter(i => !i.mi && i.date === b.date && i.type === b.type)
      .map(i => ({ i, d: Math.abs(i.min - b.min) }))
      .filter(({ i, d }) => d <= Math.max(10, 0.4 * Math.max(i.min, b.min)))
      .sort((x, y) => x.d - y.d)[0];
    if (near) {
      for (const k of ['min', 'km', 'kcal', 'hr', 'steps', 'mi']) if (b[k] !== undefined) near.i[k] = b[k];
      merged++;
    } else { items.push({ ...b }); added++; }
  }
  return { state: { ...state, items }, added, merged, already };
}

/* ---------- ショートカットから届くヘルスケアの運動 ---------- */

// 「種目=…」「開始=…」のような行の並び。値の書式は iPhone の言語や設定で変わるので、幅広く受ける
const wide = s => String(s).normalize('NFKC').replace(/[\u202f\u00a0]/g, ' ').trim();
const num = s => { const m = /-?\d[\d,]*(\.\d+)?/.exec(s); return m ? Number(m[0].replace(/,/g, '')) : NaN; };

function parseWhen(src) {
  const s = wide(src);
  if (/^\d{4}-\d\d-\d\dT/.test(s)) return Date.parse(s.replace(/([+-]\d\d)(\d\d)$/, '$1:$2'));
  const t = /(\d{1,2}):(\d{2})(?::(\d{2}))?/.exec(s);
  let ymdParts;
  const n = /(\d{4})\s*[年/.-]\s*(\d{1,2})\s*[月/.-]\s*(\d{1,2})/.exec(s);
  if (n) ymdParts = [n[1], n[2] - 1, n[3]];
  else {
    const mon = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'].findIndex(x => new RegExp(`\\b${x}`, 'i').test(s));
    const y = /\b(\d{4})\b/.exec(s), d = /\b(\d{1,2})\b(?!:)/.exec(s);
    if (mon < 0 || !y || !d) return NaN;
    ymdParts = [y[1], mon, d[1]];
  }
  let h = t ? Number(t[1]) : 12;
  if (/午後|pm\b|p\.m/i.test(s) && h < 12) h += 12;
  if (/午前|am\b|a\.m/i.test(s) && h === 12) h = 0;
  return new Date(Number(ymdParts[0]), ymdParts[1], Number(ymdParts[2]), h, t ? Number(t[2]) : 0, t && t[3] ? Number(t[3]) : 0).getTime();
}

function parseMinutes(src) {
  const s = wide(src).toLowerCase();
  const c = /^(\d+):(\d{2})(?::(\d{2}))?/.exec(s);
  if (c) return c[3] ? c[1] * 60 + +c[2] + c[3] / 60 : +c[1] + c[2] / 60;
  let min = 0, hit = false;
  for (const [, v, u] of s.matchAll(/(\d[\d,]*(?:\.\d+)?)\s*(時間|分|秒|h|m|s)/g)) {
    const x = Number(v.replace(/,/g, '')); hit = true;
    min += u === '時間' || u === 'h' ? x * 60 : u === '分' || u === 'm' ? x : x / 60;
  }
  if (hit) return min;
  const x = num(s);
  return x < 60 ? x : x / 60; // 単位のない数は秒。60未満だけは分とみなす
}

const kmOf = src => {
  const s = wide(src).toLowerCase(), x = num(s);
  if (/km|キロ/.test(s)) return x;
  if (/mi|マイル/.test(s)) return x * 1.609344;
  return /m|メートル/.test(s) || x >= 100 ? x / 1000 : x;
};

function healthType(src) {
  const s = wide(src).toLowerCase();
  if (/ランニング|ジョギング/.test(s)) return 'run';
  if (/ウォーキング|ハイキング|散歩/.test(s)) return 'walk';
  if (/サイクリング|自転車/.test(s)) return 'bike';
  if (/水泳|スイミング/.test(s)) return 'swim';
  if (/ヨガ|ピラティス|ストレッチ|柔軟|クールダウン|cooldown|mind/.test(s)) return 'yoga';
  if (/筋力|筋トレ|ウエイト|ウェイト|コアトレ|core/.test(s)) return 'gym';
  return bandType(s, '');
}

function parseHealth(input) {
  const src = (Array.isArray(input) ? input : [input]).map(x => (typeof x === 'string' ? x : JSON.stringify(x ?? ''))).join('\n');
  const items = [];
  let unread = 0;
  for (const block of src.split(/(?=種目\s*[=＝])/).filter(b => b.trim())) {
    const f = {};
    for (const line of block.split(/\r?\n/)) {
      const m = /^\s*(種目|開始|終了|時間|距離|カロリー|心拍|歩数)\s*[=＝]\s*(.*\S)\s*$/.exec(line);
      if (m) f[m[1]] = m[2];
    }
    const start = f.開始 ? parseWhen(f.開始) : NaN, end = f.終了 ? parseWhen(f.終了) : NaN;
    const span = (end - start) / 60000, said = f.時間 ? parseMinutes(f.時間) : NaN;
    // 単位のない数の読み違いは、開始と終了の差から分かる
    const min = said >= 1 && !(span >= 1 && (said > span + 2 || said < span / 2)) ? said : span;
    if (!f.種目 || !(start > 1e12) || !(min >= 1)) { unread++; continue; }
    const type = healthType(f.種目);
    const item = cleanItem({
      date: ymd(new Date(start)), at: start, type, min, name: type === 'other' ? wide(f.種目) : undefined,
      km: typeOf(type).dist && f.距離 ? kmOf(f.距離) : undefined,
      kcal: f.カロリー ? num(wide(f.カロリー)) / (/kj/i.test(f.カロリー) ? 4.184 : 1) : undefined,
      hr: f.心拍 ? num(wide(f.心拍)) : undefined, steps: f.歩数 ? num(wide(f.歩数)) : undefined,
      mi: `${Math.floor(start / 1000)}-health`,
    });
    if (item) items.push(item); else unread++;
  }
  return { items, unread };
}

/* ---------- 週のひとこと（アプリとウィジェットで共通） ---------- */

function sayWeek(state, ws, today) {
  if (!state.items.length) return 'まずは1回。1分でも、1回は1回。';
  if (ws.met) return ws.streak > 1 ? `目標達成。${ws.streak}週連続です。` : '今週の目標、達成です。';
  const need = ws.goal - ws.done, left = 7 - daysBetween(ws.cur, today);
  const base = `あと${need}日で目標達成。`;
  if (ws.streak) return `${base}${ws.streak}週連続中です。`;
  const free = left - (state.items.some(i => i.date === today) ? 1 : 0);
  return need <= free ? base : '今週は体をならす週。1回できれば十分です。';
}

// iPhone のウィジェット用。まだアプリに入っていないヘルスケアの運動も足して見せる
function widgetData(rawState, health, today) {
  const { state } = mergeBand(cleanState(rawState), health.map(cleanItem).filter(Boolean));
  const ws = weekStats(state, today);
  const min = {};
  for (const i of state.items) min[i.date] = (min[i.date] || 0) + i.min;
  return {
    done: ws.done, goal: ws.goal, met: ws.met, streak: ws.streak, say: sayWeek(state, ws, today),
    days: ['月', '火', '水', '木', '金', '土', '日'].map((label, k) => {
      const date = addDays(ws.cur, k);
      return { label, min: min[date] || 0, today: date === today, future: date > today };
    }),
  };
}

// バックアップの読み込み。今ある記録は消さず、ない分だけ足す。
function mergeBackup(state, raw) {
  const b = cleanState(raw);
  const ids = new Set(state.items.map(i => i.id)), mis = new Set(state.items.map(i => i.mi).filter(Boolean));
  const fresh = b.items.filter(i => !ids.has(i.id) && !(i.mi && mis.has(i.mi)));
  return {
    state: {
      ...state,
      items: [...state.items, ...fresh],
      goals: state.items.length || !b.goals.length ? state.goals : b.goals,
      skip: [...new Set([...state.skip, ...b.skip])],
    },
    added: fresh.length,
  };
}

return { TYPES, typeOf, nameOf, ymd, toDate, addDays, weekStart, daysBetween, emptyState, newId, cleanItem, cleanState, DEFAULT_GOAL, goalFor, setGoal, weekTotals, weekStats, TRACKS, totals, milestones, stepLabel, personalBests, celebrate, fmt, favourites, parseCSV, bandType, parseBandCSV, newBand, mergeBand, parseWhen, parseMinutes, healthType, parseHealth, sayWeek, widgetData, mergeBackup };
})();
/* Scriptable の中で動く本体。build.mjs が logic.js と合わせて main.js を作る。
   動き方は3つ：ウィジェット／ショートカットからの受け取り／アプリ画面 */
const SITE = 'https://takurosg.github.io/fit/';
const SHORTCUT = 'つづく取り込み';
const fm = FileManager.local();
const dir = fm.joinPath(fm.documentsDirectory(), 'tsuzuku');
const at = name => fm.joinPath(dir, name);
const readJSON = (name, none) => { try { return fm.fileExists(at(name)) ? JSON.parse(fm.readString(at(name))) : none; } catch { return none; } };
const today = () => L.ymd(new Date());

// 書くのは役割ごとに1か所だけ：state.json はアプリ画面、health.json はショートカット。ぶつからない
const health = () => readJSON('health.json', null);

/* ---------- ショートカットから ---------- */

function receive(input) {
  const { items, unread } = L.parseHealth(input);
  const text = (Array.isArray(input) ? input : [input]).map(x => (typeof x === 'string' ? x : JSON.stringify(x))).join('\n');
  const old = health();
  // 何も読めなかったときは、前に届いた運動を残す
  fm.writeString(at('health.json'), JSON.stringify({ at: Date.now(), items: items.length ? items : old?.items || [], count: items.length, unread, sample: text.slice(0, 400) }));
  Script.setShortcutOutput(items.length ? `つづく：運動${items.length}件を受け取りました` : `つづく：運動を読み取れませんでした。\n届いた内容：\n${text.slice(0, 200) || '（空）'}`);
}

/* ---------- アプリ画面 ---------- */

const lastInfo = h => h && { when: new Date(h.at).toLocaleString('ja-JP', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }), count: h.count, unread: h.unread, sample: h.sample };
const forPage = v => JSON.stringify(v ?? null).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');

async function appHTML() {
  if (!fm.fileExists(at('app.html')) || readJSON('app.json', {}).version !== VERSION) {
    try {
      const r = new Request(`${SITE}scriptable/app.html`);
      r.timeoutInterval = 15;
      const s = await r.loadString();
      if (r.response.statusCode === 200 && s.includes('<!--HOST-->')) {
        fm.writeString(at('app.html'), s);
        fm.writeString(at('app.json'), JSON.stringify({ version: VERSION }));
      }
    } catch (e) { if (!fm.fileExists(at('app.html'))) throw e; }
  }
  return fm.readString(at('app.html'));
}

async function openApp() {
  let h = health(), seen = h?.at || 0, saved = 0, backup = null, busy = false;
  const state = fm.fileExists(at('state.json')) ? readJSON('state.json', undefined) : null;
  if (state === undefined) throw new Error('記録のファイルを読めませんでした。上書きを避けるため、開くのを止めました');
  if (state) fm.writeString(at('state.bak.json'), JSON.stringify(state));

  const host = `<script>window.__host = { kind: 'scriptable', linked: ${!!h}, last: ${forPage(lastInfo(h))}, state: ${forPage(state)},
    rev: 0, saved: null, asks: [],
    post(name, body) { if (name === 'save') { this.saved = body; this.rev++; } else this.asks.push([name, body]); },
    poll(rev) { return JSON.stringify([this.rev, this.rev > rev ? this.saved : null, this.asks.splice(0)]); } };</script>`;
  const web = new WebView();
  await web.loadHTML((await appHTML()).replace('<!--HOST-->', () => host), SITE);
  const give = manual => web.evaluateJavaScript(`tsuzuku.receive(${forPage(h.items)}, ${manual}, ${forPage(lastInfo(h))}); 1`);

  const step = async () => {
    if (busy) return;
    busy = true;
    try {
      const [rev, text, asks] = JSON.parse(await web.evaluateJavaScript(`__host.poll(${saved})`));
      if (text) { fm.writeString(at('state.json'), text); saved = rev; }
      for (const [name, body] of asks) {
        if (name === 'health') Safari.open(h ? `shortcuts://run-shortcut?name=${encodeURIComponent(SHORTCUT)}` : `${SITE}setup.html#health`);
        if (name === 'export') { backup = body; await web.evaluateJavaScript(`tsuzuku.toast('この画面を閉じると、保存先を選べます'); 1`); }
      }
      const now = health();
      if (now && now.at !== seen) { h = now; seen = now.at; await give(true); }
    } catch (e) { console.error(String(e)); } finally { busy = false; }
  };
  if (h) await give(false);
  const timer = Timer.schedule(600, true, step);
  await web.present(true);
  timer.invalidate();
  while (busy) await new Promise(r => Timer.schedule(50, false, r));
  await step();
  if (backup) await DocumentPicker.exportString(backup, `tsuzuku-${today()}.json`);
}

/* ---------- ウィジェット ---------- */

const C = { track: '#bf3a1d', deep: '#96290f', sun: '#ffd23f', ink: '#5c1a08' };

function capsule(ctx, x, y, w, h, color) {
  const p = new Path();
  p.addRoundedRect(new Rect(x, y, w, h), Math.min(w, h) / 2, Math.min(w, h) / 2);
  ctx.addPath(p); ctx.setFillColor(color); ctx.fillPath();
}

// バンドの形のカプセル7本。60分で満タン
function pills(week, W, H, { numbers = false, mono = false, labels = true } = {}) {
  const ctx = new DrawContext();
  ctx.size = new Size(W, H); ctx.opaque = false; ctx.respectScreenScale = true;
  const gap = numbers ? 5 : 4, m = 2, w = (W - m * 2 - gap * 6) / 7, top = m + 1, h = H - top - (labels ? 17 : m + 1);
  const white = new Color('#ffffff');
  week.days.forEach((d, i) => {
    const x = m + i * (w + gap);
    if (d.today) { capsule(ctx, x - 2, top - 2, w + 4, h + 4, white); if (!mono) capsule(ctx, x - .7, top - .7, w + 1.4, h + 1.4, new Color(C.track)); }
    capsule(ctx, x, top, w, h, mono ? new Color('#808080') : new Color(C.deep, d.future ? .55 : 1));
    if (d.min) {
      const f = Math.max(w, h * Math.min(1, d.min / 60));
      capsule(ctx, x, top + h - f, w, f, week.met && !mono ? new Color(C.sun) : white);
      if (numbers) {
        const s = d.min > 99 ? 10 : 13;
        ctx.setFont(Font.boldSystemFont(s)); ctx.setTextColor(new Color(C.ink)); ctx.setTextAlignedCenter();
        ctx.drawTextInRect(String(d.min), new Rect(x - 2, top + h - f / 2 - s * .62, w + 4, s * 1.4));
      }
    }
    if (labels) {
      ctx.setFont(Font.semiboldSystemFont(11)); ctx.setTextColor(white); ctx.setTextAlignedCenter();
      ctx.drawTextInRect(d.label, new Rect(x - 4, H - 14, w + 8, 14));
    }
  });
  return ctx.getImage();
}

function text(box, s, font, { lines = 1, scale = .7 } = {}) {
  const t = box.addText(s);
  t.font = font; t.lineLimit = lines; t.minimumScaleFactor = scale;
  return t;
}
function score(box, week, size) {
  const row = box.addStack();
  row.bottomAlignContent();
  text(row, String(week.done), Font.heavyRoundedSystemFont(size)).textColor = Color.white();
  row.addSpacer(4);
  const goal = text(row, `/ ${week.goal}日`, Font.boldSystemFont(size * .36));
  goal.textColor = Color.white();
}
function picture(box, image, w, h) { const i = box.addImage(image); i.imageSize = new Size(w, h); return i; }

function makeWidget(family) {
  const week = L.widgetData(readJSON('state.json', null), health()?.items || [], today());
  const w = new ListWidget();
  w.url = URLScheme.forRunningScript();
  // 次は20分後か、日付が変わったとき。実際の時刻は iOS が決める
  const midnight = L.toDate(L.addDays(today(), 1)); midnight.setHours(0, 1);
  w.refreshAfterDate = new Date(Math.min(midnight, Date.now() + 20 * 60000));

  if (family === 'accessoryInline') { text(w, `今週 ${week.done}/${week.goal}日`, Font.systemFont(12)); return w; }
  if (family === 'accessoryCircular') {
    w.addAccessoryWidgetBackground = true;
    const n = text(w, `${week.done}/${week.goal}`, Font.boldRoundedSystemFont(20)); n.centerAlignText();
    text(w, '今週', Font.systemFont(10)).centerAlignText();
    return w;
  }
  if (family === 'accessoryRectangular') {
    text(w, `今週 ${week.done}/${week.goal}日${week.streak > 1 ? `・${week.streak}週連続` : ''}`, Font.boldSystemFont(14));
    w.addSpacer(4);
    picture(w, pills(week, 150, 34, { mono: true, labels: false }), 150, 34);
    return w;
  }
  w.backgroundColor = new Color(C.track);
  if (family === 'medium') {
    w.setPadding(14, 16, 14, 14);
    const row = w.addStack();
    row.centerAlignContent();
    const left = row.addStack();
    left.layoutVertically();
    left.size = new Size(118, 126);
    text(left, '今週動いた日', Font.semiboldSystemFont(13)).textColor = Color.white();
    score(left, week, 54);
    left.addSpacer();
    text(left, week.say, Font.semiboldSystemFont(12), { lines: 3 }).textColor = Color.white();
    row.addSpacer(8);
    picture(row, pills(week, 178, 126, { numbers: true }), 178, 126);
    return w;
  }
  w.setPadding(14, 14, 12, 14);
  text(w, week.streak > 1 ? `${week.streak}週連続` : '今週動いた日', Font.semiboldSystemFont(13)).textColor = Color.white();
  score(w, week, 44);
  w.addSpacer();
  picture(w, pills(week, 128, 60), 128, 60);
  return w;
}

module.exports.run = async () => {
  if (config.runsInWidget) { Script.setWidget(makeWidget(config.widgetFamily)); Script.complete(); return; }
  const input = args.shortcutParameter ?? (args.plainTexts?.length ? args.plainTexts : null);
  if (input !== null) { receive(input); Script.complete(); return; }
  if (config.runsInApp) return openApp();
  receive(''); // ショートカットから呼ばれたが中身がない（運動が1件もない、または渡し忘れ）
  Script.complete();
};
