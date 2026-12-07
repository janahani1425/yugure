# Build your own Yugure 🌅🌸 (Mac version)

A living pixel-art sunset wallpaper with a sakura tree. The sky follows the clock, koi swim in the lake, and nature dances to whatever music your Mac plays.

## How to use this

1. Fill in the **[BRACKETED]** parts first: the app name, and anything you want to change (see **Make it yours** at the end).
2. Paste the parts into Claude **one at a time**, in order. The safest way is to send Parts 1–2 first and check that the scene looks right before you go on.
3. Ask Claude to show you a screenshot (or a browser preview) after every part.
4. Tip: send Claude a screenshot of **your own wallpaper** with Part 2 and ask it to match the colours and mood.

**What you need**
- A Mac with Apple Silicon (M1 or newer, or an A18 Pro) on macOS 14.2 or newer (needed to hear your music).
- The Claude desktop app (Code tab) or Claude Code, working in a folder (e.g. `Documents/[NAME]`). It needs to write files and run commands.
- Node.js LTS. If you don't have it, Claude can download it into your user folder (it will ask you first).
- About 2–3 hours. Claude builds in stages and tests as it goes.

---

## Part 1: What to build and how it's put together

Build me a desktop app for my Mac called **[NAME, e.g. Yugure]**: a top-down... no, a **side-view pixel-art landscape** that replaces my wallpaper: a sunset sky over a snowy mountain, a golden field with purple wildflowers, a small lake, and a sakura tree. It moves gently, reacts to my cursor, follows the real time of day, and dances to whatever music is playing on my computer. It's for fun, it must never get in my way, and it must be light on battery and CPU. Build it in stages, test each stage in a browser preview first, and show me screenshots as you go.

**Tech stack**
- Electron, with plain HTML, CSS and JavaScript. No frameworks, no build step, no native modules.
- Everything is drawn in code on canvases and scaled up with `image-rendering: pixelated`. No image files except the app icon (also drawn in code).
- Files: `boot.js` (loader for updates), `main.js` (main process: windows, menu bar icon, settings, music permission, updates), `preload.js` (bridge with an allow-list of IPC channels), `index.html` + `index.js` (the wallpaper page), `scene.js` (the whole scene), `music.js` (listening and beat detection), `settings.html` + `settings.js` (the settings window), `build/make-icon.mjs` and `build/build.mjs` (icon and packaging), plus a `test.html` dev page with keyboard shortcuts to jump to any hour, toggle rain/snow and a demo dance.

**The wallpaper window**
- One frameless window covering the main display with `type: 'desktop'`, so it sits at wallpaper level: under every app window and under the desktop icons.
- `setVisibleOnAllWorkspaces(true)` so it's on every Space.
- `setIgnoreMouseEvents(true)` so my desktop works normally. The page can't see the mouse, so the main process sends the cursor position (`screen.getCursorScreenPoint()`) a few times a second, only when it moves. A fast-moving cursor makes a gust of wind.
- It's a menu bar app: no Dock icon and no app menu (`LSUIElement`, `app.dock.hide()`, `Menu.setApplicationMenu(null)`).
- Single instance only. `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`.
- Startup: fill the window with the sky colour immediately, and wait until the window has a real size before drawing.

## Part 2: The scene

**Pixel scale:** draw on a low-resolution buffer where one scene pixel is 3 screen points, then scale it up. Use ordered (Bayer 4×4) dithering on gradients so it looks like real pixel art, not smooth blurs.

**Sky:** a sunset gradient from dusky blue-purple at the top through mauve and pink to peach and gold at the horizon (about 2/3 of the way down). The sun sits low on the right with a big soft glow and faint rays. Pre-render it once.

**Clouds:** lots of scattered, broken pink clouds like an anime sunset, not round puffs. Make them from tileable fractal noise (fBm) in a texture twice the screen width that scrolls slowly. Shade each cloud in 4 tones (mauve underside, coral body, peach light, golden highlight) using the noise gradient toward the sun. Fewer clouds near the horizon.

**Mountain:** a big snowy peak in the middle-left. The side facing the sun is lit pink, the other side is in blue-purple shadow, with snow on top, gullies running down the slopes, and a bright rim of light along the ridge. Hazier toward the base. Add distant hills on the right.

**Valley and field:** a flat valley at the horizon that reflects the sun in bright streaks. In front, a golden field with streaky texture, darker toward the bottom, purple wildflowers, and a few small dark conifers in the middle distance.

**Lake:** a bigger lake in the middle of the field, in front of the mountain, with a natural wavy shoreline. Each frame it mirrors what is above it (sky, clouds, mountain) with a gentle wobble, tinted slightly blue, plus a few moving light ripples.

**Sakura tree:** on the far left, not covering the mountain. Grow it with recursive branches that taper. The blossom canopy is many clumps of pink in 4 tones lit from the sun's side, with gaps so it isn't one solid sheet. Lots of blossoms on the branches. It sways slightly.

**Life:** grass blades in front that sway in gentle waves, petals that fall from the tree and drift on the wind, and a few small birds crossing the sky.

## Part 3: The time of day

**Sky follows the clock.** Make four looks and cross-fade between them: **dawn** (pink-gold, sun low), **day** (blue sky, white clouds, small sun high up), **sunset** (the main look above), **night** (dark blue-purple, a moon with craters, stars, some twinkling). Pre-render each look's layers once (build the land and clouds once and recolour them with a colour transform per look), and tint the moving foreground for the time of day. Schedule roughly: night until 04:30, dawn ~06:00, day 07:30–16:00, sunset ~17:30–18:30, night from ~19:30.

**Sakura blooms with the clock.** Every canopy pixel has its own "opens at" level, so flowers open from the middle of each clump outward. Buds only at night, open between 05:00 and 09:00, full bloom all day, close between 18:00 and 22:00. A few dark-pink buds always stay so the tree is never bare. More petals fall when it's in full bloom.

**Night extras:** glowing fireflies over the field and the odd shooting star.

## Part 4: Little surprises

- **Koi in the lake:** 4–5 koi (kohaku, ogon, showa, orange…) made of a chain of small discs that follow the head, swimming under the water. Some falling petals land on the lake and float; the koi swim over and eat them with a ripple.
- **Butterflies** by day, flapping between the field and the tree.
- **A rare golden bird** that crosses the sky every 5–15 minutes with a sparkle trail.
- **Weather:** auto mode gives a light 20-minute shower now and then (darker sky, slanted rain, ripples on the lake). Also manual rain and snow.

## Part 5: Dancing to my music

**Listening:** capture the Mac's sound output with Electron's screen capture API. In the main process, `session.defaultSession.setDisplayMediaRequestHandler` answers with `{ video: sources[0], audio: 'loopback' }` from `desktopCapturer`. In the page, call `getDisplayMedia({ audio: true, video: true })` and stop the video track right away. Only the audio is used, nothing is recorded or saved. Enable the Chromium features `MacLoopbackAudioForScreenShare`, `MacSckSystemAudioLoopbackOverride` and `MacCatapLoopbackAudioForScreenShare`. Add `NSAudioCaptureUsageDescription` and `NSScreenCaptureUsageDescription` to Info.plist with a friendly sentence.

**Permission (lessons from our build):**
- Don't refuse to try just because `systemPreferences.getMediaAccessStatus('screen')` says "denied". Newer macOS has an audio-only permission that status doesn't cover. Let the page try, and only remember a real "no" (`NotAllowedError`).
- After I allow the permission, macOS may need the app to quit and reopen before it works. If capture fails with `AbortError`, the screen permission isn't active yet.
- Log the music status and any error name to a small log file so problems are easy to find.
- Ask only once; retry other errors at most 3 times with growing waits; give up quietly after 8 seconds with no answer.

**Beat detection:** an `AnalyserNode` with `smoothingTimeConstant: 0`, read about 60 times a second while there's sound and only a few times a second when it's quiet. Use bass energy (kicks) and spectral flux to find onsets, and feed them into a beat clock that locks onto tempo and phase. Keep dancing through ~5 seconds of quiet.

**The dance must match the calm theme: nature dances, no glowing geometric shapes.**
- A breeze rolls across the grass in waves on the beat.
- A ribbon of petals leaves the tree and rides the wind along flowing paths (a breeze across the sky, a soft swirl, two braided ribbons, a slow loop over the mountain, a glide down to the lake), changing every 16 beats.
- The tree shakes on the beat and lets go of extra petals on strong bass hits.
- On strong hits a koi leaps out of the lake and splashes back with a big ripple. The lake ripples on every beat.
- At night the fireflies blink with the beat. The sun's glow brightens very slightly on bass.
- A "demo dance" option with a built-in beat, for when no music is playing.

## Part 6: Settings

- A **settings window** (Arabic, right-to-left, matching the sunset theme) that opens when I open [NAME] again from Launchpad, Applications or Spotlight (`second-instance` and `activate` events), from the menu bar icon, and once on the very first run. The menu bar icon can hide behind the notch, so the window matters.
- Options: music on/off with a live status line (listening / waiting / no permission + a button to open the privacy settings), demo dance, sky (follow the time / always sunset / quick demo: a full day in two minutes), sakura (follow the time / always in bloom / quick demo), weather (auto / clear / rain / snow), battery saver (on battery / always / never), pause, start at login, and Quit.
- A small pixel sakura flower as the menu bar icon (template image) with the same options.

## Part 7: Performance, packaging and updates

**Light on battery**
- Cap the frame rate: about 12 fps calm (8 on battery) and 30 fps while dancing (20 on battery).
- Stop completely when the screen is locked or the Mac sleeps.
- Pre-render everything that doesn't move; never allocate inside the draw loop.
- Target under 4% CPU while dancing. Log CPU use once a minute to a small file.
- Watchdog: if the page crashes or hangs, reload it.

**Packaging as a real Mac app**
- Draw the app icon in code (64×64 pixel art: sunset, mountain, sakura flower), scale it up crisply and make the `.icns` with `iconutil`.
- Package with `@electron/packager` for `darwin arm64` (it's an ES module: `import { packager } from '@electron/packager'`), bundle id like `com.[name].wallpaper`, `LSUIElement` and the Info.plist keys above. No hardened runtime (Electron needs JIT).
- Sign it ad-hoc (`codesign --force --deep --sign -`) or with a self-signed certificate. macOS remembers the music permission by the app's signature, so **don't rebuild the app bundle for every change**: use the update system below instead.
- Put it in Applications. Make sure no dev copy is running at the same time (the single-instance lock would close the real app).

**Updates without reinstalling**
- `package.json` points to `boot.js`. On launch, `boot.js` loads the newer of the built-in code and `userData/code`. If an update never finished starting last time, it falls back to the built-in code.
- Every 5 minutes, check the project folder (`Documents/[NAME]`) for a `package.json` with a higher version. If found, copy the code files into `userData/code` and relaunch. The app and its signature never change, so the permission stays.

**Testing checklist (on my actual computer)**
1. The scene replaces my wallpaper, under all windows and desktop icons, on every Space, with no Dock icon.
2. Desktop clicks work normally; moving the mouse fast makes the grass and petals blow.
3. Quick sky demo: dawn, day, sunset and night all look right; stars, moon and fireflies at night.
4. Quick bloom demo: the sakura opens and closes smoothly and never goes bare.
5. Play a song: the permission is asked once, and nature starts dancing within a second or two and keeps going until the song ends.
6. Opening the app from Launchpad shows the settings window.
7. Lock the screen for a minute: Activity Monitor shows near 0% CPU.
8. Bump the version in the project folder and check the app updates itself without asking for permission again.

---

## Make it yours ✨

- **Name:** call it whatever you like (Yugure means "dusk" in Japanese).
- **Your own wallpaper:** send Claude a screenshot of your favourite wallpaper and ask it to rebuild that scene in pixel art.
- **Scene:** a beach at sunset, a desert under the stars, a snowy forest, a garden in Makkah at maghrib, a city skyline…
- **Tree:** sakura, a palm tree, a maple in autumn colours, a jacaranda in purple.
- **Creatures:** koi, swans, cats on a fence, fireflies, butterflies, a rare golden animal.
- **The dance:** keep it natural (wind, water, light) or go bold with shapes or your initial.
- **Style:** pixel art like ours, or ask for a softer painted look.

Once it's running, ask Claude for more. Each change ships as an update through the project folder.

Now go paint your sky. 🌅
