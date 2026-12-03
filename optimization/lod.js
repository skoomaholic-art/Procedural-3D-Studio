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
