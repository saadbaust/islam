# Online prayer times: design

**Why:** an ad-free prayer times web app for personal use, with times from an outside source. The current visual design stays as it is.

**Goals:** times from AlAdhan; still works offline and on a first visit without internet; suits Bangladesh by default; can be matched to a mosque or the Islamic Foundation timetable.
**Non-goals (later):** district list, monthly timetable, Qibla, dark mode, adhan sound or notifications.

## Approaches
1. **AlAdhan + offline calculation (chosen):** outside source, and never without times.
2. AlAdhan only: simpler, but no times on an offline first visit or during an outage.
3. Offline calculation only: simplest and most private, but no outside source.

## Behaviour
- The five prayers come from AlAdhan's yearly calendar. Any missing or implausible day uses the `adhan` library.
- Sunrise and forbidden periods always use the `adhan` library: AlAdhan's sunset includes method offsets (7 minutes for Turkey).
- Data is saved in `localStorage` and refreshed after 30 days, or when location, method or Asr setting changes. In December the next year is fetched too.
- Coordinates are rounded to 2 decimals (about 1 km) before being sent. The settings screen says so.
- A line under the prayer list shows the source and last update.
- New users start with Karachi, Hanafi and Bangla. Saved settings are kept.
- Adjustments: -30 to +30 minutes per prayer; Sehri 0 to 30 minutes before Fajr; Hijri date -2 to +2 days. All start at 0.
- Before Fajr, Tahajjud shows the night in progress.
- Yesterday's prayers count towards the current prayer, so an Isha after midnight works.
- After a calculation error the app retries every minute and clears the message once it succeeds.
