# Map Modes

Map Modes lets you restyle a real city and choose which details stand out, with full place names one tap away.

I chose this because a map can tell you too much at once. Classic is the neutral everyday style. Night Drive keeps the neon street grid, Lo-fi uses soft colors, and Paper uses fine ink and grain. The game-inspired styles use the game names directly in the picker. GTA 6 uses a coastal daylight palette. GTA: San Andreas draws on the high contrast, deep blue water, and blocky markers of its era. Red Dead Redemption 2 combines a parchment background, dashed boundaries, and bold serif area titles. Spider-Man uses violet district shading and angular icons. All use original cartography and keep the current view when you switch.

Open **Settings → Map detail** to choose Minimal or Detailed for the current style. Classic defaults to Minimal, and the other seven default to Detailed. Minimal shows selected place icons with tap-to-reveal names. Detailed brings more categories, paths, and street names into view and can show place names at closer zooms. The browser remembers each style’s setting across reloads and city changes, including preferences set when Classic was called Quiet.

The **Map key** shows place and geographic symbols in the current style. Places use their Overture category pictogram with a kind fallback. Named parks can also use icons in Detailed. Roads, land use, and water retain line or area geometry on the map. The same icon sets work across cities.

Use the city picker for San Francisco, Oakland, Sunnyvale, Mountain View, Palo Alto, Fremont, Newark, Union City, San Jose, New York City, and Bentonville. A city switch starts at the new city's center and keeps the selected style. The URL can link straight to [New York City](https://map-modes-sf.beamingchasm.chatgpt.site/?city=nyc) or [Bentonville](https://map-modes-sf.beamingchasm.chatgpt.site/?city=bentonville).

## Run locally

The app is static, with MapLibre GL JS 5.24.0 and its glyphs bundled. Serve `dist/` over HTTP.

```sh
python3 -m http.server 8726 --directory dist
```

Open http://localhost:8726/. Try changing styles at the same zoom, then change cities and search for a landmark. In Classic, click a hospital icon to reveal the name.

## Reproduce the data

```sh
python3 -m venv .venv
.venv/bin/pip install 'duckdb==1.4.4'
.venv/bin/python scripts/extract.py
```

The extractor queries the Overture STAC file index for the pinned `2026-11-18.0` release, reads intersecting GeoParquet files from public S3, and writes gzipped GeoJSON under `dist/data/`. The [region configuration](dist/data/regions.json) defines the extraction bounds and opening map views. Pass `--region nyc` or `--layer roads` to narrow the extraction. Both flags can be repeated. Extraction requires network access for the public data and DuckDB extensions.

Road classes determine road emphasis, divisions supply neighborhood names, and place taxonomy controls the icons. GTA 6 adds developed land-use areas and Overture bathymetry where it is available. Spider-Man shades Overture division areas and Red Dead Redemption 2 outlines them. Area titles use selected locality names from the extract and a hand-positioned San Francisco label within the city. The [map data page](dist/data/about.html) has downloads and attributions.

## Trade-offs and cuts

- **Eleven regional snapshots.** The app downloads the selected city's files on demand, with no server or key. Bay Area extracts use city boundaries to choose padded rectangular coverage. Nearby cities can overlap in the data. New York covers all five boroughs and the nearby area within its bounding box. It has the largest download, even after filtering some short unnamed footways and tiny unnamed polygons. Further expansion would benefit from vector tiles and viewport-based loading.
- **Shared sources and eight styles.** Style switches restyle the loaded data in place. City switches change the underlying features, visible map extent, and search index.
- **Curated places.** Search covers selected hospitals, libraries, transit, cafés, landmarks, viewpoints, and playgrounds. Source coverage varies by city and can contain duplicate records. The extract excludes records marked closed and applies a minimum existence confidence.
- **2D exploration.** Terrain elevation, routing, address search, and live updates are outside the current scope. GTA 6 shows real depth polygons where Overture supplies them. Inland Bentonville uses the same palette with its available water polygons.
