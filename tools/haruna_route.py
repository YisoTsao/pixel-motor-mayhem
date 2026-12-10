"""M14 Moonlit Pass route from real data (Mt. Haruna, east side).

Road geometry: OpenStreetMap (c) OpenStreetMap contributors, ODbL
  - lakeside: 高崎東吾妻線 along the south shore of Lake Haruna
  - descent: Gunma Prefectural Route 33 (渋川松井田線) down the east face
Elevation: 国土地理院 標高タイル (DEM10B, zoom 14), 出典：国土地理院

  python3 tools/haruna_route.py --fetch   # download OSM tiles + DEM (cached)
  python3 tools/haruna_route.py           # build src/world/sites/moonlitRoute.json

Output: spline control points [x, z, y, width, hairpin, zone] in metres
(+x east, +z south, y = elevation - Y_BASE), plus zones and a feature
report (hairpins, S-bends, steepest descent, lakeside straight).
Game adaptation (documented in the JSON): hairpin apexes are relaxed to a
minimum centreline radius so cars can turn, the road is narrower on the
hairpin ladders than on the open stretches, and elevation is smoothed
along the road (the DEM reads the hillside next to the asphalt).
"""
import heapq
import json
import math
import os
import subprocess
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / 'art/environment/haruna/raw'
OUT = ROOT / 'src/world/sites/moonlitRoute.json'
UA = 'pmm-track-tool/0.1'

BBOX = (36.44, 138.84, 36.52, 138.96)  # lat0, lon0, lat1, lon1 (OSM tiles of 0.02 deg)
LAKE_WEST = (36.4700675, 138.8637812)   # west end of the lakeside road
JUNCTION = (36.4701908, 138.8819453)    # lakeside road meets Route 33
END = (36.4994877, 138.9167577)         # Ikaho side, below the last hairpin
LAKE_LENGTH = 1000.0                    # metres of lakeside straight kept before the junction
Y_BASE = 700.0
STEP = 5.0
R_MIN = 16.0
RELAX_PASSES = 8
LAT_K = math.cos(math.radians(36.48))
DEM_Z = 14


# ------------------------------------------------------------------ fetch


def fetch():
    tiles = RAW / 'tiles'
    tiles.mkdir(parents=True, exist_ok=True)
    la = BBOX[0]
    while la < BBOX[2] - 1e-9:
        lo = BBOX[1]
        while lo < BBOX[3] - 1e-9:
            f = tiles / f'{la:.2f}_{lo:.2f}.json'
            if not f.exists() or f.stat().st_size == 0:
                url = f'https://api.openstreetmap.org/api/0.6/map.json?bbox={lo:.2f},{la:.2f},{lo + 0.02:.2f},{la + 0.02:.2f}'
                subprocess.run(['curl', '-s', '-m', '90', '-A', UA, '-o', str(f), url], check=True)
                time.sleep(1)
            lo = round(lo + 0.02, 2)
        la = round(la + 0.02, 2)
    path = road_path()
    dem = RAW / 'dem'
    dem.mkdir(parents=True, exist_ok=True)
    need = set()
    for lat, lon in path:
        x, y = dem_xy(lat, lon)
        for dx in (-1, 0, 1):
            for dy in (-1, 0, 1):
                need.add((int(x) + dx, int(y) + dy))
    for x, y in sorted(need):
        f = dem / f'{x}_{y}.txt'
        if not f.exists():
            subprocess.run(['curl', '-s', '-m', '60', '-A', UA, '-o', str(f),
                            f'https://cyberjapandata.gsi.go.jp/xyz/dem/{DEM_Z}/{x}/{y}.txt'], check=True)
    print('fetched', len(need), 'DEM tiles')


# ------------------------------------------------------------------ OSM


def dist(a, b):
    return math.hypot((a[0] - b[0]) * 111320, (a[1] - b[1]) * 111320 * LAT_K)


def road_path():
    """Lakeside road + Route 33 as one lat/lon polyline, west to east."""
    nodes, ways = {}, {}
    for f in sorted((RAW / 'tiles').glob('*.json')):
        for e in json.loads(f.read_text())['elements']:
            if e['type'] == 'node':
                nodes[e['id']] = (e['lat'], e['lon'])
            elif e['type'] == 'way':
                t = e.get('tags', {})
                if t.get('ref') == '33' or t.get('name') == '高崎東吾妻線':
                    ways[e['id']] = e
    graph = {}
    for w in ways.values():
        ns = [n for n in w['nodes'] if n in nodes]
        for a, b in zip(ns, ns[1:]):
            d = dist(nodes[a], nodes[b])
            graph.setdefault(a, []).append((b, d))
            graph.setdefault(b, []).append((a, d))

    def near(p):
        return min(graph, key=lambda n: dist(nodes[n], p))

    def shortest(s, t):
        best, prev, pq = {s: 0.0}, {}, [(0.0, s)]
        while pq:
            d, u = heapq.heappop(pq)
            if u == t:
                break
            if d > best[u]:
                continue
            for v, w in graph[u]:
                if d + w < best.get(v, 1e18):
                    best[v] = d + w
                    prev[v] = u
                    heapq.heappush(pq, (d + w, v))
        out = [t]
        while out[-1] != s:
            out.append(prev[out[-1]])
        return [nodes[n] for n in reversed(out)]

    lake = shortest(near(LAKE_WEST), near(JUNCTION))
    down = shortest(near(JUNCTION), near(END))
    return lake + down[1:]


# ------------------------------------------------------------------ DEM


def dem_xy(lat, lon):
    n = 2 ** DEM_Z
    r = math.radians(lat)
    return (lon + 180) / 360 * n, (1 - math.log(math.tan(r) + 1 / math.cos(r)) / math.pi) / 2 * n


_grids = {}


def _grid(x, y):
    if (x, y) not in _grids:
        f = RAW / 'dem' / f'{x}_{y}.txt'
        rows = None
        if f.exists() and f.stat().st_size:
            rows = [[float(v) if v not in ('e', '') else float('nan') for v in line.strip().split(',')]
                    for line in f.read_text().splitlines() if line.strip()]
        _grids[(x, y)] = rows
    return _grids[(x, y)]


def elevation(lat, lon):
    fx, fy = dem_xy(lat, lon)
    px, py = fx * 256 - 0.5, fy * 256 - 0.5
    x0, y0 = math.floor(px), math.floor(py)
    tx, ty = px - x0, py - y0

    def at(x, y):
        g = _grid(x // 256, y // 256)
        return g[y % 256][x % 256] if g else float('nan')

    a, b, c, d = at(x0, y0), at(x0 + 1, y0), at(x0, y0 + 1), at(x0 + 1, y0 + 1)
    return (a * (1 - tx) + b * tx) * (1 - ty) + (c * (1 - tx) + d * tx) * ty


# ------------------------------------------------------------------ build


def resample(pts, step):
    s = [0.0]
    for a, b in zip(pts, pts[1:]):
        s.append(s[-1] + math.dist(a, b))
    out, j, t = [], 0, 0.0
    while t <= s[-1]:
        while s[j + 1] < t:
            j += 1
        f = (t - s[j]) / max(1e-9, s[j + 1] - s[j])
        out.append((pts[j][0] + (pts[j + 1][0] - pts[j][0]) * f, pts[j][1] + (pts[j + 1][1] - pts[j][1]) * f))
        t += step
    return out


def radius(a, b, c):
    A, B, C = math.dist(b, c), math.dist(a, c), math.dist(a, b)
    s = (A + B + C) / 2
    area = math.sqrt(max(0.0, s * (s - A) * (s - B) * (s - C)))
    return A * B * C / (4 * area) if area > 1e-6 else 1e9


def heading(p, i):
    a, b = p[max(0, i - 1)], p[min(len(p) - 1, i + 1)]
    return math.atan2(b[0] - a[0], b[1] - a[1])


def turn(p, i, w):
    a, b = heading(p, max(1, i - w)), heading(p, min(len(p) - 2, i + w))
    d = b - a
    return math.degrees(math.atan2(math.sin(d), math.cos(d)))


def build():
    path = road_path()
    # Lakeside straight: the straightest LAKE_LENGTH m window of the
    # lakeside road (start there, then follow the shore to the junction).
    j = min(range(len(path)), key=lambda k: dist(path[k], JUNCTION))
    best = None
    for a in range(j):
        acc, b = 0.0, a
        while b < j and acc < LAKE_LENGTH:
            acc += dist(path[b], path[b + 1])
            b += 1
        if acc < LAKE_LENGTH * 0.95:
            break
        chord = dist(path[a], path[b])
        loc = [((q[1] - path[a][1]) * 111320 * LAT_K, (q[0] - path[a][0]) * 111320) for q in path[a:b + 1]]
        ex, ez = loc[-1]
        dev = max(abs(ex * pz - ez * px) / max(chord, 1) for px, pz in loc)
        if best is None or dev < best[0]:
            best = (dev, a, b)
    start_k, straight_k = best[1], best[2]
    lake_metres = sum(dist(path[q], path[q + 1]) for q in range(start_k, straight_k))
    path = path[start_k:]
    lat0 = (min(p[0] for p in path) + max(p[0] for p in path)) / 2
    lon0 = (min(p[1] for p in path) + max(p[1] for p in path)) / 2
    xy = [((lo - lon0) * 111320 * LAT_K, -(la - lat0) * 111320) for la, lo in path]
    pts = resample(xy, STEP)
    # Game adaptation: relax hairpin apexes to a minimum centreline radius.
    relaxed = 0
    for _ in range(RELAX_PASSES):
        moved = False
        for i in range(2, len(pts) - 2):
            if radius(pts[i - 2], pts[i], pts[i + 2]) < R_MIN:
                for q in range(i - 2, i + 3):
                    a, b = pts[q - 1], pts[q + 1]
                    m = ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)
                    pts[q] = (pts[q][0] + (m[0] - pts[q][0]) * 0.3, pts[q][1] + (m[1] - pts[q][1]) * 0.3)
                moved = True
                relaxed += 1
        if not moved:
            break
        pts = resample(pts, STEP)
    to_ll = lambda x, z: (lat0 - z / 111320, lon0 + x / (111320 * LAT_K))
    elev = [elevation(*to_ll(x, z)) for x, z in pts]
    # The DEM is the ground beside the road too: smooth along the road
    # (60 m box, three passes) so the grade follows the asphalt.
    for _ in range(3):
        w = 6
        elev = [sum(elev[max(0, i - w):i + w + 1]) / len(elev[max(0, i - w):i + w + 1]) for i in range(len(elev))]
    n = len(pts)
    length = (n - 1) * STEP
    # Features.
    hairpins = []
    i = 0
    while i < n:
        t = turn(pts, i, 10)
        if abs(t) >= 140:
            best = max(range(i, min(n, i + 30)), key=lambda q: abs(turn(pts, q, 10)))
            hairpins.append(best)
            i = best + 30
        else:
            i += 1
    near_pin = [min((abs(q - h) * STEP for h in hairpins), default=1e9) for q in range(n)]
    # S-bend: at least four alternating bends (>= 35 deg over 60 m) within 400 m, no hairpin
    bends = []
    for q in range(6, n - 6, 4):
        t = turn(pts, q, 6)
        if abs(t) >= 35 and near_pin[q] > 80:
            if not bends or q - bends[-1][0] > 8:
                bends.append((q, 1 if t > 0 else -1))
    esses, run = [], [bends[0]] if bends else []
    for b in bends[1:]:
        if b[1] != run[-1][1] and (b[0] - run[-1][0]) * STEP < 160:
            run.append(b)
        else:
            if len(run) >= 4:
                esses.append((run[0][0], run[-1][0]))
            run = [b]
    if len(run) >= 4:
        esses.append((run[0][0], run[-1][0]))
    grades = [((elev[q] - elev[q + 40]) / (40 * STEP) * 100, q) for q in range(0, n - 40, 4)]
    steep = max(grades)
    lake_end = int(lake_metres / STEP)
    a, b = pts[0], pts[lake_end]
    chord = math.dist(a, b)
    dev = max(abs((b[0] - a[0]) * (a[1] - p[1]) - (a[0] - p[0]) * (b[1] - a[1])) / chord for p in pts[:lake_end + 1])
    # Zones: summit (lakeside and the climb over the top), mid slopes
    # (cherry trees, stone walls), the hairpin ladders below, and the foot
    # (street lamps, vending machines) over the last 1.5 km.
    top = max(range(n), key=lambda q: elev[q])
    zones = [
        {'id': 'summit', 'name': 'Summit Lake', 'from': 0, 'to': round((top + 80) * STEP)},
        {'id': 'mid', 'name': 'Cherry Slopes', 'from': round((top + 80) * STEP), 'to': round(length * 0.55)},
        {'id': 'ladder', 'name': 'Hairpin Ladder', 'from': round(length * 0.55), 'to': round(length - 1500)},
        {'id': 'foot', 'name': 'Ikaho Foot', 'from': round(length - 1500), 'to': round(length)},
    ]

    def zone_of(s):
        for k, z in enumerate(zones):
            if z['from'] <= s < z['to']:
                return k
        return len(zones) - 1

    # Control points: every 40 m on straights, every 10 m through bends
    # and hairpins (Catmull-Rom between them in the game).
    keep, last, acc_turn = [0], 0, 0.0
    for q in range(1, n - 1):
        acc_turn += abs(turn(pts, q, 1))
        gap = (q - last) * STEP
        if gap >= 40 or (gap >= 10 and (acc_turn >= 10 or near_pin[q] < 40)):
            keep.append(q)
            last, acc_turn = q, 0.0
    keep.append(n - 1)
    control = []
    for q in keep:
        x, z = pts[q]
        pin = near_pin[q] <= 25
        width = 10.0 if near_pin[q] < 90 else (13.0 if q <= lake_end else 12.0)
        control.append([round(x, 2), round(z, 2), round(elev[q] - Y_BASE, 2), width, 1 if pin else 0, zone_of(q * STEP)])
    data = {
        'name': 'Moonlit Pass / 月見峠 (Mt. Haruna east road)',
        'attribution': ['Road geometry (c) OpenStreetMap contributors, ODbL 1.0 (openstreetmap.org/copyright)',
                        'Elevation: 国土地理院 標高タイル (DEM10B), 出典：国土地理院'],
        'origin': {'lat': lat0, 'lon': lon0},
        'yBase': Y_BASE,
        'fields': ['x', 'z', 'y', 'width', 'hairpin', 'zone'],
        'adaptation': {'minRadius': R_MIN, 'relaxPasses': relaxed, 'elevationSmoothing': '60 m box x3',
                       'widths': 'hairpin ladders 10 m, lakeside 13 m, else 12 m'},
        'length': round(length),
        'start': {'elevation': round(elev[0]), 'lat': path[0][0], 'lon': path[0][1]},
        'finish': {'elevation': round(elev[-1]), 'lat': path[-1][0], 'lon': path[-1][1]},
        'features': {
            'hairpins': [round(h * STEP) for h in hairpins],
            'esses': [[round(a * STEP), round(b * STEP)] for a, b in esses],
            'steepestDescent': {'at': round(steep[1] * STEP), 'grade': round(steep[0], 1), 'over': 200},
            'lakeside': {'length': round(chord), 'maxDeviation': round(dev, 1)},
        },
        'zones': zones,
        'points': control,
    }
    OUT.write_text(json.dumps(data, ensure_ascii=False, separators=(',', ':')))
    f = data['features']
    print(f"length {data['length']} m, {len(control)} control points, start {data['start']['elevation']} m, "
          f"finish {data['finish']['elevation']} m")
    print(f"hairpins {len(f['hairpins'])} {f['hairpins']}")
    print(f"esses {f['esses']}  steepest {f['steepestDescent']}  lakeside {f['lakeside']}")
    print('zones', [(z['id'], z['from'], z['to']) for z in zones])


if __name__ == '__main__':
    if '--fetch' in sys.argv:
        fetch()
    build()
