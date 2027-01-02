import { note } from './quiet-errors.js'; // first: keeps handled failures off chrome://extensions
import * as store from './store.js';
import {
  isSafeUrl, normalizeUrl, prettyName, scanPage, resolveIcon, resolveLocalIcon,
  iconFromImageUrl, iconFromFile, letterTile, SOURCE_LABEL, ICON_PIPELINE,
} from './icons.js';
import { fetchCurrent, searchCities, currentPosition, iconSvg, describe } from './weather.js';
import { buildSettings } from './settings-ui.js';
import { uiConfirm, uiAlert } from './ui-dialog.js';
import { createWidgetLayer, isKnownWidget, WIDGET_TYPES } from './widgets.js';
import { widgetGallery, downloadGallery } from './widget-previews.js';
import { loadWidgets, getWidget, deleteWidget, onPress, isHere, filesForUpdate } from './widget-store.js';
import { createSearch, ENGINES } from './search.js';
import { flip, exit, measure, play, reducedMotion } from './motion.js';
import { openNotes, NOTES_ICON } from './notes.js';
import { openTodo, TODO_ICON } from './todo.js';
import { openScripts, SCRIPTS_ICON } from './scripts.js';
import { cleanScripts } from './scripts-core.js';
import { adoptTodoWidgets } from './todo-store.js';
import { TODO_KEY, cleanTodos } from './todo-core.js';
import { setClock24 } from './timefmt.js';
import { loadGoogleAccounts } from './google-accounts.js';
import { checkForUpdate, dismissUpdate, currentVersion, REPO } from './updates.js';
import { canUpdateInPlace, installUpdate, forgetFolder, folderName, JUST_UPDATED } from './updater.js';
import { TABS_NAME, initTabsPanel, setPanel } from './tabs-panel.js';
import { createTopbarEditor } from './topbar-edit.js';
import { initPageMenu, createMenu } from './page-menu.js';
import { startLink, onLink, hasLink, openCalendar } from './calendar-link.js';
import { LATER_KEY, cleanLater } from './later.js';
import { cleanPlanner, cleanPlan, cleanJournal, SHARED } from './planner-core.js';
import { PLAN_KEY, JOURNAL_KEY, BOARDS_KEY, CONTENT_KEY, MONEY_KEY, SCRIPTS_KEY } from './plan-store.js';
import { cleanMoney } from './money-core.js';
import { cleanContent } from './content-core.js';
import { cleanBoards, PIC_KEY } from './board-core.js';
import { wallFacts, keptColors } from './wall-facts.js';
import { frostOf, freeze, thaw } from './still-glass.js';
import { holdClock, changeClock } from './clock-glide.js';
import { isFinished, shouldLook, nextOnPrime, nextOnNetflix, nextOnHotstar } from './watch-next.js';
import { inOrder, reorderSome } from './logic.js';
import { initLayoutEdit, startLayoutEdit, stopLayoutEdit, isEditing, isDragging, setUndo } from './layout-edit.js';
import { pictureColors, clockFillFor, swatchBg, BASE_SWATCHES } from './palette.js';

// Built-in apps: tiles like any other, opening an overlay on this page (newtab.html#notes, #todo, #scripts).
const BUILTIN_APPS = {
  notes: { name: 'Notes', icon: NOTES_ICON, open: () => openNotes(), url: new URL('newtab.html#notes', location.href).href },
  todo: { name: 'To-do', icon: TODO_ICON, open: () => openTodo(), url: new URL('newtab.html#todo', location.href).href },
  scripts: { name: 'Scripts', icon: SCRIPTS_ICON, open: () => openScripts(), url: new URL('newtab.html#scripts', location.href).href },
};
const isBuiltin = (a) => typeof a.builtin === 'string' && Object.hasOwn(BUILTIN_APPS, a.builtin);
const builtinApp = (id) => ({ id: `${id}_${Math.random().toString(36).slice(2, 8)}`, name: BUILTIN_APPS[id].name, url: BUILTIN_APPS[id].url, builtin: id, icon: { kind: 'builtin', source: 'custom' } });
import {
  listWallpapers, getWallpaper, putWallpaper, deleteWallpaper, clearWallpapers, engineInstalled, downloadEngine, removeEngine, MODEL_SIZE_MB,
} from './wallstore.js';

const $ = (s, el = document) => el.querySelector(s);
const uid = () => Math.random().toString(36).slice(2, 10);
const ICON_TTL = 1000 * 60 * 60 * 24 * 30; // re-check cached icons monthly

const DEFAULT_SETTINGS = {
  brandfetchId: '',
  clock24: false,
  clockMini: false,    // small clock in the top bar instead of the big one
  night: false,
  barStyle: 'bar',     // 'bar' | 'drawer'
  barCount: 8,         // icons visible in the app bar
  barScale: 100,       // % size of the app bar and its icons
  showAdvanced: false,     // Settings opens on Advanced (every setting) instead of Simple
  widgetsShown: true,      // top-right button shows / hides widgets
  tabsButton: true,        // top bar: show the Tabs & saved button
  googleApps: true,        // top bar: show the Google apps button
  widgetsButton: true,     // top bar: show the show / hide widgets button
  nightButton: true,       // top bar: show the night mode button
  topAdd: false,           // the Add button sits at the top right instead of in the app bar
  topSettings: false,      // the Settings button, likewise
  editButton: true,        // the Edit button in the bottom-right corner
  topOrder: [],            // the top-right buttons' order, by id; empty: as in TOP_BUTTONS, then TOP_CONTROLS
  minimalUI: false,        // hide the top bar until the mouse is over it
  laterMenu: true,         // "Save for later" in the right-click menu on websites (background.js)
  searchOn: true,          // search bar above the bar / Keep watching
  searchEngine: 'google',  // last service used in the search bar
  typeFirst: false,        // a new tab starts in the search bar, not Chrome's address bar (js/type-first.js)
  watchOn: true,           // Keep watching row; off gives widgets more room
  watchInWork: false,      // Keep watching also in Work mode
  continueWatching: true, // Keep watching: Prime Video
  watchNetflix: true,      // Keep watching: Netflix
  watchHotstar: true,      // Keep watching: JioHotstar
  modesOn: true,           // false = one mode: no Chill/Work switcher
  plannerOn: true,         // Planner, after the other modes
  splitModes: false,       // "Separate setups": Chill and Work keep their own settings
  updateCheck: true,       // once a day, ask GitHub whether a newer BetterTab is out
  weatherOn: false,        // off until you turn it on (it needs a location)
  weatherUnit: 'celsius',  // 'celsius' | 'fahrenheit'
  weatherLoc: null,        // null = not set yet, { auto: true } = my location, else a city { name, lat, lon }
  clockScale: 100,     // % of the default clock size
  clockWeight: 400,    // 200–700 (variable font)
  clockColor: 'default', // 'default' (white, or dark on a light wallpaper) | 'white' | 'dark' | 'w0'–'w4' | 'custom'
  clockCustom: '#ffb36b',  // the colour picker's choice
  wallBlur: 0,             // 0–20: how much the wallpaper is blurred
  clockFade: 0,            // 0–100: how much the clock fades out toward its bottom
  dockPos: 4,              // app bar + search: height above the bottom edge, % of the window
  dockAlign: 'center',     // 'left' | 'center' | 'right'
  searchPlace: 'above',    // search 'above' or 'below' the app bar, or 'own': its own place
  searchPos: 40,           // with its own place: height above the bottom edge, % of the window
  searchAlign: 'center',   // with its own place: 'left' | 'center' | 'right' | 'free' (moved on screen: searchX)
  searchX: 50,             // 'free': the search's centre, % across the window
  searchScale: 100,        // % size of the search (edit mode)
  dockX: 50,               // dockAlign 'free': the app bar's centre, % across the window
  clockDX: 0,              // the clock moved sideways (edit mode), % of the window width
};

// Services that can show a "Keep watching" card. To add one: a content-script
// adapter (js/watch-<id>.js) plus an entry here. `next` finds the episode after a finished one.
const WATCH_SERVICES = [
  { id: 'prime', name: 'Prime Video', setting: 'continueWatching', color: '#1399ff', match: /primevideo\.com|amazon\.[a-z.]+\/(gp\/video|prime)/i, next: nextOnPrime },
  { id: 'netflix', name: 'Netflix', setting: 'watchNetflix', color: '#e50914', match: /netflix\.com/i, next: nextOnNetflix },
  { id: 'hotstar', name: 'JioHotstar', setting: 'watchHotstar', color: '#1f6fe5', match: /hotstar\.com/i, next: (rec) => nextOnHotstar(rec, async () => (await store.get('watch:hotstar-cards'))['watch:hotstar-cards']) },
];
const watchKey = (id) => 'watch:' + id;

// The buttons at the top right, shown or hidden on the page itself (Settings → Top bar → Edit,
// js/topbar-edit.js). To add one: the button
// in newtab.html (.top-actions), an entry here, its `top-<id>` / `tb-no-<id>` rules in styles.css,
// and its place in fitTopbar's list of what goes first in narrow windows.
const TOP_BUTTONS = [
  { id: 'tabs', button: '#tabsBtn', setting: 'tabsButton', name: TABS_NAME, hint: 'Pages saved for later, open tabs and recently closed tabs' },
  { id: 'gapps', button: '#gappsBtn', setting: 'googleApps', name: 'Google apps', hint: 'Opens Drive, Gmail and more' },
  { id: 'widgets', button: '#widgetsBtn', setting: 'widgetsButton', name: 'Widgets', hint: 'Shows or hides all your widgets' },
  { id: 'night', button: '#nightBtn', setting: 'nightButton', name: 'Night mode', hint: 'Dims the wallpaper' },
];


// Must-haves, so they can't be removed: each sits at the top right or in the app bar (Settings → Top bar).
const TOP_CONTROLS = [
  { id: 'add', button: '#addBtn', setting: 'topAdd', name: 'Add' },
  { id: 'settings', button: '#settingsBtn', setting: 'topSettings', name: 'Settings' },
];

// The clock belongs to the wallpaper on each mode. profile.wallClocks[wallpaperId] keeps
// position (`top`), the CLOCK_KEYS, and whether the date shows. Switching pictures
// restores that picture's clock instead of carrying the last one over.
const CLOCK_KEYS = ['clock24', 'clockMini', 'clockScale', 'clockWeight', 'clockColor', 'clockCustom', 'clockFade', 'clockDX'];
const activeOf = (st) => st.profiles.find((p) => p.id === st.activeProfile);
const wallKey = (p) => p?.wallpaper || 'builtin';
function clockDefaults(id) {
  const b = BUILTINS[id];
  const d = {};
  for (const k of CLOCK_KEYS) d[k] = DEFAULT_SETTINGS[k];
  if (b?.clockFade != null) d.clockFade = b.clockFade;
  return d;
}
function stashClock(st = state) {
  const p = st?.profiles && activeOf(st);
  if (!p) return;
  const id = wallKey(p);
  const prev = p.wallClocks?.[id] || {};
  const next = { ...prev };
  for (const k of CLOCK_KEYS) next[k] = st.settings[k];
  if ('showDate' in st.settings) next.showDate = st.settings.showDate;
  else delete next.showDate;
  p.wallClocks = { ...p.wallClocks, [id]: next };
}
function loadClock(st = state) {
  const p = activeOf(st);
  if (!p) return;
  const id = wallKey(p);
  const saved = p.wallClocks?.[id];
  const d = clockDefaults(id);
  for (const k of CLOCK_KEYS) st.settings[k] = saved && k in saved ? saved[k] : d[k];
  if (saved && 'showDate' in saved) st.settings.showDate = saved.showDate;
  else delete st.settings.showDate;
}

// Settings that always stay the same in both modes, even with separate setups.
const SHARED_KEYS = ['searchEngine', 'searchApps', 'searchNewTab', 'searchRemember', 'searchAnywhere', 'typeFirst', 'modesOn', 'plannerOn', 'splitModes', 'showAdvanced', 'brandfetchId', 'weatherLoc', 'builtinClockTop', 'updateCheck', 'minimalUI', 'laterMenu'];

/**
 * Bring stored state up to date and line it up with the active mode:
 *  - wallpapers live on each mode (profile.wallpaper)
 *  - with separate setups, state.settings is the active mode's settings and
 *    the other mode's are kept in state.modeSettings.
 */
function normalize(st) {
  st = migrate(st);
  // One switch used to move Add and Settings together.
  for (const s of [st.settings, ...Object.values(st.modeSettings || {})]) {
    if (!s || !('topControls' in s)) continue;
    s.topAdd = s.topSettings = !!s.topControls;
    delete s.topControls;
  }
  st.settings = { ...DEFAULT_SETTINGS, ...st.settings };
  st.planner = cleanPlanner(st.planner);
  // "No location" used to mean "my location": keep that for anyone who already had weather on.
  if (!st.wxLocSet) {
    if (st.settings.weatherOn && !st.settings.weatherLoc) st.settings.weatherLoc = { auto: true };
    st.wxLocSet = true;
  }
  // Notes, To-do and Scripts sit in every mode once by default; after that, removing them is respected.
  for (const p of st.profiles) {
    p.apps = p.apps || [];
    // A widget type this build doesn't know (a newer backup, or a hand-edited one) is ignored.
    // Known widgets stay, and boot does not throw.
    if (Array.isArray(p.widgets)) p.widgets = p.widgets.filter((w) => w && isKnownWidget(w.type));
    if (!st.notesAdded && !p.apps.some((a) => a.builtin === 'notes')) p.apps.push(builtinApp('notes'));
    if (!st.todoAdded && !p.apps.some((a) => a.builtin === 'todo')) {
      const notes = p.apps.findIndex((a) => a.builtin === 'notes');
      p.apps.splice(notes < 0 ? p.apps.length : notes + 1, 0, builtinApp('todo')); // beside Notes
    }
    if (!st.scriptsAdded && !p.apps.some((a) => a.builtin === 'scripts')) {
      const todo = p.apps.findIndex((a) => a.builtin === 'todo');
      p.apps.splice(todo < 0 ? p.apps.length : todo + 1, 0, builtinApp('scripts')); // beside To-do
    }
    for (const a of p.apps) if (isBuiltin(a)) a.url = BUILTIN_APPS[a.builtin].url; // the extension's address can change
  }
  st.notesAdded = st.todoAdded = st.scriptsAdded = true;
  // The search bar and Keep watching show or hide per mode (from the old shared switches).
  for (const p of st.profiles) {
    if (p.showSearch === undefined) p.showSearch = st.settings.searchOn !== false;
    if (p.showWatch === undefined) p.showWatch = st.settings.watchOn !== false && (p.id !== 'work' || !!st.settings.watchInWork);
  }
  // Older versions had one wallpaper for everything.
  const legacyWall = st.settings.wallpaper;
  for (const p of st.profiles) if (!p.wallpaper) p.wallpaper = legacyWall || 'builtin';
  delete st.settings.wallpaper;
  // Prairie became Chill's wallpaper: switch Chill over once if it still had the old default.
  if (!st.prairieDefault) {
    const chill = st.profiles.find((p) => p.id === 'chill');
    if (chill?.wallpaper === 'builtin') { chill.wallpaper = 'dusk'; if (chill.clock) delete chill.clock.top; }
    st.prairieDefault = true;
  }
  // Dusk replaced Prairie as Chill's built-in wallpaper.
  for (const p of st.profiles) if (p.wallpaper === 'prairie') p.wallpaper = 'dusk';
  if (!st.duskDefault) {
    const chill = st.profiles.find((p) => p.id === 'chill');
    if (chill?.wallpaper === 'dusk' && chill.clock?.clockFade == null) chill.clock = { ...chill.clock, clockFade: 30 };
    st.duskDefault = true;
  }
  // Which settings sections are open stays in this tab. A new tab starts with them closed.
  delete st.settings.openSections;
  st.modeSettings = st.modeSettings || {};
  for (const ms of Object.values(st.modeSettings)) delete ms.openSections;
  // Older saves kept one clock per mode. That clock stays with the wallpaper it was set on.
  for (const p of st.profiles) {
    if (p.wallClocks) continue;
    const snap = { ...(p.clock || {}) };
    // Without separate setups the shared settings are the active mode's clock, so the other mode keeps its own.
    const src = st.settings.splitModes
      ? (p.id === st.activeProfile ? st.settings : st.modeSettings[p.id])
      : (p.id === st.activeProfile ? st.settings : null);
    if (src) for (const k of CLOCK_KEYS) if (k in src) snap[k] = src[k];
    if (src && 'showDate' in src) snap.showDate = src.showDate;
    else if (!st.settings.splitModes && 'showDate' in st.settings) snap.showDate = st.settings.showDate;
    p.wallClocks = Object.keys(snap).length ? { [p.wallpaper || 'builtin']: snap } : {};
  }
  if (st.settings.splitModes && st.settingsMode && st.settingsMode !== st.activeProfile) {
    swapSettings(st, st.settingsMode, st.activeProfile);
  }
  if (st.settings.splitModes) st.settingsMode = st.activeProfile;
  loadClock(st);
  return st;
}

/** Park the current mode's settings and load the next mode's (keeping shared ones). */
function swapSettings(st, from, to) {
  st.modeSettings[from] = { ...st.settings };
  const next = st.modeSettings[to] ? { ...DEFAULT_SETTINGS, ...st.modeSettings[to] } : { ...st.settings };
  for (const k of SHARED_KEYS) next[k] = st.settings[k];
  st.settings = next;
  st.settingsMode = to;
}

/** Turning "Separate setups" on gives both modes a copy of the current settings. */
function setSplitModes(on) {
  state.settings.splitModes = on;
  if (on) {
    for (const p of state.profiles) state.modeSettings[p.id] = { ...state.settings };
    state.settingsMode = state.activeProfile;
  }
  save();
}

/** Re-apply everything that depends on settings (after a mode swap or sync). */
function applyAllSettings() {
  lastMinute = '';
  applyWidgetsShown();
  applyTypeStyle();
  applyNight();
  refreshWeather();
  syncAdvanced();
}

// The search box lives in the bar's column, or in its own row (#searchWrap) when it has its own place.
// Looks its elements up itself: applyTypeStyle can run before the rest of this file has.
function placeSearch(free) {
  const search = document.getElementById('search'), stack = document.getElementById('dockStack');
  let wrap = document.getElementById('searchWrap');
  if (!wrap && free) {
    wrap = document.createElement('div');
    wrap.id = 'searchWrap';
    wrap.className = 'search-wrap';
    document.body.append(wrap);
  }
  const home = free ? wrap : stack;
  if (!search || !home || search.parentElement === home) return;
  if (free) wrap.append(search); else stack.prepend(search);
}
/** Every top-right button, in the order chosen with Settings → Top bar → Edit. */
function topInOrder() {
  const all = [...TOP_BUTTONS, ...TOP_CONTROLS];
  return inOrder(all.map((b) => b.id), state.settings.topOrder).map((id) => all.find((b) => b.id === id));
}
/** Add and Settings each sit in the app bar, or at the top right among the other buttons. */
function placeControls() {
  const bar = $('.dock-fixed'), top = $('.top-actions');
  const up = TOP_CONTROLS.filter((c) => state.settings[c.setting]);
  document.body.classList.toggle('top-controls', up.length === TOP_CONTROLS.length); // none left in the app bar
  document.body.classList.toggle('top-control', up.length === 1);
  for (const [home, list] of [[top, topInOrder().filter((b) => !TOP_CONTROLS.includes(b) || up.includes(b))], [bar, TOP_CONTROLS.filter((c) => !up.includes(c)).reverse()]]) {
    const btns = list.map((c) => $(c.button)).filter(Boolean);
    const there = [...home.children].filter((el) => [...TOP_BUTTONS, ...TOP_CONTROLS].some((c) => el.matches(c.button)));
    if (btns.length === there.length && btns.every((b, i) => b === there[i])) continue;
    for (const c of TOP_CONTROLS) if (list.includes(c)) $(c.button).className = home === top ? 'round-btn' : 'tile util';
    home.append(...btns);
  }
}
document.addEventListener('topbar-button', () => { if (state) placeControls(); });

function applyTypeStyle() {
  const st = state.settings, root = document.documentElement.style;
  document.body.classList.toggle('no-date', st.showDate === false);
  root.setProperty('--clock-scale', st.clockScale / 100);
  root.setProperty('--clock-weight', st.clockWeight);
  root.setProperty('--wall-blur', st.wallBlur || 0);
  setClock24(st.clock24); // widgets, weather and Notes follow the clock's 12/24-hour choice
  root.setProperty('--bar-scale', st.barScale / 100);
  if (!switching && document.body.classList.contains('clock-mini') !== !!st.clockMini) $('.time').style.animation = ''; // comes in anew (off after a mode switch)
  document.body.classList.toggle('clock-mini', !!st.clockMini);
  for (const b of TOP_BUTTONS) document.body.classList.toggle(`top-${b.id}`, st[b.setting] !== false);
  document.body.classList.toggle('minimal', !!st.minimalUI);
  document.body.classList.toggle('edit-btn', st.editButton !== false);
  placeControls();
  // Where the app bar and search sit (Settings → App bar). High up, menus open downward instead.
  const pos = Math.min(80, Math.max(2, Number(st.dockPos ?? 4)));
  root.setProperty('--dock-bottom', pos === DEFAULT_SETTINGS.dockPos ? '4.2vh' : pos + 'vh'); // the default: where it always was
  document.body.classList.toggle('dock-high', pos > 45);
  const side = (v) => (['left', 'right', 'free'].includes(v) ? v : 'center');
  root.setProperty('--dock-x', Math.min(97, Math.max(3, Number(st.dockX ?? 50))));
  root.setProperty('--search-x', Math.min(97, Math.max(3, Number(st.searchX ?? 50))));
  root.setProperty('--search-scale', Math.min(160, Math.max(70, Number(st.searchScale ?? 100))) / 100);
  root.setProperty('--clock-dx', Math.min(45, Math.max(-45, Number(st.clockDX ?? 0))));
  document.body.dataset.dockAlign = side(st.dockAlign);
  document.body.classList.toggle('search-below', st.searchPlace === 'below');
  // Search in its own place: moved out of the bar's column into its own fixed row.
  const free = st.searchPlace === 'own';
  const spos = Math.min(85, Math.max(2, Number(st.searchPos ?? 40)));
  root.setProperty('--search-bottom', spos + 'vh');
  document.body.dataset.searchAlign = side(st.searchAlign);
  document.body.classList.toggle('search-free', free);
  document.body.classList.toggle('search-high', free ? spos > 45 : pos > 45); // its results open downward
  placeSearch(free);
  applyClockColor();
  if (typeof updateArrows === 'function') requestAnimationFrame(updateArrows);
  if (typeof fitTopbar === 'function') requestAnimationFrame(fitTopbar);
}
/** The Edit button keeps to the corner, or sits just above the app bar or search when they reach into it. */
function placeEditBtn() {
  const b = $('#editBtn'), gap = 12;
  b.style.bottom = '';
  let r = b.getBoundingClientRect();
  if (!r.width) return;
  const parts = ['#dock', '#search', '#continue'].map((s) => $(s)?.getBoundingClientRect()).filter((x) => x?.width);
  for (let i = 0; i < parts.length; i++) { // above one, it may meet the next
    const hit = parts.find((x) => x.left < r.right + gap && x.right > r.left - gap && x.top < r.bottom && x.bottom > r.top);
    if (!hit) break;
    b.style.bottom = `${Math.min(innerHeight - r.height - 90, innerHeight - hit.top + gap)}px`;
    r = b.getBoundingClientRect();
  }
}

/* ============================ state ============================ */

// Two fixed modes. Each keeps its own list of apps.
const MODES = [
  {
    id: 'chill', name: 'Chill',
    icon: '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" d="M4 9h12v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5zM16 10h1.5a2.5 2.5 0 0 1 0 5H16M8 3.5c-.6.8-.6 1.7 0 2.5M12 3.5c-.6.8-.6 1.7 0 2.5"/></svg>',
    defaults: [
      ['YouTube', 'https://www.youtube.com/'],
      ['Netflix', 'https://www.netflix.com/'],
      ['Prime Video', 'https://www.primevideo.com/'],
      ['Spotify', 'https://open.spotify.com/'],
    ],
  },
  {
    id: 'work', name: 'Work',
    icon: '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"><rect x="3" y="7" width="18" height="13" rx="2.5"/><path d="M9 7V5.5A1.5 1.5 0 0 1 10.5 4h3A1.5 1.5 0 0 1 15 5.5V7M3 12.5h18"/></g></svg>',
    defaults: [
      ['Gmail', 'https://mail.google.com/'],
      ['Calendar', 'https://calendar.google.com/'],
      ['GitHub', 'https://github.com/'],
      ['Notion', 'https://www.notion.so/'],
    ],
  },
];
const modeMeta = (id) => MODES.find((m) => m.id === id);
const MAX_MODES = 5;
const EXTRA_MODE_ICON = '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round" d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8L3.5 9.7l5.9-.9z"/></svg>';

function freshState() {
  return {
    v: 2,
    settings: { ...DEFAULT_SETTINGS },
    activeProfile: 'chill',
    profiles: MODES.map((m) => ({
      id: m.id, name: m.name,
      apps: m.defaults.map(([name, url]) => ({ id: uid(), name, url, icon: null })),
      wallpaper: m.id === 'chill' ? 'dusk' : 'builtin',
      ...(m.id === 'chill' ? { clock: { clockFade: 30 } } : {}), // Dusk looks best with the clock fading into the hills
    })),
    prairieDefault: true, duskDefault: true, wxLocSet: true,
  };
}

// Older versions had "Person 1 / Person 2" profiles: turn them into Chill / Work,
// keeping every app (anything from extra profiles goes into Work).
function migrate(st) {
  if (st.v >= 2 && st.profiles?.length) return st;
  const old = st.profiles || [];
  const chillApps = old[0]?.apps || [];
  const workApps = old.slice(1).flatMap((p) => p.apps || []);
  const activeIdx = Math.max(0, old.findIndex((p) => p.id === st.activeProfile));
  return {
    ...st,
    v: 2,
    activeProfile: activeIdx === 0 ? 'chill' : 'work',
    profiles: [
      { id: 'chill', name: 'Chill', apps: chillApps },
      { id: 'work', name: 'Work', apps: workApps },
    ],
  };
}

let state;
const iconCache = new Map(); // appId -> data URL
const inflight = new Set();

const profile = () => state.profiles.find((p) => p.id === state.activeProfile) || state.profiles[0];
const findApp = (id) => profile().apps.find((a) => a.id === id);

let saveTimer = null;
let selfWrite = false;
function save() {
  stashClock();
  if (isEditing()) noteEdit();
  clearTimeout(saveTimer);
  saveTimer = setTimeout(async () => {
    selfWrite = true;
    await store.set({ state });
    setTimeout(() => (selfWrite = false), 50);
    keepLook();
  }, 60);
}

async function loadIcons(apps) {
  const keys = apps.filter((a) => a.icon?.kind === 'data' && !iconCache.has(a.id)).map((a) => 'icon:' + a.id);
  if (!keys.length) return;
  const got = await store.get(keys);
  for (const [k, v] of Object.entries(got)) {
    iconCache.set(k.slice(5), v);
    showIcon(k.slice(5), v);
  }
}
// Icons drawn before their image loaded (e.g. in an app folder) catch up here.
function showIcon(id, src) {
  document.querySelectorAll(`img[data-app-icon="${CSS.escape(id)}"]`).forEach((img) => { img.src = src; });
}

/* ============================ clock ============================ */

const dateEl = $('#dateText');
const clockEl = $('#clock');
let lastMinute = '';
function drawTime() {
  const now = new Date();
  setClock24(state.settings.clock24); // every time on the page follows the clock's 12/24-hour choice
  let h = now.getHours();
  const m = String(now.getMinutes()).padStart(2, '0');
  if (!state.settings.clock24) h = h % 12 || 12;
  const hh = state.settings.clock24 ? String(h).padStart(2, '0') : String(h);
  const key = hh + ':' + m;
  if (key !== lastMinute) {
    lastMinute = key;
    clockEl.textContent = `${hh}:${m}`;
    dateEl.textContent = now.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });
    document.title = 'New Tab';
    if (typeof fitTopbar === 'function') requestAnimationFrame(fitTopbar);
  }
}
function tick() {
  drawTime();
  setTimeout(tick, 1000 - new Date().getMilliseconds() + 5);
}

/* ============================ top bar ============================ */

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const dockStack = $('#dockStack');

/** The white pill glides to the mode you're in. It's a plain transition, so a click halfway turns it around from where it is. */
function moveThumb(animate = true) {
  const nav = $('#profiles'), thumb = nav.querySelector('.pill-thumb'), active = nav.querySelector('button[aria-pressed="true"]');
  if (!thumb || !active) return;
  const w = `${active.offsetWidth}px`, x = `translateX(${active.offsetLeft}px)`;
  if (thumb.style.width === w && thumb.style.transform === x) return; // there already, or on its way
  nav.classList.toggle('no-anim', !animate);
  thumb.style.width = w;
  thumb.style.transform = x;
  if (!animate) { thumb.getBoundingClientRect(); nav.classList.remove('no-anim'); }
}

const modesOn = () => state.settings.modesOn !== false;
/** Planner is a page over the last mode, not a mode with its own apps and widgets. */
const plannerIsOn = () => !!state?.planner.on && plannerShown();
const plannerShown = () => modesOn() && state.settings.plannerOn !== false;
const PLANNER_ICON = '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" d="M6.5 5h11A2.5 2.5 0 0 1 20 7.5v10a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 17.5v-10A2.5 2.5 0 0 1 6.5 5zM8.5 3v3.5M15.5 3v3.5M8.3 13.3l2.4 2.4 5-5"/></svg>';
// Per-mode switches: the search bar and Keep watching can be hidden in one mode and shown in another.
const searchShown = () => profile().showSearch !== false;
const watchShown = () => profile().showWatch !== false;

function renderProfiles() {
  const nav = $('#profiles');
  nav.hidden = !modesOn();
  nav.innerHTML = '<span class="pill-thumb" aria-hidden="true"></span>';
  nav.classList.remove('open');
  for (const p of state.profiles) {
    const b = document.createElement('button');
    b.innerHTML = (p.icon || modeMeta(p.id)?.icon || EXTRA_MODE_ICON) + '<span></span>';
    b.querySelector('span').textContent = p.name;
    b.title = `${p.name} mode`;
    b.dataset.mode = p.id;
    b.addEventListener('pointerenter', () => { if (p.id !== state.activeProfile) warmWallpaper(p.id); }, { once: true });
    b.addEventListener('click', () => pickPart(() => goMode(p.id)));
    nav.append(b);
  }
  nav.append(plannerBtn);
  nav.classList.toggle('many', state.profiles.length > 2);
  plannerBtn.hidden = !plannerShown();
  markMode();
  moveThumb(false);
  document.fonts?.ready.then(() => { moveThumb(false); fitTopbar(); }); // widths settle once Inter loads
  fitTopbar();
}

/** A part of the switch was clicked. */
function pickPart(go) {
  const nav = $('#profiles');
  // Small window: the switch is one round button; tapping it opens the full switch first.
  if (document.body.classList.contains('tb-compact') && !nav.classList.contains('open')) {
    nav.classList.add('open');
    moveThumb(false);
    return;
  }
  const folds = nav.classList.contains('open'); // back to one round button: the pill is just there
  nav.classList.remove('open');
  go();
  if (folds) moveThumb(false);
}
/** The switch changes shape between the page and the planner: its parts glide to their new places. */
function morphSwitch(change) {
  const nav = $('#profiles'), parts = [...nav.children], was = parts.map((el) => el.getBoundingClientRect()), from = nav.getBoundingClientRect();
  change();
  if (reducedMotion() || nav.hidden) return;
  const to = nav.getBoundingClientRect(), opts = { duration: 380, easing: GLIDE };
  if (from.width !== to.width) nav.animate([{ width: `${from.width}px` }, { width: `${to.width}px` }], opts);
  parts.forEach((el, i) => {
    const now = el.getBoundingClientRect();
    if (!now.width || !was[i].width) return;
    const dx = (was[i].left - from.left) - (now.left - to.left);
    if (el.matches('.pill-thumb')) el.animate([{ width: `${was[i].width}px`, transform: `translateX(${was[i].left - from.left - nav.clientLeft}px)` }, {}], opts);
    else if (Math.abs(dx) > 0.5) el.animate([{ translate: `${dx}px 0` }, {}], opts);
  });
}
const plannerBtn = $('#plannerBtn');
plannerBtn.innerHTML = PLANNER_ICON + '<span>Planner</span>';
plannerBtn.title = 'Planner';
plannerBtn.dataset.mode = 'planner';
plannerBtn.addEventListener('click', () => pickPart(goPlanner));
let picked = 0, leaving = null; // the last click on the switch; the mode the planner is being left for
async function goMode(id) {
  const turn = ++picked;
  plannerNext = false;
  if (turning) {
    leaving = id;
    markMode();
    await turned;
    if (turn !== picked) return;
  }
  if (!plannerIsOn()) { leaving = null; switchMode(id); return; }
  leaving = id;
  markMode();
  if (switching || id !== state.activeProfile) { // the other mode is laid out under the planner, which then leaves
    await switchMode(id);
    while (switching) await wait(20);
  }
  if (turn !== picked) return;
  await setPlanner(false);
  if (turn === picked) { leaving = null; markMode(); }
}
function goPlanner() {
  picked++;
  leaving = null;
  if (switching && !plannerIsOn()) plannerNext = true; else if (!plannerIsOn()) setPlanner(true);
  markMode();
}
const plannerMenu = createMenu('plannerMenu', 'Planner', [
  { label: 'Hide planner', icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 4l16 16M10 6.3A9.6 9.6 0 0 1 12 6c5.5 0 8.5 6 8.5 6a14 14 0 0 1-2.6 3.3M6.3 7.8A13.6 13.6 0 0 0 3.5 12s3 6 8.5 6a8.6 8.6 0 0 0 3.7-.8M10 10a2.9 2.9 0 0 0 4 4"/></svg>', run: () => showPlannerBtn(false) },
  'Bring it back in Settings',
]);
plannerBtn.addEventListener('contextmenu', (e) => { e.stopPropagation(); closeMenu(); plannerMenu.open(e); });
/** Planner's button, there or not. What's in the planner stays. */
function showPlannerBtn(on) {
  if (!on && plannerIsOn()) setPlanner(false);
  state.settings.plannerOn = on;
  if (on) state.settings.modesOn = true; // it sits beside the mode switch
  save(); renderProfiles(); syncAdvanced(); settingsUI.refresh();
}
let turning = false, turned = null; // on the way between the page and the planner; resolves when it's there
/** Planner on or off. It lies over the mode you were in, so off is back to that one. Clicked again on the way: it turns round when it's there. */
async function setPlanner(on, { keep = true } = {}) {
  state.planner.on = on;
  if (on) {
    state.planner.seen = true;
    setDrawer(false);
    closeMenu();
    hideTip();
    if (sdlg.open) closeSettings();
  }
  if (keep) save();
  markMode();
  if (turning) return;
  turning = true;
  let there;
  turned = new Promise((r) => { there = r; });
  try {
    while (plannerIsOn() !== document.body.classList.contains('planner')) await (plannerIsOn() ? toPlanner() : fromPlanner());
  } finally { turning = false; there(); }
}
// One leaves while the other comes: they overlap, so there's never an empty page in between. What takes time
// (drawing the planner, laying the page out again) is done unseen, before the other one shows.
const topParts = () => [...$('.time').children, ...$('.top-actions').children]; // not the switch: that one stays
const fadeOut = (els) => {
  const all = reducedMotion() ? [] : els.map((el) => el.animate([{}, { opacity: 0 }], { duration: OUT, easing: 'ease-out', fill: 'forwards' }));
  return () => all.forEach((a) => a.cancel());
};
const underWay = () => Promise.race([new Promise((r) => { requestAnimationFrame(() => requestAnimationFrame(r)); }), wait(80)]); // the fade is on screen
const unhidePage = () => { for (const el of [$('.dock-wrap'), widgetLayer]) el.classList.remove('mode-out'); };
async function toPlanner() {
  stopLayoutEdit();
  const drawn = planner.show(); // over the page, still unseen
  freeze(widgetLayer, await soon(stillGlass(), 30));
  await soon(drawn, 150); // the page stays until there's something to show, but a click is never left without an answer
  const back = fadeOut(topParts()), gone = pageOut();
  await underWay();
  await drawn;
  planner.come();
  await gone;
  morphSwitch(() => {
    document.body.classList.add('planner'); // from here on the page itself is hidden
    back(); unhidePage();
    fitTopbar();
  });
  syncTypeFirst();
  setTimeout(() => { if (plannerIsOn() && !turning) widgets.reset(); }, 700); // out of sight: the page's own widgets stop
}
/** The planner leaves as one: its bar, page and tools all go down together while it fades. */
const SINK = { duration: 240, easing: 'cubic-bezier(.4, 0, .7, .6)', fill: 'forwards' }; // as the fade of .pl in planner.css
function sinkPlanner() {
  const all = reducedMotion() ? [] : [...$('#planner').children].map((el) => {
    const [x = '0px', y = '0px'] = getComputedStyle(el).translate.replace('none', '').split(' ').filter(Boolean);
    return el.animate([{ translate: `${x} ${y}` }, { translate: `${x} calc(${y} + 40px)` }], SINK);
  });
  return () => all.forEach((a) => a.cancel());
}
async function fromPlanner() {
  const back = sinkPlanner(), gone = planner.hide(), glass = stillGlass();
  const half = wait(reducedMotion() ? 0 : OUT); // the planner is half gone by then
  await underWay();
  widgets.reset();
  await half;
  document.body.classList.add('arriving'); // the page is laid out unseen, its buttons too, until it comes in
  morphSwitch(() => { document.body.classList.remove('planner'); fitTopbar(); });
  syncTypeFirst();
  updateWidgetBounds();
  freeze(widgetLayer, await soon(glass, 60));
  document.body.classList.remove('arriving');
  pageIn({ quick: true });
  for (const el of topParts()) comeIn(el, { opacity: 0 }, 0, 300);
  await gone; // the planner has faded all the way
  back();
  setTimeout(() => { if (!turning && !switching) thaw(widgetLayer); }, 540);
}
/** What planner mode shows was changed somewhere else: another tab, or Settings. */
function syncPlanner() {
  const on = plannerIsOn(), was = document.body.classList.contains('planner');
  if (on !== was) setPlanner(on, { keep: false }); else if (on && !turning) planner.sync();
}

// The top bar keeps its height at any size, giving things up as the window narrows:
// 1. the mode switch shrinks to one round button (tap to open it),
// 2. the small clock drops the date,
// 3. the top-right buttons go one by one: Tabs & saved, Google apps, night, then widgets, and with
// the last one the small clock moves to the right end. Add and Settings, when they're up here, always stay.
// The small clock stays centred until then.
const TB_CLASSES = ['tb-compact', 'tb-no-date', 'tb-no-tabs', 'tb-no-gapps', 'tb-no-night', 'tb-no-widgets', 'tb-clock-right'];
function fitTopbar() {
  const body = document.body, nav = $('#profiles'), time = $('.time');
  if (!state || !time) return;
  placeEditBtn();
  nav.classList.remove('open');
  body.classList.remove(...TB_CLASSES);
  if (body.classList.contains('planner')) { body.classList.toggle('tb-compact', innerWidth < 900); moveThumb(false); return; } // the planner's bar is narrow then
  if (body.classList.contains('tb-edit')) { moveThumb(false); return; } // being edited: every button shows, and they wrap
  const W = innerWidth, pad = 26, room = 16, btn = 44, btnGap = 10;
  const mini = body.classList.contains('clock-mini');
  const navOn = !nav.hidden;
  const fullNav = navOn ? nav.offsetWidth : 0;
  body.classList.add('tb-compact');
  const smallNav = navOn ? nav.offsetWidth : 0;
  body.classList.remove('tb-compact');
  // the small clock's width with and without the date
  const span = (els) => {
    const rs = els.filter((e) => e && e.offsetParent !== null).map((e) => e.getBoundingClientRect());
    return rs.length ? Math.max(...rs.map((x) => x.right)) - Math.min(...rs.map((x) => x.left)) : 0;
  };
  const withDate = mini ? span([...time.children]) : 0;
  const timeOnly = mini ? span([clockEl]) : 0;
  // each step gives up one more thing than the one before
  const steps = ['tb-compact', ...(mini ? ['tb-no-date'] : []), 'tb-no-tabs', 'tb-no-gapps', 'tb-no-night', 'tb-no-widgets'];
  const levels = [[], ...steps.map((_, i) => steps.slice(0, i + 1))];
  if (mini) levels[levels.length - 1].push('tb-clock-right');
  const shown = TOP_BUTTONS.filter((b) => state.settings[b.setting] !== false);
  const fits = (lv) => {
    const left = lv.includes('tb-compact') ? smallNav : fullNav;
    const nBtn = shown.filter((b) => !lv.includes(`tb-no-${b.id}`)).length + TOP_CONTROLS.filter((c) => state.settings[c.setting]).length;
    const right = nBtn ? nBtn * btn + (nBtn - 1) * btnGap : 0;
    if (!mini) return pad + left + room + right + pad <= W;
    const cw = lv.includes('tb-no-date') ? timeOnly : withDate;
    if (lv.includes('tb-clock-right')) return true;
    return W / 2 - cw / 2 >= pad + left + room && W / 2 + cw / 2 <= W - pad - right - room;
  };
  const pick = levels.find(fits) || levels[levels.length - 1];
  body.classList.add(...pick);
  moveThumb(false);
}
addEventListener('resize', () => fitTopbar());
new ResizeObserver(() => requestAnimationFrame(placeEditBtn)).observe($('#dockStack')); // the app bar grew, or Keep watching came
document.addEventListener('pointerdown', (e) => {
  const nav = $('#profiles');
  if (nav.classList.contains('open') && !nav.contains(e.target)) nav.classList.remove('open');
});

let switching = false;
let switchTurn = 0;
let booted = false;   // no entrance animations on first paint

/** Animate the bar from its old width to its new natural width (FLIP). */
function glideDockWidth(fromW) {
  dock.style.width = '';
  const toW = dock.getBoundingClientRect().width;
  if (Math.abs(toW - fromW) < 1) return;
  dock.style.width = fromW + 'px';
  dock.getBoundingClientRect();     // commit the starting width
  dock.classList.add('gliding');
  dock.style.width = toW + 'px';
  clearTimeout(glideDockWidth.t);
  glideDockWidth.t = setTimeout(() => {
    dock.classList.remove('gliding');
    dock.style.width = '';
    updateArrows();
  }, 520);
}
/** What's on the page comes in: the app bar and Keep watching from below, the widgets one after another. The search bar
    fades in where it is: its place differs per mode, and travelling to it looked odd. */
const GLIDE = 'cubic-bezier(.32, .72, 0, 1)';
function comeIn(el, from, delay = 0, duration = 540) { if (!reducedMotion()) el?.animate([from, {}], { duration, delay, easing: GLIDE, fill: 'backwards' }); }
const belowPage = () => `0 ${$('.dock-wrap').offsetHeight + innerHeight * 0.05}px`;
function pageIn({ quick = false, way = 0 } = {}) { // quick: switching modes; way: 1 to a mode further right in the switch, -1 further left
  const time = quick ? 360 : 540;
  comeIn(continueEl, { translate: belowPage() }, 0, time);
  comeIn(dock, way ? { opacity: 0, translate: `${way * SLIDE}px 0` } : { translate: belowPage() }, 0, time);
  comeIn($('.sr-bar'), { opacity: 0 }, 80, 280);
  const all = [...widgetLayer.querySelectorAll('.widget')], step = quick ? Math.min(18, 140 / all.length) : Math.min(35, 380 / all.length); // a full page takes no longer than a few
  all.forEach((el, i) => comeIn(el, way ? { opacity: 0, translate: `${way * SLIDE}px 0` } : { opacity: 0, translate: '0 34px', scale: '.96' }, (quick ? 0 : 60) + i * step, time));
}
const OUT = 140; // ms
const SLIDE = 70; // px, how far a mode moves to the side: the same way as the white pill
/** And out, the other way. Resolves when it's gone; it stays unseen until .mode-out is taken off. */
async function pageOut(way = 0) {
  const parts = [$('.dock-wrap'), widgetLayer], off = { duration: OUT, easing: 'cubic-bezier(.45, 0, .75, .6)', fill: 'forwards' };
  if (parts[0].classList.contains('mode-out')) return;
  const moves = reducedMotion() ? [] : [
    continueEl.animate([{}, { translate: belowPage() }], off),
    dock.animate([{}, way ? { opacity: 0, translate: `${-way * SLIDE}px 0` } : { translate: belowPage() }], off),
    $('.sr-bar').animate([{}, { opacity: 0 }], off),
    widgetLayer.animate([{}, { opacity: 0, translate: way ? `${-way * SLIDE}px 0` : '0 24px' }], off),
  ];
  await wait(moves.length ? OUT : 0);
  for (const el of parts) el.classList.add('mode-out');
  moves.forEach((m) => m.cancel()); // back in its place, so the new mode is laid out right
}
/** Have a mode's picture ready before it's shown. */
function warmWallpaper(id) {
  const wall = state.profiles.find((p) => p.id === id)?.wallpaper || 'builtin', pick = BUILTINS[wall];
  return Promise.all([factsOf(wall), ...[pick?.bg, pick?.fg].map((src) => { if (!src) return null; const im = new Image(); im.src = src; return im.decode().catch(() => {}); })]);
}
/** What's known about a wallpaper (js/wall-facts.js), saved ones included. */
const wallKeyOf = (wall, rec) => (BUILTINS[wall] || !rec ? wall : `${wall}:${rec.bg.size}:${rec.fg?.size}`);
async function factsOf(wall, rec) {
  try {
    const pic = BUILTINS[wall] || rec || await getWallpaper(wall);
    return pic?.bg ? await wallFacts(wallKeyOf(wall, pic), pic.bg, pic.fg) : null;
  } catch { return null; }
}
/** The widgets' glass as a still picture of the wallpaper on screen, for while they move. */
async function stillGlass(wall = shownWall) {
  if (!wall) return null;
  return frostOf(wall, await factsOf(wall), { night: !!state.settings.night, blur: +state.settings.wallBlur || 0 });
}
const soon = (p, ms) => Promise.race([p, wait(ms).then(() => null)]); // the switch never waits long for it
/** The pill goes to where you're going: a mode, or Planner. */
function markMode(id = state.activeProfile) {
  const to = leaving || (plannerNext || plannerIsOn() ? 'planner' : id);
  for (const b of $('#profiles').querySelectorAll('button')) {
    b.setAttribute('aria-pressed', String(b.dataset.mode === to));
    b.classList.toggle('cur', b.dataset.mode === state.activeProfile);
  }
  moveThumb();
}

let nextMode = null, plannerNext = false; // clicked while another switch was still going
async function switchMode(id) {
  if (switching) { nextMode = id; markMode(id); return; }
  if (id === state.activeProfile || turning) return;
  stopLayoutEdit();
  switching = true;
  nextMode = null;
  setDrawer(false);
  const prev = state.activeProfile;
  stashClock();
  state.activeProfile = id;
  if (state.settings.splitModes) swapSettings(state, prev, id);
  loadClock();
  document.body.dataset.mode = id;
  markMode(id);
  save();
  const at = (x) => state.profiles.findIndex((p) => p.id === x), way = Math.sign(at(id) - at(prev));
  const warm = warmWallpaper(id);
  // Order: everything leaves, the new mode is laid out unseen, and then it all comes in. The pill answers the
  // click at once; the page stays a moment longer if the new wallpaper isn't read yet, so it's never left empty.
  // The old clock fades away, then the new one appears.
  // Widgets have still glass until it's over, so nothing is blurred again while they move.
  const turn = ++switchTurn;
  const under = plannerIsOn(); // nobody sees it: no moves
  const time = $('.time');
  const glass = stillGlass(profile().wallpaper || 'builtin'); // the new mode's
  freeze(widgetLayer, await soon(stillGlass(), 30));
  await soon(warm, 250);
  if (!under) await pageOut(way);
  document.documentElement.classList.add('mode-moving');
  const clock = holdClock(time);
  time.style.animation = 'none'; // its entrance is for new tabs and new wallpapers
  let blended = null;
  try {
    lastMinute = '';
    applyTypeStyle();
    if (state.settings.splitModes) applyAllSettings();
    applySearchOn();
    let shown;
    const wallShown = new Promise((r) => { shown = r; });
    blended = applyWallpaper(shown).catch(() => {}).finally(shown); // its picture is read while the rest is laid out
    drawTime();
    await renderDock();
    await renderContinue();
    track.scrollLeft = 0;
    updateArrows();
    widgets.reset();
    if (sdlg.open) settingsUI.refresh();
    syncAdvanced();
    await wallShown;
    freeze(widgetLayer, await soon(glass, 60));
    fitTopbar(); // the small clock's place
  } finally {
    switching = false;
    changeClock(clock);
    requestAnimationFrame(() => { if (turn === switchTurn) document.documentElement.classList.remove('mode-moving'); });
  }
  if (nextMode && nextMode !== id) return switchMode(nextMode); // straight on to that one
  nextMode = null;
  if (plannerNext) {
    plannerNext = false;
    setPlanner(true); // the page is out of sight already
    return;
  }
  unhidePage();
  if (under) { await soon(Promise.all([wallTurn, glass]), 350); return; } // the planner covers it until its wallpaper is in place
  pageIn({ quick: true, way });
  await Promise.all([blended, wait(540)]); // the wallpaper has blended and the widgets are in
  if (turn === switchTurn && !turning) thaw(widgetLayer);
}

function applyWidgetsShown() {
  const on = state.settings.widgetsShown !== false;
  $('#widgetLayer').classList.toggle('hidden-widgets', !on);
  const b = $('#widgetsBtn');
  b.setAttribute('aria-pressed', String(on));
  b.title = on ? 'Hide widgets' : 'Show widgets';
  b.setAttribute('aria-label', b.title);
}
$('#widgetsBtn').addEventListener('click', () => {
  state.settings.widgetsShown = state.settings.widgetsShown === false;
  applyWidgetsShown();
  save();
});

function applyNight() {
  document.body.classList.toggle('night', !!state.settings.night);
  $('#nightBtn').setAttribute('aria-pressed', String(!!state.settings.night));
}
// Alt + E: edit mode on and off. By key position (e.code), so it works on any keyboard layout.
document.addEventListener('keydown', (e) => {
  if (e.code !== 'KeyE' || !e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || e.repeat || !state) return;
  if (document.querySelector('dialog[open]') || e.target.closest?.('input, textarea, select, [contenteditable]')) return;
  e.preventDefault();
  if (isEditing()) stopLayoutEdit(); else startLayoutEdit();
});
$('#nightBtn').addEventListener('click', () => {
  state.settings.night = !state.settings.night;
  applyNight();
  save();
});

/* ============================ dock ============================ */

const track = $('#track');
const dock = $('#dock');
const tip = $('#tip');

function iconSrc(app) {
  if (isBuiltin(app)) return BUILTIN_APPS[app.builtin].icon;
  if (!app.icon) return iconCache.get(app.id) || letterTile(app.name);
  if (app.icon.kind === 'remote') return app.icon.url;
  return iconCache.get(app.id) || letterTile(app.name);
}

function tileFor(app) {
  const a = document.createElement('a');
  a.className = 'tile';
  a.href = app.url;
  if (state.settings.appsNewTab && !app.builtin) { a.target = '_blank'; a.rel = 'noopener'; }
  a.dataset.id = app.id;
  a.setAttribute('role', 'listitem');
  a.setAttribute('aria-label', app.name);
  a.draggable = true;
  const img = document.createElement('img');
  img.alt = '';
  img.decoding = 'async';
  img.draggable = false;
  if (app.icon?.kind === 'remote') img.referrerPolicy = 'strict-origin-when-cross-origin';
  img.src = iconSrc(app);
  img.addEventListener('error', () => {
    // Brandfetch hotlink failed (blocked / removed) → fall back to the site's own icon.
    if (app.icon?.kind === 'remote') {
      app.icon = null;
      app.bfMissAt = Date.now();
      img.src = letterTile(app.name);
      queueIcon(app, { skipBrandfetch: true });
    }
  }, { once: false });
  a.append(img);
  if (!app.icon || inflight.has(app.id)) a.classList.add('loading');
  if (isEditing()) a.append(tileX());
  return a;
}

const drawerEl = $('#drawer');
const drawerGrid = $('#drawerGrid');

function drawerButton() {
  const b = document.createElement('button');
  b.className = 'tile util drawer-btn';
  b.id = 'drawerBtn';
  b.setAttribute('aria-label', 'All apps');
  b.setAttribute('aria-expanded', String(dock.classList.contains('open')));
  b.innerHTML = '<svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" d="M6 15l6-6 6 6"/></svg>';
  b.addEventListener('click', () => setDrawer(!dock.classList.contains('open')));
  return b;
}

function setDrawer(open, { focus = false } = {}) {
  if (open && state.settings.barStyle !== 'drawer') open = false;
  dock.classList.toggle('open', open);
  drawerEl.inert = !open;
  $('#drawerBtn')?.setAttribute('aria-expanded', String(open));
  hideTip();
  if (open && focus) setTimeout(() => drawerGrid.querySelector('.tile')?.focus(), 60);
}

function renderDrawer(apps) {
  drawerGrid.innerHTML = '';
  $('#drawerTitle').textContent = `${profile().name} apps`;
  $('#drawerCount').textContent = `${apps.length} app${apps.length === 1 ? '' : 's'}`;
  for (const app of apps) {
    const item = document.createElement('div');
    item.className = 'drawer-item';
    const name = document.createElement('span');
    name.className = 'name';
    name.textContent = app.name;
    item.append(tileFor(app), name);
    drawerGrid.append(item);
  }
}

function needsIcon(app) {
  if (!app.icon) return true;
  const src = app.icon.source;
  if (src === 'custom') return false;
  const stale = app.icon.kind === 'data' && Date.now() - (app.icon.at || 0) > ICON_TTL;
  const oldPipeline = (app.icon.pv || 1) < ICON_PIPELINE;
  // Try Brandfetch once for icons found before a client ID was set.
  // (App Store and site app icons still win, so those don't need it).
  const upgrade = state.settings.brandfetchId && !['brandfetch', 'appstore', 'touch', 'maskable'].includes(src) && !app.bfTriedAt;
  return stale || oldPipeline || upgrade;
}

// Ids of apps kept in a folder widget in this mode: they're shown there, not on the bar.
// App folders hold shortcuts: every app stays on the bar.
const barApps = () => profile().apps;

async function renderDock() {
  const apps = barApps();
  const { barStyle, barCount } = state.settings;
  const drawerMode = barStyle === 'drawer';
  await loadIcons(profile().apps);

  const animate = booted && !switching;
  const fromW = dock.getBoundingClientRect().width;
  const tiles = () => [...track.children, searchEl, continueEl];
  const tileKey = (el) => el.dataset.id || el.id || el.className;
  const before = animate ? measure(tiles(), tileKey) : null;

  dock.classList.toggle('style-drawer', drawerMode);
  dock.style.setProperty('--count', barCount);
  track.innerHTML = '';
  if (!apps.length) {
    const e = document.createElement('div');
    e.className = 'empty';
    e.innerHTML = 'No apps yet. Press <b>Add</b> to add some';
    track.append(e);
  }
  for (const app of drawerMode ? apps.slice(0, barCount) : apps) track.append(tileFor(app));
  if (drawerMode) {
    if (apps.length) track.append(drawerButton());
    renderDrawer(apps);
  } else {
    drawerGrid.innerHTML = '';
    setDrawer(false);
  }
  if (!apps.length) setDrawer(false);
  updateArrows();
  if (animate) {
    glideDockWidth(fromW);
    play(before, tiles(), { key: tileKey });
  }
  for (const app of apps) if (needsIcon(app)) queueIcon(app);
  if (!leaving) planner.apps(); // on its way out it keeps the apps it has
}

function refreshTile(app) {
  document.querySelectorAll(`#planner .tile[data-id="${app.id}"]`).forEach((old) => old.replaceWith(tileFor(app)));
  dock.querySelectorAll(`.tile[data-id="${app.id}"]`).forEach((old) => old.replaceWith(tileFor(app)));
}

/* ---------- icon queue (3 at a time) ---------- */

const queue = [];
let running = 0;
function queueIcon(app, opts = {}) {
  if (inflight.has(app.id)) return;
  inflight.add(app.id);
  dock.querySelectorAll(`.tile[data-id="${app.id}"]`).forEach((t) => t.classList.add('loading'));
  queue.push([app, opts]);
  pump();
}
function pump() {
  while (running < 3 && queue.length) {
    const [app, opts] = queue.shift();
    running++;
    fetchIconFor(app, opts).finally(() => { running--; inflight.delete(app.id); refreshTile(app); pump(); });
  }
}
async function fetchIconFor(app, { skipBrandfetch = false } = {}) {
  const bf = state.settings.brandfetchId;
  const recentMiss = app.bfMissAt && Date.now() - app.bfMissAt < ICON_TTL;
  if (bf) app.bfTriedAt = Date.now();
  try {
    const res = await resolveIcon(app.url, { brandfetchId: bf, skipBrandfetch: skipBrandfetch || recentMiss, name: app.name });
    await applyIcon(app, res);
  } catch (err) {
    note('icon lookup failed for', app.url, err); // it keeps its current icon
  }
}

async function applyIcon(app, res) {
  if (res.kind === 'remote') {
    app.icon = { kind: 'remote', url: res.url, source: res.source, at: Date.now(), pv: ICON_PIPELINE };
    iconCache.delete(app.id);
    await store.remove('icon:' + app.id);
  } else {
    app.icon = { kind: 'data', source: res.source, at: Date.now(), pv: ICON_PIPELINE };
    iconCache.set(app.id, res.dataUrl);
    showIcon(app.id, res.dataUrl);
    await store.set({ ['icon:' + app.id]: res.dataUrl });
  }
  if (res.source === 'brandfetch') delete app.bfMissAt;
  save();
}

/* ---------- carousel scrolling ---------- */

function updateArrows() {
  const max = track.scrollWidth - track.clientWidth;
  dock.classList.toggle('overflow-l', track.scrollLeft > 4);
  dock.classList.toggle('overflow-r', track.scrollLeft < max - 4);
}
track.addEventListener('scroll', updateArrows, { passive: true });
window.addEventListener('resize', () => { updateArrows(); hideTip(); });
const page = () => Math.max(track.clientWidth * 0.8, 120);
$('#arrowL').addEventListener('click', () => track.scrollBy({ left: -page() }));
$('#arrowR').addEventListener('click', () => track.scrollBy({ left: page() }));
track.addEventListener('wheel', (e) => {
  if (Math.abs(e.deltaY) > Math.abs(e.deltaX) && track.scrollWidth > track.clientWidth) {
    e.preventDefault();
    track.scrollBy({ left: e.deltaY, behavior: 'auto' });
  }
}, { passive: false });

/* ---------- name tooltip ---------- */

function showTip(tile) {
  const app = findApp(tile.dataset.id);
  const label = app ? app.name : tile.getAttribute('aria-label');
  if (!label) return;
  tip.textContent = label;
  const r = tile.getBoundingClientRect();
  const wrap = tip.parentElement.getBoundingClientRect();
  const bar = dock.getBoundingClientRect();
  tip.style.left = (r.left + r.width / 2 - wrap.left) + 'px';
  tip.style.bottom = (wrap.bottom - bar.top + 12) + 'px';
  tip.classList.add('show');
}
const hideTip = () => tip.classList.remove('show');
const barTile = (el) => { const t = el.closest?.('.tile'); return t && !t.closest('.drawer') && !dock.classList.contains('open') ? t : null; };
dock.addEventListener('pointerover', (e) => { const t = barTile(e.target); if (t) showTip(t); else if (e.target.closest('.drawer')) hideTip(); });
dock.addEventListener('pointerout', (e) => { if (!e.relatedTarget || !dock.contains(e.relatedTarget.closest?.('.tile'))) hideTip(); });
dock.addEventListener('focusin', (e) => {
  const t = e.target.closest('.tile');
  if (!t) return;
  if (barTile(t) && t.matches(':focus-visible')) showTip(t); else hideTip(); // not when closing Settings by mouse hands focus back
  t.scrollIntoView({ block: 'nearest', inline: 'nearest' });
});
dock.addEventListener('focusout', hideTip);

document.addEventListener('pointerdown', (e) => {
  if (!dock.classList.contains('open')) return;
  if (dock.contains(e.target) || $('#menu').contains(e.target) || document.querySelector('dialog[open]')) return;
  setDrawer(false);
});

/* ---------- keyboard: TV-style left/right ---------- */

function allTiles() { return [...dock.querySelectorAll('.tile')].filter((t) => !t.closest('[inert]')); }
document.addEventListener('keydown', (e) => {
  if (document.querySelector('dialog[open], .menu:not([hidden])') || !$('#engineOverlay').hidden) return;
  if (e.target.matches('input, textarea') || plannerIsOn()) return;
  const open = dock.classList.contains('open');
  if (e.key === 'Escape' && open) { setDrawer(false); $('#drawerBtn')?.focus(); return; }
  if (e.key === 'ArrowUp' && state.settings.barStyle === 'drawer' && !open && dock.contains(document.activeElement)) {
    e.preventDefault(); setDrawer(true, { focus: true }); return;
  }
  const tiles = allTiles();
  const i = tiles.indexOf(document.activeElement);
  if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
    e.preventDefault();
    const step = e.key === 'ArrowRight' ? 1 : -1;
    const next = i < 0 ? (step > 0 ? 0 : tiles.length - 1) : Math.min(tiles.length - 1, Math.max(0, i + step));
    tiles[next]?.focus();
  } else if (e.key === 'Delete' && i >= 0 && tiles[i].dataset.id) {
    openEditor(findApp(tiles[i].dataset.id));
  }
});

/* ---------- drag to reorder ---------- */

let dragId = null;
const clearDropMarks = () => dock.querySelectorAll('.drop-before,.drop-after').forEach((x) => x.classList.remove('drop-before', 'drop-after'));
dock.addEventListener('dragstart', (e) => {
  const t = e.target.closest('.tile[data-id]');
  if (!t) return;
  dragId = t.dataset.id;
  t.classList.add('dragging');
  e.dataTransfer.effectAllowed = 'move';
  e.dataTransfer.setData('text/uri-list', t.href);
  e.dataTransfer.setData('application/x-app-id', dragId); // lets an app folder widget take it
  hideTip();
});
dock.addEventListener('dragover', (e) => {
  if (!dragId) return;
  const t = e.target.closest('.tile[data-id]');
  e.preventDefault();
  clearDropMarks();
  if (t && t.dataset.id !== dragId) {
    const r = t.getBoundingClientRect();
    t.classList.add(e.clientX < r.left + r.width / 2 ? 'drop-before' : 'drop-after');
  }
  // auto-scroll the bar near its edges
  if (track.contains(e.target)) {
    const tr = track.getBoundingClientRect();
    if (e.clientX < tr.left + 40) track.scrollLeft -= 12;
    else if (e.clientX > tr.right - 40) track.scrollLeft += 12;
  }
});
dock.addEventListener('drop', (e) => {
  if (!dragId) return;
  e.preventDefault();
  const t = dock.querySelector('.drop-before,.drop-after');
  if (t) {
    const apps = profile().apps;
    const from = apps.findIndex((a) => a.id === dragId);
    const [moved] = apps.splice(from, 1);
    let to = apps.findIndex((a) => a.id === t.dataset.id);
    if (t.classList.contains('drop-after')) to++;
    apps.splice(to, 0, moved);
    save();
    renderDock();
  }
});
dock.addEventListener('dragend', () => {
  dragId = null;
  dock.querySelectorAll('.dragging').forEach((x) => x.classList.remove('dragging'));
  clearDropMarks();
});

/* ============================ context menu ============================ */

const menu = $('#menu');
let menuApp = null;
const otherModes = () => (modesOn() ? state.profiles.filter((p) => p.id !== state.activeProfile).map((p) => ({ id: p.id, name: p.name })) : []);
function menuItem(act, text, mode) {
  const b = document.createElement('button');
  b.type = 'button'; b.setAttribute('role', 'menuitem');
  b.dataset.act = act; b.textContent = text;
  if (mode) b.dataset.mode = mode;
  return b;
}
// Fill the menu's "Move to" spot. `only` hides everything else, so the list of modes takes the menu's place.
function showMenuModes(items, only = false) {
  const box = $('#menuModes');
  box.replaceChildren(...items);
  for (const el of menu.children) if (el !== box) el.hidden = only;
}
function openAppMenu(e) {
  const t = e.target.closest('.tile[data-id]');
  if (!t) return;
  e.preventDefault();
  menuApp = findApp(t.dataset.id);
  const apps = barApps();
  const idx = apps.indexOf(menuApp);
  menu.querySelector('[data-act="left"]').disabled = idx === 0;
  menu.querySelector('[data-act="right"]').disabled = idx === apps.length - 1;
  // Other modes: "Move to Work" when there's one, "Move to…" (then pick) when there are several.
  const others = otherModes();
  showMenuModes(others.length > 1 ? [menuItem('move-to', 'Move to…')] : others.map((m) => menuItem('swap-mode', `Move to ${m.name}`, m.id)));
  menu.hidden = false;
  const { innerWidth: W, innerHeight: H } = window;
  const mw = menu.offsetWidth, mh = menu.offsetHeight;
  menu.style.left = Math.min(e.clientX, W - mw - 8) + 'px';
  menu.style.top = Math.max(8, Math.min(e.clientY - mh, H - mh - 8)) + 'px';
  menu.querySelector('button:not(:disabled)').focus();
  hideTip();
}
dock.addEventListener('contextmenu', openAppMenu);
const closeMenu = () => { menu.hidden = true; };
document.addEventListener('pointerdown', (e) => { if (!menu.hidden && !menu.contains(e.target)) closeMenu(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !menu.hidden) closeMenu(); });
window.addEventListener('blur', closeMenu);
menu.addEventListener('click', async (e) => {
  const button = e.target.closest('button');
  const act = button?.dataset.act;
  if (!act || !menuApp) return;
  if (act === 'move-to') {
    // Swap the menu for the list of modes, in place. This menu sits above the pointer, so its bottom edge stays put.
    const bottom = menu.getBoundingClientRect().bottom;
    const title = document.createElement('div');
    title.className = 'ctx-title'; title.textContent = 'Move to';
    showMenuModes([title, ...otherModes().map((m) => menuItem('swap-mode', m.name, m.id))], true);
    const mh = menu.offsetHeight;
    menu.style.top = Math.max(8, Math.min(bottom - mh, window.innerHeight - mh - 8)) + 'px';
    menu.querySelector('[data-act="swap-mode"]')?.focus();
    return;
  }
  closeMenu();
  const apps = profile().apps;
  const i = apps.indexOf(menuApp);
  switch (act) {
    case 'open-new': window.open(menuApp.url, '_blank', 'noopener'); break;
    case 'edit': openEditor(menuApp); break;
    case 'refetch':
      if (menuApp.icon?.source === 'custom') menuApp.icon = null;
      delete menuApp.bfMissAt;
      queueIcon(menuApp);
      break;
    case 'left': case 'right': {
      // Swap with the neighbour on the bar (skipping apps tucked in folders).
      const shown = barApps();
      const k = shown.indexOf(menuApp) + (act === 'left' ? -1 : 1);
      const j = apps.indexOf(shown[k]);
      if (j < 0) break;
      [apps[i], apps[j]] = [apps[j], apps[i]];
      save(); await renderDock();
      dock.querySelector(`.tile[data-id="${menuApp.id}"]`)?.focus();
      break;
    }
    case 'swap-mode': {
      const other = state.profiles.find((p) => p.id === button.dataset.mode && p.id !== state.activeProfile);
      if (i < 0 || !other) break;
      apps.splice(i, 1);
      other.apps.push(menuApp);
      save(); renderDock();
      break;
    }
    case 'remove': removeApp(menuApp); break;
  }
});

async function removeApp(app) {
  const p = profile();
  p.apps = p.apps.filter((a) => a !== app);
  if (isEditing()) goneApps.add(app.id); else dropIcon(app.id);
  save();
  renderDock();
}
function dropIcon(id) {
  iconCache.delete(id);
  store.remove('icon:' + id);
}

/* ============================ add / edit dialog ============================ */

const dlg = $('#appDialog');
const f = {
  title: $('#appTitle'), url: $('#appUrl'), name: $('#appName'),
  prevIcon: $('#previewIcon'), prevName: $('#previewName'), prevSrc: $('#previewSrc'),
  err: $('#appError'), save: $('#appSave'), remove: $('#appRemove'),
  iconUrl: $('#iconUrl'), iconFile: $('#iconFile'), opts: $('.icon-opts'),
};
let draft = null;   // { app (existing or null), url, name, nameTouched, icon:{kind,url|dataUrl,source} }
let lookupSeq = 0;

function setPreview() {
  const img = draft.icon
    ? (draft.icon.kind === 'remote' ? draft.icon.url : draft.icon.dataUrl)
    : null;
  const spin = f.prevIcon.querySelector('.spinner');
  f.prevIcon.querySelectorAll('img').forEach((x) => x.remove());
  if (img) {
    const el = document.createElement('img');
    el.referrerPolicy = 'strict-origin-when-cross-origin';
    el.src = img;
    el.alt = '';
    f.prevIcon.prepend(el);
  }
  spin.hidden = !draft.busy;
  f.prevName.textContent = draft.name || (draft.url ? prettyName(draft.url) : 'New app');
  f.prevSrc.textContent = draft.busy ? 'Finding the best icon…'
    : draft.icon ? `Icon: ${SOURCE_LABEL[draft.icon.source] || draft.icon.source}`
      : 'Paste a link to find its icon';
  f.save.disabled = !!draft.busy || !f.url.value.trim();
}

function showError(msg) {
  f.err.textContent = msg || '';
  f.err.hidden = !msg;
}

function openEditor(app = null) {
  draft = {
    app,
    url: app?.url || '',
    name: app?.name || '',
    nameTouched: !!app,
    icon: app ? (app.icon?.kind === 'remote' ? { ...app.icon } : app.icon ? { ...app.icon, dataUrl: iconCache.get(app.id) } : null) : null,
    busy: false,
  };
  f.title.textContent = app ? 'Edit app' : 'Add an app';
  f.save.textContent = app ? 'Save' : 'Add';
  f.remove.hidden = !app;
  f.url.value = draft.url;
  f.name.value = draft.name;
  f.iconUrl.value = '';
  f.opts.open = false;
  showError('');
  setPreview();
  dlg.showModal();
  (app ? f.name : f.url).focus();
}

async function lookup() {
  let url;
  try { url = normalizeUrl(f.url.value); } catch (e) { if (f.url.value.trim()) showError(e.message); return; }
  showError('');
  if (url === draft.url && draft.icon) return;
  draft.url = url;
  const seq = ++lookupSeq;
  draft.busy = true;
  draft.icon = null;
  if (!draft.nameTouched) { draft.name = prettyName(url); f.name.value = draft.name; }
  setPreview();
  const page = await scanPage(url);
  if (seq !== lookupSeq) return;
  if (!draft.nameTouched && page.name) { draft.name = page.name; f.name.value = page.name; }
  const res = await resolveIcon(url, { brandfetchId: state.settings.brandfetchId, page, name: draft.name });
  if (seq !== lookupSeq) return;
  draft.icon = res;
  draft.busy = false;
  setPreview();
}

let urlTimer;
f.url.addEventListener('input', () => {
  f.save.disabled = !!draft.busy || !f.url.value.trim();
  clearTimeout(urlTimer);
  urlTimer = setTimeout(lookup, 650);
});
f.url.addEventListener('blur', () => { clearTimeout(urlTimer); lookup(); });
f.url.addEventListener('paste', () => { clearTimeout(urlTimer); setTimeout(lookup, 0); });
f.name.addEventListener('input', () => { draft.nameTouched = true; draft.name = f.name.value.trim(); setPreview(); });

async function withBusy(fn) {
  draft.busy = true; setPreview(); showError('');
  const seq = ++lookupSeq;
  try {
    const res = await fn();
    if (seq === lookupSeq) draft.icon = res;
  } catch (e) {
    showError(e.message || 'That image could not be loaded');
  } finally {
    if (seq === lookupSeq) { draft.busy = false; setPreview(); }
  }
}
$('#iconUrlBtn').addEventListener('click', () => withBusy(() => iconFromImageUrl(f.iconUrl.value)));
f.iconUrl.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); $('#iconUrlBtn').click(); } });
f.iconFile.addEventListener('change', () => { const file = f.iconFile.files[0]; f.iconFile.value = ''; withBusy(() => iconFromFile(file)); });
$('#iconAutoBtn').addEventListener('click', () => {
  let url;
  try { url = normalizeUrl(f.url.value); } catch (e) { showError(e.message); return; }
  draft.url = url;
  withBusy(() => resolveIcon(url, { brandfetchId: state.settings.brandfetchId, name: draft.name }));
});

$('#appCancel').addEventListener('click', () => { lookupSeq++; dlg.close(); });
f.remove.addEventListener('click', () => { if (draft.app) removeApp(draft.app); dlg.close(); });

$('#appForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  let url;
  try { url = normalizeUrl(f.url.value); } catch (err) { showError(err.message); return; }
  if (draft.busy) return;
  const name = (f.name.value.trim() || draft.name || prettyName(url)).slice(0, 28);
  const app = draft.app || { id: uid() };
  app.name = name;
  app.url = url;
  if (draft.icon && (draft.icon.kind === 'remote' || draft.icon.dataUrl)) {
    await applyIcon(app, draft.icon);
  } else {
    app.icon = null; // found in the background after saving
  }
  if (!draft.app) profile().apps.push(app);
  save();
  dlg.close();
  await renderDock();
  const tile = track.querySelector(`[data-id="${app.id}"]`);
  tile?.scrollIntoView({ behavior: 'smooth', inline: 'nearest', block: 'nearest' });
});
/* ============================ Add menu (apps / widgets) ============================ */

// Popular picks, in groups. Work mode shows the work ones first.
const APP_GROUPS = [
  { name: 'Watch and listen', apps: [
    ['YouTube', 'https://www.youtube.com/'], ['Netflix', 'https://www.netflix.com/'], ['Prime Video', 'https://www.primevideo.com/'],
    ['Spotify', 'https://open.spotify.com/'], ['JioHotstar', 'https://www.hotstar.com/'], ['YouTube Music', 'https://music.youtube.com/'],
    ['Disney+', 'https://www.disneyplus.com/'], ['Apple TV', 'https://tv.apple.com/'], ['Crunchyroll', 'https://www.crunchyroll.com/'],
    ['Twitch', 'https://www.twitch.tv/'],
  ] },
  { name: 'Social', apps: [
    ['Instagram', 'https://www.instagram.com/'], ['WhatsApp', 'https://web.whatsapp.com/'], ['X', 'https://x.com/'],
    ['Reddit', 'https://www.reddit.com/'], ['Pinterest', 'https://www.pinterest.com/'], ['LinkedIn', 'https://www.linkedin.com/'],
    ['Discord', 'https://discord.com/app'],
  ] },
  { name: 'Mail, files and calls', work: true, apps: [
    ['Gmail', 'https://mail.google.com/'], ['Calendar', 'https://calendar.google.com/'], ['Drive', 'https://drive.google.com/'],
    ['Docs', 'https://docs.google.com/'], ['Sheets', 'https://sheets.google.com/'], ['Google Meet', 'https://meet.google.com/'],
    ['Google Keep', 'https://keep.google.com/'], ['Outlook', 'https://outlook.office.com/'], ['Teams', 'https://teams.microsoft.com/'],
    ['Microsoft 365', 'https://www.office.com/'], ['Zoom', 'https://app.zoom.us/'], ['Dropbox', 'https://www.dropbox.com/'],
  ] },
  { name: 'Work', work: true, apps: [
    ['Notion', 'https://www.notion.so/'], ['Slack', 'https://app.slack.com/'], ['GitHub', 'https://github.com/'],
    ['Figma', 'https://www.figma.com/'], ['Canva', 'https://www.canva.com/'], ['Trello', 'https://trello.com/'],
    ['Jira', 'https://www.atlassian.com/software/jira'], ['Asana', 'https://app.asana.com/'], ['Linear', 'https://linear.app/'],
    ['Miro', 'https://miro.com/'], ['Airtable', 'https://airtable.com/'], ['ClickUp', 'https://app.clickup.com/'],
    ['Todoist', 'https://app.todoist.com/'], ['Stack Overflow', 'https://stackoverflow.com/'],
  ] },
  { name: 'AI', work: true, apps: [
    ['Claude', 'https://claude.ai/'], ['ChatGPT', 'https://chatgpt.com/'], ['Gemini', 'https://gemini.google.com/'],
    ['Perplexity', 'https://www.perplexity.ai/'],
  ] },
];
const addSheet = $('#addSheet');
const addFind = $('#addFind');
const hostOf = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };

function openAddSheet(tab = 'apps') {
  setDrawer(false);
  closeSettings();
  addFind.value = '';
  renderPopular();
  showAddTab(tab);
  addSheet.querySelectorAll('.as-scroll').forEach((el) => { el.scrollTop = 0; });
  addSheet.showModal();
}
function showAddTab(tab) {
  addSheet.dataset.tab = tab;
  addFind.placeholder = tab === 'widgets' ? 'Search widgets' : 'Search apps';
  addFind.setAttribute('aria-label', addFind.placeholder);
  if (tab === 'widgets' && !$('#widgetCards').childElementCount) renderWidgetCards();
  addSheet.querySelectorAll('#addTabs button').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.tab === tab)));
  addSheet.querySelectorAll('.as-pane').forEach((p) => {
    const was = p.hidden;
    p.hidden = p.dataset.pane !== tab;
    if (was && !p.hidden && !reducedMotion()) p.animate([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration: 280, easing: 'cubic-bezier(.2,.8,.2,1)' });
  });
  findInSheet();
}
addSheet.querySelectorAll('#addTabs button').forEach((b) => b.addEventListener('click', () => showAddTab(b.dataset.tab)));
$('#addClose').addEventListener('click', () => addSheet.close());
addSheet.addEventListener('click', (e) => { if (e.target === addSheet) addSheet.close(); }); // click on the backdrop
addSheet.addEventListener('close', () => { quick.seq++; resetQuick(); $('#widgetCards').replaceChildren(); $('#widgetMore').replaceChildren(); }); // taking the previews out stops their timers

// One search box for both tabs. A web address typed into it is offered as a link to add.
function findInSheet() {
  const q = addFind.value.trim().toLowerCase();
  const onWidgets = addSheet.dataset.tab === 'widgets';
  const pane = addSheet.querySelector(`.as-pane[data-pane="${onWidgets ? 'widgets' : 'apps'}"]`);
  pane.classList.toggle('finding', !!q); // a search looks through both sides, On device and Downloadable
  let hits = 0;
  for (const group of pane.querySelectorAll('.as-group')) {
    let n = 0;
    for (const el of group.querySelectorAll('[data-find]')) { el.hidden = !el.dataset.find.includes(q); if (!el.hidden) n++; }
    group.hidden = !n;
    hits += n;
  }
  const none = pane.querySelector('.as-none');
  none.hidden = hits > 0;
  if (hits) return;
  const link = !onWidgets && /^\S+\.\S{2,}$/.test(q);
  none.querySelector('p').textContent = onWidgets ? 'No widget matches that.' : link ? 'Not in the list, but you can still add it.' : 'Not in the list. Add it with its link below.';
  const add = none.querySelector('button');
  if (!add) return;
  add.hidden = !link;
  add.textContent = `Add ${q.replace(/^https?:\/\//, '').slice(0, 40)}`;
}
function linkFromSearch() {
  qUrl.value = addFind.value.trim();
  addFind.value = '';
  findInSheet();
  quickLookup();
  qName.focus();
}
addFind.addEventListener('input', findInSheet);
addFind.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !$('#popLink').hidden && !$('#popLink').parentElement.hidden && addSheet.dataset.tab === 'apps') { e.preventDefault(); linkFromSearch(); }
});
$('#popLink').addEventListener('click', linkFromSearch);

/* ---------- popular-pick icons: found like bar icons, cached briefly ---------- */
// Kept for two weeks then dropped; an icon moves to the app itself once it's added.
const POP_KEY = 'popicons';
const POP_TTL = 1000 * 60 * 60 * 24 * 14;
let popIcons = null;
let popSaveTimer;
const popQueue = [];
let popRunning = 0;
async function loadPopIcons() {
  if (popIcons) return popIcons;
  const all = (await store.get(POP_KEY))[POP_KEY] || {};
  popIcons = {};
  for (const [host, v] of Object.entries(all)) if (Date.now() - v.at < POP_TTL) popIcons[host] = v;
  if (Object.keys(popIcons).length !== Object.keys(all).length) savePopIcons();
  return popIcons;
}
function savePopIcons() {
  clearTimeout(popSaveTimer);
  popSaveTimer = setTimeout(() => store.set({ [POP_KEY]: popIcons }), 400);
}
const popSrc = (icon) => (icon.kind === 'remote' ? icon.url : icon.dataUrl);
// A saved pick is reusable once it has a plain icon (nothing drawn behind it).
const popFresh = (v) => v && Date.now() - v.at < POP_TTL && (v.icon?.kind === 'remote' || !!v.bare);
const popPending = new Set();
function queuePopIcon(name, url, host) {
  if (popPending.has(host)) return;
  popPending.add(host);
  popQueue.push([name, url, host]);
  pumpPop();
}
function pumpPop() {
  while (popRunning < 3 && popQueue.length) {
    const [name, url, host] = popQueue.shift();
    if (popFresh(popIcons[host])) { popPending.delete(host); continue; }
    popRunning++;
    resolveIcon(url, { brandfetchId: state.settings.brandfetchId, name, withBare: true })
      .then((res) => {
        if (res.source === 'letter') return;
        const { bare, ...icon } = res;
        popIcons[host] = { at: Date.now(), icon, bare: bare || '' };
        savePopIcons();
        const img = $('#popGrid').querySelector(`[data-host="${host}"] img`);
        if (img) { img.src = bare || popSrc(icon); img.parentElement.classList.add('full'); }
      })
      .catch(() => {})
      .finally(() => { popRunning--; popPending.delete(host); pumpPop(); });
  }
}

/* ---------- add a link, right in the sheet ---------- */
const quick = { seq: 0, url: '', icon: null, custom: false, busy: false, nameTouched: false };
const qUrl = $('#asUrl'), qName = $('#asName'), qBtn = $('#asAddBtn'), qIcon = $('#asAddIcon'), qNote = $('#asAddNote');
const ICON_SVG = qIcon.innerHTML;
function drawQuick(note) {
  qIcon.innerHTML = quick.busy && !quick.custom ? '<span class="spinner"></span>' : quick.icon ? '' : ICON_SVG;
  if (quick.icon && !(quick.busy && !quick.custom)) {
    const img = document.createElement('img');
    img.alt = '';
    img.referrerPolicy = 'strict-origin-when-cross-origin';
    img.src = popSrc(quick.icon);
    qIcon.append(img);
  }
  qIcon.classList.toggle('full', !!quick.icon);
  qBtn.disabled = quick.busy || !qUrl.value.trim();
  const text = note || (quick.busy && !quick.custom ? 'Finding an icon…' : '');
  qNote.textContent = text;
  qNote.classList.toggle('error', !!note);
}
function resetQuick() {
  Object.assign(quick, { url: '', icon: null, custom: false, busy: false, nameTouched: false });
  qUrl.value = qName.value = '';
  $('#asIconUrl').value = '';
  closeIconMenu();
  drawQuick();
}
async function withQuick(fn) {
  const seq = ++quick.seq;
  quick.busy = true;
  drawQuick();
  let err = '';
  try {
    const icon = await fn();
    if (seq === quick.seq) { quick.icon = icon; quick.custom = true; }
  } catch (e) {
    err = e.message || 'That image could not be loaded';
  } finally {
    if (seq === quick.seq) { quick.busy = false; drawQuick(err); }
  }
}
async function quickLookup() {
  let url;
  try { url = normalizeUrl(qUrl.value); } catch (e) { if (qUrl.value.trim()) drawQuick(e.message); return; }
  if (url === quick.url && (quick.icon || quick.busy)) return;
  const seq = ++quick.seq;
  quick.url = url;
  quick.busy = !quick.custom;
  if (!quick.custom) quick.icon = null;
  if (!quick.nameTouched) qName.value = prettyName(url);
  drawQuick();
  const page = await scanPage(url);
  if (seq !== quick.seq) return;
  if (!quick.nameTouched && page.name) qName.value = page.name.slice(0, 28);
  const icon = quick.custom ? null : await resolveIcon(url, { brandfetchId: state.settings.brandfetchId, page, name: qName.value });
  if (seq !== quick.seq) return;
  if (!quick.custom && icon) quick.icon = icon;
  quick.busy = false;
  drawQuick();
}
let quickTimer;
qUrl.addEventListener('input', () => {
  qBtn.disabled = quick.busy || !qUrl.value.trim();
  clearTimeout(quickTimer);
  quickTimer = setTimeout(quickLookup, 650);
});
qUrl.addEventListener('paste', () => { clearTimeout(quickTimer); setTimeout(quickLookup, 0); });
qUrl.addEventListener('blur', () => { clearTimeout(quickTimer); quickLookup(); });
qName.addEventListener('input', () => { quick.nameTouched = true; });
const iconMenu = $('#asIconMenu');
function closeIconMenu() {
  iconMenu.hidden = true;
  $('#asIconUrlRow').hidden = true;
  qIcon.setAttribute('aria-expanded', 'false');
}
function openIconMenu() {
  iconMenu.hidden = false;
  qIcon.setAttribute('aria-expanded', 'true');
  // The sheet clips anything past its edge, and the button sits at the bottom, so the menu opens upward.
  const d = addSheet.getBoundingClientRect();
  const b = qIcon.getBoundingClientRect();
  const mw = iconMenu.offsetWidth, mh = iconMenu.offsetHeight;
  iconMenu.style.left = Math.max(8, Math.min(b.left - d.left, d.width - mw - 8)) + 'px';
  const above = b.top - d.top - 6 - mh;
  iconMenu.style.top = (above >= 8 ? above : b.bottom - d.top + 6) + 'px';
}
qIcon.addEventListener('click', () => (iconMenu.hidden ? openIconMenu() : closeIconMenu()));
document.addEventListener('pointerdown', (e) => {
  if (!iconMenu.hidden && !iconMenu.contains(e.target) && !qIcon.contains(e.target)) closeIconMenu();
});
addSheet.addEventListener('cancel', (e) => { if (!iconMenu.hidden) { e.preventDefault(); closeIconMenu(); } });
$('#asIconFileBtn').addEventListener('click', () => { closeIconMenu(); $('#asIconFile').click(); });
$('#asIconFile').addEventListener('change', () => {
  const file = $('#asIconFile').files[0];
  $('#asIconFile').value = '';
  if (file) withQuick(() => iconFromFile(file));
});
$('#asIconLink').addEventListener('click', () => {
  $('#asIconUrlRow').hidden = false;
  openIconMenu();
  $('#asIconUrl').focus();
});
$('#asIconUrlBtn').addEventListener('click', () => {
  closeIconMenu();
  withQuick(() => iconFromImageUrl($('#asIconUrl').value));
});
$('#asIconUrl').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); $('#asIconUrlBtn').click(); } });
$('#asAdd').addEventListener('submit', async (e) => {
  e.preventDefault();
  let url;
  try { url = normalizeUrl(qUrl.value); } catch (err) { drawQuick(err.message); return; }
  if (quick.busy) return;
  const app = { id: uid(), name: (qName.value.trim() || prettyName(url)).slice(0, 28), url, icon: null };
  if (quick.icon && (quick.custom || quick.url === url)) await applyIcon(app, quick.icon);
  profile().apps.push(app);
  save();
  resetQuick();
  drawQuick(`${app.name} added`);
  qNote.classList.remove('error');
  renderPopular();
  await renderDock();
});

function popGroup(name) {
  const group = document.createElement('section');
  group.className = 'as-group';
  group.innerHTML = '<h3 class="as-title"></h3><div class="pop-grid"></div>';
  group.querySelector('.as-title').textContent = name;
  return group;
}
async function renderPopular() {
  $('#popMode').textContent = modesOn() ? `Tap an app to add it to ${profile().name}. Tap again to remove it.` : 'Tap an app to add it. Tap again to remove it.';
  const have = new Map(profile().apps.map((a) => [hostOf(a.url), a]));
  const cache = await loadPopIcons();
  const own = popGroup('BetterTab');
  own.querySelector('.pop-grid').append(...Object.keys(BUILTIN_APPS).map(builtinPopItem));
  const work = state.activeProfile === 'work';
  const groups = [...APP_GROUPS].sort((a, b) => (work ? !!b.work - !!a.work : 0));
  $('#popGrid').replaceChildren(own, ...groups.map((g) => {
    const group = popGroup(g.name);
    group.querySelector('.pop-grid').append(...g.apps.map(([name, url]) => popItem(name, url, have, cache)));
    return group;
  }));
  findInSheet();
}
function popItem(name, url, have, cache) {
  const host = hostOf(url);
  const mine = have.get(host);
  const saved = cache[host];
  const hit = saved?.bare ? { kind: 'data', dataUrl: saved.bare }
    : mine?.icon ? { kind: 'remote', url: iconSrc(mine) } : saved?.icon;
  const b = document.createElement('button');
  b.type = 'button';
  b.dataset.host = host;
  b.dataset.find = `${name} ${host}`.toLowerCase();
  b.className = 'pop-item' + (have.has(host) ? ' added' : '');
  b.title = have.has(host) ? `Remove ${name} from your bar` : `Add ${name}`;
  b.setAttribute('aria-pressed', String(have.has(host)));
  b.innerHTML = `<span class="pop-icon${hit ? ' full' : ''}"><img alt=""></span><span class="pop-name"></span><span class="pop-tick" aria-hidden="true"><svg viewBox="0 0 24 24" width="12" height="12"><path fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" d="M5 12.5l4.5 4.5L19 7.5"/></svg></span>`;
  b.querySelector('.pop-name').textContent = name;
  const img = b.querySelector('img');
  img.referrerPolicy = 'strict-origin-when-cross-origin';
  img.src = hit ? popSrc(hit) : `https://www.google.com/s2/favicons?domain=${host}&sz=64`;
  img.onerror = () => { img.onerror = null; img.parentElement.classList.add('full'); img.src = letterTile(name); };
  if (!popFresh(saved)) queuePopIcon(name, url, host);
  b.addEventListener('click', async () => {
    if (b.classList.contains('added')) {
      // Ticked: untick to take it off the bar.
      const p = profile();
      p.apps = p.apps.filter((a) => hostOf(a.url) !== host);
      popAnim(b, false);
      b.classList.remove('added');
      b.title = `Add ${name}`;
      b.setAttribute('aria-pressed', 'false');
      save();
      await renderDock();
      return;
    }
    const app = { id: uid(), name, url, icon: null };
    const cached = popIcons[host]?.icon;
    if (cached) await applyIcon(app, cached);
    profile().apps.push(app);
    popAnim(b, true);
    b.classList.add('added');
    b.title = `Remove ${name} from your bar`;
    b.setAttribute('aria-pressed', 'true');
    save();
    await renderDock();          // without a cached icon it's looked up in the background
  });
  return b;
}

// Adding pops the icon up; removing gives it a little squash.
function popAnim(b, added) {
  if (reducedMotion()) return;
  const icon = b.querySelector('.pop-icon');
  icon.animate(added
    ? [{ transform: 'scale(1)' }, { transform: 'scale(.82)' }, { transform: 'scale(1.12)' }, { transform: 'scale(1)' }]
    : [{ transform: 'scale(1)' }, { transform: 'scale(.86)' }, { transform: 'scale(1)' }],
  { duration: added ? 420 : 300, easing: 'cubic-bezier(.3,1.4,.5,1)' });
}

// Notes, To-do and Scripts in the add sheet: ticked when on the bar; tap to add one back or take it off.
function builtinPopItem(id) {
  const { name, icon } = BUILTIN_APPS[id];
  const b = document.createElement('button');
  b.type = 'button';
  b.dataset.find = name.toLowerCase();
  const sync = () => {
    const on = profile().apps.some((a) => a.builtin === id);
    b.className = 'pop-item builtin' + (on ? ' added' : '');
    b.title = on ? `Remove ${name} from your bar` : `Add ${name}`;
    b.setAttribute('aria-pressed', String(on));
  };
  b.innerHTML = `<span class="pop-icon full"><img alt="" src="${icon}"></span><span class="pop-name">${name}</span><span class="pop-tick" aria-hidden="true"><svg viewBox="0 0 24 24" width="12" height="12"><path fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" d="M5 12.5l4.5 4.5L19 7.5"/></svg></span>`;
  b.addEventListener('click', async () => {
    const apps = profile().apps;
    const i = apps.findIndex((a) => a.builtin === id);
    if (i >= 0) apps.splice(i, 1); else apps.push(builtinApp(id));
    popAnim(b, i < 0);
    sync();
    save();
    await renderDock();
  });
  sync();
  return b;
}

function renderWidgetCards() {
  const pick = async (type, size, card) => {
    if (!reducedMotion()) await card.animate([{ transform: 'scale(1)' }, { transform: 'scale(.96)' }, { transform: 'scale(1)' }], { duration: 200, easing: 'cubic-bezier(.3,1.4,.5,1)' }).finished.catch(() => {});
    addSheet.close();
    if (state.settings.widgetsShown === false) { state.settings.widgetsShown = true; applyWidgetsShown(); }
    widgets.add(type, size);
  };
  const env = {
    onAdd: pick,
    onDownload: downloadWidget,
    onDelete: removeDownload,
    onChange: findInSheet,
    settings: () => state.settings,
    apps: { all: () => profile().apps, icon: iconSrc },
    wallpaper: wallBg.currentSrc || wallBg.src,
  };
  $('#widgetCards').replaceChildren(...widgetGallery(env));
  $('#widgetMore').replaceChildren(downloadGallery(env));
}

/* ---------- On device / Downloadable (js/widget-store.js) ---------- */
function showWidgetSide(side) {
  const pane = addSheet.querySelector('.as-pane[data-pane="widgets"]');
  pane.dataset.side = side;
  $('#widgetSides').querySelectorAll('button').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.side === side)));
  pane.querySelector('.as-scroll').scrollTop = 0;
}
$('#widgetSides').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) showWidgetSide(b.dataset.side); });
showWidgetSide('here');

// The widgets that can be used changed: draw the pages' widgets again, and the cards if they're showing.
function widgetsChanged() {
  widgets.reset();
  if (addSheet.open && addSheet.dataset.tab === 'widgets') { renderWidgetCards(); findInSheet(); }
}
async function downloadWidget(id, btn, update = false) {
  const { name } = WIDGET_TYPES[id] || {}, label = btn.textContent;
  btn.disabled = true;
  btn.textContent = 'Downloading…';
  try {
    await getWidget(id, { update, beforePick: askForFolder });
    if (update) return location.reload();
    widgetsChanged();
  } catch (e) {
    if (e?.name !== 'AbortError') uiAlert({ title: `Couldn’t download ${name || 'this widget'}`, message: e?.message || 'Try again.' }); // AbortError: closed the folder picker
  }
  btn.disabled = false;
  btn.textContent = label;
}
onPress(downloadWidget);
async function removeDownload(id) {
  const { name } = WIDGET_TYPES[id], used = state.profiles.some((p) => p.widgets?.some((w) => w.type === id));
  if (!(await uiConfirm({
    title: `Delete ${name}?`,
    message: used ? `It’s taken off your pages too, with what’s saved in it. You can download it again, but it starts empty.` : 'You can download it again any time.',
    confirmLabel: 'Delete', danger: true,
  }))) return;
  try {
    await deleteWidget(id, { beforePick: askForFolder });
    for (const p of state.profiles) if (p.widgets) p.widgets = p.widgets.filter((w) => w.type !== id);
    if (used) save();
    widgetsChanged();
  } catch (e) {
    if (e?.name !== 'AbortError') uiAlert({ title: `Couldn’t delete ${name}`, message: e?.message || 'Try again.' });
  }
}

$('#addBtn').addEventListener('click', () => openAddSheet());

/* ============================ settings ============================ */

const sdlg = $('#settingsDialog');
const ICON = {
  layout: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v18M3 12h18M12 3l-2.5 2.5M12 3l2.5 2.5M12 21l-2.5-2.5M12 21l2.5-2.5M3 12l2.5-2.5M3 12l2.5 2.5M21 12l-2.5-2.5M21 12l-2.5 2.5"/></svg>',
  widgets: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"><rect x="4" y="4" width="7" height="7" rx="2"/><rect x="13" y="4" width="7" height="7" rx="2"/><rect x="4" y="13" width="16" height="7" rx="2"/></svg>',
  wallpaper: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3 18l6-8 4 5 2.5-3L21 18z"/><circle cx="16.5" cy="7" r="1.6"/></svg>',
  clock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="8"/><path d="M12 7.5V12l3 2"/></svg>',
  search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><circle cx="10.5" cy="10.5" r="6"/><path d="M15 15l4.5 4.5"/></svg>',
  topbar: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="3"/><path d="M3 10h18"/><path d="M14 7h.01M17.5 7h.01" stroke-width="2.4" stroke-linecap="round"/></svg>',
  bar: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"><rect x="3" y="14" width="18" height="6" rx="2.5"/><rect x="5" y="4" width="5" height="5" rx="1.5"/><rect x="14" y="4" width="5" height="5" rx="1.5"/></svg>',
  weather: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="8.5" cy="8" r="3"/><path d="M8.5 2.5v1M3 8h1M4.6 4.1l.7.7"/><path d="M8 19h9.5a3.5 3.5 0 0 0 .3-7 5 5 0 0 0-9.6 1.2A2.9 2.9 0 0 0 8 19z"/></svg>',
  modes: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="7" width="18" height="10" rx="5"/><circle cx="16" cy="12" r="3" fill="currentColor"/></svg>',
  data: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><ellipse cx="12" cy="6" rx="7" ry="2.8"/><path d="M5 6v6c0 1.5 3.1 2.8 7 2.8s7-1.3 7-2.8V6M5 12v6c0 1.5 3.1 2.8 7 2.8s7-1.3 7-2.8v-6"/></svg>',
  watch: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="12" rx="2.5"/><path d="M10 9l4 2-4 2z" fill="currentColor"/><path d="M8 20h8"/></svg>',
  date: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="5" width="16" height="15" rx="3"/><path d="M4 10h16M8.5 3v3.5M15.5 3v3.5"/></svg>',
  apps: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="4" width="6.5" height="6.5" rx="2"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="2"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="2"/><path d="M16.75 13.5v6.5M13.5 16.75H20"/></svg>',
  typing: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M5 7V5h14v2M12 5v14M9.5 19h5"/></svg>',
  remember: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4.5 12a7.5 7.5 0 1 0 2.4-5.5L4.5 8.7M4.5 4.5v4.2h4.2"/><path d="M12 8.5V12l2.5 1.5"/></svg>',
  play: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="8.5"/><path d="M10.3 8.9l4.9 3.1-4.9 3.1z" fill="currentColor"/></svg>',
};
const pct = (v) => `${v}%`;
const typeSlider = (key, label, min, max, step, format) => ({
  type: 'slider', key, label, min, max, step, format, onChange: () => applyTypeStyle(),
});

// ---- The settings, by section. Add new settings here. ----
// Advanced shows all of them, in these sections. Simple shows only the ones listed in SIMPLE below.
const SETTINGS = [
  {
    id: 'wallpaper',
    title: 'Wallpaper',
    icon: ICON.wallpaper,
    summary: () => `${modesOn() ? profile().name + ': ' : ''}${currentWallRec?.name || BUILTINS[profile().wallpaper]?.name || 'Mountains'}${state.settings.wallBlur ? ' · blurred' : ''}`,
    items: [
      {
        type: 'custom', id: 'wallGrid',
        render: (el) => { el.innerHTML = '<div class="s-hint wall-for" id="wallFor"></div><div class="wall-grid" id="wallGrid"></div>'; },
        refresh: () => { $('#wallFor').textContent = modesOn() ? `For ${profile().name} mode` : ''; renderWallGrid(); },
      },
      { type: 'custom', id: 'wallColors', render: () => {}, refresh: (el) => renderWallColors(el) },
      {
        type: 'custom',
        render: (el) => {
          // A drop-down: the name and its state; the description and buttons open below it.
          el.innerHTML = `<details class="engine-dd">
            <summary><span class="s-title">3D Wallpaper Engine</span><span class="engine-state" id="engineState"></span>
              <svg class="chev" viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M9 6l6 6-6 6"/></svg></summary>
            <div class="engine-body">
              <p class="engine-desc" id="engineSub"></p>
              <div class="engine-progress" id="engineProg" hidden><span></span></div>
              <div class="engine-btns" id="engineActions"></div>
            </div></details>`;
        },
        refresh: () => renderEngineRow(),
      },
      { type: 'slider', key: 'wallBlur', label: 'Blur', min: 0, max: 20, step: 1, format: (v) => (+v ? String(v) : 'Off'), onChange: () => applyTypeStyle() },
    ],
  },
  {
    id: 'clock',
    title: 'Clock',
    icon: ICON.clock,
    summary: () => (state.settings.clockMini ? 'Small, in the top bar' : `At ${currentClockTop()}% · ${state.settings.clockScale}% size`) + ` · ${state.settings.clock24 ? '24' : '12'}-hour`,
    items: [
      {
        type: 'segment', key: 'clockMini', label: 'Style',
        options: [{ value: false, label: 'Large' }, { value: true, label: 'Small' }],
        onChange: () => applyTypeStyle(),
      },
      {
        type: 'slider', id: 'clockTop', label: 'Position', hint: 'Saved with this wallpaper, along with the rest of the clock', min: 2, max: 40, step: 0.5, format: pct,
        get: currentClockTop, set: setClockTop, off: () => !!state.settings.clockMini,
      },
      { ...typeSlider('clockScale', 'Size', 50, 150, 1, pct), off: () => !!state.settings.clockMini },
      { type: 'custom', render: renderClockColors, refresh: (el) => { if (!el.contains(document.activeElement)) renderClockColors(el); } },
      {
        type: 'segment', key: 'clock24', label: 'Time',
        options: [{ value: false, label: '12-hour' }, { value: true, label: '24-hour' }],
        onChange: (v) => { setClock24(v); lastMinute = ''; widgets.reset(); },
      },
      {
        type: 'toggle', id: 'showDate', label: 'Show date',
        get: () => state.settings.showDate !== false, set: (v) => { state.settings.showDate = v; save(); }, onChange: () => applyTypeStyle(),
      },
      {
        type: 'group', label: 'Weight and fade',
        items: [
          { ...typeSlider('clockWeight', 'Weight', 200, 700, 1), off: () => !!state.settings.clockMini },
          {
            type: 'slider', label: 'Fade', hint: 'Fades out toward the bottom, into the scene', min: 0, max: 100, step: 5, format: (v) => (+v ? v + '%' : 'Off'),
            get: () => state.settings.clockFade ?? 0, set: (v) => { state.settings.clockFade = +v; applyClockColor(); save(); },
            off: () => !!state.settings.clockMini,
          },
        ],
      },
      { type: 'buttons', buttons: [{ label: 'Edit on screen', onClick: () => startLayoutEdit() }, { label: 'Reset clock', onClick: resetClock }] },
    ],
  },
  {
    id: 'search',
    title: 'Search',
    icon: ICON.search,
    summary: () => (!searchShown() ? (modesOn() ? `Off in ${profile().name}` : 'Off') : `${(ENGINES.find((e) => e.id === state.settings.searchEngine) || ENGINES[0]).name}${state.settings.searchApps === false ? '' : ' · finds your apps too'}`),
    items: [
      {
        type: 'toggle', id: 'showSearch', label: 'Show search',
        hint: () => (modesOn() ? `For ${profile().name} mode` : ''),
        get: () => searchShown(), set: (v) => { profile().showSearch = v; save(); },
        onChange: () => applySearchOn(),
      },
      {
        type: 'custom', id: 'searchWith', when: () => searchShown(),
        render: (el) => { el.innerHTML = '<div class="s-label"><div class="s-title">Search with</div></div><select class="s-select" id="engineSelect"></select>'; el.querySelector('select').addEventListener('change', (e) => { state.settings.searchEngine = e.target.value; save(); searchUI.refresh(); settingsUI.refresh(); }); },
        refresh: () => {
          const sel = $('#engineSelect');
          if (!sel.options.length) for (const e of ENGINES) sel.add(new Option(e.name, e.id));
          sel.value = state.settings.searchEngine || 'google';
        },
      },
      {
        type: 'segment', id: 'searchOpenIn', label: 'Open in', when: () => searchShown(),
        options: [{ value: false, label: 'Same tab' }, { value: true, label: 'New tab' }],
        get: () => !!state.settings.searchNewTab, set: (v) => { state.settings.searchNewTab = v; save(); },
      },
      {
        type: 'segment', key: 'typeFirst', label: 'Type in', when: () => searchShown(),
        hint: 'On new tabs',
        options: [{ value: false, label: 'Address bar' }, { value: true, label: 'Search bar' }],
        onChange: () => syncTypeFirst(),
      },
      {
        type: 'picker', label: 'Extras', when: () => searchShown(),
        options: [
          {
            label: 'Find my apps', icon: ICON.apps, hint: 'Shows your apps that match as you type',
            get: () => state.settings.searchApps !== false, set: (v) => { state.settings.searchApps = v; save(); }, onChange: () => searchUI.refresh(),
          },
          {
            label: 'Type anywhere', icon: ICON.typing, hint: 'Typing on the page jumps into search. / always works',
            get: () => state.settings.searchAnywhere !== false, set: (v) => { state.settings.searchAnywhere = v; save(); },
          },
          {
            label: 'Remember last', icon: ICON.remember, hint: 'The service you pick in the search bar is used next time too',
            get: () => state.settings.searchRemember !== false, set: (v) => { state.settings.searchRemember = v; save(); },
          },
        ],
      },
    ],
  },
  {
    id: 'topbar',
    title: 'Top bar',
    icon: ICON.topbar,
    summary: () => topShown().map((b) => b.name).concat(state.settings.minimalUI ? 'Minimal look' : []).join(', ') || 'No buttons',
    items: [
      {
        type: 'buttons', id: 'topButtons', label: 'Buttons',
        hint: () => TOP_BUTTONS.filter((b) => state.settings[b.setting]).map((b) => b.name).join(', ') || 'None',
        buttons: [{ label: 'Edit', onClick: () => { closeSettings(); topbarEditor.open(); } }],
      },
      ...TOP_CONTROLS.map((c) => ({
        type: 'segment', key: c.setting, label: `${c.name} button`,
        options: [{ value: false, label: 'App bar' }, { value: true, label: 'Top bar' }],
        onChange: () => topChanged(),
      })),
      // With its button hidden, what the button does is still reachable here.
      {
        type: 'picker', id: 'hiddenButtons', label: 'Hidden buttons',
        when: () => TOP_BUTTONS.some((b) => b.id !== 'gapps' && state.settings[b.setting] === false),
        options: [
          { key: 'widgetsShown', label: 'Widgets', icon: ICON.widgets, hint: 'Shows or hides all your widgets', when: () => state.settings.widgetsButton === false, onChange: () => applyWidgetsShown() },
          { key: 'night', label: 'Night mode', icon: () => $('#nightBtn').innerHTML, hint: 'Dims the wallpaper', when: () => state.settings.nightButton === false, onChange: () => applyNight() },
          { label: `Open ${TABS_NAME}`, icon: () => $('#tabsBtn').innerHTML, when: () => state.settings.tabsButton === false, action: () => { closeSettings(); setPanel(true); } },
        ],
      },
      {
        type: 'toggle', key: 'minimalUI', label: 'Minimal look',
        hint: 'Hides the top bar until you point at it',
        onChange: () => { applyTypeStyle(); settingsUI.refresh(); },
      },
      {
        type: 'toggle', key: 'editButton', label: 'Edit button',
        hint: 'In the bottom corner: move, resize, add or remove anything on the page',
        onChange: () => applyTypeStyle(),
      },
      {
        type: 'toggle', key: 'laterMenu', label: 'Right-click to save pages',
        hint: `On any website. They go to ${TABS_NAME}`,
      },
    ],
  },
  {
    id: 'layout',
    title: 'Layout',
    icon: ICON.layout,
    summary: () => {
      const st = state.settings;
      const where = (a) => ({ left: 'left', right: 'right', free: 'moved' }[a] || 'centre');
      const search = st.searchPlace === 'own' ? 'search on its own' : `search ${st.searchPlace === 'below' ? 'below' : 'above'} the bar`;
      return `Bar ${where(st.dockAlign)} · ${search}`;
    },
    items: [
      {
        type: 'buttons', wide: true,
        buttons: [
          { label: 'Edit on screen', kind: 'primary', onClick: () => startLayoutEdit() },
          { label: 'Reset', onClick: () => resetLayout() },
        ],
      },
      {
        type: 'custom',
        render: (el) => { el.innerHTML = '<div class="s-hint">Drag anything on the page, and pull a corner to resize. Shortcut: <kbd>Alt</kbd> <kbd>E</kbd>. Or set them here:</div>'; },
      },
      {
        type: 'slider', key: 'dockPos', label: 'Bar height', min: 2, max: 80, step: 1, format: pct,
        hint: 'How far up the screen the app bar sits',
        onChange: () => { applyTypeStyle(); dockMoved(); },
      },
      {
        type: 'segment', label: 'Bar side',
        options: [{ value: 'left', label: 'Left' }, { value: 'center', label: 'Centre' }, { value: 'right', label: 'Right' }],
        get: () => state.settings.dockAlign, set: (v) => { state.settings.dockAlign = v; save(); },
        onChange: () => { applyTypeStyle(); dockMoved(); },
      },
      {
        type: 'segment', label: 'Search', when: () => state.settings.searchOn !== false,
        hint: () => (state.settings.searchPlace === 'own' ? 'Moves on its own' : 'Moves with the app bar'),
        options: [{ value: 'above', label: 'Above' }, { value: 'below', label: 'Below' }, { value: 'own', label: 'Own spot' }],
        get: () => state.settings.searchPlace, set: (v) => { state.settings.searchPlace = v; save(); },
        onChange: () => { applyTypeStyle(); dockMoved(); settingsUI.refresh(); },
      },
      {
        type: 'slider', key: 'searchPos', label: 'Search height', min: 2, max: 85, step: 1, format: pct,
        when: () => state.settings.searchPlace === 'own' && state.settings.searchOn !== false,
        onChange: () => applyTypeStyle(),
      },
      {
        type: 'segment', label: 'Search side',
        when: () => state.settings.searchPlace === 'own' && state.settings.searchOn !== false,
        options: [{ value: 'left', label: 'Left' }, { value: 'center', label: 'Centre' }, { value: 'right', label: 'Right' }],
        get: () => state.settings.searchAlign, set: (v) => { state.settings.searchAlign = v; save(); },
        onChange: () => applyTypeStyle(),
      },
    ],
  },
  {
    id: 'appbar',
    title: 'App bar',
    icon: ICON.bar,
    summary: () => `${state.settings.barStyle === 'drawer' ? 'Drawer' : 'Bar'} · ${state.settings.barCount} apps · ${state.settings.barScale}% size`,
    items: [
      {
        type: 'segment', key: 'barStyle', label: 'Style',
        hint: () => (state.settings.barStyle === 'drawer' ? 'The arrow opens the rest' : 'Scroll sideways for more'),
        options: [{ value: 'bar', label: 'Bar' }, { value: 'drawer', label: 'Drawer' }],
        onChange: () => renderDock(),
      },
      { type: 'slider', key: 'barCount', label: 'Apps shown', min: 3, max: 16, step: 1, onChange: () => renderDock() },
      { type: 'slider', key: 'barScale', label: 'Size', min: 70, max: 150, step: 1, format: pct, onChange: () => applyTypeStyle() },
      {
        type: 'segment', id: 'appsOpenIn', label: 'Open in',
        options: [{ value: false, label: 'Same tab' }, { value: true, label: 'New tab' }],
        get: () => !!state.settings.appsNewTab, set: (v) => { state.settings.appsNewTab = v; save(); }, onChange: () => renderDock(),
      },
      {
        type: 'group', label: 'App icons',
        items: [
          {
            type: 'text', key: 'brandfetchId', label: 'Brandfetch client ID',
            placeholder: 'Optional',
            hint: 'Extra icon source. Free ID at developers.brandfetch.com',
            onChange: () => {
              for (const p of state.profiles) for (const a of p.apps) { delete a.bfTriedAt; delete a.bfMissAt; }
              renderDock();
            },
          },
          {
            type: 'buttons', label: 'Refresh', hint: 'Find every icon again',
            buttons: [{
              label: 'Refresh icons',
              onClick: (btn) => {
                for (const a of profile().apps) { if (a.icon?.source === 'custom') continue; delete a.bfMissAt; queueIcon(a); }
                btn.textContent = 'Refreshing…';
                setTimeout(() => { btn.textContent = 'Refresh icons'; }, 1500);
              },
            }],
          },
        ],
      },
    ],
  },
  {
    id: 'widgets',
    title: 'Widgets and Keep watching',
    icon: ICON.widgets,
    summary: () => {
      if (!watchShown()) return modesOn() ? `Keep watching off in ${profile().name}` : 'Keep watching off';
      const on = WATCH_SERVICES.filter((svc) => state.settings[svc.setting] !== false).map((svc) => svc.name);
      return on.length ? on.join(', ') : 'Keep watching off';
    },
    items: [
      {
        type: 'segment', id: 'widgetsPlace', label: 'Place widgets',
        options: [{ value: false, label: 'On a grid' }, { value: true, label: 'Freely' }],
        get: () => !!state.settings.widgetsFree, set: placeWidgets, onChange: () => widgets.render(),
      },
      {
        type: 'buttons', id: 'calendarLink', label: 'Your calendar',
        hint: () => (hasLink() ? 'Connected. All your calendar widgets use it' : 'Connect it once for all your calendar widgets'),
        buttons: [{ label: () => (hasLink() ? 'Manage' : 'Connect'), onClick: () => openCalendar() }],
      },
      {
        type: 'toggle', id: 'showWatch', label: 'Show Keep watching',
        hint: () => (modesOn() ? `For ${profile().name} mode` : 'Pick up shows where you left off'),
        get: () => watchShown(),
        set: (v) => {
          // Keep watching takes room from the bottom of the widget area: refuse while widgets fill it.
          if (v && !roomForWatch()) {
            uiAlert({ title: 'No room for Keep watching', message: 'Your widgets fill the space Keep watching needs. Remove some widgets to turn on Keep watching.' });
            return;
          }
          profile().showWatch = v; save();
        },
        onChange: () => renderContinue(),
      },
      {
        type: 'picker', label: 'Keep watching from', when: () => watchShown(),
        options: WATCH_SERVICES.map((svc) => ({
          key: svc.setting, label: svc.name, icon: ICON.play, color: svc.color,
          hint: {
            prime: 'Your last show with time left',
            netflix: 'Artwork appears once you’ve browsed Netflix in this browser',
            hotstar: 'Best effort: JioHotstar’s pages change often',
          }[svc.id],
          onChange: async (on) => { if (!on) await store.remove(watchKey(svc.id)); renderContinue(); },
        })),
      },
    ],
  },
  {
    id: 'weather',
    title: 'Weather',
    icon: ICON.weather,
    summary: () => (state.settings.weatherOn
      ? `${state.settings.weatherUnit === 'fahrenheit' ? '°F' : '°C'} · ${locName() || 'No location set'}`
      : 'Off'),
    items: [
      { type: 'toggle', key: 'weatherOn', label: 'Show weather', hint: () => (state.settings.weatherOn && !state.settings.weatherLoc ? 'Choose a location below to see it' : 'Next to the date'), onChange: () => { refreshWeather(true); settingsUI.refresh(); } },
      {
        type: 'segment', key: 'weatherUnit', label: 'Units',
        options: [{ value: 'celsius', label: '°C' }, { value: 'fahrenheit', label: '°F' }],
        onChange: () => refreshWeather(true),
      },
      { type: 'custom', id: 'weatherLoc', render: renderLocationRow, refresh: refreshLocationRow },
    ],
  },
  {
    id: 'modes',
    title: 'Modes',
    icon: ICON.modes,
    summary: () => {
      if (!modesOn()) return 'One mode';
      const n = state.profiles.length;
      return `${n} modes · ${state.settings.splitModes ? 'separate setups' : 'shared setup'}`;
    },
    items: [
      {
        type: 'toggle', key: 'modesOn', label: 'Modes',
        hint: () => (modesOn() ? 'Switch between them at the top left' : `Only ${profile().name}`),
        onChange: () => { renderProfiles(); syncAdvanced(); renderContinue(); applyWallpaper(); },
      },
      {
        type: 'custom', when: modesOn,
        render: (el) => { el.innerHTML = '<div class="s-label"><div class="s-title">Extra modes</div><div class="s-hint">Up to 5, each with its own apps, wallpaper and widgets</div></div><div class="mode-list" id="modeList"></div>'; },
        refresh: renderModeList,
      },
      {
        type: 'toggle', label: 'Separate setups', when: modesOn,
        hint: 'Each mode keeps its own settings',
        get: () => !!state.settings.splitModes,
        set: (v) => { setSplitModes(v); syncAdvanced(); },
      },
    ],
  },
  {
    id: 'planner',
    title: 'Planner',
    icon: ICON.date,
    summary: () => (plannerShown() ? 'Shown' : 'Hidden'),
    items: [
      { type: 'toggle', id: 'plannerShow', label: 'Show planner', hint: () => (plannerShown() || modesOn() ? 'The button beside your modes' : 'This turns on Modes too'), get: plannerShown, set: showPlannerBtn },
      { type: 'buttons', label: 'Planner settings', hint: 'Pages, look, reminders and more', when: plannerShown, buttons: [{ label: 'Open', onClick: () => { setPlanner(true); planner.go('settings'); } }] },
    ],
  },
  {
    id: 'data',
    title: 'Backup and updates',
    icon: ICON.data,
    summary: () => `BetterTab ${appVersion}${updateFound ? ` · ${updateFound.version} is out` : ''}`,
    items: [
      {
        type: 'buttons', label: 'Backup file', hint: 'Apps, modes and settings (not wallpapers)',
        buttons: [
          { label: 'Export', onClick: exportBackup },
          { label: 'Import', file: true, accept: 'application/json', onFile: importBackup },
        ],
      },
      {
        type: 'toggle', key: 'updateCheck', label: 'Update alerts',
        hint: 'Checks GitHub once a day',
        onChange: (v) => { if (v) showUpdate(); else hideUpdate(); },
      },
      {
        type: 'buttons', label: 'Updates', hint: () => updateHint,
        buttons: [
          { label: 'Check now', onClick: async () => {
            updateHint = 'Checking…'; settingsUI.refresh();
            try {
              updateFound = await checkForUpdate({ force: true, ignoreDismissed: true });
              updateHint = updateFound ? `BetterTab ${updateFound.version} is out` : `You have the latest version (${appVersion})`;
              if (updateFound) showUpdate({ again: true });
            } catch { updateHint = 'Couldn’t reach GitHub. Try again later.'; }
            settingsUI.refresh();
          } },
          { label: 'Releases', onClick: () => window.open(`https://github.com/${REPO}/releases`, '_blank', 'noopener') },
        ],
      },
      {
        type: 'buttons', label: 'Install here', when: () => canUpdateInPlace(),
        hint: () => (updateFolder ? `Updates install into your “${updateFolder}” folder. Update now installs the latest version from GitHub.` : 'Update now installs the latest version from GitHub. The first time, it asks for the folder BetterTab is installed in.'),
        buttons: [
          { label: 'Update now', kind: 'primary', onClick: async () => {
            try { updateFound = await checkForUpdate({ force: true, ignoreDismissed: true }); } catch { updateFound = null; }
            if (!updateFound) { updateHint = `You have the latest version (${appVersion})`; settingsUI.refresh(); return; }
            showUpdate({ again: true });
            await runUpdate(updateFound, $('#updNote'), null);
          } },
          { label: 'Forget folder', onClick: async () => { await forgetFolder(); updateFolder = ''; settingsUI.refresh(); } },
        ],
      },
      {
        type: 'buttons', label: 'Start over', hint: 'Apps, modes, widgets, notes, tasks, wallpapers and settings',
        buttons: [{ label: 'Reset everything', kind: 'danger-ghost', onClick: resetEverything }],
      },
    ],
  },
];

// ---- Simple: the everyday settings, on one page with nothing to open ----
// Each entry is a setting's `id` (or its `key`) from SETTINGS above, which is the same row in both
// views, or a row of its own that only Simple has. `when` on a section or an entry hides it in Simple only.
const SIMPLE = [
  { title: 'Wallpaper', items: ['wallGrid'] },
  {
    title: 'Show on your page',
    items: [{
      type: 'picker',
      // `use`: the switch it stands for, from SETTINGS
      options: [
        { use: 'showDate', label: 'Date', icon: ICON.date },
        { use: 'weatherOn', label: 'Weather', icon: ICON.weather },
        { use: 'showSearch', label: 'Search', icon: ICON.search },
        { key: 'widgetsShown', label: 'Widgets', icon: ICON.widgets, onChange: () => applyWidgetsShown() },
        { use: 'showWatch', label: 'Keep watching', icon: ICON.watch },
        { use: 'modesOn', label: 'Modes', icon: ICON.modes },
      ],
    }],
  },
  { title: 'Weather', when: () => state.settings.weatherOn, items: ['weatherLoc', 'weatherUnit'] },
  { title: 'Calendar', items: ['calendarLink'] },
  { title: 'Planner', items: ['plannerShow'] },
  { title: 'App bar', items: ['barCount', 'barScale', 'barStyle', 'appsOpenIn'] },
  { title: 'Clock', items: ['clockMini', 'clockScale', 'clockTop', 'clock24'] },
  { title: 'Top bar', items: ['topButtons', 'hiddenButtons', 'topAdd', 'topSettings', 'editButton', 'minimalUI'] },
  { title: 'Search', when: () => searchShown(), items: ['searchWith', 'searchOpenIn', 'typeFirst'] },
];

let settingsUI = { refresh() {}, setSimple() {} };

const topShown = () => topInOrder().filter((b) => state.settings[b.setting]);
/** Show what's in the top bar now; the app bar glides if Add or Settings moved in or out of it. */
function topChanged() {
  const fromW = dock.getBoundingClientRect().width;
  applyTypeStyle();
  glideDockWidth(fromW);
}
const topbarEditor = createTopbarEditor({
  items: TOP_BUTTONS,
  fixed: TOP_CONTROLS,
  isOn: (b) => !!state.settings[b.setting],
  set: (b, on) => { state.settings[b.setting] = on; save(); topChanged(); settingsUI.refresh(); },
  onOrder: (ids) => {
    state.settings.topOrder = reorderSome(topInOrder().map((b) => b.id), ids);
    save(); placeControls(); settingsUI.refresh();
  },
  onToggle: () => fitTopbar(),
});

function setClockTop(v) {
  applyClockTop(v);
  const p = profile();
  const id = wallKey(p);
  p.wallClocks = { ...p.wallClocks, [id]: { ...p.wallClocks?.[id], top: v } };
  save();
}

/** Settings → Clock → Reset: everything in the section back to how it starts, for this mode.
    Position and fade go back to what the current wallpaper comes with. */
async function resetClock() {
  if (!(await uiConfirm({ title: 'Reset the clock?', message: 'Position, size, weight, fade, colour, 12 or 24-hour time, date and small clock go back to how they started.', confirmLabel: 'Reset' }))) return;
  const st = state.settings, p = profile();
  const id = wallKey(p);
  for (const k of ['clockScale', 'clockWeight', 'clockColor', 'clockCustom', 'clockMini', 'clock24', 'clockDX']) st[k] = DEFAULT_SETTINGS[k];
  delete st.showDate;
  st.clockFade = BUILTINS[id]?.clockFade ?? currentWallRec?.clockFade ?? 0;
  if (p.wallClocks?.[id]) delete p.wallClocks[id].top;
  stashClock();
  setClock24(st.clock24); lastMinute = '';
  applyTypeStyle(); applyClockTop();
  save(); widgets.reset(); settingsUI.refresh();
}

async function exportBackup() {
  const all = await store.getAll();
  for (const k of Object.keys(all)) if (/^(pinterest|gitlab|jira|gacc|upd|github|watch|meet|cal|wg):/.test(k) || k === POP_KEY) delete all[k]; // sign-ins, caches and watch history stay on this computer
  // The calendar link (cal:link, or on a widget from before it was shared) is a secret address: anyone with it
  // can read the calendar. It stays on this computer too. A restore on another computer asks to connect again.
  // A GitHub token belongs in github:auth, never on the widget. Drop it if one was ever saved there.
  for (const p of all.state?.profiles || []) {
    for (const w of p.widgets || []) {
      if ((w.type === 'agenda' || w.type === 'meeting') && w.data?.url) { w.data = { ...w.data }; delete w.data.url; }
      if (w.type === 'ghrepo' && w.data?.token) { w.data = { ...w.data }; delete w.data.token; }
    }
  }
  const blob = new Blob([JSON.stringify({ betterTab: 1, ...all }, null, 1)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'bettertab-backup.json';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
async function resetEverything() {
  if (!(await uiConfirm({
    title: 'Reset everything?',
    message: 'BetterTab goes back to brand new. Apps, modes, widgets, notes, tasks, planner, journal, boards, content, scripts, money, saved pages, wallpapers and settings are removed. This can’t be undone.',
    confirmLabel: 'Reset everything',
    danger: true,
  }))) return;
  clearTimeout(saveTimer);
  selfWrite = true;
  await store.clear();
  await clearWallpapers().catch(() => {});
  await removeEngine().catch(() => {});
  location.reload();
}
/**
 * What a backup may restore, checked before anything is saved. Only these come in: the
 * main state (apps, modes, widgets, settings), notes, to-do tasks, the planner's events, habits, goals, journal, content, scripts, money and boards with their pictures, Google apps favourites, pages saved for later, and app icons. Everything else in the file
 * (update records, sign-ins, caches) is ignored: those belong to this computer only, and a file
 * from someone else must never be able to set them (e.g. where Update now downloads from).
 * Throws when the file isn't a usable backup, so a broken file can't leave the new tab blank.
 */
function checkBackup(data) {
  const obj = (v) => v && typeof v === 'object' && !Array.isArray(v);
  if (!obj(data) || !obj(data.state)) throw new Error('not a backup');
  const st = data.state;
  if (!Array.isArray(st.profiles) || !st.profiles.length || st.profiles.length > 20) throw new Error('no modes');
  for (const p of st.profiles) {
    if (!obj(p) || typeof p.id !== 'string' || !p.id || p.id.length > 60) throw new Error('bad mode');
    if (p.apps != null && !Array.isArray(p.apps)) throw new Error('bad apps');
    if (p.widgets != null && !Array.isArray(p.widgets)) throw new Error('bad widgets');
    p.apps = (p.apps || []).filter((a) => obj(a) && typeof a.id === 'string' && (isBuiltin(a) || isSafeUrl(a.url)));
    for (const a of p.apps) if (isBuiltin(a)) a.url = BUILTIN_APPS[a.builtin].url;
    // Unknown widget types are skipped so the rest of the backup still imports.
    p.widgets = (p.widgets || []).filter((w) => obj(w) && typeof w.id === 'string' && typeof w.type === 'string' && isKnownWidget(w.type));
    if (typeof p.name !== 'string') p.name = p.id;
  }
  if (st.settings != null && !obj(st.settings)) throw new Error('bad settings');
  if (!st.profiles.some((p) => p.id === st.activeProfile)) st.activeProfile = st.profiles[0].id;
  const out = { state: st };
  if (obj(data.notes) && Array.isArray(data.notes.list)) {
    out.notes = { ...data.notes, list: data.notes.list.filter((n) => obj(n) && typeof n.id === 'string') };
  }
  // Reminders need this browser's permission, so they're switched on here, not by a file.
  if (obj(data[TODO_KEY])) out[TODO_KEY] = { ...cleanTodos(data[TODO_KEY]), remind: false };
  if (obj(data[PLAN_KEY])) out[PLAN_KEY] = { ...cleanPlan(data[PLAN_KEY]), remind: null };
  if (obj(data[JOURNAL_KEY])) out[JOURNAL_KEY] = cleanJournal(data[JOURNAL_KEY]);
  if (obj(data[BOARDS_KEY])) out[BOARDS_KEY] = cleanBoards(data[BOARDS_KEY]);
  if (obj(data[CONTENT_KEY])) out[CONTENT_KEY] = cleanContent(data[CONTENT_KEY]);
  if (obj(data[SCRIPTS_KEY])) out[SCRIPTS_KEY] = cleanScripts(data[SCRIPTS_KEY]);
  if (obj(data[MONEY_KEY])) out[MONEY_KEY] = cleanMoney(data[MONEY_KEY]);
  const favs = data['gapps:favs'];
  if (Array.isArray(favs)) out['gapps:favs'] = favs.filter((n) => typeof n === 'string').slice(0, 100);
  if (Array.isArray(data[LATER_KEY])) out[LATER_KEY] = cleanLater(data[LATER_KEY]);
  for (const [k, v] of Object.entries(data)) {
    if (/^icon:[\w-]{1,60}$/.test(k) && typeof v === 'string' && v.startsWith('data:image/') && v.length < 3e6) out[k] = v;
    if (PIC_KEY.test(k) && typeof v === 'string' && /^data:image\/[\w.+-]+;base64,[\w+/=]*$/.test(v) && v.length < 2e7) out[k] = v;
  }
  return out;
}

async function importBackup(file) {
  let data;
  try {
    data = checkBackup(JSON.parse(await file.text()));
  } catch {
    uiAlert({ title: 'Can’t import this file', message: 'That file isn’t a backup from this new tab page, or it’s damaged. Choose a file made with Export.' });
    return;
  }
  await store.set(data);
  location.reload();
}

let settingsMade = false;
/** Built when it's first needed, not on every new tab. */
function initSettings() {
  if (settingsMade || !state) return;
  settingsMade = true;
  settingsUI = buildSettings($('#settingsBody'), SETTINGS, {
    settings: () => state.settings,
    save,
    openSections: () => [],
    setOpenSections: () => {},
    simple: SIMPLE,
    isSimple: () => !state.settings.showAdvanced,
  });
  syncAdvanced();
}
function syncAdvanced() {
  const adv = !!state.settings.showAdvanced;
  for (const b of $('#settingsView').children) b.setAttribute('aria-checked', String((b.dataset.view === 'advanced') === adv));
  settingsUI.setSimple(!adv);
  // With separate setups, show which mode's settings are being edited.
  const chip = $('#spMode');
  chip.hidden = !state.settings.splitModes || !modesOn();
  chip.textContent = `${profile().name} mode`;
}
function showSettingsView(view) {
  state.settings.showAdvanced = view === 'advanced';
  save(); syncAdvanced();
  $('#settingsBody').scrollTop = 0;
}
$('#settingsView').addEventListener('click', (e) => { const b = e.target.closest('[data-view]'); if (b) showSettingsView(b.dataset.view); });

/* open / close: slides in from the right, slides back out; outside click closes */
function openSettings() {
  if (sdlg.open) { sdlg.classList.add('in'); return; } // also catches it while it's sliding out
  setDrawer(false);
  initSettings();
  settingsUI.refresh();
  sdlg.show();
  requestAnimationFrame(() => requestAnimationFrame(() => sdlg.classList.add('in')));
}
function closeSettings() {
  if (!sdlg.open || !sdlg.classList.contains('in')) return;
  sdlg.classList.remove('in');
  const done = () => { if (!sdlg.classList.contains('in')) sdlg.close(); };
  sdlg.addEventListener('transitionend', done, { once: true });
  setTimeout(done, 480);
}
/** Settings, with the wallpapers in view: they're first in Simple, and a section to open in Advanced. */
function openWallpapers() {
  openSettings();
  const sec = $('.s-section[data-id="wallpaper"]', sdlg);
  if (state.settings.showAdvanced && !sec.classList.contains('open')) $('.s-head', sec).click();
  $('#settingsBody').scrollTop = 0;
}
initPageMenu([
  { label: 'Add app', icon: ICON.apps, run: () => openAddSheet('apps') },
  { label: 'Add widget', icon: ICON.widgets, run: () => openAddSheet('widgets') },
  { label: 'Change wallpaper', icon: ICON.wallpaper, run: openWallpapers },
  null,
  { label: 'Settings', icon: () => $('#settingsBtn svg').outerHTML, run: openSettings },
]);
// The pencil in the corner turns edit mode on and off (js/layout-edit.js).
$('#editBtn').addEventListener('click', () => (isEditing() ? stopLayoutEdit() : startLayoutEdit()));

/* ---------- edit mode: undo ---------- */
// What can be undone is where things are, how big they are, and which ones are there. What's in a widget
// isn't part of it, so undoing never takes back something written or loaded since.
const LAYOUT_KEYS = ['dockPos', 'dockAlign', 'dockX', 'barScale', 'searchPlace', 'searchPos', 'searchAlign', 'searchX', 'searchScale', 'clockDX', 'clockScale'];
const EDIT_KEYS = [...LAYOUT_KEYS, 'topOrder', ...[...TOP_BUTTONS, ...TOP_CONTROLS].map((b) => b.setting)];
const SPOT_KEYS = ['x', 'y', 'gx', 'gy', 'size', 'sz', 'free', 'dock', 'in'];
const UNDO_MAX = 50;
let editSteps = [], editNow = null, editTimer = 0;
const goneApps = new Set(); // removed while editing: their icons are kept until it's over, for Undo
function editShot() {
  const p = profile(), id = wallKey(p);
  const shot = {
    of: `${p.id}|${id}|${gridKind()}`,
    settings: structuredClone(Object.fromEntries(EDIT_KEYS.map((k) => [k, state.settings[k]]))),
    top: p.wallClocks?.[id]?.top,
    apps: [...p.apps],
    widgets: (p.widgets || []).map((w) => ({ w, at: structuredClone(Object.fromEntries(SPOT_KEYS.filter((k) => w[k] !== undefined).map((k) => [k, w[k]]))) })),
  };
  shot.sign = JSON.stringify([shot.settings, shot.top, shot.apps.map((a) => a.id), shot.widgets.map(({ w, at }) => [w.id, at])]);
  return shot;
}
const gridKind = () => (state.settings.widgetsFree ? 'free' : 'grid');
/** Something was saved while editing. One change can save a few times, so they're counted as one. */
function noteEdit() {
  clearTimeout(editTimer);
  editTimer = setTimeout(takeEdit, 150);
}
function takeEdit() {
  clearTimeout(editTimer);
  if (!isEditing() || isDragging()) return;
  const shot = editShot();
  if (!editNow || shot.of !== editNow.of) editSteps = []; // another mode or wallpaper: nothing to go back to
  else if (shot.sign !== editNow.sign) editSteps = [...editSteps, editNow].slice(-UNDO_MAX);
  editNow = shot;
  setUndo(editSteps.length > 0);
}
function resetEdits() { editSteps = []; editNow = null; takeEdit(); }
function restoreEdit(shot) {
  const p = profile(), id = wallKey(p);
  Object.assign(state.settings, structuredClone(shot.settings));
  if (shot.top != null) p.wallClocks = { ...p.wallClocks, [id]: { ...p.wallClocks?.[id], top: shot.top } };
  else if (p.wallClocks?.[id]) delete p.wallClocks[id].top;
  p.apps = [...shot.apps];
  p.widgets = shot.widgets.map(({ w, at }) => {
    for (const k of SPOT_KEYS) if (k in at) w[k] = structuredClone(at[k]); else delete w[k];
    return w;
  });
  applyClockTop(); applyTypeStyle(); topbarEditor.refresh();
  renderDock(); widgets.reset(); dockMoved();
  save(); settingsUI.refresh();
}
function undoEdit() {
  takeEdit();
  const shot = editSteps.pop();
  if (!shot) return;
  editNow = shot;
  restoreEdit(shot);
  setUndo(editSteps.length > 0);
}
/** Settings, at the section about one part of the page. */
function openSection(id, title) {
  openSettings();
  let sec = null;
  if (state.settings.showAdvanced) {
    sec = $(`.s-section[data-id="${id}"]`, sdlg);
    if (sec && !sec.classList.contains('open')) $('.s-head', sec).click();
  } else sec = [...sdlg.querySelectorAll('.s-card')].find((x) => $('.s-card-title', x).textContent === title);
  sec?.scrollIntoView({ block: 'start' });
}
// In edit mode a press on an app opens its name, link and icon; its − takes it out.
dock.addEventListener('click', (e) => {
  const t = isEditing() && e.target.closest('.tile[data-id]');
  if (!t) return;
  e.preventDefault();
  e.stopPropagation();
  const app = findApp(t.dataset.id);
  if (app) (e.target.closest('.tile-x') ? removeApp : openEditor)(app);
}, true);
dock.addEventListener('auxclick', (e) => { if (isEditing() && e.target.closest('.tile[data-id]')) e.preventDefault(); }, true);
function tileX() {
  const x = document.createElement('span');
  x.className = 'tile-x';
  x.title = 'Remove';
  return x;
}
function editChanged(on) {
  const b = $('#editBtn');
  b.setAttribute('aria-pressed', String(on));
  b.title = on ? 'Done' : 'Edit';
  b.setAttribute('aria-label', on ? 'Done editing' : 'Edit this page');
  for (const t of dock.querySelectorAll('.tile[data-id]')) if (on) t.append(tileX()); else t.querySelector('.tile-x')?.remove();
  if (on) { topbarEditor.open({ inline: true }); resetEdits(); return; }
  topbarEditor.close();
  clearTimeout(editTimer);
  editSteps = []; editNow = null;
  const kept = new Set(state.profiles.flatMap((p) => p.apps.map((a) => a.id)));
  for (const id of goneApps) if (!kept.has(id)) dropIcon(id);
  goneApps.clear();
  placeEditBtn();
}
$('#settingsBtn').addEventListener('pointerenter', () => { if (pageShown) initSettings(); }, { passive: true });
$('#settingsBtn').addEventListener('click', () => (sdlg.open && sdlg.classList.contains('in') ? closeSettings() : openSettings()));
$('#settingsClose').addEventListener('click', closeSettings);
document.addEventListener('pointerdown', (e) => {
  if (!sdlg.open) return;
  const t = e.target;
  if (sdlg.contains(t) || t.closest('#settingsBtn') || t.closest('dialog[open]:not(#settingsDialog)') || t.closest('#menu')) return;
  if (!$('#engineOverlay').hidden) return;
  closeSettings();
});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && sdlg.open && !document.querySelector('dialog[open]:not(#settingsDialog)')) closeSettings(); });

function renderModeList() {
  const box = $('#modeList');
  if (!box) return;
  box.innerHTML = '';
  for (const p of state.profiles.filter((x) => !modeMeta(x.id))) {
    const row = document.createElement('div');
    row.className = 'mode-row';
    const input = document.createElement('input');
    input.type = 'text'; input.className = 's-input'; input.maxLength = 16; input.value = p.name;
    input.setAttribute('aria-label', 'Mode name');
    input.addEventListener('change', () => { p.name = input.value.trim() || 'Mode'; save(); renderProfiles(); settingsUI.refresh(); });
    const del = document.createElement('button');
    del.type = 'button'; del.className = 'btn sm danger-ghost'; del.textContent = 'Delete';
    del.disabled = state.profiles.length === 1;
    del.addEventListener('click', async () => {
      if (!(await uiConfirm({ title: `Delete “${p.name}”?`, message: `${p.apps.length ? `Its ${p.apps.length} app${p.apps.length === 1 ? '' : 's'} and widgets are` : 'Its widgets are'} deleted too. Your other modes aren’t affected.`, confirmLabel: 'Delete mode', danger: true }))) return;
      const fallback = state.profiles.find((x) => x !== p);
      if (!fallback) return;
      if (state.activeProfile === p.id) await switchMode(fallback.id);
      if (state.activeProfile === p.id) return;
      state.profiles = state.profiles.filter((x) => x !== p);
      delete state.modeSettings?.[p.id];
      await store.remove(p.apps.map((a) => 'icon:' + a.id));
      save(); renderProfiles(); settingsUI.refresh();
    });
    row.append(input, del);
    box.append(row);
  }
  const add = document.createElement('button');
  add.type = 'button'; add.className = 'btn sm ghost';
  const full = state.profiles.length >= MAX_MODES;
  add.textContent = full ? 'You have 5 modes' : 'Add a mode';
  add.disabled = full;
  add.addEventListener('click', () => {
    const id = 'm_' + uid();
    const n = state.profiles.length + 1;
    state.profiles.push({ id, name: `Mode ${n}`, apps: [], wallpaper: 'builtin', widgets: [] });
    if (state.settings.splitModes) state.modeSettings[id] = { ...state.settings };
    save(); renderProfiles(); settingsUI.refresh();
    box.querySelector('.mode-row:last-of-type input')?.select();
  });
  box.append(add);
}

/* ============================ wallpaper ============================ */

// Built-in wallpapers. fg: a cut-out picture drawn over the clock; mask: the same photo again,
// cut to the mask's shape (white = in front of the clock).
const BUILTINS = {
  builtin: { name: 'Mountains', bg: 'assets/wallpaper.jpg', fg: 'assets/wallpaper-fg.webp', thumb: 'assets/wallpaper-thumb.jpg' },
  dusk: { name: 'Dusk', bg: 'assets/wallpaper-dusk.jpg', fg: 'assets/wallpaper-dusk-fg.webp', thumb: 'assets/wallpaper-dusk-thumb.jpg', clockTop: 20, clockFade: 30 },
  glen: { name: 'Glen', bg: 'assets/wallpaper-glen.jpg', fg: 'assets/wallpaper-glen-fg.webp', thumb: 'assets/wallpaper-glen-thumb.jpg', clockTop: 13.5, clockFade: 20 },
  mist: { name: 'Mist', bg: 'assets/wallpaper-mist.jpg', fg: 'assets/wallpaper-mist-fg.webp', thumb: 'assets/wallpaper-mist-thumb.jpg', clockTop: 10, clockFade: 20 },
};
// The planner's themes as plain wallpapers, each light and dark ('pink-dark'). tint: the glass on the page, as r,g,b.
// The pictures in assets/colors are the gradients in gradients.css and night.css.
const WALL_COLORS = [
  ['lavender', 'Lavender', '53,38,74', '23,19,41'], ['pink', 'Pink', '97,32,60', '37,19,41'], ['meadow', 'Meadow', '26,56,38', '19,35,42'], ['mist', 'Sky', '16,50,86', '19,31,60'],
  ['aurora', 'Aurora', '14,52,54', '13,31,34'], ['mocha', 'Mocha', '74,38,20', '33,21,15'], ['mono', 'Mono', '62,72,86', '16,22,31'],
];
for (const [id, name, light, dark] of WALL_COLORS) for (const [look, tint] of [['light', light], ['dark', dark]]) BUILTINS[`${id}-${look}`] = { name, color: id, look, tint, bg: `assets/colors/${id}-${look}.jpg` };
const DEFAULT_CLOCK_TOP = 14; // vh
let currentWallRec = null;    // the saved record of the wallpaper on screen (null = built-in)

// The mode's own position, else the one saved with its wallpaper.
function currentClockTop() {
  const p = profile();
  const id = wallKey(p);
  const own = p.wallClocks?.[id]?.top;
  if (own != null) return own;
  if (!BUILTINS[id] && currentWallRec) return currentWallRec.clockTop ?? DEFAULT_CLOCK_TOP;
  const b = BUILTINS[id];
  if (b?.clockTop != null) return b.clockTop;
  if (id === 'builtin' && state.settings.builtinClockTop != null) return state.settings.builtinClockTop;
  return DEFAULT_CLOCK_TOP;
}
// A wallpaper you haven't adjusted yet uses the fade it was saved with.
function tuneUnsavedWallClock() {
  const p = profile();
  const id = wallKey(p);
  if (p.wallClocks?.[id] || !currentWallRec || currentWallRec.clockFade == null) return;
  state.settings.clockFade = currentWallRec.clockFade;
  applyClockColor();
}
// The clock's spot is a % of the wallpaper's height, not the window's. The wallpaper fills the
// window and is cropped to fit, so on a wider or taller screen (a 16:10 laptop vs a 16:9 monitor)
// the hills land at a different height in the window. Measuring from the picture keeps the clock
// in the same place in the scene on every screen, and its size follows the picture too.
function applyClockTop(v = currentClockTop()) {
  const root = document.documentElement.style;
  const iw = shownFacts?.w || wallBg.naturalWidth, ih = shownFacts?.h || wallBg.naturalHeight, W = innerWidth, H = innerHeight;
  if (!iw || !ih) { root.setProperty('--clock-top', v + 'vh'); root.removeProperty('--wall-h'); return; }
  const dh = ih * Math.max(W / iw, H / ih);   // the picture's height on screen (object-fit: cover)
  const y = (H - dh) * 0.42;                   // how far it's shifted up (object-position: 50% 42%)
  root.setProperty('--clock-top', (y + (v / 100) * dh) + 'px');
  root.setProperty('--wall-h', dh + 'px');
}
addEventListener('resize', () => applyClockTop());
const wallBg = $('#wallBg'), wallFg = $('#wallFg');
let shownWall = null;
let shownFacts = null; // of the wallpaper on screen, when they were ready in time
let wallUrls = [];
let wallTurn = Promise.resolve(); // done once the picture before is in place

const loadImg = (el, src) => new Promise((resolve) => {
  el.onload = () => resolve(); el.onerror = () => resolve();
  el.src = src;
});

// Text that sits right on the wallpaper (date, clock, "Keep watching") turns dark when the
// picture behind it is light, so it stays readable on a white or pale wallpaper.
const setWallLight = ([top, bottom]) => {
  document.body.classList.toggle('wall-light-top', top);   // date and clock
  document.body.classList.toggle('wall-light-bottom', bottom); // Keep watching label
  applyClockColor();
};
function readWallBrightness() {
  // Reading a big picture takes a while, so it's done once for each wallpaper and window size, not on every new tab.
  const id = 'wallLight', key = `${wallKeyOf(shownWall, currentWallRec)}|${innerWidth}x${innerHeight}`;
  let kept = {};
  try { kept = JSON.parse(localStorage.getItem(id)) || {}; } catch { /* read it again */ }
  if (kept[key]) { setWallLight(kept[key]); return; }
  try {
    const W = 96, H = Math.max(24, Math.round(96 * innerHeight / innerWidth));
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const g = c.getContext('2d', { willReadFrequently: true });
    // Same crop as the page: cover, centred at 50% 42%.
    const facts = shownFacts; // null on a new tab: read from the picture itself
    const iw = facts?.w || wallBg.naturalWidth, ih = facts?.h || wallBg.naturalHeight;
    if (!iw || !ih) return;
    const k = Math.max(W / iw, H / ih), dw = iw * k, dh = ih * k;
    g.drawImage(facts?.bg || wallBg, (W - dw) * 0.5, (H - dh) * 0.42, dw, dh);
    if (facts?.fg || (!wallFg.classList.contains('none') && wallFg.naturalWidth)) g.drawImage(facts?.fg || wallFg, (W - dw) * 0.5, (H - dh) * 0.42, dw, dh);
    const band = (y0, y1, x0 = 0.2, x1 = 0.8) => {
      const d = g.getImageData(Math.round(W * x0), Math.round(H * y0), Math.max(1, Math.round(W * (x1 - x0))), Math.max(1, Math.round(H * (y1 - y0)))).data;
      let sum = 0;
      for (let i = 0; i < d.length; i += 4) sum += (0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]) / 255;
      return sum / (d.length / 4);
    };
    const light = [band(0.05, 0.55) > 0.68, band(0.62, 0.86) > 0.68];
    setWallLight(light);
    try { localStorage.setItem(id, JSON.stringify(Object.fromEntries([...Object.entries(kept), [key, light]].slice(-20)))); } catch { /* full: read again next time */ }
  } catch { /* a picture we can't read: keep the usual white text */ }
}
// Five colours taken from the wallpaper, for the clock's colour choices.
// Picked by how much of the picture they cover (more vivid counts more), kept apart from each
// other, and lifted to a readable brightness.
let wallPalette = [];
function readWallPalette() {
  wallPalette = shownFacts?.colors || keptColors(wallKeyOf(shownWall, currentWallRec)) || pictureColors(wallBg);
  applyClockColor();
  if (sdlg.open) settingsUI.refresh();
}

/** The clock's colour: Default (the usual soft white), Dark, a wallpaper colour, or your own. */
function clockFill() {
  return clockFillFor(state.settings.clockColor || 'default', wallPalette, state.settings.clockCustom);
}
/** The colour actually showing: 'white', 'dark', or a colour choice ('w0'–'w4', 'custom').
    Default follows the wallpaper (dark on a light one). The small clock is only ever white or dark. */
function clockTone() {
  const c = state.settings.clockColor || 'default';
  const lightWall = document.body.classList.contains('wall-light-top');
  if (c === 'white' || c === 'dark') return c;
  if (c === 'default' || state.settings.clockMini) return lightWall ? 'dark' : 'white';
  return c;
}
function applyClockColor() {
  const tone = clockTone();
  const fill = tone === 'white' || tone === 'dark' ? null : clockFill();
  document.body.classList.toggle('clock-tint', !!fill);
  document.body.classList.toggle('clock-dark', tone === 'dark'); // clock, date and weather
  if (fill) document.documentElement.style.setProperty('--clock-fill', fill);
  const fade = (state.settings.clockFade ?? 0) / 100;
  document.body.classList.toggle('clock-fade-off', !fade);
  document.documentElement.style.setProperty('--clock-fade', fade);
}

function renderClockColors(el) {
  const st = state.settings;
  const opts = [
    ...BASE_SWATCHES,
    ...wallPalette.map((c, i) => ({ id: 'w' + i, label: `From the wallpaper (${c})`, bg: swatchBg(c) })),
  ];
  const mini = !!st.clockMini;
  el.innerHTML = `<div class="s-label"><div class="s-title">Colour</div><div class="s-hint">${mini ? 'White or dark when small' : 'From your wallpaper, or your own'}</div></div><div class="cc-row" role="radiogroup" aria-label="Clock colour"></div>`;
  const row = el.querySelector('.cc-row');
  // The swatch that's showing is the one ticked, so a clock that turned dark on a light wallpaper shows Dark.
  const mark = () => { const t = clockTone(); row.querySelectorAll('.cc-swatch').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.id === t))); };
  const pick = (id) => {
    // White or Dark matching what the wallpaper picks anyway stays automatic, so it keeps following the wallpaper.
    const auto = document.body.classList.contains('wall-light-top') ? 'dark' : 'white';
    st.clockColor = (id === 'white' || id === 'dark') && id === auto ? 'default' : id;
    applyClockColor(); save(); mark();
  };
  for (const o of opts) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'cc-swatch'; b.dataset.id = o.id; b.title = o.label;
    b.setAttribute('role', 'radio'); b.setAttribute('aria-label', o.label);
    b.style.background = o.bg;
    b.addEventListener('click', () => pick(o.id));
    // the small clock in the top bar is only white or dark
    if (mini && o.id !== 'white' && o.id !== 'dark') { b.disabled = true; b.classList.add('off'); }
    row.append(b);
  }
  // 6th: your own colour
  const lab = document.createElement('label');
  lab.className = 'cc-swatch cc-custom'; lab.dataset.id = 'custom'; lab.title = 'Pick your own colour';
  lab.setAttribute('role', 'radio');
  lab.style.setProperty('--cc', st.clockCustom || '#ffb36b');
  const inp = Object.assign(document.createElement('input'), { type: 'color', value: st.clockCustom || '#ffb36b' });
  inp.setAttribute('aria-label', 'Pick your own colour');
  inp.addEventListener('input', () => { st.clockCustom = inp.value; lab.style.setProperty('--cc', inp.value); pick('custom'); });
  inp.addEventListener('click', () => { if (st.clockColor !== 'custom') pick('custom'); });
  lab.append(inp);
  if (mini) { inp.disabled = true; lab.classList.add('off'); }
  row.append(lab);
  mark();
}

addEventListener('resize', () => { clearTimeout(readWallBrightness.t); readWallBrightness.t = setTimeout(readWallBrightness, 300); });

// Opening a new tab: the clock starts held (hidden, class="time clock-hold" in newtab.html) until it's in its
// real place: the wallpaper has loaded (its size sets the clock's spot and size, its brightness the colour)
// and the fonts are in. Showing it before then made it jump. It appears with the rest of the page (showPage),
// or fades in by itself if the wallpaper is slow.
let clockShown = false;
function showClockFirst() {
  if (clockShown) return;
  clockShown = true;
  const time = $('.time');
  const fonts = document.fonts?.ready || Promise.resolve();
  Promise.race([fonts, wait(600)]).then(() => {
    applyClockTop();
    time.style.animation = 'none'; // the rise is for a newly picked wallpaper
    time.classList.remove('clock-hold');
    if (pageShown) comeIn(time, { opacity: 0 }, 0, 280);
    clockPlaced();
  });
}
let clockPlaced, pageShown = false;
const clockReady = new Promise((r) => { clockPlaced = r; });
/* A new tab opens under a picture of its wallpaper (#cover, filled in by js/first-look.js before anything else
   loads). The page is put together unseen behind it, and then the cover fades: everything appears at once, and
   only that one layer moves, so no glass has to be blurred again while it does. */
async function showPage() {
  if (pageShown) return;
  await new Promise((r) => { requestAnimationFrame(() => requestAnimationFrame(r)); setTimeout(r, 100); }); // drawn behind it
  if (pageShown) return;
  pageShown = true;
  const cover = $('#cover');
  if (!cover) return;
  const gone = () => { cover.remove(); delete window.firstCutout; };
  if (reducedMotion()) gone(); else cover.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 240, easing: 'ease-out', fill: 'forwards' }).finished.then(gone, gone);
}
/** What the next new tab covers itself with: kept in localStorage, the one place that can be read before the first paint. */
function keepLook() {
  clearTimeout(keepLook.t);
  keepLook.t = setTimeout(() => requestIdleCallback(() => {
    try {
      const id = profile().wallpaper || 'builtin', was = JSON.parse(localStorage.getItem('firstLook')) || {};
      if (id !== shownWall || !wallBg.naturalWidth) return;
      const look = { id, src: BUILTINS[id]?.bg || '', fg: BUILTINS[id]?.fg || '', blur: +state.settings.wallBlur || 0, night: !!state.settings.night, planner: plannerIsOn(), pic: was.id === id ? was.pic : smallPicture(wallBg) };
      const now = JSON.stringify(look);
      if (now !== JSON.stringify(was)) localStorage.setItem('firstLook', now);
    } catch { /* storage blocked or full: the next tab starts plain */ }
  }), 400);
}
function smallPicture(img) {
  const c = document.createElement('canvas');
  c.width = 480; c.height = Math.round(480 * img.naturalHeight / img.naturalWidth);
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.7);
}
/** Styles of the planner and BetterTab's own apps (data-late in newtab.html): loaded without holding up the page, used from here on. */
function lateStyles() { for (const l of document.querySelectorAll('link[data-late]')) { l.media = 'all'; delete l.dataset.late; } }
for (const on of ['pointerdown', 'keydown']) addEventListener(on, lateStyles, { capture: true, once: true }); // before anything can open

// Same entrance as a new tab: the clock rises into its place for this picture.
function replayClockEntrance() {
  const time = $('.time');
  if (!time) return;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!reduce) {
    time.classList.add('clock-hold');
    void time.offsetWidth;
  }
  loadClock();
  tuneUnsavedWallClock();
  lastMinute = '';
  readWallBrightness();
  readWallPalette();
  applyTypeStyle();
  applyClockTop();
  if (sdlg.open) settingsUI.refresh();
  if (reduce) return;
  time.classList.remove('clock-hold');
  time.style.animation = 'none';
  void time.offsetWidth;
  time.style.animation = '';
}

// onShow runs as soon as the new picture starts showing; the promise settles once the blend is done.
// rise: wallpaper choice only. The clock keeps its old look until the crossfade, then rises in.
async function applyWallpaper(onShow, { rise = false } = {}) {
  let id = profile().wallpaper || 'builtin';
  let pick = BUILTINS[id] || BUILTINS.builtin, urls = [];
  let rec = null;
  if (!BUILTINS[id]) {
    try {
      const w = await getWallpaper(id);
      if (w?.bg) {
        rec = w;
        const bg = URL.createObjectURL(w.bg);
        const fg = w.fg ? URL.createObjectURL(w.fg) : null;
        urls = [bg, fg].filter(Boolean);
        pick = { bg, fg };
      } else { id = 'builtin'; pick = BUILTINS.builtin; }
    } catch { id = 'builtin'; pick = BUILTINS.builtin; }
  }
  currentWallRec = rec;
  if (!rise) tuneUnsavedWallClock();
  if (id === shownWall) { urls.forEach(URL.revokeObjectURL); applyClockTop(); onShow?.(); return; }
  const first = shownWall === null;
  shownWall = id;
  // Switching modes: what's known about the picture is enough to place and colour the clock, so the page goes on without it.
  const quick = switching, facts = first ? null : await (rise ? factsOf(id, rec) : soon(factsOf(id, rec), quick ? 60 : 3000));
  const placeOnWall = () => {
    readWallBrightness();
    readWallPalette();
    applyClockTop();
    if (sdlg.open) settingsUI.refresh();
    onShow?.();
  };
  const early = !rise && !!facts && quick;
  if (early) { shownFacts = facts; placeOnWall(); }
  const fgSrc = pick.fg || (pick.mask ? pick.bg : null);
  const decoded = first ? null : Promise.all([pick.bg, fgSrc].map((src) => { if (!src) return null; const im = new Image(); im.src = src; return im.decode().catch(() => {}); }));
  // One picture at a time: with quick clicks, the one before is put in place first, or skipped.
  const before = wallTurn;
  let next;
  wallTurn = new Promise((r) => { next = r; });
  await soon(Promise.all([before, decoded]), 4000);
  if (id !== shownWall) { urls.forEach(URL.revokeObjectURL); next(); return; }
  document.documentElement.style.setProperty('--wall-tint', pick.tint || ''); // empty: the usual glass
  // A copy of the old picture stays on top while the new one loads underneath, then fades away.
  const ghosts = first ? [] : [wallBg, wallFg].filter((el) => !el.classList.contains('none')).map((el) => {
    const g = el.cloneNode();
    g.removeAttribute('id');
    el.after(g);
    return g;
  });
  await Promise.all(ghosts.map((g) => g.decode().catch(() => {})));
  wallFg.style.transition = 'none'; // gone at once (its copy is still there), so the new one can blend in with its sky
  wallFg.classList.remove('ready');
  wallFg.getBoundingClientRect();
  wallFg.style.transition = '';
  wallFg.style.webkitMaskImage = wallFg.style.maskImage = pick.mask ? `url("${pick.mask}")` : '';
  await Promise.all([
    loadImg(wallBg, pick.bg),
    fgSrc ? loadImg(wallFg, fgSrc) : Promise.resolve(),
  ]);
  if (id === shownWall) shownFacts = facts;
  await Promise.all([wallBg, ...(fgSrc ? [wallFg] : [])].map((el) => el.decode().catch(() => {}))); // so the blend, or a new tab, starts whole
  wallFg.classList.toggle('none', !fgSrc);
  if (!rise) {
    if (!early) placeOnWall();
    showClockFirst(); // first load only: the clock appears now, in its place
  }
  requestAnimationFrame(() => {
    if (rise) {
      replayClockEntrance();
      save();
      onShow?.();
    }
    document.documentElement.classList.toggle('quick-blend', quick);
    if (first) for (const el of [wallBg, wallFg]) { el.style.transition = 'none'; el.classList.add('ready'); void el.offsetWidth; el.style.transition = ''; } // the cover does the fading
    wallBg.classList.add('ready'); wallFg.classList.add('ready');
    keepLook();
    ghosts.forEach((g) => g.classList.remove('ready'));
  });
  next();
  await wait(first ? 0 : quick ? 640 : 1100);
  ghosts.forEach((g) => g.remove());
  wallUrls.forEach(URL.revokeObjectURL);
  wallUrls = urls;
}

// Keep the clock you set on this picture. The next picture fades in, and its clock rises
// the way it does when a new tab opens. Nothing else on the page moves.
function useWallpaper(id) {
  const p = profile();
  if ((p.wallpaper || 'builtin') === id) return;
  stashClock();
  p.wallpaper = id;
  applyWallpaper(null, { rise: true });
}

/* wallpaper settings */
/** Theme colours as the wallpaper: a dot for each, and Light or Dark. Only in Advanced. */
let wallLook = null; // Light or Dark as last clicked, for when no colour is on yet
function renderWallColors(el) {
  const on = BUILTINS[profile().wallpaper || 'builtin'], look = on?.look || wallLook || 'light';
  el.innerHTML = `<div class="wc-top"><div class="s-label"><div class="s-title">Theme colours</div><div class="s-hint">${on?.color ? on.name : 'A plain colour as your wallpaper'}</div></div>
    <div class="s-seg" role="radiogroup" aria-label="Light or dark">${['light', 'dark'].map((l) => `<button type="button" role="radio" data-look="${l}" aria-checked="${l === look}">${l === 'light' ? 'Light' : 'Dark'}</button>`).join('')}</div></div>
    <div class="cc-row" role="radiogroup" aria-label="Theme colours">${WALL_COLORS.map(([id, name]) => `<button type="button" class="cc-swatch" role="radio" data-color="${id}" aria-checked="${on?.color === id}" aria-label="${name}" title="${name}" style="background: url('assets/colors/${id}-${look}.jpg') center / cover"></button>`).join('')}</div>`;
  const show = (id) => { if (id) useWallpaper(id); renderWallColors(el); renderWallGrid(); };
  for (const b of el.querySelectorAll('[data-look]')) b.addEventListener('click', () => { wallLook = b.dataset.look; show(on?.color && `${on.color}-${wallLook}`); el.querySelector(`[data-look="${wallLook}"]`).focus(); });
  for (const b of el.querySelectorAll('[data-color]')) b.addEventListener('click', () => { show(`${b.dataset.color}-${look}`); el.querySelector(`[data-color="${b.dataset.color}"]`).focus(); });
}
let thumbUrls = [];
async function renderWallGrid() {
  const grid = $('#wallGrid');
  thumbUrls.forEach(URL.revokeObjectURL); thumbUrls = [];
  let mine = [];
  try { mine = await listWallpapers(); } catch { /* storage unavailable */ }
  const items = [...['dusk', 'glen', 'mist', 'builtin'].map((id) => ({ id, name: BUILTINS[id].name, thumb: BUILTINS[id].thumb })),
    ...mine.map((w) => { const u = URL.createObjectURL(w.thumb); thumbUrls.push(u); return { id: w.id, name: w.name, thumb: u, mine: true, clockFade: w.clockFade }; })];
  grid.innerHTML = '';
  for (const it of items) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'wall-item';
    b.setAttribute('role', 'radio');
    b.setAttribute('aria-checked', String((profile().wallpaper || 'builtin') === it.id));
    b.title = it.name;
    const im = document.createElement('img'); im.src = it.thumb; im.alt = '';
    const nm = document.createElement('span'); nm.className = 'wi-name'; nm.textContent = it.name;
    b.append(im, nm);
    if (it.mine) {
      const x = document.createElement('span');
      x.className = 'wi-x'; x.title = 'Delete';
      x.innerHTML = '<svg viewBox="0 0 24 24" width="11" height="11"><path fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" d="M6 6l12 12M18 6L6 18"/></svg>';
      x.addEventListener('click', async (e) => {
        e.stopPropagation();
        if (!(await uiConfirm({ title: `Delete “${it.name}”?`, message: 'Modes using it switch back to Mountains.', confirmLabel: 'Delete wallpaper', danger: true }))) return;
        await deleteWallpaper(it.id);
        for (const p of state.profiles) if (p.wallpaper === it.id) {
          if (p.wallClocks) delete p.wallClocks[it.id];
          p.wallpaper = 'builtin';
        }
        loadClock();
        applyTypeStyle();
        save(); applyWallpaper();
        renderWallGrid();
      });
      b.append(x);
    }
    b.addEventListener('click', () => {
      useWallpaper(it.id);
      grid.querySelectorAll('.wall-item').forEach((el) => el.setAttribute('aria-checked', String((profile().wallpaper || 'builtin') === it.id && el === b)));
    });
    grid.append(b);
  }
  const add = document.createElement('button');
  add.type = 'button';
  add.className = 'wall-item wall-add';
  add.innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" d="M12 5v14M5 12h14"/></svg><span>Add your own</span>';
  add.title = 'Use a photo from your computer';
  add.addEventListener('click', () => wallFile.click());
  grid.append(add);
}

// One file picker for "Add your own" that outlives grid redraws.
const wallFile = Object.assign(document.createElement('input'), { type: 'file', accept: 'image/*', hidden: true });
document.body.append(wallFile);
wallFile.addEventListener('change', async () => {
  const f = wallFile.files?.[0];
  wallFile.value = '';
  if (!f) return;
  const label = $('.wall-add span');
  if (label) label.textContent = 'Adding…';
  try {
    const rec = await photoWallpaper(f);
    await putWallpaper(rec);
    useWallpaper(rec.id);
  } catch {
    uiAlert({ title: 'Can’t use this image', message: 'Choose a JPG, PNG or WebP photo.' });
  }
  renderWallGrid();
});

// A plain photo wallpaper: no cut-out, so the clock sits in front of it.
async function photoWallpaper(f) {
  const bmp = await createImageBitmap(f);
  const fit = async (max, q) => {
    const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
    const c = new OffscreenCanvas(Math.round(bmp.width * k), Math.round(bmp.height * k));
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
    return c.convertToBlob({ type: 'image/jpeg', quality: q });
  };
  const [bg, thumb] = [await fit(3840, 0.9), await fit(360, 0.8)];
  bmp.close?.();
  const name = (f.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').trim() || 'My photo').slice(0, 24);
  return { id: 'wp_' + Math.random().toString(36).slice(2, 10), name, createdAt: Date.now(), kind: 'photo', bg, fg: null, thumb };
}

let engineBusy = false;
async function renderEngineRow() {
  const box = $('#engineActions'), sub = $('#engineSub');
  if (engineBusy) return;
  const installed = await engineInstalled();
  $('#engineState').textContent = installed ? 'Installed' : 'Not installed';
  box.innerHTML = '';
  const mk = (label, cls, fn) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'btn ' + cls; b.textContent = label; b.addEventListener('click', fn); box.append(b); return b; };
  if (installed) {
    sub.textContent = `Turns your photo into a wallpaper with the clock behind the scene. Uses about ${MODEL_SIZE_MB} MB. Removing it keeps the wallpapers you’ve made.`;
    mk('Open', 'primary sm', openEngine);
    mk('Remove', 'ghost sm engine-remove', async () => {
      if (!(await uiConfirm({ title: 'Remove the 3D Wallpaper Engine?', message: `Frees about ${MODEL_SIZE_MB} MB. Wallpapers you’ve made stay, and you can download it again any time.`, confirmLabel: 'Remove', danger: true }))) return;
      await removeEngine();
      renderEngineRow();
    });
  } else {
    sub.textContent = `Turn your own photos into wallpapers with the clock behind the scene. Optional ${MODEL_SIZE_MB} MB download.`;
    mk('Download', 'primary sm', async (e) => {
      engineBusy = true;
      const btn = e.currentTarget, bar = $('#engineProg');
      btn.disabled = true; bar.hidden = false;
      try {
        await downloadEngine((p) => {
          bar.firstElementChild.style.width = `${(p * 100).toFixed(1)}%`;
          btn.textContent = `${Math.round(p * 100)}%`;
        });
      } catch (err) {
        sub.textContent = `Download failed (${err.message}). Check your connection and try again.`;
        engineBusy = false; bar.hidden = true;
        btn.disabled = false; btn.textContent = 'Retry';
        return;
      }
      engineBusy = false; bar.hidden = true;
      renderEngineRow();
    });
  }
}

/* ============================ engine overlay ============================ */

const engineOverlay = $('#engineOverlay');
const engineFrame = $('#engineFrame');
function openEngine() {
  closeSettings();
  setDrawer(false);
  engineFrame.src = 'engine.html?overlay=1';
  engineOverlay.hidden = false;
  engineFrame.addEventListener('load', () => engineFrame.focus(), { once: true });
}
function closeEngine() {
  if (engineOverlay.hidden) return;
  engineOverlay.hidden = true;
  engineFrame.src = 'about:blank'; // frees the model's memory
}
window.addEventListener('message', (e) => {
  if (e.origin !== location.origin || e.source !== engineFrame.contentWindow) return;
  if (e.data?.type === 'bettertab-engine-close') closeEngine();
  if (e.data?.type === 'bettertab-engine-saved') { applyWallpaper(); setTimeout(closeEngine, 700); }
});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !engineOverlay.hidden) closeEngine(); });
engineOverlay.addEventListener('click', (e) => { if (e.target === engineOverlay) closeEngine(); });

/* ============================ weather ============================ */

const WX_KEY = 'wx:cache';
const WX_TTL = 15 * 60 * 1000;
const wxEl = $('#weather');
let wxBusy = false;

async function weatherCoords() {
  const loc = state.settings.weatherLoc;
  if (!loc) return null;                  // no location chosen yet: nothing to show, nothing asked
  if (!loc.auto) return { lat: loc.lat, lon: loc.lon, name: loc.name };
  try {
    const pos = await currentPosition();
    await store.set({ 'wx:coords': pos });
    return { ...pos, name: '' };
  } catch {
    const saved = (await store.get('wx:coords'))['wx:coords'];
    return saved ? { ...saved, name: '' } : null;
  }
}

function paintWeather(w) {
  if (!w || !state.settings.weatherOn) { wxEl.hidden = true; return; }
  $('#wxIcon').innerHTML = iconSvg(w.code, w.isDay);
  $('#wxTemp').textContent = `${Math.round(w.temp)}°${w.unit === 'fahrenheit' ? 'F' : 'C'}`;
  wxEl.title = [describe(w.code), w.name].filter(Boolean).join(' · ');
  wxEl.hidden = false;
  fitTopbar();
}

async function refreshWeather(force = false) {
  if (!state.settings.weatherOn) { wxEl.hidden = true; fitTopbar(); return; }
  const unit = state.settings.weatherUnit;
  const loc = state.settings.weatherLoc;
  const locKey = !loc ? 'none' : loc.auto ? 'auto' : `${loc.lat},${loc.lon}`;
  const cached = (await store.get(WX_KEY))[WX_KEY];
  const fits = cached && cached.unit === unit && cached.locKey === locKey;
  if (fits) paintWeather(cached);          // show the last reading straight away
  if (!force && fits && Date.now() - cached.at < WX_TTL) return;
  if (wxBusy) return;
  wxBusy = true;
  try {
    const c = await weatherCoords();
    if (!c) { if (!fits) wxEl.hidden = true; return; }
    const now = await fetchCurrent(c.lat, c.lon, unit);
    const w = { ...now, unit, locKey, name: c.name, at: Date.now() };
    await store.set({ [WX_KEY]: w });
    paintWeather(w);
  } catch {
    if (!fits) wxEl.hidden = true;        // offline: keep whatever we had
  } finally {
    wxBusy = false;
  }
}
setInterval(() => refreshWeather(), WX_TTL);
document.addEventListener('visibilitychange', () => { if (!document.hidden) refreshWeather(); });

/* weather location row (rendered inside Settings) */
function renderLocationRow(el) {
  el.innerHTML = `<div class="loc-line">
      <div class="s-label"><div class="s-title">Location</div><div class="s-hint" id="locLabel"></div></div>
      <button type="button" class="btn sm ghost" id="useMyLoc">Use my location</button>
    </div>
    <div class="city-search">
      <input type="text" class="s-input" id="citySearch" placeholder="Search a city" spellcheck="false">
      <button type="button" class="btn sm ghost" id="citySearchBtn">Search</button>
    </div>
    <div class="city-results" id="cityResults"></div>`;
  el.querySelector('#useMyLoc').addEventListener('click', async () => {
    const btn = el.querySelector('#useMyLoc');
    btn.disabled = true; btn.textContent = 'Finding you…';
    try {
      const pos = await currentPosition();   // the browser asks for permission here
      await store.set({ 'wx:coords': pos });
      state.settings.weatherLoc = { auto: true };
      save(); refreshWeather(true);
    } catch {
      $('#locLabel').textContent = 'Couldn’t get your location. Allow it for this page, or search a city.';
      btn.disabled = false; btn.textContent = 'Use my location';
      return;
    }
    settingsUI.refresh();
  });
  el.querySelector('#citySearchBtn').addEventListener('click', runCitySearch);
  el.querySelector('#citySearch').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); runCitySearch(); } });
}
const locName = () => { const l = state.settings.weatherLoc; return !l ? '' : l.auto ? 'My location' : l.name; };
function refreshLocationRow() {
  const loc = state.settings.weatherLoc, btn = $('#useMyLoc');
  $('#locLabel').textContent = !loc ? 'Not set'
    : loc.auto ? 'Your current location' : `${loc.name}${loc.detail ? ', ' + loc.detail : ''}`;
  // Always there; shows when it's the one in use.
  const on = !!loc?.auto;
  btn.disabled = on;
  btn.textContent = on ? 'Using my location' : 'Use my location';
  btn.setAttribute('aria-pressed', String(on));
}
async function runCitySearch() {
  const q = $('#citySearch').value.trim();
  const box = $('#cityResults');
  if (q.length < 2) { box.innerHTML = ''; return; }
  box.innerHTML = '<div class="msg">Searching…</div>';
  try {
    const list = await searchCities(q);
    box.innerHTML = list.length ? '' : '<div class="msg">No places found</div>';
    for (const c of list) {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = c.name;
      const d = document.createElement('span');
      d.textContent = c.detail;
      b.append(d);
      b.addEventListener('click', () => {
        state.settings.weatherLoc = { name: c.name, detail: c.detail, lat: c.lat, lon: c.lon };
        box.innerHTML = '';
        $('#citySearch').value = '';
        save(); settingsUI.refresh(); refreshWeather(true);
      });
      box.append(b);
    }
  } catch {
    box.innerHTML = '<div class="msg">Couldn’t search right now. Check your connection.</div>';
  }
}

/* ============================ keep watching ============================ */

const WATCH_MAX_AGE = 1000 * 60 * 60 * 24 * 21; // hide after 3 weeks
const MAX_CARDS = 3;
const continueEl = $('#continue');
const continueRow = $('#continueRow');

// Keep watching scrolls sideways when its cards don't fit the bar's width:
// faded edges and arrows show where more cards are; trackpad swipes (sideways or up/down) scroll it.
function updateContinueEdges() {
  const max = continueRow.scrollWidth - continueRow.clientWidth;
  continueEl.classList.toggle('overflow-l', continueRow.scrollLeft > 4);
  continueEl.classList.toggle('overflow-r', continueRow.scrollLeft < max - 4);
  // Fade the cards that cross a scrollable edge (see .watch-card.at-edge in styles.css).
  const row = continueRow.getBoundingClientRect();
  const fl = continueRow.scrollLeft > 4, fr = continueRow.scrollLeft < max - 4;
  for (const card of continueRow.children) {
    const r = card.getBoundingClientRect();
    const a = fl ? row.left - r.left : -9999, b = fr ? row.right - r.left : 9999;
    const edge = a > -72 || b < r.width + 72;
    card.classList.toggle('at-edge', edge);
    if (edge) { card.style.setProperty('--fa', a + 'px'); card.style.setProperty('--fb', b + 'px'); }
  }
}
continueRow.addEventListener('scroll', updateContinueEdges, { passive: true });
new ResizeObserver(updateContinueEdges).observe(continueRow);
new MutationObserver(() => requestAnimationFrame(updateContinueEdges)).observe(continueRow, { childList: true });
continueRow.addEventListener('wheel', (e) => {
  if (continueRow.scrollWidth <= continueRow.clientWidth || Math.abs(e.deltaX) >= Math.abs(e.deltaY)) return;
  e.preventDefault();
  continueRow.scrollBy({ left: e.deltaY, behavior: 'auto' });
}, { passive: false });
continueEl.querySelectorAll('.cw-arrow').forEach((b) => b.addEventListener('click', () => {
  const step = Math.max(continueRow.clientWidth * 0.8, 200);
  continueRow.scrollBy({ left: b.classList.contains('left') ? -step : step });
}));

function timeLeft(sec) {
  const m = Math.max(1, Math.round(sec / 60));
  if (m < 60) return `${m}m left`;
  const h = Math.floor(m / 60), r = m % 60;
  return r ? `${h}h ${r}m left` : `${h}h left`;
}

function episodeLabel(rec) {
  if (typeof rec.episode === 'string') return rec.episode;          // older saves ("S3 E2")
  if (rec.season && rec.episode) return `S${rec.season} E${rec.episode}`;
  if (rec.episode) return `E${rec.episode}`;
  return '';                                                       // a movie or video
}

function serviceIcon(svc) {
  for (const p of state.profiles) {
    for (const a of p.apps) {
      if (svc.match.test(a.url)) {
        if (a.icon?.kind === 'remote') return a.icon.url;
        if (iconCache.has(a.id)) return iconCache.get(a.id);
      }
    }
  }
  return null;
}

async function renderContinue() {
  const shown = watchShown(); // per mode
  const on = !shown ? [] : WATCH_SERVICES.filter((svc) => state.settings[svc.setting] !== false);
  const got = on.length ? await store.get(on.map((svc) => watchKey(svc.id))) : {};
  const items = on
    .map((svc) => ({ svc, rec: got[watchKey(svc.id)] }))
    .filter(({ svc, rec }) => {
      if (!rec?.url || !rec.duration) return false;
      if (Date.now() - rec.updatedAt >= WATCH_MAX_AGE || (rec.dismissedAt && rec.dismissedAt >= rec.updatedAt)) return false;
      if (!isFinished(rec)) return rec.position / rec.duration > 0.01;
      if (svc.next && shouldLook(rec)) lookForNext(svc, rec); // shows up by itself once it's found
      return !!rec.next?.ep;
    })
    .sort((a, b) => b.rec.updatedAt - a.rec.updatedAt)
    .slice(0, MAX_CARDS);

  const quiet = switching;
  // Opening a tab or switching modes: everything is just put in its place, nothing glides there.
  await flip(() => (quiet || !booted ? [] : [searchEl, continueEl, ...continueRow.children]),
    () => {
      continueEl.hidden = !items.length;
      continueRow.replaceChildren(...items.map((it) => watchCard(it.svc, it.rec)));
    },
    { key: (el) => el.dataset.key || el.id || el, enter: !quiet && booted });
  continueRow.scrollLeft = 0;
  requestAnimationFrame(updateContinueEdges);
  setTimeout(updateContinueEdges, 450); // after the cards' entrance animation
}

function dockTopWithoutWatch() {
  if (continueEl.hidden) return dockStack.getBoundingClientRect().top;
  continueEl.hidden = true;
  const top = dockStack.getBoundingClientRect().top;
  continueEl.hidden = false;
  return top;
}

// Settings → Place widgets. Freely, there can be more widgets than the grid holds: then it stays Freely
// and asks to remove some first. Every mode that shares the setting has to fit.
function placeWidgets(free) {
  if (!free && state.settings.widgetsFree) {
    const all = modesOn() && !state.settings.splitModes ? state.profiles : [profile()];
    const over = all.map((p) => [p, widgets.overGrid(p.widgets || [], { noWatch: p !== profile() && p.showWatch === false })]).filter(([, n]) => n);
    if (over.length) {
      const list = over.map(([p, n], i) => `${n}${i ? '' : n === 1 ? ' widget' : ' widgets'}${all.length > 1 ? ` in ${p.name}` : ''}`).join(' and ');
      uiAlert({ title: 'Too many widgets for the grid', message: `Remove at least ${list} to make space, then switch to the grid.` });
      return;
    }
  }
  state.settings.widgetsFree = free;
  save();
}

// Finished an episode: find the next one and keep it with the record, so it's looked up once.
const lookingFor = new Set();
async function lookForNext(svc, rec) {
  if (lookingFor.has(svc.id)) return;
  lookingFor.add(svc.id);
  try {
    let found;
    try { found = await svc.next(rec); } catch { found = { ep: null, failed: true }; } // offline, or the page changed
    if (!found) return;
    const key = watchKey(svc.id);
    const now = (await store.get(key))[key];
    // Something else was watched, dismissed or turned off meanwhile: that wins.
    if (now && now.updatedAt === rec.updatedAt && !(now.dismissedAt >= now.updatedAt)) await store.set({ [key]: { ...now, next: { at: Date.now(), ...found } } });
  } finally { lookingFor.delete(svc.id); }
}

// Would the widgets still fit with Keep watching showing? Measured by showing a stand-in card for
// a moment (and putting things back) in the same frame, so nothing flashes on screen.
function roomForWatch() {
  let top;
  if (!continueEl.hidden) top = dockStack.getBoundingClientRect().top;
  else {
    const kids = [...continueRow.children];
    continueEl.hidden = false;
    continueRow.replaceChildren(watchCard(WATCH_SERVICES[0], { url: '#', title: ' ', position: 1, duration: 2, updatedAt: Date.now() }));
    top = dockStack.getBoundingClientRect().top;
    continueRow.replaceChildren(...kids);
    continueEl.hidden = true;
  }
  return widgets.fitsAbove(top - 14); // same 14px gap as getBounds
}

function watchCard(svc, saved) {
  const upNext = isFinished(saved) && saved.next?.ep; // finished: the card is for the next episode
  const rec = upNext ? { ...saved, ...upNext, position: 0 } : saved;
  const pct = upNext ? 0 : rec.position / rec.duration;
  const card = document.createElement('a');
  card.className = 'watch-card';
  card.dataset.key = svc.id;
  card.href = rec.url;
  card.title = `${upNext ? 'Play' : 'Continue'} ${rec.title}${episodeLabel(rec) ? ' — ' + episodeLabel(rec) : ''}${rec.episodeTitle ? ': ' + rec.episodeTitle : ''}`;

  const thumb = document.createElement('div');
  thumb.className = 'wc-thumb';
  const play = '<svg class="wc-play" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M8 5.5v13a1 1 0 0 0 1.5.86l10.5-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5z"/></svg>';
  if (rec.poster) {
    const img = document.createElement('img');
    img.alt = '';
    img.referrerPolicy = 'no-referrer';
    img.src = rec.poster;
    img.onerror = () => { thumb.innerHTML = play; };
    thumb.append(img);
  } else {
    thumb.innerHTML = play;
  }

  const body = document.createElement('div');
  body.className = 'wc-body';
  const service = document.createElement('div');
  service.className = 'wc-service';
  const badge = document.createElement('span');
  badge.className = 'wc-badge';
  badge.style.background = svc.color;
  const icon = serviceIcon(svc);
  if (icon) { const i = document.createElement('img'); i.alt = ''; i.src = icon; badge.append(i); }
  else badge.innerHTML = '<svg viewBox="0 0 24 24" width="10" height="10" aria-hidden="true"><path fill="#fff" d="M8 5.5v13a1 1 0 0 0 1.5.86l10.5-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5z"/></svg>';
  service.append(badge, document.createTextNode(svc.name));

  const title = document.createElement('div');
  title.className = 'wc-title';
  title.textContent = rec.title;
  const ep = document.createElement('div');
  ep.className = 'wc-ep';
  ep.textContent = [episodeLabel(rec) || rec.sub, upNext ? 'Next episode' : timeLeft(rec.duration - rec.position)].filter(Boolean).join(' · ');
  const bar = document.createElement('div');
  bar.className = 'wc-bar';
  bar.innerHTML = `<span style="width:${(pct * 100).toFixed(1)}%"></span>`;
  body.append(service, title, ep, bar);

  const x = document.createElement('button');
  x.className = 'wc-x';
  x.type = 'button';
  x.setAttribute('aria-label', 'Dismiss');
  x.innerHTML = '<svg viewBox="0 0 24 24" width="12" height="12" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" d="M6 6l12 12M18 6L6 18"/></svg>';
  x.addEventListener('click', async (e) => {
    e.preventDefault(); e.stopPropagation();
    card.style.pointerEvents = 'none';
    await exit(card);
    await store.set({ [watchKey(svc.id)]: { ...saved, dismissedAt: Date.now() } });
    renderContinue();
  });

  card.append(thumb, body, x);
  return card;
}

/* ============================ search ============================ */

const searchEl = $('#search');
let tabEngine = null;
const searchUI = createSearch({
  root: searchEl,
  // Apps from every mode, the current mode's first, without duplicates.
  getApps: () => {
    if (!state) return []; // typing before everything has loaded (js/type-first.js)
    const seen = new Set();
    const order = [profile(), ...state.profiles.filter((p) => p !== profile())];
    return order.flatMap((p) => p.apps).filter((a) => (seen.has(a.url) ? false : seen.add(a.url)));
  },
  iconFor: (a) => iconSrc(a),
  // With "Remember last service" off, a pick in the bar lasts for this tab only.
  getEngine: () => tabEngine || state?.settings?.searchEngine || 'google',
  setEngine: (id) => { if (state.settings.searchRemember === false) tabEngine = id; else { tabEngine = null; state.settings.searchEngine = id; save(); } },
  getOptions: () => ({
    apps: state?.settings?.searchApps !== false,
    newTab: !!state?.settings?.searchNewTab,
    anywhere: state?.settings?.searchAnywhere !== false,
  }),
});
{
  const early = document.documentElement.dataset; // set by js/type-first.js, with what was typed so far
  if ('typeFirst' in early) { searchUI.focus(early.typeFirst); delete early.typeFirst; }
}
/** The next new tab reads this before anything loads (js/type-first.js). Off while the search bar is hidden. */
function syncTypeFirst() {
  try {
    if (state.settings.typeFirst && searchShown() && !plannerIsOn()) localStorage.setItem('typeFirst', '1');
    else localStorage.removeItem('typeFirst');
  } catch { /* storage blocked: new tabs start in the address bar */ }
}
function applySearchOn() {
  syncTypeFirst();
  const hide = !searchShown(); // per mode
  if (searchEl.hidden === hide) return;
  flip(() => (switching || !booted ? [] : [searchEl, continueEl]), () => { searchEl.hidden = hide; });
}

/* ============================ widgets ============================ */

const widgetLayer = $('#widgetLayer');
widgetLayer.addEventListener('pointerdown', () => { if (!switching) thaw(widgetLayer); }, true); // picked up right after a mode switch: it needs live glass
// Edge stacks stop just above the bar and the Keep watching cards.
/** Clock, search, app bar and top buttons back where and how big they started (Edit → Reset). */
function resetLayout() {
  const st = state.settings;
  for (const k of [...LAYOUT_KEYS, 'topOrder']) st[k] = DEFAULT_SETTINGS[k];
  const p = profile(), id = wallKey(p);
  if (p.wallClocks?.[id]) delete p.wallClocks[id].top;
  applyClockTop();
  save(); applyTypeStyle(); dockMoved(); settingsUI.refresh();
}
// The bar moved: widgets and arrows fit themselves around its new place (after the move has painted).
function dockMoved() { requestAnimationFrame(() => { updateWidgetBounds(); updateArrows(); }); }
/** Widgets get the tallest stretch of screen that the app bar and the search (when it has its own
    spot) leave free: above them, below them, or between them. Wherever you move those, widgets
    still have room to move in. */
function freeBand(top, bottom, noWatch) {
  const spans = [];
  const d = dockStack.getBoundingClientRect();
  if (d.height) spans.push([(noWatch ? dockTopWithoutWatch() : d.top) - 14, d.bottom + 14]);
  const s = document.querySelector('#searchWrap #search');
  if (s && !s.hidden) { const r = s.getBoundingClientRect(); if (r.height) spans.push([r.top - 14, r.bottom + 14]); }
  spans.sort((a, b) => a[0] - b[0]);
  let best = { top, bottom: top }, at = top;
  for (const [a, b] of [...spans, [bottom, bottom]]) {
    const end = Math.min(a, bottom);
    if (end - at > best.bottom - best.top) best = { top: at, bottom: end };
    at = Math.max(at, b);
  }
  return best;
}
function updateWidgetBounds() {
  const top = dockStack.getBoundingClientRect().top;
  widgetLayer.style.setProperty('--w-bottom', Math.max(120, innerHeight - top + 14) + 'px');
  if (state) widgets.render(); // the grid ends just above the bar
}
addEventListener('resize', updateWidgetBounds);
new ResizeObserver(updateWidgetBounds).observe(dockStack);
// Opening a tab: the widgets are placed once, with everything around them ready (showPage shows them).
let widgetsShown = false;
function showWidgetsFirst() {
  if (widgetsShown) return;
  widgetsShown = true;
  updateWidgetBounds(); // measures the bar and Keep watching, then lays the widgets out
  widgetLayer.classList.remove('w-hold');
}
const widgets = createWidgetLayer({
  layer: widgetLayer,
  getList: () => (plannerIsOn() ? [] : (profile().widgets = profile().widgets || [])), // the planner draws its own
  save,
  // The same data in the planner and on the page: a widget starts with what the planner kept for it, and
  // leaves it there when the last one is removed.
  seed: (type) => { const { kept } = state.planner, was = kept[type]?.data; delete kept[type]; return was; },
  removed: (w) => { if (state.planner.seen && SHARED.includes(w.type) && !copiesOf(w.type).length) state.planner.kept[w.type] = { id: `kept-${w.type}`, type: w.type, data: w.data }; },
  getSettings: () => state.settings,
  apps: { all: () => profile().apps, onBar: barApps, icon: iconSrc, changed: () => renderDock() },
  // The other modes, for a widget's right-click "Move to …".
  modes: {
    others: otherModes,
    listOf: (id) => { const p = state.profiles.find((x) => x.id === id); return p ? (p.widgets = p.widgets || []) : null; },
  },
  // Imaginary rounded rectangle: under the mode switcher, above the Keep watching cards and bar.
  // Left and right edges line up with the mode switcher and the top-right buttons (or where they
  // would be: hiding them must not move the widgets).
  // { noWatch: true } measures as if Keep watching were off (hidden for a moment in the same
  // frame, so nothing flashes): the widget limit never counts its space.
  getBounds: ({ noWatch = false, whole = false } = {}) => {
    const bar = $('.topbar').getBoundingClientRect(); // 22px above and below its buttons, 26px at the sides
    const top = ($('#profiles').hidden ? bar.bottom - 22 : $('#profiles').getBoundingClientRect().bottom) + 14;
    // Free widgets: the whole screen below the top bar.
    if (whole) return { left: 8, right: innerWidth - 8, top, bottom: innerHeight - 8 };
    const right = bar.right - 26;
    const left = $('#profiles').hidden ? innerWidth - right : $('#profiles').getBoundingClientRect().left;
    // The tallest stretch the app bar and search leave free, wherever edit mode put them.
    return { left, right, ...freeBand(top, innerHeight - 14, noWatch) };
  },
});

/* ============================ planner ============================ */

/** Every widget of a type, in any mode: [{ w, label }]. */
const copiesOf = (type) => state.profiles.flatMap((p) => (p.widgets || []).filter((w) => w.type === type).map((w, i) => ({ w, label: i ? `${p.name} ${i + 1}` : p.name })));
// The planner is a big part of BetterTab, so it's loaded when it's first wanted, not on every new tab.
let plannerMade = null, plannerComing = null;
const getPlanner = () => (plannerComing ??= import('./planner.js').then(({ createPlanner }) => (plannerMade = createPlanner($('#planner'), PLANNER_ENV))).catch((e) => { plannerComing = null; throw e; }));
const planner = {
  load: async () => (await getPlanner()).load(),
  show: async () => { lateStyles(); await (await getPlanner()).show(); },
  go: async (page) => (await getPlanner()).go(page),
  hide: async () => plannerMade?.hide(),
  come: () => plannerMade?.come(),
  sync: () => plannerMade?.sync(),
  apps: () => plannerMade?.apps(),
};
const PLANNER_ENV = {
  st: () => state.planner,
  save,
  settings: () => state.settings,
  apps: { all: () => profile().apps, onBar: barApps, icon: iconSrc, changed: () => renderDock() },
  copies: copiesOf,
  /** The widget whose data the planner shows and changes: the one picked, or the first there is, or its own. */
  widget(type) {
    const all = copiesOf(type), { use, kept } = state.planner;
    return (all.find(({ w }) => w.id === use[type]) || all[0])?.w || (kept[type] ||= { id: `kept-${type}`, type, data: WIDGET_TYPES[type].create() });
  },
  clock24(on) { state.settings.clock24 = on; setClock24(on); lastMinute = ''; widgets.reset(); save(); },
  openFor: (w, el, redraw) => widgets.openFor(w, el, redraw),
  closeMenu: () => widgets.closeMenu(),
  backup: exportBackup, restore: importBackup,
  grid: () => { const v = (k) => parseFloat(widgetLayer.style.getPropertyValue(k)); return { cell: v('--wu') || 81, gap: v('--wg') || 18 }; },
  place(width) {
    return width < 900 ? 80 : 190; // as wide as the switch on top of it
  },
  tiles: () => barApps().map((a) => tileFor(a)),
  appMenu: openAppMenu,
};
// Going for a mode or the planner: what the switch needs is made ready on the way there.
const once = { once: true };
for (const on of ['pointerenter', 'focusin']) {
  $('#profiles').addEventListener(on, async () => { for (const p of state?.profiles || []) await stillGlass(p.wallpaper || 'builtin'); }, once);
  plannerBtn.addEventListener(on, () => { lateStyles(); planner.load().catch(() => {}); stillGlass(); }, once);
}

/* ============================ boot ============================ */

// Look again when you come back to the tab (e.g. after opening Gmail).
document.addEventListener('visibilitychange', () => { if (!document.hidden && state) addGoogleFolder(); });
// The first time Gmail accounts are found on this browser, a "Gmail accounts" widget is added
// for them (once; remove it and it stays gone, and it's always in + → Widgets).
async function addGoogleFolder() {
  if (state.gaccAdded || plannerIsOn()) return;
  const list = await loadGoogleAccounts().catch(() => []);
  if (!list.length) return; // not signed in to Gmail yet: try again later
  state.gaccAdded = true;
  save();
  if (!state.profiles.some((p) => (p.widgets || []).some((w) => w.type === 'gaccounts'))) {
    if (state.settings.widgetsShown === false) { state.settings.widgetsShown = true; applyWidgetsShown(); }
    widgets.add('gaccounts');
  }
}

/* ---------- "A new version is out" (js/updates.js) ---------- */
let appVersion = '', updateFound = null, updateHint = 'Checks for a new version once a day', updateFolder = '';
folderName().then((n) => { updateFolder = n; }).catch(() => {});
currentVersion().then((v) => { appVersion = v; });
function hideUpdate() {
  const el = $('#updNote');
  if (!el) return;
  el.classList.remove('in');
  setTimeout(() => el.remove(), 300);
}
const X_ICON = '<svg viewBox="0 0 24 24" width="12" height="12" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" d="M6 6l12 12M18 6L6 18"/></svg>';
const NOTE_SUB = (inPlace) => (inPlace
  ? 'Installs in a few seconds. Your settings, notes and wallpapers stay.'
  : 'Download it, unzip it over your BetterTab folder, then press ↻ on the extensions page.');

/** The update card: BetterTab's icon, the version change, a progress bar while it installs. */
async function showUpdate({ again = false } = {}) {
  if (state.settings.updateCheck === false) return;
  const rel = again ? updateFound : await checkForUpdate().catch(() => null);
  if (!rel) return;
  updateFound = rel;
  $('#updNote')?.remove();
  const el = document.createElement('div');
  el.id = 'updNote';
  el.className = 'upd-note';
  el.setAttribute('role', 'status');
  const inPlace = canUpdateInPlace();
  el.innerHTML = `
    <div class="upd-top">
      <img class="upd-logo" src="assets/icon48.png" alt="">
      <div class="upd-titles"><span class="upd-kicker">Update available</span><b class="upd-title"></b><span class="upd-ver"></span></div>
      <button type="button" class="upd-x" aria-label="Dismiss until the next version" title="Dismiss until the next version">${X_ICON}</button>
    </div>
    <p class="upd-sub"></p>
    <div class="upd-bar" hidden><span></span></div>
    <div class="upd-btns">${inPlace ? '<button type="button" class="upd-btn primary wide" data-k="go">Update now</button>' : ''}<a class="upd-btn" target="_blank" rel="noopener" data-k="notes">What’s new</a><a class="upd-btn${inPlace ? '' : ' primary'}" target="_blank" rel="noopener" data-k="dl">Download</a></div>`;
  el.querySelector('.upd-title').textContent = `BetterTab ${rel.version}`;
  el.querySelector('.upd-ver').textContent = appVersion ? `You have ${appVersion}` : '';
  el.querySelector('.upd-sub').textContent = NOTE_SUB(inPlace);
  el.querySelector('[data-k="notes"]').href = rel.notes;
  el.querySelector('[data-k="dl"]').href = rel.download;
  el.querySelector('[data-k="go"]')?.addEventListener('click', (e) => runUpdate(rel, el, e.currentTarget));
  el.querySelector('.upd-x').addEventListener('click', () => { dismissUpdate(rel.version); hideUpdate(); });
  document.body.append(el);
  requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add('in')));
}

// Before the folder picker opens (first time only): say exactly which folder to choose.
const askForFolder = () => uiConfirm({
  title: 'Choose your BetterTab folder',
  message: 'Next, pick the folder BetterTab is installed in: the one you chose with “Load unpacked”, with manifest.json inside. Then allow BetterTab to edit it.\n\nNot sure where it is? Open chrome://extensions, click Details on BetterTab and look at “Loaded from”.',
  confirmLabel: 'Choose folder',
});

// "Update now" (js/updater.js): writes the new release into the BetterTab folder, then reloads.
async function runUpdate(rel, note, btn) {
  const sub = note?.querySelector('.upd-sub'), bar = note?.querySelector('.upd-bar');
  const say = (t, bad = false) => { if (sub) { sub.textContent = t; sub.classList.toggle('upd-err', bad); } else if (bad) uiAlert({ title: 'Couldn’t update', message: t }); };
  const progress = (f) => {
    if (!bar) return;
    bar.hidden = f == null;
    if (f != null) bar.firstElementChild.style.width = `${Math.round(f * 100)}%`;
  };
  if (btn) { btn.disabled = true; btn.textContent = 'Updating…'; }
  note?.classList.add('busy');
  try {
    await installUpdate(rel, (t, f) => { say(t); progress(f); }, { beforePick: askForFolder, extraFiles: filesForUpdate });
    note?.classList.add('done');
  } catch (e) {
    note?.classList.remove('busy');
    progress(null);
    if (btn) { btn.disabled = false; btn.textContent = 'Update now'; }
    if (e?.name === 'AbortError') { say(NOTE_SUB(true)); return; } // closed the folder picker
    say(`${e?.message || 'The update didn’t finish.'} You can also use Download.`, true);
  }
}
// Kept once the "Welcome to BetterTab 2.0" popup (js/whats-new.js) has been closed, or was never needed.
const WELCOMED = 'upd:welcomed2';
// After an update: a short confirmation on the next new tab.
async function sayUpdated() {
  const v = (await store.get(JUST_UPDATED))[JUST_UPDATED];
  if (!v) return;
  store.remove(JUST_UPDATED);
  if (v !== appVersion && v !== (await currentVersion())) return; // didn't take (e.g. not reloaded from that folder)
  const el = document.createElement('div');
  el.className = 'upd-note upd-done';
  el.setAttribute('role', 'status');
  el.innerHTML = `<div class="upd-top"><img class="upd-logo" src="assets/icon48.png" alt=""><div class="upd-titles"><span class="upd-kicker upd-ok">Updated</span><b class="upd-title"></b><span class="upd-ver">Your settings, notes and wallpapers are all here.</span></div></div>`;
  el.querySelector('.upd-title').textContent = `BetterTab ${v}`;
  document.body.append(el);
  requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add('in')));
  setTimeout(() => { el.classList.remove('in'); setTimeout(() => el.remove(), 400); }, 5000);
}

async function boot() {
  store.remove('watch:youtube'); // Keep watching no longer supports YouTube
  store.remove('gacc:seen');     // the old Gmail-page account list (accounts now come from Gmail's feed)
  const got = await store.get(['state', WELCOMED]);
  const cameFrom1 = !got[WELCOMED] && !!got.state?.profiles; // a setup from before 2.0
  if (!got[WELCOMED] && !cameFrom1) await store.set({ [WELCOMED]: true }); // a new install, before its first setup is saved
  await loadWidgets((got.state?.profiles || []).flatMap((p) => p?.widgets || []).map((w) => w?.type)).catch((e) => note('downloaded widgets not loaded', e));
  const firstApps = !got.state?.notesAdded || !got.state?.todoAdded || !got.state?.scriptsAdded; // Notes, To-do or Scripts was just added to the bar: keep that
  state = normalize(got.state?.profiles ? got.state : freshState());
  // To-do widgets from before the To-do app: their tasks move into it. If that fails, it's tried again next time.
  const adopted = await adoptTodoWidgets(state.profiles.flatMap((p) => p.widgets || [])).catch((e) => note('to-do widgets not moved', e));
  if (state !== got.state || firstApps || adopted) await store.set({ state });
  // Load every mode's icons before widgets draw, so app folders show real icons, not letters.
  await loadIcons(state.profiles.flatMap((p) => p.apps));
  if (await startLink(state.profiles.flatMap((p) => p.widgets || [])).catch(() => false)) await store.set({ state });
  onLink((mine) => {
    // From when each widget had its own link: the new choice is for all of them.
    const own = mine ? state.profiles.flatMap((p) => p.widgets || []).filter((w) => w.data?.url && ['agenda', 'meeting'].includes(w.type)) : [];
    for (const w of own) delete w.data.url;
    if (own.length) save();
    widgets.refreshCalendars();
    settingsUI.refresh();
  });
  widgets.refreshCalendars(); // any drawn before the link was read (the page can size itself during start)
  document.body.dataset.mode = state.activeProfile;
  applyTypeStyle();
  initTabsPanel({ newTab: () => !!state.settings.appsNewTab });
  initLayoutEdit({
    settings: () => state.settings,
    save: () => { save(); placeEditBtn(); },
    apply: () => applyTypeStyle(),
    moved: () => { dockMoved(); settingsUI.refresh(); },
    clockTop: () => currentClockTop(),
    setClockTop: (v) => setClockTop(Math.round(v * 2) / 2),
    wallHeight: () => parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--wall-h')) || innerHeight,
    beforeStart: () => {
      if (plannerIsOn() || turning || switching || document.querySelector('dialog:modal')) return false;
      closeSettings(); setDrawer(false); setPanel(false); topbarEditor.close();
    },
    started: () => editChanged(true),
    ended: () => editChanged(false),
    undo: undoEdit,
    snapshot: editShot,
    restore: restoreEdit,
    widgets: widgets.editing,
    around: () => [$('#profiles'), $('.top-actions'), $('#plannerBtn'), $('#editBtn')],
    options: (id) => openSection(...{ clock: ['clock', 'Clock'], search: ['search', 'Search'], dock: ['appbar', 'App bar'] }[id]),
    actions: [
      { label: 'App', title: 'Add an app', icon: ICON.apps, run: () => openAddSheet('apps') },
      { label: 'Widget', title: 'Add a widget', icon: ICON.widgets, run: () => openAddSheet('widgets') },
      { label: 'Wallpaper', title: 'Change the wallpaper', icon: ICON.wallpaper, run: openWallpapers },
      { label: 'Settings', title: 'All settings', icon: () => $('#settingsBtn svg').outerHTML, run: openSettings },
    ],
    reset: () => resetLayout(),
  });
  syncAdvanced();
  applyWallpaper();
  applyNight();
  applyWidgetsShown();
  applySearchOn(); searchUI.refresh();
  tick();
  if (plannerIsOn()) document.body.classList.add('planner');
  renderProfiles();
  if (plannerIsOn()) planner.show().catch(() => {}).then(() => planner.come());
  await renderDock();
  // The widgets' area ends above the bar and Keep watching: lay them out once those are drawn.
  await renderContinue().catch(() => {});
  showWidgetsFirst();
  await soon(clockReady, 800); // a slow wallpaper doesn't hold up the rest
  showPage();
  refreshWeather();
  addGoogleFolder();
  setTimeout(showClockFirst, 1500); // a wallpaper that never loads still gets its clock
  setTimeout(showPage, 1500);
  setTimeout(showWidgetsFirst, 1500); // and widgets show even if something above got stuck
  setTimeout(() => showUpdate(), 1500); // after the page has settled
  if (cameFrom1) { // the welcome says it, so no "Updated" note as well
    store.remove(JUST_UPDATED);
    setTimeout(() => import('./whats-new.js').then((m) => m.showWhatsNew(WELCOMED)).catch((e) => note('welcome not shown', e)), 700);
  } else setTimeout(() => sayUpdated(), 900);

  setTimeout(() => { booted = true; document.body.classList.add('settled'); }, 600);
  setTimeout(() => requestIdleCallback(lateStyles), 1200);
  // Notes, To-do and Scripts open from their tile, search or a folder via #notes, #todo and #scripts.
  const appFromHash = () => {
    const id = location.hash.slice(1);
    if (!Object.hasOwn(BUILTIN_APPS, id)) return;
    lateStyles();
    history.replaceState(null, '', location.pathname + location.search);
    BUILTIN_APPS[id].open();
  };
  addEventListener('hashchange', appFromHash);
  appFromHash();
  // Keep several open tabs in sync, and pick up Prime Video progress live.
  store.onChange(async (changes) => {
    if (Object.keys(changes).some((k) => k.startsWith('watch:') && !/-(art|cards)$/.test(k))) renderContinue();
    if (changes['wg:on']) { // a widget was downloaded or deleted in another tab
      const here = () => Object.keys(WIDGET_TYPES).filter(isHere).join(), before = here();
      await loadWidgets();
      if (here() !== before) widgetsChanged();
    }
    if (!changes.state || selfWrite) return;
    const fresh = (await store.get('state')).state;
    if (!fresh) return;
    state = normalize(fresh);
    if (isEditing()) resetEdits(); // changed in another tab: nothing here to go back to
    applyTypeStyle();
    renderContinue();
    refreshWeather();
    applyWallpaper();
    syncAdvanced();
    if (sdlg.open) settingsUI.refresh();
    document.body.dataset.mode = state.activeProfile;
    iconCache.clear();
    applyNight();
    applyWidgetsShown();
    applySearchOn();
    searchUI.refresh();
    renderProfiles();
    syncPlanner();
    if (!document.activeElement?.closest?.('.widget-layer .widget')) widgets.reset();
    if (!document.querySelector('dialog[open]')) renderDock();
    loadIcons(state.profiles.flatMap((p) => p.apps)); // folders in other spots catch up too
  });
}
// If BetterTab can't start (saved data damaged in some unexpected way), show a way out instead of
// a blank new tab: save a copy of what's there, or start fresh. Notes and wallpapers are kept.
function showRecovery(err) {
  note('BetterTab could not start', err);
  if (document.getElementById('btRecover')) return;
  const box = document.createElement('div');
  box.id = 'btRecover';
  box.className = 'bt-recover';
  box.innerHTML = `<div class="bt-recover-card" role="alertdialog" aria-labelledby="btRecoverTitle">
      <h2 id="btRecoverTitle">BetterTab couldn’t start</h2>
      <p>Your saved setup looks damaged. You can keep a copy of it, then start fresh. Your notes and wallpapers stay.</p>
      <div class="bt-recover-btns"><button type="button" data-k="save">Save a copy</button><button type="button" class="primary" data-k="fresh">Start fresh</button></div>
    </div>`;
  box.querySelector('[data-k="save"]').addEventListener('click', async () => {
    const all = await store.getAll().catch(() => ({}));
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(all, null, 1)], { type: 'application/json' }));
    a.download = 'bettertab-damaged-setup.json';
    a.click();
  });
  box.querySelector('[data-k="fresh"]').addEventListener('click', async () => {
    const old = (await store.get('state').catch(() => ({}))).state;
    await store.set({ 'broken:state': old ?? null, state: freshState() });
    location.reload();
  });
  document.body.append(box);
}

boot().catch(showRecovery);
