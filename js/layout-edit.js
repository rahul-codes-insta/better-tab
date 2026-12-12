// On-screen layout editing: "Move & resize" (Settings → App bar, or Alt+E).
//
// A frame is drawn over the clock, the search and the app bar. Drag a frame to move that part, drag
// its corner to resize it. Each change is saved to the same settings the sliders use, so the two
// always agree:
//   clock    → its position on this wallpaper (Clock → Position), clockDX (sideways), clockScale
//   search   → searchPlace 'own', searchPos / searchX (searchAlign 'free'), searchScale
//   app bar  → dockPos / dockX (dockAlign 'free'), barScale
// Widgets already move and resize on their own, so they're left as they are.

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

let ctx = null;
let root = null;
let raf = 0;

const PARTS = [
  {
    id: 'clock', label: 'Clock',
    el: () => document.getElementById('clock'),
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
    start: (r) => ({ cx: r.left + r.width / 2, bottom: r.bottom, scale: +ctx.settings().searchScale || 100 }),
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
    id: 'dock', label: 'App bar',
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

function frame(part) {
  const f = document.createElement('div');
  f.className = 'le-frame';
  f.dataset.part = part.id;
  f.tabIndex = 0;
  f.setAttribute('role', 'button');
  f.setAttribute('aria-label', `${part.label}: drag to move, arrow keys to nudge, Shift with arrows to resize`);
  f.innerHTML = '<span class="le-label"></span><span class="le-grip" aria-hidden="true"></span>';
  f.querySelector('.le-label').textContent = part.label;

  const drag = (e, mode) => {
    e.preventDefault();
    e.stopPropagation();
    const el = part.el();
    if (!el) return;
    const r = el.getBoundingClientRect();
    const s0 = part.start(r);
    const x0 = e.clientX, y0 = e.clientY;
    // Resizing keeps the corner handle under the pointer. Each part grows from its own anchor (the
    // centre for a centred part, an edge for one set to a side): guessed as the centre at first,
    // then worked out from how the part really grew.
    let anchor = r.left + r.width / 2;
    f.setPointerCapture(e.pointerId);
    f.classList.add('active');
    const onMove = (ev) => {
      const dx = ev.clientX - x0, dy = ev.clientY - y0;
      if (mode === 'move') part.move(s0, dx, dy);
      else {
        const reach = r.right - anchor;
        const k = reach > 30
          ? Math.max(20, r.right + dx - anchor) / reach
          : 1 + (dx + dy) / Math.max(60, r.width); // anchored at its right edge: pull outward to grow
        part.resize(s0, k);
        ctx.apply();
        const n = el.getBoundingClientRect(), f = n.width / r.width;
        if (Math.abs(f - 1) > 0.03) anchor = (n.right - f * r.right) / (1 - f);
        return;
      }
      ctx.apply();
    };
    const onUp = () => {
      f.removeEventListener('pointermove', onMove);
      f.removeEventListener('pointerup', onUp);
      f.removeEventListener('pointercancel', onUp);
      f.classList.remove('active');
      ctx.save();
      ctx.moved();
    };
    f.addEventListener('pointermove', onMove);
    f.addEventListener('pointerup', onUp);
    f.addEventListener('pointercancel', onUp);
  };
  f.addEventListener('pointerdown', (e) => { if (e.button === 0 && !e.target.closest('.le-grip')) drag(e, 'move'); });
  f.querySelector('.le-grip').addEventListener('pointerdown', (e) => { if (e.button === 0) drag(e, 'resize'); });

  // Keyboard: arrows nudge by 1% (Alt: 0.2%), Shift + arrows resize.
  f.addEventListener('keydown', (e) => {
    const dir = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (!dir) return;
    e.preventDefault();
    const el = part.el();
    if (!el) return;
    const r = el.getBoundingClientRect();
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

const overlaps = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;

function track() {
  if (!root) return;
  const rects = [];
  for (const part of PARTS) {
    const f = root.querySelector(`.le-frame[data-part="${part.id}"]`);
    const el = part.el();
    const on = part.shown() && el && el.offsetParent !== null;
    f.hidden = !on;
    if (!on) continue;
    const r = el.getBoundingClientRect();
    const pad = 8;
    const box = { left: r.left - pad, top: r.top - pad, right: r.right + pad, bottom: r.bottom + pad };
    Object.assign(f.style, { left: box.left + 'px', top: box.top + 'px', width: box.right - box.left + 'px', height: box.bottom - box.top + 'px' });
    // Where frames overlap (the big clock over the search), the smaller one sits on top so it can be grabbed.
    f.style.zIndex = String(10 + Math.max(0, 1000 - Math.round(Math.sqrt((box.right - box.left) * (box.bottom - box.top)) / 2)));
    // Name tag and corner handle stay on screen when the frame touches an edge.
    f.classList.toggle('le-tag-in', box.top < 16);
    f.classList.toggle('le-grip-in', box.right > innerWidth - 12 || box.bottom > innerHeight - 12);
    rects.push(box);
  }
  placeBar(rects);
  raf = requestAnimationFrame(track);
}

// The Done bar goes to the top or the bottom, wherever it covers no frame (top when both are free).
// While a frame is being dragged it stays put, so it doesn't jump around under the pointer.
function placeBar(rects) {
  const bar = root.querySelector('.le-bar');
  if (!bar || root.querySelector('.le-frame.active')) return;
  const h = bar.offsetHeight || 48, w = bar.offsetWidth || 420;
  const x0 = (innerWidth - w) / 2, x1 = x0 + w;
  const at = (top) => ({ left: x0, right: x1, top, bottom: top + h });
  const topBox = at(16), bottomBox = at(innerHeight - 16 - h);
  const free = (b) => !rects.some((r) => overlaps(r, b));
  const down = !free(topBox) && free(bottomBox);
  bar.classList.toggle('le-bar-bottom', down);
}

export function isEditing() { return !!root; }

export function startLayoutEdit() {
  if (root || !ctx) return;
  ctx.beforeStart?.();
  root = document.createElement('div');
  root.className = 'layout-edit';
  root.setAttribute('role', 'region');
  root.setAttribute('aria-label', 'Move and resize');
  const bar = document.createElement('div');
  bar.className = 'le-bar';
  bar.innerHTML = `<span class="le-tip">Drag to move · corner to resize · arrow keys work too</span>
    <button type="button" class="le-btn" data-k="reset">Reset</button>
    <button type="button" class="le-btn primary" data-k="done">Done</button>`;
  bar.querySelector('[data-k="done"]').addEventListener('click', stopLayoutEdit);
  bar.querySelector('[data-k="reset"]').addEventListener('click', () => { ctx.reset(); });
  root.append(...PARTS.map(frame), bar); // the bar last, so it's always on top
  document.body.append(root);
  document.body.classList.add('layout-editing');
  track();
  root.querySelector('.le-frame:not([hidden])')?.focus();
}

export function stopLayoutEdit() {
  if (!root) return;
  cancelAnimationFrame(raf);
  root.remove();
  root = null;
  document.body.classList.remove('layout-editing');
  ctx.save();
}

export function initLayoutEdit(c) {
  ctx = c;
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && root) { e.preventDefault(); stopLayoutEdit(); }
  });
}
