import test from 'node:test';
import assert from 'node:assert/strict';
import { audioUrl, formatPosition, nextAfterEnd, parseSaved } from '../src/player.js';
import { SURAHS } from '../src/surahs.js';

test('lists all 114 surahs with complete details', () => {
  assert.equal(SURAHS.length, 114);
  assert.equal(SURAHS.reduce((total, surah) => total + surah.ayahs, 0), 6236);
  SURAHS.forEach((surah, index) => {
    assert.equal(surah.number, index + 1);
    assert.ok(surah.bn && surah.en && surah.ar && surah.bytes > 0);
  });
  assert.equal(SURAHS[111].bn, 'আল-ইখলাস');
});

test('builds the audio address without leading zeros', () => {
  assert.equal(audioUrl(1), 'https://download.quranicaudio.com/qdc/abdurrahmaan_as_sudais/murattal/1.mp3');
});

test('the playback mode decides what follows a finished surah', () => {
  assert.equal(nextAfterEnd(5, 'once'), null);
  assert.equal(nextAfterEnd(5, 'repeat'), 5);
  assert.equal(nextAfterEnd(5, 'continue'), 6);
  assert.equal(nextAfterEnd(114, 'continue'), null);
});

test('formats positions in both languages', () => {
  assert.equal(formatPosition(65.9), '1:05');
  assert.equal(formatPosition(3725), '1:02:05');
  assert.equal(formatPosition(NaN), '0:00');
  assert.equal(formatPosition(65, 'bn'), '১:০৫');
});

test('restores saved listening state and discards damaged values', () => {
  const saved = { surah: 36, position: 120.5, duration: 900, mode: 'repeat', closed: true };
  assert.deepEqual(parseSaved(JSON.stringify(saved)), saved);
  const empty = { surah: null, position: 0, duration: 0, mode: 'once', closed: false };
  for (const bad of [null, '{', '5', '{"surah":115,"position":9}']) assert.deepEqual(parseSaved(bad), empty);
  assert.deepEqual(parseSaved('{"surah":2,"position":-4,"duration":"x","mode":"loud"}'), { ...empty, surah: 2 });
});
