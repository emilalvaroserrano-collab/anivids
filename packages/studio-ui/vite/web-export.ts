import {PLUGIN_OPTIONS, type Plugin} from '../../vite-plugin/src/plugins';

/**
 * Vite plugin that adds the in-browser WebCodecs exporter to every project,
 * the same way the Motion Canvas FFmpeg package adds its exporter.
 */
export default function studioWebExport(): Plugin {
  return {
    name: 'studio/webcodecs-export',
    [PLUGIN_OPTIONS]: {
      entryPoint: '@studio/ui/src/export/plugin',
    },
  };
}
