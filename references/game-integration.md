# Подключение студии к игре (three.js без сборки)

## Что обычно есть в игре
- Реестр `MODELS` (define/get/swap/place/along/instanced): присланный `.glb` из `models/list.json` важнее процедурной модели; текстуры слотов — `tex/models/<слот>.png`.
- Файлы моделей по категориям (`js/models/*.js`), манифесты `docs/models/<категория>.json`, страница-галерея.
- Животные и люди — функции `make*` с ригом в `userData` (legs, neck, head, tail).

## Как подключить (не ломая игру)
1. `node scripts/bundle.js` → скопировать `dist/p3d.js` в `js/vendor/p3d.js`.
2. В `index.html` после ядра игры и до файлов моделей: `<script src="js/vendor/p3d.js"></script>`.
3. Пресеты из библиотеки (по закреплённой ревизии) — в `data/p3d-presets.json`, затем
   `fetch('data/p3d-presets.json').then(r=>r.json()).then(list=>P3D.installInto(MODELS, list))`.
   Модели-файлы GLB из библиотеки грузятся `THREE.GLTFLoader`.
4. Глобальная функция фактур игры `MT(color, tex, rep, o)` подхватывается материалами студии автоматически.

## Различия
- Риг лошади студии: `userData.joints` (`legFL…`, `kneeFL…`, `neck`, `head`, `tail`, `body`). Если сцены ждут `userData.legs[4]`, сделать обёртку: `g.userData.legs=[J.legFL,J.legFR,J.legBL,J.legBR]`.
- Перевод хелперов игры на ядро — по одному файлу, со сверкой `P3D.geometryHash` до и после.

## Импорт моделей игры в библиотеку
`scripts/export_page.py` + сниппет игры (`__p3dList()`, `__p3dOne(имя)`, хранится в приватном репо игры) → `scripts/import_glb.py`.
