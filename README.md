# Suresh's Metro City

A 3D portfolio built as a miniature metro city. Visitors ride a circular metro line through eight
stations, one per chapter of my career, from the entrance plaza round to the "Hire me" junction and
back again. Companion to the
classic portfolio at https://sureshlingala.onrender.com and the store walk-through.

| Station | District |
|---|---|
| 00 Entrance | Welcome plaza, a portrait billboard and "How this city was built" |
| 01 Coforge | PDF press and a container yard of Fargate tasks under a gantry crane |
| 02 Akrivia | Kafka Depot: parcels (events) on a conveyor, apartments and the street |
| 03 AI Lab | Public health centre, Demo Day billboards, runner-up trophy |
| 04 Moonlight | Observatory under a big moon |
| 05 Stack | Bazaar: one stall per shelf of the toolbox, and a market hall |
| 06 Reviews | A park with four benches, one per recommendation, a fountain and a bandstand |
| 07 Checkout | Hire Me Junction: ticket counters for email, LinkedIn, résumé, GitHub |

Every district is modelled in Blender from code. The eight blocks sit on the sides of an octagon; the
curved corners and the park in the middle are drawn in the page from the same materials. The city is
an island: a sandy shore, a sea from turquoise shallows to deep blue, a lighthouse with a beam at night,
sailing boats, mountains on the horizon and a sky that changes with the time of day. The cars on the ring road are drawn in the page too, so they can drive;
the Blender districts only keep the parked ones (`STATIC_TRAFFIC=1` puts the old still cars back).

## Layout

- `site/` the website: React 19, Vite, React Three Fiber. All text is in `site/src/data.js`.
- `blender/build_block.py` builds the Akrivia block and the train in Blender from code.
- `blender/build_district.py` builds the shared street kit and the other seven districts on it.
- `tools/export_models.sh` rebuilds every model and compresses it into `site/public/models/`.
- `tools/fetch_polyhaven.py` downloads the CC0 textures, sky and models from Poly Haven into `assets/`.
- `preview/` a single-page viewer for one block.

## Run the site

```bash
cd site
npm install
npm run dev        # http://localhost:5173
npm run build      # static files in site/dist
```

## Light, water, nature and mountains

All of this is made in code in `site/src/scene/`; only the sky adds a download (about 110 KB, `site/public/sky`).

- `weather.js` greys the sky and wets or whitens every surface; `Weather.jsx` draws the falling drops and flakes.
- `daylight.js` is the clock: 0 is day, 1 sunset, 2 night.
  Lights, sky, windows and glow all follow it. It also holds the window shader: every pane looks into a room of its own.
- `skylight.js` lights the scene from two small photographed panoramas made by `tools/make_sky.py`.
- `Displays.jsx` draws the LED boards, the tech route maps and the advertising screens from `data.js`.
- `Skyline.jsx` is the city across the water and `Traffic.jsx` the vehicles, both drawn as instances.
- `branch.js` is the branch line that leaves the loop for a city, one shape turned to each station.
  `Cities.jsx` draws the bridges and the cities, `cityPlans.js` lists each city's station names, screens and moving things. Screens carry few words, set by `Displays.jsx` as large as they fit.
  Akrivia, Coforge, AI Lab and Moonlight each have a city that tells the station's story in three stops
  (`cities` in `data.js`, words and figures from the stations themselves), opened from the station's card or
  the whole-city view. Each model (`blender/build_city.py -- --city <name>`, about 1.5 MB) downloads only
  when someone asks to go, and borrows its textures from the Akrivia block, the kit and its own station.
- `NightFx.jsx` is the finishing pass: contact shadows, a restrained glow and the tone curve (not in `?lite`).
- `water.js` draws the sea and the lake: ripples, foam, sun glitter and the sky's reflection. The lake also
  mirrors the trophy, the island and the trees, in a half-size pass that runs only while the lake is on
  screen and seen from low down. `Mist.jsx` lays mist on the water, thickest at sunset.
- `foliage.js` and `Nature.jsx` scatter leaf cards over the trees' round crowns and grow grass and flowers.
  A station's grass is planted only where a top-down picture of its block shows bare lawn. A low sun
  shines through leaves, petals and awnings.
- `Mountains.jsx` shapes three ranges from noise, with open sea between them (`GAPS`), and paints moss,
  rock and snow by slope and height. Their haze takes the sky's own colour.

Materials from the models are changed once, by name, as they load (`model.js`), so keep the names.

## Rebuild a district model

Needs Python 3.13 with Blender as a module (`pip install bpy`) and Node for glTF Transform.

```bash
python3 tools/fetch_polyhaven.py 2k                       # textures, sky and models into assets/
PY=python tools/export_models.sh                          # every model, built and compressed for the site
python blender/build_block.py --render out.png --shot hero  # a Cycles render (shots: hero side depot apts street)
python blender/build_block.py --part block --glb renders/block01.glb  # web export of the block alone
python blender/build_block.py --part train --glb renders/train.glb    # the train alone
python blender/build_district.py --district kit --glb renders/kit.glb          # the shared street kit
python blender/build_district.py --district coforge --glb renders/coforge.glb  # or any district id
python blender/build_district.py --district coforge --render out.png --shot hero  # district on its kit
npx @gltf-transform/cli optimize renders/block01.glb site/public/models/block01.glb \
  --compress meshopt --join false --flatten false --instance false --palette false --texture-compress webp --texture-size 512
```

Textures stay WebP: KTX2 (GPU-compressed) textures were tried and made the street kit 1.8 to 4 times
larger to download, with softer surface detail, for less GPU memory.

Keep `--palette false`: the page shares materials between models by name and finds lamps, lit windows
and headlights by material name for the night scene, and palette merging renames them.

Web exports leave out render-only models (the scanned jacaranda trees) and simplify the rest. Each
station's platform canopy has its own shape and colours (`CANOPIES` in `build_district.py`).

The page loads the train and the station a visit starts at first (about 2.6 MB), then the neighbouring
stations, then the rest of the loop. Model URLs carry a hash of the models (`vite.config.js`), so a
new build is never served a stale copy.

To open quickly, `main.jsx` starts those downloads side by side with the 3D code, nothing is drawn while the
loading screen covers it (`Curtain` in `City.jsx`), and the mountains, mist, grass and leaves are made just
after the city shows (`Scenery`). `tools/slim_textures.py` keeps the small street props' textures at 256 px;
the export script runs it.

## Controls

The metro display at the bottom shows where the train is and the next stop: ◀ and ▶ (or the arrow
keys) ride one station, Auto ride goes round and round, and the station map jumps to any stop the short
way round the loop. At a station, drag to look around. A visit opens on the whole city seen from above (a link to a station, such as `#stack`, opens
that station); "Whole city" goes back to it, and the
weather button beside the time of day brings rain (wet, shiny streets), then snow (which settles on
roofs, trees and grass), then clears again; every visit starts clear. The
time-of-day button goes from day to sunset (a low sun, long shadows, windows lighting up one by one) to
night, with stars, lit windows, street lamps and the train's headlight. A first visit opens at night;
a choice is remembered. "Lakeside view", in the whole-city view, looks low across the park lake to the
trophy. Tap a board, stall, bench or counter in 3D, or use
the station card, which folds away with ›. "Start over" (or the Home key, or the logo) rides back to the
Entrance from anywhere. Each station has its own link, such as `#stack`, and the browser's Back button
rides back to the station before. In the whole-city view, tap a block to ride there. ♪ Sound turns on a
quiet rumble while the train moves, a chime on arrival and soft station announcements ("Next station:
Coforge", "This is Akrivia"; off by default, and the choice is remembered). The announcements are short
recordings in `site/public/voice`, made with the open Kokoro voice model by `tools/make_voice.py`, and
download only once sound is on.

Two items carry a case study (problem, design, a flow diagram, results): Akrivia's Kafka and Coforge's
Sitemap to PDF. Add one to any item with a `story` in `site/src/data.js`; the "open to roles" box at the
Entrance and Checkout comes from `profile.hiring` there. Hovering or tabbing to an item in the card
outlines its board, stall or bench in 3D. The train's doors open at each station.

"Classic site ↗" in the top bar opens the classic portfolio in a new tab. `?plain` is the whole portfolio
on one page without the 3D city; browsers without
WebGL get it. It doesn't download three.js, and `?lite` leaves out the finishing pass.

On phones the card sits at the bottom, and the station map shrinks to its coloured dots; on a phone held sideways it sits down the right. The page only
draws while something moves (the cars and boats always move, unless the device asks for reduced
motion), and a device that can't keep up gets a lighter picture (lower resolution,
smaller shadows, hard-edged shadows, no glow pass, no mist, no leaf cards, grass blades or flowers, simpler
mountains, and a lake that reflects only the sky; `?lite` forces it). Without JavaScript or WebGL the page shows the portfolio as text.

## Credits

Textures, sky and props: [Poly Haven](https://polyhaven.com), CC0. Everything else is modelled in code.

## Deploy (Render)

`render.yaml` is a Render Blueprint for a free static site: Render dashboard → New → Blueprint → pick
this repo. It builds `site/` with Node 22, deploys every push to `main`, builds previews for pull
requests, and sets cache headers: hashed scripts, styles and versioned models for a year, photos for a
day. `VITE_SITE_URL` (in `render.yaml` and `site/.env`) is the address used in link previews; the
preview image is `site/public/og.jpg` (1200 × 630, the whole city at sunset).
