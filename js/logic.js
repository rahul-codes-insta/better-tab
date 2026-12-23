// Small pure pieces of BetterTab's logic, kept apart from the page so they can be tested in Node
// (tests/logic.test.mjs). Nothing here touches the DOM or chrome.* APIs.

export const LATER_KEY = 'later';
const LATER_MAX = 200;
const isWeb = (u) => /^https?:\/\//i.test(u || '');

/**
 * True when an address typed into a "site" field names a scheme other than http(s), like
 * javascript:, chrome: or javascript:123@evil.example. A plain host with a port ("gitlab.example.com:8443",
 * "example.com:", "localhost:8080/x") is not a scheme: those get https:// added.
 */
export function isOtherScheme(input) {
  const s = String(input || '').trim();
  if (/^https?:\/\//i.test(s)) return false;
  if (!/^[a-z][a-z0-9+.-]*:/i.test(s)) return false;
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(s)) return true; // chrome://, file:///, …
  return !/^[a-z0-9.-]+:\d*(?:[/?#]|$)/i.test(s); // host, colon, optional port digits, then path or end
}

/**
 * True only for absolute http:// and https:// links. External links (RSS items, calendar entries,
 * restored backups) can carry javascript:, data: or file: addresses; those are refused.
 */
export function isSafeUrl(url) {
  if (typeof url !== 'string') return false;
  try {
    const { protocol } = new URL(url);
    return protocol === 'https:' || protocol === 'http:';
  } catch { return false; }
}

/**
 * Fetched HTML, ready for DOMParser: inline handlers (onload="…", onerror=…) removed. They never run
 * in a parsed document, but Chrome still reports each one as a CSP violation on chrome://extensions.
 * With headOnly, just the <head> (names, icons and meta tags live there).
 */
export function inertHtml(html, { headOnly = false } = {}) {
  let s = String(html || '');
  if (headOnly) { const end = s.search(/<\/head\s*>/i); if (end > 0) s = s.slice(0, end); }
  return s.replace(/\son[a-z]+\s*=\s*(\"[^\"]*\"|'[^']*'|[^\s>]+)/gi, '');
}

/** Saved for later, from a backup or sync: keep only well-formed web links. */
export function cleanLater(v) {
  if (!Array.isArray(v)) return null;
  return v.filter((x) => x && typeof x.url === 'string' && isWeb(x.url))
    .map((x) => ({ url: x.url, title: String(x.title || '').slice(0, 300), at: Number(x.at) || Date.now() }))
    .slice(0, LATER_MAX);
}

/**
 * The Google apps menu's favourites after an edit. names is the saved order, name is the app being
 * moved, toFav adds it to (or keeps it in) the favourites, and before is the fav it was dropped on
 * (or null to append). Dropping on a favourite puts it just before that tile, whichever way it
 * moved: the target index is counted after the dragged app has been taken out.
 */
export function moveFavourite(favs, name, toFav, before) {
  const out = favs.filter((n) => n !== name);
  if (!toFav) return out;
  const at = before == null ? -1 : favs.indexOf(before);
  if (at < 0) return [...out, name];
  const from = favs.indexOf(name);
  out.splice(from >= 0 && from < at ? at - 1 : at, 0, name);
  return out;
}

/**
 * The mode schedule: Work on weekdays (Mon–Fri) from scheduleStart to scheduleEnd (hours, 0–23,
 * end not included), Chill otherwise. Start after end means hours across midnight, like 22–6.
 */
export function modeForTime(settings, now = new Date()) {
  const day = now.getDay(), h = now.getHours();
  const a = Number(settings.scheduleStart) || 0, b = Number(settings.scheduleEnd) || 0;
  const inHours = a <= b ? h >= a && h < b : h >= a || h < b;
  return day >= 1 && day <= 5 && inHours ? 'work' : 'chill';
}

/**
 * What a backup may restore, checked before anything is saved. Only three things come in: the
 * main state (apps, modes, widgets, settings), notes, and app icons. Everything else in the file
 * (update records, sign-ins, caches) is ignored: those belong to this computer only, and a file
 * from someone else must never be able to set them (e.g. where Update now downloads from).
 * Throws when the file isn't a usable backup, so a broken file can't leave the new tab blank.
 * Apps with unsafe links are dropped; built-in Notes links are pointed at this browser's page.
 */
export function checkBackup(data, notesUrl = '') {
  const obj = (v) => v && typeof v === 'object' && !Array.isArray(v);
  if (!obj(data) || !obj(data.state)) throw new Error('not a backup');
  const st = data.state;
  if (!Array.isArray(st.profiles) || !st.profiles.length || st.profiles.length > 20) throw new Error('no modes');
  for (const p of st.profiles) {
    if (!obj(p) || typeof p.id !== 'string' || !p.id || p.id.length > 60) throw new Error('bad mode');
    if (p.apps != null && !Array.isArray(p.apps)) throw new Error('bad apps');
    if (p.widgets != null && !Array.isArray(p.widgets)) throw new Error('bad widgets');
    p.apps = (p.apps || []).filter((a) => obj(a) && typeof a.id === 'string' && (a.builtin === 'notes' || isSafeUrl(a.url)));
    for (const a of p.apps) if (a.builtin === 'notes') a.url = typeof notesUrl === 'string' ? notesUrl : '';
    p.widgets = (p.widgets || []).filter((w) => obj(w) && typeof w.id === 'string' && typeof w.type === 'string');
    if (typeof p.name !== 'string') p.name = p.id;
  }
  if (st.settings != null && !obj(st.settings)) throw new Error('bad settings');
  if (!st.profiles.some((p) => p.id === st.activeProfile)) st.activeProfile = st.profiles[0].id;
  const out = { state: st };
  if (obj(data.notes) && Array.isArray(data.notes.list)) {
    out.notes = { ...data.notes, list: data.notes.list.filter((n) => obj(n) && typeof n.id === 'string') };
  }
  const later = cleanLater(data[LATER_KEY]);
  if (later) out[LATER_KEY] = later;
  for (const [k, v] of Object.entries(data)) {
    if (/^icon:[\w-]{1,60}$/.test(k) && typeof v === 'string' && v.startsWith('data:image/') && v.length < 3e6) out[k] = v;
  }
  return out;
}

