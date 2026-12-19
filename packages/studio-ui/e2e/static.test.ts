import {execFileSync} from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import {fileURLToPath} from 'node:url';
import {Browser, chromium} from 'playwright';
import {PreviewServer, build, preview} from 'vite';
import {afterAll, beforeAll, describe, expect, test} from 'vitest';
import fixture from '../demo/src/timeline.json';

const Root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CONFIG = path.join(Root, 'web/vite.config.ts');

/**
 * The deployed editor: the static build served as plain files, with no Vite
 * dev server, the way Vercel hosts it.
 */
describe('static build', () => {
  let server: PreviewServer;
  let browser: Browser;

  beforeAll(async () => {
    await build({configFile: CONFIG, logLevel: 'error'});
    server = await preview({
      configFile: CONFIG,
      logLevel: 'error',
      preview: {port: 0, strictPort: false},
    });
    browser = await chromium.launch();
  });

  afterAll(async () => {
    await browser?.close();
    await new Promise<void>(resolve =>
      server?.httpServer.close(() => resolve()),
    );
  });

  test(
    'loads without errors and exports an MP4 in the browser',
    async () => {
      const page = await browser.newPage({
        viewport: {width: 1600, height: 900},
      });
      const errors: string[] = [];
      page.on('pageerror', e => errors.push(String(e)));
      page.on('console', m => m.type() === 'error' && errors.push(m.text()));

      await page.goto(server.resolvedUrls!.local[0]);
      await page.waitForSelector('.dope-sheet .ruler-svg');
      expect(await page.locator('#section-output').textContent()).toContain(
        'In browser (WebCodecs)',
      );

      const download = page.waitForEvent('download', {timeout: 5 * 60_000});
      await page.getByRole('button', {name: 'Render / Export'}).click();
      const file = await download;
      expect(file.suggestedFilename()).toBe('why-the-sky-is-blue.mp4');
      const saved = path.join(
        fs.mkdtempSync(path.join(os.tmpdir(), 'studio-')),
        'out.mp4',
      );
      await file.saveAs(saved);

      await page.waitForSelector('.render-message');
      expect(await page.locator('.render-message').textContent()).toMatch(
        /^Downloaded why-the-sky-is-blue\.mp4 \((H\.264|VP9|AV1), [\d.]+ MB\)$/,
      );

      const probe = JSON.parse(
        execFileSync('ffprobe', [
          '-v',
          'error',
          '-count_frames',
          '-select_streams',
          'v:0',
          '-show_entries',
          'stream=codec_name,width,height,nb_read_frames',
          '-of',
          'json',
          saved,
        ]).toString(),
      ).streams[0];
      expect(['h264', 'vp9', 'av1']).toContain(probe.codec_name);
      expect(probe.width).toBe(1920);
      expect(probe.height).toBe(1080);
      expect(Number(probe.nb_read_frames)).toBe(
        Math.ceil(fixture.duration * fixture.fps),
      );
      expect(errors).toEqual([]);
    },
    6 * 60_000,
  );
});
