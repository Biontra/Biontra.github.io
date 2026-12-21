import { N, COUNT, LENGTHS, ROUND, SIGNS, eyeAngles, barAngles, stillSVG } from './ribbon.js';
import { createFilm } from './film.js';
import { mountDemo } from './demos.js';

const I = window.PortfolioI18n;
const $ = (q, root = document) => root.querySelector(q);
const works = Array.from(document.querySelectorAll('.work'));
const slugs = works.map((w) => w.dataset.project);
const root = document.documentElement;
const view = $('#view'), ground = $('#view-ground'), body = $('.view-body'), tip = $('#tip'), frame = $('.frame'), canvas = $('#screen');
const outside = [$('.bar'), $('#main'), $('#contact'), $('.skip')];
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
let film = null, current = -1, cleanup = () => {}, returnTo = null, copyTimer;

function el(tag, className, key) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (key) node.textContent = I.t(key);
  return node;
}

/* ---------- captions: the words do what the strips do ---------- */
const caps = ['decide', 'check', 'fix'].map((name) => ({ name, box: $('.cap-' + name), line: $('.cap-' + name + ' .cap-line'), words: [], state: '' }));
const [decide, check, fix] = caps;
const opening = $('.opening');
const SHOW = { decide: [0.62, 1.5], check: [1.72, 3.1], fix: [3.4, 9] };
const TILT = [-9, 7, -5, 10, -8, 6, -11];
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const out = (t) => 1 - Math.pow(1 - t, 3);

function splitWords() {
  for (const cap of caps) {
    const text = I.t(cap.line.dataset.i18n);
    cap.line.textContent = '';
    cap.words = text.split(' ').map((word, i, all) => {
      const span = el('span', 'w'); span.textContent = word; cap.line.append(span);
      if (i < all.length - 1) cap.line.append(' ');
      return span;
    });
    cap.lefts = cap.words.map((w) => w.offsetLeft);
  }
}
function moveCaptions(P) {
  // The opening words leave the way an eye does: they close to a line.
  const shut = clamp((P - 0.05) / 0.37), lid = shut * shut * (3 - 2 * shut) * 50;
  opening.style.transform = P > 0 ? 'translate3d(0,' + (-Math.min(P, 0.5) * frame.offsetHeight * 0.1).toFixed(1) + 'px,0)' : '';
  for (const part of opening.children) part.style.clipPath = lid > 0 ? 'inset(' + lid.toFixed(2) + '% -20px)' : '';
  opening.style.visibility = lid >= 50 ? 'hidden' : '';
  for (const cap of caps) {
    const on = P > SHOW[cap.name][0] && P < SHOW[cap.name][1] ? 'on' : '';
    if (on !== cap.state) { cap.box.classList.toggle('on', !!on); cap.state = on; }
    if (!on) continue;
    const n = cap.words.length;
    cap.words.forEach((w, i) => {
      if (cap === decide) { // one pile comes apart
        const e = out(clamp((P - 0.62) / 0.42));
        w.style.transform = e < 1 ? 'translateX(' + (-cap.lefts[i] * (1 - e)).toFixed(1) + 'px)' : '';
      } else if (cap === check) { // each word drops when the ball lands
        const at = 1.8 + (i + 0.5) * 0.6 / n, t = clamp((P - at) / 0.16);
        const y = -0.26 * (1 - t * t) - 0.08 * Math.sin(Math.PI * clamp((P - at - 0.16) / 0.12));
        w.style.transform = P < at + 0.3 ? 'translateY(' + y.toFixed(3) + 'em)' : '';
      } else { // crooked words get straightened
        const t = clamp((P - 3.42 - i * 0.05) / 0.3), e = out(t);
        w.style.transform = t < 1 ? 'translateY(' + ((i % 2 ? 0.16 : -0.14) * (1 - e)).toFixed(3) + 'em) rotate(' + (TILT[i % TILT.length] * (1 - e)).toFixed(2) + 'deg)' : '';
      }
    });
  }
}

/* ---------- the project view ---------- */
function projectURL(index) {
  const url = new URL(location.href);
  url.searchParams.set('project', slugs[index]); url.searchParams.set('lang', I.language); url.hash = 'projects';
  return url;
}
function listURL() {
  const url = new URL(location.href); url.searchParams.delete('project'); url.hash = 'projects';
  return url;
}
function shareControl(index) {
  const share = el('div', 'project-share');
  const copy = el('button', 'project-button', 'Copy link'); copy.type = 'button';
  const feedback = el('p', 'share-feedback'); feedback.setAttribute('role', 'status');
  copy.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(projectURL(index).href);
      if (!copy.isConnected) return;
      copy.textContent = I.t('Link copied'); feedback.textContent = I.t('Link copied');
      clearTimeout(copyTimer); copyTimer = setTimeout(() => { copy.textContent = I.t('Copy link'); feedback.textContent = ''; }, 2400);
    } catch (_) {
      if ($('input', share)) return;
      const input = el('input', 'share-url'); input.type = 'text'; input.readOnly = true; input.value = projectURL(index).href;
      input.setAttribute('aria-label', I.t('Copy this link')); share.append(input); input.focus(); input.select();
      feedback.textContent = I.t('Copy this link');
    }
  });
  share.append(copy, feedback);
  return share;
}
function stepControl(index) {
  const nav = el('nav', 'project-step'); nav.setAttribute('aria-label', I.t('Project navigation'));
  for (const [key, arrow, by] of [['Previous project', '←', -1], ['Next project', '→', 1]]) {
    const to = (index + by + works.length) % works.length;
    const button = el('button', 'step'); button.type = 'button'; button.setAttribute('aria-label', I.t(key) + ': ' + I.t(works[to].dataset.short));
    const mark = el('span'); mark.setAttribute('aria-hidden', 'true'); mark.textContent = arrow;
    const name = el('span', 'step-name', works[to].dataset.short);
    if (by < 0) button.append(mark, name); else button.append(name, mark);
    button.addEventListener('click', () => { step(to); history.pushState({ inPage: true }, '', projectURL(to)); $('.view-close').focus({ preventScroll: true }); });
    nav.append(button);
  }
  return nav;
}
function fill(index) {
  cleanup(); cleanup = () => {}; clearTimeout(copyTimer);
  const work = works[index]; body.replaceChildren();
  const title = el('h2', 'view-title'); title.id = 'view-title'; title.innerHTML = $('.work-open', work).innerHTML;
  const status = $('.work-status', work).cloneNode(true); status.className = 'view-status';
  const summary = $('.work-summary', work).cloneNode(true); summary.className = 'view-summary';
  body.append(status, title, summary);
  for (const child of $('.work-more', work).children) body.append(child.cloneNode(true));
  I.apply(body);
  body.querySelectorAll('img').forEach((img) => { img.loading = 'eager'; img.decoding = 'async'; });
  const actions = $('.project-actions', body); if (actions) summary.after(actions);
  if (slugs[index] === 'mixen' || slugs[index] === 'kilit') {
    const demo = mountDemo(slugs[index], el, I); $('.flow', body).replaceWith(demo.node); cleanup = demo.stop;
  }
  body.append(shareControl(index), stepControl(index));
  if (!film) $('.view-sign').innerHTML = stillSign(index);
}
function open(index, { push = false, instant = false } = {}) {
  if (current === index) return;
  if (current >= 0) { step(index); return; }
  current = index; returnTo = document.activeElement && document.activeElement !== document.body ? document.activeElement : $('.work-open', works[index]);
  if (film && instant) works[index].scrollIntoView({ block: 'center', behavior: 'instant' });
  view.hidden = false; ground.hidden = false; view.scrollTop = 0;
  if (film && !instant) iris(0, 0, 0);
  fill(index);
  root.classList.add('locked'); outside.forEach((node) => { node.inert = true; });
  if (push) history.pushState({ inPage: true }, '', projectURL(index));
  $('.view-close').focus({ preventScroll: true });
  if (film) film.show(index, instant); else iris(0, 0, -1);
}
function step(index) { current = index; fill(index); view.scrollTop = 0; if (film) film.step(index); }
function close() {
  if (current < 0) return;
  const index = current; current = -1; cleanup(); cleanup = () => {};
  outside.forEach((node) => { node.inert = false; }); root.classList.remove('locked');
  const target = returnTo && returnTo.isConnected && returnTo.closest('.work') !== null ? $('.work-open', works[index]) : returnTo;
  const box = works[index].getBoundingClientRect();
  if (window.scrollY > works[0].offsetTop - innerHeight && (box.top < 0 || box.bottom > innerHeight)) works[index].scrollIntoView({ block: 'center', behavior: 'instant' });
  if (target && target.focus) target.focus({ preventScroll: true });
  if (film) film.hide(); else { view.hidden = true; ground.hidden = true; }
}
function leave() { // back button when the project was opened here, otherwise just drop the parameter
  if (history.state && history.state.inPage) { const at = current; history.back(); setTimeout(() => { if (current === at && at >= 0) { history.replaceState(null, '', listURL()); close(); } }, 250); }
  else { history.replaceState(null, '', listURL()); close(); }
}
function iris(x, y, r, color = '', alpha = 1) {
  const clip = r < 0 ? 'none' : 'circle(' + r.toFixed(1) + 'px at ' + x.toFixed(1) + 'px ' + y.toFixed(1) + 'px)';
  view.style.clipPath = clip; ground.style.clipPath = clip;
  ground.style.background = color; view.style.opacity = alpha < 1 ? alpha.toFixed(3) : '';
}
function requested() {
  const params = new URL(location.href).searchParams;
  let index = slugs.indexOf(params.get('project'));
  if (index < 0 && location.hash.startsWith('#project-')) index = slugs.indexOf(location.hash.slice(9));
  return index;
}

/* ---------- still version ---------- */
function stillSign(index) {
  const s = SIGNS[slugs[index]], length = 2.5 / Math.max(s.box.w, s.box.h);
  return stillSVG([{ angles: s.angles, depth: s.depth, length, width: 0.55 }], [-1.55, -1.5, 3.1, 3]);
}
function goStill() {
  film = null; root.classList.remove('live'); root.classList.add('still');
  root.style.removeProperty('--page');
  opening.style.cssText = ''; for (const part of opening.children) part.style.clipPath = ''; caps.forEach((c) => c.words.forEach((w) => { w.style.transform = ''; }));
  const made = (fn, i) => fn(new Float32Array(N), i);
  const eye = LENGTHS.map((length, k) => ({ angles: made(eyeAngles, k < 4 ? 0.92 : ROUND), length, width: k < 4 ? 0.62 : 0.46, z: k < 4 ? 0.34 + 0.07 * (3 - k) : 0.1 - 0.12 * (k - 4) }));
  $('.still-eye').innerHTML = stillSVG(eye, [-3.9, -2.4, 7.8, 4.8], { yaw: -0.3, pitch: 0.18, extra: '<circle r=".43" fill="#070c1c"/><circle cx="-.13" cy="-.16" r=".09" fill="#fff"/>' });
  works.forEach((w, k) => { $('.sign', w).innerHTML = stillSign(k); });
  const shut = [{ angles: eyeAngles(new Float32Array(N), Math.PI - 0.02), length: 13, width: 0.5 }];
  $('.end-eye').innerHTML = stillSVG(shut, [-3.9, -1.2, 7.8, 2.4], { yaw: -0.3, pitch: 0.18 });
}

/* ---------- start ---------- */
splitWords();
if (reduced.matches) goStill();
else {
  root.classList.add('live');
  let light = null, page = '';
  film = createFilm({
    canvas, works, frame, viewSlot: $('.view-sign'), endSlot: $('.end-eye'),
    onPick: (k) => open(k, { push: true }),
    onScene: {
      iris, closed() { view.hidden = true; ground.hidden = true; iris(0, 0, 0); body.replaceChildren(); },
      page(color) { if (color !== page) { page = color; root.style.setProperty('--page', color); } },
      progress(P, atEnd) {
        moveCaptions(P);
        const now = P > 1.5; if (now !== light) { light = now; root.classList.toggle('on-light', now); }
        root.classList.toggle('in-list', P > 4.46);
        root.classList.toggle('at-end', atEnd);
      },
      tip(k, x, y) {
        frame.style.cursor = k >= 0 ? 'pointer' : '';
        if (k < 0) { tip.hidden = true; return; }
        tip.hidden = false; tip.textContent = I.t(works[k].dataset.short);
        tip.style.transform = 'translate(' + Math.min(x + 16, innerWidth - 180) + 'px,' + (y + 18) + 'px)';
      },
      lost: goStill
    }
  });
  if (!film) goStill();
}

works.forEach((work, index) => {
  $('.work-open', work).addEventListener('click', (event) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.button) return;
    event.preventDefault(); open(index, { push: true });
  });
});
$('.view-close').addEventListener('click', leave);
document.addEventListener('keydown', (event) => {
  if (current < 0) return;
  if (event.key === 'Escape') { event.preventDefault(); leave(); }
  if (event.key === 'Tab') { // keep focus inside the open project
    const items = Array.from(view.querySelectorAll('a[href],button,input,summary')).filter((n) => !n.disabled && n.offsetParent);
    const first = items[0], end = items[items.length - 1];
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); end.focus(); }
    else if (!event.shiftKey && document.activeElement === end) { event.preventDefault(); first.focus(); }
  }
});
addEventListener('popstate', () => {
  const language = new URL(location.href).searchParams.get('lang');
  if ((language === 'tr' || language === 'en') && language !== I.language) I.set(language);
  const index = requested();
  if (index < 0) close(); else open(index);
  // The browser clears the focus after this event, so put it back a moment later.
  setTimeout(() => { if (current >= 0 && !view.contains(document.activeElement)) $('.view-close').focus({ preventScroll: true }); }, 0);
});
document.addEventListener('portfolio:language', () => {
  splitWords(); caps.forEach((c) => { c.state = ''; c.box.classList.remove('on'); });
  if (current >= 0) fill(current);
  if (film) film.spotRows();
});
// The open project scrolls by itself, and its sign has to move with the page.
view.addEventListener('scroll', () => { if (film) film.wake(); }, { passive: true });
document.fonts && document.fonts.ready.then(() => { splitWords(); if (film) film.wake(); });
addEventListener('resize', () => { for (const c of caps) c.lefts = c.words.map((w) => w.offsetLeft); });
reduced.addEventListener('change', () => location.reload());

const wanted = requested();
if (wanted >= 0) open(wanted, { instant: true });
