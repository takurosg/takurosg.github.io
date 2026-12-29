import * as L from './logic.js';

const KEY = 'fit.v1';
// iPhone アプリ（ios/）や Scriptable（scriptable/main.src.js）の中で動いているときだけ存在する。保存先はそちらのファイルになる
const host = window.__host || null;
const viaShortcut = host?.kind === 'scriptable';
const $ = s => document.querySelector(s);
const esc = v => String(v).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const today = () => L.ymd(new Date());
const DOW = ['月', '火', '水', '木', '金', '土', '日'];
const dow = s => DOW[(L.toDate(s).getDay() + 6) % 7];
const md = s => { const d = L.toDate(s); return `${d.getMonth() + 1}/${d.getDate()}`; };
const N = v => `<b class="n">${v}</b>`;

/* ---------- 保存 ---------- */

let state = load();
function load() {
  if (host) return L.cleanState(host.state);
  let raw = null;
  try { raw = localStorage.getItem(KEY); } catch { return L.emptyState(); }
  if (!raw) return L.emptyState();
  try { return L.cleanState(JSON.parse(raw)); } catch {
    try { localStorage.setItem(KEY + '.broken', raw); } catch { /* 退避できなくても続ける */ }
    return L.emptyState();
  }
}
function commit(next) {
  if (host) { host.post('save', JSON.stringify(next)); state = next; return true; }
  try { localStorage.setItem(KEY, JSON.stringify(next)); } catch {
    toast('保存できませんでした。端末の空き容量やプライベートモードを確認してください');
    return false;
  }
  state = next;
  navigator.storage?.persist?.().catch(() => {});
  return true;
}

/* ---------- 部品 ---------- */

const lanes = `<svg class="lanes" viewBox="0 0 400 360" preserveAspectRatio="xMaxYMin slice" aria-hidden="true">${[70, 116, 162, 208, 254, 300].map(r => `<path d="M${400 - r * .55} -10V${60}A${r} ${r} 0 0 0 ${400 - r * .55 + r} ${60 + r}H420"/>`).join('')}</svg>`;
const slim = title => `<div class="track slim">${lanes}<h1>${title}</h1></div>`;

function weekPills(ws) {
  const t = today();
  const min = {};
  for (const i of state.items) min[i.date] = (min[i.date] || 0) + i.min;
  const lis = DOW.map((d, k) => {
    const date = L.addDays(ws.cur, k), m = min[date];
    const cls = date === t ? 'today' : date > t ? 'future' : '';
    const label = `${d}曜 ${m ? `${m}分` : date > t ? 'これから' : '記録なし'}`;
    return `<li class="${cls}" aria-label="${label}"><div class="pill" aria-hidden="true">${m ? `<i style="--h:${Math.min(100, m / 60 * 100)}%">${m}</i>` : ''}</div><span aria-hidden="true">${date === t ? '今日' : d}</span></li>`;
  }).join('');
  return `<ul class="week ${ws.met ? 'met' : ''}">${lis}</ul>`;
}

function itemRow(i) {
  const pace = i.type === 'run' && i.km ? i.min / i.km : 0;
  const det = [
    i.km && `${L.fmt(i.km, 2)}km`,
    pace && pace < 30 && `${Math.floor(pace)}分${String(Math.floor(pace % 1 * 60)).padStart(2, '0')}秒/km`,
    i.kcal && `${L.fmt(i.kcal)}kcal`, i.hr && `平均${i.hr}bpm`, i.steps && `${L.fmt(i.steps)}歩`,
    ['', '楽だった', 'ちょうどいい', 'きつかった'][i.feel || 0], i.memo && esc(i.memo),
  ].filter(Boolean).join('・');
  return `<li><button data-edit="${esc(i.id)}"><time datetime="${i.date}">${md(i.date)}<small>${dow(i.date)}曜</small></time><span><strong>${esc(L.nameOf(i))}</strong>${det ? `<span class="det">${det}</span>` : ''}</span><span class="min"><b>${i.min}</b> 分</span></button></li>`;
}
const byNew = (a, b) => (a.date === b.date ? b.at - a.at : a.date < b.date ? 1 : -1);
const list = items => `<ul class="list">${[...items].sort(byNew).map(itemRow).join('')}</ul>`;

/* ---------- ホーム ---------- */

const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
let installPrompt = null;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); installPrompt = e; render(); });

function installCard() {
  if (host) return host.linked ? '' : `<div class="install"><h2>運動を自動で記録する</h2><p>iPhone の「ヘルスケア」と連携すると、バンドで測った運動が${viaShortcut ? '自動で' : 'アプリを開くたびに'}入ります。</p><button class="main" data-act="health">${viaShortcut ? '設定の手順を見る' : 'ヘルスケアと連携'}</button></div>`;
  if (standalone) return '';
  if (installPrompt) return `<div class="install"><h2>ホーム画面に置くと、アプリとして開けます</h2><button class="main" data-act="install">ホーム画面に追加</button></div>`;
  if (ios) return `<div class="install"><h2>使い始める前に、ホーム画面へ追加</h2><p>Safari の共有ボタン（見当たらなければ「…」の中）を押し、「ホーム画面に追加」を選びます。Safari で付けた記録は、追加したアプリには引き継がれません。</p></div>`;
  return '';
}

function home() {
  const ws = L.weekStats(state, today());
  const favs = L.favourites(state.items);
  const near = L.milestones(state, today()).filter(m => m.next && m.value > 0)
    .sort((a, b) => b.value / b.next - a.value / a.next).slice(0, 2);
  const unsaved = state.items.length - state.backupCount;
  return `<div class="track">${lanes}
    <h1>今週動いた日</h1>
    <p class="score"><b>${ws.done}</b><span>/ <b>${ws.goal}</b> 日</span></p>
    <p class="say">${L.sayWeek(state, ws, today())}</p>
    ${weekPills(ws)}<p class="unit">数字は分。60分で満タン</p>
  </div>
  ${installCard()}
  ${favs.length ? `<section><h2>いつものを1タップで記録</h2><div class="quick">${favs.map((f, k) => `<button data-fav="${k}"><span>${esc(L.nameOf(f))}</span><span><b>${f.min}</b> <small>分</small></span></button>`).join('')}</div></section>`
    : `<section><h2>週に何日、動きたい？</h2>${goalPicker(ws.goal)}<p class="note">少なめがおすすめです。毎日でなくても、週の目標を守れば「連続」は続きます。</p><div class="row"><button class="main" data-act="add">最初の1回を記録する</button></div></section>`}
  ${near.length ? `<section><h2>もうすぐ届く節目</h2><ul class="next">${near.map(m => `<li><div><span>${m.name}${L.stepLabel(m.id, m.next) ? `：${L.stepLabel(m.id, m.next)}` : ''}</span><small>${N(L.fmt(m.value))} / ${L.fmt(m.next)}${m.unit}</small></div><span class="bar"><i style="--w:${m.value / m.next * 100}%"></i></span></li>`).join('')}</ul></section>` : ''}
  ${unsaved >= 20 ? `<section><h2>記録のバックアップ</h2><p class="note">記録はこのスマホの中だけにあります。前回から${unsaved}件増えました。</p><div class="row"><button class="sub" data-act="backup">バックアップを書き出す</button></div></section>` : ''}
  ${state.items.length ? `<section><h2>最近の記録</h2>${list([...state.items].sort(byNew).slice(0, 4))}</section>` : ''}`;
}

/* ---------- 履歴 ---------- */

let month = today().slice(0, 7), picked = null;
function log() {
  const t = today(), first = `${month}-01`;
  const [y, m] = month.split('-').map(Number);
  const days = new Date(y, m, 0).getDate();
  const items = state.items.filter(i => i.date.startsWith(month));
  const on = new Set(items.map(i => i.date));
  const blanks = L.daysBetween(L.weekStart(first), first);
  const cells = Array.from({ length: days }, (_, k) => {
    const date = `${month}-${String(k + 1).padStart(2, '0')}`;
    const cls = [on.has(date) && 'on', date === t && 'today', date === picked && 'sel'].filter(Boolean).join(' ');
    return `<button class="${cls}" data-day="${date}" ${date > t && !on.has(date) ? 'disabled' : ''} aria-label="${m}月${k + 1}日${on.has(date) ? ' 記録あり' : ''}" aria-pressed="${date === picked}">${k + 1}</button>`;
  }).join('');
  const shown = picked ? items.filter(i => i.date === picked) : items;
  const sum = L.totals(items);
  return `${slim('履歴')}<section>
    <div class="month"><button data-month="-1" aria-label="前の月">‹</button><h2>${y}年${m}月</h2><button data-month="1" aria-label="次の月" ${month >= t.slice(0, 7) ? 'disabled' : ''}>›</button></div>
    <div class="cal">${DOW.map(d => `<span>${d}</span>`).join('')}${'<span></span>'.repeat(blanks)}${cells}</div>
  </section>
  <section><h2>${picked ? `${md(picked)}（${dow(picked)}）の記録` : 'この月の記録'}</h2>
    ${!picked && items.length ? `<p class="note" style="margin:0 0 10px">${on.size}日・${sum.count}回・${L.fmt(sum.min)}分${sum.km ? `・${L.fmt(sum.km)}km` : ''}</p>` : ''}
    ${shown.length ? list(shown) : `<p class="empty">${picked ? 'この日の記録はまだありません。' : 'この月の記録はまだありません。'}</p>`}
    ${picked ? '<div class="row"><button class="sub" data-act="add-day">この日に追加する</button><button class="plain" data-act="unpick">月全体を見る</button></div>' : ''}
  </section>`;
}

/* ---------- 成長 ---------- */

const METRICS = { days: ['日数', '日'], min: ['時間', '分'], km: ['距離', 'km'] };
let metric = 'days', pickedWeek = 11;
function grow() {
  const t = today(), ws = L.weekStats(state, t), sum = L.totals(state.items);
  const weeks = Array.from({ length: 12 }, (_, k) => {
    const w = L.addDays(ws.cur, (k - 11) * 7), b = ws.by.get(w), goal = L.goalFor(state.goals, w);
    return { w, goal, days: b?.days.size || 0, min: b?.min || 0, km: b?.km || 0, count: b?.count || 0 };
  });
  const top = metric === 'days' ? 7 : Math.max(1, ...weeks.map(w => w[metric]));
  const p = weeks[pickedWeek], [, unit] = METRICS[metric];
  const range = w => `${md(w)}〜${md(L.addDays(w, 6))}`;
  const best = L.TYPES.map(type => {
    const own = state.items.filter(i => i.type === type.id);
    return own.length && { name: type.name, n: own.length, min: Math.max(...own.map(i => i.min)), km: Math.max(0, ...own.map(i => i.km || 0)) };
  }).filter(Boolean).sort((a, b) => b.n - a.n);
  const ms = L.milestones(state, t);
  const bib = (m, step, yet) => {
    const s = L.fmt(step);
    return `<li class="${yet ? 'yet' : ''}"><b class="${s.length > 4 ? 'long' : ''}">${s}</b>${m.unit}${yet ? '<span>つぎ</span>' : ''}</li>`;
  };
  if (!state.items.length) return `${slim('成長')}<section><p class="empty">1回記録すると、ここに積み重ねが見えてきます。</p><button class="main" data-act="add">記録する</button></section>`;
  return `${slim('成長')}
  <section><h2>これまでの積み重ね</h2><dl class="nums">
    <div><dt>記録した回数</dt><dd><b>${L.fmt(sum.count)}</b> 回</dd></div>
    <div><dt>動いた時間</dt><dd><b>${L.fmt(sum.hours)}</b> 時間</dd></div>
    <div><dt>目標を守れた週</dt><dd><b>${ws.total}</b> 週</dd></div>
    <div><dt>最長の連続</dt><dd><b>${ws.best}</b> 週</dd></div>
  </dl></section>
  <section><h2>この12週間</h2>
    <div class="seg" role="group" aria-label="グラフの種類">${Object.entries(METRICS).map(([k, v]) => `<button data-metric="${k}" aria-pressed="${k === metric}">${v[0]}</button>`).join('')}</div>
    <p class="read" aria-live="polite">${range(p.w)}　${N(L.fmt(p[metric]))} ${unit}${metric === 'days' ? `（目標${p.goal}日）` : ''}</p>
    <div class="chart">${weeks.map((w, k) => `<button data-week="${k}" aria-pressed="${k === pickedWeek}" class="${metric !== 'days' || w.days >= w.goal ? 'hit' : ''}" aria-label="${range(w.w)} ${L.fmt(w[metric])}${unit}"><i style="--h:${w[metric] / top * 100}%"></i>${metric === 'days' ? `<u style="--g:${w.goal / 7 * 100}%"></u>` : ''}</button>`).join('')}</div>
    <div class="axis" aria-hidden="true">${weeks.map((w, k) => `<span>${k % 4 === 0 ? md(w.w) : ''}</span>`).join('')}</div>
    ${metric === 'days' ? '<ul class="keys"><li><i></i>目標を守れた週</li><li><i class="off"></i>届かなかった週</li><li><i class="goal"></i>その週の目標</li></ul>' : ''}
    <details><summary>表で見る</summary><table><thead><tr><th>週</th><th>日数</th><th>分</th><th>km</th></tr></thead><tbody>${[...weeks].reverse().map(w => `<tr><th>${range(w.w)}</th><td>${w.days}</td><td>${L.fmt(w.min)}</td><td>${L.fmt(w.km)}</td></tr>`).join('')}</tbody></table></details>
  </section>
  <section><h2>自己ベスト</h2><table><thead><tr><th>種目</th><th>回数</th><th>最長時間</th><th>最長距離</th></tr></thead><tbody>${best.map(b => `<tr><th>${b.name}</th><td>${b.n}回</td><td>${b.min}分</td><td>${b.km ? `${L.fmt(b.km, 2)}km` : '–'}</td></tr>`).join('')}</tbody></table></section>
  <section><h2>手に入れた節目</h2>${ms.map(m => `<h3>${m.name}</h3><ul class="bibs">${m.reached.slice(-3).map(s => bib(m, s)).join('')}${m.next ? bib(m, m.next, true) : ''}</ul>`).join('')}</section>`;
}

/* ---------- 設定 ---------- */

const goalPicker = goal => `<fieldset class="days"><legend>週の目標（日）</legend>${[1, 2, 3, 4, 5, 6, 7].map(d => `<label><input type="radio" name="goal" value="${d}" ${d === goal ? 'checked' : ''} aria-label="週${d}日"><span>${d}</span></label>`).join('')}</fieldset>`;

function settings() {
  const goal = L.goalFor(state.goals, L.weekStart(today()));
  const last = state.backupAt ? `最後の書き出し：${new Date(state.backupAt).toLocaleDateString('ja-JP')}` : 'まだ書き出していません。';
  return `${slim('設定')}
  <section><h2>目標</h2>${goalPicker(goal)}<p class="note">変更は今週から効きます。過去の週の達成はそのまま残ります。</p></section>
  ${host ? `<section><h2>ヘルスケアとの連携</h2>
    <p>${host.linked ? (viaShortcut ? 'ショートカットが動くたびに、新しい運動を取り込みます。' : 'アプリを開くたびに、新しい運動を自動で取り込みます。') : 'バンドで測った運動を、iPhone の「ヘルスケア」経由で自動で記録します。'}</p>
    <div class="row"><button class="main" data-act="health">${host.linked ? '今すぐ取り込む' : viaShortcut ? '設定の手順を見る' : 'ヘルスケアと連携'}</button></div>
    ${host.last ? `<p class="note">最後に届いたのは${esc(host.last.when)}、${host.last.count}件${host.last.unread ? `（読めなかったもの${host.last.unread}件）` : ''}。</p>${host.last.unread || !host.last.count ? `<details><summary>届いた内容を見る</summary><p style="white-space:pre-wrap;overflow-wrap:anywhere">${esc(host.last.sample || '（空でした）')}</p></details>` : ''}` : ''}
    <details><summary>運動が入ってこないとき</summary><ol>
      <li>Mi Fitness の「プロフィール」→「第三者データ」で、ヘルスケアへの共有をオンにする</li>
      <li>Mi Fitness を開いて、バンドの同期が終わるまで待つ</li>
      <li>iPhone の「ヘルスケア」アプリ右上の自分のアイコン →「アプリ」→「つづく」で、すべてオンになっているか確かめる</li>
    </ol></details></section>` : ''}
  <section><h2>${host ? 'ファイルから取り込む' : 'Xiaomi Smart Band の記録を取り込む'}</h2>
    <p>Mi Fitness から書き出したファイルを選ぶと、ワークアウトの時間・距離・消費カロリー・平均心拍がまとめて入ります。</p>
    <div class="row"><button class="main" data-act="import">ファイルを選ぶ</button></div>
    <p class="note">同じ日・同じ種目の手入力があれば、重複させずに数値だけバンドの値に置き換えます。何度取り込んでも二重にはなりません。</p>
    <details><summary>ファイルの用意のしかた</summary><ol>
      <li>Mi Fitness アプリで、クラウド同期をオンにしておく</li>
      <li>ブラウザで account.xiaomi.com にログインし、「プライバシー」→「データを管理」→「Mi Fitness」のダウンロードを選ぶ</li>
      <li>届いたメールからファイルをダウンロードし、メールに書かれたパスワードで解凍する</li>
      <li>名前が <strong>hlth_center_sport_record.csv</strong> で終わるファイルを、上のボタンから選ぶ</li>
    </ol><p class="note">画面の文言は変わることがあります。メールは数分で届くことが多いですが、混み具合によります。</p></details>
  </section>
  <section><h2>バックアップ</h2>
    <p>記録はこのスマホの中だけにあります。機種変更やデータ消去に備えて、ときどき書き出してください。</p>
    <div class="row"><button class="sub" data-act="backup">書き出す</button><button class="sub" data-act="import">読み込む</button></div>
    <p class="note">${last}読み込みは、今ある記録を消さずに足りない分だけ追加します。</p></section>
  <section><h2>すべて消す</h2><div class="row"><button class="plain danger" data-act="wipe">このスマホの記録をすべて消す</button></div></section>`;
}

/* ---------- 描画 ---------- */

const VIEWS = { home, log, grow, set: settings };
let view = 'home';
function render(top) {
  $('#view').innerHTML = VIEWS[view]();
  for (const b of document.querySelectorAll('[data-go]')) b.dataset.go === view ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current');
  if (top) { scrollTo(0, 0); $('#view').focus({ preventScroll: true }); }
}
let toastTimer;
function toast(msg, action, run) {
  const el = $('#toast');
  el.textContent = msg;
  if (action) { const b = document.createElement('button'); b.textContent = action; b.onclick = () => { el.hidden = true; run(); }; el.append(b); }
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, action ? 7000 : 5000);
}

/* ---------- 入力 ---------- */

let editing = null, minTouched = false;
$('#f-types').insertAdjacentHTML('beforeend', L.TYPES.map(t => `<label><input type="radio" name="type" value="${t.id}"><span>${t.name}</span></label>`).join(''));
const field = k => $(`#f-${k}`);
const setMin = v => { field('min').value = v; field('min').style.width = `${Math.max(1, String(v).length) * .5 + .06}em`; };
const chosen = n => document.querySelector(`#form [name=${n}]:checked`)?.value;
const lastOf = type => state.items.filter(i => !type || i.type === type).sort((a, b) => b.at - a.at)[0];

function syncType() {
  const t = L.typeOf(chosen('type'));
  field('name-row').hidden = t.id !== 'other';
  field('km-row').hidden = !t.dist;
  if (!minTouched) setMin(lastOf(t.id)?.min || 30);
}
function openForm(item, date) {
  editing = item || null;
  minTouched = !!item;
  $('#form').reset();
  const type = item?.type || lastOf()?.type || 'walk';
  document.querySelector(`#form [name=type][value=${type}]`).checked = true;
  if (item?.feel) document.querySelector(`#form [name=feel][value="${item.feel}"]`).checked = true;
  if (item) setMin(item.min);
  for (const k of ['name', 'km', 'kcal', 'hr', 'steps', 'memo']) field(k).value = item?.[k] ?? '';
  syncType();
  field('date').max = today();
  field('date').value = item?.date || date || today();
  field('band').open = !!(item && (item.km || item.kcal || item.hr || item.steps));
  field('error').hidden = true;
  field('del').hidden = !item;
  $('#sheet-title').textContent = item ? '記録を直す' : '記録する';
  $('#sheet').showModal();
  $('#sheet').scrollTop = 0;
}
function fail(msg, el) { field('error').textContent = msg; field('error').hidden = false; el.focus(); }

function save(e) {
  e.preventDefault();
  const min = Number(field('min').value), date = field('date').value;
  if (!(min >= 1 && min <= 1440)) return fail('時間を1〜1440分で入れてください', field('min'));
  if (!date || date > today()) return fail('今日までの日付を選んでください', field('date'));
  const type = chosen('type'), val = k => field(k).value;
  const item = L.cleanItem({
    ...(editing ? { id: editing.id, at: editing.at, mi: editing.mi } : {}),
    date, type, min, name: type === 'other' ? val('name') : undefined, km: L.typeOf(type).dist ? val('km') : undefined,
    kcal: val('kcal'), hr: val('hr'), steps: val('steps'), memo: val('memo'), feel: Number(chosen('feel')) || undefined,
  });
  if (editing) {
    if (!commit({ ...state, items: state.items.map(i => (i.id === item.id ? item : i)) })) return;
    $('#sheet').close(); render(); toast('直しました');
  } else { if (add(item)) $('#sheet').close(); }
}
function add(item) {
  const before = state;
  if (!commit({ ...state, items: [...state.items, item] })) return false;
  render();
  const c = L.celebrate(before, state, item, today()), ws = L.weekStats(state, today());
  $('#done-body').innerHTML = `<div class="track">${lanes}<h2 id="done-title">${esc(c.title)}</h2><ul class="lines"><li>${md(item.date)} ${esc(L.nameOf(item))} ${item.min}分</li>${c.lines.map(l => `<li>${esc(l)}</li>`).join('')}</ul>${weekPills(ws)}<div class="row"><button class="plain" data-act="fix" data-id="${esc(item.id)}">直す・詳しく書く</button><button class="main" data-act="close-done">OK</button></div></div>`;
  $('#done').showModal();
  $('#done .main').focus();
  return true;
}
function remove() {
  const gone = editing, before = state;
  if (!commit({ ...state, items: state.items.filter(i => i.id !== gone.id), skip: gone.mi ? [...state.skip, gone.mi] : state.skip })) return;
  $('#sheet').close(); render();
  toast('削除しました', '元に戻す', () => {
    if (commit({ ...state, items: [...state.items, gone], skip: before.skip })) render();
  });
}

/* ---------- ファイル ---------- */

async function backup() {
  const next = { ...state, backupAt: Date.now(), backupCount: state.items.length };
  if (host) { host.post('export', JSON.stringify(next)); if (commit(next)) render(); return; }
  const name = `tsuzuku-${today()}.json`, body = JSON.stringify(next);
  const file = new File([body], name, { type: 'application/json' });
  if ((ios || /Android/.test(navigator.userAgent)) && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); } catch (e) { if (e.name === 'AbortError') return; return download(file, name, next); }
    if (commit(next)) render();
  } else download(file, name, next);
}
function download(file, name, next) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  if (commit(next)) render();
  toast('バックアップを書き出しました');
}
async function readFiles(files) {
  let next = state, added = 0, merged = 0, already = 0, unreadable = 0, known = 0;
  for (const f of files) {
    const src = await f.text();
    const band = L.parseBandCSV(src);
    if (band) {
      const r = L.mergeBand(next, band.items);
      next = r.state; added += r.added; merged += r.merged; already += r.already; unreadable += band.unreadable; known++;
      continue;
    }
    let raw = null;
    try { raw = JSON.parse(src); } catch { /* JSON でもない */ }
    if (raw && Array.isArray(raw.items)) { const r = L.mergeBackup(next, raw); next = r.state; added += r.added; known++; }
  }
  if (!known) {
    const zip = [...files].some(f => /\.(zip|7z|rar)$/i.test(f.name));
    return toast(zip ? '先に解凍してから、中のCSVファイルを選んでください' : '読み込めるファイルではありませんでした。hlth_center_sport_record.csv を選んでください');
  }
  if ((added || merged) && !commit(next)) return;
  render();
  toast([`${added}件を追加`, merged && `${merged}件に数値を補完`, already && `${already}件は取り込み済み`, unreadable && `${unreadable}件は1分未満などで除外`].filter(Boolean).join('、'));
}

/* ---------- 操作 ---------- */

const ACTS = {
  add: () => openForm(),
  'add-day': () => openForm(null, picked),
  unpick: () => { picked = null; render(); },
  'close-sheet': () => $('#sheet').close(),
  'close-done': () => $('#done').close(),
  fix: b => { $('#done').close(); openForm(state.items.find(i => i.id === b.dataset.id)); },
  delete: remove,
  backup,
  health: () => host.post('health', ''),
  import: () => $('#file').click(),
  install: async () => { const p = installPrompt; installPrompt = null; await p.prompt(); render(); },
  wipe: () => {
    const msg = `記録${state.items.length}件と設定をすべて消します。元に戻せません。`;
    const go = () => { if (commit(L.emptyState())) { view = 'home'; render(true); toast('すべて消しました'); } };
    if (viaShortcut) toast(msg, 'すべて消す', go); // Scriptable の画面では confirm が出ない
    else if (confirm(msg)) go();
  },
};
document.addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b) { if (e.target === $('#sheet')) $('#sheet').close(); if (e.target === $('#done')) $('#done').close(); return; }
  const d = b.dataset;
  if (d.act) ACTS[d.act](b);
  else if (d.go) { view = d.go; picked = null; month = today().slice(0, 7); pickedWeek = 11; render(true); }
  else if (d.edit) openForm(state.items.find(i => i.id === d.edit));
  else if (d.fav) { const f = L.favourites(state.items)[d.fav]; add(L.cleanItem({ type: f.type, name: f.name, min: f.min, date: today() })); }
  else if (d.min) { minTouched = true; field('error').hidden = true; setMin(Math.max(1, Math.min(1440, (Number(field('min').value) || 0) + Number(d.min)))); }
  else if (d.month) { const [y, m] = month.split('-').map(Number); month = L.ymd(new Date(y, m - 1 + Number(d.month), 1, 12)).slice(0, 7); picked = null; render(); }
  else if (d.day) { picked = picked === d.day ? null : d.day; render(); }
  else if (d.metric) { metric = d.metric; render(); document.querySelector(`[data-metric=${metric}]`).focus(); }
  else if (d.week) { pickedWeek = Number(d.week); render(); document.querySelector(`[data-week="${pickedWeek}"]`).focus(); }
});
document.addEventListener('change', e => {
  if (e.target.name === 'goal') {
    if (commit({ ...state, goals: L.setGoal(state.goals, Number(e.target.value), today()) })) {
      render(); document.querySelector('[name=goal]:checked').focus();
    }
  } else if (e.target.name === 'type') syncType();
});
field('min').addEventListener('input', () => { minTouched = true; setMin(field('min').value); });
$('#form').addEventListener('input', () => { field('error').hidden = true; });
$('#form').addEventListener('submit', save);
$('#file').addEventListener('change', async e => {
  const files = [...e.target.files]; e.target.value = '';
  if (files.length) try { await readFiles(files); } catch { toast('ファイルを読み込めませんでした'); }
});

let shownDay = today();
document.addEventListener('visibilitychange', () => {
  if (document.hidden || shownDay === today()) return;
  shownDay = today(); month = shownDay.slice(0, 7); picked = null; pickedWeek = 11; render();
});
addEventListener('storage', e => { if (e.key === KEY) { state = load(); render(); } });

// アプリ側から呼ばれる。ヘルスケアの運動を受け取って記録に足す
if (host) window.tsuzuku = {
  toast,
  receive(items, manual, last) {
    if (last) host.last = last;
    const first = !host.linked;
    host.linked = true;
    const r = L.mergeBand(state, items.map(L.cleanItem).filter(Boolean));
    if ((r.added || r.merged) && !commit(r.state)) return;
    render();
    if (r.added || r.merged) toast(`ヘルスケアから${[r.added && `${r.added}件を追加`, r.merged && `${r.merged}件に数値を補完`].filter(Boolean).join('、')}`);
    else if (manual) toast(first ? '連携しました。運動が見つかり次第、ここに入ります' : '新しい運動はありませんでした');
  },
};

render();
if (host) host.post('ready', '');
else if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
