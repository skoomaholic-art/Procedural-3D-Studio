// P3D core/loft — протягивание сечений (перенесено из Tumar js/models/animals.js: loftGeo, onRing, densify, ringPatch).
// Сечение: {p:[x,y,z], w (полуширина по side), u (вверх по up), d (вниз), n (суперэллипс: 2 — эллипс, >2 — «квадратнее»)}.
// opt: seg, n, jit (лохматость), js (зерно лохматости), flat (рамка без наклона: side=x, up=y), cap (закрыть торцы),
//      uS, vS (масштаб UV: u — по обхвату, v — по длине в метрах), twist (радиан на всю длину).
(function (root) {
  'use strict';
  const P3D = root.P3D = root.P3D || {};
  const T = () => root.THREE;
  const se = (v, n) => Math.sign(v) * Math.pow(Math.abs(v), 2 / n);

  function frameAt(P, i, flat) {
    const THREE = T(), N = P.length;
    const XA = new THREE.Vector3(1, 0, 0), UP = new THREE.Vector3(0, 1, 0);
    const t = P[Math.min(N - 1, i + 1)].clone().sub(P[Math.max(0, i - 1)]).normalize();
    const ref = Math.abs(t.x) > 0.7 ? new THREE.Vector3(0, 0, 1) : XA;
    const up = flat ? UP.clone() : t.clone().cross(ref).normalize();
    const side = flat ? XA.clone() : up.clone().cross(t).normalize();
    return { t, up, side };
  }

  function loftGeo(secs, opt = {}) {
    const THREE = T();
    const seg = opt.seg || 10, N = secs.length, pos = [], uv = [], idx = [], fr = [];
    const P = secs.map(s => new THREE.Vector3(...s.p)); let L = 0; const len = [0];
    for (let i = 1; i < N; i++) { L += P[i].distanceTo(P[i - 1]); len.push(L); }
    for (let i = 0; i < N; i++) {
      const s = secs[i]; let { up, side, t } = frameAt(P, i, opt.flat);
      if (opt.twist) { const a = opt.twist * (L > 0 ? len[i] / L : 0); up = up.clone().applyAxisAngle(t, a); side = side.clone().applyAxisAngle(t, a); }
      const n = s.n || opt.n || 2, f = { c: P[i], side, up, w: s.w, u: s.u, d: s.d != null ? s.d : s.u, n }; fr.push(f);
      for (let j = 0; j <= seg; j++) {
        const a = j / seg * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
        const jj = j % seg, r = 1 + (opt.jit && i > 0 && i < N - 1 ? (Math.sin(i * 12.9898 + jj * 78.233 + (opt.js || 0)) * 43758.5453 % 1) * opt.jit : 0);
        const ex = se(ca, n) * s.w * r, ey = se(sa, n) * (sa > 0 ? f.u : f.d) * r;
        const v = P[i].clone().addScaledVector(side, ex).addScaledVector(up, ey);
        pos.push(v.x, v.y, v.z); uv.push(j / seg * (opt.uS || 1), len[i] * (opt.vS || 1));
      }
    }
    const R = seg + 1;
    for (let i = 0; i < N - 1; i++) for (let j = 0; j < seg; j++) { const a = i * R + j, b = (i + 1) * R + j, c = i * R + j + 1, d = (i + 1) * R + j + 1; idx.push(a, c, b, c, d, b); }
    if (opt.cap) { // торцы: веер из центра сечения
      for (const [i, flip] of [[0, true], [N - 1, false]]) {
        const ci = pos.length / 3; pos.push(P[i].x, P[i].y, P[i].z); uv.push(0.5, len[i] * (opt.vS || 1));
        for (let j = 0; j < seg; j++) { const a = i * R + j, b = i * R + j + 1; if (flip) idx.push(ci, b, a); else idx.push(ci, a, b); }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx); g.computeVertexNormals(); g.userData.frames = fr; g.userData.ownUV = true; return g;
  }

  function loft(par, secs, mat, opt = {}) {
    const m = new (T().Mesh)(loftGeo(secs, opt), mat); if (par) par.add(m); m.userData.frames = m.geometry.userData.frames; return m;
  }

  // точка на кольце сечения: a — угол от +side к +up, k — доля радиуса (1 — поверхность), dk — отступ наружу в метрах
  function onRing(f, a, k = 1, dk = 0) {
    const ca = Math.cos(a), sa = Math.sin(a);
    return f.c.clone().addScaledVector(f.side, se(ca, f.n) * (f.w * k + dk)).addScaledVector(f.up, se(sa, f.n) * ((sa > 0 ? f.u : f.d) * k + dk));
  }

  // промежуточные сечения (линейно) — для гладких лоскутов и креплений
  function densify(fr, k) {
    const out = [];
    for (let i = 0; i < fr.length - 1; i++) for (let s = 0; s < k; s++) {
      const t = s / k, a = fr[i], b = fr[i + 1];
      out.push({ c: a.c.clone().lerp(b.c, t), side: a.side.clone().lerp(b.side, t).normalize(), up: a.up.clone().lerp(b.up, t).normalize(), w: a.w + (b.w - a.w) * t, u: a.u + (b.u - a.u) * t, d: a.d + (b.d - a.d) * t, n: a.n });
    }
    out.push(fr[fr.length - 1]); return out;
  }

  // сечение лофта в доле длины t (0..1)
  function frameAtT(frames, t) {
    const k = Math.max(0, Math.min(1, t)) * (frames.length - 1), i = Math.min(frames.length - 2, Math.floor(k));
    if (frames.length === 1) return frames[0];
    return densify([frames[i], frames[i + 1]], 1000)[Math.round((k - i) * 1000)];
  }

  // surfacePoint(mesh|frames, t, a, dk) → {point, normal, side, up}: точка на поверхности лофта с отступом и нормалью
  function surfacePoint(src, t, a, dk = 0) {
    const frames = Array.isArray(src) ? src : (src.userData.frames || src.geometry.userData.frames);
    const f = frameAtT(frames, t), p = onRing(f, a, 1, dk), c = onRing(f, a, 0.98, dk);
    const normal = p.clone().sub(f.c).normalize(); void c;
    return { point: p, normal, side: f.side.clone(), up: f.up.clone(), frame: f };
  }

  // attach(par, src, t, a, obj, dk): ставит obj на поверхность лофта, +y объекта смотрит по нормали
  function attach(par, src, t, a, obj, dk = 0.004) {
    const THREE = T(); const s = surfacePoint(src, t, a, dk);
    obj.position.copy(s.point); obj.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), s.normal); par.add(obj); return obj;
  }

  // лоскут по кольцам лофта (грива по шее): строки — сечения, столбцы — угол от a0 до a1(i); dk(i,j) — отступ
  function ringPatch(par, fr, a0, a1, dk, mat, M = 6) {
    const THREE = T(); const pos = [], uv = [], idx = [], N = fr.length;
    for (let i = 0; i < N; i++) { const e = a1(i); for (let j = 0; j <= M; j++) { const p = onRing(fr[i], a0 + (e - a0) * j / M, 1, dk(i, j)); pos.push(p.x, p.y, p.z); uv.push(j / M * 0.4, i * 0.15); } }
    const R = M + 1; for (let i = 0; i < N - 1; i++) for (let j = 0; j < M; j++) { const a = i * R + j, b = a + 1, c = a + R, d = c + 1; idx.push(a, c, b, b, c, d); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); g.userData.ownUV = true;
    const m = new THREE.Mesh(g, mat); if (par) par.add(m); return m;
  }

  // sweep: одно и то же сечение-функция вдоль кривой. section(t) → {w,u,d,n}; curve — массив точек или THREE.Curve
  function sweep(curve, section, samples = 16, opt = {}) {
    const THREE = T(); const c = Array.isArray(curve) ? new THREE.CatmullRomCurve3(curve.map(p => (Array.isArray(p) ? new THREE.Vector3(...p) : p))) : curve;
    const secs = []; for (let i = 0; i <= samples; i++) { const t = i / samples, p = c.getPoint(t), s = section(t); secs.push(Object.assign({ p: [p.x, p.y, p.z] }, s)); }
    return loftGeo(secs, opt);
  }

  Object.assign(P3D, { superEllipse: se, loftGeo, loft, onRing, densify, frameAtT, surfacePoint, attach, ringPatch, sweep });
})(typeof globalThis !== 'undefined' ? globalThis : this);
