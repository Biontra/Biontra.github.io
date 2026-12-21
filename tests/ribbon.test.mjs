import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { N, COUNT, LENGTHS, ROUND, SIGNS, eyeAngles, barAngles, trace } from '../film/ribbon.js';

const pts = new Float32Array(2 * (N + 1));
const gap = () => Math.hypot(pts[2 * N], pts[2 * N + 1]);
const length = () => { let s = 0; for (let i = 0; i < N; i++) s += Math.hypot(pts[2 * i + 2] - pts[2 * i], pts[2 * i + 3] - pts[2 * i + 1]); return s; };

test('the eye outline stays closed from slit to circle', () => {
  const a = new Float32Array(N);
  for (const beta of [Math.PI, 2.4, 1.2, 0.6, ROUND]) {
    const box = trace(eyeAngles(a, beta), 10, pts);
    assert.ok(gap() < 0.05, `beta ${beta}: gap ${gap()}`);
    if (beta === Math.PI) assert.ok(box.h < 0.2 && box.w > 4.7);
    if (beta === ROUND) assert.ok(Math.abs(box.w - 10 / Math.PI) < 0.03 && Math.abs(box.w - box.h) < 0.03);
  }
});
test('bending never changes the length of a strip', () => {
  const a = new Float32Array(N), b = barAngles(new Float32Array(N), 0), m = new Float32Array(N);
  eyeAngles(a, 1);
  for (const slug in SIGNS) for (const t of [0, 0.3, 0.7, 1]) {
    for (let i = 0; i < N; i++) m[i] = a[i] * (1 - t) + (t < 0.5 ? b[i] : SIGNS[slug].angles[i]) * t;
    trace(m, 7, pts);
    assert.ok(Math.abs(length() - 7) < 1e-3, slug);
  }
});
test('closed signs close', () => {
  for (const slug in SIGNS) if (SIGNS[slug].closed) { trace(SIGNS[slug].angles, 1, pts); assert.ok(gap() < 0.03, `${slug}: gap ${gap()}`); }
});
test('a buckled bar is shorter than a straight one and keeps its foot under its top', () => {
  const a = new Float32Array(N);
  const straight = trace(barAngles(a, 0), 5, pts).h;
  const bent = trace(barAngles(a, 0.9), 5, pts).h;
  assert.ok(bent < straight * 0.9 && Math.abs(pts[2 * N]) < 0.02);
});
test('every project on the page has a sign and a strip', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const slugs = [...html.matchAll(/<article[^>]*data-project="([^"]+)"/g)].map((m) => m[1]);
  assert.equal(slugs.length, COUNT); assert.equal(LENGTHS.length, COUNT);
  assert.deepEqual([...slugs].sort(), Object.keys(SIGNS).sort());
});
