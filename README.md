# Procedural 3D Studio

Процедурные игровые 3D-модели на three.js: общее ядро геометрии, генераторы с версиями и схемой параметров, пресеты с наследованием, проверка (геометрия, масштаб, детерминизм, бюджет, 5 ракурсов), анимация и LOD. Утверждённые модели хранятся в отдельном репозитории [Model-Library-and-Preset-Memory](https://github.com/skoomaholic-art/Model-Library-and-Preset-Memory).

Это и скилл Claude (`SKILL.md`, ID `procedural-3d-studio`, бывший `procedural-3d-models`), и библиотека JS для игр без сборки (`dist/p3d.js`, нужен глобальный `THREE` r128+).

## Быстрый старт
```bash
npm test                         # 32 теста ядра и генераторов
node scripts/bundle.js           # dist/p3d.js
node scripts/build-model.js animals.horse '{"saddle":true}' 1 --shots out/horse
node scripts/catalog.js sync && node scripts/catalog.js search --category nature
```
В браузере:
```html
<script src="three.min.js"></script><script src="dist/p3d.js"></script>
<script> const tree = P3D.build('nature.tree', {species:'birch', height:12}, 42); scene.add(tree); </script>
```

## Состав
| Папка | Что внутри |
|---|---|
| `core/` | random (Park–Miller, как в исходных играх), noise, geometry, loft/sweep/attach, deformation, uv, materials, merge, measure, registry (генераторы, пресеты, адаптер MODELS), lsystem, sdf |
| `generators/` | `nature.tree`, `buildings.house`, `animals.horse`, `terrain.patch`, `terrain.rock` (все 2.0.0) |
| `animation/` | шарниры, позы, циклы: шаг/рысь/галоп, двуногие, крылья, колёса, ветер |
| `optimization/` | упрощение и LOD, инстансы с вариацией цвета, кэш моделей |
| `viewer/` | лист 6 ракурсов для проверки, сцена-замер `bench.html` |
| `scripts/` | catalog (клиент библиотеки), build-model, validate, batch, screenshot.py, bench.py, bundle |
| `schemas/` | preset (паспорт модели), report, index — JSON Schema |
| `references/` | пропорции и конструкция по семействам, подключение к игре, ловушки |
| `presets/` | профили стиля: low-poly, stylized, stylized-realistic, mobile |
| `tests/` | node:test |

## Версии
Студия 2.0.0 · схема 1 · three.js r128 (vendor, MIT). Генераторы версионируются отдельно (`id@major.minor.patch`); пресет ссылается на версию генератора, совместимой считается та же major-версия не ниже указанной.

## Лицензия
Код — [PolyForm Noncommercial 1.0.0](https://polyformproject.org/licenses/noncommercial/1.0.0) © 2026 skoomaholic-art (см. `LICENSE`): бесплатно для некоммерческого использования, коммерческое — по договорённости. `vendor/three-r128.min.js` — three.js под MIT. Модели библиотеки — CC BY-NC 4.0.
