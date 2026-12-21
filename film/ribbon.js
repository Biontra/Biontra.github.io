// Ribbon maths. A strip never stretches; it only bends. Its shape is a list of
// tangent angles at equal steps, so blending two angle lists bends one shape into the other.
export const N = 140;
export const COUNT = 10;
const TAU = Math.PI * 2;

// Rest length of each strip. Index 0 is the outermost lid, index 9 the ring around the pupil.
export const LENGTHS = [16.6, 15.4, 14.3, 13.2, 9.3, 8.05, 6.85, 5.7, 4.6, 3.55];

/* ---------- shapes used by the film ---------- */

// The eye outline: turning is shared between two corners (beta each) and two lids.
// beta = PI is a closed slit, a small beta is a full circle, anything between is an almond.
const CORNER = 0.022;
export const ROUND = TAU * CORNER;
export function eyeAngles(out, beta) {
  const arc = (Math.PI - beta) / (0.5 - CORNER);
  const tight = beta / CORNER;
  for (let i = 0; i < N; i++) {
    const u = (i + 0.5) / N;
    let v = u, base = 0;
    if (u > 0.5) { v = u - 0.5; base = Math.PI; }
    let turn;
    if (v < CORNER / 2) turn = tight * v;
    else if (v < 0.5 - CORNER / 2) turn = beta / 2 + arc * (v - CORNER / 2);
    else turn = beta / 2 + arc * (0.5 - CORNER) + tight * (v - 0.5 + CORNER / 2);
    out[i] = -Math.PI / 2 + base + turn;
  }
  return out;
}

// A straight upright strip. `buckle` bows it sideways the way a thin column gives in under a load.
export function barAngles(out, buckle) {
  for (let i = 0; i < N; i++) out[i] = Math.PI / 2 + buckle * Math.cos(Math.PI * (i + 0.5) / N);
  return out;
}

/* ---------- project signs ---------- */

function pen(x, y) {
  const pts = [[x, y]];
  const last = () => pts[pts.length - 1];
  const api = {
    pts,
    L(X, Y) { const [a, b] = last(); for (let i = 1; i <= 40; i++) pts.push([a + (X - a) * i / 40, b + (Y - b) * i / 40]); return api; },
    C(x1, y1, x2, y2, X, Y) {
      const [a, b] = last();
      for (let i = 1; i <= 80; i++) {
        const t = i / 80, m = 1 - t;
        pts.push([m * m * m * a + 3 * m * m * t * x1 + 3 * m * t * t * x2 + t * t * t * X,
          m * m * m * b + 3 * m * m * t * y1 + 3 * m * t * t * y2 + t * t * t * Y]);
      }
      return api;
    },
    A(cx, cy, r, from, to) {
      const a = from * Math.PI / 180, b = to * Math.PI / 180;
      for (let i = 1; i <= 120; i++) { const t = a + (b - a) * i / 120; pts.push([cx + r * Math.cos(t), cy + r * Math.sin(t)]); }
      return api;
    }
  };
  return api;
}

function toShape(pts, options = {}) {
  let area = 0;
  for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; area += a[0] * b[1] - b[0] * a[1]; }
  if (options.closed && area < 0) pts = pts.slice().reverse();
  const run = [0];
  for (let i = 1; i < pts.length; i++) run.push(run[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const total = run[run.length - 1];
  const at = [];
  for (let i = 0, j = 0; i <= N; i++) {
    const s = total * i / N;
    while (j < run.length - 2 && run[j + 1] < s) j++;
    const f = (s - run[j]) / ((run[j + 1] - run[j]) || 1);
    at.push([pts[j][0] + (pts[j + 1][0] - pts[j][0]) * f, pts[j][1] + (pts[j + 1][1] - pts[j][1]) * f]);
  }
  let angles = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    let a = Math.atan2(at[i + 1][1] - at[i][1], at[i + 1][0] - at[i][0]);
    if (i) { while (a - angles[i - 1] > Math.PI) a -= TAU; while (a - angles[i - 1] < -Math.PI) a += TAU; }
    angles[i] = a;
  }
  // Real strips have a bend radius: soften the sharp corners a little.
  for (let pass = 0; pass < 2; pass++) {
    const soft = angles.slice();
    for (let i = 1; i < N - 1; i++) soft[i] = (angles[i - 1] + 2 * angles[i] + angles[i + 1]) / 4;
    angles = soft;
  }
  // Pick the full turn closest to an upright strip, so bending never spins the whole piece.
  let mean = 0;
  for (let i = 0; i < N; i++) mean += angles[i] / N;
  const shift = Math.round((Math.PI / 2 - mean) / TAU) * TAU;
  for (let i = 0; i < N; i++) angles[i] += shift;
  const depth = new Float32Array(N + 1);
  if (options.depth) for (let i = 0; i <= N; i++) depth[i] = options.depth(i / N);
  return { angles, depth, closed: !!options.closed };
}

function busts() {
  const p = pen(-1.62, -0.85);
  for (const cx of [-0.85, 0.85]) {
    p.C(cx - 0.77, -0.25, cx - 0.24, -0.36, cx - 0.2, -0.04);
    p.A(cx, 0.36, 0.42, -118, -422);
    p.C(cx + 0.24, -0.36, cx + 0.77, -0.25, cx + 0.77, -0.85);
    if (cx < 0) p.L(cx + 0.93, -0.85);
  }
  return p.pts;
}
function loops() {
  const pts = [];
  for (let i = 0; i <= 600; i++) { const u = -2.1 + (TAU * 2 + 4.2) * i / 600; pts.push([0.17 * u - 0.5 * Math.sin(u), -0.62 * Math.cos(u)]); }
  return pts;
}
function command() {
  const h = 0.42, r = 0.4, c = h + r;
  return pen(h, 0).L(h, c).A(c, c, r, 180, -90).L(-c, h).A(-c, c, r, -90, -360).L(-h, -c)
    .A(-c, -c, r, 0, -270).L(c, -h).A(c, -c, r, 90, -180).L(h, 0).pts;
}

// One strip, one sign. The key is the project slug in index.html.
export const SIGNS = {
  // Exam Plan: hourglass
  'exam-plan': toShape(pen(-0.82, -1.25).L(0.82, -1.25).C(0.82, -0.5, 0.14, -0.45, 0.14, 0).C(0.14, 0.45, 0.82, 0.5, 0.82, 1.25)
    .L(-0.82, 1.25).C(-0.82, 0.5, -0.14, 0.45, -0.14, 0).C(-0.14, -0.45, -0.82, -0.5, -0.82, -1.25).pts, { closed: true }),
  // TUTAR Studio: an answer
  'tutar-studio': toShape(pen(-0.35, -0.62).L(0.95, -0.62).A(0.95, -0.27, 0.35, -90, 0).L(1.3, 0.6).A(0.95, 0.6, 0.35, 0, 90)
    .L(-0.95, 0.95).A(-0.95, 0.6, 0.35, 90, 180).L(-1.3, -0.27).A(-0.95, -0.27, 0.35, 180, 270).L(-0.9, -1.15).L(-0.35, -0.62).pts, { closed: true }),
  // Kilit: padlock
  kilit: toShape(pen(-0.48, 0.12).L(-0.48, 0.62).A(0, 0.62, 0.48, 180, 0).L(0.48, 0.12).L(0.86, 0.12).L(0.86, -1.1).L(-0.86, -1.1).L(-0.86, 0.12).L(0.44, 0.12).pts),
  // Character bench: is it the same person twice?
  'character-bench': toShape(busts()),
  // Model tests: score steps
  'model-tests': toShape(pen(-1.15, -0.85).L(1.15, -0.85).L(1.15, 0.2).L(0.4, 0.2).L(0.4, 0.95).L(-0.4, 0.95).L(-0.4, -0.2).L(-1.15, -0.2).L(-1.15, -0.85).pts, { closed: true }),
  // Mixen: one task through three models
  mixen: toShape(loops(), { depth: (u) => (u - 0.5) * -1.1 }),
  // My Uni panel: a magnet that pulls everything to one place
  uni: toShape(pen(-0.95, 0.95).L(-0.95, -0.1).A(0, -0.1, 0.95, 180, 360).L(0.95, 0.95).L(0.4, 0.95).L(0.4, -0.1).A(0, -0.1, 0.4, 0, -180).L(-0.4, 0.95).L(-0.95, 0.95).pts, { closed: true }),
  // Video rough-cut: scissors
  'rough-cut': toShape(pen(-0.62, 1.3).L(0.12, -0.18).C(0.3, -0.5, 1.0, -0.62, 0.95, -1.08).C(0.9, -1.45, 0.3, -1.4, 0.2, -1.0).C(0.12, -0.7, 0.08, -0.5, 0, -0.5)
    .C(-0.08, -0.5, -0.12, -0.7, -0.2, -1.0).C(-0.3, -1.4, -0.9, -1.45, -0.95, -1.08).C(-1.0, -0.62, -0.3, -0.5, -0.12, -0.18).L(0.62, 1.3).pts, { depth: (u) => (u - 0.5) * 0.7 }),
  // Trading bot: price line
  'trading-bot': toShape(pen(-1.4, -0.75).L(-0.65, 0.05).L(-0.15, -0.4).L(0.6, 0.85).L(1.35, 0.35).pts),
  // DIY Stream Deck: the Mac shortcut key
  'stream-deck': toShape(command(), { depth: (u) => 0.24 * Math.cos(TAU * 2 * u) })
};

/* ---------- laying a strip out ---------- */

// Walks the angles and writes N + 1 centre points (x, y) into `out`. Returns the bounding box.
export function trace(angles, length, out) {
  const step = length / N;
  let x = 0, y = 0, x0 = 0, x1 = 0, y0 = 0, y1 = 0;
  out[0] = 0; out[1] = 0;
  for (let i = 0; i < N; i++) {
    x += Math.cos(angles[i]) * step; y += Math.sin(angles[i]) * step;
    out[2 * i + 2] = x; out[2 * i + 3] = y;
    if (x < x0) x0 = x; else if (x > x1) x1 = x;
    if (y < y0) y0 = y; else if (y > y1) y1 = y;
  }
  return { x0, x1, y0, y1, w: x1 - x0, h: y1 - y0, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 };
}
const scratch = new Float32Array(2 * (N + 1));
for (const slug in SIGNS) SIGNS[slug].box = trace(SIGNS[slug].angles, 1, scratch);

/* ---------- still version, for reduced motion and browsers without WebGL2 ---------- */

// Draws strips as shaded SVG quads with a small yaw and pitch, sorted back to front.
export function stillSVG(items, view, options) {
  const { yaw = -0.5, pitch = 0.24, className = '' } = options || {};
  const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
  const quads = [], edges = [];
  const pts = new Float32Array(2 * (N + 1));
  for (const it of items) {
    const box = trace(it.angles, it.length, pts);
    const place = (i, z) => {
      const x = pts[2 * i] - box.cx, y = pts[2 * i + 1] - box.cy, d = z + (it.depth ? it.depth[i] * (it.depthScale || 1) : 0) + (it.z || 0);
      const X = x * cy + d * sy, Z = -x * sy + d * cy;
      return [X, -(y * cp - Z * sp), y * sp + Z * cp];
    };
    const hop = it.hop || 2, edge = [];
    for (let i = 0; i <= N; i++) edge.push(place(i, it.width / 2));
    edges.push(edge);
    for (let i = 0; i < N; i += hop) {
      const j = Math.min(N, i + hop);
      const a = place(i, -it.width / 2), b = place(j, -it.width / 2), c = place(j, it.width / 2), d = place(i, it.width / 2);
      const facing = (b[0] - a[0]) * (d[1] - a[1]) - (b[1] - a[1]) * (d[0] - a[0]);
      const angle = it.angles[Math.min(N - 1, i)];
      const light = 0.5 + 0.5 * Math.cos(angle - (facing > 0 ? 2.6 : -0.5));
      quads.push({ z: (a[2] + b[2] + c[2] + d[2]) / 4, inner: facing > 0, light, p: [a, b, c, d] });
    }
  }
  quads.sort((m, n) => m.z - n.z);
  const f = (v) => v.toFixed(2);
  const mix = (from, to, t) => 'rgb(' + from.map((v, i) => Math.round(v + (to[i] - v) * t)).join(' ') + ')';
  const body = quads.map((q) => {
    const fill = q.inner ? mix([18, 52, 168], [92, 146, 240], q.light) : mix([176, 196, 226], [255, 255, 255], q.light);
    return `<path d="M${q.p.map((v) => f(v[0]) + ' ' + f(v[1])).join('L')}Z" fill="${fill}" stroke="${fill}" stroke-width=".012"/>`;
  }).join('');
  const rims = edges.map((e) => `<path d="M${e.map((v) => f(v[0]) + ' ' + f(v[1])).join('L')}" fill="none" stroke="#fff" stroke-width=".05" stroke-linecap="round" stroke-linejoin="round"/>`).join('');
  return `<svg class="${className}" viewBox="${view.join(' ')}" aria-hidden="true" focusable="false">${body}${rims}${options && options.extra || ''}</svg>`;
}
