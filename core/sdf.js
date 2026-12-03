// P3D core/sdf — поля расстояний и сетка из них (органика, скалы, мягкие переходы, вырезы).
// Примитивы возвращают функцию (x,y,z) → расстояние (<0 внутри). Операции: union, smoothUnion, subtract, intersect.
// mesh(field, bounds, res) — «surface nets»: замкнутая сетка без самопересечений, тяжёлая операция —
// выполнять на этапе генерации, не в кадре; res ограничен 96 по умолчанию (бюджет).
// Булевы операции над готовыми сетками (CSG) в студии делаются через SDF: subtract(box, cylinder) → окно/отверстие.
(function (root) {
  'use strict';
  const P3D = root.P3D = root.P3D || {};
  const len3 = (x, y, z) => Math.sqrt(x * x + y * y + z * z);

  const sphere = (cx, cy, cz, r) => (x, y, z) => len3(x - cx, y - cy, z - cz) - r;
  const ellipsoid = (cx, cy, cz, rx, ry, rz) => (x, y, z) => { const k0 = len3((x - cx) / rx, (y - cy) / ry, (z - cz) / rz), k1 = len3((x - cx) / (rx * rx), (y - cy) / (ry * ry), (z - cz) / (rz * rz)); return k1 > 1e-9 ? k0 * (k0 - 1) / k1 : -Math.min(rx, ry, rz); };
  const box = (cx, cy, cz, hx, hy, hz, r = 0) => (x, y, z) => { const qx = Math.abs(x - cx) - hx + r, qy = Math.abs(y - cy) - hy + r, qz = Math.abs(z - cz) - hz + r; return len3(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0) - r; };
  const capsule = (a, b, r) => (x, y, z) => { const pa = [x - a[0], y - a[1], z - a[2]], ba = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]; const h = Math.max(0, Math.min(1, (pa[0] * ba[0] + pa[1] * ba[1] + pa[2] * ba[2]) / (ba[0] * ba[0] + ba[1] * ba[1] + ba[2] * ba[2]))); return len3(pa[0] - ba[0] * h, pa[1] - ba[1] * h, pa[2] - ba[2] * h) - (typeof r === 'function' ? r(h) : r); };
  const cylinderY = (cx, cz, r, y0, y1) => (x, y, z) => { const dxz = len3(x - cx, 0, z - cz) - r, dy = Math.max(y0 - y, y - y1); return Math.min(Math.max(dxz, dy), 0) + len3(Math.max(dxz, 0), Math.max(dy, 0), 0); };

  const union = (...f) => (x, y, z) => { let d = Infinity; for (const g of f) d = Math.min(d, g(x, y, z)); return d; };
  const intersect = (...f) => (x, y, z) => { let d = -Infinity; for (const g of f) d = Math.max(d, g(x, y, z)); return d; };
  const subtract = (a, ...b) => (x, y, z) => { let d = a(x, y, z); for (const g of b) d = Math.max(d, -g(x, y, z)); return d; };
  const smoothUnion = (k, ...f) => (x, y, z) => { let d = f[0](x, y, z); for (let i = 1; i < f.length; i++) { const e = f[i](x, y, z), h = Math.max(k - Math.abs(d - e), 0) / k; d = Math.min(d, e) - h * h * k * 0.25; } return d; };
  const displace = (f, amp, freq, seed = 0) => (x, y, z) => f(x, y, z) + P3D.fbm3(x * freq, y * freq, z * freq, 3, seed) * amp;

  // surface nets: bounds {min:[x,y,z], max:[x,y,z]}, res — клеток по самой длинной стороне
  function mesh(field, bounds, res = 48) {
    const THREE = root.THREE; res = Math.min(res, 160);
    const mn = bounds.min, mx = bounds.max, L = Math.max(mx[0] - mn[0], mx[1] - mn[1], mx[2] - mn[2]), h = L / res;
    const nx = Math.ceil((mx[0] - mn[0]) / h) + 1, ny = Math.ceil((mx[1] - mn[1]) / h) + 1, nz = Math.ceil((mx[2] - mn[2]) / h) + 1;
    const val = new Float32Array(nx * ny * nz), I = (i, j, k) => i + nx * (j + ny * k);
    for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) val[I(i, j, k)] = field(mn[0] + i * h, mn[1] + j * h, mn[2] + k * h);
    const vid = new Int32Array((nx - 1) * (ny - 1) * (nz - 1)).fill(-1), C = (i, j, k) => i + (nx - 1) * (j + (ny - 1) * k), pos = [];
    const corners = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]];
    const edges = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
    for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
      const v = corners.map(c => val[I(i + c[0], j + c[1], k + c[2])]); let inside = 0; v.forEach(x => { if (x < 0) inside++; }); if (inside === 0 || inside === 8) continue;
      let sx = 0, sy = 0, sz = 0, n = 0;
      for (const [a, b] of edges) { if ((v[a] < 0) === (v[b] < 0)) continue; const t = v[a] / (v[a] - v[b]); sx += corners[a][0] + (corners[b][0] - corners[a][0]) * t; sy += corners[a][1] + (corners[b][1] - corners[a][1]) * t; sz += corners[a][2] + (corners[b][2] - corners[a][2]) * t; n++; }
      vid[C(i, j, k)] = pos.length / 3; pos.push(mn[0] + (i + sx / n) * h, mn[1] + (j + sy / n) * h, mn[2] + (k + sz / n) * h);
    }
    const idx = [];
    const quad = (a, b, c, d, flip) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; if (flip) idx.push(a, c, b, a, d, c); else idx.push(a, b, c, a, c, d); };
    for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) { const s0 = val[I(i, j, k)] < 0, s1 = val[I(i + 1, j, k)] < 0; if (s0 === s1) continue; quad(vid[C(i, j - 1, k - 1)], vid[C(i, j, k - 1)], vid[C(i, j, k)], vid[C(i, j - 1, k)], !s0); }
    for (let k = 1; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) { const s0 = val[I(i, j, k)] < 0, s1 = val[I(i, j + 1, k)] < 0; if (s0 === s1) continue; quad(vid[C(i - 1, j, k - 1)], vid[C(i - 1, j, k)], vid[C(i, j, k)], vid[C(i, j, k - 1)], !s0); }
    for (let k = 0; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) { const s0 = val[I(i, j, k)] < 0, s1 = val[I(i, j, k + 1)] < 0; if (s0 === s1) continue; quad(vid[C(i - 1, j - 1, k)], vid[C(i, j - 1, k)], vid[C(i, j, k)], vid[C(i - 1, j, k)], !s0); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
  }

  P3D.sdf = { sphere, ellipsoid, box, capsule, cylinderY, union, intersect, subtract, smoothUnion, displace, mesh };
})(typeof globalThis !== 'undefined' ? globalThis : this);
