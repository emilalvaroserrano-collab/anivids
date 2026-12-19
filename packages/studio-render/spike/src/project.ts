import {makeProject} from '@motion-canvas/core';

import busy from './scenes/busy?scene';
import example from './scenes/example?scene';

export default makeProject({
  scenes: [example, busy],
});
