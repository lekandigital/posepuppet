#!/usr/bin/env python3
"""Bake the Moanara Isles coastline package from saint-james-geodata.

Transforms the measured Great / Little Saint James shorelines into the
fictional Moanara archipelago used by the Tidewater app:

  1. Project the NOAA CUSP shoreline polygons (WGS84) into the package CRS
     (NAD83 / UTM 20N, EPSG:26920) and then into game meters
     (x = E - 306736, z = 2025100 - N; x east, z south, y up).
  2. Reflect the whole two-island configuration across the vertical axis in
     top-down map coordinates: (x, z) -> (-x, z).
  3. Uniformly scale each island about its own centroid so the combined land
     area equals ~700 American football fields (3,745,850 m^2), split
     88% / 12%:
       - Little Saint James -> Moanara Nui (primary), ~3,296,348 m^2
       - Great Saint James  -> Moanara Iti (secondary), ~449,502 m^2
     North-south ordering is preserved (Iti north of Nui); positions are not
     exchanged.
  4. Translate the pair so Moanara Nui's big south-facing bay head sits at
     the original Tidewater village bay (beach shoreline near x=10, z=-42),
     which keeps every bay-anchored vendor system (breakers, swash sim,
     pier, village, reef, sound zones) on valid coordinates.
  5. Sample the measured heightfield (runtime/height-4m.f32le) along each
     original shoreline to carry a per-vertex cliff weight into the game,
     so the reference islands' real cliff zones keep (and intensify) their
     character without copying the measured topography.
  6. Carry the islands' mapped inland ponds through the same transform
     (reinterpreted in-game as tidal lagoons slightly below sea level).

Outputs (apps/tidewater-dolphin/public/world/moanara/):
  - coast.json          vector package consumed by ArchipelagoTerrainData
  - bake-report.json    verification: areas, scales, channel, margins
  - preview-layout.png  top-down land mask with grid + annotations
  - preview-cliff.png   cliff-weight visualization along the shorelines

Run on the Ubuntu box:
  ~/Dev/geo-venv/bin/python tools/archipelago/bake.py \
      --geodata ~/Dev/saint-james-geodata
"""

import argparse
import json
import math
import os

import numpy as np
from PIL import Image, ImageDraw
from pyproj import Transformer
from shapely.geometry import Polygon
from shapely.affinity import scale as shp_scale, translate as shp_translate

# ----------------------------------------------------------------- constants

# Package CRS game anchor (see saint-james-geodata INTEGRATION.md)
CENTER_E, CENTER_N = 306736.0, 2025100.0
# Geodata domain (for reading height-4m.f32le): 4096 m square, NW corner
GEO_ORIGIN = -2048.0
GEO_RES4 = 1024  # height-4m.f32le is 1024^2 at 4 m, row 0 north

FOOTBALL_FIELD_M2 = 5351.215  # 57,600 sq ft incl. end zones
TOTAL_AREA = 700 * FOOTBALL_FIELD_M2  # 3,745,850.5 m^2
SPLIT = {"Little Saint James": 0.88, "Great Saint James": 0.12}
NAMES = {"Little Saint James": "Moanara Nui", "Great Saint James": "Moanara Iti"}
IDS = {"Little Saint James": 1, "Great Saint James": 2}

# World domain for the game (centered; multiple of the 2048 m CDLOD root)
WORLD_SIZE = 10240.0
WORLD_RES = 4096  # 2.5 m texels

# Composition (game meters).
# Moanara Nui: its mirrored+scaled bay head is translated onto the original
# Tidewater bay (beach shoreline near x = 10, z = -42, ocean to the south).
# BAY_LOCAL is that bay-head point in Nui's mirrored, scaled, centroid-centered
# frame; it was read off the probe preview and then refined so the shoreline
# crosses the vendor breaker strip (x in [-175, 195], z in [-110, 12]).
BAY_LOCAL = (150.0, 470.0)   # refined by --probe
BAY_WORLD = (10.0, -42.0)
CHANNEL_GAP = 350.0          # closest-approach water gap between the islands
ITI_CENTROID_X = 220.0       # secondary island centroid east of the bay axis

ISLET_ATTACH_DIST = 400.0    # m: islets within this of an island transform with it
POND_MIN_AREA = 1200.0       # m^2 after scaling: drop slivers


def to_game(pts):
    return [(e - CENTER_E, CENTER_N - n) for e, n in pts]


def ring_of(geom):
    if geom["type"] == "Polygon":
        return geom["coordinates"][0]
    raise ValueError(geom["type"])


def mirror(poly):
    m = shp_scale(poly, xfact=-1, yfact=1, origin=(0, 0))
    return m


def load_height4(geodata):
    path = os.path.join(geodata, "runtime", "height-4m.f32le")
    h = np.fromfile(path, dtype="<f4")
    assert h.size == GEO_RES4 * GEO_RES4, h.size
    return h.reshape(GEO_RES4, GEO_RES4)  # row 0 north


def height_at(h4, x, z):
    """Bilinear sample of the measured heightfield at game (x, z)."""
    fx = (x - GEO_ORIGIN) / 4.0 - 0.5
    fz = (z - GEO_ORIGIN) / 4.0 - 0.5
    fx = min(max(fx, 0.0), GEO_RES4 - 1.001)
    fz = min(max(fz, 0.0), GEO_RES4 - 1.001)
    i, j = int(fx), int(fz)
    tx, tz = fx - i, fz - j
    a = h4[j, i] * (1 - tx) + h4[j, i + 1] * tx
    b = h4[j + 1, i] * (1 - tx) + h4[j + 1, i + 1] * tx
    return a * (1 - tz) + b * tz


def cliff_weights(h4, ring):
    """Per-vertex cliff weight from the measured terrain: how steeply the
    original ground rises just inland of the shoreline vertex."""
    n = len(ring)
    ws = np.zeros(n, dtype=np.float32)
    for k in range(n - 1):  # last == first
        x0, z0 = ring[k]
        x1, z1 = ring[(k + 1) % (n - 1)]
        # inward normal: ring is CCW in game coords (z south) for land on the
        # left; robustly, probe both normals and take the one that gains height
        dx, dz = x1 - x0, z1 - z0
        L = math.hypot(dx, dz) or 1.0
        nx, nz = -dz / L, dx / L
        best = 0.0
        for sgn in (1.0, -1.0):
            h5 = height_at(h4, x0 + sgn * nx * 6, z0 + sgn * nz * 6)
            h20 = height_at(h4, x0 + sgn * nx * 20, z0 + sgn * nz * 20)
            h40 = height_at(h4, x0 + sgn * nx * 40, z0 + sgn * nz * 40)
            if h40 <= 0.2:  # pointing to sea
                continue
            rise = max(h20 - max(h5, 0.0), (h40 - max(h5, 0.0)) * 0.5)
            slope = rise / 20.0
            best = max(best, slope)
        # slope 0.15 -> 0, slope 0.65+ -> 1
        t = (best - 0.15) / 0.5
        ws[k] = min(max(t, 0.0), 1.0)
    ws[n - 1] = ws[0]
    # soften along the ring so segments blend (approx 7-vertex box)
    k = np.ones(7) / 7.0
    ws = np.convolve(np.concatenate([ws[-8:-1], ws, ws[1:8]]), k, mode="same")[7:-7]
    return ws.astype(np.float32)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--geodata", required=True)
    ap.add_argument("--out", default=None)
    ap.add_argument("--probe", action="store_true",
                    help="render the un-translated mirrored/scaled islands with "
                         "a fine grid to pick anchor points, then exit")
    args = ap.parse_args()
    geodata = os.path.expanduser(args.geodata)
    out_dir = args.out or os.path.join(
        os.path.dirname(os.path.abspath(__file__)), "..", "..", "public", "world", "moanara")
    out_dir = os.path.abspath(out_dir)
    os.makedirs(out_dir, exist_ok=True)

    tr = Transformer.from_crs("EPSG:4326", "EPSG:26920", always_xy=True)
    coast = json.load(open(os.path.join(geodata, "vectors", "coastline.geojson")))
    inland = json.load(open(os.path.join(geodata, "vectors", "inland_water.geojson")))
    h4 = load_height4(geodata)

    # ---- source polygons in game meters -------------------------------
    main_polys, islets = {}, []
    for f in coast["features"]:
        name = f["properties"].get("name")
        ring_ll = ring_of(f["geometry"])
        ring_gm = to_game([tr.transform(lon, lat) for lon, lat in ring_ll])
        if name in SPLIT:
            cw = cliff_weights(h4, ring_gm)
            main_polys[name] = (Polygon(ring_gm), cw)
        elif name in (None,) and f["properties"].get("full_area_m2", 0) < 60000:
            islets.append(Polygon(ring_gm))
        # Saint Thomas and Dog Island are intentionally dropped.

    ponds = []
    for f in inland["features"]:
        g = f["geometry"]
        rings = g["coordinates"] if g["type"] == "Polygon" else [r for p in g["coordinates"] for r in p]
        ring_gm = to_game([tr.transform(lon, lat) for lon, lat in rings[0]])
        ponds.append(Polygon(ring_gm))

    # ---- per-island transform ------------------------------------------
    transforms = {}
    report = {"total_target_m2": TOTAL_AREA, "islands": {}}
    for src, frac in SPLIT.items():
        poly, cw = main_polys[src]
        target = frac * TOTAL_AREA
        pm = mirror(poly)
        c = pm.centroid
        s = math.sqrt(target / pm.area)
        transforms[src] = {"scale": s, "cx": c.x, "cz": c.y}
        report["islands"][NAMES[src]] = {
            "source": src, "source_area_m2": round(poly.area, 1),
            "target_area_m2": round(target, 1), "scale": round(s, 6),
        }

    # Nui translation: bay anchor -> bay world
    tN = transforms["Little Saint James"]
    tN["tx"] = BAY_WORLD[0] - BAY_LOCAL[0]
    tN["tz"] = BAY_WORLD[1] - BAY_LOCAL[1]

    def apply(src, geom):
        """mirror -> uniform scale about own centroid -> center -> translate"""
        t = transforms[src]
        g = mirror(geom)
        g = shp_scale(g, xfact=t["scale"], yfact=t["scale"], origin=(t["cx"], t["cz"], 0))
        g = shp_translate(g, xoff=t.get("tx", 0) - t["cx"], yoff=t.get("tz", 0) - t["cz"])
        return g

    nui = apply("Little Saint James", main_polys["Little Saint James"][0])

    if args.probe:
        # Draw Nui centered on its centroid with a 100 m grid to pick BAY_LOCAL.
        render_probe(main_polys, transforms, out_dir)
        return

    # Iti translation: preserve N-S order, set channel gap to CHANNEL_GAP
    tI = transforms["Great Saint James"]
    tI["tx"] = ITI_CENTROID_X
    tI["tz"] = 0.0
    iti0 = apply("Great Saint James", main_polys["Great Saint James"][0])
    # slide Iti north until the closest approach to Nui equals CHANNEL_GAP
    nui_north = nui.bounds[1]
    dz = (nui_north - iti0.bounds[3]) - CHANNEL_GAP
    lo, hi = dz - 600, dz + 600
    for _ in range(40):
        mid = 0.5 * (lo + hi)
        d = shp_translate(iti0, yoff=mid).distance(nui)
        if d < CHANNEL_GAP:
            hi = mid
        else:
            lo = mid
    tI["tz"] = 0.5 * (lo + hi)
    iti = apply("Great Saint James", main_polys["Great Saint James"][0])

    # ---- attach islets and ponds ---------------------------------------
    out_islands = []
    for src in ("Little Saint James", "Great Saint James"):
        poly0, cw = main_polys[src]
        g = {"Little Saint James": nui, "Great Saint James": iti}[src]
        isl = []
        for p in islets:
            if p.distance(poly0) < ISLET_ATTACH_DIST:
                isl.append(apply(src, p))
        pnd = []
        for p in ponds:
            if p.within(poly0.buffer(5)):
                q = apply(src, p)
                if q.area >= POND_MIN_AREA:
                    pnd.append(q)
        t = transforms[src]
        ring = list(g.exterior.coords)
        out_islands.append({
            "id": IDS[src], "name": NAMES[src], "source": src,
            "scale": t["scale"],
            "translate": [round(t.get("tx", 0), 2), round(t.get("tz", 0), 2)],
            "ring": [[round(x, 2), round(z, 2)] for x, z in ring],
            "cliff": [round(float(w), 3) for w in cw],
            "islets": [[[round(x, 2), round(z, 2)] for x, z in i.exterior.coords] for i in isl],
            "ponds": [[[round(x, 2), round(z, 2)] for x, z in p.exterior.coords] for p in pnd],
        })

    # ---- verification raster -------------------------------------------
    res, size, origin = WORLD_RES, WORLD_SIZE, -WORLD_SIZE / 2
    texel = size / res
    land = np.zeros((res, res), dtype=np.uint8)
    img = Image.new("L", (res, res), 0)
    drw = ImageDraw.Draw(img)

    def px(pt):
        return ((pt[0] - origin) / texel, (pt[1] - origin) / texel)

    for isl in out_islands:
        drw.polygon([px(p) for p in isl["ring"]], fill=255)
        for i in isl["islets"]:
            drw.polygon([px(p) for p in i], fill=255)
        for p in isl["ponds"]:
            drw.polygon([px(p) for p in p], fill=0)
    land = (np.asarray(img) > 127)

    cell = texel * texel
    area_total = float(land.sum()) * cell
    # per-island area via half-plane split at the channel midline
    mid_z = (nui.bounds[1] + iti.bounds[3]) / 2
    rows = np.arange(res) * texel + origin + texel / 2
    south = rows > mid_z
    area_nui = float(land[south].sum()) * cell
    area_iti = float(land[~south].sum()) * cell

    report["verified"] = {
        "raster_texel_m": texel,
        "land_area_m2": round(area_total),
        "land_area_football_fields": round(area_total / FOOTBALL_FIELD_M2, 1),
        "nui_area_m2": round(area_nui), "iti_area_m2": round(area_iti),
        "nui_share": round(area_nui / area_total, 4),
        "channel_gap_m": round(nui.distance(iti), 1),
        "nui_bounds": [round(v, 1) for v in nui.bounds],
        "iti_bounds": [round(v, 1) for v in iti.bounds],
        "domain": {"size": size, "res": res, "origin": origin},
        "margins_m": {
            "north": round(iti.bounds[1] - origin, 1),
            "south": round(origin + size - nui.bounds[3], 1),
            "west": round(min(nui.bounds[0], iti.bounds[0]) - origin, 1),
            "east": round(origin + size - max(nui.bounds[2], iti.bounds[2]), 1),
        },
    }

    # ---- write package --------------------------------------------------
    pkg = {
        "name": "Moanara Isles",
        "fictional": True,
        "provenance": {
            "source": "saint-james-geodata (NOAA CUSP shoreline, USGS/NOAA lidar)",
            "transform": "mirror (x,z)->(-x,z); uniform per-island scale; translate",
            "note": "boundary geometry preserved; interior topography re-authored in-game",
        },
        "domain": {"size": size, "res": res, "origin": origin},
        "bay": {"world": list(BAY_WORLD)},
        "islands": out_islands,
    }
    with open(os.path.join(out_dir, "coast.json"), "w") as f:
        json.dump(pkg, f, separators=(",", ":"))
    with open(os.path.join(out_dir, "bake-report.json"), "w") as f:
        json.dump(report, f, indent=1)

    render_previews(out_islands, land, origin, texel, res, out_dir)
    print(json.dumps(report["verified"], indent=1))
    print("wrote", out_dir)


def render_probe(main_polys, transforms, out_dir):
    """Nui in its centroid frame with a 100 m grid (pick BAY_LOCAL from this)."""
    src = "Little Saint James"
    poly, _ = main_polys[src]
    t = transforms[src]
    g = mirror(poly)
    g = shp_scale(g, xfact=t["scale"], yfact=t["scale"], origin=(t["cx"], t["cz"], 0))
    g = shp_translate(g, xoff=-t["cx"], yoff=-t["cz"])
    W = 1600
    span = 3400.0
    img = Image.new("RGB", (W, W), (8, 32, 64))
    drw = ImageDraw.Draw(img)
    def px(p):
        return ((p[0] + span / 2) / span * W, (p[1] + span / 2) / span * W)
    drw.polygon([px(p) for p in g.exterior.coords], fill=(60, 130, 70))
    for v in range(-1600, 1700, 100):
        x0, _ = px((v, 0))
        drw.line([(x0, 0), (x0, W)], fill=(255, 255, 255, 30), width=1)
        drw.line([(0, x0), (W, x0)], fill=(255, 255, 255, 30), width=1)
        if v % 500 == 0:
            drw.text((x0 + 2, 4), f"x={v}", fill=(255, 255, 255))
            drw.text((4, x0 + 2), f"z={v}", fill=(255, 255, 255))
    img.save(os.path.join(out_dir, "probe-nui.png"))
    print("wrote probe-nui.png (centroid frame)")


def render_previews(islands, land, origin, texel, res, out_dir):
    scale = res // 2048 or 1
    small = land[:: scale, :: scale]
    W = small.shape[0]
    rgb = np.empty((W, W, 3), dtype=np.uint8)
    rgb[:, :] = (10, 42, 74)
    rgb[small] = (58, 125, 68)
    img = Image.fromarray(rgb, "RGB")
    drw = ImageDraw.Draw(img)
    step_px = int(1000 / (texel * scale))
    for k in range(0, W, step_px):
        drw.line([(k, 0), (k, W)], fill=(255, 255, 255), width=1)
        drw.line([(0, k), (W, k)], fill=(255, 255, 255), width=1)
        v = origin + k * texel * scale
        drw.text((k + 3, 3), f"x={v:.0f}", fill=(255, 255, 255))
        drw.text((3, k + 12), f"z={v:.0f}", fill=(255, 255, 255))
    img = img.resize((1024, 1024), Image.NEAREST)
    img.save(os.path.join(out_dir, "preview-layout.png"))

    # cliff preview: shoreline tinted by cliff weight
    img2 = Image.new("RGB", (2048, 2048), (6, 24, 48))
    d2 = ImageDraw.Draw(img2)
    def topx(p):
        return ((p[0] - origin) / (res * texel) * 2048, (p[1] - origin) / (res * texel) * 2048)
    for isl in islands:
        ring, cw = isl["ring"], isl["cliff"]
        for k in range(len(ring) - 1):
            w = cw[min(k, len(cw) - 1)]
            col = (int(60 + 195 * w), int(160 - 110 * w), int(60 - 30 * w))
            d2.line([topx(ring[k]), topx(ring[k + 1])], fill=col, width=3)
    img2 = img2.resize((1024, 1024), Image.LANCZOS)
    img2.save(os.path.join(out_dir, "preview-cliff.png"))


if __name__ == "__main__":
    main()
