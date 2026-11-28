"""Resolve manually selected spots against the checked-in Overture extracts."""
import gzip
import json
import re
from collections import defaultdict
from pathlib import Path

from shapely import make_valid, union_all
from shapely.geometry import shape

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "dist/data"
KINDS = {"park": "Park", "garden": "Garden", "nature_reserve": "Nature area",
         "recreation_ground": "Recreation ground", "recreation": "Playground",
         "viewpoint": "Scenic spot", "landmark": "Landmark", "library": "Library"}


def load(folder, layer):
    with gzip.open(folder / f"{layer}.geojson.gz", "rt") as source:
        return json.load(source)["features"]


def key(name):
    return re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")


def build_city(region, selections, previous):
    folder = DATA if region == "sf" else DATA / region
    boundaries = defaultdict(list)
    for feature in load(folder, "districts"):
        boundaries[feature["properties"]["name"]].append(make_valid(shape(feature["geometry"])))
    candidates = defaultdict(list)
    for layer in ("parks", "places"):
        for feature in load(folder, layer):
            props = feature["properties"]
            if props.get("name") and props["kind"] in KINDS:
                geometry = shape(feature["geometry"])
                candidates[props["name"]].append((geometry, props["kind"]))

    existing = {stamp["boundary"]: stamp for stamp in previous["stamps"]}
    stamps = []
    for name, names in selections.items():
        if len(names) < 2 or name not in boundaries:
            raise ValueError(f"{region}: need a boundary and at least two spots for {name}")
        boundary = union_all(boundaries[name])
        spot_ids = set()
        spots = []
        for item in names:
            source, label = (item, item) if isinstance(item, str) else item
            for geometry, kind in candidates[source]:
                point = geometry.representative_point()
                if boundary.covers(point):
                    break
            else:
                raise ValueError(f"{region}/{name}: {source} is missing or outside the area")
            spot_id = key(source)
            if spot_id in spot_ids:
                raise ValueError(f"{region}/{name}: duplicate spot {source}")
            spot_ids.add(spot_id)
            spots.append({"id": spot_id, "name": label, "kind": KINDS[kind],
                          "point": [round(point.x, 6), round(point.y, 6)]})

        old = existing.get(name, {})
        label = re.sub(r"^Zone \d+ ", "", name)
        kind = "Zone" if label != name else "Neighborhood"
        if region == "bentonville":
            label, kind = "Bentonville Parks & Trails", "Area"
        else:
            label, kind = old.get("name", label), old.get("kind", kind)
        stamps.append({"id": old.get("id", f"{region}/{key(name)}"),
                       "name": label, "kind": kind,
                       "boundary": name, "bounds": old.get("bounds", list(boundary.bounds)),
                       "legacyCells": old.get("cells", []), "spots": spots})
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
