// Scriptable 用の2ファイルを作る： node fit/build.mjs （fit/ の index.html・style.css・*.js を変えたら実行）
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
const read = (f, enc = 'utf8') => readFileSync(new URL(f, import.meta.url), enc);

// ES モジュールを、1つのファイルに並べられる形（const L = …）に包む
const wrap = (name, file) => {
  const src = read(file).replace(/^import \* as \w+ from .*\n/gm, ''), names = [...src.matchAll(/^export (?:const|function) (\w+)/gm)].map(m => m[1]);
  return `const ${name} = (() => {\n${src.replace(/^export /gm, '')}\nreturn { ${names.join(', ')} };\n})();\n`;
};
const logic = wrap('L', 'logic.js') + wrap('B', 'body.js'), ui = wrap('U', 'bodyui.js') + wrap('P', 'plan.js') + wrap('Q', 'planui.js');

const swap = (s, a, b) => { if (s.split(a).length !== 2) throw new Error(`見つからない: ${a}`); return s.replace(a, () => b); };
let html = read('index.html');
html = html.replace(/<meta http-equiv="Content-Security-Policy"[^>]*>/, `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; font-src data:; img-src data: https://cyberjapandata.gsi.go.jp; base-uri 'none'; form-action 'none'">\n<!--HOST-->`);
html = html.replace(/<link rel="(manifest|icon|apple-touch-icon)"[^>]*>\n/g, '');
html = swap(html, '<link rel="stylesheet" href="style.css">', `<style>\n${swap(read('style.css'), 'url(numerals.woff2)', `url(data:font/woff2;base64,${read('numerals.woff2', 'base64')})`)}</style>`);
html = swap(html, '<script type="module" src="app.js"></script>', `<script type="module">\n${logic}${ui}${read('app.js').replace(/^import \* as \w+ from .*\n/gm, '')}</script>`);
const version = createHash('sha256').update(html).digest('hex').slice(0, 12);

const out = { 'scriptable/app.html': html, 'scriptable/main.js': `// tsuzuku-main（build.mjs が作るファイル。直すときは main.src.js か logic.js を）\nconst VERSION = '${version}';\n${logic}${read('scriptable/main.src.js')}` };
const check = process.argv.includes('--check');
for (const [f, s] of Object.entries(out)) {
  if (!check) writeFileSync(new URL(f, import.meta.url), s);
  else if (read(f) !== s) { console.error(`${f} が古いままです。node fit/build.mjs を実行してください`); process.exitCode = 1; }
}
