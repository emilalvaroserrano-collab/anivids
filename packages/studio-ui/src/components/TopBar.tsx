import {Download, UserRound} from 'lucide-preact';
import {useStudio, type Workspace} from '../state';

const WORKSPACES: readonly {id: Workspace; label: string}[] = [
  {id: 'workspace', label: 'Workspace'},
  {id: 'script', label: 'Script'},
  {id: 'rigging', label: 'Rigging'},
  {id: 'animation', label: 'Animation'},
  {id: 'audio', label: 'Audio'},
  {id: 'render', label: 'Render'},
];

export function Logo() {
  return (
    <svg viewBox="0 0 40 40" width="40" height="40" aria-hidden>
      <defs>
        <linearGradient id="logo-a" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stop-color="#8b7bff" />
          <stop offset="1" stop-color="#5b3df5" />
        </linearGradient>
      </defs>
      <path d="M20 3 35 11.5v17L20 37 5 28.5v-17Z" fill="url(#logo-a)" />
      <path
        d="M20 3v17l15-8.5M20 20 5 11.5M20 20v17"
        stroke="#c9c2ff"
        stroke-width="1.6"
        fill="none"
        opacity=".55"
      />
      <circle cx="20" cy="20" r="4.2" fill="#fff" />
    </svg>
  );
}

export function TopBar() {
  const studio = useStudio();
  const timeline = studio.timeline.value;
  const edits = studio.unsavedEdits.value;
  const rendering = studio.rendering.value;

  const startRender = async () => {
    if (rendering) {
      studio.renderer.abort();
      return;
    }
    const {project, renderer} = studio;
    studio.renderMessage.value = null;
    try {
      await renderer.render({
        ...project.meta.getFullRenderingSettings(),
        name: project.name,
      });
      studio.renderMessage.value = 'Render finished';
    } catch (error) {
      studio.renderMessage.value = `Render failed: ${String(error)}`;
    }
  };

  return (
    <header class="top-bar">
      <div class="brand">
        <Logo />
        <div>
          <strong>STUDIO</strong>
          <span>Motion Canvas</span>
        </div>
      </div>
      <div class="breadcrumb">
        <div>
          <span class="muted">Episodes</span>
          <span class="muted"> / </span>
          <span>{timeline?.title ?? studio.project.name}</span>
        </div>
        <span
          class={`status-pill ${edits > 0 ? 'is-warning' : ''}`}
          title={timeline?.source}
        >
          <span class="dot" />
          {timeline
            ? edits > 0
              ? `${edits} unsaved key ${edits === 1 ? 'edit' : 'edits'}`
              : `timeline.json · ${timeline.words.length} words`
            : 'No timeline'}
        </span>
      </div>
      <nav class="workspaces" aria-label="Workspaces">
        {WORKSPACES.map(item => (
          <button
            type="button"
            class={studio.workspace.value === item.id ? 'is-active' : ''}
            onClick={() => (studio.workspace.value = item.id)}
          >
            {item.label}
          </button>
        ))}
      </nav>
      <div class="top-actions">
        {studio.renderMessage.value && !rendering && (
          <span class="render-message">{studio.renderMessage.value}</span>
        )}
        <button
          type="button"
          class={`primary-button ${rendering ? 'is-busy' : ''}`}
          onClick={startRender}
          title={
            rendering
              ? 'Stop the render'
              : 'Render the episode with the project exporter'
          }
        >
          <Download size={18} />
          {rendering
            ? `Rendering ${Math.round(studio.renderProgress.value * 100)}%`
            : 'Render / Export'}
        </button>
        <span class="avatar" aria-label="Account">
          <UserRound size={20} />
        </span>
      </div>
    </header>
  );
}
