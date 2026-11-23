# Map Modes

Map Modes lets you give the same San Francisco map three different looks and levels of detail, with full place names one tap away.

I chose this because a map can tell you too much at once. Quiet turns places such as hospitals into recognizable icons. Night Drive, inspired by GTA 6, emphasizes the street grid with luminous arterials. Field Guide, inspired by Red Dead Redemption, uses ink colors and dashed paths to bring parks and trails forward. All three use original cartography and keep the current map view when you switch.

## Run locally

The app is static, with MapLibre GL JS 5.24.0 and its glyphs bundled. Serve `dist/` over HTTP.

```sh
python3 -m http.server 8726 --directory dist
```

Open http://localhost:8726/. Try the two game-inspired styles at the same zoom, then switch to Quiet and click a hospital icon. You can also search a place by name or type, then press Enter to open the first match.

## Reproduce the data

```sh
python3 -m venv .venv
.venv/bin/pip install 'duckdb==1.4.4'
.venv/bin/python scripts/extract.py
```

The extractor queries the Overture STAC file index for the pinned `2026-11-18.0` release, reads intersecting GeoParquet files from public S3, clips to a padded San Francisco extent, and writes six gzipped GeoJSON collections under `dist/data/`. Pass `--layer NAME` to rebuild an individual layer. It needs network access for the data and DuckDB extensions.

Road classes determine road emphasis, divisions supply neighborhood names, land and water define the basemap, and place taxonomy controls which icons appear. See the [map data page](dist/data/about.html) for the theme licenses and notices.

## Trade-offs and cuts

- **San Francisco pilot.** The data is bundled in roughly 1.6 MB of compressed GeoJSON, so the app works on a static host without an API key or server. A larger rollout would need vector tiles or regional on-demand loading.
- **Shared sources and three layer configurations.** Switching restyles the current geometry in place. The three styles use different label density, place categories, road weights, and path prominence. Search covers the same curated set across styles.
- **Curated places.** The initial categories include hospitals, libraries, transit, cafés, landmarks, viewpoints, and playgrounds. Overture records are a release snapshot and can have gaps or duplicate listings. The extraction filters out records marked closed and uses an existence-confidence floor.
- **2D cartography.** Game inspiration is expressed through original palettes, symbols, and hierarchy. The first version focuses on exploration, with address search, routing, 3D terrain, and live updates outside the scope.
