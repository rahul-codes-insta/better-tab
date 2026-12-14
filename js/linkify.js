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
const SAME = ['font', 'letterSpacing', 'wordSpacing', 'lineHeight', 'textIndent', 'textTransform', 'tabSize',
  'paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft', 'borderTopWidth', 'borderRightWidth', 'borderBottomWidth', 'borderLeftWidth'];

// A checklist line: "- [ ] task" or "- [x] done".
const CHECK_RE = /^(\s*)- \[( |x|X)\] /;

/** Tick or untick the checklist item on the line that starts at lineStart. */
export function toggleCheck(text, lineStart) {
  const m = CHECK_RE.exec(text.slice(lineStart));
  if (!m) return text;
  const at = lineStart + m[1].length + 3; // the character inside [ ]
  return text.slice(0, at) + (m[2] === ' ' ? 'x' : ' ') + text.slice(at + 1);
}

/** Make the line that holds pos a checklist item, or a plain line again. Returns [text, newPos]. */
export function toggleChecklistLine(text, pos) {
  const start = text.lastIndexOf('\n', pos - 1) + 1;
  const m = CHECK_RE.exec(text.slice(start));
  if (m) {
    const len = m[0].length - m[1].length;
    return [text.slice(0, start + m[1].length) + text.slice(start + m[0].length), Math.max(start, pos - len)];
  }
  return [text.slice(0, start) + '- [ ] ' + text.slice(start), pos + 6];
}

/**
 * Enter on a checklist line: the next line starts a new item. Enter on an empty item ends the list.
 * Returns [text, newPos], or null when the line isn't a checklist item.
 */
export function continueChecklist(text, pos) {
  const start = text.lastIndexOf('\n', pos - 1) + 1;
  const line = text.slice(start, pos);
  const m = CHECK_RE.exec(line);
  if (!m) return null;
  if (!line.slice(m[0].length).trim() && !text.slice(pos).split('\n')[0].trim()) {
    return [text.slice(0, start) + text.slice(pos), start]; // an empty item: leave the list
  }
  const add = '\n' + m[1] + '- [ ] ';
  return [text.slice(0, pos) + add + text.slice(pos), pos + add.length];
}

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
 * Make the links in a textarea clickable where they sit, and "- [ ]" lines into tickable boxes.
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

  // A change made here (not typed) goes through the same path as typing, so it's saved.
  const setText = (text, pos) => {
    area.value = text;
    if (pos != null) area.setSelectionRange(pos, pos);
    area.dispatchEvent(new Event('input', { bubbles: true }));
  };

  const redraw = () => {
    const cs = getComputedStyle(area);
    for (const k of SAME) mirror.style[k] = cs[k];
    mirror.style.borderStyle = 'solid';
    mirror.style.borderColor = 'transparent';
    const text = area.value, parts = [];
    let lineStart = 0;
    for (const line of text.split('\n')) {
      const m = CHECK_RE.exec(line);
      if (m) {
        if (m[1]) parts.push(document.createTextNode(m[1]));
        // The box takes the place of "- [ ]" exactly, so the text after it stays where it is.
        const box = document.createElement('span');
        const done = m[2] !== ' ';
        box.className = 'lk-check' + (done ? ' on' : '');
        box.textContent = m[0].slice(m[1].length);
        box.title = done ? 'Mark as not done' : 'Mark as done';
        const at = lineStart;
        box.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); });
        box.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); setText(toggleCheck(area.value, at)); });
        parts.push(box);
        const rest = document.createElement('span');
        if (done) rest.className = 'lk-done';
        rest.append(...linkNodes(line.slice(m[0].length)));
        parts.push(rest);
      } else parts.push(...linkNodes(line));
      parts.push(document.createTextNode('\n'));
      lineStart += line.length + 1;
    }
    parts.pop();
    parts.push(document.createTextNode(' ')); // a last empty line still takes room
    mirror.replaceChildren(...parts);
    mirror.scrollTop = area.scrollTop;
  };
  area.addEventListener('input', redraw);
  area.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || e.shiftKey || e.isComposing || area.selectionStart !== area.selectionEnd) return;
    const next = continueChecklist(area.value, area.selectionStart);
    if (next) { e.preventDefault(); setText(...next); }
  });
  area.addEventListener('scroll', () => { mirror.scrollTop = area.scrollTop; });
  // a new size can change where lines wrap
  new ResizeObserver(() => { mirror.scrollTop = area.scrollTop; }).observe(area);
  redraw();
  redraw.toggleLine = () => setText(...toggleChecklistLine(area.value, area.selectionStart));
  return redraw;
}
