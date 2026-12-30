import * as Phaser from 'phaser';
import { COMPOSITE_FRAG, MAX_LIGHTS, PAINT_FRAG } from '@/ink/glsl';

export interface InkUniforms {
  view: [number, number];
  origin: [number, number];
  lights: Float32Array;
  beam: [number, number, number, number];
  beamHalf: number;
  lamp: [number, number, number, number];
  tint: [number, number, number];
  inkDeep: [number, number, number];
  inkPale: [number, number, number];
  dt: number;
  time: number;
  fade: number;
  bloom: number;
  lift: number;
  drain: number;
}
export const blankInk = (): InkUniforms => ({
  view: [1, 1], origin: [0, 0], lights: new Float32Array(MAX_LIGHTS * 4), beam: [0, 0, 0, 0], beamHalf: 1, lamp: [0, 0, 1, 0], tint: [1.25, 1, 0.66],
  inkDeep: [0.05, 0.06, 0.08], inkPale: [0.6, 0.6, 0.6], dt: 0.016, time: 0, fade: 0, bloom: 0, lift: 0.06, drain: 0.2,
});

/** The living-ink effect as a camera filter: the scene is drawn in full colour and this decides what stays wet. */
export class InkPipeline extends Phaser.Renderer.WebGL.Pipelines.PostFXPipeline {
  ink = blankInk();
  private targets: Phaser.Renderer.WebGL.RenderTarget[] = [];
  private flip = 0;
  private snapped: [number, number] | null = null;
  private lastDraw = 0;

  constructor(game: Phaser.Game) {
    super({ game, name: 'Ink', shaders: [{ name: 'paint', fragShader: PAINT_FRAG }, { name: 'comp', fragShader: COMPOSITE_FRAG }] } as unknown as Phaser.Types.Renderer.WebGL.WebGLPipelineConfig);
  }

  private ensure(w: number, h: number): void {
    const tw = Math.max(80, Math.round(w / 4));
    const th = Math.max(80, Math.round(h / 4));
    if (this.targets.length && this.targets[0].width === tw && this.targets[0].height === th) return;
    this.targets.forEach((t) => t.destroy());
    this.targets = [0, 1].map(() => new Phaser.Renderer.WebGL.RenderTarget(this.renderer, tw, th, 1, 0, false, false));
    this.targets.forEach((t) => {
      t.bind(true);
      t.unbind();
    });
    this.snapped = null;
  }

  override onDraw(src: Phaser.Renderer.WebGL.RenderTarget): void {
    const u = this.ink;
    this.ensure(src.width, src.height);
    const noise = this.game.textures.get('noise').source[0].glTexture as Phaser.Renderer.WebGL.Wrappers.WebGLTextureWrapper;
    const [paint, comp] = this.shaders;
    const a = this.targets[this.flip];
    const b = this.targets[1 - this.flip];

    // Move the paint memory in whole texels, so scrolling never smears it.
    const cellX = u.view[0] / a.width;
    const cellY = u.view[1] / a.height;
    const ox = Math.floor(u.origin[0] / cellX) * cellX;
    const oy = Math.floor(u.origin[1] / cellY) * cellY;
    const from = this.snapped ?? [ox, oy];
    const fresh = this.lastDraw !== u.time;
    if (fresh) {
      this.lastDraw = u.time;
      this.set2f('uView', u.view[0], u.view[1], paint);
      this.set2f('uOrigin', ox, oy, paint);
      this.set2f('uShift', (ox - from[0]) / u.view[0], -(oy - from[1]) / u.view[1], paint);
      this.set2f('uTexel', 1 / a.width, 1 / a.height, paint);
      this.set4fv('uLights', u.lights as unknown as number[], paint);
      this.set4f('uBeam', ...u.beam, paint);
      this.set1f('uBeamHalf', u.beamHalf, paint);
      this.set1f('uDt', u.dt, paint);
      this.set1f('uTime', u.time % 61, paint);
      this.set1f('uDrain', u.drain, paint);
      this.set1i('uNoise', 1, paint);
      this.bindTexture(noise, 1);
      this.bindAndDraw(a, b, true, true, paint);
      this.flip = 1 - this.flip;
      this.snapped = [ox, oy];
    }
    const mem = this.targets[this.flip];
    this.set2f('uView', u.view[0], u.view[1], comp);
    this.set2f('uOrigin', u.origin[0], u.origin[1], comp);
    this.set2f('uPaintOff', (u.origin[0] - ox) / u.view[0], -(u.origin[1] - oy) / u.view[1], comp);
    this.set2f('uPixel', 1 / src.width, 1 / src.height, comp);
    this.set3f('uInkDeep', ...u.inkDeep, comp);
    this.set3f('uInkPale', ...u.inkPale, comp);
    this.set4f('uLamp', ...u.lamp, comp);
    this.set3f('uLampTint', ...u.tint, comp);
    this.set1f('uTime', u.time, comp);
    this.set1f('uFade', u.fade, comp);
    this.set1f('uLift', u.lift, comp);
    this.set1f('uBloom', u.bloom, comp);
    this.set1i('uPaint', 1, comp);
    this.set1i('uNoise', 2, comp);
    this.bindTexture(mem.texture, 1);
    this.bindTexture(noise, 2);
    this.bindAndDraw(src, undefined, true, true, comp);
  }

  override destroy(): this {
    this.targets.forEach((t) => t.destroy());
    this.targets = [];
    super.destroy();
    return this;
  }
}
