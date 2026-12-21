// The film: ten strips, one ball. Everything on screen is a function of the scroll position,
// plus three short timed moves: the eye opening, a glance or blink, and the iris into a project.
import { N, COUNT, LENGTHS, ROUND, SIGNS, eyeAngles, barAngles, trace } from './ribbon.js';
import { createRenderer, VIEW_H, CAM } from './gl.js';

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const span = (v, a, b) => clamp((v - a) / (b - a));
const ease = (t) => t * t * (3 - 2 * t);
const inOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const out = (t) => 1 - Math.pow(1 - t, 3);
const mix3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);

// Colours of a nazar bead, from the rim to the middle.
const NIGHT = rgb('#0a1230'), COBALT = rgb('#1a3fd0'), SKY = rgb('#a9d2f3'), WHITE = rgb('#f1f6fc'), BOUNCE = rgb('#bcd3fb');
const css = (c) => 'rgb(' + c.map((v) => Math.round(v * 255)).join(' ') + ')';

// Scroll position of each pose, in screens. Between two poses the strips are bending.
const T = { eye: 0.1, halls: 0.85, hallsEnd: 1.25, bars: 1.95, barsEnd: 3.0, signs: 3.65, signsEnd: 4.46, rows: 5.06 };
export const FILM_SCREENS = 5.4;
const WEAK = new Set([2, 5, 8]);   // the bars that give in when the ball lands on them

export function createFilm({ canvas, works, frame, viewSlot, endSlot, onPick, onScene }) {
  let gfx;
  try { gfx = createRenderer(canvas); } catch (error) { console.error(error); }
  if (!gfx) return null;
  const slugs = works.map((w) => w.dataset.project);
  const slots = works.map((w) => w.querySelector('.sign'));
  const names = works.map((w) => w.querySelector('.work-open'));

  let vw = 1, vh = 1, fh = 1, wide = true, W = 16, dpr = 1;
  const world = (px, py) => [(px - vw / 2) / vh * VIEW_H, (vh / 2 - py) / vh * VIEW_H];
  const unit = (px) => px / vh * VIEW_H;
  const project = (x, y, z) => { const f = CAM / (CAM - z); return [vw / 2 + x * f / VIEW_H * vh, vh / 2 - y * f / VIEW_H * vh]; };

  const newPose = () => ({ a: new Float32Array(N), d: new Float32Array(N + 1), L: 1, x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0, w: 0.4, t: 0.05, foot: 0, hot: 0 });
  const A = newPose(), B = newPose(), C = newPose(), M = newPose();
  const NUMS = ['L', 'x', 'y', 'z', 'yaw', 'pitch', 'roll', 'w', 't', 'foot'];
  // `peel` lets one end of the strip start bending before the other.
  function blend(o, p, q, e, peel = 0) {
    if (e <= 0) q = p; else if (e >= 1) p = q;
    for (const n of NUMS) o[n] = lerp(p[n], q[n], e);
    for (let i = 0; i < N; i++) o.a[i] = lerp(p.a[i], q.a[i], peel ? ease(clamp(e * (1 + peel) - peel * i / N)) : e);
    for (let i = 0; i <= N; i++) o.d[i] = lerp(p.d[i], q.d[i], e);
    return o;
  }

  /* ---------- state ---------- */
  let P = 0, goal = 0, scroll = 0;
  let picked = -1;             // the strip under the pointer during the film
  const lift = new Float32Array(COUNT), pupil = { x: 0, y: 0, r: 0 };
  let E = 0;                   // the ending: 0 in the list, 1 at the very bottom
  const end = { top: 1e9, bottom: 1e9, x: 0, y: 0, w: 1, h: 1 };
  let introAt = -1, open = 0, opened = false;
  const look = { x: 0, y: 0, tx: 0, ty: 0, until: 0 };
  let blinkAt = -1;
  let mouse = null, hover = -1, active = 0;
  const swing = new Float32Array(COUNT);
  const dot = { x: 0, y: 0, from: null, at: 0, k: -1 };
  let view = null;             // { k, at, dir, from, prev }
  const OPEN_MS = 1480;

  /* ---------- poses ---------- */
  // The words are laid out by the page; the forms take the room that is left. All in world units from the middle.
  const room = { name: -1, note: -0.4, fix: 2.9 };
  const low = () => wide && vh < 560, ceiling = () => 5 - unit(64);
  const eyeSize = () => (wide ? Math.min(1.12, W / 9.2) : Math.min(1.16, W / 3.9, (ceiling() - room.name - 0.15) / 4.75));
  const eyeCentre = () => (low() ? [W * 0.2, -0.2] : wide ? [0, 0.95] : [0, (ceiling() + room.name) / 2 + 0.05]);
  function eyePose(o, k, amount, s = eyeSize(), [cx, cy] = eyeCentre()) {
    const lid = k < 4, deep = lid ? 0 : (k - 3) / 6;
    eyeAngles(o.a, lerp(Math.PI, lid ? 0.92 : ROUND, amount)); o.d.fill(0);
    o.L = LENGTHS[k] * s;
    const follow = 0.35 + 0.65 * deep;
    o.x = cx + look.x * 0.42 * deep * s; o.y = cy + look.y * 0.3 * deep * s;
    o.z = (lid ? 0.34 + 0.07 * (3 - k) : 0.1 - 0.12 * (k - 4)) * s;
    o.yaw = -0.34 + look.x * 0.42 * follow; o.pitch = 0.2 - look.y * 0.32 * follow; o.roll = 0;
    o.w = (lid ? 0.62 : 0.46) * s; o.t = 0.05 * s; o.foot = 0;
    return o;
  }
  const hall = () => (wide
    ? { s: Math.min(1.08, W / 13), x: W * 0.155, y: 0.6, z: -0.6, yaw: 0.92, pitch: 0.16, gap: 1.0 }
    : { s: Math.min(0.8, W / 6.4, (ceiling() - room.note + 0.3) / 6.6), x: W * 0.02, y: (ceiling() + room.note) / 2 - 0.35, z: -1.4, yaw: 0.56, pitch: 0.5, gap: 0.98 });
  function axis(h) { return [Math.sin(h.yaw) * Math.cos(h.pitch), -Math.sin(h.pitch), Math.cos(h.yaw) * Math.cos(h.pitch)]; }
  function hallPose(o, k) {
    const h = hall(), a = axis(h), along = (k - 4.5) * h.gap * h.s;
    eyeAngles(o.a, ROUND); o.d.fill(0); o.L = LENGTHS[k] * h.s;
    o.x = h.x + a[0] * along; o.y = h.y + a[1] * along; o.z = h.z + a[2] * along;
    o.yaw = h.yaw; o.pitch = h.pitch; o.roll = 0; o.w = 0.5 * h.s; o.t = 0.05; o.foot = 0;
    return o;
  }
  const bars = () => (wide ? { s: 0.41, floor: -4.35, reach: 0.4 } : { s: 0.335, floor: -4.2, reach: 0.41 });
  function buckle(k, u) {
    const t = u - k;
    if (t <= 0) return 0;
    if (WEAK.has(k)) return 1.05 * out(clamp(t / 0.55)) + 0.1 * Math.exp(-5 * t) * Math.sin(16 * t);
    return 0.17 * Math.exp(-4.5 * t) * Math.sin(15 * t);
  }
  const barX = (k) => lerp(-W * bars().reach, W * bars().reach, k / (COUNT - 1));
  function barPose(o, k, u) {
    const b = bars();
    barAngles(o.a, buckle(k, u) * (k % 2 ? 1 : -1)); o.d.fill(0); o.L = LENGTHS[k] * b.s;
    o.x = barX(k); o.y = b.floor; o.z = 0; o.yaw = 0.78 - Math.PI; o.pitch = 0; o.roll = 0;
    o.w = wide ? 0.62 : 0.36; o.t = 0.06; o.foot = 1;
    return o;
  }
  const probe = new Float32Array(2 * (N + 1)), probeA = new Float32Array(N);
  const barTop = (k, u) => bars().floor + trace(barAngles(probeA, buckle(k, u)), LENGTHS[k] * bars().s, probe).h;

  function signPose(o, k, size, box) {
    const s = SIGNS[slugs[k]], fit = Math.min((box ? box[0] : size * 1.25) / s.box.w, (box ? box[1] : size) / s.box.h);
    o.a.set(s.angles); o.L = fit;
    const deep = Math.max(s.box.w, s.box.h) * fit / 2.6;
    for (let i = 0; i <= N; i++) o.d[i] = s.depth[i] * deep;
    o.w = 0.2 * Math.min(size, 3.4); o.t = 0.028 * Math.min(size, 3.4); o.foot = 0; o.roll = 0;
    o.yaw = -0.52; o.pitch = 0.24;
    return o;
  }
  function castPose(o, k) {
    if (wide) {
      const c = k % 5, r = Math.floor(k / 5), step = Math.min(W * 0.182, 3.3);
      signPose(o, k, Math.min(2.2, step * 0.66));
      o.x = (c - 2) * step; o.y = r ? -0.85 : 2.15;
    } else {
      const ROW = [[0, 0, 2], [0, 1, 2], [1, 0, 3], [1, 1, 3], [1, 2, 3], [2, 0, 2], [2, 1, 2], [3, 0, 3], [3, 1, 3], [3, 2, 3]][k];
      const step = Math.min(W * 0.31, 1.7);
      signPose(o, k, step * 0.76);
      o.x = (ROW[1] - (ROW[2] - 1) / 2) * step * (ROW[2] === 2 ? 1.25 : 1); o.y = Math.min(1.95, room.fix - 0.85) - ROW[0] * 1.66;
    }
    o.z = 0.2; o.y += Math.max(0, unit(scroll - (FILM_SCREENS - 1) * fh));
    return o;
  }
  const spots = works.map(() => ({ x: 0, y: 0, w: 1, h: 1, dx: 0, dy: 0 }));
  function rowPose(o, k) {
    const s = spots[k], cy = s.y - scroll, h = unit(s.h), [x, y] = world(s.x, cy);
    signPose(o, k, h, [unit(s.w), h]);
    o.x = x; o.y = y; o.z = 0;
    o.yaw = -0.52 + clamp((cy - vh / 2) / vh, -0.8, 0.8) * 0.5 + swing[k] * 1.04;
    o.w = 0.23 * h; o.t = 0.032 * h;
    return o;
  }
  function ringPose(o, cx, cy, r) {
    eyeAngles(o.a, ROUND); o.d.fill(0);
    const [x, y] = world(cx, cy);
    o.L = 2 * Math.PI * unit(r); o.x = x; o.y = y; o.z = 0; o.yaw = 0; o.pitch = 0; o.roll = 0;
    o.w = Math.min(0.5, unit(r) * 0.8); o.t = Math.min(0.12, unit(r) * 0.12); o.foot = 0;
    return o;
  }
  function viewPose(o, k) {
    const r = viewSlot.getBoundingClientRect(), h = unit(r.height), [x, y] = world(r.left + r.width / 2, r.top + r.height / 2);
    signPose(o, k, h, [unit(r.width), h]);
    o.x = x; o.y = y; o.z = 0; o.yaw += look.x * 0.35; o.pitch -= look.y * 0.2;
    o.w = 0.2 * Math.min(h, 4); o.t = 0.028 * Math.min(h, 4);
    return o;
  }

  const stagger = (e, k, s) => ease(clamp(e * (1 + s) - s * k / (COUNT - 1)));
  // The last shot: the strips leave the list, become the eye again, and it closes.
  const endOpen = () => 1 - ease(span(E, 0.74, 0.98));
  const endSpot = () => { const [x, y] = world(end.x, end.y - scroll); return [Math.min(unit(end.w) / 6.9, unit(end.h) / 4.6), [x, y]]; };
  // Where strip k is right now, ignoring an open project.
  function livePose(o, k) {
    if (E > 0 && P > T.rows) {
      const e = ease(clamp(span(E, 0, 0.66) * 1.5 - 0.5 * k / (COUNT - 1))), [s, c] = endSpot();
      return e <= 0 ? rowPose(o, k) : blend(o, rowPose(A, k), eyePose(B, k, endOpen(), s, c), e);
    }
    const u = span(P, T.bars + 0.05, T.barsEnd - 0.05) * COUNT;
    if (P <= T.eye) return eyePose(o, k, open);
    if (P < T.halls) return blend(o, eyePose(A, k, open), hallPose(B, k), stagger(span(P, T.eye, T.halls), k, 0.5));
    if (P <= T.hallsEnd) return hallPose(o, k);
    if (P < T.bars) return blend(o, hallPose(A, k), barPose(B, k, 0), stagger(span(P, T.hallsEnd, T.bars), k, 0.45), 0.7);
    if (P <= T.barsEnd) return barPose(o, k, u);
    if (P < T.signs) return blend(o, barPose(A, k, COUNT), castPose(B, k), stagger(span(P, T.barsEnd, T.signs), k, 0.7), 0.6);
    if (P <= T.signsEnd) return castPose(o, k);
    if (P < T.rows) {
      const e = stagger(span(P, T.signsEnd, T.rows), k, 0.35);
      blend(o, castPose(A, k), rowPose(B, k), e);
      if (!wide) o.x = lerp(A.x, B.x, out(clamp(e * 2.6))); // on a phone: into the column first, so the names stay clear
      return o;
    }
    return rowPose(o, k);
  }

  function ballAt(p, now) {
    const s = eyeSize(), [ex, ey] = eyeCentre(), h = hall(), a = axis(h), b = bars();
    const on = (d) => [h.x + a[0] * d * h.s, h.y + a[1] * d * h.s, h.z + a[2] * d * h.s];
    const eye = [ex + look.x * 0.55 * s, ey + look.y * 0.4 * s, 0.25 * s, 0.43 * s * clamp(open * 1.3 - 0.1)];
    const back = on(-6.2), front = on(5.9), rr = 0.34 * h.s, small = wide ? 0.3 : 0.24;
    if (p <= T.eye) return eye;
    if (p < 0.72) { const e = ease(span(p, T.eye, 0.72)); return [lerp(eye[0], back[0], e), lerp(eye[1], back[1], e), lerp(eye[2], back[2], e), lerp(eye[3], rr, e)]; }
    if (p < 1.4) { const e = span(p, 0.72, 1.4), q = on(lerp(-6.2, 5.9, ease(e) * 0.6 + e * 0.4)); return [q[0], q[1], q[2], rr]; }
    const top = (k, u) => [barX(k), barTop(k, u) + small, 0, small];
    if (p < T.bars + 0.05) {
      const e = span(p, 1.4, T.bars + 0.05), q = top(0, 0), m = ease(e);
      return [lerp(front[0], q[0], m), lerp(front[1], q[1], e * e) + Math.sin(Math.PI * e) * (wide ? 2.2 : 1.1), lerp(front[2], 0, m), lerp(rr, small, m)];
    }
    if (p <= T.barsEnd - 0.05) {
      const u = span(p, T.bars + 0.05, T.barsEnd - 0.05) * COUNT, k = Math.min(COUNT - 1, Math.floor(u)), f = u - k, q = top(k, u);
      if (f < 0.5 || k === COUNT - 1) return q;
      const e = (f - 0.5) / 0.5, r = top(k + 1, k + 1), lift = 0.55 + 0.25 * Math.abs(r[1] - q[1]);
      return [lerp(q[0], r[0], e), lerp(q[1], r[1], e) + 4 * lift * e * (1 - e), 0, small];
    }
    const gone = Math.max(0, unit(scroll - (FILM_SCREENS - 1) * fh));
    const last = top(COUNT - 1, COUNT), rest = wide ? [0, -2.5 + gone, 0.4, 0.2] : [0, -4.35 + gone, 0.4, 0.15];
    if (p < T.signsEnd) {
      const e = span(p, T.barsEnd - 0.05, T.signs + 0.1), hopY = Math.abs(Math.sin(Math.PI * Math.pow(e, 0.75) * 2.5)) * (1 - e) * 2.6;
      return [lerp(last[0], rest[0], ease(e)), lerp(last[1], rest[1], ease(e)) + hopY, lerp(0, rest[2], e), lerp(small, rest[3], e)];
    }
    const e = ease(span(p, T.signsEnd, T.rows)), m = marker(now);
    if (E > 0 && p > T.rows) {
      const q = ease(span(E, 0.1, 0.66)), [s, c] = endSpot(), o = endOpen();
      return [lerp(m[0], c[0] + look.x * 0.5 * s, q), lerp(m[1], c[1] + look.y * 0.36 * s, q), lerp(0, 0.25 * s, q), lerp(m[3], 0.43 * s * clamp(o * 1.3 - 0.1), q)];
    }
    return [lerp(rest[0], m[0], e), lerp(rest[1], m[1], e) + Math.sin(Math.PI * e) * 0.8, lerp(rest[2], 0, e), lerp(rest[3], m[3], e)];
  }
  // In the list the ball waits in front of the active project's name and hops when that changes.
  function marker(now) {
    const s = spots[active], r = unit(s.dot);
    if (dot.k !== active) { dot.from = dot.k < 0 ? null : [dot.x, dot.y]; dot.k = active; dot.at = now; }
    let x = s.dx, y = s.dy;
    if (dot.from) {
      const e = clamp((now - dot.at) / 380);
      x = lerp(dot.from[0], x, ease(e)) - Math.sin(Math.PI * e) * (wide ? 46 : 0); y = lerp(dot.from[1], y, ease(e));
      if (e >= 1) dot.from = null;
    }
    dot.x = x; dot.y = y;
    const [wx, wy] = world(x, y - scroll);
    return [wx, wy, 0, r];
  }

  /* ---------- one frame ---------- */
  const pts = new Float32Array(2 * (N + 1));
  const centres = [];
  for (let k = 0; k < COUNT; k++) centres.push(new Float32Array(3 * 24));
  function place(k, p, keep) {
    const b = trace(p.a, p.L, pts), f = p.foot;
    const ax = lerp(b.cx, 0, f), ay = lerp(b.cy, 0, f);
    gfx.setStrip(k, pts, p.d, p.a, ax, ay, p);
    if (!keep) return;
    const cy = Math.cos(p.yaw), sy = Math.sin(p.yaw), cp = Math.cos(p.pitch), sp = Math.sin(p.pitch), c = centres[k];
    for (let j = 0; j < 24; j++) {
      const i = Math.round(j * N / 23), x = pts[2 * i] - ax, y = pts[2 * i + 1] - ay, d = p.d[i], Y = y * cp - d * sp, Z = y * sp + d * cp;
      const q = project(p.x + x * cy + Z * sy, p.y + Y, p.z - x * sy + Z * cy);
      c[2 * j] = q[0]; c[2 * j + 1] = q[1];
    }
  }
  const hide = (k) => { M.a.fill(0); M.d.fill(0); M.L = 0; M.w = 0; M.t = 0; M.x = 0; M.y = -90; M.z = 0; M.foot = 0; M.hot = 0; place(k, M); };

  let raf = 0, last = 0, slow = 0, lastMode = '';
  function wake() { if (!raf && !document.hidden) { last = 0; raf = requestAnimationFrame(tick); } }

  function tick(now) {
    raf = 0;
    const dt = last ? Math.min(50, now - last) : 16;
    if (last && now - last > 26) slow++; else if (slow > 0) slow -= 0.34;
    last = now;
    if (slow > 14 && dpr > 1) { slow = 0; dpr = Math.max(1, dpr - 0.35); gfx.resize(vw, vh, dpr); }
    let busy = false;

    scroll = window.scrollY;
    goal = clamp(scroll / fh, 0, FILM_SCREENS + 1);
    const move = goal - P;
    if (Math.abs(move) > 0.0006) { P += move * (1 - Math.exp(-dt / 85)); busy = true; } else P = goal;

    const last3 = span(scroll, end.top - vh * 0.78, end.bottom - vh), pull = last3 - E;
    if (Math.abs(pull) > 0.0008) { E += pull * (1 - Math.exp(-dt / 110)); busy = true; } else E = last3;

    // The opening: the lids part.
    if (!opened) {
      if (introAt < 0) introAt = now;
      const t = now - introAt + (P > 0.05 ? 4000 * P : 0);
      const lift = span(t, 420, 1500);
      open = out(lift) - 0.1 * Math.sin(Math.PI * span(t, 1380, 1800));
      if (t > 1900) { open = 1; opened = true; schedule(); }
      busy = true;
    } else if (blinkAt >= 0) {
      const t = (now - blinkAt) / 300; open = t >= 1 ? 1 : 1 - Math.pow(Math.sin(Math.PI * t), 2) * 0.96;
      if (t >= 1) blinkAt = -1; busy = true;
    }
    for (const c of ['x', 'y']) {
      const d = look['t' + c] - look[c];
      if (Math.abs(d) > 0.002) { look[c] += d * (1 - Math.exp(-dt / 140)); if (P < T.halls || E > 0 || view) busy = true; }
    }

    const inRows = P > T.rows - 0.02;
    for (let k = 0; k < COUNT; k++) {
      const want = hover === k && inRows ? 1 : 0, d = want - swing[k];
      if (Math.abs(d) > 0.002) { swing[k] += d * (1 - Math.exp(-dt / 130)); busy = true; } else swing[k] = want;
    }
    for (let k = 0; k < COUNT; k++) {
      const d = (picked === k ? 1 : 0) - lift[k];
      if (Math.abs(d) > 0.004) { lift[k] += d * (1 - Math.exp(-dt / 90)); busy = true; } else lift[k] = picked === k ? 1 : 0;
    }
    if (dot.from) busy = true;

    // Colours: each new ground opens as a circle from where the ball is.
    const reach = Math.hypot(vw, vh) * 1.02, px = (q) => { const c = project(q[0], q[1], q[2]); return [c[0] * canvas.width / vw, canvas.height - c[1] * canvas.height / vh]; };
    const e1 = span(P, 1.36, 1.82), e2 = span(P, 3.06, 3.55), k1 = canvas.width / vw;
    const w1 = [...px(ballAt(1.4, now)), e1 > 0 ? inOut(e1) * reach * k1 : -2], w2 = [...px(ballAt(3.1, now)), e2 > 0 ? inOut(e2) * reach * k1 : -2];
    const first = mix3(NIGHT, COBALT, opened ? 1 : ease(clamp(open)));
    let ground = mix3(mix3(first, SKY, ease(e1)), BOUNCE, ease(e2));
    let inside = mix3(mix3(rgb('#5f8dff'), rgb('#2350e0'), ease(e1)), rgb('#1f4be0'), ease(e2));
    let wall = P < 1.6 ? lerp(-1.5, -4.6, ease(span(P, T.eye, T.halls))) + ease(span(P, 1.3, 1.6)) * 3.3 : P < 3.4 ? -1.3 : -1.0;
    if (P > T.signsEnd) wall = lerp(-1.0, -0.42, span(P, T.signsEnd, T.rows));
    let dark = lerp(0.62, 0.34, Math.max(ease(e1) * 0.7, ease(e2)));

    const dusk = ease(span(E, 0.1, 0.6));
    ground = mix3(ground, [0.12, 0.17, 0.36], dusk); inside = mix3(inside, rgb('#5f8dff'), dusk);

    let ball = ballAt(P, now), iris = [0, 0, 0], hero = -1, front = 0, cover = [0, 0, 0, 0], over = false, viewReady = false;
    for (let k = 0; k < COUNT; k++) { livePose(M, k); M.hot = 0; M.w *= 1 + 0.5 * lift[k]; M.t *= 1 + 0.6 * lift[k]; place(k, M, true); }
    const [bx0, by0] = project(ball[0], ball[1], ball[2]); pupil.x = bx0; pupil.y = by0; pupil.r = ball[3] * vh / VIEW_H;

    if (view) {
      const t = view.dir > 0 ? (now - view.at) : OPEN_MS - (now - view.at) * 1.9;
      const k = view.k, [cx, cy, r0] = view.from, far = Math.hypot(Math.max(cx, vw - cx), Math.max(cy, vh - cy)) * 1.06;
      hero = k; over = true; front = ease(span(t, 0, 200));
      // The strip closes into a small eye, holds for a beat, then the pupil opens into the project.
      const a = ease(span(t, 0, 270)), g = inOut(span(t, 400, 1010)), radius = r0 * Math.pow(far / r0, g), c = ease(span(t, 800, OPEN_MS));
      const from = view.prev >= 0 ? null : livePose(C, k);
      if (view.prev >= 0) { // stepping to the neighbouring project inside the view
        const s = ease(span(t - 1060, 0, OPEN_MS - 1060));
        ringPose(A, vw / 2, vh / 2, far); viewPose(B, k); A.w = B.w; A.t = B.t; A.x = B.x; A.y = B.y; blend(M, A, B, s);
      } else if (c <= 0) { ringPose(B, cx, cy, radius); blend(M, from, B, a); if (a >= 1) ringPose(M, cx, cy, radius); }
      else { ringPose(A, cx, cy, radius); viewPose(B, k); blend(M, A, B, c); }
      M.hot = 0; place(k, M);
      const e = ease(span(t, 60, 270)), [bx, by] = world(cx, cy), r1 = unit(r0) * 0.46;
      ball = [lerp(ball[0], bx, e), lerp(ball[1], by, e), lerp(ball[2], 0.1, e), g > 0 ? 0 : lerp(ball[3], r1, e)];
      const clip = view.prev >= 0 ? far * 2 : g <= 0 ? 0 : lerp(r0 * 0.46, radius, Math.min(1, g * 3));
      iris = [cx * k1, canvas.height - cy * canvas.height / vh, clip * k1];
      const light = view.prev >= 0 ? 1 : ease(span(t, 640, 1030)), room = mix3(NIGHT, COBALT, light);
      const seen = view.prev >= 0 ? 1 : span(t, 600, 860);
      if (g > 0) cover = [...room, 1 - seen];
      onScene.iris(cx, cy, t >= OPEN_MS || clip > far ? -1 : clip, css(room), seen);
      const settled = t >= 1030;
      if (settled) {
        for (let j = 0; j < COUNT; j++) if (j !== k) hide(j);
        iris[2] = 99999; ball[3] = 0; ground = COBALT; inside = rgb('#5f8dff'); wall = -1.1; dark = 0.55 * span(t, 1030, OPEN_MS); viewReady = true;
      } else if (g > 0) { ground = mix3(ground, room, g); dark *= 1 - g; }
      if (view.dir > 0 ? t < OPEN_MS : t > 0) busy = true;
      if (view.dir < 0 && t <= 0) { view = null; over = false; hero = -1; front = 0; cover = [0, 0, 0, 0]; iris = [0, 0, 0]; onScene.closed(); busy = true; for (let j = 0; j < COUNT; j++) { livePose(M, j); place(j, M, true); } ball = ballAt(P, now); }
    }

    const page = over ? null : P < 1.6 ? first : P < 3.3 ? SKY : WHITE;
    if (page) onScene.page(css(page));
    // While the list scrolls, the canvas travels with the document so the signs stay glued to their rows.
    const mode = over ? 'over' : inRows && goal > T.rows - 0.05 ? 'list' : 'film';
    if (mode !== lastMode) { canvas.dataset.mode = mode; if (mode !== 'list') canvas.style.transform = ''; lastMode = mode; }
    if (mode === 'list') canvas.style.transform = 'translate3d(0,' + scroll + 'px,0)';
    onScene.progress(P, end.top - scroll < 34);

    gfx.draw({ c0: first, c1: SKY, c2: WHITE, c3: NIGHT, foot: canvas.height - (end.top - scroll) * canvas.height / vh, w1, w2, shade: viewReady ? [0.03, 0.07, 0.3] : mix3(mix3(first.map((v) => v * 0.3), [0.02, 0.05, 0.24], ease(e1)), [0.1, 0.2, 0.46], ease(e2)), ground, inside, top: over && inRows ? canvas.height - 64 * k1 : 1e6, wall, dark, front, room: cover, soft: 5.5, paint: !over, ball, iris, hero });
    if (mouse) hoverAt(mouse[0], mouse[1]);
    if (busy) raf = requestAnimationFrame(tick); else last = 0;
  }

  /* ---------- glances and blinks: only while the eye is on screen and nothing else moves ---------- */
  let timer = 0;
  function schedule() {
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (!document.hidden && P < 0.2 && !view) {
        if (Math.random() < 0.4) { blinkAt = performance.now(); }
        else if (performance.now() > look.until) { look.tx = (Math.random() * 2 - 1) * 0.8; look.ty = (Math.random() * 2 - 1) * 0.6; }
        wake();
      }
      schedule();
    }, 2600 + Math.random() * 2600);
  }

  /* ---------- picking ---------- */
  function nearest(x, y, limit) {
    let best = -1, near = limit * limit;
    for (let k = 0; k < COUNT; k++) {
      const c = centres[k];
      for (let j = 0; j < 23; j++) {
        const ax = c[2 * j], ay = c[2 * j + 1], bx = c[2 * j + 2] - ax, by = c[2 * j + 3] - ay, l = bx * bx + by * by || 1;
        const t = clamp(((x - ax) * bx + (y - ay) * by) / l), d = (ax + bx * t - x) ** 2 + (ay + by * t - y) ** 2;
        if (d < near) { near = d; best = k; }
      }
    }
    return best;
  }
  function hoverAt(x, y) {
    const k = view || P > T.rows - 0.05 || Math.hypot(x - pupil.x, y - pupil.y) < pupil.r ? -1 : nearest(x, y, 20);
    onScene.tip(k, x, y);
    if (k !== picked) { picked = k; wake(); }
  }

  /* ---------- layout ---------- */
  function measure() {
    vw = document.documentElement.clientWidth;
    vh = canvas.offsetHeight || innerHeight; fh = frame.offsetHeight || innerHeight;
    wide = vw / vh > 0.95; W = VIEW_H * vw / vh;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    gfx.resize(vw, vh, dpr);
    spotRows();
    wake();
  }
  function spotRows() {
    const top = window.scrollY;
    slots.forEach((slot, k) => {
      const r = slot.getBoundingClientRect(), s = spots[k];
      s.x = r.left + r.width / 2; s.y = r.top + top + r.height / 2; s.w = r.width; s.h = r.height;
      const n = names[k].getClientRects()[0] || names[k].getBoundingClientRect(), line = parseFloat(getComputedStyle(names[k]).fontSize);
      s.dot = Math.max(4.5, line * 0.12); s.dx = n.left - (wide ? line * 0.36 : s.dot * 2.1); s.dy = n.top + top + n.height * 0.53;
    });
    const at = (q, foot = 0) => { let n = frame.querySelector(q), y = foot * n.offsetHeight; for (; n && n !== frame; n = n.offsetParent) y += n.offsetTop; return unit(vh / 2 - y); };
    room.name = at('h1'); room.note = at('.cap-decide'); room.fix = at('.cap-fix', 1);
    const f = endSlot.getBoundingClientRect(), box = endSlot.closest('.end').getBoundingClientRect();
    end.x = f.left + f.width / 2; end.y = f.top + top + f.height / 2; end.w = f.width; end.h = f.height; end.top = box.top + top; end.bottom = box.bottom + top;
    wake();
  }

  addEventListener('scroll', () => { if (mouse) { mouse = null; hoverAt(-99, -99); } pickActive(); wake(); }, { passive: true });
  addEventListener('resize', measure);
  new ResizeObserver(spotRows).observe(works[0].parentElement);
  document.fonts && document.fonts.ready.then(spotRows);
  document.addEventListener('visibilitychange', wake);
  addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    mouse = [e.clientX, e.clientY];
    look.tx = clamp((e.clientX / vw) * 2 - 1, -1, 1); look.ty = clamp(1 - (e.clientY / vh) * 2, -1, 1); look.until = performance.now() + 6000;
    if (P < T.rows) hoverAt(mouse[0], mouse[1]);
    if (P < T.halls || E > 0 || view) wake();
  }, { passive: true });
  document.documentElement.addEventListener('pointerleave', () => { mouse = null; hoverAt(-99, -99); });
  frame.addEventListener('click', (e) => {
    if (view || e.target.closest('a,button')) return;
    const k = nearest(e.clientX, e.clientY, e.pointerType === 'touch' ? 30 : 20);
    if (k >= 0) onPick(k);
  });
  // The ball marks the row under the pointer or focus; on touch, the row in the middle of the screen.
  const coarse = matchMedia('(hover: none)');
  function pickActive() {
    if (!coarse.matches || view) return;
    const y = window.scrollY + vh * 0.42; let best = 0, near = 1e9;
    spots.forEach((s, k) => { const d = Math.abs(s.y - y); if (d < near) { near = d; best = k; } });
    active = best;
  }
  works.forEach((w, k) => {
    w.addEventListener('pointerenter', (e) => { if (e.pointerType !== 'mouse') return; hover = k; active = k; wake(); });
    w.addEventListener('pointerleave', () => { if (hover === k) hover = -1; wake(); });
    names[k].addEventListener('focus', () => { active = k; wake(); });
  });
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); cancelAnimationFrame(raf); raf = 0; onScene.lost(); });

  function origin(k) {
    if (P > T.rows - 0.3) { const s = spots[k], y = s.y - window.scrollY; if (y > -s.h && y < vh + s.h) return [s.x, y, Math.min(s.w, s.h) * 0.42]; }
    if (P > T.rows - 0.3) return [vw / 2, vh / 2, 60];
    const c = centres[k]; let x = 0, y = 0;
    for (let j = 0; j < 24; j++) { x += c[2 * j] / 24; y += c[2 * j + 1] / 24; }
    return [clamp(x, 40, vw - 40), clamp(y, 40, vh - 40), Math.min(vw, vh) * 0.085];
  }
  measure();
  // Arriving in the middle of the page: no opening, no fast-forward.
  if (window.scrollY > 40) { P = clamp(window.scrollY / fh, 0, FILM_SCREENS + 1); open = 1; opened = true; schedule(); }

  return {
    wake, spotRows,
    show(k, instant) {
      const now = performance.now();
      active = k; hover = -1; picked = -1; onScene.tip(-1); look.tx = 0; look.ty = 0;
      if (instant) { open = 1; if (!opened) { opened = true; schedule(); } }
      view = { k, at: instant ? now - OPEN_MS : now, dir: 1, from: origin(k), prev: -1 };
      wake();
    },
    step(k) { if (!view) return; view = { k, at: performance.now() - 1060, dir: 1, from: view.from, prev: view.k }; active = k; wake(); },
    hide() {
      if (!view) return;
      const k = view.k; view = { k, at: performance.now(), dir: -1, from: view.from, prev: -1 };
      const o = origin(k); view.from = o; active = k; wake();
    }
  };
}
