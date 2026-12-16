"""Builds the other seven blocks of the metro line on the same kit as Akrivia.

  --district kit        the shared street kit: base, road, viaduct, station shell and street furniture
  --district <id>       one district's own parts: station signs, landmark, buildings, trees and traffic

The web page loads the kit once, clones it under every district and adds each district's own model.
A render (--render) always shows the kit and the district together.

  python build_district.py -- --district coforge --render out.png --shot hero
  python build_district.py -- --district coforge --glb coforge.glb
"""
import math
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from build_block import *  # noqa: E402,F401  (materials, helpers and the shared builders)
import build_block as bb  # noqa: E402

# ---------------------------------------------------------------- extra materials
X = {
    'gold': mat('gold', '#d9b14a', 0.22, 1.0),
    'water': mat('water', '#4f9fc4', 0.04, 0.1),
    'dome': mat('dome', '#d6d3df', 0.28, 0.85),
    'paper': mat('paper', '#f7f4ec', 0.7),
    'canvasRed': mat('canvasRed', '#d8452b', 0.8),
    'canvasTeal': mat('canvasTeal', '#178f84', 0.8),
    'canvasSun': mat('canvasSun', '#f2b632', 0.8),
    'canvasPlum': mat('canvasPlum', '#6e4bb8', 0.8),
    'canvasCream': mat('canvasCream', '#f6eedc', 0.8),
    'flowerA': mat('flowerA', '#e8577a', 0.7),
    'flowerB': mat('flowerB', '#f4c542', 0.7),
    'flowerC': mat('flowerC', '#f6f1e7', 0.7),
    'soil': mat('soil', '#5a3f2c', 0.95),
    'redCross': mat('redCross', '#e23a2e', 0.4, emit=0.6),
    'screen': mat('screen', '#1b2c38', 0.15, emit=0.0),
    'brickRed': pbr('brickRed', 'brick_wall_02', 2.2, tint=(1.1, 0.95, 0.9)),
    'contRed': pbr('contRed', 'corrugated_iron_02', 1.2, tint=(0.85, 0.24, 0.16), mono=True),
    'contBlue': pbr('contBlue', 'corrugated_iron_02', 1.2, tint=(0.2, 0.38, 0.62), mono=True),
    'contSun': pbr('contSun', 'corrugated_iron_02', 1.2, tint=(0.95, 0.68, 0.18), mono=True),
    'contTeal': pbr('contTeal', 'corrugated_iron_02', 1.2, tint=(0.08, 0.55, 0.5), mono=True),
    'contPlum': pbr('contPlum', 'corrugated_iron_02', 1.2, tint=(0.45, 0.3, 0.7), mono=True),
    'roofGrey': pbr('roofGrey', 'corrugated_iron_02', 1.8, tint=(0.7, 0.72, 0.74), mono=True),
}
M.update(X)

FRONT_Y = -16.5  # the strip between the sidewalk and the hedge, where clickable stalls and benches stand


def a_args(ap):
    ap.add_argument('--district', required=True)


# ---------------------------------------------------------------- shared pieces
def kit_groups(signs=None):
    return {
        'Base': build_base(yard=False) + build_road(),
        'Viaduct': build_viaduct(),
        'Station': build_station(signs=signs, canopy=False),
        'Street': street_furniture(),
    }


def traffic(spec):
    """spec: list of (kind, x) on the road; kinds: car colour name, 'auto', 'parked'.
    Only parked cars are modelled now: the page drives its own cars round the ring road, so cars
    and rickshaws standing in the lanes are left out unless STATIC_TRAFFIC=1 (for still renders)."""
    objs = []
    moving = os.environ.get('STATIC_TRAFFIC') != '1'
    for kind, x in spec:
        if moving and kind != 'parked':
            if kind != 'auto':
                random.random()  # the draw the car would have used, so trees and the rest keep their places
            continue
        if kind == 'auto':
            objs += auto_rickshaw(x, -5.8 if x > 0 else -9.3)
        elif kind == 'parked':
            objs.append(place('covered_car', (x, -10.3, 0.42), 90, s=1.0, max_polys=2500))
        else:
            flip = random.random() < 0.5
            objs += car(x, -5.8 if flip else -9.3, M[kind], flip=flip)
    return objs


def trees(points, lo=1.1, hi=1.6):
    objs = []
    for (x, y) in points:
        objs += tree(x, y, random.uniform(lo, hi))
    return objs


def paving(x, y, w, d, material='pave'):
    return box((w, d, 0.1), (x, y, 0.35), M[material], name='paving')


def billboard(x, y, w, h, z0, frame='ink', posts=2):
    """A roadside hoarding: steel posts, a framed board, a catwalk and spot lamps. The picture itself is
    added by the page, flush with the front face at y - 0.26."""
    objs = []
    span = w * 0.8 / 2
    for dx in ((-span, span) if posts == 2 else (0,)):
        objs.append(box((0.5, 0.5, z0), (x + dx, y + 0.2, z0 / 2 + 0.3), M['steel'], bevel=0.05, name='bb_post'))
        objs.append(box((1.2, 1.2, 0.3), (x + dx, y + 0.2, 0.45), M['concreteDark'], name='bb_foot'))
    objs.append(box((w, 0.4, h), (x, y + 0.05, z0 + h / 2), M[frame], bevel=0.06, name='bb_board'))
    objs.append(box((w + 0.3, 0.2, 0.25), (x, y - 0.12, z0 + h + 0.12), M[frame], name='bb_cap'))
    objs.append(box((w, 0.9, 0.08), (x, y - 0.6, z0 - 0.2), M['steel'], name='bb_catwalk'))
    objs.append(box((w, 0.04, 0.4), (x, y - 1.05, z0 + 0.05), M['steel'], name='bb_rail'))
    for i in range(3):
        lx = x - w / 3 + i * w / 3
        objs.append(box((0.08, 1.2, 0.08), (lx, y - 0.8, z0 - 0.1), M['ink'], name='bb_lamp_arm'))
        objs.append(box((0.5, 0.3, 0.2), (lx, y - 1.35, z0 + 0.05), M['lamp'], bevel=0.04, name='bb_lamp'))
    return objs


def bench_plaque(x, y, colour):
    """A park bench with a tall plaque board behind it (the page writes the review on the board)."""
    objs = [place('painted_wooden_bench', (x, y, 0.4), 0, s=1.9)]
    for dx in (-2.0, 2.0):
        objs.append(box((0.14, 0.14, 3.4), (x + dx, y + 1.25, 2.0), M['ink'], name='plaque_post'))
    objs.append(box((4.6, 0.15, 1.5), (x, y + 1.2, 3.4), M[colour], bevel=0.05, name='plaque'))
    objs.append(box((1.6, 1.2, 0.08), (x, y - 0.2, 0.42), M['gravel'], name='bench_pad'))
    return objs


def flower_bed(x, y, w, d):
    objs = [box((w, d, 0.35), (x, y, 0.5), M['soil'], bevel=0.1, name='bed'),
            box((w + 0.3, d + 0.3, 0.3), (x, y, 0.45), M['concrete'], bevel=0.05, name='bed_edge')]
    for i in range(int(w * d * 1.6)):
        fx, fy = x + random.uniform(-w / 2 + 0.3, w / 2 - 0.3), y + random.uniform(-d / 2 + 0.3, d / 2 - 0.3)
        m = random.choice((M['flowerA'], M['flowerB'], M['flowerC'], M['leaf2']))
        objs.append(sphere(random.uniform(0.16, 0.26), (fx, fy, 0.75), m, scale=(1, 1, 0.7), name='flower'))
    return objs


# ---------------------------------------------------------------- 00 Entrance: welcome plaza
def entrance():
    o = []
    # the portrait hoarding (the page puts the photo, name and role on its face)
    o += billboard(12, 15.0, 15, 9, 7.5, frame='sun')
    o.append(paving(12, 13.5, 22, 9))
    o += flower_bed(5, 10.5, 5, 1.6) + flower_bed(19, 10.5, 5, 1.6)
    # a welcome arch over the station plaza on the front sidewalk side
    for dx in (-5.2, 5.2):
        o.append(box((0.7, 0.7, 5.2), (-6 + dx, -16.0, 2.9), M['sun'], bevel=0.08, name='arch_post'))
    o.append(box((11.2, 0.6, 1.3), (-6, -16.0, 5.9), M['sun'], bevel=0.1, name='arch_beam'))
    o.append(text('WELCOME', (-6, -16.32, 5.9), 0.8, M['ink'], name='arch_text'))
    o.append(paving(-6, -17.5, 12, 4))
    # bus shelter on the sidewalk
    o.append(box((4.2, 1.6, 0.15), (20, -14.3, 3.0), M['tomato'], bevel=0.04, name='shelter_roof'))
    for dx in (-1.9, 1.9):
        o.append(box((0.12, 0.12, 2.6), (20 + dx, -13.7, 1.7), M['steel'], name='shelter_post'))
    o.append(box((4.0, 0.05, 2.1), (20, -13.6, 1.6), M['glass'], name='shelter_back'))
    o.append(box((3.0, 0.5, 0.1), (20, -13.9, 0.95), M['wood'], name='shelter_seat'))
    # neighbourhood: two apartment blocks and a corner shop
    o += apartment(-24.0, 16.0, 7.0, 5.5, 5, M['plasterDeep'], M['sun'], 'BAKERY', fire_escape=True)
    o += apartment(-14.5, 17.0, 6.5, 5.0, 3, M['plaster'], M['tomato'], 'PHOTO STUDIO')
    o += trees([(-30, 10), (-28, 20), (-18, 11), (-8, 15), (-6, 20), (26, 20), (29, 9), (30.5, 15),
                (-26, -18.0), (-15, -18.0), (4, -18.1), (14, -18.2), (27, -18.0)])
    o += traffic([('tomato', -18), ('auto', 4), ('teal', 16), ('parked', 27)])
    return o


# ---------------------------------------------------------------- 02 Coforge: print works and container yard
def coforge():
    o = []
    # PDF PRESS: brick print works with a saw-tooth roof, a chimney and stacked paper rolls
    cx, cy, w, d, h = -14.0, 16.0, 16.0, 9.0, 6.5
    o.append(box((w, d, h), (cx, cy, h / 2 + 0.3), M['brickRed'], bevel=0.1, name='press_walls'))
    o.append(box((w + 0.4, d + 0.4, 0.4), (cx, cy, 0.5), M['concreteDark'], name='press_plinth'))
    for i in range(4):
        o.append(sawtooth(cx - w / 2 + i * w / 4, w / 4, cy, d + 0.4, h + 0.3, 1.8))
    fy = cy - d / 2 - 0.02
    for dx in (-4.5, 4.5):
        o.append(box((3.6, 0.1, 3.6), (cx + dx, fy, 2.1), M['concreteDark'], name='door_frame'))
        o.append(place('rollershutter_door', (cx + dx, fy - 0.05, 0.3), 0, s=3.2 / (3.08 * U)))
    for dx in (-6.5, -1.6, 1.6, 6.5):
        o.append(box((1.3, 0.1, 1.2), (cx + dx, fy, 4.7), M['glassLit'], name='press_window'))
    o.append(box((9, 0.3, 1.4), (cx, fy - 0.1, h + 0.5), M['ink'], bevel=0.08, name='press_sign'))
    o.append(text('PDF PRESS', (cx, fy - 0.27, h + 0.5), 0.85, M['sun'], name='press_sign_text'))
    o.append(cyl(0.6, 5.5, (cx - 5.5, cy + 2.8, h + 3.0), M['brickRed'], verts=20, name='chimney'))
    o.append(cyl(0.7, 0.4, (cx - 5.5, cy + 2.8, h + 5.8), M['concreteDark'], verts=20, name='chimney_cap'))
    o.append(paving(cx, 9.2, w + 4, 4.0))
    for k in range(5):  # paper rolls on pallets in the yard
        px = cx - 6 + k * 3.0
        o.append(box((1.6, 1.2, 0.18), (px, 8.6, 0.5), M['wood'], name='pallet'))
        for lv in range(1 + k % 2):
            o.append(cyl(0.55, 1.1, (px, 8.6, 1.15 + lv * 1.12), M['paper'], verts=24, bevel=0.04, name='paper_roll'))
            o.append(cyl(0.16, 1.12, (px, 8.6, 1.15 + lv * 1.12), M['kraftDark'], verts=12, name='roll_core'))
    # container yard: Fargate tasks as shipping containers under a gantry crane
    cols = ['contRed', 'contBlue', 'contSun', 'contTeal', 'contPlum']
    yard = []
    for i in range(14):
        col, row, lvl = i % 4, (i // 4) % 2, i // 8
        x, y = 7.0 + col * 5.6, 12.0 + row * 2.8
        yard.append(box((5.0, 2.3, 2.3), (x, y, 0.4 + 1.15 + lvl * 2.32), M[cols[i % 5]], bevel=0.04, name='container'))
        yard.append(box((0.06, 2.1, 2.1), (x - 2.52, y, 0.4 + 1.15 + lvl * 2.32), M['steel'], name='container_doors'))
    o += yard
    o.append(paving(15.5, 14.5, 26, 11, 'asphalt'))
    gx0, gx1, gy0, gy1, gh = 3.0, 28.0, 9.0, 19.5, 11.0
    for gx in (gx0, gx1):
        for gy in (gy0, gy1):
            o.append(box((0.7, 0.7, gh), (gx, gy, gh / 2 + 0.4), M['sun'], bevel=0.06, name='gantry_leg'))
            o.append(box((1.4, 1.2, 0.7), (gx, gy, 0.75), M['ink'], bevel=0.1, name='gantry_bogie'))
        o.append(box((0.6, gy1 - gy0, 0.8), (gx, (gy0 + gy1) / 2, gh + 0.4), M['sun'], name='gantry_sill'))
        o.append(box((0.4, gy1 - gy0 - 1, 0.4), (gx, (gy0 + gy1) / 2, 3.0), M['sun'], name='gantry_tie'))
    for gy in (gy0 + 1.0, gy1 - 1.0):
        o.append(box((gx1 - gx0 + 1, 0.8, 1.2), ((gx0 + gx1) / 2, gy, gh + 1.2), M['sun'], bevel=0.05, name='gantry_girder'))
    tx = 18.6
    o.append(box((2.6, gy1 - gy0 - 0.5, 1.0), (tx, (gy0 + gy1) / 2, gh + 2.3), M['ink'], bevel=0.08, name='trolley'))
    o.append(box((1.8, 2.0, 1.6), (tx, gy0 + 1.2, gh - 0.4), M['cream'], bevel=0.08, name='crane_cab'))
    o.append(box((1.6, 0.06, 0.9), (tx, gy0 + 0.17, gh - 0.3), M['glass'], name='cab_window'))
    for dy in (-0.8, 0.8):
        o.append(cyl(0.04, 5.0, (tx, 14.2 + dy, gh - 1.2), M['rail'], verts=6, name='hoist_rope'))
    o.append(box((5.2, 2.4, 0.4), (tx, 14.2, gh - 3.9), M['sun'], name='spreader'))
    o.append(box((5.0, 2.3, 2.3), (tx, 14.2, gh - 5.3), M['contTeal'], bevel=0.04, name='container_lifted'))
    o += apartment(-27.5, 12.5, 6.0, 5.0, 4, M['plaster'], M['sun'], 'XEROX')
    o += trees([(-30, 19), (-27, 20.5), (-5, 20), (-4, 9), (31, 21), (30.5, 6),
                (-27, -18.0), (-12, -18.2), (6, -18.0), (20, -18.1), (29, -18.0)])
    o += traffic([('sun', -22), ('plum', -6), ('auto', 12), ('parked', 24)])
    return o


# ---------------------------------------------------------------- 03 AI Lab: health centre and demo-day hoardings
def ailab():
    o = []
    cx, cy, w, d, h = -14.0, 16.0, 18.0, 9.0, 7.6
    o.append(box((w, d, h), (cx, cy, h / 2 + 0.3), M['plaster'], bevel=0.08, name='hc_walls'))
    o.append(box((w + 0.3, d + 0.3, 0.9), (cx, cy, 5.6), M['teal'], bevel=0.05, name='hc_band'))
    o.append(box((w + 0.5, d + 0.5, 0.35), (cx, cy, h + 0.45), M['concreteDark'], name='hc_roof_edge'))
    fy = cy - d / 2
    for row, z in enumerate((3.4, 6.7)):
        for i in range(7):
            o.append(box((1.7, 0.08, 1.4 if row == 0 else 0.9), (cx - 7.8 + i * 2.6, fy - 0.02, z), M['glassLit'] if (i + row) % 3 == 0 else M['glass'], name='hc_window'))
    o.append(box((4.0, 0.1, 2.6), (cx, fy - 0.03, 1.6), M['glassLit'], name='hc_door'))
    o.append(box((6.0, 2.6, 0.3), (cx, fy - 1.3, 3.25), M['white'], bevel=0.05, name='hc_canopy'))
    for dx in (-2.7, 2.7):
        o.append(cyl(0.1, 2.9, (cx + dx, fy - 2.4, 1.75), M['steel'], verts=10, name='hc_canopy_post'))
    o.append(box((12, 0.2, 0.9), (cx, fy - 0.15, 4.4), M['white'], bevel=0.04, name='hc_sign'))
    o.append(text('GOVT HEALTH CONNECT', (cx, fy - 0.28, 4.4), 0.55, M['teal'], name='hc_sign_text'))
    # red cross on a roof frame
    o.append(box((3.0, 0.3, 3.0), (cx + 5, fy + 0.5, h + 2.2), M['white'], bevel=0.05, name='cross_board'))
    o.append(box((0.8, 0.12, 2.4), (cx + 5, fy + 0.3, h + 2.2), M['redCross'], name='cross_v'))
    o.append(box((2.4, 0.12, 0.8), (cx + 5, fy + 0.3, h + 2.2), M['redCross'], name='cross_h'))
    o.append(paving(cx, 9.6, w, 4.5))
    # ambulance in the bay
    ax, ay = cx - 6.0, 9.4
    amb = [box((4.2, 1.9, 1.9), (ax, ay, 1.55), M['white'], bevel=0.12, name='amb_body'),
           box((1.2, 1.8, 1.1), (ax + 2.5, ay, 1.1), M['white'], bevel=0.2, name='amb_nose'),
           box((0.06, 1.6, 0.7), (ax + 2.6, ay, 1.75), M['glass'], name='amb_screen'),
           box((4.22, 1.92, 0.25), (ax, ay, 1.4), M['redCross'], name='amb_stripe'),
           box((0.7, 0.4, 0.2), (ax + 1.6, ay, 2.6), M['tomato'], name='amb_light')]
    for dx in (-1.3, 2.3):
        for dy in (-0.92, 0.92):
            amb.append(cyl(0.38, 0.26, (ax + dx, ay + dy, 0.78), M['rubber'], verts=16, rot=(math.radians(90), 0, 0), name='tyre'))
    o += bb._scaled(amb, (ax, ay, 0.4), 0.75)
    # three Demo Day hoardings for the team photos (photos added by the page)
    for i in range(3):
        o += billboard(6 + i * 8, 15.0, 7.0, 5.4, 6.7, frame='ink', posts=1)
    o.append(paving(14, 12.5, 26, 4))
    # the runner-up trophy on a plinth on the front strip
    tx, ty = 16.0, FRONT_Y
    o.append(box((3.0, 3.0, 1.2), (tx, ty, 1.0), M['ink'], bevel=0.08, name='trophy_plinth'))
    o.append(box((3.4, 3.4, 0.3), (tx, ty, 0.5), M['concrete'], name='trophy_step'))
    o.append(cyl(0.35, 0.6, (tx, ty, 1.9), M['gold'], verts=24, name='trophy_stem'))
    o.append(cone(0.5, 1.05, 1.5, (tx, ty, 2.95), M['gold'], verts=32, name='trophy_cup'))
    o.append(cyl(0.9, 0.18, (tx, ty, 1.68), M['gold'], verts=32, name='trophy_base'))
    for s in (-1, 1):
        o.append(cyl(0.38, 0.1, (tx + s * 1.05, ty, 3.0), M['gold'], verts=20, rot=(math.radians(90), 0, 0), name='trophy_handle'))
    o.append(text('2nd IN INDIA', (tx, ty - 1.53, 1.0), 0.42, M['sun'], name='trophy_text'))
    o.append(paving(tx, ty, 6, 5))
    o += trees([(-30, 19), (-28, 9), (-3, 20), (-2, 10), (30, 20), (31, 9),
                (-27, -18.0), (-14, -18.2), (2, -18.0), (26, -18.1)])
    o += traffic([('teal', -24), ('auto', -10), ('tomato', 8), ('parked', 26)])
    return o


# ---------------------------------------------------------------- 04 Moonlight: the observatory
def moonlight():
    o = []
    ox, oy = -21.0, 14.0
    o.append(cyl(5.2, 0.6, (ox, oy, 0.6), M['concreteDark'], verts=64, name='obs_plinth'))
    o.append(cyl(4.6, 5.4, (ox, oy, 3.6), M['plaster'], verts=64, name='obs_drum'))
    o.append(cyl(4.85, 0.35, (ox, oy, 6.3), M['plum'], verts=64, name='obs_ring'))
    dome = sphere(4.7, (ox, oy, 6.4), M['dome'], name='obs_dome')
    cut = box((12, 12, 6), (ox, oy, 6.4 - 3.0), name='dome_cut')
    bm = dome.modifiers.new('half', 'BOOLEAN')
    bm.operation, bm.object = 'DIFFERENCE', cut
    o.append(dome)
    bpy.context.view_layer.objects.active = dome
    bpy.ops.object.modifier_apply(modifier=bm.name)
    bpy.data.objects.remove(cut, do_unlink=True)
    # the slit, opened toward the viewer, and the telescope poking out of it
    o.append(box((1.6, 4.0, 4.4), (ox, oy - 2.6, 8.6), M['ink'], rot=(math.radians(-38), 0, 0), name='dome_slit'))
    o.append(cyl(0.55, 5.5, (ox, oy - 2.4, 9.3), M['white'], verts=24, rot=(math.radians(-55), 0, 0), name='telescope'))
    o.append(cyl(0.7, 0.5, (ox, oy - 4.6, 10.85), M['ink'], verts=24, rot=(math.radians(-55), 0, 0), name='telescope_hood'))
    o.append(box((2.2, 0.12, 2.6), (ox, oy - 4.62, 1.6), M['glassLit'], name='obs_door'))
    o.append(box((6.4, 0.3, 1.2), (ox, oy - 4.75, 4.2), M['plum'], bevel=0.06, name='obs_sign'))
    o.append(text('moonlight', (ox, oy - 4.92, 4.2), 0.7, M['white'], name='obs_sign_text'))
    for i in range(4):  # steps up to the door
        o.append(box((3.2, 0.6, 0.2), (ox, oy - 5.0 - i * 0.6, 0.85 - i * 0.18), M['concrete'], name='obs_step'))
    o.append(paving(ox, 8.8, 14, 5))
    # a small refractor telescope and a star chart on the lawn for visitors
    o.append(cyl(0.06, 1.6, (ox - 6, 8.4, 1.1), M['ink'], verts=8, name='tripod'))
    o.append(cyl(0.18, 1.4, (ox - 6, 8.4, 2.0), M['white'], verts=16, rot=(math.radians(-60), 0, 0), name='scope'))
    o.append(box((2.4, 0.15, 1.6), (ox + 6.5, 8.6, 1.8), M['plum'], bevel=0.04, name='chart'))
    o.append(box((0.1, 0.1, 1.4), (ox + 6.5, 8.75, 0.95), M['ink'], name='chart_post'))
    o += apartment(-8.0, 17.5, 6.0, 5.0, 4, M['plasterDeep'], M['teal'], 'BOOKS')
    o += apartment(14.0, 16.0, 7.0, 5.5, 6, M['plaster'], M['plum'], 'NIGHT CAFE', fire_escape=True)
    o += apartment(24.0, 17.0, 6.0, 5.0, 3, M['plaster'], M['sun'], 'OPTICIAN')
    o += trees([(-30, 20), (-30, 7), (-1, 19), (2, 9), (30, 9), (-26, -18.0), (-10, -18.1), (8, -18.2), (24, -18.0)])
    o += traffic([('plum', -20), ('sun', 2), ('auto', 18), ('parked', -26)])
    return o


# ---------------------------------------------------------------- 05 Stack: the bazaar
STALLS = [-27 + i * 7.6 for i in range(8)]


def stall(x, y, canvas):
    o = [box((5.6, 2.4, 1.3), (x, y, 1.05), M['wood'], bevel=0.06, name='stall_counter'),
         box((5.8, 2.6, 0.12), (x, y, 1.74), M['woodDark'], name='stall_top')]
    for dx in (-2.6, 2.6):
        for dy in (-1.0, 1.0):
            o.append(box((0.16, 0.16, 3.6 if dy > 0 else 3.0), (x + dx, y + dy, (2.1 if dy > 0 else 1.8)), M['ink'], name='stall_pole'))
    # striped awning, sloping toward the shopper
    for k in range(6):
        m = M[canvas] if k % 2 == 0 else M['canvasCream']
        o.append(box((1.0, 3.4, 0.08), (x - 2.5 + k * 1.0, y - 0.1, 3.55), m, rot=(math.radians(-14), 0, 0), name='awning'))
    o.append(box((6.0, 0.06, 0.4), (x, y - 1.75, 3.0), M[canvas], name='awning_valance'))
    # the sign board at the back (the page writes the category on it)
    o.append(box((5.0, 0.12, 1.2), (x, y + 1.1, 4.6), M['cream'], bevel=0.04, name='stall_sign'))
    # produce: crates of fruit and sacks along the counter
    for k, dx in enumerate((-1.8, -0.6, 0.6, 1.8)):
        o.append(place('plastic_crate_01', (x + dx, y - 0.4, 1.8), random.uniform(-6, 6), s=1.4, max_polys=400))
        fm = random.choice((M['tomato'], M['sun'], M['leaf2'], M['plum'], M['sunDeep']))
        for f in range(5):
            o.append(sphere(0.17, (x + dx + random.uniform(-0.25, 0.25), y - 0.4 + random.uniform(-0.2, 0.2), 2.25), fm, name='fruit'))
    for dx in (-2.2, 2.2):
        o.append(cyl(0.45, 0.9, (x + dx, y - 1.8, 0.85), M['kraft'], verts=12, bevel=0.15, name='sack'))
    return o


def stack():
    o = []
    canvases = ['canvasRed', 'canvasTeal', 'canvasSun', 'canvasPlum']
    for i, x in enumerate(STALLS):
        o += stall(x, FRONT_Y, canvases[i % 4])
    o.append(paving(0, FRONT_Y, 62, 5.0, 'gravel'))
    # the covered market hall behind the line
    cx, cy, w, d = -16.0, 15.5, 24.0, 9.0
    for i in range(7):
        for gy in (cy - d / 2, cy + d / 2):
            o.append(box((0.35, 0.35, 5.0), (cx - w / 2 + i * w / 6, gy, 2.8), M['teal'], name='hall_col'))
    for s in (-1, 1):
        o.append(box((w + 1, d / 2 + 0.6, 0.2), (cx, cy + s * d / 4, 6.3), M['roofTeal'], rot=(math.radians(-16 * s), 0, 0), name='hall_roof'))
    o.append(box((w + 1, 0.4, 0.4), (cx, cy, 7.05), M['teal'], name='hall_ridge'))
    o.append(box((10, 0.3, 1.4), (cx, cy - d / 2 - 0.3, 5.6), M['teal'], bevel=0.06, name='hall_sign'))
    o.append(text('TECH BAZAAR', (cx, cy - d / 2 - 0.48, 5.6), 0.85, M['white'], name='hall_sign_text'))
    o.append(paving(cx, cy, w + 2, d + 2))
    for i in range(10):  # stalls inside the hall
        x = cx - w / 2 + 2 + (i % 5) * 5.0
        y = cy - 2 + (i // 5) * 4.0
        o.append(box((3.0, 1.6, 1.1), (x, y, 0.95), M['wood'], bevel=0.05, name='hall_counter'))
        o.append(box((3.0, 1.6, 0.06), (x, y, 1.53), M[canvases[i % 4]], name='hall_cloth'))
        for k in range(3):
            o.append(place('cardboard_box_01', (x - 0.9 + k * 0.9, y, 1.56), random.uniform(0, 30), s=2.0, max_polys=300))
    o += apartment(4.0, 17.5, 6.0, 5.0, 6, M['plaster'], M['tomato'], 'MOBILES')
    o += apartment(14.0, 16.0, 7.0, 5.5, 5, M['plasterDeep'], M['teal'], 'SWEETS', fire_escape=True)
    o += trees([(-30, 7.5), (-2, 9), (24, 18), (29, 9), (30.5, 20)])
    o += traffic([('sun', -16), ('auto', -2), ('auto', 14), ('teal', 24)])
    return o


# ---------------------------------------------------------------- 06 Reviews: the park
BENCHES = [-21 + i * 13 for i in range(4)]


def reviews():
    o = []
    for x in BENCHES:
        o += bench_plaque(x, FRONT_Y, 'plum')
    o.append(paving(0, FRONT_Y - 0.4, 62, 3.0, 'gravel'))
    # the park behind the line: lawns, a fountain, a bandstand, paths and flower beds
    fx, fy = 2.0, 15.0
    o.append(cyl(5.0, 0.9, (fx, fy, 0.75), M['concrete'], verts=64, bevel=0.1, name='fountain_rim'))
    o.append(cyl(4.5, 0.1, (fx, fy, 1.1), M['water'], verts=64, name='fountain_water'))
    o.append(cyl(0.8, 2.6, (fx, fy, 2.3), M['concrete'], verts=24, name='fountain_column'))
    o.append(cyl(2.0, 0.35, (fx, fy, 3.5), M['concrete'], verts=40, bevel=0.08, name='fountain_bowl'))
    o.append(cyl(1.7, 0.08, (fx, fy, 3.66), M['water'], verts=40, name='fountain_bowl_water'))
    o.append(cyl(0.35, 1.4, (fx, fy, 4.3), M['concrete'], verts=16, name='fountain_top'))
    o.append(sphere(0.45, (fx, fy, 5.1), M['water'], name='fountain_jet'))
    o.append(cyl(6.5, 0.1, (fx, fy, 0.36), M['pave'], verts=64, name='fountain_plaza'))
    o.append(paving(fx, 8.8, 3.0, 7.0))
    o.append(paving(fx - 13, fy, 20, 2.6))
    o.append(paving(fx + 14, fy, 20, 2.6))
    # bandstand
    bx, by = -18.0, 14.5
    o.append(cyl(4.0, 0.9, (bx, by, 0.75), M['concrete'], verts=8, name='band_floor'))
    for i in range(8):
        a = i * math.pi / 4
        o.append(cyl(0.14, 3.6, (bx + 3.5 * math.cos(a), by + 3.5 * math.sin(a), 3.0), M['white'], verts=10, name='band_col'))
    o.append(cone(4.4, 0.3, 2.2, (bx, by, 5.9), M['plum'], verts=8, name='band_roof'))
    o.append(sphere(0.35, (bx, by, 7.1), M['gold'], name='band_finial'))
    o += flower_bed(-6, 10, 5, 1.8) + flower_bed(10, 10, 5, 1.8) + flower_bed(22, 15, 3, 3)
    for x in (-10, 14):
        o.append(place('street_lamp_01', (x, 12.4, 0.4), 90, s=2.0, max_polys=1500))
    o += trees([(-29, 9), (-28, 19), (-24, 21), (-10, 20), (-8, 7.5), (12, 20), (14, 8), (26, 9), (29, 19), (24, 21),
                (-30, -18.6), (30, -18.6)], 1.3, 1.9)
    o += traffic([('plum', -20), ('teal', 0), ('auto', 20)])
    return o


# ---------------------------------------------------------------- 07 Checkout: the terminus
COUNTERS = [-15 + i * 10 for i in range(4)]


def checkout():
    o = []
    # HIRE ME JUNCTION: a terminus hall with arched windows and a clock tower
    cx, cy, w, d, h = -13.0, 16.0, 26.0, 8.0, 8.5
    o.append(box((w, d, h), (cx, cy, h / 2 + 0.3), M['brickRed'], bevel=0.1, name='term_walls'))
    o.append(box((w + 0.4, d + 0.4, 1.0), (cx, cy, h + 0.6), M['cream'], bevel=0.06, name='term_cornice'))
    o.append(box((w + 0.6, d + 0.6, 0.5), (cx, cy, h + 1.35), M['tomato'], bevel=0.06, name='term_roof_band'))
    fy = cy - d / 2
    for i in range(6):
        x = cx - 10 + i * 4
        o.append(box((2.2, 0.1, 3.6), (x, fy - 0.03, 3.4), M['glassLit'] if i in (2, 3) else M['glass'], name='term_window'))
        o.append(cyl(1.1, 0.12, (x, fy - 0.03, 5.2), M['glassLit'] if i in (2, 3) else M['glass'], verts=24, rot=(math.radians(90), 0, 0), name='term_arch'))
        o.append(box((2.6, 0.25, 0.2), (x, fy - 0.12, 1.5), M['cream'], name='term_sill'))
    o.append(box((16, 0.3, 1.4), (cx, fy - 0.2, 7.3), M['tomato'], bevel=0.06, name='term_sign'))
    o.append(text('HIRE ME JUNCTION', (cx, fy - 0.38, 7.3), 0.9, M['white'], name='term_sign_text'))
    tx = cx - 11.0
    o.append(box((4.0, 4.0, 6.0), (tx, cy, h + 4.0), M['brickRed'], bevel=0.08, name='tower'))
    o.append(cone(3.2, 0.2, 3.0, (tx, cy, h + 8.5), M['tomato'], verts=4, name='tower_roof'))
    o.append(cyl(1.3, 0.15, (tx, cy - 2.05, h + 4.6), M['cream'], verts=40, rot=(math.radians(90), 0, 0), name='clock_face'))
    o.append(box((0.12, 0.05, 1.0), (tx, cy - 2.15, h + 4.95), M['ink'], name='clock_hand'))
    o.append(box((0.7, 0.05, 0.12), (tx + 0.3, cy - 2.15, h + 4.6), M['ink'], name='clock_hand'))
    o.append(paving(cx, 10.0, w + 2, 4.0))
    # ticket counters on the front strip, one per way to reach me
    for x, label in zip(COUNTERS, ('EMAIL', 'LINKEDIN', 'RESUME', 'GITHUB')):
        y = FRONT_Y
        o.append(box((6.0, 2.4, 3.0), (x, y, 1.8), M['cream'], bevel=0.06, name='kiosk'))
        o.append(box((5.0, 0.1, 1.4), (x, y - 1.22, 2.4), M['glassLit'], name='kiosk_window'))
        o.append(box((5.6, 0.7, 0.12), (x, y - 1.5, 1.6), M['woodDark'], name='kiosk_ledge'))
        o.append(box((6.4, 2.8, 1.2), (x, y, 3.9), M['tomato'], bevel=0.08, name='kiosk_roof'))
        o.append(text(label, (x, y - 1.42, 3.9), 0.62, M['white'], name='kiosk_text'))
        o.append(box((6.6, 3.0, 0.3), (x, y, 0.5), M['concreteDark'], name='kiosk_plinth'))
    o.append(paving(0, FRONT_Y, 40, 5.0))
    o += apartment(10.0, 17.0, 6.0, 5.0, 4, M['plasterDeep'], M['tomato'], 'COURIER')
    o += apartment(20.0, 16.5, 6.5, 5.0, 5, M['plaster'], M['sun'], 'TICKETS', fire_escape=True)
    o += trees([(-30, 7.5), (2, 20), (28, 21), (30, 9), (-28, -18.0), (26, -18.0)])
    o += traffic([('tomato', -24), ('auto', -6), ('sun', 10), ('parked', 26)])
    return o


# Each station's own roof: (style, roof material, fascia material, entrance tower roof)
CANOPIES = {
    'entrance': ('vault', 'sun', 'sunDeep', 'sun'),
    'coforge': ('tilt', 'roofGrey', 'ink', 'roofGrey'),
    'ailab': ('gable', 'tomato', 'white', 'tomato'),
    'moonlight': ('vault', 'plum', 'ink', 'plum'),
    'stack': ('tilt', 'roofTeal', 'teal', 'roofTeal'),
    'reviews': ('gable', 'wood', 'woodDark', 'roofTeal'),
    'checkout': ('vault', 'tomato', 'cream', 'tomato'),
}

DISTRICTS = {
    'entrance': ('00', 'ENTRANCE', 'sun', entrance),
    'coforge': ('02', 'COFORGE', 'sun', coforge),
    'ailab': ('03', 'AI LAB', 'tomato', ailab),
    'moonlight': ('04', 'MOONLIGHT', 'plum', moonlight),
    'stack': ('05', 'STACK', 'teal', stack),
    'reviews': ('06', 'REVIEWS', 'plum', reviews),
    'checkout': ('07', 'CHECKOUT', 'tomato', checkout),
}

SHOTS = {
    'hero': ((-46, -58, 58), (1, 3, 1.5), 40, None),
    'back': ((-20, -30, 26), (2, 14, 4.0), 32, None),
    'front': ((-8, -40, 12), (0, -16, 2.5), 34, None),
}


def main():
    a = parse_args(a_args)
    name = a.district
    if name == 'kit':
        groups = kit_groups()
        return finish(groups, a, SHOTS)
    no, label, colour, fn = DISTRICTS[name]
    groups = {'Signs': station_signs(no, label, colour) + station_canopy(*CANOPIES[name]), 'Landmark': fn()}
    if a.render:  # a render shows the district on its kit
        groups.update(kit_groups())
    finish(groups, a, SHOTS)


if __name__ == '__main__':
    main()
