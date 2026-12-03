// P3D core/lsystem — ветвление (деревья, корни, кораллы, рога) с ограничением глубины и числа ветвей.
// branches(opts, rnd) → [{a:Vector3, b:Vector3, r0, r1, depth, dir}] — отрезки; tips — концы для листвы.
// Детерминировано: всё от rnd (P3D.rng / P3D.stream).
(function (root) {
  'use strict';
  const P3D = root.P3D = root.P3D || {};

  // opts: {length, radius, depth(≤6), children[min,max], spread(рад), lenK, radK, up(тяготение вверх 0..1), gravity, maxSegments, start, dir, kink}
  function branches(opts, rnd) {
    const THREE = root.THREE;
    const o = Object.assign({ length: 3, radius: 0.2, depth: 3, children: [2, 4], spread: 0.7, lenK: 0.68, radK: 0.6, up: 0.25, gravity: 0, maxSegments: 400, kink: 0.15, startT: [0.35, 1] }, opts);
    o.depth = Math.min(6, Math.max(0, o.depth | 0));
    const segs = [], tips = [], Y = new THREE.Vector3(0, 1, 0);
    function grow(a, dir, len, r, d) {
      if (segs.length >= o.maxSegments) return;
      // ветка из 2 колен с небольшим изломом — живее прямого цилиндра
      const mid = a.clone().addScaledVector(dir, len * 0.5);
      const dir2 = dir.clone().add(new THREE.Vector3(rnd(-o.kink, o.kink), rnd(-o.kink, o.kink) * 0.5, rnd(-o.kink, o.kink))).add(Y.clone().multiplyScalar(o.up * 0.3 - o.gravity * d * 0.15)).normalize();
      const b = mid.clone().addScaledVector(dir2, len * 0.5), rm = r * (1 - (1 - o.radK) * 0.5), r1 = r * o.radK;
      segs.push({ a: a.clone(), b: mid.clone(), r0: r, r1: rm, depth: d, dir: dir.clone() });
      segs.push({ a: mid.clone(), b: b.clone(), r0: rm, r1, depth: d, dir: dir2.clone() });
      if (d >= o.depth) { tips.push({ p: b.clone(), dir: dir2.clone(), r: r1 }); return; }
      const n = Math.round(rnd(o.children[0], o.children[1] + 0.999) - 0.5), phase = rnd(0, Math.PI * 2);
      for (let i = 0; i < n; i++) {
        const t = o.startT[0] + (o.startT[1] - o.startT[0]) * (n > 1 ? i / (n - 1) : 1);
        const p = t < 0.5 ? a.clone().lerp(mid, t * 2) : mid.clone().lerp(b, (t - 0.5) * 2);
        const axis = new THREE.Vector3(Math.cos(phase + i * 2.39996), 0, Math.sin(phase + i * 2.39996)); // золотой угол
        const side = new THREE.Vector3().crossVectors(dir2, axis).normalize(); if (side.lengthSq() < 1e-6) side.set(1, 0, 0);
        const nd = dir2.clone().applyAxisAngle(side, o.spread * rnd(0.7, 1.2)).add(Y.clone().multiplyScalar(o.up)).normalize();
        grow(p, nd, len * o.lenK * rnd(0.85, 1.1), (t < 0.5 ? r : rm) * o.radK, d + 1);
      }
    }
    grow((o.start || new THREE.Vector3()).clone(), (o.dir || Y).clone().normalize(), o.length, o.radius, 0);
    return { segments: segs, tips };
  }

  // отрезки → геометрия усечённых конусов (по одному на отрезок), уже в мировых координатах
  function branchGeometry(segs, radialSeg = 6, minRadius = 0.004) {
    const THREE = root.THREE, out = [], Yv = new THREE.Vector3(0, 1, 0);
    for (const s of segs) {
      const d = new THREE.Vector3().subVectors(s.b, s.a), L = d.length(); if (L < 1e-4) continue;
      const seg = s.r0 < 0.03 ? Math.max(3, radialSeg - 2) : radialSeg;
      const g = new THREE.CylinderGeometry(Math.max(minRadius, s.r1), Math.max(minRadius, s.r0), L * 1.04, seg, 1, true);
      const q = new THREE.Quaternion().setFromUnitVectors(Yv, d.clone().normalize());
      g.applyMatrix4(new THREE.Matrix4().compose(s.a.clone().addScaledVector(d, 0.5), q, new THREE.Vector3(1, 1, 1))); out.push(g);
    }
    return out;
  }

  P3D.branches = branches;
  P3D.branchGeometry = branchGeometry;
})(typeof globalThis !== 'undefined' ? globalThis : this);
