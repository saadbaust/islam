# Islamic Foundation times: design

**Why:** in Bangladesh, Sehri, Fajr and Iftar should match the Islamic Foundation without the user setting anything.

**The Foundation's method** (printed on its timetable): Sehri ends at dawn on the district's eastern edge, seconds dropped. The Fajr azan is dawn on the western edge and Iftar is sunset on the western edge, both rounded up. So margins differ by district.

**Approaches:** (1) official table for Ramadan 2027, plus each district's margins for the rest of the year (chosen); (2) one margin for the whole country (wrong by up to 3 minutes); (3) the Ramadan table alone (no help on other days).

## Behaviour
- Applies in the Asia/Dhaka time zone with the Karachi method. Other methods and countries are unchanged.
- The district is chosen in Settings, or is the nearest district centre. GPS near a border can pick the neighbour, so the main screen names the district.
- 9 February to 10 March 2027: exact official times. Other days: calculated at the district centre plus the most cautious margin seen in the table.
- Dhuhr, Asr and Isha still come from AlAdhan.
- Sehri and Iftar show the next one, with its date. Tahajjud ends when Sehri ends.
- The Hijri date is one day behind Umm al-Qura in Bangladesh; the setting shifts it further. The user confirmed 17 Rajab on 27 December 2026.
- Settings saved from earlier advice (+2, +2, 3 and Hijri -1) are cleared once, so they are not applied twice.

**Yearly upkeep:** when the Foundation publishes a new timetable, replace the table in `src/districts.js` and the start date in `src/foundation.js`.
