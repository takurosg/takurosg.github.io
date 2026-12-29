// 「今日の目安」の見た目。HTML の文字列を返すだけ。
import * as L from './logic.js';
import * as P from './plan.js';

const n = v => L.fmt(v, 0);
const md = s => { const d = L.toDate(s); return `${d.getMonth() + 1}/${d.getDate()}`; };
const ago = d => (d === 0 ? '今日' : d === 1 ? '昨日' : `${d}日前`);
const signed = v => `${v > 0 ? '+' : v < 0 ? '−' : '±'}${L.fmt(Math.abs(v))}`;
const bar = (name, now, goal, unit, tone) => `<div class="goalbar t-${tone}"><span>${name}</span><span class="nums2"><b>${n(now)}</b> / ${n(goal)}${unit}</span><span class="bar"><i class="${now >= goal ? 'done' : ''}" style="--w:${Math.min(100, now / goal * 100)}%"></i></span></div>`;
export const AIMS = { keep: '保つ', lose: '減らす', gain: '増やす' };

export function card(state, body, today) {
  const p = P.plan(state, body, today);
  if (p.young) return '';
  if (p.need.length) return `<section><h2>今日の目安</h2><div class="plan setup"><p>${p.need.length === 1 && p.need[0] === 'weight' ? '体重を記録すると' : '身長と体重を入れると'}、あなたに合った摂取カロリーと歩数が出ます。体重を記録するたびに変わります。</p><button class="main" data-act="me">${p.need.length === 4 ? '身長と体重を入れる' : '残りを入れる'}</button></div></section>`;
  return `<section><h2>今日の目安</h2><div class="plan">
    <button class="planmain" data-act="plan" aria-label="目安の内訳を見る"><span class="cap">摂取カロリー<em>内訳を見る ›</em></span><span class="big">${n(p.eat)}<small>kcal</small></span>${p.extra ? `<span class="cmp">今日は多めに動いた分、+${n(p.extra)} しています</span>` : ''}</button>
    ${bar('歩数', p.stepsNow, p.steps, '歩', 'steps')}${bar('今週の運動', p.moveNow, p.moveGoal, '分', 'move')}
    <div class="weighrow"><span>体重 <b>${L.fmt(p.kg)}</b>kg<small>${ago(p.stale)}</small></span><button class="sub" data-act="weigh">体重を記録</button></div></div>
    ${p.stale >= 14 ? `<p class="note">${p.stale}日前の体重で計算しています。測り直すと目安も新しくなります。</p>` : ''}</section>`;
}

export function detail(state, body, today) {
  const p = P.plan(state, body, today);
  if (p.need?.length) return `<section><p>足りない項目を入れると、目安が出ます。</p><div class="row"><button class="main" data-act="me">入力する</button></div></section>`;
  if (p.young) return '<section><p>この計算は18歳以上の大人向けです。</p></section>';
  const row = (a, b, c = '') => `<div class="${c}"><dt>${a}</dt><dd>${b}</dd></div>`, [lo, hi] = p.range, pos = v => Math.max(0, Math.min(100, (v - 15) / 20 * 100));
  return `<section><div class="seg fill" role="group" aria-label="体重の目的">${Object.entries(AIMS).map(([k, v]) => `<button data-aim="${k}" aria-pressed="${k === state.aim}">${v}</button>`).join('')}</div>
    ${p.aimHeld ? `<p class="note">いまの BMI は ${p.bmi} で、目標の範囲より低めです。減らす計算はせず、保つ目安を出しています。</p>` : ''}</section>
  <section><h2>摂取カロリー</h2><p class="planbig"><span class="big">${n(p.eat)}<small>kcal</small></span></p>
    <dl class="facts">${row('何もしなくても使う分（基礎代謝）', `${n(p.base)} kcal`)}${row(p.measured ? `ふだんの1日の消費（直近${p.actDays}日から）` : 'ふだんの1日の消費（活動少なめと仮定）', `${n(p.usual)} kcal`)}${p.shift ? row(p.aim === 'lose' ? 'ゆっくり減らす分' : 'ゆっくり増やす分', `${signed(p.shift)} kcal`) : ''}${p.extra ? row('今日いつもより動いた分', `+${n(p.extra)} kcal`) : ''}${row('今日の目安', `${n(p.eat)} kcal`, 'sum')}</dl>
    ${p.floor ? '<p class="note">基礎代謝より少なくならないように止めています。</p>' : ''}${p.measured ? '' : '<p class="note">消費カロリーのデータが3日分たまると、あなたの実際の活動量で計算します。</p>'}</section>
  <section class="t-steps"><h2>歩数</h2><p class="planbig"><span class="big">${n(p.steps)}<small>歩</small></span></p>
    <p>${p.avgSteps ? (p.avgSteps >= p.guide ? `いまの平均は約${n(p.avgSteps)}歩。このペースを保つ目安です。` : `いまの平均は約${n(p.avgSteps)}歩。${n(p.guide)}歩に向けて、少しずつ増やす目安です。`) : `大人の目安とされる${n(p.guide)}歩です。歩数がたまると、あなたの平均に合わせて変わります。`}</p>
    <p class="note">いまの身長と体重だと、約${L.fmt(p.stepKm)}km・${n(p.burn)}kcal にあたります。</p></section>
  <section><h2>たんぱく質と運動</h2><dl class="facts">${row(`たんぱく質（体重1kgあたり${p.per}g）`, `${p.protein} g`)}${row('今週の運動', `${n(p.moveNow)} / ${p.moveGoal} 分`)}</dl><p class="note">${p.per > 1 ? '運動や減量をしている時期なので、多めにしています。' : '運動を続けると、1kgあたり1.2gに増えます。'}運動は、息が弾んで汗をかくくらいのものを週${p.moveGoal}分以上が目安です。</p></section>
  <section><h2>体重と BMI</h2><p class="planbig"><span class="big">${L.fmt(p.kg)}<small>kg</small></span><span class="sub2">${md(p.date)}に記録${p.weekFrom ? `・${md(p.weekFrom)}から ${signed(p.weekDiff)}kg` : p.diffFrom ? `・${md(p.diffFrom)}から ${signed(p.diff)}kg` : ''}</span></p>
    <div class="bmi" role="img" aria-label="BMI ${p.bmi}。目標の範囲は${lo}から${hi}"><i style="left:${pos(lo)}%;width:${pos(hi) - pos(lo)}%"></i><u style="left:${pos(p.bmi)}%"></u></div>
    <dl class="facts">${row('BMI', p.bmi)}${row(`目標の範囲（${p.age}歳）`, `${lo}〜${hi}`)}${row(`${L.fmt(p.cm)}cm での体重の範囲`, `${L.fmt(p.healthy[0])}〜${L.fmt(p.healthy[1])} kg`)}</dl>
    <div class="row"><button class="main" data-act="weigh">体重を記録</button><button class="sub" data-vital="weight">推移を見る</button></div></section>
  <section><details><summary>計算のしかた</summary><ul class="how"><li>基礎代謝は、国立健康・栄養研究所が日本人のデータから作った式で出しています。</li><li>ふだんの消費は、基礎代謝に、活動で使ったカロリーの平均と消化に使う分（約1割）を足したものです。</li><li>「減らす」は消費の15%（最大500kcal）を引き、「増やす」は10%（最大300kcal）を足します。</li><li>BMI の範囲は、日本人の食事摂取基準（2025年版）のものです。</li><li>歩数（成人8,000歩、65歳以上6,000歩）と運動時間は、厚生労働省の「身体活動・運動ガイド2023」のものです。</li></ul></details>
    <p class="note">健康な大人向けの目安で、個人差があります。妊娠中・授乳中の方、持病や食事の制限がある方は、医師や管理栄養士の指示を優先してください。</p>
    <div class="row"><button class="sub" data-act="me">身長などを直す</button></div></section>`;
}
