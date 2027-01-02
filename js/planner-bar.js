// The bar at the left in planner mode: the pages, and your apps in a second one below that takes the room that's left.
import { morph, ico } from './widget-kit.js';

export const SETTINGS = ico('<path d="M4 8h9M17 8h3M4 16h3M11 16h9"/><circle cx="15" cy="8" r="2"/><circle cx="9" cy="16" r="2"/>');

/** env: pages() → [[id, name, icon]], go(id), tiles() → the apps' links, appMenu(event). */
export function createBar(side, env) {
  side.innerHTML = '<nav class="pl-rail" aria-label="Planner"><span class="pl-thumb" aria-hidden="true"></span><div class="pl-pages"></div></nav><div class="pl-apps" role="list" aria-label="Apps"><div></div></div><div class="pl-tip" aria-hidden="true"></div>';
  const $ = (s) => side.querySelector(s);
  const pages = $('.pl-pages'), apps = $('.pl-apps'), row = apps.firstChild, tip = $('.pl-tip'), thumb = $('.pl-thumb');

  pages.addEventListener('click', (e) => { const b = e.target.closest('[data-page]'); if (b) env.go(b.dataset.page); });
  side.addEventListener('keydown', (e) => {
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key], all = step && [...side.querySelectorAll('button, a')];
    if (step) { e.preventDefault(); all[(all.indexOf(document.activeElement) + step + all.length) % all.length]?.focus(); }
  });

  // Too little room for even one app: the bar goes rather than showing a slice of it.
  const edges = () => {
    apps.classList.toggle('none', !row.children.length || apps.clientHeight < row.firstChild.offsetHeight + 14);
    apps.classList.toggle('up', row.scrollTop > 4);
    apps.classList.toggle('down', row.scrollTop + row.clientHeight < row.scrollHeight - 4);
  };
  new ResizeObserver(edges).observe(apps);
  row.addEventListener('scroll', () => { edges(); tip.classList.remove('in'); }, { passive: true });
  row.addEventListener('contextmenu', (e) => { tip.classList.remove('in'); env.appMenu(e); });
  const name = (e) => {
    const t = e.target.closest?.('.tile');
    if (!t) return;
    const r = t.getBoundingClientRect(), s = side.getBoundingClientRect();
    tip.textContent = t.getAttribute('aria-label');
    tip.style.top = `${r.top - s.top + r.height / 2}px`;
    tip.style.left = `${r.right - s.left + 8}px`;
    tip.classList.add('in');
  };
  row.addEventListener('pointerover', name);
  row.addEventListener('focusin', name);
  for (const x of ['pointerout', 'focusout']) row.addEventListener(x, () => tip.classList.remove('in'));

  return {
    draw(now) {
      const t = document.createElement('template');
      t.innerHTML = `<div class="pl-pages">${env.pages().map(([k, n, icon]) => `<button type="button" data-k="${k}" data-page="${k}" ${k === now ? 'aria-current="page"' : ''}>${icon}<span>${n}</span></button>`).join('')}</div>`;
      morph(pages, t.content.firstChild);
      const b = pages.querySelector('[aria-current]'); // the white pill glides to it
      if (b) { thumb.style.height = `${b.offsetHeight}px`; thumb.style.translate = `0 ${b.offsetTop}px`; }
    },
    drawApps() { row.replaceChildren(...env.tiles()); edges(); },
  };
}
