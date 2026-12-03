// Модульные тесты ядра: node --test tests/
'use strict';
const test = require('node:test'), assert = require('node:assert');
const P = require('../index.node.js'), THREE = globalThis.THREE;

test('rng: тот же алгоритм, что в Tumar (Park–Miller ×16807)', () => {
  // эталон — копия функции из Tumar js/models/buildings.js
  function tumarRng(seed) { let s = (Math.abs(seed | 0) % 2147483646) + 1; return (a = 0, b = 1) => { s = (s * 16807) % 2147483647; return a + (b - a) * ((s - 1) / 2147483646); }; }
  for (const seed of [1, 7, 42, 571, 123456]) { const a = P.rng(seed), b = tumarRng(seed); for (let i = 0; i < 50; i++) assert.strictEqual(a(), b()); }
});

test('stream: независимые потоки и повторяемость', () => {
  const a1 = P.stream(42, 'leaves'), a2 = P.stream(42, 'leaves'), b = P.stream(42, 'branches');
  const s1 = [a1(), a1(), a1()], s2 = [a2(), a2(), a2()], s3 = [b(), b(), b()];
  assert.deepStrictEqual(s1, s2); assert.notDeepStrictEqual(s1, s3);
});

test('noise: значения в [-1,1], детерминированы', () => {
  for (let i = 0; i < 500; i++) { const v = P.n3(i * 0.37, i * 0.11, -i * 0.23); assert.ok(v >= -1 && v <= 1); }
  assert.strictEqual(P.n3(1.5, 2.5, 3.5), P.n3(1.5, 2.5, 3.5));
});

test('loft: число вершин, торцы, рамки сечений, своя развёртка', () => {
  const secs = [{ p: [0, 0, 0], w: 0.2, u: 0.2 }, { p: [0, 1, 0], w: 0.3, u: 0.3 }, { p: [0, 2, 0], w: 0.1, u: 0.1 }];
  const g = P.loftGeo(secs, { seg: 8 }); assert.strictEqual(g.attributes.position.count, 3 * 9); assert.strictEqual(g.userData.frames.length, 3); assert.ok(g.userData.ownUV);
  const c = P.loftGeo(secs, { seg: 8, cap: true }); assert.strictEqual(c.attributes.position.count, 3 * 9 + 2);
  const sp = P.surfacePoint(g.userData.frames, 0.5, Math.PI / 2, 0.01); assert.ok(sp.point.y > 0.9 && sp.point.y < 1.1);
});

test('bake: один меш на материал, основание на y=0, центр в 0, UV есть', () => {
  const mt = P.materials('t'), g = new THREE.Group();
  for (let i = 0; i < 10; i++) P.add(g, P.box(0.3, 0.3, 0.3), mt('a', 0xff0000), i, 5, 3);
  P.add(g, P.cyl(0.1, 0.1, 1), mt('b', 0x00ff00), 0, 6, 3);
  const b = P.bake(g), m = P.measureModel(b);
  assert.strictEqual(m.meshes, 2); assert.ok(Math.abs(m.box.min[1]) < 1e-6);
  assert.ok(Math.abs(m.box.min[0] + m.box.max[0]) < 1e-6 && Math.abs(m.box.min[2] + m.box.max[2]) < 1e-6);
  b.traverse(o => { if (o.isMesh) assert.ok(o.geometry.attributes.uv); });
});

test('bakeJoints: шарниры и узлы noMerge сохраняются', () => {
  const mt = P.materials('r'), g = new THREE.Group(); P.rig(g, 'test');
  const j = P.joint(g, g, 'arm', 0, 1, 0); for (let i = 0; i < 4; i++) P.add(j, P.box(0.1, 0.1, 0.1), mt('skin', 0xffffff), 0, -i * 0.1, 0);
  const eyes = new THREE.Group(); eyes.userData.noMerge = true; j.add(eyes); P.add(eyes, P.sph(0.02), mt('eye', 0)); P.add(eyes, P.sph(0.02), mt('eye', 0), 0.05);
  P.bakeJoints(g);
  assert.strictEqual(P.jointsOf(g).arm, j); assert.strictEqual(j.children.filter(c => c.isMesh).length, 1); assert.strictEqual(eyes.children.length, 2);
});

test('validateMesh: ловит NaN, висящую модель, превышение бюджета', () => {
  const mt = P.materials('v'), g = new THREE.Group(); const geo = P.box(1, 1, 1); geo.attributes.position.array[0] = NaN; P.add(g, geo, mt('x', 1), 0, 2, 0);
  const r = P.validateMesh(g, { maxTriangles: 2 }); assert.strictEqual(r.ok, false);
  assert.ok(r.errors.some(e => e.includes('NaN'))); assert.ok(r.errors.some(e => e.includes('y=0'))); assert.ok(r.errors.some(e => e.includes('бюджета')));
});

test('деформации: bend/twist/taper/wobble без NaN и с сохранением числа вершин', () => {
  for (const f of [g => P.bend(g, 0.8), g => P.twist(g, 1.2), g => P.taper(g, 0.3), g => P.wobble(g, { a: 0.05, f: 3, seed: 2 }), g => P.sag(g, 0.2, 'y')]) {
    const g = new THREE.BoxGeometry(0.4, 2, 0.4, 2, 8, 2), n = g.attributes.position.count; f(g);
    assert.strictEqual(g.attributes.position.count, n); for (const v of g.attributes.position.array) assert.ok(isFinite(v));
  }
});

test('registry: версии, совместимость по major, проверка диапазонов', () => {
  P.defineGenerator({ id: 'test.cube', version: '1.0.0', params: { size: { type: 'number', min: 0.1, max: 5, default: 1 }, kind: { type: 'enum', values: ['a', 'b'], default: 'a' } }, build: p => { const g = new THREE.Group(); P.add(g, P.box(p.size, p.size, p.size), P.material('cube.body', 0xffffff), 0, p.size / 2, 0); return g; } });
  P.defineGenerator({ id: 'test.cube', version: '1.2.0', params: { size: { type: 'number', min: 0.1, max: 5, default: 1 } }, build: p => { const g = new THREE.Group(); P.add(g, P.box(p.size, p.size, p.size), P.material('cube.body', 0xffffff), 0, p.size / 2, 0); return g; } });
  assert.strictEqual(P.getGenerator('test.cube@1.0.0').version, '1.0.0');
  assert.strictEqual(P.getGenerator('test.cube@1.1.0').version, '1.2.0');
  assert.throws(() => P.getGenerator('test.cube@2.0.0'));
  assert.throws(() => P.build('test.cube@1.0.0', { size: 9 }), /size=9 > 5/);
  assert.throws(() => P.build('test.cube@1.0.0', { kind: 'z' }));
  assert.throws(() => P.build('test.cube@1.0.0', { colour: 1 }), /неизвестный/);
});

test('пресеты: наследование, overrides, цикл, неизвестный родитель', () => {
  const lib = {
    'cube.base': { id: 'cube.base', version: '1.0.0', generator: 'test.cube@1.0.0', seed: 3, params: { size: 1, kind: 'a' } },
    'cube.big': { id: 'cube.big', version: '1.0.0', extends: 'cube.base@1.0.0', overrides: { size: 3 } },
    'loop.a': { id: 'loop.a', extends: 'loop.b' }, 'loop.b': { id: 'loop.b', extends: 'loop.a' }
  };
  const look = r => lib[r.split('@')[0]];
  const r = P.resolvePreset(lib['cube.big'], look); assert.strictEqual(r.params.size, 3); assert.strictEqual(r.params.kind, 'a'); assert.strictEqual(r.seed, 3);
  assert.deepStrictEqual(r.chain, ['cube.base@1.0.0', 'cube.big@1.0.0']);
  assert.throws(() => P.resolvePreset(lib['loop.a'], look), /цикл/);
  assert.throws(() => P.resolvePreset({ id: 'x', extends: 'nope' }, look), /нет родителя/);
  const g = P.buildPreset(lib['cube.big'], look); assert.strictEqual(P.measureModel(g).size.y, 3);
});

test('адаптер MODELS: пресеты регистрируются, get отдаёт {meshes, box, size}', async () => {
  const M = P.createModels();
  const ids = P.installInto(M, [{ id: 'cube.base', version: '1.0.0', generator: 'test.cube@1.0.0', seed: 1, params: { size: 2 } }]);
  assert.deepStrictEqual(ids, ['cube.base']); assert.ok(M.has('cube.base'));
  const d = await M.get('cube.base'); assert.ok(d.meshes.length >= 1); assert.ok(Math.abs(d.size.y - 2) < 1e-6);
});

test('ветвление: глубина и число отрезков ограничены', () => {
  const res = P.branches({ depth: 9, children: [3, 4], maxSegments: 120 }, P.rng(5));
  assert.ok(res.segments.length <= 122); assert.ok(res.segments.every(s => s.depth <= 6));
});

test('SDF: сфера → замкнутая сетка нужного радиуса; вычитание даёт отверстие', () => {
  const g = P.sdf.mesh(P.sdf.sphere(0, 0, 0, 1), { min: [-1.3, -1.3, -1.3], max: [1.3, 1.3, 1.3] }, 32);
  g.computeBoundingBox(); assert.ok(Math.abs(g.boundingBox.max.x - 1) < 0.08);
  const holed = P.sdf.subtract(P.sdf.box(0, 0, 0, 1, 1, 0.1), P.sdf.cylinderY(0, 0, 0.4, -2, 2));
  assert.ok(holed(0, 0, 0) > 0); assert.ok(holed(0.8, 0, 0) < 0);
});

test('LOD: упрощение уменьшает число треугольников и сохраняет габарит', () => {
  const g = P.build('nature.tree', { species: 'oak' }, 42), before = P.measureModel(g);
  const s = P.simplifyGroup(g, 0.25), after = P.measureModel(s);
  assert.ok(after.triangles < before.triangles * 0.8); assert.ok(Math.abs(after.size.y - before.size.y) < 0.5);
});

test('позы: применяются к ригу и сбрасываются', () => {
  const h = P.build('animals.horse', {}, 1), J = P.jointsOf(h);
  P.applyPose(h, 'graze'); assert.ok(J.neck.rotation.x > 0.5);
  P.resetPose(h); assert.strictEqual(J.neck.rotation.x, 0);
  P.animateQuadruped(h, 0.3, 'trot'); assert.notStrictEqual(J.legFL.rotation.x, 0);
});

test('библиотека: код моделей из models/**/*.js подгружается после генераторов, риг двуногого проверяется', () => {
  const fs = require('fs'), os = require('os'), path = require('path');
  const lib = fs.mkdtempSync(path.join(os.tmpdir(), 'p3d-lib-')); fs.mkdirSync(path.join(lib, 'models/people'), { recursive: true });
  fs.writeFileSync(path.join(lib, 'models/people/t.js'), `(function (root) { const P3D = root.P3D, THREE = root.THREE;
    P3D.defineGenerator({ id: 'test.biped', version: '1.0.0', category: 'people', rig: 'biped', params: {}, build() {
      const g = new THREE.Group(); P3D.rig(g, 'biped'); let parent = g;
      for (const n of P3D.RIGS.biped) { const j = P3D.joint(g, parent, n, 0, 0.1, 0); P3D.add(j, new THREE.BoxGeometry(0.1, 0.1, 0.1), P3D.material('test.body', 0x888888)); parent = n === 'head' ? g : j; }
      return g; } }); })(globalThis);`);
  const { libraryModelFiles } = require('../scripts/library-models.js');
  const files = libraryModelFiles(lib); assert.strictEqual(files.length, 1);
  for (const f of files) require(f);
  const g = P.build('test.biped', {}, 1); assert.ok(P.checkRig(g, P.RIGS.biped).ok);
  assert.ok(!P.checkRig(new (globalThis.THREE.Group)(), P.RIGS.quadruped).ok);
});
