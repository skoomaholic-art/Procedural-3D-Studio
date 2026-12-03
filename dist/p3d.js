/* Procedural 3D Studio v2.1.0 — dist/p3d.js, собран scripts/bundle.js. Нужен глобальный THREE (r128+). */

/* ---- core/random.js ---- */
// P3D core/random — детерминированная случайность.
// Алгоритм перенесён из Tumar без изменений (Park–Miller, множитель 16807): смена алгоритма поменяла бы
// уже утверждённые модели. Независимые потоки (ветки, листья, материал) — через stream(seed, 'имя').
(function (root) {
  'use strict';
  const P3D = root.P3D = root.P3D || {};

  // rng(seed) → функция r(a=0, b=1); тот же код, что в Tumar js/models/buildings*.js
  function rng(seed) {
    let s = (Math.abs(seed | 0) % 2147483646) + 1;
    return (a = 0, b = 1) => { s = (s * 16807) % 2147483647; return a + (b - a) * ((s - 1) / 2147483646); };
  }

  // FNV-1a по строке → 32-битное целое
  function hashString(str) {
    let h = 0x811c9dc5;
    for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
    return h >>> 0;
  }

  // отдельный поток для части модели: stream(42,'leaves') не зависит от того, сколько чисел взяли ветки
  function stream(seed, name) { return rng(((seed | 0) ^ hashString(String(name))) & 0x7fffffff); }

  // обёртка с удобными методами
  function random(seed) {
    const r = rng(seed);
    r.int = (a, b) => Math.floor(r(a, b + 1));
    r.pick = arr => arr[Math.floor(r(0, arr.length)) % arr.length];
    r.sign = () => (r() < 0.5 ? -1 : 1);
    r.chance = p => r() < p;
    r.jitter = (v, k) => v * (1 + r(-k, k));
    r.gauss = () => { let s = 0; for (let i = 0; i < 4; i++) s += r(); return (s - 2) / 0.577; };
    return r;
  }

  P3D.rng = rng;
  P3D.seededRandom = rng;
  P3D.hashString = hashString;
  P3D.stream = stream;
  P3D.random = random;
})(typeof globalThis !== 'undefined' ? globalThis : this);


/* ---- core/noise.js ---- */
// P3D core/noise — 3D value noise (тот же h3/n3, что в Tumar buildings.js) и фрактальная сумма.
(function (root) {
  'use strict';
  const P3D = root.P3D = root.P3D || {};
  const fr = x => x - Math.floor(x);
  const h3 = (x, y, z) => fr(Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453);

  // значение в [-1, 1]
  function n3(x, y, z) {
    const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), s = t => t * t * (3 - 2 * t);
    const a = s(x - X), b = s(y - Y), c = s(z - Z), L = (i, j, k) => h3(X + i, Y + j, Z + k), l = (p, q, t) => p + (q - p) * t;
    return l(l(l(L(0, 0, 0), L(1, 0, 0), a), l(L(0, 1, 0), L(1, 1, 0), a), b),
             l(l(L(0, 0, 1), L(1, 0, 1), a), l(L(0, 1, 1), L(1, 1, 1), a), b), c) * 2 - 1;
  }

  // fbm: octaves слоёв, каждый вдвое чаще и слабее; seed сдвигает поле
  function fbm3(x, y, z, octaves = 3, seed = 0) {
    let sum = 0, amp = 1, f = 1, norm = 0; const o = seed * 17.17;
    for (let i = 0; i < octaves; i++) { sum += amp * n3(x * f + o, y * f - o, z * f + o * 0.5); norm += amp; amp *= 0.5; f *= 2; }
    return sum / norm;
  }

  P3D.noise3D = n3;
  P3D.n3 = n3;
  P3D.h3 = h3;
  P3D.fbm3 = fbm3;
})(typeof globalThis !== 'undefined' ? globalThis : this);


/* ---- core/uv.js ---- */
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


/* ---- core/materials.js ---- */
// P3D core/materials — материалы-слоты '<модель>.<часть>' с кэшем.
// Имя слота хранится в material.name и material.userData.slot (как в Tumar): по нему MODELS.skinSlots
// подставляет картинку tex/models/<слот>.png. userData.uvm — метров на повтор фактуры (для generateUV при склейке).
// Фактура по умолчанию берётся у игры: если есть глобальная MT(color, tex, rep, o) (Tumar) — через неё,
// иначе через P3D.config.texture(name, rep) → THREE.Texture | null, иначе просто цвет.
(function (root) {
  'use strict';
  const P3D = root.P3D = root.P3D || {};
  P3D.config = P3D.config || {};
  const CACHE = new Map();

  function baseMaterial(color, tex, o) {
    const THREE = root.THREE;
    if (o.standard) { // выборочный PBR там, где оправдано (стекло, мокрый металл)
      const p = Object.assign({ color }, o); delete p.standard;
      const map = tex && P3D.config.texture ? P3D.config.texture(tex, 1) : null; if (map) p.map = map;
      return new THREE.MeshStandardMaterial(p);
    }
    if (tex && typeof root.MT === 'function') return root.MT(color, tex, 1, o);
    const p = Object.assign({ color }, o);
    const map = tex && P3D.config.texture ? P3D.config.texture(tex, 1) : null; if (map) p.map = map;
    return new THREE.MeshLambertMaterial(p);
  }

  // material('horse.coat', 0x4a3222, {tex:'fur.jpg', uvm:.5, side:'double', keep:false})
  function material(slot, color = 0x888888, opts = {}) {
    const THREE = root.THREE;
    const o = Object.assign({}, opts.mat || {});
    if (opts.side === 'double') o.side = THREE.DoubleSide;
    if (opts.transparent) { o.transparent = true; o.opacity = opts.opacity != null ? opts.opacity : 1; }
    if (opts.emissive != null) o.emissive = opts.emissive;
    if (opts.standard) o.standard = true;
    const key = [slot, color, opts.tex || '', opts.uvm || 1, opts.side || '', opts.transparent ? 1 : 0, opts.emissive || '', opts.standard ? 1 : 0, JSON.stringify(opts.mat || {})].join('|');
    if (CACHE.has(key)) return CACHE.get(key);
    const m = baseMaterial(color, opts.tex, o);
    m.name = slot; m.userData.slot = slot; m.userData.uvm = opts.uvm || 1;
    if (opts.keep) m.userData.keep = true;
    if (opts.noShadow) m.userData.noShadow = true;
    CACHE.set(key, m); return m;
  }

  // фабрика на одну модель: const mt = P3D.materials('oak'); mt('bark', 0x5a4632, {tex:'wood.jpg', uvm:.8})
  function materials(model) { return (part, color, opts) => material(model + '.' + part, color, opts); }

  // осветлить/затемнить цвет (как shade() в Tumar)
  function shade(c, k) {
    const r = Math.min(255, ((c >> 16) & 255) * k) | 0, g = Math.min(255, ((c >> 8) & 255) * k) | 0, b = Math.min(255, (c & 255) * k) | 0;
    return (r << 16) | (g << 8) | b;
  }
  function mix(c1, c2, t) {
    const a = [(c1 >> 16) & 255, (c1 >> 8) & 255, c1 & 255], b = [(c2 >> 16) & 255, (c2 >> 8) & 255, c2 & 255];
    const o = a.map((v, i) => Math.round(v + (b[i] - v) * t));
    return (o[0] << 16) | (o[1] << 8) | o[2];
  }
  function parseColor(c) { return typeof c === 'string' ? parseInt(c.replace('#', ''), 16) : c; }

  function clearMaterialCache() { CACHE.forEach(m => m.dispose && m.dispose()); CACHE.clear(); }

  P3D.material = material;
  P3D.materials = materials;
  P3D.shade = shade;
  P3D.mixColor = mix;
  P3D.parseColor = parseColor;
  P3D.clearMaterialCache = clearMaterialCache;
  P3D._materialCache = CACHE;
})(typeof globalThis !== 'undefined' ? globalThis : this);


/* ---- core/geometry.js ---- */
// P3D core/geometry — простые тела, вращение профиля, выдавливание, трубки, повторения.
// Перенесено из хелперов Tumar (add, box/puv, cbox, lathe, tube, rod, pillow) и дополнено mirror/radialArray/scatter.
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

  // ящик с фаской r (сглаженные рёбра) — как cbox в Tumar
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


/* ---- core/loft.js ---- */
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


/* ---- core/deformation.js ---- */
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


/* ---- core/merge.js ---- */
// P3D core/merge — склейка (обязательна: иначе тормозит на телефоне).
// bake(root): всё в одну систему координат, по одному мешу на (материал + набор атрибутов); низ на y=0, центр по x/z в 0.
//   Геометрия без своей развёртки (без userData.ownUV) получает UV в метрах по material.userData.uvm.
//   Материалы с userData.keep (пятно AO, невидимые габариты) переносятся как есть.
// bakeJoints(root): для подвижных фигур — склейка ВНУТРИ каждого шарнира-группы; шарниры, их имена и
//   ссылки в userData сохраняются. Узлы с userData.noMerge (глаза, рот, крепления) остаются отдельными.
(function (root) {
  'use strict';
  const P3D = root.P3D = root.P3D || {};
  const T = () => root.THREE;

  function signature(geo) { return Object.keys(geo.attributes).filter(k => ['position', 'normal', 'uv', 'color'].includes(k)).sort().join(','); }

  function prepare(o, matrix) {
    let g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    const own = !!o.geometry.userData.ownUV;
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(k)) g.deleteAttribute(k);
    g.applyMatrix4(matrix);
    if (!g.attributes.normal) g.computeVertexNormals();
    // отрицательный масштаб (зеркало) выворачивает грани
    if (matrix.determinant() < 0) { const flip = at => { const k = at.itemSize, a = at.array; for (let i = 0; i < at.count; i += 3) for (let c = 0; c < k; c++) { const t = a[(i + 1) * k + c]; a[(i + 1) * k + c] = a[(i + 2) * k + c]; a[(i + 2) * k + c] = t; } }; Object.values(g.attributes).forEach(flip); g.computeVertexNormals(); }
    const uvm = (o.material && o.material.userData && o.material.userData.uvm) || 1;
    if (!own) P3D.generateUV(g, uvm);
    else if (!g.attributes.uv) g.setAttribute('uv', new (T().BufferAttribute)(new Float32Array(g.attributes.position.count * 2), 2));
    return g;
  }

  function concat(list) {
    const THREE = T(); const attrs = Object.keys(list[0].attributes); let n = 0; list.forEach(g => (n += g.attributes.position.count));
    const out = new THREE.BufferGeometry();
    for (const a of attrs) { const k = list[0].attributes[a].itemSize, arr = new Float32Array(n * k); let off = 0; for (const g of list) { arr.set(g.attributes[a].array, off); off += g.attributes[a].array.length; } out.setAttribute(a, new THREE.BufferAttribute(arr, k)); }
    list.forEach(g => g.dispose()); return out;
  }

  function bake(rootObj, opts = {}) {
    const THREE = T(); const center = opts.center !== false, ground = opts.ground !== false;
    rootObj.updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(rootObj.matrixWorld).invert();
    const by = new Map(), kept = [];
    rootObj.traverse(o => {
      if (!o.isMesh || o.isInstancedMesh) return;
      const mtx = new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld);
      if (o.material && o.material.userData && o.material.userData.keep) { const c = new THREE.Mesh(o.geometry.clone().applyMatrix4(mtx), o.material); c.name = o.name; kept.push(c); return; }
      const g = prepare(o, mtx), key = o.material.uuid + '|' + signature(g);
      if (!by.has(key)) by.set(key, { mat: o.material, list: [] }); by.get(key).list.push(g);
    });
    const out = new THREE.Group(), bb = new THREE.Box3();
    for (const { mat, list } of by.values()) { const mg = concat(list); mg.computeBoundingBox(); bb.union(mg.boundingBox); const m = new THREE.Mesh(mg, mat); m.name = mat.name; out.add(m); }
    kept.forEach(k => out.add(k));
    if (!bb.isEmpty()) {
      const sx = center ? -(bb.min.x + bb.max.x) / 2 : 0, sz = center ? -(bb.min.z + bb.max.z) / 2 : 0, sy = ground ? -bb.min.y : 0;
      out.children.forEach(c => { c.geometry.translate(sx, sy, sz); c.geometry.computeBoundingBox(); c.geometry.computeBoundingSphere(); });
    }
    applyShadows(out, opts.shadowMin);
    out.userData = Object.assign({}, rootObj.userData, { baked: true });
    return out;
  }

  // мелочь меньше shadowMin (по умолчанию 7 см) не отбрасывает тень
  function applyShadows(g, minSize = 0.07) {
    g.traverse(o => {
      if (!o.isMesh) return; o.receiveShadow = true; o.geometry.computeBoundingBox();
      const s = o.geometry.boundingBox.getSize(new (T().Vector3)());
      o.castShadow = !(o.material.userData && o.material.userData.noShadow) && Math.max(s.x, s.y, s.z) >= minSize;
    });
    return g;
  }

  // склейка внутри каждого узла: дети-меши узла с одинаковым материалом → один меш; узлы-группы остаются
  function bakeJoints(node) {
    const THREE = T();
    for (const c of [...node.children]) if ((c.isGroup || c.type === 'Object3D') && !c.userData.noMerge) bakeJoints(c);
    const by = new Map();
    for (const c of [...node.children]) {
      if (!c.isMesh || c.isInstancedMesh || c.isSkinnedMesh || c.userData.noMerge || (c.material.userData && c.material.userData.keep)) continue;
      c.updateMatrix(); const g = prepare(c, c.matrix), key = c.material.uuid + '|' + signature(g);
      if (!by.has(key)) by.set(key, { mat: c.material, list: [], src: [] }); const e = by.get(key); e.list.push(g); e.src.push(c);
    }
    for (const { mat, list, src } of by.values()) {
      if (src.length < 2) continue;
      const m = new THREE.Mesh(concat(list), mat); m.name = mat.name;
      src.forEach(s => node.remove(s)); node.add(m);
    }
    return node;
  }

  function disposeTree(o) { o.traverse(c => { if (c.geometry) c.geometry.dispose(); }); }

  P3D.bake = bake;
  P3D.mergeMeshes = bake;
  P3D.bakeJoints = bakeJoints;
  P3D.applyShadows = applyShadows;
  P3D.disposeTree = disposeTree;
})(typeof globalThis !== 'undefined' ? globalThis : this);


/* ---- core/measure.js ---- */
// P3D core/measure — метрики и техническая проверка модели.
// measureModel(obj) → {meshes, materials, triangles, vertices, size, box, slots, drawCallsEstimate}
// validateMesh(obj, expect) → {ok, errors[], warnings[], metrics}
// geometryHash(obj) → строка: одинакова для одинаковой геометрии (проверка детерминизма)
(function (root) {
  'use strict';
  const P3D = root.P3D = root.P3D || {};
  const T = () => root.THREE;

  function measureModel(obj) {
    const THREE = T(); obj.updateMatrixWorld(true);
    let meshes = 0, tris = 0, verts = 0; const mats = new Set(), slots = new Set(); const box = new THREE.Box3();
    obj.traverse(o => {
      if (!o.isMesh) return; const ms = Array.isArray(o.material) ? o.material : [o.material];
      if (ms.every(m => m && m.visible === false)) return;
      meshes++; ms.forEach(m => { mats.add(m.uuid); if (m.userData && m.userData.slot) slots.add(m.userData.slot); });
      const g = o.geometry, n = g.index ? g.index.count / 3 : g.attributes.position.count / 3;
      const inst = o.isInstancedMesh ? o.count : 1; tris += n * inst; verts += g.attributes.position.count;
      if (!(o.material.userData && o.material.userData.ao)) { g.computeBoundingBox(); box.union(g.boundingBox.clone().applyMatrix4(o.matrixWorld)); }
    });
    const size = box.isEmpty() ? new THREE.Vector3() : box.getSize(new THREE.Vector3());
    const r = v => Math.round(v * 1000) / 1000;
    return {
      meshes, materials: mats.size, triangles: Math.round(tris), vertices: verts, slots: [...slots].sort(),
      size: { x: r(size.x), y: r(size.y), z: r(size.z) },
      box: box.isEmpty() ? null : { min: [r(box.min.x), r(box.min.y), r(box.min.z)], max: [r(box.max.x), r(box.max.y), r(box.max.z)] },
      drawCallsEstimate: meshes
    };
  }

  function checkGeometry(g, name, errors, warnings) {
    const p = g.attributes.position; if (!p) { errors.push(name + ': нет position'); return; }
    for (const [k, a] of Object.entries(g.attributes)) for (let i = 0; i < a.array.length; i++) if (!isFinite(a.array[i])) { errors.push(name + ': NaN/Infinity в ' + k); break; }
    const idx = g.index; let degen = 0; const nT = idx ? idx.count / 3 : p.count / 3;
    if (idx) for (let i = 0; i < idx.count; i++) if (idx.getX(i) >= p.count) { errors.push(name + ': индекс за пределами'); break; }
    const vi = j => (idx ? idx.getX(j) : j);
    for (let t = 0; t < nT; t++) {
      const a = vi(t * 3), b = vi(t * 3 + 1), c = vi(t * 3 + 2);
      const ux = p.getX(b) - p.getX(a), uy = p.getY(b) - p.getY(a), uz = p.getZ(b) - p.getZ(a), vx = p.getX(c) - p.getX(a), vy = p.getY(c) - p.getY(a), vz = p.getZ(c) - p.getZ(a);
      const cx = uy * vz - uz * vy, cy = uz * vx - ux * vz, cz = ux * vy - uy * vx; if (Math.hypot(cx, cy, cz) < 1e-12) degen++;
    }
    if (degen > nT * 0.05 && degen > 10) warnings.push(name + ': вырожденных граней ' + degen + ' из ' + Math.round(nT));
    if (!g.attributes.uv) warnings.push(name + ': нет UV');
  }

  // expect: {height, width, depth, tol(доля, .1), maxMeshes, maxTriangles, ground(true), centered(true), requireSlots(true)}
  function validateMesh(obj, expect = {}) {
    const errors = [], warnings = [], m = measureModel(obj);
    obj.traverse(o => { if (o.isMesh) checkGeometry(o.geometry, o.name || (o.material && o.material.name) || 'mesh', errors, warnings); });
    if (expect.requireSlots !== false) obj.traverse(o => { if (o.isMesh && !(o.material.userData && o.material.userData.slot)) warnings.push('материал без слота: ' + (o.material.name || o.material.type)); });
    if (m.box) {
      if (expect.ground !== false && Math.abs(m.box.min[1]) > 0.02) errors.push('основание не на y=0 (min.y=' + m.box.min[1] + ')');
      if (expect.centered !== false) { const cx = (m.box.min[0] + m.box.max[0]) / 2, cz = (m.box.min[2] + m.box.max[2]) / 2; if (Math.abs(cx) > Math.max(0.05, m.size.x * 0.1) || Math.abs(cz) > Math.max(0.05, m.size.z * 0.1)) warnings.push('центр не в 0 (x=' + cx.toFixed(2) + ', z=' + cz.toFixed(2) + ')'); }
    } else errors.push('пустая модель');
    const tol = expect.tol != null ? expect.tol : 0.1;
    for (const [k, ax] of [['height', 'y'], ['width', 'x'], ['depth', 'z']]) if (expect[k] != null && Math.abs(m.size[ax] - expect[k]) > expect[k] * tol) errors.push(k + ': ' + m.size[ax] + ' м вместо ' + expect[k] + ' ±' + Math.round(tol * 100) + '%');
    if (expect.maxMeshes != null && m.meshes > expect.maxMeshes) warnings.push('мешей ' + m.meshes + ' > ' + expect.maxMeshes);
    if (expect.maxTriangles != null && m.triangles > expect.maxTriangles) errors.push('треугольников ' + m.triangles + ' > бюджета ' + expect.maxTriangles);
    return { ok: errors.length === 0, errors, warnings: [...new Set(warnings)], metrics: m };
  }

  function geometryHash(obj, digits = 4) {
    obj.updateMatrixWorld(true); let h = 0x811c9dc5; const q = Math.pow(10, digits);
    const mix = v => { h ^= (v | 0); h = Math.imul(h, 0x01000193) >>> 0; };
    obj.traverse(o => {
      if (!o.isMesh) return; const p = o.geometry.attributes.position, e = o.matrixWorld.elements;
      for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); mix(Math.round((e[0] * x + e[4] * y + e[8] * z + e[12]) * q)); mix(Math.round((e[1] * x + e[5] * y + e[9] * z + e[13]) * q)); mix(Math.round((e[2] * x + e[6] * y + e[10] * z + e[14]) * q)); }
      mix(P3D.hashString((o.material && o.material.name) || ''));
    });
    return h.toString(16).padStart(8, '0');
  }

  Object.assign(P3D, { measureModel, validateMesh, geometryHash });
})(typeof globalThis !== 'undefined' ? globalThis : this);


/* ---- core/registry.js ---- */
// P3D core/registry — генераторы с версиями и схемой параметров, пресеты с наследованием, адаптер к MODELS.
//
// Генератор:  P3D.defineGenerator({id:'nature.tree', version:'2.0.0', category:'nature', params:{height:{type:'number',min:.5,max:40,default:7}, ...}, build(p, ctx)→THREE.Group})
// Пресет:     {id:'oak.young', generator:'nature.tree@2.0.0', seed:42, params:{...}}  или  {id, extends:'oak.base@1.0.0', seed, overrides:{...}}
// Сборка:     P3D.build('nature.tree', params, seed) / P3D.buildPreset(preset, lookup)
// MODELS:     P3D.installInto(MODELS, presets) — каждый пресет регистрируется как MODELS.define(id, ()=>группа).
//             Контракт MODELS (define/get/swap/place/along/instanced) не меняется: это адаптер, а не второй реестр.
(function (root) {
  'use strict';
  const P3D = root.P3D = root.P3D || {};
  const GENS = {};

  function cmpVer(a, b) { const x = String(a).split('.').map(Number), y = String(b).split('.').map(Number); for (let i = 0; i < 3; i++) { if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) - (y[i] || 0); } return 0; }
  function parseRef(ref) { const [id, ver] = String(ref).split('@'); return { id, version: ver || null }; }

  function defineGenerator(def) {
    if (!def.id || !def.version || typeof def.build !== 'function') throw new Error('генератор: нужны id, version, build');
    (GENS[def.id] = GENS[def.id] || {})[def.version] = def; return def;
  }

  // версия: точная, либо совместимая (тот же major, не меньше указанной); без версии — последняя
  function getGenerator(ref) {
    const { id, version } = parseRef(ref), all = GENS[id]; if (!all) throw new Error('нет генератора ' + id);
    if (version && all[version]) return all[version];
    const vs = Object.keys(all).sort(cmpVer);
    if (!version) return all[vs[vs.length - 1]];
    const major = version.split('.')[0], ok = vs.filter(v => v.split('.')[0] === major && cmpVer(v, version) >= 0);
    if (!ok.length) throw new Error('нет совместимой версии ' + id + '@' + version + ' (есть ' + vs.join(', ') + ')');
    return all[ok[ok.length - 1]];
  }

  function listGenerators() { return Object.entries(GENS).map(([id, vs]) => ({ id, versions: Object.keys(vs).sort(cmpVer), category: Object.values(vs)[0].category })); }

  // проверка и заполнение параметров по схеме генератора
  function validateParams(schema, params = {}) {
    const out = {}, errors = [];
    for (const k of Object.keys(params)) if (!schema[k]) errors.push('неизвестный параметр ' + k);
    for (const [k, s] of Object.entries(schema)) {
      let v = params[k] !== undefined ? params[k] : s.default;
      if (v === undefined) { if (s.required) errors.push('нет параметра ' + k); continue; }
      if (s.type === 'number' || s.type === 'integer') {
        if (typeof v !== 'number' || !isFinite(v)) { errors.push(k + ': не число'); continue; }
        if (s.type === 'integer' && !Number.isInteger(v)) errors.push(k + ': не целое');
        if (s.min != null && v < s.min) errors.push(k + '=' + v + ' < ' + s.min);
        if (s.max != null && v > s.max) errors.push(k + '=' + v + ' > ' + s.max);
      } else if (s.type === 'enum') { if (!s.values.includes(v)) errors.push(k + '=' + v + ' не из ' + s.values.join('|')); }
      else if (s.type === 'color') { if (!(typeof v === 'number' || /^#?[0-9a-f]{6}$/i.test(String(v)))) errors.push(k + ': не цвет'); else v = P3D.parseColor(v); }
      else if (s.type === 'boolean') { if (typeof v !== 'boolean') errors.push(k + ': не да/нет'); }
      out[k] = v;
    }
    return { ok: errors.length === 0, errors, params: out };
  }

  function build(ref, params = {}, seed = 1, ctx = {}) {
    const gen = getGenerator(ref), v = validateParams(gen.params || {}, params);
    if (!v.ok) throw new Error(gen.id + ': ' + v.errors.join('; '));
    const g = gen.build(v.params, Object.assign({ seed, rnd: P3D.random(seed), stream: n => P3D.stream(seed, n), generator: gen }, ctx));
    g.userData.p3d = { generator: gen.id, version: gen.version, seed, params: v.params };
    return g;
  }

  // пресет → {generator, seed, params, chain}; lookup(ref) возвращает JSON пресета по 'id' или 'id@версия'
  function resolvePreset(preset, lookup, seen = []) {
    const key = preset.id + '@' + (preset.version || '?');
    if (seen.includes(preset.id)) throw new Error('цикл наследования: ' + [...seen, preset.id].join(' → '));
    if (preset.extends) {
      const parent = lookup(preset.extends); if (!parent) throw new Error('нет родителя ' + preset.extends);
      const base = resolvePreset(parent, lookup, [...seen, preset.id]);
      return { generator: base.generator, seed: preset.seed != null ? preset.seed : base.seed, params: Object.assign({}, base.params, preset.overrides || {}), chain: [...base.chain, key] };
    }
    if (!preset.generator) throw new Error('пресет ' + preset.id + ': нет generator');
    return { generator: preset.generator, seed: preset.seed != null ? preset.seed : 1, params: Object.assign({}, preset.params || {}, preset.overrides || {}), chain: [key] };
  }

  function buildPreset(preset, lookup = () => null, ctx = {}) {
    const r = resolvePreset(preset, lookup), g = build(r.generator, r.params, r.seed, ctx);
    g.userData.p3d.preset = preset.id; g.userData.p3d.presetVersion = preset.version; g.userData.p3d.chain = r.chain; g.name = preset.id; return g;
  }

  // регистрация пресетов в существующем MODELS игры (Tumar: js/core/props.js) без смены его контракта
  function installInto(models, presets, lookup) {
    const byId = {}; presets.forEach(p => { byId[p.id] = p; byId[p.id + '@' + p.version] = p; });
    const look = lookup || (ref => byId[ref] || byId[parseRef(ref).id]);
    for (const p of presets) models.define(p.id, () => buildPreset(p, look));
    return presets.map(p => p.id);
  }

  // минимальный совместимый MODELS для просмотрщика, тестов и Node (define/get/list/has); в игре используется её собственный
  function createModels() {
    const PROC = {}, cache = {};
    function define(name, fn) { PROC[name] = fn; delete cache[name]; }
    function get(name) {
      if (cache[name]) return cache[name]; if (!PROC[name]) return Promise.resolve(null);
      const THREE = root.THREE; let g; try { g = PROC[name](); } catch (e) { return (cache[name] = Promise.reject(e)); }
      g.updateMatrixWorld(true); const meshes = [];
      g.traverse(o => { if (o.isMesh && !o.isInstancedMesh) { const geo = o.geometry.clone(); geo.applyMatrix4(o.matrixWorld); const m = new THREE.Mesh(geo, o.material); m.name = o.name; meshes.push(m); } });
      const box = new THREE.Box3(); meshes.forEach(m => { m.geometry.computeBoundingBox(); box.union(m.geometry.boundingBox); });
      return (cache[name] = Promise.resolve({ meshes, box, size: box.getSize(new THREE.Vector3()), group: g }));
    }
    return { define, get, list: () => Object.keys(PROC), has: n => !!PROC[n] };
  }

  Object.assign(P3D, { defineGenerator, getGenerator, listGenerators, validateParams, build, resolvePreset, buildPreset, installInto, createModels, compareVersions: cmpVer, parseRef });
  P3D.VERSION = '2.1.0';
  P3D.SCHEMA_VERSION = 1;
})(typeof globalThis !== 'undefined' ? globalThis : this);


/* ---- core/lsystem.js ---- */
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


/* ---- core/sdf.js ---- */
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


/* ---- optimization/lod.js ---- */
// P3D optimization/lod — упрощение сетки и уровни детализации.
// simplify(geo, cell): кластеризация вершин по сетке шага cell (м) — быстро, сохраняет силуэт крупнее cell, UV берётся
// у представителя кластера (на дальнем плане допустимо). Вырожденные после склейки треугольники выбрасываются.
// makeLOD(levels): THREE.LOD из групп [{object, distance}]; lodFromModel(group, [{distance, cell}]) — уровни из одной модели.
(function (root) {
  'use strict';
  const P3D = root.P3D = root.P3D || {};

  function simplify(geo, cell) {
    const THREE = root.THREE; const src = geo.index ? geo.toNonIndexed() : geo, p = src.attributes.position, uv = src.attributes.uv;
    const map = new Map(), rep = [], sum = [], q = 1 / cell; const remap = new Int32Array(p.count);
    for (let i = 0; i < p.count; i++) {
      const k = Math.floor(p.getX(i) * q) + ',' + Math.floor(p.getY(i) * q) + ',' + Math.floor(p.getZ(i) * q);
      let id = map.get(k); if (id === undefined) { id = rep.length; map.set(k, id); rep.push(i); sum.push([0, 0, 0, 0]); }
      const s = sum[id]; s[0] += p.getX(i); s[1] += p.getY(i); s[2] += p.getZ(i); s[3]++; remap[i] = id;
    }
    const pos = [], uvs = [];
    for (let t = 0; t < p.count; t += 3) {
      const a = remap[t], b = remap[t + 1], c = remap[t + 2]; if (a === b || b === c || a === c) continue;
      for (const [id, src_i] of [[a, t], [b, t + 1], [c, t + 2]]) { const s = sum[id]; pos.push(s[0] / s[3], s[1] / s[3], s[2] / s[3]); if (uv) uvs.push(uv.getX(src_i), uv.getY(src_i)); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); if (uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    g.computeVertexNormals(); g.userData.ownUV = true; return g;
  }

  function simplifyGroup(group, cell) {
    const THREE = root.THREE, out = new THREE.Group();
    group.updateMatrixWorld(true);
    group.traverse(o => { if (!o.isMesh) return; const g = o.geometry.clone().applyMatrix4(o.matrixWorld); const s = simplify(g, cell); if (s.attributes.position.count) { const m = new THREE.Mesh(s, o.material); m.name = o.name; m.castShadow = o.castShadow; m.receiveShadow = true; out.add(m); } });
    return out;
  }

  function makeLOD(levels) { const lod = new root.THREE.LOD(); for (const { object, distance } of levels) lod.addLevel(object, distance); return lod; }

  // уровни по умолчанию: 0 м — оригинал; 25 м — клетка 1.5% размера; 60 м — 4%; 120 м — 9%
  function lodFromModel(group, levels) {
    const THREE = root.THREE; const box = new THREE.Box3().setFromObject(group), L = box.getSize(new THREE.Vector3()).length();
    const lv = levels || [{ distance: 25, cell: 0.015 }, { distance: 60, cell: 0.04 }, { distance: 120, cell: 0.09 }];
    const list = [{ object: group, distance: 0 }];
    for (const l of lv) { const g = simplifyGroup(group, l.cell * L); P3D.applyShadows && P3D.applyShadows(g, 0.15 * L); if (l.distance >= 100) g.traverse(o => { o.castShadow = false; }); list.push({ object: g, distance: l.distance }); }
    return makeLOD(list);
  }

  P3D.simplify = simplify;
  P3D.simplifyGroup = simplifyGroup;
  P3D.makeLOD = makeLOD;
  P3D.lodFromModel = lodFromModel;
})(typeof globalThis !== 'undefined' ? globalThis : this);


/* ---- optimization/instancing.js ---- */
// P3D optimization/instancing — поле одинаковых предметов: одна InstancedMesh на материал,
// вариация цвета через instanceColor; кэш готовых моделей по ключу (генератор, версия, seed, параметры, LOD).
(function (root) {
  'use strict';
  const P3D = root.P3D = root.P3D || {};
  const CACHE = new Map();

  function cacheKey(gen, version, seed, params, lod = 0) { return [gen, version, seed, JSON.stringify(params, Object.keys(params || {}).sort()), lod].join('|'); }

  // одна сборка на ключ; вызывающий получает общий объект — клонировать (clone()) перед изменением
  function cached(key, make) { if (!CACHE.has(key)) CACHE.set(key, make()); return CACHE.get(key); }
  function clearCache() { CACHE.clear(); }

  // items: [{x,z,y?,ry?,s?,color?}] → группа InstancedMesh; model — готовая (bake) группа
  function instanceField(model, items, opts = {}) {
    const THREE = root.THREE, out = new THREE.Group(); model.updateMatrixWorld(true);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sc = new THREE.Vector3(), pv = new THREE.Vector3(), col = new THREE.Color();
    model.traverse(o => {
      if (!o.isMesh) return; const geo = o.geometry.clone().applyMatrix4(o.matrixWorld);
      const im = new THREE.InstancedMesh(geo, o.material, items.length);
      items.forEach((it, i) => { e.set(0, it.ry || 0, 0); q.setFromEuler(e); sc.setScalar(it.s || 1); pv.set(it.x, it.y || 0, it.z); m4.compose(pv, q, sc); im.setMatrixAt(i, m4); if (it.color != null && im.setColorAt) { col.set(it.color); im.setColorAt(i, col); } });
      im.castShadow = !!opts.castShadow; im.receiveShadow = true; im.name = o.name; out.add(im);
    });
    return out;
  }

  P3D.cacheKey = cacheKey;
  P3D.cachedModel = cached;
  P3D.clearModelCache = clearCache;
  P3D.instanceField = instanceField;
})(typeof globalThis !== 'undefined' ? globalThis : this);


/* ---- animation/joints.js ---- */
// P3D animation/joints — иерархия шарниров для подвижных фигур.
// joint(parent, name, x,y,z) создаёт группу-шарнир и записывает её в rig.userData.joints[name].
// Иерархии по ТЗ: таз → бедро → голень → стопа; плечо → предплечье → кисть; шея → голова.
// Узлы лица и крепления предметов — отдельные, с userData.noMerge (их не трогает склейка).
(function (root) {
  'use strict';
  const P3D = root.P3D = root.P3D || {};

  function rig(group, type) { group.userData.joints = group.userData.joints || {}; group.userData.rigType = type; group.userData.rest = group.userData.rest || {}; return group; }

  function joint(rigRoot, parent, name, x = 0, y = 0, z = 0) {
    const j = new root.THREE.Group(); j.name = name; j.position.set(x, y, z); j.userData.joint = name; parent.add(j);
    rigRoot.userData.joints[name] = j; rigRoot.userData.rest[name] = [0, 0, 0]; return j;
  }

  // точка крепления (предмет в руке, седло, фара): отдельный узел, не склеивается
  function socket(rigRoot, parent, name, x = 0, y = 0, z = 0) {
    const s = joint(rigRoot, parent, name, x, y, z); s.userData.noMerge = true; s.userData.socket = true;
    (rigRoot.userData.sockets = rigRoot.userData.sockets || {})[name] = s; return s;
  }

  function jointsOf(g) { return (g.userData && g.userData.joints) || {}; }
  function setJoint(g, name, rx = 0, ry = 0, rz = 0) { const j = jointsOf(g)[name]; if (j) j.rotation.set(rx, ry, rz); return j; }
  function resetPose(g) { for (const [n, j] of Object.entries(jointsOf(g))) { const r = (g.userData.rest || {})[n] || [0, 0, 0]; j.rotation.set(r[0], r[1], r[2]); } return g; }

  // обязательные шарниры по типу рига
  const RIGS = {
    quadruped: ['body', 'neck', 'head', 'tail', 'legFL', 'legFR', 'legBL', 'legBR'],
    biped: ['hips', 'spine', 'neck', 'head', 'upperArmL', 'foreArmL', 'upperArmR', 'foreArmR', 'thighL', 'shinL', 'thighR', 'shinR']
  };
  // проверка рига: все обязательные шарниры есть
  function checkRig(g, required) { const J = jointsOf(g); const missing = required.filter(n => !J[n]); return { ok: missing.length === 0, missing }; }

  P3D.rig = rig;
  P3D.joint = joint;
  P3D.socket = socket;
  P3D.jointsOf = jointsOf;
  P3D.setJoint = setJoint;
  P3D.resetPose = resetPose;
  P3D.checkRig = checkRig;
  P3D.RIGS = RIGS;
})(typeof globalThis !== 'undefined' ? globalThis : this);


/* ---- animation/poses.js ---- */
// P3D animation/poses — именованные позы по типу рига и плавный переход между ними.
// Поза — {шарнир: [rx, ry, rz]} + rootY/rootRx (опускание/наклон всего тела). Отделена от формы: форма — параметры генератора.
(function (root) {
  'use strict';
  const P3D = root.P3D = root.P3D || {};

  const POSES = {
    quadruped: {
      idle: {},
      graze: { neck: [0.95, 0, 0], head: [0.35, 0, 0] },
      alert: { neck: [-0.35, 0, 0], head: [-0.15, 0, 0], tail: [-0.3, 0, 0] },
      lie: { rootY: -0.62, legFL: [1.6, 0, 0], kneeFL: [-2.4, 0, 0], legFR: [1.5, 0, 0], kneeFR: [-2.3, 0, 0], legBL: [-1.3, 0, 0.1], kneeBL: [2.0, 0, 0], legBR: [-1.3, 0, -0.1], kneeBR: [2.0, 0, 0], neck: [0.2, 0, 0] },
      rear: { rootRx: -0.75, legFL: [-1.1, 0, 0], kneeFL: [1.4, 0, 0], legFR: [-0.9, 0, 0], kneeFR: [1.2, 0, 0], neck: [-0.4, 0, 0] }
    },
    biped: {
      idle: {},
      sit: { rootY: -0.45, thighL: [-1.5, 0, 0], thighR: [-1.5, 0, 0], shinL: [1.5, 0, 0], shinR: [1.5, 0, 0] },
      holdItem: { upperArmR: [-0.9, 0, 0], foreArmR: [-0.6, 0, 0] }
    }
  };

  function definePose(rigType, name, pose) { (POSES[rigType] = POSES[rigType] || {})[name] = pose; }
  function getPose(rigType, name) { return (POSES[rigType] || {})[name] || null; }
  function listPoses(rigType) { return Object.keys(POSES[rigType] || {}); }

  // применить позу (k — доля от 0 до 1 от позы покоя; для смешивания поз)
  function applyPose(g, pose, k = 1) {
    if (typeof pose === 'string') pose = getPose(g.userData.rigType, pose); if (!pose) return false;
    P3D.resetPose(g); const J = P3D.jointsOf(g), body = g.userData.body || null;
    for (const [n, r] of Object.entries(pose)) { if (n === 'rootY' || n === 'rootRx') continue; const j = J[n]; if (j) j.rotation.set(r[0] * k, r[1] * k, r[2] * k); }
    if (body) { const b0 = g.userData.bodyRest || (g.userData.bodyRest = { y: body.position.y, rx: body.rotation.x }); body.position.y = b0.y + (pose.rootY || 0) * k; body.rotation.x = b0.rx + (pose.rootRx || 0) * k; }
    return true;
  }

  // смесь двух поз (переход): t от 0 (a) до 1 (b)
  function blendPoses(g, a, b, t) {
    const pa = typeof a === 'string' ? getPose(g.userData.rigType, a) : a, pb = typeof b === 'string' ? getPose(g.userData.rigType, b) : b; const mix = {};
    for (const n of new Set([...Object.keys(pa || {}), ...Object.keys(pb || {})])) {
      const x = (pa || {})[n], y = (pb || {})[n];
      if (n === 'rootY' || n === 'rootRx') mix[n] = (x || 0) * (1 - t) + (y || 0) * t;
      else { const xa = x || [0, 0, 0], ya = y || [0, 0, 0]; mix[n] = [0, 1, 2].map(i => xa[i] * (1 - t) + ya[i] * t); }
    }
    return applyPose(g, mix, 1);
  }

  Object.assign(P3D, { POSES, definePose, getPose, listPoses, applyPose, blendPoses });
})(typeof globalThis !== 'undefined' ? globalThis : this);


/* ---- animation/locomotion.js ---- */
// P3D animation/locomotion — циклы движения: шаг/рысь/галоп четвероногих, шаг двуногих, взмах крыльев,
// вращение колёс, покачивание растений ветром. Вызывать каждый кадр с временем t (с); фигура должна иметь риг.
(function (root) {
  'use strict';
  const P3D = root.P3D = root.P3D || {};
  const S = Math.sin;

  // фазы ног: ПЛ, ПП, ЗЛ, ЗП (доля цикла)
  const GAITS = { walk: { f: 1.1, ph: [0, 0.5, 0.75, 0.25], amp: 0.42, bob: 0.02 }, trot: { f: 1.9, ph: [0, 0.5, 0.5, 0], amp: 0.55, bob: 0.045 }, gallop: { f: 2.6, ph: [0, 0.1, 0.55, 0.65], amp: 0.8, bob: 0.08 } };

  function quadruped(g, t, gait = 'walk', speedK = 1) {
    const G = GAITS[gait] || GAITS.walk, J = P3D.jointsOf(g), w = t * G.f * speedK * Math.PI * 2;
    ['FL', 'FR', 'BL', 'BR'].forEach((n, i) => {
      const a = w + G.ph[i] * Math.PI * 2, leg = J['leg' + n], knee = J['knee' + n], front = n[0] === 'F';
      if (leg) leg.rotation.x = S(a) * G.amp;
      if (knee) knee.rotation.x = front ? -Math.max(0, S(a + 1.2)) * G.amp * 1.6 : Math.max(0, S(a + 1.2)) * G.amp * 1.3;
    });
    if (J.neck) J.neck.rotation.x = S(w * 2) * 0.05;
    if (J.tail) J.tail.rotation.x = 0.1 + S(w) * 0.08;
    const body = g.userData.body; if (body) { const b0 = g.userData.bodyRest || (g.userData.bodyRest = { y: body.position.y, rx: body.rotation.x }); body.position.y = b0.y + Math.abs(S(w * 2)) * G.bob; }
  }

  function biped(g, t, speedK = 1) {
    const J = P3D.jointsOf(g), w = t * 1.8 * speedK * Math.PI * 2, a = 0.5;
    if (J.thighL) J.thighL.rotation.x = S(w) * a; if (J.thighR) J.thighR.rotation.x = -S(w) * a;
    if (J.shinL) J.shinL.rotation.x = Math.max(0, -S(w + 0.6)) * a * 1.4; if (J.shinR) J.shinR.rotation.x = Math.max(0, S(w + 0.6)) * a * 1.4;
    if (J.upperArmL) J.upperArmL.rotation.x = -S(w) * a * 0.6; if (J.upperArmR) J.upperArmR.rotation.x = S(w) * a * 0.6;
  }

  function wings(g, t, rate = 3) { const J = P3D.jointsOf(g), a = S(t * rate * Math.PI * 2) * 0.9; if (J.wingL) J.wingL.rotation.z = a; if (J.wingR) J.wingR.rotation.z = -a; }
  function wheels(g, distance) { const J = P3D.jointsOf(g); for (const [n, j] of Object.entries(J)) if (n.startsWith('wheel')) j.rotation.x = distance / (j.userData.radius || 0.4); }
  // ветер: ствол чуть гнётся, крона качается сильнее; strength 0..1
  function wind(g, t, strength = 0.4) { const J = P3D.jointsOf(g), k = strength * 0.04; if (J.trunk) { J.trunk.rotation.z = S(t * 0.9) * k; J.trunk.rotation.x = S(t * 0.7 + 1.3) * k * 0.6; } if (J.crown) J.crown.rotation.z = S(t * 1.7 + 0.5) * k * 1.5; }

  Object.assign(P3D, { GAITS, animateQuadruped: quadruped, animateBiped: biped, animateWings: wings, animateWheels: wheels, animateWind: wind });
})(typeof globalThis !== 'undefined' ? globalThis : this);


/* ---- generators/trees.js ---- */
// P3D generators/trees — деревья: дуб, берёза, тополь, ель, сухое. Ствол — лофт с корневым наплывом,
// ветви — ветвление (P3D.branches), листва — неровные комки по концам ветвей, у ели — ярусы лап.
// Независимые потоки случайности: ствол, ветви, листва, цвет — смена плотности листвы не двигает ветки.
(function (root) {
  'use strict';
  const P3D = root.P3D;

  const SPECIES = {
    oak:    { bark: 0x5a4a3a, leaf: 0x4f6a2e, autumn: 0xa8742a, trunkK: 0.38, crownR: 0.46, up: 0.15, spread: 0.85, lenK: 0.7, kink: 0.25, clump: 0.3, barkTex: 'wood.jpg' },
    birch:  { bark: 0xd8d2c4, leaf: 0x6e8a3a, autumn: 0xd2a63a, trunkK: 0.5, crownR: 0.28, up: 0.45, spread: 0.55, lenK: 0.62, kink: 0.18, clump: 0.22, barkTex: 'wood.jpg' },
    poplar: { bark: 0x6a6252, leaf: 0x506c32, autumn: 0xc0a03a, trunkK: 0.18, crownR: 0.16, up: 0.95, spread: 0.3, lenK: 0.72, kink: 0.12, clump: 0.26, barkTex: 'wood.jpg' },
    spruce: { bark: 0x4a3a2c, leaf: 0x2e4630, autumn: 0x2e4630, barkTex: 'wood.jpg' },
    dead:   { bark: 0x6a645a, leaf: 0, autumn: 0, trunkK: 0.4, crownR: 0.38, up: 0.25, spread: 0.9, lenK: 0.66, kink: 0.35, clump: 0, barkTex: 'wood.jpg' }
  };

  function trunk(H, R, rnd, segs, flare = 0.3) {
    const secs = [], n = 10;
    for (let i = 0; i <= n; i++) {
      const t = i / n, y = t * H, r = R * (1 - 0.55 * t) * (1 + flare * Math.pow(Math.max(0, 1 - t * 5), 1.6));
      const off = t * t * H * 0.05; secs.push({ p: [P3D.n3(3.1, t * 2, 0) * off + rnd(-0.01, 0.01), y, P3D.n3(7.7, t * 2, 0) * off], w: r, u: r, d: r });
    }
    return P3D.loftGeo(secs, { seg: segs, vS: 1 / Math.max(0.3, R * 4), uS: 2, flat: true });
  }

  function leafColor(sp, season, rnd) {
    const S = SPECIES[sp]; if (season === 'autumn') return P3D.mixColor(S.leaf, S.autumn, rnd(0.55, 0.95));
    if (season === 'spring') return P3D.shade(S.leaf, 1.25); return S.leaf;
  }

  function buildTree(p, ctx) {
    const THREE = root.THREE, sp = p.species, S = SPECIES[sp];
    const mt = P3D.materials('tree_' + sp);
    const rTrunk = ctx.stream('trunk'), rBr = ctx.stream('branches'), rLeaf = ctx.stream('leaves'), rCol = ctx.stream('color');
    const g = new THREE.Group(), H = p.height, R = p.trunkRadius * (0.75 + 0.25 * Math.min(1, p.age / 40));
    const lodK = [1, 0.55, 0.3][p.lod], radial = Math.max(4, Math.round(10 * lodK));
    const bark = mt('bark', p.barkColor != null ? p.barkColor : S.bark, { tex: S.barkTex, uvm: 0.8 });
    const season = p.season, leafy = sp !== 'dead' && !(season === 'winter' && sp !== 'spruce');

    if (sp === 'spruce') {
      const tg = trunk(H * 0.97, R, rTrunk, radial, 0.25); P3D.add(g, tg, bark);
      const needles = mt('needles', p.leafColor != null ? p.leafColor : S.leaf, { tex: 'cloth.jpg', uvm: 0.6 });
      const snow = mt('snow', 0xe8ecef, { uvm: 1 });
      const tiers = Math.max(4, Math.round(H * 1.4 * lodK)), base = H * 0.12, crownR = H * 0.24 * (0.8 + p.foliageDensity * 0.4);
      for (let i = 0; i < tiers; i++) {
        const t = i / tiers, y = base + t * (H * 0.95 - base), r = crownR * Math.pow(1 - t, 0.95) + 0.12, h = (H - base) / tiers * 2.1;
        const cg = new THREE.CylinderGeometry(r * 0.03, r, h, Math.max(6, Math.round(12 * lodK)), 2, true); cg.translate(0, h / 2, 0);
        P3D.wobble(cg, { a: r * 0.12, f: 2.2, seed: ctx.seed + i, dir: 'radial' });
        P3D.add(g, cg, needles, rLeaf(-0.03, 0.03), y, rLeaf(-0.03, 0.03), 0, rLeaf(0, 6.28), 0);
        if (season === 'winter') { const sg = new THREE.CylinderGeometry(r * 0.03, r * 0.82, h * 0.38, Math.max(6, Math.round(12 * lodK)), 1, true); sg.translate(0, h - h * 0.19 + 0.02, 0); P3D.add(g, sg, snow, 0, y, 0); }
      }
      return finishTree(g, p);
    }

    // ствол до развилки, дальше — скелетные ветви
    const trunkH = H * S.trunkK, tg = trunk(trunkH * 1.08, R, rTrunk, radial); P3D.add(g, tg, bark);
    const crownR = H * S.crownR * (0.75 + 0.25 * Math.min(1, p.age / 30)), crownH = H - trunkH;
    const tips = [], segsAll = [];
    const n = p.branchCount;
    for (let i = 0; i < n; i++) {
      const t = i / Math.max(1, n - 1), y = trunkH * (0.82 + 0.18 * t) + crownH * (sp === 'poplar' ? 0.55 * t : 0.12 * t);
      const a = i * 2.39996 + rBr(-0.3, 0.3), out = sp === 'poplar' ? 0.25 : 0.55 + 0.35 * (1 - t);
      const dir = new THREE.Vector3(Math.cos(a) * out, 1 - out * 0.5 + S.up * 0.5, Math.sin(a) * out).normalize();
      const len = Math.min(crownR * 1.15, crownH * 0.8) * rBr(0.8, 1.1) * (sp === 'poplar' ? 2.2 : 1);
      const res = P3D.branches({ start: new THREE.Vector3(0, y, 0), dir, length: len, radius: R * 0.62 * (1 - 0.3 * t), depth: Math.max(1, p.depth - 1), children: [2, 3], spread: S.spread, lenK: S.lenK, radK: 0.58, up: S.up, kink: S.kink, maxSegments: Math.round(300 * lodK) }, rBr);
      segsAll.push(...res.segments); tips.push(...res.tips);
    }
    // вершина: лидер вверх
    const lead = P3D.branches({ start: new THREE.Vector3(0, trunkH, 0), dir: new THREE.Vector3(0, 1, 0), length: crownH * 0.75, radius: R * 0.5, depth: Math.max(1, p.depth - 1), children: [2, 3], spread: S.spread * 0.8, lenK: S.lenK, radK: 0.58, up: S.up + 0.2, kink: S.kink, maxSegments: Math.round(200 * lodK) }, rBr);
    segsAll.push(...lead.segments); tips.push(...lead.tips);
    for (const geo of P3D.branchGeometry(p.lod === 2 ? segsAll.filter(sg => sg.r0 > R * 0.12) : segsAll, Math.max(3, radial - 3), 0.006)) P3D.add(g, geo, bark);

    if (leafy && S.clump > 0) {
      const lc = p.leafColor != null ? p.leafColor : leafColor(sp, season, rCol);
      const leaves = [mt('leaves', lc, { tex: 'cloth.jpg', uvm: 0.5 }), mt('leaves_shade', P3D.shade(lc, 0.78), { tex: 'cloth.jpg', uvm: 0.5 })];
      const density = p.foliageDensity * (season === 'autumn' ? 0.8 : season === 'spring' ? 0.85 : 1) * (p.lod === 2 ? 0.7 : 1);
      const detail = p.lod === 0 ? 1 : 0, cr = H * S.clump * (sp === 'poplar' ? 0.42 : 0.36) * (0.7 + 0.3 * density);
      // комки листвы: на концах ветвей и на серединах последних колен — крона плотная, без «леденцов»
      const spots = tips.map(t => ({ p: t.p, k: 1 }));
      if (p.lod === 0) segsAll.forEach(sg => { if (sg.depth >= Math.max(1, p.depth - 2)) spots.push({ p: sg.a.clone().lerp(sg.b, 0.5), k: 0.8 }); });
      spots.forEach((tp, i) => {
        if (rLeaf() > density) return;
        const r = cr * tp.k * rLeaf(0.6, 1.1) * (p.lod ? 1.25 : 1), ig = new THREE.IcosahedronGeometry(r, tp.k < 1 ? 0 : detail);
        P3D.wobble(ig, { a: r * 0.25, f: 2.4 / r, seed: ctx.seed * 31 + i, smooth: true });
        ig.scale(1, sp === 'poplar' ? 1.5 : 0.82, 1);
        P3D.add(g, ig, leaves[tp.p.y > H * 0.72 ? 0 : (i % 3 === 0 ? 1 : 0)], tp.p.x, tp.p.y + r * 0.15, tp.p.z, rLeaf(0, 3), rLeaf(0, 3), 0);
      });
    }
    return finishTree(g, p);
  }

  function finishTree(g, p) {
    const out = P3D.bake(g);
    // высота приводится к заданной (ветви могли подняться выше или не добрать)
    const m = P3D.measureModel(out); if (m.size.y > 0) { const k = p.height / m.size.y; out.children.forEach(c => { c.geometry.scale(k, k, k); c.geometry.computeBoundingBox(); c.geometry.computeBoundingSphere(); }); }
    out.userData.category = 'nature'; return out;
  }

  P3D.defineGenerator({
    id: 'nature.tree', version: '2.0.0', category: 'nature', budget: { lod0: 9000, lod1: 4000, lod2: 1500 },
    description: 'Дерево: дуб, берёза, тополь, ель, сухое; сезон, возраст, плотность листвы',
    params: {
      species: { type: 'enum', values: ['oak', 'birch', 'poplar', 'spruce', 'dead'], default: 'oak' },
      height: { type: 'number', min: 1, max: 40, default: 7, unit: 'м' },
      trunkRadius: { type: 'number', min: 0.03, max: 2, default: 0.3, unit: 'м' },
      branchCount: { type: 'integer', min: 2, max: 14, default: 7 },
      depth: { type: 'integer', min: 1, max: 5, default: 3 },
      foliageDensity: { type: 'number', min: 0, max: 1, default: 0.75 },
      season: { type: 'enum', values: ['spring', 'summer', 'autumn', 'winter'], default: 'summer' },
      age: { type: 'number', min: 1, max: 300, default: 25, unit: 'лет' },
      lod: { type: 'integer', min: 0, max: 2, default: 0 },
      barkColor: { type: 'color' },
      leafColor: { type: 'color' }
    },
    build: buildTree
  });
})(typeof globalThis !== 'undefined' ? globalThis : this);


/* ---- generators/buildings.js ---- */
// P3D generators/buildings — жилой дом: саман, мазанка-хата, сруб, кирпич; 1–3 этажа; крыша двускатная,
// вальмовая или плоская; окна и дверь — проёмы без булевых операций (стена режется на куски вокруг проёмов);
// разрушение — пропавшие полосы кровли со стропилами, обрушенный верх стен, обломки у основания.
// Стены вытянуты вдоль x (фасад) и z; фасад с дверью смотрит в +z.
(function (root) {
  'use strict';
  const P3D = root.P3D;

  const STYLES = {
    adobe: { wall: 0x9a8466, roof: 0x6e5e46, trim: 0x4a3828, t: 0.4, tex: 'adobe.jpg', roofTex: 'adobe.jpg', wob: 0.018, plinth: 0x7a6a52, shutters: false, door: 0x5a4430 },
    hata:  { wall: 0xe4dccb, roof: 0xb89a5a, trim: 0x4a3a2a, t: 0.35, tex: 'plaster.jpg', roofTex: 'hay.jpg', wob: 0.012, plinth: 0x5a4a3c, shutters: 0x3e6a8a, thatch: true, door: 0x4a5a6a },
    log:   { wall: 0x7a5a3c, roof: 0x5a4636, trim: 0x4a3424, t: 0.28, tex: 'logs.jpg', roofTex: 'wood.jpg', wob: 0, plinth: 0x5a544c, shutters: 0x6a3a2a, logs: true, door: 0x5a3a26 },
    brick: { wall: 0x8a4a36, roof: 0x4a4e4a, trim: 0xd8d0bc, t: 0.38, tex: 'brick.jpg', roofTex: 'metal.jpg', wob: 0, plinth: 0x5a5650, shutters: false, door: 0x3e4a3a }
  };

  // интервалы стены [x0,x1] на высоте y с учётом проёмов
  function spansAt(len, ops, y) {
    let spans = [[-len / 2, len / 2]];
    for (const o of ops) {
      if (y < o.y0 || y > o.y1) continue;
      const nx = []; for (const [a, b] of spans) { if (o.x1 <= a || o.x0 >= b) { nx.push([a, b]); continue; } if (o.x0 > a) nx.push([a, o.x0]); if (o.x1 < b) nx.push([o.x1, b]); }
      spans = nx;
    }
    return spans;
  }

  // стена: длина len, высота H, толщина t; ops — проёмы в локальных координатах (x вдоль стены, y от пола)
  function wall(par, len, H, t, ops, m, opt) {
    const THREE = root.THREE, w = new THREE.Group(); par.add(w);
    if (opt.logs) { // сруб: брёвна рядами, разрезанные по проёмам
      const d = 0.24, rows = Math.ceil(H / (d * 0.86));
      for (let i = 0; i < rows; i++) {
        const y = d / 2 + i * d * 0.86; if (y > H + 0.05) break;
        for (const [a, b] of spansAt(len + 0.36, ops, y)) {
          if (b - a < 0.08) continue; const cg = new THREE.CylinderGeometry(d / 2, d / 2, b - a, 8, 1); cg.rotateZ(Math.PI / 2);
          P3D.add(w, cg, m, (a + b) / 2, y, 0);
        }
      }
      return w;
    }
    const ys = [...new Set([0, H, ...ops.flatMap(o => [Math.max(0, o.y0), Math.min(H, o.y1)])])].sort((a, b) => a - b);
    for (let i = 0; i < ys.length - 1; i++) {
      const y0 = ys[i], y1 = ys[i + 1], yc = (y0 + y1) / 2; if (y1 - y0 < 1e-3) continue;
      for (const [a, b] of spansAt(len, ops, yc)) {
        if (b - a < 1e-3) continue; const bw = b - a, bh = y1 - y0;
        const geo = new THREE.BoxGeometry(bw, bh, t, Math.max(1, Math.round(bw / 0.5)), Math.max(1, Math.round(bh / 0.5)), 1);
        if (opt.wob) P3D.wobble(geo, { a: opt.wob, f: 2.5, seed: opt.seed + i, dir: [0, 0, 1], mask: (x, y, z) => (z > 0 ? 1 : 0), smooth: false });
        P3D.add(w, geo, m, (a + b) / 2, yc, 0);
      }
    }
    return w;
  }

  function windowUnit(par, x, y, ww, wh, t, mats, st, rnd, broken) {
    const THREE = root.THREE, g = new THREE.Group(); g.position.set(x, y, 0); par.add(g); const f = 0.06;
    for (const [px, py, sw, sh] of [[0, wh / 2 + f / 2, ww + 2 * f, f], [0, -wh / 2 - f / 2, ww + 2 * f, f], [-ww / 2 - f / 2, 0, f, wh], [ww / 2 + f / 2, 0, f, wh]]) P3D.add(g, P3D.box(sw, sh, t * 0.5), mats.trim, px, py, t * 0.25);
    P3D.add(g, P3D.box(ww + 0.14, 0.05, 0.12), mats.trim, 0, -wh / 2 - 0.08, t / 2 + 0.04); // подоконник
    if (!broken) {
      P3D.add(g, P3D.box(ww, wh, 0.02), mats.glass, 0, 0, t * 0.1);
      P3D.add(g, P3D.box(0.035, wh, 0.03), mats.trim, 0, 0, t * 0.12); P3D.add(g, P3D.box(ww, 0.035, 0.03), mats.trim, 0, wh * 0.18, t * 0.12);
    } else P3D.add(g, P3D.box(ww, wh, 0.02), mats.dark, 0, 0, -t * 0.2);
    if (st.shutters) for (const s of [-1, 1]) { const sh = P3D.add(g, P3D.box(ww / 2, wh + 0.04, 0.04), mats.shutter, s * (ww / 2 + ww / 4 + f), 0, t / 2 + 0.03); sh.rotation.y = s * rnd(-0.15, 0.05); }
    return g;
  }

  function doorUnit(par, x, dw, dh, t, mats, open) {
    const THREE = root.THREE, g = new THREE.Group(); g.position.set(x, 0, 0); par.add(g); const f = 0.08;
    for (const [px, py, sw, sh] of [[0, dh + f / 2, dw + 2 * f, f], [-dw / 2 - f / 2, dh / 2, f, dh], [dw / 2 + f / 2, dh / 2, f, dh]]) P3D.add(g, P3D.box(sw, sh, t * 0.6), mats.trim, px, py, t * 0.2);
    const leaf = new THREE.Group(); leaf.position.set(-dw / 2, 0, t * 0.05); g.add(leaf);
    P3D.add(leaf, P3D.box(dw, dh, 0.05), mats.door, dw / 2, dh / 2, 0); leaf.rotation.y = open ? -1.1 : 0;
    P3D.add(g, P3D.box(dw + 0.3, 0.12, 0.45), mats.plinth, 0, 0.06, t / 2 + 0.2); // порог-ступень
    return g;
  }

  // кровля: полосы вдоль конька (для разрушения), стропила под ними
  function roof(g, p, st, W, D, Hw, mats, rnd) {
    const THREE = root.THREE, ov = 0.45, kind = p.roof;
    if (kind === 'flat') {
      P3D.add(g, P3D.box(W + 0.2, 0.22, D + 0.2), mats.roof, 0, Hw + 0.11, 0);
      for (const [x, z, w, d] of [[0, D / 2 + 0.05, W + 0.3, 0.12], [0, -D / 2 - 0.05, W + 0.3, 0.12], [W / 2 + 0.05, 0, 0.12, D + 0.3], [-W / 2 - 0.05, 0, 0.12, D + 0.3]]) P3D.add(g, P3D.box(w, 0.35, d), mats.wall, x, Hw + 0.35, z);
      return Hw + 0.5;
    }
    const rise = (D / 2 + ov) * p.roofPitch, half = D / 2 + ov, slope = Math.hypot(half, rise), ang = Math.atan2(rise, half);
    const thick = st.thatch ? 0.32 : 0.12, strips = Math.max(4, Math.round((W + 2 * ov) / 0.9)), sw = (W + 2 * ov) / strips;
    const hip = kind === 'hip' && p.damage < 0.4; // сильно разрушенная вальма строится полосами — чтобы были дыры со стропилами
    if (hip) { // вальма: четыре цельных ската (разрушение кровли у вальмы — только обломки и стены)
      const X = W / 2 + ov, rx = Math.max(0, X - half), yb = Hw, yt = Hw + rise;
      const quads = [
        [[-X, yb, half], [X, yb, half], [rx, yt, 0], [-rx, yt, 0]], [[X, yb, -half], [-X, yb, -half], [-rx, yt, 0], [rx, yt, 0]],
        [[X, yb, half], [X, yb, -half], [rx, yt, 0], [rx, yt, 0]], [[-X, yb, -half], [-X, yb, half], [-rx, yt, 0], [-rx, yt, 0]]];
      for (const q of quads) {
        const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(q.flat(), 3)); geo.setIndex([0, 1, 2, 0, 2, 3]); geo.computeVertexNormals();
        P3D.add(g, geo, mats.roofDS);
        const under = geo.clone(); under.translate(0, -thick, 0); P3D.add(g, under, mats.roofDS);
      }
      for (const z of [half, -half]) P3D.add(g, P3D.box(2 * X, thick, 0.06), mats.roof, 0, yb - thick / 2, z);
      for (const x of [X, -X]) P3D.add(g, P3D.box(0.06, thick, 2 * half), mats.roof, x, yb - thick / 2, 0);
      P3D.add(g, P3D.box(Math.max(0.2, 2 * rx + 0.1), 0.12, 0.18), mats.trim, 0, yt + 0.02, 0);
      return yt;
    }
    for (const s of [-1, 1]) {
      for (let i = 0; i < strips; i++) {
        const x = -W / 2 - ov + sw * (i + 0.5);
        if (p.damage > 0 && rnd() < p.damage * 0.55) continue; // дыра в кровле
        const len = slope;
        const geo = new THREE.BoxGeometry(sw * 1.02, thick, len, 1, 1, Math.max(1, Math.round(len / 0.6)));
        if (st.thatch) P3D.wobble(geo, { a: 0.03, f: 3, seed: i * 7 + (s > 0 ? 1 : 0), smooth: false });
        const m = P3D.add(g, geo, mats.roof, x, Hw + len / 2 * Math.sin(ang) + thick / 2, s * (half - len / 2 * Math.cos(ang)));
        m.rotation.x = s * ang;
      }
      // стропила (видны в дырах)
      for (let x = -W / 2; x <= W / 2 + 1e-3; x += 1.0) { const r = P3D.add(g, P3D.box(0.08, 0.12, slope), mats.trim, x, Hw + rise / 2 - 0.1, s * half / 2); r.rotation.x = s * ang; }
    }
    if (!hip) { // фронтоны
      const shape = [[-D / 2, 0], [D / 2, 0], [0, rise * (D / 2) / half]];
      for (const s of [-1, 1]) { const eg = P3D.extrude(shape, 0.12); eg.rotateY(Math.PI / 2); P3D.add(g, eg, st.logs ? mats.wall : mats.gable, s * (W / 2 - 0.02), Hw, 0); }
    }
    P3D.add(g, P3D.box(W + 2 * ov + 0.1, 0.12, 0.18), mats.trim, 0, Hw + rise + 0.02, 0); // конёк
    return Hw + rise;
  }

  function buildHouse(p, ctx) {
    const THREE = root.THREE, st = STYLES[p.style], mt = P3D.materials('house_' + p.style);
    const rnd = ctx.stream('layout'), rDmg = ctx.stream('damage');
    const W = p.width, D = p.depth, FH = p.floorHeight, Hw = FH * p.floors, t = st.t;
    const wallC = p.wallColor != null ? p.wallColor : st.wall, burnt = p.damage > 0.6;
    const mats = {
      wall: mt('wall', burnt ? P3D.shade(wallC, 0.55) : wallC, { tex: st.tex, uvm: st.logs ? 1.2 : 1.5 }),
      gable: mt('gable', P3D.shade(wallC, 0.9), { tex: st.tex, uvm: 1.5 }),
      roof: mt('roof', p.roofColor != null ? p.roofColor : st.roof, { tex: st.roofTex, uvm: 1.2 }),
      roofDS: mt('roof_end', p.roofColor != null ? p.roofColor : st.roof, { tex: st.roofTex, uvm: 1.2, side: 'double' }),
      trim: mt('trim', st.trim, { tex: 'wood.jpg', uvm: 0.8 }),
      door: mt('door', st.door, { tex: 'wood.jpg', uvm: 0.8 }),
      glass: mt('glass', 0x2a3438, { uvm: 1 }),
      dark: mt('void', 0x0e0c0a, { uvm: 1 }),
      shutter: mt('shutters', st.shutters || st.trim, { tex: 'wood.jpg', uvm: 0.8 }),
      plinth: mt('plinth', st.plinth, { tex: 'stone.jpg', uvm: 1 }),
      rubble: mt('rubble', P3D.shade(wallC, 0.7), { tex: st.tex, uvm: 1 }),
      soot: mt('soot', 0x1e1a16, { uvm: 1 })
    };
    const g = new THREE.Group();
    const ww = 0.9, wh = 1.1, dw = 1.0, dh = 2.05;
    const opening = (len, n, floor, doorX) => { const ops = []; for (let i = 0; i < n; i++) { const x = -len / 2 + len * (i + 0.5) / n; if (doorX != null && floor === 0 && Math.abs(x - doorX) < (dw + ww) / 2 + 0.25) continue; ops.push({ x0: x - ww / 2, x1: x + ww / 2, y0: floor * FH + 0.9, y1: floor * FH + 0.9 + wh, kind: 'win', x }); } return ops; };
    const doorX = p.door ? W * 0.18 : null;
    const sides = [
      { len: W, pos: [0, 0, D / 2 - t / 2], ry: 0, n: p.windowsFront, door: doorX },
      { len: W, pos: [0, 0, -D / 2 + t / 2], ry: Math.PI, n: Math.max(0, p.windowsFront - 1), door: null },
      { len: D - 2 * t, pos: [W / 2 - t / 2, 0, 0], ry: Math.PI / 2, n: p.windowsSide, door: null },
      { len: D - 2 * t, pos: [-W / 2 + t / 2, 0, 0], ry: -Math.PI / 2, n: p.windowsSide, door: null }
    ];
    sides.forEach((s, si) => {
      const holder = new THREE.Group(); holder.position.set(...s.pos); holder.rotation.y = s.ry; g.add(holder);
      let ops = []; for (let f = 0; f < p.floors; f++) ops.push(...opening(s.len, s.n, f, s.door));
      if (s.door != null) ops.push({ x0: s.door - dw / 2, x1: s.door + dw / 2, y0: -1, y1: dh, kind: 'door', x: s.door });
      // разрушение: верх стены обрушен ступенькой
      let H = Hw; if (p.damage > 0.3 && rDmg() < p.damage) H = Hw * (1 - rDmg(0.15, 0.45) * p.damage);
      wall(holder, s.len + (si < 2 ? 0 : 0), H, t, ops.filter(o => o.y1 <= H + 0.01 || o.kind === 'door'), mats.wall, { logs: st.logs, wob: st.wob, seed: ctx.seed + si * 11 });
      for (const o of ops) { if (o.y1 > H) continue; if (o.kind === 'win') windowUnit(holder, o.x, (o.y0 + o.y1) / 2, ww, wh, t, mats, st, rnd, p.damage > 0.45 && rDmg() < p.damage); else doorUnit(holder, o.x, dw, dh, t, mats, p.damage > 0.5); }
      P3D.add(holder, P3D.box(s.len + 0.06, 0.35, t + 0.08), mats.plinth, 0, 0.175, 0); // цоколь
      if (p.floors > 1) for (let f = 1; f < p.floors; f++) P3D.add(holder, P3D.box(s.len + 0.06, 0.12, t + 0.06), mats.trim, 0, f * FH, 0);
      if (burnt) for (const o of ops) if (o.kind === 'win' && o.y1 <= H) P3D.add(holder, P3D.box(ww * 1.1, 0.8, 0.02), mats.soot, o.x, o.y1 + 0.4, t / 2 + 0.005);
    });
    let top = Hw;
    if (!(p.damage > 0.85)) top = roof(g, p, st, W, D, Hw, mats, rDmg);
    if (p.chimney && !(p.damage > 0.7)) { const cx = -W * 0.28, ch = (top - Hw) * 0.8 + 0.8; P3D.add(g, P3D.box(0.55, ch + 0.4, 0.55), st.logs ? mats.plinth : mats.wall, cx, Hw + ch / 2 - 0.2, -D * 0.12); P3D.add(g, P3D.box(0.7, 0.1, 0.7), mats.trim, cx, Hw + ch, -D * 0.12); }
    if (p.porch) { P3D.add(g, P3D.box(2.2, 0.2, 1.6), mats.trim, doorX || 0, 0.1, D / 2 + 0.8); for (const s of [-1, 1]) P3D.add(g, P3D.cyl(0.07, 0.07, 2.3, 6), mats.trim, (doorX || 0) + s * 1.0, 1.15, D / 2 + 1.5); P3D.add(g, P3D.box(2.5, 0.1, 1.9), mats.roof, doorX || 0, 2.35, D / 2 + 0.85); }
    if (p.damage > 0.2) { // обломки
      const n = Math.round(p.damage * 26);
      for (let i = 0; i < n; i++) { const a = rDmg(0, Math.PI * 2), side = rDmg() < 0.5 ? W : D, x = Math.cos(a) * (W / 2 + rDmg(0.1, 1.2)), z = Math.sin(a) * (D / 2 + rDmg(0.1, 1.2)), s = rDmg(0.15, 0.5); void side;
        const geo = new THREE.DodecahedronGeometry(s, 0); geo.scale(1, rDmg(0.4, 0.8), rDmg(0.7, 1.2)); P3D.add(g, geo, rDmg() < 0.3 ? mats.trim : mats.rubble, x, s * 0.3, z, rDmg(0, 3), rDmg(0, 3), 0); }
    }
    const out = P3D.bake(g); out.userData.category = 'buildings'; out.userData.footprint = { w: W, d: D }; return out;
  }

  P3D.defineGenerator({
    id: 'buildings.house', version: '2.0.0', category: 'buildings', budget: { lod0: 12000, lod1: 5000, lod2: 1500 },
    description: 'Дом: саман, хата-мазанка, сруб, кирпич; этажность, крыша, окна, разрушение',
    params: {
      style: { type: 'enum', values: ['adobe', 'hata', 'log', 'brick'], default: 'adobe' },
      width: { type: 'number', min: 3, max: 24, default: 6, unit: 'м' },
      depth: { type: 'number', min: 3, max: 16, default: 4.5, unit: 'м' },
      floors: { type: 'integer', min: 1, max: 3, default: 1 },
      floorHeight: { type: 'number', min: 2.2, max: 3.6, default: 2.5, unit: 'м' },
      roof: { type: 'enum', values: ['gable', 'hip', 'flat'], default: 'gable' },
      roofPitch: { type: 'number', min: 0.15, max: 1.3, default: 0.55 },
      windowsFront: { type: 'integer', min: 0, max: 8, default: 2 },
      windowsSide: { type: 'integer', min: 0, max: 4, default: 1 },
      door: { type: 'boolean', default: true },
      chimney: { type: 'boolean', default: true },
      porch: { type: 'boolean', default: false },
      damage: { type: 'number', min: 0, max: 1, default: 0 },
      wallColor: { type: 'color' },
      roofColor: { type: 'color' }
    },
    build: buildHouse
  });
})(typeof globalThis !== 'undefined' ? globalThis : this);


/* ---- generators/animals.js ---- */
// P3D generators/animals — лошадь (казахская степная по умолчанию) с ригом четвероногого.
// Тело — лофт сечений-суперэллипсов по таблице [z, верх, низ, полуширина] (из Tumar js/models/animals.js, конь ~152 см в холке),
// шея, голова, ноги, хвост — лофты в своих шарнирах. Шарниры: body, neck, head, tail, legFL/FR/BL/BR, kneeFL/FR/BL/BR.
// Смотрит в +z. Форма (рост, масть, грива, возраст, сложение) отделена от позы (pose) и снаряжения (saddle, bridle).
(function (root) {
  'use strict';
  const P3D = root.P3D, PI = Math.PI;

  // [z, верх, низ, полуширина] — взрослая лошадь, холка ≈ 1.55
  const HB = [
    [-0.93, 1.36, 1.24, 0.03], [-0.88, 1.46, 1.07, 0.15], [-0.78, 1.51, 0.99, 0.25], [-0.6, 1.52, 0.95, 0.31], [-0.36, 1.49, 0.87, 0.35], [-0.1, 1.47, 0.82, 0.37],
    [0.16, 1.49, 0.8, 0.36], [0.38, 1.55, 0.84, 0.32], [0.58, 1.53, 0.92, 0.27], [0.74, 1.44, 1.0, 0.23], [0.85, 1.33, 1.08, 0.17], [0.92, 1.24, 1.15, 0.07], [0.94, 1.2, 1.18, 0.02]];

  function bodyTable(bodyK, legLift, buildK, old = 0) {
    // старость: просевшая спина (верх середины туловища ниже)
    return HB.map(([z, t, b, w]) => { const sag = old * 0.05 * Math.max(0, 1 - Math.abs(z + 0.05) / 0.45); const mid = (t + b) / 2 + legLift, half = (t - b) / 2 * bodyK; return [z * bodyK, mid + half - sag, mid - half, w * bodyK * buildK]; });
  }
  function at(B, z) { let i = 0; while (i < B.length - 2 && B[i + 1][0] < z) i++; const a = B[i], b = B[i + 1], k = Math.max(0, Math.min(1, (z - a[0]) / (b[0] - a[0]))); return a.map((v, j) => v + (b[j] - v) * k); }

  function leg(rig, body, name, x, z, B, front, mats, sock, opt) {
    const sec = at(B, z), jy = sec[2] + 0.14 * opt.bodyK; // шарнир — внутри тела над брюхом
    const J = P3D.joint(rig, body, 'leg' + name, x, jy, z);
    const L = jy, up = L * 0.48, kneeZ = front ? 0.02 : -0.09;
    const s = opt.legW;
    const upper = front
      ? [{ p: [0, 0.06, 0], w: 0.11 * s, u: 0.14 * s }, { p: [0, -up * 0.5, 0.01], w: 0.075 * s, u: 0.08 * s }, { p: [0, -up, kneeZ], w: 0.055 * s, u: 0.062 * s }]
      : [{ p: [0, 0.08, 0.02], w: 0.13 * s, u: 0.18 * s }, { p: [0, -up * 0.45, -0.02], w: 0.085 * s, u: 0.11 * s }, { p: [0, -up, kneeZ], w: 0.05 * s, u: 0.075 * s }];
    P3D.loft(J, upper, mats.coat, { seg: 9, n: 2.2, uS: 0.6 });
    const K = P3D.joint(rig, J, 'knee' + name, 0, -up, kneeZ), low = L - up;
    const lower = [{ p: [0, 0.02, 0], w: 0.052 * s, u: 0.06 * s }, { p: [0, -low * 0.55, 0], w: 0.038 * s, u: 0.044 * s }, { p: [0, -low * 0.78, 0.01], w: 0.046 * s, u: 0.05 * s }, { p: [0, -low + 0.085, 0.035], w: 0.04 * s, u: 0.042 * s }];
    P3D.loft(K, lower, sock ? mats.sock : mats.coat, { seg: 8, n: 2.1, uS: 0.4 });
    const hoof = P3D.add(K, new root.THREE.CylinderGeometry(0.048 * s, 0.062 * s, 0.09, 10), mats.hoof, 0, -low + 0.045, 0.045);
    hoof.rotation.x = 0.12;
    if (opt.feathers) P3D.loft(K, [{ p: [0, -low * 0.7, -0.02], w: 0.05 * s, u: 0.05 * s }, { p: [0, -low + 0.1, -0.01], w: 0.07 * s, u: 0.07 * s }], mats.mane, { seg: 7, jit: 0.3 });
    return J;
  }

  function buildHorse(p, ctx) {
    const THREE = root.THREE, mt = P3D.materials('horse');
    const foal = Math.max(0, Math.min(1, (2.5 - p.age) / 2.2)), old = Math.max(0, (p.age - 16) / 10);
    const bodyK = 1 - 0.22 * foal, legLift = 0.16 * foal, buildK = p.build * (1 - 0.12 * foal);
    const B = bodyTable(bodyK, legLift, buildK, Math.min(1, old));
    const coat = p.coatColor, mane = p.maneColor != null ? p.maneColor : P3D.shade(coat, 0.38);
    const mats = {
      coat: mt('coat', coat, { tex: 'fur.jpg', uvm: 0.6 }), mane: mt('mane', mane, { tex: 'fur.jpg', uvm: 0.3, side: 'double' }),
      sock: mt('socks', 0xe6dfd2, { tex: 'fur.jpg', uvm: 0.5 }), hoof: mt('hoof', 0x2a221a, { uvm: 0.3 }), eye: mt('eye', 0x120e0c, { uvm: 1 }),
      muzzle: mt('muzzle', P3D.shade(coat, 0.55), { tex: 'fur.jpg', uvm: 0.3 }), blaze: mt('blaze', 0xece6da, { uvm: 0.5 }),
      leather: mt('leather', 0x3a2618, { tex: 'cloth.jpg', uvm: 0.4 }), felt: mt('saddle_felt', 0x8e2a20, { tex: 'felt.jpg', uvm: 0.5 }), metal: mt('metal', 0x8a8a80, { uvm: 0.3 })
    };
    const g = new THREE.Group(); P3D.rig(g, 'quadruped');
    const body = P3D.joint(g, g, 'body', 0, 0, 0); g.userData.body = body;
    P3D.loft(body, B.map(([z, t, b, w]) => ({ p: [0, (t + b) / 2, z], w, u: (t - b) / 2, d: (t - b) / 2, n: 2.2 })), mats.coat, { seg: 16, flat: true, uS: 2.2, vS: 1 });

    // шея и голова
    const nb = at(B, 0.8 * bodyK), neckK = 1 + 0.1 * foal;
    const neck = P3D.joint(g, body, 'neck', 0, (nb[1] + nb[2]) / 2 + 0.04, 0.76 * bodyK);
    neck.rotation.x = 0; const nd = [0, 0.62 * neckK * bodyK, 0.42 * neckK * bodyK];
    const NS = [
      { p: [0, -0.06, -0.05], w: 0.2 * buildK, u: 0.3, d: 0.26 }, { p: [0, nd[1] * 0.35, nd[2] * 0.35], w: 0.14 * buildK, u: 0.2, d: 0.17 },
      { p: [0, nd[1] * 0.7, nd[2] * 0.7], w: 0.11 * buildK, u: 0.15, d: 0.13 }, { p: [0, nd[1], nd[2]], w: 0.095, u: 0.12, d: 0.11 }];
    const nk = P3D.loft(neck, NS, mats.coat, { seg: 12, uS: 1.2 });
    const head = P3D.joint(g, neck, 'head', 0, nd[1] + 0.02, nd[2] + 0.02);
    const hl = 0.58 * (1 - 0.15 * foal), hdir = [0, -0.62, 0.78];
    const HS = [
      { p: [0, 0.02, -0.04], w: 0.09, u: 0.1, d: 0.14 }, { p: [0, hdir[1] * hl * 0.25, hdir[2] * hl * 0.25], w: 0.095, u: 0.09, d: 0.12 },
      { p: [0, hdir[1] * hl * 0.65, hdir[2] * hl * 0.65], w: 0.07, u: 0.07, d: 0.075 }, { p: [0, hdir[1] * hl * 0.92, hdir[2] * hl * 0.92], w: 0.065, u: 0.06, d: 0.065 },
      { p: [0, hdir[1] * hl, hdir[2] * hl], w: 0.045, u: 0.04, d: 0.045 }];
    const hd = P3D.loft(head, HS.slice(0, 3), mats.coat, { seg: 12, n: 2.3, uS: 0.8 });
    P3D.loft(head, HS.slice(2), mats.muzzle, { seg: 12, n: 2.3, uS: 0.8, cap: true });
    void hd;
    for (const s of [-1, 1]) { // уши
      const e = P3D.add(head, new THREE.CylinderGeometry(0.004, 0.035, 0.14 * (1 + 0.2 * foal), 6), mats.coat, s * 0.06, 0.1, -0.02); e.rotation.set(-0.35, 0, s * -0.25);
    }
    const eyes = new THREE.Group(); eyes.name = 'eyes'; eyes.userData.noMerge = true; head.add(eyes); g.userData.eyes = eyes;
    for (const s of [-1, 1]) { const ey = P3D.add(eyes, P3D.sph(0.022, 8, 6), mats.eye, s * 0.085, hdir[1] * hl * 0.2, hdir[2] * hl * 0.2 + 0.01); ey.scale.set(0.6, 1, 1.2); }
    for (const s of [-1, 1]) P3D.add(head, P3D.sph(0.014, 6, 4), mats.eye, s * 0.03, hdir[1] * hl * 0.96 + 0.01, hdir[2] * hl * 0.96 + 0.025);
    if (p.blaze) { const bl = P3D.loft(head, [{ p: [0, hdir[1] * hl * 0.15, hdir[2] * hl * 0.15], w: 0.03, u: 0.002 }, { p: [0, hdir[1] * hl * 0.85, hdir[2] * hl * 0.85], w: 0.022, u: 0.002 }], mats.blaze, { seg: 6 }); bl.position.set(0, 0.075, 0.035); bl.rotation.x = -0.02; }

    // грива — лоскут по кольцам шеи, падает на правый бок; длина от maneLength
    if (p.maneLength > 0) {
      const fr = P3D.densify(nk.userData.frames, 3), M = 5, drop = 0.35 + p.maneLength * 1.1;
      P3D.ringPatch(neck, fr, PI * 0.5 + 0.25, i => PI * 0.5 - drop * (0.7 + 0.3 * Math.sin(i * 1.7)), (i, j) => 0.012 + 0.03 * (j / M) * (0.6 + p.maneLength), mats.mane, M);
      P3D.loft(head, [{ p: [0, 0.1, -0.02], w: 0.04, u: 0.02 }, { p: [0, 0.0, 0.12], w: 0.05, u: 0.02 }, { p: [0, -0.1, 0.14 + p.maneLength * 0.06], w: 0.02, u: 0.01 }], mats.mane, { seg: 6, jit: 0.3 }); // чёлка
    }

    // хвост
    const tb = at(B, -0.9 * bodyK), tail = P3D.joint(g, body, 'tail', 0, tb[1] - 0.04, -0.9 * bodyK);
    const tl = 0.25 + p.tailLength * (tb[1] - 0.35);
    P3D.loft(tail, [{ p: [0, 0.02, 0.03], w: 0.05, u: 0.05 }, { p: [0, -0.04, -0.08], w: 0.06, u: 0.06 }, { p: [0, -0.18, -0.15], w: 0.09, u: 0.08 }, { p: [0, -tl * 0.6, -0.2], w: 0.11, u: 0.09 }, { p: [0, -tl, -0.17], w: 0.05, u: 0.05 }, { p: [0, -tl - 0.04, -0.15], w: 0.01, u: 0.01 }], mats.mane, { seg: 9, jit: 0.25, js: ctx.seed });

    // ноги
    const lo = { bodyK, legW: (1 - 0.2 * foal) * (0.9 + 0.1 * p.build), feathers: p.feathers };
    const sk = { none: [0, 0, 0, 0], front: [1, 1, 0, 0], hind: [0, 0, 1, 1], all: [1, 1, 1, 1] }[p.socks];
    leg(g, body, 'FL', -0.2 * buildK, 0.62 * bodyK, B, true, mats, sk[0], lo); leg(g, body, 'FR', 0.2 * buildK, 0.62 * bodyK, B, true, mats, sk[1], lo);
    leg(g, body, 'BL', -0.21 * buildK, -0.62 * bodyK, B, false, mats, sk[2], lo); leg(g, body, 'BR', 0.21 * buildK, -0.62 * bodyK, B, false, mats, sk[3], lo);

    // снаряжение: седло (ер-тұрман: войлочный потник, деревянная лука) и узда
    if (p.saddle) {
      const sz = 0.3 * bodyK, sb = at(B, sz), top = sb[1];
      P3D.add(body, P3D.pillow(0.5 * buildK, 0.06, 0.66, 0.4, 0.7, 14, 6), mats.felt, 0, top - 0.005, sz).rotation.x = 0.04;
      P3D.add(body, P3D.pillow(0.34, 0.12, 0.46, 0.35, 0.6, 12, 6), mats.leather, 0, top + 0.05, sz);
      P3D.add(body, P3D.cyl(0.05, 0.07, 0.14, 8), mats.leather, 0, top + 0.14, sz + 0.22).rotation.x = 0.4;
      for (const s of [-1, 1]) { P3D.add(body, P3D.tube([[s * 0.2, top + 0.06, sz], [s * 0.27, top - 0.2, sz + 0.01], [s * 0.28, top - 0.42, sz + 0.02]], 0.008, 6, 4), mats.leather); P3D.add(body, new THREE.TorusGeometry(0.05, 0.008, 4, 10), mats.metal, s * 0.28, top - 0.46, sz + 0.02); }
      P3D.add(body, P3D.tube([[-0.36 * buildK, sb[2] + 0.25, sz], [0, sb[2] - 0.02, sz], [0.36 * buildK, sb[2] + 0.25, sz]], 0.02, 8, 4), mats.leather); // подпруга
    }
    if (p.bridle) {
      const a = hdir, k = hl;
      P3D.add(head, P3D.tube([[-0.1, a[1] * k * 0.6, a[2] * k * 0.6 - 0.02], [0, a[1] * k * 0.6 + 0.085, a[2] * k * 0.6 + 0.03], [0.1, a[1] * k * 0.6, a[2] * k * 0.6 - 0.02], [0, a[1] * k * 0.6 - 0.08, a[2] * k * 0.6 - 0.04]], 0.008, 12, 4, true), mats.leather);
      P3D.add(head, P3D.tube([[-0.1, 0.0, 0.0], [0, 0.12, -0.02], [0.1, 0.0, 0.0]], 0.008, 8, 4), mats.leather);
    }

    // рост в холке приводится к заданному одним масштабом
    const withers = Math.max(...B.map(r => r[1])), k = p.height / withers;
    g.scale.setScalar(k);
    P3D.bakeJoints(g);
    P3D.applyShadows(g, 0.07 / k);
    if (p.pose !== 'idle') P3D.applyPose(g, p.pose);
    g.userData.category = 'animals'; g.userData.withers = p.height;
    return g;
  }

  P3D.defineGenerator({
    id: 'animals.horse', version: '2.0.0', category: 'animals', rig: 'quadruped', budget: { lod0: 9000, lod1: 3500, lod2: 1200 },
    description: 'Лошадь со скелетом четвероногого: рост, масть, грива, хвост, возраст, сложение, поза, седло',
    params: {
      height: { type: 'number', min: 0.9, max: 1.85, default: 1.52, unit: 'м в холке' },
      coatColor: { type: 'color', default: 0x6a4028 },
      maneColor: { type: 'color' },
      maneLength: { type: 'number', min: 0, max: 1, default: 0.6 },
      tailLength: { type: 'number', min: 0, max: 1, default: 0.8 },
      age: { type: 'number', min: 0.3, max: 30, default: 7, unit: 'лет' },
      build: { type: 'number', min: 0.8, max: 1.25, default: 1 },
      socks: { type: 'enum', values: ['none', 'front', 'hind', 'all'], default: 'none' },
      blaze: { type: 'boolean', default: false },
      feathers: { type: 'boolean', default: false },
      saddle: { type: 'boolean', default: false },
      bridle: { type: 'boolean', default: true },
      pose: { type: 'enum', values: ['idle', 'graze', 'alert', 'lie', 'rear'], default: 'idle' }
    },
    build: buildHorse
  });
})(typeof globalThis !== 'undefined' ? globalThis : this);


/* ---- generators/terrain.js ---- */
// P3D generators/terrain — участок рельефа (холмы, овраг, бугры) и камни/скалы через SDF.
// Рельеф — сетка высот из fbm с простой «эрозией» (сглаживание склонов); камень — эллипсоид с шумовым смещением (surface nets).
(function (root) {
  'use strict';
  const P3D = root.P3D;

  function buildPatch(p, ctx) {
    const THREE = root.THREE, mt = P3D.materials('terrain_' + p.biome), n = Math.round(p.size / p.cell);
    const cols = { steppe: [0x8a7e58, 0xa89a6a], forest: [0x4e5a34, 0x6a6a44], snow: [0xe4e8ea, 0xc8ced2], desert: [0xc8a86a, 0xdcc08a] }[p.biome];
    const geo = new THREE.PlaneGeometry(p.size, p.size, n, n); geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position, h = new Float32Array(pos.count);
    for (let i = 0; i < pos.count; i++) { const x = pos.getX(i), z = pos.getZ(i); let y = P3D.fbm3(x / p.scale, 0.3, z / p.scale, 4, ctx.seed) * p.amplitude; if (p.ravine > 0) { const d = Math.abs(z - Math.sin(x / p.size * 3.1) * p.size * 0.15); y -= Math.max(0, 1 - d / (p.size * 0.12)) * p.ravine; } h[i] = y; }
    for (let it = 0; it < p.erosion; it++) { const c = h.slice(); for (let j = 1; j < n; j++) for (let i = 1; i < n; i++) { const k = j * (n + 1) + i; h[k] = c[k] * 0.5 + (c[k - 1] + c[k + 1] + c[k - n - 1] + c[k + n + 1]) * 0.125; } }
    let mn = Infinity; for (let i = 0; i < pos.count; i++) mn = Math.min(mn, h[i]);
    for (let i = 0; i < pos.count; i++) pos.setY(i, h[i] - mn);
    geo.computeVertexNormals();
    const g = new THREE.Group(); P3D.add(g, geo, mt('ground', cols[0], { tex: 'steppe.jpg', uvm: 4 }));
    const out = P3D.bake(g); out.userData.category = 'terrain'; out.userData.heightAt = (x, z) => { const i = Math.round((x + p.size / 2) / p.cell), j = Math.round((z + p.size / 2) / p.cell); return (h[Math.max(0, Math.min(n, j)) * (n + 1) + Math.max(0, Math.min(n, i))] || 0) - mn; };
    return out;
  }

  function buildRock(p, ctx) {
    const THREE = root.THREE, S = P3D.sdf, r = ctx.stream('shape');
    const parts = [S.ellipsoid(0, p.height * 0.45, 0, p.width / 2, p.height / 2, p.width * p.flat / 2)];
    for (let i = 0; i < p.lumps; i++) parts.push(S.sphere(r(-0.3, 0.3) * p.width, r(0.2, 0.6) * p.height, r(-0.3, 0.3) * p.width, r(0.25, 0.4) * p.width));
    const f = S.displace(S.smoothUnion(p.width * 0.25, ...parts), p.width * p.roughness, 2.2 / p.width, ctx.seed);
    const L = Math.max(p.width, p.height) * 0.9;
    const geo = S.mesh(f, { min: [-L, -0.05, -L], max: [L, p.height * 1.4, L] }, [22, 30, 40][2 - p.lod]);
    const g = new THREE.Group(); P3D.add(g, geo, P3D.material('rock.stone', p.color, { tex: 'stone.jpg', uvm: 1 }));
    const out = P3D.bake(g); out.userData.category = 'terrain'; return out;
  }

  P3D.defineGenerator({ id: 'terrain.patch', version: '2.0.0', category: 'terrain', budget: { lod0: 20000, lod1: 8000, lod2: 2000 }, description: 'Участок рельефа: холмы, овраг, сглаживание склонов',
    params: { size: { type: 'number', min: 4, max: 400, default: 40 }, cell: { type: 'number', min: 0.25, max: 10, default: 1 }, amplitude: { type: 'number', min: 0, max: 60, default: 3 }, scale: { type: 'number', min: 1, max: 200, default: 14 },
      ravine: { type: 'number', min: 0, max: 20, default: 0 }, erosion: { type: 'integer', min: 0, max: 8, default: 2 }, biome: { type: 'enum', values: ['steppe', 'forest', 'snow', 'desert'], default: 'steppe' } }, build: buildPatch });
  P3D.defineGenerator({ id: 'terrain.rock', version: '2.0.0', category: 'terrain', budget: { lod0: 6000, lod1: 2500, lod2: 1000 }, description: 'Камень/валун/скала через SDF: сглаженное объединение и шум',
    params: { width: { type: 'number', min: 0.1, max: 30, default: 1.2 }, height: { type: 'number', min: 0.1, max: 30, default: 0.8 }, flat: { type: 'number', min: 0.3, max: 1.5, default: 0.85 }, lumps: { type: 'integer', min: 0, max: 6, default: 3 },
      roughness: { type: 'number', min: 0, max: 0.3, default: 0.12 }, color: { type: 'color', default: 0x8a867c }, lod: { type: 'integer', min: 0, max: 2, default: 0 } }, build: buildRock });
})(typeof globalThis !== 'undefined' ? globalThis : this);
