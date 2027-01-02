// Edit mode: one press on the pencil in the corner (or Alt+E), and everything on the page can be changed.
//
// A frame is drawn over the clock, the search, the app bar and every widget. Drag a frame to move that
// part, drag its corner to resize it, press it for its options. Each change is saved to the same
// settings the sliders use, so the two always agree:
//   clock    → its position on this wallpaper (Clock → Position), clockDX (sideways), clockScale
//   search   → searchPlace 'own', searchPos / searchX (searchAlign 'free'), searchScale
//   app bar  → dockPos / dockX (dockAlign 'free'), barScale
//   widgets  → moved, resized and removed by widgets.js; the frame only hands the pointer over
// Apps in the bar and the buttons at the top right are edited in place (app.js, topbar-edit.js).

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

let ctx = null;
let root = null;
let raf = 0;
let dragging = false;
const widgetFrames = new Map(); // widget id -> its frame
const SNAP = 8; // px from the middle of the page at which a part settles on it
const LIFT = 4; // px of movement before a press becomes a drag

// The digits as they're seen, with the date above them. The clock's own box is much larger: it leaves
// room around them for the shadow, and for the whole height of the font.
const pen = document.createElement('canvas').getContext('2d');
let digit = { font: '', top: 0, height: 0 };
function clockBox() {
  const el = document.getElementById('clock'), cs = getComputedStyle(el), r = el.getBoundingClientRect();
  const font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
  if (digit.font !== font) {
    pen.font = font;
    const m = pen.measureText('0'), line = parseFloat(cs.lineHeight) || parseFloat(cs.fontSize);
    const base = (line - m.fontBoundingBoxAscent - m.fontBoundingBoxDescent) / 2 + m.fontBoundingBoxAscent;
    digit = { font, top: base - m.actualBoundingBoxAscent, height: m.actualBoundingBoxAscent + m.actualBoundingBoxDescent };
  }
  let left = r.left + parseFloat(cs.paddingLeft), right = r.right - parseFloat(cs.paddingRight);
  let top = r.top + parseFloat(cs.paddingTop) + digit.top;
  const bottom = top + digit.height;
  const d = document.getElementById('date')?.getBoundingClientRect();
  if (d?.width) { left = Math.min(left, d.left); right = Math.max(right, d.right); top = Math.min(top, d.top); }
  return new DOMRect(left, top, right - left, bottom - top);
}

/** Where a part is on screen. */
const boxOf = (part) => (part.box ? part.box() : part.el().getBoundingClientRect());

const PARTS = [
  {
    id: 'clock', label: 'Clock',
    el: () => document.getElementById('clock'),
    box: clockBox,
    shown: () => !ctx.settings().clockMini,
    start: () => ({ top: ctx.clockTop(), dx: +(ctx.settings().clockDX || 0), scale: +ctx.settings().clockScale || 100, wallH: ctx.wallHeight() }),
    move: (s0, dx, dy) => {
      ctx.settings().clockDX = clamp(s0.dx + (dx / innerWidth) * 100, -45, 45);
      ctx.setClockTop(clamp(s0.top + (dy / s0.wallH) * 100, 2, 40));
    },
    resize: (s0, k) => { ctx.settings().clockScale = Math.round(clamp(s0.scale * k, 50, 150)); },
  },
  {
    id: 'search', label: 'Search',
    el: () => document.querySelector('#search .sr-bar') || document.getElementById('search'),
    shown: () => { const s = document.getElementById('search'); return !!s && !s.hidden; },
    start: (r) => {
      // searchPos places the bottom of its box, which has a gap under the bar itself
      const box = document.getElementById('search');
      const gap = (parseFloat(getComputedStyle(box).marginBottom) || 0) * (box.currentCSSZoom || 1);
      return { cx: r.left + r.width / 2, bottom: r.bottom + gap, scale: +ctx.settings().searchScale || 100 };
    },
    move: (s0, dx, dy) => {
      const st = ctx.settings();
      st.searchPlace = 'own';
      st.searchAlign = 'free';
      st.searchX = clamp(((s0.cx + dx) / innerWidth) * 100, 3, 97);
      st.searchPos = clamp(((innerHeight - (s0.bottom + dy)) / innerHeight) * 100, 2, 85);
    },
    resize: (s0, k) => { ctx.settings().searchScale = Math.round(clamp(s0.scale * k, 70, 160)); },
  },
  {
    id: 'dock', label: 'App bar', rim: true,
    el: () => document.getElementById('dock'),
    shown: () => true,
    start: (r) => ({ cx: r.left + r.width / 2, bottom: r.bottom, scale: +ctx.settings().barScale || 100 }),
    move: (s0, dx, dy) => {
      const st = ctx.settings();
      st.dockAlign = 'free';
      st.dockX = clamp(((s0.cx + dx) / innerWidth) * 100, 3, 97);
      st.dockPos = clamp(((innerHeight - (s0.bottom + dy)) / innerHeight) * 100, 2, 80);
    },
    resize: (s0, k) => { ctx.settings().barScale = Math.round(clamp(s0.scale * k, 70, 150)); },
  },
];

const ARROWS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

function frame(part) {
  const f = document.createElement('div');
  f.className = 'le-frame';
  f.dataset.part = part.id;
  f.tabIndex = 0;
  f.setAttribute('role', 'button');
  f.setAttribute('aria-label', `${part.label}: drag to move, arrow keys to nudge, Shift with arrows to resize, Enter for options`);
  f.innerHTML = '<span class="le-label"></span><span class="le-grip" aria-hidden="true"></span>';
  // The app bar is held by its rim and its name, so the apps in it can still be reached.
  if (part.rim) {
    f.classList.add('le-rim');
    f.insertAdjacentHTML('afterbegin', '<i class="le-edge t"></i><i class="le-edge b"></i><i class="le-edge l"></i><i class="le-edge r"></i>');
  }
  f.querySelector('.le-label').textContent = part.label;

  const drag = (e, mode) => {
    e.preventDefault();
    e.stopPropagation();
    const el = part.el();
    if (!el) return;
    const r = boxOf(part);
    const s0 = part.start(r);
    const x0 = e.clientX, y0 = e.clientY;
    const was = ctx.snapshot();
    let moved = false;
    dragging = true;
    // Resizing keeps the corner handle under the pointer. Each part grows from its own anchor (the
    // centre for a centred part, an edge for one set to a side): guessed as the centre at first,
    // then worked out from how the part really grew.
    let anchor = r.left + r.width / 2;
    f.setPointerCapture(e.pointerId);
    f.classList.add('active');
    const onMove = (ev) => {
      let dx = ev.clientX - x0;
      const dy = ev.clientY - y0;
      if (!moved && Math.hypot(dx, dy) < LIFT) return;
      moved = true;
      if (mode === 'move') {
        const off = innerWidth / 2 - (r.left + r.width / 2 + dx); // from the middle of the page
        const snap = Math.abs(off) < SNAP && !ev.altKey;
        if (snap) dx += off;
        root.classList.toggle('le-middle', snap);
        part.move(s0, dx, dy);
      } else {
        const reach = r.right - anchor;
        const k = reach > 30
          ? Math.max(20, r.right + dx - anchor) / reach
          : 1 + (dx + dy) / Math.max(60, r.width); // anchored at its right edge: pull outward to grow
        part.resize(s0, k);
        ctx.apply();
        const n = boxOf(part), f = n.width / r.width;
        if (Math.abs(f - 1) > 0.03) anchor = (n.right - f * r.right) / (1 - f);
        return;
      }
      ctx.apply();
    };
    const onUp = (ev) => {
      dragging = false;
      removeEventListener('keydown', onKey, true);
      root?.classList.remove('le-middle');
      f.removeEventListener('pointermove', onMove);
      f.removeEventListener('pointerup', onUp);
      f.removeEventListener('pointercancel', onUp);
      f.classList.remove('active');
      if (!moved) { if (ev?.type === 'pointerup' && mode === 'move') ctx.options(part.id); return; }
      ctx.save();
      ctx.moved();
    };
    const onKey = (ev) => { // Esc: back to where it was
      if (ev.key !== 'Escape') return;
      ev.preventDefault(); ev.stopPropagation();
      ctx.restore(was);
      onUp();
    };
    addEventListener('keydown', onKey, true);
    f.addEventListener('pointermove', onMove);
    f.addEventListener('pointerup', onUp);
    f.addEventListener('pointercancel', onUp);
  };
  f.addEventListener('pointerdown', (e) => { if (e.button === 0 && !e.target.closest('.le-grip')) drag(e, 'move'); });
  f.querySelector('.le-grip').addEventListener('pointerdown', (e) => { if (e.button === 0) drag(e, 'resize'); });

  // Keyboard: arrows nudge by 1% (Alt: 0.2%), Shift + arrows resize.
  f.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); ctx.options(part.id); return; }
    const dir = ARROWS[e.key];
    if (!dir) return;
    e.preventDefault();
    e.stopPropagation(); // or the page moves the focus to an app
    const el = part.el();
    if (!el) return;
    const r = boxOf(part);
    const s0 = part.start(r);
    const step = e.altKey ? 0.002 : 0.01;
    if (e.shiftKey) part.resize(s0, 1 + (dir[0] - dir[1]) * (e.altKey ? 0.01 : 0.04));
    else part.move(s0, dir[0] * innerWidth * step, dir[1] * innerHeight * step);
    ctx.apply();
    ctx.save();
    ctx.moved();
  });
  return f;
}

/** A widget's frame. widgets.js does the moving and resizing, with its own limits and grid. */
function widgetFrame({ id, label, sizable }) {
  const f = document.createElement('div');
  f.className = 'le-frame le-widget';
  f.dataset.widget = id;
  f.tabIndex = 0;
  f.setAttribute('role', 'button');
  f.setAttribute('aria-label', `${label}: drag to move, arrow keys to nudge, Shift with arrows to resize, Enter for options, Delete to remove`);
  f.innerHTML = '<span class="le-label"></span><button type="button" class="le-x" tabindex="-1"></button><span class="le-grip" aria-hidden="true"></span>';
  f.querySelector('.le-label').textContent = label;
  const x = f.querySelector('.le-x'), grip = f.querySelector('.le-grip');
  x.title = `Remove ${label}`;
  x.setAttribute('aria-label', `Remove ${label}`);
  x.addEventListener('click', (e) => { e.stopPropagation(); ctx.widgets.remove(id); });
  grip.hidden = !sizable;
  grip.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    ctx.widgets.size(id, e);
  });
  f.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || e.target.closest('.le-x')) return;
    e.preventDefault();
    f.focus({ preventScroll: true, focusVisible: false });
    const pid = e.pointerId;
    const off = () => { removeEventListener('pointermove', wait); removeEventListener('pointerup', up); removeEventListener('pointercancel', off); };
    const up = (ev) => { if (ev.pointerId !== pid) return; off(); ctx.widgets.options(id, ev); };
    const wait = (ev) => {
      if (ev.pointerId !== pid || Math.hypot(ev.clientX - e.clientX, ev.clientY - e.clientY) < LIFT) return;
      off();
      ctx.widgets.lift(id, e);
      dispatchEvent(new PointerEvent('pointermove', { pointerId: pid, clientX: ev.clientX, clientY: ev.clientY, bubbles: true })); // catch up
    };
    addEventListener('pointermove', wait);
    addEventListener('pointerup', up);
    addEventListener('pointercancel', off);
  });
  f.addEventListener('contextmenu', (e) => { e.preventDefault(); e.stopPropagation(); ctx.widgets.options(id, e); });
  f.addEventListener('keydown', (e) => {
    if (e.target !== f) return;
    const dir = ARROWS[e.key];
    if (e.key === 'Enter' || e.key === ' ') {
      const r = f.getBoundingClientRect();
      ctx.widgets.options(id, { clientX: r.left + 24, clientY: r.top + 24 });
    } else if (e.key === 'Delete' || e.key === 'Backspace') ctx.widgets.remove(id);
    else if (dir && e.shiftKey) ctx.widgets.grow(id, dir[0], dir[1]);
    else if (dir) ctx.widgets.nudge(id, dir[0], dir[1], e.altKey);
    else return;
    e.preventDefault();
    e.stopPropagation();
  });
  return f;
}

const overlaps = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;

/** Lay a frame around a part. */
function fit(f, r, pad) {
  const box = { left: r.left - pad, top: r.top - pad, right: r.right + pad, bottom: r.bottom + pad };
  Object.assign(f.style, { left: box.left + 'px', top: box.top + 'px', width: box.right - box.left + 'px', height: box.bottom - box.top + 'px' });
  // Where frames overlap (the big clock over the search), the smaller one sits on top so it can be grabbed.
  f.style.zIndex = String(10 + Math.max(0, 1000 - Math.round(Math.sqrt((box.right - box.left) * (box.bottom - box.top)) / 2)));
  // Name tag and corner handle stay on screen when the frame touches an edge.
  f.classList.toggle('le-tag-in', box.top < 16);
  f.classList.toggle('le-grip-in', box.right > innerWidth - 12 || box.bottom > innerHeight - 12);
  return box;
}

function track() {
  if (!root) return;
  const rects = [];
  const list = ctx.widgets.list(), here = new Set(list.map((w) => w.id));
  for (const [id, f] of widgetFrames) if (!here.has(id)) { f.remove(); widgetFrames.delete(id); }
  for (const w of list) {
    let f = widgetFrames.get(w.id);
    if (!f) { f = widgetFrame(w); widgetFrames.set(w.id, f); root.append(f); }
    f.querySelector('.le-grip').hidden = !w.sizable;
    f.style.borderRadius = `calc(${getComputedStyle(w.el).borderTopLeftRadius} + 4px)`;
    rects.push(fit(f, w.el.getBoundingClientRect(), 4));
  }
  for (const part of PARTS) {
    const f = root.querySelector(`.le-frame[data-part="${part.id}"]`);
    const el = part.el();
    const on = part.shown() && el && el.offsetParent !== null;
    f.hidden = !on;
    if (!on) continue;
    rects.push(fit(f, boxOf(part), 8));
  }
  placeBar(rects);
  raf = requestAnimationFrame(track);
}

// The toolbar takes the first spot where it covers nothing: the top, the bottom, under the top bar, or
// somewhere between. While something is being dragged it stays put, so it doesn't jump around.
function placeBar(rects) {
  const bar = root.querySelector('.le-bar');
  if (dragging || document.body.matches('.dragging-widget, .sizing-widget')) return;
  const h = bar.offsetHeight, w = bar.offsetWidth, left = (innerWidth - w) / 2;
  const busy = [...rects, ...ctx.around().map((el) => el.getBoundingClientRect()).filter((r) => r.width)];
  const under = Math.max(16, ...ctx.around().slice(0, 2).map((el) => el.getBoundingClientRect().bottom + 10));
  const tops = [16, innerHeight - 16 - h, under];
  for (let y = under; y < innerHeight - h - 16; y += 24) tops.push(y);
  const free = (top) => !busy.some((r) => overlaps(r, { left, right: left + w, top, bottom: top + h }));
  bar.style.top = `${tops.find(free) ?? under}px`;
}

export function isEditing() { return !!root; }
/** Something is in hand: what's saved meanwhile isn't a finished change. */
export function isDragging() { return dragging; }

const UNDO = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M8.5 5L4.5 9l4 4M5 9h9a5.5 5.5 0 0 1 0 11h-3"/></svg>';

function toolbar() {
  const bar = document.createElement('div');
  bar.className = 'le-bar';
  bar.setAttribute('role', 'toolbar');
  bar.setAttribute('aria-label', 'Edit');
  const row = document.createElement('div');
  row.className = 'le-row';
  const button = (label, run, { icon = '', cls = '', title = '' } = {}) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `le-btn ${cls}`;
    b.innerHTML = icon;
    b.append(Object.assign(document.createElement('span'), { textContent: label }));
    b.title = title || label;
    b.setAttribute('aria-label', label);
    b.addEventListener('click', run);
    row.append(b);
    return b;
  };
  for (const a of ctx.actions) button(a.label, a.run, { icon: typeof a.icon === 'function' ? a.icon() : a.icon, title: a.title });
  row.append(Object.assign(document.createElement('i'), { className: 'le-gap' }));
  button('Undo', () => ctx.undo(), { icon: UNDO, cls: 'le-undo', title: 'Undo (Ctrl + Z)' }).disabled = true;
  button('Reset', () => ctx.reset(), { title: 'Put the clock, search, app bar and top buttons back where they started' });
  button('Done', stopLayoutEdit, { cls: 'primary', title: 'Done (Esc)' });
  const tip = document.createElement('div');
  tip.className = 'le-tip';
  tip.textContent = 'Drag anything to move it. Pull a corner to resize. Click for options.';
  bar.append(row, tip);
  return bar;
}
export function setUndo(on) { const b = root?.querySelector('.le-undo'); if (b) b.disabled = !on; }

export function startLayoutEdit() {
  if (root || !ctx || ctx.beforeStart() === false) return;
  root = document.createElement('div');
  root.className = 'layout-edit';
  root.setAttribute('role', 'region');
  root.setAttribute('aria-label', 'Edit this page');
  root.append(...PARTS.map(frame), toolbar());
  document.body.append(root);
  document.body.classList.add('layout-editing');
  ctx.started();
  track();
  root.querySelector('.le-btn.primary').focus({ preventScroll: true, focusVisible: false });
}

export function stopLayoutEdit() {
  if (!root) return;
  cancelAnimationFrame(raf);
  root.remove();
  root = null;
  dragging = false;
  widgetFrames.clear();
  document.body.classList.remove('layout-editing');
  ctx.save();
  ctx.ended();
}

export function initLayoutEdit(c) {
  ctx = c;
  document.addEventListener('keydown', (e) => {
    if (!root || document.querySelector('dialog[open], .menu:not([hidden])')) return; // Esc closes those first
    if (e.key === 'Escape') { e.preventDefault(); stopLayoutEdit(); }
    else if (e.code === 'KeyZ' && (e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && !e.target.closest('input, textarea')) { e.preventDefault(); ctx.undo(); }
  }, true); // before the menus close themselves on the same key
}
