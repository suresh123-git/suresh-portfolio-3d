#!/usr/bin/env python3
"""Shrinks the textures of small street props (bins, hydrants, air-conditioners...) inside web models.

  python3 tools/slim_textures.py site/public/models/*.glb        (needs Pillow; changes the files in place)

The props' scans are named *_1k; they are never more than a few dozen pixels on screen. Only those images
are swapped: the shapes, names and materials stay byte for byte as they were. Safe to run twice.
"""
import io
import json
import re
import struct
import sys

from PIL import Image

SIZE = 256


def align(n):
    return (n + 3) & ~3


def slim(path):
    data = open(path, 'rb').read()
    n = struct.unpack_from('<I', data, 12)[0]
    doc = json.loads(data[20:20 + n])
    blob = data[20 + n + 8:]
    swapped = {}
    for img in doc.get('images', []):
        view = doc['bufferViews'][img['bufferView']]
        if not re.search(r'_1k', img.get('name', '')) or img['mimeType'] != 'image/webp':
            continue
        at = view.get('byteOffset', 0)
        old = blob[at:at + view['byteLength']]
        im = Image.open(io.BytesIO(old))
        if max(im.size) <= SIZE:
            continue
        k = SIZE / max(im.size)
        im = im.resize((max(1, round(im.width * k)), max(1, round(im.height * k))), Image.LANCZOS)
        out = io.BytesIO()
        im.save(out, 'WEBP', quality=82, method=6)
        if len(out.getvalue()) < len(old):
            swapped[img['bufferView']] = out.getvalue()
    if not swapped:
        return
    # lay the binary part out again: every view that has bytes in it, in the order they stood
    parts = []
    for i, view in enumerate(doc['bufferViews']):
        packed = view.get('extensions', {}).get('EXT_meshopt_compression')
        for v in (view, packed):
            if v is not None and v['buffer'] == 0:
                parts.append((v.get('byteOffset', 0), i, v))
    parts.sort(key=lambda p: p[0])
    out = bytearray()
    for at, i, v in parts:
        piece = swapped.get(i) or blob[at:at + v['byteLength']]
        out += b'\0' * (align(len(out)) - len(out))
        v['byteOffset'] = len(out)
        v['byteLength'] = len(piece)
        out += piece
    out += b'\0' * (align(len(out)) - len(out))
    doc['buffers'][0]['byteLength'] = len(out)
    text = json.dumps(doc, separators=(',', ':'), ensure_ascii=False).encode()
    text += b' ' * (align(len(text)) - len(text))
    new = struct.pack('<4sII', b'glTF', 2, 12 + 8 + len(text) + 8 + len(out))
    new += struct.pack('<I4s', len(text), b'JSON') + text + struct.pack('<I4s', len(out), b'BIN\0') + bytes(out)
    open(path, 'wb').write(new)
    print(f'{path}: {len(data) // 1000} -> {len(new) // 1000} KB, {len(swapped)} textures')


for p in sys.argv[1:]:
    slim(p)
