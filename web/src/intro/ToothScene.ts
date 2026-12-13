import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { createMolarGeometry } from './molar';

const smooth = (a: number, b: number, v: number) => THREE.MathUtils.smoothstep(v, a, b);
const mix = THREE.MathUtils.lerp;
const LIME = 0xd4f26a;

/** Lekeli mineyi ve temizleme çizgisini standart malzemenin üstüne ekler. */
function enamel(sweep: { value: number }) {
  const material = new THREE.MeshPhysicalMaterial({
    color: 0xf6f4ec, roughness: 0.24, clearcoat: 1, clearcoatRoughness: 0.12, envMapIntensity: 0.85,
  });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uSweep = sweep;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vObj;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvObj = position;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vObj; uniform float uSweep;
        float hash(vec3 p){ return fract(sin(dot(p, vec3(127.1,311.7,74.7))) * 43758.5453); }
        float noise(vec3 p){ vec3 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
          return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x), mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),
                     mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x), mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y), f.z); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float root = 1.0 - smoothstep(-0.15, 0.3, vObj.y);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.80,0.71,0.55), root * 0.45);
        float n = noise(vObj*5.0)*0.65 + noise(vObj*13.0)*0.35;
        float dirty = step(vObj.y, uSweep);
        float stain = smoothstep(0.46, 0.66, n + (1.0 - smoothstep(0.0, 0.45, abs(vObj.y - 0.2))) * 0.18);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.50,0.33,0.08), stain * dirty * 0.85);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.78,0.66,0.34), dirty * 0.3);`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        float line = 1.0 - smoothstep(0.0, 0.035, abs(vObj.y - uSweep));
        totalEmissiveRadiance += vec3(0.62,0.9,0.14) * line * step(-1.15, uSweep) * step(uSweep, 1.15);`);
  };
  return material;
}

function toothbrush() {
  const brush = new THREE.Group();
  const body = new THREE.MeshPhysicalMaterial({ color: LIME, roughness: 0.3, clearcoat: 1 });
  const white = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5 });
  const teal = new THREE.MeshStandardMaterial({ color: 0x2bb3a3, roughness: 0.5 });
  const handle = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 1.5, 6, 16), body);
  handle.rotation.z = Math.PI / 2;
  handle.position.x = 1.15;
  const head = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.42, 6, 16), body);
  head.rotation.z = Math.PI / 2;
  brush.add(handle, head);
  const bristle = new THREE.CylinderGeometry(0.018, 0.018, 0.2, 6);
  for (let i = 0; i < 9; i++)
    for (let j = 0; j < 3; j++) {
      const b = new THREE.Mesh(bristle, i % 2 ? teal : white);
      b.rotation.x = Math.PI / 2;
      b.position.set(-0.24 + i * 0.06, (j - 1) * 0.055, -0.17);
      brush.add(b);
    }
  return brush;
}

function sparkleTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  g.translate(32, 32);
  g.fillStyle = '#fff';
  g.beginPath();
  g.moveTo(0, -30);
  for (const [x, y] of [[30, 0], [0, 30], [-30, 0], [0, -30]]) g.quadraticCurveTo(0, 0, x, y);
  g.fill();
  return new THREE.CanvasTexture(c);
}

export class ToothScene {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(32, 1, 0.1, 50);
  private rig = new THREE.Group();
  private tooth: THREE.Mesh;
  private brush = toothbrush();
  private sweep = { value: 1.3 };
  private rings: THREE.Mesh[] = [];
  private sparkles: THREE.Sprite[] = [];
  private wide = true;

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    const key = new THREE.DirectionalLight(0xffffff, 1.6);
    key.position.set(2, 3, 4);
    const rim = new THREE.DirectionalLight(LIME, 2.2);
    rim.position.set(-4, 0, -2);
    this.scene.add(key, rim);

    this.tooth = new THREE.Mesh(createMolarGeometry(), enamel(this.sweep));
    this.rig.add(this.tooth);

    const ringMaterial = new THREE.MeshBasicMaterial({ color: LIME, transparent: true, opacity: 0.8 });
    for (const [radius, tilt] of [[1.55, 1.25], [1.85, 1.75]]) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(radius, 0.006, 8, 160), ringMaterial.clone());
      ring.rotation.x = tilt;
      this.rings.push(ring);
      this.rig.add(ring);
    }

    const map = sparkleTexture();
    for (const [x, y, z, s] of [[-1.05, 0.95, 0.4, 0.34], [1.1, 0.55, 0.3, 0.22], [0.75, 1.3, 0.2, 0.16], [-0.95, -0.4, 0.5, 0.18], [1.0, -0.75, 0.4, 0.26]]) {
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map, color: LIME, transparent: true, depthWrite: false }));
      sprite.position.set(x, y, z);
      sprite.userData.size = s;
      this.sparkles.push(sprite);
      this.rig.add(sprite);
    }

    this.scene.add(this.rig, this.brush);
    this.camera.position.set(0, 0, 7);
  }

  resize(width: number, height: number) {
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.wide = width / height > 1.05;
  }

  /** p: 0–1 arası kaydırma ilerlemesi, t: saniye. */
  render(p: number, t: number) {
    const cleaning = smooth(0.22, 0.52, p);
    const show = smooth(0.55, 0.72, p);
    const settle = smooth(0.8, 0.97, p);
    this.sweep.value = mix(1.3, -1.3, cleaning);

    // Geniş ekranda diş sağda, dar ekranda üstte durur; yazılar diğer tarafta.
    const halfH = Math.tan(THREE.MathUtils.degToRad(16)) * 7;
    const halfW = halfH * this.camera.aspect;
    const x = this.wide ? halfW * 0.42 : 0;
    const y = this.wide ? 0 : halfH * 0.42;
    const base = this.wide ? 1.12 : Math.min(0.82, halfW * 0.56);

    this.rig.position.set(x, y + Math.sin(t * 1.1) * 0.04, 0);
    this.rig.scale.setScalar(base * mix(1, 1.12, show) * mix(1, 0.86, settle));
    this.tooth.rotation.y = -0.5 + p * Math.PI * 2 + Math.sin(t * 0.5) * 0.12 + 0.5 * settle;
    this.tooth.rotation.x = 0.1 + Math.sin(show * Math.PI) * 0.75; // çiğneme yüzeyini göster
    this.tooth.rotation.z = mix(-0.08, 0.08, settle);

    const visit = smooth(0.17, 0.26, p) * (1 - smooth(0.5, 0.58, p));
    this.brush.visible = visit > 0.01;
    const sweepY = THREE.MathUtils.clamp(this.sweep.value, -0.9, 0.95);
    this.brush.position.set(x + Math.sin(t * 9) * 0.2 * base + (1 - visit) * 5, y + sweepY * base, 1.05 * base);
    this.brush.scale.setScalar(base);
    this.brush.rotation.set(-1.05, 0, -0.12);

    this.rings.forEach((ring, i) => {
      (ring.material as THREE.MeshBasicMaterial).opacity = show * 0.75;
      ring.rotation.z = t * (i ? -0.12 : 0.18);
      ring.rotation.y = Math.sin(t * 0.3 + i) * 0.25;
    });
    this.sparkles.forEach((s, i) => {
      const pulse = 0.7 + 0.3 * Math.sin(t * 2.4 + i * 1.7);
      s.scale.setScalar(s.userData.size * pulse * smooth(0.48, 0.62, p));
    });

    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    this.scene.traverse((o) => {
      if (o instanceof THREE.Mesh) { o.geometry.dispose(); (o.material as THREE.Material).dispose(); }
    });
    this.scene.environment?.dispose();
    this.renderer.dispose();
  }
}
