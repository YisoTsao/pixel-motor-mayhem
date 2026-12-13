"""V11 Hot Devil (CAR_ART_005): American hot rod. Black chopped coupe tub
from the cowl back, open engine bay with an alloy V8, red valve covers, chrome
blower and red triple scoop, four chrome headers a side into side pipes,
chrome radiator shell with round lamps on stalks, red beam axle and arms,
skinny front tyres, giant rear slicks outside the tub, red deck lip,
flames / HOT DEVIL roundel / 13 / checker, cream roof stripes.

Never built from a sedan template: the body is only the tub (blueprint
profile), everything ahead of the cowl is the running gear and engine.
Positions are read off the CAR_ART_005 views (side view 243 px/m on the 2x
crop, see the blueprint).
"""
import parts as P
from body import cabin_cutter, greenhouse, tag, zone_loft
from geom import arc_band, beam, box, disc_x, disc_z, prism, revolve, strip_on_top, tube
from materials import DEFAULTS, glow, key, tail, trim

STATUS = 'art-final'
RED = '#C83F2A'
ALLOY = '#9C968C'
CHROME = DEFAULTS['chrome']
BLACK = '#1F1D1C'
WHEELS = {'tyre': 'slick', 'rim': {'kind': 'round', 'spokes': 8}, 'rimColour': '#E8D5B5', 'cap': '#C63832'}
# Flames licking back from the cowl (columns run front to back).
FLAMES = [
    '......................oo......',
    '..........oooo....ooooyyo.....',
    '....oooooyyyyooooyyyyyyyoo....',
    '..ooyyyyyyyyyyyyyyyyoooooooo..',
    '.ooyyyyyyyyyyyyyyooooo........',
    'ooyyyyyyyyyyyyyyyyyyyoooooo...',
    '.ooyyyyyyyyyyyooooooo.........',
    '..oooyyyyyyyyyyyyyyyooooo.....',
    '....oooooyyyyoooooooo.........',
    '..........oooooo..............',
]
DISC = ['...cccccc...', '.cccccccccc.', 'cccccccccccc', 'cccccccccccc', 'cccccccccccc', 'cccccccccccc',
        'cccccccccccc', 'cccccccccccc', '.cccccccccc.', '...cccccc...']


def engine(lod):
    """V8 block, valve covers, blower with the red triple scoop, headers."""
    b = 0.015 if lod == 0 else 0
    al, red, ch = trim(ALLOY), trim(RED), trim(CHROME)
    out = [box(al, (-0.3, 0.3), (0.38, 0.8), (0.42, 1.22), b, 1)]
    out.append(box(trim('#8E877C'), (-0.22, 0.22), (0.3, 0.4), (0.5, 1.15)))
    for s in (1, -1):
        out.append(box(red, sorted((s * 0.1, s * 0.34)), (0.8, 0.95), (0.46, 1.18), b, 1))
        if lod == 0:
            for i in range(4):
                z = 0.55 + i * 0.17
                out.append(box(trim('#F0E4CE'), sorted((s * 0.13, s * 0.31)), (0.955, 0.965), (z - 0.03, z + 0.03)))
    out += P.blower(0, 0.95, 0.82, CHROME, RED, lod, node='Blower')
    # Headers: four primaries a side from the block down into the side pipe.
    n = (10, 6, 4)[lod]
    for s in (1, -1):
        for i in range(4 if lod < 2 else 2):
            z = 1.1 - i * (0.18 if lod < 2 else 0.4)
            port = (s * 0.3, 0.62, z)
            bend = (s * 0.55, 0.5, z - 0.05)
            foot = (s * 0.66, 0.34, 0.55 - i * 0.05)
            out.append(tube(ch, port, bend, 0.04, n))
            out.append(tube(ch, bend, foot, 0.04, n))
        out.append(tube(ch, (s * 0.68, 0.33, 0.62), (s * 0.7, 0.33, 0.05), 0.08, n))
    return [tag(p, 'Engine') if not hasattr(p, 'node') else p for p in out]


def front_end(v, lod):
    """Radiator shell, lamps on stalks, frame rails, beam axle and arms."""
    zf = v.base / 2
    b = 0.02 if lod == 0 else 0
    ch, red = trim(CHROME), trim(RED)
    out = [box(ch, (-0.3, 0.3), (0.34, 1.02), (zf - 0.06, zf + 0.08), b, 2)]
    out.append(prism(ch, [(zf + 0.08, 1.02), (zf - 0.06, 1.02), (zf - 0.02, 1.1), (zf + 0.04, 1.1)], -0.24, 0.24, b, 1))
    out.append(box(trim(BLACK), (-0.24, 0.24), (0.4, 0.96), (zf + 0.06, zf + 0.085)))
    if lod < 2:
        for i in range(9 if lod == 0 else 5):
            x = -0.2 + i * (0.4 / ((9 if lod == 0 else 5) - 1))
            out.append(box(ch, (x - 0.012, x + 0.012), (0.42, 0.94), (zf + 0.07, zf + 0.09)))
    for s, node in ((1, 'Headlight_L'), (-1, 'Headlight_R')):
        out.append(beam(red, (s * 0.28, 0.72, zf), (s * 0.48, 0.76, zf - 0.02), 0.035))
        out.append(tag(disc_z(ch, s * 0.5, 0.78, zf - 0.08, zf + 0.04, 0.12, (16, 10, 8)[lod]), node))
        out += P.round_lamp(s * 0.5, 0.78, zf + 0.05, 0.1, lod, glow('#FFF1C8'), CHROME, node)
    # Frame rails under the engine, from the radiator to the tub.
    for s in (1, -1):
        out.append(box(trim(BLACK), sorted((s * 0.26, s * 0.36)), (0.26, 0.38), (0.4, zf + 0.05)))
    out += P.suspension(v, 'front', RED, '#3A3F46', lod, beam_axle=True)
    return [p if hasattr(p, 'node') else tag(p, 'Chassis') for p in out]


def rear_end(v, lod):
    tz, zr = v.tail, -v.base / 2
    out = []
    for s, node in ((1, 'Taillight_L'), (-1, 'Taillight_R')):
        out += P.tail_bar(*sorted((s * 0.32, s * 0.52)), 0.95, 1.04, tz - 0.01, 1, tail('#E23A2E'), node)
    out += P.rear_plate(tz, 0.78, 0.3, 0.2, '13', key('decal'), trim('#1E2124'), lod)
    # Red deck lip (CAR_ART_005 side and top).
    out.append(tag(prism(trim(RED), [(-1.38, 1.16), (-1.42, 1.22), (-1.74, 1.24), (-1.74, 1.13)], -0.6, 0.6, 0.012 if lod == 0 else 0, 1), 'Spoiler'))
    # Exposed rear axle: tube, diff housing, red links.
    n = (12, 8, 6)[lod]
    r = v.rear['radius']
    out.append(tag(tube(trim('#6E6E70'), (-0.62, r, zr), (0.62, r, zr), 0.05, n), 'Chassis'))
    out.append(tag(disc_x(trim('#A6A39C'), -0.16, 0.16, r, zr, 0.16, n), 'Chassis'))
    if lod < 2:
        for s in (1, -1):
            out.append(tag(beam(trim(RED), (s * 0.4, r, zr), (s * 0.3, 0.55, zr + 0.45), 0.04), 'Chassis'))
    return out


def sides(v, lod):
    out = []
    for s in (1, -1):
        out += P.side_pixels(v, s, -0.35, 0.68, 0.045, FLAMES, {'o': trim('#D34325'), 'y': trim('#F28A2B')}, lod)
        out += P.side_pixels(v, s, -0.18, 0.6, 0.038, DISC, {'c': trim('#F3DDB0')}, lod, lift=0.004)
        out += P.side_text(v, s, -0.18, 0.68, 0.028, 'HOT', trim(RED), lod, lift=0.014)
        out += P.side_text(v, s, -0.18, 0.5, 0.022, 'DEVIL', trim(RED), lod, lift=0.014)
        out += P.side_plate(v, s, -0.8, 0.5, 0.26, 0.2, '13', key('decal'), trim('#1E2124'), lod, 0.04)
        out += P.checker(v, s, -0.48, -0.66, 0.5, 0.045, key('decal'), 2, lod)
        if lod == 0:
            out.append(tag(box(trim(CHROME), sorted((s * (v.half(-0.55) + 0.002), s * (v.half(-0.55) + 0.016))), (0.98, 1.01), (-0.6, -0.5)), 'Body'))
    return out


def build(v, lod):
    paint = key('paint')
    tub = zone_loft(v, paint, lod=lod)
    tub.cutters = cabin_cutter(v, lod)
    out = [tag(tub, 'Body')]
    out += greenhouse(v, paint, key('glass', '#6C5070'), lod, 0.07, 0.9, trim(BLACK))
    for x0, x1 in ((0.04, 0.17), (-0.17, -0.04)):
        out.append(tag(strip_on_top(key('decal'), v.top, x0, x1, -0.05, -1.12, lift=0.004, step=(0.12, 0.3, 0.5)[lod]), 'Decals'))
    out += engine(lod) + front_end(v, lod) + rear_end(v, lod) + sides(v, lod)
    out += P.interior(v, lod)
    for name in ('ExhaustSocket_L', 'ExhaustSocket_R'):
        out += P.exhaust_tips(v.sockets[name], CHROME, lod, 0.12)
    return out


def nodes(v, lod):
    c = v.bp['cockpit']
    wheel, axis = P.steering_wheel(lod, 0.15, -0.55)
    return [dict(name='SteeringWheel', origin=(c['seatX'], v.belt(0.0) + 0.04, 0.0), parts=wheel, extras={'axis': list(axis)})]


def kits(v, lod):
    """K10 eight chrome velocity stacks (replace the blower), K11 cycle fenders
    over the front tyres; they hang on the steering knuckle (extras.steer), so
    the runtime parents them to the front wheels' Steer pivots."""
    n = (12, 8, 6)[lod]
    ch = trim(CHROME)
    stacks = [box(trim(ALLOY), (-0.22, 0.22), (0.95, 1.0), (0.5, 1.12), 0.01 if lod < 2 else 0, 1)]
    for s in (1, -1):
        for i in range(4):
            z = 0.56 + i * 0.17
            x = s * 0.12
            stacks.append(revolve(ch, [(0.045, 0.0), (0.05, 0.16), (0.075, 0.22), (0.06, 0.23), (0.035, 0.18), (0.035, 0.0)], n, 'y', (x, 1.0, z)))
    kits = [dict(name='Kit_K10', origin=(0, 0, 0), parts=[tag(p, 'Kit_K10') for p in stacks], extras={'kit': 'K10', 'hides': ['Blower']})]
    r = v.front['radius']
    for side, s in (('L', 1), ('R', -1)):
        x = s * v.track_front / 2
        name = f'Kit_K11_{side}'
        # Built about the wheel centre (the node origin): arc over the tyre plus a stay.
        fender = [arc_band(trim(BLACK), 0, 0, r + 0.04, r + 0.08, 0.35, 2.6, -0.15, 0.15, (14, 10, 6)[lod], 0.01 if lod == 0 else 0, 1),
                  beam(trim(RED), (-s * 0.15, 0.1, 0), (-s * 0.25, 0.0, 0), 0.03)]
        kits.append(dict(name=name, origin=(x, r, v.base / 2), parts=[tag(p, name) for p in fender],
                         extras={'kit': 'K11', 'hides': [], 'steer': 'F' + side}))
    return kits
