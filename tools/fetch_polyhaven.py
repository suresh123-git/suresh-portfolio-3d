"""Download the CC0 Poly Haven textures and HDRI the city uses into assets/ (skips files already present)."""
import json, os, sys, urllib.request

ROOT = os.path.join(os.path.dirname(__file__), '..', 'assets')
TEXTURES = ['asphalt_02', 'leafy_grass', 'grass_ground', 'brick_wall_001', 'concrete_pavement', 'brushed_concrete', 'brick_wall_02',
            'fine_grained_wood', 'corrugated_iron_02', 'gravel', 'painted_plaster_wall',
            'concrete_layers_02', 'square_concrete_pavers', 'exterior_wall_cladding_03', 'rectangular_facade_tiles']
MAPS = {'Diffuse': 'diff', 'nor_gl': 'nor', 'Rough': 'rough'}
HDRI = 'qwantani_late_afternoon_puresky'  # lights the Blender renders
SKIES = [HDRI, 'evening_road_01_puresky', 'qwantani_dusk_2_puresky']  # the page's reflections and evening sky (tools/make_sky.py)
MODELS = ['jacaranda_tree', 'street_lamp_01', 'exterior_aircon_unit', 'cardboard_box_01', 'rollershutter_door',
          'painted_wooden_bench', 'utility_box_01', 'metal_trash_can', 'water_manhole_cover', 'fire_hydrant',
          'modular_fire_escape', 'wooden_crate_01', 'hand_truck', 'covered_car', 'shrub_04', 'plastic_crate_01',
          'security_camera_01', 'planter_box_01']
RES = sys.argv[1] if len(sys.argv) > 1 else '2k'
UA = {'User-Agent': 'metro-city-asset-fetch/1.0'}


def get(url, dest):
    if os.path.exists(dest):
        return
    os.makedirs(os.path.dirname(dest), exist_ok=True)
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA)) as r, open(dest + '.part', 'wb') as f:
        f.write(r.read())
    os.replace(dest + '.part', dest)
    print('got', os.path.relpath(dest, ROOT))


def files(asset):
    with urllib.request.urlopen(urllib.request.Request(f'https://api.polyhaven.com/files/{asset}', headers=UA)) as r:
        return json.load(r)


for t in TEXTURES:
    f = files(t)
    for key, short in MAPS.items():
        get(f[key][RES]['jpg']['url'], os.path.join(ROOT, 'textures', t, f'{short}_{RES}.jpg'))
get(files(HDRI)['hdri'][RES]['hdr']['url'], os.path.join(ROOT, 'hdri', f'{HDRI}_{RES}.hdr'))

for sky in SKIES:
    get(files(sky)['hdri']['1k']['hdr']['url'], os.path.join(ROOT, 'hdri', f'{sky}_1k.hdr'))

# 3D models: the glTF file plus the textures and buffer it references, at 1k
for mdl in MODELS:
    g = files(mdl)['gltf']['1k']['gltf']
    base = os.path.join(ROOT, 'models', mdl)
    get(g['url'], os.path.join(base, os.path.basename(g['url'])))
    for rel, inc in g.get('include', {}).items():
        get(inc['url'], os.path.join(base, rel))
