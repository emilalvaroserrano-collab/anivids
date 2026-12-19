// Phase 0 spike: render the spike project headless to MP4 and report speed.
//
//   node spike/render.mjs [WIDTHxHEIGHT] [FPS]
//
// Starts Vite in-process, drives the Motion Canvas editor in headless
// Chromium, clicks Render with the FFmpeg exporter selected, then probes the
// output with ffprobe. Prints one JSON line with the measurements.
import {execFileSync} from 'node:child_process';
import * as fs from 'node:fs';
import * as path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createServer} from 'vite';
import {launchChromium} from '../src/cdp.mjs';

const Root = path.dirname(fileURLToPath(import.meta.url));
const [sizeArg = '1920x1080', fpsArg = '30'] = process.argv.slice(2);
const [width, height] = sizeArg.split('x').map(Number);
const fps = Number(fpsArg);
if (!width || !height || !fps) {
  console.error('usage: render.mjs WIDTHxHEIGHT FPS');
  process.exit(2);
}

const output = path.resolve(Root, '../output');
const video = path.join(output, 'project.mp4');
fs.rmSync(video, {force: true});

// The editor reads exporter, size and fps from project.meta.
fs.writeFileSync(
  path.join(Root, 'src/project.meta'),
  JSON.stringify(
    {
      version: 1,
      shared: {
        background: 'rgb(20,20,20)',
        range: [0, null],
        size: {x: width, y: height},
        audioOffset: 0,
      },
      preview: {fps, resolutionScale: 0.25},
      rendering: {
        fps,
        resolutionScale: 1,
        colorSpace: 'srgb',
        exporter: {
          name: '@motion-canvas/ffmpeg',
          options: {
            fastStart: true,
            includeAudio: false,
            audioSampleRate: 48000,
          },
        },
      },
    },
    null,
    2,
  ),
);

const server = await createServer({
  root: Root,
  configFile: path.join(Root, 'vite.config.ts'),
  logLevel: 'warn',
}).then(s => s.listen());
const browser = await launchChromium({
  args: (process.env.STUDIO_CHROMIUM_ARGS ?? '').split(' ').filter(Boolean),
});

try {
  const page = await browser.newPage();
  await page.init();
  // Time the canvas readback that every exported frame pays for.
  await page.send('Page.addScriptToEvaluateOnNewDocument', {
    source: `(() => {
      const get = CanvasRenderingContext2D.prototype.getImageData;
      window.__readbackMs = 0;
      CanvasRenderingContext2D.prototype.getImageData = function (...args) {
        const t = performance.now();
        const result = get.apply(this, args);
        window.__readbackMs += performance.now() - t;
        return result;
      };
    })()`,
  });
  await page.send('Emulation.setDeviceMetricsOverride', {
    width: 1280,
    height: 720,
    deviceScaleFactor: 1,
    mobile: false,
  });

  await page.goto(`http://localhost:${server.config.server.port}`);
  await page.waitFor(`document.querySelector('main')`);
  await page.evaluate('document.fonts.ready.then(() => true)');

  const started = performance.now();
  await page.evaluate(`document.querySelector('#render').click()`);
  await page.waitFor(
    `document.querySelector('#render[data-rendering="true"]')`,
  );
  await page.waitFor(
    `document.querySelector('#render:not([data-rendering="true"])')`,
    30 * 60_000,
  );
  const seconds = (performance.now() - started) / 1000;
  const readbackS = (await page.evaluate('window.__readbackMs')) / 1000;
  const errors = page.errors;

  if (!fs.existsSync(video)) {
    throw new Error(`no video written; page errors: ${errors.join(' | ')}`);
  }
  const probe = JSON.parse(
    execFileSync('ffprobe', [
      '-v',
      'error',
      '-count_frames',
      '-select_streams',
      'v:0',
      '-show_entries',
      'stream=codec_name,width,height,r_frame_rate,nb_read_frames,pix_fmt:format=duration',
      '-of',
      'json',
      video,
    ]).toString(),
  );
  const stream = probe.streams[0];
  const frames = Number(stream.nb_read_frames);
  console.log(
    JSON.stringify({
      size: `${stream.width}x${stream.height}`,
      codec: stream.codec_name,
      pixFmt: stream.pix_fmt,
      fps: stream.r_frame_rate,
      frames,
      durationS: Number(probe.format.duration),
      wallS: Number(seconds.toFixed(2)),
      renderFps: Number((frames / seconds).toFixed(2)),
      readbackS: Number(readbackS.toFixed(2)),
      chromiumArgs: process.env.STUDIO_CHROMIUM_ARGS ?? '',
      pageErrors: errors,
    }),
  );
} finally {
  await browser.close();
  await server.close();
}
