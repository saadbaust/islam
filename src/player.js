const AUDIO = 'https://download.quranicaudio.com/qdc/abdurrahmaan_as_sudais/murattal';
export const LAST_SURAH = 114;
export const MODES = ['once', 'repeat', 'continue'];

export function audioUrl(surah) {
  return `${AUDIO}/${surah}.mp3`;
}

export function nextAfterEnd(surah, mode) {
  if (mode === 'repeat') return surah;
  return mode === 'continue' && surah < LAST_SURAH ? surah + 1 : null;
}

export function formatPosition(seconds, language = 'en') {
  const total = Number.isFinite(seconds) ? Math.max(0, Math.floor(seconds)) : 0;
  const locale = language === 'bn' ? 'bn-BD' : 'en';
  const plain = new Intl.NumberFormat(locale);
  const padded = new Intl.NumberFormat(locale, { minimumIntegerDigits: 2 });
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor(total % 3600 / 60);
  const rest = padded.format(total % 60);
  return hours ? `${plain.format(hours)}:${padded.format(minutes)}:${rest}` : `${plain.format(minutes)}:${rest}`;
}

export function parseSaved(text) {
  let saved = null;
  try {
    saved = JSON.parse(text);
  } catch {
    // Damaged data only means starting without a remembered surah.
  }
  const seconds = (value) => (Number.isFinite(value) && value > 0 ? value : 0);
  const known = Number.isInteger(saved?.surah) && saved.surah >= 1 && saved.surah <= LAST_SURAH;
  return {
    surah: known ? saved.surah : null,
    position: known ? seconds(saved.position) : 0,
    duration: known ? seconds(saved.duration) : 0,
    mode: MODES.includes(saved?.mode) ? saved.mode : 'once',
    closed: known && saved.closed === true,
  };
}
