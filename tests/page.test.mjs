import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import vm from 'node:vm';
import { SIGNS, COUNT } from '../film/ribbon.js';

const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const html = read('index.html');
const decode = (s) => s.replace(/&quot;/g, '"').replace(/&#(?:39|x27);/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, '\u00a0').replace(/&amp;/g, '&');
const works = new Map([...html.matchAll(/<article[^>]*data-project="([^"]+)"[^>]*>([\s\S]*?)<\/article>/g)].map((m) => [m[1], m[2]]));

const source = read('i18n.js');
const box = { window: {} };
vm.runInNewContext(source.slice(0, source.indexOf('(function ()')), box);
const turkish = box.window.PortfolioTranslations;

// The links each project had before the redesign (origin/main, 21 December 2026).
const TUTAR = 'https://github.com/Biontra/tutar-studio';
const LINKS = {
  'exam-plan': ['https://exam.kaanyunusemre.com', 'https://github.com/Biontra/exam-plan'],
  'tutar-studio': ['tutar-browser.html', 'fine-tune.html', TUTAR, TUTAR + '/blob/main/docs/media/studio-demo.mp4', TUTAR + '/blob/main/docs/evaluation.md', 'https://huggingface.co/Biontra/TUTAR-Qwen3-4B-Instruct-2507-GGUF'],
  kilit: ['https://github.com/Biontra/kilit'],
  'character-bench': ['character-bench.html'],
  'model-tests': ['model-tests.html'],
  mixen: [], uni: [], 'rough-cut': [], 'trading-bot': [], 'stream-deck': []
};

test('ten projects, each with its own sign and its own address', () => {
  assert.equal(works.size, COUNT);
  assert.deepEqual([...works.keys()].sort(), Object.keys(LINKS).sort());
  for (const [slug, body] of works) {
    assert.ok(SIGNS[slug], slug + ' has no sign');
    assert.ok(body.includes('href="?project=' + slug + '#projects"'), slug + ' cannot be opened without JavaScript');
  }
});

test('no project lost or gained a link', () => {
  for (const [slug, body] of works) {
    const found = new Set([...body.matchAll(/<a [^>]*href="([^"?#]+)"/g)].map((m) => m[1]));
    assert.deepEqual([...found].sort(), [...LINKS[slug]].sort(), slug);
  }
});

test('every translatable text has a Turkish version', () => {
  const keys = new Set([...html.matchAll(/data-i18n(?:-[a-z-]+)?="([^"]*)"|data-short="([^"]*)"/g)].map((m) => decode(m[1] ?? m[2])));
  for (const file of ['film/main.js', 'film/demos.js']) for (const m of read(file).matchAll(/\bI\.t\('((?:[^'\\]|\\.)*)'\)/g)) keys.add(m[1].replace(/\\'/g, "'"));
  const missing = [...keys].filter((key) => !(key in turkish));
  assert.deepEqual(missing.filter((key) => !SAME.has(key)), []);
});
// Names that read the same in both languages.
const SAME = new Set(['Exam Plan', 'TUTAR Studio', 'Kilit', 'Mixen', 'Uni', 'Stream Deck', 'ESP32-S3', 'GitHub', 'LinkedIn', 'Instagram']);

test('local files exist and ids are unique', () => {
  for (const m of html.matchAll(/(?:src|href)="((?!https?:|mailto:|data:|[?#])[^"]+)"/g)) assert.ok(existsSync(new URL('../' + m[1].split(/[?#]/)[0], import.meta.url)), m[1]);
  const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
  assert.equal(new Set(ids).size, ids.length);
});

// The report pages.
const REPORTS = ['character-bench', 'model-tests', 'fine-tune'];
const cells = (row) => [...row.matchAll(/<t[hd][^>]*>([\s\S]*?)<\/t[hd]>/g)].map((m) => decode(m[1].replace(/<[^>]+>/g, '')).trim());

test('report pages share one look, are translated and have their files', () => {
  for (const name of REPORTS) {
    const page = read(name + '.html');
    assert.ok(page.includes('href="report.css?'), name + ' does not use report.css');
    assert.ok(!/style\.css|JetBrains|Space\+Grotesk/.test(page), name + ' still has the old look');
    assert.ok(page.includes('href="index.html?project=' + (name === 'fine-tune' ? 'tutar-studio' : name) + '#projects"'), name + ' has no way back');
    const keys = [...page.matchAll(/data-i18n(?:-[a-z-]+)?="([^"]*)"/g)].map((m) => decode(m[1]));
    keys.push(decode(page.match(/<title>([^<]*)/)[1]), decode(page.match(/name="description" content="([^"]*)"/)[1]));
    assert.deepEqual(keys.filter((key) => !(key in turkish) && !SAME.has(key)), [], name);
    for (const m of page.matchAll(/(?:src|href|poster)="((?!https?:|mailto:|data:|[?#])[^"]+)"/g)) assert.ok(existsSync(new URL('../' + m[1].split(/[?#]/)[0], import.meta.url)), m[1]);
    const ids = [...page.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
    assert.equal(new Set(ids).size, ids.length, name);
  }
});

test('the fine-tune page shows the scores published in tutar-studio/docs/evaluation.md', () => {
  const rows = read('fine-tune.html').match(/<tbody>([\s\S]*?)<\/tbody>/)[1].match(/<tr>[\s\S]*?<\/tr>/g).map((r) => cells(r).slice(1).map(Number));
  assert.deepEqual(rows, [[9, 7, 13], [6, 5, 1], [0, 0, 4], [4, 4, 3]]);
});

test('the character bench charts are drawn from the numbers on the page', () => {
  const page = read('character-bench.html');
  const table = new Map(page.match(/<tbody>([\s\S]*?)<\/tbody>/)[1].match(/<tr>[\s\S]*?<\/tr>/g).map((r) => { const c = cells(r); return [c[0], [parseFloat(c[2]), parseFloat(c[3])]]; }));
  const chart = (name) => [...page.match(new RegExp('data-chart="' + name + '"[\\s\\S]*?</figure>'))[0].matchAll(/<li([^>]*)>([\s\S]*?)<\/li>/g)].map((m) => ({
    name: decode(m[2].match(/class="name"[^>]*>([\s\S]*?)<\/span>/)[1].replace(/<[^>]+>/g, '')),
    drawn: [...m[1].matchAll(/--[a-z]+:\s*([\d.]+)/g)].map((v) => +v[1]),
    shown: [...m[2].matchAll(/<b[^>]*>([\d.]+)/g)].map((v) => +v[1])
  }));
  const pairs = chart('did-kept');
  assert.equal(pairs.length, table.size);
  for (const row of pairs) { assert.deepEqual(row.shown, table.get(row.name), row.name); assert.deepEqual(row.drawn, row.shown, row.name); }
  const same = (text) => text.match(/data-chart="did-kept">([\s\S]*?)<\/figure>/)[1];
  assert.equal(same(html), same(page), 'the home page shows a different chart');
  for (const name of ['cost', 'agreement', 'local']) for (const row of chart(name)) assert.deepEqual(row.drawn, row.shown, name + ' ' + row.name);
  assert.deepEqual(chart('cost').map((r) => r.shown[0]), [0.34, 0.4, 0.53, 0.59, 0.81]);
  assert.deepEqual(chart('agreement')[0].shown, [80.2]);
  assert.deepEqual(chart('local').map((r) => r.shown[0]), [8, 5, 5, 3, 0, 0, 0]);
});

test('the browser assistant keeps every part its script needs', () => {
  const page = read('tutar-browser.html'), script = read('assets/tutar-browser/chat.js');
  for (const id of new Set([...script.matchAll(/\$\('([a-z]+)'\)/g)].map((m) => m[1]))) assert.equal(page.split('id="' + id + '"').length, 2, id);
  assert.equal([...page.matchAll(/<form/g)].length, 1);
  assert.ok([...page.matchAll(/<button[^>]*data-question="[^"]+"[^>]*disabled/g)].length >= 2);
  assert.match(page, /<input[^>]*id="input"[^>]*maxlength="360"[^>]*required[^>]*disabled/);
  assert.match(page, /id="messages"[^>]*aria-live="polite"/);
  assert.match(page, /href="report\.css\?/);
  assert.ok(page.includes('href="index.html?project=tutar-studio#projects"'));
  for (const m of page.matchAll(/(?:src|href)="((?!https?:|data:|[?#])[^"]+)"/g)) assert.ok(existsSync(new URL('../' + m[1].split(/[?#]/)[0], import.meta.url)), m[1]);
});

test('the not-found page works from any address and has the new look', () => {
  const page = read('404.html');
  assert.ok(!/JetBrains|Space\+Grotesk|3de8ff/.test(page));
  for (const m of page.matchAll(/(?:src|href)="((?!https?:|data:)[^"]+)"/g)) {
    assert.ok(m[1].startsWith('/'), m[1] + ' breaks below a folder');
    if (m[1] !== '/') assert.ok(existsSync(new URL('..' + m[1].split(/[?#]/)[0], import.meta.url)), m[1]);
  }
  assert.ok(page.includes('Sayfa bulunamadı') && page.includes('Page not found') && page.includes('href="/"'));
});
