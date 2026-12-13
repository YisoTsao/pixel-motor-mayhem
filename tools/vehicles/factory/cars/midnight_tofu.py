"""V05 Midnight Runner (CAR_ART_002): cream-over-black three-door hatch with
flip-up headlamps, ducktail, amber corners and a 67 / mountain livery.

Phase 3 build. Every position below is read off the CAR_ART_002 views at the
blueprint scale (side view: 1 px = 4.18 mm on the 980 px crop, nose at z 2.02).
"""
import math

import parts as P
from body import arch_cutters, cabin_cutter, arch_trim, greenhouse, tag, zone_loft
from geom import box, loft, prism, section, stations
from materials import DEFAULTS, glow, key, tail, trim

SPLIT = 0.71          # black lower body / cream upper body
BUMPER = '#2F2F33'    # bumpers, ducktail, mirrors: a shade darker than the paint2 body
RUBBER = '#26262A'    # window surrounds, seams
AMBER = '#E8862A'
RED = '#D8432F'
FOG = '#FFCF3F'
# Red mountain with a jagged snow cap (CAR_ART_002 decal sheet).
MOUNTAIN = [
    '......rrrr......',
    '....rrwwwwrr....',
    '...rrwwwwwwrr...',
    '..rrwrwwrwwwrr..',
    '.rrrrrwrrrwrrrr.',
    'rrrrrrrrrrrrrrrr',
]

# Art passed Blender + WebGL visual QA against CAR_ART_002 (Phase 3); the
# in-game check comes with the runtime integration (Phase 4).
STATUS = 'art-final'

WHEELS = {
    'tyre': 'street',
    'rim': {'kind': 'flat', 'spokes': 6},
    'rimColour': '#34343A',
    'cap': '#C63832',
}

POD = dict(x=0.6, z=1.46, length=0.31, width=0.3, height=0.115)


def hood_panel(v, lod):
    """Black hood skin over the cream front end: narrower than the body so the
    fender tops stay cream (CAR_ART_002 front and top views), wrapping down
    the nose between the lamp pods."""
    zs = [z for z in stations(v.top_pts, step=(0.15, 0.3, 0.5)[lod], extra=[0.8, 1.92]) if 0.8 <= z <= 1.92]
    rings = [section(z, v.half(z) - 0.1, v.top(z) - 0.03, v.top(z) + 0.012, 1, 0.99, 0.01, 0.012) for z in zs]
    face = v.top_pts[0][0]
    # The hood's leading edge drops down the nose between the pods (front view).
    return [tag(loft(key('paint2'), rings, 0.008 if lod == 0 else 0, 1), 'Hood'),
            tag(prism(key('paint2'), [(face + 0.014, 0.76), (face + 0.014, 0.875), (face - 0.06, 0.948), (face - 0.16, 0.955), (face - 0.16, 0.76)],
                      -0.62, 0.62, 0.012 if lod == 0 else 0), 'Hood')]


def front_end(v, lod):
    nose = v.nose
    b = 0.025 if lod < 2 else 0
    # Wrap-around bumper: flush with the nose, rounded, lamps set into its face.
    face = v.top_pts[0][0]  # body nose face
    out = [tag(box(trim(BUMPER), (-0.91, 0.91), (0.23, 0.56), (face - 0.18, nose), 0.05 if lod < 2 else 0, 2 if lod == 0 else 1), 'FrontBumper')]
    out.append(tag(box(trim('#1C1C1F'), (-0.36, 0.36), (0.44, 0.49), (nose - 0.005, nose + 0.007)), 'FrontBumper'))
    for s in (1, -1):
        out += P.square_lamp(s * 0.64, 0.465, nose, 0.2, 0.05, lod, glow(AMBER), RUBBER, 'FrontBumper')
        out += P.square_lamp(s * 0.5, 0.31, nose, 0.15, 0.07, lod, glow(FOG), RUBBER, 'FrontBumper')
        # Amber marker at the fender corner, front face and side.
        out.append(tag(box(glow(AMBER), sorted((s * 0.79, s * 0.86)), (0.7, 0.78), (face - 0.005, face + 0.01)), 'Body'))
        out.append(tag(box(glow(AMBER), sorted((s * (v.half(1.86) - 0.005), s * (v.half(1.86) + 0.008))), (0.72, 0.78), (1.78, 1.93)), 'Body'))
    return out


def rear_end(v, lod):
    tz = v.tail
    b = 0.025 if lod < 2 else 0
    out = [tag(box(trim(BUMPER), (-0.91, 0.91), (0.3, 0.6), (tz - 0.04, tz + 0.2), 0.05 if lod < 2 else 0, 2 if lod == 0 else 1), 'RearBumper')]
    # Black lamp panel across the tail with three cells a side and a cream plate.
    out.append(tag(box(trim(RUBBER), (-0.86, 0.86), (0.6, 0.9), (tz - 0.012, tz + 0.02), 0.008 if lod == 0 else 0), 'RearBumper'))
    for s, node in ((1, 'Taillight_L'), (-1, 'Taillight_R')):
        cells = [tail(RED), tail(RED), glow(AMBER)]
        # tail_bar runs from -x to +x: amber ends up outboard on both sides.
        out += P.tail_bar(*sorted((s * 0.3, s * 0.82)), 0.65, 0.85, tz - 0.012, 3, cells if s > 0 else cells[::-1], node)
        out.append(tag(box(glow(AMBER), sorted((s * (v.half(-1.98) - 0.005), s * (v.half(-1.98) + 0.008))), (0.66, 0.84), (-2.0, -1.93)), 'Body'))
    out.append(tag(box(key('decal'), (-0.22, 0.22), (0.67, 0.83), (tz - 0.026, tz - 0.012)), 'Decals'))
    # Ducktail: black wedge along the hatch foot, full width, kicked up.
    duck = [(-1.7, v.top(-1.7) - 0.03), (-1.86, 1.34), (-2.01, 1.32), (-2.02, 1.17), (-1.9, 1.16)]
    out.append(tag(prism(trim(BUMPER), duck, -0.9, 0.9, 0.015 if lod == 0 else 0, 2 if lod == 0 else 1), 'Spoiler'))
    return out


def sides(v, lod):
    out = []
    za0 = v.gh['pillarA'][0]
    number = next(item['text'] for item in v.bp['livery'] if item['id'] == 'number')
    for s in (1, -1):
        out += P.mirror(s * (v.half(0.66) + 0.015), 1.1, 0.64, trim(BUMPER), lod, 1.6)
        if lod == 0:
            # Door shut lines and the handle (CAR_ART_002 side view).
            for z in (za0 - 0.02, v.gh['pillarB'] + 0.03):
                out.append(P.side_band(v, s, z + 0.006, z - 0.006, 0.28, v.belt(z) - 0.02, trim(RUBBER), 'Body'))
            out.append(tag(box(trim(RUBBER), sorted((s * (v.half(-0.5) + 0.002), s * (v.half(-0.5) + 0.018))), (0.97, 1.0), (-0.58, -0.44)), 'Body'))
        # Livery: Number plate across the split, mountain badge, black pinstripe, checker.
        out += P.side_plate(v, s, -0.25, 0.73, 0.5, 0.37, number, key('decal'), trim('#1E2124'), lod, 0.07, outline=trim('#1E2124'))
        out += P.side_pixels(v, s, 0.33, 0.75, 0.032, MOUNTAIN, {'r': trim('#C43A2C'), 'w': trim('#F5F0E6')}, lod)
        if lod < 2:
            out.append(P.side_band(v, s, 1.0, -1.25, 0.795, 0.815, trim(RUBBER)))
        out += P.checker(v, s, -1.32, -1.84, 0.87, 0.085, trim('#1E2124'), 2, lod)
    return out


def cabin_extras(v, lod):
    """Rear bench behind the front buckets (seen through the hatch glass)."""
    if lod:
        return []
    red, cream = trim(v.colour('interior', '#B43D2F')), trim(DEFAULTS['cream'])
    out = [box(red, (-0.7, 0.7), (0.55, 0.68), (-1.25, -0.8), 0.02, 1),
           prism(red, [(-1.3, 0.62), (-1.38, 0.62), (-1.5, 1.2), (-1.42, 1.2)], -0.7, 0.7, 0.02, 1)]
    out += [box(cream, (x - 0.16, x + 0.16), (0.681, 0.69), (-1.2, -0.85)) for x in (-0.38, 0.38)]
    return [tag(p, 'Interior') for p in out]


def build(v, lod):
    paint, paint2 = key('paint'), key('paint2')
    out = []
    cut = arch_cutters(v, lod) + cabin_cutter(v, lod)
    for colour, yr in ((paint2, (0, SPLIT)), (paint, (SPLIT, 99))):
        piece = zone_loft(v, colour, y_range=yr, lod=lod)
        piece.cutters = cut
        out.append(tag(piece, 'Body'))
    out += arch_trim(v, paint2, lod, 0.11)
    out += hood_panel(v, lod)
    # Strong tumblehome: roof about 60 % of the body width (CAR_ART_002 front view).
    out += greenhouse(v, paint, key('glass', v.colour('glass', DEFAULTS['glass'])), lod, 0.075, 0.76, trim(RUBBER))
    out += front_end(v, lod) + rear_end(v, lod) + sides(v, lod)
    out += P.interior(v, lod) + cabin_extras(v, lod)
    out += P.exhaust_tips(v.sockets['ExhaustSocket_L'], DEFAULTS['chrome'], lod, 0.14)
    return out


def popup_pod(lod):
    """Lamp pod in its hinge frame (hinge = rear top edge, +z forward).
    Closed: black lid on the hood, cream lens showing on the front face (as in
    the CAR_ART_002 hero and front views). Open: -90 deg about +x, the pod
    stands up and the lit lamp on its underside faces forward."""
    L, W, H = POD['length'], POD['width'] / 2, POD['height']
    b = 0.012 if lod == 0 else 0
    out = [box(key('paint2'), (-W, W), (-0.03, H - 0.03), (0.0, L), b, 2 if lod == 0 else 1)]
    out.append(box(trim('#F3E7C9'), (-W + 0.025, W - 0.025), (0.0, H - 0.05), (L - 0.004, L + 0.008)))
    if lod < 2:
        out.append(box(glow(), (-W + 0.025, W - 0.025), (-0.038, -0.03), (0.03, L - 0.03)))
    return out


def nodes(v, lod):
    """Pivot nodes with their own origin: pop-up lamps and the steering wheel."""
    extra = []
    for s, name in ((1, 'Headlight_L'), (-1, 'Headlight_R')):
        hinge = (s * POD['x'], v.top(POD['z']) + 0.012, POD['z'])
        extra.append(dict(name=name, origin=hinge, parts=[tag(p, name) for p in popup_pod(lod)],
                          extras={'popup': {'axis': [1, 0, 0], 'open': -math.pi / 2, 'closed': 0}}))
    c = v.bp['cockpit']
    wheel, axis = P.steering_wheel(lod, 0.165, -0.5)
    extra.append(dict(name='SteeringWheel', origin=(c['seatX'], v.belt(0.35) + 0.08, 0.35), parts=wheel,
                      extras={'axis': list(axis)}))
    return extra



def kits(v, lod):
    """K04 vented carbon hood (replaces the black hood skin), K05 touge aero
    (front lip, side skirts, rear diffuser)."""
    carbon = trim('#2A2C31')
    zs = [z for z in stations(v.top_pts, step=(0.15, 0.3, 0.5)[lod], extra=[0.8, 1.92]) if 0.8 <= z <= 1.92]
    rings = [section(z, v.half(z) - 0.1, v.top(z) - 0.03, v.top(z) + 0.014, 1, 0.99, 0.01, 0.012) for z in zs]
    hood = [loft(carbon, rings, 0.008 if lod == 0 else 0, 1)]
    face = v.top_pts[0][0]
    hood.append(prism(carbon, [(face + 0.016, 0.76), (face + 0.016, 0.875), (face - 0.06, 0.95), (face - 0.16, 0.957), (face - 0.16, 0.76)], -0.62, 0.62))
    if lod < 2:
        for x in (-0.3, 0.3):
            for i in range(3):
                z = 1.2 + i * 0.09
                hood.append(box(trim('#121316'), (x - 0.16, x + 0.16), (v.top(z) + 0.012, v.top(z) + 0.02), (z - 0.025, z + 0.025)))
        for x in (-0.6, 0.6):
            hood.append(box(trim(DEFAULTS['chrome']), (x - 0.025, x + 0.025), (v.top(1.85) + 0.012, v.top(1.85) + 0.03), (1.82, 1.87)))
    aero = [box(trim('#1E1F22'), (-0.86, 0.86), (0.2, 0.25), (v.nose - 0.12, v.nose + 0.04), 0.01 if lod < 2 else 0, 1)]
    for s in (1, -1):
        aero.append(box(trim('#1E1F22'), sorted((s * (v.half(0) - 0.02), s * (v.half(0) + 0.04))), (0.2, 0.3), (-0.75, 0.75), 0.01 if lod < 2 else 0, 1))
    for i in range(5 if lod < 2 else 2):
        x = (i - 2) * 0.16
        aero.append(box(trim('#1E1F22'), (x - 0.015, x + 0.015), (0.24, 0.36), (v.tail - 0.1, v.tail + 0.2)))
    return [dict(name='Kit_K04', origin=(0, 0, 0), parts=[tag(p, 'Kit_K04') for p in hood], extras={'kit': 'K04', 'hides': ['Hood']}),
            dict(name='Kit_K05', origin=(0, 0, 0), parts=[tag(p, 'Kit_K05') for p in aero], extras={'kit': 'K05', 'hides': []})]
