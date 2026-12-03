#!/usr/bin/env python3
"""Лист из 5 ракурсов для модели: Playwright открывает viewer/index.html, фиксирует камеру, свет и фон,
сохраняет PNG и JSON-отчёт (метрики, проверка, время генерации, хэш геометрии).

  python3 scripts/screenshot.py --generator nature.tree --params '{"species":"oak"}' --seed 42 --out out/oak
  python3 scripts/screenshot.py --preset oak.young --library ../model-library-and-preset-memory --out out/oak.young
"""
import argparse, json, os, sys, glob, pathlib, subprocess
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent

def load_presets(lib):
    out = []
    for f in glob.glob(os.path.join(lib, 'presets', '**', '*.json'), recursive=True):
        with open(f, encoding='utf-8') as fh: out.append(json.load(fh))
    return out

def shoot(spec, out, timeout=60000):
    # свежий dist/p3d-library.js: код моделей из библиотеки (models/**/*.js) для просмотрщика
    subprocess.run(['node', '-e', "require('./scripts/library-models.js').writeLibraryBundle()"], cwd=str(ROOT), check=False)
    os.makedirs(os.path.dirname(out) or '.', exist_ok=True)
    with sync_playwright() as p:
        b = p.chromium.launch(args=["--use-gl=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist", "--allow-file-access-from-files"])
        pg = b.new_page(viewport={"width": 1500, "height": 1080})
        logs = []
        pg.on("console", lambda m: logs.append(m.type + ': ' + m.text))
        pg.on("pageerror", lambda e: logs.append('pageerror: ' + str(e)))
        pg.add_init_script("window.__P3D_SPEC = %s;" % json.dumps(spec))
        pg.goto((ROOT / 'viewer' / 'index.html').as_uri())
        pg.wait_for_function("document.title==='READY' || document.title==='ERROR'", timeout=timeout)
        title = pg.title()
        res = pg.evaluate("window.__P3D_RESULT || null")
        pg.locator('#sheet').screenshot(path=out + '.png')
        b.close()
    errors = [l for l in logs if l.startswith('error') or l.startswith('pageerror')]
    report = {"spec": {k: v for k, v in spec.items() if k != 'presets'}, "ok": title == 'READY' and not errors and bool(res and res['validation']['ok']),
              "console_errors": errors, "result": res, "image": os.path.basename(out) + '.png'}
    with open(out + '.json', 'w', encoding='utf-8') as fh: json.dump(report, fh, ensure_ascii=False, indent=1)
    return report

if __name__ == '__main__':
    a = argparse.ArgumentParser()
    a.add_argument('--generator'); a.add_argument('--params', default='{}'); a.add_argument('--seed', type=int, default=1)
    a.add_argument('--preset'); a.add_argument('--library'); a.add_argument('--spec-file'); a.add_argument('--out', required=True)
    o = a.parse_args()
    if o.spec_file:
        with open(o.spec_file, encoding='utf-8') as fh: spec = json.load(fh)
    elif o.preset:
        if not o.library: sys.exit('--preset требует --library')
        spec = {"preset": o.preset, "presets": load_presets(o.library)}
    else:
        spec = {"generator": o.generator, "params": json.loads(o.params), "seed": o.seed}
    r = shoot(spec, o.out)
    print(json.dumps({"ok": r["ok"], "errors": r["console_errors"], "metrics": (r["result"] or {}).get("metrics")}, ensure_ascii=False))
    sys.exit(0 if r["ok"] else 1)
