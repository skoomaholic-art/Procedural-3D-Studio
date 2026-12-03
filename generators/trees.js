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
