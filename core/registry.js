// P3D core/registry — генераторы с версиями и схемой параметров, пресеты с наследованием, адаптер к MODELS.
//
// Генератор:  P3D.defineGenerator({id:'nature.tree', version:'2.0.0', category:'nature', params:{height:{type:'number',min:.5,max:40,default:7}, ...}, build(p, ctx)→THREE.Group})
// Пресет:     {id:'oak.young', generator:'nature.tree@2.0.0', seed:42, params:{...}}  или  {id, extends:'oak.base@1.0.0', seed, overrides:{...}}
// Сборка:     P3D.build('nature.tree', params, seed) / P3D.buildPreset(preset, lookup)
// MODELS:     P3D.installInto(MODELS, presets) — каждый пресет регистрируется как MODELS.define(id, ()=>группа).
//             Контракт MODELS (define/get/swap/place/along/instanced) не меняется: это адаптер, а не второй реестр.
(function (root) {
  'use strict';
  const P3D = root.P3D = root.P3D || {};
  const GENS = {};

  function cmpVer(a, b) { const x = String(a).split('.').map(Number), y = String(b).split('.').map(Number); for (let i = 0; i < 3; i++) { if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) - (y[i] || 0); } return 0; }
  function parseRef(ref) { const [id, ver] = String(ref).split('@'); return { id, version: ver || null }; }

  function defineGenerator(def) {
    if (!def.id || !def.version || typeof def.build !== 'function') throw new Error('генератор: нужны id, version, build');
    (GENS[def.id] = GENS[def.id] || {})[def.version] = def; return def;
  }

  // версия: точная, либо совместимая (тот же major, не меньше указанной); без версии — последняя
  function getGenerator(ref) {
    const { id, version } = parseRef(ref), all = GENS[id]; if (!all) throw new Error('нет генератора ' + id);
    if (version && all[version]) return all[version];
    const vs = Object.keys(all).sort(cmpVer);
    if (!version) return all[vs[vs.length - 1]];
    const major = version.split('.')[0], ok = vs.filter(v => v.split('.')[0] === major && cmpVer(v, version) >= 0);
    if (!ok.length) throw new Error('нет совместимой версии ' + id + '@' + version + ' (есть ' + vs.join(', ') + ')');
    return all[ok[ok.length - 1]];
  }

  function listGenerators() { return Object.entries(GENS).map(([id, vs]) => ({ id, versions: Object.keys(vs).sort(cmpVer), category: Object.values(vs)[0].category })); }

  // проверка и заполнение параметров по схеме генератора
  function validateParams(schema, params = {}) {
    const out = {}, errors = [];
    for (const k of Object.keys(params)) if (!schema[k]) errors.push('неизвестный параметр ' + k);
    for (const [k, s] of Object.entries(schema)) {
      let v = params[k] !== undefined ? params[k] : s.default;
      if (v === undefined) { if (s.required) errors.push('нет параметра ' + k); continue; }
      if (s.type === 'number' || s.type === 'integer') {
        if (typeof v !== 'number' || !isFinite(v)) { errors.push(k + ': не число'); continue; }
        if (s.type === 'integer' && !Number.isInteger(v)) errors.push(k + ': не целое');
        if (s.min != null && v < s.min) errors.push(k + '=' + v + ' < ' + s.min);
        if (s.max != null && v > s.max) errors.push(k + '=' + v + ' > ' + s.max);
      } else if (s.type === 'enum') { if (!s.values.includes(v)) errors.push(k + '=' + v + ' не из ' + s.values.join('|')); }
      else if (s.type === 'color') { if (!(typeof v === 'number' || /^#?[0-9a-f]{6}$/i.test(String(v)))) errors.push(k + ': не цвет'); else v = P3D.parseColor(v); }
      else if (s.type === 'boolean') { if (typeof v !== 'boolean') errors.push(k + ': не да/нет'); }
      out[k] = v;
    }
    return { ok: errors.length === 0, errors, params: out };
  }

  function build(ref, params = {}, seed = 1, ctx = {}) {
    const gen = getGenerator(ref), v = validateParams(gen.params || {}, params);
    if (!v.ok) throw new Error(gen.id + ': ' + v.errors.join('; '));
    const g = gen.build(v.params, Object.assign({ seed, rnd: P3D.random(seed), stream: n => P3D.stream(seed, n), generator: gen }, ctx));
    g.userData.p3d = { generator: gen.id, version: gen.version, seed, params: v.params };
    return g;
  }

  // пресет → {generator, seed, params, chain}; lookup(ref) возвращает JSON пресета по 'id' или 'id@версия'
  function resolvePreset(preset, lookup, seen = []) {
    const key = preset.id + '@' + (preset.version || '?');
    if (seen.includes(preset.id)) throw new Error('цикл наследования: ' + [...seen, preset.id].join(' → '));
    if (preset.extends) {
      const parent = lookup(preset.extends); if (!parent) throw new Error('нет родителя ' + preset.extends);
      const base = resolvePreset(parent, lookup, [...seen, preset.id]);
      return { generator: base.generator, seed: preset.seed != null ? preset.seed : base.seed, params: Object.assign({}, base.params, preset.overrides || {}), chain: [...base.chain, key] };
    }
    if (!preset.generator) throw new Error('пресет ' + preset.id + ': нет generator');
    return { generator: preset.generator, seed: preset.seed != null ? preset.seed : 1, params: Object.assign({}, preset.params || {}, preset.overrides || {}), chain: [key] };
  }

  function buildPreset(preset, lookup = () => null, ctx = {}) {
    const r = resolvePreset(preset, lookup), g = build(r.generator, r.params, r.seed, ctx);
    g.userData.p3d.preset = preset.id; g.userData.p3d.presetVersion = preset.version; g.userData.p3d.chain = r.chain; g.name = preset.id; return g;
  }

  // регистрация пресетов в существующем MODELS игры (Tumar: js/core/props.js) без смены его контракта
  function installInto(models, presets, lookup) {
    const byId = {}; presets.forEach(p => { byId[p.id] = p; byId[p.id + '@' + p.version] = p; });
    const look = lookup || (ref => byId[ref] || byId[parseRef(ref).id]);
    for (const p of presets) models.define(p.id, () => buildPreset(p, look));
    return presets.map(p => p.id);
  }

  // минимальный совместимый MODELS для просмотрщика, тестов и Node (define/get/list/has); в игре используется её собственный
  function createModels() {
    const PROC = {}, cache = {};
    function define(name, fn) { PROC[name] = fn; delete cache[name]; }
    function get(name) {
      if (cache[name]) return cache[name]; if (!PROC[name]) return Promise.resolve(null);
      const THREE = root.THREE; let g; try { g = PROC[name](); } catch (e) { return (cache[name] = Promise.reject(e)); }
      g.updateMatrixWorld(true); const meshes = [];
      g.traverse(o => { if (o.isMesh && !o.isInstancedMesh) { const geo = o.geometry.clone(); geo.applyMatrix4(o.matrixWorld); const m = new THREE.Mesh(geo, o.material); m.name = o.name; meshes.push(m); } });
      const box = new THREE.Box3(); meshes.forEach(m => { m.geometry.computeBoundingBox(); box.union(m.geometry.boundingBox); });
      return (cache[name] = Promise.resolve({ meshes, box, size: box.getSize(new THREE.Vector3()), group: g }));
    }
    return { define, get, list: () => Object.keys(PROC), has: n => !!PROC[n] };
  }

  Object.assign(P3D, { defineGenerator, getGenerator, listGenerators, validateParams, build, resolvePreset, buildPreset, installInto, createModels, compareVersions: cmpVer, parseRef });
  P3D.VERSION = '2.0.0';
  P3D.SCHEMA_VERSION = 1;
})(typeof globalThis !== 'undefined' ? globalThis : this);
