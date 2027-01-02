// Bookmarks bar: your Chrome bookmarks bar, along the top of the page. Off until it's turned on in
// Settings → Top bar, which asks for the optional "bookmarks" permission. It stays off if that's refused.

const hasChrome = typeof chrome !== 'undefined' && !!chrome.runtime?.id;
let ctx = null; // { settings(), save(), refreshSettings(), relayout() }
const debounce = (fn, ms) => { let t = 0; return () => { clearTimeout(t); t = setTimeout(fn, ms); }; };

/* ---------- permissions ---------- */

/** Must run from a click (Chrome only shows the prompt during a user gesture). */
async function askPerms(permissions) {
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

/* ---------- shared bits ---------- */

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
};

/* ---------- bookmarks bar ---------- */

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

/* ---------- setup ---------- */

export function initBookmarksBar(c) {
  ctx = c;
  document.body.append(bmBar, bmPop);
  document.addEventListener('pointerdown', (e) => {
    if (!bmPop.hidden && !bmPop.contains(e.target) && !bmOpenFolder?.contains(e.target)) closeBmPop();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !bmPop.hidden) { const b = bmOpenFolder; closeBmPop(); b?.focus(); }
  });
  addEventListener('resize', () => { closeBmPop(); fitBookmarks(); });
  renderBookmarks();
}
