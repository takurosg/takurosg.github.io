const $ = s => document.querySelector(s);
const text = { template: $('#template').textContent, template2: `\n${$('#template2').textContent.trim()}` };
// iPhone ではボタンを押した瞬間にしかコピーできないので、先に読んでおく
fetch('scriptable/loader.js', { cache: 'no-cache' }).then(r => (r.ok ? r.text() : Promise.reject())).then(s => {
  text.loader = s; $('[data-copy=loader]').disabled = false;
}).catch(() => say('プログラムを読み込めませんでした。ページを開き直してください'));

let timer;
function say(msg) {
  $('#toast').textContent = msg; $('#toast').hidden = false;
  clearTimeout(timer); timer = setTimeout(() => { $('#toast').hidden = true; }, 4000);
}
document.addEventListener('click', async e => {
  const key = e.target.closest('[data-copy]')?.dataset.copy;
  if (!key) return;
  try { await navigator.clipboard.writeText(text[key]); say('コピーしました'); } catch { say('コピーできませんでした。もう一度押してください'); }
});
for (const box of document.querySelectorAll('.check input')) {
  const k = `fit.setup.${box.id}`;
  box.checked = localStorage.getItem(k) === '1';
  box.addEventListener('change', () => localStorage.setItem(k, box.checked ? '1' : '0'));
}
