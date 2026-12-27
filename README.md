# Prayer times

Run locally with `npm ci` and `npm run dev`. Run tests with `npm test` and create the production site with `npm run build`.

The five daily prayer times come from the [AlAdhan API](https://aladhan.com/prayer-times-api). A year of times is saved on the device and refreshed every 30 days. Without saved or online data, the app calculates times itself with the `adhan` library, which also provides sunrise and the forbidden periods. Coordinates are rounded to two decimals (about 1 km) before they are sent to AlAdhan.

In Bangladesh, Sehri, Fajr and Maghrib follow the Islamic Foundation for the user's district (with the Karachi method). `src/districts.js` holds the official Ramadan 2027 table for all 64 districts; other days use the same method with each district's margins. **Each year**, replace the table there and the start date in `src/foundation.js` when the Foundation publishes a new one.

New users start with the Karachi method, Hanafi Asr and Bangla. Settings can shift each prayer by up to 30 minutes, end Sehri earlier, and move the Hijri date by up to 2 days.

The Quran tab streams As-Sudais's recitation from the files Quran.com uses (`download.quranicaudio.com`). Audio is never stored in this repository. `src/surahs.js` holds the surah names, ayah counts and file sizes.

Duas are in [`duas.txt`](duas.txt). The top of the file explains the format. After a change on `main`, the site updates by itself; if the file has a mistake, the deployment stops and its test names the line to fix.

GitHub Pages must use **GitHub Actions** as its source. The deployment workflow builds the app and publishes `dist` on pushes to `main`; publishing the repository source directly will not load the app's styles or scripts.

