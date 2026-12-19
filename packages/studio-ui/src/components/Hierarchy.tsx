import {
  ChevronDown,
  ChevronRight,
  Clapperboard,
  Diamond,
  Mic,
  Music,
  PersonStanding,
  RotateCcw,
  Trash2,
  Workflow,
} from 'lucide-preact';
import type {ComponentChildren} from 'preact';
import {useState} from 'preact/hooks';
import {deleteSelectedKey, insertPoseKey} from '../Studio';
import {useStudio, type Selection} from '../state';
import {formatTime} from '../timeline';
import {PropertyList} from './controls';

export function Hierarchy() {
  const studio = useStudio();
  const script = studio.workspace.value === 'script';

  return (
    <aside class="hierarchy panel">
      <h2>Episode Editor &amp; Hierarchy</h2>
      <div class="segmented" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={!script}
          class={!script ? 'is-active' : ''}
          onClick={() => (studio.workspace.value = 'workspace')}
        >
          Scene Tree
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={script}
          class={script ? 'is-active' : ''}
          onClick={() => (studio.workspace.value = 'script')}
        >
          Script
        </button>
      </div>
      <div class="hierarchy-body">{script ? <Script /> : <SceneTree />}</div>
      <Properties />
      <div class="panel-actions">
        <button
          type="button"
          class="secondary-button"
          onClick={() => insertPoseKey(studio)}
          disabled={!studio.timeline.value}
        >
          <Diamond size={16} /> Insert Pose Key [K]
        </button>
        <button
          type="button"
          class="secondary-button"
          onClick={() => deleteSelectedKey(studio)}
          disabled={studio.selectedAction.value === null}
        >
          <Trash2 size={16} /> Delete Selected Key
        </button>
        <button
          type="button"
          class="secondary-button"
          disabled={studio.unsavedEdits.value === 0}
          onClick={() => {
            studio.timeline.value = studio.original;
            studio.selectedAction.value = null;
            studio.unsavedEdits.value = 0;
          }}
        >
          <RotateCcw size={16} /> Reset Key Edits
        </button>
      </div>
    </aside>
  );
}

function TreeItem({
  icon,
  label,
  selection,
  children,
  depth = 0,
}: {
  icon: ComponentChildren;
  label: string;
  selection?: Selection;
  children?: ComponentChildren;
  depth?: number;
}) {
  const studio = useStudio();
  const [open, setOpen] = useState(depth === 0);
  const selected =
    selection &&
    JSON.stringify(studio.selection.value) === JSON.stringify(selection);
  return (
    <li>
      <div
        class={`tree-row ${selected ? 'is-selected' : ''}`}
        style={{paddingLeft: `${8 + depth * 20}px`}}
      >
        {children ? (
          <button
            type="button"
            class="tree-toggle"
            aria-label={open ? `Collapse ${label}` : `Expand ${label}`}
            onClick={() => setOpen(!open)}
          >
            {open ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
          </button>
        ) : (
          <span class="tree-toggle" />
        )}
        <button
          type="button"
          class="tree-label"
          onClick={() => selection && (studio.selection.value = selection)}
        >
          {icon}
          {label}
        </button>
      </div>
      {children && open && <ul>{children}</ul>}
    </li>
  );
}

function SceneTree() {
  const studio = useStudio();
  const timeline = studio.timeline.value;
  if (!timeline) {
    return <p class="empty">This project has no timeline variable.</p>;
  }
  const leaf = (text: string, time: number, key: string) => (
    <li key={key}>
      <button
        type="button"
        class="tree-row tree-leaf"
        style={{paddingLeft: '68px'}}
        onClick={() => studio.seekSeconds(time)}
      >
        <span class="muted">{formatTime(time, timeline.fps)}</span> {text}
      </button>
    </li>
  );

  return (
    <ul class="tree">
      <TreeItem
        icon={<Workflow size={16} class="icon-purple" />}
        label="Episode_Root"
        selection={{kind: 'episode'}}
      >
        {timeline.cast.map(member => (
          <TreeItem
            depth={1}
            icon={<PersonStanding size={16} class="icon-purple" />}
            label={`${member.id} (Stickman rig)`}
            selection={{kind: 'cast', id: member.id}}
          >
            {timeline.actions
              .filter(action => action.who === member.id)
              .map((action, i) =>
                leaf(
                  [action.pose, action.expr].filter(Boolean).join(' · '),
                  action.time,
                  `${member.id}-${i}`,
                ),
              )}
          </TreeItem>
        ))}
        {timeline.scenes.map(scene => (
          <TreeItem
            depth={1}
            icon={<Clapperboard size={16} class="icon-purple" />}
            label={`${scene.id} · ${scene.template}`}
            selection={{kind: 'scene', id: scene.id}}
          >
            {timeline.cues
              .filter(cue => cue.scene === scene.id)
              .map(cue => leaf(`cue:${cue.id}`, cue.time, `cue-${cue.id}`))}
            {timeline.sfx
              .filter(sfx => sfx.scene === scene.id)
              .map(sfx =>
                leaf(
                  `sfx ${sfx.file}`,
                  sfx.time,
                  `sfx-${sfx.file}-${sfx.time}`,
                ),
              )}
          </TreeItem>
        ))}
        <TreeItem
          depth={1}
          icon={<Mic size={16} class="icon-purple" />}
          label={`Narration (${timeline.voice.voice})`}
          selection={{kind: 'narration'}}
        />
        {timeline.music && (
          <TreeItem
            depth={1}
            icon={<Music size={16} class="icon-purple" />}
            label={`Music (${timeline.music.file.split('/').at(-1)})`}
            selection={{kind: 'music'}}
          />
        )}
      </TreeItem>
    </ul>
  );
}

function Script() {
  const studio = useStudio();
  const timeline = studio.timeline.value;
  if (!timeline) return <p class="empty">No timeline loaded.</p>;
  const now = studio.time.value;
  return (
    <ol class="script">
      {timeline.scenes.map(scene => (
        <li>
          <button
            type="button"
            class="script-scene"
            onClick={() => studio.seekSeconds(scene.start)}
          >
            {scene.id} · {scene.template}
            <span class="muted">{formatTime(scene.start)}</span>
          </button>
          <p>
            {timeline.words
              .filter(word => word.scene === scene.id)
              .map(word => (
                <button
                  type="button"
                  class={`script-word ${
                    now >= word.start && now < word.end ? 'is-spoken' : ''
                  }`}
                  onClick={() => studio.seekSeconds(word.start)}
                >
                  {word.text}
                </button>
              ))}
          </p>
        </li>
      ))}
    </ol>
  );
}

function Properties() {
  const studio = useStudio();
  const timeline = studio.timeline.value;
  const selection = studio.selection.value;
  const size = studio.project.meta.shared.size.get();
  const preview = studio.project.meta.preview.get();

  let rows: (readonly [string, ComponentChildren])[] = [
    ['Size', `${size.width} × ${size.height}`],
    ['Frame rate', `${studio.fps.value} fps`],
    ['Duration', formatTime(studio.duration.value, studio.fps.value)],
    ['Preview', `${preview.resolutionScale}× resolution`],
  ];

  if (timeline && selection.kind === 'cast') {
    const member = timeline.cast.find(c => c.id === selection.id);
    const actions = timeline.actions.filter(a => a.who === selection.id);
    rows = [
      ['Rig', member?.rig ?? '—'],
      ['Outfit', [member?.top, member?.head].filter(Boolean).join(', ') || '—'],
      ['Keys', `${actions.length} pose / expression keys`],
      [
        'Blend',
        `${studio.controls.value.blendTime.toFixed(2)} s, ${studio.controls.value.easing}`,
      ],
    ];
  } else if (timeline && selection.kind === 'scene') {
    const scene = timeline.scenes.find(s => s.id === selection.id);
    if (scene) {
      rows = [
        ['Template', scene.template],
        [
          'Span',
          `${formatTime(scene.start, timeline.fps)} – ${formatTime(scene.end, timeline.fps)}`,
        ],
        [
          'Words',
          String(timeline.words.filter(w => w.scene === scene.id).length),
        ],
        [
          'Cues',
          timeline.cues
            .filter(c => c.scene === scene.id)
            .map(c => c.id)
            .join(', ') || '—',
        ],
      ];
    }
  } else if (timeline && selection.kind === 'narration') {
    rows = [
      ['Engine', timeline.voice.engine],
      ['Model', timeline.voice.model],
      ['Voice', timeline.voice.voice],
      ['Style', timeline.voice.style],
    ];
  } else if (timeline?.music && selection.kind === 'music') {
    rows = [
      ['File', timeline.music.file],
      ['Gain', `${timeline.music.gainDb} dB`],
      ['Ducking', timeline.music.duck ? 'Under the voice' : 'Off'],
    ];
  }

  return (
    <div class="properties">
      <PropertyList rows={rows} />
    </div>
  );
}
