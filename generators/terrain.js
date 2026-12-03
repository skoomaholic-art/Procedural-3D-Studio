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
