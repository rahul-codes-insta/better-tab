// The mode schedule: Work on weekdays during work hours, Chill otherwise.
import test from 'node:test';
import assert from 'node:assert/strict';
import { modeForTime } from '../js/mode-schedule.js';

const at = (day, hour) => new Date(2026, 11, 7 + day, hour, 30);
const nine2six = { scheduleStart: 9, scheduleEnd: 18 };

test('schedule: Work on weekdays during work hours', () => {
  assert.equal(modeForTime(nine2six, at(0, 9)), 'work');   // Monday 9:30
  assert.equal(modeForTime(nine2six, at(4, 17)), 'work');  // Friday 17:30
});

test('schedule: Chill outside work hours and at weekends', () => {
  assert.equal(modeForTime(nine2six, at(0, 8)), 'chill');  // Monday 8:30
  assert.equal(modeForTime(nine2six, at(0, 18)), 'chill'); // Monday 18:30 (end hour not included)
  assert.equal(modeForTime(nine2six, at(5, 11)), 'chill'); // Saturday
  assert.equal(modeForTime(nine2six, at(6, 11)), 'chill'); // Sunday
});

test('schedule: hours across midnight', () => {
  const night = { scheduleStart: 22, scheduleEnd: 6 };
  assert.equal(modeForTime(night, at(1, 23)), 'work');
  assert.equal(modeForTime(night, at(1, 3)), 'work');
  assert.equal(modeForTime(night, at(1, 12)), 'chill');
});
