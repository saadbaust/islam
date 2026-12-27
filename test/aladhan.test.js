import test from 'node:test';
import assert from 'node:assert/strict';
import { fetchTimetable, needsRefresh, parseCalendar, timetableKey } from '../src/aladhan.js';
import { calculateDay, getSchedule } from '../src/prayer.js';

const dhaka = { latitude: 23.8103, longitude: 90.4125, timeZone: 'Asia/Dhaka' };
const settings = { method: 'Karachi', madhab: 'Hanafi' };
const entry = (date, times, offset = '+06:00') => {
  const [year, month, day] = date.split('-');
  const names = ['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'];
  return {
    date: { gregorian: { date: `${day}-${month}-${year}` } },
    timings: Object.fromEntries(names.map((name, i) => [name, `${date}T${times[i]}:00${offset}`])),
  };
};
const dhakaTimes = ['05:19', '12:13', '16:13', '17:50', '19:07'];
const payload = (...entries) => ({ code: 200, data: { 1: entries } });
const reply = (body, ok = true) => ({ ok, status: ok ? 200 : 503, json: async () => body });
const minutes = (iso) => Date.parse(iso) / 60000;

test('parses AlAdhan days and moves an Isha after midnight to the next day', () => {
  const days = parseCalendar(payload(entry('2027-06-21', ['03:45', '14:08', '18:22', '22:06', '00:23'], '+02:00')));
  assert.equal(days['2027-06-21'][0], minutes('2027-06-21T03:45:00+02:00'));
  assert.equal(days['2027-06-21'][4], minutes('2027-06-22T00:23:00+02:00'));
});

test('skips implausible days and rejects a malformed response', () => {
  const polar = entry('2027-06-21', ['00:59', '12:59', '19:08', '00:59', '00:59'], '+02:00');
  const missing = entry('2027-06-22', dhakaTimes);
  delete missing.timings.Asr;
  assert.deepEqual(parseCalendar(payload(polar, missing, {})), {});
  assert.throws(() => parseCalendar({ code: 200, data: 'nope' }));
});

test('requests the right method with rounded coordinates, plus next year in December', async () => {
  const urls = [];
  const result = await fetchTimetable(dhaka, settings, new Date('2026-12-27T06:00:00Z'), null, async (url) => {
    urls.push(new URL(url));
    const year = new URL(url).pathname.split('/').at(-1);
    return reply(payload(entry(`${year}-02-09`, dhakaTimes)));
  });
  assert.deepEqual(urls.map((url) => url.pathname), ['/v1/calendar/2026', '/v1/calendar/2027']);
  assert.deepEqual(Object.fromEntries(urls[0].searchParams), {
    latitude: '23.81', longitude: '90.41', method: '1', school: '1', timezonestring: 'Asia/Dhaka', iso8601: 'true',
  });
  assert.deepEqual(Object.keys(result.days), ['2026-02-09', '2027-02-09']);
  assert.equal(result.key, timetableKey(dhaka, settings));
});

test('keeps the year that worked, and fails when no year worked', async () => {
  const now = new Date('2026-12-27T06:00:00Z');
  const result = await fetchTimetable(dhaka, settings, now, null, async (url) =>
    url.includes('/2027') ? reply({}, false) : reply(payload(entry('2026-12-27', dhakaTimes))));
  assert.deepEqual(Object.keys(result.days), ['2026-12-27']);
  assert.equal(needsRefresh(result, result.key, now, dhaka.timeZone), true);
  await assert.rejects(fetchTimetable(dhaka, settings, now, null, async () => reply({}, false)));
});

test('refreshes after 30 days, for changed settings, or for damaged data', () => {
  const key = timetableKey(dhaka, settings);
  const now = new Date('2027-02-09T06:00:00Z');
  const fresh = { key, fetchedAt: now.getTime(), days: { '2027-02-09': [1, 2, 3, 4, 5] } };
  assert.equal(needsRefresh(fresh, key, now, dhaka.timeZone), false);
  assert.equal(needsRefresh({ ...fresh, fetchedAt: now - 31 * 86400000 }, key, now, dhaka.timeZone), true);
  assert.equal(needsRefresh(fresh, timetableKey(dhaka, { ...settings, madhab: 'Shafi' }), now, dhaka.timeZone), true);
  for (const bad of [null, {}, { key, fetchedAt: now.getTime() }]) assert.equal(needsRefresh(bad, key, now, dhaka.timeZone), true);
});

test('uses the timetable when it matches and the local calculation otherwise', () => {
  const now = new Date('2027-02-09T06:00:00Z');
  const timetable = { key: timetableKey(dhaka, settings), fetchedAt: 0, days: parseCalendar(payload(entry('2027-02-09', ['05:29', ...dhakaTimes.slice(1)]))) };
  const online = calculateDay(dhaka, settings, now, 0, timetable);
  assert.equal(online.source, 'aladhan');
  assert.equal(online.times.fajr.toISOString(), '2027-02-08T23:29:00.000Z');
  assert.equal(calculateDay(dhaka, settings, now, 1, timetable).source, 'local');
  assert.equal(calculateDay(dhaka, { ...settings, madhab: 'Shafi' }, now, 0, timetable).source, 'local');
  assert.equal(calculateDay(dhaka, settings, now, 0, { ...timetable, days: { '2027-02-09': ['x'] } }).source, 'local');
  assert.equal(getSchedule(dhaka, settings, now, timetable).today.source, 'aladhan');
});
