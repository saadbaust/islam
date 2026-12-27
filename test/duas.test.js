import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseDuas } from '../src/duas.js';

// If this fails after editing duas.txt, the message names the line to fix.
test('duas.txt is written correctly', () => {
  assert.ok(parseDuas(readFileSync('duas.txt', 'utf8')).length > 0);
});

test('reads categories, fields, continued lines and comments', () => {
  const text = '\ufeff// note\r\n# ফজরের পর | After Fajr\r\ntitle: এক\r\narabic: ا\r\nب\r\n\r\ncount: ৩৩\r\n\u200fmeaning: অর্থ: ভালো\r\nTitle: দুই\r\nmeaning: খ\r\n# ঘুমের আগে\r\n';
  assert.deepEqual(parseDuas(text), [
    { bn: 'ফজরের পর', en: 'After Fajr', duas: [
      { title: 'এক', arabic: 'ا\nب', count: 33, meaning: 'অর্থ: ভালো' },
      { title: 'দুই', meaning: 'খ' },
    ] },
    { bn: 'ঘুমের আগে', en: 'ঘুমের আগে', duas: [] },
  ]);
});

test('reports mistakes with the line number', () => {
  const cases = [
    ['title: x', /line 1.*category/],
    ['# A\nhello', /line 2.*title/],
    ['# A\nmeaning: x', /line 2.*title/],
    ['# A\ntitle: x\nrefernce: y', /line 3.*refernce/],
    ['# A\ntitle: x\nmeaning: y\nmeaning: z', /line 4.*twice/],
    ['# A\ntitle: x\nmeaning: y\ncount: many', /line 4.*count/],
    ['# A\ntitle: x\n# B', /line 2.*arabic/],
    ['# A\ntitle:\nmeaning: y', /line 2.*title/],
    ['#\n', /line 1.*name/],
  ];
  for (const [text, message] of cases) assert.throws(() => parseDuas(text), message, text);
});
