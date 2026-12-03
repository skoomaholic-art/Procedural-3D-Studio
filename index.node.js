// Загрузка студии в Node (тесты, сборка моделей, отчёты). В браузере — dist/p3d.js или те же файлы <script> по порядку.
'use strict';
const path = require('path'), fs = require('fs');
if (!globalThis.THREE) globalThis.THREE = require('./vendor/three-r128.min.js');
const order = JSON.parse(fs.readFileSync(path.join(__dirname, 'p3d.files.json'), 'utf8'));
for (const f of [...order.core, ...order.extra, ...order.generators]) { const p = path.join(__dirname, f); if (fs.existsSync(p)) require(p); }
// код моделей из библиотеки (models/**/*.js) — после генераторов студии
for (const f of require('./scripts/library-models.js').libraryModelFiles()) require(f);
module.exports = globalThis.P3D;
