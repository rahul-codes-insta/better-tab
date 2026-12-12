// Optional extras, all off until turned on in Settings:
//   - Bookmarks bar: your Chrome bookmarks bar, under the top bar (optional "bookmarks" permission)
//   - Tabs panel: Saved for later, your open tabs, and recently closed tabs ("sessions" for the last)
//   - Save for later from the right-click menu (optional "contextMenus" permission; see background.js)
//   - Chrome sync: save / restore your setup through chrome.storage.sync
//
// Each optional permission is asked for only when its setting is turned on, and the setting stays
// off if it's refused.
import * as store from './store.js';
import { nextFrame } from './motion.js';

const $ = (s, el = document) => el.querySelector(s);
const hasChrome = typeof chrome !== 'undefined' && !!chrome.runtime?.id;
import { LATER_KEY } from './logic.js';
export { LATER_KEY };
const LATER_MAX = 200;

let ctx = null; // { settings(), save(), refreshSettings(), fitTopbar() }

/* ============================ permissions ============================ */

export async function hasPerms(permissions) {
  if (!hasChrome || !chrome.permissions) return false;
  try { return await chrome.permissions.contains({ permissions }); } catch { return false; }
}
/** Must run from a click (Chrome only shows the prompt during a user gesture). */
export async function askPerms(permissions) {
  if (!hasChrome || !chrome.permissions) return false;
  try { return await chrome.permissions.request({ permissions }); } catch { return false; }
}
/**
 * A settings toggle that needs a permission: turning it on asks for it, and the toggle goes back
 * off if it's refused. Turning it off keeps the permission (turning it on again won't re-ask).
 */
export function permToggle(key, permissions, label, hint, after = () => {}) {
  return {
    type: 'toggle', label, hint,
    get: () => !!ctx?.settings()[key],
    set: (v) => {
      const st = ctx.settings();
      if (!v) { st[key] = false; ctx.save(); after(false); return; }
      st[key] = true; // show it on at once; undone below if the browser says no
      askPerms(permissions).then((ok) => {
        if (!ok) st[key] = false;
        ctx.save(); ctx.refreshSettings(); after(!!ok);
      });
    },
  };
}

/* ============================ shared bits ============================ */

const favicon = (url) => (hasChrome
  ? chrome.runtime.getURL(`/_favicon/?pageUrl=${encodeURIComponent(url)}&size=32`)
  : `https://www.google.com/s2/favicons?domain=${encodeURIComponent(hostOf(url))}&sz=32`);
const hostOf = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };
const isWeb = (u) => /^https?:\/\//i.test(u || '');

function openUrl(url, newTab) {
  if (newTab) window.open(url, '_blank', 'noopener');
  else location.assign(url);
}

const ICONS = {
  folder: '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round" d="M3.5 7.5a2 2 0 0 1 2-2h4l2 2h7a2 2 0 0 1 2 2v7.5a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z"/></svg>',
  close: '<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" d="M7 7l10 10M17 7L7 17"/></svg>',
  save: '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round" d="M7 4.5h10a1 1 0 0 1 1 1V20l-6-4-6 4V5.5a1 1 0 0 1 1-1z"/></svg>',
  restore: '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" d="M4 12a8 8 0 1 0 2.5-5.8M4 4v4.5h4.5"/></svg>',
};

/* ============================ bookmarks bar ============================ */

const bmBar = document.createElement('nav');
bmBar.className = 'bm-bar';
bmBar.id = 'bmBar';
bmBar.setAttribute('aria-label', 'Bookmarks');
bmBar.hidden = true;
const bmPop = document.createElement('div');
bmPop.className = 'bm-pop';
bmPop.hidden = true;
bmPop.setAttribute('role', 'menu');
let bmListening = false;
let bmOpenFolder = null;

function bmLink(node, cls = 'bm-item') {
  const a = document.createElement('a');
  a.className = cls;
  a.href = node.url;
  a.title = `${node.title || hostOf(node.url)}\n${node.url}`;
  const img = document.createElement('img');
  img.alt = '';
  img.width = 16; img.height = 16;
  img.src = favicon(node.url);
  const span = document.createElement('span');
  span.textContent = node.title || hostOf(node.url);
  a.append(img, span);
  a.addEventListener('click', (e) => {
    if (e.ctrlKey || e.metaKey || e.shiftKey || e.button !== 0) return; // let the browser handle it
    e.preventDefault();
    openUrl(node.url, !!ctx.settings().appsNewTab);
  });
  return a;
}

function closeBmPop() {
  bmPop.hidden = true;
  if (bmOpenFolder) bmOpenFolder.setAttribute('aria-expanded', 'false');
  bmOpenFolder = null;
}

function openBmPop(btn, folder) {
  if (bmOpenFolder === btn) { closeBmPop(); return; }
  closeBmPop();
  bmPop.replaceChildren();
  let n = 0;
  const walk = (nodes, depth) => {
    for (const c of nodes || []) {
      if (n >= 300) return;
      if (c.url) {
        if (!isWeb(c.url)) continue;
        const a = bmLink(c, 'bm-pop-item');
        a.setAttribute('role', 'menuitem');
        a.style.paddingLeft = `${12 + depth * 16}px`;
        bmPop.append(a); n++;
      } else if (c.children) {
        const h = document.createElement('div');
        h.className = 'bm-pop-head';
        h.style.paddingLeft = `${12 + depth * 16}px`;
        h.textContent = c.title || 'Folder';
        bmPop.append(h);
        walk(c.children, depth + 1);
      }
    }
  };
  walk(folder.children, 0);
  if (!n) {
    const e = document.createElement('div');
    e.className = 'bm-pop-empty';
    e.textContent = 'Nothing here';
    bmPop.append(e);
  }
  const r = btn.getBoundingClientRect();
  bmPop.hidden = false;
  const w = bmPop.offsetWidth;
  bmPop.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.left)) + 'px';
  bmPop.style.top = r.bottom + 6 + 'px';
  btn.setAttribute('aria-expanded', 'true');
  bmOpenFolder = btn;
}

export async function renderBookmarks() {
  const on = !!ctx?.settings().bookmarksBar && hasChrome && !!chrome.bookmarks;
  if (document.body.classList.contains('has-bm-bar') !== on) {
    document.body.classList.toggle('has-bm-bar', on);
    requestAnimationFrame(() => ctx?.relayout?.()); // once the top bar has moved
  }
  if (!on) { bmBar.hidden = true; closeBmPop(); return; }
  if (!bmListening) {
    bmListening = true;
    const again = debounce(renderBookmarks, 200);
    for (const ev of ['onCreated', 'onRemoved', 'onChanged', 'onMoved', 'onChildrenReordered']) chrome.bookmarks[ev]?.addListener(again);
  }
  let bar;
  try {
    const [root] = await chrome.bookmarks.getTree();
    bar = root.children?.[0]; // the bookmarks bar comes first in every Chromium browser
  } catch { bar = null; }
  closeBmPop();
  bmBar.replaceChildren();
  bmItems = [];
  for (const node of bar?.children || []) {
    if (node.url) {
      if (isWeb(node.url)) { const a = bmLink(node); bmItems.push([a, node]); bmBar.append(a); }
    } else {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'bm-item bm-folder';
      b.setAttribute('aria-haspopup', 'menu');
      b.setAttribute('aria-expanded', 'false');
      b.innerHTML = ICONS.folder;
      const span = document.createElement('span');
      span.textContent = node.title || 'Folder';
      b.append(span);
      b.addEventListener('click', (e) => { e.stopPropagation(); openBmPop(b, node); });
      bmItems.push([b, node]);
      bmBar.append(b);
    }
  }
  bmBar.append(bmMore);
  if (!bmBar.children.length) {
    const e = document.createElement('span');
    e.className = 'bm-empty';
    e.textContent = 'Your bookmarks bar is empty';
    bmBar.append(e);
  }
  bmBar.hidden = false;
  fitBookmarks();
}

// Bookmarks that don't fit go into a » menu at the end, like Chrome's own bar.
let bmItems = [];
const bmMore = document.createElement('button');
bmMore.type = 'button';
bmMore.className = 'bm-item bm-more';
bmMore.title = 'More bookmarks';
bmMore.setAttribute('aria-label', 'More bookmarks');
bmMore.setAttribute('aria-haspopup', 'menu');
bmMore.setAttribute('aria-expanded', 'false');
bmMore.innerHTML = '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" d="M6 7l5 5-5 5M13 7l5 5-5 5"/></svg>';
bmMore.addEventListener('click', (e) => {
  e.stopPropagation();
  openBmPop(bmMore, { children: bmItems.filter(([el]) => el.hidden).map(([, node]) => node) });
});
function fitBookmarks() {
  if (bmBar.hidden || !bmItems.length) { bmMore.hidden = true; return; }
  for (const [el] of bmItems) el.hidden = false;
  bmMore.hidden = true;
  if (bmBar.scrollWidth <= bmBar.clientWidth) return;
  bmMore.hidden = false;
  for (let i = bmItems.length - 1; i >= 0 && bmBar.scrollWidth > bmBar.clientWidth; i--) bmItems[i][0].hidden = true;
}

/* ============================ Saved for later ============================ */

export async function laterList() {
  const got = await store.get(LATER_KEY);
  return Array.isArray(got[LATER_KEY]) ? got[LATER_KEY] : [];
}
export async function saveForLater(url, title) {
  if (!isWeb(url)) return false;
  const list = (await laterList()).filter((x) => x.url !== url);
  list.unshift({ url, title: String(title || '').slice(0, 300), at: Date.now() });
  await store.set({ [LATER_KEY]: list.slice(0, LATER_MAX) });
  return true;
}
async function removeLater(url) {
  await store.set({ [LATER_KEY]: (await laterList()).filter((x) => x.url !== url) });
}
/* ============================ tabs panel ============================ */

const panel = document.createElement('div');
panel.className = 'tabs-panel';
panel.id = 'tabsPanel';
panel.hidden = true;
panel.setAttribute('role', 'dialog');
panel.setAttribute('aria-label', 'Tabs and saved pages');
const tpSearch = document.createElement('input');
tpSearch.type = 'search';
tpSearch.className = 'tp-search';
tpSearch.placeholder = 'Filter tabs and saved pages';
tpSearch.setAttribute('aria-label', 'Filter tabs and saved pages');
const tpBody = document.createElement('div');
panel.append(tpSearch, tpBody);
tpSearch.addEventListener('input', () => filterPanel());
tpSearch.addEventListener('keydown', (e) => {
  if (e.key !== 'Enter') return;
  tpBody.querySelector('.tp-row:not([hidden]) .tp-main')?.click(); // Enter opens the first match
});
function filterPanel() {
  const q = tpSearch.value.trim().toLowerCase();
  for (const li of tpBody.querySelectorAll('.tp-row')) li.hidden = !!q && !li.dataset.find.includes(q);
  for (const sec of tpBody.querySelectorAll('.tp-sec')) {
    const rows = sec.querySelectorAll('.tp-row');
    sec.hidden = !!q && rows.length > 0 && [...rows].every((r) => r.hidden);
    if (q && !rows.length) sec.hidden = true;
  }
}

function row({ url, title, sub, onOpen, actions = [] }) {
  const li = document.createElement('li');
  li.className = 'tp-row';
  li.dataset.find = `${title || ''} ${url || ''} ${sub || ''}`.toLowerCase();
  const main = document.createElement('a');
  main.className = 'tp-main';
  main.href = url || '#';
  const img = document.createElement('img');
  img.alt = ''; img.width = 16; img.height = 16;
  img.src = url ? favicon(url) : '';
  const text = document.createElement('span');
  text.className = 'tp-text';
  const t = document.createElement('span');
  t.className = 'tp-title';
  t.textContent = title || hostOf(url) || 'Untitled';
  const s = document.createElement('span');
  s.className = 'tp-sub';
  s.textContent = sub || hostOf(url);
  text.append(t, s);
  main.append(img, text);
  main.addEventListener('click', (e) => {
    if (e.ctrlKey || e.metaKey || e.shiftKey || e.button !== 0) return;
    e.preventDefault();
    onOpen();
  });
  li.append(main);
  for (const a of actions) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'tp-act';
    b.title = a.label;
    b.setAttribute('aria-label', `${a.label}: ${t.textContent}`);
    b.innerHTML = a.icon;
    b.addEventListener('click', async (e) => { e.stopPropagation(); await a.run(); renderPanel(); });
    li.append(b);
  }
  return li;
}

function section(title, rows, empty, action = null) {
  const sec = document.createElement('section');
  sec.className = 'tp-sec';
  const head = document.createElement('div');
  head.className = 'tp-head';
  const h = document.createElement('h3');
  h.textContent = title;
  head.append(h);
  if (action) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'tp-head-btn';
    b.textContent = action.label;
    b.addEventListener('click', async () => { b.disabled = true; await action.run(); renderPanel(); });
    head.append(b);
  }
  sec.append(head);
  if (rows.length) {
    const ul = document.createElement('ul');
    ul.append(...rows);
    sec.append(ul);
  } else if (empty) {
    const p = typeof empty === 'string' ? Object.assign(document.createElement('p'), { textContent: empty }) : empty;
    p.classList.add('tp-empty');
    sec.append(p);
  }
  return sec;
}

const ago = (t) => {
  const m = Math.round((Date.now() - t) / 60000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  return `${Math.round(h / 24)} d ago`;
};

async function renderPanel() {
  if (panel.hidden) return;
  const newTab = !!ctx.settings().appsNewTab;
  const parts = [];

  const later = await laterList();
  parts.push(section('Saved for later', later.map((x) => row({
    url: x.url, title: x.title, sub: `${hostOf(x.url)} · ${ago(x.at)}`,
    onOpen: () => openUrl(x.url, newTab),
    actions: [{ label: 'Remove', icon: ICONS.close, run: () => removeLater(x.url) }],
  })), 'Nothing saved yet. Use the bookmark button on an open tab below, or right-click a page (turn that on in Settings → Extras).'));

  if (hasChrome && chrome.tabs) {
    let tabs = [];
    try {
      const me = await chrome.tabs.getCurrent();
      tabs = (await chrome.tabs.query({})).filter((t) => t.id !== me?.id && isWeb(t.url));
    } catch { /* not available */ }
    parts.push(section(`Open tabs${tabs.length ? ` · ${tabs.length}` : ''}`, tabs.slice(0, 60).map((t) => row({
      url: t.url, title: t.title,
      onOpen: () => { chrome.tabs.update(t.id, { active: true }); chrome.windows?.update(t.windowId, { focused: true }); },
      actions: [
        { label: 'Save for later', icon: ICONS.save, run: () => saveForLater(t.url, t.title) },
        { label: 'Close tab', icon: ICONS.close, run: () => chrome.tabs.remove(t.id).catch(() => {}) },
      ],
    })), 'No other tabs open', tabs.length > 1 ? {
      label: 'Save all',
      run: async () => { for (const t of [...tabs].reverse()) await saveForLater(t.url, t.title); },
    } : null));

    if (chrome.sessions) {
      let closed = [];
      try { closed = await chrome.sessions.getRecentlyClosed({ maxResults: 10 }); } catch { /* none */ }
      const rows = [];
      for (const s of closed) {
        if (s.tab && isWeb(s.tab.url)) {
          rows.push(row({ url: s.tab.url, title: s.tab.title, sub: `${hostOf(s.tab.url)} · ${ago(s.lastModified * 1000)}`, onOpen: () => chrome.sessions.restore(s.tab.sessionId) }));
        } else if (s.window) {
          const first = s.window.tabs?.find((t) => isWeb(t.url));
          if (first) rows.push(row({ url: first.url, title: `Window · ${s.window.tabs.length} tabs`, sub: ago(s.lastModified * 1000), onOpen: () => chrome.sessions.restore(s.window.sessionId) }));
        }
      }
      parts.push(section('Recently closed', rows, 'Nothing closed recently'));
    } else {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'tp-allow';
      b.textContent = 'Show recently closed tabs';
      b.addEventListener('click', async () => { if (await askPerms(['sessions'])) renderPanel(); });
      const p = document.createElement('p');
      p.append('Needs permission to read recently closed tabs. ', b);
      parts.push(section('Recently closed', [], p));
    }
  }
  tpBody.replaceChildren(...parts);
  filterPanel();
}

function placePanel() {
  const btn = $('#tabsBtn');
  if (!btn || panel.hidden) return;
  const r = btn.getBoundingClientRect();
  panel.style.top = r.bottom + 10 + 'px';
  panel.style.right = Math.max(12, innerWidth - r.right) + 'px';
}
export function setPanel(open) {
  const btn = $('#tabsBtn');
  panel.hidden = !open;
  btn?.setAttribute('aria-expanded', String(open));
  if (open) { placePanel(); renderPanel(); tpSearch.value = ''; requestAnimationFrame(() => tpSearch.focus()); }
}

export function applyTabsButton() {
  const btn = $('#tabsBtn');
  if (!btn) return;
  btn.hidden = !ctx.settings().tabsPanel;
  if (btn.hidden) setPanel(false);
}

/* ============================ Chrome sync ============================ */

// chrome.storage.sync holds about 100 KB, at most 8 KB per item, so the setup is split into pieces.
const SYNC_PIECE = 7000;
export async function syncPush(data) {
  if (!hasChrome || !chrome.storage?.sync) throw new Error('Chrome sync isn’t available here');
  const json = JSON.stringify(data);
  const pieces = [];
  for (let i = 0; i < json.length; i += SYNC_PIECE) pieces.push(json.slice(i, i + SYNC_PIECE));
  if (json.length > 90000) throw new Error(`Your setup is too big for Chrome sync (${Math.round(json.length / 1024)} KB of about 90 KB).`);
  const old = await chrome.storage.sync.get(null);
  const stale = Object.keys(old).filter((k) => /^bt:\d+$/.test(k) && Number(k.slice(3)) >= pieces.length);
  const obj = { 'bt:n': pieces.length, 'bt:at': Date.now() };
  pieces.forEach((p, i) => { obj['bt:' + i] = p; });
  await chrome.storage.sync.set(obj);
  if (stale.length) await chrome.storage.sync.remove(stale);
}
export async function syncPull() {
  if (!hasChrome || !chrome.storage?.sync) throw new Error('Chrome sync isn’t available here');
  const all = await chrome.storage.sync.get(null);
  const n = Number(all['bt:n']);
  if (!n) return null;
  let json = '';
  for (let i = 0; i < n; i++) {
    if (typeof all['bt:' + i] !== 'string') throw new Error('The copy in Chrome sync is incomplete. Try again in a minute.');
    json += all['bt:' + i];
  }
  return { data: JSON.parse(json), at: Number(all['bt:at']) || 0 };
}
export async function syncInfo() {
  try { const a = await chrome.storage.sync.get('bt:at'); return Number(a['bt:at']) || 0; } catch { return 0; }
}

/* ============================ setup ============================ */

function debounce(fn, ms) {
  let t = 0;
  return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); };
}

export function initExtras(c) {
  ctx = c;
  document.body.append(bmBar, bmPop, panel);
  const btn = $('#tabsBtn');
  btn?.addEventListener('click', (e) => { e.stopPropagation(); setPanel(panel.hidden); });
  document.addEventListener('pointerdown', (e) => {
    if (!bmPop.hidden && !bmPop.contains(e.target) && !bmOpenFolder?.contains(e.target)) closeBmPop();
    if (!panel.hidden && !panel.contains(e.target) && !btn?.contains(e.target)) setPanel(false);
  });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (!bmPop.hidden) { const b = bmOpenFolder; closeBmPop(); b?.focus(); }
    if (!panel.hidden) { setPanel(false); btn?.focus(); }
  });
  addEventListener('resize', nextFrame(() => { closeBmPop(); fitBookmarks(); placePanel(); }));
  // Saved for later changes made from the right-click menu or another tab show up here too.
  store.onChange((changes) => { if (changes[LATER_KEY]) renderPanel(); });
  if (hasChrome && chrome.tabs) {
    const again = debounce(renderPanel, 250);
    chrome.tabs.onRemoved?.addListener(again);
    chrome.tabs.onUpdated?.addListener((id, info) => { if (info.title || info.url) again(); });
  }
  applyExtras();
}

export function applyExtras() {
  if (!ctx) return;
  renderBookmarks();
  applyTabsButton();
}
