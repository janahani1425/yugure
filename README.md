<p align="center"><img src="docs/icon.png" width="96" alt="Yugure icon"></p>

<h1 align="center">Yugure 🌅🌸</h1>

<p align="center">A living pixel-art sunset wallpaper for your Mac, with a sakura tree, koi, the real time of day, and nature that dances to your music.</p>

<p align="center"><img src="docs/preview.jpg" alt="Yugure: a pixel-art sunset with a snowy mountain, a golden field, a lake and a sakura tree"></p>

**Yugure** (夕暮れ, "dusk" in Japanese) replaces your desktop wallpaper with a small pixel-art world that's always gently moving, and never gets in your way.

## What it does

- 🌄 **The sky follows your clock:** a pink sunrise, a blue sky by day, a golden sunset, and a moon with stars at night.
- 🌸 **The sakura blooms with the time:** its flowers open in the morning and close at night.
- 🐟 **Living things:** koi that eat petals falling on the lake, butterflies by day, fireflies and shooting stars at night, and a rare golden bird.
- 🌧️ **Weather:** a light rain shower now and then, or rain and snow whenever you like.
- 🎵 **Dances to your music:** whatever your Mac plays, a breeze rolls across the field on the beat, petals ride the wind, the tree shakes and the koi leap out of the water. Nothing is recorded or saved.
- 🖱️ **Reacts to the mouse:** move it fast and the wind blows through the grass.
- 🔋 **Light on battery:** about 12 frames a second (30 while dancing), and it stops completely when the screen is locked.
- ⚙️ **A settings window:** open Yugure from Launchpad to change the sky, the sakura, the weather and the music.

## Download ⬇️

**[Download the latest Yugure for Mac](https://github.com/janahani1425/yugure/releases/latest)**: open the zip, drag **Yugure.app** into **Applications**, and open it. The first time, macOS may ask you to allow it in **System Settings → Privacy & Security → Open Anyway** (the release page has the full steps).

Needs a Mac with Apple Silicon (M1 or newer) on macOS 14.2 or newer.

## Build it yourself

You'll need [Node.js](https://nodejs.org) 20 or newer.

```bash
git clone https://github.com/janahani1425/yugure.git ~/Documents/Yugure
cd ~/Documents/Yugure
npm install
npm run build
```

Then copy `dist/Yugure-darwin-arm64/Yugure.app` to **Applications** and open it. The first time, macOS may block it because it isn't from the App Store: right-click the app → **Open** → **Open**.

To dance to your music, allow **Screen & System Audio Recording** when macOS asks (System Settings → Privacy & Security). If it doesn't work right away, quit Yugure and open it again.

To try it without installing:

```bash
npm start
```

## Updates without reinstalling

Yugure checks the `~/Documents/Yugure` folder every 5 minutes. If you edit the code and bump `version` in `package.json`, it updates itself and keeps the music permission.

## How it's made

Plain Electron, HTML and JavaScript with no frameworks. Everything is drawn in code on a small canvas (one scene pixel = 3 screen points) and scaled up as pixel art. `test.html` is a dev page: open it in a browser to jump between times of day (keys 1–9), and toggle rain (R), snow (S) and a demo dance (D).

**Build your own:** [`Yugure-Prompt.md`](Yugure-Prompt.md) is the full prompt this project was built from with Claude. Paste it in, change it to your taste, and build your own living wallpaper.

---

<div dir="rtl">

## بالعربي

**Yugure** خلفية حيّة لجهاز الماك بستايل البكسل آرت: غروب، شجرة ساكورا، بحيرة فيها سمك كوي، وطبيعة ترقص على موسيقاك.

**[⬇️ تحميل Yugure للماك](https://github.com/janahani1425/yugure/releases/latest)**: بعد التحميل، يُفتح الملف ويُسحب التطبيق لمجلد Applications. خطوات التثبيت كاملة بالعربي موجودة في صفحة التنزيل.

- السما تتغيّر مع الوقت الحقيقي: شروق، نهار، غروب، وليل فيه قمر ونجوم.
- الساكورا تتفتح الصبح وتقفل بالليل.
- مع أي أغنية تشتغل على الجهاز: نسمة تمر على العشب على الإيقاع، البتلات تطير مع الريح، والكوي يقفز من البحيرة.
- خفيفة على البطارية، وتوقف تمامًا لما تنقفل الشاشة.
- الإعدادات تنفتح بفتح Yugure من Launchpad.

**ودّك بخلفية خاصة فيك؟** ملف [`Yugure-Prompt.md`](Yugure-Prompt.md) فيه البرومبت الكامل: يكفي لصقه في Claude والتعديل عليه حسب الذوق.

</div>

## License

[MIT](LICENSE)
