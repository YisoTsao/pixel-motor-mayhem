"""Vehicle Config Loader: reads a blueprint (tools/vehicles/blueprints/<ID>.json)
and exposes the numbers the builders need. Blueprint fields are documented
in docs/vehicles/VEHICLE_BLUEPRINT_SPEC.md."""
import json
import math
import os
from pathlib import Path

from geom import interp

ROOT = Path(__file__).resolve().parents[3]
# PMM_BLUEPRINTS / PMM_OUT let a variant build go to a scratch folder.
BLUEPRINTS = Path(os.environ.get('PMM_BLUEPRINTS', ROOT / 'tools/vehicles/blueprints'))
SLUGS = {'V04': 'thunder-bull', 'V05': 'midnight-tofu', 'V06': 'alpine-fox',
         'V07': 'neon-phantom', 'V11': 'hot-devil', 'V12': 'sugar-rush'}


class Vehicle:
    def __init__(self, vid):
        self.bp = json.loads((BLUEPRINTS / f'{vid}.json').read_text())
        b = self.bp
        self.id, self.name, self.slug = vid, b['name'], SLUGS[vid]
        d = self.dim = b['dimensions']
        self.nose, self.tail = d['nose'], d['tail']
        self.base, self.track = d['wheelbase'], d['track']
        self.track_front = d.get('trackFront', d['track'])
        self.front, self.rear = b['wheels']['front'], b['wheels']['rear']
        self.axles = (('front', self.base / 2, self.front, self.track_front),
                      ('rear', -self.base / 2, self.rear, self.track))
        p = b['profile']
        self.top_pts, self.bottom_pts, self.plan_pts = p['top'], p['bottom'], p['plan']
        self.gh = p.get('greenhouse')
        self.mat = b['materials']
        self.sockets = b['sockets']
        chassis = json.loads((ROOT / 'tools/vehicles/chassis.generated.json').read_text())['chassis'][vid]
        # Visual front-wheel lock at parking speed: arcade.steerLowDeg 33 +
        # driftExtraLockDeg 2, times the car's steering factor (src/physics.ts).
        self.max_lock = math.radians(35 * chassis['steering'])

    def top(self, z):
        return interp(self.top_pts, z)

    def bottom(self, z):
        return interp(self.bottom_pts, z)

    def half(self, z):
        return interp(self.plan_pts, z)

    def belt(self, z):
        """Top of the lower body: the profile outside the glasshouse, a straight
        belt line from the A-pillar foot to the C-pillar foot inside it."""
        if not self.gh:
            return self.top(z)
        za, zc = self.gh['pillarA'][0], self.gh['pillarC'][1]
        if zc <= z <= za:
            ya, yc = self.top(za), self.top(zc)
            return yc + (ya - yc) * (z - zc) / (za - zc)
        return self.top(z)

    def colour(self, zone, fallback):
        """Material colour from the blueprint: 'game' tone if set, else sampled."""
        v = self.mat.get(zone)
        if isinstance(v, dict):
            return v.get('game') or v.get('sampled') or v.get('value') or fallback
        return v or fallback

    @property
    def paint_hex(self):
        return self.colour('paint', '#C63832')
