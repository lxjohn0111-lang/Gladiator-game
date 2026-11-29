import * as THREE from 'three';

const PIXEL_HEIGHTS = [300, 400, 520, 720, 0]; // 0 = native

const POST_VERT = /* glsl */`
varying vec2 vUv;
void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

const POST_FRAG = /* glsl */`
precision highp float;
uniform sampler2D tScene;
uniform vec2 uRes;
uniform float uTime;
uniform float uExposure;
uniform float uSat;
uniform float uContrast;
uniform float uVignette;
uniform float uGrain;
uniform float uChroma;
uniform float uFlash;
uniform vec3 uFlashColor;
uniform float uLowHP;
uniform float uDesat;
uniform float uLevels;
uniform float uDither;
uniform float uBloom;
uniform float uBloomThresh;
uniform vec3 uShadowTint;
uniform vec3 uHighTint;
uniform float uGold;
uniform float uLetterbox;
uniform float uBlur;
uniform float uTaps;
varying vec2 vUv;

float bayer(vec2 p){
  vec2 q = mod(p, 4.0);
  int i = int(q.x) + int(q.y) * 4;
  float m[16];
  m[0]=0.0; m[1]=8.0; m[2]=2.0; m[3]=10.0;
  m[4]=12.0; m[5]=4.0; m[6]=14.0; m[7]=6.0;
  m[8]=3.0; m[9]=11.0; m[10]=1.0; m[11]=9.0;
  m[12]=15.0; m[13]=7.0; m[14]=13.0; m[15]=5.0;
  float v = 0.0;
  for (int k=0;k<16;k++){ if (k==i) v = m[k]; }
  return v / 16.0;
}
vec3 aces(vec3 x){
  const float a=2.51; const float b=0.03; const float c=2.43; const float d=0.59; const float e=0.14;
  return clamp((x*(a*x+b))/(x*(c*x+d)+e), 0.0, 1.0);
}
float hash12(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }

void main(){
  vec2 px = floor(vUv * uRes);
  vec2 uv = (px + 0.5) / uRes;
  vec2 dc = uv - 0.5;
  float r2 = dot(dc, dc);
  float ca = uChroma * (0.004 + r2 * 0.05);
  vec3 col;
  col.r = texture2D(tScene, uv + dc * ca * 2.0).r;
  col.g = texture2D(tScene, uv).g;
  col.b = texture2D(tScene, uv - dc * ca * 2.0).b;
  if (uBlur > 0.001) {
    vec3 acc = col; float w = 1.0;
    for (int i = 1; i < 6; i++) { float f = float(i) * uBlur * 0.012; acc += texture2D(tScene, uv - dc * f).rgb; w += 1.0; }
    col = acc / w;
  }
  // cheap pixel bloom
  vec3 bl = vec3(0.0);
  for (int i = 0; i < 12; i++) {
    if (float(i) >= uTaps) break;
    float a = float(i) * 2.39996;
    float rr = 1.5 + float(i) * 0.75;
    vec2 o = vec2(cos(a), sin(a)) * rr / uRes;
    vec3 s = texture2D(tScene, uv + o).rgb;
    bl += max(s - uBloomThresh, 0.0);
  }
  col += bl / max(1.0, uTaps) * uBloom;
  col *= uExposure;
  col = aces(col);
  float l = dot(col, vec3(0.299, 0.587, 0.114));
  // split toning
  col = mix(col, col * uShadowTint * 1.6, (1.0 - smoothstep(0.0, 0.45, l)) * 0.5);
  col = mix(col, col * uHighTint * 1.25, smoothstep(0.45, 1.0, l) * 0.45);
  col = (col - 0.5) * uContrast + 0.5;
  l = dot(col, vec3(0.299, 0.587, 0.114));
  col = mix(vec3(l), col, uSat * (1.0 - uDesat));
  // golden aura when the crowd is divine
  col += vec3(1.0, 0.75, 0.3) * uGold * 0.08 * smoothstep(0.2, 0.7, length(dc));
  // vignette & low health
  float vig = smoothstep(0.95, 0.25, length(dc * vec2(1.15, 1.0)));
  col *= mix(1.0, vig, uVignette);
  float pulse = 0.65 + 0.35 * sin(uTime * 7.0);
  float edge = smoothstep(0.25, 0.75, length(dc * vec2(1.0, 1.25)));
  col = mix(col, vec3(0.45, 0.02, 0.01), edge * uLowHP * pulse * 0.8);
  col = mix(col, uFlashColor, uFlash);
  col = clamp(col, 0.0, 1.0);
  col = pow(col, vec3(1.0 / 2.2));
  // grain
  col += (hash12(px + fract(uTime) * 517.0) - 0.5) * uGrain;
  // ordered dither + posterize
  float d = bayer(px) - 0.5;
  col = floor(col * uLevels + 0.5 + d * uDither) / uLevels;
  // letterbox
  float lb = uLetterbox * 0.12;
  if (vUv.y < lb || vUv.y > 1.0 - lb) col = vec3(0.0);
  gl_FragColor = vec4(col, 1.0);
}
`;

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.r = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance', stencil: false, preserveDrawingBuffer: false });
    this.r.setPixelRatio(1);
    this.r.shadowMap.enabled = true;
    this.r.shadowMap.type = THREE.PCFShadowMap;
    this.r.outputColorSpace = THREE.LinearSRGBColorSpace;
    this.r.toneMapping = THREE.NoToneMapping;
    this.pixelSetting = 2;
    this.dynScale = 1;
    // HDR target where the GPU can render to half floats (most phones too); plain 8-bit otherwise
    const ext = this.r.extensions;
    const hdr = ext.has('EXT_color_buffer_half_float') || ext.has('EXT_color_buffer_float');
    this.rt = new THREE.WebGLRenderTarget(4, 4, {
      type: hdr ? THREE.HalfFloatType : THREE.UnsignedByteType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: true,
    });
    this.uniforms = {
      tScene: { value: this.rt.texture },
      uRes: { value: new THREE.Vector2(4, 4) },
      uTime: { value: 0 },
      uExposure: { value: 1.0 },
      uSat: { value: 1.08 },
      uContrast: { value: 1.08 },
      uVignette: { value: 0.75 },
      uGrain: { value: 0.035 },
      uChroma: { value: 0.0 },
      uFlash: { value: 0 },
      uFlashColor: { value: new THREE.Color(1, 1, 1) },
      uLowHP: { value: 0 },
      uDesat: { value: 0 },
      uLevels: { value: 28 },
      uDither: { value: 1.0 },
      uBloom: { value: 0.9 },
      uBloomThresh: { value: 0.85 },
      uShadowTint: { value: new THREE.Color(0.55, 0.62, 0.8) },
      uHighTint: { value: new THREE.Color(1.0, 0.9, 0.72) },
      uGold: { value: 0 },
      uLetterbox: { value: 0 },
      uBlur: { value: 0 },
      uTaps: { value: 12 },
    };
    this.postScene = new THREE.Scene();
    this.postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const mat = new THREE.ShaderMaterial({ uniforms: this.uniforms, vertexShader: POST_VERT, fragmentShader: POST_FRAG, depthTest: false, depthWrite: false });
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
    quad.frustumCulled = false;
    this.postScene.add(quad);
    this.w = 0; this.h = 0;
    this._fpsAcc = 0; this._fpsN = 0; this._fpsT = 0;
    window.addEventListener('resize', () => this.resize());
    this.resize();
  }

  setPixel(setting) { this.pixelSetting = setting; this.dynScale = 1; this.resize(); }

  setShadowQuality(q) {
    // q: 0 low, 1 med, 2 high
    this.shadowSize = q === 0 ? 1024 : q === 1 ? 2048 : 2048;
    this.r.shadowMap.type = q === 0 ? THREE.BasicShadowMap : THREE.PCFShadowMap;
  }

  resize() {
    const w = Math.max(1, window.innerWidth), h = Math.max(1, window.innerHeight);
    this.w = w; this.h = h;
    this.r.setSize(w, h, false);
    this.canvas.style.width = w + 'px';
    this.canvas.style.height = h + 'px';
    let ph = PIXEL_HEIGHTS[this.pixelSetting] || 0;
    if (ph === 0) ph = Math.min(h, 1080);
    ph = Math.min(h, Math.round(ph * this.dynScale));
    const pw = Math.round(ph * (w / h));
    this.rt.setSize(pw, ph);
    this.uniforms.uRes.value.set(pw, ph);
    this.lowW = pw; this.lowH = ph;
    if (this.onResize) this.onResize(w, h);
  }

  /** Dynamic resolution: drops internal res on slow machines, recovers when fast. */
  trackPerf(realDt) {
    this._fpsAcc += realDt; this._fpsN++;
    this._fpsT += realDt;
    if (this._fpsT < 2.5) return;
    const avg = this._fpsAcc / this._fpsN;
    this._fpsAcc = 0; this._fpsN = 0; this._fpsT = 0;
    const fps = 1 / avg;
    const floor = this.minScale || 0.6;
    if (fps < 42 && this.dynScale > floor) { this.dynScale = Math.max(floor, this.dynScale - 0.12); this.resize(); }
    else if (fps > 57 && this.dynScale < 1) { this.dynScale = Math.min(1, this.dynScale + 0.06); this.resize(); }
  }

  render(scene, camera, time) {
    this.uniforms.uTime.value = time;
    this.r.setRenderTarget(this.rt);
    this.r.render(scene, camera);
    this.r.setRenderTarget(null);
    this.r.render(this.postScene, this.postCam);
  }
}
