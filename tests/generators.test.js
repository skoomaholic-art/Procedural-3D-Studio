// Тесты генераторов пилота (дерево, дом, лошадь): детерминизм, масштаб, бюджеты, слоты, риг.
'use strict';
const test = require('node:test'), assert = require('node:assert');
const P = require('../index.node.js');

const CASES = [
  ['nature.tree', { species: 'oak' }, { height: 7 }], ['nature.tree', { species: 'birch', season: 'autumn' }, { height: 7 }],
  ['nature.tree', { species: 'poplar', height: 14 }, { height: 14 }], ['nature.tree', { species: 'spruce', season: 'winter', height: 11 }, { height: 11 }],
  ['nature.tree', { species: 'dead', height: 5 }, { height: 5 }], ['nature.tree', { species: 'oak', lod: 2 }, { height: 7 }],
  ['buildings.house', { style: 'adobe' }, {}], ['buildings.house', { style: 'hata', windowsFront: 3 }, {}], ['buildings.house', { style: 'log', floors: 2, roof: 'hip' }, {}],
  ['buildings.house', { style: 'brick', roof: 'flat', damage: 0.9 }, {}], ['buildings.house', { style: 'adobe', damage: 0.5, porch: true }, {}],
  ['animals.horse', {}, { centered: false }], ['animals.horse', { age: 1, socks: 'all', blaze: true }, { centered: false }], ['animals.horse', { saddle: true, height: 1.65, maneLength: 1 }, { centered: false }]
];

for (const [gen, params, expect] of CASES) {
  test(`${gen} ${JSON.stringify(params)}: валидна, детерминирована, в бюджете`, () => {
    const a = P.build(gen, params, 42), b = P.build(gen, params, 42), c = P.build(gen, params, 43);
    const v = P.validateMesh(a, Object.assign({ tol: 0.02, maxTriangles: P.getGenerator(gen).budget['lod' + (params.lod || 0)] }, expect));
    assert.ok(v.ok, v.errors.join('; '));
    assert.strictEqual(P.geometryHash(a), P.geometryHash(b), 'одинаковые параметры и seed → одинаковая геометрия');
    if (gen !== 'animals.horse') assert.notStrictEqual(P.geometryHash(a), P.geometryHash(c), 'другой seed → другая модель');
    assert.ok(v.metrics.slots.length >= 1 && v.metrics.slots.every(s => /^[a-z0-9_]+\.[a-z0-9_]+$/.test(s)), 'слоты <модель>.<часть>: ' + v.metrics.slots);
    assert.ok(v.metrics.meshes <= (gen === 'animals.horse' ? 30 : 12), 'мешей ' + v.metrics.meshes);
  });
}

test('лошадь: рост в холке = параметр, риг полный, жеребёнок меньше', () => {
  const h = P.build('animals.horse', { height: 1.6 }, 1);
  assert.ok(P.checkRig(h, ['body', 'neck', 'head', 'tail', 'legFL', 'legFR', 'legBL', 'legBR', 'kneeFL', 'kneeFR', 'kneeBL', 'kneeBR']).ok);
  assert.strictEqual(h.userData.withers, 1.6); assert.ok(h.userData.eyes && h.userData.eyes.userData.noMerge);
  const foal = P.measureModel(P.build('animals.horse', { height: 1.0, age: 0.5 }, 1)), adult = P.measureModel(P.build('animals.horse', { height: 1.6 }, 1));
  assert.ok(foal.size.z < adult.size.z);
});

test('дом: габарит по ширине/глубине с учётом свеса крыши', () => {
  const m = P.measureModel(P.build('buildings.house', { width: 8, depth: 5 }, 1));
  assert.ok(m.size.x >= 8 && m.size.x <= 9.2, 'x=' + m.size.x); assert.ok(m.size.z >= 5 && m.size.z <= 6.4, 'z=' + m.size.z);
});

test('дерево: зима — у лиственных нет листвы, у ели есть снег', () => {
  const oak = P.measureModel(P.build('nature.tree', { species: 'oak', season: 'winter' }, 1));
  assert.ok(!oak.slots.includes('tree_oak.leaves'));
  const spruce = P.measureModel(P.build('nature.tree', { species: 'spruce', season: 'winter' }, 1));
  assert.ok(spruce.slots.includes('tree_spruce.snow'));
});
