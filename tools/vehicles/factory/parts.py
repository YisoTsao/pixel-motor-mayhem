"""Shared part generators: Interior, Seat, Steering Wheel, Headlight,
Taillight, Spoiler, Exhaust, Engine, Suspension and Decal builders.

Every function returns Parts tagged with the GLB node they belong to
(body.tag). Positions are game metres in the car frame.
"""
import math

from body import tag
from geom import Part, beam, box, disc_x, disc_z, prism, revolve, rounded_rect, tube
from materials import DEFAULTS, glow, tail, trim

# 3x5 pixel digits (the hybrid style keeps pixels for numbers and badges).
FONT = {
    '0': ['111', '101', '101', '101', '111'], '1': ['010', '110', '010', '010', '111'],
    '2': ['111', '001', '111', '100', '111'], '3': ['111', '001', '111', '001', '111'],
    '4': ['101', '101', '111', '001', '001'], '5': ['111', '100', '111', '001', '111'],
    '6': ['111', '100', '111', '101', '111'], '7': ['111', '001', '010', '010', '010'],
    '8': ['111', '101', '111', '101', '111'], '9': ['111', '101', '111', '001', '111'],
    # Letters for short scripts on the doors (ALPINE FOX, HOT DEVIL, SUGAR RUSH).
    'A': ['010', '101', '111', '101', '101'], 'D': ['110', '101', '101', '101', '110'],
    'E': ['111', '100', '110', '100', '111'], 'F': ['111', '100', '110', '100', '100'],
    'G': ['111', '100', '101', '101', '111'], 'H': ['101', '101', '111', '101', '101'],
    'I': ['111', '010', '010', '010', '111'], 'L': ['100', '100', '100', '100', '111'],
    'N': ['101', '111', '111', '111', '101'], 'O': ['111', '101', '101', '101', '111'],
    'P': ['110', '101', '110', '100', '100'], 'R': ['110', '101', '110', '101', '101'],
    'S': ['111', '100', '111', '001', '111'], 'T': ['111', '010', '010', '010', '010'],
    'U': ['101', '101', '101', '101', '111'], 'V': ['101', '101', '101', '101', '010'],
    'X': ['101', '101', '010', '101', '101'], ' ': ['000', '000', '000', '000', '000'],
}


# --- interior -----------------------------------------------------------------

def seat(x, hip_y, hip_z, shell, cushion, lod=0, height=0.82):
    """Bucket seat: cushion, raked back with side bolsters, headrest. `height`
    is hip to headrest top (0.82 m); low cars pass less so it clears the roof."""
    b = 0.02 if lod == 0 else 0
    k = height / 0.82
    back_top = hip_y + 0.62 * k
    parts = [box(shell, (x - 0.22, x + 0.22), (hip_y - 0.08, hip_y + 0.02), (hip_z - 0.05, hip_z + 0.42), b, 1)]
    back = [(hip_z - 0.02, hip_y), (hip_z - 0.1, hip_y), (hip_z - 0.24, back_top), (hip_z - 0.14, back_top)]
    parts.append(prism(shell, back, x - 0.23, x + 0.23, b, 1))
    if lod == 0:
        parts.append(prism(cushion, [(hip_z - 0.0, hip_y + 0.05), (hip_z - 0.03, hip_y + 0.05),
                                     (hip_z - 0.15, hip_y + 0.52 * k), (hip_z - 0.12, hip_y + 0.52 * k)], x - 0.12, x + 0.12))
        parts.append(box(cushion, (x - 0.13, x + 0.13), (hip_y + 0.021, hip_y + 0.035), (hip_z + 0.02, hip_z + 0.36)))
    parts.append(box(shell, (x - 0.12, x + 0.12), (back_top + 0.04 * k, hip_y + height), (hip_z - 0.26, hip_z - 0.16), b, 1))
    return [tag(p, 'Interior') for p in parts]


def interior(v, lod=0):
    """Seats and a dark floor in the hollow cabin (body.cabin_cutter); nothing
    else, so the driver and seats read clearly (2026-12-12, user)."""
    from body import cabin_floor, cabin_half
    c = v.bp['cockpit']
    shell = trim(v.colour('interior', '#9E2B27'))
    cushion = trim(DEFAULTS['cream'])
    hip_y, hip_z = c['hip']
    # Headrest top stays 10 cm under the roof at the seat.
    height = min(0.82, v.top(hip_z - 0.2) - 0.1 - hip_y)
    parts = []
    for x in (c['seatX'], -c['seatX']):
        parts += seat(x, hip_y, hip_z, shell, cushion, lod, height)
    if v.gh:
        for floor, z0, z1 in cabin_floor(v):
            half = cabin_half(v, z0, z1)
            parts.append(tag(box(trim(DEFAULTS['interior_dark']), (-half, half), (floor, floor + 0.01), (z0, z1)), 'Interior'))
    return parts


def steering_wheel(lod=0, radius=0.17, rake=-0.42):
    if lod >= 1:  # invisible past 15 m
        return [], (0.0, 1.0, 0.0)
    """Wheel in its own frame: rim, three spokes, column stub. Origin = hub,
    axis tilted back by `rake` about x. Returns (parts, axis)."""
    n = (18, 12)[lod]
    ring = [(radius + 0.016 * math.cos(a), 0.016 * math.sin(a)) for a in (i * 2 * math.pi / 6 for i in range(6))]
    parts = [revolve(trim('#24282D'), [(r, h) for r, h in ring], n, 'y')]
    for a in (math.pi / 2, math.pi * 7 / 6, math.pi * 11 / 6):
        parts.append(beam(trim('#3A3F46'), (0, 0, 0), (radius * math.cos(a), 0, radius * math.sin(a)), 0.022))
    parts.append(revolve(trim('#C9D1D3'), [(0.035, -0.012), (0.035, 0.012), (0.008, 0.012), (0.008, -0.012)], 10, 'y'))
    # The wheel is modelled facing +y; tilt it so it faces the driver (-z, up).
    tilt = math.pi / 2 + rake
    for p in parts:
        for vert in p.bm.verts:
            bx, by, bz = vert.co  # Blender coords (x, -z, y)
            gy, gz = bz, -by
            ny, nz = gy * math.cos(tilt) - gz * math.sin(tilt), gy * math.sin(tilt) + gz * math.cos(tilt)
            vert.co = (bx, -nz, ny)
    axis = (0.0, math.cos(tilt), math.sin(tilt))
    return [tag(p, 'SteeringWheel') for p in parts], axis


# --- lights ---------------------------------------------------------------------

def round_lamp(x, y, z, r, lod=0, lamp=None, bezel=DEFAULTS['chrome'], node='Headlight_L'):
    n = (20, 12, 8)[lod]
    return [tag(disc_z(trim(bezel), x, y, z - 0.03, z + 0.012, r + 0.018, n), node),
            tag(disc_z(lamp or glow(), x, y, z + 0.012, z + 0.02, r, n), node)]


def square_lamp(x, y, z, w, h, lod=0, lamp=None, frame='#2E3035', node='Headlight_L'):
    return [tag(box(trim(frame), (x - w / 2 - 0.015, x + w / 2 + 0.015), (y - h / 2 - 0.015, y + h / 2 + 0.015), (z - 0.03, z + 0.01),
                    0.008 if lod == 0 else 0), node),
            tag(box(lamp or glow(), (x - w / 2, x + w / 2), (y - h / 2, y + h / 2), (z + 0.01, z + 0.018)), node)]


def tail_bar(x0, x1, y0, y1, z, segments=3, colour=None, node='Taillight_L'):
    """Rear lamp bar facing -z, split into cells with a dark frame."""
    parts = [tag(box(trim('#2E3035'), (x0 - 0.012, x1 + 0.012), (y0 - 0.012, y1 + 0.012), (z - 0.01, z + 0.02)), node)]
    cell = (x1 - x0) / segments
    for i in range(segments):
        a, b = x0 + i * cell + 0.006, x0 + (i + 1) * cell - 0.006
        col = colour[i] if isinstance(colour, list) else (colour or tail())
        parts.append(tag(box(col, (a, b), (y0, y1), (z - 0.018, z - 0.01)), node))
    return parts


# --- body hardware --------------------------------------------------------------

def bumper(x_half, y0, y1, z0, z1, colour, lod=0, node='FrontBumper'):
    return tag(box(colour, (-x_half, x_half), (y0, y1), (min(z0, z1), max(z0, z1)), 0.03 if lod < 2 else 0, 2 if lod == 0 else 1), node)


def mirror(x, y, z, colour, lod=0, size=1.0):
    if lod == 2:
        return []
    s = 1 if x > 0 else -1
    k = size
    return [tag(beam(colour, (x - s * 0.06, y - 0.02, z), (x, y + 0.03, z - 0.02), 0.03), 'Mirrors'),
            tag(box(colour, sorted((x, x + s * 0.1 * k)), (y, y + 0.08 * k), (z - 0.06 * k, z + 0.02 * k), 0.015 if lod == 0 else 0), 'Mirrors')]


def wing(z, y_top, span, chord, colour, post_colour, posts_x, post_h, lod=0, node='Spoiler'):
    """Rear wing: aerofoil blade with end plates on two posts."""
    blade = [(z + chord / 2, y_top - 0.02), (z + chord / 2 - 0.04, y_top), (z - chord / 2, y_top + 0.015),
             (z - chord / 2, y_top - 0.035), (z + chord / 2 - 0.05, y_top - 0.05)]
    parts = [tag(prism(colour, blade, -span / 2, span / 2, 0.012 if lod == 0 else 0), node)]
    for s in (1, -1):
        parts.append(tag(box(post_colour, sorted((s * span / 2, s * (span / 2 + 0.025))), (y_top - 0.11, y_top + 0.04),
                             (z - chord / 2 - 0.02, z + chord / 2)), node))
        x = s * posts_x
        parts.append(tag(prism(post_colour, [(z + 0.06, y_top - post_h), (z - 0.08, y_top - post_h), (z - 0.06, y_top - 0.03),
                                             (z + 0.02, y_top - 0.03)], x - 0.025, x + 0.025, 0.006 if lod == 0 else 0), node))
    return parts


def exhaust_tips(socket, colour=DEFAULTS['chrome'], lod=0, length=0.18):
    """Round tips along a socket's dir; several tips spread across x (rear
    exits) or along z (side exits)."""
    x, y, z = socket['pos']
    d = socket.get('dir', [0, 0, -1])
    if len(d) == 2:
        d = [d[0], 0, d[1]]
    r, count, gap = socket.get('r', 0.05), socket.get('tips', 1), socket.get('tipSpacing', 0.15)
    side_exit = abs(d[2]) > 0.8 and abs(x) > 0.6 and socket['pos'][2] > -1.6
    parts = []
    for i in range(count):
        o = (i - (count - 1) / 2) * gap
        cx, cz = (x, z + o) if side_exit else (x + o, z)
        tip = (cx, y, cz)
        back = (cx - d[0] * length, y - d[1] * length, cz - d[2] * length)
        n = (16, 10, 8)[lod]
        parts.append(tube(trim(colour), back, tip, r, n))
        if lod < 2:
            parts.append(tube(trim('#1E1F22'), tuple(t - dd * 0.004 for t, dd in zip(tip, d)), tuple(t + dd * 0.002 for t, dd in zip(tip, d)),
                              r * 0.72, n))
    return [tag(p, 'Exhaust') for p in parts]


# --- decals ---------------------------------------------------------------------

def side_plate(v, s, z, y, w, h, text, plate='decal', ink=None, lod=0, rounded=0.05, outline=None):
    """Number plate on the side at z: rounded plate (optional dark outline)
    plus pixel digits."""
    x = s * (v.half(z) + 0.004)
    xs = sorted((x, x + s * 0.008))
    ink = ink or trim('#1E2124')
    parts = [tag(prism(plate, rounded_rect(z - w / 2, z + w / 2, y - h / 2, y + h / 2, rounded, 3 if lod == 0 else 1), *xs), 'Decals')]
    if outline:
        o = 0.025
        parts.append(tag(prism(outline, rounded_rect(z - w / 2 - o, z + w / 2 + o, y - h / 2 - o, y + h / 2 + o, rounded + o, 3 if lod == 0 else 1),
                               *sorted((s * (v.half(z) + 0.001), s * (v.half(z) + 0.006)))), 'Decals'))
    if lod == 2:
        return parts
    cell = h * 0.7 / 5
    rows = [''.join(FONT[ch][r] + '.' for ch in text)[:-1].replace('0', '.') for r in range(5)]
    parts += _pixel_runs(rows, {'1': ink}, cell, lambda c, cols: z - (c - (cols - 1) / 2) * cell if s > 0 else z + (c - (cols - 1) / 2) * cell,
                         lambda r: y + (2 - r) * cell, lambda zz: sorted((s * (v.half(z) + 0.01), s * (v.half(z) + 0.016))), s)
    return parts


def side_pixels(v, s, z, y, cell, rows, palette, lod=0, lift=0.0):
    """Pixel badge on the side (rows top to bottom, columns front to back).
    LOD0 only: past 15 m a badge is a few pixels on screen."""
    if lod >= 1:
        return []
    cols = max(len(r) for r in rows)
    return _pixel_runs(rows, palette, cell, lambda c, n: z - (c - (n - 1) / 2) * cell if s > 0 else z + (c - (n - 1) / 2) * cell,
                       lambda r: y + ((len(rows) - 1) / 2 - r) * cell,
                       lambda zz: sorted((s * (v.half(zz) + 0.004 + lift), s * (v.half(zz) + 0.012 + lift))), s)


def _pixel_runs(rows, palette, cell, z_of, y_of, x_of, s):
    """Pixel cells merged into one box per horizontal run of the same colour
    (a 5-row digit is 5-9 boxes instead of 15)."""
    parts = []
    cols = max(len(r) for r in rows)
    for r, row in enumerate(rows):
        c = 0
        while c < len(row):
            ch = row[c]
            if ch not in palette:
                c += 1
                continue
            end = c
            while end + 1 < len(row) and row[end + 1] == ch:
                end += 1
            za, zb = z_of(c, cols), z_of(end, cols)
            lo, hi = min(za, zb) - cell * 0.47, max(za, zb) + cell * 0.47
            yy = y_of(r)
            parts.append(tag(box(palette[ch], x_of((lo + hi) / 2), (yy - cell * 0.47, yy + cell * 0.47), (lo, hi)), 'Decals'))
            c = end + 1
    return parts


def side_band(v, s, z0, z1, y0, y1, colour, node='Decals'):
    """Thin band hugging the side between z0 > z1 (pinstripes, colour splits)."""
    zs = [z0 + (z1 - z0) * i / 6 for i in range(7)]
    rings = [[(s * (v.half(z) + 0.003), y0, z), (s * (v.half(z) + 0.009), y0, z),
              (s * (v.half(z) + 0.009), y1, z), (s * (v.half(z) + 0.003), y1, z)] for z in zs]
    return tag(Part(colour).solid(rings), node)


def checker(v, s, z0, z1, y, cell, colour, rows=2, lod=0):
    if lod >= 1:
        return []
    n = int(abs(z0 - z1) / cell)
    pix = [''.join('1' if (i + r) % 2 == 0 else '.' for i in range(n)) for r in range(rows)]
    return side_pixels(v, s, (z0 + z1) / 2, y, cell, pix, {'1': colour}, lod)


# --- engine -------------------------------------------------------------------------

def blower(x, y, z, colour=DEFAULTS['chrome'], scoop='#C63832', lod=0, node='Engine'):
    """Roots supercharger: ribbed case, pulley, triple-bore scoop on top."""
    b = 0.015 if lod == 0 else 0
    parts = [box(trim(colour), (x - 0.2, x + 0.2), (y, y + 0.18), (z - 0.28, z + 0.28), b, 2)]
    if lod == 0:
        for i in range(5):
            zz = z - 0.22 + i * 0.11
            parts.append(box(trim('#9DA3A6'), (x - 0.21, x + 0.21), (y + 0.03, y + 0.15), (zz - 0.012, zz + 0.012)))
    parts.append(box(trim(scoop), (x - 0.17, x + 0.17), (y + 0.18, y + 0.32), (z - 0.18, z + 0.16), b, 2))
    for i in (-1, 0, 1):
        parts.append(disc_z(trim('#1E1F22'), x + i * 0.1, y + 0.25, z + 0.16, z + 0.17, 0.04, (12, 8, 6)[lod]))
    parts.append(disc_x(trim('#3A3F46'), x + 0.2, x + 0.24, y + 0.05, z + 0.2, 0.07, (14, 8, 6)[lod]))
    return [tag(p, node) for p in parts]


# --- suspension ---------------------------------------------------------------------

def suspension(v, axle, colour='#C83F2A', spring='#E8B84D', lod=0, beam_axle=False):
    """Exposed suspension at rest for one axle: wishbones (or a beam axle) from
    the frame rail to the hub, and a coil-over. Static (Chassis node): the
    runtime moves only the wheels, so links are kept short of the tyre."""
    if lod == 2:
        return []
    z, w, track = next((zz, ww, tt) for name, zz, ww, tt in v.axles if name == axle)
    r, half_track = w['radius'], track / 2
    hub = half_track - w['width'] / 2 - 0.02
    rail = min(0.45, hub - 0.15)
    col, n = trim(colour), (12, 8)[lod]
    parts = []
    if beam_axle:
        parts.append(tube(col, (-hub, r, z), (hub, r, z), 0.035, n))
    for s in (1, -1):
        if not beam_axle:
            for dy, dz in ((-0.09, 0.12), (0.09, -0.1)):
                parts.append(beam(col, (s * rail, r + dy, z + dz), (s * hub, r + dy * 0.6, z), 0.035))
        top = (s * (hub - 0.08), r + 0.32, z - 0.04)
        foot = (s * (hub - 0.02), r - 0.02, z)
        parts.append(tube(trim(spring), foot, top, 0.055, n))
        parts.append(tube(trim('#3A3F46'), foot, top, 0.03, n))
    # Its own node: arms reach the hub, so the body-to-tyre clearance check
    # (validate_asset.py) leaves them out. They are static, so a front tyre at
    # full lock passes through the coil a few cm (documented in the QA report).
    return [tag(p, 'Suspension') for p in parts]


def side_text(v, s, z, y, cell, text, colour, lod=0, lift=0.0):
    """Pixel script on the side (3x5 letters, one blank column between)."""
    if lod >= 1:
        return []
    rows = [''.join(FONT[ch][r] + '.' for ch in text)[:-1].replace('0', '.') for r in range(5)]
    cols = len(rows[0])
    return _pixel_runs(rows, {'1': colour}, cell, lambda c, n: z - (c - (n - 1) / 2) * cell if s > 0 else z + (c - (n - 1) / 2) * cell,
                       lambda r: y + (2 - r) * cell, lambda zz: sorted((s * (v.half(zz) + 0.004 + lift), s * (v.half(zz) + 0.011 + lift))), s) if cols else []


def rear_plate(tz, y, w, h, text, plate='decal', ink=None, lod=0):
    """Number plate on the tail face (facing -z) with pixel digits."""
    ink = ink or trim('#1E2124')
    parts = [tag(box(plate, (-w / 2, w / 2), (y - h / 2, y + h / 2), (tz - 0.02, tz - 0.005), 0.01 if lod == 0 else 0), 'Decals')]
    if lod == 2:
        return parts
    cell = h * 0.7 / 5
    rows = [''.join(FONT[ch][r] + '.' for ch in text)[:-1].replace('0', '.') for r in range(5)]
    cols = len(rows[0])
    for r, row in enumerate(rows):
        for c, ch in enumerate(row):
            if ch != '1':
                continue
            # Seen from behind, +x is on the viewer's left: mirror the columns.
            x = -(c - (cols - 1) / 2) * cell
            yy = y + (2 - r) * cell
            parts.append(tag(box(ink, (x - cell * 0.47, x + cell * 0.47), (yy - cell * 0.47, yy + cell * 0.47), (tz - 0.028, tz - 0.02)), 'Decals'))
    return parts
