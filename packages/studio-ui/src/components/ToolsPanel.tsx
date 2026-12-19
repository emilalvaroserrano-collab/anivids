import {Eye, Mic, Music, Volume2} from 'lucide-preact';
import {hasLocalServer} from '../export/environment';
import {EXPRESSION_NAMES} from '../rig/expressions';
import {POSES, POSE_NAMES} from '../rig/poses';
import {
  useStudio,
  type Easing,
  type ToolSection,
  type Workspace,
} from '../state';
import type {CaptionStyle} from '../timeline';
import {PropertyList, Section, Select, Slider, Toggle} from './controls';

const VISIBLE: Record<Workspace, readonly ToolSection[]> = {
  workspace: ['rig', 'curves', 'face', 'captions', 'audio', 'output'],
  script: ['captions', 'audio', 'face'],
  rigging: ['rig', 'face'],
  animation: ['rig', 'curves', 'face'],
  audio: ['audio', 'captions'],
  render: ['output', 'captions'],
};

const EASINGS: readonly {value: Easing; label: string}[] = [
  {value: 'easeInOut', label: 'Ease In/Out'},
  {value: 'linear', label: 'Linear'},
  {value: 'step', label: 'Step (hold)'},
];

const CAPTION_STYLES: readonly {value: CaptionStyle; label: string}[] = [
  {value: 'karaoke-pop', label: 'Karaoke pop'},
  {value: 'boxed', label: 'Boxed'},
  {value: 'classic', label: 'Classic'},
];

export function ToolsPanel() {
  const studio = useStudio();
  const controls = studio.controls.value;
  const timeline = studio.timeline.value;
  const visible = VISIBLE[studio.workspace.value];
  const active = studio.section.value;
  const settings = studio.project.meta.getFullRenderingSettings();
  const show = (id: ToolSection) => visible.includes(id);

  return (
    <aside class="tools panel" aria-label="Animation tools">
      <h2>Animation Tools</h2>

      {show('rig') && (
        <Section id="rig" title="Rig & Poses" active={active === 'rig'}>
          <Slider
            label="Blend"
            value={controls.blendTime}
            min={0}
            max={1}
            step={0.05}
            format={v => `${v.toFixed(2)} s`}
            onInput={v => studio.setControl('blendTime', v)}
          />
          <Toggle
            label="Mirror rig"
            checked={controls.mirror}
            onChange={v => studio.setControl('mirror', v)}
          />
          <p class="hint">
            Pose library ({POSE_NAMES.length}): pick one, then press K to key it
            at the playhead.
          </p>
          <div class="pose-library">
            {POSE_NAMES.map(name => (
              <button
                type="button"
                class={`pose-chip ${studio.pose.value === name ? 'is-active' : ''}`}
                title={name}
                onClick={() => (studio.pose.value = name)}
              >
                <PoseGlyph name={name} />
                <span>{name}</span>
              </button>
            ))}
          </div>
        </Section>
      )}

      {show('curves') && (
        <Section
          id="curves"
          title="Keyframe Curves"
          active={active === 'curves'}
        >
          <span class="field-label">Interpolation between pose keys</span>
          <Select
            label="Interpolation"
            value={controls.easing}
            options={EASINGS}
            onChange={v => studio.setControl('easing', v)}
          />
        </Section>
      )}

      {show('face') && (
        <Section id="face" title="Face & Lip Sync" active={active === 'face'}>
          <span class="field-label">Expression</span>
          <Select
            label="Expression"
            value={controls.exprOverride}
            options={[
              {value: '', label: 'From timeline keys'},
              ...EXPRESSION_NAMES.map(name => ({value: name, label: name})),
            ]}
            onChange={v => studio.setControl('exprOverride', v)}
          />
          <Toggle
            label="Mouth follows word times"
            icon={<Eye size={16} />}
            checked={controls.lipSync}
            onChange={v => studio.setControl('lipSync', v)}
          />
        </Section>
      )}

      {show('captions') && (
        <Section id="captions" title="Captions" active={active === 'captions'}>
          <div class="row-2">
            <Select
              label="Caption style"
              value={controls.captionStyle}
              options={CAPTION_STYLES}
              onChange={v => studio.setControl('captionStyle', v)}
            />
            <Toggle
              label="Safe zones"
              checked={studio.safeZone.value}
              onChange={v => (studio.safeZone.value = v)}
            />
          </div>
          <Slider
            label="Words"
            value={controls.captionMaxWords}
            min={1}
            max={6}
            step={1}
            format={v => `max ${v}`}
            onInput={v => studio.setControl('captionMaxWords', v)}
          />
          <p class="hint">{studio.pages.value.length} caption pages</p>
        </Section>
      )}

      {show('audio') && timeline && (
        <Section id="audio" title="Audio" active={active === 'audio'}>
          <ul class="audio-list">
            <li>
              <Mic size={16} /> {timeline.voice.engine} · {timeline.voice.model}{' '}
              · {timeline.voice.voice}
            </li>
            {timeline.music && (
              <li>
                <Music size={16} /> {timeline.music.file} ·{' '}
                {timeline.music.gainDb} dB
                {timeline.music.duck ? ' · ducked' : ''}
              </li>
            )}
            <li>
              <Volume2 size={16} /> {timeline.sfx.length} sound effects
            </li>
          </ul>
        </Section>
      )}

      {show('output') && (
        <Section
          id="output"
          title="Render & Output"
          active={active === 'output'}
        >
          <PropertyList
            rows={[
              [
                'Preset',
                `${timeline?.format ?? 'custom'} · ${settings.size.width} × ${settings.size.height}`,
              ],
              ['Frame rate', `${settings.fps} fps`],
              [
                'Exporter',
                hasLocalServer()
                  ? settings.exporter.name.replace('@motion-canvas/', '')
                  : 'In browser (WebCodecs)',
              ],
              ['Loudness', '−14 LUFS, −1 dBTP (final mix)'],
            ]}
          />
        </Section>
      )}
    </aside>
  );
}

/** A tiny stick figure drawn from the pose's joint data. */
function PoseGlyph({name}: {name: (typeof POSE_NAMES)[number]}) {
  const p = POSES[name];
  const pt = (joint: keyof typeof p) => `${p[joint][0]},${p[joint][1]}`;
  return (
    <svg viewBox="-80 -260 160 270" aria-hidden>
      <polyline points={`${pt('sh')} ${pt('eB')} ${pt('hB')}`} />
      <polyline points={`${pt('hip')} ${pt('kB')} ${pt('fB')}`} />
      <polyline points={`${pt('sh')} ${pt('hip')}`} />
      <polyline points={`${pt('hip')} ${pt('kF')} ${pt('fF')}`} />
      <polyline points={`${pt('sh')} ${pt('eF')} ${pt('hF')}`} />
      <circle cx={p.head[0]} cy={p.head[1]} r="22" />
    </svg>
  );
}
