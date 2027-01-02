// A short look around the planner: what lives where, one thing at a time. The rest of the page is dimmed meanwhile.
// It shows once, and again with Quick start in Settings.
import { calm, clamp } from './widget-kit.js';

/** page to open, what to point at, where the words go, heading, words; and words only for when something else is in sight. */
const STEPS = [
  ['today', '.pl-side', 'side', 'Your pages', 'Calendar, habits, journal, money and more are all in this bar.', '.pl-apps', ' Your apps are right below.'],
  ['today', '.pl-ask', 'under', 'Add to your day', 'Type it the way you’d say it and press Enter. “Gym at 8” becomes an event, “Buy milk” a to-do.'],
  ['today', '.hq-grid', 'over', 'Your day', 'What’s planned today, with your widgets beside it. Scroll down for more of them.'],
  ['today', '.pl-edit-b', 'under', 'Your widgets', 'Add, move and resize the widgets on this page.'],
  ['today', '.pl-days', 'over', 'Your days', 'Click a day to see what’s planned. The arrows go further.'],
  ['calendar', '.pl-page', 'corner', 'Calendar', 'Drag across empty hours to add an event. To-dos with a date show here too.'],
  ['board', '.pl-page', 'corner', 'Vision board', 'Pictures, notes and stickers, placed however you like. Start a new board any time.'],
  ['content', '.pl-page', 'corner', 'Content', 'Ideas move from left to right until they’re posted. Each one has its script inside.'],
  ['journal', '.pl-page', 'corner', 'Journal', 'A page for every day, for words, pictures and stickers.'],
  ['', '.pl-tools', 'under', 'Quick buttons', 'Focus timer, how today is going, themes and search. Search finds everything in the planner.'],
  ['', '#plannerBtn', 'under', 'Back to your tab', 'The modes beside this take you back, and Planner opens it again. The switch is always up here. To see all this once more, go to Settings, Quick start.'],
];
let stopNow = null;
export const stopGuide = () => stopNow?.();

/** env: root → the planner, page(), go(page), has(page): is that page shown. done() is called once, however it ends. */
export function startGuide(env, done) {
  stopNow?.();
  const from = env.page(), steps = STEPS.filter(([p]) => !p || env.has(p)), focused = document.activeElement;
  const el = document.createElement('div');
  el.className = 'pl-scrim pl-guide';
  el.innerHTML = `<i class="gd-hole"></i><div class="pl-pop" role="dialog" aria-modal="true" aria-label="Quick start"><div class="gd-words" aria-live="polite"><h3></h3><p></p></div>
    <div class="pl-pop-foot"><span class="gd-dots" aria-hidden="true">${steps.map(() => '<i></i>').join('')}</span><button type="button" class="pl-btn" data-g="skip">Skip</button><button type="button" class="pl-btn main" data-g="next">Next</button></div></div>`;
  const hole = el.firstChild, pop = el.querySelector('.pl-pop'), words = el.querySelector('.gd-words'), next = el.querySelector('[data-g="next"]'), skip = el.querySelector('[data-g="skip"]');
  let i = -1, timer = 0;
  const target = (q) => (q[0] === '#' ? document : env.root).querySelector(q);
  function place() {
    const [, q, where] = steps[i], r = target(q)?.getBoundingClientRect();
    if (!r) return;
    const gap = where === 'corner' ? 10 : 8, x1 = Math.max(6, r.left - gap), y1 = Math.max(6, r.top - gap), x2 = Math.min(innerWidth - 6, r.right + gap), y2 = Math.min(innerHeight - 6, r.bottom + gap);
    Object.assign(hole.style, { left: `${x1}px`, top: `${y1}px`, width: `${x2 - x1}px`, height: `${y2 - y1}px`, borderRadius: `${Math.min(34, (y2 - y1) / 2)}px` });
    const w = pop.offsetWidth, h = pop.offsetHeight;
    const [x, y] = { side: [x2 + 16, y1 + 24], over: [(x1 + x2 - w) / 2, y1 - h - 16], corner: [26, y2 - h - 10], under: [(x1 + x2 - w) / 2, y2 + 16] }[where];
    pop.style.translate = `${clamp(x, 12, innerWidth - w - 12)}px ${clamp(y, 12, innerHeight - h - 12)}px`;
  }
  function to(n) {
    const way = n < i ? -1 : 1;
    if (n < 0) return;
    if (n >= steps.length) { stop(); return; }
    i = n;
    const [page, , , title, text, other, more] = steps[i], last = i === steps.length - 1;
    if (page) env.go(page);
    if (page === 'today') target('.hq')?.scrollTo(0, 0);
    if (!target(steps[i][1])?.getClientRects().length) { to(i + way); return; } // hidden in their settings
    words.firstChild.textContent = title; words.lastChild.textContent = text + (other && env.root.querySelector(other)?.offsetHeight ? more : '');
    next.textContent = last ? 'Done' : 'Next'; skip.hidden = last;
    [...el.querySelectorAll('.gd-dots i')].forEach((d, k) => d.classList.toggle('on', k === i));
    if (!calm()) words.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 320, easing: 'ease-out' });
    place();
    clearTimeout(timer); timer = setTimeout(place, 420); // a new page is still coming in
  }
  function stop(back = true) {
    if (!stopNow) return;
    stopNow = null; clearTimeout(timer); removeEventListener('resize', place); removeEventListener('keydown', keys, true);
    el.classList.remove('in'); setTimeout(() => el.remove(), 260);
    if (back) env.go(from);
    if (focused?.isConnected) focused.focus({ preventScroll: true });
    done();
  }
  function keys(e) {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const run = { Escape: () => stop(), ArrowRight: () => to(i + 1), ArrowLeft: () => to(i - 1), Tab: () => (document.activeElement === next && !skip.hidden ? skip : next).focus() }[e.key];
    e.stopImmediatePropagation(); // the page's own keys wait
    if (run) { e.preventDefault(); run(); }
  }
  el.addEventListener('click', (e) => { const b = e.target.closest('[data-g]'); if (b) { if (b === next) to(i + 1); else stop(); } });
  addEventListener('resize', place); addEventListener('keydown', keys, true);
  stopNow = () => stop(false);
  document.body.append(el);
  to(0);
  el.getBoundingClientRect(); // in its first place before anything moves
  el.classList.add('in');
  next.focus({ preventScroll: true });
}
