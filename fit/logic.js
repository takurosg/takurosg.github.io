// 画面に依存しない計算だけを置く。テストは logic.test.mjs。

export const TYPES = [
  { id: 'walk', name: 'ウォーキング', dist: true },
  { id: 'run', name: 'ランニング', dist: true },
  { id: 'bike', name: 'サイクリング', dist: true },
  { id: 'gym', name: '筋トレ' },
  { id: 'yoga', name: 'ストレッチ・ヨガ' },
  { id: 'swim', name: '水泳', dist: true },
  { id: 'other', name: 'その他' },
];
const TYPE_IDS = new Set(TYPES.map(t => t.id));
export const typeOf = id => TYPES.find(t => t.id === id) || TYPES[TYPES.length - 1];
export const nameOf = item => (item.type === 'other' && item.name) || typeOf(item.type).name;

/* ---------- 日付（すべて端末のローカル日付 'YYYY-MM-DD'） ---------- */

const pad = n => String(n).padStart(2, '0');
export const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const toDate = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d, 12); };
export const addDays = (s, n) => { const d = toDate(s); d.setDate(d.getDate() + n); return ymd(d); };
export const weekStart = s => addDays(s, -((toDate(s).getDay() + 6) % 7)); // 月曜始まり
export const daysBetween = (a, b) => Math.round((toDate(b) - toDate(a)) / 864e5);
const isDate = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && ymd(toDate(s)) === s;

/* ---------- 状態 ---------- */

export const emptyState = () => ({ v: 1, goals: [], items: [], skip: [], backupAt: 0, backupCount: 0, born: 0, height: 0, sex: '', aim: 'keep' });
export const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

const pos = (v, max) => { const n = Number(v); return Number.isFinite(n) && n > 0 && n <= max ? n : undefined; };
const text = (v, max) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : undefined);

export function cleanItem(raw) {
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

export function cleanState(raw) {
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
  s.born = Number.isInteger(raw.born) && raw.born >= 1900 && raw.born <= 2100 ? raw.born : 0;
  s.height = pos(raw.height, 230) >= 100 ? Math.round(raw.height * 10) / 10 : 0;
  s.sex = ['m', 'f', 'x'].includes(raw.sex) ? raw.sex : '';
  s.aim = ['keep', 'lose', 'gain'].includes(raw.aim) ? raw.aim : 'keep';
  return s;
}

/* ---------- 週の目標と連続 ---------- */

export const DEFAULT_GOAL = 3;
export function goalFor(goals, week) {
  let days = goals[0]?.days ?? DEFAULT_GOAL;
  for (const g of goals) if (g.from <= week) days = g.days;
  return days;
}
// 目標の変更は今週から効く。過去の週の達成は書き換えない。
export function setGoal(goals, days, today) {
  const from = weekStart(today);
  return [...goals.filter(g => g.from < from), { from, days }];
}

export function weekTotals(items) {
  const by = new Map();
  for (const i of items) {
    const w = weekStart(i.date);
    if (!by.has(w)) by.set(w, { days: new Set(), min: 0, km: 0, count: 0 });
    const t = by.get(w);
    t.days.add(i.date); t.min += i.min; t.km += i.km || 0; t.count++;
  }
  return by;
}

export function weekStats(state, today) {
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
export const TRACKS = [
  { id: 'count', name: '記録した回数', unit: '回' },
  { id: 'km', name: '累計の距離', unit: 'km' },
  { id: 'hours', name: '累計の時間', unit: '時間' },
  { id: 'weeks', name: '目標の連続達成', unit: '週' },
];
export function totals(items) {
  let min = 0, km = 0;
  for (const i of items) { min += i.min; km += i.km || 0; }
  return { count: items.length, min, km, hours: min / 60 };
}
export function milestones(state, today) {
  const t = totals(state.items);
  const value = { count: t.count, km: t.km, hours: t.hours, weeks: weekStats(state, today).best };
  return TRACKS.map(track => {
    const steps = STEPS[track.id], v = value[track.id];
    const reached = steps.filter(s => v + 1e-9 >= s);
    return { ...track, value: v, reached, next: steps[reached.length] };
  });
}
export const stepLabel = (id, step) =>
  id === 'km' && step === 42.195 ? 'フルマラソン' : id === 'km' && step === 21.0975 ? 'ハーフマラソン' : '';

/* ---------- 自己ベスト ---------- */

export function personalBests(items, item) {
  const prior = items.filter(i => i.type === item.type && nameOf(i) === nameOf(item) && i.id !== item.id);
  const out = [];
  if (prior.length && item.min > Math.max(...prior.map(i => i.min))) out.push('min');
  const kms = prior.filter(i => i.km).map(i => i.km);
  if (item.km && kms.length && item.km > Math.max(...kms)) out.push('km');
  return out;
}

/* ---------- 保存したあとの言葉 ---------- */

export function celebrate(before, after, item, today) {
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

export const fmt = (n, digits = 1) => {
  if (n === 42.195) return '42.195';
  if (n === 21.0975) return '21.1';
  return (Math.round(n * 10 ** digits) / 10 ** digits).toLocaleString('ja-JP');
};

/* ---------- よく使う組み合わせ ---------- */

export function favourites(items, n = 2) {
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

export function parseCSV(src) {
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

export function bandType(key, category) {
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
export function parseBandCSV(src) {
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
// 実際に動き始めた時刻。手入力にバンドの値を重ねた記録では、at は入力した時刻のままなので mi を優先する
export const startedAt = item => startOf(item.mi) * 1000 || item.at;
function knownStarts(state) {
  const list = [...state.items.map(i => i.mi).filter(Boolean), ...state.skip];
  const ids = new Set(list), starts = list.map(startOf).filter(Boolean);
  return {
    has: mi => ids.has(mi) || (startOf(mi) > 0 && starts.some(s => Math.abs(s - startOf(mi)) <= 120)),
    add: mi => { ids.add(mi); if (startOf(mi)) starts.push(startOf(mi)); },
  };
}
export const newBand = (state, incoming) => { const k = knownStarts(state); return incoming.filter(b => !k.has(b.mi)); };

// 同じ日・同じ種目の手入力があれば重複させず、数値だけバンドの値にする（メモ・きつさは残す）
export function mergeBand(state, incoming) {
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

export function parseWhen(src) {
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

export function parseMinutes(src) {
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

export function healthType(src) {
  const s = wide(src).toLowerCase();
  if (/ランニング|ジョギング/.test(s)) return 'run';
  if (/ウォーキング|ハイキング|散歩/.test(s)) return 'walk';
  if (/サイクリング|自転車/.test(s)) return 'bike';
  if (/水泳|スイミング/.test(s)) return 'swim';
  if (/ヨガ|ピラティス|ストレッチ|柔軟|クールダウン|cooldown|mind/.test(s)) return 'yoga';
  if (/筋力|筋トレ|ウエイト|ウェイト|コアトレ|core/.test(s)) return 'gym';
  return bandType(s, '');
}

export function parseHealth(input) {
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

export function sayWeek(state, ws, today) {
  if (!state.items.length) return 'まずは1回。1分でも、1回は1回。';
  if (ws.met) return ws.streak > 1 ? `目標達成。${ws.streak}週連続です。` : '今週の目標、達成です。';
  const need = ws.goal - ws.done, left = 7 - daysBetween(ws.cur, today);
  const base = `あと${need}日で目標達成。`;
  if (ws.streak) return `${base}${ws.streak}週連続中です。`;
  const free = left - (state.items.some(i => i.date === today) ? 1 : 0);
  return need <= free ? base : '今週は体をならす週。1回できれば十分です。';
}

// iPhone のウィジェット用。まだアプリに入っていないヘルスケアの運動も足して見せる
export function widgetData(rawState, health, today) {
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
export function mergeBackup(state, raw) {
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
