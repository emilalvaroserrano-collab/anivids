import {
  ObjectMetaField,
  type Exporter,
  type Project,
  type RendererSettings,
} from '@motion-canvas/core';
import {
  BufferTarget,
  CanvasSource,
  Mp4OutputFormat,
  Output,
  QUALITY_HIGH,
  getFirstEncodableVideoCodec,
  type VideoCodec,
} from 'mediabunny';

/** Codecs tried in order; H.264 plays everywhere, the others are fallbacks. */
const CODECS: VideoCodec[] = ['avc', 'vp9', 'av1'];

const CODEC_NAMES: Partial<Record<VideoCodec, string>> = {
  avc: 'H.264',
  vp9: 'VP9',
  av1: 'AV1',
};

export interface WebExportResult {
  fileName: string;
  codec: string;
  bytes: number;
}

/** Whether this browser can encode video at all (WebCodecs). */
export function canExportInBrowser() {
  return typeof VideoEncoder !== 'undefined';
}

/**
 * Renders to an MP4 in the browser with WebCodecs and downloads it. Used where
 * no local dev server runs, such as a static deployment, so the FFmpeg
 * exporter has nothing to stream frames to. Video only: the demo has no audio,
 * and the final mix belongs to the studio-audio pipeline.
 */
export class WebCodecsExporter implements Exporter {
  public static readonly id = '@studio/webcodecs';
  public static readonly displayName = 'Video in browser (WebCodecs)';

  /** Set after each successful export, for the editor to report. */
  public static lastResult: WebExportResult | null = null;

  public static meta() {
    return new ObjectMetaField(this.displayName, {});
  }

  public static async create(project: Project, settings: RendererSettings) {
    return new WebCodecsExporter(project, settings);
  }

  private output: Output<Mp4OutputFormat, BufferTarget> | null = null;
  private source: CanvasSource | null = null;
  private codec: VideoCodec | null = null;
  private frames = 0;
  private maxFrames = Infinity;

  public constructor(
    private readonly project: Project,
    private readonly settings: RendererSettings,
  ) {}

  /**
   * @param duration - Length of the render in frames. The renderer also emits
   *                   the closing frame; like the FFmpeg exporter's `-t`, it
   *                   is left out.
   */
  public async start(_sounds: unknown, duration: number) {
    if (!canExportInBrowser()) {
      throw new Error('This browser cannot encode video (no WebCodecs).');
    }
    const width = Math.round(
      this.settings.size.x * this.settings.resolutionScale,
    );
    const height = Math.round(
      this.settings.size.y * this.settings.resolutionScale,
    );
    this.codec = await getFirstEncodableVideoCodec(CODECS, {
      width,
      height,
      quality: QUALITY_HIGH,
    });
    if (!this.codec) {
      throw new Error(
        `This browser cannot encode ${width} × ${height} video in ${CODECS.join(', ')}.`,
      );
    }
    this.frames = 0;
    this.maxFrames = duration;
    WebCodecsExporter.lastResult = null;
  }

  public async handleFrame(canvas: HTMLCanvasElement) {
    if (!this.codec) throw new Error('The exporter was not started.');
    if (this.frames >= this.maxFrames) return;
    if (!this.output) {
      // The renderer hands over the same canvas every frame, so the source is
      // bound to it on the first one.
      this.output = new Output({
        format: new Mp4OutputFormat({fastStart: 'in-memory'}),
        target: new BufferTarget(),
      });
      this.source = new CanvasSource(canvas, {
        codec: this.codec,
        quality: QUALITY_HIGH,
      });
      this.output.addVideoTrack(this.source, {frameRate: this.settings.fps});
      await this.output.start();
    }
    const duration = 1 / this.settings.fps;
    await this.source!.add(this.frames * duration, duration);
    this.frames++;
  }

  public async stop(result: number) {
    const output = this.output;
    this.output = null;
    this.source = null;
    if (!output) return;
    // RendererResult.Success is 0; anything else is an error or an abort.
    if (result !== 0) {
      await output.cancel();
      return;
    }
    await output.finalize();
    const buffer = output.target.buffer!;
    const fileName = `${this.settings.name || this.project.name}.mp4`;
    download(new Blob([buffer], {type: 'video/mp4'}), fileName);
    WebCodecsExporter.lastResult = {
      fileName,
      codec: CODEC_NAMES[this.codec!] ?? this.codec!,
      bytes: buffer.byteLength,
    };
  }
}

function download(blob: Blob, fileName: string) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
}
