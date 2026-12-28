// The "Saved for later" list, shared by the right-click menu (background.js) and the Tabs & saved
// panel (tabs-panel.js). Kept with the rest of BetterTab's data, so backups and Reset include it.
import * as store from './store.js';

export const LATER_KEY = 'later';
const LATER_MAX = 200;

export const isWeb = (url) => typeof url === 'string' && /^https?:\/\//i.test(url) && URL.canParse(url);

/** Only well-formed web links, newest first as saved. Backups can hold anything, so they pass through here too. */
export function cleanLater(list) {
  if (!Array.isArray(list)) return [];
  return list.filter((x) => x && isWeb(x.url))
    .map((x) => ({ url: x.url, title: String(x.title || '').slice(0, 300), at: Number(x.at) || Date.now() }))
    .slice(0, LATER_MAX);
}

export async function laterList() {
  return cleanLater((await store.get(LATER_KEY))[LATER_KEY]);
}

// One change at a time across every tab and the background worker, so two quick saves both stay.
const change = (fn) => navigator.locks.request('bettertab-later', async () => {
  await store.set({ [LATER_KEY]: cleanLater(fn(await laterList())) });
});

/** Save pages ([{ url, title }]) at the top, in the order given. One that's already there moves up. */
export function saveForLater(pages) {
  const add = pages.filter((p) => isWeb(p.url)).map((p) => ({ url: p.url, title: p.title, at: Date.now() }));
  if (!add.length) return Promise.resolve();
  const urls = new Set(add.map((p) => p.url));
  return change((list) => [...add.filter((p, i) => add.findIndex((q) => q.url === p.url) === i), ...list.filter((x) => !urls.has(x.url))]);
}

export const removeLater = (url) => change((list) => list.filter((x) => x.url !== url));
