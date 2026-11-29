"""Resolve manually selected spots against the checked-in Overture extracts."""
import gzip
import json
import math
import re
from collections import defaultdict
from pathlib import Path

from shapely import make_valid, union_all
from shapely.geometry import Point, mapping, shape

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "dist/data"
KINDS = {"park": "Park", "garden": "Garden", "nature_reserve": "Nature area",
         "recreation_ground": "Recreation ground", "recreation": "Playground",
         "viewpoint": "Scenic spot", "landmark": "Landmark", "library": "Library"}
CURATED_KINDS = set(KINDS.values()) | {
    "Café", "Restaurant", "Shop", "Shopping center", "Historic site", "Train station"
}


def load(folder, layer):
    with gzip.open(folder / f"{layer}.geojson.gz", "rt") as source:
        return json.load(source)["features"]


def key(name):
    return re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")


def mini_map(boundary, spots):
    west, south, east, north = boundary.bounds
    aspect = math.cos(math.radians((south + north) / 2))
    scale = min(126 / ((east - west) * aspect), 62 / (north - south))

    def project(x, y):
        return [round(72 + (x - (west + east) / 2) * aspect * scale, 1),
                round(38 + ((south + north) / 2 - y) * scale, 1)]

    def rings(geometry):
        if geometry.geom_type == "Polygon":
            yield from [geometry.exterior, *geometry.interiors]
        elif hasattr(geometry, "geoms"):
            for part in geometry.geoms:
                yield from rings(part)

    outline = [[coordinate for x, y in ring.coords for coordinate in project(x, y)]
               for ring in rings(boundary.simplify(0.7 / scale, preserve_topology=True))]
    return {"outline": outline, "pins": [project(*spot["point"]) for spot in spots]}


def resolve_spot(item, candidates, boundary):
    if isinstance(item, dict):
        label, kind = item["name"], item["kind"]
        if kind not in CURATED_KINDS:
            raise ValueError(f"Unsupported spot type for {label}: {kind}")
        point = Point(item["point"])
        if boundary.covers(point):
            return label, label, kind, point
    else:
        source, label = (item, item) if isinstance(item, str) else item
        for geometry, kind in candidates[source]:
            point = geometry.representative_point()
            if boundary.covers(point):
                return source, label, KINDS[kind], point
    raise ValueError(f"{label} is missing or outside the area")


def build_city(region, selections, previous):
    folder = DATA if region == "sf" else DATA / region
    boundaries = defaultdict(list)
    for feature in load(folder, "districts"):
        boundaries[feature["properties"]["name"]].append(make_valid(shape(feature["geometry"])))
    custom_boundaries = defaultdict(list)
    if region == "sf":
        extra = json.loads((ROOT / "scripts/sf_stamp_boundaries.geojson").read_text())
        for feature in extra["features"]:
            name = feature["properties"]["name"]
            custom_boundaries[name].append(make_valid(shape(feature["geometry"])))
    candidates = defaultdict(list)
    for layer in ("parks", "places"):
        for feature in load(folder, layer):
            props = feature["properties"]
            selection = selections.get(props.get("name"))
            if layer == "parks" and props["kind"] == "park" and isinstance(selection, dict) and selection.get("park"):
                custom_boundaries[props["name"]].append(make_valid(shape(feature["geometry"])))
            if props.get("name") and props["kind"] in KINDS:
                geometry = shape(feature["geometry"])
                candidates[props["name"]].append((geometry, props["kind"]))

    existing = {stamp["boundary"]: stamp for stamp in previous["stamps"]}
    stamps = []
    for name, selection in selections.items():
        park = isinstance(selection, dict) and selection.get("park", False)
        names = selection["spots"] if park else selection
        outlines = custom_boundaries.get(name, boundaries.get(name))
        minimum = 1 if park else 2
        if not outlines or len(names) < minimum:
            raise ValueError(f"{region}: need a boundary and at least {minimum} spot(s) for {name}")
        boundary = union_all(outlines)
        spot_ids = set()
        spots = []
        for item in names:
            try:
                source, label, kind, point = resolve_spot(item, candidates, boundary)
            except ValueError as error:
                raise ValueError(f"{region}/{name}: {error}") from error
            spot_id = key(source)
            if spot_id in spot_ids:
                raise ValueError(f"{region}/{name}: duplicate spot {source}")
            spot_ids.add(spot_id)
            spot = {"id": spot_id, "name": label, "kind": kind,
                    "point": [round(point.x, 6), round(point.y, 6)]}
            if isinstance(item, dict) and item.get("mergedFrom"):
                spot["mergedFrom"] = item["mergedFrom"]
            spots.append(spot)

        previous_ids = [old_id for spot in spots for old_id in spot.get("mergedFrom", [])]
        if spot_ids.intersection(previous_ids) or len(previous_ids) != len(set(previous_ids)):
            raise ValueError(f"{region}/{name}: a merged spot also belongs to another stop")

        old = existing.get(name, {})
        label = re.sub(r"^Zone \d+ ", "", name)
        kind = "Zone" if label != name else "Neighborhood"
        if park:
            label, kind = selection["name"], "Park"
        else:
            label, kind = old.get("name", label), old.get("kind", kind)
        stamp = {"id": old.get("id", f"{region}/{key(name)}"),
                       "name": label, "kind": kind,
                       "boundary": name, "bounds": old.get("bounds", list(boundary.bounds)),
                       "legacyCells": old.get("cells", []), "spots": spots,
                       "preview": mini_map(boundary, spots)}
        if name in custom_boundaries:
            stamp["geometry"] = mapping(boundary)
        stamps.append(stamp)
    return {"name": previous["name"], "stamps": stamps}


def main():
    curated = json.loads((ROOT / "scripts/stamp_spots.json").read_text())
    with gzip.open(ROOT / "scripts/legacy_stamps.json.gz", "rt") as source:
        history = json.load(source)
    catalog = {region: build_city(region, spots, history[region]) for region, spots in curated.items()}
    payload = json.dumps(catalog, separators=(",", ":"), ensure_ascii=False).encode()
    (DATA / "stamps.json.gz").write_bytes(gzip.compress(payload, mtime=0))
    for region, city in catalog.items():
        print(f"{region}: {len(city['stamps'])} areas, {sum(len(s['spots']) for s in city['stamps'])} spots")


if __name__ == "__main__":
    main()
