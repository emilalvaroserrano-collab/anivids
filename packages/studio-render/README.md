# @studio/render

Headless rendering for the studio fork. Phase 0 holds the spike that proves the
render path; Phase 4 turns it into the `studio render` command.

## Spike

```bash
npm run spike -w packages/studio-render -- 1080x1920 30
npm run spike -w packages/studio-render -- 1920x1080 30
```

The spike starts Vite in-process with `spike/vite.config.ts`, opens the Motion
Canvas editor in headless Chromium, clicks **Render** with the FFmpeg exporter
selected, then runs `ffprobe` on `output/project.mp4`. It prints one JSON line:
output size, codec, frame count, wall time from the click to the finished file,
and render fps.

The project has two scenes: the upstream template example (2.9 s) and `busy` (10
s): 150 moving stroked circles, stroked text and a full-frame gradient. That
gives 388 frames at 30 fps.

Chromium comes from `STUDIO_CHROMIUM` if set, else from Playwright's
`chromium.executablePath()`. On a Mac, run `npx playwright install chromium`
once.

## Why the spike drives Chromium over raw CDP

The FFmpeg exporter uploads every frame as an HTTP POST of raw RGBA (8.3 MB at
1080p). Playwright enables the DevTools Network domain on every page and copies
each request body into its driver as base64. With Playwright driving the page, a
CPU profile of the Node process showed Playwright's client and Buffer
conversions taking most of the busy time. The run managed 3.6 fps.

`src/cdp.mjs` launches Chromium itself and enables only the Runtime and Page
domains, so frame uploads never cross the protocol. The same scene renders at
about 24 fps, 6.7 times faster.

## Baseline render speed

Measured on 2026-12-19 in a Linux cloud container (4 vCPU, 16 GB RAM, no GPU,
Chromium 1243 headless, software canvas), Node 22.23.5. Three runs each of the
388-frame spike project at 30 fps, libx264 with FFmpeg defaults.

| Preset       | Size (px)   | Render fps (median of 3) | Runs             | 60 s short (1,800 frames) |
| ------------ | ----------- | ------------------------ | ---------------- | ------------------------- |
| short / reel | 1080 × 1920 | 23.8                     | 21.5, 23.8, 24.2 | about 76 s                |
| long         | 1920 × 1080 | 24.7                     | 23.5, 24.7, 24.9 | about 73 s                |

Canvas readback (`getImageData`) took 2.6–3.1 s of each 16 s run. Apple Silicon
numbers are still to be measured on the target Mac.
