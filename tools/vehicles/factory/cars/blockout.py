"""Generic blockout from a blueprint alone: body loft, arches, glasshouse,
lamps, bumpers, stock wing and exhaust tips. Used to prove the factory reads
every blueprint (Phase 2); each car gets its own module in Phase 5, which
replaces this (status 'blockout' in the asset json until then)."""
import parts as P
from body import arch_cutters, arch_trim, greenhouse, tag, zone_loft
from materials import DEFAULTS, key, tail, trim

WHEELS = {'tyre': 'street', 'rim': {'kind': 'round', 'spokes': 8}, 'rimColour': '#E8D5B5', 'cap': '#C63832'}


def build(v, lod):
    paint = key('paint')
    out = []
    body = zone_loft(v, paint, lod=lod)
    body.cutters = arch_cutters(v, lod)
    out.append(tag(body, 'Body'))
    out += arch_trim(v, key('paint2') if 'paint2' in v.mat else paint, lod)
    if v.gh:
        out += greenhouse(v, paint, key('glass', v.colour('glass', DEFAULTS['glass'])), lod)
    dark = trim(v.colour('trim', '#2E3035'))
    nose, tail_z = v.nose, v.tail
    yf = v.top(nose - 0.05)
    out.append(P.bumper(v.half(nose) * 0.95, max(0.2, v.bottom(nose)), max(0.2, v.bottom(nose)) + 0.2, nose - 0.1, nose + 0.03, dark, lod))
    for s in (1, -1):
        out += P.round_lamp(s * v.half(nose) * 0.62, max(yf - 0.14, v.bottom(nose) + 0.28), nose, 0.08, lod,
                            node='Headlight_L' if s > 0 else 'Headlight_R')
        yt = v.top(tail_z + 0.05) - 0.12
        out += P.tail_bar(*sorted((s * 0.3, s * v.half(tail_z) * 0.85)), yt - 0.08, yt, tail_z + 0.005, 2, tail(),
                          'Taillight_L' if s > 0 else 'Taillight_R')
    out.append(P.bumper(v.half(tail_z) * 0.95, max(0.25, v.bottom(tail_z)), max(0.25, v.bottom(tail_z)) + 0.2, tail_z - 0.03, tail_z + 0.1,
                        dark, lod, 'RearBumper'))
    spoiler = v.sockets.get('SpoilerSocket')
    if spoiler and spoiler.get('occupied'):
        x, y, z = spoiler['pos']
        out += P.wing(z, y + 0.4, v.dim['width'] * 0.82, 0.42, paint, dark, v.dim['width'] * 0.3, 0.4, lod)
    for name, sock in v.sockets.items():
        if name.startswith('ExhaustSocket'):
            out += P.exhaust_tips(sock, DEFAULTS['chrome'], lod)
    out += P.interior(v, lod)
    return out


def nodes(v, lod):
    c = v.bp['cockpit']
    if not v.gh:
        return []
    wheel, axis = P.steering_wheel(lod)
    za0 = v.gh['pillarA'][0]
    return [dict(name='SteeringWheel', origin=(c['seatX'], v.belt(za0) + 0.05, za0 - 0.4), parts=wheel, extras={'axis': list(axis)})]
