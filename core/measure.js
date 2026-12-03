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
