import { CalculationMethod, Coordinates, HighLatitudeRule, Madhab, PrayerTimes } from 'adhan';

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

export function calculateDay(location, settings, instant, offset = 0) {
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
  const times = new PrayerTimes(coordinates, calendarDate(instant, location.timeZone, offset), params);
  const required = [...PRAYERS, 'sunrise', 'sunset'];
  if (required.some((name) => !(times[name] instanceof Date) || !Number.isFinite(times[name].getTime()))) {
    throw calculationError('polarError', 'Prayer times cannot be calculated for this location and date. Please consult a local timetable.');
  }
  // Method adjustments affect the displayed prayer times, not the physical solar events.
  const sunrise = new Date(times.sunrise.getTime() - (params.methodAdjustments.sunrise || 0) * 60000);
  const solarNoon = new Date(times.dhuhr.getTime() - (params.methodAdjustments.dhuhr || 0) * 60000);
  return { times, sunrise, solarNoon };
}

export function getSchedule(location, settings, now = new Date()) {
  const yesterday = calculateDay(location, settings, now, -1);
  const today = calculateDay(location, settings, now);
  const tomorrow = calculateDay(location, settings, now, 1);
  const { times, sunrise, solarNoon } = today;
  const events = [
    { name: 'isha', time: yesterday.times.isha },
    ...PRAYERS.map((name) => ({ name, time: times[name] })),
    { name: 'fajr', time: tomorrow.times.fajr },
  ].sort((a, b) => a.time - b.time);
  const current = events.filter((event) => event.time <= now).at(-1);
  const next = events.find((event) => event.time > now);
  if (!current || !next) throw calculationError('scheduleError', 'The prayer schedule is unavailable. Please consult a local timetable.');
  const betweenPrayers = now >= sunrise && now < times.dhuhr;
  const nightLength = tomorrow.times.fajr - times.maghrib;
  if (nightLength <= 0) throw calculationError('nightError', 'The night prayer schedule is unavailable. Please consult a local timetable.');
  return {
    today,
    current: betweenPrayers ? null : current,
    currentEnd: betweenPrayers ? null : current.name === 'fajr' ? sunrise : next.time,
    next,
    tahajjud: new Date(times.maghrib.getTime() + nightLength * 2 / 3),
    tahajjudEnd: tomorrow.times.fajr,
    forbidden: {
      sunrise: [sunrise, new Date(sunrise.getTime() + 15 * 60000)],
      noon: [new Date(solarNoon.getTime() - 10 * 60000), solarNoon],
      sunset: [new Date(times.sunset.getTime() - 15 * 60000), times.sunset],
    },
  };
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

export function formatDates(now, timeZone, language = 'en') {
  const locale = language === 'bn' ? 'bn-BD' : 'en';
  const options = { timeZone, day: 'numeric', month: 'long', year: 'numeric' };
  const gregorian = new Intl.DateTimeFormat(locale, { ...options, calendar: 'gregory', weekday: 'long' }).format(now);
  const hijriFormatter = new Intl.DateTimeFormat(locale, { ...options, calendar: 'islamic-umalqura' });
  if (hijriFormatter.resolvedOptions().calendar !== 'islamic-umalqura') {
    return { gregorian, hijri: null };
  }
  const hijri = hijriFormatter.formatToParts(now).map((part) =>
    part.type === 'era' && language === 'bn' ? 'হিজরি' : part.value,
  ).join('');
  return { gregorian, hijri };
}
