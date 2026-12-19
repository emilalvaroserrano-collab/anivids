import {makeProject} from '@motion-canvas/core';

import episode from './scenes/episode?scene';
import timeline from './timeline.json';

export default makeProject({
  scenes: [episode],
  variables: {timeline},
});
