// Код моделей из библиотеки (Model-Library-and-Preset-Memory/models/**/*.js): генераторы, которым не подошли общие.
// Подгружаются после генераторов студии: в Node — index.node.js, в браузере — dist/p3d-library.js (собирает scripts/bundle.js).
// Где библиотека: P3D_LIBRARY, иначе localPath, иначе кэш из library.config.json. P3D_NO_LIBRARY=1 — не подгружать.
'use strict';
const fs = require('fs'), path = require('path');
const STUDIO = path.join(__dirname, '..');

function libraryDir() {
  if (process.env.P3D_LIBRARY) return path.resolve(process.env.P3D_LIBRARY);
  const cfg = JSON.parse(fs.readFileSync(path.join(STUDIO, 'library.config.json'), 'utf8'));
  const local = path.resolve(STUDIO, cfg.localPath); if (fs.existsSync(local)) return local;
  return path.resolve(STUDIO, cfg.cachePath);
}
// файлы по алфавиту, чтобы порядок подгрузки был одинаков везде
function libraryModelFiles(lib = libraryDir()) {
  if (process.env.P3D_NO_LIBRARY) return [];
  const walk = d => fs.existsSync(d) ? fs.readdirSync(d, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))
    .flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : e.name.endsWith('.js') ? [path.join(d, e.name)] : []) : [];
  return walk(path.join(lib, 'models'));
}
// собрать dist/p3d-library.js для просмотрщика (пустой файл, если моделей нет)
function writeLibraryBundle(lib = libraryDir()) {
  const files = libraryModelFiles(lib);
  const parts = [`/* Модели библиотеки (${files.length}) — dist/p3d-library.js, собран scripts/library-models.js. Нужны THREE и dist/p3d.js. */`];
  for (const f of files) parts.push(`\n/* ---- ${path.relative(lib, f)} ---- */\n` + fs.readFileSync(f, 'utf8'));
  const out = path.join(STUDIO, 'dist/p3d-library.js'); fs.mkdirSync(path.dirname(out), { recursive: true }); fs.writeFileSync(out, parts.join('\n'));
  return { out, files };
}
module.exports = { libraryDir, libraryModelFiles, writeLibraryBundle };
