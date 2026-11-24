# Map Modes

**Map Modes lets you explore real cities in eight map styles and choose how much detail you see.**

[Open the live app](https://map-modes-sf.beamingchasm.chatgpt.site/) · [Download the map extracts](https://map-modes-sf.beamingchasm.chatgpt.site/data/about.html)

I built this because everyday maps can show more information than I need at a glance. In **Classic + Minimal**, a hospital appears as an icon and its name is one click away. The other styles let you explore the same streets with different colors, symbols, and priorities.

## Try it

1. Open the app in San Francisco. Select a hospital icon in **Classic** to reveal its name and category.
2. Switch to **GTA 6** or **Red Dead Redemption 2**. The map keeps its current center and zoom.
3. Open **Settings → Map detail** to switch that style between **Minimal** and **Detailed**. Classic defaults to Minimal. The other styles default to Detailed. Each preference is saved in the browser.
4. Switch to [New York City](https://map-modes-sf.beamingchasm.chatgpt.site/?city=nyc) and select **Spider-Man** for violet district shading. Try searching for **Computer History Museum** in [Mountain View](https://map-modes-sf.beamingchasm.chatgpt.site/?city=mountain-view).

**Eight styles** — Classic, Night Drive, Red Dead Redemption 2, GTA 6, GTA: San Andreas, Spider-Man, Lo-fi, and Paper. The **Map key** shows each style’s original icons and geographic symbols.

**Eleven cities** — San Francisco, Oakland, Sunnyvale, Mountain View, Palo Alto, Fremont, Newark, Union City, San Jose, New York City, and Bentonville. The city picker loads the selected city and keeps your style. Links with `?city=` open directly to that city.

## Run and host

The production app is hosted on **ChatGPT Sites** as a static site. The `dist/` directory contains the HTML, CSS, JavaScript, bundled MapLibre GL JS and fonts, and compressed map data. Map rendering and place search run in the browser. A local preview needs Python and a modern browser.

```sh
python3 -m http.server 8726 --directory dist
```

Open [localhost:8726](http://localhost:8726/). To deploy elsewhere, serve `dist/` as the publish directory. The files are ready to serve on hosts such as [Render Static Sites](https://render.com/docs/static-sites).

## Reproduce the Overture data

The repo includes the gzipped GeoJSON used by the app. Regenerate an extract with DuckDB. The script needs internet access to download DuckDB extensions and read public Overture files.

```sh
python3 -m venv .venv
.venv/bin/pip install 'duckdb==1.4.4'
.venv/bin/python scripts/extract.py --region mountain-view
```

The [extraction script](scripts/extract.py) uses Overture’s STAC index to find the GeoParquet files for release `2026-11-18.0`, clips and filters them using the [region configuration](dist/data/regions.json), and writes extracts to `dist/data/`. Run without `--region` to rebuild all cities. Add `--layer roads` to rebuild one layer. Both flags can be repeated.

Road classes drive street emphasis, place categories drive icons, and Overture divisions supply neighborhood names and area polygons. GTA 6 uses bathymetry where the extract includes it. Spider-Man shades division areas, and Red Dead Redemption 2 outlines them and gives selected localities wide serif labels. See the [data and attribution page](https://map-modes-sf.beamingchasm.chatgpt.site/data/about.html) for sources, licenses, and per-city downloads.

## Trade-offs and cuts

- **Regional snapshots.** Only the selected city’s files are fetched. The default San Francisco extract is about 1.7 MB compressed, and New York City is about 11.3 MB. Padded bounding boxes can include neighboring places and overlap. Wider coverage would benefit from viewport-based vector tiles.
- **Curated place search.** Search covers the included categories, such as hospitals, libraries, transit, cafés, and museums. The extract filters records marked closed and applies an existence-confidence threshold. Coverage varies by city, and duplicates can occur.
- **2D exploration.** This release focuses on styles, place discovery, and label density. Routing, address search, terrain elevation, and live updates were left out.
