#!/usr/bin/env python3
"""Bake the Moanara Isles coastline package from saint-james-geodata.

Turns the measured Great / Little Saint James shorelines (NOAA NGS CUSP) into
the fictional Moanara archipelago of the Tidewater app. Only BOUNDARY geometry
is carried over; the interior relief, seabed and vegetation are authored in the
game by Tidewater's own procedural terrain (src/archipelago/).

Every shoreline vertex goes through one similarity transform per island:

    world = s * M * (source - a) + b        M = diag(-1, 1)

  M   east-west reflection of the whole configuration, (x, z) -> (-x, z)
  s   one uniform scale per island (no stretching, no warping)
  a,b an anchor point in the source frame and where it lands in the world

  * Little Saint James -> Moanara Nui, the primary island, 88 % of the land
  * Great Saint James  -> Moanara Iti, the secondary island, 12 % of the land
  * combined dry land = 700 American football fields incl. end zones
    (700 * 5351.215 m^2 = 3,745,850.5 m^2). "Dry land" is the island footprint
    minus its mapped inland water plus the satellite rocks that travel with it;
    the scale of each island is solved so its dry land hits its share exactly.
  * north-south order is kept (Iti stays north of Nui) and the mirrored bearing
    between the two centroids is kept; only their distance changes, set by the
    width of the channel between them.
  * Nui is translated so the beach at the head of its south-facing cove lies on
    Tidewater's original bay beach (shoreline at z ~ -42 around x = 10, open
    sea to the south). Everything the engine and the game anchor to that beach
    (surf stations, swash simulation, pier, village, moorings) keeps its
    coordinates.

Source frame ("game metres" of saint-james-geodata, see its INTEGRATION.md):
NAD83 / UTM 20N (EPSG:26920), x = E - 306736, z = 2025100 - N (x east, z south).

Outputs (apps/tidewater-dolphin/public/world/moanara/):
  coast.json            vector package read by the game at start-up
  bake-report.json      scales, areas, channel, margins, transform checks
  preview-layout.png    the archipelago in the world domain
  preview-compare.png   source coastlines beside the transformed ones, one scale
  preview-bay.png       the home cove against the original bay's fixtures

Run on the Ubuntu box:
  ~/Dev/geo-venv/bin/python apps/tidewater-dolphin/tools/archipelago/bake.py \
      --geodata ~/Dev/saint-james-geodata
"""

import argparse
import json
import math
import os

import numpy as np
from PIL import Image, ImageDraw, ImageFont
from pyproj import Transformer
from shapely.geometry import Polygon, Point
from shapely.ops import nearest_points

# ----------------------------------------------------------------- constants

CENTER_E, CENTER_N = 306736.0, 2025100.0   # geodata game-frame origin (UTM 20N)
GEO_ORIGIN = -2048.0                        # geodata domain: 4096 m square
GEO_RES4 = 1024                             # runtime/height-4m.f32le, row 0 north

FOOTBALL_FIELD_M2 = 5351.215                # 57,600 sq ft incl. end zones
TOTAL_AREA = 700 * FOOTBALL_FIELD_M2        # 3,745,850.5 m^2
SPLIT = {"Little Saint James": 0.88, "Great Saint James": 0.12}
NAMES = {"Little Saint James": "Moanara Nui", "Great Saint James": "Moanara Iti"}
IDS = {"Little Saint James": 1, "Great Saint James": 2}
ORDER = ("Little Saint James", "Great Saint James")

# World domain of the game: a square centred on the origin (Tidewater's terrain
# LOD roots are 2048 m tiles laid out from -size/2), 4096^2 height samples.
WORLD_SIZE = 8192.0
WORLD_RES = 4096                            # 2 m texels

# Home cove. BAY_SRC is a point on Little Saint James's shoreline in the SOURCE
# frame: the middle of the beach at the head of the cove that faces south once
# mirrored. It lands on BAY_WORLD, the middle of Tidewater's original bay beach.
BAY_SRC = (305.83, 891.9)
# (z -46, not -42: the cove's beach line runs a few degrees off the original's, 0 m off at its west
# end and 7 m at the pier; -46 puts the pier foot, the float and its berths in the depths they had)
BAY_WORLD = (10.0, -46.0)

# Channel between the islands: closest approach of the two shorelines (m).
# (The measured islands are 227 m apart.)
CHANNEL_GAP = 300.0
# Bearing of Iti's centroid from Nui's centroid, degrees east of north. None =
# the mirrored bearing of the measured centroids (the configuration, reflected).
ITI_BEARING_DEG = None

# A rock or islet travels with its nearest island when it ends up within this
# distance of that island's shore; farther ones (mid-channel cays that the
# scaling would throw a kilometre out to sea) are left out.
ISLET_KEEP_DIST = 250.0
POND_MIN_AREA = 600.0                       # m^2 in the world: drop slivers
SIMPLIFY_TOL = 0.25                         # m in the world (1/8 texel)


def to_game(pts):
    return [(e - CENTER_E, CENTER_N - n) for e, n in pts]


def load_height4(geodata):
    h = np.fromfile(os.path.join(geodata, "runtime", "height-4m.f32le"), dtype="<f4")
    assert h.size == GEO_RES4 * GEO_RES4, h.size
    return h.reshape(GEO_RES4, GEO_RES4)    # row 0 north


def height_at(h4, x, z):
    """Bilinear sample of the measured heightfield at source (x, z)."""
    fx = min(max((x - GEO_ORIGIN) / 4.0 - 0.5, 0.0), GEO_RES4 - 1.001)
    fz = min(max((z - GEO_ORIGIN) / 4.0 - 0.5, 0.0), GEO_RES4 - 1.001)
    i, j = int(fx), int(fz)
    tx, tz = fx - i, fz - j
    a = h4[j, i] * (1 - tx) + h4[j, i + 1] * tx
    b = h4[j + 1, i] * (1 - tx) + h4[j + 1, i + 1] * tx
    return a * (1 - tz) + b * tz


def cliff_weights(h4, ring, sigma=10.0):
    """Per-vertex cliff weight (0 beach .. 1 sea cliff) read from the MEASURED
    ground: how steeply it rises in the first 20-40 m inland of the vertex.
    Only this scalar crosses into the game; the measured relief does not."""
    n = len(ring) - 1                       # closed ring: last == first
    raw = np.zeros(n)
    arc = np.zeros(n + 1)
    for k in range(n):
        x0, z0 = ring[k]
        x1, z1 = ring[k + 1]
        dx, dz = x1 - x0, z1 - z0
        seg = math.hypot(dx, dz)
        arc[k + 1] = arc[k] + seg
        L = seg or 1.0
        nx, nz = -dz / L, dx / L
        best = 0.0
        for sgn in (1.0, -1.0):             # probe both sides, keep the landward one
            h5 = height_at(h4, x0 + sgn * nx * 6, z0 + sgn * nz * 6)
            h20 = height_at(h4, x0 + sgn * nx * 20, z0 + sgn * nz * 20)
            h40 = height_at(h4, x0 + sgn * nx * 40, z0 + sgn * nz * 40)
            if h40 <= 0.2:
                continue
            rise = max(h20 - max(h5, 0.0), (h40 - max(h5, 0.0)) * 0.5)
            best = max(best, rise / 20.0)
        raw[k] = min(max((best - 0.15) / 0.5, 0.0), 1.0)   # slope .15 -> 0, .65 -> 1
    # smooth along the shore by arc length (Gaussian, periodic) so cliff zones
    # are coherent stretches instead of vertex noise
    total = arc[n]
    step = 2.0
    m = max(8, int(total / step))
    grid = np.interp(np.arange(m) * (total / m), arc[:n], raw, period=total)
    r = int(3 * sigma / (total / m))
    kern = np.exp(-0.5 * (np.arange(-r, r + 1) * (total / m) / sigma) ** 2)
    kern /= kern.sum()
    sm = np.convolve(np.concatenate([grid[-r:], grid, grid[:r]]), kern, mode="valid")
    out = np.interp(arc[:n], np.arange(m) * (total / m), sm, period=total)
    return out.astype(np.float32)


class Similarity:
    """world = s * M * (src - a) + b, M = diag(-1, 1)."""

    def __init__(self, s, a, b):
        self.s, self.a, self.b = s, a, b

    def pt(self, p):
        return (-(p[0] - self.a[0]) * self.s + self.b[0], (p[1] - self.a[1]) * self.s + self.b[1])

    def inv(self, p):
        return (-(p[0] - self.b[0]) / self.s + self.a[0], (p[1] - self.b[1]) / self.s + self.a[1])

    def ring(self, pts):
        return [self.pt(p) for p in pts]

    def poly(self, poly):
        return Polygon(self.ring(poly.exterior.coords))


def simplify_ring(ring, weights, tol):
    """Douglas-Peucker on a closed ring, carrying the per-vertex weights of the
    vertices that survive (simplify keeps a subset of the input vertices)."""
    poly = Polygon(ring)
    s = poly.simplify(tol, preserve_topology=True)
    if not s.is_valid or s.is_empty or s.geom_type != "Polygon":
        s = poly
    out = list(s.exterior.coords)[:-1]
    if weights is None:
        return out, None
    index = {}
    for k, p in enumerate(ring[:-1]):
        index.setdefault((round(p[0], 6), round(p[1], 6)), k)
    w = [float(weights[index[(round(p[0], 6), round(p[1], 6))]]) for p in out]
    return out, w


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--geodata", required=True)
    ap.add_argument("--out", default=None)
    ap.add_argument("--gap", type=float, default=CHANNEL_GAP)
    ap.add_argument("--bearing", type=float, default=ITI_BEARING_DEG)
    ap.add_argument("--size", type=float, default=WORLD_SIZE)
    ap.add_argument("--tag", default="", help="suffix for preview files (composition studies)")
    ap.add_argument("--previews-only", action="store_true", help="do not write coast.json / bake-report.json")
    args = ap.parse_args()
    geodata = os.path.expanduser(args.geodata)
    out_dir = os.path.abspath(args.out or os.path.join(
        os.path.dirname(os.path.abspath(__file__)), "..", "..", "public", "world", "moanara"))
    os.makedirs(out_dir, exist_ok=True)

    tr = Transformer.from_crs("EPSG:4326", "EPSG:26920", always_xy=True)
    coast = json.load(open(os.path.join(geodata, "vectors", "coastline.geojson")))
    inland = json.load(open(os.path.join(geodata, "vectors", "inland_water.geojson")))
    h4 = load_height4(geodata)

    def game_ring(geom):
        assert geom["type"] == "Polygon", geom["type"]
        return to_game([tr.transform(lon, lat) for lon, lat in geom["coordinates"][0]])

    # ---- source polygons (game metres, unmirrored) -----------------------
    src, src_ring, src_cliff, rocks = {}, {}, {}, []
    for f in coast["features"]:
        name = f["properties"].get("name")
        ring = game_ring(f["geometry"])
        if name in SPLIT:
            src[name] = Polygon(ring)
            src_ring[name] = ring
            src_cliff[name] = cliff_weights(h4, ring)
        elif name is None:
            rocks.append(Polygon(ring))
        # Saint Thomas and Dog Island are not part of the pair: left out.
    ponds_src = [Polygon(game_ring(f["geometry"])) for f in inland["features"]]

    # ---- what travels with each island -----------------------------------
    s0 = {k: math.sqrt(SPLIT[k] * TOTAL_AREA / src[k].area) for k in ORDER}
    own_rocks = {k: [] for k in ORDER}
    dropped_rocks = []
    for p in rocks:
        k = min(ORDER, key=lambda n: p.distance(src[n]))
        if p.distance(src[k]) * s0[k] <= ISLET_KEEP_DIST:
            own_rocks[k].append(p)
        else:
            dropped_rocks.append(p)
    own_ponds = {k: [p for p in ponds_src if p.within(src[k].buffer(5))] for k in ORDER}

    # ---- scales: dry land of each island = its share of the target --------
    scale, dry_src = {}, {}
    for k in ORDER:
        ponds = [p for p in own_ponds[k]]
        dry = src[k].area - sum(p.area for p in ponds) + sum(p.area for p in own_rocks[k])
        dry_src[k] = dry
        scale[k] = math.sqrt(SPLIT[k] * TOTAL_AREA / dry)
        own_ponds[k] = [p for p in ponds if p.area * scale[k] ** 2 >= POND_MIN_AREA]

    # ---- placement --------------------------------------------------------
    kN, kI = ORDER
    tN = Similarity(scale[kN], BAY_SRC, BAY_WORLD)
    nui = tN.poly(src[kN])
    cN_src, cI_src = src[kN].centroid, src[kI].centroid
    # mirrored bearing of Iti's centroid from Nui's (degrees east of north)
    mdx, mdz = -(cI_src.x - cN_src.x), (cI_src.y - cN_src.y)
    bearing_src = math.degrees(math.atan2(mdx, -mdz))
    bearing = bearing_src if args.bearing is None else args.bearing
    ux, uz = math.sin(math.radians(bearing)), -math.cos(math.radians(bearing))
    cN = tN.pt((cN_src.x, cN_src.y))

    def iti_at(dist):
        return Similarity(scale[kI], (cI_src.x, cI_src.y), (cN[0] + ux * dist, cN[1] + uz * dist))

    # walk Iti out along the bearing until the shorelines are CHANNEL_GAP apart
    lo, hi = 0.0, 200.0
    while tN.poly(src[kN]).distance(iti_at(hi).poly(src[kI])) < args.gap:
        lo, hi = hi, hi + 200.0
        assert hi < 20000
    for _ in range(50):
        mid = 0.5 * (lo + hi)
        if nui.distance(iti_at(mid).poly(src[kI])) < args.gap:
            lo = mid
        else:
            hi = mid
    tI = iti_at(hi)
    iti = tI.poly(src[kI])
    T = {kN: tN, kI: tI}
    world_main = {kN: nui, kI: iti}
    assert nui.is_valid and iti.is_valid and not nui.intersects(iti)
    assert iti.centroid.y < nui.centroid.y, "north-south order must be kept"

    # ---- package ----------------------------------------------------------
    out_islands, analytic = [], {}
    for k in ORDER:
        t = T[k]
        ring_w = t.ring(src_ring[k])
        ring_s, cliff_s = simplify_ring(ring_w, src_cliff[k], SIMPLIFY_TOL)
        if Polygon(ring_s).exterior.is_ccw is False:
            pass  # orientation is irrelevant to the runtime (even-odd fill, unsigned edge distance)
        rocks_w = [simplify_ring(t.ring(list(p.exterior.coords)), None, SIMPLIFY_TOL)[0] for p in own_rocks[k]]
        ponds_w = [simplify_ring(t.ring(list(p.exterior.coords)), None, SIMPLIFY_TOL)[0] for p in own_ponds[k]]
        foot = world_main[k].area
        pond_a = sum(Polygon(r).area for r in ponds_w)
        rock_a = sum(Polygon(r).area for r in rocks_w)
        analytic[k] = {"footprint_m2": foot, "inland_water_m2": pond_a, "rocks_m2": rock_a,
                       "dry_land_m2": foot - pond_a + rock_a}
        out_islands.append({
            "id": IDS[k], "name": NAMES[k], "source": k,
            "scale": t.s, "mirror": True,
            "srcAnchor": [round(t.a[0], 4), round(t.a[1], 4)],
            "worldAnchor": [round(t.b[0], 4), round(t.b[1], 4)],
            "ring": [[round(x, 2), round(z, 2)] for x, z in ring_s],
            "cliff": [round(w, 3) for w in cliff_s],
            "islets": [[[round(x, 2), round(z, 2)] for x, z in r] for r in rocks_w],
            "ponds": [[[round(x, 2), round(z, 2)] for x, z in r] for r in ponds_w],
        })

    # ---- verification raster (the game's own grid) -------------------------
    size, res = args.size, WORLD_RES
    origin, texel = -size / 2, size / res
    SS = 2                                   # supersample the area measurement
    img = Image.new("L", (res * SS, res * SS), 0)
    ident = Image.new("L", (res * SS, res * SS), 0)
    drw, drw_id = ImageDraw.Draw(img), ImageDraw.Draw(ident)

    def px(pt, k=SS):
        return ((pt[0] - origin) / texel * k, (pt[1] - origin) / texel * k)

    for isl in out_islands:
        for r in [isl["ring"]] + isl["islets"]:
            drw.polygon([px(p) for p in r], fill=255)
            drw_id.polygon([px(p) for p in r], fill=isl["id"])
        for r in isl["ponds"]:
            drw.polygon([px(p) for p in r], fill=0)
    land_ss = np.asarray(img) > 127
    ident_ss = np.asarray(ident)
    cell = (texel / SS) ** 2
    raster = {NAMES[k]: float((land_ss & (ident_ss == IDS[k])).sum()) * cell for k in ORDER}
    raster_total = float(land_ss.sum()) * cell
    land = land_ss[::SS, ::SS]

    # ---- transform checks: every world vertex maps back onto the source shore
    checks = {}
    for isl in out_islands:
        k = isl["source"]
        t = T[k]
        line = src[k].exterior
        dev = [line.distance(Point(t.inv(p))) for p in isl["ring"][:: max(1, len(isl["ring"]) // 4000)]]
        # shape preservation: ratio of perimeter^2 / area is scale- and mirror-invariant
        w = Polygon(isl["ring"])
        checks[isl["name"]] = {
            "max_vertex_deviation_from_source_m": round(max(dev), 4),
            "isoperimetric_source": round(line.length ** 2 / src[k].area, 3),
            "isoperimetric_world": round(w.exterior.length ** 2 / w.area, 3),
            "vertices_source": len(src_ring[k]) - 1, "vertices_package": len(isl["ring"]),
            "determinant_sign": -1,  # reflection
        }

    a_n, a_i = analytic[kN], analytic[kI]
    total_dry = a_n["dry_land_m2"] + a_i["dry_land_m2"]
    p_n, p_i = nearest_points(nui, iti)
    report = {
        "name": "Moanara Isles", "fictional_names": [NAMES[kN], NAMES[kI]],
        "target": {"football_fields": 700, "field_m2": FOOTBALL_FIELD_M2, "total_m2": round(TOTAL_AREA, 1),
                   "split": {NAMES[k]: SPLIT[k] for k in ORDER}},
        "transform": "world = s * diag(-1, 1) * (source - a) + b  (east-west reflection, uniform scale, translation)",
        "islands": {
            NAMES[k]: {
                "source": k,
                "source_footprint_m2": round(src[k].area, 1),
                "source_dry_land_m2": round(dry_src[k], 1),
                "scale": round(scale[k], 6),
                "source_anchor": [round(v, 3) for v in T[k].a],
                "world_anchor": [round(v, 3) for v in T[k].b],
                "footprint_m2": round(analytic[k]["footprint_m2"], 1),
                "inland_water_m2": round(analytic[k]["inland_water_m2"], 1),
                "satellite_rocks_m2": round(analytic[k]["rocks_m2"], 1),
                "dry_land_m2": round(analytic[k]["dry_land_m2"], 1),
                "dry_land_share": round(analytic[k]["dry_land_m2"] / total_dry, 5),
                "rocks_kept": len(own_rocks[k]), "ponds_kept": len(own_ponds[k]),
                "bounds_xzxz": [round(v, 1) for v in world_main[k].bounds],
                "centroid": [round(world_main[k].centroid.x, 1), round(world_main[k].centroid.y, 1)],
            } for k in ORDER
        },
        "verified": {
            "dry_land_m2": round(total_dry, 1),
            "dry_land_football_fields": round(total_dry / FOOTBALL_FIELD_M2, 2),
            "raster_texel_m": texel, "raster_supersample": SS,
            "raster_dry_land_m2": round(raster_total),
            "raster_by_island_m2": {k: round(v) for k, v in raster.items()},
            "raster_vs_target_pct": round((raster_total / TOTAL_AREA - 1) * 100, 3),
            "channel_gap_m": round(nui.distance(iti), 1),
            "channel_closest_points": [[round(p_n.x, 1), round(p_n.y, 1)], [round(p_i.x, 1), round(p_i.y, 1)]],
            "source_gap_m": round(src[kN].distance(src[kI]), 1),
            "centroid_bearing_deg_east_of_north": {"source_mirrored": round(bearing_src, 2), "world": round(bearing, 2)},
            "north_south_order_kept": bool(iti.centroid.y < nui.centroid.y),
            "rocks_left_out": len(dropped_rocks),
            "domain": {"size": size, "res": res, "origin": origin},
            "margins_m": {
                "north": round(min(iti.bounds[1], nui.bounds[1]) - origin, 1),
                "south": round(origin + size - max(nui.bounds[3], iti.bounds[3]), 1),
                "west": round(min(nui.bounds[0], iti.bounds[0]) - origin, 1),
                "east": round(origin + size - max(nui.bounds[2], iti.bounds[2]), 1),
            },
            "transform_checks": checks,
        },
    }

    pkg = {
        "name": "Moanara Isles", "version": 2, "fictional": True,
        "provenance": {
            "source": "saint-james-geodata: NOAA NGS CUSP shoreline polygons; cliff weights from the USGS/NOAA lidar heightfield",
            "transform": report["transform"],
            "note": "boundary geometry only; interior relief, seabed and vegetation are authored in the game",
        },
        "domain": {"size": size, "res": res},
        "bay": {"world": list(BAY_WORLD)},
        "islands": out_islands,
    }
    if not args.previews_only:
        with open(os.path.join(out_dir, "coast.json"), "w") as f:
            json.dump(pkg, f, separators=(",", ":"))
        with open(os.path.join(out_dir, "bake-report.json"), "w") as f:
            json.dump(report, f, indent=1)

    render_layout(out_islands, land, origin, texel, res, out_dir, args.tag, report)
    render_compare(src, own_rocks, own_ponds, out_islands, out_dir, args.tag, report)
    render_bay(out_islands, out_dir, args.tag)
    print(json.dumps({"islands": report["islands"], "verified": report["verified"]}, indent=1))
    print("wrote", out_dir)


# --------------------------------------------------------------------- previews

SEA, LAND, POND, GRID, INK = (12, 44, 78), (64, 132, 74), (40, 110, 150), (255, 255, 255), (255, 255, 255)


def font(sz):
    try:
        return ImageFont.load_default(size=sz)
    except TypeError:
        return ImageFont.load_default()


def cliff_col(w):
    return (int(70 + 185 * w), int(200 - 150 * w), int(90 - 60 * w))


def draw_islands(drw, islands, topx, width=2, fill=True):
    for isl in islands:
        if fill:
            for r in [isl["ring"]] + isl["islets"]:
                drw.polygon([topx(p) for p in r], fill=LAND)
            for r in isl["ponds"]:
                drw.polygon([topx(p) for p in r], fill=POND)
        ring, cw = isl["ring"], isl["cliff"]
        n = len(ring)
        for k in range(n):
            drw.line([topx(ring[k]), topx(ring[(k + 1) % n])], fill=cliff_col(cw[k]), width=width)


def render_layout(islands, land, origin, texel, res, out_dir, tag, report):
    """Whole domain (left) and the archipelago at 2 m per pixel-pair (right)."""
    W = 1400
    size = res * texel
    img = Image.new("RGB", (W, W), SEA)
    drw = ImageDraw.Draw(img)
    topx = lambda p: ((p[0] - origin) / size * W, (p[1] - origin) / size * W)
    f = font(15)
    for v in range(int(origin // 1000) * 1000, int(origin + size) + 1, 500):
        a = topx((v, v))[0]
        major = v % 1000 == 0
        drw.line([(a, 0), (a, W)], fill=(40, 78, 116) if not major else (70, 110, 150), width=1)
        drw.line([(0, a), (W, a)], fill=(40, 78, 116) if not major else (70, 110, 150), width=1)
        if major:
            drw.text((a + 3, 3), f"x {v}", fill=INK, font=f)
            drw.text((3, a + 3), f"z {v}", fill=INK, font=f)
    draw_islands(drw, islands, topx, width=2)
    for isl in islands:
        c = Polygon(isl["ring"]).centroid
        x, y = topx((c.x, c.y))
        drw.text((x - 46, y - 8), isl["name"], fill=INK, font=font(18))
    # home bay marker and the terrain LOD root tiles
    bx, by = topx((10, -42))
    drw.ellipse([bx - 5, by - 5, bx + 5, by + 5], outline=(255, 220, 80), width=2)
    drw.text((bx + 8, by - 6), "home cove", fill=(255, 220, 80), font=f)
    v = report["verified"]
    drw.text((12, W - 64), f"domain {size:.0f} m, {res} samples ({texel:g} m)   channel {v['channel_gap_m']} m   "
                           f"dry land {v['dry_land_m2']:,.0f} m2 = {v['dry_land_football_fields']} fields", fill=INK, font=f)
    drw.text((12, W - 42), "shoreline colour: green beach .. red sea cliff (weight from the measured ground)   north is up, +z south", fill=INK, font=f)
    drw.text((12, W - 20), "margins N {north} S {south} W {west} E {east} m".format(**v["margins_m"]), fill=INK, font=f)
    img.save(os.path.join(out_dir, f"preview-layout{tag}.png"))


def render_compare(src, own_rocks, own_ponds, islands, out_dir, tag, report):
    """Source coastlines and the transformed ones at ONE scale, north up."""
    scale = 0.2                              # px per metre
    pad = 60
    sb = [min(p.bounds[0] for p in src.values()), min(p.bounds[1] for p in src.values()),
          max(p.bounds[2] for p in src.values()), max(p.bounds[3] for p in src.values())]
    wb = [min(min(q[0] for q in i["ring"]) for i in islands), min(min(q[1] for q in i["ring"]) for i in islands),
          max(max(q[0] for q in i["ring"]) for i in islands), max(max(q[1] for q in i["ring"]) for i in islands)]
    sw, sh = (sb[2] - sb[0]) * scale, (sb[3] - sb[1]) * scale
    ww, wh = (wb[2] - wb[0]) * scale, (wb[3] - wb[1]) * scale
    H = int(max(sh, wh) + 2 * pad + 70)
    Wd = int(sw + ww + 4 * pad)
    img = Image.new("RGB", (Wd, H), SEA)
    drw = ImageDraw.Draw(img)
    f, fb = font(15), font(20)
    s2px = lambda p: (pad + (p[0] - sb[0]) * scale, pad + 30 + (p[1] - sb[1]) * scale)
    ox = sw + 3 * pad
    w2px = lambda p: (ox + (p[0] - wb[0]) * scale, pad + 30 + (p[1] - wb[1]) * scale)
    cols = {"Little Saint James": (240, 170, 70), "Great Saint James": (150, 200, 240)}
    for k, poly in src.items():
        drw.polygon([s2px(p) for p in poly.exterior.coords], fill=cols[k])
        for r in own_rocks[k]:
            drw.polygon([s2px(p) for p in r.exterior.coords], fill=cols[k])
        for r in own_ponds[k]:
            drw.polygon([s2px(p) for p in r.exterior.coords], fill=POND)
        c = poly.centroid
        drw.text((s2px((c.x, c.y))[0] - 60, s2px((c.x, c.y))[1] - 8), k, fill=(20, 20, 20), font=f)
    for isl in islands:
        col = cols[isl["source"]]
        for r in [isl["ring"]] + isl["islets"]:
            drw.polygon([w2px(p) for p in r], fill=col)
        for r in isl["ponds"]:
            drw.polygon([w2px(p) for p in r], fill=POND)
        c = Polygon(isl["ring"]).centroid
        drw.text((w2px((c.x, c.y))[0] - 50, w2px((c.x, c.y))[1] - 8), isl["name"], fill=(20, 20, 20), font=f)
    drw.text((pad, 14), "Measured shorelines (NOAA CUSP)", fill=INK, font=fb)
    drw.text((ox, 14), "Moanara Isles: mirrored east-west, each island scaled uniformly", fill=INK, font=fb)
    # 1 km scale bar
    y = H - 46
    drw.line([(pad, y), (pad + 1000 * scale, y)], fill=INK, width=3)
    drw.text((pad, y + 6), "1 km (both panels at the same scale, north up)", fill=INK, font=f)
    for row, (n, v) in enumerate(report["islands"].items()):
        drw.text((ox, y - 16 + 22 * row),
                 f"{n} (from {v['source']}): x{v['scale']:.4f}, {v['dry_land_m2']:,.0f} m2 dry land "
                 f"({v['dry_land_share'] * 100:.1f} %)", fill=INK, font=f)
    img.save(os.path.join(out_dir, f"preview-compare{tag}.png"))


def render_bay(islands, out_dir, tag):
    """The home cove at 2 px per metre with the fixtures of the original bay."""
    x0, x1, z0, z1 = -420, 440, -330, 330
    k = 2.0
    W, Hh = int((x1 - x0) * k), int((z1 - z0) * k)
    img = Image.new("RGB", (W, Hh), SEA)
    drw = ImageDraw.Draw(img)
    f = font(15)
    topx = lambda p: ((p[0] - x0) * k, (p[1] - z0) * k)
    draw_islands(drw, islands, topx, width=4)
    for v in range(-400, 441, 20):
        major = v % 100 == 0
        if x0 <= v <= x1:
            drw.line([topx((v, z0)), topx((v, z1))], fill=(255, 255, 255) if major else (120, 150, 180), width=1)
            if major:
                drw.text((topx((v, z0))[0] + 3, 3), f"x {v}", fill=INK, font=f)
        if z0 <= v <= z1:
            drw.line([topx((x0, v)), topx((x1, v))], fill=(255, 255, 255) if major else (120, 150, 180), width=1)
            if major:
                drw.text((3, topx((x0, v))[1] + 3), f"z {v}", fill=INK, font=f)
    Y = (255, 220, 80)
    # original bay fixtures (WorldLayout.js): beach span, pier, boat dock, reef, village, breaker strip
    drw.line([topx((-150, -42)), topx((170, -42))], fill=Y, width=3)
    drw.text(topx((-150, -58)), "original beach line z=-42, x -150..170", fill=Y, font=f)
    drw.line([topx((55, -64)), topx((55, 40))], fill=(255, 140, 60), width=5)
    drw.text(topx((60, 10)), "pier", fill=(255, 140, 60), font=f)
    cx, cz = topx((-78, 58))
    drw.ellipse([cx - 58 * k, cz - 58 * k, cx + 58 * k, cz + 58 * k], outline=(255, 120, 200), width=2)
    drw.text((cx - 20, cz - 8), "reef", fill=(255, 120, 200), font=f)
    vx, vz = topx((40, -118))
    drw.ellipse([vx - 95 * k, vz - 95 * k, vx + 95 * k, vz + 95 * k], outline=(230, 230, 230), width=2)
    drw.text((vx - 24, vz - 8), "village", fill=(230, 230, 230), font=f)
    drw.rectangle([topx((-175, -110)), topx((195, 12))], outline=(120, 255, 255), width=2)
    drw.text(topx((-172, -108)), "surf-station search window", fill=(120, 255, 255), font=f)
    img.save(os.path.join(out_dir, f"preview-bay{tag}.png"))


if __name__ == "__main__":
    main()
