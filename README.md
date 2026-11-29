# FreeRoam

FreeRoam is an interactive city map built on [Overture Maps](https://overturemaps.org/). Choose a map style, log outings, and earn stamps as you explore new parts of your city.

**[Open FreeRoam](https://map-modes-sf.beamingchasm.chatgpt.site/)** · [Data downloads and attribution](https://map-modes-sf.beamingchasm.chatgpt.site/data/about.html)

## Explore the map

- **Cities** — San Francisco, New York City, Bentonville, and [Chennai, India](https://map-modes-sf.beamingchasm.chatgpt.site/?city=chennai). Each city has a shareable URL, such as [New York City](https://map-modes-sf.beamingchasm.chatgpt.site/?city=nyc).
- **Styles** — Classic, Local, Night Drive, Red Dead Redemption 2, GTA 6, GTA: San Andreas, Spider-Man, and Lo-fi. Switching styles preserves the current center and zoom. The **Map key** explains each style’s symbols. Local uses golden amber in San Francisco, Giants-inspired blue, red, and white in NYC, and CSK-inspired yellow and blue in Chennai.
- **Detail** — Open **Settings → Map detail** to choose **Minimal** or **Detailed** for any style. Classic starts in Minimal. Each style’s preference is saved in your browser.
- **Places** — Select an icon to see its name and category, or search the selected city by place name or category.
- **Achievements** — Choose **Log an outing** or open **Profile**. A first outing in a listed area earns Explorer. Check off half the curated spots, rounded up, for Silver and every spot for Gold. Designated park stamps can use a single spot, which earns Silver and Gold together. Each stamp has a mini-map with filled dots for visited spots. **Find on map** shows the whole area. Select a spot name in the checklist to open its pin. Earlier territory check-ins can count toward Explorer. **All earned** shows each tier’s date, with progress saved in this browser.
- **City badges** — Earn Explorer in any listed area to get City Explorer. City Silver and Gold require that tier or higher in every current area. A new area can make a previously earned city tier inactive until you meet the updated requirements.
- **Explored areas** — Use **Show explored areas** to shade each earned area on the map in its highest tier color. Toggle the layer off to return to the base map.

## Run locally

From the root of the repository, serve the included app and data with Python 3.

```sh
python3 -m http.server 8726 --directory dist
```

Open [localhost:8726](http://localhost:8726/) in a modern browser. The checked-in files are ready to serve, including MapLibre GL JS, fonts, and map data.

## Data and coverage

The app uses regional extracts of Overture’s `2026-11-18.0` release. Transportation classes control street styling, place categories determine icons, and division polygons supply area boundaries. Coastal depth shading uses Overture bathymetry where available.

Each city loads its own compressed GeoJSON on demand. San Francisco is about 1.7 MB compressed, Chennai is about 4.3 MB, and New York City is about 11.3 MB. Coverage follows regional bounding boxes. The Chennai extract includes a small buffer around the city boundary. Place search covers selected categories and reflects the source snapshot. The app focuses on 2D exploration and place discovery.

**Place selection.** To keep the app lightweight, the general place extract excludes hospitals and ordinary transit stations. A monumental station can be included as a curated, loggable stamp spot. The San Francisco pilot also curates historic sites, cafés, restaurants, shops, and a shopping center in the stamp checklists. An exterior visit counts at commercial stops, with no purchase required.

### Regenerate an extract

The [extraction script](scripts/extract.py) queries Overture’s public GeoParquet through DuckDB using the [region configuration](dist/data/regions.json). It requires internet access for the data and DuckDB extensions.

```sh
python3 -m venv .venv
.venv/bin/python -m pip install 'duckdb==1.4.4'
.venv/bin/python scripts/extract.py --region sf --layer places
```

Omit both filters to regenerate all extracts. Output is written under `dist/data/`.

Rebuild the stamp catalog after updating the extracts. The [curated spot list](scripts/stamp_spots.json) selects destinations by name from Overture's parks and places or specifies a reviewed check-in point. Stamp outlines can come from the district extract, selected park footprints, or [additional San Francisco division areas](scripts/sf_stamp_boundaries.geojson). The builder validates that every point is inside its area boundary. The legacy snapshot carries over older Explorer progress.

```sh
.venv/bin/python -m pip install 'shapely==2.0.7'
.venv/bin/python scripts/build_stamps.py
```

## Repository layout

| Path | Purpose |
| --- | --- |
| [`dist/app.js`](dist/app.js) | Map initialization, city switching, search, and settings |
| [`dist/territories.js`](dist/territories.js) | Read earlier territory check-ins for Explorer credit |
| [`dist/achievements.js`](dist/achievements.js) | Profile, stamp progress, and earned dates |
| [`dist/styles.js`](dist/styles.js) and [`dist/icons.js`](dist/icons.js) | Style presets, map layers, and original pictograms |
| [`dist/data/`](dist/data/) | Regional extracts, city configuration, and attribution |
| [`scripts/extract.py`](scripts/extract.py) | Reproducible Overture extraction |
| [`scripts/build_stamps.py`](scripts/build_stamps.py) | Generate the stamp catalog from the extracts |

## Deploy

The live app is hosted on ChatGPT Sites. Publish `dist/` as a static site to deploy the same app on a host such as [Render Static Sites](https://render.com/docs/static-sites).
