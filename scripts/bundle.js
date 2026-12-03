#!/usr/bin/env node
// Сборка dist/p3d.js — один файл для игры/просмотрщика: ядро + доп. модули + генераторы (порядок из p3d.files.json).
'use strict';
const fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..');
const order = JSON.parse(fs.readFileSync(path.join(ROOT, 'p3d.files.json'), 'utf8'));
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
const parts = [`/* Procedural 3D Studio v${pkg.version} — dist/p3d.js, собран scripts/bundle.js. Нужен глобальный THREE (r128+). */`];
for (const f of [...order.core, ...order.extra, ...order.generators]) parts.push(`\n/* ---- ${f} ---- */\n` + fs.readFileSync(path.join(ROOT, f), 'utf8'));
fs.mkdirSync(path.join(ROOT, 'dist'), { recursive: true });
fs.writeFileSync(path.join(ROOT, 'dist/p3d.js'), parts.join('\n'));
console.log('dist/p3d.js', (fs.statSync(path.join(ROOT, 'dist/p3d.js')).size / 1024).toFixed(1) + ' KB');
const lb = require('./library-models.js').writeLibraryBundle(); console.log('dist/p3d-library.js', lb.files.length + ' файл(ов) моделей библиотеки');
