import { saveForLater } from './later.js';
import { TODO_KEY, cleanTodos, remindersBetween, nextReminder, dayName, dateOf } from './todo-core.js';
import { fmtTime, setClock24 } from './timefmt.js';

// BetterTab's background service worker: Gmail sign-in checks, "Save for later" on right-click,
// and To-do reminders.
// Gmail accounts (js/google-widget.js) asks Gmail's inbox feed which email is signed in at
// /u/0, /u/1, … until a number isn't signed in. For that last number Gmail answers with an
// old-style "sign in required" (HTTP Basic auth), and when a page makes the request the browser
// pops up a Username / Password box over the new tab. Requests made here, in the background,
// never show that box: the answer just comes back as "not signed in".

// Second safeguard: take the "sign in required" header off Gmail's feed replies to these requests,
// so there's nothing a browser could show a sign-in box for. Re-added each time this worker starts
// (session rules last until the browser closes). If a browser refuses it, nothing else changes.
const NO_SIGNIN_BOX = {
  id: 1,
  priority: 1,
  action: { type: 'modifyHeaders', responseHeaders: [{ header: 'www-authenticate', operation: 'remove' }] },
  condition: { urlFilter: '|https://mail.google.com/mail/u/*/feed/atom', resourceTypes: ['xmlhttprequest', 'other'] },
};
try {
  chrome.declarativeNetRequest?.updateSessionRules({ removeRuleIds: [1], addRules: [NO_SIGNIN_BOX] }).catch(() => {});
} catch { /* not supported: the background request alone already avoids the box */ }

const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/;

async function readGmailSlot(u) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 8000);
  try {
    // Don't follow a redirect to Google's sign-in page; a signed-in inbox answers on its own.
    const r = await fetch(`https://mail.google.com/mail/u/${u}/feed/atom`, { credentials: 'include', redirect: 'manual', cache: 'no-store', signal: ctrl.signal });
    if (r.type === 'opaqueredirect' || !r.ok) return null;
    const xml = await r.text();
    // <title>Gmail - Inbox for name@gmail.com</title>
    const email = ((xml.match(/<title>([^<]*)<\/title>/) || [])[1]?.match(EMAIL) || xml.match(EMAIL) || [])[0];
    return email ? { index: u, email } : null;
  } catch {
    return { error: true }; // offline, or took too long: not the same as "nobody signed in here"
  } finally {
    clearTimeout(t);
  }
}

chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  // Only BetterTab's own pages ask (content scripts on websites never send this).
  if (msg?.type !== 'gmail-slot' || sender.id !== chrome.runtime.id || sender.tab?.url?.startsWith('http')) return false;
  readGmailSlot(Number(msg.u) | 0).then(reply);
  return true; // reply comes later
});

/* ---------- "Save for later" in the right-click menu (Settings → Top bar) ---------- */

const SAVE_PAGE = 'later-page', SAVE_LINK = 'later-link';
const WEB = ['http://*/*', 'https://*/*'];
const menuWanted = (state) => state?.settings?.laterMenu !== false; // on until it's turned off

let menuWork = Promise.resolve(); // one rebuild at a time, or two could add the same item twice
function buildMenu() {
  menuWork = menuWork.then(async () => {
    const { state } = await chrome.storage.local.get('state');
    await chrome.contextMenus.removeAll();
    if (!menuWanted(state)) return;
    chrome.contextMenus.create({ id: SAVE_PAGE, title: 'Save page for later', contexts: ['page'], documentUrlPatterns: WEB });
    chrome.contextMenus.create({ id: SAVE_LINK, title: 'Save link for later', contexts: ['link'], targetUrlPatterns: WEB });
  }).catch(() => {}); // the next rebuild tries again
}
chrome.runtime.onInstalled.addListener(buildMenu);
chrome.runtime.onStartup.addListener(buildMenu);
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes.state && menuWanted(changes.state.oldValue) !== menuWanted(changes.state.newValue)) buildMenu();
});
chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId === SAVE_LINK) saveForLater([{ url: info.linkUrl, title: info.selectionText || info.linkUrl }]);
  else if (info.menuItemId === SAVE_PAGE) saveForLater([{ url: info.pageUrl, title: tab?.title }]);
});

/* ---------- To-do reminders (switched on in the To-do app, which asks for notifications) ---------- */

const REMINDER = 'todo-reminder', REMINDED = 'todo-reminded'; // the alarm, and when reminders were last checked

// Announces tasks whose time has come since the last check, then sets one alarm for the next.
// Times that passed while the browser was closed are caught up when it starts.
let reminding = Promise.resolve();
function remind() {
  reminding = reminding.then(async () => {
    const got = await chrome.storage.local.get([TODO_KEY, REMINDED, 'state']);
    const data = cleanTodos(got[TODO_KEY]), now = Date.now();
    await chrome.alarms.clear(REMINDER);
    if (!data.remind || !(await chrome.permissions.contains({ permissions: ['notifications'] }))) {
      if (got[REMINDED]) await chrome.storage.local.remove(REMINDED);
      return;
    }
    const due = remindersBetween(data, got[REMINDED] || now, now);
    await chrome.storage.local.set({ [REMINDED]: now });
    const next = nextReminder(data, now);
    if (Number.isFinite(next)) await chrome.alarms.create(REMINDER, { when: next });
    setClock24(got.state?.settings?.clock24);
    const show = (id, title, message) => chrome.notifications.create(`todo:${id}`, { type: 'basic', iconUrl: chrome.runtime.getURL('assets/icon128.png'), title, message });
    for (const t of due.slice(0, 3)) await show(t.id, t.text, `${dayName(t.due)}, ${fmtTime(dateOf(t.due, t.time))}`);
    if (due.length > 3) await show('more', `${due.length - 3} more tasks are due`, 'Open To-do to see them');
  }).catch(() => {}); // the next change or start tries again
}
chrome.runtime.onInstalled.addListener(remind);
chrome.runtime.onStartup.addListener(remind);
chrome.alarms.onAlarm.addListener((a) => { if (a.name === REMINDER) remind(); });
chrome.storage.onChanged.addListener((changes, area) => { if (area === 'local' && changes[TODO_KEY]) remind(); });

function openFromReminder(id) {
  if (!id.startsWith('todo:')) return;
  chrome.notifications.clear(id);
  chrome.tabs.create({ url: chrome.runtime.getURL('newtab.html#todo') });
}
// chrome.notifications is only there once it's allowed, which can be while this worker is running.
const hearClicks = () => { if (!chrome.notifications?.onClicked.hasListener(openFromReminder)) chrome.notifications?.onClicked.addListener(openFromReminder); };
hearClicks();
chrome.permissions.onAdded.addListener(hearClicks);
