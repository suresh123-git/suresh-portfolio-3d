"""The cities across the water: each tells one station's story in three stops along a straight line.

  akrivia    the monolith, the Kafka hub, the result
  coforge    the paper pile, the PDF pipeline, the result
  ailab      the health centres, the forecast and the voice, the podium
  moonlight  the observatory (one toolkit), the adapters, open source

The page stands three street kits (kit.glb) in a row and puts a city's model over them; block n's middle is
at x = 64 n. Shared materials are exported without their textures: the page already has them from the Akrivia
block, the kit and the city's own station, which are always loaded first (site/src/scene/model.js keeps one
material per name). The places of screens and moving things are repeated in site/src/scene/cityPlans.js.

  python blender/build_city.py -- --city akrivia --glb renders/akriviacity.glb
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


def lat(p, a, b, w, m='sun'):
    """A square lattice mast or jib from a to b."""
    a, b = Vector(a), Vector(b)
    d = (b - a).normalized()
    u = Vector((0, 1, 0))
    v = d.cross(u).normalized()
    n = max(2, round((b - a).length / (w * 1.4)))
    h = w / 2
    c = [u * h + v * h, u * -h + v * h, u * -h + v * -h, u * h + v * -h]
    for q in c:
        p.bar(a + q, b + q, 0.16, m)
    for i in range(n):
        s, e = a + (b - a) * (i / n), a + (b - a) * ((i + 1) / n)
        for k in range(4):
            p.bar(s + c[k], e + c[(k + 1) % 4], 0.08, m)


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


# ---------------------------------------------------------------- shapes the other cities need
def lathe(p, profile, loc, m, n=40):
    """A round body from its outline [(radius, z), ...], bottom to top."""
    p.grid([[(loc[0] + r * math.cos(i * math.tau / n), loc[1] + r * math.sin(i * math.tau / n), loc[2] + z) for i in range(n)] for r, z in profile], m, closed=True)


def torus(p, r, w, loc, m, n=36, k=8):
    """A level ring."""
    rows = []
    for j in range(k + 1):
        a = -j * math.tau / k
        rows.append([(loc[0] + (r + w * math.cos(a)) * math.cos(i * math.tau / n), loc[1] + (r + w * math.cos(a)) * math.sin(i * math.tau / n), loc[2] + w * math.sin(a)) for i in range(n)])
    p.grid(rows, m, closed=True, flip=True)


def tubes(p, paths, w=0.7):
    for path in paths:
        for a, b in zip(path, path[1:]):
            p.bar(a, b, w, 'glassClear', 12)
        for q in path:
            p.cyl(w * 0.66, 0.22, q, 'steel', 14, rot=(0, 90, 0))


def cross(p, x, y, z, s=1.0):
    p.box((2.6 * s, 0.25, 0.85 * s), (x, y, z), 'redCross', 0.03)
    p.box((0.85 * s, 0.27, 2.6 * s), (x, y, z), 'redCross', 0.03)


def results(places):
    """Towers well apart, each with a screen for one figure."""
    p = Parts('result', M)
    objs = []
    for (x, y, h) in places:
        tower(p, x, y, 9, 8, h)
        screen(p, x, y - 5.4, h - 5.2, 9.4, 5.4)
        p.span(x - 6, x + 6, y - 6.4, y + 5.4, 0.3, 0.45, 'pave')
        objs += tree(x - 5.4, y - 5.6, 0.9)
    return [p.build()] + objs


# ---------------------------------------------------------------- Coforge
def paper_pile():
    """Pages waiting to be captured: stacks of paper as tall as houses behind a small brick office."""
    p = Parts('paper', M)
    r = random.Random(8)
    for x, y, w, d, h in ((-23, 23, 7, 8, 17), (-14, 26, 8, 9, 27), (-4.5, 25, 7.5, 8, 22), (4.5, 27, 8, 9, 31), (13, 23, 7, 8, 14)):
        z = 0.3
        while z < h:
            t = r.uniform(0.5, 1.3)
            m = 'paper' if r.random() < 0.86 else 'canvasCream'
            p.box((w + r.uniform(-0.3, 0.3), d + r.uniform(-0.3, 0.3), t - 0.05), (x + r.uniform(-0.3, 0.3), y + r.uniform(-0.3, 0.3), z + t / 2), m, 0.04, rot=(0, 0, r.uniform(-3, 3)))
            z += t
        for e in (-1, 1):  # strapped down
            p.box((0.2, d + 0.7, h + 0.2), (x + e * w * 0.27, y, h / 2 + 0.3), 'steelDark')
    p.span(-21, 11, 14.5, 18.4, 0.3, 5.6, 'brickRed', 0.06)
    glass_front(p, -20.2, 10.2, 14.45, 0.8, 4.4, 1.9, 'glassLit')
    p.span(-21.4, 11.4, 14.1, 18.6, 5.6, 6.0, 'concrete', 0.05)
    screen(p, -4.5, 17.6, 15.6, 15, 6)
    return [p.build()]


SHEETS = (
    ((-23.5, 20, 15.5), (-12, 20, 15.5), (2, 20, 15.5), (13.5, 20, 15.5)),
    ((-12, 21, 18.8), (6, 25, 18.8), (19, 32, 18.8)),
)


def pipeline():
    """Sitemap, crawler (containers on Fargate), renderer (a press), and the two stores."""
    p = Parts('pipeline', M)
    tower(p, -27, 20, 7, 7, 19)
    # the crawler: containers in a steel rack
    cols = ('contBlue', 'contSun', 'contTeal', 'contRed', 'contPlum')
    for lv in range(6):
        for c in range(2):
            for row in range(2):
                p.box((5.0, 2.3, 2.3), (-15 + c * 5.5, 19 + row * 2.9, 1.7 + lv * 3.0), cols[(lv * 2 + c * 3 + row) % 5], 0.05)
    for x in (-17.8, -12.25, -6.7):
        for y in (17.6, 23.3):
            p.box((0.3, 0.3, 19.6), (x, y, 10), 'sun', 0.03)
    for lv in range(7):
        for y in (17.6, 23.3):
            p.span(-17.9, -6.6, y - 0.1, y + 0.1, 0.25 + lv * 3.0, 0.45 + lv * 3.0, 'sun')
    p.span(-18.2, -6.3, 17.2, 23.7, 19.4, 19.8, 'canopyMetal', 0.06)
    # the renderer: a web press behind glass
    p.span(-4, 9, 17, 26, 0.3, 1.0, 'granite', 0.06)
    p.span(-4, 9, 19.5, 26, 1.0, 14, 'claddingDark')
    for k, (x, z, rr) in enumerate(((-1.6, 4.2, 1.5), (2.5, 6.6, 1.5), (6.6, 4.2, 1.5), (-1.6, 9.8, 1.2), (6.6, 9.8, 1.2))):
        p.cyl(rr, 2.2, (x, 18.3, z), 'steel', 28, rot=(90, 0, 0))
        p.cyl(rr * 0.35, 2.4, (x, 18.3, z), 'steelDark', 16, rot=(90, 0, 0))
    web = ((-1.6, 11.05), (6.6, 11.05), (8.05, 9.8), (8.05, 4.2), (6.6, 2.7), (4.0, 6.6), (2.5, 8.15), (1.0, 6.6), (-1.6, 2.7), (-3.05, 4.2), (-2.8, 9.8), (-1.6, 11.05))
    for (xa, za), (xb, zb) in zip(web, web[1:]):
        p.quad((xa, 17.5, za), (xb, 17.5, zb), (xb, 19.1, zb), (xa, 19.1, za), 'paper')
        p.quad((xa, 19.1, za), (xb, 19.1, zb), (xb, 17.5, zb), (xa, 17.5, za), 'paper')
    p.span(-4, 9, 17.0, 17.06, 1.0, 12.6, 'glassClear')
    p.span(-4.4, 9.4, 16.6, 26.4, 13.6, 14.2, 'canopyMetal', 0.08)
    p.span(-4.4, 9.4, 16.54, 16.62, 13.7, 13.84, 'ledWarm')
    # S3, a great bucket; DynamoDB, stacked discs
    lathe(p, ((0, 0), (3.9, 0), (4.9, 14.5), (5.15, 14.5), (5.15, 15.1), (4.6, 15.1), (4.4, 13.8), (0, 13.8)), (17.5, 20, 0.4), 'canopyMetal')
    for z, rr in ((3.5, 4.22), (8.5, 4.56), (12.6, 4.84)):
        torus(p, rr, 0.13, (17.5, 20, z), 'steelDark')
    for k in range(4):
        z = 0.4 + k * 6.0
        lathe(p, ((0, 0), (4.6, 0), (4.8, 0.2), (4.8, 5.1), (4.6, 5.3), (0, 5.3)), (23, 33, z), 'canopyMetal')
        p.cyl(4.3, 0.7, (23, 33, z + 5.6), 'ledWarm', 36)
    tubes(p, SHEETS, 1.5)
    return [p.build()]


# ---------------------------------------------------------------- AI Lab
CLINICS = ((-24, 21, 12, 9, 14), (-7, 24, 14, 9, 17), (11, 21, 12, 9, 15))


def clinic(p, x, y, w, d, h):
    p.span(x - w / 2, x + w / 2, y - d / 2, y + d / 2, 0.3, h, 'canvasCream', 0.08)
    f = y - d / 2
    glass_front(p, x - w / 2 + 0.5, x + w / 2 - 0.5, f - 0.06, 0.5, 3.0, 1.5, 'glassLit')
    n = max(1, round((h - 4) / 2.6))
    for k in range(n):
        z = 4.1 + k * 2.6
        c = round(w / 1.6)
        for i in range(c):
            a = x - w / 2 + 0.5 + i * (w - 1) / c
            b = a + (w - 1) / c - 0.14
            p.quad((a, f - 0.02, z), (b, f - 0.02, z), (b, f - 0.02, z + 1.55), (a, f - 0.02, z + 1.55), 'window')
        p.span(x - w / 2 - 0.1, x + w / 2 + 0.1, f - 0.22, f, z - 0.35, z - 0.15, 'canopyMetal')
    p.span(x - w / 2 - 0.2, x + w / 2 + 0.2, f - 0.2, y + d / 2 + 0.2, h, h + 0.35, 'steelDark')
    p.span(x - 2.6, x + 2.6, f - 2.4, f, 3.1, 3.3, 'canopyMetal', 0.04)
    p.box((3.8, 0.5, 3.8), (x + w / 2 - 2.4, y - 1, h + 2.3), 'paper', 0.08)
    cross(p, x + w / 2 - 2.4, y - 1.36, h + 2.3)
    p.box((2.4, 2.2, 1.2), (x - w * 0.25, y + 1, h + 0.95), 'steel', 0.05)


def health_centres():
    """Public health centres, and the shared store their stock is counted in."""
    p = Parts('clinics', M)
    for c in CLINICS:
        clinic(p, *c)
    # the inventory: glass racks of medicine boxes over the middle one
    x0, x1, y = -13.6, -0.4, 24
    r = random.Random(5)
    for lv in range(4):
        z = 19.6 + lv * 2.4
        p.span(x0, x1, y - 2, y + 2, z - 0.12, z, 'steelDark')
        x = x0 + 0.5
        while x < x1 - 0.8:
            w = r.choice((0.7, 0.9, 1.1))
            if r.random() < 0.82:
                p.box((w, 1.6, r.uniform(0.9, 1.7)), (x + w / 2, y - 0.8, z + 0.85), r.choice(('canvasTeal', 'paper', 'canvasSun', 'canvasRed', 'paper')), 0.04)
            x += w + 0.12
    p.span(x0, x1, y - 2, y + 2, 29.2, 29.6, 'canopyMetal', 0.05)
    p.span(x0, x1, y - 2.06, y - 2.02, 19.5, 29.2, 'glassClear')
    for x in (x0, (x0 + x1) / 2, x1):
        for yy in (y - 2, y + 2):
            p.box((0.25, 0.25, 14.4), (x, yy, 22.3), 'steel', 0.03)
    return [p.build()]


MEDICINE = (((-21, 21, 15.5), (-10.5, 23, 19.5), (0, 21, 15.5)),)


def forecast_and_voice():
    """Two health centres with the forecast tower sending stock between them, and the voice mast."""
    p = Parts('forecast', M)
    clinic(p, -24, 21, 10, 9, 13.6)
    clinic(p, 3, 21, 10, 9, 13.6)
    for x in (-21, 0):
        p.cyl(0.5, 1.9, (x, 21, 14.4), 'steel', 16)
    # the control tower
    lathe(p, ((2.6, 0), (1.9, 3), (1.7, 18), (2.4, 21)), (-10.5, 24, 0.3), 'concrete')
    lathe(p, ((2.4, 0), (4.6, 1.6), (4.8, 1.9)), (-10.5, 24, 21.3), 'claddingDark')
    lathe(p, ((4.8, 0), (5.3, 3.2)), (-10.5, 24, 23.2), 'glassLit')
    for i in range(18):
        a = i * math.tau / 18
        p.bar((-10.5 + 4.82 * math.cos(a), 24 + 4.82 * math.sin(a), 23.2), (-10.5 + 5.32 * math.cos(a), 24 + 5.32 * math.sin(a), 26.4), 0.14, 'steelDark')
    lathe(p, ((5.3, 0), (5.7, 0.2), (5.7, 0.6), (3, 1.3), (0, 1.5)), (-10.5, 24, 26.4), 'canopyMetal')
    p.cyl(0.07, 5, (-10.5, 24, 30.2), 'steel', 8)
    p.cyl(0.14, 0.24, (-10.5, 24, 32.8), 'tailLight', 8)
    tubes(p, MEDICINE, 1.5)
    # the voice mast: rings of sound round a lattice
    x, y = 19, 23
    p.cyl(5, 3.4, (x, y, 2.0), 'claddingDark', 40)
    p.cyl(5.04, 1.9, (x, y, 2.2), 'glassLit', 40)
    p.cyl(5.5, 0.4, (x, y, 3.9), 'canopyMetal', 40)
    lat(p, (x, y, 4), (x, y, 34), 1.7, 'steel')
    for z, rr in ((17, 2.6), (21, 3.8), (25, 5.0), (29, 3.8), (33, 2.6)):
        torus(p, rr, 0.2, (x, y, z), 'canopyMetal')
        torus(p, rr, 0.09, (x, y, z - 0.24), 'ledWarm')
        for i in range(4):
            a = math.pi / 4 + i * math.pi / 2
            p.bar((x, y, z), (x + rr * math.cos(a), y + rr * math.sin(a), z), 0.1, 'steel', 6)
    p.cyl(0.14, 0.24, (x, y, 34.4), 'tailLight', 8)
    return [p.build()]


def podium():
    """Demo Day: a stage with three steps, the second one lit."""
    p = Parts('podium', M)
    y = 22
    p.span(-26, 18, y - 7, y + 9, 0.3, 1.5, 'granite', 0.08)
    for x, h, m in ((-15, 9, 'concrete'), (-4, 13, 'concreteDark'), (7, 6.5, 'concrete')):
        p.box((9.6, 7, h), (x, y, 1.5 + h / 2), m, 0.12)
        p.span(x - 4.8, x + 4.8, y - 3.56, y - 3.5, 1.5 + h - 0.35, 1.5 + h - 0.2, 'ledWarm')
    # the cup for second place
    lathe(p, ((0, 0), (2.0, 0), (2.0, 0.6), (0.7, 1.2), (0.5, 3.0), (1.4, 3.7), (2.7, 6.0), (2.9, 8.2), (2.6, 8.2), (2.3, 6.2), (0, 4.4)), (-15, y, 10.5), 'steel')
    for e in (-1, 1):
        for a, b in (((2.8, 7.4), (4.0, 7.0)), ((4.0, 7.0), (3.8, 5.4)), ((3.8, 5.4), (2.3, 4.9))):
            p.bar((-15 + e * a[0], y, 10.5 + a[1]), (-15 + e * b[0], y, 10.5 + b[1]), 0.34, 'steel', 8)
    # the roof of the stage and its screen
    for x in (-25, 17):
        lat(p, (x, y + 7, 0.3), (x, y + 7, 33), 1.5, 'steel')
    lat(p, (-25, y + 7, 33), (17, y + 7, 33), 1.5, 'steel')
    screen(p, -1.5, y + 6.2, 24.5, 21, 10)
    for k in range(9):
        p.box((0.7, 0.6, 0.6), (-22 + k * 4.5, y + 5.9, 32), 'steelDark', 0.05)
        p.box((0.5, 0.1, 0.4), (-22 + k * 4.5, y + 5.56, 31.95), 'streetLed')
    return [p.build()]


# ---------------------------------------------------------------- Moonlight
def observatory():
    """One toolkit: four wings of the same house under one dome."""
    p = Parts('observatory', M)
    x, y = -5, 25
    p.span(-24, 14, 15, 34, 0.3, 1.0, 'granite', 0.08)
    for cx in (-19, -9.7, -0.3, 9):
        p.span(cx - 4.1, cx + 4.1, 16.4, 24, 1.0, 16.0, 'concrete', 0.08)
        glass_front(p, cx - 3.4, cx + 3.4, 16.34, 1.4, 5.8, 1.7, 'glassLit')
        p.span(cx - 4.4, cx + 4.4, 16.0, 24.3, 16.0, 16.5, 'canopyMetal', 0.06)
        p.span(cx - 4.4, cx + 4.4, 15.94, 16.02, 16.1, 16.22, 'ledWarm')
    p.cyl(9.2, 20.5, (x, y + 3, 10.7), 'claddingDark', 48)
    for k in range(24):
        a = k * math.tau / 24
        p.box((0.3, 0.5, 5.2), (x + 9.25 * math.cos(a), y + 3 + 9.25 * math.sin(a), 18.2), 'steel', 0.03, rot=(0, 0, math.degrees(a) + 90))
    p.cyl(9.8, 0.7, (x, y + 3, 21.2), 'canopyMetal', 48)
    # the dome, its slit open toward the viewer, a telescope looking out
    n, cz = 56, 21.5
    for i in range(n):
        a0, a1 = i * math.tau / n, (i + 1) * math.tau / n
        mid = math.degrees((a0 + a1) / 2) % 360
        if abs(mid - 285) < 10:
            continue
        rows = []
        for j in range(13):
            t = j / 12 * math.pi / 2
            rows.append([(x + 9 * math.cos(t) * math.cos(a), y + 3 + 9 * math.cos(t) * math.sin(a), cz + 9 * math.sin(t)) for a in (a0, a1)])
        p.grid(rows, 'dome')
    p.cyl(3.2, 0.8, (x, y + 3, 22), 'steelDark', 28)
    p.bar((x - 0.2, y + 4, 23.4), (x + 3.1, y - 8.3, 29.6), 2.0, 'steel', 20)
    p.bar((x + 2.8, y - 7.2, 29.1), (x + 3.3, y - 9.0, 30.0), 2.5, 'steelDark', 20)
    return [p.build()]


IDES = ((-27, 19, 7, 7, 14), (-23, 33, 7, 7, 25), (-4, 41, 8, 8, 36), (15, 32, 7, 7, 25), (18.5, 19, 7, 7, 15))
ADAPTERS = (
    ((-9.5, 21, 9), (-23.5, 19.5, 9)),
    ((-9, 24, 15), (-20, 31, 15)),
    ((-4, 27, 21), (-4, 37, 21)),
    ((1, 24, 15), (12, 30.5, 15)),
    ((1.5, 21, 9), (15, 19.5, 9)),
)


def adapters():
    """The toolkit in the middle, a bridge to each of five assistants."""
    p = Parts('adapters', M)
    x, y = -4, 22
    lathe(p, ((5.6, 0), (5.6, 1.2), (5.0, 1.2), (5.0, 23)), (x, y, 0.3), 'claddingDark')
    for k in range(8):
        z = 2.4 + k * 2.6
        lathe(p, ((5.05, 0), (5.05, 1.7)), (x, y, z), 'glassLit')
        torus(p, 5.12, 0.16, (x, y, z + 2.1), 'canopyMetal')
    for i in range(24):
        a = i * math.tau / 24
        p.box((0.16, 0.3, 21), (x + 5.15 * math.cos(a), y + 5.15 * math.sin(a), 12.6), 'steel', rot=(0, 0, math.degrees(a) + 90))
    lathe(p, ((5.4, 0), (5.4, 0.7), (4.6, 0.9), (3.6, 3.0), (1.9, 4.6), (0, 5.2)), (x, y, 23.2), 'dome')
    for c in IDES:
        tower(p, *c)
    tubes(p, ADAPTERS, 1.3)
    return [p.build()]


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


RESULTS3 = ((-15, 21, 27), (-1, 25, 32), (13, 21, 25))
CITIES = {  # per stop: number, name, colour, roof; then its landmark
    'akrivia': (
        ('A1', 'THE MONOLITH', 'tomato', 'tilt', monolith),
        ('A2', 'THE KAFKA HUB', 'teal', 'vault', hub),
        ('A3', 'THE RESULT', 'sun', 'gable', lambda: results(RESULTS)),
    ),
    'coforge': (
        ('C1', 'THE PAPER PILE', 'tomato', 'gable', paper_pile),
        ('C2', 'THE PIPELINE', 'sun', 'tilt', pipeline),
        ('C3', 'THE RESULT', 'teal', 'vault', lambda: results(RESULTS3)),
    ),
    'ailab': (
        ('L1', 'HEALTH CENTRES', 'teal', 'vault', health_centres),
        ('L2', 'FORECAST + VOICE', 'tomato', 'gable', forecast_and_voice),
        ('L3', 'DEMO DAY', 'sun', 'tilt', podium),
    ),
    'moonlight': (
        ('M1', 'ONE TOOLKIT', 'plum', 'vault', observatory),
        ('M2', 'THE ADAPTERS', 'teal', 'tilt', adapters),
        ('M3', 'OPEN SOURCE', 'sun', 'gable', lambda: results(RESULTS)),
    ),
}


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
    a = parse_args(lambda ap: ap.add_argument('--city', required=True, choices=list(CITIES)))
    random.seed(12 + list(CITIES).index(a.city))
    signs, landmarks = [], []
    for i, (no, name, colour, style, landmark) in enumerate(CITIES[a.city]):
        signs += shift(station_signs(no, name, colour) + station_canopy(style, 'roofGrey', colour, 'roofGrey'), W * i)
        landmarks += shift(landmark(), W * i)
    groups = {
        'Signs': signs,
        'Landmarks': landmarks,
        'Ground': ground(),
        'Blocks': city_blocks(),
    }
    if a.glb:
        here = os.path.dirname(os.path.abspath(__file__))
        shared = set()
        for n in {'block01', 'kit', a.city} - {'akrivia'}:
            shared |= glb_materials(os.path.join(here, f'../site/public/models/{n}.glb'))
        world_uvs()
        bare(shared)
    finish(groups, a, {
        'hero': ((-34, -45, 19), (-4, 3, 9), 32, None),
        'hub': ((W - 34, -45, 19), (W - 4, 3, 9), 32, None),
        'result': ((W * 2 - 34, -45, 19), (W * 2 - 4, 3, 9), 32, None),
    })
