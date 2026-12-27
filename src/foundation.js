import { CalculationMethod, Coordinates, PrayerTimes } from 'adhan';
import { DISTRICTS } from './districts.js';

export const BANGLADESH_ZONE = 'Asia/Dhaka';
const TABLE_START = Date.UTC(2027, 1, 9);
const MINUTE = 60000;
const DHAKA_OFFSET = 360 * MINUTE;
const NEAREST_LIMIT = 0.8; // degrees, about 90 km

// The chosen district, or the nearest district centre. Null outside Bangladesh.
export function districtOf(location) {
  if (location?.timeZone !== BANGLADESH_ZONE) return null;
  const chosen = DISTRICTS.find((district) => district.id === location.district);
  if (chosen) return chosen;
  let nearest = null;
  let shortest = NEAREST_LIMIT;
  for (const district of DISTRICTS) {
    const north = district.latitude - location.latitude;
    const east = (district.longitude - location.longitude) * Math.cos(location.latitude * Math.PI / 180);
    const distance = Math.hypot(north, east);
    if (distance < shortest) [nearest, shortest] = [district, distance];
  }
  return nearest;
}

// Sehri end, Fajr azan and Iftar as the Islamic Foundation Bangladesh gives them for a whole district.
// `date` carries the calendar day in its local year, month and day.
export function foundationTimes(district, date) {
  const midnight = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
  const day = (midnight - TABLE_START) / 86400000;
  if (day >= 0 && day < district.ramadan.sehri.length) {
    const at = (name) => new Date(midnight - DHAKA_OFFSET + district.ramadan[name][day] * MINUTE);
    return { official: true, sehri: at('sehri'), fajr: at('fajr'), maghrib: at('maghrib') };
  }
  const calculated = new PrayerTimes(new Coordinates(district.latitude, district.longitude), date, CalculationMethod.Karachi());
  const shift = (time, name) => new Date(time.getTime() + district.margins[name] * MINUTE);
  return {
    official: false,
    sehri: shift(calculated.fajr, 'sehri'), fajr: shift(calculated.fajr, 'fajr'), maghrib: shift(calculated.maghrib, 'maghrib'),
  };
}
