import markdown from '@motion-canvas/internal/vite/markdown-literals';
import preact from '@preact/preset-vite';
import * as path from 'path';
import {defineConfig} from 'vite';
import ffmpeg from '../../ffmpeg/server';
import motionCanvas from '../../vite-plugin/src/main';

// The demo project opened in the studio editor (@studio/ui) instead of the
// stock Motion Canvas UI. Paths resolve to in-repo sources, as in
// packages/template.
export default defineConfig({
  root: __dirname,
  resolve: {
    alias: [
      {
        find: '@motion-canvas/ffmpeg/lib/client',
        replacement: '@motion-canvas/ffmpeg/client',
      },
      {
        find: /@motion-canvas\/2d(\/lib)?$/,
        replacement: '@motion-canvas/2d/src/lib',
      },
      {find: '@motion-canvas/core', replacement: '@motion-canvas/core/src'},
    ],
  },
  plugins: [
    markdown(),
    preact({include: [/packages\/studio-ui\/src\/(.*)\.tsx?$/]}),
    motionCanvas({
      project: path.resolve(__dirname, 'src/project.ts'),
      output: path.resolve(__dirname, '../output'),
      editor: '@studio/ui',
    }),
    ffmpeg(),
  ],
});
