"""V04 Thunder Bull (CAR_ART_001): late-60s American muscle race car. Oxblood
red with cream twin stripes, exposed Roots blower through the hood, quad round
lamps in a black grille, cream bumpers, finned splitter, box flares, high
wing, twin side-exit pipes, 77 / bull / stars / checker livery.

Positions are read off the CAR_ART_001 views at the blueprint scale (side
view: 1 px = 4.33 mm on the 2x crop, nose at z 2.31; see the blueprint).
Separation from V01 Cherry Bomb (VEHICLE_ART_DIRECTION §2): deeper red,
blower, wing, splitter, flares, side pipes, taller toy stance.
"""
import parts as P
from body import arch_cutters, cabin_cutter, arch_trim, greenhouse, tag, zone_loft
from geom import box, prism, strip_on_top
from materials import DEFAULTS, glow, key, tail, trim

STATUS = 'art-final'
CREAM = '#F3E3C3'
BLACK = '#232022'
AMBER = '#E8962A'
WHEELS = {'tyre': 'street', 'rim': {'kind': 'round', 'spokes': 10}, 'rimColour': '#E8D5B5', 'cap': '#C63832'}
# Charging bull on an orange sunset roundel (CAR_ART_001 decal sheet).
BULL = [
    '....oooooo....',
    '..oooyyyyooo..',
    '.ooyyyyyyyyoo.',
    'oooRRoooooRRoo',
    'ooRRRRRRRRRRRo',
    'oRRRRRRRRRRRoo',
    'ooRRRRRRRRRooo',
    '.oRR.RRR.RR.o.',
    '..oR..oo..Ro..',
    '....oooooo....',
]
STAR = ['..1..', '11111', '.111.', '.1.1.']


def stripes(v, lod):
    """Cream twin stripes over hood, roof and deck (top view)."""
    out = []
    for x0, x1 in ((0.04, 0.21), (-0.21, -0.04)):
        out.append(strip_on_top(key('decal'), v.top, x0, x1, 2.12, 0.7, step=(0.12, 0.3, 0.5)[lod]))
        out.append(strip_on_top(key('decal'), v.top, x0 * 0.92, x1 * 0.92, 0.24, -0.66, lift=0.004, step=(0.12, 0.3, 0.5)[lod]))
        out.append(strip_on_top(key('decal'), v.top, x0, x1, -1.28, -2.3, step=(0.12, 0.3, 0.5)[lod]))
    return [tag(p, 'Decals') for p in out]


def front_end(v, lod):
    face = v.top_pts[0][0]
    b = 0.02 if lod < 2 else 0
    out = []
    # Black grille panel with a cream frame and the quad round lamps.
    out.append(tag(box(trim(CREAM), (-0.84, 0.84), (0.56, 0.85), (face - 0.02, face + 0.02), b, 1), 'FrontBumper'))
    out.append(tag(box(trim(BLACK), (-0.8, 0.8), (0.59, 0.82), (face, face + 0.035)), 'FrontBumper'))
    if lod < 2:
        for i in range(4):
            y = 0.62 + i * 0.05
            out.append(tag(box(trim('#3A3436'), (-0.4, 0.4), (y, y + 0.02), (face + 0.03, face + 0.045)), 'FrontBumper'))
    for s, node in ((1, 'Headlight_L'), (-1, 'Headlight_R')):
        for x in (0.52, 0.73):
            out += P.round_lamp(s * x, 0.705, face + 0.04, 0.085, lod, bezel=CREAM, node=node)
    # Cream bumper, amber parking lamps, black valance.
    out.append(tag(box(trim(CREAM), (-0.98, 0.98), (0.42, 0.56), (face - 0.12, face + 0.11), 0.05 if lod < 2 else 0, 2 if lod == 0 else 1), 'Bumper'))
    out.append(tag(box(trim(BLACK), (-0.9, 0.9), (0.25, 0.43), (face - 0.1, face + 0.06), b, 1), 'FrontBumper'))
    for s in (1, -1):
        out.append(tag(box(glow(AMBER), sorted((s * 0.55, s * 0.72)), (0.33, 0.39), (face + 0.06, face + 0.075)), 'FrontBumper'))
    # Finned splitter, a wedge reaching the car's nose.
    out.append(tag(prism(trim(BLACK), [(v.nose, 0.13), (v.nose, 0.17), (face + 0.06, 0.25), (face - 0.2, 0.25), (face - 0.2, 0.13)],
                         -0.95, 0.95, 0.01 if lod == 0 else 0), 'Splitter'))
    if lod < 2:
        for x in (-0.86, -0.32, 0.32, 0.86):
            out.append(tag(prism(trim(BLACK), [(v.nose - 0.01, 0.17), (face + 0.06, 0.25), (face - 0.1, 0.34), (face - 0.1, 0.17)],
                                 x - 0.02, x + 0.02), 'Splitter'))
    return out


def rear_end(v, lod):
    tz = v.tail
    out = [tag(box(trim(BLACK), (-0.82, 0.82), (0.7, 0.94), (tz - 0.015, tz + 0.03), 0.01 if lod == 0 else 0), 'RearBumper')]
    for s, node in ((1, 'Taillight_L'), (-1, 'Taillight_R')):
        out += P.tail_bar(*sorted((s * 0.27, s * 0.76)), 0.74, 0.9, tz - 0.015, 3, tail('#E23A2E'), node)
    out.append(tag(box(trim(CREAM), (-0.98, 0.98), (0.49, 0.69), (tz - 0.11, tz + 0.12), 0.05 if lod < 2 else 0, 2 if lod == 0 else 1), 'RearBumper'))
    out.append(tag(box(trim(BLACK), (-0.86, 0.86), (0.25, 0.5), (tz - 0.06, tz + 0.15), 0.02 if lod < 2 else 0, 1), 'RearBumper'))
    for s in (1, -1):
        out.append(tag(box(glow(AMBER), sorted((s * (v.half(-2.05) - 0.004), s * (v.half(-2.05) + 0.01))), (0.62, 0.7), (-2.12, -1.98)), 'Body'))
    # High wing: black blade on two posts, end plates (CAR_ART_001 spoiler detail).
    out += P.wing(-1.95, 1.6, 2.0, 0.62, trim(BLACK), trim(BLACK), 0.55, 0.39, lod)
    return out


def sides(v, lod):
    out = []
    for s in (1, -1):
        out += P.mirror(s * (v.half(0.45) + 0.012), 1.15, 0.45, key('paint'), lod, 1.4)
        if lod == 0:
            za0 = v.gh['pillarA'][0]
            for z in (za0 - 0.02, v.gh['pillarB'] - 0.02):
                out.append(P.side_band(v, s, z + 0.006, z - 0.006, 0.3, v.belt(z) - 0.02, trim('#5A1513'), 'Body'))
            for z in (-0.12, -0.74):
                out.append(tag(box(trim('#C9B89A'), sorted((s * (v.half(z) + 0.002), s * (v.half(z) + 0.014))), (0.99, 1.015), (z - 0.05, z + 0.05)), 'Body'))
        out += P.side_plate(v, s, 0.21, 0.72, 0.56, 0.41, '77', key('decal'), trim('#1E2124'), lod, 0.07, outline=trim('#1E2124'))
        out += P.side_pixels(v, s, -0.43, 0.86, 0.036, BULL, {'o': trim('#E8862A'), 'y': trim('#F6B23C'), 'R': trim('#6E1C1A')}, lod)
        for i in range(3):
            out += P.side_pixels(v, s, 0.78 - i * 0.12, 0.95, 0.02, STAR, {'1': key('decal')}, lod)
        out += P.checker(v, s, 0.82, -0.68, 0.46, 0.075, trim('#1E2124'), 2, lod)
    return out


def build(v, lod):
    paint = key('paint')
    out = []
    body = zone_loft(v, paint, lod=lod)
    body.cutters = arch_cutters(v, lod) + cabin_cutter(v, lod)
    out.append(tag(body, 'Body'))
    out += arch_trim(v, paint, lod, 0.12)
    out += greenhouse(v, paint, key('glass', v.colour('glass', '#4F5B78')), lod, 0.075, 0.8, trim('#2A2A2E'))
    out += stripes(v, lod)
    # Roots blower through the hood on a black base plate.
    out.append(tag(box(trim(BLACK), (-0.26, 0.26), (v.top(1.3) - 0.02, v.top(1.3) + 0.03), (1.0, 1.6)), 'Engine'))
    out += P.blower(0, v.top(1.3) + 0.02, 1.3, DEFAULTS['chrome'], '#C63832', lod)
    out += front_end(v, lod) + rear_end(v, lod) + sides(v, lod)
    out += P.interior(v, lod)
    for name in ('ExhaustSocket_L', 'ExhaustSocket_R'):
        out += P.exhaust_tips(v.sockets[name], DEFAULTS['chrome'], lod, 0.26)
    return out


def nodes(v, lod):
    c = v.bp['cockpit']
    wheel, axis = P.steering_wheel(lod, 0.17, -0.45)
    return [dict(name='SteeringWheel', origin=(c['seatX'], v.belt(0.3) + 0.05, 0.3), parts=wheel, extras={'axis': list(axis)})]


def kits(v, lod):
    """K02 cowl-induction hood (replaces the blower), K03 chrome drag nose
    (replaces the cream bumper and the finned splitter)."""
    b = 0.015 if lod < 2 else 0
    cowl = [prism(key('paint'), [(2.0, v.top(2.0) - 0.01), (1.9, v.top(1.9) + 0.06), (0.78, v.top(0.78) + 0.11), (0.74, v.top(0.74) - 0.01)],
                  -0.34, 0.34, b, 1),
            box(trim(BLACK), (-0.26, 0.26), (v.top(0.76) + 0.0, v.top(0.76) + 0.09), (0.73, 0.77))]
    for x0, x1 in ((0.04, 0.21), (-0.21, -0.04)):
        cowl.append(strip_on_top(key('decal'), lambda z: v.top(z) + (0.06 + 0.05 * (1.9 - z) / 1.12 if z < 1.9 else 0.06 * (2.0 - z) / 0.1),
                                 x0, x1, 1.98, 0.8, lift=0.008, step=(0.12, 0.3, 0.5)[lod]))
    face = v.top_pts[0][0]
    drag = [box(trim(DEFAULTS['chrome']), (-1.0, 1.0), (0.45, 0.53), (face - 0.08, face + 0.07), 0.03 if lod < 2 else 0, 2 if lod == 0 else 1)]
    for s in (1, -1):
        drag.append(box(trim(DEFAULTS['chrome']), sorted((s * 0.42, s * 0.5)), (0.36, 0.58), (face + 0.04, face + 0.1), b, 1))
    return [dict(name='Kit_K02', origin=(0, 0, 0), parts=[tag(p, 'Kit_K02') for p in cowl], extras={'kit': 'K02', 'hides': ['Engine']}),
            dict(name='Kit_K03', origin=(0, 0, 0), parts=[tag(p, 'Kit_K03') for p in drag], extras={'kit': 'K03', 'hides': ['Bumper', 'Splitter']})]
