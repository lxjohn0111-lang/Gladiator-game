import * as THREE from 'three';

// A tiny procedural environment (warm sky above, sand below) used only by metals,
// so blades, bronze and armour catch highlights instead of rendering flat black.
let envTex = null;
export function initEnv(renderer) {
  const scene = new THREE.Scene();
  const geo = new THREE.SphereGeometry(10, 32, 16);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `varying vec3 vP; void main(){ vec3 d = normalize(vP); float h = d.y;
      vec3 sky = mix(vec3(1.2,1.05,0.85), vec3(0.45,0.6,0.85), smoothstep(0.0,0.8,h));
      vec3 ground = mix(vec3(0.55,0.4,0.25), vec3(0.18,0.12,0.08), smoothstep(0.0,-0.6,h));
      vec3 c = h > 0.0 ? sky : ground;
      c += vec3(3.0,2.6,2.0) * pow(max(dot(d, normalize(vec3(0.4,0.8,-0.4))),0.0), 64.0);
      gl_FragColor = vec4(c, 1.0); }`,
  });
  scene.add(new THREE.Mesh(geo, mat));
  const pm = new THREE.PMREMGenerator(renderer);
  envTex = pm.fromScene(scene, 0.02).texture;
  pm.dispose();
  return envTex;
}
export function getEnv() { return envTex; }
/** Attach env reflections to every metallic material in a hierarchy. */
export function applyEnv(root, intensity = 1) {
  if (!envTex) return;
  root.traverse((o) => {
    const ms = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
    for (const m of ms) if (m.isMeshStandardMaterial && m.metalness > 0.3 && !m.envMap) { m.envMap = envTex; m.envMapIntensity = intensity; m.needsUpdate = true; }
  });
}
