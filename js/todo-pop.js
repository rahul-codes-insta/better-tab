// To-do's own drop-downs: a menu of choices, a calendar and a time picker that share one look,
// instead of the browser's (which differ from each other and can't be styled).
// One is open at a time. Each belongs to the button it opened from, and pressing that button again closes it.
import { ymd, addDays, dateOf, parseTask } from './todo-core.js';
import { fmtTime } from './timefmt.js';

const svg = (d, size) => `<svg viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" d="${d}"/></svg>`;
export const CHEVRON = svg('M7 10l5 5 5-5', 14);
const TICK = svg('M5.5 12.5l4.2 4.2 8.8-9.2', 14);

let pop = null, owner = null, shutAt = 0;
/** True just after a press outside closed a pop-up, so that same click does nothing else. */
export const popJustClosed = () => performance.now() - shutAt < 400;

export function closePop(refocus = false) {
  if (!pop) return;
  const el = pop, from = owner;
  pop = owner = null;
  from.setAttribute('aria-expanded', 'false');
  if (refocus) from.focus({ preventScroll: true });
  el.classList.remove('in');
  setTimeout(() => el.remove(), 160);
}

function openPop(anchor, kind, label, fill) {
  const again = owner === anchor;
  closePop();
  if (again) return;
  const el = document.createElement('div');
  el.className = `td-pop td-pop-${kind}`;
  el.setAttribute('role', kind === 'menu' ? 'listbox' : 'dialog');
  el.setAttribute('aria-label', label);
  pop = el; owner = anchor;
  anchor.setAttribute('aria-expanded', 'true');
  // It sits outside the panel or menu it came from: keep its presses and keys from closing those.
  el.addEventListener('pointerdown', (e) => e.stopPropagation());
  el.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Escape' || e.key === 'Tab') { e.preventDefault(); closePop(true); }
  });
  document.body.append(el);
  const ready = fill(el);
  const a = anchor.getBoundingClientRect(), w = Math.max(el.offsetWidth, kind === 'menu' ? a.width : 0), h = el.offsetHeight, gap = 6;
  const below = a.bottom + gap + h <= innerHeight - 8 || a.top - gap - h < 8;
  Object.assign(el.style, {
    minWidth: `${w}px`,
    left: `${Math.max(8, Math.min(a.right - w, innerWidth - w - 8))}px`, // right edges line up
    top: `${Math.max(8, below ? Math.min(a.bottom + gap, innerHeight - h - 8) : a.top - gap - h)}px`,
    transformOrigin: below ? 'top right' : 'bottom right',
  });
  ready?.();
  requestAnimationFrame(() => el.classList.add('in'));
}
if (typeof document !== 'undefined') {
  document.addEventListener('pointerdown', (e) => {
    if (!pop || pop.contains(e.target) || owner.contains(e.target)) return;
    closePop();
    shutAt = performance.now();
  }, true);
  addEventListener('resize', () => closePop());
  addEventListener('wheel', (e) => { if (pop && !pop.contains(e.target)) closePop(); }, { passive: true, capture: true });
}

/** Rows that arrow keys move through. Each: { value, label, color? } */
function choices(box, items, current, pick) {
  for (const { value, label, color } of items) {
    const b = document.createElement('button');
    b.type = 'button';
    b.setAttribute('role', 'option');
    b.setAttribute('aria-selected', String(value === current));
    if (color) { const dot = document.createElement('i'); dot.className = 'td-dot'; dot.style.setProperty('--c', color); b.append(dot); }
    b.append(Object.assign(document.createElement('span'), { textContent: label }));
    b.insertAdjacentHTML('beforeend', TICK);
    b.addEventListener('click', () => { closePop(true); if (value !== current) pick(value); });
    box.append(b);
  }
  box.addEventListener('keydown', (e) => {
    const all = [...box.children], i = all.indexOf(document.activeElement);
    const to = { ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: all.length - 1 }[e.key];
    if (to !== undefined) { e.preventDefault(); all[Math.max(0, Math.min(to, all.length - 1))].focus(); }
  });
}

export function openMenu(anchor, label, items, current, pick) {
  openPop(anchor, 'menu', label, (el) => {
    choices(el, items, current, pick);
    return () => (el.querySelector('[aria-selected="true"]') || el.firstElementChild).focus({ preventScroll: true });
  });
}

// The first day of the week where the person is: 0 Sunday, 1 Monday, 6 Saturday.
function weekStart() {
  try { const l = new Intl.Locale(navigator.language); return (l.getWeekInfo?.() || l.weekInfo).firstDay % 7; } catch { return 1; }
}

export function openCalendar(anchor, current, pick) {
  openPop(anchor, 'cal', 'Choose a date', (el) => {
    const today = ymd(), first = weekStart();
    let at = current || today; // the day arrow keys are on; its month is the one shown
    el.innerHTML = `<div class="td-cal-head"><b aria-live="polite"></b>
        <button type="button" data-m="-1" aria-label="Previous month">${svg('M14.5 6l-6 6 6 6', 16)}</button><button type="button" data-m="1" aria-label="Next month">${svg('M9.5 6l6 6-6 6', 16)}</button></div>
      <div class="td-cal-week" aria-hidden="true"></div><div class="td-cal-days"></div>
      <div class="td-pop-foot"><button type="button" data-v="">No date</button><button type="button" data-v="${today}">Today</button></div>`;
    const days = el.querySelector('.td-cal-days');
    // 1 Jan 2023 was a Sunday
    el.querySelector('.td-cal-week').innerHTML = Array.from({ length: 7 }, (_, i) => `<span>${new Date(2023, 0, 1 + first + i).toLocaleDateString(undefined, { weekday: 'narrow' })}</span>`).join('');
    const choose = (v) => { closePop(true); if (v !== current) pick(v); };
    const month = (n) => {
      const d = dateOf(at), day = d.getDate();
      d.setDate(1); d.setMonth(d.getMonth() + n);
      d.setDate(Math.min(day, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()));
      at = ymd(d);
    };
    const draw = (focus = false) => {
      const d = dateOf(at), start = new Date(d.getFullYear(), d.getMonth(), 1);
      el.querySelector('b').textContent = d.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
      const from = addDays(ymd(start), -((start.getDay() - first + 7) % 7));
      days.replaceChildren(...Array.from({ length: 42 }, (_, i) => {
        const v = addDays(from, i), b = document.createElement('button');
        b.type = 'button';
        b.textContent = String(+v.slice(8));
        b.className = (v.slice(0, 7) === at.slice(0, 7) ? '' : 'out') + (v === today ? ' today' : '');
        b.tabIndex = v === at ? 0 : -1;
        b.setAttribute('aria-pressed', String(v === current));
        b.setAttribute('aria-label', dateOf(v).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }));
        b.addEventListener('click', () => choose(v));
        return b;
      }));
      if (focus) days.querySelector('[tabindex="0"]').focus({ preventScroll: true });
    };
    el.querySelectorAll('[data-m]').forEach((b) => b.addEventListener('click', () => { month(+b.dataset.m); draw(); }));
    el.querySelectorAll('[data-v]').forEach((b) => b.addEventListener('click', () => choose(b.dataset.v)));
    days.addEventListener('keydown', (e) => {
      const by = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key], turn = { PageUp: -1, PageDown: 1 }[e.key];
      if (!by && !turn) return;
      e.preventDefault();
      if (by) at = addDays(at, by); else month(turn);
      draw(true);
    });
    draw();
    return () => draw(true);
  });
}

const readTime = (s) => { const v = s.trim(); return parseTask(`x ${/^\d{1,2}$/.test(v) ? `${v}:00` : v}`).time; };

export function openTimes(anchor, current, pick) {
  openPop(anchor, 'time', 'Choose a time', (el) => {
    el.innerHTML = '<form><input type="text" maxlength="12" placeholder="Type a time, like 5:45 pm" aria-label="Time"></form><div class="td-times" role="listbox" aria-label="Times"></div><div class="td-pop-foot"><button type="button">No time</button></div>';
    const input = el.querySelector('input'), list = el.querySelector('.td-times');
    const label = (v) => fmtTime(dateOf(ymd(), v));
    if (current) input.value = label(current);
    choices(list, Array.from({ length: 48 }, (_, i) => `${String(i >> 1).padStart(2, '0')}:${i % 2 ? '30' : '00'}`).map((value) => ({ value, label: label(value) })), current, pick);
    el.querySelector('form').addEventListener('submit', (e) => {
      e.preventDefault();
      const v = readTime(input.value);
      if (!v && input.value.trim()) { input.classList.add('bad'); input.select(); return; }
      closePop(true);
      if ((v || '') !== current) pick(v || '');
    });
    input.addEventListener('input', () => input.classList.remove('bad'));
    input.addEventListener('keydown', (e) => { if (e.key === 'ArrowDown') { e.preventDefault(); (list.querySelector('[aria-selected="true"]') || list.children[18]).focus(); } });
    el.querySelector('.td-pop-foot button').addEventListener('click', () => { closePop(true); if (current) pick(''); });
    return () => {
      // open near the chosen time, or the start of the day
      const near = list.children[current ? Math.min(47, +current.slice(0, 2) * 2 + (current.slice(3) >= '30' ? 1 : 0)) : 18];
      list.scrollTop = near.offsetTop - list.offsetTop - 64;
      input.focus({ preventScroll: true });
      input.select();
    };
  });
}
