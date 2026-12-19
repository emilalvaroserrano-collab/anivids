import type {AliasOptions} from 'vite';

/**
 * Resolve Motion Canvas packages to their sources, so the editor builds from a
 * fresh clone without the gitignored lib/ output of `lerna run build`.
 */
export const sourceAliases: AliasOptions = [
  {
    find: '@motion-canvas/ffmpeg/lib/client',
    replacement: '@motion-canvas/ffmpeg/client',
  },
  {
    find: /^@motion-canvas\/2d(\/lib)?/,
    replacement: '@motion-canvas/2d/src/lib',
  },
  {
    find: /^@motion-canvas\/core\/lib\/(.*)$/,
    replacement: '@motion-canvas/core/src/$1',
  },
  {find: /^@motion-canvas\/core$/, replacement: '@motion-canvas/core/src'},
];
