import { CalculationMethod, Coordinates, HighLatitudeRule, Madhab, PrayerTimes } from 'adhan';
import { dayKey, timetableKey } from './aladhan.js';
import { foundationTimes } from './foundation.js';

// Some browsers support the Hijri calendar but do not include its month names.
const HIJRI_MONTHS = {
  en: ['Muharram', 'Safar', 'Rabiʻ I', 'Rabiʻ II', 'Jumada I', 'Jumada II', 'Rajab', 'Shaʻban', 'Ramadan', 'Shawwal', 'Dhuʻl-Qiʻdah', 'Dhuʻl-Hijjah'],
  bn: ['মুহাররম', 'সফর', 'রবিউল আউয়াল', 'রবিউস সানি', 'জমাদিউল আউয়াল', 'জমাদিউস সানি', 'রজব', 'শাবান', 'রমজান', 'শাওয়াল', 'জিলকদ', 'জিলহজ'],
};

export const PRAYERS = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];

function calculationError(code, message) {
  return Object.assign(new Error(message), { code });
}

export function validTimeZone(timeZone) {
  if (typeof timeZone !== 'string' || !timeZone.trim()) return false;
  try {
    new Intl.DateTimeFormat('en', { timeZone });
    return true;
  } catch (error) {
    if (error instanceof RangeError) return false;
    throw error;
  }
}

export function calendarDate(instant, timeZone, offset = 0) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone, year: 'numeric', month: 'numeric', day: 'numeric',
  }).formatToParts(instant);
  const value = (type) => Number(parts.find((part) => part.type === type).value);
  return new Date(value('year'), value('month') - 1, value('day') + offset, 12);
}

function onlineTimes(location, settings, date, timetable) {
  if (!timetable?.days || timetable.key !== timetableKey(location, settings)) return null;
  const day = timetable.days[dayKey(date, Intl.DateTimeFormat().resolvedOptions().timeZone)];
  if (!Array.isArray(day) || day.length !== PRAYERS.length || !day.every(Number.isFinite)) return null;
  return Object.fromEntries(PRAYERS.map((name, i) => [name, new Date(day[i] * 60000)]));
}

export function calculateDay(location, settings, instant, offset = 0, timetable = null) {
  if (!Number.isFinite(location.latitude) || location.latitude < -90 || location.latitude > 90 ||
      !Number.isFinite(location.longitude) || location.longitude < -180 || location.longitude > 180 ||
      !validTimeZone(location.timeZone)) {
    throw calculationError('calculationInputError', 'Please enter valid coordinates and a valid IANA time zone.');
  }
  if (typeof CalculationMethod[settings.method] !== 'function' || !['Shafi', 'Hanafi'].includes(settings.madhab)) {
    throw calculationError('calculationMethodError', 'Please choose a valid calculation method and Asr setting.');
  }
  const coordinates = new Coordinates(location.latitude, location.longitude);
  const params = CalculationMethod[settings.method]();
  params.madhab = Madhab[settings.madhab];
  params.highLatitudeRule = HighLatitudeRule.recommended(coordinates);
  const date = calendarDate(instant, location.timeZone, offset);
  const calculated = new PrayerTimes(coordinates, date, params);
  const required = [...PRAYERS, 'sunrise', 'sunset'];
  if (required.some((name) => !(calculated[name] instanceof Date) || !Number.isFinite(calculated[name].getTime()))) {
    throw calculationError('polarError', 'Prayer times cannot be calculated for this location and date. Please consult a local timetable.');
  }
  // Method adjustments affect the displayed prayer times, not the physical solar events.
  const sunrise = new Date(calculated.sunrise.getTime() - (params.methodAdjustments.sunrise || 0) * 60000);
  const solarNoon = new Date(calculated.dhuhr.getTime() - (params.methodAdjustments.dhuhr || 0) * 60000);
  const online = onlineTimes(location, settings, date, timetable);
  // The Foundation's times assume the 18 degree dawn that the Karachi method also uses.
  const foundation = location.district && settings.method === 'Karachi' ? foundationTimes(location.district, date) : null;
  const base = { ...(online || calculated), ...(foundation && { fajr: foundation.fajr, maghrib: foundation.maghrib }) };
  const adjustments = settings.adjustments || {};
  const times = { sunset: calculated.sunset };
  for (const name of PRAYERS) {
    times[name] = new Date(base[name].getTime() + (adjustments[name] || 0) * 60000);
  }
  const dawn = foundation ? foundation.sehri : times.fajr;
  const sehri = new Date(dawn.getTime() - (adjustments.sehri || 0) * 60000);
  return { times, dawn, sehri, foundation, sunrise, solarNoon, source: online ? 'aladhan' : 'local' };
}

export function getSchedule(location, settings, now = new Date(), timetable = null) {
  const yesterday = calculateDay(location, settings, now, -1, timetable);
  const today = calculateDay(location, settings, now, 0, timetable);
  const tomorrow = calculateDay(location, settings, now, 1, timetable);
  const { times, sunrise, solarNoon } = today;
  const events = [
    ...PRAYERS.map((name) => ({ name, time: yesterday.times[name] })),
    ...PRAYERS.map((name) => ({ name, time: times[name] })),
    { name: 'fajr', time: tomorrow.times.fajr },
  ].sort((a, b) => a.time - b.time);
  const current = events.filter((event) => event.time <= now).at(-1);
  const next = events.find((event) => event.time > now);
  if (!current || !next) throw calculationError('scheduleError', 'The prayer schedule is unavailable. Please consult a local timetable.');
  const betweenPrayers = now >= sunrise && now < times.dhuhr;
  const tahajjudToday = now < today.dawn;
  const nightStart = tahajjudToday ? yesterday.times.maghrib : times.maghrib;
  const nightEnd = tahajjudToday ? today.dawn : tomorrow.dawn;
  const nightLength = nightEnd - nightStart;
  if (nightLength <= 0) throw calculationError('nightError', 'The night prayer schedule is unavailable. Please consult a local timetable.');
  return {
    today,
    current: betweenPrayers ? null : current,
    currentEnd: betweenPrayers ? null : current.name === 'fajr' ? sunrise : next.time,
    next,
    nextSehri: now < today.sehri ? today.sehri : tomorrow.sehri,
    nextIftar: now < times.maghrib ? times.maghrib : tomorrow.times.maghrib,
    tahajjud: new Date(nightStart.getTime() + nightLength * 2 / 3),
    tahajjudEnd: nightEnd,
    tahajjudToday,
    forbidden: {
      sunrise: [sunrise, new Date(sunrise.getTime() + 15 * 60000)],
      noon: [new Date(solarNoon.getTime() - 10 * 60000), solarNoon],
      sunset: [new Date(times.sunset.getTime() - 15 * 60000), times.sunset],
    },
  };
}

export function specialPeriod(schedule, now) {
  const periods = [
    ...Object.entries(schedule.forbidden).map(([name, [start, end]]) => ({ name, start, end })),
    { name: 'tahajjud', start: schedule.tahajjud, end: schedule.tahajjudEnd },
  ];
  return periods.find(({ start, end }) => now >= start && now < end) || null;
}

export function formatTime(date, timeZone, language = 'en') {
  const formatter = new Intl.DateTimeFormat(language === 'bn' ? 'bn-BD' : 'en', {
    timeZone, hour: 'numeric', minute: '2-digit',
  });
  if (language !== 'bn') return formatter.format(date);
  const hour = Number(new Intl.DateTimeFormat('en-US', { timeZone, hour: 'numeric', hourCycle: 'h23' }).format(date));
  const period = hour < 4 ? 'রাত' : hour < 6 ? 'ভোর' : hour < 12 ? 'সকাল' :
    hour < 16 ? 'দুপুর' : hour < 18 ? 'বিকেল' : hour < 20 ? 'সন্ধ্যা' : 'রাত';
  const time = formatter.formatToParts(date).filter((part) => part.type !== 'dayPeriod').map((part) => part.value).join('').trim();
  return `${period} ${time}`;
}

export function formatCountdown(milliseconds, language = 'en') {
  const totalSeconds = Math.max(0, Math.ceil(milliseconds / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor(totalSeconds % 3600 / 60);
  const seconds = totalSeconds % 60;
  if (language === 'bn') {
    const number = new Intl.NumberFormat('bn-BD');
    return hours ? `${number.format(hours)} ঘণ্টা ${number.format(minutes)} মিনিট ${number.format(seconds)} সেকেন্ড` :
      `${number.format(minutes)} মিনিট ${number.format(seconds)} সেকেন্ড`;
  }
  return hours ? `${hours}h ${minutes}m ${seconds}s` : `${minutes}m ${seconds}s`;
}

export function remainingFraction(start, end, now) {
  const duration = end - start;
  if (duration <= 0) return 0;
  return Math.max(0, Math.min(1, (end - now) / duration));
}

export function formatDates(now, timeZone, language = 'en', hijriOffset = 0) {
  const locale = language === 'bn' ? 'bn-BD' : 'en';
  const options = { timeZone, day: 'numeric', month: 'long', year: 'numeric' };
  const gregorian = new Intl.DateTimeFormat(locale, { ...options, calendar: 'gregory', weekday: 'long' }).format(now);
  const hijriFormatter = new Intl.DateTimeFormat('en-US', {
    timeZone: 'UTC', calendar: 'islamic-umalqura', numberingSystem: 'latn', day: 'numeric', month: 'numeric', year: 'numeric',
  });
  if (hijriFormatter.resolvedOptions().calendar !== 'islamic-umalqura') {
    return { gregorian, hijri: null };
  }
  const date = calendarDate(now, timeZone, hijriOffset);
  const hijriDay = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate(), 12);
  const parts = hijriFormatter.formatToParts(hijriDay);
  const [day, month, year] = ['day', 'month', 'year'].map((type) => Number(parts.find((part) => part.type === type)?.value));
  const monthName = HIJRI_MONTHS[language === 'bn' ? 'bn' : 'en'][month - 1];
  if (!day || !year || !monthName) return { gregorian, hijri: null };
  const number = new Intl.NumberFormat(locale, { useGrouping: false });
  const hijri = language === 'bn' ? `${number.format(day)} ${monthName}, ${number.format(year)} হিজরি` : `${monthName} ${day}, ${year} AH`;
  return { gregorian, hijri };
}
