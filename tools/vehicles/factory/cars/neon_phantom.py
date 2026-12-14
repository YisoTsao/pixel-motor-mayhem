"""V07 Neon Phantom (CAR_ART_004): 1980s mid-engine wedge supercar in
purple-magenta. Low wedge nose with two flip-up lamp covers and cream twin
stripes, single side window with black louvres behind, sculpted side intakes,
louvred engine cover, tall black-posted wing, 2x2 tail lamp blocks either
side of a black mesh, quad tips, 77 / sunset palm / slanted checker livery.

Positions are read off the CAR_ART_004 views at the blueprint scale (side
view: 1 px = 4.81 mm on the 2x crop, nose at z 2.45; see the blueprint).
"""
import math

import parts as P
from body import arch_cutters, cabin_cutter, arch_trim, greenhouse, tag, zone_loft
from geom import box, prism, strip_on_top
from materials import DEFAULTS, glow, key, tail, trim

STATUS = 'art-final'
BLACK = '#24252B'
WHEELS = {'tyre': 'street', 'rim': {'kind': 'round', 'spokes': 8}, 'rimColour': '#E4D0B7', 'cap': '#C63832'}
SUNSET = [
    '....oooooo....',
    '..ooooyyoooo..',
    '.ooooyGGyoooo.',
    'oooooyGGyooooo',
    'rrrrrrGGrrrrrr',
    '.rrGGGGGGGGrr.',
    'mmmmmmGGmmmmmm',
    '..mmmmGGmmmm..',
    '....mmmmmm....',
]
POD = dict(x=0.55, z=1.62, length=0.34, width=0.38, height=0.06)


def stripes(v, lod):
    out = []
    for x0, x1 in ((0.04, 0.17), (-0.17, -0.04)):
        out.append(strip_on_top(key('decal'), v.top, x0, x1, 2.34, 1.08, step=(0.12, 0.3, 0.5)[lod]))
        out.append(strip_on_top(key('decal'), v.top, x0 * 0.9, x1 * 0.9, 0.26, -0.24, lift=0.004, step=(0.12, 0.3, 0.5)[lod]))
    return [tag(p, 'Decals') for p in out]


def front_end(v, lod):
    nose = v.nose
    b = 0.015 if lod < 2 else 0
    out = [tag(prism(trim(BLACK), [(nose, 0.2), (nose - 0.02, 0.28), (nose - 0.3, 0.3), (nose - 0.3, 0.2)], -0.86, 0.86, b, 1), 'FrontBumper')]
    out.append(tag(box(trim(BLACK), (-0.36, 0.36), (0.3, 0.38), (nose - 0.08, nose - 0.03)), 'FrontBumper'))
    for s in (1, -1):
        out += P.square_lamp(s * 0.46, 0.34, nose - 0.04, 0.11, 0.07, lod, glow('#F3E3C3'), BLACK, 'FrontBumper')
        out += P.square_lamp(s * 0.6, 0.34, nose - 0.04, 0.12, 0.07, lod, glow('#E8862A'), BLACK, 'FrontBumper')
    return out


def rear_end(v, lod):
    tz = v.tail
    out = [tag(box(trim(BLACK), (-0.84, 0.84), (0.68, 0.94), (tz - 0.012, tz + 0.02), 0.008 if lod == 0 else 0), 'RearBumper')]
    for s, node in ((1, 'Taillight_L'), (-1, 'Taillight_R')):
        x0, x1 = sorted((s * 0.42, s * 0.8))
        for y0, y1 in ((0.72, 0.8), (0.81, 0.9)):
            cells = [tail('#D8432F'), glow('#E8862A')] if s < 0 else [glow('#E8862A'), tail('#D8432F')]
            out += P.tail_bar(x0, x1, y0, y1, tz - 0.012, 2, cells, node)
    if lod < 2:
        for i in range(4):
            y = 0.73 + i * 0.045
            out.append(tag(box(trim('#3B3C44'), (-0.36, 0.36), (y, y + 0.02), (tz - 0.02, tz - 0.012)), 'RearBumper'))
    out.append(tag(box(trim(BLACK), (-0.9, 0.9), (0.3, 0.62), (tz - 0.07, tz + 0.2), 0.04 if lod < 2 else 0, 1), 'RearBumper'))
    # Tall wing: black posts, body-colour blade, black end plates.
    out += P.wing(-1.9, 1.5, 1.95, 0.5, key('paint'), trim(BLACK), 0.5, 0.48, lod)
    return out


def louvres(v, lod):
    """Engine-cover slats and the black louvre panel behind each side window."""
    if lod == 2:
        return []
    out = []
    n = 9 if lod == 0 else 5
    for i in range(n):
        z = -0.62 - i * (1.2 / n)
        out.append(tag(box(trim(BLACK), (-0.5, 0.5), (v.top(z) - 0.01, v.top(z) + 0.012), (z - 0.04, z + 0.04)), 'Body'))
    for s in (1, -1):
        out.append(P.side_band(v, s, -0.42, -0.98, 1.02, 1.24, trim(BLACK), 'Body'))
        for i in range(4 if lod == 0 else 2):
            y = 1.05 + i * 0.05
            out.append(P.side_band(v, s, -0.44, -0.96, y, y + 0.018, trim('#4A3F52'), 'Body'))
        # Side intake: dark recess with five slats.
        out.append(P.side_band(v, s, -0.5, -0.94, 0.54, 0.95, trim('#1C1A22'), 'Body'))
        for i in range(5 if lod == 0 else 3):
            y = 0.58 + i * 0.075
            out.append(P.side_band(v, s, -0.52, -0.92, y, y + 0.03, key('paint', 0.75), 'Body'))
    return out


def sides(v, lod):
    out = []
    for s in (1, -1):
        out += P.mirror(s * (v.half(0.8) + 0.01), 1.05, 0.8, key('paint'), lod, 1.3)
        out += P.side_pixels(v, s, 0.48, 0.66, 0.036, SUNSET,
                             {'o': trim('#F28A2B'), 'y': trim('#F6C24A'), 'r': trim('#E2573A'), 'm': trim('#C2307E'), 'G': trim('#2A1F2E')}, lod)
        out += P.side_text(v, s, -0.1, 0.72, 0.045, '77', key('decal'), lod)
        out += P.checker(v, s, 0.05, -0.33, 0.44, 0.05, key('decal'), 2, lod)
        if lod < 2:
            out.append(P.side_band(v, s, 0.6, -1.5, 0.32, 0.36, trim('#E04A9A')))
    return out


def build(v, lod):
    paint = key('paint')
    out = []
    body = zone_loft(v, paint, lod=lod)
    body.cutters = arch_cutters(v, lod) + cabin_cutter(v, lod)
    out.append(tag(body, 'Body'))
    out += arch_trim(v, paint, lod, 0.1)
    out += greenhouse(v, paint, key('glass', v.colour('glass', '#5B619A')), lod, 0.07, 0.74, trim(BLACK))
    out += stripes(v, lod) + front_end(v, lod) + rear_end(v, lod) + louvres(v, lod) + sides(v, lod)
    out += P.interior(v, lod)
    for name in ('ExhaustSocket_L', 'ExhaustSocket_R'):
        out += P.exhaust_tips(v.sockets[name], DEFAULTS['chrome'], lod, 0.14)
    return out


def popup_cover(lod):
    """Flush cover with the lamp box under it (hinge = rear top edge, +z
    forward). Open: -60 deg about +x, the cover lifts and the lamp faces ahead."""
    L, W, H = POD['length'], POD['width'] / 2, POD['height']
    # A shade darker than the body, with a black outline (CAR_ART_004 front view).
    out = [box(key('paint', 0.82), (-W, W), (-H, 0.006), (0.0, L), 0.01 if lod == 0 else 0, 1)]
    if lod < 2:
        t = 0.016
        for x0, x1, z0, z1 in ((-W, W, 0, t), (-W, W, L - t, L), (-W, -W + t, 0, L), (W - t, W, 0, L)):
            out.append(box(trim(BLACK), (x0, x1), (0.006, 0.014), (z0, z1)))
    if lod < 2:
        out.append(box(glow('#FFF1C8'), (-W + 0.03, W - 0.03), (-H - 0.008, -H), (0.04, L - 0.04)))
    return out


def nodes(v, lod):
    extra = []
    for s, name in ((1, 'Headlight_L'), (-1, 'Headlight_R')):
        hinge = (s * POD['x'], v.top(POD['z']) + 0.004, POD['z'])
        extra.append(dict(name=name, origin=hinge, parts=[tag(p, name) for p in popup_cover(lod)],
                          extras={'popup': {'axis': [1, 0, 0], 'open': -math.pi / 3, 'closed': 0}}))
    c = v.bp['cockpit']
    wheel, axis = P.steering_wheel(lod, 0.16, -0.6)
    extra.append(dict(name='SteeringWheel', origin=(c['seatX'], v.belt(0.55) + 0.02, 0.55), parts=wheel, extras={'axis': list(axis)}))
    return extra


def kits(v, lod):
    """K08 full louvre deck with a low lip (replaces the tall wing), K09 wide
    skirts and front canards."""
    deck = []
    n = 14 if lod == 0 else 7
    for i in range(n):
        z = -0.5 - i * (1.45 / n)
        deck.append(box(trim(BLACK), (-0.78, 0.78), (v.top(z) + 0.0, v.top(z) + 0.03), (z - 0.035, z + 0.035)))
    deck.append(prism(key('paint'), [(-2.0, 0.99), (-2.06, 1.07), (-2.14, 1.06), (-2.12, 0.95)], -0.94, 0.94, 0.01 if lod < 2 else 0, 1))
    wide = []
    for s in (1, -1):
        wide.append(box(trim(BLACK), sorted((s * (v.half(0) - 0.02), s * (v.half(0) + 0.07))), (0.2, 0.3), (-0.85, 0.85), 0.01 if lod < 2 else 0, 1))
        wide.append(prism(trim(BLACK), [(2.36, 0.28), (2.2, 0.36), (2.05, 0.36), (2.1, 0.28)], *sorted((s * 0.72, s * 0.92))))
    return [dict(name='Kit_K08', origin=(0, 0, 0), parts=[tag(p, 'Kit_K08') for p in deck], extras={'kit': 'K08', 'hides': ['Spoiler']}),
            dict(name='Kit_K09', origin=(0, 0, 0), parts=[tag(p, 'Kit_K09') for p in wide], extras={'kit': 'K09', 'hides': []})]
