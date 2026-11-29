import * as THREE from 'three';

const VERT = /* glsl */`
varying vec3 vDir;
void main(){
  vDir = normalize(position);
  vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_Position = p.xyww;
}
`;

const FRAG = /* glsl */`
precision highp float;
uniform vec3 uTop; uniform vec3 uHorizon; uniform vec3 uBottom;
uniform vec3 uSunDir; uniform vec3 uSunColor; uniform float uSunSize;
uniform vec3 uMoonDir; uniform vec3 uMoonColor; uniform float uMoon;
uniform float uStars; uniform float uClouds; uniform vec3 uCloudColor; uniform vec3 uCloudShade;
uniform float uTime; uniform float uEclipse; uniform float uFlash;
varying vec3 vDir;
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p){ vec2 i=floor(p); vec2 f=fract(p); f=f*f*(3.0-2.0*f);
  return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
float fbm(vec2 p){ float v=0.0; float a=0.5; for(int i=0;i<5;i++){ v+=a*noise(p); p*=2.03; a*=0.5; } return v; }
void main(){
  vec3 d = normalize(vDir);
  float h = d.y;
  vec3 col = mix(uHorizon, uTop, pow(clamp(h, 0.0, 1.0), 0.55));
  col = mix(col, uBottom, smoothstep(0.0, -0.25, h));
  float sd = max(dot(d, normalize(uSunDir)), 0.0);
  // sun glow & disc
  col += uSunColor * (pow(sd, 8.0) * 0.35 + pow(sd, 64.0) * 0.6) * (1.0 - uEclipse * 0.7);
  float disc = smoothstep(1.0 - uSunSize, 1.0 - uSunSize * 0.6, sd);
  vec3 sunDisc = uSunColor * 6.0;
  if (uEclipse > 0.0) {
    float ring = smoothstep(1.0 - uSunSize * 1.5, 1.0 - uSunSize * 1.1, sd) - disc;
    sunDisc = mix(sunDisc, vec3(0.0), uEclipse);
    col += vec3(3.0, 1.4, 0.6) * ring * uEclipse * 2.0;
  }
  col = mix(col, sunDisc, disc);
  // moon
  float md = max(dot(d, normalize(uMoonDir)), 0.0);
  float mdisc = smoothstep(0.9975, 0.9985, md);
  float crater = noise(d.xz * 160.0) * 0.4 + 0.6;
  col += uMoonColor * pow(md, 30.0) * 0.4 * uMoon;
  col = mix(col, uMoonColor * 2.2 * crater, mdisc * uMoon);
  // stars
  if (uStars > 0.0 && h > 0.0) {
    vec2 sp = d.xz / (d.y + 0.3) * 90.0;
    float s = hash(floor(sp));
    float tw = 0.6 + 0.4 * sin(uTime * 3.0 + s * 50.0);
    col += vec3(1.0, 0.95, 0.85) * step(0.985, s) * smoothstep(0.5, 0.1, length(fract(sp) - 0.5)) * uStars * tw * h * 2.0;
  }
  // clouds
  if (uClouds > 0.0 && h > -0.02) {
    vec2 cp = d.xz / (d.y + 0.18) * 1.6 + vec2(uTime * 0.012, uTime * 0.004);
    float c = fbm(cp);
    float c2 = fbm(cp * 2.0 + 3.0);
    float cov = smoothstep(0.55 - uClouds * 0.35, 0.85, c * 0.7 + c2 * 0.4);
    vec3 cc = mix(uCloudShade, uCloudColor, smoothstep(0.3, 0.9, c2 + sd * 0.4));
    cc += uSunColor * pow(sd, 6.0) * 0.6;
    col = mix(col, cc, cov * smoothstep(-0.02, 0.15, h) * 0.95);
  }
  col += vec3(0.8, 0.85, 1.0) * uFlash * 2.0;
  gl_FragColor = vec4(col, 1.0);
}
`;

export function createSky() {
  const uniforms = {
    uTop: { value: new THREE.Color() }, uHorizon: { value: new THREE.Color() }, uBottom: { value: new THREE.Color() },
    uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunColor: { value: new THREE.Color() }, uSunSize: { value: 0.0016 },
    uMoonDir: { value: new THREE.Vector3(0, 1, 0) }, uMoonColor: { value: new THREE.Color(1, 0.3, 0.2) }, uMoon: { value: 0 },
    uStars: { value: 0 }, uClouds: { value: 0.4 }, uCloudColor: { value: new THREE.Color(1, 1, 1) }, uCloudShade: { value: new THREE.Color(0.5, 0.5, 0.6) },
    uTime: { value: 0 }, uEclipse: { value: 0 }, uFlash: { value: 0 },
  };
  const mat = new THREE.ShaderMaterial({ uniforms, vertexShader: VERT, fragmentShader: FRAG, side: THREE.BackSide, depthWrite: false, fog: false });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(500, 32, 16), mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;
  return { mesh, uniforms };
}
