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
  const text = (Array.isArray(input) ? input : [input]).map(x => (typeof x === 'string' ? x : JSON.stringify(x))).join('\n');
  const got = B.parseSamples(text), before = B.beforeSamples(text);
  const { items, unread } = got.used && !before.includes('種目') ? { items: [], unread: 0 } : L.parseHealth(before);
  const old = health(), days = B.lastDays(B.mergeDays(old?.days || {}, got.days), 60);
  // 何も読めなかったときは、前に届いた運動を残す
  fm.writeString(at('health.json'), JSON.stringify({ at: Date.now(), items: items.length ? items : old?.items || [], count: items.length, unread, days, hr: got.hr.length ? got.hr : old?.hr || [], bodyDays: Object.keys(got.days).length, bad: got.bad, sample: text.slice(0, 400) }));
  const read = [items.length && `運動${items.length}件`, got.used && `からだのデータ${Object.keys(got.days).length}日分`].filter(Boolean).join('と');
  Script.setShortcutOutput(read ? `つづく：${read}を受け取りました${got.bad.length ? `（${got.bad.join('・')}は読めませんでした）` : ''}` : `つづく：運動を読み取れませんでした。\n届いた内容：\n${text.slice(0, 200) || '（空）'}`);
}

/* ---------- アプリ画面 ---------- */

const lastInfo = h => h && { when: new Date(h.at).toLocaleString('ja-JP', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }), count: h.count, unread: h.unread, bodyDays: h.bodyDays || 0, bad: h.bad || [], sample: h.sample };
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
  const bodyData = readJSON('body.json', null);

  const host = `<script>window.__host = { kind: 'scriptable', linked: ${!!h}, last: ${forPage(lastInfo(h))}, state: ${forPage(state)}, body: ${forPage(bodyData)},
    rev: 0, saved: null, asks: [],
    post(name, body) { if (name === 'save') { this.saved = body; this.rev++; } else this.asks.push([name, body]); },
    poll(rev) { return JSON.stringify([this.rev, this.rev > rev ? this.saved : null, this.asks.splice(0)]); } };</script>`;
  const web = new WebView();
  await web.loadHTML((await appHTML()).replace('<!--HOST-->', () => host), SITE);
  const give = manual => web.evaluateJavaScript(`tsuzuku.receive(${forPage(h.items)}, ${manual}, ${forPage(lastInfo(h))}, ${forPage(h.days || {})}, ${forPage(h.hr || [])}); 1`);

  const step = async () => {
    if (busy) return;
    busy = true;
    try {
      const [rev, text, asks] = JSON.parse(await web.evaluateJavaScript(`__host.poll(${saved})`));
      if (text) { fm.writeString(at('state.json'), text); saved = rev; }
      for (const [name, body] of asks) {
        if (name === 'health') Safari.open(h ? `shortcuts://run-shortcut?name=${encodeURIComponent(SHORTCUT)}` : `${SITE}setup.html#health`);
        if (name === 'body') fm.writeString(at('body.json'), body);
        if (name === 'guide') Safari.open(`${SITE}setup.html#body`);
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

const C = { track: '#0c131c', deep: '#1f2b3b', fill: '#35e0ff', sun: '#c8ff4d', ink: '#03222b' };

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
      capsule(ctx, x, top + h - f, w, f, mono ? white : new Color(week.met ? C.sun : C.fill));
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
