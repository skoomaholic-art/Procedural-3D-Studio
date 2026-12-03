#!/usr/bin/env node
// Проверка всех генераторов (параметры по умолчанию, 3 seed: валидность, детерминизм, бюджет) и, если доступна библиотека, всех пресетов.
'use strict';
const P = require('../index.node.js'); let bad = 0;
for (const { id, versions } of P.listGenerators()) {
  if (id.startsWith('test.')) continue; const G = P.getGenerator(id + '@' + versions[versions.length - 1]);
  for (const seed of [1, 2, 3]) {
    const a = P.build(G.id, {}, seed), v = P.validateMesh(a, { maxTriangles: G.budget && G.budget.lod0, centered: G.category !== 'animals' }), det = P.geometryHash(a) === P.geometryHash(P.build(G.id, {}, seed));
    const ok = v.ok && det; if (!ok) bad++; console.log(ok ? '✓' : '✗', G.id + '@' + G.version, 'seed', seed, v.metrics.triangles + '△', v.metrics.meshes + ' мешей', det ? '' : 'НЕ детерминирован', v.errors.join('; '));
  }
}
try { const cat = require('./catalog.js'), presets = cat.allPresets(); if (presets.length) { console.log('— пресеты библиотеки (' + cat.libDir() + ')'); for (const p of presets) { const errs = cat.validatePreset(p, presets, P); if (errs.length) bad++; console.log(errs.length ? '✗' : '✓', p.id + '@' + p.version, p.status, errs.join('; ')); } } } catch (e) { console.log('библиотека недоступна:', e.message); }
process.exit(bad ? 1 : 0);
