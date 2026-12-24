#!/usr/bin/env python3
"""Shaded-relief maps of the route: one overview and one close-up per journey.

    .venv/bin/python Web/tools/make_map.py
Terrain: AWS Terrain Tiles (Terrarium; SRTM/ETOPO1, open data). Roads: OSRM on
OpenStreetMap data (ODbL). Only town coordinates are sent. Downloads are cached
in Source/map. Writes Web/assets/maps/*.jpg and Web/tools/route_map.json, with
every path in the pixel space of its own map.
"""
from __future__ import annotations
import io, json, math, time, urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import numpy as np
from PIL import Image, ImageFilter

ROOT = Path(__file__).resolve().parents[2]
CACHE = ROOT / "Source/map"; OUT = ROOT / "Web/assets/maps"
W, H = 3200, 1800
PLACES = {
    "athens": ("Athens", 23.7275, 37.9750), "meteora": ("Meteora", 21.6270, 39.7120),
    "metsovo": ("Metsovo", 21.1830, 39.7710), "ioannina": ("Ioannina", 20.8580, 39.6710),
    "parga": ("Parga", 20.4000, 39.2850), "sivota": ("Sivota", 20.2390, 39.4090),
    "preveza": ("Preveza", 20.7520, 38.9570), "lefkada": ("Lefkada", 20.7070, 38.8330),
}
# The boat day, from the photos' own GPS.
BOAT = [(20.2390, 39.4090), (20.2351, 39.4074), (20.2262, 39.4035), (20.2245, 39.3975), (20.2169, 39.3990),
        (20.2240, 39.4026), (20.2199, 39.4043)]
MAPS = {  # name: (centre lon, centre lat, width in degrees, tile zoom, stops, label sides)
    "overview": (21.75, 38.72, 6.0, 9, ["athens", "meteora", "metsovo", "ioannina", "parga", "sivota", "preveza", "lefkada"]),
    "leg2": (22.55, 38.86, 5.0, 9, ["athens", "meteora"]),
    "leg3": (21.23, 39.72, 1.25, 11, ["meteora", "metsovo", "ioannina"]),
    "leg4": (20.62, 39.47, 1.25, 11, ["ioannina", "parga"]),
    "leg5": (20.31, 39.345, 0.44, 12, ["parga", "sivota"]),
    "leg6": (20.60, 39.06, 1.20, 11, ["parga", "preveza", "lefkada"]),
}

def get(url: str, target: Path) -> bytes:
    if not target.exists():
        target.parent.mkdir(parents=True, exist_ok=True)
        for attempt in range(4):
            try:
                req = urllib.request.Request(url, headers={"User-Agent": "slideshow-map/1.0"})
                target.write_bytes(urllib.request.urlopen(req, timeout=40).read()); break
            except Exception:
                if attempt == 3: raise
                time.sleep(2 + 3 * attempt)
    return target.read_bytes()

def merc(lon, lat, z):
    n = 256 * 2 ** z
    return (lon + 180) / 360 * n, (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n

def terrain(box, z):
    x0, y0, x1, y1 = box
    tx0, ty0, tx1, ty1 = int(x0 // 256), int(y0 // 256), int(x1 // 256), int(y1 // 256)
    jobs = [(x, y) for y in range(ty0, ty1 + 1) for x in range(tx0, tx1 + 1)]
    def one(j):
        x, y = j
        raw = get(f"https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png", CACHE / f"t/{z}_{x}_{y}.png")
        a = np.asarray(Image.open(io.BytesIO(raw)).convert("RGB")).astype(np.float32)
        return a[..., 0] * 256 + a[..., 1] + a[..., 2] / 256 - 32768
    grid = np.zeros(((ty1 - ty0 + 1) * 256, (tx1 - tx0 + 1) * 256), np.float32)
    with ThreadPoolExecutor(8) as pool:
        for (x, y), a in zip(jobs, pool.map(one, jobs)):
            grid[(y - ty0) * 256:(y - ty0 + 1) * 256, (x - tx0) * 256:(x - tx0 + 1) * 256] = a
    im = Image.fromarray(grid)
    return np.asarray(im.transform((W, H), Image.Transform.EXTENT,
        (x0 - tx0 * 256, y0 - ty0 * 256, x1 - tx0 * 256, y1 - ty0 * 256), Image.Resampling.BICUBIC))

def ramp(v, stops):
    xs = [s[0] for s in stops]
    return np.stack([np.interp(v, xs, [s[1][c] for s in stops]) for c in range(3)], -1)

def blur(a, r):
    """Gaussian blur as three box blurs (Pillow cannot blur float images)."""
    n = max(1, round(r * 1.88 / 2))
    for _ in range(3):
        for axis in (0, 1):
            pad = [(n + 1, n) if i == axis else (0, 0) for i in (0, 1)]
            c = np.cumsum(np.pad(a, pad, mode="edge"), axis=axis, dtype=np.float64)
            hi = np.take(c, range(2 * n + 1, c.shape[axis]), axis); lo = np.take(c, range(0, c.shape[axis] - 2 * n - 1), axis)
            a = ((hi - lo) / (2 * n + 1)).astype(np.float32)
    return a

def paint(name, box, z, metres):
    e = terrain(box, z)
    sea = blur((e <= 0.5).astype(np.float32), 1.2)
    land = np.maximum(e, 0)
    k = {"overview": 2.6, "leg2": 2.4}.get(name, 1.7)
    def shade(h, k):
        gy, gx = np.gradient(h); gx, gy = gx * k / metres, gy * k / metres
        n = np.sqrt(gx * gx + gy * gy + 1)
        return (gx * .55 + gy * .55 + .63) / n
    s = .65 * shade(blur(land, 1.0), k) + .35 * shade(blur(land, 7), k * 1.7)
    col = ramp(land, [(0, (226, 214, 178)), (150, (204, 205, 158)), (500, (170, 181, 128)), (1000, (190, 170, 122)),
                      (1600, (214, 192, 156)), (2100, (244, 238, 228)), (2900, (255, 255, 255))])
    col = col * np.clip(.34 + s * 1.03, .25, 1.35)[..., None]
    near = blur(1 - sea, 42 if name in ("overview", "leg2") else 60)   # a pale glow along the shore
    water = ramp(np.clip(near * 2, 0, 1), [(0, (12, 58, 102)), (.35, (20, 92, 140)), (.75, (46, 146, 178)), (1, (112, 200, 208))])
    out = col * (1 - sea[..., None]) + water * sea[..., None]
    yy, xx = np.mgrid[0:H, 0:W]
    v = 1 - .30 * np.clip(((xx / W - .5) ** 2 + (yy / H - .5) ** 2) * 2.1 - .18, 0, 1)
    return Image.fromarray(np.clip(out * v[..., None], 0, 255).astype(np.uint8))

def road(a, b):
    (_, x1, y1), (_, x2, y2) = PLACES[a], PLACES[b]
    raw = get(f"https://router.project-osrm.org/route/v1/driving/{x1},{y1};{x2},{y2}?overview=full&geometries=geojson",
              CACHE / f"road_{a}_{b}.json")
    r = json.loads(raw)["routes"][0]
    return r["geometry"]["coordinates"], r["distance"] / 1000

def thin(pts, tol):
    keep = [pts[0]]
    for p in pts[1:-1]:
        if math.dist(p, keep[-1]) >= tol: keep.append(p)
    return keep + [pts[-1]]

def main():
    OUT.mkdir(parents=True, exist_ok=True); CACHE.mkdir(parents=True, exist_ok=True)
    data = {"width": W, "height": H, "maps": {}}
    for name, (lon, lat, deg, z, stops) in MAPS.items():
        cx, cy = merc(lon, lat, z); w = deg / 360 * 256 * 2 ** z; h = w * H / W
        box = (cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2)
        metres = 40075016 * math.cos(math.radians(lat)) * deg / 360 / W
        paint(name, box, z, metres).save(OUT / f"{name}.jpg", quality=88, progressive=True, optimize=True)
        px = lambda p: ((merc(p[0], p[1], z)[0] - box[0]) / w * W, (merc(p[0], p[1], z)[1] - box[1]) / h * H)
        legs = []
        for a, b in zip(stops, stops[1:]):
            if name == "overview" and (a, b) == ("sivota", "preveza"): a = "parga"
            pts, km = road(a, b)
            legs.append({"from": a, "to": b, "mode": "road", "km": round(km),
                         "d": "M" + "L".join(f"{x:.0f},{y:.0f}" for x, y in thin([px(p) for p in pts], 7))})
        if name == "leg5":
            legs.append({"from": "sivota", "to": "sivota", "mode": "boat", "d": "M" + "L".join(f"{x:.0f},{y:.0f}" for x, y in map(px, BOAT))})
        data["maps"][name] = {"src": f"assets/maps/{name}.jpg", "legs": legs,
                              "places": {s: {"name": PLACES[s][0], "xy": [round(v) for v in px(PLACES[s][1:])]} for s in stops}}
        print(name, [(l["from"], l["to"], l.get("km")) for l in legs], {s: data["maps"][name]["places"][s]["xy"] for s in stops}, flush=True)
    (Path(__file__).with_name("route_map.json")).write_text(json.dumps(data, separators=(",", ":")))

if __name__ == "__main__":
    main()
