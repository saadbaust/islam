import '@fontsource/noto-sans-bengali/bengali-400.css';
import '@fontsource/noto-sans-bengali/bengali-600.css';
import '@fontsource/noto-sans-bengali/bengali-700.css';
import './style.css';
import { fetchTimetable, needsRefresh, timetableKey } from './aladhan.js';
import { DISTRICTS } from './districts.js';
import { renderDuas } from './dua-view.js';
import { BANGLADESH_ZONE, districtOf } from './foundation.js';
import { messages, translate } from './i18n.js';
import { PRAYERS, formatCountdown, formatDates, formatTime, getSchedule, remainingFraction, specialPeriod, validTimeZone } from './prayer.js';
import { createQuran } from './quran.js';

const $ = (id) => document.getElementById(id);
const storageKey = 'still-settings-v1';
const timetableStorageKey = 'still-timetable-v1';
const defaults = { method: 'Karachi', madhab: 'Hanafi', language: 'bn', adjustments: {}, hijriOffset: 0, regional: true };
const range = (from, to) => Array.from({ length: to - from + 1 }, (_, i) => from + i);
const minuteChoices = { ...Object.fromEntries(PRAYERS.map((name) => [name, range(-30, 30)])), sehri: range(0, 30) };
const hijriChoices = range(-2, 2);
const retryDelay = 60000;
const updateRetryDelay = 15 * 60000;
const deviceTimeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
let settings = { ...defaults };
let location = null;
let schedule = null;
let lastDay = '';
let lastTick = null;
let locationRequest = 0;
let status = null;
let formError = null;
let timetable = null;
let lastAttempt = 0;
let updatingKey = null;
let nextUpdateTry = 0;
let view = null;
const viewTitles = { prayer: 'appTitle', dua: 'dua', quran: 'quran' };
const scrollPositions = { prayer: 0, dua: 0, quran: 0 };

function t(key, values) {
  return translate(settings.language, key, values);
}

function showStatus(key, isError = false) {
  status = key ? { key, isError } : null;
  $('status').textContent = status ? t(status.key) : '';
  $('status').classList.toggle('notice-error', isError);
  $('status').hidden = !status;
  if (!location && ['noGps', 'noDeviceZone', 'permissionDeniedEmpty', 'gpsUnavailableEmpty'].includes(key)) {
    $('current-name').textContent = t('locationNeeded');
  }
}

function showFormError(key) {
  formError = key;
  $('form-error').textContent = key ? t(key) : '';
  $('form-error').hidden = !key;
}

function storeSettings() {
  try {
    localStorage.setItem(storageKey, JSON.stringify({ settings, location }));
  } catch {
    showStatus('storageWriteError', true);
  }
}

function restoreSettings() {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) || 'null');
    if (saved?.settings) settings = { ...defaults, ...saved.settings };
    if (!messages[settings.language]) settings.language = defaults.language;
    const savedAdjustments = settings.adjustments || {};
    settings.adjustments = Object.fromEntries(Object.entries(minuteChoices).map(([name, choices]) =>
      [name, choices.includes(savedAdjustments[name]) ? savedAdjustments[name] : 0]));
    if (!hijriChoices.includes(settings.hijriOffset)) settings.hijriOffset = 0;
    if (saved?.location) location = saved.location;
    if (saved?.settings && !saved.settings.regional && inBangladesh()) dropOldCorrections();
  } catch {
    showStatus('storageReadError', true);
  }
  try {
    timetable = JSON.parse(localStorage.getItem(timetableStorageKey) || 'null');
    if (!Number.isFinite(timetable?.fetchedAt)) timetable = null;
  } catch {
    timetable = null; // It is only a copy of online data, so it can be downloaded again.
  }
}

function inBangladesh() {
  return (location?.timeZone || deviceTimeZone) === BANGLADESH_ZONE;
}

// These corrections used to be entered by hand and are now built in, so keeping them would apply them twice.
function dropOldCorrections() {
  const { fajr, maghrib, sehri } = settings.adjustments;
  if (fajr === 2 && maghrib === 2 && sehri === 3) Object.assign(settings.adjustments, { fajr: 0, maghrib: 0, sehri: 0 });
  if (settings.hijriOffset === -1) settings.hijriOffset = 0;
}

async function updateTimetable() {
  if (!location || !schedule || Date.now() < nextUpdateTry) return;
  const key = timetableKey(location, settings);
  const now = new Date();
  if (updatingKey === key || !needsRefresh(timetable, key, now, location.timeZone)) return;
  updatingKey = key;
  try {
    const updated = await fetchTimetable(location, settings, now, timetable);
    if (updatingKey !== key) return;
    timetable = updated;
    // If only one of two years arrived, wait before asking for the other.
    nextUpdateTry = Date.now() + updateRetryDelay;
    render();
    try {
      localStorage.setItem(timetableStorageKey, JSON.stringify(timetable));
    } catch {
      // The times still work now and will be downloaded again next time.
    }
  } catch {
    // Offline or AlAdhan is unavailable: saved or calculated times stay on screen.
    if (updatingKey === key) nextUpdateTry = Date.now() + updateRetryDelay;
  } finally {
    if (updatingKey === key) updatingKey = null;
  }
}

function updateNow() {
  nextUpdateTry = 0;
  updateTimetable();
}

function fillChoices(select, choices, label) {
  const { value } = select;
  const number = new Intl.NumberFormat(settings.language === 'bn' ? 'bn-BD' : 'en', { signDisplay: 'exceptZero' });
  select.replaceChildren(...choices.map((choice) => new Option(label(number.format(choice)), String(choice))));
  select.value = value || '0';
}

function renderChoices() {
  for (const [name, choices] of Object.entries(minuteChoices)) {
    fillChoices($(`adjust-${name}`), choices, (count) => t('minutes', { count: name === 'sehri' ? count.replace('+', '') : count }));
  }
  fillChoices($('hijri-offset'), hijriChoices, (count) => count);
  const chosen = $('district').value;
  const names = DISTRICTS.map((district) => [district[settings.language], district.id])
    .sort(([a], [b]) => a.localeCompare(b, settings.language));
  $('district').replaceChildren(new Option(t('districtAuto'), ''), ...names.map(([name, id]) => new Option(name, id)));
  $('district').value = chosen;
}

function renderSource() {
  $('source-note').hidden = !schedule;
  if (!schedule) return;
  const { foundation } = schedule.today;
  const official = foundation ? `${t(foundation.official ? 'foundationOfficial' : 'foundationEstimate', { district: districtOf(location)[settings.language] })} ` : '';
  if (schedule.today.source !== 'aladhan') {
    $('source-note').textContent = official + t(foundation ? 'othersLocal' : 'sourceLocal');
    return;
  }
  const date = new Intl.DateTimeFormat(settings.language === 'bn' ? 'bn-BD' : 'en', { dateStyle: 'long' }).format(timetable.fetchedAt);
  $('source-note').textContent = official + t(foundation ? 'othersOnline' : 'sourceOnline', { date });
}

function renderTitle() {
  document.title = t(viewTitles[view || 'prayer']);
  $('page-title').textContent = document.title;
}

function showView() {
  const requested = window.location.hash.slice(1);
  const next = Object.hasOwn(viewTitles, requested) ? requested : 'prayer';
  if (next === view) return;
  if (view) scrollPositions[view] = window.scrollY;
  view = next;
  for (const name of Object.keys(viewTitles)) {
    $(`view-${name}`).hidden = name !== view;
    if (name === view) $(`tab-${name}`).setAttribute('aria-current', 'page');
    else $(`tab-${name}`).removeAttribute('aria-current');
  }
  renderTitle();
  window.scrollTo(0, scrollPositions[view]);
}

function applyLanguage() {
  document.documentElement.lang = settings.language;
  document.querySelectorAll('[data-i18n]').forEach((element) => {
    element.textContent = t(element.dataset.i18n);
  });
  document.querySelectorAll('[data-i18n-aria-label]').forEach((element) => {
    element.setAttribute('aria-label', t(element.dataset.i18nAriaLabel));
  });
  renderChoices();
  renderTitle();
  quran.refresh();
  renderDuas($('dua-list'), settings.language, t);
  if (status) showStatus(status.key, status.isError);
  if (formError) showFormError(formError);
  renderDates(new Date());
  if (location) render();
}

function displayTime(date) {
  return formatTime(date, location.timeZone, settings.language);
}

function dateKey(now) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: location.timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}

function renderPeriod(now) {
  const period = schedule && specialPeriod(schedule, now);
  const forbidden = Boolean(period) && period.name !== 'tahajjud';
  $('hero').classList.toggle('hero-forbidden', forbidden);
  $('hero').classList.toggle('hero-tahajjud', Boolean(period) && !forbidden);
  let text = '';
  if (period) {
    const time = displayTime(period.end);
    const names = { sunrise: 'sunrise', noon: 'solarNoon', sunset: 'sunset' };
    text = forbidden ? t('forbiddenNow', { name: t(names[period.name]), time }) : t('tahajjudNow', { time });
  }
  // Only touch the text when it changes, so screen readers do not repeat it every second.
  if ($('period-note').textContent !== text) $('period-note').textContent = text;
  $('period-note').hidden = !text;
}

function updateCountdown(now) {
  renderPeriod(now);
  $('countdown').textContent = t('countdown', { duration: formatCountdown(schedule.next.time - now, settings.language) });
  $('current-progress').hidden = !schedule.current;
  if (!schedule.current) return;
  const duration = formatCountdown(schedule.currentEnd - now, settings.language);
  const text = t(schedule.current.name === 'fajr' ? 'fajrRemaining' : 'currentRemaining', {
    duration, prayer: t(schedule.current.name),
  });
  const percent = remainingFraction(schedule.current.time, schedule.currentEnd, now) * 100;
  $('current-remaining').textContent = text;
  $('progress-fill').style.width = `${percent}%`;
  $('progress-track').setAttribute('aria-label', t('progressLabel'));
  $('progress-track').setAttribute('aria-valuenow', String(Number(percent.toFixed(2))));
  $('progress-track').setAttribute('aria-valuetext', text);
}

function renderDates(now) {
  const dates = formatDates(now, location?.timeZone || deviceTimeZone, settings.language, settings.hijriOffset + (inBangladesh() ? -1 : 0));
  $('today-date').textContent = dates.gregorian;
  $('hijri-date').textContent = dates.hijri || t('hijriUnavailable');
}

function render(now = new Date()) {
  if (!location) return;
  lastAttempt = now.getTime();
  try {
    schedule = getSchedule({ ...location, district: districtOf(location) }, settings, now, timetable);
    if (status?.fromCalculation) showStatus(null);
    lastDay = dateKey(now);
    const { times } = schedule.today;
    renderDates(now);
    $('hero-title').textContent = t(schedule.current ? 'currentPrayer' : 'betweenPrayers');
    $('current-name').textContent = schedule.current ? t(schedule.current.name) : t('fajrEnded');
    $('current-time').textContent = schedule.current ? t('startedAt', { time: displayTime(schedule.current.time) }) : '';
    $('next-name').textContent = t(schedule.next.name);
    $('next-time').textContent = displayTime(schedule.next.time);
    updateCountdown(now);
    const list = $('prayer-list');
    list.replaceChildren();
    for (const name of PRAYERS) {
      const row = document.createElement('div');
      row.className = 'prayer-row';
      const currentToday = schedule.current?.name === name && schedule.current.time.getTime() === times[name].getTime();
      if (currentToday) row.classList.add('active');
      const label = document.createElement('span');
      label.className = 'prayer-name';
      label.textContent = t(name);
      if (currentToday) {
        const badge = document.createElement('small');
        badge.textContent = t('current');
        label.append(' ', badge);
      }
      const time = document.createElement('strong');
      time.textContent = displayTime(times[name]);
      row.append(label, time);
      list.append(row);
    }
    $('sunrise').textContent = displayTime(schedule.today.sunrise);
    for (const [id, time] of [['sehri', schedule.nextSehri], ['iftar', schedule.nextIftar]]) {
      $(id).textContent = displayTime(time);
      $(`${id}-date`).textContent = new Intl.DateTimeFormat(settings.language === 'bn' ? 'bn-BD' : 'en', {
        timeZone: location.timeZone, day: 'numeric', month: 'long',
      }).format(time);
    }
    $('tahajjud').textContent = displayTime(schedule.tahajjud);
    $('tahajjud-note').textContent = t(schedule.tahajjudToday ? 'tahajjudUntilToday' : 'tahajjudUntil', { time: displayTime(schedule.tahajjudEnd) });
    for (const name of ['sunrise', 'noon', 'sunset']) {
      $(`forbidden-${name}`).textContent = schedule.forbidden[name].map(displayTime).join(' – ');
    }
    renderSource();
  } catch (error) {
    schedule = null;
    renderPeriod(now);
    $('hero-title').textContent = t('currentPrayer');
    $('current-name').textContent = t('timesUnavailable');
    $('current-time').textContent = '—';
    $('next-name').textContent = '—';
    $('next-time').textContent = '—';
    $('countdown').textContent = '—';
    $('current-progress').hidden = true;
    $('prayer-list').replaceChildren();
    for (const id of ['sunrise', 'sehri', 'iftar', 'tahajjud', 'forbidden-sunrise', 'forbidden-noon', 'forbidden-sunset']) $(id).textContent = '—';
    if (!error.code || !messages.en[error.code]) console.error(error);
    renderSource();
    for (const id of ['sehri-date', 'iftar-date']) $(id).textContent = '';
    const key = error.code && messages.en[error.code] ? error.code : 'unexpectedError';
    if (status?.key !== key) showStatus(key, true);
    status.fromCalculation = true;
  }
}

function populateForm() {
  $('language').value = settings.language;
  $('method').value = settings.method;
  $('madhab').value = settings.madhab;
  $('district').value = location?.district || '';
  $('latitude').value = location?.latitude ?? '';
  $('longitude').value = location?.longitude ?? '';
  $('timezone').value = location?.timeZone || deviceTimeZone || '';
  for (const name of Object.keys(minuteChoices)) $(`adjust-${name}`).value = String(settings.adjustments[name] || 0);
  $('hijri-offset').value = String(settings.hijriOffset);
  showFormError(null);
}

function openSettings() {
  populateForm();
  $('settings-dialog').showModal();
}

function requestLocation() {
  const request = ++locationRequest;
  if (!navigator.geolocation) {
    showStatus('noGps', true);
    return;
  }
  showStatus(location ? 'updatingGps' : 'findingLocation');
  navigator.geolocation.getCurrentPosition(
    (position) => {
      if (request !== locationRequest) return;
      if (!deviceTimeZone || !validTimeZone(deviceTimeZone)) {
        showStatus('noDeviceZone', true);
        return;
      }
      location = { latitude: position.coords.latitude, longitude: position.coords.longitude, timeZone: deviceTimeZone, source: 'gps' };
      showStatus(null);
      render();
      storeSettings();
      updateNow();
      if ($('settings-dialog').open) {
        $('district').value = '';
        $('latitude').value = location.latitude;
        $('longitude').value = location.longitude;
        $('timezone').value = location.timeZone;
      }
    },
    (error) => {
      if (request !== locationRequest) return;
      const key = error.code === 1 ? 'permissionDenied' : 'gpsUnavailable';
      showStatus(`${key}${location ? 'Saved' : 'Empty'}`, true);
    },
    { enableHighAccuracy: false, timeout: 15000, maximumAge: 300000 },
  );
}

$('location-button').addEventListener('click', openSettings);
$('close-settings').addEventListener('click', () => $('settings-dialog').close());
$('gps-button').addEventListener('click', requestLocation);
$('language').addEventListener('change', () => {
  settings.language = $('language').value;
  applyLanguage();
  storeSettings();
});
$('district').addEventListener('change', () => {
  const district = DISTRICTS.find(({ id }) => id === $('district').value);
  if (!district) return;
  $('latitude').value = district.latitude;
  $('longitude').value = district.longitude;
  $('timezone').value = BANGLADESH_ZONE;
});
for (const id of ['latitude', 'longitude', 'timezone']) {
  $(id).addEventListener('input', () => { $('district').value = ''; });
}
$('settings-form').addEventListener('submit', (event) => {
  event.preventDefault();
  const timeZone = $('timezone').value.trim();
  const latitude = Number($('latitude').value);
  const longitude = Number($('longitude').value);
  if (!$('latitude').value || !$('longitude').value || !Number.isFinite(latitude) || !Number.isFinite(longitude) ||
      latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) {
    showFormError('invalidCoordinates');
    return;
  }
  if (!validTimeZone(timeZone)) {
    showFormError('invalidZone');
    return;
  }
  const district = $('district').value || null;
  const unchangedGps = !district && location?.source === 'gps' && location.latitude === latitude &&
    location.longitude === longitude && location.timeZone === timeZone;
  locationRequest++;
  location = { latitude, longitude, timeZone, source: unchangedGps ? 'gps' : 'manual', district };
  settings = {
    ...settings, method: $('method').value, madhab: $('madhab').value, hijriOffset: Number($('hijri-offset').value),
    adjustments: Object.fromEntries(Object.keys(minuteChoices).map((name) => [name, Number($(`adjust-${name}`).value)])),
  };
  $('settings-dialog').close();
  showStatus(null);
  render();
  storeSettings();
  updateNow();
});
window.addEventListener('online', updateNow);

window.addEventListener('hashchange', showView);

restoreSettings();
const quran = createQuran({ t, getLanguage: () => settings.language });
applyLanguage();
showView();
updateTimetable();
if (!location || location.source === 'gps') requestLocation();
setInterval(() => {
  const now = new Date();
  if (!location || !schedule) {
    renderDates(now);
    if (location && Math.abs(now - lastAttempt) >= retryDelay) render(now);
    return;
  }
  updateTimetable();
  if (dateKey(now) !== lastDay || now >= schedule.next.time || now >= schedule.nextSehri ||
      (schedule.currentEnd && now >= schedule.currentEnd) || (lastTick && now < lastTick)) {
    render(now);
  } else {
    updateCountdown(now);
  }
  lastTick = now;
}, 1000);

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  navigator.serviceWorker.register('./sw.js').catch(() => {
    showStatus('offlineError', true);
  });
}
