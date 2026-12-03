// P3D core/uv — развёртка в метрах.
// generateUV: проекция каждой вершины по ближайшей оси нормали; s = 1/uvm (uvm — метров на один повтор фактуры).
// Геометрия с пометкой userData.ownUV оставляет свою развёртку (лофт, вращение) — её только масштабируют.
(function (root) {
  'use strict';
  const P3D = root.P3D = root.P3D || {};

  function generateUV(geo, uvm = 1) {
    const THREE = root.THREE, s = 1 / uvm;
    if (!geo.attributes.normal) geo.computeVertexNormals();
    const p = geo.attributes.position, n = geo.attributes.normal;
    const uv = (geo.attributes.uv && geo.attributes.uv.count === p.count) ? geo.attributes.uv : new THREE.BufferAttribute(new Float32Array(p.count * 2), 2);
    for (let i = 0; i < p.count; i++) {
      const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
      if (ax >= ay && ax >= az) uv.setXY(i, p.getZ(i) * s, p.getY(i) * s);
      else if (ay >= az) uv.setXY(i, p.getX(i) * s, p.getZ(i) * s);
      else uv.setXY(i, p.getX(i) * s, p.getY(i) * s);
    }
    geo.setAttribute('uv', uv); uv.needsUpdate = true; return geo;
  }

  function scaleUV(geo, su, sv = su) {
    const uv = geo.attributes.uv; if (!uv) return geo;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * su, uv.getY(i) * sv);
    uv.needsUpdate = true; return geo;
  }

  function ownUV(geo, su = 1, sv = su) { geo.userData.ownUV = true; if (su !== 1 || sv !== 1) scaleUV(geo, su, sv); return geo; }

  // проверка: нет NaN, растяжение в разумных пределах (отношение длины в UV к длине в метрах по рёбрам)
  function uvStretch(geo) {
    const p = geo.attributes.position, uv = geo.attributes.uv; if (!uv) return { ok: false, reason: 'no uv' };
    const idx = geo.index; const tri = idx ? idx.count / 3 : p.count / 3; const ratios = [];
    const vi = j => (idx ? idx.getX(j) : j);
    for (let t = 0; t < tri; t += Math.max(1, Math.floor(tri / 400))) {
      const a = vi(t * 3), b = vi(t * 3 + 1);
      const L = Math.hypot(p.getX(a) - p.getX(b), p.getY(a) - p.getY(b), p.getZ(a) - p.getZ(b));
      const U = Math.hypot(uv.getX(a) - uv.getX(b), uv.getY(a) - uv.getY(b));
      if (!isFinite(U)) return { ok: false, reason: 'NaN uv' };
      if (L > 1e-5 && U > 1e-7) ratios.push(U / L);
    }
    ratios.sort((x, y) => x - y);
    const med = ratios.length ? ratios[ratios.length >> 1] : 0;
    return { ok: true, median: med, p95: ratios.length ? ratios[Math.floor(ratios.length * 0.95)] : 0 };
  }

  P3D.generateUV = generateUV;
  P3D.puv = generateUV;
  P3D.scaleUV = scaleUV;
  P3D.ownUV = ownUV;
  P3D.uvStretch = uvStretch;
})(typeof globalThis !== 'undefined' ? globalThis : this);
