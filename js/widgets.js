// Floating widgets: drag anywhere, snap and stack along the left and right edges.
//
// To add a widget, make a folder for it in widgets/ (widgets/README.md has the steps). Its widget.js says:
//   name, description, icon (svg), create() → initial data, mount(body, widget, api),
//   optional size: one of WIDGET_SIZES (otherwise 2×4),
//   optional sizes: the sizes it makes sense in, e.g. ['2x2', '4x2'] (otherwise all but the tall 2×4),
//   Sizes read columns × rows: 4x2 is 4 across and 2 down (wide), 2x4 is 2 across and 4 down (tall).
//   optional settings(widget) → extra rows for the widget's gear menu, each one of
//     { label, get(), set(v) }                 a toggle
//     { label, text: true, get(), set(v) }     a text field
//     { label, select: [[value, label]], … }   a drop-down, for choices that can grow long
//     { label, run() }                         a button (closes the menu)
// Every widget uses the same four sizes on one grid. Do not invent a new width.
//   2×2 small square, 2×4 wide (4 cells across, 2 down), 4×4 large square, 6×4 extra wide.
// 8×4 would cover the clock on a laptop, so the widest is 6×4.
// A 2×2 is about a fifth of the window's height, and the gap is a tenth of that.
// Widgets snap to the grid unless "Move widgets freely" is on in Settings. Moved freely, a widget can
// be any size (the curved line at its corner, shown while you point at it) and the last one moved is
// on top. On the grid the same line steps through the widget's fixed sizes. Switching between the two starts from where the widgets are.
// api: { save(), setCount(text), settings(), apps, sample }
//   sample: only in the Add screen's previews. Draw it instead of loading anything (widget-previews.js).
import { builtIn } from '../widgets/index.js';
import { useTypes } from './widget-store.js';
import { CHEVRON, openMenu as openChoices, closePop } from './todo-pop.js';
import { tidyHints } from './settings-ui.js';

// Widgets have no name heading unless their type asks for one (showName: true, e.g. To-do).
// A type with its own switch (ownName, e.g. App folder) lets each widget choose.
const nameShown = (w) => {
  const t = WIDGET_TYPES[w.type];
  return t?.ownName ? !!w.showName : !!t?.showName;
};

export const WIDGET_SIZES = [['2x2', '2×2'], ['2x4', '2×4'], ['4x2', '4×2'], ['4x4', '4×4']];
const LEGACY_SIZE = { s: '2x2', m: '4x2', l: '4x4', xl: '4x4', '6x4': '4x4' }; // 6×4 is gone: 4×4 is the largest
const CELLS = { '2x2': [2, 2], '2x4': [2, 4], '4x2': [4, 2], '4x4': [4, 4], '6x4': [6, 4] }; // [across, down]
// Laptop screens (MacBook Air 13", MacBook Pro 14", most 13–14" laptops: under 1600 points wide)
// get a fixed 14 columns, so widgets aren't squeezed. Wider screens fit as many as before.
const LAPTOP_W = 1600;
const LAPTOP_COLS = 14;
// Widget space per mode is capped at the whole widget area of this screen with Keep watching
// off (see capacity()). Keep watching never counts against it: when it's on, it only takes rows
// from the bottom, and it can't be turned on while widgets fill those rows.
const FULL_TEXT = 'Widget space is full. Remove a widget to add another';
const cellCount = (w) => { const [a, d] = CELLS[w.size] || CELLS['4x2']; return a * d; };
const usedCells = (list, except) => list.reduce((n, x) => n + (x === except ? 0 : cellCount(x)), 0);
// The sizes a widget type offers (optional `sizes` on its entry), in WIDGET_SIZES order.
export const sizesOf = (type) => WIDGET_SIZES.filter(([id]) => (WIDGET_TYPES[type]?.sizes ? WIDGET_TYPES[type].sizes.includes(id) : id !== '2x4'));
// Sizes set by hand in free mode: w.free = { w, h, size }, in grid cells (2.5 is two and a half cells),
// so they shrink and grow with the window like the fixed sizes do. `size` is the fixed size whose layout
// it uses; when w.size changes any other way (the Size menu, a folder growing), the hand-set size is dropped.
const NEARLY = 0.85; // a widget takes on a fixed size's layout once it's nearly that big
const freeSize = (w) => {
  const f = w.free;
  return f && f.size === w.size && [f.w, f.h].every((n) => Number.isFinite(n) && n >= 0.5 && n <= 60) ? f : null;
};
const MIN_W = 150, MIN_H = 110; // px: the smallest a widget can be dragged
/** Sizes dragged before 2.0 were kept in px (w.fw, w.fh). Turns them into w.free; true when there was one. */
export function adoptOldSize(w, g) {
  if (w.fw == null && w.fh == null) return false;
  const { fw, fh } = w;
  delete w.fw; delete w.fh;
  if (!w.free && fw > 0 && fh > 0) w.free = { w: (fw + g.gap) / g.pitch, h: (fh + g.gapY) / g.pitchY, size: w.size };
  return true;
}
function applySize(w) {
  if (LEGACY_SIZE[w.size]) w.size = LEGACY_SIZE[w.size];
  // Before sizes read columns × rows, "2x4" meant the wide size; those become 4x2 once.
  if (!w.sz) { if (w.size === '2x4') w.size = '4x2'; w.sz = 2; }
  if (!sizesOf(w.type).some(([id]) => id === w.size)) w.size = WIDGET_TYPES[w.type]?.size || sizesOf(w.type)[0][0];
  delete w.shape; // every widget is the soft shape now
  delete w.hideButtons; // settings live in the right-click menu
  return w.size;
}

// Themes: a widget's own look, always called "Default" (optional `theme: {}` on its type, styled with
// .widget.type-<id>.theme-own) and then Glass, Dark and Clear (`noClear: true` drops Clear).
// Or a type names its own, first one first: `themes: [['own', 'Dark'], ['white', 'White']]`, styled with .bg-white.
// `look: (w) => rows` adds rows of its own to Appearance, such as an accent colour.
function themesOf(type) {
  if (type.themes) return type.themes;
  return [...(type.theme ? [['own', 'Default']] : []), ['glass', 'Glass'], ['dark', 'Dark'], ...(type.noClear ? [] : [['clear', 'Clear']])];
}
export function lookOf(w) {
  const type = WIDGET_TYPES[w.type];
  const ok = themesOf(type).map(([id]) => id);
  return ok.includes(w.bg) ? w.bg : ok[0];
}

const uid = () => Math.random().toString(36).slice(2, 10);

/* ---------------- widget types ---------------- */
// Each widget is a folder in widgets/ (see widgets/README.md). The ones that are a download are a
// "Download" button here until loadWidgets() in widget-store.js has read their files.
export const WIDGET_TYPES = { ...builtIn };
useTypes(WIDGET_TYPES);

/* ---------------- layer ---------------- */

/** A widget type this build can draw. Inherited names such as "constructor" are not types. */
export const isKnownWidget = (type) => typeof type === 'string' && Object.hasOwn(WIDGET_TYPES, type);

export function createWidgetLayer({ layer, getList, save, getBounds, getSettings, apps, modes, seed, removed }) {
  // The area widgets may occupy: below the mode switcher, above the cards and bar.
  const bounds = (opts) => (getBounds ? getBounds(opts) : { left: 8, top: 8, right: innerWidth - 8, bottom: innerHeight - 8 });
  function clampTo(x, y, w, h) {
    const b = bounds({ whole: !gridOn() }); // free widgets: anywhere on screen
    return {
      x: Math.min(Math.max(b.left, x), Math.max(b.left, b.right - w)),
      y: Math.min(Math.max(b.top, y), Math.max(b.top, b.bottom - h)),
    };
  }
  layer.innerHTML = '<div class="w-free"></div>';
  const free = layer.querySelector('.w-free');
  const mounted = new Map(); // id -> element

  /* ---------- the grid ---------- */
  const gridOn = () => !getSettings?.()?.widgetsFree;
  const cellsOf = (w, size = w.size) => CELLS[size] || CELLS['4x2'];
  const cellsEl = document.createElement('div');
  cellsEl.className = 'w-grid';
  const slot = document.createElement('div');
  slot.className = 'w-slot';
  free.before(cellsEl, slot); // under the widgets
  let gridKey = '';
  // The grid is sized for the whole screen, not the window, so widgets keep their size and spot
  // when the window is resized. A narrower window shows part of it (scroll sideways for the rest);
  // a shorter one cuts it off above the bar. Both cut edges fade out.
  let scrollX = 0;
  let view = { left: 0, right: innerWidth, bottom: innerHeight, maxX: 0 };
  const hbar = document.createElement('div');
  hbar.className = 'w-hbar';
  hbar.innerHTML = '<span></span>';
  layer.append(hbar);
  // Columns and the full-screen cell size for widget-area bounds b, and how many rows fit.
  function measure(b) {
    const viewW = b.right - b.left;
    const chrome = Math.max(0, outerHeight - innerHeight);
    const fullW = Math.max(innerWidth, screen.availWidth || innerWidth);
    const fullH = Math.max(innerHeight, (screen.availHeight || innerHeight) - chrome);
    const width = viewW + (fullW - innerWidth);
    const height = (b.bottom - b.top) + (fullH - innerHeight);
    // Start from a 2×2 about a fifth of the screen tall, then grow the cells a little
    // so the columns fill the full width exactly, edge to edge with the top buttons.
    // Laptop screens use a fixed 14 columns instead (see LAPTOP_COLS).
    const small = Math.min(212, Math.max(150, fullH * 0.2));
    const ratio = 2 / 9; // gap ÷ cell, so the gap is a tenth of a 2×2
    const fitAcross = fullW < LAPTOP_W ? LAPTOP_COLS
      : Math.max(LAPTOP_COLS, Math.floor((width / (small * 0.45) + ratio) / (1 + ratio)));
    const fullUnit = width / (fitAcross + (fitAcross - 1) * ratio);
    const fullPitch = fullUnit * (1 + ratio);
    let rows = Math.floor((height + fullUnit * ratio) / fullPitch);
    let unit = fullUnit, ratioY = ratio;
    // Every widget is 2 or 4 cells tall, so an odd last row stays empty. When one more row nearly
    // fits, tighten the gaps between rows (and the cells by at most 7%) to make it fit instead:
    // e.g. a MacBook Air 13" gets 6 rows (three rows of 2×2s) rather than 5.
    if (rows % 2 === 1) {
      const n = rows + 1, tight = ratio * 0.6;
      const u = Math.min(fullUnit, height / (n + (n - 1) * tight));
      if (u >= fullUnit * 0.93) { rows = n; unit = u; ratioY = (height - n * u) / ((n - 1) * u); }
    }
    // Columns still fill the full width edge to edge.
    const ratioX = (width - fitAcross * unit) / ((fitAcross - 1) * unit);
    return { viewW, ratioX, ratioY, fitAcross, fullUnit: unit, rows };
  }
  // Can the placed widgets all fit on an across × down grid, placed the way renderGrid does?
  function packs(across, down) {
    const g = { across, down };
    const placed = [];
    const order = getList().filter((x) => x.gx != null).sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
    for (const w of order) {
      const [cw, ch] = cellsOf(w);
      const taken = takenBy(placed);
      const p = fitsAt(g, taken, w.gx, w.gy, cw, ch) ? { x: w.gx, y: w.gy } : nearestSpot(g, taken, w.gx, w.gy, cw, ch);
      if (!p) return false;
      placed.push({ gx: p.x, gy: p.y, size: w.size });
    }
    return true;
  }
  // How many cells the widget area holds on this screen, as if Keep watching were off.
  function capacity() {
    const m = measure(bounds({ noWatch: true }));
    return m.fitAcross * Math.max(2, m.rows);
  }
  function grid() {
    const b = bounds();
    const { viewW, ratioX, ratioY, fitAcross, fullUnit, rows } = measure(b);
    // Never smaller than the widgets already placed (e.g. after moving to a smaller screen),
    // so nothing is pushed on top of anything else; the extra just scrolls.
    let needX = 0, needY = 0;
    if (gridOn()) for (const x of getList()) {
      if (x.gx == null) continue;
      const [cw, ch] = cellsOf(x);
      needX = Math.max(needX, x.gx + cw); needY = Math.max(needY, x.gy + ch);
    }
    const down = Math.max(2, rows, needY);
    // Widgets placed on a wider grid (another screen, or before laptops got 14 columns) move in
    // to fit when they can; only when they can't does the grid stay wider and scroll sideways.
    const across = needX <= fitAcross || packs(fitAcross, down) ? fitAcross
      : Math.max(fitAcross, Math.min(needX, fitAcross * 2));
    // A smaller window shrinks the whole grid to fit, both ways, keeping every widget's spot.
    // Only once a 2×2 would drop below ~140px does it stop shrinking and get cut off instead.
    const fitW = viewW / (across + (across - 1) * ratioX);
    const fitH = (b.bottom - b.top) / (down + (down - 1) * ratioY);
    const MIN = 140 / (2 + ratioX);
    const unit = Math.max(Math.min(fullUnit, fitW, fitH), Math.min(fullUnit, MIN));
    const gap = unit * ratioX, gapY = unit * ratioY; // between columns, between rows
    layer.style.setProperty('--wu', unit + 'px');
    layer.style.setProperty('--wg', gap + 'px');
    layer.style.setProperty('--wgy', gapY + 'px');
    const pitch = unit + gap, pitchY = unit + gapY;
    const canvasW = across * pitch - gap;
    const maxX = canvasW - viewW > 1 ? Math.round(canvasW - viewW) : 0;
    scrollX = Math.min(Math.max(0, scrollX), maxX);
    // A short window can leave the shrunken grid narrower than the window: keep it centred.
    const left = b.left - scrollX + Math.max(0, (viewW - canvasW) / 2);
    // When it scrolls sideways, the widgets end a little higher to make room for the scrollbar.
    view = { left: b.left, right: b.right, bottom: b.bottom - (maxX > 0 ? 24 : 0), maxX, canvasW, viewW };
    const g = { across, down, left, top: b.top, pitch, pitchY, unit, gap, gapY };
    const key = `${across}:${down}:${left}:${b.top}:${pitch}:${pitchY}`;
    if (key !== gridKey) {
      gridKey = key;
      cellsEl.style.cssText = `left:${left}px;top:${b.top}px;grid-template-columns:repeat(${across},${unit}px);grid-auto-rows:${unit}px;gap:${gapY}px ${gap}px`;
      cellsEl.innerHTML = '<span></span>'.repeat(across * down);
    }
    paintScrollbar();
    return g;
  }

  // Fade a widget where the window cuts it: the left/right window edges and the bottom of the
  // widget area. Each widget gets its own mask, so its frosted glass keeps working.
  const FADE = 44;
  function cutEdges() {
    const grid = gridOn();
    for (const el of mounted.values()) {
      if (!grid || el.classList.contains('dragging')) { el.style.maskImage = el.style.webkitMaskImage = ''; continue; }
      const r = el.getBoundingClientRect();
      const fadeL = view.maxX > 0 && scrollX > 0 && r.left < FADE;
      const fadeR = view.maxX > 0 && scrollX < view.maxX && r.right > innerWidth - FADE;
      const fadeB = r.bottom > view.bottom + 1;
      if (!fadeL && !fadeR && !fadeB) { el.style.maskImage = el.style.webkitMaskImage = ''; continue; }
      // The mask reaches PAD px past the widget on every side, so its shadow isn't cut away.
      const PAD = 70, ox = r.left - PAD, oy = r.top - PAD;
      const x0 = fadeL ? `transparent ${-ox}px, #000 ${FADE - ox}px` : '#000 0';
      const x1 = fadeR ? `#000 ${innerWidth - FADE - ox}px, transparent ${innerWidth - ox}px` : '#000 100%';
      const yEnd = view.bottom - oy;
      const y = fadeB ? `#000 ${yEnd - FADE}px, transparent ${yEnd}px` : '#000 100%';
      const m = `linear-gradient(to right, ${x0}, ${x1}), linear-gradient(to bottom, #000 0, ${y})`;
      el.style.maskImage = el.style.webkitMaskImage = m;
      el.style.maskSize = el.style.webkitMaskSize = `calc(100% + ${PAD * 2}px) calc(100% + ${PAD * 2}px)`;
      el.style.maskPosition = el.style.webkitMaskPosition = `${-PAD}px ${-PAD}px`;
      el.style.maskRepeat = el.style.webkitMaskRepeat = 'no-repeat';
      el.style.maskClip = 'no-clip';
      el.style.maskComposite = 'intersect';
      el.style.webkitMaskComposite = 'source-in';
    }
  }

  // Sideways scrolling when the window is narrower than the widget grid:
  // trackpad swipe, Shift + mouse wheel, or the thin bar under the widgets.
  function paintScrollbar() {
    const on = gridOn() && view.maxX > 0;
    hbar.hidden = !on;
    if (!on) return;
    // A short bar, centred under the widgets with some room around it.
    const barW = Math.min(220, Math.max(90, view.viewW * 0.3));
    hbar.style.left = (view.left + (view.viewW - barW) / 2) + 'px';
    hbar.style.width = barW + 'px';
    hbar.style.top = (view.bottom + 5) + 'px';
    const tw = Math.max(28, barW * (view.viewW / view.canvasW));
    const thumb = hbar.firstElementChild;
    thumb.style.width = tw + 'px';
    thumb.style.transform = `translateX(${(barW - tw) * (scrollX / view.maxX)}px)`;
  }
  function scrollTo(x) {
    const next = Math.min(Math.max(0, x), view.maxX);
    if (next === scrollX) return;
    scrollX = next;
    render();
    hbar.classList.add('active');
    clearTimeout(hbar.t);
    hbar.t = setTimeout(() => hbar.classList.remove('active'), 900);
  }
  addEventListener('wheel', (e) => {
    if (!gridOn() || view.maxX <= 0 || layer.classList.contains('hidden-widgets')) return;
    const b = bounds();
    if (e.clientY < b.top || e.clientY > view.bottom + 20) return;
    const dx = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.shiftKey ? e.deltaY : 0;
    if (!dx) return;
    // a widget that scrolls sideways itself keeps the wheel
    for (let n = e.target; n && n !== document.body; n = n.parentElement) {
      if (n.scrollWidth > n.clientWidth + 1 && /(auto|scroll)/.test(getComputedStyle(n).overflowX)) return;
    }
    e.preventDefault();
    scrollTo(scrollX + dx);
  }, { passive: false });
  hbar.addEventListener('pointerdown', (e) => {
    const thumb = hbar.firstElementChild;
    const x0 = e.clientX, s0 = scrollX;
    const per = view.maxX / Math.max(1, hbar.offsetWidth - thumb.offsetWidth);
    if (e.target !== thumb) { // click the track: jump there
      const r = hbar.getBoundingClientRect();
      scrollTo(((e.clientX - r.left - thumb.offsetWidth / 2) / Math.max(1, r.width - thumb.offsetWidth)) * view.maxX);
      return;
    }
    e.preventDefault();
    const move = (ev) => scrollTo(s0 + (ev.clientX - x0) * per);
    const up = () => { removeEventListener('pointermove', move); removeEventListener('pointerup', up); };
    addEventListener('pointermove', move);
    addEventListener('pointerup', up);
  });

  function takenBy(list, except) {
    const set = new Set();
    for (const x of list) {
      if (x === except || x.gx == null) continue;
      const [cw, ch] = cellsOf(x);
      for (let i = 0; i < cw; i++) for (let j = 0; j < ch; j++) set.add(`${x.gx + i},${x.gy + j}`);
    }
    return set;
  }
  function fitsAt(g, taken, x, y, cw, ch) {
    if (x < 0 || y < 0 || x + cw > g.across || y + ch > g.down) return false;
    for (let i = 0; i < cw; i++) for (let j = 0; j < ch; j++) if (taken.has(`${x + i},${y + j}`)) return false;
    return true;
  }
  // The free spot closest to (x, y), or null when the widget fits nowhere.
  function nearestSpot(g, taken, x, y, cw, ch) {
    let best = null, bestD = Infinity;
    for (let gy = 0; gy + ch <= g.down; gy++) {
      for (let gx = 0; gx + cw <= g.across; gx++) {
        const d = (gx - x) ** 2 + (gy - y) ** 2;
        if (d < bestD && fitsAt(g, taken, gx, gy, cw, ch)) { best = { x: gx, y: gy }; bestD = d; }
      }
    }
    return best;
  }
  // Where a widget wants to be: its cell, or for older layouts, near its old edge or spot.
  function wantOf(g, w, cw) {
    if (w.gx != null) return { x: w.gx, y: w.gy };
    if (w.dock === 'left') return { x: 0, y: 0 };
    if (w.dock === 'right') return { x: g.across - cw, y: 0 };
    return { x: Math.round(((w.x ?? 0.7) * innerWidth - g.left) / g.pitch), y: Math.round(((w.y ?? 0.2) * innerHeight - g.top) / g.pitchY) };
  }
  function spotFor(g, w, size = w.size) {
    const [cw, ch] = cellsOf(w, size);
    const taken = takenBy(getList(), w);
    const want = wantOf(g, w, cw);
    return fitsAt(g, taken, want.x, want.y, cw, ch) ? want : nearestSpot(g, taken, want.x, want.y, cw, ch);
  }
  const cellPx = (g, p) => ({ x: g.left + p.x * g.pitch, y: g.top + p.y * g.pitchY });
  // App folder: how many apps fit, and the next size up when it's full.
  const FOLDER_SIZES = ['2x2', '4x2', '4x4'];
  const folderCols = (size) => (size === '6x4' ? 6 : size === '2x2' || size === '2x4' ? 2 : 4);
  const folderRows = (size) => (size === '2x2' || size === '4x2' ? 2 : 4);
  const folderCap = (size) => folderCols(size) * folderRows(size);
  // Grow the folder until it can hold n apps. False when the page has no room.
  function fitFolder(w, n) {
    while (folderCap(w.size) < n) {
      const i = FOLDER_SIZES.indexOf(w.size === '2x4' ? '4x2' : w.size); // tall grows to 4x4 next
      if (i < 0 || i >= FOLDER_SIZES.length - 1) { showNoRoom(); return false; }
      if (!resizeTo(w, FOLDER_SIZES[i + 1])) return false;
    }
    return true;
  }

  // Size changes from the gear menu. False when the bigger size has no room.
  function resizeTo(w, size) {
    if (!gridOn()) { delete w.free; w.size = size; return true; } // widgets can overlap here, so there's always room
    if (usedCells(getList(), w) + cellCount({ size }) > Math.max(capacity(), usedCells(getList()))) { showNoRoom(FULL_TEXT); return false; }
    const g = grid();
    const p = spotFor(g, w, size);
    if (!p) { showNoRoom(); return false; }
    w.size = size; w.gx = p.x; w.gy = p.y;
    return true;
  }

  function build(w) {
    if (!isKnownWidget(w.type)) return null; // a type this build doesn't know is not drawn
    const type = WIDGET_TYPES[w.type];
    const el = document.createElement('section');
    applySize(w);
    const look = lookOf(w);
    el.className = `widget type-${w.type} size-${w.size}`
      + (nameShown(w) ? '' : ' no-name')
      + (look === 'own' ? ' theme-own' : look !== 'glass' ? ' bg-' + look : '');
    el.dataset.id = w.id;
    showSize(el, w);
    // Every widget gets this same header: icon, name, count. Settings open from the right-click menu.
    el.innerHTML = `<header class="w-head" title="Drag to move (or press and hold anywhere) · Right-click for settings"><span class="w-icon">${type.icon}</span><span class="w-name"></span><span class="w-count"></span></header><div class="w-body"></div>`;
    el.querySelector('.w-name').textContent = w.data.title || type.name;
    const count = el.querySelector('.w-count');
    type.mount(el.querySelector('.w-body'), w, {
      save, settings: getSettings, apps,
      setCount: (t) => { count.textContent = t; },
      openSettings: () => openConnect(w), // empty states ('Choose cities' etc.) open Settings
      folderCap, folderCols, folderRows, fitFolder: (n) => fitFolder(w, n),
      openPicker: (at) => openPicker(w, at),
      refresh: () => refresh(w),
      connect: () => openConnect(w),
      // 'Settings' from inside a widget (e.g. an empty world clock's 'Choose cities')
    });
    enableDrag(el, w);
    return el;
  }

  function remove(w) {
    const list = getList();
    list.splice(list.indexOf(w), 1);
    WIDGET_TYPES[w.type]?.removed?.(w);
    removed?.(w);
    save(); render();
  }

  // Redraw one widget after a setting changed, keeping its place.
  function refresh(w) {
    const old = mounted.get(w.id);
    if (!old) return guests.get(w.id)?.redraw();
    const el = build(w);
    if (!el) return;
    old.replaceWith(el);
    dropGlass([el]);
    mounted.set(w.id, el);
    if (gridOn()) render();
    else if (w.dock === 'free') { el.classList.add('free'); place(el, w); }
    if (menuFor === w) { el.classList.add('w-editing'); placeMenu(w); syncSizer(); }
  }

  /* ---------- settings menu (one, shared by every widget) ---------- */
  const menu = document.createElement('div');
  menu.className = 'menu w-menu';
  menu.setAttribute('role', 'dialog');
  menu.setAttribute('aria-label', 'Appearance');
  menu.hidden = true;
  document.body.append(menu);
  let menuFor = null;
  /* ---------- Settings (what the widget shows) and Appearance (how it looks) ---------- */
  // Both open beside the widget. Settings is wider when it needs to be (connecting a calendar, Pinterest).
  // A type with `connect: { title, render(box, w, { done, close, changed, redraw }) }` shows that first in Settings.
  let menuMode = 'settings';
  const canEdit = (type) => !!(type?.connect || type?.settings || type?.editFocus);
  // Widgets drawn somewhere else, in planner mode: their Settings open here too. id -> { el, redraw() }
  const guests = new Map();
  function openConnect(w, at = null) {
    const type = WIDGET_TYPES[w.type];
    // Nothing to set: Settings just puts you in the widget (e.g. a sticky note's text).
    if (!type?.connect && !type?.settings) {
      closeMenu();
      mounted.get(w.id)?.querySelector(type?.editFocus || 'textarea, input')?.focus();
      return;
    }
    openMenu(w, at, 'edit');
  }

  function closeMenu() {
    if (menu.hidden) return;
    closePop();
    mounted.get(menuFor?.id)?.classList.remove('w-editing');
    menu.hidden = true;
    menuFor = null;
    syncSizer();
  }
  document.addEventListener('pointerdown', (e) => { if (!menu.contains(e.target) && !sizer.contains(e.target)) closeMenu(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeMenu(); });

  function openMenu(w, at = null, mode = 'settings') {
    closeMenu();
    menuMode = mode;
    menu.classList.toggle('w-menu-edit', mode === 'edit' && !!WIDGET_TYPES[w.type]?.connect);
    menuFor = w;
    mounted.get(w.id)?.classList.add('w-editing');
    drawMenu(w);
    menu.hidden = false;
    placeMenu(w, at);
    syncSizer();
    menu.querySelector('input, button:not(:disabled), select')?.focus({ preventScroll: true });
  }

  // Beside the widget (the side with more room) so changes stay visible while you make them.
  // A popup that grows or shrinks after it opens (a connect panel filling in, a setting that adds rows,
  // a fold-out) is placed again: moved up as far as the top of the screen so it fits, and only when it's
  // taller than the screen does it scroll (its max-height is the screen's height).
  const refit = (box, getW) => {
    let last = 0;
    const again = () => {
      const w = getW();
      if (box.hidden || !w) return;
      tidyHints(box);
      const h = box.offsetHeight;
      if (h === last) return;
      last = h;
      placeMenu(w, null, box);
    };
    new ResizeObserver(again).observe(box);
    addEventListener('resize', () => { last = 0; again(); });
  };

  function placeMenu(w, at = null, box = menu) {
    const el = mounted.get(w.id) || guests.get(w.id)?.el;
    const mw = box.offsetWidth, mh = box.offsetHeight, gap = 12;
    const clampTop = (t) => Math.max(8, Math.min(t, innerHeight - mh - 8));
    const r = el?.getBoundingClientRect();
    if (r?.width) {
      const roomR = innerWidth - r.right - gap - 8, roomL = r.left - gap - 8;
      if (roomR >= mw || roomL >= mw) {
        box.style.left = (roomR >= roomL ? r.right + gap : r.left - gap - mw) + 'px';
        box.style.top = clampTop(r.top) + 'px';
        return;
      }
      const left = Math.max(8, Math.min(r.left, innerWidth - mw - 8)) + 'px';
      if (innerHeight - r.bottom - gap - 8 >= mh) { box.style.left = left; box.style.top = r.bottom + gap + 'px'; return; }
      if (r.top - gap - 8 >= mh) { box.style.left = left; box.style.top = r.top - gap - mh + 'px'; return; }
    }
    // No room around it: at the pointer, or over the widget's corner.
    const x = at?.clientX ?? r?.right ?? innerWidth / 2;
    const y = at?.clientY ?? r?.top ?? 8;
    box.style.left = Math.max(8, Math.min(x - mw, innerWidth - mw - 8)) + 'px';
    box.style.top = clampTop(y) + 'px';
  }

  function drawMenu(w) {
    if (!isKnownWidget(w.type)) return;
    const type = WIDGET_TYPES[w.type];
    // The widget's own settings first, then how it looks. On/off things share one row of pills.
    const own = type.settings?.(w, { apps, openPicker: () => openPicker(w), fitFolder: (n) => fitFolder(w, n) }) || [];
    const sizes = type.dynamicSize && w.data.compact ? [] : sizesOf(w.type); // a compact folder is always 2×2
    if (menuMode === 'edit') return drawEdit(w, type, own);
    menu.setAttribute('aria-label', 'Appearance');
    const rows = [
      ...(sizes.length > 1 ? [{
        label: 'Size', choice: sizes, redraw: true, get: () => (gridOn() || !freeSize(w) ? w.size : null), // none is picked for a size in between
        ...(type.dynamicSize ? { hint: 'Grows by itself when it fills up' } : {}),
        set: (v) => {
          // A folder can't shrink below the apps in it.
          const n = (w.data.ids || []).length;
          if (type.dynamicSize && folderCap(v) < n) { showNoRoom(`That size holds ${folderCap(v)} apps. Take some out first.`); return; }
          resizeTo(w, v);
        },
      }] : []),
      { label: 'Theme', choice: themesOf(type), get: () => lookOf(w), set: (v) => { w.bg = v; } },
      ...(type.look?.(w) || []),
    ];
    const chips = [
      ...(type.chips?.(w) || []),
    ];
    if (chips.length) rows.push({ label: 'Show', chips });
    menu.innerHTML = '';
    const head = document.createElement('div');
    head.className = 'w-menu-head';
    head.innerHTML = `<span class="w-menu-icon">${type.icon}</span><div class="w-menu-titles"><div class="w-menu-title"></div><div class="w-menu-kind"></div></div>`;
    head.querySelector('.w-menu-title').textContent = w.data.title || type.name;
    head.querySelector('.w-menu-kind').textContent = w.data.title && w.data.title !== type.name ? type.name : 'Appearance';
    menu.append(head);
    for (const it of rows) menu.append(menuRow(w, it));
    const foot = menuRow(w, { actions: [{ label: 'Remove widget', danger: true, run: () => remove(w), keepClosed: true }] });
    foot.classList.add('w-menu-foot');
    menu.append(foot);
  }

  function drawEdit(w, type, own) {
    menu.innerHTML = '';
    const head = document.createElement('div');
    head.className = 'w-menu-head';
    menu.setAttribute('aria-label', 'Settings');
    head.innerHTML = `<span class="w-menu-icon">${type.icon}</span><div class="w-menu-titles"><div class="w-menu-title"></div><div class="w-menu-kind">Settings</div></div>`;
    head.querySelector('.w-menu-title').textContent = type.connect?.title || w.data.title || type.name;
    menu.append(head);
    if (type.connect) {
      const box = document.createElement('div');
      box.className = 'wcn-body';
      menu.append(box);
      type.connect.render(box, w, {
        changed: () => { save(); refresh(w); },
        done: () => { save(); refresh(w); closeMenu(); },
        close: () => closeMenu(),
        redraw: () => { if (menuFor === w) { drawMenu(w); placeMenu(w); } },
      });
    }
    if (own.length && type.connect) menu.append(Object.assign(document.createElement('div'), { className: 'w-menu-section', textContent: 'More' }));
    for (const it of own) menu.append(menuRow(w, it));
  }

  /* ---------- App folder: "Add apps" popup (same look as the settings menu) ---------- */
  const picker = document.createElement('div');
  picker.className = 'menu w-menu fd-picker';
  picker.setAttribute('role', 'dialog');
  picker.setAttribute('aria-label', 'Add apps to the folder');
  picker.hidden = true;
  document.body.append(picker);
  refit(menu, () => menuFor);
  refit(picker, () => pickFor);
  let pickFor = null;
  function closePicker() {
    if (picker.hidden) return;
    mounted.get(pickFor?.id)?.classList.remove('w-editing');
    picker.hidden = true;
    pickFor = null;
  }
  document.addEventListener('pointerdown', (e) => { if (!picker.contains(e.target) && !e.target.closest?.('.fd-add')) closePicker(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closePicker(); });

  function openPicker(w, at = null) {
    if (pickFor === w) return closePicker();
    closeMenu(); closePicker();
    pickFor = w;
    mounted.get(w.id)?.classList.add('w-editing');
    picker.innerHTML = `
      <div class="w-menu-head"><span class="w-menu-icon">${WIDGET_TYPES.folder.icon}</span><div class="w-menu-titles"><div class="w-menu-title">Add apps</div><div class="w-menu-kind"></div></div></div>
      <input type="search" class="w-input fd-find" placeholder="Search your apps" aria-label="Search your apps" autocomplete="off" spellcheck="false">
      <div class="fd-pick-list" role="listbox" aria-multiselectable="true"></div>
      <div class="s-row w-actions w-menu-foot"><button type="button" class="w-menu-btn fd-done">Done</button></div>`;
    picker.querySelector('.w-menu-kind').textContent = `to ${w.data.title || 'App folder'}`;
    const find = picker.querySelector('.fd-find');
    find.addEventListener('input', () => drawPicker(w));
    picker.querySelector('.fd-done').addEventListener('click', closePicker);
    drawPicker(w);
    picker.hidden = false;
    placeMenu(w, at, picker);
    find.focus({ preventScroll: true });
  }

  // This folder's apps (ticked) first, then the rest of your apps, filtered by the search box.
  function drawPicker(w) {
    const list = picker.querySelector('.fd-pick-list');
    const q = picker.querySelector('.fd-find').value.trim().toLowerCase();
    const mine = (w.data.ids || []).filter((id) => apps.all().some((a) => a.id === id));
    const rows = [...mine.map((id) => apps.all().find((a) => a.id === id)), ...apps.all().filter((a) => !mine.includes(a.id))]
      .filter((a) => !q || a.name.toLowerCase().includes(q));
    list.innerHTML = rows.length ? '' : `<p class="fd-empty">${q ? 'No app matches that.' : 'No apps yet. Add some to the bar with + first.'}</p>`;
    for (const app of rows) {
      const on = mine.includes(app.id);
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'fd-pick-row';
      b.setAttribute('role', 'option');
      b.setAttribute('aria-selected', String(on));
      b.innerHTML = '<img alt="" draggable="false"><span></span><i class="fd-tick" aria-hidden="true"></i>';
      b.querySelector('img').src = apps.icon(app);
      b.querySelector('span').textContent = app.name;
      b.addEventListener('click', () => {
        const ids = w.data.ids = w.data.ids || [];
        const here = ids.filter((id) => apps.all().some((a) => a.id === id)).length;
        if (on) w.data.ids = ids.filter((id) => id !== app.id);
        else { if (!w.data.compact && !fitFolder(w, here + 1)) return; ids.push(app.id); }
        save(); apps.changed(); refresh(w);
        mounted.get(w.id)?.classList.add('w-editing');
        drawPicker(w);
        placeMenu(w, null, picker);
      });
      list.append(b);
    }
  }

  // Rows are built from the main Settings page's own pieces (s-row, s-title, s-hint, toggle, s-seg).
  function menuRow(w, it) {
    let hintEl = null;
    const commit = (v) => {
      it.set(v); save(); refresh(w);
      if (it.redraw) return drawMenu(w);
      if (hintEl && typeof it.hint === 'function') { hintEl.textContent = it.hint(); hintEl.hidden = !hintEl.textContent; }
    };
    const labelBlock = () => {
      const l = document.createElement('div');
      l.className = 's-label';
      l.innerHTML = '<div class="s-title"></div>';
      l.firstChild.textContent = it.label;
      const hint = typeof it.hint === 'function' ? it.hint() : it.hint;
      if (hint !== undefined) { hintEl = document.createElement('div'); hintEl.className = 's-hint'; hintEl.textContent = hint || ''; hintEl.hidden = !hint; l.append(hintEl); }
      if (it.title) l.title = it.title;
      return l;
    };
    if (it.note) {
      const p = document.createElement('p');
      p.className = 'w-menu-note';
      p.textContent = it.note;
      return p;
    }
    if (it.section) {
      const h = document.createElement('div');
      h.className = 'w-menu-section';
      h.textContent = it.section;
      return h;
    }
    if (it.custom) {
      const row = document.createElement('div');
      row.className = 's-row w-wrap w-custom';
      if (it.label) row.append(labelBlock());
      const box = document.createElement('div');
      it.custom(box, () => { save(); refresh(w); }, () => { if (menuFor === w) drawMenu(w); });
      box.classList.add('w-custom-box');
      row.append(box);
      return row;
    }
    if (it.chips) {
      const row = document.createElement('div');
      row.className = 's-row w-wrap';
      const box = document.createElement('div');
      box.className = 'w-chips';
      for (const c of it.chips) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'w-chip';
        b.textContent = c.label;
        if (c.title) b.title = c.title;
        b.setAttribute('aria-pressed', String(!!c.get()));
        b.addEventListener('click', () => {
          const on = b.getAttribute('aria-pressed') !== 'true';
          b.setAttribute('aria-pressed', String(on));
          it.set = (v) => c.set(v);
          commit(on);
        });
        box.append(b);
      }
      row.append(labelBlock(), box);
      return row;
    }
    if (it.actions) {
      const row = document.createElement('div');
      row.className = 's-row w-actions';
      for (const a of it.actions) row.append(menuRow(w, a));
      return row;
    }
    if (it.run) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'w-menu-btn' + (it.danger ? ' danger' : '');
      b.textContent = it.label;
      if (it.title) b.title = it.title;
      b.disabled = !!it.disabled?.();
      b.addEventListener('click', async () => {
        if (it.keepClosed) { closeMenu(); return it.run(); }
        await it.run();
        save(); refresh(w);
        if (menuFor === w) drawMenu(w);
      });
      return b;
    }
    const row = document.createElement(it.choice ? 'div' : 'label');
    row.className = 's-row';
    if (it.stepper) {
      // − value + : for numbers like minutes
      const { min = 0, max = 99, step = 1, unit = '', zero } = it.stepper;
      const row = document.createElement('div');
      row.className = 's-row';
      const box = document.createElement('div');
      box.className = 'w-stepper';
      box.innerHTML = '<button type="button" aria-label="Less">−</button><output></output><button type="button" aria-label="More">+</button>';
      const [less, more] = box.querySelectorAll('button');
      const out = box.querySelector('output');
      const show = () => {
        const v = it.get();
        out.textContent = v === 0 && zero ? zero : `${v} ${unit}`.trim();
        less.disabled = v <= min; more.disabled = v >= max;
      };
      const bump = (dir) => { const v = Math.min(max, Math.max(min, it.get() + dir * step)); if (v !== it.get()) { commit(v); show(); } };
      less.addEventListener('click', () => bump(-1));
      more.addEventListener('click', () => bump(1));
      show();
      row.append(labelBlock(), box);
      return row;
    }
    if (it.choice) {
      const seg = document.createElement('div');
      seg.className = 's-seg';
      seg.setAttribute('role', 'radiogroup');
      seg.setAttribute('aria-label', it.label);
      const cur = it.get();
      for (const [value, label] of it.choice) {
        const b = document.createElement('button');
        b.type = 'button';
        b.setAttribute('role', 'radio');
        b.setAttribute('aria-checked', String(value === cur));
        b.textContent = label;
        b.addEventListener('click', () => {
          seg.querySelectorAll('button').forEach((x) => x.setAttribute('aria-checked', String(x === b)));
          commit(value);
        });
        seg.append(b);
      }
      if (it.choice.reduce((n, c) => n + c[1].length, 0) > 14) row.classList.add('w-wrap'); // long options go under the label
      row.append(labelBlock(), seg);
      return row;
    }
    if (it.select) {
      const b = document.createElement('button'), now = it.get();
      b.type = 'button';
      b.className = 'td-pick';
      b.setAttribute('aria-haspopup', 'true');
      b.innerHTML = `<span></span>${CHEVRON}`;
      b.firstElementChild.textContent = it.select.find(([v]) => v === now)?.[1] || '';
      b.setAttribute('aria-label', `${it.label}: ${b.textContent}`);
      b.addEventListener('click', () => openChoices(b, it.label, it.select.map(([value, label]) => ({ value, label })), now, commit));
      row.append(labelBlock(), b);
      return row;
    }
    const input = document.createElement('input');
    if (it.text) {
      row.classList.add('w-wrap');
      input.type = 'text';
      input.className = 'w-input';
      input.maxLength = it.max || 40;
      input.value = it.get() || '';
      input.placeholder = it.placeholder || '';
      input.addEventListener('change', () => commit(input.value.trim()));
      input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); input.blur(); } });
    } else {
      input.type = 'checkbox';
      input.className = 'toggle';
      input.checked = !!it.get();
      input.addEventListener('change', () => commit(input.checked));
    }
    row.append(labelBlock(), input);
    return row;
  }

  function render() {
    const list = getList();
    for (let i = list.length - 1; i >= 0; i--) if (!isKnownWidget(list[i]?.type)) list.splice(i, 1);
    const ids = new Set(list.map((w) => w.id));
    for (const [id, el] of mounted) if (!ids.has(id)) { el.remove(); mounted.delete(id); }
    layer.classList.toggle('grid-mode', gridOn());
    for (const w of list) enter(w, gridOn() ? 'grid' : 'free');
    if (gridOn()) return renderGrid(list);
    const cell = grid(); // keeps the cell size current in free mode too
    // Free mode has no edge stacks: anything still stacked gets its own spot once.
    const stacked = list.filter((x) => x.dock !== 'free');
    if (stacked.length) {
      const g = grid();
      for (const w of stacked) {
        const p = spotFor(g, w) || wantOf(g, w, cellsOf(w)[0]);
        const at = cellPx(g, p);
        w.gx = p.x; w.gy = p.y;
        w.dock = 'free'; w.x = at.x / innerWidth; w.y = at.y / innerHeight;
      }
      save();
    }
    const drawn = [];
    let adopted = false;
    for (const w of list) {
      const el = mounted.get(w.id) || build(w);
      if (!el) continue;
      mounted.set(w.id, el);
      if (adoptOldSize(w, cell)) adopted = true;
      el.classList.add('free');
      drawn.push(el);
      showSize(el, w);
    }
    putInOrder(drawn); // in list order, so the last widget is on top
    // All measured first, then all moved: one at a time, the page is laid out again for every widget.
    const spots = list.filter((w) => mounted.has(w.id)).map((w) => [mounted.get(w.id), spotOf(mounted.get(w.id), w)]);
    for (const [el, p] of spots) { el.style.left = p.x + 'px'; el.style.top = p.y + 'px'; }
    syncSizer(); // back on top
    if (adopted) save();
  }

  // Widgets already in their place aren't touched: putting one in again restarts what's moving in it.
  function putInOrder(els) {
    const fresh = els.filter((el) => !el.isConnected);
    let next = free.firstElementChild;
    for (const el of els) {
      if (el === next) next = next.nextElementSibling;
      else free.insertBefore(el, next);
    }
    dropGlass(fresh);
  }
  // A widget you can't see through doesn't blur what's behind it: it never shows, and it costs a lot on a full page.
  function dropGlass(els) {
    const solid = els.filter((el) => {
      const { backgroundColor: c, backgroundImage: i } = getComputedStyle(el);
      const clear = /rgba\(|\/|transparent/;
      return !clear.test(c) || (i.startsWith('linear-gradient(') && !clear.test(i));
    });
    for (const el of solid) el.classList.add('solid');
  }

  // Switching between the grid and free mode starts from where the widgets are: onto the grid they take the
  // nearest cells and their fixed size, and free mode begins with the grid's layout. w.in is the mode it was
  // last drawn in, so other modes' widgets change over when they're next shown.
  function enter(w, mode) {
    if (w.in && w.in !== mode) {
      if (mode === 'grid') { delete w.free; delete w.fw; delete w.fh; delete w.gx; delete w.gy; }
      else w.dock = 'grid'; // render() gives it the spot of its cell
    }
    w.in = mode;
  }

  // A cell for every widget without any overlap, or null when they don't all fit. Placed widgets come first,
  // so ones without a cell fill in around them; only when that leaves someone out are they all rearranged.
  function arrange(list, g) {
    const tries = [
      [(a, b) => (a.gx == null) - (b.gx == null) || (a.order ?? 0) - (b.order ?? 0), wantOf],
      [(a, b) => cellCount(b) - cellCount(a), wantOf],
      [(a, b) => cellCount(b) - cellCount(a), () => ({ x: 0, y: 0 })],
    ];
    for (const [order, want] of tries) {
      const placed = [];
      for (const w of [...list].sort(order)) {
        const [cw, ch] = cellsOf(w);
        const at = want(g, w, cw), taken = takenBy(placed);
        const p = fitsAt(g, taken, at.x, at.y, cw, ch) ? at : nearestSpot(g, taken, at.x, at.y, cw, ch);
        if (!p) break;
        placed.push({ w, gx: p.x, gy: p.y, size: w.size });
      }
      if (placed.length === list.length) return new Map(placed.map((p) => [p.w, { x: p.gx, y: p.gy }]));
    }
    return null;
  }

  // How many widgets have to go before the rest fit on the grid (0: they all fit). Asked before switching
  // from free mode, where there can be any number of them. Counts the fewest: the largest ones go first.
  function overGrid(list = getList(), { noWatch = false } = {}) {
    const m = measure(bounds({ noWatch }));
    const g = { ...grid(), across: m.fitAcross, down: Math.max(2, m.rows) };
    const left = list.filter((w) => isKnownWidget(w.type))
      .map((w) => ({ ...w, ...(w.in === 'free' ? { gx: null, gy: null } : {}) }))
      .sort((a, b) => cellCount(b) - cellCount(a));
    let over = 0;
    while (left.length && !arrange(left, g)) { left.shift(); over++; }
    return over;
  }

  function renderGrid(list) {
    let g = grid();
    let changed = false;
    // Never on top of each other. If they still don't fit (e.g. this screen is smaller), the grid gets
    // wider and scrolls sideways.
    let cells = arrange(list, g);
    for (let i = 0; !cells && i < g.across; i++) {
      g = { ...g, across: g.across + 1 };
      cells = arrange(list, g);
      if (!cells) continue;
      for (const [w, p] of cells) { w.gx = p.x; w.gy = p.y; }
      changed = true;
      g = grid();
    }
    const order = [...list].sort((a, b) => (a.gx == null) - (b.gx == null) || (a.order ?? 0) - (b.order ?? 0));
    const placed = [], drawn = [];
    for (const w of order) {
      const el = mounted.get(w.id) || build(w);
      if (!el) continue;
      mounted.set(w.id, el);
      const [cw, ch] = cellsOf(w);
      const taken = takenBy(placed);
      const want = wantOf(g, w, cw);
      let p = cells?.get(w) || (fitsAt(g, taken, want.x, want.y, cw, ch) ? want : nearestSpot(g, taken, want.x, want.y, cw, ch));
      if (p && (w.gx !== p.x || w.gy !== p.y)) { w.gx = p.x; w.gy = p.y; changed = true; }
      // No room on this window size: keep it on screen rather than hide it.
      if (!p) p = { x: Math.max(0, Math.min(want.x, g.across - cw)), y: Math.max(0, Math.min(want.y, g.down - ch)) };
      placed.push({ gx: p.x, gy: p.y, size: w.size });
      el.classList.add('free');
      drawn.push(el);
      showSize(el, w);
      const px = cellPx(g, p);
      el.style.left = px.x + 'px';
      el.style.top = px.y + 'px';
    }
    putInOrder(drawn);
    cutEdges();
    syncSizer();
    if (changed) save();
  }

  // Free widgets are stored as fractions of the window so they keep their spot on resize.
  function spotOf(el, w) {
    const r = el.getBoundingClientRect();
    return clampTo(w.x * innerWidth, w.y * innerHeight, r.width, r.height);
  }
  function place(el, w) {
    const p = spotOf(el, w);
    el.style.left = p.x + 'px';
    el.style.top = p.y + 'px';
  }
  addEventListener('resize', () => {
    if (gridOn()) return render();
    grid();
    getList().filter((w) => w.dock === 'free').forEach((w) => mounted.has(w.id) && place(mounted.get(w.id), w));
    syncSizer();
  });

  /* ---------- moving ---------- */
  // The top of the widget is the handle. Buttons, fields, and the title stay clickable.
  const toast = document.createElement('div');
  toast.className = 'w-toast';
  toast.setAttribute('role', 'status');
  toast.textContent = 'No space for this widget';
  layer.append(toast);
  let toastTimer;
  function showNoRoom(text = 'No space for this widget') {
    toast.textContent = text;
    toast.classList.add('in');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove('in'), 2200);
  }
  // Pick a widget up by its title bar or anywhere along its border (a thin band inside the edge).
  // It only lifts once the pointer actually moves, so clicks near the edge still do what they did.
  const EDGE = 14;     // px band along every edge
  const LIFT = 4;      // px of movement before it lifts
  const HOLD = 300;    // ms to press and hold anywhere else in the widget to pick it up
  const WOBBLE = 6;    // px the pointer may drift while holding
  function enableDrag(el, w) {
    el.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      if (e.target.closest('button, a, input, textarea, select, label, [data-nodrag], [contenteditable="true"]')) return; // [data-nodrag]: something you drag along, like Day ring
      const r = el.getBoundingClientRect();
      const x = e.clientX - r.left, y = e.clientY - r.top;
      const onHead = y <= 44 || !!e.target.closest('[data-grab]'); // [data-grab]: more of the widget to pick it up by, like the sky over Pixel pet
      const onEdge = x <= EDGE || y <= EDGE || r.width - x <= EDGE || r.height - y <= EDGE;
      // leave scrollbars alone
      const t = e.target;
      if (t !== el && t.scrollHeight > t.clientHeight && e.offsetX >= t.clientWidth) return;
      if (!onHead && !onEdge) { holdToLift(el, w, e); return; }
      const pid = e.pointerId, x0 = e.clientX, y0 = e.clientY;
      const off = () => { removeEventListener('pointermove', wait); removeEventListener('pointerup', off); removeEventListener('pointercancel', off); };
      const wait = (ev) => {
        if (ev.pointerId !== pid || Math.hypot(ev.clientX - x0, ev.clientY - y0) < LIFT) return;
        off();
        getSelection()?.removeAllRanges();
        startMove(el, w, e);
        // catch up to where the pointer already is
        dispatchEvent(new PointerEvent('pointermove', { pointerId: pid, clientX: ev.clientX, clientY: ev.clientY, bubbles: true }));
      };
      addEventListener('pointermove', wait);
      addEventListener('pointerup', off);
      addEventListener('pointercancel', off);
    });
  }

  // Anywhere that isn't a button, link or field: press and hold, and the widget
  // pops up into your hand. Nothing moves until then, so a click never makes it zoom. Moving or letting go before then leaves things as they
  // were (so text can still be selected and lists scrolled).
  function holdToLift(el, w, e) {
    const pid = e.pointerId, x0 = e.clientX, y0 = e.clientY;
    const stop = () => {
      clearTimeout(timer);
      removeEventListener('pointermove', drift);
      removeEventListener('pointerup', stop);
      removeEventListener('pointercancel', stop);
    };
    const drift = (ev) => { if (ev.pointerId === pid && Math.hypot(ev.clientX - x0, ev.clientY - y0) > WOBBLE) stop(); };
    const timer = setTimeout(() => {
      stop();
      getSelection()?.removeAllRanges();
      // the click that ends this press shouldn't also press whatever is under the pointer
      const eat = (ev) => { ev.preventDefault(); ev.stopPropagation(); };
      addEventListener('click', eat, true);
      const dropEat = (ev) => { if (ev.pointerId !== pid) return; removeEventListener('pointerup', dropEat, true); setTimeout(() => removeEventListener('click', eat, true), 0); };
      addEventListener('pointerup', dropEat, true);
      startMove(el, w, e, { picked: true });
    }, HOLD);
    addEventListener('pointermove', drift);
    addEventListener('pointerup', stop);
    addEventListener('pointercancel', stop);
  }

  function settle(el, from) {
    const to = el.getBoundingClientRect();
    const dx = from.left - to.left;
    const dy = from.top - to.top;
    if (Math.abs(dx) < 1.5 && Math.abs(dy) < 1.5) return;
    el.style.transition = 'none';
    el.style.transform = `translate(${dx}px, ${dy}px) scale(1.028)`;
    el.classList.add('settling');
    requestAnimationFrame(() => {
      el.style.transition = '';
      el.style.transform = '';
      const done = (ev) => {
        if (ev.propertyName !== 'transform') return;
        el.classList.remove('settling');
        el.removeEventListener('transitionend', done);
      };
      el.addEventListener('transitionend', done);
    });
  }
  function showZones(on) {
    layer.classList.toggle('moving', on);
  }

  function startMove(el, w, e, { picked = false } = {}) {
    const r = el.getBoundingClientRect();
    const dx = e.clientX - r.left;
    const dy = e.clientY - r.top;
    // Track the pointer on the whole window: lifting the widget onto the layer
    // (below) would cancel pointer capture, and a fast mouse would leave it behind.
    const pid = e.pointerId;
    hideSizer();
    el.classList.remove('settling');
    el.style.transform = '';
    el.classList.add('dragging');
    el.style.width = r.width + 'px';
    el.style.left = r.left + 'px';
    el.style.top = r.top + 'px';
    layer.append(el); // above the other widgets while it moves
    // Picked up by holding: a little pop, so you can tell it's in your hand before you move.
    if (picked && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      el.animate([
        { transform: 'none', boxShadow: '0 6px 20px rgba(0,0,0,.18)' },
        { transform: 'scale(1.06)', boxShadow: '0 26px 54px rgba(0,0,0,.38)', offset: 0.55 },
        { transform: 'scale(1.028)', boxShadow: '0 18px 40px rgba(0,0,0,.3)' },
      ], { duration: 360, easing: 'cubic-bezier(.3,1.3,.5,1)' });
      navigator.vibrate?.(8);
    }
    const snapping = gridOn();
    const g = grid();
    const [cw, ch] = cellsOf(w);
    const taken = takenBy(getList(), w);
    // Letting go without moving puts it back where it was.
    let target = snapping && w.gx != null && fitsAt(g, taken, w.gx, w.gy, cw, ch) ? { x: w.gx, y: w.gy } : null;
    if (snapping) {
      slot.style.width = (cw * g.pitch - g.gap) + 'px';
      slot.style.height = (ch * g.pitchY - g.gapY) + 'px';
    }
    showZones(true);

    const move = (ev) => {
      if (ev.pointerId !== pid) return;
      const p = clampTo(ev.clientX - dx, ev.clientY - dy, r.width, r.height); // stays inside the widget area
      el.style.left = p.x + 'px';
      el.style.top = p.y + 'px';
      if (!snapping) return;
      const x = Math.round((p.x - g.left) / g.pitch);
      const y = Math.round((p.y - g.top) / g.pitchY);
      target = fitsAt(g, taken, x, y, cw, ch) ? { x, y } : nearestSpot(g, taken, x, y, cw, ch);
      cellsEl.style.setProperty('--mx', ev.clientX - g.left + 'px');
      cellsEl.style.setProperty('--my', ev.clientY - g.top + 'px');
      slot.classList.toggle('on', !!target);
      if (target) {
        const at = cellPx(g, target);
        slot.style.transform = `translate(${at.x}px, ${at.y}px)`;
      }
    };
    const cleanup = () => {
      removeEventListener('pointermove', move);
      removeEventListener('pointerup', up);
      removeEventListener('pointercancel', up);
      removeEventListener('keydown', key, true);
      document.body.classList.remove('dragging-widget');
      showZones(false);
      slot.classList.remove('on');
      el.classList.remove('dragging');
      showSize(el, w);
    };
    const finish = () => {
      const from = el.getBoundingClientRect();
      cleanup();
      if (!snapping) {
        // Free mode: it stays exactly where you let go.
        w.dock = 'free';
        w.x = from.left / innerWidth;
        w.y = from.top / innerHeight;
        toFront(w);
        save();
      } else if (target) {
        const at = cellPx(g, target);
        w.gx = target.x; w.gy = target.y;
        w.dock = 'free'; w.x = at.x / innerWidth; w.y = at.y / innerHeight;
        save();
      } else showNoRoom();
      render();
      settle(el, from);
    };
    const up = (ev) => { if (ev.pointerId === pid) finish(); };
    const key = (ev) => {
      if (ev.key !== 'Escape') return;
      ev.preventDefault(); ev.stopPropagation();
      const from = el.getBoundingClientRect();
      cleanup(); render();
      settle(el, from);
    };
    addEventListener('pointermove', move);
    addEventListener('pointerup', up);
    addEventListener('pointercancel', up);
    addEventListener('keydown', key, true);
    document.body.classList.add('dragging-widget'); // no text selection while dragging
  }

  /* ---------- free mode: size and order ---------- */
  // Free widgets are drawn in list order: the last one moved or resized is on top, also after a reload.
  function toFront(w) {
    const list = getList();
    const i = list.indexOf(w);
    if (i >= 0 && i < list.length - 1) list.push(...list.splice(i, 1));
  }

  // A size set by hand, or nothing: the size class decides.
  function showSize(el, w) {
    const f = gridOn() ? null : freeSize(w);
    // never larger than the window, e.g. after moving to a smaller screen
    el.style.width = f ? `min(${f.w} * (var(--wu) + var(--wg)) - var(--wg), 100vw - 16px)` : '';
    el.style.height = f ? `min(${f.h} * (var(--wu) + var(--wgy)) - var(--wgy), 100vh - 16px)` : '';
  }

  // The curved line at the corner of the widget you point at, or whose Appearance is open.
  // It sits just outside the widget, so it never covers what's in it.
  const sizer = document.createElement('button');
  sizer.type = 'button';
  sizer.className = 'w-sizer';
  sizer.title = 'Drag to resize';
  sizer.innerHTML = '<svg aria-hidden="true"><path class="grab"/><path class="line"/></svg>';
  let sizerFor = null, sizing = false;
  let hovered = null, hoverTimer; // the widget pointed at
  free.addEventListener('pointerover', (e) => {
    clearTimeout(hoverTimer);
    const id = e.target.closest('.widget')?.dataset.id; // none on the line itself: it stays
    if (sizing || e.pointerType === 'touch' || !id || id === hovered) return;
    hovered = id;
    syncSizer();
  });
  // A moment to get from the widget to the line, which sits just outside it.
  free.addEventListener('pointerleave', () => {
    clearTimeout(hoverTimer);
    hoverTimer = setTimeout(() => { hovered = null; syncSizer(); }, 300);
  });
  // The fixed sizes a widget can have now: a folder keeps room for its apps, a compact one has a single size.
  function sizesNow(w) {
    if (!WIDGET_TYPES[w.type].dynamicSize) return sizesOf(w.type).map(([id]) => id);
    if (w.data.compact) return ['2x2'];
    const n = (w.data.ids || []).length;
    return sizesOf(w.type).map(([id]) => id).filter((id) => id === w.size || folderCap(id) >= n);
  }
  function syncSizer() {
    if (menuFor && !menu.hidden && menuMode === 'settings') showSizer(mounted.get(menuFor.id));
    else showSizer(mounted.get(hovered));
  }
  function hideSizer() {
    if (sizing) return;
    sizerFor = null;
    sizer.remove();
  }
  function showSizer(el) {
    if (!el?.isConnected || el.classList.contains('dragging')) return hideSizer();
    const w = getList().find((x) => x.id === el.dataset.id);
    if (!w || sizesNow(w).length < 2) return hideSizer(); // only one size: nothing to drag
    if (sizerFor !== w.id || !sizing) {
      // Against the right side of the page there's nowhere to drag to, so it moves to the left corner.
      sizer.classList.toggle('left', !gridOn() && bounds().right - (el.offsetLeft + el.offsetWidth) < 24);
      sizer.setAttribute('aria-label', `Resize ${w.data.title || WIDGET_TYPES[w.type].name}`);
    }
    sizerFor = w.id;
    const r = parseFloat(getComputedStyle(el).borderBottomRightRadius) || 20;
    const R = r + 6, at = (deg) => `${R * Math.cos(deg * Math.PI / 180)} ${R * Math.sin(deg * Math.PI / 180)}`;
    sizer.querySelectorAll('path').forEach((p) => p.setAttribute('d', `M${at(14)} A${R} ${R} 0 0 1 ${at(76)}`));
    sizer.style.left = (sizer.classList.contains('left') ? el.offsetLeft + r : el.offsetLeft + el.offsetWidth - r) + 'px';
    sizer.style.top = (el.offsetTop + el.offsetHeight - r) + 'px';
    if (free.lastElementChild !== sizer) free.append(sizer); // over every widget, so it can always be reached
  }
  // On the grid: the fixed size nearest to pw × ph px, when there's room for it.
  function stepTo(w, pw, ph) {
    const g = grid(), a = (pw + g.gap) / g.pitch, d = (ph + g.gapY) / g.pitchY;
    const off = (id) => Math.hypot(CELLS[id][0] - a, CELLS[id][1] - d);
    const size = [...sizesNow(w)].sort((p, q) => off(p) - off(q))[0];
    if (size !== w.size && resizeTo(w, size)) refresh(w);
  }
  // Make w about pw × ph px, no larger than the page. `right` keeps its right side still instead of its left.
  function sizeTo(w, pw, ph, box, right) {
    if (gridOn()) return stepTo(w, pw, ph);
    const g = grid(), b = bounds({ whole: true });
    const ids = sizesNow(w);
    const cells = [ // px to cells
      (Math.min(pw, right ? box.right - b.left : b.right - box.left) + g.gap) / g.pitch,
      (Math.min(ph, b.bottom - b.top) + g.gapY) / g.pitchY,
    ];
    // The fixed size closest to what was asked for. A folder is never smaller than it, so its apps fit.
    const short = (id) => CELLS[id].reduce((n, m, i) => n + Math.max(0, m - cells[i]), 0);
    const base = [...ids].sort((p, q) => short(p) - short(q))[0];
    const least = WIDGET_TYPES[w.type].dynamicSize ? CELLS[base] : [(MIN_W + g.gap) / g.pitch, (MIN_H + g.gapY) / g.pitchY];
    const [fw, fh] = least.map((m, i) => Math.round(Math.max(m, cells[i]) * 1000) / 1000);
    // The largest fixed size it nearly is gives the layout.
    const size = ids.filter((id) => fw >= CELLS[id][0] * NEARLY && fh >= CELLS[id][1] * NEARLY).sort((p, q) => cellCount({ size: q }) - cellCount({ size: p }))[0] || base;
    const changed = size !== w.size;
    w.size = size;
    if (fw === CELLS[size][0] && fh === CELLS[size][1]) delete w.free; // exactly a fixed size
    else w.free = { w: fw, h: fh, size };
    const width = fw * g.pitch - g.gap, height = fh * g.pitchY - g.gapY;
    const at = clampTo(right ? box.right - width : box.left, box.top, width, height);
    w.x = at.x / innerWidth; w.y = at.y / innerHeight;
    if (changed) {
      refresh(w); // the layout for its new size
      if (!matchMedia('(prefers-reduced-motion: reduce)').matches) mounted.get(w.id)?.querySelector('.w-body')?.animate([{ opacity: 0.35 }, { opacity: 1 }], { duration: 180, easing: 'ease-out' });
    }
    const el = mounted.get(w.id);
    showSize(el, w);
    place(el, w);
    el.classList.toggle('sizing', sizing);
    showSizer(el);
  }

  sizer.addEventListener('pointerdown', (e) => {
    const w = getList().find((x) => x.id === sizerFor);
    if (e.button === 0 && w) startSize(w, e, sizer.classList.contains('left'));
  });
  function startSize(w, e, right = false) {
    const el = mounted.get(w.id);
    if (!el) return;
    e.preventDefault();
    const pid = e.pointerId, box = el.getBoundingClientRect();
    const before = { size: w.size, free: w.free, x: w.x, y: w.y, gx: w.gx, gy: w.gy };
    const begin = () => {
      sizing = true;
      if (!gridOn()) toFront(w);
      render();
      showZones(true);
      document.body.classList.add('sizing-widget');
      document.body.classList.toggle('from-left', right);
      menu.classList.add('w-menu-away'); // out of the way while it's dragged
    };
    const move = (ev) => {
      if (ev.pointerId !== pid) return;
      const dx = ev.clientX - e.clientX, dy = ev.clientY - e.clientY;
      if (!sizing) { if (Math.hypot(dx, dy) < LIFT) return; begin(); }
      sizeTo(w, box.width + (right ? -dx : dx), box.height + dy, box, right);
    };
    const end = () => {
      removeEventListener('pointermove', move);
      removeEventListener('pointerup', up);
      removeEventListener('pointercancel', up);
      removeEventListener('keydown', key, true);
      if (!sizing) return;
      sizing = false;
      showZones(false);
      document.body.classList.remove('sizing-widget', 'from-left');
      mounted.get(w.id)?.classList.remove('sizing');
      menu.classList.remove('w-menu-away');
      if (menuFor === w) { drawMenu(w); placeMenu(w); }
      syncSizer();
      save();
    };
    const up = (ev) => { if (ev.pointerId === pid) end(); };
    const key = (ev) => {
      if (ev.key !== 'Escape' || !sizing) return;
      ev.preventDefault(); ev.stopPropagation();
      Object.assign(w, before);
      if (!before.free) delete w.free;
      refresh(w);
      end();
    };
    addEventListener('pointermove', move);
    addEventListener('pointerup', up);
    addEventListener('pointercancel', up);
    addEventListener('keydown', key, true);
  }
  // With the keyboard: Tab to the line, then the arrow keys.
  sizer.addEventListener('keydown', (e) => {
    const step = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] }[e.key];
    const w = getList().find((x) => x.id === sizerFor);
    if (!step || !w || sizing) return;
    e.preventDefault(); e.stopPropagation();
    const box = mounted.get(w.id).getBoundingClientRect();
    const by = grid().pitch * (gridOn() ? 2 : 1 / 4); // on the grid, one fixed size per press
    sizeTo(w, box.width + step[0] * by, box.height + step[1] * by, box, sizer.classList.contains('left'));
    save();
    if (menuFor === w) drawMenu(w);
    sizer.focus({ preventScroll: true });
  });

  /* ---------- right-click menu ---------- */
  const ctxMenu = document.createElement('div');
  ctxMenu.className = 'menu';
  ctxMenu.setAttribute('role', 'menu');
  ctxMenu.hidden = true;
  document.body.append(ctxMenu);
  let ctxFor = null, ctxAt = null;
  const closeCtx = () => { ctxMenu.hidden = true; };
  document.addEventListener('pointerdown', (e) => { if (!ctxMenu.contains(e.target)) closeCtx(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeCtx(); });
  layer.addEventListener('contextmenu', (e) => {
    const el = e.target.closest('.widget');
    // keep the normal menu for typing (a sticky note is all text, so it gets the widget menu)
    if (!el || (e.target.closest('input, textarea, select') && !e.target.closest('.sn-text'))) return;
    const w = getList().find((x) => x.id === el.dataset.id);
    if (!w) return;
    e.preventDefault();
    openCtx(w, e);
  });
  function openCtx(w, e) {
    closeMenu();
    ctxFor = w;
    ctxAt = { clientX: e.clientX, clientY: e.clientY, pointerId: -1 };
    // Folder: Add app first when the grid is full (no + tile left).
    const folderFull = w.type === 'folder' && !w.data.compact && (w.data.ids || []).length >= folderCap(w.size);
    // Other modes: "Move to Work" when there's one, "Move to…" (then pick) when there are several.
    const others = modes?.others() || [];
    const moveItem = others.length === 1
      ? `<button type="button" role="menuitem" data-act="mode" data-mode="${others[0].id}"></button>`
      : others.length > 1 ? '<button type="button" role="menuitem" data-act="move-to">Move to…</button>' : '';
    // Types with colours (sticky note): a row of swatches first.
    const colors = WIDGET_TYPES[w.type]?.colors;
    const swatches = colors ? '<div class="ctx-swatches" role="radiogroup" aria-label="Colour">'
      + colors.map(([c, name]) => `<button type="button" role="radio" data-act="color" data-color="${c}" title="${name}" aria-label="${name}" aria-checked="${(w.data.color || colors[0][0]) === c}" style="--sw:${c}"></button>`).join('')
      + '</div><hr>' : '';
    ctxMenu.innerHTML = swatches + (folderFull ? '<button type="button" role="menuitem" data-act="add-app">Add app</button><hr>' : '')
      + (canEdit(WIDGET_TYPES[w.type]) ? '<button type="button" role="menuitem" data-act="edit">Settings</button>' : '')
      + '<button type="button" role="menuitem" data-act="settings">Appearance</button>' + moveItem
      + '<hr><button type="button" role="menuitem" data-act="remove" class="danger">Remove widget</button>';
    if (others.length === 1) ctxMenu.querySelector('[data-act="mode"]').textContent = `Move to ${others[0].name}`;
    ctxMenu.hidden = false;
    const mw = ctxMenu.offsetWidth, mh = ctxMenu.offsetHeight;
    ctxMenu.style.left = Math.min(e.clientX, innerWidth - mw - 8) + 'px';
    ctxMenu.style.top = Math.max(8, Math.min(e.clientY, innerHeight - mh - 8)) + 'px';
    ctxMenu.querySelector('button').focus();
  }
  ctxMenu.addEventListener('click', (e) => {
    const btn = e.target.closest('button');
    const act = btn?.dataset.act;
    const w = ctxFor;
    if (!act || !w) return;
    if (act === 'color') {
      // Recolour in place and keep the menu open, so shades can be compared.
      w.data.color = btn.dataset.color;
      layer.querySelector(`.widget[data-id="${w.id}"]`)?.style.setProperty('--note', w.data.color);
      ctxMenu.querySelectorAll('[data-act="color"]').forEach((b) => b.setAttribute('aria-checked', String(b === btn)));
      save();
      return;
    }
    if (act === 'move-to') {
      // Swap the menu for the list of modes, in place.
      ctxMenu.innerHTML = '<div class="ctx-title">Move to</div>';
      for (const m of modes.others()) {
        const b = document.createElement('button');
        b.type = 'button'; b.setAttribute('role', 'menuitem');
        b.dataset.act = 'mode'; b.dataset.mode = m.id; b.textContent = m.name;
        ctxMenu.append(b);
      }
      const mh = ctxMenu.offsetHeight;
      ctxMenu.style.top = Math.max(8, Math.min(parseFloat(ctxMenu.style.top), innerHeight - mh - 8)) + 'px';
      ctxMenu.querySelector('[data-act="mode"]')?.focus();
      return;
    }
    closeCtx();
    if (act === 'mode') moveToMode(w, btn.dataset.mode);
    if (act === 'settings') openMenu(w, ctxAt);
    if (act === 'edit') openConnect(w, ctxAt);
    if (act === 'remove') remove(w);
    if (act === 'add-app') {
      openPicker(w, ctxAt);
    }
  });

  // Send a widget to another mode: same spot there if it's free, else the nearest free one.
  function moveToMode(w, modeId) {
    const target = modes?.listOf(modeId);
    const name = modes?.others().find((m) => m.id === modeId)?.name || 'that mode';
    if (!target) return;
    if (!gridOn()) { // same spot there, over anything that's in it
      const list = getList();
      list.splice(list.indexOf(w), 1);
      target.push(w);
      save(); render();
      if (w.type === 'folder') apps?.changed?.();
      showNoRoom(`Moved to ${name}`);
      return;
    }
    if (usedCells(target) + cellCount(w) > capacity()) return showNoRoom(`${name} has no widget space left`);
    const g = grid();
    const [cw, ch] = cellsOf(w);
    const taken = takenBy(target);
    const want = w.gx != null ? { x: w.gx, y: w.gy } : { x: g.across - cw, y: 0 };
    const p = fitsAt(g, taken, want.x, want.y, cw, ch) ? want : nearestSpot(g, taken, want.x, want.y, cw, ch);
    if (!p) return showNoRoom(`No space for it in ${name}`);
    const list = getList();
    list.splice(list.indexOf(w), 1);
    const at = cellPx(g, p);
    w.gx = p.x; w.gy = p.y; w.x = at.x / innerWidth; w.y = at.y / innerHeight;
    target.push(w);
    save(); render();
    if (w.type === 'folder') apps?.changed?.();
    showNoRoom(`Moved to ${name}`);
  }

  // Free mode: the spot nearest the top right with nothing in it, or else the least covered one.
  function freeSpot(g, cw, ch) {
    const rects = [...mounted.values()].filter((el) => el.isConnected).map((el) => el.getBoundingClientRect());
    const wide = cw * g.pitch - g.gap, high = ch * g.pitchY - g.gapY;
    let best = { x: 0, y: 0 }, least = [Infinity, Infinity];
    for (let y = 0; y + ch <= g.down; y++) for (let x = 0; x + cw <= g.across; x++) {
      const at = cellPx(g, { x, y });
      const over = Math.round(rects.reduce((n, r) => n + Math.max(0, Math.min(r.right, at.x + wide) - Math.max(r.left, at.x))
        * Math.max(0, Math.min(r.bottom, at.y + high) - Math.max(r.top, at.y)), 0));
      const far = (g.across - cw - x) ** 2 + y ** 2;
      if (over < least[0] || (over === least[0] && far < least[1])) { best = { x, y }; least = [over, far]; }
    }
    return best;
  }

  // New widgets go in the free spot nearest the top right.
  function add(type, size) {
    const list = getList();
    const spec = WIDGET_TYPES[type];
    const w = { id: 'w_' + uid(), type, dock: 'free', sz: 2, data: seed?.(type) || spec.create() };
    if (size || spec.size) w.size = size || spec.size;
    if (spec.hideName) w.showName = false;
    applySize(w);
    w.in = gridOn() ? 'grid' : 'free';
    if (gridOn() && usedCells(list) + cellCount(w) > capacity()) return showNoRoom(FULL_TEXT);
    const g = grid();
    const [cw, ch] = cellsOf(w);
    const visRight = Math.min(g.across, Math.floor((scrollX + view.viewW + g.gap) / g.pitch));
    const p = gridOn() ? nearestSpot(g, takenBy(list), Math.max(0, visRight - cw), 0, cw, ch) : freeSpot(g, cw, ch);
    if (!p) return showNoRoom();
    const at = cellPx(g, p);
    w.gx = p.x; w.gy = p.y; w.x = at.x / innerWidth; w.y = at.y / innerHeight;
    list.push(w);
    save(); render();
    const el = mounted.get(w.id);
    el?.classList.add('just-added');
    setTimeout(() => el?.classList.remove('just-added'), 700);
    el?.querySelector('input')?.focus();
  }

  // Would every widget still fit if the widget area ended at `bottom` (px from the top)?
  // Used before turning on Keep watching, which takes room from the bottom of the area.
  function fitsAbove(bottom) {
    const list = getList();
    if (!list.length) return true;
    if (!gridOn()) {
      for (const el of mounted.values()) if (el.isConnected && el.getBoundingClientRect().bottom > bottom + 1) return false;
      return true;
    }
    const { rows } = measure({ ...bounds(), bottom });
    return list.every((w) => w.gx == null || w.gy + cellsOf(w)[1] <= Math.max(2, rows));
  }

  /* ---------- edit mode (layout-edit.js): its frames hand the pointer and keys over ---------- */
  const withId = (fn) => (id, ...args) => { const w = getList().find((x) => x.id === id); if (w && mounted.has(id)) fn(w, ...args); };
  const editing = {
    list: () => (layer.classList.contains('hidden-widgets') ? [] : getList().filter((w) => mounted.get(w.id)?.isConnected)
      .map((w) => ({ id: w.id, el: mounted.get(w.id), label: w.data.title || WIDGET_TYPES[w.type].name, sizable: sizesNow(w).length > 1 }))),
    lift: withId((w, e) => startMove(mounted.get(w.id), w, e)),
    size: withId((w, e) => startSize(w, e)),
    options: withId(openCtx),
    remove: withId(remove),
    nudge: withId((w, dx, dy, fine) => {
      const el = mounted.get(w.id), g = grid();
      if (gridOn()) {
        const [cw, ch] = cellsOf(w), x = w.gx + dx, y = w.gy + dy;
        if (!fitsAt(g, takenBy(getList(), w), x, y, cw, ch)) return;
        const at = cellPx(g, { x, y });
        Object.assign(w, { gx: x, gy: y, x: at.x / innerWidth, y: at.y / innerHeight });
        render();
      } else {
        const r = el.getBoundingClientRect(), by = fine ? 1 : 10;
        const p = clampTo(r.left + dx * by, r.top + dy * by, r.width, r.height);
        w.x = p.x / innerWidth; w.y = p.y / innerHeight;
        place(el, w);
      }
      save();
    }),
    grow: withId((w, dx, dy) => {
      if (sizesNow(w).length < 2) return;
      const box = mounted.get(w.id).getBoundingClientRect(), by = grid().pitch * (gridOn() ? 2 : 1 / 4);
      sizeTo(w, box.width + dx * by, box.height + dy * by, box, false);
      save();
    }),
  };

  return { render, add, fitsAbove, overGrid, editing,
    /** Settings for a widget that's drawn outside this layer: w, the element to open beside, and how to draw it again. */
    openFor: (w, el, redraw) => { guests.set(w.id, { el, redraw }); openConnect(w); },
    closeMenu,
    // the calendar link changed: every widget that shows it
    refreshCalendars: () => { for (const w of getList()) if (WIDGET_TYPES[w.type]?.calendar) refresh(w); },
    reset: () => { for (const el of mounted.values()) el.remove(); mounted.clear(); render(); } };
}

