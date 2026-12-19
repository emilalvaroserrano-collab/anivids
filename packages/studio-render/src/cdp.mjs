// Minimal Chrome DevTools Protocol driver for headless rendering.
//
// Playwright enables the Network domain on every page and copies each request
// body to the driver as base64. The FFmpeg exporter POSTs one raw RGBA frame
// per request (8 MB at 1080p), so that copy dominated render time. This driver
// launches Chromium itself and only enables Runtime, so frame uploads never
// cross the protocol.
import {spawn} from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';

export async function launchChromium({executablePath, args = []} = {}) {
  const exe = executablePath ?? (await defaultExecutable());
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-chromium-'));
  const proc = spawn(
    exe,
    [
      '--headless',
      '--remote-debugging-port=0',
      `--user-data-dir=${profile}`,
      '--no-first-run',
      '--no-default-browser-check',
      '--disable-background-timer-throttling',
      '--disable-renderer-backgrounding',
      '--disable-backgrounding-occluded-windows',
      ...(process.getuid?.() === 0 ? ['--no-sandbox'] : []),
      ...args,
      'about:blank',
    ],
    {stdio: ['ignore', 'ignore', 'pipe']},
  );

  const wsUrl = await new Promise((resolve, reject) => {
    let log = '';
    const timer = setTimeout(
      () => reject(new Error(`Chromium did not start:\n${log}`)),
      30_000,
    );
    proc.stderr.on('data', chunk => {
      log += chunk;
      const match = log.match(/DevTools listening on (ws:\/\/\S+)/);
      if (match) {
        clearTimeout(timer);
        resolve(match[1]);
      }
    });
    proc.on('exit', code => {
      clearTimeout(timer);
      reject(new Error(`Chromium exited with ${code}:\n${log}`));
    });
  });

  const connection = await Connection.open(wsUrl);
  return {
    connection,
    async newPage() {
      const {targetId} = await connection.send('Target.createTarget', {
        url: 'about:blank',
      });
      const {sessionId} = await connection.send('Target.attachToTarget', {
        targetId,
        flatten: true,
      });
      return new Page(connection, sessionId);
    },
    async close() {
      connection.close();
      proc.kill('SIGTERM');
      await new Promise(resolve => proc.once('exit', resolve));
      // Chromium's helper processes can still be writing the profile for a
      // moment after the browser process exits.
      fs.rmSync(profile, {
        recursive: true,
        force: true,
        maxRetries: 10,
        retryDelay: 100,
      });
    },
  };
}

async function defaultExecutable() {
  if (process.env.STUDIO_CHROMIUM) return process.env.STUDIO_CHROMIUM;
  const {chromium} = await import('playwright');
  return chromium.executablePath();
}

class Connection {
  static open(url) {
    return new Promise((resolve, reject) => {
      const ws = new WebSocket(url);
      ws.addEventListener('open', () => resolve(new Connection(ws)));
      ws.addEventListener('error', () =>
        reject(new Error(`cannot connect to ${url}`)),
      );
    });
  }

  constructor(ws) {
    this.ws = ws;
    this.nextId = 1;
    this.pending = new Map();
    this.listeners = new Set();
    ws.addEventListener('message', event => {
      const message = JSON.parse(event.data);
      if (message.id !== undefined) {
        const call = this.pending.get(message.id);
        this.pending.delete(message.id);
        if (message.error) {
          call.reject(new Error(`${call.method}: ${message.error.message}`));
        } else {
          call.resolve(message.result);
        }
      } else {
        for (const listener of this.listeners) listener(message);
      }
    });
  }

  send(method, params = {}, sessionId) {
    const id = this.nextId++;
    this.ws.send(JSON.stringify({id, method, params, sessionId}));
    return new Promise((resolve, reject) =>
      this.pending.set(id, {resolve, reject, method}),
    );
  }

  close() {
    this.ws.close();
  }
}

export class Page {
  constructor(connection, sessionId) {
    this.connection = connection;
    this.sessionId = sessionId;
    this.errors = [];
    connection.listeners.add(({method, params, sessionId: from}) => {
      if (from !== sessionId) return;
      if (method === 'Runtime.exceptionThrown') {
        this.errors.push(
          params.exceptionDetails.exception?.description ??
            params.exceptionDetails.text,
        );
      } else if (
        method === 'Runtime.consoleAPICalled' &&
        params.type === 'error'
      ) {
        this.errors.push(
          params.args.map(a => a.value ?? a.description).join(' '),
        );
      }
    });
  }

  send(method, params) {
    return this.connection.send(method, params, this.sessionId);
  }

  async init() {
    await this.send('Runtime.enable');
    await this.send('Page.enable');
  }

  /** Run an expression in the page and return its (awaited) value. */
  async evaluate(expression) {
    const {result, exceptionDetails} = await this.send('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true,
    });
    if (exceptionDetails) {
      throw new Error(
        exceptionDetails.exception?.description ?? exceptionDetails.text,
      );
    }
    return result.value;
  }

  /** Navigate and resolve once the new document has fired `load`. */
  async goto(url) {
    const loaded = new Promise(resolve => {
      const listener = ({method, sessionId}) => {
        if (sessionId === this.sessionId && method === 'Page.loadEventFired') {
          this.connection.listeners.delete(listener);
          resolve();
        }
      };
      this.connection.listeners.add(listener);
    });
    const {errorText} = await this.send('Page.navigate', {url});
    if (errorText) throw new Error(`navigation to ${url} failed: ${errorText}`);
    await loaded;
  }

  /** Resolve once `predicate` (a JS expression) is truthy in the page. */
  waitFor(predicate, timeoutMs = 30_000) {
    return this.evaluate(`new Promise((resolve, reject) => {
      const deadline = performance.now() + ${timeoutMs};
      const tick = () => {
        let ok = false;
        try { ok = Boolean(${predicate}); } catch {}
        if (ok) return resolve(true);
        if (performance.now() > deadline) return reject(new Error('timed out waiting for: ' + ${JSON.stringify(predicate)}));
        setTimeout(tick, 50);
      };
      tick();
    })`);
  }
}
