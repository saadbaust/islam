const API = 'https://api.aladhan.com/v1/calendar';
const REFRESH_AFTER = 30 * 86400000;
const NAMES = ['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'];
const METHOD_IDS = {
  Karachi: 1, NorthAmerica: 2, MuslimWorldLeague: 3, UmmAlQura: 4, Egyptian: 5, Tehran: 7,
  Kuwait: 9, Qatar: 10, Singapore: 11, Turkey: 13, MoonsightingCommittee: 15, Dubai: 16,
};

function requestParams(location, settings) {
  return new URLSearchParams({
    // Two decimals is about 1 km: enough for prayer times without sending an exact position.
    latitude: location.latitude.toFixed(2),
    longitude: location.longitude.toFixed(2),
    method: METHOD_IDS[settings.method],
    school: settings.madhab === 'Hanafi' ? 1 : 0,
    timezonestring: location.timeZone,
    iso8601: true,
  });
}

export function timetableKey(location, settings) {
  return requestParams(location, settings).toString();
}

export function dayKey(instant, timeZone) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(instant);
  return ['year', 'month', 'day'].map((type) => parts.find((part) => part.type === type).value).join('-');
}

export function parseCalendar(payload) {
  if (payload?.code !== 200 || !payload.data || typeof payload.data !== 'object') throw new Error('Unexpected AlAdhan response');
  const days = {};
  for (const entry of Object.values(payload.data).flat()) {
    const date = entry?.date?.gregorian?.date;
    if (!/^\d{2}-\d{2}-\d{4}$/.test(date) || !entry.timings) continue;
    const times = NAMES.map((name) => Date.parse(entry.timings[name]) / 60000);
    // AlAdhan dates an Isha that falls after midnight as if it were the start of the same day.
    if (times[4] < times[3]) times[4] += 1440;
    const ordered = times.every((time, i) => Number.isFinite(time) && (i === 0 || time > times[i - 1]));
    if (ordered && times[4] - times[0] < 1440) days[date.split('-').reverse().join('-')] = times;
  }
  return days;
}

function neededYears(now, timeZone) {
  const [year, month] = dayKey(now, timeZone).split('-').map(Number);
  return month === 12 ? [year, year + 1] : [year];
}

export function needsRefresh(timetable, key, now, timeZone) {
  if (timetable?.key !== key || !timetable.days || !(Math.abs(now - timetable.fetchedAt) < REFRESH_AFTER)) return true;
  const dates = Object.keys(timetable.days);
  return neededYears(now, timeZone).some((year) => !dates.some((date) => date.startsWith(`${year}-`)));
}

export async function fetchTimetable(location, settings, now, previous = null, fetchFn = fetch) {
  const key = timetableKey(location, settings);
  const years = neededYears(now, location.timeZone);
  const results = await Promise.allSettled(years.map(async (year) => {
    const response = await fetchFn(`${API}/${year}?${key}`, { signal: AbortSignal.timeout(20000) });
    if (!response.ok) throw new Error(`AlAdhan returned ${response.status}`);
    const days = parseCalendar(await response.json());
    if (!Object.keys(days).length) throw new Error('AlAdhan returned no usable days');
    return days;
  }));
  const fetched = results.filter((result) => result.status === 'fulfilled').map((result) => result.value);
  if (!fetched.length) throw results[0].reason;
  const kept = previous?.key === key ? Object.entries(previous.days || {}).filter(([date]) => years.includes(Number(date.slice(0, 4)))) : [];
  return { key, fetchedAt: now.getTime(), days: Object.assign(Object.fromEntries(kept), ...fetched) };
}
