"""Extract reproducible regional map slices from Overture's public GeoParquet."""

import argparse
import gzip
import json
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import duckdb

RELEASE = "2026-11-18.0"
INDEX = f"https://stac.overturemaps.org/{RELEASE}/collections.parquet"
OUTPUT = Path(__file__).resolve().parents[1] / "dist" / "data"
REGIONS = json.loads((OUTPUT / "regions.json").read_text(encoding="utf-8"))


def bbox_filter(bounds):
    west, south, east, north = bounds
    return (f"bbox.xmax >= {west} AND bbox.xmin <= {east} "
            f"AND bbox.ymax >= {south} AND bbox.ymin <= {north}")


SOURCES = {
    "land": ("land", "id, NULL AS name, 'land' AS kind", "TRUE", 3),
    "water": ("water", "id, names.primary AS name, 'water' AS kind",
              "ST_Dimension(geometry) = 2", 3),
    "parks": ("land_use", "id, names.primary AS name, class AS kind",
              "class IN ('park', 'nature_reserve', 'recreation_ground', 'garden', 'protected_area', 'forest', 'golf_course')", 3),
    "depth": ("bathymetry", "id, 'depth' AS kind, depth",
              "depth IN (0, 10, 20, 30, 50, 100, 200)", 3),
    "districts": ("division_area", "id, names.primary AS name, subtype AS kind",
                  """names.primary IS NOT NULL AND (
                    subtype = 'locality'
                    OR subtype IN ('neighborhood', 'macrohood')
                      AND names.primary NOT ILIKE '%historic district%'
                    OR subtype = 'county' AND names.primary = 'San Francisco'
                  )""", 3),
    "urban": ("land_use", "id, NULL AS name, class AS kind",
              "class IN ('residential', 'commercial', 'industrial', 'retail', 'railway')", 3),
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


def extract(item, urls, bounds, output, region):
    key, (_, properties, filters, dimension) = item
    if not urls and key == "depth":
        write_features(output, key, [])
        return
    con = duckdb.connect(config={"threads": 2})
    con.execute("LOAD httpfs; LOAD spatial; SET enable_progress_bar = false")
    envelope = "ST_MakeEnvelope({})".format(", ".join(map(str, bounds)))
    if dimension == 1:
        geometry = "geometry"
    else:
        geometry = f"ST_CollectionExtract(ST_SimplifyPreserveTopology(ST_Intersection(geometry, {envelope}), 0.000012), {dimension})"
    # ST_CollectionExtract uses 2 for lines and 3 for polygons.
    area_field = ", ST_Area(shape) AS area" if key == "parks" else ""
    city_filter = ""
    if key == "districts":
        primary_areas = ", ".join("'" + name.replace("'", "''") + "'" for name in REGIONS[region]["areaNames"])
        city_filter = (f"AND (name IN ({primary_areas}) OR kind IN ('neighborhood', 'macrohood')) "
                       "AND ST_Area(shape) >= 0.000006")
    if region == "nyc":
        if key == "roads":
            city_filter = ("AND (name IS NOT NULL OR kind NOT IN ('footway', 'steps') "
                           "OR ST_Length(shape) >= 0.0007)")
        elif key in ("land", "water", "parks"):
            city_filter = "AND (name IS NOT NULL OR ST_Area(shape) >= 0.00000015)"
    rows = con.execute(f"""
        WITH candidates AS (
            SELECT {properties}, {geometry} AS shape
            FROM read_parquet(?)
            WHERE {bbox_filter(bounds)} AND ({filters})
        )
        SELECT * EXCLUDE (shape){area_field}, ST_AsGeoJSON(ST_ReducePrecision(shape, 0.000001)) AS geometry
        FROM candidates
        WHERE kind IS NOT NULL AND NOT ST_IsEmpty(shape) {city_filter}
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
        if key == "districts":
            fields["band"] = sum(ord(char) for char in fields["name"]) % 4
        if "confidence" in fields:
            fields["confidence"] = round(fields["confidence"], 2)
        feature = {"type": "Feature", "geometry": geom,
                   "properties": {k: v for k, v in fields.items() if v is not None}}
        if key == "places":
            feature["id"] = feature_id
        features.append(feature)
    if not features and key != "depth":
        raise RuntimeError(f"No {key} features extracted")
    write_features(output, key, features)


def write_features(output, key, features):
    path = output / f"{key}.geojson.gz"
    payload = json.dumps({"type": "FeatureCollection", "features": features},
                         ensure_ascii=False, separators=(",", ":")).encode()
    path.write_bytes(gzip.compress(payload, compresslevel=6, mtime=0))
    print(f"{output.name}/{key}: {len(features):,} features, {path.stat().st_size:,} bytes", flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--region", action="append", choices=REGIONS)
    parser.add_argument("--layer", action="append", choices=SOURCES)
    args = parser.parse_args()
    selected = args.layer or SOURCES.keys()
    con = duckdb.connect()
    con.execute("INSTALL httpfs; INSTALL spatial; LOAD httpfs")
    con.execute("CREATE TEMP TABLE stac AS SELECT collection, assets.aws.href AS href, bbox FROM read_parquet(?)", [INDEX])
    for region in args.region or REGIONS:
        bounds = REGIONS[region]["bounds"]
        files = {}
        for layer, href in con.execute(
            f"SELECT collection, href FROM stac WHERE {bbox_filter(bounds)} ORDER BY 1, 2"
        ).fetchall():
            files.setdefault(layer, []).append(href)
        output = OUTPUT if region == "sf" else OUTPUT / region
        output.mkdir(parents=True, exist_ok=True)
        with ThreadPoolExecutor(max_workers=3) as pool:
            jobs = [pool.submit(extract, (key, SOURCES[key]), files.get(SOURCES[key][0], []), bounds, output, region)
                    for key in selected]
            for job in jobs:
                job.result()


if __name__ == "__main__":
    main()
