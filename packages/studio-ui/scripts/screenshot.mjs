// Open the demo in the studio editor and save a screenshot.
//
//   node scripts/screenshot.mjs out.png [width] [height] [seconds] [page|canvas]
//
// Starts the demo's Vite server in-process, loads the editor in headless
// Chromium, seeks to `seconds` and captures the page. Page errors fail the run.
import * as path from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright';
import {createServer} from 'vite';

const Root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const [
  out = 'studio.png',
  width = '2000',
  height = '1125',
  seconds = '6.2',
  target = 'page',
] = process.argv.slice(2);

const server = await createServer({
  configFile: path.join(Root, 'demo/vite.config.ts'),
  logLevel: 'warn',
}).then(s => s.listen());
const browser = await chromium.launch();
try {
  const page = await browser.newPage({
    viewport: {width: Number(width), height: Number(height)},
  });
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => m.type() === 'error' && errors.push(m.text()));
  await page.goto(`http://localhost:${server.config.server.port}`);
  await page.waitForSelector('.dope-sheet');
  await page.evaluate(() => document.fonts.ready);
  // Seek by clicking the ruler at the wanted time.
  const ruler = page.locator('.dope-ruler-row .dope-lane');
  const box = await ruler.boundingBox();
  const pps = await page.evaluate(() => {
    const svg = document.querySelector('.ruler-svg');
    return svg ? svg.getBoundingClientRect().width : 0;
  });
  const duration = await page.evaluate(
    () => document.querySelector('.timecode')?.textContent ?? '',
  );
  await page.mouse.click(
    box.x + 14 + Number(seconds) * ((pps - 28) / parseDuration(duration)),
    box.y + 20,
  );
  await page.waitForTimeout(800);
  if (target === 'canvas') {
    await page.locator('.stage-canvas').screenshot({path: out});
  } else {
    await page.screenshot({path: out});
  }
  console.log(JSON.stringify({out, errors}));
  if (errors.length) process.exitCode = 1;
} finally {
  await browser.close();
  await server.close();
}

function parseDuration(text) {
  const match = text.match(/\/\s*(\d+):(\d+):(\d+)/);
  return match
    ? Number(match[1]) * 60 + Number(match[2]) + Number(match[3]) / 30
    : 1;
}
