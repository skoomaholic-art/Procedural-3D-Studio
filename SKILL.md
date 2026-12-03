---
name: procedural-3d-studio
description: "Procedural 3D Studio: игровые 3D-модели кодом на three.js — ядро, генераторы с параметрами, пресеты и библиотека моделей на GitHub, проверка 5 ракурсами, анимация, LOD. Ранее procedural-3d-models."
---

# Procedural 3D Studio

Модели не лепят в редакторе и не пишут заново каждый раз. Их собирает **генератор** (функция с версией и схемой параметров) из общего **ядра**. Удачный результат сохраняется **пресетом** в библиотеку на GitHub, а в новой сессии берётся оттуда.

- Студия (код): https://github.com/skoomaholic-art/Procedural-3D-Studio
- Библиотека (пресеты, превью, отчёты): https://github.com/skoomaholic-art/Model-Library-and-Preset-Memory

## Порядок работы (обязательный)
1. **Синхронизировать библиотеку:** `node scripts/catalog.js sync`. Нет сети — работать с локальной копией и назвать её версию (head).
2. **Искать до того, как строить:** `catalog.js search --category … --tag … --q …`. Сначала approved, потом review и draft.
   - Совпадение точное — `catalog.js build <id>` без регенерации.
   - Совпадение частичное — новый пресет с `extends: "<id>@<версия>"` и минимальными `overrides`.
   - Ничего нет — шаг 3.
3. **Подходящий генератор:** `node scripts/build-model.js` выводит список. Подходит — пресет на нём. Не подходит — новый генератор в `generators/` на функциях ядра (см. «Что где»). Сначала силуэт, потом вторичные формы, потом детали.
4. **Проверка:** `catalog.js save-draft --file p.json` собирает модель, проверяет геометрию, масштаб, детерминизм, бюджет и слоты, снимает 5 ракурсов и пишет паспорт, отчёт и превью. **Превью смотреть глазами** (Read PNG), а не только по `ok`. Исправлять конкретную причину. Не больше 3 итераций, потом оставить draft или review и сообщить.
5. **Сохранение:** статус ставит владелец. `set-status <id@v> review|approved|rejected` (approved — только с успешным отчётом и превью). Утверждённую версию не перезаписывать: правка → `--bump`.
6. **Публикация:** только с разрешения владельца. `catalog.js publish --branch library/… --yes`, затем PR. В main напрямую не пушить. Нет прав или сети — отдать локальный пакет и прямо сказать об этом.
7. **В игре** закреплять версию: `catalog.js pin <id>` → libraryRef (commit SHA) + engineVersion + preset@версия. Не зависеть от плавающего main.

## Правила, которые нельзя ломать
- Метры; основание y=0; центр x/z ≈ 0; перед — +z; длинные звенья (забор, стена) — вдоль x.
- Материал = слот `<модель>.<часть>` в `material.name` и `userData.slot`; `userData.uvm` — метров на повтор фактуры. Текстура подставляется из `tex/models/<слот>.png`.
- MeshLambertMaterial по умолчанию. MeshStandardMaterial — только где оправдано (`{standard:true}`).
- Случайность только через `P3D.rng / P3D.stream(seed,'часть')`. Алгоритм — Park–Miller ×16807 из Tumar. Не менять: поменяются утверждённые модели.
- Склейка обязательна: статичная модель — `P3D.bake` (3–10 мешей), фигура — `P3D.bakeJoints` (шарниры сохраняются, 15–25 мешей).
- Код конкретной модели, если общий генератор не подходит, — в библиотеке `models/<категория>/<id>.js` (`P3D.defineGenerator`); студия подгружает его сама (`scripts/library-models.js`). Риг указывать типом из `P3D.RIGS` (`quadruped`, `biped`) — отчёт проверит его шарниры.
- Присланный `.glb` из `models/list.json` важнее процедурной модели. Контракт `MODELS` (define/get/swap/place/along/instanced) не меняется: пресеты подключаются адаптером `P3D.installInto(MODELS, presets)`.
- Не считать функцию готовой, пока она не найдена в коде и не прошла тест. Не выдумывать скрытые части без пометки.

## Что где
| Задача | Файл |
|---|---|
| случайность, шум | `core/random.js`, `core/noise.js` |
| простые тела, вращение профиля, выдавливание, трубки, mirror/radialArray/scatter | `core/geometry.js` |
| протягивание сечений, sweep, точка на поверхности, attach, лоскут по кольцам | `core/loft.js` |
| bend/twist/taper/sag/wobble, сварка нормалей | `core/deformation.js` |
| UV в метрах, ownUV | `core/uv.js` |
| материалы-слоты с кэшем | `core/materials.js` |
| склейка, тени мелочи | `core/merge.js` |
| метрики, проверка, хэш геометрии | `core/measure.js` |
| генераторы, параметры, пресеты, наследование, адаптер MODELS | `core/registry.js` |
| ветвление (деревья, корни) | `core/lsystem.js` |
| SDF и сетка из поля (органика, скалы, вырезы вместо CSG) | `core/sdf.js` |
| LOD, упрощение, инстансы, кэш | `optimization/` |
| шарниры, позы, циклы движения | `animation/` |
| генераторы: дерево, дом, лошадь, рельеф, камень | `generators/` |
| пропорции, конструкция, ошибки | `references/*.md` — читать нужный, не все |
| совместимость с Tumar | `references/project-compatibility.md` |

## Команды
```bash
npm test                                   # тесты ядра и генераторов
node scripts/bundle.js                     # dist/p3d.js — один файл для игры и просмотрщика
node scripts/build-model.js <gen> '<json>' <seed> [--shots out/x]
python3 scripts/screenshot.py --generator <gen> --params '<json>' --seed N --out out/x   # лист 5 ракурсов + JSON
node scripts/validate.js                   # все генераторы и пресеты
node scripts/batch.js examples/batch-aul.json [--save-drafts]   # согласованный набор
node scripts/catalog.js sync|search|load|build|validate|save-draft|set-status|pin|publish
```

## Готово, когда
- `npm test` зелёный; `validate.js` без ✗;
- превью 5 ракурсов просмотрено: силуэт читается, пропорции рядом с человеком 1.75 м верные, модель стоит на земле;
- треугольники ≤ бюджета генератора (или пресета), мешей в норме;
- пресет и отчёт лежат в библиотеке, статус и версия названы честно.
