import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateDay, calendarDate, formatCountdown, formatDates, getSchedule, remainingFraction, validTimeZone } from '../src/prayer.js';

const dhaka = { latitude: 23.8103, longitude: 90.4125, timeZone: 'Asia/Dhaka' };
const settings = { method: 'Karachi', madhab: 'Hanafi' };
const instant = new Date('2026-03-10T06:00:00Z');

test('calendar date uses the location time zone, including across midnight', () => {
  const date = calendarDate(new Date('2026-03-09T20:00:00Z'), 'Asia/Dhaka');
  assert.deepEqual([date.getFullYear(), date.getMonth(), date.getDate()], [2026, 2, 10]);
  const yesterday = calendarDate(new Date('2026-03-09T20:00:00Z'), 'Asia/Dhaka', -1);
  assert.equal(yesterday.getDate(), 9);
});

test('calculates current and next prayer, including next day and pre-Fajr Isha', () => {
  const day = calculateDay(dhaka, settings, instant).times;
  const duringAsr = getSchedule(dhaka, settings, new Date(day.asr.getTime() + 60000));
  assert.equal(duringAsr.current.name, 'asr');
  assert.equal(duringAsr.next.name, 'maghrib');
  const afterIsha = getSchedule(dhaka, settings, new Date(day.isha.getTime() + 60000));
  assert.equal(afterIsha.current.name, 'isha');
  assert.equal(afterIsha.next.name, 'fajr');
  assert.ok(afterIsha.next.time > day.isha);
  const beforeFajr = getSchedule(dhaka, settings, new Date(day.fajr.getTime() - 60000));
  assert.equal(beforeFajr.current.name, 'isha');
  assert.equal(beforeFajr.next.time.getTime(), day.fajr.getTime());
});

test('Fajr ends at sunrise and the next prayer is Dhuhr', () => {
  const day = calculateDay(dhaka, settings, instant);
  const fajr = getSchedule(dhaka, settings, new Date(day.times.fajr.getTime() + 60000));
  assert.equal(fajr.currentEnd.getTime(), day.sunrise.getTime());
  const schedule = getSchedule(dhaka, settings, new Date(day.sunrise.getTime() + 60000));
  assert.equal(schedule.current, null);
  assert.equal(schedule.currentEnd, null);
  assert.equal(schedule.next.name, 'dhuhr');
});

test('Asr method, special times, and forbidden period lengths are applied', () => {
  const standard = calculateDay(dhaka, { ...settings, madhab: 'Shafi' }, instant);
  const hanafi = getSchedule(dhaka, settings, instant);
  assert.ok(hanafi.today.times.asr > standard.times.asr);
  assert.ok(hanafi.tahajjud > hanafi.today.times.maghrib);
  assert.ok(hanafi.tahajjud < hanafi.tahajjudEnd);
  assert.equal(hanafi.forbidden.sunrise[1] - hanafi.forbidden.sunrise[0], 15 * 60000);
  assert.equal(hanafi.forbidden.noon[1] - hanafi.forbidden.noon[0], 10 * 60000);
  assert.equal(hanafi.forbidden.sunset[1] - hanafi.forbidden.sunset[0], 15 * 60000);
});

test('invalid input and unresolved polar times produce explicit errors', () => {
  assert.equal(validTimeZone('Not/AZone'), false);
  assert.equal(validTimeZone(''), false);
  assert.throws(() => calculateDay({ ...dhaka, latitude: 91 }, settings, instant), /valid coordinates/);
  assert.throws(() => calculateDay({ latitude: 89, longitude: 0, timeZone: 'UTC' }, settings, new Date('2026-06-21T12:00:00Z')), /cannot be calculated/);
});

test('countdown rounds up to seconds and progress represents remaining time', () => {
  assert.equal(formatCountdown(61001), '1m 2s');
  assert.equal(formatCountdown(3600000), '1h 0m 0s');
  assert.equal(formatCountdown(-1000), '0m 0s');
  assert.equal(remainingFraction(1000, 5000, 1000), 1);
  assert.equal(remainingFraction(1000, 5000, 3000), 0.5);
  assert.equal(remainingFraction(1000, 5000, 6000), 0);
  assert.equal(remainingFraction(1000, 1000, 1000), 0);
});

test('Gregorian and Hijri dates use the location date and support Bangla', () => {
  const now = new Date('2026-03-09T20:00:00Z');
  assert.deepEqual(formatDates(now, 'Asia/Dhaka'), {
    gregorian: 'Tuesday, March 10, 2026', hijri: 'Ramadan 21, 1447 AH',
  });
  assert.match(formatDates(now, 'UTC').hijri, /20/);
  const bangla = formatDates(now, 'Asia/Dhaka', 'bn');
  assert.match(bangla.gregorian, /১০ মার্চ, ২০২৬/);
  assert.match(bangla.hijri, /২১ রমজান, ১৪৪৭ হিজরি/);
});
