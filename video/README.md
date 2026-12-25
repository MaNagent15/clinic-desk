# Intro video

A 60-second motion-graphics video for clinic owners. Script and rules: `docs/video-script.md`.
Persian subtitles, no sound yet (Mari adds her voice and a music track later). English version comes after.

Built with headless Edge only. No outside packages are installed.

## Files

- `intro.html`: the whole video as one page. `window.seek(t)` draws the frame at second `t`. Open it in a browser with `?play` to watch it live, or `?t=12.5` to see one moment.
- `render.mjs`: turns `intro.html` into a video.
  - `node video/render.mjs stills 0 5.6 11`: PNG stills in `video/out/stills/`, to check the layout.
  - `node video/render.mjs video`: 1800 frames (30 fps) in `video/out/frames/`, then `video/out/intro-fa-16x9.webm`.
- `encoder.html`: used by `render.mjs`. Encodes the frames with exact timestamps (WebCodecs, VP9) and writes the WebM file itself. `node video/render.mjs encode` re-encodes frames already on disk.
- `capture.mjs`: takes the real inbox screenshot (`assets/shots/inbox.png`) from the local panel (`http://localhost:3100`, demo data). It swaps the real doctor name on screen only, never in the database.
- `cdp.mjs`: starts headless Edge and talks to it over the DevTools protocol.
- `assets/`: clinic logo and inbox screenshot. The Vazirmatn font files (`assets/fonts/vazirmatn-persian.woff2`, `vazirmatn-latin.woff2`) are not in git (SIL Open Font License needs its full text alongside). Copy them from the panel build: after `npm run build` in `panel/`, take the two woff2 files named in the Vazirmatn `@font-face` rules of `panel/.next/static/chunks/*.css` (the Arabic-script range and the basic Latin range).
- `check.mjs`: checks a rendered video (length, size, smooth playback, seeking) and saves frames taken from the video itself.
- `out/`: render output, not in git. The current Persian cut: `out/intro-fa-16x9.webm` (60 s, 1920×1080, VP9, about 28 MB).

## Rules for every frame

- Fictional data only. No real doctor name, phone number or patient.
- Corner label «نمونه‌ی نمایشی · داده‌ی خیالی» on every shot that shows the panel.
- No medical advice on screen. No result we have not measured.

## Not done yet

- Sound: Mari's voice and a music track whose licence allows commercial use.
- MP4 and the 9:16 and 4:5 cuts for Instagram. These need ffmpeg, an outside program, which needs Mari's OK.
- English subtitles.
