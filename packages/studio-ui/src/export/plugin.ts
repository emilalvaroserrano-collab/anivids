import {makePlugin} from '@motion-canvas/core';
import {WebCodecsExporter} from './WebCodecsExporter';

/** Runtime plugin that registers the in-browser exporter with the project. */
export default makePlugin({
  name: 'studio-webcodecs',
  exporters() {
    return [WebCodecsExporter];
  },
});
