import * as THREE from 'three';

/* Azı dişi, işaretli uzaklık fonksiyonu (SDF) ile tarif edilip "surface nets" ile ağa çevrilir.
   Hazır model dosyası gerekmez. */

type V = [number, number, number];
const clamp = THREE.MathUtils.clamp;
const lerp = THREE.MathUtils.lerp;

const smin = (a: number, b: number, k: number) => {
  const h = clamp(0.5 + (0.5 * (b - a)) / k, 0, 1);
  return lerp(b, a, h) - k * h * (1 - h);
};
const smax = (a: number, b: number, k: number) => -smin(-a, -b, k);

function roundBox(x: number, y: number, z: number, hx: number, hy: number, hz: number, r: number) {
  const qx = Math.abs(x) - hx + r, qy = Math.abs(y) - hy + r, qz = Math.abs(z) - hz + r;
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0) - r;
}

function taper(x: number, y: number, z: number, a: V, b: V, r1: number, r2: number) {
  const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2];
  const px = x - a[0], py = y - a[1], pz = z - a[2];
  const t = clamp((px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz), 0, 1);
  return Math.hypot(px - bx * t, py - by * t, pz - bz * t) - lerp(r1, r2, t);
}

function sdf(x: number, y: number, z: number) {
  // taç: boyuna doğru daralır
  const waist = 1 + 0.2 * clamp((0.55 - y) / 0.6, 0, 1);
  let crown = roundBox(x * waist, y - 0.43, z * waist, 0.66, 0.4, 0.54, 0.3) / waist;
  for (const [cx, cz, r] of [[-0.33, 0.25, 0.25], [0.33, 0.25, 0.24], [-0.32, -0.25, 0.24], [0.32, -0.25, 0.25]]) {
    crown = smin(crown, Math.hypot(x - cx, y - 0.76, z - cz) - r, 0.16);
  }
  // çiğneme yüzeyindeki çukur ve oluklar
  crown = smax(crown, -(Math.hypot(x, (y - 1.13) * 1.1, z) - 0.27), 0.16);
  crown = smax(crown, -taper(x, y, z, [-0.5, 1.0, 0], [0.5, 1.0, 0], 0.035, 0.035), 0.09);
  crown = smax(crown, -taper(x, y, z, [0, 1.0, -0.45], [0, 1.0, 0.45], 0.035, 0.035), 0.09);
  // iki kök
  let roots = Infinity;
  for (const s of [-1, 1]) {
    const rz = z * 1.18;
    roots = Math.min(roots,
      smin(taper(x, y, rz, [s * 0.24, 0.15, 0], [s * 0.43, -0.48, 0], 0.29, 0.18),
        taper(x, y, rz, [s * 0.43, -0.48, 0], [s * 0.33, -1.02, 0], 0.18, 0.055), 0.05));
  }
  return smin(crown, roots, 0.2);
}

export function createMolarGeometry(resolution = 84): THREE.BufferGeometry {
  const min: V = [-1, -1.2, -0.85], max: V = [1, 1.25, 0.85];
  const cell = (max[1] - min[1]) / resolution;
  const nx = Math.ceil((max[0] - min[0]) / cell) + 1;
  const ny = Math.ceil((max[1] - min[1]) / cell) + 1;
  const nz = Math.ceil((max[2] - min[2]) / cell) + 1;
  const at = (i: number, j: number, k: number) => i + nx * (j + ny * k);

  const field = new Float32Array(nx * ny * nz);
  for (let k = 0; k < nz; k++)
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) field[at(i, j, k)] = sdf(min[0] + i * cell, min[1] + j * cell, min[2] + k * cell);

  const positions: number[] = [], normals: number[] = [], indices: number[] = [];
  const vertexOf = new Int32Array(nx * ny * nz).fill(-1);
  const corners = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]];
  const edges = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  const e = 0.004;

  for (let k = 0; k < nz - 1; k++)
    for (let j = 0; j < ny - 1; j++)
      for (let i = 0; i < nx - 1; i++) {
        const v = corners.map(([a, b, c]) => field[at(i + a, j + b, k + c)]);
        let sx = 0, sy = 0, sz = 0, n = 0;
        for (const [a, b] of edges) {
          if (v[a] < 0 === v[b] < 0) continue;
          const t = v[a] / (v[a] - v[b]);
          sx += lerp(corners[a][0], corners[b][0], t);
          sy += lerp(corners[a][1], corners[b][1], t);
          sz += lerp(corners[a][2], corners[b][2], t);
          n++;
        }
        if (!n) continue;
        const x = min[0] + (i + sx / n) * cell, y = min[1] + (j + sy / n) * cell, z = min[2] + (k + sz / n) * cell;
        vertexOf[at(i, j, k)] = positions.length / 3;
        positions.push(x, y, z);
        const g = new THREE.Vector3(
          sdf(x + e, y, z) - sdf(x - e, y, z), sdf(x, y + e, z) - sdf(x, y - e, z), sdf(x, y, z + e) - sdf(x, y, z - e),
        ).normalize();
        normals.push(g.x, g.y, g.z);
      }

  // İşaret değiştiren her ızgara kenarı için, komşu dört hücreden bir dörtgen.
  const step = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  for (let k = 1; k < nz - 1; k++)
    for (let j = 1; j < ny - 1; j++)
      for (let i = 1; i < nx - 1; i++)
        for (let axis = 0; axis < 3; axis++) {
          const a = field[at(i, j, k)];
          const b = field[at(i + step[axis][0], j + step[axis][1], k + step[axis][2])];
          if (a < 0 === b < 0) continue;
          const u = step[(axis + 1) % 3], w = step[(axis + 2) % 3];
          const q = [
            vertexOf[at(i - u[0] - w[0], j - u[1] - w[1], k - u[2] - w[2])],
            vertexOf[at(i - w[0], j - w[1], k - w[2])],
            vertexOf[at(i, j, k)],
            vertexOf[at(i - u[0], j - u[1], k - u[2])],
          ];
          if (q.some((x) => x < 0)) continue;
          if (a >= 0) q.reverse();
          indices.push(q[0], q[1], q[2], q[0], q[2], q[3]);
        }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setIndex(indices);
  return geometry;
}
