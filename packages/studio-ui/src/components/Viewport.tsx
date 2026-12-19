import {Stage} from '@motion-canvas/core';
import {
  FlipHorizontal2,
  Grid3x3,
  Pause,
  Play,
  SquareDashed,
} from 'lucide-preact';
import {useEffect, useRef, useState} from 'preact/hooks';
import {useStudio} from '../state';
import {formatTime, sceneAt} from '../timeline';
import {IconButton} from './controls';

export function Viewport() {
  const studio = useStudio();
  const {player, project} = studio;
  const [stage] = useState(() => new Stage());
  const host = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({width: 0, height: 0});
  const size = project.meta.shared.size.get();

  useEffect(() => {
    const configure = () => {
      const settings = project.meta.getFullPreviewSettings();
      stage.configure({
        size: settings.size,
        resolutionScale: settings.resolutionScale,
        background: settings.background,
      });
      player.requestRender();
    };
    configure();
    const unsubscribeShared =
      project.meta.shared.onChanged.subscribe(configure);
    const unsubscribePreview =
      project.meta.preview.onChanged.subscribe(configure);
    const unsubscribeRender = player.onRender.subscribe(async () => {
      await stage.render(
        player.playback.currentScene,
        player.playback.previousScene,
      );
    });
    return () => {
      unsubscribeShared();
      unsubscribePreview();
      unsubscribeRender();
    };
  }, [stage, player, project]);

  useEffect(() => {
    const element = host.current;
    if (!element) return;
    const canvas = stage.finalBuffer;
    canvas.classList.add('stage-canvas');
    element.prepend(canvas);
    const observer = new ResizeObserver(([entry]) => {
      const {width, height} = entry.contentRect;
      const scale = Math.min(width / size.width, height / size.height);
      setBox({width: size.width * scale, height: size.height * scale});
    });
    observer.observe(element);
    return () => {
      observer.disconnect();
      canvas.remove();
    };
  }, [stage, size.width, size.height]);

  useEffect(() => {
    stage.finalBuffer.style.width = `${box.width}px`;
    stage.finalBuffer.style.height = `${box.height}px`;
  }, [stage, box]);

  const timeline = studio.timeline.value;
  const scene = timeline ? sceneAt(timeline, studio.time.value) : null;

  return (
    <section class="viewport" aria-label="Preview">
      <div class="viewport-label">
        Preview · {size.width} × {size.height} · {studio.fps.value} fps
      </div>
      <div class="viewport-tools">
        <IconButton
          title={studio.paused.value ? 'Play (Space)' : 'Pause (Space)'}
          onClick={() => player.togglePlayback()}
        >
          {studio.paused.value ? <Play size={18} /> : <Pause size={18} />}
        </IconButton>
        <IconButton
          title="Safe zones"
          active={studio.safeZone.value}
          onClick={() => (studio.safeZone.value = !studio.safeZone.value)}
        >
          <SquareDashed size={18} />
        </IconButton>
        <IconButton
          title="Rule-of-thirds grid"
          active={studio.grid.value}
          onClick={() => (studio.grid.value = !studio.grid.value)}
        >
          <Grid3x3 size={18} />
        </IconButton>
        <IconButton
          title="Mirror the rig"
          active={studio.controls.value.mirror}
          onClick={() =>
            studio.setControl('mirror', !studio.controls.value.mirror)
          }
        >
          <FlipHorizontal2 size={18} />
        </IconButton>
      </div>
      <div class="viewport-stage" ref={host}>
        <div
          class="viewport-overlay"
          style={{width: `${box.width}px`, height: `${box.height}px`}}
        >
          {studio.safeZone.value && (
            <>
              <div class="safe-frame action-safe" />
              <div class="safe-frame title-safe" />
            </>
          )}
          {studio.grid.value && <div class="thirds-grid" />}
          <svg class="axis-gizmo" viewBox="0 0 60 60" aria-hidden>
            <path d="M10 10h34" stroke="#ef4444" stroke-width="2" />
            <path d="M44 10l-6-4v8z" fill="#ef4444" />
            <path d="M10 10v34" stroke="#22c55e" stroke-width="2" />
            <path d="M10 44l-4-6h8z" fill="#22c55e" />
            <text x="48" y="14" fill="#ef4444">
              X
            </text>
            <text x="6" y="56" fill="#22c55e">
              Y
            </text>
          </svg>
        </div>
      </div>
      <div class="viewport-status">
        {scene && (
          <span>
            {scene.id} · {scene.template}
          </span>
        )}
        <span class="mono">
          {formatTime(studio.time.value, studio.fps.value)}
        </span>
      </div>
    </section>
  );
}
