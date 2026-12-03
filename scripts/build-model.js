#!/usr/bin/env node
// Собрать модель генератором и вывести метрики/проверку: node scripts/build-model.js nature.tree '{"species":"birch"}' 42 [--shots out/birch]
'use strict';
const P = require('../index.node.js'), cp = require('child_process'), path = require('path');
const [gen, params = '{}', seed = '1'] = process.argv.slice(2).filter(a => !a.startsWith('--'));
if (!gen) { console.log('генераторы:', JSON.stringify(P.listGenerators(), null, 1)); process.exit(0); }
const t0 = Date.now(), g = P.build(gen, JSON.parse(params), Number(seed)), ms = Date.now() - t0, G = P.getGenerator(gen);
const lod = JSON.parse(params).lod || 0, v = P.validateMesh(g, { maxTriangles: G.budget && G.budget['lod' + lod], centered: G.category !== 'animals' });
console.log(JSON.stringify({ generator: G.id + '@' + G.version, seed: Number(seed), genMs: ms, hash: P.geometryHash(g), ok: v.ok, errors: v.errors, warnings: v.warnings, metrics: v.metrics }, null, 1));
const i = process.argv.indexOf('--shots'); if (i > 0) cp.spawnSync('python3', [path.join(__dirname, 'screenshot.py'), '--generator', gen, '--params', params, '--seed', seed, '--out', process.argv[i + 1]], { stdio: 'inherit' });
process.exit(v.ok ? 0 : 1);
