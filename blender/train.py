"""The metro train: three aluminium cars with see-through windows, a furnished interior, plug doors,
bogies and roof equipment. Sizes follow a real metro car (22 m long, 2.9 m wide): one unit is about 1.9 m
along the train and 1.45 m across, so a car still fits the line's tight corners.

Heights are measured from the top of the rails; x runs along the train."""
import math

from parts import Parts

LEN, GAP = 11.6, 0.5          # car body length, and the gap the gangway fills
HW = 1.0                      # half the body's width
FLOOR, SILL, HEAD, CANT = 0.72, 1.22, 2.02, 2.28   # floor, window bottom, window top, where the roof starts
DOOR_X, DOOR_W, DOOR_TOP = (-3.7, 0.0, 3.7), 1.16, 2.14
BOGIE_X = 4.0
WINDOWS = [(-5.35, -4.55), (-2.85, -0.85), (0.85, 2.85), (4.55, 5.35)]
ROOF = [(1.0, CANT), (0.955, 2.42), (0.85, 2.52), (0.62, 2.595), (0.32, 2.63), (0.0, 2.64)]


def side_wall(p, s, x0, x1, windows):
    """One side of the body: a skin with real openings for the doors and windows."""
    y = s * HW
    holes = [(a, b, SILL, HEAD) for a, b in windows] + [(d - DOOR_W / 2, d + DOOR_W / 2, 0.68, DOOR_TOP) for d in DOOR_X]
    xs = sorted({x0, x1, *(v for h in holes for v in h[:2])})
    zs = [0.4, 0.6, 0.68, 0.9, 1.0, SILL, HEAD, DOOR_TOP, CANT]
    for a, b in zip(xs, xs[1:]):
        for c, d in zip(zs, zs[1:]):
            mx, mz = (a + b) / 2, (c + d) / 2
            if any(h[0] < mx < h[1] and h[2] < mz < h[3] for h in holes):
                continue
            m = 'liveryTeal' if d <= 0.6 else 'liveryAmber' if (c, d) == (0.9, 1.0) else 'trainDark' if (c, d) == (SILL, HEAD) else 'trainWhite'
            q = [(a, y, c), (b, y, c), (b, y, d), (a, y, d)]
            p.quad(*(q if s < 0 else q[::-1]), m)
    for a, b, c, d in holes:  # the depth of the wall round each opening
        i = s * (HW - 0.07)
        ring, back = [(a, c), (b, c), (b, d), (a, d)], []
        for k in range(4):
            (xa, za), (xb, zb) = ring[k], ring[(k + 1) % 4]
            q = [(xa, y, za), (xa, i, za), (xb, i, zb), (xb, y, zb)]
            p.quad(*(q if s < 0 else q[::-1]), 'rubber')
    for a, b in windows:
        p.box((b - a, 0.02, HEAD - SILL), ((a + b) / 2, s * (HW - 0.035), (SILL + HEAD) / 2), 'glass')


def doors(p, s):
    """Double plug doors: they stand just proud of the body, and slide along it to open."""
    lw = DOOR_W / 2 - 0.012
    zc, h = (0.7 + DOOR_TOP) / 2, DOOR_TOP - 0.7
    for d in DOOR_X:
        for e in (-1, 1):
            x, y = d + e * DOOR_W / 4, s * (HW + 0.012)
            p.box((lw, 0.03, 0.5), (x, y, 0.95), 'doorGrey')
            p.box((lw, 0.03, 0.12), (x, y, DOOR_TOP - 0.06), 'doorGrey')
            for k in (-1, 1):
                p.box((0.09, 0.03, h - 0.62), (x + k * (lw / 2 - 0.045), y, 1.61), 'doorGrey')
            p.box((lw - 0.16, 0.014, h - 0.6), (x, y, 1.61), 'glass')
        # the step plate, the door's rail above and its light
        p.box((DOOR_W + 0.1, 0.1, 0.03), (d, s * (HW + 0.03), 0.68), 'steel')
        p.box((DOOR_W * 2, 0.03, 0.045), (d, s * (HW + 0.012), DOOR_TOP + 0.03), 'steelDark')
        p.box((0.05, 0.03, 0.05), (d + DOOR_W / 2 + 0.12, s * (HW + 0.01), DOOR_TOP + 0.07), 'destLed')


def interior(p, x0, x1):
    p.span(x0, x1, -HW + 0.04, HW - 0.04, 0.6, FLOOR, 'cabinFloor')
    p.span(x0, x1, -HW + 0.06, HW - 0.06, 2.3, 2.33, 'cabin')
    for y in (-0.42, 0.42):
        p.span(x0 + 0.2, x1 - 0.2, y - 0.06, y + 0.06, 2.27, 2.3, 'cabinLight')
    for s in (-1, 1):
        for a, b in ((-2.95, -0.75), (0.75, 2.95), (-5.6, -4.45), (4.45, 5.6)):  # long benches under the windows
            p.span(a, b, s * 0.55, s * 0.93, 0.98, 1.05, 'seat')
            p.span(a, b, s * 0.87, s * 0.93, 1.05, 1.42, 'seat')
            p.span(a + 0.05, b - 0.05, s * 0.7, s * 0.9, FLOOR, 0.98, 'cabin')
            for x in (a - 0.02, b + 0.02):
                p.span(x - 0.02, x + 0.02, s * 0.55, s * 0.93, FLOOR, 1.6, 'cabinGlass')
        p.bar((x0 + 0.3, s * 0.5, 2.1), (x1 - 0.3, s * 0.5, 2.1), 0.035, 'steel', 6)
        for x in (-4.4, -3.0, -0.7, 0.7, 3.0, 4.4):
            p.bar((x, s * 0.5, FLOOR), (x, s * 0.5, 2.3), 0.035, 'steel', 6)
    for k in range(int((x1 - x0 - 1) / 0.42)):  # hanging straps
        x = x0 + 0.5 + k * 0.42
        for s in (-1, 1):
            p.box((0.05, 0.015, 0.2), (x, s * 0.5, 1.99), 'rubber')


def rider(p, x, y, seated, tone, turn=1):
    """A passenger, only ever seen through tinted glass."""
    z = FLOOR
    if seated:
        p.box((0.26, 0.42, 0.13), (x, y - turn * 0.1, 1.1), 'cloth0', 0.05)
        p.box((0.24, 0.11, 0.4), (x, y - turn * 0.3, 0.92), 'cloth0', 0.04)
        z = 0.62
    else:
        p.box((0.24, 0.17, 0.62), (x, y, z + 0.31), 'cloth0', 0.06)
    p.box((0.32, 0.2, 0.46), (x, y, z + 0.76 if not seated else 1.32), tone, 0.08)
    p.cyl(0.085, 0.2, (x, y, (z + 1.12) if not seated else 1.68), 'skin', 10)


def bogie(p, x):
    for y in (-0.62, 0.62):
        p.box((1.9, 0.12, 0.16), (x, y * 1.12, 0.4), 'steelDark', 0.03)
        p.box((0.5, 0.14, 0.2), (x, y * 1.12, 0.3), 'steelDark', 0.03)
        for w in (-0.62, 0.62):
            p.cyl(0.27, 0.09, (x + w, y * 0.88, 0.27), 'steel', 28, rot=(90, 0, 0))
            p.cyl(0.31, 0.03, (x + w, y * 0.8, 0.27), 'steel', 28, rot=(90, 0, 0))
            p.box((0.2, 0.12, 0.2), (x + w, y * 1.16, 0.27), 'steelDark', 0.03)      # axle box
            p.cyl(0.065, 0.14, (x + w, y * 1.16, 0.44), 'steel', 10)                 # its spring
        p.cyl(0.14, 0.16, (x, y * 0.9, 0.52), 'rubber', 16)                          # air spring
        p.bar((x - 0.4, y * 1.24, 0.34), (x + 0.4, y * 1.24, 0.46), 0.05, 'steel', 6)  # damper
    for w in (-0.62, 0.62):
        p.cyl(0.05, 1.1, (x + w, 0, 0.27), 'steel', 10, rot=(90, 0, 0))
        p.box((0.3, 0.42, 0.26), (x + w * 0.62, 0.12, 0.3), 'steelDark', 0.04)       # motor
    p.box((0.44, 1.2, 0.16), (x, 0, 0.43), 'steelDark', 0.03)


def underframe(p):
    p.span(-5.6, 5.6, -0.86, 0.86, 0.5, 0.6, 'steelDark')
    for x, w, m in ((-2.1, 1.3, 'steelDark'), (-0.6, 1.2, 'doorGrey'), (0.8, 1.0, 'steelDark'), (2.15, 1.2, 'doorGrey')):
        for s in (-1, 1):
            p.box((w, 0.42, 0.34), (x, s * 0.62, 0.33), m, 0.03)
            for k in range(4):
                p.box((w * 0.7, 0.012, 0.02), (x, s * 0.835, 0.23 + k * 0.06), 'rubber')
    for s in (-1, 1):
        p.bar((-3, s * 0.3, 0.42), (3, s * 0.3, 0.42), 0.05, 'steel', 6)


def roof(p, x0, x1, pantograph):
    prof = [(y, z) for y, z in ROOF] + [(-y, z) for y, z in ROOF[-2::-1]]
    p.grid([[(x, y, z) for y, z in prof] for x in (x0, x1)], 'trainWhite')
    for k in range(9):  # ribs along the roof
        y = -0.4 + k * 0.1
        p.span(x0 + 0.1, x1 - 0.1, y - 0.008, y + 0.008, 2.62, 2.65, 'trainWhite')
    for s in (-1, 1):  # rain gutter
        p.span(x0, x1, s * 0.985, s * 1.012, CANT, CANT + 0.03, 'steelDark')
    for x in ((-3.6, 3.6) if pantograph else (-2.9, 2.9)):  # air conditioners
        p.box((2.3, 1.36, 0.2), (x, 0, 2.7), 'doorGrey', 0.06)
        for e in (-0.6, 0.6):
            p.cyl(0.32, 0.03, (x + e, 0, 2.81), 'steelDark', 20)
            for a in range(4):
                p.box((0.6, 0.02, 0.02), (x + e, 0, 2.83), 'steel', rot=(0, 0, a * 45))
        for s in (-1, 1):
            for k in range(9):
                p.box((0.14, 0.01, 0.09), (x - 0.88 + k * 0.22, s * 0.685, 2.7), 'steelDark')
    if pantograph:
        for y in (-0.42, 0.42):
            for x in (-0.55, 0.55):
                p.cyl(0.05, 0.16, (x, y, 2.72), 'insulator', 10)
            p.bar((-0.6, y, 2.82), (0.6, y, 2.82), 0.05, 'steelDark', 6)
            p.bar((-0.5, y * 0.9, 2.85), (0.62, y * 0.55, 3.2), 0.05, 'steelDark', 6)
            p.bar((0.62, y * 0.55, 3.2), (-0.1, y * 0.8, 3.6), 0.04, 'steelDark', 6)
        p.bar((-0.55, -0.42, 2.82), (-0.55, 0.42, 2.82), 0.05, 'steelDark', 6)
        for x in (-0.18, -0.02):
            p.bar((x, -0.62, 3.62), (x, 0.62, 3.62), 0.05, 'steel', 6)


NOSE = 1.55


def nose(p, s, front):
    """The driving cab: a blunt, raked, rounded front with a wrap-round windscreen. s: +1 or -1 along x."""
    sect = [(1.0, 0.42), (1.0, 0.8), (1.0, 1.1), (1.0, 1.35), (1.0, 1.62), (1.0, 1.9), (1.0, 2.1)] + ROOF
    ring = sect + [(-y, z) for y, z in sect[-2::-1]]
    steps = [0, 0.12, 0.26, 0.4, 0.54, 0.66, 0.76, 0.84, 0.9, 0.95, 0.985, 1.0]
    zc = 1.32
    rows = []
    for t in steps:
        k = (1 - t ** 3.4) ** (1 / 2.4)
        row = []
        for y, z in ring:
            zz = zc + (z - zc) * (0.12 + 0.88 * k if z > zc else 0.3 + 0.7 * k)
            yy = y * (0.1 + 0.9 * k)
            row.append((s * (LEN / 2 + NOSE * t - 0.62 * t * max(0.0, zz - 1.15)), yy, zz))
        rows.append(row)

    def pick(i, j):
        y, z = (ring[j][0] + ring[j + 1][0]) / 2, (ring[j][1] + ring[j + 1][1]) / 2
        t = (steps[i] + steps[i + 1]) / 2
        if 1.3 < z < 2.56 and t > 0.3 and (t > 0.42 or z > 1.6):
            return 'cabGlass'
        if t > 0.62:
            return 'trainDark'
        if 0.8 < z < 1.12:
            return 'liveryAmber'
        return 'liveryTeal' if z < 0.8 else 'trainWhite'
    p.grid(rows, 'trainWhite', flip=s < 0, pick=pick)
    last = rows[-1]
    p.add(last, [tuple(range(len(last))) if s > 0 else tuple(range(len(last) - 1, -1, -1))], 'trainDark')
    X = s * (LEN / 2 + NOSE)
    for y in (-0.52, 0.52):  # light clusters: a bar of white LEDs over a lower red one
        p.box((0.16, 0.34, 0.055), (X - s * 0.17, y, 1.06), 'headlight' if front else 'tailLight', 0.02, rot=(0, 0, -s * math.copysign(16, y)))
        p.box((0.16, 0.2, 0.04), (X - s * 0.2, y * 1.12, 0.96), 'headlight' if front else 'tailLight', 0.015, rot=(0, 0, -s * math.copysign(16, y)))
    p.box((0.5, 1.5, 0.14), (X - s * 0.52, 0, 0.36), 'steelDark', 0.05)               # obstacle deflector
    p.box((0.42, 0.2, 0.16), (X - s * 0.06, 0, 0.5), 'steelDark', 0.04)               # coupler
    p.cyl(0.13, 0.1, (X + s * 0.16, 0, 0.5), 'steel', 14, rot=(0, 90, 0))
    p.span(LEN / 2 * s - s * 0.05, X - s * 0.6, -0.8, 0.8, 0.48, 0.6, 'steelDark')
    for y in (-0.25, 0.3):  # wipers
        p.bar((X - s * 0.33, y, 1.34), (X - s * 0.5, y + 0.22, 1.72), 0.022, 'rubber')


def gangway(p):
    """The bellows to the next car; it rides on this car's front end."""
    x0 = LEN / 2
    for k in range(6):
        x = x0 + (k + 0.5) * GAP / 6
        p.box((GAP / 12, 1.5, 1.72), (x, 0, 1.5), 'rubber', 0.02)
        p.box((GAP / 12 + 0.002, 1.4, 1.62), (x + GAP / 12, 0, 1.5), 'steelDark')
    p.box((GAP + 0.1, 0.22, 0.14), (x0 + GAP / 2, 0, 0.5), 'steelDark', 0.03)
    for y in (-0.8, 0.8):
        p.bar((x0 - 0.05, y, 0.55), (x0 + GAP + 0.05, y, 0.55), 0.035, 'rubber', 6)


def car(materials, index, lead_front, lead_back, text):
    """Car `index` round its own middle, rails at height 0. `text` makes a lettering object."""
    p = Parts(f'car{index}_mesh', materials)
    x0, x1 = -LEN / 2, LEN / 2
    for s in (-1, 1):
        side_wall(p, s, x0, x1, WINDOWS)
        doors(p, s)
    interior(p, x0 + 0.05, x1 - 0.05)
    underframe(p)
    roof(p, x0, x1, index == 1)
    for x in (-BOGIE_X, BOGIE_X):
        bogie(p, x)
    for x, s, lead in ((x0, -1, lead_back), (x1, 1, lead_front)):
        if lead:
            nose(p, s, lead_front)
            p.span(x - 0.02, x + 0.02, -0.92, 0.92, FLOOR, 2.3, 'cabin')  # the cab's back wall
        else:  # end wall with the way through to the next car
            for a, b, c, d in ((-1, -0.62, 0.4, CANT), (0.62, 1, 0.4, CANT), (-0.62, 0.62, 2.1, 2.62), (-0.62, 0.62, 0.4, FLOOR), (-0.95, 0.95, CANT, 2.45)):
                p.span(x - 0.03, x + 0.03, a, b, c, d, 'trainWhite')
    if not lead_front:
        gangway(p)
    tones = ['cloth1', 'cloth2', 'cloth0', 'cloth3']
    seats = [(-2.6, 1), (-1.9, 1), (-1.1, -1), (1.2, 1), (1.6, -1), (2.5, 1), (-5.0, 1), (4.9, -1), (2.2, -1), (-2.3, -1)]
    for k, (x, s) in enumerate(seats):
        if (k * 7 + index * 3) % 5 < 3:
            rider(p, x, s * 0.72, True, tones[(k + index) % 4], s)
    for k, (x, y) in enumerate(((-3.9, 0.2), (-0.3, -0.25), (0.4, 0.3), (3.4, 0.1), (4.2, -0.3))):
        if (k + index) % 3:
            rider(p, x, y, False, tones[(k * 3 + index) % 4])
    objs = [p.build()]
    # lettering: the destination over the windscreen and on the sides, the car's number by the doors
    if lead_front:
        objs.append(text('SURESH METRO', (LEN / 2 + 0.62, 0, 2.17), 0.16, materials['destLed'], rot=(math.radians(62), 0, math.radians(90)), extrude=0.004))
    for s, rz in ((-1, 0), (1, 180)):
        for d in (-1.85, 1.85):
            objs.append(text('LOOP LINE', (d, s * (HW + 0.012), 2.12), 0.1, materials['destLed'], rot=(math.radians(90), 0, math.radians(rz)), extrude=0.002))
        objs.append(text(f'SM 10{index + 1}', (s * 5.0, s * (HW + 0.004), 0.8), 0.13, materials['trainDark'], rot=(math.radians(90), 0, math.radians(rz)), extrude=0.002))
    return objs
