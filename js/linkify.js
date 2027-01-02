// Clickable links inside a plain text box. A <textarea> can't hold links, so a copy of its text
// is laid exactly over it, with each web address as a real link. The text box keeps the caret,
// typing and selection; only the links in the copy take clicks. Text is still stored as plain text.

// Web addresses: http(s)://… or www.…, without trailing punctuation.
const URL_RE = /\b(?:https?:\/\/|www\.)[^\s<>"'`]+/gi;
const trimUrl = (u) => u.replace(/[.,;:!?)\]}'"»]+$/, '');
const safeHref = (u) => {
  try {
    const url = new URL(/^www\./i.test(u) ? 'https://' + u : u);
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : null;
  } catch { return null; }
};

/** The web addresses in a text, with where each sits. */
export function findLinks(text) {
  const out = [];
  for (const m of String(text || '').matchAll(URL_RE)) {
    const u = trimUrl(m[0]);
    const href = u.length > 8 && safeHref(u);
    if (href) out.push({ text: u, start: m.index, end: m.index + u.length, href });
  }
  return out;
}

// What the copy must share with the text box so every line wraps in the same place.
const SAME = ['color', 'font', 'letterSpacing', 'wordSpacing', 'lineHeight', 'textIndent', 'textTransform', 'tabSize',
  'paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft', 'borderTopWidth', 'borderRightWidth', 'borderBottomWidth', 'borderLeftWidth'];

// Links inside a piece of text, as nodes for the copy.
function linkNodes(text) {
  const out = [];
  let at = 0;
  for (const l of findLinks(text)) {
    if (l.start > at) out.push(document.createTextNode(text.slice(at, l.start)));
    const a = document.createElement('a');
    a.className = 'lk-link';
    a.href = l.href;
    a.target = '_blank';
    a.tabIndex = -1; // the copy is hidden from screen readers, so it's out of the Tab order too
    a.rel = 'noopener noreferrer';
    a.title = 'Open ' + l.href;
    a.textContent = l.text;
    // the widget or panel around it must not treat this click as its own
    a.addEventListener('pointerdown', (e) => e.stopPropagation());
    out.push(a);
    at = l.end;
  }
  if (at < text.length) out.push(document.createTextNode(text.slice(at)));
  return out;
}

/**
 * Make the links in a textarea clickable where they sit.
 * Returns redraw(): call it after setting the textarea's value from code (typing redraws by itself).
 */
export function linkify(area) {
  const wrap = document.createElement('div');
  wrap.className = 'lk-wrap';
  const mirror = document.createElement('div');
  mirror.className = 'lk-mirror';
  mirror.setAttribute('aria-hidden', 'true');
  area.before(wrap);
  wrap.append(area, mirror);
  area.classList.add('lk-area');
  const redraw = () => {
    const cs = getComputedStyle(area);
    for (const k of SAME) mirror.style[k] = cs[k];
    mirror.style.borderStyle = 'solid';
    mirror.style.borderColor = 'transparent';
    // a last empty line still takes room
    mirror.replaceChildren(...linkNodes(area.value), document.createTextNode(' '));
    mirror.scrollTop = area.scrollTop;
  };
  area.addEventListener('input', redraw);
  area.addEventListener('scroll', () => { mirror.scrollTop = area.scrollTop; });
  new ResizeObserver(redraw).observe(area); // also when it's first put on the page, or its look changes size
  redraw();
  return redraw;
}
