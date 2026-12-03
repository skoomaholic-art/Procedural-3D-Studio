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
