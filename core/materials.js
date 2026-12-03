// P3D core/materials — материалы-слоты '<модель>.<часть>' с кэшем.
// Имя слота хранится в material.name и material.userData.slot (как в исходной игре): по нему MODELS.skinSlots
// подставляет картинку tex/models/<слот>.png. userData.uvm — метров на повтор фактуры (для generateUV при склейке).
// Фактура по умолчанию берётся у игры: если есть глобальная MT(color, tex, rep, o) (игра) — через неё,
// иначе через P3D.config.texture(name, rep) → THREE.Texture | null, иначе просто цвет.
(function (root) {
  'use strict';
  const P3D = root.P3D = root.P3D || {};
  P3D.config = P3D.config || {};
  const CACHE = new Map();

  function baseMaterial(color, tex, o) {
    const THREE = root.THREE;
    if (o.standard) { // выборочный PBR там, где оправдано (стекло, мокрый металл)
      const p = Object.assign({ color }, o); delete p.standard;
      const map = tex && P3D.config.texture ? P3D.config.texture(tex, 1) : null; if (map) p.map = map;
      return new THREE.MeshStandardMaterial(p);
    }
    if (tex && typeof root.MT === 'function') return root.MT(color, tex, 1, o);
    const p = Object.assign({ color }, o);
    const map = tex && P3D.config.texture ? P3D.config.texture(tex, 1) : null; if (map) p.map = map;
    return new THREE.MeshLambertMaterial(p);
  }

  // material('horse.coat', 0x4a3222, {tex:'fur.jpg', uvm:.5, side:'double', keep:false})
  function material(slot, color = 0x888888, opts = {}) {
    const THREE = root.THREE;
    const o = Object.assign({}, opts.mat || {});
    if (opts.side === 'double') o.side = THREE.DoubleSide;
    if (opts.transparent) { o.transparent = true; o.opacity = opts.opacity != null ? opts.opacity : 1; }
    if (opts.emissive != null) o.emissive = opts.emissive;
    if (opts.standard) o.standard = true;
    const key = [slot, color, opts.tex || '', opts.uvm || 1, opts.side || '', opts.transparent ? 1 : 0, opts.emissive || '', opts.standard ? 1 : 0, JSON.stringify(opts.mat || {})].join('|');
    if (CACHE.has(key)) return CACHE.get(key);
    const m = baseMaterial(color, opts.tex, o);
    m.name = slot; m.userData.slot = slot; m.userData.uvm = opts.uvm || 1;
    if (opts.keep) m.userData.keep = true;
    if (opts.noShadow) m.userData.noShadow = true;
    CACHE.set(key, m); return m;
  }

  // фабрика на одну модель: const mt = P3D.materials('oak'); mt('bark', 0x5a4632, {tex:'wood.jpg', uvm:.8})
  function materials(model) { return (part, color, opts) => material(model + '.' + part, color, opts); }

  // осветлить/затемнить цвет (как shade() в исходной игре)
  function shade(c, k) {
    const r = Math.min(255, ((c >> 16) & 255) * k) | 0, g = Math.min(255, ((c >> 8) & 255) * k) | 0, b = Math.min(255, (c & 255) * k) | 0;
    return (r << 16) | (g << 8) | b;
  }
  function mix(c1, c2, t) {
    const a = [(c1 >> 16) & 255, (c1 >> 8) & 255, c1 & 255], b = [(c2 >> 16) & 255, (c2 >> 8) & 255, c2 & 255];
    const o = a.map((v, i) => Math.round(v + (b[i] - v) * t));
    return (o[0] << 16) | (o[1] << 8) | o[2];
  }
  function parseColor(c) { return typeof c === 'string' ? parseInt(c.replace('#', ''), 16) : c; }

  function clearMaterialCache() { CACHE.forEach(m => m.dispose && m.dispose()); CACHE.clear(); }

  P3D.material = material;
  P3D.materials = materials;
  P3D.shade = shade;
  P3D.mixColor = mix;
  P3D.parseColor = parseColor;
  P3D.clearMaterialCache = clearMaterialCache;
  P3D._materialCache = CACHE;
})(typeof globalThis !== 'undefined' ? globalThis : this);
