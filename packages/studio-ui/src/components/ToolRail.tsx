import {
  AudioLines,
  Bone,
  Captions,
  Layers,
  ScanFace,
  Settings2,
  Spline,
  SquareDashed,
} from 'lucide-preact';
import type {ComponentChildren} from 'preact';
import {useStudio, type ToolSection} from '../state';

const TOOLS: readonly {
  id: ToolSection | 'scene' | 'safe';
  label: string;
  icon: ComponentChildren;
}[] = [
  {id: 'scene', label: 'Scene Tree', icon: <Layers size={22} />},
  {id: 'rig', label: 'Rig / Poses', icon: <Bone size={22} />},
  {id: 'curves', label: 'Keyframes / Curves', icon: <Spline size={22} />},
  {id: 'face', label: 'Face / Lip Sync', icon: <ScanFace size={22} />},
  {id: 'captions', label: 'Captions', icon: <Captions size={22} />},
  {id: 'audio', label: 'Audio', icon: <AudioLines size={22} />},
  {id: 'safe', label: 'Safe Zone', icon: <SquareDashed size={22} />},
  {id: 'output', label: 'Render Settings', icon: <Settings2 size={22} />},
];

export function ToolRail() {
  const studio = useStudio();

  const pick = (id: (typeof TOOLS)[number]['id']) => {
    if (id === 'scene') {
      studio.workspace.value = 'workspace';
      studio.selection.value = {kind: 'episode'};
      return;
    }
    if (id === 'safe') {
      studio.safeZone.value = !studio.safeZone.value;
      return;
    }
    studio.section.value = id;
    document
      .getElementById(`section-${id}`)
      ?.scrollIntoView({block: 'nearest', behavior: 'smooth'});
  };

  const isActive = (id: (typeof TOOLS)[number]['id']) =>
    id === 'safe'
      ? studio.safeZone.value
      : id === 'scene'
        ? studio.selection.value.kind === 'episode'
        : studio.section.value === id;

  return (
    <nav class="tool-rail" aria-label="Tools">
      {TOOLS.map(tool => (
        <button
          type="button"
          class={isActive(tool.id) ? 'is-active' : ''}
          aria-pressed={isActive(tool.id)}
          onClick={() => pick(tool.id)}
        >
          {tool.icon}
          <span>{tool.label}</span>
        </button>
      ))}
    </nav>
  );
}
