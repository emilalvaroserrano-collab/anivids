import {execFileSync} from 'node:child_process';
import * as fs from 'node:fs';
import * as path from 'node:path';
import {fileURLToPath} from 'node:url';
import {Browser, Page, chromium} from 'playwright';
import {ViteDevServer, createServer} from 'vite';
import {afterAll, beforeAll, describe, expect, test} from 'vitest';
// eslint-disable-next-line @typescript-eslint/ban-ts-comment
// @ts-ignore: plain ES module without types
import {launchChromium} from '../../studio-render/src/cdp.mjs';
import fixture from '../demo/src/timeline.json';

/** Retry `read` until `check` passes or the timeout ends; vitest 0.34 has no expect.poll. */
async function poll<T>(
  read: () => Promise<T>,
  check: (value: T) => void,
  timeoutMs = 10_000,
) {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const value = await read();
    try {
      check(value);
      return value;
    } catch (error) {
      if (Date.now() > deadline) throw error;
      await new Promise(resolve => setTimeout(resolve, 100));
    }
  }
}

const Root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUTPUT = path.join(Root, 'output/project.mp4');

describe('studio editor', () => {
  let server: ViteDevServer;
  let browser: Browser;
  let page: Page;
  let url: string;
  const errors: string[] = [];

  beforeAll(async () => {
    server = await createServer({
      configFile: path.join(Root, 'demo/vite.config.ts'),
      logLevel: 'error',
    }).then(s => s.listen());
    url = `http://localhost:${server.config.server.port}`;
    browser = await chromium.launch();
    page = await browser.newPage({viewport: {width: 2000, height: 1125}});
    page.on('pageerror', e => errors.push(String(e)));
    page.on('console', m => m.type() === 'error' && errors.push(m.text()));
    await page.goto(url);
    await page.waitForSelector('.dope-sheet .ruler-svg');
  });

  afterAll(async () => {
    await browser?.close();
    await server?.close();
  });

  const frame = async () =>
    Number(
      (await page.locator('.timecode').textContent())?.match(
        /frame (\d+)/,
      )?.[1],
    );
  const pill = () => page.locator('.status-pill').textContent();

  /** Client x of a time on the ruler, from the ruler's own geometry. */
  const rulerX = async (seconds: number) => {
    const ruler = page.locator('.dope-ruler-row .dope-lane');
    const box = (await ruler.boundingBox())!;
    const svgWidth = await page
      .locator('.ruler-svg')
      .evaluate(svg => svg.getBoundingClientRect().width);
    const pps = (svgWidth - 28) / fixture.duration;
    return {x: box.x + 14 + seconds * pps, y: box.y + 20, pps};
  };

  test('loads the demo with its timeline and draws frames', async () => {
    expect(await pill()).toContain(`${fixture.words.length} words`);
    const distinct = await page.locator('.stage-canvas').evaluate(node => {
      const canvas = node as HTMLCanvasElement;
      const data = canvas
        .getContext('2d')!
        .getImageData(0, 0, canvas.width, canvas.height).data;
      const colours = new Set<number>();
      for (let i = 0; i < data.length; i += 4 * 97) {
        colours.add((data[i] << 16) | (data[i + 1] << 8) | data[i + 2]);
      }
      return colours.size;
    });
    expect(distinct).toBeGreaterThan(50);
    expect(errors).toEqual([]);
  });

  test('clicking the ruler seeks the player', async () => {
    const {x, y} = await rulerX(5);
    await page.mouse.click(x, y);
    await poll(frame, value => expect(value).toBeGreaterThanOrEqual(149));
    expect(await frame()).toBeLessThanOrEqual(151);
  });

  test('play advances frames and pause stops them', async () => {
    const before = await frame();
    await page.locator('.dope-tools button').first().click();
    await page.waitForTimeout(700);
    await page.locator('.dope-tools button').first().click();
    const after = await frame();
    expect(after).toBeGreaterThan(before + 5);
    await page.waitForTimeout(300);
    expect(await frame()).toBe(after);
  });

  test('caption controls reach the scene and the dope sheet', async () => {
    await page.locator('#section-captions select').selectOption('boxed');
    await poll(
      () =>
        page.locator('.dope-label-text', {hasText: 'Captions'}).textContent(),
      value => expect(value).toBe('Captions · boxed'),
    );
    const slider = page.locator('#section-captions input[type=range]');
    await slider.fill('1');
    await poll(
      () => page.locator('#section-captions .hint').textContent(),
      value => expect(value).toBe(`${fixture.words.length} caption pages`),
    );
    await slider.fill('3');
  });

  test('dragging a pose key and pressing K record edits; reset undoes them', async () => {
    const key = page
      .locator('.dope-row', {hasText: 'Pose · hand height'})
      .locator('.key')
      .nth(3);
    const box = (await key.boundingBox())!;
    const {pps} = await rulerX(0);
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(
      box.x + box.width / 2 + pps * 0.5,
      box.y + box.height / 2,
      {steps: 5},
    );
    await page.mouse.up();
    await poll(pill, value => expect(value).toBe('1 unsaved key edit'));
    const moved = (await key.boundingBox())!;
    expect(moved.x - box.x).toBeGreaterThan(pps * 0.4);

    await page.locator('.pose-chip', {hasText: 'cheer'}).click();
    await page.locator('body').click({position: {x: 1000, y: 10}});
    await page.keyboard.press('k');
    await poll(pill, value => expect(value).toBe('2 unsaved key edits'));
    expect(
      await page
        .locator('.dope-row', {hasText: 'host'})
        .first()
        .locator('.key')
        .count(),
    ).toBe(fixture.actions.length + 1);

    await page.getByRole('button', {name: 'Reset Key Edits'}).click();
    await poll(pill, value => expect(value).toContain('words'));
  });

  test('the script tab lists words and seeks to a clicked word', async () => {
    await page.getByRole('tab', {name: 'Script'}).click();
    const word = fixture.words[10];
    await page.locator('.script-word', {hasText: word.text}).first().click();
    await poll(frame, value =>
      expect(value).toBe(Math.round(word.start * fixture.fps)),
    );
    await page.getByRole('tab', {name: 'Scene Tree'}).click();
  });

  test(
    'Render / Export writes an MP4 of the whole episode',
    async () => {
      // Rendered over raw CDP: Playwright copies every uploaded frame, which
      // makes renders several times slower (see studio-render/README.md).
      fs.rmSync(OUTPUT, {force: true});
      const chrome = await launchChromium();
      try {
        const tab = await chrome.newPage();
        await tab.init();
        await tab.goto(url);
        await tab.waitFor(`document.querySelector('.primary-button')`);
        await tab.evaluate(`document.querySelector('.primary-button').click()`);
        await tab.waitFor(
          `document.querySelector('.primary-button').textContent.includes('Rendering')`,
        );
        await tab.waitFor(
          `document.querySelector('.render-message')?.textContent === 'Render finished'`,
          5 * 60_000,
        );
      } finally {
        await chrome.close();
      }
      const probe = JSON.parse(
        execFileSync('ffprobe', [
          '-v',
          'error',
          '-count_frames',
          '-select_streams',
          'v:0',
          '-show_entries',
          'stream=width,height,nb_read_frames',
          '-of',
          'json',
          OUTPUT,
        ]).toString(),
      ).streams[0];
      expect(probe.width).toBe(1920);
      expect(probe.height).toBe(1080);
      expect(
        Math.abs(probe.nb_read_frames - fixture.duration * fixture.fps),
      ).toBeLessThanOrEqual(2);
    },
    6 * 60_000,
  );
});
