import test from 'node:test';
import assert from 'node:assert/strict';
import { DISTRICTS } from '../src/districts.js';
import { districtOf, foundationTimes } from '../src/foundation.js';
import { calculateDay, formatTime, getSchedule, specialPeriod } from '../src/prayer.js';

const zone = 'Asia/Dhaka';
const settings = { method: 'Karachi', madhab: 'Hanafi' };
const district = (id) => DISTRICTS.find((item) => item.id === id);
const place = (id) => ({ latitude: district(id).latitude, longitude: district(id).longitude, timeZone: zone, district: district(id) });
const shown = (id, iso, extra = {}) => {
  const day = calculateDay(place(id), { ...settings, ...extra }, new Date(iso));
  return [day.sehri, day.times.fajr, day.times.maghrib].map((time) => formatTime(time, zone));
};

test('has a full, plausible table for all 64 districts', () => {
  assert.equal(DISTRICTS.length, 64);
  assert.equal(new Set(DISTRICTS.map((item) => item.id)).size, 64);
  for (const { id, ramadan, margins } of DISTRICTS) {
    for (const times of Object.values(ramadan)) assert.equal(times.length, 30, id);
    ramadan.sehri.forEach((time, i) => assert.ok(time < ramadan.fajr[i] && time > 280 && ramadan.maghrib[i] < 1100, id));
    assert.ok(margins.sehri <= 0 && margins.fajr >= 0 && margins.maghrib >= 0, id);
  }
});

test('matches the printed Islamic Foundation timetable in Ramadan 2027', () => {
  assert.deepEqual(shown('dhaka', '2027-02-09T06:00:00Z'), ['5:18 AM', '5:21 AM', '5:52 PM']);
  assert.deepEqual(shown('nilphamari', '2027-02-09T06:00:00Z'), ['5:24 AM', '5:27 AM', '5:54 PM']);
  assert.deepEqual(shown('kurigram', '2027-02-18T06:00:00Z'), ['5:16 AM', '5:19 AM', '5:57 PM']);
  assert.deepEqual(shown('kurigram', '2027-03-10T06:00:00Z'), ['4:59 AM', '5:01 AM', '6:09 PM']);
});

test('continues smoothly outside Ramadan, never less cautious than the calculation', () => {
  for (const item of DISTRICTS) {
    const before = foundationTimes(item, new Date(2027, 1, 8, 12));
    const first = foundationTimes(item, new Date(2027, 1, 9, 12));
    assert.equal(before.official, false);
    assert.equal(first.official, true);
    for (const name of ['sehri', 'fajr', 'maghrib']) {
      assert.ok(Math.abs(first[name] - before[name] - 86400000) <= 3 * 60000, `${item.id} ${name}`);
    }
  }
  const plain = calculateDay({ ...place('dhaka'), district: null }, settings, new Date('2027-07-01T06:00:00Z'));
  const day = calculateDay(place('dhaka'), settings, new Date('2027-07-01T06:00:00Z'));
  assert.ok(day.sehri < plain.sehri && day.times.maghrib > plain.times.maghrib);
});

test('applies only in Bangladesh with the Karachi method, and keeps own adjustments', () => {
  const iso = '2027-02-09T06:00:00Z';
  assert.equal(calculateDay(place('dhaka'), { ...settings, method: 'MuslimWorldLeague' }, new Date(iso)).foundation, null);
  assert.deepEqual(shown('dhaka', iso, { adjustments: { maghrib: 1, sehri: 2 } }), ['5:16 AM', '5:21 AM', '5:53 PM']);
});

test('finds the chosen or nearest district', () => {
  assert.equal(districtOf({ latitude: 25.94, longitude: 88.85, timeZone: zone }).id, 'nilphamari');
  assert.equal(districtOf({ latitude: 25.94, longitude: 88.85, timeZone: zone, district: 'rangpur' }).id, 'rangpur');
  assert.equal(districtOf({ latitude: 25.94, longitude: 88.85, timeZone: 'Asia/Kolkata' }), null);
  assert.equal(districtOf({ latitude: 47, longitude: -1, timeZone: zone }), null);
  assert.equal(districtOf(null), null);
});

test('shows the next Sehri and Iftar, and ends Tahajjud with Sehri', () => {
  const at = (iso) => getSchedule(place('dhaka'), settings, new Date(iso));
  const night = at('2027-02-09T16:00:00Z');
  assert.equal(formatTime(night.nextSehri, zone), '5:17 AM');
  assert.equal(night.nextSehri.getTime(), calculateDay(place('dhaka'), settings, new Date('2027-02-10T06:00:00Z')).sehri.getTime());
  assert.equal(night.nextIftar.getTime(), calculateDay(place('dhaka'), settings, new Date('2027-02-10T06:00:00Z')).times.maghrib.getTime());
  const early = at('2027-02-08T22:30:00Z');
  assert.equal(early.nextSehri.getTime(), early.today.sehri.getTime());
  assert.equal(early.nextIftar.getTime(), early.today.times.maghrib.getTime());
  assert.equal(early.tahajjudEnd.getTime(), early.today.sehri.getTime());
  const afterSehri = new Date(early.today.sehri.getTime() + 60000);
  assert.equal(specialPeriod(getSchedule(place('dhaka'), settings, afterSehri), afterSehri), null);
});
