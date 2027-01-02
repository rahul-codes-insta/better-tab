// Google apps launcher: the menu from Chrome's normal new tab page, behind a white Google G.
import * as store from './store.js';
import { note } from './quiet-errors.js';
import { loadGoogleAccounts } from './google-accounts.js';

// [name, link, icon], in the order of the Google apps menu. The first nine are the favourites.
const FAVOURITES = [
  ['Account', 'https://myaccount.google.com/', null],
  ['Drive', 'https://drive.google.com/', 'https://www.gstatic.com/images/branding/productlogos/drive_2026/v1/web-96dp/logo_drive_2026_color_2x_web_96dp.png'],
  ['Gmail', 'https://mail.google.com/', 'https://www.gstatic.com/images/branding/productlogos/gmail_2026/v1/web-96dp/logo_gmail_2026_color_2x_web_96dp.png'],
  ['YouTube', 'https://www.youtube.com/', 'https://www.gstatic.com/images/branding/product/2x/youtube_48dp.png'],
  ['Gemini', 'https://gemini.google.com/', 'https://www.gstatic.com/images/branding/productlogos/gemini_2026/v1/web-96dp/logo_gemini_2026_color_2x_web_96dp.png'],
  ['Maps', 'https://maps.google.com/', 'https://www.gstatic.com/images/branding/productlogos/maps_2025/v1/web-96dp/logo_maps_2025_color_2x_web_96dp.png'],
  ['Search', 'https://www.google.com/', 'https://www.gstatic.com/images/branding/product/2x/googleg_48dp.png'],
  ['Calendar', 'https://calendar.google.com/', 'https://www.gstatic.com/images/branding/productlogos/calendar_2026/v1/web-96dp/logo_calendar_2026_color_2x_web_96dp.png'],
  ['News', 'https://news.google.com/', 'https://www.gstatic.com/images/branding/product/2x/news_48dp.png'],
];
const MORE = [
  ['Photos', 'https://photos.google.com/', 'https://www.gstatic.com/images/branding/productlogos/photos_2025/v1/web-96dp/logo_photos_2025_color_2x_web_96dp.png'],
  ['Meet', 'https://meet.google.com/', 'https://www.gstatic.com/images/branding/productlogos/meet_2026/v1/web-96dp/logo_meet_2026_color_2x_web_96dp.png'],
  ['Translate', 'https://translate.google.com/', 'https://www.gstatic.com/images/branding/productlogos/translate_2026/v1/web-96dp/logo_translate_2026_color_2x_web_96dp.png'],
  ['Vids', 'https://docs.google.com/videos/', 'https://www.gstatic.com/images/branding/productlogos/vids_2026/v1/web-96dp/logo_vids_2026_color_2x_web_96dp.png'],
  ['Sheets', 'https://docs.google.com/spreadsheets/', 'https://www.gstatic.com/images/branding/productlogos/sheets_2026/v1/web-96dp/logo_sheets_2026_color_2x_web_96dp.png'],
  ['Docs', 'https://docs.google.com/document/', 'https://www.gstatic.com/images/branding/productlogos/docs_2026/v1/web-96dp/logo_docs_2026_color_2x_web_96dp.png'],
  ['Slides', 'https://docs.google.com/presentation/', 'https://www.gstatic.com/images/branding/productlogos/slides_2026/v1/web-96dp/logo_slides_2026_color_2x_web_96dp.png'],
  ['Google One', 'https://one.google.com/', 'https://www.google.com/s2/favicons?sz=128&domain_url=https://one.google.com/'],
  ['Shopping', 'https://shopping.google.com/', 'https://www.gstatic.com/images/branding/product/2x/shopping_48dp.png'],
  ['Store', 'https://store.google.com/', 'https://www.google.com/s2/favicons?sz=128&domain_url=https://store.google.com/'],
  ['Play', 'https://play.google.com/', 'https://www.gstatic.com/images/branding/product/2x/play_prism_48dp.png'],
  ['Finance', 'https://www.google.com/finance/', 'https://www.gstatic.com/images/branding/product/2x/finance_48dp.png'],
  ['Keep', 'https://keep.google.com/', 'https://www.gstatic.com/images/branding/productlogos/keep_2026/v1/web-96dp/logo_keep_2026_color_2x_web_96dp.png'],
  ['My Ad Center', 'https://myadcenter.google.com/', 'https://www.gstatic.com/images/branding/product/2x/my_ad_center_48dp.png'],
  ['Classroom', 'https://classroom.google.com/', 'https://www.gstatic.com/classroom/logo_square_48.svg'],
  ['Chat', 'https://chat.google.com/', 'https://www.gstatic.com/images/branding/productlogos/chat_2026/v1/web-96dp/logo_chat_2026_color_2x_web_96dp.png'],
  ['Earth', 'https://earth.google.com/web/', 'https://www.gstatic.com/images/branding/product/2x/earth_48dp.png'],
  ['Saved', 'https://www.google.com/interests/saved', 'https://www.google.com/s2/favicons?sz=128&domain_url=https://www.google.com/interests/saved'],
  ['Arts and Culture', 'https://artsandculture.google.com/', 'https://www.google.com/s2/favicons?sz=128&domain_url=https://artsandculture.google.com/'],
  ['Google Ads', 'https://ads.google.com/', 'https://www.gstatic.com/images/branding/product/2x/ads_48dp.png'],
  ['Merchant Center', 'https://merchants.google.com/', 'https://www.gstatic.com/images/branding/product/2x/merchant_center_48dp.png'],
  ['Contacts', 'https://contacts.google.com/', 'https://www.gstatic.com/images/branding/productlogos/contacts_2026/v1/web-96dp/logo_contacts_2026_color_2x_web_96dp.png'],
  ['Travel', 'https://www.google.com/travel/', 'https://www.gstatic.com/images/branding/product/2x/travel_48dp.png'],
  ['Forms', 'https://docs.google.com/forms/', 'https://www.gstatic.com/images/branding/productlogos/forms_2026/v1/web-96dp/logo_forms_2026_color_2x_web_96dp.png'],
  ['Books', 'https://books.google.com/', 'https://www.gstatic.com/images/branding/product/2x/play_books_48dp.png'],
  ['Chrome Web Store', 'https://chromewebstore.google.com/', 'https://www.gstatic.com/images/branding/product/2x/chrome_store_48dp.png'],
  ['Password Manager', 'https://passwords.google.com/', 'https://www.gstatic.com/images/branding/product/2x/password_manager_48dp.png'],
  ['Google Analytics', 'https://analytics.google.com/', 'https://www.gstatic.com/images/branding/product/2x/analytics_48dp.png'],
  ['Blogger', 'https://www.blogger.com/', 'https://www.gstatic.com/images/branding/product/2x/blogger_48dp.png'],
  ['YouTube Music', 'https://music.youtube.com/', 'https://www.gstatic.com/images/branding/product/2x/youtube_music_48dp.png'],
  ['Wallet', 'https://wallet.google.com/', 'https://www.gstatic.com/images/branding/product/2x/wallet_48dp.png'],
  ['Notebook', 'https://notebooklm.google.com/', 'https://www.gstatic.com/images/branding/product/2x/notebooklm_48dp.png'],
  ['Tasks', 'https://tasks.google.com/', 'https://www.gstatic.com/images/branding/productlogos/tasks_2026/v1/web-96dp/logo_tasks_2026_color_2x_web_96dp.png'],
  ['Flow', 'https://labs.google/fx/tools/flow', 'https://www.google.com/s2/favicons?sz=128&domain_url=https://labs.google/fx/tools/flow'],
  ['Stitch', 'https://stitch.withgoogle.com/', 'https://www.google.com/s2/favicons?sz=128&domain_url=https://stitch.withgoogle.com/'],
];

const el = (tag, props = {}) => Object.assign(document.createElement(tag), props);

// Favourites can be edited like Chrome's menu: pencil, then click or drag. Saved with the rest of
// BetterTab's data, so backups and Reset everything include them.
const ALL = [...FAVOURITES, ...MORE];
const KEY = 'gapps:favs';

async function loadFavs() {
  const saved = (await store.get(KEY))[KEY];
  if (Array.isArray(saved)) return [...new Set(saved)].map((n) => ALL.find((a) => a[0] === n)).filter(Boolean);
  return FAVOURITES.slice();
}

let favs = FAVOURITES.slice();
let editing = false;
let dragged = null;
let restoring = false; // render() is moving focus between its rebuilt tiles
let initial = 'G';

function move(app, toFav, before) {
  if (app === before) return;
  const to = favs.indexOf(before);
  favs = favs.filter((a) => a !== app);
  if (toFav) favs.splice(to < 0 ? favs.length : to, 0, app);
  store.set({ [KEY]: favs.map((a) => a[0]) }).catch((e) => note('favourites not saved', e));
  render();
}

function tile(app, isFav) {
  const [name, href, src] = app;
  const a = el('a', { className: 'gapp', href, draggable: editing });
  a.dataset.name = name;
  const pic = src ? el('img', { src, alt: '', draggable: false }) : el('span', { className: 'gapp-me', textContent: initial });
  a.append(pic, el('span', { textContent: name }));
  if (editing) {
    a.prepend(el('b', { className: 'gapp-badge', textContent: isFav ? '-' : '+' }));
    a.title = (isFav ? 'Remove from favourites: ' : 'Add to favourites: ') + name;
    a.addEventListener('click', (e) => { e.preventDefault(); move(app, !isFav); });
    a.addEventListener('dragstart', () => { dragged = app; });
    a.addEventListener('dragend', () => { dragged = null; });
  }
  return a;
}

function group(title, apps, isFav) {
  const box = el('div', { className: 'gapps-group' });
  if (title) {
    const head = el('div', { className: 'gapps-head' });
    const edit = el('button', { className: 'gapps-edit', type: 'button', title: editing ? 'Done' : 'Edit favourites' });
    edit.setAttribute('aria-label', edit.title);
    if (editing) edit.textContent = 'Done';
    else edit.innerHTML = `<svg viewBox='0 0 24 24' width='16' height='16' fill='currentColor' aria-hidden='true'><path d='M3 17.2V21h3.8L17.8 9.9 14.1 6.1zM20.7 7a1 1 0 0 0 0-1.4l-2.3-2.3a1 1 0 0 0-1.4 0l-1.8 1.8 3.7 3.7z'/></svg>`;
    edit.addEventListener('click', () => { editing = !editing; render(); });
    head.append(el('h2', { textContent: title }), edit);
    box.append(head);
  }
  const grid = el('div', { className: 'gapps-grid' });
  grid.append(...apps.map((app) => tile(app, isFav)));
  box.append(grid);
  box.addEventListener('dragover', (e) => { if (dragged) e.preventDefault(); });
  box.addEventListener('drop', (e) => {
    if (!dragged) return;
    e.preventDefault();
    const over = e.target.closest('.gapp');
    move(dragged, isFav, over && ALL.find((a) => a[0] === over.dataset.name));
    dragged = null;
  });
  return box;
}

function render() {
  const top = panel.scrollTop;
  // rebuilding drops keyboard focus, so note which control had it
  const active = panel.contains(document.activeElement) ? document.activeElement : null;
  const name = active?.dataset.name;
  const byKeyboard = active?.matches(':focus-visible');
  restoring = true;
  try {
    panel.replaceChildren(group('Your favourites', favs, true), group('', ALL.filter((a) => !favs.includes(a)), false));
    panel.scrollTop = top;
    if (active) {
      const same = [...panel.querySelectorAll('.gapp')].find((a) => a.dataset.name === name);
      (same || panel.querySelector('.gapps-edit'))?.focus({ preventScroll: !byKeyboard });
    }
  } finally { restoring = false; }
}

document.head.append(el('link', { rel: 'stylesheet', href: 'google-apps.css' }));

const btn = el('button', { id: 'gappsBtn', className: 'round-btn', type: 'button', title: 'Google apps' });
btn.setAttribute('aria-label', 'Google apps');
btn.setAttribute('aria-expanded', 'false');
btn.innerHTML = `<svg viewBox='0 0 24 24' width='18' height='18' aria-hidden='true'><path fill='currentColor' d='M12.48 10.92v3.28h7.84c-.24 1.84-.853 3.187-1.787 4.133-1.147 1.147-2.933 2.4-6.053 2.4-4.827 0-8.6-3.893-8.6-8.72s3.773-8.72 8.6-8.72c2.6 0 4.507 1.027 5.907 2.347l2.307-2.307C18.747 1.44 16.133 0 12.48 0 5.867 0 .307 5.387.307 12s5.56 12 12.173 12c3.573 0 6.267-1.173 8.373-3.36 2.16-2.16 2.84-5.213 2.84-7.667 0-.76-.053-1.467-.173-2.053H12.48z'/></svg>`;

const panel = el('nav', { id: 'gappsPanel', hidden: true });
panel.setAttribute('aria-label', 'Google apps');

document.querySelector('#widgetsBtn').before(btn);
document.querySelector('.topbar').append(panel);

let asked = false;
function setOpen(open) {
  // build the tiles on first open, so no icons are fetched until the menu is used
  if (open && !panel.hasChildNodes()) render();
  panel.hidden = !open;
  if (open) panel.scrollTop = 0;
  else if (editing) { editing = false; render(); }
  btn.setAttribute('aria-expanded', String(open));
  btn.setAttribute('aria-pressed', String(open));
  if (open && !asked) {
    asked = true;
    loadGoogleAccounts().then((list) => {
      const me = panel.querySelector('.gapp-me');
      if (list.length) { initial = list[0].email[0].toUpperCase(); if (me) me.textContent = initial; }
    }).catch(() => { asked = false; });
  }
}

btn.addEventListener('click', () => setOpen(panel.hidden));
document.addEventListener('pointerdown', (e) => {
  if (!panel.hidden && !panel.contains(e.target) && !btn.contains(e.target)) setOpen(false);
}, true);
// Focus leaving the menu for the page (Tab past the last tile, typing in the search box) closes it,
// except while render() is moving focus between its own rebuilt tiles.
document.addEventListener('focusin', (e) => {
  if (!panel.hidden && !restoring && !panel.contains(e.target) && e.target !== btn) setOpen(false);
});

// Capture phase, so the page's dock arrows and start-typing search don't take over while the menu has focus.
const GRID_KEYS = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'];
document.addEventListener('keydown', (e) => {
  if (panel.hidden) return;
  if (e.key === 'Escape') {
    e.preventDefault(); e.stopPropagation();
    setOpen(false); btn.focus();
    return;
  }
  if (!panel.contains(e.target)) return;
  if (GRID_KEYS.includes(e.key)) {
    e.preventDefault(); e.stopPropagation();
    const tiles = [...panel.querySelectorAll('.gapp')];
    const i = tiles.indexOf(document.activeElement);
    if (i < 0) { if (e.key === 'ArrowDown' || e.key === 'End') tiles[e.key === 'End' ? tiles.length - 1 : 0]?.focus(); return; }
    const steps = { ArrowLeft: i - 1, ArrowRight: i + 1, ArrowUp: i - 3, ArrowDown: i + 3, Home: 0, End: tiles.length - 1 };
    tiles[Math.max(0, Math.min(tiles.length - 1, steps[e.key]))]?.focus();
  } else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
    e.stopPropagation(); // keep letters from jumping to the page search while the menu is being used
  }
}, true);
// like Chrome's menu, close when the window or tab loses focus
window.addEventListener('blur', () => { if (!panel.hidden) setOpen(false); });

// Saved favourites, now and whenever another tab changes them.
const syncFavs = () => loadFavs().then((saved) => {
  if (editing || saved.join() === favs.join()) return; // while editing, this tab has the newest list
  favs = saved;
  if (panel.hasChildNodes()) render();
}).catch((e) => note('favourites not readable', e));
syncFavs();
store.onChange((c) => { if (c[KEY]) syncFavs(); });
