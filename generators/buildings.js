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
