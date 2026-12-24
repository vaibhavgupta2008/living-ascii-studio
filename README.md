<div align="center">

# ✨ Living ASCII Studio

### Turn **any photo or video** into a living, interactive ASCII art wallpaper — right in your browser.

No install. No build step. No Python required. **Just drop a file and watch it come alive at 60 FPS.**

<p>
  <a href="https://vaibhavgupta2008.github.io/living-ascii-studio/"><img src="https://img.shields.io/badge/LIVE_DEMO-TRY_IT_NOW-ffffff?style=for-the-badge&logo=googlechrome&logoColor=000000" alt="Live Demo" /></a>
  <a href="https://github.com/vaibhavgupta2008/living-ascii-studio/stargazers"><img src="https://img.shields.io/github/stars/vaibhavgupta2008/living-ascii-studio?style=for-the-badge&color=111111" alt="GitHub Stars" /></a>
  <a href="https://github.com/vaibhavgupta2008/living-ascii-studio/blob/main/LICENSE"><img src="https://img.shields.io/badge/LICENSE-MIT-111111?style=for-the-badge" alt="MIT License" /></a>
</p>

<p>
  <img src="https://img.shields.io/badge/HTML5-Canvas-0d1117?style=flat-square&logo=html5" alt="HTML5 Canvas" />
  <img src="https://img.shields.io/badge/JavaScript-Zero_Dependencies-0d1117?style=flat-square&logo=javascript" alt="Zero Dependencies" />
  <img src="https://img.shields.io/badge/Mode-Photo_%2B_Live_Video-0d1117?style=flat-square" alt="Photo and Video" />
  <img src="https://img.shields.io/badge/Works-Offline_&_Mobile-0d1117?style=flat-square" alt="Offline and Mobile" />
</p>

<p>
  <img src="assets/hero.jpg" alt="Living ASCII Studio Hero Banner" width="100%" />
</p>

</div>

---

## 🎨 Color Themes Preview

<p align="center">
  <img src="assets/themes.jpg" alt="Living ASCII Studio color themes: Silver, Original RGB, Matrix, Amber" width="100%" />
</p>
<p align="center"><em>Concept showcase of Silver, Original RGB, Matrix, and Amber themes.</em></p>

---

## 🔥 Why People Love It

Most ASCII generators just spit out static text. **Living ASCII Studio** turns your images and videos into **cinematic, interactive digital artwork** powered by pure HTML5 Canvas & typed arrays:

- **Instant Reveal Animation** — Falling ASCII characters materialize your portrait top-to-bottom.
- **Custom Photo & Real-Time Video** — Drop any photo or video onto the screen and watch it render live in ASCII at 60 FPS.
- **Interactive Physics** — Move your cursor to part & swirl characters; click anywhere to send glowing ripple waves.
- **100% Client-Side & Private** — Your photos and videos **never leave your device**. Zero uploads, zero servers, works straight from `file://`.

---

## ✨ Features

| Feature | Details |
|---|---|
| **Custom Photo Mode** | `JPG`, `PNG`, `WebP`, `GIF`, `BMP`, `SVG` — auto aspect-ratio framing & falling intro reveal |
| **Live Video Mode** | `MP4`, `WebM`, `MOV` — play/pause, seek timeline, loop, mute/unmute, `0.5×–2×` speed |
| **Drag & Drop Anywhere** | Drop any image or video anywhere on the page for instant conversion |
| **5 Color Themes** | `Silver`, `Original` (true 4096-color RGB), `Matrix`, `Cyber`, `Amber` |
| **4 ASCII Styles** | `Classic`, `Minimal`, `Dense`, `Blocks` (` ░▒▓█`) |
| **Live Controls** | `Detail`, `Brightness`, `Contrast`, `Black Cutoff`, `Glow`, `Invert`, `Zoom`, `Soft Motion` |
| **One-Click Exports** | `Save PNG` snapshot & `Export Data JS` to bake your own permanent default portrait |
| **Default Portrait Included** | Ships with an animated living portrait with flowing hair, blinking & cursor gaze tracking |
| **Reset Anytime** | Jump back to the default portrait or default settings in one click |

---

## 🚀 Quick Start

### Option 1: Try Online (Instant)
Open the **[Live Demo](https://vaibhavgupta2008.github.io/living-ascii-studio/)** and click **`Custom Media`** or drag & drop any photo/video.

### Option 2: Download & Open Locally
1. Click **Code → Download ZIP** and extract the folder.
2. Double-click **`index.html`** in any modern browser.
   *(Works completely offline — no Live Server or build tools needed!)*

### Option 3: Clone with Git
```bash
git clone https://github.com/vaibhavgupta2008/living-ascii-studio.git
cd living-ascii-studio
```
Then open `index.html` directly (or launch with VS Code Live Server).

---

## ⌨️ Keyboard Shortcuts

| Key | Action |
|---|---|
| `U` or `M` | Open / close the ASCII Studio panel |
| `Esc` | Close the panel |
| `R` | Replay the falling ASCII intro animation |
| `Space` | Play / pause (in video mode) |
| `Double-click` | Play / pause video on canvas |

---

## 🎨 Set Your Own Permanent Default Photo

### No Python Needed (Recommended)
1. Open `index.html` and upload your photo.
2. Dial in your **Detail**, **Brightness**, **Contrast**, **Black Cutoff**, and **ASCII Style**.
3. Click **`Export Data JS`** to download `portrait-data.js`.
4. Replace the existing `portrait-data.js` in the project folder with your downloaded file.

### Optional Python CLI
```bash
python -m pip install Pillow numpy
python tools/build_portrait_data.py --input path/to/photo.jpg --output portrait-data.js
```

Available flags: `--cols` (default `180`), `--threshold` (default `14`), `--contrast` (default `1.0`), `--brightness` (default `0`), `--invert`, `--ramp`.

---

## 📁 Project Structure

```text
living-ascii-studio/
├── index.html                  # Full-screen canvas & ASCII Studio drawer UI
├── styles.css                  # Responsive frosted-glass styling
├── wallpaper.js                # 60 FPS animation engine, photo/video converter & controls
├── portrait-data.js            # Bundled default ASCII portrait data
├── tools/
│   └── build_portrait_data.py  # Optional Python CLI generator
├── LICENSE                     # MIT License
└── README.md
```

---

## 🛠️ Tech Stack

- **HTML5 Canvas API** & **Vanilla JavaScript (ES6+)**
- **Typed Arrays** & **4096-color linked-list bucketing** for zero-GC 60 FPS performance
- **CSS3** frosted-glass responsive UI
- **Optional Python 3** (`Pillow`, `NumPy`) for CLI portrait generation

---

## 👨‍💻 Author & Credits

**Created & Maintained by [Vaibhav Gupta (@vaibhavgupta2008)](https://github.com/vaibhavgupta2008)**

[![GitHub Profile](https://img.shields.io/badge/GitHub-vaibhavgupta2008-181717?style=for-the-badge&logo=github)](https://github.com/vaibhavgupta2008)

*Enhanced with the in-browser Custom Photo & Live Video ASCII Studio, drag-and-drop workflow, color themes, PNG snapshot export, and `portrait-data.js` builder.*

> If you enjoy this project or build something cool with it, feel free to leave a ⭐ **Star** on the repo and share your ASCII creations!

---

## 📜 License

Licensed under the [MIT License](LICENSE) — free to use, remix, and share with credit.
