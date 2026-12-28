// How To-do's lists move, in the app and in its widget: what stays glides to its new place, what
// leaves fades where it was, and what's new fades in once there's room.
import { reducedMotion } from './motion.js';

const EASE = 'cubic-bezier(.4, 0, .1, 1)'; // eases both ways and never overshoots, so rows don't bump into each other
const keyOf = (el) => el.dataset.id || el.dataset.key || el;

// Of the rows that stayed, the ones that changed places with others (everything outside the longest run still in order).
function movedPast(order) {
  const best = [], from = [];
  let end = -1;
  order.forEach((x, i) => {
    best[i] = 1; from[i] = -1;
    for (let j = 0; j < i; j++) if (order[j] < x && best[j] >= best[i]) { best[i] = best[j] + 1; from[i] = j; }
    if (end < 0 || best[i] > best[end]) end = i;
  });
  const still = new Set();
  for (let i = end; i >= 0; i = from[i]) still.add(i);
  return new Set(order.map((_, i) => i).filter((i) => !still.has(i)));
}

/**
 * Run `redraw`, which may rebuild everything in `box` (the scrolling area), and animate the change.
 * `selector` finds the rows; rebuilt ones are matched by data-id or data-key.
 */
export function glide(box, selector, redraw) {
  if (reducedMotion() || !box.getClientRects().length) { redraw(); return; }
  const rows = () => [...box.querySelectorAll(selector)].filter((el) => !el.classList.contains('td-ghost'))
    .map((el) => ({ el, key: keyOf(el), r: el.getBoundingClientRect() })).filter((x) => x.r.height);
  const old = box.getBoundingClientRect(), seen = (r, area) => r.bottom > area.top && r.top < area.bottom;
  const leaving = [...box.querySelectorAll('.td-ghost')].map((el) => [el, el.parentElement]);
  const was = new Map(rows().map((x, i) => [x.key, { ...x, i, home: x.el.parentElement, opacity: getComputedStyle(x.el).opacity }]));
  redraw();
  const area = box.getBoundingClientRect(), now = rows();
  const homeOf = (el) => (el.isConnected && el.getClientRects().length ? el : box);
  for (const [el, home] of leaving) homeOf(home).append(el); // still fading from the change before

  // Gone, or now somewhere out of sight: the old row fades where it was, drifting the way it went.
  const here = new Map(now.map((x) => [x.key, x]));
  let gone = 0;
  for (const [key, x] of was) {
    const to = here.get(key);
    if (!seen(x.r, old) || (to && seen(to.r, area)) || (to && to.el === x.el)) continue;
    gone++;
    const g = x.el, drift = to ? Math.sign(to.r.top - x.r.top) * 34 : 0;
    g.classList.add('td-ghost');
    g.classList.remove('on');
    g.removeAttribute('data-id');
    g.inert = true;
    Object.assign(g.style, { left: `${x.r.left - area.left + box.scrollLeft}px`, top: `${x.r.top - area.top + box.scrollTop}px`, width: `${x.r.width}px`, height: `${x.r.height}px` });
    homeOf(x.home).append(g);
    g.animate([{ opacity: x.opacity, transform: 'none' }, { opacity: 0, transform: drift ? `translateY(${drift}px)` : 'scale(.97)' }],
      { duration: drift ? 300 : 220, easing: 'cubic-bezier(.3, 0, .3, 1)', fill: 'forwards' }).finished.catch(() => {}).then(() => g.remove());
  }

  const stayed = now.filter((x) => was.has(x.key)), past = movedPast(stayed.map((x) => was.get(x.key).i));
  const wait = gone ? 60 : 0; // what leaves gets a head start
  let moving = false;
  stayed.forEach((x, i) => {
    if (!seen(x.r, area)) return;
    // Coming from out of sight, a row starts at the edge rather than racing the whole way.
    const top = Math.min(Math.max(was.get(x.key).r.top, area.top - x.r.height), area.bottom);
    const dx = was.get(x.key).r.left - x.r.left, dy = top - x.r.top;
    if (Math.abs(dx) < .5 && Math.abs(dy) < .5) return;
    moving = true;
    const time = { duration: past.has(i) ? 520 : 440, delay: wait, easing: EASE, fill: 'backwards' };
    x.el.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'translate(0, 0)' }], { ...time, composite: 'add' });
    // It crosses other rows on its way, so it dims while it does.
    if (past.has(i)) x.el.animate([{}, { opacity: .16, offset: .35 }, { opacity: .16, offset: .6 }, {}], time);
  });
  now.filter((x) => !was.has(x.key) && seen(x.r, area)).forEach((x, i) => x.el.animate(
    [{ opacity: 0, transform: 'translateY(-6px)' }, { opacity: getComputedStyle(x.el).opacity, transform: 'none' }],
    { duration: 300, delay: (moving || gone ? 120 : 0) + Math.min(i, 12) * 18, easing: 'cubic-bezier(.2, .7, .2, 1)', fill: 'backwards' }));
}

/** Another view or list: its tasks come in together. */
export function arrive(...els) {
  if (reducedMotion()) return;
  for (const el of els) el.animate([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration: 280, easing: 'cubic-bezier(.2, .7, .2, 1)' });
}

/** Run `change`, then let the element grow or shrink to its new height. */
export function resize(el, change) {
  const from = el.offsetHeight;
  change();
  const to = el.offsetHeight;
  if (from && to && from !== to && !reducedMotion()) el.animate([{ height: `${from}px`, overflow: 'hidden' }, { height: `${to}px`, overflow: 'hidden' }], { duration: 240, easing: EASE });
}
