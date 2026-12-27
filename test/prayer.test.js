import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateDay, calendarDate, formatCountdown, formatDates, getSchedule, remainingFraction, specialPeriod, validTimeZone } from '../src/prayer.js';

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

test('Tahajjud shows the night in progress before Fajr and the coming night after it', () => {
  const night = getSchedule(dhaka, settings, new Date('2026-03-09T21:30:00Z'));
  assert.equal(night.tahajjudToday, true);
  assert.equal(calendarDate(night.tahajjud, 'Asia/Dhaka').getDate(), 10);
  assert.equal(night.tahajjudEnd.getTime(), night.today.times.fajr.getTime());
  const day = getSchedule(dhaka, settings, instant);
  assert.equal(day.tahajjudToday, false);
  assert.equal(calendarDate(day.tahajjudEnd, 'Asia/Dhaka').getDate(), 11);
});

test('keeps working between midnight and a late Isha', () => {
  const nantes = { latitude: 47.218, longitude: -1.553, timeZone: 'Europe/Paris' };
  const schedule = getSchedule(nantes, { method: 'MuslimWorldLeague', madhab: 'Shafi' }, new Date('2026-06-20T22:05:00Z'));
  assert.equal(schedule.current.name, 'maghrib');
  assert.equal(schedule.next.name, 'isha');
});

test('minute adjustments move prayers, Sehri and Iftar but not the sun', () => {
  const plain = calculateDay(dhaka, settings, instant);
  const adjusted = calculateDay(dhaka, { ...settings, adjustments: { fajr: 2, maghrib: 2, isha: -5, sehri: 3 } }, instant);
  const moved = (name) => (adjusted.times[name] - plain.times[name]) / 60000;
  assert.deepEqual(['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'].map(moved), [2, 0, 0, 2, -5]);
  assert.equal((adjusted.times.fajr - adjusted.sehri) / 60000, 3);
  assert.equal(adjusted.sunrise.getTime(), plain.sunrise.getTime());
  assert.equal(adjusted.times.sunset.getTime(), plain.times.sunset.getTime());
  assert.equal(adjusted.solarNoon.getTime(), plain.solarNoon.getTime());
});

test('Hijri adjustment shifts only the Hijri date', () => {
  const now = new Date('2026-03-09T20:00:00Z');
  assert.deepEqual(formatDates(now, 'Asia/Dhaka', 'en', -1), {
    gregorian: 'Tuesday, March 10, 2026', hijri: 'Ramadan 20, 1447 AH',
  });
});

test('Hijri months are named by the app, not the browser', (t) => {
  // Some browsers have the Hijri calendar but no month names, and give a number instead.
  const original = Intl.DateTimeFormat.prototype.formatToParts;
  t.mock.method(Intl.DateTimeFormat.prototype, 'formatToParts', function (date) {
    const parts = original.call(this, date);
    if (!this.resolvedOptions().calendar.startsWith('islamic')) return parts;
    return parts.map((part) => (part.type === 'month' && !/^\d+$/.test(part.value) ? { ...part, value: '9' } : part));
  });
  const now = new Date('2026-03-10T06:00:00Z');
  assert.equal(formatDates(now, 'Asia/Dhaka').hijri, 'Ramadan 21, 1447 AH');
  assert.equal(formatDates(now, 'Asia/Dhaka', 'bn').hijri, '২১ রমজান, ১৪৪৭ হিজরি');
  const months = new Set();
  for (let day = 0; day < 355; day += 5) months.add(formatDates(new Date(now.getTime() + day * 86400000), 'Asia/Dhaka', 'bn').hijri.split(/[ ,]/).slice(1, -2).join(' ').trim());
  assert.equal(months.size, 12);
});

test('finds the forbidden or Tahajjud period in progress, excluding its end', () => {
  const day = getSchedule(dhaka, settings, instant);
  const at = (time, shift = 0) => {
    const now = new Date(time.getTime() + shift);
    const period = specialPeriod(getSchedule(dhaka, settings, now), now);
    return period && [period.name, period.end.getTime()];
  };
  for (const name of ['sunrise', 'noon', 'sunset']) {
    const [start, end] = day.forbidden[name];
    assert.deepEqual(at(start), [name, end.getTime()]);
    assert.deepEqual(at(end, -1000), [name, end.getTime()]);
    assert.equal(at(start, -1000), null);
    assert.equal(at(end), null);
  }
  assert.deepEqual(at(day.tahajjud), ['tahajjud', day.tahajjudEnd.getTime()]);
  assert.deepEqual(at(day.tahajjudEnd, -1000), ['tahajjud', day.tahajjudEnd.getTime()]);
  assert.equal(at(day.tahajjud, -1000), null);
  assert.equal(at(day.tahajjudEnd), null);
});
