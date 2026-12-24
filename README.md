# MotionField Studio

A Higgsfield-inspired AI Cinema & Image-to-Video Studio for turning images and ideas into playable, downloadable videos.

## Features
- **Image to Video:** Upload a start frame (and optional end frame to morph between), click anywhere on the monitor to aim the camera focal point, pick from **14 cinema camera rigs** (`Dolly In`, `Pull Back`, `Crash Zoom`, `Orbit Left/Right`, `Pan`, `Tilt`, `Crane Reveal`, `Handheld`, `Dutch Roll`, `FPV Drift`, `Whip Pan`, `Breathe`), apply **8 film looks**, lens/atmosphere FX (`2.39:1` letterbox, film grain, vignette, light leak, rain, embers), optional title overlay, and ambient audio.
- **Text to Video:** Turn ideas and scripts into kinetic animated backdrop videos with styled title overlays.
- **Cinema Studio (Multi-Shot Sequencer):** Build sequences of up to 6 shots with `Crossfade`, `Dip to Black`, `Whip Cut`, or `Hard Cut` transitions and export the entire timeline as one continuous video.
- **Real Video Export (No API Key Needed):** Uses Canvas + `MediaRecorder` directly in the browser to export real downloadable `.webm` or `.mp4` videos.
- **Optional Cloud AI Video Models:** Includes a zero-dependency Node.js proxy (`server.mjs`) wired to Google Gemini **Veo** (`GEMINI_API_KEY`) and **fal.ai** (`FAL_KEY` for Kling, Seedance, Wan).

## Running on Your PC

```bash
git clone https://github.com/Andre0307J/motionfield-studio.git
cd motionfield-studio
node server.mjs
```

Then open `http://localhost:4173` in your browser.

### Optional: Enable Cloud AI Video Models (`.env`)

1. Open `.env.example` and paste your `GEMINI_API_KEY` (for **Veo**) and/or `FAL_KEY` (for **Kling**, **Seedance**, **Wan**).
2. Rename `.env.example` to `.env` (or copy it: `cp .env.example .env`).
3. Start the server normally with `node server.mjs` — it automatically checks for `.env` and loads any configured keys on startup.

You can also click **Models** inside the app to supply keys for the current browser session without creating a `.env` file.

> `.env` is excluded by `.gitignore` and blocked from being served over HTTP, so your API keys stay private.
