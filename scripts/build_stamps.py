"""Build the stamp catalog from the checked-in Overture extracts."""
import gzip
import json
import math
import re
import subprocess
from pathlib import Path

from shapely import box, make_valid, union_all
from shapely.geometry import shape
from shapely.strtree import STRtree

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "dist/data"
# Prefer recognizable, non-overlapping named areas. City boundaries fill gaps
# in the neighborhood data. Chennai uses the numbered municipal zones.
AREAS = {
    "sf": ["Alamo Square", "Duboce Triangle", "Hayes Valley", "Lower Haight", "South of Market"],
    "oakland": ["Little Saigon"],
    "sunnyvale": ["Birdland"],
    "mountain-view": ["Mountain View"],
    "palo-alto": ["College Terrace", "Downtown North", "Old Palo Alto", "Professorville"],
    "fremont": ["Fremont"],
    "newark": ["Newark"],
    "union-city": ["Union City"],
    "san-jose": ["Horace Mann", "Santa Teresa", "Seven Trees", "Willow Glen"],
    "nyc": ["Brighton Beach", "Brooklyn Heights", "Chelsea District", "Forest Hills",
            "Fort Greene", "Greenpoint", "Park Slope", "Stuy Town", "Westchester Square"],
    "bentonville": ["Bentonville"],
}
LOCAL_WAYS = {"primary", "secondary", "tertiary", "residential", "unclassified",
              "living_street", "pedestrian", "footway", "path", "cycleway", "steps", "track"}


def features(folder, layer):
    with gzip.open(folder / f"{layer}.geojson.gz", "rt") as src:
        return json.load(src)["features"]


def parts(geometry):
    if geometry.geom_type == "Polygon" and not geometry.is_empty:
        yield geometry
    elif hasattr(geometry, "geoms"):
        for item in geometry.geoms:
            yield from parts(item)


def coverage_tree(folder, layer, extent):
    polygons = []
    for item in features(folder, layer):
        geom = shape(item["geometry"])
        if geom.intersects(extent):
            polygons.extend(parts(make_valid(geom)))
    return STRtree(polygons)


def nearby_geometry(tree, area):
    return union_all(tree.geometries.take(tree.query(area, predicate="intersects")))


def path(geometry, bounds):
    west, south, east, north = bounds
    width = (east - west) * math.cos(math.radians((south + north) / 2))
    height = north - south
    scale = min(130 / width, 66 / height)
    x_scale = scale * width / (east - west)

    def point(x, y):
        return [round(72 + (x - (west + east) / 2) * x_scale, 1),
                round(38 + ((south + north) / 2 - y) * scale, 1)]

    return [[value for x, y in list(ring.coords)[:-1] for value in point(x, y)]
            for poly in parts(geometry.simplify(0.000045, preserve_topology=True))
            for ring in [poly.exterior, *poly.interiors]]


def region_stamps(region, bounds, cells):
    folder = DATA if region == "sf" else DATA / region
    boundary_features = features(folder, "districts")
    by_name = {}
    for feature in boundary_features:
        name = feature["properties"]["name"]
        by_name.setdefault(name, []).append(feature)
    names = AREAS.get(region)
    if region == "chennai":
        names = sorted((name for name in by_name if re.match(r"^Zone \d+ ", name)),
                       key=lambda name: int(name.split()[1]))
    extent = box(*bounds)
    targets = {}
    for name in names:
        if name not in by_name:
            raise ValueError(f"{region}: missing boundary for {name}")
        boundary = union_all([make_valid(shape(f["geometry"])) for f in by_name[name]]).intersection(extent)
        targets[name] = boundary
    study_area = box(*union_all(list(targets.values())).bounds)
    land = coverage_tree(folder, "land", study_area)
    water = coverage_tree(folder, "water", study_area)
    roads = STRtree([geom for feature in features(folder, "roads")
                     if feature["properties"]["kind"] in LOCAL_WAYS
                     and (geom := shape(feature["geometry"])).intersects(study_area)])
    ids = list(cells)
    cell_tree = STRtree([shape({"type": "Polygon", "coordinates": [cells[key]]}) for key in ids])

    stamps = []
    for name, boundary in targets.items():
        eligible_land = boundary.intersection(nearby_geometry(land, boundary)).difference(nearby_geometry(water, boundary))
        if eligible_land.is_empty:
            raise ValueError(f"{region}: no land for {name}")
        bounds = eligible_land.bounds
        # Convert local longitude/latitude area to m² at the area's midpoint.
        metres_per_degree = math.pi * 6378137 / 180
        area_factor = metres_per_degree ** 2 * math.cos(math.radians((bounds[1] + bounds[3]) / 2))
        coverage = {}
        for index in sorted(cell_tree.query(eligible_land, predicate="intersects")):
            piece = eligible_land.intersection(cell_tree.geometries[index])
            weight = round(piece.area * area_factor)
            if weight >= 5000 and len(roads.query(piece, predicate="intersects")):
                coverage[ids[index]] = [weight, path(piece, bounds)]

        if not coverage:
            raise ValueError(f"{region}: no eligible territories for {name}")
        total = sum(value[0] for value in coverage.values())
        minimum = 2 if len(coverage) > 1 else 1
        kind = "Zone" if region == "chennai" else (
            "City" if by_name[name][0]["properties"]["kind"] == "locality" else "Neighborhood")
        label = re.sub(r"^Zone \d+ ", "", name) if kind == "Zone" else name
        label = {"Chelsea District": "Chelsea", "Stuy Town": "Stuyvesant Town"}.get(label, label)
        key = re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")
        stamps.append({"id": f"{region}/{key}", "name": label, "boundary": name, "kind": kind,
                       "bounds": [round(n, 6) for n in bounds], "target": min(600000, math.ceil(total * .35)),
                       "minimum": minimum, "outline": path(eligible_land, bounds), "cells": coverage})
    return stamps


def main():
    regions = json.loads((DATA / "regions.json").read_text())
    # Reuse the exact browser territory grid so awards and outlines agree.
    cells = json.loads(subprocess.check_output(["node", "--input-type=module", "-e", """
import {readFileSync} from 'node:fs';
import {territoryAt, territoryPolygon} from './dist/territories.js';
const regions = JSON.parse(readFileSync('dist/data/regions.json'));
const result = {};
for (const [id, {bounds: [west, south, east, north]}] of Object.entries(regions)) {
  const corners = [[west, south], [west, north], [east, south], [east, north]].map(([x, y]) => territoryAt(x, y));
  const qs = corners.map(([q]) => q);
  const rs = corners.map(([, r]) => r);
  const cells = {};
  for (let q = Math.min(...qs) - 2; q <= Math.max(...qs) + 2; q++) {
    for (let r = Math.min(...rs) - 2; r <= Math.max(...rs) + 2; r++) {
      cells[[q, r].join(':')] = territoryPolygon(q, r).coordinates[0];
    }
  }
  result[id] = cells;
}
console.log(JSON.stringify(result));
"""], cwd=ROOT))
    catalog = {}
    for region, options in regions.items():
        stamps = region_stamps(region, options["bounds"], cells[region])
        catalog[region] = {"name": options.get("optionLabel", options["name"]), "stamps": stamps}
        print(f"{region}: {len(stamps)} stamps")
    payload = json.dumps(catalog, separators=(",", ":"), ensure_ascii=False).encode()
    (DATA / "stamps.json.gz").write_bytes(gzip.compress(payload, mtime=0))


if __name__ == "__main__":
    main()
