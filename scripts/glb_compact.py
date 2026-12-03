"""Сжать служебные данные в GLB без изменения геометрии.

В userData игровых моделей лежали ссылки на части тела/постройки (ноги, голова, крыша…).
GLTFExporter записал их как полные копии объектов (Object3D.toJSON) — мегабайты на модель.
Скрипт заменяет каждую такую копию короткой ссылкой на узел по имени:
  extras.legL = {...копия...}  →  у нужного узла name = "legL", extras.legL = "#legL"
Узел ищется среди потомков по совпадению матрицы и числа детей. Не найденное — удаляется
(список в отчёте). Копии материалов → имя материала.

  python3 scripts/glb_compact.py in.glb out.glb   → печатает JSON-отчёт
"""
import json, struct, sys

def read(path):
    b = open(path, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]
    return json.loads(b[20:20 + n]), b[20 + n:]

def write(path, j, rest):
    js = json.dumps(j, separators=(',', ':'), ensure_ascii=False).encode(); js += b' ' * ((4 - len(js) % 4) % 4)
    open(path, 'wb').write(b'glTF' + struct.pack('<I', 2) + struct.pack('<I', 12 + 8 + len(js) + len(rest)) + struct.pack('<I', len(js)) + b'JSON' + js + rest)

def is_copy(v):
    return isinstance(v, dict) and isinstance(v.get('metadata'), dict) and str(v['metadata'].get('generator', '')).endswith('toJSON')

def mat4(node):
    if 'matrix' in node: return [round(x, 5) for x in node['matrix']]
    import math
    t = node.get('translation', [0, 0, 0]); q = node.get('rotation', [0, 0, 0, 1]); s = node.get('scale', [1, 1, 1])
    x, y, z, w = q; x2, y2, z2 = x + x, y + y, z + z; xx, xy, xz = x * x2, x * y2, x * z2; yy, yz, zz = y * y2, y * z2, z * z2; wx, wy, wz = w * x2, w * y2, w * z2
    m = [(1 - (yy + zz)) * s[0], (xy + wz) * s[0], (xz - wy) * s[0], 0, (xy - wz) * s[1], (1 - (xx + zz)) * s[1], (yz + wx) * s[1], 0,
         (xz + wy) * s[2], (yz - wx) * s[2], (1 - (xx + yy)) * s[2], 0, t[0], t[1], t[2], 1]
    return [round(v, 5) for v in m]

def main(src, dst):
    j, rest = read(src); nodes = j.get('nodes', []); before = len(json.dumps(j))
    def descendants(i, seen=None):
        out = []
        for c in nodes[i].get('children', []): out.append(c); out += descendants(c)
        return out
    def find(owner, obj):
        o = obj.get('object') or {}
        if o.get('type') in ('MeshPhongMaterial', 'MeshStandardMaterial', 'MeshLambertMaterial', 'MeshBasicMaterial') or obj.get('metadata', {}).get('type') == 'Material':
            return None
        m = [round(x, 5) for x in o.get('matrix', [])]; nch = len(o.get('children', []))
        cand = [d for d in descendants(owner) + [owner] if m and mat4(nodes[d]) == m and len(nodes[d].get('children', [])) == nch]
        if o.get('name'): cand = [d for d in cand if nodes[d].get('name') in (None, o['name'])] or cand
        return cand[0] if len(cand) == 1 else None
    linked, dropped = 0, []
    def conv(owner, key, v):
        nonlocal linked
        if is_copy(v):
            if v.get('metadata', {}).get('type') == 'Material':
                return v.get('name') or None
            d = find(owner, v)
            if d is None: dropped.append(key); return None
            name = nodes[d].get('name') or key; nodes[d]['name'] = name; linked += 1; return '#' + name
        if isinstance(v, list):
            r = [conv(owner, key, x) for x in v]; return [x for x in r if x is not None] or None
        if isinstance(v, dict):
            r = {k: conv(owner, key + '.' + k, x) for k, x in v.items()}; r = {k: x for k, x in r.items() if x is not None}; return r or None
        return v
    for i, nd in enumerate(nodes):
        if 'extras' in nd:
            e = conv(i, 'extras', nd['extras'])
            if e: nd['extras'] = e
            else: del nd['extras']
    for k in ('meshes', 'scenes'):
        for o in j.get(k, []):
            if 'extras' in o and len(json.dumps(o['extras'])) > 2048: del o['extras']
    write(dst, j, rest)
    print(json.dumps({'jsonBefore': before, 'jsonAfter': len(json.dumps(j)), 'linked': linked, 'dropped': sorted(set(dropped))[:20]}, ensure_ascii=False))

if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
