import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from './logic.js';
import * as B from './body.js';
import * as P from './plan.js';
const T = '2026-12-29', at = d => L.toDate(d).getTime();
const me = { ...L.emptyState(), height: 170, sex: 'm', born: 1996 };
const days = (o = {}) => ({ ...B.emptyBody(), days: o });
const wt = (kg, d = T) => ({ weight: [kg, at(d)] });
const fill = (k, v, n = 7) => Object.fromEntries(Array.from({ length: n }, (_, i) => [L.addDays(T, -i - 1), { [k]: v }]));

test('基礎代謝は公表されている計算例と合う', () => {
  assert.equal(Math.round(P.bmr(70, 170, 30, 'm')), 1555);
  assert.ok(P.bmr(70, 170, 30, 'x') < P.bmr(70, 170, 30, 'm') && P.bmr(70, 170, 30, 'x') > P.bmr(70, 170, 30, 'f'));
});
test('足りない項目を知らせ、18歳未満には出さない', () => {
  assert.deepEqual(P.plan(L.emptyState(), days(), T).need, ['height', 'weight', 'born', 'sex']);
  assert.equal(P.plan({ ...me, born: 2010 }, days({ [T]: wt(50) }), T).young, true);
});
test('いちばん新しい体重で変わる', () => {
  const a = P.plan(me, days({ '2026-12-01': wt(80, '2026-12-01') }), T), b = P.plan(me, days({ '2026-12-01': wt(80, '2026-12-01'), '2026-12-28': wt(70, '2026-12-28') }), T);
  assert.equal(b.kg, 70); assert.ok(a.eat > b.eat); assert.ok(a.burn > b.burn); assert.ok(a.protein > b.protein); assert.equal(b.weekDiff, -10); assert.equal(b.stale, 1);
  assert.equal(b.eat, 2330); assert.equal(b.bmi, 24.2);
});
test('最近の活動と今日の活動で変わる', () => {
  const lazy = P.plan(me, days({ ...fill('kcal', 250), [T]: wt(70) }), T), busy = P.plan(me, days({ ...fill('kcal', 700), [T]: wt(70) }), T);
  assert.ok(lazy.measured && busy.eat > lazy.eat + 400);
  assert.equal(P.plan(me, days({ ...fill('kcal', 250), [T]: { ...wt(70), kcal: 550 } }), T).eat, lazy.eat + 300);
  assert.equal(P.plan(me, days({ ...fill('kcal', 250, 2), [T]: wt(70) }), T).measured, false);
});
test('減量でも基礎代謝を下回らず、低体重では減らさない', () => {
  const p = P.plan({ ...me, aim: 'lose' }, days({ ...fill('kcal', 60), [T]: wt(70) }), T); assert.ok(p.eat >= p.base); assert.ok(p.shift < 0);
  const thin = P.plan({ ...me, aim: 'lose' }, days({ [T]: wt(50) }), T); assert.equal(thin.aim, 'keep'); assert.equal(thin.aimHeld, true); assert.equal(thin.shift, 0);
});
test('歩数はいまの平均から少しずつ増やす', () => {
  const s = v => P.plan(me, days({ ...fill('steps', v), [T]: wt(70) }), T).steps;
  assert.deepEqual([1000, 4200, 7600, 9300, 20000].map(s), [3000, 5000, 8000, 9500, 12000]);
  assert.equal(P.plan(me, days({ [T]: wt(70) }), T).steps, 8000);
  assert.equal(P.plan({ ...me, born: 1950 }, days({ [T]: wt(60) }), T).steps, 6000);
});
test('体重の取り込みは、測った時刻の新しい方を残す', () => {
  const a = { [T]: { weight: [70, at(T) + 5000] } }; assert.equal(B.mergeDays(a, { [T]: { weight: [71, at(T)] } })[T].weight[0], 70);
  const r = B.parseSamples('体重の日時=2026/12/28 7:00\n2026/12/28 21:00\n体重の値=70.4 kg\n155 lb'); assert.deepEqual(r.days['2026-12-28'].weight[0], 70.3);
  assert.equal(B.toDays({ weight: [[at(T), 65.25]] })[T].weight[0], 65.3);
  const s = L.cleanState({ height: 170.25, sex: 'q', aim: 'x' }); assert.deepEqual([s.height, s.sex, s.aim], [170.3, '', 'keep']);
});
