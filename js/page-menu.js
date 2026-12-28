// Right-click on an empty part of the page: a short menu for the things people come here to change.
// Apps, widgets, links and text boxes keep their own menus.

// The page's own layers. A right-click counts as "empty" only when it lands on one of these itself.
const EMPTY = 'html, body, .wall, .sky-shade, .night-shade, .widget-layer, .time, .topbar, .top-actions, .dock-wrap, .dock-stack';

/** items: [{ label, icon (svg, or a function giving one), run() } | null for a line] */
export function initPageMenu(items) {
  const menu = document.createElement('div');
  menu.className = 'menu';
  menu.id = 'pageMenu';
  menu.hidden = true;
  menu.setAttribute('role', 'menu');
  menu.setAttribute('aria-label', 'Page');
  for (const it of items) {
    if (!it) { menu.append(document.createElement('hr')); continue; }
    const b = document.createElement('button');
    b.type = 'button';
    b.setAttribute('role', 'menuitem');
    b.innerHTML = typeof it.icon === 'function' ? it.icon() : it.icon;
    b.append(it.label);
    b.addEventListener('click', () => { close(); it.run(); });
    menu.append(b);
  }
  document.body.append(menu);
  const buttons = [...menu.querySelectorAll('button')];
  function close() { menu.hidden = true; }

  document.addEventListener('contextmenu', (e) => {
    if (menu.contains(e.target)) { e.preventDefault(); return; }
    close();
    if (e.defaultPrevented || !e.target.matches(EMPTY) || document.querySelector('dialog:modal, .tb-scrim')) return;
    e.preventDefault();
    menu.hidden = false;
    menu.style.left = `${Math.max(8, Math.min(e.clientX, innerWidth - menu.offsetWidth - 8))}px`;
    menu.style.top = `${Math.max(8, Math.min(e.clientY, innerHeight - menu.offsetHeight - 8))}px`;
    buttons[0].focus({ preventScroll: true, focusVisible: false });
  });
  document.addEventListener('pointerdown', (e) => { if (!menu.contains(e.target)) close(); });
  menu.addEventListener('keydown', (e) => {
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (step) {
      e.preventDefault();
      buttons[(buttons.indexOf(document.activeElement) + step + buttons.length) % buttons.length].focus();
    }
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
  addEventListener('blur', close);
}
