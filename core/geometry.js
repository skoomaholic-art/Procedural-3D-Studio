// P3D core/geometry — простые тела, вращение профиля, выдавливание, трубки, повторения.
// Перенесено из хелперов игр (add, box/puv, cbox, lathe, tube, rod, pillow) и дополнено mirror/radialArray/scatter.
(function (root) {
  'use strict';
  const P3D = root.P3D = root.P3D || {};
  const T = () => root.THREE;
  const V3 = (x = 0, y = 0, z = 0) => new (T().Vector3)(x, y, z);
  const V2 = (x, y) => new (T().Vector2)(x, y);

  // меш в группу с позицией и поворотом
  function add(par, geo, m, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    const o = new (T().Mesh)(geo, m); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); par.add(o); return o;
  }
  function group(par, x = 0, y = 0, z = 0, name) { const g = new (T().Group)(); g.position.set(x, y, z); if (name) g.name = name; if (par) par.add(g); return g; }

  const box = (w, h, d, sx = 1, sy = 1, sz = 1) => new (T().BoxGeometry)(w, h, d, sx, sy, sz);
  const cyl = (rt, rb, h, seg = 8, open = false) => new (T().CylinderGeometry)(rt, rb, h, seg, 1, open);
  const sph = (r, ws = 10, hs = 8) => new (T().SphereGeometry)(r, ws, hs);
  const cone = (r, h, seg = 8) => new (T().ConeGeometry)(r, h, seg);

  // ящик с фаской r (сглаженные рёбра) — как cbox в исходной игре
  function cbox(w, h, d, r = 0.01) {
    const geo = new (T().BoxGeometry)(1, 1, 1, 3, 3, 3), p = geo.attributes.position, H = [w / 2, h / 2, d / 2];
    r = Math.min(r, H[0] * 0.8, H[1] * 0.8, H[2] * 0.8);
    for (let i = 0; i < p.count; i++) {
      const v = [p.getX(i), p.getY(i), p.getZ(i)].map((a, j) => { const s = Math.sign(a); return Math.abs(a) > 0.4 ? s * H[j] : s * (H[j] - r); });
      const c = v.map((a, j) => Math.max(-(H[j] - r), Math.min(H[j] - r, a))), dd = v.map((a, j) => a - c[j]), L = Math.hypot(dd[0], dd[1], dd[2]);
      const q = L > 1e-9 ? c.map((a, j) => a + dd[j] / L * r) : v; p.setXYZ(i, q[0], q[1], q[2]);
    }
    geo.computeVertexNormals(); return geo;
  }

  // вращение профиля: pts = [[r, y], ...]; своя развёртка (u — по кругу, v — по профилю)
  function lathe(pts, seg = 16) {
    const g = new (T().LatheGeometry)(pts.map(([r, y]) => V2(Math.max(r, 0.0005), y)), seg);
    g.userData.ownUV = true; return g;
  }

  // трубка по точкам (ремни, верёвки, ручки)
  function tube(pts, r, seg = 12, rad = 5, closed = false) {
    const g = new (T().TubeGeometry)(new (T().CatmullRomCurve3)(pts.map(p => (Array.isArray(p) ? V3(...p) : p)), closed), seg, r, rad, closed);
    g.userData.ownUV = true; return g;
  }

  // стержень между точками; r2 — радиус у конца b
  function rod(a, b, r, m, seg = 6, r2 = r) {
    const A = Array.isArray(a) ? V3(...a) : a.clone(), B = Array.isArray(b) ? V3(...b) : b.clone();
    const d = new (T().Vector3)().subVectors(B, A), L = d.length();
    const o = new (T().Mesh)(new (T().CylinderGeometry)(r2, r, L, seg), m);
    o.position.copy(A).addScaledVector(d, 0.5); o.quaternion.setFromUnitVectors(V3(0, 1, 0), d.normalize()); return o;
  }

  // суперэллипсоид L×T×D (мешок, подушка, крона)
  function pillow(L, Tt, D, ex = 0.45, ey = 0.7, ws = 16, hs = 8) {
    const geo = new (T().SphereGeometry)(1, ws, hs), p = geo.attributes.position, se = (v, e) => Math.sign(v) * Math.pow(Math.abs(v), e);
    for (let i = 0; i < p.count; i++) p.setXYZ(i, se(p.getX(i), ex) * L / 2, se(p.getY(i), ey) * Tt / 2, se(p.getZ(i), ex) * D / 2);
    geo.computeVertexNormals(); return geo;
  }

  // выдавливание плоского контура [[x,y],...] на глубину depth вдоль +z (центр по z), с фаской bevel; holes — вырезы
  function extrude(pts, depth, bevel = 0, holes = [], curveSeg = 4) {
    const THREE = T(); const s = new THREE.Shape(pts.map(([x, y]) => V2(x, y)));
    for (const h of holes) s.holes.push(new THREE.Path(h.map(([x, y]) => V2(x, y))));
    const g = new THREE.ExtrudeGeometry(s, { depth: Math.max(1e-4, depth - 2 * bevel), bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 1, curveSegments: curveSeg });
    g.translate(0, 0, -depth / 2 + bevel); return g;
  }

  // зеркальная копия детей группы по оси ('x'|'y'|'z'); полезно для симметричных деталей
  function mirror(g, axis = 'x') {
    const THREE = T(); const out = new THREE.Group(); const s = { x: [-1, 1, 1], y: [1, -1, 1], z: [1, 1, -1] }[axis];
    g.updateMatrixWorld(true);
    g.traverse(o => {
      if (!o.isMesh) return; const geo = o.geometry.clone(); geo.applyMatrix4(o.matrixWorld); geo.scale(s[0], s[1], s[2]);
      // зеркало выворачивает треугольники — меняем порядок обхода
      if (geo.index) { const a = geo.index.array; for (let i = 0; i < a.length; i += 3) { const t = a[i + 1]; a[i + 1] = a[i + 2]; a[i + 2] = t; } }
      else { const p = geo.attributes.position; for (const name of Object.keys(geo.attributes)) { const at = geo.attributes[name], k = at.itemSize; for (let i = 0; i < p.count; i += 3) for (let c = 0; c < k; c++) { const t = at.array[(i + 1) * k + c]; at.array[(i + 1) * k + c] = at.array[(i + 2) * k + c]; at.array[(i + 2) * k + c] = t; } } }
      geo.computeVertexNormals(); geo.userData.ownUV = !!o.geometry.userData.ownUV; out.add(new THREE.Mesh(geo, o.material));
    });
    return out;
  }

  // n копий по кругу радиуса r: make(i, angle) → Object3D, ставится на окружность и поворачивается к центру
  function radialArray(par, n, r, make, y = 0, a0 = 0) {
    for (let i = 0; i < n; i++) { const a = a0 + i / n * Math.PI * 2; const o = make(i, a); if (!o) continue; o.position.set(Math.sin(a) * r, y + o.position.y, Math.cos(a) * r); o.rotation.y += a; par.add(o); }
    return par;
  }

  // детерминированный разброс: rnd — P3D.rng(seed); area {x0,x1,z0,z1}; minDist — не ближе друг к другу
  function scatter(rnd, n, area, make, minDist = 0, tries = 20) {
    const pts = [];
    for (let i = 0; i < n; i++) {
      for (let t = 0; t < tries; t++) {
        const x = rnd(area.x0, area.x1), z = rnd(area.z0, area.z1);
        if (minDist > 0 && pts.some(p => Math.hypot(p[0] - x, p[1] - z) < minDist)) continue;
        pts.push([x, z]); if (make) make(i, x, z, rnd); break;
      }
    }
    return pts;
  }

  Object.assign(P3D, { V3, V2, add, group, box, cyl, sph, cone, cbox, lathe, tube, rod, pillow, extrude, mirror, radialArray, scatter });
})(typeof globalThis !== 'undefined' ? globalThis : this);
