"""Aurora Fjord. Run in Blender from the project root. Front is -Y."""
import sys
from pathlib import Path
from math import sin, cos, pi

sys.path.insert(0, str(Path.cwd() / 'tools'))
from pixel_kit import Part, pine, rails, rock, run


def lantern():
    p = Part('swan_lamp')
    p.cylinder(0, 0, -2, 1.1, .34, .22, 8, 'steel')
    p.cylinder(0, 0, 1, 6.3, .16, .105, 8, 'steel')
    p.cylinder(0, 0, .7, .96, .25, .25, 8, 'hazard')
    for y, h, yy, hh in [(0, 6.25, -1, 7.1), (-1, 7.1, -3.8, 7.1), (0, 5.3, -1.75, 7.1)]:
        p.beam((0, y, h), (0, yy, hh), .14, .14, 'steel')
    p.cylinder(0, -3.8, 6.64, 7.13, .68, .19, 10, 'roof_green')
    p.cylinder(0, -3.8, 6.35, 6.66, .4, .53, 10, 'lamp')
    return p.finish()


def observatory():
    p = Part('polar_eye')
    for lo, hi, r, tile in [(-6, 1, 10, 'stone'), (1, 7, 9, 'plaster_blue'),
                             (7, 7.6, 9.8, 'steel'), (7.6, 10, 8.7, 'window_lit'),
                             (10, 11, 9.4, 'white_wood'), (11, 12, 8, 'steel')]:
        p.cylinder(0, 0, lo, hi, r, r, 24, tile)
    for i in range(6):
        a, b = i*pi/12, (i+1)*pi/12
        p.cylinder(0, 0, 12+8*sin(a), 12+8*sin(b), 8*cos(a), max(.16, 8*cos(b)), 24, 'snow')
    for i in range(24):
        a = i*pi/12
        p.box(8.7*cos(a), 8.7*sin(a), 8.8, .45, .32, 2.6, 'steel', rot=a)
    for a, b, w, tile in [(4, 13, 3, 'steel'), (12, 14, 3.6, 'vermilion'), (14, 14.2, 2.9, 'window')]:
        p.beam((0, -a, 13+a*.48), (0, -b, 13+b*.48), w, w, tile)
    return p.finish()


def beacon():
    p = Part('north_light')
    for z, h, r, r2, tile in [(-7, 2, 6, 5, 'stone'), (2, 9, 5, 4, 'white_wood'),
                                (9, 16, 4, 3, 'vermilion'), (16, 22, 3, 2.4, 'white_wood'),
                                (22, 23, 4, 4, 'slate'), (23, 27, 2.3, 2.3, 'lamp'),
                                (27, 30, 3.6, .3, 'roof_red'), (30, 32, .2, .1, 'steel')]:
        p.cylinder(0, 0, z, h, r, r2, 12, tile)
    for i in range(8):
        a = i*pi/4
        p.cylinder(2.3*cos(a), 2.3*sin(a), 23, 27, .14, .14, 6, 'steel')
    for z in (5, 11, 17):
        p.box(0, -5+(z-2)*.13, z, .86, .5, 1.6, 'window_lit')
    return p.finish()


def lodge(name, wall, h, w):
    p = Part(name)
    p.box(0, 0, -2.6, w, 9, 6, 'stone')
    p.box(0, 0, h/2, w, 9, h, wall)
    for side in (-1, 1):
        x = side*(w/2+.8)
        p.beam((0, 0, h+4), (x, 0, h-.4), 10.8, .55, 'snow')
        p.box(side*(w/2-.2), 0, h/2, .4, 9.3, h, 'white_wood')
        for y in (-3, 0, 3):
            p.box(side*w/2, y, 2.5, .22, 1.35, 1.9, 'window_lit')
    p.prism([(-w/2, -4.5, h-.1), (w/2, -4.5, h-.1), (0, -4.5, h+3.9)],
            [(-w/2, 4.5, h-.1), (w/2, 4.5, h-.1), (0, 4.5, h+3.9)], wall, wall, wall)
    p.box(0, -4.6, 1.8, 1.9, .24, 3, 'door')
    p.box(0, -4.6, h+1.2, 1.4, .24, 1.4, 'window_lit')
    for z in range(2, h, 4):
        for side in (-1, 1):
            p.box(side*w*.29, -4.6, z+.4, 2, .25, 2, 'window_lit')
            p.box(side*w*.29, -4.8, z+1.5, 2.5, .6, .22, 'snow')
    p.box(w*.24, 2, h+2, 1, 1, 6, 'brick')
    return p.finish()


def cable_car():
    # Origin at cable grip, cabin always hangs upright.
    p = Part('gondola')
    p.box(0, 0, -.1, .42, 1.15, .4, 'steel')
    p.beam((0, 0, 0), (0, 0, -2), .28, .28, 'steel')
    for h, d, w, tile in [(-2, .44, 2.5, 'roof_red'), (-2.32, .22, 2.6, 'white_wood'),
                           (-3.32, 1.8, 2.45, 'window_lit'), (-4.75, 1.08, 2.6, 'vermilion'),
                           (-5.4, .22, 2.2, 'steel')]:
        p.cylinder(0, 0, h-d/2, h+d/2, w, w, 8, tile)
    for i in range(8):
        a = i*pi/4
        p.cylinder(2.45*cos(a), 2.45*sin(a), -4.25, -2.36, .12, .12, 6, 'steel')
    return p.finish()


def mast():
    p = Part('lift_mast')
    p.cylinder(0, 0, -4, 2, 2, 1.7, 8, 'stone')
    p.cylinder(0, 0, 2, 23.3, 1.15, .68, 10, 'steel')
    for side in (-1, 1):
        p.beam((0, 0, 18), (side*4, 0, 23), .44, .44, 'vermilion')
        p.box(side*4, 0, 23.5, 1.2, 2.3, .92, 'steel')
        p.box(side*4, 0, 24.15, .52, .5, .34, 'lamp')
    p.box(0, 0, 23, 10, 1.2, .74, 'vermilion')
    return p.finish()


def build():
    return rails() + [cable_car(), mast(), lantern(), observatory(), beacon(), lodge('rorbu', 'barn', 5, 10),
                      lodge('inn', 'plaster_blue', 9, 14), rock('rock_gneiss', 4, 351, .86, tile='cliff', top='snow')] + [
        pine('pine_frost', 13, 5, 3, .42, 393, snow=True, lod=lod, tile='needle_blue') for lod in (False, True)]


run('fjord', build)
