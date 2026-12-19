import '@fontsource/inter/400.css';
import '@fontsource/inter/500.css';
import '@fontsource/inter/600.css';
import '@fontsource/inter/700.css';
import './app.css';

import {Player, Renderer, type Project} from '@motion-canvas/core';
import {render} from 'preact';
import {Studio} from './Studio';
import {StudioContext, createStudioState} from './state';

interface ProjectData {
  name: string;
  url: string;
}

function mount() {
  const root = document.createElement('main');
  root.className = 'studio-root';
  document.body.appendChild(root);
  return root;
}

/** Entry point the Motion Canvas Vite plugin calls with the project. */
export function editor(project: Project) {
  project.logger.onLogged.subscribe(({level, message, stack, object}) => {
    const log = console[level as 'error'] ?? console.log;
    log(message, ...(object ? [object] : []));
    if (stack) log(stack);
  });

  const meta = project.meta;
  const renderer = new Renderer(project);
  project.plugins.forEach(plugin => plugin.renderer?.(renderer));

  const player = new Player(project, meta.getFullPreviewSettings(), {
    loop: true,
  });
  project.plugins.forEach(plugin => plugin.player?.(player));
  const configure = () => player.configure(meta.getFullPreviewSettings());
  meta.shared.onChanged.subscribe(configure);
  meta.preview.onChanged.subscribe(configure);

  const state = createStudioState(project, player, renderer);
  const title = state.timeline.value?.title ?? project.name;
  document.title = `${title} | Studio`;

  render(
    <StudioContext.Provider value={state}>
      <Studio />
    </StudioContext.Provider>,
    mount(),
  );
}

/** Project picker, shown when a config lists several projects. */
export function index(projects: ProjectData[]) {
  render(
    <div class="project-index">
      <h1>Studio projects</h1>
      {projects.map(project => (
        <a href={project.url}>{project.name}</a>
      ))}
    </div>,
    mount(),
  );
}
