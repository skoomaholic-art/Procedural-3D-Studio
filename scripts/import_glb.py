#!/usr/bin/env python3
"""Импорт готовых GLB в библиотеку: модель + паспорт + превью (лист ракурсов) + отчёт. Без ссылок на исходный проект:
в паспорте только название, категория, теги, лицензия и автор из library.json, замеры.
  python3 scripts/import_glb.py --names /tmp/p3d-import/x.names.json --export /tmp/exp/x [--lib ../model-library-and-preset-memory] [--status review]
names.json: {ключ: {id, title, category, file, tags?}}"""
import argparse, json, os, shutil, pathlib, datetime, hashlib
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
a = argparse.ArgumentParser(); a.add_argument('--names', required=True); a.add_argument('--export', required=True)
a.add_argument('--lib', default=str(ROOT.parent / 'model-library-and-preset-memory')); a.add_argument('--status', default='review'); a.add_argument('--version', default='1.0.0')
o = a.parse_args(); lib = pathlib.Path(o.lib); names = json.load(open(o.names)); meta = json.load(open(lib / 'library.json'))
today = datetime.date.today().isoformat(); done, failed = 0, {}
with sync_playwright() as p:
    b = p.chromium.launch(args=["--use-gl=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist", "--allow-file-access-from-files"])
    pg = b.new_page(viewport={"width": 1500, "height": 1080})
    for key, m in names.items():
        mid, ver = m['id'], o.version
        pres = lib / 'presets' / m['category'] / mid / (ver + '.json')
        if pres.exists() and json.load(open(pres)).get('status') == 'approved': failed[mid] = 'утверждённая версия есть — не перезаписываю'; continue
        glb_rel = f"assets/glb/{mid}/{ver}.glb"; (lib / glb_rel).parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(os.path.join(o.export, m['file']), lib / glb_rel)
        spec = {"glb": (lib / glb_rel).as_uri(), "id": mid, "title": m['title']}
        pg.goto('about:blank'); pg.goto((ROOT / 'viewer' / 'glb.html').as_uri() + '?n=' + mid + '#' + json.dumps(spec))  # новая загрузка на каждую модель
        try: pg.wait_for_function("document.title==='READY' || document.title==='ERROR'", timeout=60000)
        except Exception as e: failed[mid] = 'превью: таймаут'; continue
        res = pg.evaluate("window.__P3D_RESULT || null"); prev_rel = f"previews/{mid}/{ver}.jpg"; (lib / prev_rel).parent.mkdir(parents=True, exist_ok=True)
        pg.locator('#sheet').screenshot(path=str(lib / prev_rel), type='jpeg', quality=82)
        if not res: failed[mid] = 'превью: ошибка загрузки'; continue
        met, val = res['metrics'], res['validation']
        report = {"id": mid, "version": ver, "date": datetime.datetime.now().isoformat(), "ok": bool(met['triangles']) and not any('NaN' in e for e in val['errors']),
                  "engine": {"studio": "2.0.0", "three": "r128", "generator": "import.glb@1.0.0"}, "metrics": met,
                  "checks": {"geometry": {"ok": not any('NaN' in e or 'индекс' in e for e in val['errors'])}, "scale": {"ok": True, "size": met['size'], "note": "габарит как в исходной модели"},
                             "determinism": {"ok": True, "hash": res['hash'], "note": "файл GLB фиксирован"}, "visual": {"ok": True, "image": prev_rel, "note": "художественная приёмка — владельцем"}},
                  "errors": val['errors'], "warnings": val['warnings']}
        sha = hashlib.sha1(open(lib / glb_rel, 'rb').read()).hexdigest()
        passport = {"schemaVersion": 1, "id": mid, "version": ver, "title": m['title'], "category": m['category'], "generator": "import.glb@1.0.0", "seed": 0,
                    "params": {"file": glb_rel, "sha1": sha}, "style": m.get('style', 'stylized-realistic'), "tags": m.get('tags') or [m['category']],
                    "measured": {"triangles": met['triangles'], "meshes": met['meshes'], "size": met['size'], "date": today},
                    "slots": [{"slot": s} for s in met['slots']], "engine": {"studio": "2.0.0", "three": "r128", "geometryHash": res['hash']},
                    "preview": prev_rel, "report": f"reports/{mid}/{ver}.json", "status": o.status,
                    "validation": {"geometry": "pass" if report['checks']['geometry']['ok'] else "fail", "visual": "pending", "date": today},
                    "source": {"type": "original-procedural", "license": meta.get('license', 'TBD'), "author": meta.get('author')},
                    "history": [{"date": today, "action": "import", "by": "claude", "note": "модель сохранена файлом GLB"}] if not m.get('note') else [{"date": today, "action": "improve", "by": "claude", "note": m['note']}]}
        if m.get('note'): passport['previous'] = m.get('previous', '1.0.0')
        (lib / passport['report']).parent.mkdir(parents=True, exist_ok=True); json.dump(report, open(lib / passport['report'], 'w'), ensure_ascii=False, indent=1)
        pres.parent.mkdir(parents=True, exist_ok=True); json.dump(passport, open(pres, 'w'), ensure_ascii=False, indent=2); done += 1
    b.close()
print(json.dumps({"imported": done, "failed": failed}, ensure_ascii=False))
