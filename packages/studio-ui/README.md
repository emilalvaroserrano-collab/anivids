# @studio/ui

The studio editor: a Motion Canvas editor package that replaces the stock UI
with an episode-centred layout: scene tree, live preview, animation tools and a
dope sheet built from `timeline.json`.

![The studio editor at 6 s into the demo episode](docs/editor.png)

## Run the demo

```bash
npm run demo -w packages/studio-ui
```

Then open the URL Vite prints. The demo plays a 13.7 s episode, "Why the sky is
blue", from `demo/src/timeline.json`. Its word times are hand-made, so it has no
narration audio.

To use the editor in another project, pass it to the Vite plugin and hand the
timeline to the project as a variable:

```ts
motionCanvas({project: './src/project.ts', editor: '@studio/ui'});
makeProject({scenes: [episode], variables: {timeline}});
```

## Deploy to Vercel

The repository root has a `vercel.json`, so importing the repository in Vercel
needs no settings. Vercel runs:

| Step    | Command                                                      |
| ------- | ------------------------------------------------------------ |
| Install | `npm ci`                                                     |
| Build   | `npm run build -w packages/studio-ui` (`web/vite.config.ts`) |
| Output  | `packages/studio-ui/dist`, about 1.5 MB of static files      |

Node 22 comes from `engines` in the root `package.json`. The build resolves
every Motion Canvas package to its sources, so it needs no `lerna run build`
first.

A deployed editor has no dev server, so **Render / Export** encodes the video in
the browser with WebCodecs and downloads an MP4: H.264, or VP9 / AV1 where H.264
encoding is missing. It works in Chrome, Edge and Safari; Firefox builds without
WebCodecs video encoding show a message instead. In-browser exports have no
audio. Locally, `npm run demo` keeps using the FFmpeg exporter.

To try the production build locally: `npm run build -w packages/studio-ui`, then
`npm run preview -w packages/studio-ui`.

## What each part does

| Area                       | Behaviour                                                                                                                                                                                                                                                                                                                                |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Top bar                    | Episode title, timeline status (word count, or the number of unsaved key edits), workspace tabs that filter the tools panel, and **Render / Export**. That button runs the project's exporter (FFmpeg MP4 in the demo) and shows progress.                                                                                               |
| Tool rail                  | Jumps to a tools section, selects the episode root, or toggles safe zones.                                                                                                                                                                                                                                                               |
| Episode Editor & Hierarchy | Scene tree (cast, scenes with their cues and SFX, narration, music) with a properties list for the selection. The Script tab shows each scene's words; clicking a word seeks to it. Buttons insert a pose key at the playhead, delete the selected key, or reset key edits.                                                              |
| Preview                    | The real Motion Canvas player stage, scaled to fit, with action-safe and title-safe frames, a thirds grid and a mirror toggle.                                                                                                                                                                                                           |
| Animation Tools            | Rig blend time, mirror and the 27-pose library; interpolation (ease in/out, linear, step); expression override and lip sync; caption style and max words per page; audio and output summaries. Every control reaches the scene as a project variable and re-runs it to the current frame.                                                |
| Dope Sheet & Graph Editor  | Ruler with scrubbing; pose keys you can drag to retime; the near hand's height plotted with the same evaluator the scene uses; expression keys; mouth-open spans from word times; narration words; caption pages; cues; SFX; scenes; and the music ducking shape. Ctrl + wheel zooms. The download button writes the captions as `.srt`. |

Key edits live in the editor until Phase 5 writes them back to `episode.yaml`.

Shortcuts: Space plays and pauses, ← and → step one frame, K inserts the
selected pose at the playhead, Delete removes the selected key.

## Where the design's 3D panels went

The reference design is a 3D animation suite. This studio draws 2D scenes in
code, so its 3D-only parts map to studio features instead:

| Design                                          | Studio                                                         |
| ----------------------------------------------- | -------------------------------------------------------------- |
| Modeling, Mesh / Geometry, Materials, Lighting  | Not applicable; scenes are code                                |
| Rigging & IK / FK, Pose Library, Mirror Rig     | Rig & Poses: blend time, mirror, 27 poses from Stickman Studio |
| Keyframe Graph & Curves                         | Keyframe Curves plus the pose curve in the dope sheet          |
| Facial Mocap / Blendshapes, Eye Tracking        | Face & Lip Sync: 18 expressions, mouth from word times         |
| Physics & Cloth Sim                             | Captions: style, words per page, safe zones                    |
| Render & Output (Cycles, samples)               | Render & Output: preset, fps, exporter, loudness target        |
| Onion skinning, AI Assist, Share, Send to Cloud | Left out for now                                               |

## Tests

```bash
npm test -w packages/studio-ui           # unit: paging, SRT, ruler, curves
npm run test:e2e -w packages/studio-ui   # editor and static build in Chromium
```

The e2e suite starts the demo, then checks frame drawing, seeking, playback,
caption controls, key dragging, K-to-key, reset and script seeking. It also
renders the episode to MP4 and checks its size and frame count. A second suite
builds the static site, serves it without a dev server and checks that the
in-browser export downloads a 1920 × 1080 MP4 with every frame.

`npm run screenshot -w packages/studio-ui -- out.png 2000 1125 6.1` saves a
screenshot at a given time; add `canvas` to capture only the preview.
