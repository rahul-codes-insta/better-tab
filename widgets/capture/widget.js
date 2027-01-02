// Sticky note: one note to jot things on.
import { linkify } from '../../js/linkify.js';

const I = {
  note: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M6 4h9l4 4v12a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1z"/><path d="M14 4v5h5M8 13h8M8 17h5"/></svg>',
};

export default {
  // (kept as "capture" so existing notes carry over)
  name: 'Sticky note',
  editFocus: '.sn-text', // Settings just puts you in the note
  description: 'A sticky note. Tap and type. Right-click to change its colour.',
  icon: I.note,
  hideName: true,
  size: '2x2',
  sizes: ['2x2', '2x4', '4x2', '4x4'],
  // Right-click colours (pastels)
  colors: [
    ['#f6d47a', 'Butter'], ['#f7bfa6', 'Peach'], ['#f5bcd3', 'Rose'], ['#d3c3f3', 'Lavender'],
    ['#b4d8f6', 'Sky'], ['#b5e3c8', 'Mint'], ['#d7e6ad', 'Pistachio'], ['#ece5d8', 'Paper'],
  ],
  create: () => ({ text: '', color: '#f6d47a', at: Date.now() }),
  mount(body, w, api) {
    const d = w.data;
    // Older Quick capture data: the draft plus kept notes become the note's text.
    if (d.text == null) {
      d.text = [d.draft, ...(d.notes || []).map((n) => n.text)].filter((t) => t && t.trim()).join('\n\n');
      d.at = d.notes?.[0]?.at || Date.now();
      delete d.draft; delete d.notes;
    }
    const card = body.closest('.widget');
    if (card) card.style.setProperty('--note', d.color || '#f6d47a');
    const ideas = ['Write something worth remembering', 'A thought, a list, a reminder…', 'What’s on your mind?', 'Jot it down before it’s gone'];
    body.innerHTML = '<textarea class="sn-text" maxlength="2000" aria-label="Sticky note"></textarea><time class="sn-date"></time>';
    const text = body.querySelector('.sn-text'), date = body.querySelector('.sn-date');
    text.placeholder = ideas[(w.id.charCodeAt(w.id.length - 1) || 0) % ideas.length];
    text.value = d.text;
    linkify(text); // web addresses in the note are clickable where they sit
    const paintDate = () => { date.textContent = new Date(d.at || Date.now()).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }); };
    let t;
    text.addEventListener('input', () => {
      d.text = text.value;
      d.at = Date.now();
      paintDate();
      clearTimeout(t);
      t = setTimeout(() => api.save(), 400);
    });
    paintDate();
  },
};
