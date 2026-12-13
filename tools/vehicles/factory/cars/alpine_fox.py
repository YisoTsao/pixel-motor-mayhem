"""V06 Alpine Fox (CAR_ART_003): compact retro rally hatch. Blue body with a
yellow lower band, wide yellow flares, yellow twin stripes and roof spoiler,
four round rally lamps on a bar ahead of the yellow bumper, silver skid plate,
black roof rack with a grey toolbox and a red jerry can, 37 / fox / Alpine Fox
script / checker livery.

Positions are read off the CAR_ART_003 views at the blueprint scale (side
view: 1 px = 4.92 mm on the 2x crop, nose at z 2.19; see the blueprint).
"""
import parts as P
from body import arch_cutters, cabin_cutter, arch_trim, greenhouse, tag, zone_loft
from geom import beam, box, prism, strip_on_top, tube
from materials import DEFAULTS, glow, key, tail, trim

STATUS = 'art-final'
BLACK = '#26282C'
WHEELS = {'tyre': 'offroad', 'rim': {'kind': 'round', 'spokes': 8}, 'rimColour': '#E8D5B5', 'cap': '#C63832'}
BAND = (0.6, 0.9)  # yellow band on the doors, between the blue sill strip and the blue body
FOX = [
    '..oooooo..',
    '.oOOooOOo.',
    'oOOOOOOOOo',
    'oOwOOOOwOo',
    'oOwwOOwwOo',
    '.oOOkkOOo.',
    '..oooooo..',
]
PEAKS = ['....1.....', '...111..1.', '..11111111', '.111111111']


def rack(lod):
    """Tubular rack on four legs with a toolbox and a jerry can."""
    if lod == 2:
        return [tag(box(trim(BLACK), (-0.76, 0.76), (1.97, 2.03), (-1.2, 0.3)), 'Roof'),
                tag(box(trim('#7B7F80'), (-0.55, 0.05), (2.03, 2.28), (-0.6, 0.05)), 'Roof'),
                tag(box(trim('#C9452E'), (0.1, 0.5), (2.03, 2.28), (-1.05, -0.65)), 'Roof')]
    n = (10, 6)[lod]
    c = trim(BLACK)
    out = []
    for x in (-0.76, 0.76):
        out.append(tube(c, (x, 2.03, 0.32), (x, 2.03, -1.22), 0.025, n))
        for z in (0.2, -1.1):
            out.append(beam(c, (x * 0.94, 1.87, z), (x, 2.03, z), 0.04))
    for z in (0.3, -0.15, -0.65, -1.2):
        out.append(tube(c, (-0.76, 2.0, z), (0.76, 2.0, z), 0.02, n))
    grey, red = trim('#7B7F80'), trim('#C9452E')
    b = 0.02 if lod == 0 else 0
    out.append(box(grey, (-0.55, 0.05), (2.02, 2.28), (-0.6, 0.05), b, 1))
    out.append(box(trim('#5A5E60'), (-0.56, 0.06), (2.2, 2.23), (-0.61, 0.06)))
    out.append(box(red, (0.1, 0.5), (2.02, 2.3), (-1.05, -0.65), b, 1))
    out.append(box(red, (0.24, 0.36), (2.3, 2.34), (-0.8, -0.7)))
    if lod == 0:
        # White X on the can's outer side.
        white = trim('#F2EEE4')
        out.append(beam(white, (0.505, 2.08, -0.72), (0.505, 2.26, -0.98), 0.025))
        out.append(beam(white, (0.505, 2.26, -0.72), (0.505, 2.08, -0.98), 0.025))
    return [tag(p, 'Roof') for p in out]


def front_end(v, lod):
    face = v.top_pts[0][0]
    b = 0.02 if lod < 2 else 0
    out = [tag(box(trim(BLACK), (-0.52, 0.52), (0.93, 1.1), (face - 0.02, face + 0.02), b, 1), 'FrontBumper')]
    if lod < 2:
        for i in range(3):
            y = 0.96 + i * 0.045
            out.append(tag(box(trim('#3E4248'), (-0.48, 0.48), (y, y + 0.02), (face + 0.015, face + 0.03)), 'FrontBumper'))
    for s, node in ((1, 'Headlight_L'), (-1, 'Headlight_R')):
        out += P.square_lamp(s * 0.68, 1.01, face + 0.02, 0.22, 0.15, lod, glow('#FFF1C8'), '#C9CDD0', node)
    # Yellow bumper, the black rally bar with four round lamps, silver skid plate.
    out.append(tag(box(key('paint2'), (-1.0, 1.0), (0.6, 0.83), (face - 0.12, face + 0.1), 0.05 if lod < 2 else 0, 2 if lod == 0 else 1), 'FrontBumper'))
    out.append(tag(box(trim(BLACK), (-0.66, 0.66), (0.68, 0.74), (face + 0.1, face + 0.18), b, 1), 'FrontBumper'))
    for x in (-0.47, -0.16, 0.16, 0.47):
        out += P.round_lamp(x, 0.79, v.nose - 0.02, 0.11, lod, glow('#FFF4D2'), BLACK, 'FrontBumper')
    # Kept inside the front tyres' sweep at full lock.
    out.append(tag(prism(trim('#B9B7AE'), [(face + 0.08, 0.5), (face + 0.06, 0.6), (face - 0.16, 0.6), (face - 0.16, 0.42)], -0.46, 0.46, b, 1), 'Chassis'))
    if lod < 2:
        for x in (-0.3, -0.1, 0.1, 0.3):
            out.append(tag(box(trim('#3E4248'), (x - 0.05, x + 0.05), (0.5, 0.55), (face + 0.07, face + 0.085)), 'Chassis'))
    for x in (-0.45, 0.45):
        out.append(tag(box(trim(BLACK), (x - 0.12, x + 0.12), (v.top(1.05) - 0.005, v.top(1.05) + 0.025), (0.95, 1.15)), 'Hood'))
    return out


def rear_end(v, lod):
    tz = v.tail
    out = []
    for s, node in ((1, 'Taillight_L'), (-1, 'Taillight_R')):
        out += P.tail_bar(*sorted((s * 0.62, s * 0.88)), 1.0, 1.2, tz - 0.01, 2, [tail('#D8432F'), glow('#E8862A')] if s < 0 else [glow('#E8862A'), tail('#D8432F')], node)
    out.append(tag(box(trim('#2D4F86'), (-0.4, 0.4), (1.0, 1.18), (tz - 0.025, tz - 0.005), 0.01 if lod == 0 else 0), 'Decals'))
    if lod == 0:
        rows = PEAKS
        for r, row in enumerate(rows):
            for c, ch in enumerate(row):
                if ch == '1':
                    x = (c - 4.5) * 0.04
                    out.append(tag(box(trim('#F2EEE4'), (x - 0.019, x + 0.019), (1.12 - r * 0.03, 1.15 - r * 0.03), (tz - 0.032, tz - 0.024)), 'Decals'))
    out.append(tag(box(key('paint2'), (-1.0, 1.0), (0.6, 0.86), (tz - 0.1, tz + 0.16), 0.05 if lod < 2 else 0, 2 if lod == 0 else 1), 'RearBumper'))
    if lod < 2:
        for i in range(8):
            for row in range(2):
                if (i + row) % 2 == 0:
                    x = (i - 3.5) * 0.08
                    out.append(tag(box(trim('#1E2124'), (x - 0.04, x + 0.04), (0.7 + row * 0.06, 0.76 + row * 0.06), (tz - 0.106, tz - 0.098)), 'Decals'))
    out.append(tag(box(trim(BLACK), (-0.86, 0.86), (0.42, 0.62), (tz - 0.05, tz + 0.15), 0.02 if lod < 2 else 0, 1), 'RearBumper'))
    # Yellow roof spoiler over the hatch.
    out.append(tag(prism(key('paint2'), [(-1.3, 1.84), (-1.38, 1.91), (-1.74, 1.85), (-1.72, 1.77), (-1.45, 1.8)], -0.86, 0.86, 0.015 if lod == 0 else 0, 1), 'Spoiler'))
    return out


def sides(v, lod):
    out = []
    for s in (1, -1):
        out += P.mirror(s * (v.half(0.7) + 0.012), 1.33, 0.7, key('paint2'), lod, 1.5)
        if lod == 0:
            for z in (v.gh['pillarA'][0] - 0.03, v.gh['pillarB'] - 0.02):
                out.append(P.side_band(v, s, z + 0.006, z - 0.006, 0.42, v.belt(z) - 0.02, trim('#1C3560'), 'Body'))
            out.append(tag(box(trim('#1C3560'), sorted((s * (v.half(-0.25) + 0.002), s * (v.half(-0.25) + 0.016))), (1.2, 1.23), (-0.32, -0.2)), 'Body'))
        if lod < 2:
            out.append(P.side_band(v, s, 1.6, -1.7, 0.93, 0.955, key('paint2')))
        out += P.side_plate(v, s, 0.36, 0.95, 0.57, 0.46, '37', key('decal'), trim('#1E2124'), lod, 0.07, outline=trim('#1E2124'))
        out += P.side_pixels(v, s, -0.16, 0.8, 0.036, FOX, {'o': trim('#F2E4C6'), 'O': trim('#E06A26'), 'w': trim('#FFFFFF'), 'k': trim('#1E2124')}, lod)
        out += P.side_text(v, s, -0.95, 1.2, 0.02, 'ALPINE FOX', key('decal'), lod)
        out += P.side_pixels(v, s, -1.08, 1.33, 0.022, PEAKS, {'1': key('decal')}, lod)
        out += P.checker(v, s, -0.29, -0.71, 0.57, 0.045, trim('#1E2124'), 2, lod)
    return out


def build(v, lod):
    paint, paint2 = key('paint'), key('paint2')
    out = []
    cut = arch_cutters(v, lod) + cabin_cutter(v, lod)
    for colour, yr in ((paint, (0, BAND[0])), (paint2, BAND), (paint, (BAND[1], 99))):
        piece = zone_loft(v, colour, y_range=yr, lod=lod)
        if piece:
            piece.cutters = cut
            out.append(tag(piece, 'Body'))
    out += arch_trim(v, paint2, lod, 0.22)
    out += greenhouse(v, paint, key('glass', v.colour('glass', '#5B6390')), lod, 0.075, 0.86, trim(BLACK))
    for x0, x1 in ((0.04, 0.2), (-0.2, -0.04)):
        out.append(tag(strip_on_top(paint2, v.top, x0, x1, 1.86, 0.86, step=(0.12, 0.3, 0.5)[lod]), 'Decals'))
        out.append(tag(strip_on_top(paint2, v.top, x0, x1, 0.22, -1.3, lift=0.004, step=(0.12, 0.3, 0.5)[lod]), 'Decals'))
    out += rack(lod) + front_end(v, lod) + rear_end(v, lod) + sides(v, lod)
    out += P.interior(v, lod)
    out += P.exhaust_tips(v.sockets['ExhaustSocket_R'], DEFAULTS['chrome'], lod, 0.16)
    return out


def nodes(v, lod):
    c = v.bp['cockpit']
    wheel, axis = P.steering_wheel(lod, 0.17, -0.5)
    return [dict(name='SteeringWheel', origin=(c['seatX'], v.belt(0.45) + 0.06, 0.45), parts=wheel, extras={'axis': list(axis)})]


def kits(v, lod):
    """K06 tubular bull bar around the rally lamps, K07 mud kit: flaps and a
    steel rally bumper with a red tow hook (replaces the yellow rear bumper)."""
    n = (10, 6, 4)[lod]
    face = v.top_pts[0][0]
    c = trim(BLACK)
    bar = []
    zf = v.nose + 0.08
    for x in (-0.62, 0.62):
        bar.append(tube(c, (x, 0.45, face + 0.08), (x, 0.98, zf), 0.035, n))
    bar.append(tube(c, (-0.62, 0.98, zf), (0.62, 0.98, zf), 0.035, n))
    bar.append(tube(c, (-0.62, 0.62, zf + 0.02), (0.62, 0.62, zf + 0.02), 0.03, n))
    mud = []
    red = trim('#C9452E')
    for z in (v.base / 2 - 0.5, -v.base / 2 - 0.5):
        for s in (1, -1):
            x0, x1 = sorted((s * 0.72, s * 0.98))
            mud.append(box(trim('#1E1F22'), (x0, x1), (0.18, 0.5), (z - 0.015, z + 0.015)))
            mud.append(box(red, (x0 + 0.03, x1 - 0.03), (0.38, 0.46), (z - 0.02, z + 0.02)))
    tz = v.tail
    mud.append(box(trim('#3A3D42'), (-0.98, 0.98), (0.46, 0.74), (tz - 0.1, tz + 0.14), 0.02 if lod < 2 else 0, 1))
    for s in (1, -1):
        mud.append(box(key('paint2'), sorted((s * 0.86, s * 1.0)), (0.46, 0.74), (tz - 0.11, tz + 0.12)))
    mud.append(tube(red, (0, 0.5, tz - 0.08), (0, 0.5, tz - 0.22), 0.035, n))
    return [dict(name='Kit_K06', origin=(0, 0, 0), parts=[tag(p, 'Kit_K06') for p in bar], extras={'kit': 'K06', 'hides': []}),
            dict(name='Kit_K07', origin=(0, 0, 0), parts=[tag(p, 'Kit_K07') for p in mud], extras={'kit': 'K07', 'hides': ['RearBumper']})]
