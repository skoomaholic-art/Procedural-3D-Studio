# Changelog
## 2.1.0 — 2026-12-03
- Код моделей из библиотеки (`models/**/*.js` в Model-Library-and-Preset-Memory) подгружается после генераторов студии: `scripts/library-models.js`; в Node — `index.node.js`, в просмотрщике — `dist/p3d-library.js` (собирают `bundle.js`, `catalog.js` перед снимками и `screenshot.py`). `P3D_NO_LIBRARY=1` — без библиотеки.
- Риги по типам: `P3D.RIGS` (quadruped, biped); отчёт `catalog.js` проверяет шарниры рига своего типа, а не всегда четвероногого.
## 2.0.0 — 2026-12-03
- Ядро вынесено из повторяющихся хелперов Tumar: random, noise, geometry, loft (+sweep, surfacePoint, attach, cap, twist), deformation, uv, materials, merge (bake/bakeJoints), measure.
- Реестр генераторов и пресетов, адаптер к MODELS, проверка параметров.
- Генераторы: nature.tree, buildings.house, animals.horse, terrain.patch, terrain.rock.
- Анимация: шарниры, позы, шаг/рысь/галоп, ветер, колёса, крылья. LOD, инстансы, кэш. SDF + surface nets. Ветвление.
- Просмотрщик 6 ракурсов, screenshot.py, bench, catalog (sync/search/load/build/validate/save-draft/set-status/pin/publish), batch.
- Лицензия кода: PolyForm Noncommercial 1.0.0 (three.js в vendor — MIT).
- Скилл переименован в procedural-3d-studio.
