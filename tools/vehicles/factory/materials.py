"""Vehicle Material Library (docs/vehicles/VEHICLE_MATERIAL_SPEC.md).

A part's colour key is '<material>' or '<material>:<value>':
  paint, paint2, decal        value = shade factor (default 1); runtime colour
                              = vertex colour x the car's chosen colour
  trim, chrome, glow, tail    value = '#RRGGBB'; vertex colour is final
  glass                       value = '#RRGGBB' tint
No textures and no UVs: colour lives in vertex colours, so every livery
colour stays swappable and phones load nothing but geometry.
"""

RUNTIME = ('paint', 'paint2', 'decal', 'trim', 'chrome', 'glow', 'tail', 'glass')
SHADED = ('paint', 'paint2', 'decal')

# Semantic names from the spec / CAR_ART_010 -> runtime material.
LIBRARY = {
    'BodyPaint': 'paint', 'SecondaryPaint': 'paint2', 'RacingDecal': 'decal',
    'ChromeMetal': 'chrome', 'MattePlastic': 'trim', 'TireRubber': 'trim',
    'InteriorFabric': 'trim', 'EngineMetal': 'trim', 'WindowGlass': 'glass',
    'HeadlightEmissive': 'glow', 'TaillightEmissive': 'tail',
}
# Shared defaults (CAR_ART_010 material swatches, sampled).
DEFAULTS = {
    'rubber': '#2C2A2E', 'rubber_side': '#38363B', 'plastic': '#2E3035', 'chrome': '#C9CDD0',
    'steel': '#7A8584', 'interior_dark': '#33393F', 'lamp': '#FFF6DA', 'amber': '#FFB43C',
    'tail': '#E8332B', 'glass': '#5B6390', 'cream': '#F5E6C8',
}


def srgb_to_linear(c):
    return ((c + 0.055) / 1.055) ** 2.4 if c > 0.04045 else c / 12.92


def hex_linear(value):
    return tuple(srgb_to_linear(v / 255) for v in bytes.fromhex(value[1:]))


def key(material, value=None):
    assert material in RUNTIME, material
    return material if value is None else f'{material}:{value}'


def resolve(colour):
    """Colour key -> (runtime material, linear vertex colour)."""
    material, _, value = colour.partition(':')
    if material not in RUNTIME:
        raise ValueError(f'unknown material in colour key {colour!r}')
    if material in SHADED:
        s = float(value) if value else 1.0
        return material, (s, s, s)
    return material, hex_linear(value or DEFAULTS.get(material, '#FFFFFF'))


def trim(hex_):
    return key('trim', hex_)


def glow(hex_=DEFAULTS['lamp']):
    return key('glow', hex_)


def tail(hex_=DEFAULTS['tail']):
    return key('tail', hex_)
