#!/usr/bin/env python3
"""Замер типовой сцены (viewer/bench.html). ВНИМАНИЕ: в облаке рендер программный (SwiftShader) — мс/кадр не равны телефону;
draw calls, треугольники и время генерации — достоверны. Бюджеты утверждать после замера на целевом устройстве.
  python3 scripts/bench.py --generator nature.tree --params '{"species":"oak"}' --instances 200 --unique 10"""
import argparse, json, pathlib
from playwright.sync_api import sync_playwright
a = argparse.ArgumentParser(); a.add_argument('--generator', default='nature.tree'); a.add_argument('--params', default='{}'); a.add_argument('--instances', type=int, default=200); a.add_argument('--unique', type=int, default=10); a.add_argument('--shadows', action='store_true')
o = a.parse_args(); spec = {"generator": o.generator, "params": json.loads(o.params), "instances": o.instances, "unique": o.unique, "shadows": o.shadows}
with sync_playwright() as p:
    b = p.chromium.launch(args=["--use-gl=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist"]); pg = b.new_page()
    pg.add_init_script("window.__P3D_BENCH=%s" % json.dumps(spec)); pg.goto((pathlib.Path(__file__).resolve().parent.parent / 'viewer' / 'bench.html').as_uri())
    pg.wait_for_function("document.title==='READY'", timeout=180000); print(json.dumps(dict(spec=spec, result=pg.evaluate("window.__P3D_BENCH_RESULT"), renderer='SwiftShader (программный)'), ensure_ascii=False)); b.close()
