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

// The fine-tune report: both languages, and the scores published in tutar-studio/docs/evaluation.md.
test('the fine-tune page is translated, complete and shows the published scores', () => {
  const page = read('fine-tune.html');
  const keys = [...page.matchAll(/data-i18n(?:-[a-z-]+)?="([^"]*)"/g)].map((m) => decode(m[1]));
  keys.push(decode(page.match(/<title>([^<]*)/)[1]), decode(page.match(/name="description" content="([^"]*)"/)[1]));
  assert.deepEqual(keys.filter((key) => !(key in turkish) && !SAME.has(key)), []);
  for (const m of page.matchAll(/(?:src|href|poster)="((?!https?:|mailto:|data:|[?#])[^"]+)"/g)) assert.ok(existsSync(new URL('../' + m[1].split(/[?#]/)[0], import.meta.url)), m[1]);
  const rows = [...page.matchAll(/<tr>\s*<th scope="row">([\s\S]*?)<\/th>([\s\S]*?)<\/tr>/g)].map((m) => [...m[2].matchAll(/<td>(\d+)<\/td>/g)].map((c) => +c[1]));
  assert.deepEqual(rows, [[9, 7, 13], [6, 5, 1], [0, 0, 4], [4, 4, 3]]);
});
