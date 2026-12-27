# Quran tab: design

**Why:** listen to the Quran in the same ad-free app as the prayer times. Duas come later. The existing visual design is kept.

**Approaches:** (1) stream from an existing audio service (chosen: no hosting, all 114 surahs verified); (2) own cloud storage (full control, but cost, upkeep and permission per recitation); (3) an Android app (much more work).

## Behaviour
- Bottom tabs: Prayer and Quran. The browser's Back button moves between them.
- Quran tab: 114 surahs with Bangla or English name, Arabic name, ayah count and file size.
- Audio: As-Sudais, streamed from the files Quran.com uses. Nothing downloads until Play is pressed, to save mobile data.
- A player stays above the tabs in both views: play/pause, previous, next, seek and playback mode.
- Modes: play once (default), repeat the surah, continue to the next surah.
- The last surah, position and mode are saved on the device and restored without autoplay.
- Lock-screen controls where the browser supports them.
- Failed audio shows a message; pressing Play retries from the same position.

**Not included:** offline downloads (Quran.com's terms on offline saving need checking first), other reciters, Quran text, duas.
