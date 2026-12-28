"""Akrivia city, across the water: the station's case study told in three stops along a straight line.

  1 the monolith   one great building that can only be changed all at once
  2 the Kafka hub  three glass lanes (partitions) between the producers' tower and the consumers' towers
  3 the result     separate towers, one per service, each with its own screen

The page stands three street kits (kit.glb) in a row and puts this model over them; block n's middle is at
x = 64 n. Shared materials are exported without their textures: the page already has them from the Akrivia
block, which is always loaded first (site/src/scene/model.js keeps one material per name).
The lanes' and screens' places are repeated in site/src/scene/AkriviaCity.jsx.

  python blender/build_city.py -- --glb renders/akriviacity.glb
"""
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from build_district import *  # noqa: E402,F401,F403
from build_district import X as EXTRA  # noqa: E402

W = 64


def shift(objs, dx):
    for o in objs:
        o.location.x += dx
    return objs


def monolith():
    """Many modules fused into one mass of concrete, with a single door and a crane over all of it."""
    p = Parts('monolith', M)
    y = 27.0
    p.span(-20, 12, y - 7, y + 7, 0.3, 27, 'concrete', 0.15)
    p.span(-22, 14, y - 8, y + 8, 0.3, 4.6, 'concreteDark', 0.15)
    p.span(-15, 7, y - 6, y + 6, 27, 33, 'concreteDark', 0.12)
    r = random.Random(4)
    # modules pushed into each other: no gap between any two
    for c in range(8):
        for f in range(6):
            x0, z0 = -20 + c * 4, 4.6 + f * 3.7
            out = r.choice((0.25, 0.7, 1.2, 1.7))
            m = r.choice(('concrete', 'concreteDark', 'concrete', 'claddingDark'))
            p.span(x0 + 0.04, x0 + 3.96, y - 7 - out, y - 6.5, z0 + 0.04, z0 + 3.66, m, 0.06)
            n = r.choice((1, 2, 3))
            for k in range(n):
                wx = x0 + 2 + (k - (n - 1) / 2) * 1.15
                a, b, yy, zz = wx - 0.42, wx + 0.42, y - 7 - out - 0.012, z0 + 1.9
                p.quad((a, yy, zz - 0.75), (b, yy, zz - 0.75), (b, yy, zz + 0.75), (a, yy, zz + 0.75), 'window')
    for sx in (-20, 12):  # the sides: buttresses and slits
        s = -1 if sx < 0 else 1
        for k in range(5):
            yy = y - 6 + k * 3
            p.box((1.3, 0.8, 26.4), (sx + s * 0.6, yy, 13.5), 'concreteDark', 0.08)
        for f in range(6):
            for k in range(4):
                p.box((0.06, 0.7, 2.0), (sx + s * 0.03, y - 4.5 + k * 3, 6.6 + f * 3.7), 'claddingDark')
    # one door for every change
    p.span(-7.5, -0.5, y - 8.6, y - 7.9, 0.3, 4.2, 'signDark', 0.05)
    glass_front(p, -6.9, -1.1, y - 8.62, 0.4, 3.6, 1.45, 'glassLit')
    # pipes from everything to everything
    for k in range(7):
        xx = -18 + k * 4.6
        p.bar((xx, y - 9.0, 0.4), (xx, y - 9.0, 5.4 + (k % 3)), 0.34, 'steel', 10)
        p.bar((xx, y - 9.0, 5.4 + (k % 3)), (xx + 4.6, y - 9.0, 5.4 + (k % 3)), 0.34, 'steel', 10)
    # roof plant and the tower crane
    for k in range(5):
        p.box((2.4, 2.6, 1.6), (-12.5 + k * 4, y + 1, 33.8), 'steel', 0.06)
        p.cyl(0.8, 0.1, (-12.5 + k * 4, y + 1, 34.65), 'steelDark', 18)
    cx, cy, ch = 17.5, y - 2, 43
    lat(p, (cx, cy, 0.3), (cx, cy, ch), 1.3)
    lat(p, (cx + 9, cy, ch), (cx - 27, cy, ch), 1.0)
    p.box((3, 1.6, 2), (cx + 8, cy, ch - 0.8), 'concreteDark', 0.08)
    p.box((1.5, 1.5, 1.7), (cx - 1.2, cy - 1, ch - 1.3), 'canvasCream', 0.08)
    p.bar((cx, cy, ch), (cx, cy, ch + 5), 0.35, 'sun', 6)
    for e in (8, -14, -25):
        p.bar((cx, cy, ch + 5), (cx + e, cy, ch + 0.5), 0.09, 'steelDark', 5)
    p.cyl(0.14, 0.24, (cx, cy, ch + 5.2), 'tailLight', 8)
    p.bar((cx - 18, cy, ch - 0.6), (cx - 18, cy, 37.5), 0.07, 'steelDark', 5)
    p.box((3.4, 1.8, 1.8), (cx - 18, cy, 36.6), 'concrete', 0.05)
    # the frame of the screen the page hangs here
    screen(p, -4, y - 9.6, 21.5, 14, 6)
    return [p.build()]


def lat(p, a, b, w):
    """A square lattice mast or jib from a to b."""
    a, b = Vector(a), Vector(b)
    d = (b - a).normalized()
    u = Vector((0, 1, 0))
    v = d.cross(u).normalized()
    n = max(2, round((b - a).length / (w * 1.4)))
    h = w / 2
    c = [u * h + v * h, u * -h + v * h, u * -h + v * -h, u * h + v * -h]
    for q in c:
        p.bar(a + q, b + q, 0.16, 'sun')
    for i in range(n):
        s, e = a + (b - a) * (i / n), a + (b - a) * ((i + 1) / n)
        for k in range(4):
            p.bar(s + c[k], e + c[(k + 1) % 4], 0.08, 'sun')


def screen(p, x, y, z, w, h):
    """The housing behind a screen; the picture itself is the page's, 0.32 in front of y."""
    p.box((w + 0.5, 0.5, h + 0.5), (x, y, z), 'signDark', 0.06)
    p.box((w + 0.5, 0.9, 0.08), (x, y - 0.35, z - h / 2 - 0.35), 'steelDark')
    for e in (-w * 0.35, w * 0.35):
        p.bar((x + e, y, z), (x + e, y + 2.4, z), 0.3, 'steelDark', 6)


LANES = (13.6, 17.4, 21.2)  # the heights of the three partitions


def hub():
    p = Parts('hub', M)
    y = 21.0
    x0, x1 = -17.0, 9.0
    # the glass hall below: brokers behind glass
    p.span(x0, x1, y - 5, y + 5, 0.3, 0.9, 'granite', 0.08)
    glass_front(p, x0 + 0.4, x1 - 0.4, y - 4.6, 0.9, 9.6, 1.62, 'glassLit')
    p.span(x0 + 0.2, x1 - 0.2, y - 4.2, y + 4.8, 0.9, 9.6, 'claddingDark')
    p.span(x0 - 0.5, x1 + 0.5, y - 5.4, y + 5.4, 9.6, 10.3, 'canopyMetal', 0.1)
    p.span(x0 - 0.5, x1 + 0.5, y - 5.46, y - 5.38, 9.72, 9.86, 'ledWarm')
    # the log: three glass lanes in a steel frame
    for z in LANES:
        p.span(x0, x1, y - 1.5, y + 1.5, z - 1.45, z - 1.25, 'steelDark')
        p.span(x0, x1, y - 1.5, y + 1.5, z + 1.25, z + 1.4, 'steelDark')
        p.span(x0, x1, y - 1.46, y - 1.44, z - 1.25, z + 1.25, 'glassClear')
        p.span(x0, x1, y - 1.56, y - 1.5, z - 1.4, z - 1.32, 'ledWarm')
        p.span(x0, x1, y + 1.4, y + 1.5, z - 1.25, z + 1.25, 'claddingDark')
    n = 6
    for k in range(n + 1):
        x = x0 + (x1 - x0) * k / n
        for yy in (y - 1.7, y + 1.7):
            p.box((0.28, 0.28, 13), (x, yy, 16.6), 'steel', 0.04)
        if k < n:
            xn = x0 + (x1 - x0) * (k + 1) / n
            p.bar((x, y + 1.75, 10.4), (xn, y + 1.75, 22.6), 0.12, 'steel', 6)
    p.span(x0 - 0.4, x1 + 0.4, y - 2, y + 2, 22.9, 23.3, 'canopyMetal', 0.08)
    # producers (left) and consumers (right), joined to the lanes by pipes
    for (x, yy, w, d, h) in PRODUCERS + CONSUMERS:
        tower(p, x, yy, w, d, h)
    for path in PIPES:
        for a, b in zip(path, path[1:]):
            p.bar(a, b, 0.7, 'glassClear', 12)
        for q in path:
            p.cyl(0.46, 0.22, q, 'steel', 14, rot=(0, 90, 0))
    return [p.build()]


PRODUCERS = ((-26.5, 20, 7, 7, 15), (-27.5, 32, 8, 8, 25))
CONSUMERS = ((17.5, 19, 7, 7, 15.4), (21, 29, 7, 7, 21), (26, 40, 8, 8, 27))
PIPES = (
    ((-23, 20, 13.6), (-17, 21, 13.6)),
    ((-23.5, 30, 21.2), (-20, 24, 21.2), (-17, 21, 21.2)),
    ((-23.5, 30, 17.4), (-20, 24, 17.4), (-17, 21, 17.4)),
    ((9, 21, 13.6), (14, 19, 13.6)),
    ((9, 21, 17.4), (13, 23, 17.4), (17.5, 28, 17.4)),
    ((9, 21, 21.2), (12, 25, 21.2), (22, 38, 21.2)),
)


def tower(p, x, y, w, d, h, bay=1.3):
    """A slim glass tower: floors of windows between fins, a lit crown."""
    p.span(x - w / 2, x + w / 2, y - d / 2, y + d / 2, 0.3, h, 'claddingDark')
    nf = max(2, round((h - 3.2) / 1.75))
    fh = (h - 3.2) / nf
    for (nx, ny) in ((0, -1), (-1, 0), (1, 0)):
        L = w if ny else d
        n = max(2, round(L / bay))
        s = L / n
        half = (d if ny else w) / 2 + 0.03
        for f in range(nf):
            z0 = 3.2 + f * fh
            for c in range(n):
                a, b = -L / 2 + s * c + 0.06, -L / 2 + s * (c + 1) - 0.06
                q = [(a, z0 + 0.32), (b, z0 + 0.32), (b, z0 + fh - 0.05), (a, z0 + fh - 0.05)]
                if ny:
                    v = [(x + u, y - half, z) for u, z in q]
                elif nx > 0:
                    v = [(x + half, y + u, z) for u, z in q]
                else:
                    v = [(x - half, y - u, z) for u, z in q]
                p.quad(*v, 'window')
        for c in range(n + 1):
            u = -L / 2 + s * c
            at = (x + u, y - half - 0.08, (h + 3.2) / 2) if ny else (x + nx * (half + 0.08), y + u, (h + 3.2) / 2)
            p.box((0.08, 0.2, h - 3.2) if ny else (0.2, 0.08, h - 3.2), at, 'steel')
    glass_front(p, x - w / 2 + 0.3, x + w / 2 - 0.3, y - d / 2 - 0.05, 0.5, 2.9, 1.3, 'glassLit')
    p.span(x - w / 2 - 0.15, x + w / 2 + 0.15, y - d / 2 - 0.15, y + d / 2 + 0.15, h, h + 0.5, 'steelDark')
    p.span(x - w / 2 - 0.17, x + w / 2 + 0.17, y - d / 2 - 0.18, y - d / 2 - 0.15, h + 0.12, h + 0.24, 'ledWarm')
    p.box((w * 0.45, d * 0.45, 1.3), (x + w * 0.12, y, h + 1.1), 'steel', 0.05)
    p.cyl(0.05, 3.2, (x - w * 0.25, y, h + 2.0), 'steel', 6)


RESULTS = ((-19, 21, 24), (-7.5, 25, 31), (4, 21, 26), (15.5, 25, 33))


def result():
    """One tower per service, well apart: each opens, closes and deploys on its own."""
    p = Parts('result', M)
    objs = []
    for (x, y, h) in RESULTS:
        tower(p, x, y, 9, 8, h)
        screen(p, x, y - 5.4, h - 5.2, 9.4, 5.4)
        p.span(x - 6, x + 6, y - 6.4, y + 5.4, 0.3, 0.45, 'pave')
        objs += tree(x - 5.4, y - 5.6, 0.9)
    return [p.build()] + objs


def ground():
    """What the three blocks stand in: streets behind, a waterfront park in front, and the end of the line."""
    p = Parts('ground', M)
    x0, x1 = -W / 2 - 14, W * 2.5 + 40
    p.span(x0, x1, 22.5, 62, -2.4, 0.24, 'pave')
    p.span(x0, x1, -74, -23, -2.4, 0.1, 'grass')
    p.span(x0, x1, -31, -27.5, 0.1, 0.16, 'pave')
    p.span(W * 2.5, x1, -23, 22.5, -2.4, 0.24, 'pave')
    p.span(x0, -W / 2 - 1, 8, 22.5, -2.4, 0.24, 'pave')
    p.span(x0, x1, 46.5, 52.5, 0.24, 0.27, 'asphalt')
    for k in range(int((x1 - x0) / 4)):
        p.span(x0 + 1 + k * 4, x0 + 2.8 + k * 4, 49.4, 49.55, 0.27, 0.285, 'lineWhite')
    # the end of the line: buffer stops in front of the terminus building
    for y in (1.9, 3.3):
        p.box((0.5, 0.4, 0.8), (W * 2.5 - 0.8, y, 7.4), 'sun', 0.05)
    p.box((0.4, 2.8, 0.5), (W * 2.5 - 0.8, 2.6, 7.7), 'signRed', 0.05)
    objs = [p.build()]
    for x in range(-40, 190, 19):
        if random.random() < 0.8:
            objs += tree(x + random.uniform(-3, 3), random.uniform(-26, -24.5), random.uniform(1.0, 1.4))
    return objs


def city_blocks():
    """The streets around the three landmarks."""
    o = []
    for x, y, w, d, f, wall, accent, shop, style in (
        (-38, 17, 8, 8, 5, 'plaster', 'teal', 'CHAI', 'homes'),
        (24.5, 17, 8, 8, 5, 'plasterDeep', 'sun', 'BOOKS', 'brick'),
        (W * 2 + 25, 19, 9, 8, 6, 'plaster', 'sun', 'BAKERY', 'homes'),
    ):
        o += apartment(x, y, w, d, f, M[wall], M[accent], shop, style=style)
    p = Parts('towers', M)
    for x, y, w, d, h in (  # the rows behind, plainer the further they are
        (31, 38, 11, 9, 33), (-34, 40, 11, 9, 26), (W - 9, 41, 12, 9, 24), (W + 8, 57, 11, 8, 36),
        (W * 2 - 21, 42, 11, 9, 27), (W * 2 + 7, 44, 12, 9, 22), (W * 2 + 27, 38, 10, 10, 34),
        (W * 2 + 42, 2.6, 10, 16, 25), (W * 2 + 44, 26, 10, 10, 18),
    ):
        tower(p, x, y, w, d, h, bay=1.7)
    o.append(p.build())
    o += trees([(-26, 16), (20, 12), (31, 13), (W - 31, 13), (W + 30, 14), (W * 2 - 30, 12.5), (W * 2 + 19, 13), (W * 2 + 31, 11),
                (-14, 12.6), (6, 12.6), (W * 2 - 6, 12.6), (W * 2 + 7, 12.6)])
    return o


STATIONS = (
    ('A1', 'THE MONOLITH', 'tomato', ('tilt', 'roofGrey', 'tomato', 'roofGrey')),
    ('A2', 'THE KAFKA HUB', 'teal', ('vault', 'roofGrey', 'teal', 'roofGrey')),
    ('A3', 'THE RESULT', 'sun', ('gable', 'roofGrey', 'sun', 'roofGrey')),
)


def bare(shared):
    """Takes the pictures out of the materials the page already has."""
    for m in bpy.data.materials:
        if m.name.split('.')[0] not in shared or not m.node_tree:
            continue
        for n in [n for n in m.node_tree.nodes if n.type in ('TEX_IMAGE', 'NORMAL_MAP')]:
            m.node_tree.nodes.remove(n)
        # a colour of its own, or the exporter would take all these plain materials for the same one
        shade = next((n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None)
        if shade:
            for k in [k for k in shade.inputs['Base Color'].links]:
                m.node_tree.links.remove(k)
            i = bpy.data.materials.find(m.name)
            shade.inputs['Base Color'].default_value = (0.2 + i * 0.004, 0.5, 0.5, 1)


def glb_materials(path):
    import json
    import struct
    with open(path, 'rb') as f:
        f.seek(12)
        n = struct.unpack('<I', f.read(4))[0]
        f.read(4)
        return {m['name'] for m in json.loads(f.read(n))['materials']}


if __name__ == '__main__':
    random.seed(12)
    a = parse_args()
    signs = []
    for i, (no, name, colour, roof) in enumerate(STATIONS):
        signs += shift(station_signs(no, name, colour) + station_canopy(*roof), W * i)
    groups = {
        'Signs': signs,
        'Landmarks': monolith() + shift(hub(), W) + shift(result(), W * 2),
        'Ground': ground(),
        'Blocks': city_blocks(),
    }
    if a.glb:
        here = os.path.dirname(os.path.abspath(__file__))
        shared = glb_materials(os.path.join(here, '../site/public/models/block01.glb'))
        world_uvs()
        bare(shared)
    finish(groups, a, {
        'hero': ((-34, -45, 19), (-4, 3, 9), 32, None),
        'hub': ((W - 34, -45, 19), (W - 4, 3, 9), 32, None),
        'result': ((W * 2 - 34, -45, 19), (W * 2 - 4, 3, 9), 32, None),
    })
