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
