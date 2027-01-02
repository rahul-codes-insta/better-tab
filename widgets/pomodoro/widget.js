// Pomodoro: focus and break timer. Its look is in widget.css.
// The planner's top bar runs the same timer with the exported functions below.
import { chime } from '../../js/chime.js';
import { I as PIC, clock, hhmm, calm, range } from '../../js/widget-kit.js';

const dayKey = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const I = {
  pomo: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><circle cx="12" cy="13" r="7.5"/><path d="M12 13V9.5M9 3.5h6"/></svg>',
  skip: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M5.5 6.6v10.8a.9.9 0 0 0 1.4.75l8.1-5.4a.9.9 0 0 0 0-1.5L6.9 5.85a.9.9 0 0 0-1.4.75z"/><rect x="16.5" y="5.5" width="2.4" height="13" rx="1.2"/></svg>',
};
/** The timer inside its data, filled in where something is missing. The planner's top bar uses these too. */
export function pomoEnsure(d) {
  d.focus = d.focus || 25;
  d.short = d.short || 5;
  d.long = d.long || 15;
  d.every = d.every || 4;
  d.round = d.round || 0;
  const today = dayKey(new Date());
  if (d.day !== today) { d.day = today; d.today = 0; }
  if (!d.run) d.run = { phase: 'focus', left: d.focus * 60, running: false };
  return d.run;
}
const pomoSkip = new Map(); // widget id -> skip(), for the settings' Skip button
const pomoLen = (d, phase) => (phase === 'focus' ? d.focus : phase === 'long' ? d.long : d.short) * 60;
/** Seconds left. */
export const pomoLeft = (d) => (d.run.running ? Math.max(0, Math.round((d.run.endsAt - Date.now()) / 1000)) : d.run.left);
export function pomoToggle(d) {
  const run = pomoEnsure(d);
  if (run.running) { run.left = pomoLeft(d); run.running = false; } else { run.endsAt = Date.now() + run.left * 1000; run.running = true; }
}
/** Five more minutes, say. */
export function pomoMore(d, secs) {
  const run = pomoEnsure(d);
  if (run.running) run.endsAt += secs * 1000; else run.left += secs;
  run.extra = (run.extra || 0) + secs;
}
/** To another kind of session. What was focused on until now still counts. */
export function pomoGo(d, phase) {
  const run = pomoEnsure(d);
  if (run.phase === 'focus') pomoLog(d);
  Object.assign(run, { phase, running: false, extra: 0, left: pomoLen(d, phase) });
}
/** What was focused on, by day: d.log[day] = [[minute of the day it began, minutes, task], …]. For the planner's Focus page. */
function pomoLog(d) {
  const run = d.run, mins = Math.round((pomoLen(d, 'focus') + (run.extra || 0) - pomoLeft(d)) / 60);
  if (mins < 1) return;
  const end = Math.min(Date.now(), run.running ? run.endsAt : Infinity), from = new Date(end - mins * 60000), day = dayKey(from);
  d.log ||= {};
  (d.log[day] ||= []).push([from.getHours() * 60 + from.getMinutes(), mins, (d.task || '').slice(0, 60)]);
  for (const k of Object.keys(d.log).sort().slice(0, -190)) delete d.log[k];
}
/** The session is over, or skipped: on to the next one. */
export function pomoFinish(d) {
  const run = d.run;
  if (run.phase === 'focus') pomoLog(d);
  run.extra = 0;
  if (d.chime !== false) { try { chime(); } catch { /* no audio */ } }
  if (run.phase === 'focus') {
    d.round = (d.round || 0) + 1;
    d.today = (d.today || 0) + 1;
    run.phase = d.round % d.every === 0 ? 'long' : 'short';
  } else run.phase = 'focus';
  run.left = pomoLen(d, run.phase);
  run.running = false;
  if (run.phase === 'focus' ? d.autoFocus : d.autoBreak) pomoToggle(d);
}
const phaseName = (p) => (p === 'focus' ? 'Focus' : p === 'long' ? 'Long break' : 'Break');

export default {
  name: 'Pomodoro',
  description: 'Focus timer with breaks. A ring of small lines goes out as time passes.',
  icon: I.pomo,
  hideName: true, // the timer says what it is
  theme: {}, themes: [['glass', 'Glass'], ['own', 'Dark'], ['white', 'White']],
  size: '2x2',
  sizes: ['2x2', '2x4', '4x2', '4x4'],
  create: () => ({ focus: 25, short: 5, long: 15, every: 4, chime: true, goal: 8 }),
  mount(body, w, api) {
    const d = w.data, S = w.size, small = S === '2x2';
    pomoEnsure(d);
    if (d.auto !== undefined) { d.autoBreak = d.autoFocus = !!d.auto; delete d.auto; } // older single switch
    const N = S === '4x4' ? 60 : 40; // lines in the ring
    const name = '<span class="pm-name"></span>', rounds = '<div class="pm-rounds" aria-hidden="true"></div>';
    const go = '<button type="button" class="pm-go"></button>', skip = `<button type="button" class="pm-skip">${I.skip}</button>`;
    const ring = (cls) => `<svg class="pm-ring ${cls} ${S === '4x4' ? 'fine' : ''}" viewBox="-50 -50 100 100" aria-hidden="true">${range(N, (i) => `<path transform="rotate(${(i + 0.5) * (360 / N)})"/>`).join('')}</svg>`;
    const dial = `<div class="pm-dial">${ring('')}${ring('lit')}
      <div class="pm-in"><div class="pm-time"></div>${small ? go : '<div class="pm-ends"></div>'}</div></div>`;
    const top = `<div class="pm-top">${name}${rounds}</div>`;
    const task = '<input class="pm-task" maxlength="60" placeholder="What’s the task?" aria-label="Focus task">';
    const words = `${task}<div class="pm-meta"></div>`;
    body.innerHTML = `<div class="dw pm">${
      small ? `${name}${rounds}${dial}${skip}`
        : S === '4x2' ? `${dial}<div class="pm-side">${top}${task}<div class="pm-foot"><div class="pm-meta"></div>${skip}${go}</div></div>`
          : S === '2x4' ? `${top}${dial}<div class="pm-side">${task}<div class="pm-foot"><div class="pm-meta"></div>${skip}${go}</div></div>`
            : `${top}${dial}<div class="pm-side"><div class="pm-words">${words}</div>${skip}${go}</div>`}</div>`;
    const $ = (c) => body.querySelector(c), root = $('.pm'), lines = [...body.querySelectorAll('.pm-ring.lit path')];
    const put = (el, text) => { if (el && el.textContent !== text) el.textContent = text; };
    const say = (b, text) => { if (b.title !== text) { b.title = text; b.setAttribute('aria-label', text); } };
    const box = $('.pm-task');
    if (box) {
      box.value = d.task || '';
      box.hidden = d.showTask === false;
      box.addEventListener('change', () => { d.task = box.value.trim(); api.save(); });
      box.addEventListener('keydown', (e) => { if (e.key === 'Enter') box.blur(); });
    }
    $('.pm-rounds').hidden = d.showDots === false;

    let phase = '', icon = '', sweep = 0;
    function paint() {
      const run = pomoEnsure(d), secs = pomoLeft(d), total = pomoLen(d, run.phase), every = d.every;
      const time = `${String(Math.floor(secs / 60)).padStart(2, '0')}:${String(secs % 60).padStart(2, '0')}`;
      put($('.pm-time'), time);
      $('.pm-time').classList.toggle('long', time.length > 5);
      put($('.pm-name'), small && run.phase === 'long' ? 'Break' : phaseName(run.phase)); // no room for "Long" beside the ring
      root.classList.toggle('brk', run.phase !== 'focus');
      root.classList.toggle('going', run.running);
      root.classList.toggle('held', !run.running && secs < total);

      // A new session lights the ring line by line.
      if (phase && phase !== run.phase && !calm()) {
        lines.forEach((l, i) => { l.style.transitionDelay = `${i * (600 / N)}ms`; });
        clearTimeout(sweep);
        sweep = setTimeout(() => lines.forEach((l) => { l.style.transitionDelay = ''; }), 1000);
      }
      phase = run.phase;
      // What's lit is the time left. The two ends stand out once some has gone.
      const gone = Math.min(N - (secs > 0 ? 1 : 0), Math.floor((1 - secs / total) * N + 1e-6)), cut = gone > 0 && gone < N;
      lines.forEach((l, i) => { l.classList.toggle('on', i >= gone); l.classList.toggle('end', cut && (i === gone || i === N - 1)); });

      const now = run.running ? 'pause' : 'play';
      if (icon !== now) { icon = now; $('.pm-go').innerHTML = PIC[now]; }
      say($('.pm-go'), run.running ? 'Pause' : secs === total ? 'Start' : 'Resume');
      // The skip button says exactly where it goes next.
      const next = run.phase !== 'focus' ? 'focus' : ((d.round || 0) + 1) % every === 0 ? 'long' : 'short';
      say($('.pm-skip'), `Skip to ${phaseName(next).toLowerCase()}`);

      // Focus sessions finished in this round of `every`.
      const dots = $('.pm-rounds'), done = run.phase === 'long' ? every : (d.round || 0) % every;
      if (dots.childElementCount !== every) { dots.innerHTML = '<i></i>'.repeat(every); dots.classList.toggle('many', every > 5); }
      [...dots.children].forEach((x, i) => x.classList.toggle('on', i < done));

      const end = new Date(run.running ? run.endsAt : 0);
      put($('.pm-ends'), run.running ? `Until ${clock(hhmm(end.getHours() * 60 + end.getMinutes()))}` : secs === total ? 'Ready' : 'Paused');
      put($('.pm-meta'), d.goal ? `${d.today || 0} of ${d.goal} today` : `${d.today || 0} today`);
    }
    function finish() {
      pomoFinish(d);
      api.save();
      paint();
    }
    $('.pm-go').addEventListener('click', () => {
      pomoToggle(d);
      api.save();
      paint();
    });
    $('.pm-skip').addEventListener('click', finish);
    pomoSkip.set(w.id, finish);
    const timer = setInterval(() => {
      if (!body.isConnected) return clearInterval(timer);
      if (d.run.running && pomoLeft(d) <= 0) finish();
      else paint();
    }, 250);
    paint();
  },
  chips: (w) => [
    { label: 'Rounds', title: 'Finished focus sessions in this round', get: () => w.data.showDots !== false, set: (v) => { w.data.showDots = v; } },
    { label: 'Focus task', title: 'A line for what you are working on (bigger sizes)', get: () => w.data.showTask !== false, set: (v) => { w.data.showTask = v; } },
    { label: 'Chime', get: () => w.data.chime !== false, set: (v) => { w.data.chime = v; } },
  ],
  settings: (w) => {
    const d = w.data;
    // Changing a length resets the waiting (not running) timer to it.
    const fresh = () => { const run = d.run; if (run && !run.running) run.left = pomoLen(d, run.phase); };
    const preset = () => [d.focus, d.short, d.long].join('/');
    return [
      {
        label: 'Preset', choice: [['25/5/15', 'Classic'], ['50/10/20', 'Deep'], ['15/3/10', 'Quick']],
        hint: 'Classic 25/5 · Deep 50/10 · Quick 15/3', redraw: true,
        get: () => preset(), set: (v) => { [d.focus, d.short, d.long] = v.split('/').map(Number); fresh(); },
      },
      { label: 'Focus', redraw: true, stepper: { min: 5, max: 120, step: 5, unit: 'min' }, get: () => d.focus || 25, set: (v) => { d.focus = v; fresh(); } },
      { label: 'Break', redraw: true, stepper: { min: 1, max: 30, step: 1, unit: 'min' }, get: () => d.short || 5, set: (v) => { d.short = v; fresh(); } },
      { label: 'Long break', redraw: true, stepper: { min: 5, max: 60, step: 5, unit: 'min' }, get: () => d.long || 15, set: (v) => { d.long = v; fresh(); } },
      { label: 'Long break after', stepper: { min: 2, max: 8, step: 1, unit: 'sessions' }, get: () => d.every || 4, set: (v) => { d.every = v; } },
      { label: 'Daily goal', stepper: { min: 0, max: 16, step: 1, unit: 'sessions', zero: 'Off' }, get: () => d.goal ?? 8, set: (v) => { d.goal = v; } },
      { label: 'Start breaks on their own', get: () => !!d.autoBreak, set: (v) => { d.autoBreak = v; } },
      { label: 'Start focus on its own', hint: 'After a break ends', get: () => !!d.autoFocus, set: (v) => { d.autoFocus = v; } },
      {
        actions: [
          { label: 'Skip', run: () => { pomoSkip.get(w.id)?.(); } },
          { label: 'Reset', title: 'Back to the start of a focus session', run: () => { d.run = { phase: 'focus', left: (d.focus || 25) * 60, running: false }; d.round = 0; } },
          { label: 'Clear', title: 'Clear today’s session count', disabled: () => !d.today, run: () => { d.today = 0; } },
        ],
      },
    ];
  },
};
