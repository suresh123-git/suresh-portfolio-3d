"""A small mesh toolkit for the detailed models: every shape is added to one growing mesh, so thousands of
parts stay fast to build and end up as a single object with one slot per material."""
import math

import bpy
from mathutils import Euler, Vector


class Parts:
    def __init__(self, name, materials):
        self.name, self.M = name, materials
        self.v, self.f, self.fm, self.smooth, self.slots = [], [], [], [], []

    def _slot(self, m):
        if m not in self.slots:
            self.slots.append(m)
        return self.slots.index(m)

    def add(self, verts, faces, m, smooth=False, loc=(0, 0, 0), rot=None):
        b = len(self.v)
        if rot:
            e = Euler([math.radians(a) for a in rot]).to_matrix()
            verts = [e @ Vector(p) for p in verts]
        self.v += [(p[0] + loc[0], p[1] + loc[1], p[2] + loc[2]) for p in verts]
        s = self._slot(m)
        for f in faces:
            self.f.append([b + i for i in f])
            self.fm.append(s)
            self.smooth.append(smooth)

    def box(self, size, loc, m, c=0.0, rot=None):
        """A box; `c` cuts its edges off, so they catch the light."""
        x, y, z = (s / 2 for s in size)
        if not c:
            v = [(sx * x, sy * y, sz * z) for sx in (-1, 1) for sy in (-1, 1) for sz in (-1, 1)]
            return self.add(v, [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)], m, loc=loc, rot=rot)
        c = min(c, x * 0.9, y * 0.9, z * 0.9)
        # an octagonal ring at four heights: bottom, lower edge, upper edge, top
        v = []
        for k, zz in ((c, -z), (0, -z + c), (0, z - c), (c, z)):
            a, b = x - k, y - k
            v += [(a, -b + c, zz), (a, b - c, zz), (a - c, b, zz), (-a + c, b, zz), (-a, b - c, zz), (-a, -b + c, zz), (-a + c, -b, zz), (a - c, -b, zz)]
        f = [tuple(range(7, -1, -1)), tuple(range(24, 32))]
        for r in range(3):
            for i in range(8):
                j = (i + 1) % 8
                f.append((r * 8 + i, r * 8 + j, r * 8 + 8 + j, r * 8 + 8 + i))
        self.add(v, f, m, loc=loc, rot=rot)

    def span(self, x0, x1, y0, y1, z0, z1, m, c=0.0):
        """A box from its limits."""
        self.box((abs(x1 - x0), abs(y1 - y0), abs(z1 - z0)), ((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), m, c)

    def cyl(self, r, h, loc, m, n=20, rot=None, r2=None):
        """A cylinder (or a cone, with a top radius) standing on z, centred at loc."""
        r2 = r if r2 is None else r2
        ring = [(math.cos(a), math.sin(a)) for a in (i * math.tau / n for i in range(n))]
        lo, hi = [(r * a, r * b, -h / 2) for a, b in ring], [(r2 * a, r2 * b, h / 2) for a, b in ring]
        self.add(lo + hi, [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)], m, True, loc, rot)
        if r > 0:
            self.add(lo, [tuple(range(n - 1, -1, -1))], m, False, loc, rot)
        if r2 > 0:
            self.add(hi, [tuple(range(n))], m, False, loc, rot)

    def bar(self, a, b, w, m, n=4):
        """A thin bar from point a to point b."""
        a, b = Vector(a), Vector(b)
        d = b - a
        q = d.to_track_quat('Z', 'Y')
        off = math.pi / n
        lo = [q @ Vector((w / 2 * math.cos(off + i * math.tau / n), w / 2 * math.sin(off + i * math.tau / n), 0)) + a for i in range(n)]
        self.add(lo + [p + d for p in lo], [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)], m, n > 4)

    def sweep(self, profile, x0, x1, m, y=0.0, z=0.0, smooth=False, caps=True):
        """A cross-section [(y, z), ...] (seen from +x, anticlockwise) run along x."""
        n = len(profile)
        v = [(x, y + p[0], z + p[1]) for x in (x0, x1) for p in profile]
        f = [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]
        self.add(v, f, m, smooth)
        if caps:
            self.add(v, [tuple(range(n - 1, -1, -1)), tuple(range(n, 2 * n))], m)

    def grid(self, rows, m, smooth=True, closed=False, flip=False, pick=None):
        """A surface through rows of points; pick(i, j) can choose another material per cell."""
        n = len(rows[0])
        v = [p for r in rows for p in r]
        cells = {}
        for i in range(len(rows) - 1):
            for j in range(n if closed else n - 1):
                k = (j + 1) % n
                q = (i * n + j, i * n + k, (i + 1) * n + k, (i + 1) * n + j)
                cells.setdefault(pick(i, j) if pick else m, []).append(tuple(reversed(q)) if flip else q)
        for mm, f in cells.items():
            used = sorted({i for q in f for i in q})
            at = {u: k for k, u in enumerate(used)}
            self.add([v[u] for u in used], [tuple(at[i] for i in q) for q in f], mm, smooth)

    def quad(self, a, b, c, d, m):
        self.add([a, b, c, d], [(0, 1, 2, 3)], m)

    def build(self):
        me = bpy.data.meshes.new(self.name)
        me.from_pydata(self.v, [], self.f)
        for s in self.slots:
            me.materials.append(self.M[s] if isinstance(s, str) else s)
        me.polygons.foreach_set('material_index', self.fm)
        me.polygons.foreach_set('use_smooth', self.smooth)
        me.update()
        o = bpy.data.objects.new(self.name, me)
        bpy.context.scene.collection.objects.link(o)
        return o
