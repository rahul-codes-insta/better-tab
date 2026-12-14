// BetterTab's background service worker.
//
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

/* ---------- Save for later (right-click menu) ---------- */
// Only once "Save for later from the right-click menu" is on in Settings → Extras, which grants the
// optional contextMenus permission. The list lives in chrome.storage.local under "later", and the
// Tabs panel on the new tab shows it.
const LATER_KEY = 'later';
let laterClicks = false;

async function saveForLater(url, title) {
  if (!/^https?:\/\//i.test(url || '')) return;
  const got = await chrome.storage.local.get(LATER_KEY);
  const list = (Array.isArray(got[LATER_KEY]) ? got[LATER_KEY] : []).filter((x) => x.url !== url);
  list.unshift({ url, title: String(title || '').slice(0, 300), at: Date.now() });
  await chrome.storage.local.set({ [LATER_KEY]: list.slice(0, 200) });
}

async function setupLaterMenu() {
  if (!chrome.contextMenus) return; // permission not granted
  const { state } = await chrome.storage.local.get('state');
  await chrome.contextMenus.removeAll();
  if (!state?.settings?.laterMenu) return;
  chrome.contextMenus.create({ id: 'bt-later-page', title: 'Save page for later in BetterTab', contexts: ['page'], documentUrlPatterns: ['http://*/*', 'https://*/*'] });
  chrome.contextMenus.create({ id: 'bt-later-link', title: 'Save link for later in BetterTab', contexts: ['link'], targetUrlPatterns: ['http://*/*', 'https://*/*'] });
}
// Registered straight away when the worker starts, so a click that woke it isn't missed.
function listenLaterClicks() {
  if (laterClicks || !chrome.contextMenus) return;
  laterClicks = true;
  chrome.contextMenus.onClicked.addListener((info, tab) => {
    if (info.menuItemId === 'bt-later-link') saveForLater(info.linkUrl, info.selectionText || info.linkUrl);
    else if (info.menuItemId === 'bt-later-page') saveForLater(info.pageUrl || tab?.url, tab?.title);
  });
}
try {
  listenLaterClicks();
  if (chrome.contextMenus) setupLaterMenu().catch(() => {});
  chrome.permissions?.onAdded.addListener(() => { listenLaterClicks(); setupLaterMenu().catch(() => {}); });
  chrome.runtime.onInstalled.addListener(() => setupLaterMenu().catch(() => {}));
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local' || !changes.state) return;
    const was = !!changes.state.oldValue?.settings?.laterMenu, now = !!changes.state.newValue?.settings?.laterMenu;
    if (was !== now) setupLaterMenu().catch(() => {});
  });
} catch { /* menus not available */ }
