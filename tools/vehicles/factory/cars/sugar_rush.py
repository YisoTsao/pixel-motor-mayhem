"""V12 Sugar Rush (CAR_ART_006): boxy ice-cream vending van turned racer.
Pink lower body and hood, cream upper box, square lamps and a chrome grille,
cream hood bars, service window with counter, cones, sauce bottles, menu
board and a striped awning on both sides, SUGAR RUSH roof sign with a giant
cone (three scoops, sprinkles, cherry) and four megaphones, pink checker wing,
star wheels, 07 / mascot / sparkles / checker livery.

Must stay a van (spec §05): never the round car of CAR_ART_007. Positions are
read off the CAR_ART_006 views (side view 168 px/m on the 2x crop).
"""
import math

import parts as P
from body import arch_cutters, cabin_cutter, arch_trim, greenhouse, tag, zone_loft
from geom import Part, box, prism, revolve, tube
from materials import DEFAULTS, glow, key, tail, trim

STATUS = 'art-final'
SPLIT = 1.16          # pink below, cream above (behind the cab)
COWL = 1.34           # the hood stays pink above the split
PINK = '#D44A6C'
CREAM = '#F3E3C3'
WAFFLE = '#E8A33A'
WHEELS = {'tyre': 'street', 'rim': {'kind': 'chunky', 'spokes': 8, 'star': True}, 'rimColour': CREAM, 'cap': PINK}
MASCOT = [
    '...ccc...',
    '..ccccc..',
    '.ckcckcc.',
    '.ccrrccc.',
    '..ccccc..',
    '..wwwww..',
    '...www...',
    '...www...',
    '....w....',
]
SPARK = ['..1..', '..1..', '11111', '..1..', '..1..']


def tilt(part, angle, pivot):
    """Rotates a Part about the x axis through `pivot` (y, z): the cone leans forward."""
    py, pz = pivot
    ca, sa = math.cos(angle), math.sin(angle)
    for v in part.bm.verts:
        bx, by, bz = v.co  # Blender (x, -z, y)
        y, z = bz - py, -by - pz
        ny, nz = y * ca - z * sa, y * sa + z * ca
        v.co = (bx, -(nz + pz), ny + py)
    return part


def cone_topper(lod):
    """Waffle cone, three scoops, sprinkles and a cherry on the roof sign."""
    n = (20, 12, 8)[lod]
    base_y, z0 = 2.27, 0.05
    out = []
    cone = revolve(trim(WAFFLE), [(0.02, 0.0), (0.24, 0.42), (0.27, 0.46), (0.0, 0.46)], n, 'y', (0, base_y, z0))
    out.append(cone)
    if lod == 0:
        for k in range(3):
            y = base_y + 0.12 + k * 0.1
            r = 0.02 + (0.24 - 0.02) * (y - base_y) / 0.42
            out.append(revolve(trim('#C9812C'), [(r + 0.004, y - base_y - 0.012), (r + 0.012, y - base_y), (r + 0.004, y - base_y + 0.012)], n, 'y', (0, base_y, z0)))
    scoop = [(0.0, 0.42), (0.3, 0.44), (0.34, 0.56), (0.3, 0.7), (0.2, 0.8), (0.0, 0.84)]
    out.append(revolve(trim('#FFF1DC'), scoop, n, 'y', (0, base_y, z0)))
    if lod < 2:
        colours = ['#E2575A', '#4FB7E0', '#F6C24A', '#7CC46A', '#C46AD6']
        for i in range(14 if lod == 0 else 6):
            a = i * 2.39
            h = 0.5 + (i % 5) * 0.06
            rr = 0.31 - abs(h - 0.6) * 0.5
            x, z = rr * math.cos(a), z0 + rr * math.sin(a)
            out.append(box(trim(colours[i % 5]), (x - 0.02, x + 0.02), (base_y + h, base_y + h + 0.02), (z - 0.035, z + 0.035)))
    out.append(revolve(trim('#D7262F'), [(0.0, 0.82), (0.08, 0.86), (0.1, 0.93), (0.07, 0.99), (0.0, 1.0)], n, 'y', (0, base_y, z0)))
    if lod == 0:
        out.append(tube(trim('#5A3A22'), (0, base_y + 0.99, z0), (0.02, base_y + 1.1, z0 - 0.05), 0.012, 6))
    for p in out:
        tilt(p, -0.26, (base_y, z0))
    return out


def roof(v, lod):
    """SUGAR RUSH sign, the cone and four megaphones (RoofDecor node)."""
    b = 0.02 if lod == 0 else 0
    out = [box(trim(CREAM), (-0.27, 0.27), (2.0, 2.04), (-1.0, 0.5), b, 1), box(trim(PINK), (-0.24, 0.24), (2.04, 2.27), (-0.95, 0.45), b, 1)]
    if lod == 0:
        rows = [''.join(P.FONT[ch][r] + '.' for ch in 'SUGAR RUSH')[:-1].replace('0', '.') for r in range(5)]
        cell = 0.028
        for s in (1, -1):
            out += P._pixel_runs(rows, {'1': trim(CREAM)}, cell, lambda c, n, s=s: -0.25 - (c - (n - 1) / 2) * cell * s,
                                 lambda r: 2.155 + (2 - r) * cell, lambda zz, s=s: sorted((s * 0.244, s * 0.252)), s)
    cone = [tag(p, 'Cone') for p in cone_topper(lod)]
    grey = trim('#AE998A')
    for s in (1, -1):
        for z in (0.5, -0.62):
            # Bell opening outward along x; the neck sits on a post on the sign.
            bell = [(0.04, 0.0), (0.13, s * 0.26), (0.11, s * 0.27), (0.0, s * 0.2)]
            out.append(revolve(grey, bell, (12, 8, 6)[lod], 'x', (s * 0.32, 2.42, z)))
            out.append(box(grey, sorted((s * 0.22, s * 0.34)), (2.27, 2.4), (z - 0.04, z + 0.04)))
    return [tag(p, 'RoofDecor') for p in out] + cone


def service_window(v, lod):
    """Opening, counter, goods, menu board and awning on both sides."""
    out = []
    z0, z1, y0, y1 = 0.06, -1.7, 1.13, 1.79
    for s in (1, -1):
        half = v.half(-0.8)
        xs = sorted((s * (half + 0.002), s * (half + 0.012)))
        out.append(box(trim('#5A3A2C'), xs, (y0, y1), (z1, z0)))
        out.append(box(trim(CREAM), sorted((s * (half + 0.01), s * (half + 0.03))), (y1 - 0.01, y1 + 0.02), (z1 - 0.02, z0 + 0.02)))
        out.append(box(trim('#E0B04E'), sorted((s * (half - 0.02), s * (half + 0.1))), (y0 - 0.02, y0 + 0.03), (z1, z0), 0.008 if lod == 0 else 0))
        if lod == 0:
            for i, z in enumerate((-0.05, -0.22)):
                out.append(tube(trim(WAFFLE), (s * (half + 0.04), y0 + 0.03, z), (s * (half + 0.04), y0 + 0.2, z), 0.05, 8))
            for z, c in ((-0.9, '#D7262F'), (-1.02, '#F3EEE4')):
                out.append(tube(trim(c), (s * (half + 0.04), y0 + 0.03, z), (s * (half + 0.04), y0 + 0.2, z), 0.035, 8))
            out.append(box(trim('#1E2124'), xs, (y0 + 0.12, y1 - 0.12), (-1.65, -1.25)))
            out.append(box(trim(CREAM), sorted((s * (half + 0.012), s * (half + 0.016))), (1.45, 1.55), (-1.52, -1.38)))
        # Awning: pink and cream stripes leaning out from the window head.
        stripes = 10 if lod < 2 else 4
        for i in range(stripes):
            za = z0 - (z0 - z1) * i / stripes
            zb = z0 - (z0 - z1) * (i + 1) / stripes
            colour = trim(PINK if i % 2 == 0 else CREAM)
            ring = [(s * (half + 0.01), y1 + 0.14, za), (s * (half + 0.18), y1 + 0.0, za), (s * (half + 0.18), y1 - 0.04, za), (s * (half + 0.01), y1 + 0.1, za)]
            out.append(Part(colour).solid([ring, [(x, y, zb) for x, y, _ in ring]]))
    return [tag(p, 'ServiceWindow') for p in out]


def front_end(v, lod):
    face = v.top_pts[0][0]
    b = 0.02 if lod < 2 else 0
    out = [tag(box(trim('#C9CDD0'), (-0.46, 0.46), (0.76, 0.97), (face - 0.01, face + 0.03), b, 1), 'FrontBumper')]
    if lod < 2:
        for i in range(4):
            y = 0.79 + i * 0.045
            out.append(tag(box(trim('#3E4248'), (-0.42, 0.42), (y, y + 0.025), (face + 0.025, face + 0.04)), 'FrontBumper'))
    for s, node in ((1, 'Headlight_L'), (-1, 'Headlight_R')):
        out += P.square_lamp(s * 0.66, 0.87, face + 0.02, 0.2, 0.17, lod, glow('#FFF1C8'), '#C9CDD0', node)
        out.append(tag(box(glow('#E8862A'), sorted((s * 0.6, s * 0.72)), (0.68, 0.73), (face + 0.0, face + 0.025)), 'FrontBumper'))
    out.append(tag(box(trim(CREAM), (-0.97, 0.97), (0.42, 0.6), (face - 0.12, v.nose), 0.04 if lod < 2 else 0, 2 if lod == 0 else 1), 'FrontBumper'))
    out.append(tag(box(trim('#2B2B2F'), (-0.9, 0.9), (0.3, 0.43), (face - 0.1, v.nose - 0.02), b, 1), 'FrontBumper'))
    # Cream bars across the pink hood (top view).
    for z in (2.0, 1.78, 1.56):
        out.append(tag(prism(trim(CREAM), [(z + 0.07, v.top(z + 0.07) + 0.004), (z - 0.07, v.top(z - 0.07) + 0.004),
                                           (z - 0.07, v.top(z - 0.07) + 0.016), (z + 0.07, v.top(z + 0.07) + 0.016)], -0.86, 0.86), 'Decals'))
    return out


def rear_end(v, lod):
    tz = v.tail
    out = []
    for s, node in ((1, 'Taillight_L'), (-1, 'Taillight_R')):
        out += P.tail_bar(*sorted((s * 0.7, s * 0.86)), 0.84, 0.96, tz - 0.01, 1, tail('#D8432F'), node)
        out.append(tag(box(glow('#E8862A'), sorted((s * 0.7, s * 0.86)), (0.72, 0.82), (tz - 0.02, tz - 0.01)), node))
    out.append(tag(box(trim('#9C4058'), (-0.006, 0.006), (0.45, 1.9), (tz - 0.02, tz - 0.01)), 'Body'))
    if lod < 2:
        for i in range(5):
            y = 1.5 + i * 0.045
            out.append(tag(box(trim('#3E4248'), (0.12, 0.42), (y, y + 0.025), (tz - 0.02, tz - 0.008)), 'Body'))
        for i in range(10):
            for row in range(2):
                if (i + row) % 2 == 0:
                    x = (i - 4.5) * 0.15
                    out.append(tag(box(key('paint2'), (x - 0.075, x + 0.075), (0.6 + row * 0.07, 0.67 + row * 0.07), (tz - 0.02, tz - 0.012)), 'Decals'))
    if lod == 0:
        rows = MASCOT
        for r, row in enumerate(rows):
            for c, ch in enumerate(row):
                colour = {'c': '#FFF1DC', 'k': '#1E2124', 'r': '#E2575A', 'w': WAFFLE}.get(ch)
                if colour:
                    x = -0.28 - (c - 4) * 0.035
                    y = 1.62 - r * 0.035
                    out.append(tag(box(trim(colour), (x - 0.017, x + 0.017), (y - 0.017, y + 0.017), (tz - 0.022, tz - 0.012)), 'Decals'))
    out.append(tag(box(trim(CREAM), (-0.97, 0.97), (0.42, 0.56), (tz - 0.1, tz + 0.12), 0.04 if lod < 2 else 0, 2 if lod == 0 else 1), 'RearBumper'))
    out.append(tag(box(trim('#2B2B2F'), (-0.9, 0.9), (0.3, 0.43), (tz - 0.06, tz + 0.12), 0.02 if lod < 2 else 0, 1), 'RearBumper'))
    # Pink wing with a cream checker top (CAR_ART_006 spoiler detail).
    out += P.wing(-1.95, 2.38, 1.9, 0.5, key('paint'), trim('#2B2B2F'), 0.45, 0.36, lod)
    if lod < 2:
        for i in range(8):
            for row in range(2):
                if (i + row) % 2 == 0:
                    x = (i - 3.5) * 0.22
                    z = -1.82 - row * 0.2
                    out.append(tag(box(trim(CREAM), (x - 0.11, x + 0.11), (2.392, 2.404), (z - 0.1, z + 0.08)), 'Spoiler'))
    return out


def sides(v, lod):
    out = []
    for s in (1, -1):
        out += P.mirror(s * (v.half(1.25) + 0.012), 1.4, 1.22, key('paint'), lod, 1.5)
        if lod == 0:
            za0 = v.gh['pillarA'][0]
            # Door seam behind the front arch (starts above the wheel opening).
            out.append(P.side_band(v, s, za0 - 0.48, za0 - 0.494, 0.36, 1.2, trim('#9C4058'), 'Body'))
            out.append(tag(box(trim('#C9CDD0'), sorted((s * (v.half(0.5) + 0.002), s * (v.half(0.5) + 0.016))), (1.08, 1.11), (0.42, 0.56)), 'Body'))
        out += P.side_plate(v, s, 0.45, 0.74, 0.55, 0.55, '07', key('decal'), trim('#1E2124'), lod, 0.26, outline=trim('#1E2124'))
        out += P.side_pixels(v, s, -0.5, 0.76, 0.05, MASCOT, {'c': trim('#FFF1DC'), 'k': trim('#1E2124'), 'r': trim('#E2575A'), 'w': trim(WAFFLE)}, lod)
        out += P.side_pixels(v, s, -0.06, 0.86, 0.03, SPARK, {'1': key('decal')}, lod)
        out += P.checker(v, s, -0.15, -0.8, 0.5, 0.065, key('paint2'), 2, lod)
        if lod < 2:
            # Sill stripe between the wheel arches only.
            out.append(P.side_band(v, s, 0.9, -0.9, 0.34, 0.42, trim(CREAM)))
    return out


def build(v, lod):
    paint, paint2 = key('paint'), key('paint2')
    out = []
    cut = arch_cutters(v, lod) + cabin_cutter(v, lod)
    for colour, zr, yr in ((paint, (-9, 9), (0, SPLIT)), (paint, (COWL, 9), (SPLIT, 99)), (paint2, (-9, COWL), (SPLIT, 99))):
        piece = zone_loft(v, colour, zr, yr, lod)
        if piece:
            piece.cutters = cut
            out.append(tag(piece, 'Body'))
    out += arch_trim(v, paint, lod, 0.08)
    out += greenhouse(v, paint2, key('glass', '#6C5A7A'), lod, 0.08, 0.92, trim('#2B2B2F'))
    out += roof(v, lod) + service_window(v, lod) + front_end(v, lod) + rear_end(v, lod) + sides(v, lod)
    out += P.interior(v, lod)
    out += P.exhaust_tips(v.sockets['ExhaustSocket_L'], DEFAULTS['chrome'], lod, 0.16)
    return out


def nodes(v, lod):
    c = v.bp['cockpit']
    wheel, axis = P.steering_wheel(lod, 0.18, -0.9)
    return [dict(name='SteeringWheel', origin=(c['seatX'], 1.3, 1.05), parts=wheel, extras={'axis': list(axis)})]



def kits(v, lod):
    """K12 closed shop: shutters over the service windows (hides them and the
    awnings), K13 sundae topper: cup, wafer and two cherries (replaces the cone)."""
    shut = []
    z0, z1, y0, y1 = 0.06, -1.7, 1.13, 1.79
    for s in (1, -1):
        half = v.half(-0.8)
        shut.append(box(trim(CREAM), sorted((s * (half + 0.002), s * (half + 0.014))), (y0, y1), (z1, z0)))
        if lod < 2:
            for i in range(8 if lod == 0 else 4):
                y = y0 + 0.05 + i * 0.08
                shut.append(box(trim(PINK), sorted((s * (half + 0.012), s * (half + 0.018))), (y, y + 0.025), (z1 + 0.02, z0 - 0.02)))
    n = (20, 12, 8)[lod]
    by, zc = 2.27, 0.05
    cup = [revolve(trim('#F0A6B8'), [(0.06, 0.0), (0.2, 0.08), (0.32, 0.3), (0.34, 0.34), (0.0, 0.34)], n, 'y', (0, by, zc)),
           revolve(trim('#FFF1DC'), [(0.0, 0.3), (0.34, 0.36), (0.3, 0.5), (0.0, 0.56)], n, 'y', (0, by, zc)),
           box(trim(WAFFLE), (-0.03, 0.03), (by + 0.4, by + 0.72), (zc - 0.16, zc - 0.02))]
    for x in (-0.1, 0.12):
        cup.append(revolve(trim('#D7262F'), [(0.0, 0.52), (0.07, 0.55), (0.08, 0.61), (0.0, 0.66)], (12, 8, 6)[lod], 'y', (x, by, zc + 0.05)))
    return [dict(name='Kit_K12', origin=(0, 0, 0), parts=[tag(p, 'Kit_K12') for p in shut], extras={'kit': 'K12', 'hides': ['ServiceWindow']}),
            dict(name='Kit_K13', origin=(0, 0, 0), parts=[tag(p, 'Kit_K13') for p in cup], extras={'kit': 'K13', 'hides': ['Cone']})]
