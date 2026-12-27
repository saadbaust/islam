# Online Prayer Times Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Use AlAdhan times with an offline fallback, fix three bugs, and add adjustments.
**Architecture:** `src/aladhan.js` fetches and validates a compact timetable. `src/prayer.js` stays pure and accepts that timetable. `src/main.js` stores it and schedules refreshes.
**Tech Stack:** Vite, vanilla JS, `adhan`, `node --test`.
**Spec:** `docs/superpowers/specs/2026-12-27-online-times-design.md`

## Global Constraints
- No new dependencies; no change to the main screen's look beyond the source line.
- Every UI string exists in English and Bangla.

## Review Focus
- A response arriving after the location changed must be ignored.
- Isha after midnight is dated a day early by AlAdhan and must be moved forward.
- Implausible polar API data must be rejected.
- One failed year must not discard the other.
- Damaged saved data must not break startup.

### Task 1: Schedule fixes (`src/prayer.js`, `test/prayer.test.js`)
- [x] Tests: Tahajjud before Fajr; Nantes after midnight in June.
- [x] `getSchedule` returns `tahajjudToday: boolean`; events include all of yesterday's prayers.

### Task 2: AlAdhan timetable (`src/aladhan.js`, `test/aladhan.test.js`)
- [x] `timetableKey(location, settings)`, `parseCalendar(payload)`, `needsRefresh(timetable, key, now, timeZone)`, `fetchTimetable(location, settings, now, previous, fetchFn)`.
- [x] Timetable shape: `{ key, fetchedAt, days: { 'YYYY-MM-DD': [fajr, dhuhr, asr, maghrib, isha] } }`, in epoch minutes.

### Task 3: Timetable and adjustments in the schedule (`src/prayer.js`)
- [x] `calculateDay(location, settings, instant, offset, timetable)` adds `sehri` and `source`.
- [x] `formatDates(now, timeZone, language, hijriOffset)`.

### Task 4: UI (`src/main.js`, `index.html`, `src/i18n.js`, `src/style.css`, `README.md`)
- [x] Defaults, source line, adjustment controls, refresh, error recovery.
- [x] Browser check of the built app: online, offline, error recovery, existing settings.
