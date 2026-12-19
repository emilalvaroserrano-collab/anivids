/**
 * True when the editor runs on the Vite dev server, which hosts the FFmpeg
 * exporter. A static deployment has no server, so it exports in the browser.
 */
export function hasLocalServer() {
  return Boolean(import.meta.hot);
}
