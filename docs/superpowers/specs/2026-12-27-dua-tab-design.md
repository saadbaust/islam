# Dua tab: design

**Why:** the owner adds their own duas, grouped by the prayer they follow, without touching code.

**Approaches:** (1) a labelled text file (chosen: Arabic stays readable while editing); (2) JSON (quotes and commas get visually reordered next to Arabic); (3) an in-app editor (needs storage or a server; possible later).

## Behaviour
- `duas.txt` holds categories (`# Bangla | English`) and duas. It starts with after Fajr, Dhuhr, Asr, Maghrib and Isha. New headings become new categories.
- Fields: `title` (required), `arabic`, `pronunciation`, `meaning`, `reference`, `count`. Text may continue on the following lines.
- A mistake in the file fails the tests with its line number, so the live site keeps the last good version.
- The Dua tab sits between Prayer and Quran. Categories open and close; empty ones say so. Works offline.
- The app ships with no dua text: the owner supplies it from a source they trust.
- Hijri month names come from the app, because some browsers do not include them.

**Not included:** dua audio, search, favourites.
