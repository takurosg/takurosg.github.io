// 身長・体重・最近の活動から、1日の目安（摂取カロリー・歩数・たんぱく質など）を出す。画面には依存しない。テストは plan.test.mjs。
// どれも健康な大人向けの目安で、治療や食事制限のための数字ではない。
import * as L from './logic.js';
import * as B from './body.js';

const round = (n, step) => Math.round(n / step) * step;
const mean = a => a.reduce((x, y) => x + y, 0) / a.length;

// 記録した中でいちばん新しい体重。書き出しやヘルスケアの分も含め、測った時刻で決める
export function latestWeight(days) {
  let best = null;
  for (const [date, d] of Object.entries(days)) if (d.weight && (!best || date > best.date)) best = { date, kg: d.weight[0] };
  return best;
}
export function weightBefore(days, date, back) { // back 日以上前で、いちばん近い体重
  const limit = L.addDays(date, -back), list = Object.keys(days).filter(k => days[k].weight && k <= limit).sort();
  return list.length ? { date: list.at(-1), kg: days[list.at(-1)].weight[0] } : null;
}

// 基礎代謝：国立健康・栄養研究所の式（日本人のデータから作られたもの）。性別を答えない場合は男女の平均
export const bmr = (kg, cm, age, sex) => (0.0481 * kg + 0.0234 * cm - 0.0138 * age - (sex === 'm' ? 0.4235 : sex === 'f' ? 0.9708 : 0.69715)) * 1000 / 4.186;
// 目標とする BMI の範囲（日本人の食事摂取基準 2025年版）
export const bmiRange = age => (age >= 65 ? [21.5, 24.9] : age >= 50 ? [20, 24.9] : [18.5, 24.9]);

const recent = (days, k, today, n) => { const v = []; for (let i = 1; i <= n; i++) { const x = days[L.addDays(today, -i)]?.[k]; if (x) v.push(x); } return v; };

export function plan(state, body, today) {
  const w = latestWeight(body.days), year = Number(today.slice(0, 4));
  const need = [!state.height && 'height', !w && 'weight', !state.born && 'born', !state.sex && 'sex'].filter(Boolean);
  if (need.length) return { need };
  const age = year - state.born, cm = state.height, kg = w.kg;
  if (age < 18) return { young: true, need: [] };
  const [lo, hi] = bmiRange(age), m2 = (cm / 100) ** 2, bmi = kg / m2;
  const base = bmr(kg, cm, age, state.sex);

  // 1日の消費：直近7日の「運動や動作で使ったカロリー」の平均が3日分以上あれば実測、なければ活動量「低い」の係数 1.50
  // 食べたものの消化に使う分（約1割）を足す
  const act = recent(body.days, 'kcal', today, 7), measured = act.length >= 3, avgAct = measured ? mean(act) : 0;
  const usual = measured ? Math.min(base * 2.5, Math.max(base * 1.3, (base + avgAct) / .9)) : base * 1.5;
  const extra = measured ? Math.max(0, (body.days[today]?.kcal || 0) - avgAct) : 0; // 今日いつもより多く動いた分

  // 低体重なら減量はすすめない。減らす場合も基礎代謝は下回らせない
  const aim = state.aim === 'lose' && bmi < Math.max(lo, 18.5) ? 'keep' : state.aim;
  const shift = aim === 'lose' ? -Math.min(500, usual * .15) : aim === 'gain' ? Math.min(300, usual * .1) : 0;
  const eat = round(Math.max(base, usual + shift + extra), 10);

  // 歩数：国の目安（成人 8,000・65歳以上 6,000）を上限の目標に、いまの平均から少しずつ増やす
  const st = recent(body.days, 'steps', today, 14), avgSteps = st.length >= 3 ? mean(st) : 0, guide = age >= 65 ? 6000 : 8000;
  const steps = !avgSteps ? guide : avgSteps >= guide ? Math.min(12000, round(avgSteps, 500)) : Math.min(guide, Math.max(3000, round(avgSteps + 1000, 500)));
  const stepKm = cm * .45 / 1e5; // 歩幅はおよそ身長の45%
  const burn = steps * stepKm * kg * .5; // 歩いて増える消費は、体重1kg・1kmあたり約0.5kcal

  // たんぱく質：体重1kgあたり 1.0g、運動している週や減量中は 1.2g
  const ws = L.weekStats(state, today), week = ws.by.get(ws.cur), active = (week?.count || 0) + (ws.by.get(L.addDays(ws.cur, -7))?.count || 0) >= 2;
  const per = active || aim === 'lose' ? 1.2 : 1;
  const old = weightBefore(body.days, w.date, 7), before = weightBefore(body.days, w.date, 1);
  return {
    need: [], kg, cm, age, date: w.date, stale: L.daysBetween(w.date, today), bmi: Math.round(bmi * 10) / 10, range: [lo, hi], healthy: [Math.ceil(lo * m2 * 10) / 10, Math.floor(hi * m2 * 10) / 10],
    base: round(base, 10), usual: round(usual, 10), measured, avgAct: round(avgAct, 10), actDays: act.length, extra: round(extra, 10), shift: round(shift, 10), aim, aimHeld: aim !== state.aim, eat, floor: usual + shift + extra < base,
    steps, stepsNow: body.days[today]?.steps || 0, avgSteps: round(avgSteps, 100), guide, stepKm: Math.round(steps * stepKm * 10) / 10, burn: round(burn, 10),
    protein: Math.round(kg * per), per, moveNow: Math.round(week?.min || 0), moveGoal: 60, // 国のガイド：息が弾み汗をかく程度の運動を週60分以上
   
    diff: before && Math.round((kg - before.kg) * 10) / 10, diffFrom: before?.date, weekDiff: old && Math.round((kg - old.kg) * 10) / 10, weekFrom: old?.date,
  };
}
