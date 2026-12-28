// The Tabs & saved panel, from its top-right button: pages saved for later, open tabs, and recently
// closed tabs. Reading closed tabs needs the optional "sessions" permission, asked for from the panel.
import * as store from './store.js';
import { note } from './quiet-errors.js';
import { LATER_KEY, laterList, saveForLater, removeLater, isWeb } from './later.js';

/** What the panel is called, everywhere it's named. */
export const TABS_NAME = 'Tabs & saved';

const ext = typeof chrome !== 'undefined' && chrome.runtime?.id ? chrome : null;
const MAX_TABS = 100; // rows drawn; the filter only looks through these

const ICONS = {
  close: '<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" d="M7 7l10 10M17 7L7 17"/></svg>',
  save: '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round" d="M7 4.5h10a1 1 0 0 1 1 1V20l-6-4-6 4V5.5a1 1 0 0 1 1-1z"/></svg>',
};

const el = (tag, props = {}, ...kids) => {
  const n = Object.assign(document.createElement(tag), props);
  n.append(...kids);
  return n;
};
const hostOf = (url) => { try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return ''; } };
const favicon = (url) => (ext ? ext.runtime.getURL(`/_favicon/?pageUrl=${encodeURIComponent(url)}&size=32`) : 'assets/favicon.png');
const ago = (t) => {
  const m = Math.round((Date.now() - t) / 60000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  return h < 24 ? `${h} h ago` : `${Math.round(h / 24)} d ago`;
};

const btn = document.getElementById('tabsBtn');
const filter = el('input', { type: 'search', className: 'tp-search', placeholder: 'Filter tabs and saved pages' });
filter.setAttribute('aria-label', filter.placeholder);
const body = el('div');
const panel = el('div', { className: 'tabs-panel', id: 'tabsPanel', hidden: true }, filter, body);
panel.setAttribute('role', 'dialog');
panel.setAttribute('aria-label', TABS_NAME);
btn.title = TABS_NAME;
btn.setAttribute('aria-label', TABS_NAME);
document.querySelector('.topbar').append(panel);

let opensNewTab = () => false;

/** Run a change, then redraw. The row that was clicked may be gone, so focus goes back to the filter. */
async function act(run) {
  try { await run(); } catch (e) { note('tabs panel', e); }
  await render();
  if (!panel.hidden && !panel.contains(document.activeElement)) filter.focus();
}

function row({ url, title, sub, open, actions = [] }) {
  const name = title || hostOf(url) || 'Untitled';
  const main = el('a', { className: 'tp-main', href: url, title: `${name}\n${url}` },
    el('img', { alt: '', src: favicon(url) }),
    el('span', { className: 'tp-text' },
      el('span', { className: 'tp-title', textContent: name }),
      el('span', { className: 'tp-sub', textContent: sub || hostOf(url) })));
  main.addEventListener('click', (e) => {
    if (e.ctrlKey || e.metaKey || e.shiftKey) return; // the browser opens it in a new tab or window
    e.preventDefault();
    open();
  });
  const li = el('li', { className: 'tp-row' }, main);
  li.dataset.find = `${name} ${url}`.toLowerCase();
  for (const a of actions) {
    const b = el('button', { type: 'button', className: 'tp-act', title: a.label, innerHTML: a.icon });
    b.setAttribute('aria-label', `${a.label}: ${name}`);
    b.addEventListener('click', () => act(a.run));
    li.append(b);
  }
  return li;
}

function section(title, rows, empty, action) {
  const head = el('div', { className: 'tp-head' }, el('h3', { textContent: title }));
  if (action) {
    const b = el('button', { type: 'button', className: 'tp-btn', textContent: action.label });
    b.addEventListener('click', () => act(action.run));
    head.append(b);
  }
  return el('section', { className: 'tp-sec' }, head,
    rows.length ? el('ul', {}, ...rows) : el('p', { className: 'tp-empty', textContent: empty }));
}

async function savedSection() {
  const go = (url) => { if (opensNewTab()) window.open(url, '_blank', 'noopener'); else location.assign(url); };
  return section('Saved for later', (await laterList()).map((x) => row({
    url: x.url, title: x.title, sub: `${hostOf(x.url)} · ${ago(x.at)}`, open: () => go(x.url),
    actions: [{ label: 'Remove', icon: ICONS.close, run: () => removeLater(x.url) }],
  })), 'Nothing saved yet. Right-click a page or a link and choose “Save for later”, or use the bookmark icon on an open tab.');
}

async function openSection() {
  const me = await ext.tabs.getCurrent();
  const tabs = (await ext.tabs.query({})).filter((t) => t.id !== me?.id && isWeb(t.url));
  return section(`Open tabs${tabs.length ? ` · ${tabs.length}` : ''}`, tabs.slice(0, MAX_TABS).map((t) => row({
    url: t.url, title: t.title,
    open: () => {
      setPanel(false);
      ext.tabs.update(t.id, { active: true }).then(() => ext.windows.update(t.windowId, { focused: true })).catch((e) => note('tab is gone', e));
    },
    actions: [
      { label: 'Save for later', icon: ICONS.save, run: () => saveForLater([t]) },
      { label: 'Close tab', icon: ICONS.close, run: () => ext.tabs.remove(t.id) },
    ],
  })), 'No other tabs open', tabs.length > 1 && { label: 'Save all', run: () => saveForLater(tabs) });
}

async function closedSection() {
  if (!ext.sessions) {
    return section('Recently closed', [], 'Chrome asks for permission before BetterTab can list these.',
      { label: 'Show', run: () => ext.permissions.request({ permissions: ['sessions'] }) });
  }
  const rows = [];
  for (const { tab, window: win, lastModified } of await ext.sessions.getRecentlyClosed({ maxResults: 10 })) {
    const page = tab || win?.tabs?.find((t) => isWeb(t.url));
    if (!page || !isWeb(page.url)) continue;
    const when = ago(lastModified * 1000);
    rows.push(row({
      url: page.url,
      title: tab ? tab.title : `Window with ${win.tabs.length} ${win.tabs.length === 1 ? 'tab' : 'tabs'}`,
      sub: tab ? `${hostOf(tab.url)} · ${when}` : when,
      open: () => { setPanel(false); ext.sessions.restore((tab || win).sessionId).catch((e) => note('could not reopen', e)); },
    }));
  }
  return section('Recently closed', rows, 'Nothing closed recently');
}

function applyFilter() {
  const q = filter.value.trim().toLowerCase();
  for (const li of body.querySelectorAll('.tp-row')) li.hidden = !li.dataset.find.includes(q);
  for (const s of body.querySelectorAll('.tp-sec')) s.hidden = !!q && !s.querySelector('.tp-row:not([hidden])');
}

let turn = 0;
async function render() {
  if (panel.hidden) return;
  const mine = ++turn;
  const make = ext?.tabs ? [savedSection, openSection, closedSection] : [savedSection];
  // One part failing must not empty the others.
  const parts = await Promise.all(make.map((f) => f().catch((e) => { note('tabs panel', e); return ''; })));
  if (mine !== turn) return; // a newer draw is on its way
  const top = panel.scrollTop;
  body.replaceChildren(...parts);
  applyFilter();
  panel.scrollTop = top;
}

export function setPanel(open) {
  if (open === !panel.hidden) return;
  panel.hidden = !open;
  btn.setAttribute('aria-expanded', String(open));
  btn.setAttribute('aria-pressed', String(open));
  if (!open) return;
  filter.value = '';
  body.replaceChildren();
  render();
  filter.focus();
}

export function initTabsPanel({ newTab }) {
  opensNewTab = newTab;
  btn.addEventListener('click', () => setPanel(panel.hidden));
  filter.addEventListener('input', applyFilter);
  filter.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && filter.value.trim()) body.querySelector('.tp-row:not([hidden]) .tp-main')?.click();
  });
  document.addEventListener('pointerdown', (e) => {
    if (!panel.contains(e.target) && !btn.contains(e.target)) setPanel(false);
  }, true);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !panel.hidden) { setPanel(false); btn.focus(); }
  });
  // Saves from the right-click menu, and tabs opening or closing, show up while the panel is open.
  let timer = 0;
  const soon = () => { if (panel.hidden) return; clearTimeout(timer); timer = setTimeout(render, 200); };
  store.onChange((c) => { if (c[LATER_KEY]) soon(); });
  ext?.tabs?.onRemoved.addListener(soon);
  ext?.tabs?.onUpdated.addListener((id, info) => { if (info.title || info.url) soon(); });
}
