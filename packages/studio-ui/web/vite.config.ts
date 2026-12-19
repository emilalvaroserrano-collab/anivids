import markdown from '@motion-canvas/internal/vite/markdown-literals';
import preact from '@preact/preset-vite';
import * as path from 'path';
import {defineConfig} from 'vite';
import motionCanvas from '../../vite-plugin/src/main';
import {sourceAliases} from '../vite/aliases';
import studioWebExport from '../vite/web-export';

// Static build of the studio editor for hosts without a Node server, such as
// Vercel. Exports use WebCodecs in the browser instead of FFmpeg.
export default defineConfig({
  root: __dirname,
  base: './',
  resolve: {alias: sourceAliases},
  plugins: [
    markdown(),
    preact({include: [/packages\/studio-ui\/src\/(.*)\.tsx?$/]}),
    motionCanvas({
      project: path.resolve(__dirname, '../demo/src/project.ts'),
      editor: '@studio/ui',
      buildForEditor: true,
    }),
    studioWebExport(),
  ],
  build: {
    outDir: path.resolve(__dirname, '../dist'),
    emptyOutDir: true,
    rollupOptions: {
      input: {index: path.resolve(__dirname, 'index.html')},
      output: {
        // The Motion Canvas plugin keys its project entry by file path, which
        // Rollup will not use as a file name.
        entryFileNames: chunk =>
          chunk.name.includes('/') ? 'project-[hash].js' : '[name]-[hash].js',
      },
    },
  },
});
