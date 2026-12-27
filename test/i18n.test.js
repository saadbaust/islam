import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { messages, translate } from '../src/i18n.js';
import { formatCountdown, formatTime } from '../src/prayer.js';

test('English and Bangla cover the same UI text and placeholders', () => {
  assert.deepEqual(Object.keys(messages.bn).sort(), Object.keys(messages.en).sort());
  for (const key of Object.keys(messages.en)) {
    const placeholders = (value) => [...value.matchAll(/\{\w+\}/g)].map((match) => match[0]).sort();
    assert.deepEqual(placeholders(messages.bn[key]), placeholders(messages.en[key]), key);
  }
  const html = readFileSync('index.html', 'utf8');
  for (const match of html.matchAll(/data-i18n(?:-aria-label)?="([^"]+)"/g)) {
    assert.ok(messages.en[match[1]], `Missing English translation for ${match[1]}`);
    assert.ok(messages.bn[match[1]], `Missing Bangla translation for ${match[1]}`);
  }
});

test('Bangla prayer times and countdown use Bengali numerals and labels', () => {
  assert.match(formatTime(new Date('2026-03-10T00:00:00Z'), 'Asia/Dhaka', 'bn'), /সকাল ৬/);
  assert.match(formatTime(new Date('2026-03-10T12:00:00Z'), 'Asia/Dhaka', 'bn'), /সন্ধ্যা ৬/);
  assert.match(formatTime(new Date('2026-03-09T18:00:00Z'), 'Asia/Dhaka', 'bn'), /রাত ১২/);
  assert.equal(formatCountdown(3661000, 'bn'), '১ ঘণ্টা ১ মিনিট ১ সেকেন্ড');
  assert.equal(translate('bn', 'countdown', { duration: '৫ মিনিট' }), 'পরবর্তী নামাজের বাকি ৫ মিনিট');
});
