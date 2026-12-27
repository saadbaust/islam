import { LAST_SURAH, MODES, audioUrl, formatPosition, nextAfterEnd, parseSaved } from './player.js';
import { SURAHS } from './surahs.js';

const $ = (id) => document.getElementById(id);
const storageKey = 'still-quran-v1';
const saveEvery = 5000;

export function createQuran({ t, getLanguage }) {
  const audio = new Audio();
  audio.preload = 'none';
  let state = { surah: null, position: 0, duration: 0, mode: 'once', closed: false };
  let seekOnLoad = 0;
  let dragging = false;
  let message = null;
  let lastSave = 0;

  try {
    state = parseSaved(localStorage.getItem(storageKey));
  } catch {
    // Without storage the player still works; it just cannot remember the position.
  }

  function save() {
    lastSave = Date.now();
    try {
      localStorage.setItem(storageKey, JSON.stringify(state));
    } catch {
      // See above.
    }
  }

  const nameOf = (surah) => SURAHS[surah - 1][getLanguage()];
  const number = (value, options) => new Intl.NumberFormat(getLanguage() === 'bn' ? 'bn-BD' : 'en', options).format(value);

  function showMessage(key) {
    message = key;
    $('player-message').textContent = key ? t(key) : '';
    $('player-message').hidden = !key;
  }

  function renderPosition(position = state.position) {
    const text = `${formatPosition(position, getLanguage())} / ${formatPosition(state.duration, getLanguage())}`;
    $('player-time').textContent = state.duration ? text : formatPosition(position, getLanguage());
    const seek = $('player-seek');
    seek.disabled = !state.duration;
    seek.max = String(Math.max(1, Math.floor(state.duration)));
    if (!dragging) seek.value = String(Math.floor(position));
    seek.setAttribute('aria-valuetext', text);
  }

  function renderPlayer() {
    const shown = Boolean(state.surah) && !state.closed;
    $('player').hidden = !shown;
    document.body.classList.toggle('has-player', shown);
    for (const row of $('surah-list').children) {
      const active = shown && Number(row.dataset.surah) === state.surah;
      row.classList.toggle('active', active);
      if (active) row.setAttribute('aria-current', 'true');
      else row.removeAttribute('aria-current');
    }
    if (!shown) return;
    const playing = !audio.paused;
    $('player-name').textContent = nameOf(state.surah);
    $('player-toggle').classList.toggle('playing', playing);
    $('player-toggle').setAttribute('aria-label', t(playing ? 'pause' : 'play'));
    $('player-previous').disabled = state.surah === 1;
    $('player-next').disabled = state.surah === LAST_SURAH;
    $('player-mode').textContent = t(`mode-${state.mode}`);
    $('player-mode').setAttribute('aria-label', t('modeLabel', { mode: t(`mode-${state.mode}`) }));
    renderPosition();
  }

  function updateMediaSession() {
    if (!('mediaSession' in navigator) || !('MediaMetadata' in window)) return;
    navigator.mediaSession.metadata = new MediaMetadata({
      title: nameOf(state.surah), artist: t('reciter'), album: t('quran'),
      artwork: [{ src: new URL('./icon-512.png', document.baseURI).href, sizes: '512x512', type: 'image/png' }],
    });
  }

  function play() {
    if (!state.surah) return;
    state.closed = false;
    showMessage(null);
    if (!audio.src || audio.error) {
      seekOnLoad = state.position;
      audio.src = audioUrl(state.surah);
    }
    updateMediaSession();
    // Failures arrive through the error event; changing surah quickly also rejects this promise.
    audio.play().catch(() => renderPlayer());
  }

  function unload() {
    audio.pause();
    audio.removeAttribute('src');
    audio.load();
  }

  // Stops the audio but remembers the place, so choosing the same surah continues it.
  function close() {
    unload();
    state.closed = true;
    showMessage(null);
    save();
    renderPlayer();
    if ('mediaSession' in navigator) navigator.mediaSession.metadata = null;
  }

  function select(surah, autoplay = true) {
    unload();
    state = { ...state, surah, position: 0, duration: 0, closed: false };
    showMessage(null);
    save();
    renderPlayer();
    if (autoplay) play();
  }

  function toggle() {
    if (audio.paused) play();
    else audio.pause();
  }

  function step(change) {
    const surah = state.surah + change;
    if (surah >= 1 && surah <= LAST_SURAH) select(surah, !audio.paused);
  }

  function seekTo(position) {
    state.position = Math.max(0, Math.min(position, state.duration || 0));
    if (audio.readyState >= 1) audio.currentTime = state.position;
    else seekOnLoad = state.position;
    save();
    renderPosition();
  }

  function renderList() {
    $('surah-list').replaceChildren(...SURAHS.map((surah) => {
      const row = document.createElement('button');
      row.type = 'button';
      row.className = 'surah-row';
      row.dataset.surah = surah.number;
      const part = (className, text) => {
        const element = document.createElement('span');
        element.className = className;
        element.textContent = text;
        return element;
      };
      const title = part('surah-title', '');
      title.append(part('surah-name', surah[getLanguage()]), part('surah-details', t('surahDetails', {
        ayahs: number(surah.ayahs), size: number(surah.bytes / 1e6, { maximumFractionDigits: 1 }),
      })));
      const arabic = part('surah-arabic', surah.ar);
      arabic.lang = 'ar';
      arabic.dir = 'rtl';
      row.append(part('surah-number', number(surah.number)), title, arabic);
      row.addEventListener('click', () => (surah.number === state.surah ? toggle() : select(surah.number)));
      return row;
    }));
  }

  audio.addEventListener('loadedmetadata', () => {
    state.duration = Number.isFinite(audio.duration) ? audio.duration : 0;
    if (seekOnLoad > 0 && seekOnLoad < state.duration) audio.currentTime = seekOnLoad;
    seekOnLoad = 0;
    renderPosition();
  });
  audio.addEventListener('timeupdate', () => {
    if (audio.readyState < 1 || seekOnLoad) return;
    state.position = audio.currentTime;
    if (!dragging) renderPosition();
    if (Date.now() - lastSave > saveEvery) save();
  });
  audio.addEventListener('play', renderPlayer);
  audio.addEventListener('pause', () => {
    save();
    renderPlayer();
  });
  audio.addEventListener('waiting', () => showMessage('audioLoading'));
  audio.addEventListener('playing', () => showMessage(null));
  audio.addEventListener('error', () => {
    if (!audio.getAttribute('src')) return;
    audio.pause();
    showMessage(navigator.onLine ? 'audioError' : 'audioOffline');
    renderPlayer();
  });
  audio.addEventListener('ended', () => {
    const next = nextAfterEnd(state.surah, state.mode);
    if (next && next !== state.surah) {
      select(next);
      return;
    }
    state.position = 0;
    audio.currentTime = 0;
    save();
    if (next) play();
    else renderPlayer();
  });

  $('player-close').addEventListener('click', close);
  $('player-toggle').addEventListener('click', toggle);
  $('player-previous').addEventListener('click', () => step(-1));
  $('player-next').addEventListener('click', () => step(1));
  $('player-mode').addEventListener('click', () => {
    state.mode = MODES[(MODES.indexOf(state.mode) + 1) % MODES.length];
    save();
    renderPlayer();
  });
  $('player-seek').addEventListener('input', () => {
    dragging = true;
    renderPosition(Number($('player-seek').value));
  });
  $('player-seek').addEventListener('change', () => {
    dragging = false;
    seekTo(Number($('player-seek').value));
  });
  window.addEventListener('pagehide', () => state.surah && save());

  if ('mediaSession' in navigator) {
    const actions = {
      play, pause: () => audio.pause(), previoustrack: () => step(-1), nexttrack: () => step(1),
      seekto: (details) => seekTo(details.seekTime),
    };
    for (const [action, handler] of Object.entries(actions)) {
      try {
        navigator.mediaSession.setActionHandler(action, handler);
      } catch {
        // This browser does not offer that lock-screen button.
      }
    }
  }

  return {
    refresh() {
      renderList();
      renderPlayer();
      if (message) showMessage(message);
      if (state.surah && !audio.paused) updateMediaSession();
    },
  };
}
