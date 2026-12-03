// P3D core/deformation — плавные деформации с пересчётом нормалей и границ.
// wobble — неровность шумом (мазанка, солома, кора); после сдвига нормали усредняются по совпадающим вершинам,
// иначе видны швы (правило из исходного скилла).
(function (root) {
  'use strict';
  const P3D = root.P3D = root.P3D || {};

  // нормали, усреднённые по вершинам с одинаковой позицией (сглаживание через швы UV)
  function weldNormals(geo, eps = 1e-4) {
    geo.computeVertexNormals();
    const p = geo.attributes.position, n = geo.attributes.normal, map = new Map(), q = 1 / eps;
    for (let i = 0; i < p.count; i++) {
      const k = Math.round(p.getX(i) * q) + ',' + Math.round(p.getY(i) * q) + ',' + Math.round(p.getZ(i) * q);
      let e = map.get(k); if (!e) { e = { x: 0, y: 0, z: 0, ids: [] }; map.set(k, e); }
      e.x += n.getX(i); e.y += n.getY(i); e.z += n.getZ(i); e.ids.push(i);
    }
    for (const e of map.values()) { const L = Math.hypot(e.x, e.y, e.z) || 1; for (const i of e.ids) n.setXYZ(i, e.x / L, e.y / L, e.z / L); }
    n.needsUpdate = true; return geo;
  }

  function finish(geo, smooth) { if (smooth) weldNormals(geo); else geo.computeVertexNormals(); geo.computeBoundingBox(); geo.computeBoundingSphere(); return geo; }

  // сдвиг вершин шумом: a — амплитуда (м), f — частота (1/м), seed, dir: 'normal' | 'radial' | [x,y,z]; mask(x,y,z) → 0..1
  function wobble(geo, { a = 0.02, f = 2, seed = 0, dir = 'normal', mask = null, smooth = true } = {}) {
    if (!geo.attributes.normal) geo.computeVertexNormals();
    const p = geo.attributes.position, n = geo.attributes.normal, o = seed * 13.37, N3 = P3D.n3;
    // одна и та же точка пространства → один и тот же сдвиг (совпадающие вершины на швах не расходятся)
    const nx = new Map(), q = 1e4;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = Math.round(x * q) + ',' + Math.round(y * q) + ',' + Math.round(z * q);
      let dirv = nx.get(k);
      if (!dirv) {
        if (dir === 'normal') dirv = [n.getX(i), n.getY(i), n.getZ(i)];
        else if (dir === 'radial') { const L = Math.hypot(x, z) || 1; dirv = [x / L, 0, z / L]; }
        else dirv = dir;
        nx.set(k, dirv);
      }
      const m = mask ? mask(x, y, z) : 1; if (!m) continue;
      const d = N3(x * f + o, y * f - o, z * f + o * 0.7) * a * m;
      p.setXYZ(i, x + dirv[0] * d, y + dirv[1] * d, z + dirv[2] * d);
    }
    p.needsUpdate = true; return finish(geo, smooth);
  }

  const AX = { x: 0, y: 1, z: 2 };
  function bounds(geo) { geo.computeBoundingBox(); return geo.boundingBox; }

  // bend: изгиб вдоль оси along (по умолчанию y) в сторону toward (x|z) на угол angle (рад) по всей длине
  function bend(geo, angle, along = 'y', toward = 'z') {
    if (Math.abs(angle) < 1e-6) return geo;
    const bb = bounds(geo), ai = AX[along], ti = AX[toward], L = bb.max.getComponent(ai) - bb.min.getComponent(ai), R = L / angle, p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const v = [p.getX(i), p.getY(i), p.getZ(i)], s = v[ai] - bb.min.getComponent(ai), th = s / R, r = R - v[ti];
      v[ai] = bb.min.getComponent(ai) + Math.sin(th) * r; v[ti] = R - Math.cos(th) * r; p.setXYZ(i, v[0], v[1], v[2]);
    }
    p.needsUpdate = true; return finish(geo);
  }

  // twist: закрутка вокруг оси along на angle (рад) по всей длине
  function twist(geo, angle, along = 'y') {
    const bb = bounds(geo), ai = AX[along], L = (bb.max.getComponent(ai) - bb.min.getComponent(ai)) || 1, p = geo.attributes.position;
    const [i1, i2] = [0, 1, 2].filter(k => k !== ai);
    for (let i = 0; i < p.count; i++) {
      const v = [p.getX(i), p.getY(i), p.getZ(i)], th = (v[ai] - bb.min.getComponent(ai)) / L * angle, c = Math.cos(th), s = Math.sin(th);
      const a = v[i1], b = v[i2]; v[i1] = a * c - b * s; v[i2] = a * s + b * c; p.setXYZ(i, v[0], v[1], v[2]);
    }
    p.needsUpdate = true; return finish(geo);
  }

  // taper: сужение к концу оси along: масштаб от 1 до k
  function taper(geo, k, along = 'y') {
    const bb = bounds(geo), ai = AX[along], L = (bb.max.getComponent(ai) - bb.min.getComponent(ai)) || 1, p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const v = [p.getX(i), p.getY(i), p.getZ(i)], s = 1 + (k - 1) * (v[ai] - bb.min.getComponent(ai)) / L;
      for (let c = 0; c < 3; c++) if (c !== ai) v[c] *= s; p.setXYZ(i, v[0], v[1], v[2]);
    }
    p.needsUpdate = true; return finish(geo);
  }

  // sag: провисание (ткань, тент, верёвка между опорами) вниз по y, максимум depth посередине оси along
  function sag(geo, depth, along = 'x') {
    const bb = bounds(geo), ai = AX[along], L = (bb.max.getComponent(ai) - bb.min.getComponent(ai)) || 1, p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) { const t = ([p.getX(i), p.getY(i), p.getZ(i)][ai] - bb.min.getComponent(ai)) / L; p.setY(i, p.getY(i) - Math.sin(t * Math.PI) * depth); }
    p.needsUpdate = true; return finish(geo);
  }

  Object.assign(P3D, { weldNormals, wobble, bend, twist, taper, sag });
})(typeof globalThis !== 'undefined' ? globalThis : this);
