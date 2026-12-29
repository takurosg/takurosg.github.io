import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from './logic.js';
import * as B from './body.js';
const ms = (d, h, m = 0) => new Date(2026, 11, d, h, m).getTime(), sec = (...a) => ms(...a) / 1000;

const gpx = (n = 361, hr = true, start = ms(28, 7)) => `<?xml version="1.0"?><gpx version="1.1" xmlns:gpxtpx="x"><trk><name>朝</name><type>running</type><trkseg>${Array.from({ length: n }, (_, i) => `<trkpt lat="${35.68 + i * 10 / 111195}" lon="139.76"><ele>${10 + (i % 60 < 30 ? i % 30 : 30 - i % 30)}</ele><time>${new Date(start + i * 4000).toISOString()}</time>${hr ? `<extensions><gpxtpx:TrackPointExtension><gpxtpx:hr>${130 + i % 20}</gpxtpx:hr></gpxtpx:TrackPointExtension></extensions>` : ''}</trkpt>`).join('')}</trkseg></trk></gpx>`;

test('GPXから距離・ラップ・獲得標高を出す', () => {
  const g = B.parseTrack(gpx()), t = B.makeTrack(g.points);
  assert.ok(Math.abs(t.km - 3.6) < .02, t.km);
  assert.deepEqual(t.sp.map(s => s[0]), [1000, 1000, 1000, 600].map((x, i) => (i === 3 ? t.sp[3][0] : x)));
  for (const s of t.sp.slice(0, 3)) assert.ok(Math.abs(s[1] - 400) <= 2, s[1]);
  assert.ok(t.up > 100 && t.up < 200, t.up);
  assert.ok(t.p.length <= 1505); assert.ok(JSON.stringify(t).length < 8000);
  const p = B.trackPoints(t); assert.ok(Math.abs(p.at(-1).m - 3600) < 15); assert.equal(p.at(-1).s, 1440);
  assert.deepEqual(B.cleanBody({ tracks: { a: t } }).tracks.a, t);
});
test('ルートは時刻の合う記録に付き、なければ記録を作る', () => {
  const item = L.cleanItem({ id: 'a', date: '2026-12-28', type: 'run', min: 24, at: ms(28, 7, 2), mi: 'x' });
  const s = { ...L.emptyState(), items: [item, L.cleanItem({ id: 'b', date: '2026-12-28', type: 'gym', min: 24 })] };
  const r = B.attachTrack(s, B.emptyBody(), gpx());
  assert.equal(r.added, false); assert.equal(r.item.id, 'a'); assert.equal(r.item.km, 3.6); assert.ok(r.body.tracks.a && r.body.hrs.a.length > 100);
  assert.equal(r.item.mi, 'x');
  const n = B.attachTrack(L.emptyState(), B.emptyBody(), gpx(361, false));
  assert.equal(n.added, true); assert.equal(n.item.type, 'run'); assert.equal(n.item.min, 24); assert.equal(n.item.hr, undefined);
  assert.equal(B.attachTrack(n.state, n.body, gpx(361, false)).state.items.length, 1);
  assert.equal(B.attachTrack(s, B.emptyBody(), 'a,b'), null);
  assert.equal(B.attachTrack(s, B.emptyBody(), '<gpx><trkpt lat="1" lon="2"/></gpx>').error, 'time');
});
test('TCXも読む', () => {
  const x = `<TrainingCenterDatabase><Activity Sport="Biking">${Array.from({ length: 20 }, (_, i) => `<Trackpoint><Time>${new Date(ms(28, 7) + i * 6000).toISOString()}</Time><Position><LatitudeDegrees>${35 + i * .0005}</LatitudeDegrees><LongitudeDegrees>139</LongitudeDegrees></Position><HeartRateBpm><Value>120</Value></HeartRateBpm></Trackpoint>`).join('')}</Activity></TrainingCenterDatabase>`;
  const r = B.attachTrack(L.emptyState(), B.emptyBody(), x); assert.equal(r.item.type, 'bike'); assert.equal(r.item.hr, 120);
});
test('Xiaomiの書き出しを1日ごとにまとめる', () => {
  const row = (sid, key, t, v) => `1,${sid},${key},${t},"${JSON.stringify(v).replace(/"/g, '""')}",${t}`;
  const csv = ['Uid,Sid,Key,Time,Value,UpdateTime', row('band', 'heart_rate', sec(28, 7, 5), { time: sec(28, 7, 5), bpm: 60 }), row('band', 'heart_rate', sec(28, 7, 20), { bpm: 80 }), row('band', 'single_heart_rate', sec(28, 7, 40), { bpm: 90 }),
    row('band', 'steps', sec(28, 9), { steps: 3000 }), row('band', 'steps', sec(28, 10), { steps: 2000 }), row('phone', 'steps', sec(28, 10), { steps: 4000 }), row('band', 'spo2', sec(28, 3), { spo2: 97 }),
    row('band', 'sleep', sec(28, 6), { bedtime: sec(27, 23), wake_up_time: sec(28, 6), sleep_deep_duration: 90, sleep_light_duration: 220, sleep_rem_duration: 80, sleep_awake_duration: 30 }), row('band', 'x', 5, {}), 'こわれた行'].join('\n');
  const r = B.parseFitnessCSV(csv), d = r.days['2026-12-28'];
  assert.deepEqual(d.hr, { 14: [60, 80, 70, 2], 15: [90, 90, 90, 1] });
  assert.equal(d.steps, 5000); assert.equal(d.spo2[2], 97); assert.deepEqual([d.sleep.min, d.sleep.deep, d.sleep.awake], [390, 90, 30]);
  assert.equal(B.parseFitnessCSV('Uid,Sid,Key,Time,Category,Value,UpdateTime\n'), null);
  const once = B.mergeDays({}, r.days); assert.deepEqual(B.mergeDays(once, r.days), once);
  assert.deepEqual(B.cleanBody({ days: once }).days, once);
});
test('ショートカットから届いた値を読む', () => {
  const text = `種目=Walking\n開始=2026/12/28 7:00\n終了=2026/12/28 7:30\n時間=1800\n歩数の日時=2026/12/27 0:00\n2026/12/28 0:00\n歩数の値=8,120 歩\n6400\n消費の日時=2026/12/28 0:00\n消費の値=312.5 kcal\n心拍の日時=2026/12/28 7:01\n2026/12/28 7:10\n2026/12/28 7:20\n2026/12/28 7:29\n心拍の値=98 count/min\n104\n110\n101 拍/分\n睡眠の開始=2026/12/27 23:30\n2026/12/28 1:00\n2026/12/28 2:00\n2026/12/28 6:00\n睡眠の終了=2026/12/28 1:00\n2026/12/28 2:00\n2026/12/28 6:00\n2026/12/28 6:10\n睡眠の値=コア\n深い\nREM\nAwake\n安静時心拍の日時=\n安静時心拍の値=`;
  const w = L.parseHealth(B.beforeSamples(text)); assert.equal(w.items.length, 1); assert.equal(w.unread, 0);
  const r = B.parseSamples(text), d = r.days['2026-12-28'];
  assert.deepEqual(r.bad, []); assert.equal(r.days['2026-12-27'].steps, 8120); assert.equal(d.steps, 6400); assert.equal(d.kcal, 313);
  assert.deepEqual([d.sleep.min, d.sleep.deep, d.sleep.light, d.sleep.rem, d.sleep.awake], [390, 60, 90, 240, 10]);
  assert.deepEqual(Object.values(B.workoutHr(w.items, r.hr))[0], [60, 98, 600, 104, 1200, 110, 1740, 101]);
  assert.deepEqual(B.parseSamples('歩数の日時=2026/12/27 0:00\n歩数の値=1\n2').bad, ['歩数']);
  assert.equal(B.parseSamples('なにもない').used, 0);
});
test('いつもの範囲と心拍ゾーン', () => {
  const days = {}; for (let i = 1; i <= 28; i++) days[L.addDays('2026-12-29', -i)] = { steps: i * 100 };
  const u = B.usual(days, 'steps', '2026-12-29'); assert.deepEqual([u.lo, u.hi, u.mid], [370, 2530, 1450]);
  assert.equal(B.usual({}, 'steps', '2026-12-29'), null);
  assert.deepEqual(B.zones([0, 100, 60, 130, 120, 175], 180, 180), [60, 0, 60, 0, 60]);
});
test('こわれた保存データで止まらない', () => {
  for (const x of [null, 5, [], { days: { a: 1, '2026-12-01': { hr: { 99: [1] }, steps: 'x' } }, tracks: { q: { p: [1] } }, hrs: { z: ['a'] } }]) assert.deepEqual(B.cleanBody(x), B.emptyBody());
});

test('手入力にバンドの値を重ねた記録にも、運動中の心拍が付く', () => {
  const manual = L.cleanItem({ id: 'm', date: '2026-12-28', type: 'walk', min: 30, at: ms(28, 21) });
  const s = L.mergeBand({ ...L.emptyState(), items: [manual] }, [L.cleanItem({ date: '2026-12-28', type: 'walk', min: 31, at: ms(28, 7), mi: `${sec(28, 7)}-health` })]).state;
  assert.equal(s.items.length, 1); assert.equal(L.startedAt(s.items[0]), ms(28, 7));
  assert.equal(B.workoutHr(s.items, Array.from({ length: 10 }, (_, i) => [ms(28, 7, i * 3), 100])).m.length, 20);
});
