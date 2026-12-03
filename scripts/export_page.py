#!/usr/bin/env python3
"""Выгрузка процедурных моделей из страницы игры в GLB (для импорта в библиотеку).
Поднимает локальный http-сервер над папкой проекта, открывает страницу, подключает GLTFExporter, dist/p3d.js и сниппет импортёра,
вызывает window.__p3dExport() → {out:{имя:{b64, hash, tris}}, fails:{}, meta:{}} и пишет <out>/<имя>.glb + index.json.
  python3 scripts/export_page.py --root ../game --harness game.harness.html --snippet game.importer.js --out /tmp/exp/game"""
import argparse, base64, json, os, pathlib, threading, http.server, functools, socketserver
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
a = argparse.ArgumentParser(); a.add_argument('--root', required=True); a.add_argument('--page'); a.add_argument('--harness'); a.add_argument('--snippet', required=True)
a.add_argument('--out', required=True); a.add_argument('--wait', type=int, default=4000); a.add_argument('--exporter', default=str(ROOT / 'vendor' / 'GLTFExporter-r128.js')); a.add_argument('--map', action='append', default=[]); a.add_argument('--no-p3d-scripts', action='store_true')
o = a.parse_args(); os.makedirs(o.out, exist_ok=True)
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = socketserver.TCPServer(('127.0.0.1', 0), functools.partial(Q, directory=os.path.abspath(o.root))); port = srv.server_address[1]
threading.Thread(target=srv.serve_forever, daemon=True).start()
hpath = None
if o.harness:
    hpath = os.path.join(o.root, '.p3d-harness.html'); open(hpath, 'w').write(open(o.harness).read()); o.page = '.p3d-harness.html'
index = {"fails": {}, "pageErrors": [], "models": {}}; seen = set()
def opened(p):
    b = p.chromium.launch(args=["--use-gl=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist"]); pg = b.new_page(viewport={"width": 960, "height": 600})
    pg.on("pageerror", lambda e: index["pageErrors"].append(str(e)[:200]))
    MAP = dict(m.split('=', 1) for m in o.map)
    def rt(r):
        u = r.request.url
        for k, v in MAP.items():
            if u.startswith(k): return r.fulfill(path=v + u[len(k):], content_type='application/javascript')
        return r.continue_() if u.startswith(f"http://127.0.0.1:{port}/") else r.abort()
    pg.route("**/*", rt)
    pg.goto(f"http://127.0.0.1:{port}/{o.page}"); pg.wait_for_timeout(o.wait)
    if not o.no_p3d_scripts: pg.add_script_tag(path=o.exporter); pg.add_script_tag(path=str(ROOT / 'dist' / 'p3d.js'))
    pg.add_script_tag(path=str(ROOT / 'scripts' / 'importers' / 'common.js')); pg.add_script_tag(path=o.snippet)
    return b, pg
with sync_playwright() as p:
    b, pg = opened(p); names = pg.evaluate("window.__p3dList()")
    for i, name in enumerate(names):
        try: r = pg.evaluate("n => window.__p3dOne(n)", name)
        except Exception as e:
            index["fails"][name] = 'страница упала: ' + str(e)[:80]; b.close(); b, pg = opened(p); continue
        if 'fail' in r: index["fails"][name] = r['fail']; continue
        if r['hash'] in seen: index["fails"][name] = 'дубль'; continue
        seen.add(r['hash']); fn = name.replace(':', '__').replace('/', '_') + '.glb'
        open(os.path.join(o.out, fn), 'wb').write(base64.b64decode(r.pop('b64'))); r['file'] = fn; index["models"][name] = r
    b.close()
srv.shutdown()
if hpath: os.remove(hpath)
json.dump(index, open(os.path.join(o.out, 'index.json'), 'w'), ensure_ascii=False, indent=1)
print(json.dumps({"exported": len(index["models"]), "fails": len(index["fails"]), "pageErrors": len(index["pageErrors"])}, ensure_ascii=False))
