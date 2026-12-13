# Image prompts for the panel and the demo

Give each prompt to an image generator. Save the result in `panel/public/images/` with the file name shown.
Style for all images (paste it at the start of every prompt):

> Calm, modern, minimal flat illustration for a medical clinic web app. Soft sage-green (#2f6f5e) and warm off-white palette, light grey lines, rounded shapes, generous empty space, no text, no logos, no real people, no photographs of patients. Friendly and trustworthy.

Rules: no text inside any image (we add Persian text in code). Fictional people only. PNG with transparent background where marked "transparent"; otherwise a solid or soft-gradient background.

| # | File | Size | Background | Prompt (after the style line) |
|---|---|---|---|---|
| 1 | `logo.png` | 512x512 | transparent | A simple app icon: a stylised bone and joint shape forming a soft rounded square, one-colour sage green with a lighter green highlight. Works at 32 px. |
| 2 | `login-bg.jpg` | 1600x1000 | soft gradient | Abstract background for a login page: very light cream to pale green gradient with large faint organic shapes and thin curved lines suggesting a spine and joints. Low contrast so a white card can sit on top. |
| 3 | `empty-inbox.png` | 600x400 | transparent | An empty tray with a green check mark floating above it, a few small leaves around. Feeling: "everything is handled". |
| 4 | `empty-phone.png` | 600x400 | transparent | A quiet desk phone with a small sleeping moon and a soft sound wave that is flat. Feeling: "no call right now". |
| 5 | `empty-calendar.png` | 600x400 | transparent | A clean wall calendar page with one highlighted day and a small plant beside it. Feeling: "free time available". |
| 6 | `avatar-1.png` ... `avatar-6.png` | 256x256 each | transparent | Six different friendly flat avatar busts, head and shoulders, varied genders, ages and hair, simple faces, pastel clothing in greens, blues and warm sand. Make them as six separate images with the same style. |
| 9 | `demo-banner.png` | 480x360 | transparent | A single smartphone standing upright, seen from the front, with a soft sage-green sound wave on its screen and one round speech bubble beside it, a few small leaves. No hands, no people, no text. The whole object stays inside the frame with a clear margin on all sides. Replaces `demo-hero.jpg`. |
| 7 | `demo-hero.jpg` | 1600x900 | soft gradient | A hand holding a smartphone showing an abstract green sound wave and a speech bubble with no text, on a pale green background with soft light, space on the left third for a headline. |
| 8 | `share-card.jpg` | 1200x630 | soft gradient | A wide banner: phone, calendar and chat bubbles connected by thin green lines on a pale background, centred composition, empty space in the middle for a title. |

Optional later: Instagram icon and Telegram icon are drawn as SVG in code, no generation needed.

After generating: tell Claude the file names, and they will be wired into the pages (login background, empty states, avatars, demo hero, share card).
