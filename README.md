# Suresh's Metro City

A 3D portfolio built as a miniature metro city. Visitors ride one metro line through eight stations,
one per chapter of my career, from the entrance plaza to the "Hire me" terminus. Companion to the
classic portfolio at https://sureshlingala.onrender.com and the store walk-through.

| Station | District |
|---|---|
| 00 Entrance | Central plaza with a billboard and "How this city was built" |
| 01 Akrivia | Kafka Depot: parcels (events) on a conveyor, station, street (modelled in Blender) |
| 02 Coforge | PDF press and a container yard of Fargate tasks |
| 03 AI Lab | Public health centre, Demo Day billboards, runner-up trophy |
| 04 Moonlight | Observatory under a big moon |
| 05 Stack | Bazaar street: one stall per shelf of the toolbox |
| 06 Reviews | A park with four benches, one per recommendation |
| 07 Checkout | Hire Me Junction: ticket counters for email, LinkedIn, résumé, GitHub |

Akrivia is the first district modelled in Blender; the others are placeholders drawn in code until
their own Blender models replace them.

## Layout

- `site/` the website: React 19, Vite, React Three Fiber. All text is in `site/src/data.js`.
- `blender/build_block.py` builds a district in Blender from code and exports it for the web.
- `tools/fetch_polyhaven.py` downloads the CC0 textures, sky and models from Poly Haven into `assets/`.
- `preview/` a single-page viewer for one block.

## Run the site

```bash
cd site
npm install
npm run dev        # http://localhost:5173
npm run build      # static files in site/dist
```

## Rebuild a district model

Needs Python 3.13 with Blender as a module (`pip install bpy`) and Node for glTF Transform.

```bash
python3 tools/fetch_polyhaven.py 2k                       # textures, sky and models into assets/
python blender/build_block.py --render out.png --shot hero  # a Cycles render (shots: hero side depot apts street)
python blender/build_block.py --glb renders/block01.glb     # web export: simplified models, flat leaves
npx @gltf-transform/cli optimize renders/block01.glb site/public/models/block01.glb \
  --compress meshopt --join false --flatten false --instance false --palette false --texture-compress webp --texture-size 512
```

Web exports leave out render-only models (the scanned jacaranda trees) and simplify the rest.

## Controls

Scroll, swipe or use the arrow keys to ride one station per gesture; the line bar at the bottom jumps
to any station and its play button rides the whole line. Tap a banner, stall, bench or counter in 3D,
or use the side panel. Each station has its own link, such as `#stack`.

## Credits

Textures, sky and props: [Poly Haven](https://polyhaven.com), CC0. Everything else is modelled in code.

## Deploy (Render)

`render.yaml` is a Render Blueprint for a free static site: Render dashboard → New → Blueprint → pick this repo.
