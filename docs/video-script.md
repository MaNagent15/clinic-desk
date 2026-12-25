# Intro video: motion-graphics script v2 (Persian first, English later)

Audience: the owner of an orthopaedic clinic in Iran. Goal: in one minute, show that no patient message, booking or no-show gets lost, and that staff stay in control.
Length: 60 seconds. Subtitles in Persian, music without words. Mari records her own voice later, so every subtitle is also the voice-over line.

Status: v2 approved by Mari on 2026-12-25 (without the «۴۷» count in shot 1). Replaces draft v1. The English version is made after the Persian one is approved.

## Where the rules come from

Read, not installed, from two MIT-licensed skill packs on GitHub:
- `charlie947/motion-graphics-skills`, skills `launch-video`, `vox-explainer` and `motion-brief-writer` (MIT, Charlie Hills, 2026).
- `remotion-dev/skills` (the official Remotion skills), for the build later.

Rules taken over:
1. The first 3 seconds carry the hook. The first frame is never empty.
2. One sentence per shot. Each shot answers the one before it, or it is cut.
3. No two shots share the same layout.
4. Product screens float on a soft shadow with a slow push-in. Each element lands with one short, calm move.
5. Banned: typewriter text on headlines, glow, bounce, gradient text, stock photos of people, fake testimonials, any number we did not measure.
6. Demo data is labelled as demo data («داده‌ی نمایشی»).
7. The last line has five words or fewer. The call to action holds for at least 3 seconds.
8. Readable on a phone with the sound off.
9. Sound: a low music bed, a soft hit on each new shot, a lift on the last line. The voice stays clear over the music.
10. Check one frame from the middle of every shot: no cut-off text, no overlap, no wrong fact.

Our own rules on top:
- Fictional data only. No real doctor name, phone number or patient on any frame.
- Show only what works today. The phone line, Instagram and SMS gateway are demo connections: label them.
- No medical advice or diagnosis on screen. The assistant sorts and routes; staff decide.
- No promise of results ("30% fewer no-shows"). We have no measured numbers yet. Numbers on screen are product facts (4 priority levels, 2 SMS + 1 call task) or labelled demo data.

## Look

- Colours from the panel: green `#2f6f5e`, soft green `#e6f1ed`, background `#f4f6f3`, ink `#1f2a26`. Priority colours only for P1–P4: red `#b42318`, orange `#b54708`, blue `#1d5fa8`, grey `#4a5568`.
- Font: the panel's Persian font. Headline on screen: one line, at most 6 words, bold. Subtitle: 2 lines at most.
- Right-to-left: text and motion enter from the right; lists build from the top right.
- Formats: 16:9 (1920×1080) for `mangorope.ir`; 9:16 (1080×1920) and 4:5 (1080×1350) cuts for Instagram, with the same shots re-framed.
- Frame rate 30 fps for screen shots (smooth scrolling); icons and badges may animate on twos.
- Corner label «نمونه‌ی نمایشی · داده‌ی خیالی» on every shot that shows the panel.

## Shots

| # | Time | Shot type and motion | On-screen headline | Persian subtitle / voice-over | Sound |
|---|------|----------------------|--------------------|-------------------------------|-------|
| 1 | 0–3 | Hook. Dark green screen. Notification cards drop in fast from the right (call, DM, DM, call), stacking up and overlapping. No number on screen. | «پیام‌های بی‌جواب» | «ساعت ۹ شب. پیام‌ها بی‌جواب مانده‌اند.» | Low bed starts, a tick on each card |
| 2 | 3–8 | Problem. The stack freezes. Three cards tint grey one by one with a small label: «بی‌جواب»، «نوبت خالی»، «نیامد». | «کدام‌یک فوری است؟» | «کدام پیام فوری است؟ کدام بیمار گم شد؟» | Hit |
| 3 | 8–14 | Turn. The stack slides into a clean inbox screen (`/`) floating on a soft shadow; slow push-in. The cards line up in order. Logo «کلینیک ارتوپدی سرو» small, top right. | «همه در یک صندوق» | «همه‌ی تماس‌ها و دایرکت‌ها، در یک صندوق.» | Lift, bed brightens |
| 4 | 14–21 | Label call-out. Close-up on four priority badges P1, P2, P3, P4; each lands with a short move and its meaning slides out beside it (اورژانس، همان روز، این هفته، عادی). | «۴ سطح فوریت» | «هر پیام خودش اولویت می‌گیرد؛ فوری‌ترها بالا.» | Hit per badge |
| 5 | 21–26 | Safety. A P1 card turns red; a staff alert slides in from the top; under it the line «لطفاً همین الان با اورژانس ۱۱۵ تماس بگیرید». | «نشانه‌ی خطر؟ خبر فوری» | «نشانه‌ی خطر؟ همکاران همان لحظه خبردار می‌شوند.» | Single low tone |
| 6 | 26–32 | Split screen (new layout). Right: Instagram DM demo, the assistant's approved answer. Left: a proposed booking card with the button «تأیید». A cursor taps «تأیید»; the card turns green. | «پیشنهاد از دستیار، تصمیم با شما» | «دستیار پیشنهاد می‌دهد. نوبت را همکار شما تأیید می‌کند.» | Hit on tap |
| 7 | 32–39 | Phone mock-up, centered. The SMS arrives; the patient link opens with «تأیید» and «لغو»; thumb taps «تأیید»; a green check. | «یک لمس، تأیید شد» | «بیمار پیامک می‌گیرد و با یک لمس نوبتش را تأیید می‌کند.» | Soft chime |
| 8 | 39–46 | Before / after with a time chip. Chip flips «۲۴ ساعت قبل» → «۴ ساعت بعد» → «۳ ساعت مانده». Matching steps light up: پیامک اول، پیامک دوم، کار تماس در «تماس‌ها». | «جواب نداد؟ پیگیری خودکار» | «جواب نداد؟ پیامک دوم می‌رود و برای همکار یک کار تماس ساخته می‌شود.» | Hit per step |
| 9 | 46–52 | Wide shot of «برنامه‌ی امروز». Slow pan across the table; answer badges; one amber row; the «آمد» button is pressed and the row closes. | «صبح، جدول امروز آماده» | «صبح، جدول امروز آماده است؛ چه کسی تأیید کرد، چه کسی نه.» | Hit |
| 10 | 52–56 | Counter shot. Report cards count up (attendance, no-show, cancelled) with «داده‌ی نمایشی» under them; the CSV button pulses once. | «حضور، غیبت، لغو» | «و گزارش حضور و غیبت، برای هر پزشک.» | Ticks while counting |
| 11 | 56–60 | End card. Clean background, logo, one line, the web address; holds still for the last 3 seconds. | «هیچ بیماری گم نمی‌شود.» + `mangorope.ir` | «هیچ بیماری گم نمی‌شود.» | Lift, then music ends |

The last line has four words, and the end card holds for 3 seconds or more.

## Shots the 9:16 cut changes

- Shot 6 split screen becomes top / bottom.
- Shot 9 shows the phone view of «برنامه‌ی امروز» (rows as cards) instead of the wide table.
- Headlines move up into the top third; subtitles stay above the bottom 15% (the Instagram buttons cover it).

## How it gets built (each step needs Mari's OK)

1. Mari approves or edits this script.
2. Record clean screens from the live panel with demo data (headless Edge, as for the checks). Check every frame for real names or numbers first.
3. Build the motion pieces (cards, badges, counters, end card) as code with Remotion or HyperFrames. Both need `npx` installs of outside packages, so that needs Mari's separate OK. Without it: a simpler cut assembled from screen recordings with ffmpeg.
4. Music: a royalty-free track whose licence allows commercial use; Mari picks it or approves one.
5. Frame check (rule 10), then export 16:9, 9:16 and 4:5.
6. Put the video and a demo on `mangorope.ir` (find where that site lives first).
7. English version, same shots, English subtitles.
