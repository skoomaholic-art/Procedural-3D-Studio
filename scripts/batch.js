#!/usr/bin/env node
// Пакетная генерация согласованного набора (студия 3.0): одна спецификация → много вариантов, общий стиль и бюджеты, сводный отчёт.
//   node scripts/batch.js examples/batch-aul.json [--save-drafts]
// Спецификация: {name, style, items:[{generator|preset, params, seed, count, vary:{param:[значения]}, idPrefix}]}
'use strict';
const fs = require('fs'), path = require('path'), cp = require('child_process'), P = require('../index.node.js'), cat = require('./catalog.js');
const file = process.argv[2]; if (!file) { console.error('укажите файл спецификации'); process.exit(2); }
const spec = JSON.parse(fs.readFileSync(file, 'utf8')), presets = cat.allPresets(), look = cat.lookupFactory(presets), out = [];
for (const it of spec.items) {
  const n = it.count || 1, keys = Object.keys(it.vary || {});
  for (let i = 0; i < n; i++) {
    const vary = {}; keys.forEach(k => { const vals = it.vary[k]; vary[k] = vals[i % vals.length]; });
    const seed = (it.seed || 1) + i; let g, gen;
    if (it.preset) { const base = look(it.preset); const r = P.resolvePreset(base, look); gen = r.generator; g = P.build(gen, Object.assign({}, r.params, it.params || {}, vary), seed); }
    else { gen = it.generator; g = P.build(gen, Object.assign({}, it.params || {}, vary), seed); }
    const G = P.getGenerator(gen), v = P.validateMesh(g, { maxTriangles: G.budget && G.budget.lod0, centered: G.category !== 'animals' });
    const id = (it.idPrefix || (it.preset || gen)) + '.v' + (i + 1);
    out.push({ id, generator: G.id + '@' + G.version, seed, vary, ok: v.ok, triangles: v.metrics.triangles, meshes: v.metrics.meshes, size: v.metrics.size, errors: v.errors });
    if (process.argv.includes('--save-drafts') && v.ok) {
      const preset = it.preset ? { schemaVersion: 1, id, extends: look(it.preset).id + '@' + look(it.preset).version, seed, overrides: Object.assign({}, it.params || {}, vary), style: spec.style, tags: [spec.name, 'batch'] }
        : { schemaVersion: 1, id, generator: G.id + '@' + G.version, seed, params: Object.assign({}, it.params || {}, vary), style: spec.style, tags: [spec.name, 'batch'] };
      const tmp = path.join(require('os').tmpdir(), id + '.json'); fs.writeFileSync(tmp, JSON.stringify(preset));
      cp.spawnSync('node', [path.join(__dirname, 'catalog.js'), 'save-draft', '--file', tmp, '--note', 'batch ' + spec.name], { stdio: 'inherit' });
    }
  }
}
const sum = { name: spec.name, date: new Date().toISOString(), total: out.length, ok: out.filter(o => o.ok).length, triangles: out.reduce((s, o) => s + o.triangles, 0), items: out };
console.log(JSON.stringify(sum, null, 1)); process.exit(sum.ok === sum.total ? 0 : 1);
