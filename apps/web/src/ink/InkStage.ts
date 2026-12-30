import { COMPOSITE_FRAG, MAX_LIGHTS, PAINT_FRAG, QUAD_VERT, makeNoise } from './glsl';

export interface StageLight { x: number; y: number; r: number; s: number }
export interface StageOptions { ink?: [number, number, number]; pale?: [number, number, number]; lift?: number; drain?: number; tint?: [number, number, number] }

/** A single painted picture that visitors light up. Used by every menu screen. */
export class InkStage {
  lights: StageLight[] = [];
  bloom = 0;
  lamp: StageLight = { x: 0, y: 0, r: 1, s: 0 };
  ok = false;
  private gl: WebGLRenderingContext | null;
  private paint!: WebGLProgram;
  private comp!: WebGLProgram;
  private tex: Record<string, WebGLTexture> = {};
  private fb: { t: WebGLTexture; f: WebGLFramebuffer }[] = [];
  private flip = 0;
  private pw = 1;
  private ph = 1;
  private w = 1;
  private h = 1;
  private last = 0;
  private uni = new Map<WebGLProgram, Map<string, WebGLUniformLocation | null>>();

  constructor(private canvas: HTMLCanvasElement, private opts: StageOptions = {}) {
    canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.ok = false;
    });
    this.gl = canvas.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'high-performance' });
    const gl = this.gl;
    if (!gl) return;
    this.paint = this.program(PAINT_FRAG);
    this.comp = this.program(COMPOSITE_FRAG);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    this.tex.noise = this.texture(makeNoise(), true);
    this.ok = true;
  }

  /** Sizes are in CSS pixels; lights use the same units. */
  setScene(scene: HTMLCanvasElement, cssW: number, cssH: number): void {
    const gl = this.gl;
    if (!gl || !this.ok) return;
    const resized = this.w !== cssW || this.h !== cssH || !this.fb.length;
    this.w = cssW;
    this.h = cssH;
    if (this.tex.scene) gl.deleteTexture(this.tex.scene);
    this.tex.scene = this.texture(scene, false);
    if (resized) {
      this.pw = Math.max(64, Math.round(cssW / 3.2));
      this.ph = Math.max(64, Math.round(cssH / 3.2));
      this.fb.forEach((b) => (gl.deleteTexture(b.t), gl.deleteFramebuffer(b.f)));
      this.fb = [0, 1].map(() => {
        const t = gl.createTexture()!;
        gl.bindTexture(gl.TEXTURE_2D, t);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, this.pw, this.ph, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
        this.params(false);
        const f = gl.createFramebuffer()!;
        gl.bindFramebuffer(gl.FRAMEBUFFER, f);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
        return { t, f };
      });
    }
  }

  frame(now: number): void {
    const gl = this.gl;
    if (!gl || !this.ok || !this.tex.scene || gl.isContextLost()) return;
    const dt = Math.min(0.05, (now - (this.last || now)) / 1000) || 0.016;
    this.last = now;
    const src = this.fb[this.flip];
    const dst = this.fb[(this.flip ^= 1)];
    const arr = new Float32Array(MAX_LIGHTS * 4);
    this.lights.slice(0, MAX_LIGHTS).forEach((l, i) => arr.set([l.x, l.y, l.r, l.s], i * 4));

    gl.useProgram(this.paint);
    gl.bindFramebuffer(gl.FRAMEBUFFER, dst.f);
    gl.viewport(0, 0, this.pw, this.ph);
    this.bind(this.paint, 'uMainSampler', src.t, 0);
    this.bind(this.paint, 'uNoise', this.tex.noise, 1);
    gl.uniform2f(this.u(this.paint, 'uView'), this.w, this.h);
    gl.uniform2f(this.u(this.paint, 'uOrigin'), 0, 0);
    gl.uniform2f(this.u(this.paint, 'uShift'), 0, 0);
    gl.uniform2f(this.u(this.paint, 'uTexel'), 1 / this.pw, 1 / this.ph);
    gl.uniform4fv(this.u(this.paint, 'uLights[0]'), arr);
    gl.uniform4f(this.u(this.paint, 'uBeam'), 0, 0, 0, 0);
    gl.uniform1f(this.u(this.paint, 'uBeamHalf'), 1);
    gl.uniform1f(this.u(this.paint, 'uDt'), dt);
    gl.uniform1f(this.u(this.paint, 'uTime'), (now / 1000) % 61);
    gl.uniform1f(this.u(this.paint, 'uDrain'), this.opts.drain ?? 0.16);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    gl.useProgram(this.comp);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    this.bind(this.comp, 'uMainSampler', this.tex.scene, 0);
    this.bind(this.comp, 'uPaint', dst.t, 1);
    this.bind(this.comp, 'uNoise', this.tex.noise, 2);
    gl.uniform2f(this.u(this.comp, 'uView'), this.w, this.h);
    gl.uniform2f(this.u(this.comp, 'uOrigin'), 0, 0);
    gl.uniform2f(this.u(this.comp, 'uPixel'), 1 / this.w, 1 / this.h);
    gl.uniform3fv(this.u(this.comp, 'uInkDeep'), this.opts.ink ?? [0.055, 0.06, 0.08]);
    gl.uniform3fv(this.u(this.comp, 'uInkPale'), this.opts.pale ?? [0.63, 0.64, 0.64]);
    gl.uniform4f(this.u(this.comp, 'uLamp'), this.lamp.x, this.lamp.y, this.lamp.r, this.lamp.s);
    gl.uniform3fv(this.u(this.comp, 'uLampTint'), this.opts.tint ?? [1.25, 1.0, 0.66]);
    gl.uniform1f(this.u(this.comp, 'uTime'), now / 1000);
    gl.uniform1f(this.u(this.comp, 'uFade'), 0);
    gl.uniform1f(this.u(this.comp, 'uLift'), this.opts.lift ?? 0.12);
    gl.uniform1f(this.u(this.comp, 'uBloom'), this.bloom);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  destroy(): void {
    const gl = this.gl;
    if (gl && this.ok) {
      Object.values(this.tex).forEach((t) => gl.deleteTexture(t));
      this.fb.forEach((b) => (gl.deleteTexture(b.t), gl.deleteFramebuffer(b.f)));
    }
    this.ok = false;
  }

  private u(p: WebGLProgram, n: string): WebGLUniformLocation | null {
    let m = this.uni.get(p);
    if (!m) this.uni.set(p, (m = new Map()));
    if (!m.has(n)) m.set(n, this.gl!.getUniformLocation(p, n));
    return m.get(n) ?? null;
  }
  private bind(p: WebGLProgram, n: string, t: WebGLTexture, unit: number): void {
    const gl = this.gl!;
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.uniform1i(this.u(p, n), unit);
  }
  private params(repeat: boolean): void {
    const gl = this.gl!;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    const w = repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, w);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, w);
  }
  private texture(src: HTMLCanvasElement, repeat: boolean): WebGLTexture {
    const gl = this.gl!;
    const t = gl.createTexture()!;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
    this.params(repeat);
    return t;
  }
  private program(frag: string): WebGLProgram {
    const gl = this.gl!;
    const p = gl.createProgram()!;
    for (const [type, code] of [[gl.VERTEX_SHADER, QUAD_VERT], [gl.FRAGMENT_SHADER, frag]] as const) {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, code);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? 'shader');
      gl.attachShader(p, s);
    }
    gl.bindAttribLocation(p, 0, 'aPos');
    gl.linkProgram(p);
    return p;
  }
}
