# Map Modes

Map Modes is an interactive city map built on [Overture Maps](https://overturemaps.org/). It lets you choose what stands out, from a few essential place icons to a detailed street map with names, paths, and landmarks.

**[Open Map Modes](https://map-modes-sf.beamingchasm.chatgpt.site/)** · [Data downloads and attribution](https://map-modes-sf.beamingchasm.chatgpt.site/data/about.html)

## Explore the map

- **Cities** — San Francisco, Oakland, Sunnyvale, Mountain View, Palo Alto, Fremont, Newark, Union City, San Jose, New York City, Bentonville, and [Chennai, India](https://map-modes-sf.beamingchasm.chatgpt.site/?city=chennai). Each city has a shareable URL, such as [New York City](https://map-modes-sf.beamingchasm.chatgpt.site/?city=nyc).
- **Styles** — Classic, Local, Night Drive, Red Dead Redemption 2, GTA 6, GTA: San Andreas, Spider-Man, and Lo-fi. Switching styles preserves the current center and zoom. The **Map key** explains each style’s symbols. Local uses golden amber across the Bay Area, Giants-inspired blue, red, and white in NYC, and CSK-inspired yellow and blue in Chennai.
- **Detail** — Open **Settings → Map detail** to choose **Minimal** or **Detailed** for any style. Classic starts in Minimal. Each style’s preference is saved in your browser.
- **Places** — Select an icon to see its name and category, or search the selected city by place name or category.
- **Territories** — Choose **Log an outing** and pick where you went outside. Each date counts once per territory. Use **Show territories** or **Hide territories** on the map to toggle the heat map. Stronger shading means more visit days, and a solid outline marks a territory you claimed by visiting on three days. Tap a shaded territory for its visit count. Colors follow the active style, and progress is saved in this browser.
- **Achievements** — Open **Profile** to browse stamps in the current city or see **All earned** with unlock dates. Each stamp counts the land you explore in distinct territories inside a named area. Earlier check-ins count toward progress, and earned stamps are saved in this browser. Use **Find on map** to see an area's outline before heading out.

## Run locally

From the root of the repository, serve the included app and data with Python 3.

```sh
python3 -m http.server 8726 --directory dist
```

Open [localhost:8726](http://localhost:8726/) in a modern browser. The checked-in files are ready to serve, including MapLibre GL JS, fonts, and map data.

## Data and coverage

The app uses regional extracts of Overture’s `2026-11-18.0` release. Transportation classes control street styling, place categories determine icons, and division polygons supply area boundaries. Coastal depth shading uses Overture bathymetry where available.

Each city loads its own compressed GeoJSON on demand. San Francisco is about 1.7 MB compressed, Chennai is about 4.3 MB, and New York City is about 11.3 MB. Coverage follows regional bounding boxes. The Chennai extract includes a small buffer around the city boundary. Place search covers selected categories and reflects the source snapshot. The app focuses on 2D exploration and place discovery.

### Regenerate an extract

The [extraction script](scripts/extract.py) queries Overture’s public GeoParquet through DuckDB using the [region configuration](dist/data/regions.json). It requires internet access for the data and DuckDB extensions.

```sh
python3 -m venv .venv
.venv/bin/python -m pip install 'duckdb==1.4.4'
.venv/bin/python scripts/extract.py --region sf --layer places
```

Omit both filters to regenerate all extracts. Output is written under `dist/data/`.

Rebuild the stamp catalog after updating the extracts or changing the territory grid. The builder uses Overture boundaries, land, water, and the street and path network to estimate eligible land area in each territory. It uses neighborhood polygons where available, municipal zones in Chennai, and city boundaries for selected cities.

```sh
.venv/bin/python -m pip install 'shapely==2.0.7'
.venv/bin/python scripts/build_stamps.py
```

## Repository layout

| Path | Purpose |
| --- | --- |
| [`dist/app.js`](dist/app.js) | Map initialization, city switching, search, and settings |
| [`dist/territories.js`](dist/territories.js) | Territory geometry, check-ins, and browser storage |
| [`dist/achievements.js`](dist/achievements.js) | Profile, stamp progress, and earned dates |
| [`dist/styles.js`](dist/styles.js) and [`dist/icons.js`](dist/icons.js) | Style presets, map layers, and original pictograms |
| [`dist/data/`](dist/data/) | Regional extracts, city configuration, and attribution |
| [`scripts/extract.py`](scripts/extract.py) | Reproducible Overture extraction |
| [`scripts/build_stamps.py`](scripts/build_stamps.py) | Generate the stamp catalog from the extracts |

## Deploy

The live app is hosted on ChatGPT Sites. Publish `dist/` as a static site to deploy the same app on a host such as [Render Static Sites](https://render.com/docs/static-sites).
