// Общие функции импортёров: GLB в base64 (только геометрия и цвета — картинки-фактуры не включаются: их права не проверены,
// имя слота материала сохраняется), хэш геометрии для отсева дублей.
// средний цвет картинки-фактуры (только непрозрачные точки) — чтобы без фактуры модель не стала белой
window.__p3dMeanColor = map => { try { const im = map && map.image; if (!im || !(im.width || im.videoWidth)) return null; const c = document.createElement('canvas'); c.width = c.height = 16; const x = c.getContext('2d'); x.drawImage(im, 0, 0, 16, 16);
  const d = x.getImageData(0, 0, 16, 16).data; let r = 0, g = 0, b = 0, n = 0; for (let i = 0; i < d.length; i += 4) { if (d[i + 3] < 128) continue; r += d[i]; g += d[i + 1]; b += d[i + 2]; n++; } if (!n) return null;
  const out = new THREE.Color().setRGB(r / n / 255, g / n / 255, b / n / 255); out.coverage = n / 256; return out; } catch (e) { return null; } };
window.__p3dStrip = obj => { const cache = new Map(); obj.traverse(o => { if (!o.isMesh) return; const hasCol = !!(o.geometry && o.geometry.attributes && o.geometry.attributes.color);
  const one = m => { if (!m) return m; const key = m.uuid + (hasCol ? 'c' : ''); if (cache.has(key)) return cache.get(key);
    const col = m.color ? m.color.clone() : new THREE.Color(0x888888); const mean = __p3dMeanColor(m.map); if (mean) col.multiply(mean);
    const cutout = !!m.map && (m.alphaTest > 0 || m.transparent); const blob = cutout && mean && mean.coverage < 0.45; // пятно-тень под ногами — оставить полупрозрачным // листва-карточки: без картинки остались бы прямоугольниками
    const c = new THREE.MeshStandardMaterial({ color: col, roughness: 1, metalness: 0, side: m.side, transparent: blob || (!!m.transparent && !cutout), opacity: blob ? 0.3 : (m.opacity != null ? m.opacity : 1), depthWrite: !blob, visible: m.visible !== false, vertexColors: !!m.vertexColors || (hasCol && m.vertexColors !== false) });
    if (m.emissive) c.emissive = m.emissive.clone(); c.name = (m.userData && m.userData.slot) || m.name || ''; c.userData = { slot: c.name, cutout }; cache.set(key, c); return c; };
  o.material = Array.isArray(o.material) ? o.material.map(one) : one(o.material); }); return obj; };
// NaN в атрибутах (ошибка исходной модели) → безопасные значения
window.__p3dSanitize = obj => { let fixed = 0; obj.traverse(o => { if (!o.isMesh) return; for (const [k, a] of Object.entries(o.geometry.attributes)) { const arr = a.array; for (let i = 0; i < arr.length; i++) if (!isFinite(arr[i])) { arr[i] = k === 'color' ? 1 : 0; fixed++; } if (fixed) a.needsUpdate = true; } }); return fixed; };
window.__p3dGLB = obj => new Promise((res, rej) => { try { const ex = new THREE.GLTFExporter(), opts = { binary: true, onlyVisible: true };
  const done = r => { if (!(r instanceof ArrayBuffer)) return rej(new Error('экспорт вернул не GLB')); const u = new Uint8Array(r); let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); res(btoa(s)); };
  if (ex.parseAsync) ex.parseAsync(obj, opts).then(done, rej); else ex.parse(obj, done, opts); } catch (e) { rej(e); } }); // r128: parse(obj, done, opts); r133+: parseAsync
window.__p3dPack = async (obj) => { obj.updateMatrixWorld(true); __p3dSanitize(obj); const m = P3D.measureModel(obj); if (!m.triangles) return null; const h = P3D.geometryHash(obj); __p3dStrip(obj); return { b64: await window.__p3dGLB(obj), hash: h, tris: m.triangles, size: m.size, meshes: m.meshes }; };
window.__p3dSleep = ms => new Promise(r => setTimeout(r, ms));
