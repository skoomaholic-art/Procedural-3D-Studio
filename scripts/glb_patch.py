"""Правка материалов в готовом GLB без перевыгрузки.
  python3 scripts/glb_patch.py file.glb --blob-shadow   # убрать чёрные «вырезанные» пятна-тени (тень даёт сам движок)
"""
import json, struct, sys, argparse
a = argparse.ArgumentParser(); a.add_argument('files', nargs='+'); a.add_argument('--blob-shadow', action='store_true'); o = a.parse_args()
for f in o.files:
    b = open(f, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + n]); rest = b[20 + n:]; hit = 0
    for m in j.get('materials', []):
        c = m.get('pbrMetallicRoughness', {}).get('baseColorFactor', [1, 1, 1, 1]); ex = m.get('extras') or {}
        if o.blob_shadow and ex.get('cutout') and max(c[:3]) < 0.08:
            m['extras']['blob'] = True; hit += 1
        elif o.blob_shadow and ex.get('blob'): hit += 1
    if o.blob_shadow:
        bad = {i for i, m in enumerate(j.get('materials', [])) if (m.get('extras') or {}).get('blob') or ((m.get('extras') or {}).get('cutout') and m.get('alphaMode') == 'BLEND' and m['pbrMetallicRoughness'].get('baseColorFactor', [1])[0] == 0)}
        meshes = {i for i, me in enumerate(j['meshes']) if all(pr.get('material') in bad for pr in me['primitives'])}
        for nd in j.get('nodes', []):
            if nd.get('mesh') in meshes: del nd['mesh']
    js = json.dumps(j, separators=(',', ':')).encode(); js += b' ' * ((4 - len(js) % 4) % 4)
    out = b[:8] + struct.pack('<I', 12 + 8 + len(js) + len(rest)) + struct.pack('<I', len(js)) + b'JSON' + js + rest
    open(f, 'wb').write(out); print(f, 'исправлено материалов:', hit)
