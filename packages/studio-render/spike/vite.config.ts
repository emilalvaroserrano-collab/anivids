import markdown from '@motion-canvas/internal/vite/markdown-literals';
import preact from '@preact/preset-vite';
import * as path from 'path';
import {defineConfig} from 'vite';
import ffmpeg from '../../ffmpeg/server';
import motionCanvas from '../../vite-plugin/src/main';

// Mirrors packages/template/vite.config.ts so the spike runs against the
// in-repo sources, plus the FFmpeg exporter.
export default defineConfig({
  resolve: {
    alias: [
      {
        find: '@motion-canvas/ui',
        replacement: '@motion-canvas/ui/src/main.tsx',
      },
      {
        find: '@motion-canvas/2d/editor',
        replacement: '@motion-canvas/2d/src/editor',
      },
      {
        find: '@motion-canvas/ffmpeg/lib/client',
        replacement: '@motion-canvas/ffmpeg/client',
      },
      {
        find: /@motion-canvas\/2d(\/lib)?/,
        replacement: '@motion-canvas/2d/src/lib',
      },
      {find: '@motion-canvas/core', replacement: '@motion-canvas/core/src'},
    ],
  },
  plugins: [
    markdown(),
    preact({
      include: [
        /packages\/ui\/src\/(.*)\.tsx?$/,
        /packages\/2d\/src\/editor\/(.*)\.tsx?$/,
      ],
    }),
    motionCanvas({
      project: path.resolve(__dirname, 'src/project.ts'),
      output: path.resolve(__dirname, '../output'),
    }),
    ffmpeg(),
  ],
});
