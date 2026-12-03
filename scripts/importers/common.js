// Общие функции импортёров: GLB в base64 (только геометрия и цвета — картинки-фактуры не включаются: их права не проверены,
// имя слота материала сохраняется), хэш геометрии для отсева дублей.
window.__p3dStrip = obj => { const cache = new Map(); obj.traverse(o => { if (!o.isMesh) return; const one = m => { if (!m) return m; if (cache.has(m)) return cache.get(m);
  const c = new THREE.MeshStandardMaterial({ color: m.color ? m.color.clone() : new THREE.Color(0x888888), roughness: 1, metalness: 0, side: m.side, transparent: !!m.transparent, opacity: m.opacity != null ? m.opacity : 1, visible: m.visible !== false, vertexColors: !!m.vertexColors });
  if (m.emissive) c.emissive = m.emissive.clone(); c.name = (m.userData && m.userData.slot) || m.name || ''; c.userData = { slot: c.name }; cache.set(m, c); return c; };
  o.material = Array.isArray(o.material) ? o.material.map(one) : one(o.material); }); return obj; };
window.__p3dGLB = obj => new Promise((res, rej) => { try { const ex = new THREE.GLTFExporter(), opts = { binary: true, onlyVisible: true };
  const done = r => { if (!(r instanceof ArrayBuffer)) return rej(new Error('экспорт вернул не GLB')); const u = new Uint8Array(r); let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); res(btoa(s)); };
  if (ex.parseAsync) ex.parseAsync(obj, opts).then(done, rej); else ex.parse(obj, done, opts); } catch (e) { rej(e); } }); // r128: parse(obj, done, opts); r133+: parseAsync
window.__p3dPack = async (obj) => { obj.updateMatrixWorld(true); const m = P3D.measureModel(obj); if (!m.triangles) return null; const h = P3D.geometryHash(obj); __p3dStrip(obj); return { b64: await window.__p3dGLB(obj), hash: h, tris: m.triangles, size: m.size, meshes: m.meshes }; };
window.__p3dSleep = ms => new Promise(r => setTimeout(r, ms));
