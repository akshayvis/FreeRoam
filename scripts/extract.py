"""Extract a reproducible San Francisco slice from Overture's public GeoParquet."""

import argparse
import gzip
import json
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import duckdb

RELEASE = "2026-11-18.0"
WEST, SOUTH, EAST, NORTH = -122.555, 37.684, -122.320, 37.861
BOUNDS = f"ST_MakeEnvelope({WEST}, {SOUTH}, {EAST}, {NORTH})"
INTERSECTS = (
    f"bbox.xmax >= {WEST} AND bbox.xmin <= {EAST} "
    f"AND bbox.ymax >= {SOUTH} AND bbox.ymin <= {NORTH}"
)
INDEX = f"https://stac.overturemaps.org/{RELEASE}/collections.parquet"
OUTPUT = Path(__file__).resolve().parents[1] / "dist" / "data"

SOURCES = {
    "land": ("land", "id, NULL AS name, 'land' AS kind", "TRUE", 3),
    "water": ("water", "id, names.primary AS name, 'water' AS kind",
              "ST_Dimension(geometry) = 2", 3),
    "parks": ("land_use", "id, names.primary AS name, class AS kind",
              "class IN ('park', 'nature_reserve', 'recreation_ground', 'garden', 'protected_area', 'forest', 'golf_course')", 3),
    "roads": ("segment", "id, names.primary AS name, class AS kind",
              """subtype = 'road' AND class IN (
                  'motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'residential',
                  'unclassified', 'living_street', 'pedestrian', 'footway', 'path',
                  'cycleway', 'steps', 'track'
              ) AND (subclass IS NULL OR subclass NOT IN ('sidewalk', 'crosswalk'))""", 2),
    "places": ("place", """id, names.primary AS name,
        CASE
            WHEN taxonomy.primary IN ('hospital', 'childrens_hospital', 'veterans_hospital', 'psychiatric_hospital') THEN 'hospital'
            WHEN taxonomy.primary ILIKE '%playground%' THEN 'recreation'
            WHEN taxonomy.primary IN ('beach', 'scenic_lookout', 'viewpoint') THEN 'viewpoint'
            WHEN taxonomy.primary ILIKE '%museum%' OR taxonomy.primary ILIKE '%landmark%' THEN 'landmark'
            WHEN taxonomy.primary IN ('train_station', 'subway_station', 'ferry_terminal', 'light_rail_station') THEN 'transit'
            WHEN taxonomy.primary IN ('coffee_shop', 'cafe') THEN 'cafe'
            WHEN taxonomy.primary IN ('library', 'public_library') THEN 'library'
        END AS kind,
        taxonomy.primary AS category, confidence""",
        "names.primary IS NOT NULL AND confidence >= 0.60 AND coalesce(operating_status, '') NOT IN ('permanently_closed', 'temporarily_closed')", 1),
    "neighborhoods": ("division", "id, names.primary AS name, subtype AS kind",
                      "subtype IN ('neighborhood', 'locality') AND names.primary IS NOT NULL", 1),
}


def extract(item, urls):
    key, (_, properties, filters, dimension) = item
    con = duckdb.connect(config={"threads": 2})
    con.execute("LOAD httpfs; LOAD spatial; SET enable_progress_bar = false")
    if dimension == 1:
        geometry = "geometry"
    else:
        geometry = f"ST_CollectionExtract(ST_SimplifyPreserveTopology(ST_Intersection(geometry, {BOUNDS}), 0.000012), {dimension})"
    # ST_CollectionExtract uses 2 for lines and 3 for polygons.
    area_field = ", ST_Area(shape) AS area" if key == "parks" else ""
    rows = con.execute(f"""
        WITH candidates AS (
            SELECT {properties}, {geometry} AS shape
            FROM read_parquet(?)
            WHERE {INTERSECTS} AND ({filters})
        )
        SELECT * EXCLUDE (shape){area_field}, ST_AsGeoJSON(ST_ReducePrecision(shape, 0.000001)) AS geometry
        FROM candidates
        WHERE kind IS NOT NULL AND NOT ST_IsEmpty(shape)
        ORDER BY id
    """, [urls])
    columns = [col[0] for col in rows.description]
    def round_coordinates(value):
        if isinstance(value, list):
            return [round_coordinates(part) for part in value]
        return round(value, 6)

    features = []
    for row in rows.fetchall():
        fields = dict(zip(columns, row))
        geom = json.loads(fields.pop("geometry"))
        if not geom.get("coordinates"):
            continue
        geom["coordinates"] = round_coordinates(geom["coordinates"])
        feature_id = fields.pop("id")
        if "area" in fields:
            fields["area"] = round(fields["area"], 10)
        if "confidence" in fields:
            fields["confidence"] = round(fields["confidence"], 2)
        feature = {"type": "Feature", "geometry": geom,
                   "properties": {k: v for k, v in fields.items() if v is not None}}
        if key == "places":
            feature["id"] = feature_id
        features.append(feature)
    if not features:
        raise RuntimeError(f"No {key} features extracted")
    path = OUTPUT / f"{key}.geojson.gz"
    payload = json.dumps({"type": "FeatureCollection", "features": features},
                         ensure_ascii=False, separators=(",", ":")).encode()
    path.write_bytes(gzip.compress(payload, compresslevel=6, mtime=0))
    print(f"{key}: {len(features):,} features, {path.stat().st_size:,} bytes", flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--layer", action="append", choices=SOURCES)
    selected = parser.parse_args().layer or SOURCES.keys()
    con = duckdb.connect()
    con.execute("INSTALL httpfs; INSTALL spatial; LOAD httpfs")
    files = {}
    for layer, href in con.execute(
        f"SELECT collection, assets.aws.href FROM read_parquet(?) WHERE {INTERSECTS} ORDER BY 1, 2",
        [INDEX],
    ).fetchall():
        files.setdefault(layer, []).append(href)
    OUTPUT.mkdir(parents=True, exist_ok=True)
    with ThreadPoolExecutor(max_workers=3) as pool:
        jobs = [pool.submit(extract, (key, SOURCES[key]), files[SOURCES[key][0]]) for key in selected]
        for job in jobs:
            job.result()


if __name__ == "__main__":
    main()
