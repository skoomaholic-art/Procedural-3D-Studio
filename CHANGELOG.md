# Changelog
## 2.1.0 — 2026-12-03
- Импорт моделей из игр: viewer/glb.html, scripts/export_page.py (+ importers/common.js), scripts/import_glb.py, scripts/strip_glb.py; vendor GLTFLoader/GLTFExporter r128.
- catalog: пресеты-файлы GLB (generator import.glb@1.0.0) — проверка файла вместо сборки.
- SKILL.md: каждая модель из любого проекта — в библиотеку, без указания проекта.

## 2.0.0 — 2026-12-03
- Ядро вынесено из повторяющихся хелперов Tumar: random, noise, geometry, loft (+sweep, surfacePoint, attach, cap, twist), deformation, uv, materials, merge (bake/bakeJoints), measure.
- Реестр генераторов и пресетов, адаптер к MODELS, проверка параметров.
- Генераторы: nature.tree, buildings.house, animals.horse, terrain.patch, terrain.rock.
- Анимация: шарниры, позы, шаг/рысь/галоп, ветер, колёса, крылья. LOD, инстансы, кэш. SDF + surface nets. Ветвление.
- Просмотрщик 6 ракурсов, screenshot.py, bench, catalog (sync/search/load/build/validate/save-draft/set-status/pin/publish), batch.
- Лицензия кода: PolyForm Noncommercial 1.0.0 (three.js в vendor — MIT).
- Скилл переименован в procedural-3d-studio.
