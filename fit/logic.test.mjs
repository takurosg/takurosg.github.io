// 実行: node --test fit/logic.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from './logic.js';

const it = (date, o = {}) => L.cleanItem({ date, type: 'walk', min: 30, ...o });
const st = (items, days = 3) => ({ ...L.emptyState(), goals: [{ from: '2026-01-05', days }], items });
const today = '2026-12-29'; // 火曜

test('週は月曜始まり、年またぎも同じ週', () => {
  assert.equal(L.weekStart('2026-12-28'), '2026-12-28');
  assert.equal(L.weekStart('2027-01-03'), '2026-12-28');
  assert.equal(L.weekStart('2026-12-27'), '2026-12-21');
});

test('同じ日の2回は1日と数える', () => {
  const s = L.weekStats(st([it(today), it(today)]), today);
  assert.equal(s.done, 1);
});

test('今週が未達でも連続は途切れず、達成すると1増える', () => {
  const prev = ['2026-12-21', '2026-12-23', '2026-12-25', '2026-12-14', '2026-12-15', '2026-12-16'].map(d => it(d));
  assert.equal(L.weekStats(st(prev), today).streak, 2);
  const sun = '2027-01-03';
  assert.equal(L.weekStats(st([...prev, it('2026-12-28'), it('2026-12-29'), it('2026-12-30')]), sun).streak, 3);
});

test('途切れても最長と通算は残る', () => {
  const s = L.weekStats(st([it('2026-12-01'), it('2026-12-08')], 1), today);
  assert.deepEqual([s.streak, s.best, s.total], [0, 2, 2]);
});

test('目標の変更は過去の週に影響しない', () => {
  const items = ['2026-12-21', '2026-12-22'].map(d => it(d));
  const s = st(items, 2);
  s.goals = L.setGoal(s.goals, 5, today);
  const w = L.weekStats(s, today);
  assert.equal(w.goal, 5);
  assert.equal(w.streak, 1);
  s.goals = L.setGoal(s.goals, 4, today);
  assert.equal(s.goals.length, 2);
});

test('記録ゼロでも計算できる', () => {
  const s = L.weekStats(L.emptyState(), today);
  assert.deepEqual([s.done, s.goal, s.streak, s.best, s.total], [0, 3, 0, 0, 0]);
  assert.equal(L.milestones(L.emptyState(), today)[0].next, 1);
});

test('節目の境界', () => {
  const m = L.milestones(st([it(today, { km: 42.2 })]), today).find(x => x.id === 'km');
  assert.equal(m.reached.at(-1), 42.195);
  assert.equal(m.next, 100);
});

test('自己ベストは2回目以降、同じ種目だけで比べる', () => {
  const a = it('2026-12-20', { min: 30, km: 2 });
  assert.deepEqual(L.personalBests([], a), []);
  assert.deepEqual(L.personalBests([a], it(today, { min: 40, km: 1.5 })), ['min']);
  assert.deepEqual(L.personalBests([a], it(today, { type: 'run', min: 40, km: 5 })), []);
});

test('保存後の言葉：初回・目標達成・久しぶり', () => {
  const add = (b, i) => L.celebrate(b, { ...b, items: [...b.items, i] }, i, today).title;
  assert.equal(add(st([]), it(today)), '最初の1回、記録しました');
  assert.equal(add(st([it('2026-12-28')], 2), it(today)), '今週の目標、達成');
  assert.equal(add(st([it('2026-12-10')]), it(today)), 'おかえりなさい');
});

const j = o => `"${JSON.stringify(o).replace(/"/g, '""')}"`;
const t0 = Math.floor(new Date(2026, 11, 20, 7, 30).getTime() / 1000);
const HEAD = 'Uid,Sid,Key,Time,Category,Value,UpdateTime';
const csv = [
  '\uFEFF' + HEAD,
  `1,x,outdoor_running,${t0},running,${j({ start_time: t0, duration: 1488, distance: 4020, calories: 281, avg_hrm: 148, steps: 3901, timezone: 36 })},${t0}`,
  `1,x,dumbbell_training,${t0 + 9000},dumbbell_training,${j({ start_time: t0 + 9000, duration: 1200, calories: 90, avg_hrm: 0 })},${t0}`,
  `1,x,rowing_machine,${t0 + 18000},rowing,${j({ start_time: t0 + 18000, duration: 600 })},${t0}`,
  `1,x,outdoor_running,${t0 + 30000},running,${j({ start_time: t0 + 30000, duration: 20 })},${t0}`,
  `1,x,outdoor_running,${t0},running,こわれた行,${t0}`,
].join('\r\n');

test('Mi Fitness の CSV を読む', () => {
  const r = L.parseBandCSV(csv);
  assert.equal(r.items.length, 3);
  assert.equal(r.unreadable, 2);
  const [run, gym, row] = r.items;
  assert.deepEqual([run.date, run.type, run.min, run.km, run.kcal, run.hr, run.steps], ['2026-12-20', 'run', 25, 4.02, 281, 148, 3901]);
  assert.deepEqual([gym.type, gym.hr, gym.km], ['gym', undefined, undefined]);
  assert.deepEqual([row.type, L.nameOf(row)], ['other', 'rowing machine']);
});

test('別の CSV は null', () => {
  assert.equal(L.parseBandCSV('Uid,Did,GPX\n1,2,3'), null);
  assert.equal(L.parseBandCSV(''), null);
});

test('取り込みは手入力と重複せず、2回目は増えない', () => {
  const { items } = L.parseBandCSV(csv);
  const s = st([it('2026-12-20', { type: 'run', min: 30, memo: '朝', feel: 2 })]);
  const a = L.mergeBand(s, items);
  assert.deepEqual([a.added, a.merged, a.already], [2, 1, 0]);
  const run = a.state.items[0];
  assert.deepEqual([run.min, run.km, run.memo, run.feel], [25, 4.02, '朝', 2]);
  assert.equal(s.items[0].min, 30, '元の状態は変えない');
  const b = L.mergeBand(a.state, items);
  assert.deepEqual([b.added, b.merged, b.already], [0, 0, 3]);
  const c = L.mergeBand({ ...L.emptyState(), skip: [items[0].mi] }, items);
  assert.deepEqual([c.added, c.already], [2, 1], '消した記録は戻ってこない');
});

test('バックアップは足すだけで消さない', () => {
  const a = it('2026-12-01'), b = it('2026-12-02');
  const r = L.mergeBackup(st([a]), { items: [a, b, { date: 'x' }, null] });
  assert.equal(r.added, 1);
  assert.equal(r.state.items.length, 2);
  assert.equal(L.mergeBackup(L.emptyState(), JSON.parse(JSON.stringify(st([a], 5)))).state.goals[0].days, 5);
});

test('おかしな入力は落とす', () => {
  assert.equal(L.cleanItem({ date: '2026-02-31', min: 10 }), null);
  assert.equal(L.cleanItem({ date: today, min: 0 }), null);
  assert.equal(L.cleanItem({ date: today, min: 10, type: '<b>' }).type, 'other');
});

test('いつもの：回数の多い順', () => {
  const f = L.favourites([it(today), it(today), it(today, { type: 'gym', min: 20 })]);
  assert.deepEqual(f.map(x => [x.type, x.min]), [['walk', 30], ['gym', 20]]);
});

test('ヘルスケアとCSVから同じ運動が来ても1件', () => {
  const { items } = L.parseBandCSV(csv);
  const hk = L.cleanItem({ date: '2026-12-20', type: 'run', min: 25, mi: `${t0 + 40}-health` });
  const a = L.mergeBand(L.emptyState(), items).state;
  assert.equal(L.mergeBand(a, [hk]).already, 1);
  assert.equal(L.newBand(a, [hk]).length, 0);
  assert.equal(L.newBand(a, [{ ...hk, mi: `${t0 + 600}-health` }]).length, 1);
  assert.equal(L.newBand({ ...L.emptyState(), skip: [hk.mi] }, [hk]).length, 0, '消したものは戻さない');
});

test('ウィジェット用のデータ', () => {
  const s = st([it('2026-12-28')], 2);
  const w = L.widgetData(s, [{ date: today, type: 'run', min: 25, mi: '1798500000-health' }], today);
  assert.deepEqual([w.done, w.goal, w.met, w.streak], [2, 2, true, 1]);
  assert.deepEqual(w.days.map(d => d.min), [30, 25, 0, 0, 0, 0, 0]);
  assert.deepEqual([w.days[1].today, w.days[2].future], [true, true]);
  assert.equal(L.widgetData(null, [], today).done, 0);
});

test('日時の書き方いろいろ', () => {
  const want = new Date(2026, 11, 31, 19, 5).getTime();
  for (const s of ['2026/12/31 19:05', '2026/12/31 午後7:05', '2026年12月31日 19:05', '2026年12月31日木曜日 19:05', 'Dec 31, 2026 at 7:05\u202fPM', '31 Dec 2026 at 19:05', 'December 31, 2026 at 7:05 PM', '2026-12-31 19:05:00', '２０２６/12/31 19:05']) assert.equal(L.parseWhen(s), want, s);
  assert.equal(L.parseWhen('2026-12-31T19:05:00+0900'), Date.parse('2026-12-31T19:05:00+09:00'));
  assert.equal(L.parseWhen('2026/12/31 午前12:05'), new Date(2026, 11, 31, 0, 5).getTime());
  assert.ok(Number.isNaN(L.parseWhen('きのう')));
});
test('時間の書き方いろいろ', () => {
  for (const s of ['33分', '33 min', '0:33:00', '33:00', '1980', '1,980 秒', '1980.0 s', '33']) assert.equal(L.parseMinutes(s), 33, s);
  for (const s of ['1時間15分', '1 hr, 15 min', '1:15:00', '75 minutes', '4500 sec']) assert.equal(L.parseMinutes(s), 75, s);
});
test('ショートカットから届いた運動を読む', () => {
  const r = L.parseHealth([
    '種目=Walking\n開始=2026/12/31 7:00\n終了=2026/12/31 7:33\n時間=1980\n距離=2.81 km\nカロリー=140 kcal\n心拍=104 count/min',
    '種目=屋外ランニング\n開始=2026/12/30 18:00\n終了=2026/12/30 18:25\n時間=\n距離=4020 m\nカロリー=\n心拍=',
    '種目=Traditional Strength Training\n開始=Dec 29, 2026 at 8:00 PM\n時間=20 min',
    '種目=Badminton\n開始=2026/12/28 10:00\n終了=2026/12/28 11:15\n時間=75',
    '種目=\n開始=\n終了=',
  ]);
  assert.equal(r.unread, 1);
  assert.deepEqual(r.items.map(i => [i.date, i.type, i.min, i.km, i.kcal, i.hr]), [
    ['2026-12-31', 'walk', 33, 2.81, 140, 104], ['2026-12-30', 'run', 25, 4.02, undefined, undefined],
    ['2026-12-29', 'gym', 20, undefined, undefined, undefined], ['2026-12-28', 'other', 75, undefined, undefined, undefined]]);
  assert.equal(L.parseHealth(r.items.length ? '' : '').items.length, 0);
  assert.equal(L.parseHealth(null).items.length, 0);
});
