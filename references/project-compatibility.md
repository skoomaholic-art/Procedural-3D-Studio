# Совместимость с Tumar и другими играми

Проверено по исходникам Tumar (repo skoomaholic-art/Tumar, three.js r128, без сборки).

## Что есть в игре
- `js/core/props.js`: `MODELS` — define/get/swap/place/along/instanced/build/skinSlots/has/list/ready; присланный `.glb` из `models/list.json` важнее процедурной модели; текстуры слотов — `tex/models/<слот>.png` из `tex/models/list.json`.
- `js/models/*.js` (props, props2, buildings, buildings2, nature, weapons, vehicles, vehicles2, animals, people) — ~6400 строк; в каждом файле свои копии хелперов: `rng`/`seed+rnd` (Park–Miller ×16807), `n3`, `mt`/`mats`, `puv`, `bake`, `cbox`, `lathe`, `tube`, `rod`, `pillow`, `loft`.
- `docs/models/<категория>.json` — манифесты; `tools/gallery.html` — галерея.
- Животные — не `MODELS.define`, а замена `makeHorse/makeSheep/makeCow/makeDog` с ригом в `userData.legs/neck/head/tail`.

## Как подключить студию (не ломая игру)
1. `node scripts/bundle.js` → скопировать `dist/p3d.js` в `js/vendor/p3d.js`.
2. В `index.html` после `js/core/props.js` и до `js/models/*.js`: `<script src="js/vendor/p3d.js"></script>`.
3. Пресеты: положить нужные JSON из библиотеки (по закреплённой ревизии) в `data/p3d-presets.json` и вызвать
   `fetch('data/p3d-presets.json').then(r=>r.json()).then(list=>P3D.installInto(MODELS, list))` — модели появятся под своими id.
4. Готовая игра продолжает работать без изменений: глобальный `MT` из `engine.js` подхватывается материалами студии автоматически.

## Различия, о которых надо помнить
- Риг лошади студии: `userData.joints` (`legFL…`, `kneeFL…`, `neck`, `head`, `tail`, `body`). Сцены Tumar ждут `userData.legs[4]`, `neck`, `head`, `tail` — при замене `makeHorse` сделать тонкую обёртку: `g.userData.legs=[J.legFL,J.legFR,J.legBL,J.legBR]` и т.д.
- Хелперы в `js/models/*.js` пока не переведены на ядро: перевод — по одному файлу, со сверкой `geometryHash` до и после.
