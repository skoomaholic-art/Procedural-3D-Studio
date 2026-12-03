#!/usr/bin/env node
// Клиент библиотеки моделей (Model-Library-and-Preset-Memory): sync, search, load, build, validate, save-draft, set-status, pin, publish.
// Порядок работы Claude: sync → search (approved сначала) → load/build → при новой модели save-draft → проверка → владелец утверждает.
// Публикация — только с явным флагом --yes: отдельная ветка + PR; утверждённые версии никогда не перезаписываются.
//
//   node scripts/catalog.js sync
//   node scripts/catalog.js search --category animals --tag horse [--status approved] [--max-triangles 6000]
//   node scripts/catalog.js load horse.chestnut.young
//   node scripts/catalog.js build oak.tree.young [--shots]
//   node scripts/catalog.js validate
//   node scripts/catalog.js save-draft --file new-preset.json   |  --id x --extends horse.base@1.0.0 --overrides '{"height":1.4}' --seed 5
//   node scripts/catalog.js set-status horse.base@1.0.0 approved --reason "проверено"
//   node scripts/catalog.js pin horse.chestnut.young
//   node scripts/catalog.js publish --branch library/add-horse --message "..." --yes
'use strict';
const fs = require('fs'), path = require('path'), cp = require('child_process');
const STUDIO = path.join(__dirname, '..');
const CFG = JSON.parse(fs.readFileSync(path.join(STUDIO, 'library.config.json'), 'utf8'));

function libDir() {
  if (process.env.P3D_LIBRARY) return path.resolve(process.env.P3D_LIBRARY);
  const local = path.resolve(STUDIO, CFG.localPath); if (fs.existsSync(local)) return local;
  return path.resolve(STUDIO, CFG.cachePath);
}
const git = (dir, args, opt = {}) => cp.execFileSync('git', ['-C', dir, ...args], Object.assign({ encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }, opt)).trim();
const readJSON = f => JSON.parse(fs.readFileSync(f, 'utf8'));
const writeJSON = (f, o) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(o, null, 2) + '\n'); };
const today = () => new Date().toISOString().slice(0, 10);
const args = process.argv.slice(2), cmd = args[0];
const opt = k => { const i = args.indexOf('--' + k); return i >= 0 ? (args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : true) : undefined; };

function cmpVer(a, b) { const x = a.split('.').map(Number), y = b.split('.').map(Number); for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] - y[i]; return 0; }
function bump(v, part = 'minor') { const [a, b, c] = v.split('.').map(Number); return part === 'major' ? `${a + 1}.0.0` : part === 'patch' ? `${a}.${b}.${c + 1}` : `${a}.${b + 1}.0`; }

// ---------- каталог ----------
function allPresets(lib = libDir()) {
  const out = [], root = path.join(lib, 'presets'); if (!fs.existsSync(root)) return out;
  const walk = d => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else if (e.name.endsWith('.json')) { const j = readJSON(p); j.__file = path.relative(lib, p); out.push(j); } } };
  walk(root); return out;
}
function lookupFactory(presets) {
  return ref => {
    const [id, ver] = String(ref).split('@'); const c = presets.filter(p => p.id === id && p.status !== 'rejected');
    if (ver) { const exact = c.find(p => p.version === ver); if (exact) return exact; const major = ver.split('.')[0]; return c.filter(p => p.version.split('.')[0] === major && cmpVer(p.version, ver) >= 0).sort((a, b) => cmpVer(b.version, a.version))[0]; }
    const rank = s => ({ approved: 0, review: 1, draft: 2, deprecated: 3 }[s] ?? 4);
    return c.sort((a, b) => rank(a.status) - rank(b.status) || cmpVer(b.version, a.version))[0];
  };
}
function rebuildIndex(lib = libDir()) {
  const P = require('../index.node.js'), presets = allPresets(lib);
  const models = presets.map(p => ({ id: p.id, version: p.version, title: p.title, category: p.category, status: p.status, path: p.__file, tags: p.tags || [], style: p.style, generator: p.generator, extends: p.extends, triangles: p.measured && p.measured.triangles, preview: p.preview }))
    .sort((a, b) => a.id.localeCompare(b.id) || cmpVer(a.version, b.version));
  const idx = { schemaVersion: 1, updated: today(), engineMin: P.VERSION, models };
  writeJSON(path.join(lib, 'index.json'), idx); return idx;
}

// ---------- проверка схемы (подмножество JSON Schema, без зависимостей) ----------
function checkSchema(obj, schema, where = '') {
  const errs = [];
  for (const k of schema.required || []) if (obj[k] === undefined) errs.push(where + 'нет поля ' + k);
  if (schema.oneOf && !schema.oneOf.some(s => (s.required || []).every(k => obj[k] !== undefined))) errs.push(where + 'нужно generator+params или extends');
  for (const [k, s] of Object.entries(schema.properties || {})) {
    const v = obj[k]; if (v === undefined) continue;
    if (s.const !== undefined && v !== s.const) errs.push(`${where}${k}: должно быть ${s.const}`);
    if (s.enum && !s.enum.includes(v)) errs.push(`${where}${k}=${v} не из ${s.enum.join('|')}`);
    if (s.pattern && typeof v === 'string' && !new RegExp(s.pattern).test(v)) errs.push(`${where}${k}=${v} не по шаблону`);
    if (s.type === 'object' && s.properties && typeof v === 'object') errs.push(...checkSchema(v, s, where + k + '.'));
  }
  return errs;
}

function validatePreset(p, presets, P) {
  const schema = readJSON(path.join(STUDIO, 'schemas/preset.schema.json')), errs = checkSchema(p, schema), look = lookupFactory(presets);
  if (String(p.generator || '').startsWith('import.glb@')) { if (!p.params || !p.params.file || !fs.existsSync(path.join(libDir(), p.params.file))) errs.push('нет файла GLB ' + (p.params && p.params.file)); return errs; }
  try { const r = P.resolvePreset(p, look); const gen = P.getGenerator(r.generator); const v = P.validateParams(gen.params, r.params); if (!v.ok) errs.push(...v.errors); }
  catch (e) { errs.push(e.message); }
  return errs;
}

// ---------- сборка и отчёт ----------
function buildAndReport(p, presets, { shots = false, outDir } = {}) {
  const P = require('../index.node.js'), look = lookupFactory(presets), t0 = Date.now();
  const g = P.buildPreset(p, look), genMs = Date.now() - t0, r = P.resolvePreset(p, look), gen = P.getGenerator(r.generator);
  const lod = (r.params && r.params.lod) || 0, budget = (p.budgets && p.budgets['lod' + lod]) || (gen.budget && gen.budget['lod' + lod]);
  const expect = Object.assign({ maxTriangles: budget }, p.dimensions && p.dimensions.height ? { height: p.dimensions.height, tol: 0.05 } : {}, gen.category === 'animals' ? { centered: false } : {});
  const val = P.validateMesh(g, expect), h1 = P.geometryHash(g), h2 = P.geometryHash(P.buildPreset(p, look));
  const checks = {
    geometry: { ok: !val.errors.some(e => /NaN|индекс|пустая/.test(e)) },
    scale: { ok: !val.errors.some(e => /y=0|height|width|depth/.test(e)), size: val.metrics.size },
    determinism: { ok: h1 === h2, hash: h1 },
    budget: { ok: !budget || val.metrics.triangles <= budget, triangles: val.metrics.triangles, budget },
    slots: { ok: val.metrics.slots.length > 0 && val.metrics.slots.every(s => /^[a-z0-9_]+\.[a-z0-9_]+$/.test(s)), slots: val.metrics.slots },
    rig: gen.rig ? Object.assign({}, P.checkRig(g, ['body', 'neck', 'head', 'tail', 'legFL', 'legFR', 'legBL', 'legBR'])) : { ok: true, details: 'без рига' }
  };
  const report = { id: p.id, version: p.version, date: new Date().toISOString(), ok: Object.values(checks).every(c => c.ok) && val.ok, engine: { studio: P.VERSION, three: 'r' + globalThis.THREE.REVISION, generator: gen.id + '@' + gen.version }, chain: r.chain, genMs, metrics: val.metrics, checks, errors: val.errors, warnings: val.warnings };
  if (shots) {
    const out = outDir || path.join(libDir(), 'previews', p.id); fs.mkdirSync(out, { recursive: true });
    const spec = JSON.stringify({ preset: p.id + '@' + p.version, presets: presets.map(x => { const c = Object.assign({}, x); delete c.__file; return c; }) });
    const tmp = path.join(require('os').tmpdir(), 'p3d-spec-' + process.pid + '.json'); fs.writeFileSync(tmp, spec);
    const res = cp.spawnSync('python3', [path.join(STUDIO, 'scripts/screenshot.py'), '--spec-file', tmp, '--out', path.join(out, p.version)], { encoding: 'utf8' });
    const shot = fs.existsSync(path.join(out, p.version + '.json')) ? readJSON(path.join(out, p.version + '.json')) : null;
    report.checks.visual = { ok: !!(shot && shot.ok), image: path.relative(libDir(), path.join(out, p.version + '.png')), consoleErrors: shot ? shot.console_errors : [res.stderr.slice(-400)], note: 'техническая отрисовка 5 ракурсов; художественная приёмка — владельцем' };
    if (shot) fs.unlinkSync(path.join(out, p.version + '.json'));
    report.ok = report.ok && report.checks.visual.ok;
  }
  return { g, report };
}

// ---------- команды ----------
const CMD = {
  sync() {
    const lib = libDir();
    if (!fs.existsSync(path.join(lib, '.git'))) {
      try { fs.mkdirSync(path.dirname(lib), { recursive: true }); cp.execFileSync('git', ['clone', '--depth', '50', '--branch', CFG.branch, CFG.url, lib], { stdio: 'inherit' }); }
      catch (e) { console.log(JSON.stringify({ ok: false, offline: true, error: 'нет сети или доступа: ' + e.message.split('\n')[0] })); return; }
    }
    let fetched = true; try { git(lib, ['fetch', '--depth', '50', 'origin', CFG.branch]); } catch (e) { fetched = false; }
    const head = git(lib, ['rev-parse', 'HEAD']), branch = git(lib, ['rev-parse', '--abbrev-ref', 'HEAD']), clean = git(lib, ['status', '--porcelain']) === '';
    let remote = null; try { remote = git(lib, ['rev-parse', 'origin/' + CFG.branch]); } catch (e) { /* нет */ }
    if (fetched && clean && branch === CFG.branch && remote && remote !== head) { try { git(lib, ['merge', '--ff-only', 'origin/' + CFG.branch]); } catch (e) { /* ветки разошлись — не трогаем */ } }
    const idx = fs.existsSync(path.join(lib, 'index.json')) ? readJSON(path.join(lib, 'index.json')) : null;
    console.log(JSON.stringify({ ok: true, library: lib, branch, head: git(lib, ['rev-parse', 'HEAD']), remote, fetched, stale: !fetched, clean, schemaVersion: idx && idx.schemaVersion, models: idx ? idx.models.length : 0 }, null, 1));
  },
  search() {
    const lib = libDir(), idx = fs.existsSync(path.join(lib, 'index.json')) ? readJSON(path.join(lib, 'index.json')) : rebuildIndex(lib);
    const st = opt('status') ? String(opt('status')).split(',') : ['approved', 'review', 'draft'];
    const q = opt('q') && String(opt('q')).toLowerCase(), maxT = opt('max-triangles') && Number(opt('max-triangles'));
    const rank = s => ({ approved: 0, review: 1, draft: 2, deprecated: 3, rejected: 4 }[s]);
    const res = idx.models.filter(m => st.includes(m.status) && (!opt('id') || m.id === opt('id')) && (!opt('category') || m.category === opt('category')) && (!opt('tag') || (m.tags || []).includes(opt('tag'))) && (!opt('style') || m.style === opt('style')) && (!maxT || !m.triangles || m.triangles <= maxT) && (!q || [m.id, m.title, ...(m.tags || [])].join(' ').toLowerCase().includes(q)))
      .sort((a, b) => rank(a.status) - rank(b.status) || a.id.localeCompare(b.id));
    console.log(JSON.stringify(res, null, 1));
  },
  load() { const presets = allPresets(), p = lookupFactory(presets)(args[1]); if (!p) { console.error('нет пресета ' + args[1]); process.exit(2); } const P = require('../index.node.js'); console.log(JSON.stringify({ preset: p, resolved: P.resolvePreset(p, lookupFactory(presets)) }, null, 1)); },
  build() {
    const presets = allPresets(), p = lookupFactory(presets)(args[1]); if (!p) { console.error('нет пресета ' + args[1]); process.exit(2); }
    if (String(p.generator).startsWith('import.glb@')) { console.log(JSON.stringify({ id: p.id, glb: p.params.file, note: 'модель хранится файлом GLB: загрузить THREE.GLTFLoader, превью ' + p.preview }, null, 1)); return; }
    const { report } = buildAndReport(p, presets, { shots: !!opt('shots') });
    if (opt('write')) { writeJSON(path.join(libDir(), 'reports', p.id, p.version + '.json'), report); }
    console.log(JSON.stringify(report, null, 1)); process.exit(report.ok ? 0 : 1);
  },
  validate() {
    const P = require('../index.node.js'), presets = allPresets(); let bad = 0; const seen = new Set();
    for (const p of presets) { const key = p.id + '@' + p.version; const errs = validatePreset(p, presets, P); if (seen.has(key)) errs.push('дубликат версии'); seen.add(key); if (errs.length) { bad++; console.log('✗', key, errs.join('; ')); } else console.log('✓', key, p.status); }
    rebuildIndex(); process.exit(bad ? 1 : 0);
  },
  'save-draft'() {
    const P = require('../index.node.js'), lib = libDir(), presets = allPresets(lib);
    let p = opt('file') ? readJSON(opt('file')) : { schemaVersion: 1, id: opt('id'), extends: opt('extends'), generator: opt('generator'), seed: opt('seed') != null ? Number(opt('seed')) : undefined, overrides: opt('overrides') ? JSON.parse(opt('overrides')) : undefined, params: opt('params') ? JSON.parse(opt('params')) : undefined };
    Object.keys(p).forEach(k => p[k] === undefined && delete p[k]);
    const same = presets.filter(x => x.id === p.id).sort((a, b) => cmpVer(b.version, a.version));
    if (!p.version) p.version = same.length ? bump(same[0].version, opt('bump') || 'minor') : '1.0.0';
    const existing = same.find(x => x.version === p.version);
    if (existing && existing.status === 'approved') { console.error('отказ: ' + p.id + '@' + p.version + ' утверждена — новая версия: --bump'); process.exit(3); }
    if (!p.category) { const parent = p.extends && lookupFactory(presets)(p.extends); p.category = parent ? parent.category : (p.generator ? P.getGenerator(p.generator).category : 'props'); }
    p.status = 'draft'; p.schemaVersion = 1;
    const libMeta = fs.existsSync(path.join(lib, 'library.json')) ? readJSON(path.join(lib, 'library.json')) : {};
    p.source = p.source || { type: p.extends ? 'derived' : 'original-procedural', license: libMeta.license || 'TBD', author: libMeta.author, origin: 'Procedural 3D Studio' };
    p.history = [...(p.history || []), { date: today(), action: existing ? 'update-draft' : 'create-draft', by: opt('by') || 'claude', note: opt('note') || '' }];
    const file = path.join(lib, 'presets', p.category, p.id, p.version + '.json');
    const errs = validatePreset(p, [...presets.filter(x => !(x.id === p.id && x.version === p.version)), p], P); if (errs.length) { console.error('ошибки пресета: ' + errs.join('; ')); process.exit(4); }
    const { report } = buildAndReport(p, [...presets, p], { shots: !opt('no-shots') });
    p.measured = { triangles: report.metrics.triangles, meshes: report.metrics.meshes, size: report.metrics.size, date: today() };
    p.slots = p.slots || report.metrics.slots.map(s => ({ slot: s, texture: 'tex/models/' + s + '.png' }));
    p.engine = { studio: report.engine.studio, three: report.engine.three, generator: report.engine.generator, geometryHash: report.checks.determinism.hash };
    p.validation = { geometry: report.checks.geometry.ok && report.checks.scale.ok && report.checks.budget.ok ? 'pass' : 'fail', visual: 'pending', date: today() };
    p.preview = report.checks.visual ? report.checks.visual.image : p.preview; p.report = path.join('reports', p.id, p.version + '.json');
    writeJSON(file, p); writeJSON(path.join(lib, p.report), report); rebuildIndex(lib);
    console.log(JSON.stringify({ saved: path.relative(lib, file), ok: report.ok, report: p.report, preview: p.preview, errors: report.errors }, null, 1));
  },
  'set-status'() {
    const lib = libDir(), presets = allPresets(lib), [id, ver] = String(args[1]).split('@'), st = args[2], p = presets.find(x => x.id === id && x.version === ver);
    if (!p) { console.error('нет ' + args[1]); process.exit(2); }
    if (p.status === 'approved' && st !== 'deprecated') { console.error('утверждённую версию можно только пометить deprecated'); process.exit(3); }
    if (st === 'approved') { const rep = p.report && fs.existsSync(path.join(lib, p.report)) ? readJSON(path.join(lib, p.report)) : null; if (!rep || !rep.ok) { console.error('нельзя утвердить: нет успешного отчёта проверки'); process.exit(3); } if (!p.preview || !fs.existsSync(path.join(lib, p.preview))) { console.error('нельзя утвердить: нет превью'); process.exit(3); } p.validation = Object.assign({}, p.validation, { visual: 'pass', date: today() }); }
    if (st === 'rejected' && !opt('reason')) { console.error('для rejected нужна причина --reason'); process.exit(3); }
    p.status = st; if (opt('reason')) p.statusReason = String(opt('reason'));
    p.history = [...(p.history || []), { date: today(), action: 'status:' + st, by: opt('by') || 'owner', note: opt('reason') || '' }];
    const file = path.join(lib, p.__file); delete p.__file; writeJSON(file, p); rebuildIndex(lib); console.log('ok', id + '@' + ver, '→', st);
  },
  pin() {
    const lib = libDir(), presets = allPresets(lib), p = lookupFactory(presets)(args[1]); if (!p) { console.error('нет ' + args[1]); process.exit(2); }
    const P = require('../index.node.js'); let ref = null; try { ref = git(lib, ['rev-parse', 'HEAD']); } catch (e) { /* не git */ }
    console.log(JSON.stringify({ library: CFG.library, libraryRef: ref, engineVersion: P.VERSION, schemaVersion: P.SCHEMA_VERSION, preset: p.id + '@' + p.version, status: p.status, seed: P.resolvePreset(p, lookupFactory(presets)).seed }, null, 1));
  },
  index() { console.log(JSON.stringify(rebuildIndex(), null, 1)); },
  publish() {
    if (opt('yes') !== true) { console.error('публикация только с явным --yes (и с разрешения владельца)'); process.exit(3); }
    const lib = libDir(), branch = String(opt('branch') || 'library/update-' + today()), msg = String(opt('message') || 'Library update');
    try {
      const cur = git(lib, ['rev-parse', '--abbrev-ref', 'HEAD']); if (cur !== branch) git(lib, ['checkout', '-B', branch]);
      git(lib, ['add', '-A']); try { git(lib, ['commit', '-m', msg]); } catch (e) { /* нечего коммитить */ }
      cp.execFileSync('git', ['-C', lib, '-c', 'push.negotiate=true', 'push', '-u', 'origin', branch], { stdio: 'inherit' });
      console.log(JSON.stringify({ ok: true, branch, head: git(lib, ['rev-parse', 'HEAD']), next: 'откройте PR в ' + CFG.branch + ' (gh pr create)' }));
    } catch (e) { console.log(JSON.stringify({ ok: false, error: e.message.split('\n')[0], hint: 'нет прав на запись или сети — используйте экспорт пакета (git bundle / zip)' })); process.exit(1); }
  }
};

if (require.main === module) {
  if (!CMD[cmd]) { console.log('команды: ' + Object.keys(CMD).join(', ')); process.exit(cmd ? 2 : 0); }
  CMD[cmd]();
}
module.exports = { allPresets, lookupFactory, rebuildIndex, buildAndReport, validatePreset, libDir };
