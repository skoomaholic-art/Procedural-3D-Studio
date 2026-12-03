#!/usr/bin/env python3
"""Убрать картинки-фактуры из GLB (оставить геометрию, цвета и имена слотов): python3 scripts/strip_glb.py файл1.glb ..."""
import sys, base64, pathlib
from playwright.sync_api import sync_playwright
R = pathlib.Path(__file__).resolve().parent.parent
with sync_playwright() as p:
    b = p.chromium.launch(args=["--allow-file-access-from-files"]); pg = b.new_page(); pg.goto((R / 'viewer' / 'glb.html').as_uri() + '#{}')
    for s in ['vendor/GLTFExporter-r128.js', 'scripts/importers/common.js']: pg.add_script_tag(path=str(R / s))
    for f in sys.argv[1:]:
        data = base64.b64encode(open(f, 'rb').read()).decode()
        out = pg.evaluate("""d => new Promise((res, rej) => { const bin = Uint8Array.from(atob(d), c => c.charCodeAt(0)).buffer;
          new THREE.GLTFLoader().parse(bin, '', g => { __p3dStrip(g.scene); __p3dGLB(g.scene).then(res, rej); }, rej); })""", data)
        open(f, 'wb').write(base64.b64decode(out)); print('ok', f)
    b.close()
