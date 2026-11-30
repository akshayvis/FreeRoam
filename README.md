# FreeRoam

FreeRoam makes exploring your own city feel like a game, with game-inspired maps, curated outings, and collectible stamps.

**[Open FreeRoam](https://freeroam.beamingchasm.chatgpt.site/)** · [Data downloads and attribution](https://freeroam.beamingchasm.chatgpt.site/data/about.html)

## Why I built it

Everyday maps felt mundane to me. I loved how the maps in games like Red Dead Redemption, GTA, and Spider-Man made their worlds feel alive, and I wanted to bring some of that fun to real places. I also wanted exploration to feel like an actual hobby that you could do on a free day.

## Trade-offs and cuts

- **Curated coverage.** I handpicked worthwhile stops in San Francisco, New York City, and Chennai and filtered the map data to keep downloads small. That means fewer cities and a less comprehensive place search.
- **Browser-only progress.** You can start earning stamps without creating an account. You can lose your progress if you clear your browser data.
- **Self-reported visits.** For now, you can log an outing without sharing your location. FreeRoam relies on honest check-ins, so someone can claim a visit they never made.

## How it uses Overture

FreeRoam uses [Overture Maps](https://overturemaps.org/) data for streets, places, and area boundaries. District and park polygons give stamps their outlines. Outing checklists combine selected Overture places with manually reviewed check-in points.

## Run locally

From the repo root, serve the bundled app and data with Python 3, then open [localhost:8726](http://localhost:8726/).

```sh
python3 -m http.server 8726 --directory dist
```

## Rebuild the data

The [extraction script](scripts/extract.py) downloads regional slices of Overture’s `2026-11-18.0` release. The [stamp builder](scripts/build_stamps.py) combines those extracts with the [curated spot list](scripts/stamp_spots.json) and validates each stop against its area boundary.

```sh
python3 -m venv .venv
.venv/bin/python -m pip install 'duckdb==1.4.4' 'shapely==2.0.7'
.venv/bin/python scripts/extract.py --region sf --layer places
.venv/bin/python scripts/build_stamps.py
```

Omit both filters to rebuild every city and layer. The output goes into `dist/data/`.
