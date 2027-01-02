// Which mode the schedule asks for (Settings → Modes → Switch by schedule). Kept apart from the page so it can be tested.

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
