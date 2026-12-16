"""Builds the first block of the metro city: a station on a viaduct, a three-car train,
the Kafka Depot landmark, a street, trees and lamps, on a miniature tabletop base.

Run headless:  python build_block.py [--render out.png] [--glb out.glb] [--shot hero|side|depot]
Everything is made from code, so the models stay editable and reproducible.
"""
import argparse
import math
import os
import random
import sys

import bpy
from mathutils import Vector

random.seed(7)
bpy.ops.wm.read_factory_settings(use_empty=True)

# ---------------------------------------------------------------- palette
PAL = {
    'sun': '#ffcf4d', 'sunDeep': '#ffb41f', 'teal': '#0f9b8e', 'tomato': '#ff5a36',
    'plum': '#7b4fd6', 'ink': '#2b1d16', 'cream': '#fdf6e3', 'creamDeep': '#f3e4c2',
}


def srgb(hexstr):
    h = hexstr.lstrip('#')
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(((x + 0.055) / 1.055) ** 2.4 if x > 0.04045 else x / 12.92 for x in c) + (1.0,)


_mats = {}


def mat(name, color, rough=0.6, metal=0.0, emit=0.0, alpha=1.0, transmission=0.0):
    if name in _mats:
        return _mats[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    col = srgb(color) if isinstance(color, str) else color
    b.inputs['Base Color'].default_value = col
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    if transmission:
        b.inputs['Transmission Weight'].default_value = transmission
    if emit:
        b.inputs['Emission Color'].default_value = col
        b.inputs['Emission Strength'].default_value = emit
    if alpha < 1:
        b.inputs['Alpha'].default_value = alpha
    _mats[name] = m
    return m


def add_grain(m, scale=6.0, vary=0.12, bump=0.25):
    """Noise-driven colour variation and bump, so flat surfaces read as real material."""
    nt = m.node_tree
    b = nt.nodes['Principled BSDF']
    base = tuple(b.inputs['Base Color'].default_value)
    noise = nt.nodes.new('ShaderNodeTexNoise')
    noise.inputs['Scale'].default_value = scale
    noise.inputs['Detail'].default_value = 8.0
    ramp = nt.nodes.new('ShaderNodeValToRGB')
    ramp.color_ramp.elements[0].color = tuple(c * (1 - vary) for c in base[:3]) + (1,)
    ramp.color_ramp.elements[1].color = tuple(min(1, c * (1 + vary)) for c in base[:3]) + (1,)
    nt.links.new(noise.outputs['Fac'], ramp.inputs['Fac'])
    nt.links.new(ramp.outputs['Color'], b.inputs['Base Color'])
    bp = nt.nodes.new('ShaderNodeBump')
    bp.inputs['Strength'].default_value = bump
    bp.inputs['Distance'].default_value = 0.05
    nt.links.new(noise.outputs['Fac'], bp.inputs['Height'])
    nt.links.new(bp.outputs['Normal'], b.inputs['Normal'])
    return m


ASSETS = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets')
RES = os.environ.get('TEX_RES', '2k')
TILE = {}  # material name -> world units per texture repeat (used to lay out UVs)


def _img(path, colour):
    im = bpy.data.images.load(path, check_existing=True)
    im.colorspace_settings.name = 'sRGB' if colour else 'Non-Color'
    return im


def tinted(path, tint, mono=False):
    """Writes (once) and loads a recoloured copy of a colour texture: optionally greyscale, then multiplied
    by `tint` (hex or linear RGB that may exceed 1). Baking the tint into the image keeps glTF exports identical."""
    import hashlib
    import numpy as np
    key = hashlib.md5(repr((tint, mono)).encode()).hexdigest()[:8]
    out = path.replace('.jpg', f'_t{key}.jpg')
    if not os.path.exists(out):
        src = bpy.data.images.load(path)
        w, h = src.size
        px = np.empty(w * h * 4, dtype=np.float32)
        src.pixels.foreach_get(px)
        px = px.reshape(-1, 4)
        if mono:
            lum = px[:, :3] @ np.array([0.2126, 0.7152, 0.0722], dtype=np.float32)
            lum = lum / max(lum.mean(), 1e-4) * 0.5  # normalise brightness so the tint sets the tone
            px[:, :3] = lum[:, None]
        mul = np.array(srgb(tint)[:3] if isinstance(tint, str) else tint, dtype=np.float32)
        px[:, :3] = np.clip(px[:, :3] * mul, 0, 1)
        dst = bpy.data.images.new(os.path.basename(out), w, h)
        dst.pixels.foreach_set(px.ravel())
        dst.filepath_raw = out
        dst.file_format = 'JPEG'
        bpy.context.scene.render.image_settings.quality = 90
        dst.save()
        bpy.data.images.remove(dst)
        bpy.data.images.remove(src)
    return _img(out, True)


def pbr(name, tex, tile, tint=None, mono=False, normal=1.0):
    """A Poly Haven photo texture (colour, normal, roughness) on UVs laid out at `tile` world units per repeat."""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    b = nt.nodes['Principled BSDF']
    d = os.path.join(ASSETS, 'textures', tex)
    diff = nt.nodes.new('ShaderNodeTexImage')
    diff.image = tinted(os.path.join(d, f'diff_{RES}.jpg'), tint, mono) if tint else _img(os.path.join(d, f'diff_{RES}.jpg'), True)
    nor = nt.nodes.new('ShaderNodeTexImage'); nor.image = _img(os.path.join(d, f'nor_{RES}.jpg'), False)
    rough = nt.nodes.new('ShaderNodeTexImage'); rough.image = _img(os.path.join(d, f'rough_{RES}.jpg'), False)
    nt.links.new(diff.outputs['Color'], b.inputs['Base Color'])
    nm = nt.nodes.new('ShaderNodeNormalMap'); nm.inputs['Strength'].default_value = normal
    nt.links.new(nor.outputs['Color'], nm.inputs['Color'])
    nt.links.new(nm.outputs['Normal'], b.inputs['Normal'])
    nt.links.new(rough.outputs['Color'], b.inputs['Roughness'])
    TILE[name] = tile
    _mats[name] = m
    return m


def world_uvs():
    """Box-project UVs in world space for every textured mesh, so textures keep real-world scale."""
    for o in bpy.data.objects:
        if o.type != 'MESH' or not any(ms and ms.name in TILE for ms in o.data.materials):
            continue
        me = o.data
        uv = me.uv_layers[0] if me.uv_layers else me.uv_layers.new(name='UVMap')
        mw, nmx = o.matrix_world, o.matrix_world.to_3x3().inverted().transposed()
        for poly in me.polygons:
            ms = me.materials[poly.material_index] if me.materials else None
            t = TILE.get(ms.name if ms else '', None)
            if t is None:
                continue
            n = nmx @ poly.normal
            ax = max(range(3), key=lambda i: abs(n[i]))
            for li in poly.loop_indices:
                co = mw @ me.vertices[me.loops[li].vertex_index].co
                u, v = {0: (co.y, co.z), 1: (co.x, co.z), 2: (co.x, co.y)}[ax]
                uv.data[li].uv = (u / t, v / t)


# ---------------------------------------------------------------- primitives
def _finish(obj, material, bevel, segs, name):
    if name:
        obj.name = name
    if material:
        obj.data.materials.append(material)
    if bevel:
        mod = obj.modifiers.new('bevel', 'BEVEL')
        mod.width = bevel
        mod.segments = segs
        mod.limit_method = 'ANGLE'
    for p in obj.data.polygons:
        p.use_smooth = True
    obj.data.shade_smooth() if hasattr(obj.data, 'shade_smooth') else None
    return obj


def box(size, loc, material=None, bevel=0.0, segs=3, rot=(0, 0, 0), name=None):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc, rotation=rot)
    o = bpy.context.object
    o.scale = size
    bpy.ops.object.transform_apply(scale=True)
    _finish(o, material, bevel, segs, name)
    if not bevel:
        for p in o.data.polygons:
            p.use_smooth = False
    return o


def cyl(r, h, loc, material=None, verts=32, rot=(0, 0, 0), bevel=0.0, name=None):
    bpy.ops.mesh.primitive_cylinder_add(radius=r, depth=h, location=loc, rotation=rot, vertices=verts)
    o = bpy.context.object
    _finish(o, material, bevel, 2, name)
    return o


def sphere(r, loc, material=None, scale=(1, 1, 1), name=None):
    bpy.ops.mesh.primitive_uv_sphere_add(radius=r, location=loc, segments=32, ring_count=16)
    o = bpy.context.object
    o.scale = scale
    bpy.ops.object.transform_apply(scale=True)
    _finish(o, material, 0, 0, name)
    return o


def cone(r1, r2, h, loc, material=None, verts=24, name=None):
    bpy.ops.mesh.primitive_cone_add(radius1=r1, radius2=r2, depth=h, location=loc, vertices=verts)
    o = bpy.context.object
    _finish(o, material, 0, 0, name)
    return o


def text(body, loc, size, material, rot=(math.radians(90), 0, 0), extrude=0.04, align='CENTER', name=None):
    bpy.ops.object.text_add(location=loc, rotation=rot)
    o = bpy.context.object
    o.data.body = body
    o.data.size = size
    o.data.extrude = extrude
    o.data.align_x = align
    o.data.align_y = 'CENTER'
    o.data.materials.append(material)
    bpy.ops.object.convert(target='MESH')
    o = bpy.context.object
    if name:
        o.name = name
    return o


def sawtooth(x0, tw, cy, depth, z0, rise):
    """One factory roof tooth: a sloped teal face and a vertical glazed face."""
    y0, y1 = cy - depth / 2, cy + depth / 2
    v = [(x0, y0, z0), (x0 + tw, y0, z0), (x0 + tw, y0, z0 + rise),
         (x0, y1, z0), (x0 + tw, y1, z0), (x0 + tw, y1, z0 + rise)]
    f = [(0, 2, 5, 3), (1, 4, 5, 2), (0, 1, 2), (3, 5, 4), (0, 3, 4, 1)]
    me = bpy.data.meshes.new('roof_tooth')
    me.from_pydata(v, [], f)
    me.update()
    o = bpy.data.objects.new('roof_tooth', me)
    bpy.context.scene.collection.objects.link(o)
    me.materials.append(M['roofTeal'])
    me.materials.append(M['glass'])
    me.polygons[1].material_index = 1
    me.validate()
    return o


def collection(name):
    c = bpy.data.collections.new(name)
    bpy.context.scene.collection.children.link(c)
    return c


def move_to(objs, coll):
    for o in objs:
        for c in o.users_collection:
            c.objects.unlink(o)
        coll.objects.link(o)


# ---------------------------------------------------------------- materials
M = {
    'wood': pbr('wood', 'fine_grained_wood', 8.0, tint='#c98a5a'),
    'woodDark': pbr('woodDark', 'fine_grained_wood', 4.0, tint='#6e4a30'),
    'grass': pbr('grass', 'grass_ground', 4.0, tint=(0.36, 0.62, 0.17), mono=True),
    'grassDeep': pbr('grassDeep', 'leafy_grass', 4.0, tint=(0.26, 0.48, 0.12), mono=True),
    'pave': pbr('pave', 'concrete_pavement', 3.0, tint='#fff4e2'),
    'asphalt': pbr('asphalt', 'asphalt_02', 3.0, tint='#b8b0a8'),
    'gravel': pbr('gravel', 'gravel', 1.6, tint='#d8ccc0'),
    'roofTeal': pbr('roofTeal', 'corrugated_iron_02', 1.8, tint=(0.25, 0.85, 0.75), mono=True),
    'plaster': pbr('plaster', 'painted_plaster_wall', 4.0, tint='#fff2dc'),
    'plasterDeep': pbr('plasterDeep', 'painted_plaster_wall', 4.0, tint='#f3c9a0'),
    'lineWhite': mat('lineWhite', '#f7f2e6', 0.6),
    'concrete': pbr('concrete', 'brushed_concrete', 5.0, tint='#f4eee6'),
    'concreteDark': pbr('concreteDark', 'brushed_concrete', 5.0, tint='#c8bdb0'),
    'steel': mat('steel', '#a9adb3', 0.3, 0.9),
    'rail': mat('rail', '#6c6f73', 0.25, 1.0),
    'trainWhite': mat('trainWhite', '#f6f3ec', 0.25),
    'sun': mat('sunPaint', PAL['sun'], 0.35),
    'sunDeep': mat('sunDeepPaint', PAL['sunDeep'], 0.35),
    'teal': mat('tealPaint', PAL['teal'], 0.4),
    'tomato': mat('tomatoPaint', PAL['tomato'], 0.4),
    'plum': mat('plumPaint', PAL['plum'], 0.4),
    'ink': mat('ink', PAL['ink'], 0.5),
    'cream': mat('cream', PAL['cream'], 0.6),
    'glass': mat('glass', '#2a3f4a', 0.08, 0.0),
    'glassLit': mat('glassLit', '#ffe2a6', 0.3, emit=1.2),
    'headlight': mat('headlight', '#fff6d8', 0.2, emit=6.0),
    'rubber': mat('rubber', '#222222', 0.8),
    'kraft': mat('kraft', '#c49a6c', 0.85),
    'kraftDark': mat('kraftDark', '#a87d52', 0.85),
    'brick': pbr('brick', 'brick_wall_001', 2.6, tint=(1.15, 1.05, 1.0)),
    'trunk': mat('trunk', '#6b4a30', 0.9),
    'leaf1': mat('leaf1', '#5f9e45', 0.8),
    'leaf2': mat('leaf2', '#7bb24f', 0.8),
    'leaf3': mat('leaf3', '#4a8a3c', 0.8),
    'lamp': mat('lampGlow', '#ffd98a', 0.3, emit=8.0),
    'white': mat('white', '#ffffff', 0.5),
    'frame': mat('frame', '#f4efe6', 0.4),
    'tank': mat('tank', '#1e2022', 0.45),
    'awningStripe': mat('awningStripe', '#fdf6e3', 0.7),
    'belt': mat('belt', '#2f3236', 0.6),
    'doorGrey': mat('doorGrey', '#c9cdd1', 0.3, 0.4),
}
# Procedural grain is for Blender renders only: glTF can't carry it, so web exports keep flat leaf colours.
GRAIN = '--glb' not in sys.argv
for _k in (('leaf1', 'leaf2', 'leaf3') if GRAIN else ()):
    add_grain(M[_k], 8.0, 0.25, 0.6)


# ---------------------------------------------------------------- downloaded models
U = 0.455                  # scene units per real metre (a 20 m metro car is 9 units)
WEB = '--glb' in sys.argv  # web export: simplify heavy models, leave out render-only ones
_assets = {}


def asset(name, max_polys=None):
    """Imports a Poly Haven glTF once, joins it into one mesh sitting on its base at the origin, and keeps
    the mesh so every placement shares it (shared meshes stay shared in the web export)."""
    if name in _assets:
        return _assets[name]
    d = os.path.join(ASSETS, 'models', name)
    path = os.path.join(d, next(f for f in os.listdir(d) if f.endswith('.gltf')))
    before = {o.name for o in bpy.data.objects}
    bpy.ops.import_scene.gltf(filepath=path)
    new = [o for o in bpy.data.objects if o.name not in before]
    new_names = [o.name for o in new]
    meshes = [o for o in new if o.type == 'MESH']
    bpy.ops.object.select_all(action='DESELECT')
    for o in meshes:
        o.select_set(True)
    bpy.context.view_layer.objects.active = meshes[0]
    bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM')
    if len(meshes) > 1:
        bpy.ops.object.join()
    src = bpy.context.view_layer.objects.active
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    if WEB and max_polys and len(src.data.polygons) > max_polys:
        dec = src.modifiers.new('simplify', 'DECIMATE')
        dec.ratio = max_polys / len(src.data.polygons)
        bpy.ops.object.modifier_apply(modifier=dec.name)
    # origin at the centre of the base
    xs = [v.co.x for v in src.data.vertices]; ys = [v.co.y for v in src.data.vertices]; zs = [v.co.z for v in src.data.vertices]
    off = Vector(((min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2, min(zs)))
    for v in src.data.vertices:
        v.co -= off
    me = src.data
    me.name = name
    me.use_fake_user = True
    for nm in new_names:
        if nm in bpy.data.objects:
            bpy.data.objects.remove(bpy.data.objects[nm], do_unlink=True)
    _assets[name] = me
    return me


def place(name, loc, rz=0.0, s=1.0, max_polys=None):
    """One instance of a downloaded model; `s` multiplies its real-world size."""
    o = bpy.data.objects.new(name, asset(name, max_polys))
    bpy.context.scene.collection.objects.link(o)
    o.location = loc
    o.rotation_euler = (0, 0, math.radians(rz))
    o.scale = (U * s,) * 3
    return o


def merge(objs, name):
    """Applies modifiers and joins an object list into one mesh, so the page draws far fewer objects.
    Instances of downloaded models are left as they are, so they keep sharing their mesh."""
    keep = [o for o in objs if o.data in _assets.values()]
    parts = [o for o in objs if o not in keep and o.type == 'MESH']
    if len(parts) < 2:
        return objs
    bpy.ops.object.select_all(action='DESELECT')
    for o in parts:
        o.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    bpy.ops.object.convert(target='MESH')
    bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active
    o.name = name
    return [o] + keep


# ---------------------------------------------------------------- scene parts
W, D = 64.0, 44.0  # diorama base size (x, y)


def build_base(yard=True):
    objs = [box((W + 2, D + 2, 2.4), (0, 0, -1.2), M['wood'], bevel=0.35, segs=4, name='base_wood'),
            box((W + 2.6, D + 2.6, 0.5), (0, 0, -2.2), M['woodDark'], bevel=0.2, name='base_foot'),
            box((W, D, 0.3), (0, 0, 0.15), M['grass'], name='base_grass')]
    # paved plaza in front of the station and the depot yard
    objs.append(box((W, 6.5, 0.1), (0, -12.4, 0.35), M['pave'], name='sidewalk_front'))
    objs.append(box((W, 3.0, 0.1), (0, -2.5, 0.35), M['pave'], name='sidewalk_back'))
    if yard:
        objs.append(box((25, 15, 0.1), (17, 14.0, 0.35), M['pave'], name='depot_yard'))
    # grass patches with a slightly different tone for variety
    for i in range(14):
        x, y = random.uniform(-30, 30), random.uniform(7, 20)
        if -10 < x < 22:
            continue
        objs.append(box((random.uniform(2, 5), random.uniform(2, 4), 0.04), (x, y, 0.32), M['grassDeep'], name='grass_patch'))
    return objs


def build_road():
    objs = [box((W, 8, 0.12), (0, -7.5, 0.36), M['asphalt'], name='road')]
    for i in range(16):
        x = -W / 2 + 2 + i * 4
        objs.append(box((2.0, 0.2, 0.02), (x, -7.5, 0.43), M['lineWhite'], name='road_dash'))
    # zebra crossing by the station stairs
    for i in range(7):
        objs.append(box((0.55, 6.5, 0.02), (-4 + i * 1.1 - 3, -7.5, 0.43), M['lineWhite'], name='zebra'))
    # kerbs
    objs.append(box((W, 0.3, 0.25), (0, -11.6, 0.42), M['concrete'], name='kerb_front'))
    objs.append(box((W, 0.3, 0.25), (0, -3.4, 0.42), M['concrete'], name='kerb_back'))
    return objs


DECK_Z = 6.0
TRACK_Y = 2.6


def build_viaduct():
    objs = []
    objs.append(box((W, 6.0, 0.9), (0, TRACK_Y, DECK_Z), M['concrete'], bevel=0.12, name='deck'))
    objs.append(box((W, 0.35, 0.8), (0, TRACK_Y - 2.85, DECK_Z + 0.75), M['concreteDark'], bevel=0.06, name='parapet_front'))
    objs.append(box((W, 0.35, 0.8), (0, TRACK_Y + 2.85, DECK_Z + 0.75), M['concreteDark'], bevel=0.06, name='parapet_back'))
    for i in range(9):
        x = -W / 2 + 4 + i * 7.0
        objs.append(box((1.3, 2.4, DECK_Z - 0.3), (x, TRACK_Y, (DECK_Z - 0.3) / 2 + 0.3), M['concrete'], bevel=0.15, name='pier'))
        objs.append(box((2.0, 5.2, 0.6), (x, TRACK_Y, DECK_Z - 0.7), M['concreteDark'], bevel=0.1, name='pier_cap'))
    # ballast, sleepers and two rails
    objs.append(box((W, 3.0, 0.2), (0, TRACK_Y, DECK_Z + 0.55), M['gravel'], name='ballast'))
    for i in range(int(W / 0.9)):
        x = -W / 2 + 0.45 + i * 0.9
        objs.append(box((0.35, 2.6, 0.12), (x, TRACK_Y, DECK_Z + 0.71), M['woodDark'], name='sleeper'))
    for dy in (-0.72, 0.72):
        objs.append(box((W, 0.14, 0.18), (0, TRACK_Y + dy, DECK_Z + 0.86), M['rail'], name='rail'))
    # catenary masts
    for i in range(5):
        x = -W / 2 + 6 + i * 13
        objs.append(cyl(0.12, 4.2, (x, TRACK_Y + 2.4, DECK_Z + 2.6), M['steel'], verts=12, name='mast'))
        objs.append(box((0.15, 2.6, 0.15), (x, TRACK_Y + 1.2, DECK_Z + 4.5), M['steel'], name='mast_arm'))
    objs.append(cyl(0.03, W, (0, TRACK_Y, DECK_Z + 4.4), M['rail'], verts=6, rot=(0, math.radians(90), 0), name='wire'))
    return objs


STATION_X = -6.0


def station_signs(no, name, colour='teal'):
    """The hanging platform sign and the big roof sign, in the district's colour."""
    objs = []
    px, py = STATION_X, TRACK_Y + 4.6
    plat_z = DECK_Z + 0.95
    board, ink = M[colour], (M['ink'] if colour == 'sun' else M['white'])
    sx, sy, sz = px - 6, py - 1.2, plat_z + 2.85
    for ex in (-1.6, 1.6):
        objs.append(cyl(0.03, 0.6, (sx + ex, sy, sz + 0.65), M['rail'], verts=6, name='sign_wire'))
    objs.append(box((4.6, 0.18, 0.95), (sx, sy, sz), board, bevel=0.08, name='sign_board'))
    objs.append(text(f'{no}  {name}', (sx, sy - 0.1, sz), 0.48, ink, name='sign_text'))
    objs.append(text(f'{no}  {name}', (sx, sy + 0.1, sz), 0.48, ink, rot=(math.radians(90), 0, math.radians(180)), name='sign_text_back'))
    objs.append(box((9.0, 0.3, 1.5), (px, py - 1.2, plat_z + 5.0), board, bevel=0.1, name='roof_sign'))
    objs.append(text(f'{no} · {name}', (px, py - 1.4, plat_z + 5.0), 0.85, ink, name='roof_sign_text'))
    for ex in (-3.5, 3.5):
        objs.append(box((0.15, 0.15, 1.2), (px + ex, py - 0.9, plat_z + 4.1), M['ink'], name='roof_sign_post'))
    return objs


def station_canopy(style='tilt', roof='sun', fascia='sunDeep', tower='roofTeal'):
    """The platform roof and the entrance tower's roof: the parts that give each station its own look.
    style 'tilt' is a sloping slab, 'vault' a barrel vault, 'gable' a pitched roof."""
    objs = []
    px, py = STATION_X, TRACK_Y + 4.6
    plat_z = DECK_Z + 0.95
    if style == 'tilt':
        objs.append(box((25, 5.2, 0.3), (px, py - 0.4, plat_z + 3.75), M[roof], bevel=0.12, segs=4, rot=(math.radians(-8), 0, 0), name='canopy_roof'))
        objs.append(box((25.2, 0.2, 0.55), (px, py - 3.0, plat_z + 3.35), M[fascia], bevel=0.05, name='canopy_fascia'))
    elif style == 'vault':
        # half a cylinder along the platform, its ends trimmed with a rim
        v = cyl(2.9, 25, (px, py - 0.4, plat_z + 3.55), M[roof], verts=40, rot=(0, math.radians(90), 0), name='canopy_vault')
        v.scale = (1, 1, 1)
        cut = box((26, 6.2, 3.2), (px, py - 0.4, plat_z + 3.55 - 1.6), name='vault_cut')
        bm = v.modifiers.new('half', 'BOOLEAN')
        bm.operation, bm.object = 'DIFFERENCE', cut
        bpy.context.view_layer.objects.active = v
        bpy.ops.object.modifier_apply(modifier=bm.name)
        bpy.data.objects.remove(cut, do_unlink=True)
        v.scale = (0.42, 1, 1)  # local x is world up once the cylinder lies along the platform
        objs.append(v)
        for dx in (-12.55, 12.55):
            objs.append(box((0.25, 5.9, 0.35), (px + dx, py - 0.4, plat_z + 3.65), M[fascia], name='vault_rim'))
        objs.append(box((25.2, 0.25, 0.3), (px, py - 3.25, plat_z + 3.6), M[fascia], name='canopy_fascia'))
    else:  # gable
        for s_, dy in ((1, -1.35), (-1, 1.35)):
            objs.append(box((25, 3.0, 0.25), (px, py - 0.4 + dy, plat_z + 3.85), M[roof], bevel=0.06, rot=(math.radians(18 * s_), 0, 0), name='canopy_gable'))
        objs.append(box((25.4, 0.3, 0.3), (px, py - 0.4, plat_z + 4.3), M[fascia], name='canopy_ridge'))
        objs.append(box((25.2, 0.2, 0.45), (px, py - 3.25, plat_z + 3.35), M[fascia], name='canopy_fascia'))
    ex, ey = px + 15.5, TRACK_Y - 5.0
    objs.append(box((5.4, 4.8, 0.5), (ex, ey, DECK_Z + 1.5), M[tower], bevel=0.1, name='entrance_roof'))
    return objs


def build_station(signs=('01', 'AKRIVIA', 'teal'), canopy=True):
    objs = []
    px, py = STATION_X, TRACK_Y + 4.6  # platform sits behind the track, so the train faces the street
    plat_z = DECK_Z + 0.95
    objs.append(box((26, 3.4, 1.2), (px, py, DECK_Z + 0.35), M['concrete'], bevel=0.08, name='platform'))
    objs.append(box((26, 0.35, 0.04), (px, py - 1.45, plat_z), M['sun'], name='platform_edge_line'))
    # platform supports
    for dx in (-11, -3.5, 3.5, 11):
        objs.append(box((1.0, 1.4, DECK_Z), (px + dx, py + 0.4, DECK_Z / 2), M['concrete'], bevel=0.12, name='platform_pier'))
    # canopy: columns and a curved turmeric roof
    for dx in (-10, -5, 0, 5, 10):
        objs.append(cyl(0.16, 3.6, (px + dx, py + 0.9, plat_z + 1.8), M['ink'], verts=16, name='canopy_col'))
    if canopy:
        objs += station_canopy()
    # back wall with glass panes facing the street
    objs.append(box((24, 0.25, 2.4), (px, py + 1.55, plat_z + 1.2), M['plaster'], name='platform_wall'))
    for i in range(8):
        objs.append(box((2.4, 0.08, 1.4), (px - 10.5 + i * 3, py + 1.4, plat_z + 1.3), M['glassLit'], name='wall_window'))
    # benches
    for dx in (-7.5, 2.5, 7.5):
        objs.append(place('painted_wooden_bench', (px + dx, py + 0.6, plat_z), 180, s=1.7))
    if signs:
        objs += station_signs(*signs)
    # entrance building at street level with stairs up
    ex, ey = px + 15.5, TRACK_Y - 5.0
    objs.append(box((5, 4.4, DECK_Z + 1.0), (ex, ey, (DECK_Z + 1.0) / 2 + 0.3), M['plaster'], bevel=0.12, name='entrance_block'))
    objs.append(box((2.4, 0.1, 3.0), (ex, ey - 2.2, 1.85), M['glassLit'], name='entrance_door'))
    objs.append(box((3.4, 0.25, 0.8), (ex, ey - 2.4, 4.0), M['sun'], bevel=0.05, name='entrance_sign'))
    objs.append(text('METRO', (ex, ey - 2.56, 4.0), 0.62, M['ink'], name='entrance_text'))
    # big round M totem on the plaza
    objs.append(cyl(0.12, 4.0, (ex - 4.2, -12.0, 2.3), M['ink'], verts=12, name='totem_pole'))
    objs.append(cyl(0.75, 0.2, (ex - 4.2, -12.0, 4.6), M['tomato'], verts=40, rot=(math.radians(90), 0, 0), name='totem_disc'))
    objs.append(text('M', (ex - 4.2, -12.13, 4.6), 0.95, M['white'], name='totem_m'))
    return objs


def train_car(x0, length, is_lead_front=False, is_lead_back=False):
    """One car, centred at x0 along +x, sitting on the rails."""
    objs = []
    z0 = DECK_Z + 0.95
    body_h, body_w = 2.7, 2.6
    zc = z0 + 0.55 + body_h / 2
    body = box((length, body_w, body_h), (x0, TRACK_Y, zc), M['trainWhite'], bevel=0.45, segs=6, name='car_body')
    objs.append(body)
    # tapered nose for the lead ends
    for flag, sgn in ((is_lead_front, 1), (is_lead_back, -1)):
        if not flag:
            continue
        nose = sphere(1.0, (x0 + sgn * length / 2, TRACK_Y, zc - 0.1), M['trainWhite'], scale=(1.1, body_w / 2 - 0.02, body_h / 2 - 0.05), name='car_nose')
        objs.append(nose)
        objs.append(sphere(1.0, (x0 + sgn * (length / 2 + 0.25), TRACK_Y, zc + 0.35), M['glass'], scale=(0.85, body_w / 2 - 0.25, 0.6), name='windscreen'))
        for dy in (-0.75, 0.75):
            objs.append(sphere(0.13, (x0 + sgn * (length / 2 + 0.92), TRACK_Y + dy, zc - 0.55), M['headlight'], name='headlight'))
    # livery: turmeric belt line, teal skirt
    objs.append(box((length + 0.02, body_w + 0.04, 0.32), (x0, TRACK_Y, zc - 0.55), M['sun'], bevel=0.1, name='livery_stripe'))
    objs.append(box((length - 0.2, body_w + 0.02, 0.4), (x0, TRACK_Y, z0 + 0.6), M['teal'], bevel=0.12, name='livery_skirt'))
    # window band, both sides
    for side in (-1, 1):
        y = TRACK_Y + side * (body_w / 2 + 0.005)
        # separate windows with white pillars between them, like a real car body
        for wx in (-length / 2 + 1.0, -0.65, 0.65, length / 2 - 1.0):
            objs.append(box((1.05, 0.06, 0.85), (x0 + wx, y, zc + 0.4), M['glass'], bevel=0.08, segs=3, name='window'))
        for dx in (-length / 4, length / 4):
            for ex in (-0.36, 0.36):  # double sliding doors: painted leaf, tall window in each
                objs.append(box((0.68, 0.05, 2.0), (x0 + dx + ex, y, zc - 0.05), M['doorGrey'], bevel=0.04, name='door_leaf'))
                objs.append(box((0.42, 0.07, 0.95), (x0 + dx + ex, y, zc + 0.35), M['glass'], bevel=0.06, name='door_window'))
    # roof equipment
    objs.append(box((length * 0.35, 1.3, 0.3), (x0, TRACK_Y, zc + body_h / 2 + 0.1), M['concreteDark'], bevel=0.08, name='roof_unit'))
    # bogies
    for dx in (-length / 2 + 2.0, length / 2 - 2.0):
        objs.append(box((2.4, 2.0, 0.45), (x0 + dx, TRACK_Y, z0 + 0.38), M['rubber'], bevel=0.05, name='bogie'))
        for wx in (-0.7, 0.7):
            for dy in (-0.72, 0.72):
                objs.append(cyl(0.32, 0.14, (x0 + dx + wx, TRACK_Y + dy, z0 + 0.3), M['steel'], verts=20, rot=(math.radians(90), 0, 0), name='wheel'))
    return objs


def build_train():
    """Three cars, each its own group (Car0 at the back, Car2 leading), so the page can steer every car
    around a curve on its own. Each car's group sits at the car's centre on the track."""
    cars = {}
    L, gap = 9.0, 0.6
    xs = [STATION_X - (L + gap), STATION_X, STATION_X + (L + gap)]
    for i, x in enumerate(xs):
        objs = train_car(x, L, is_lead_front=(i == 2), is_lead_back=(i == 0))
        if i < 2:  # the gangway to the next car rides on this car's front end
            objs.append(box((gap + 0.3, 1.8, 2.2), (x + (L + gap) / 2, TRACK_Y, DECK_Z + 0.95 + 0.55 + 1.35), M['rubber'], bevel=0.1, name='gangway'))
        cars[f'Car{i}'] = (objs, (x, TRACK_Y, 0.0))
    return cars


def build_depot():
    """Kafka Depot: a brick sorting warehouse with a saw-tooth teal roof and a parcel conveyor."""
    objs = []
    cx, cy = 17.0, 16.0
    w, d, h = 18.0, 10.0, 6.0
    objs.append(box((w, d, h), (cx, cy, h / 2 + 0.3), M['brick'], bevel=0.1, name='depot_walls'))
    objs.append(box((w + 0.4, d + 0.4, 0.4), (cx, cy, 0.5), M['concreteDark'], name='depot_plinth'))
    # saw-tooth roof: 5 teeth, glazed north faces
    teeth = 5
    tw = w / teeth
    for i in range(teeth):
        x0 = cx - w / 2 + i * tw
        objs.append(sawtooth(x0, tw, cy, d + 0.4, h + 0.3, 1.9))
    # roller doors and windows on the front (facing -y, toward the track)
    fy = cy - d / 2 - 0.02
    for i, dx in enumerate((-5.5, 0, 5.5)):
        objs.append(box((3.6, 0.1, 3.6), (cx + dx, fy, 2.1), M['concreteDark'], name='door_frame'))
        objs.append(place('rollershutter_door', (cx + dx, fy - 0.05, 0.3), 0, s=3.2 / (3.08 * U)))
    for dx in (-7.9, -2.75, 2.75, 7.9):
        objs.append(box((1.4, 0.1, 1.2), (cx + dx, fy, 4.9), M['glassLit'], name='depot_window'))
    # big sign on the roof edge
    objs.append(box((9, 0.3, 1.4), (cx, fy - 0.1, h + 0.3 + 0.2), M['ink'], bevel=0.08, name='depot_sign'))
    objs.append(text('KAFKA DEPOT', (cx, fy - 0.27, h + 0.5), 0.8, M['sun'], name='depot_sign_text'))
    # loading dock along the front, and a parcel conveyor running out of the east side door
    objs.append(box((w, 1.4, 1.0), (cx, fy - 0.7, 0.8), M['concrete'], name='loading_dock'))
    ex = cx + w / 2  # east wall
    objs.append(box((0.1, 2.6, 2.6), (ex + 0.03, cy - 1.0, 1.6), M['concreteDark'], name='side_door'))
    bx, by0, by1 = ex + 2.4, cy - 9.5, cy + 3.0
    blen, bmid = by1 - by0, (by0 + by1) / 2
    objs.append(box((1.1, blen, 0.25), (bx, bmid, 1.3), M['belt'], bevel=0.1, name='conveyor_belt'))
    objs.append(box((2.4, 1.1, 0.25), (ex + 1.2, cy - 1.0, 1.3), M['belt'], bevel=0.1, name='conveyor_feed'))
    for i in range(int(blen / 2) + 1):
        objs.append(cyl(0.08, 1.1, (bx, by0 + 0.4 + i * 2, 0.75), M['steel'], verts=8, name='conveyor_leg'))
    for side in (-0.6, 0.6):
        objs.append(box((0.08, blen, 0.3), (bx + side, bmid, 1.5), M['sun'], name='conveyor_guard'))
    # parcels: events on the log, each a little box with a tape stripe
    for i in range(6):
        sz = random.uniform(0.6, 0.85)
        y = by0 + 1.2 + i * 2.0 + random.uniform(-0.2, 0.2)
        mtl = M['kraft'] if i % 3 else M['kraftDark']
        objs.append(place('cardboard_box_01', (bx, y, 1.43), random.uniform(-10, 10) + 90 * (i % 2), s=3.0, max_polys=300))
    # pallet stacks and a forklift-ish cart in the yard
    for k, (px, py) in enumerate(((5.8, 10.2), (4.0, 10.4), (30.6, 9.0))):
        objs.append(box((1.6, 1.2, 0.18), (px, py, 0.5), M['wood'], name='pallet'))
        for lvl in range(2 + k % 2):
            objs.append(place('wooden_crate_01', (px, py, 0.6 + lvl * 0.72), 90 * lvl, s=1.9, max_polys=1000))
    objs.append(place('hand_truck', (cx + w / 2 + 1.2, fy - 0.9, 0.4), 200, s=1.6, max_polys=1200))
    for k, (px, py) in enumerate(((cx + w / 2 + 4.0, cy + 4.0), (cx + w / 2 + 4.0, cy + 5.6))):
        objs.append(place('plastic_crate_01', (px, py, 0.4), 15 * k, s=2.4, max_polys=800))
    objs.append(place('security_camera_01', (cx - w / 2 + 0.4, fy - 0.15, 5.2), 180, s=2.0, max_polys=800))
    # chimney / vent
    objs.append(cyl(0.5, 3.0, (cx + 8, cy + 2.8, h + 1.8), M['concreteDark'], verts=20, name='vent'))
    return objs


def apartment(x, y, w, d, floors, wall, accent, shop, fire_escape=False):
    """A Hyderabad-style apartment block: shops with awnings at street level, framed windows with sills,
    floor ledges, balconies on the front, AC units on the sides, water tanks and a stair room on the roof."""
    objs = []
    z0, GF, FH = 0.3, 2.1, 1.5
    H = GF + floors * FH
    objs.append(box((w, d, H), (x, y, z0 + H / 2), wall, bevel=0.05, name='bld_wall'))
    objs.append(box((w + 0.06, d + 0.06, GF), (x, y, z0 + GF / 2), M['concreteDark'], bevel=0.03, name='bld_plinth'))
    for f in range(floors + 1):
        objs.append(box((w + 0.18, d + 0.18, 0.1), (x, y, z0 + GF + f * FH), M['frame'], name='bld_ledge'))
    # roof: slab, parapet, stair room, black water tanks on a stand, a dish
    top = z0 + H
    for (sx, sy, lx, ly) in ((0, -d / 2, w + 0.2, 0.15), (0, d / 2, w + 0.2, 0.15), (-w / 2, 0, 0.15, d + 0.2), (w / 2, 0, 0.15, d + 0.2)):
        objs.append(box((lx, ly, 0.55), (x + sx, y + sy, top + 0.27), M['frame'], name='bld_parapet'))
    objs.append(box((1.8, 1.6, 1.2), (x + w / 2 - 1.4, y + d / 2 - 1.2, top + 0.6), wall, bevel=0.04, name='bld_stair_room'))
    objs.append(box((1.6, 1.2, 0.35), (x - w / 4, y + 0.6, top + 0.18), M['steel'], name='tank_stand'))
    for k in (-0.4, 0.4):
        objs.append(cyl(0.36, 0.75, (x - w / 4 + k, y + 0.6, top + 0.73), M['tank'], verts=24, bevel=0.06, name='water_tank'))
    objs.append(cyl(0.3, 0.05, (x + w / 4, y - d / 4, top + 0.6), M['white'], verts=20, rot=(math.radians(60), 0, 0), name='dish'))

    def windows(face):
        # face: 'front' (-y), 'back' (+y), 'left' (-x), 'right' (+x)
        n = {'front': (0, -1), 'back': (0, 1), 'left': (-1, 0), 'right': (1, 0)}[face]
        along = (abs(n[1]), abs(n[0]))
        L = w if n[1] else d
        cols = max(1, int((L - 0.6) / 1.5))
        sp = L / cols
        half = (d / 2) if n[1] else (w / 2)
        for f in range(floors):
            zc = z0 + GF + f * FH + FH / 2 + 0.05
            for c in range(cols):
                u = -L / 2 + sp * (c + 0.5)
                cx, cy = x + along[0] * u + n[0] * half, y + along[1] * u + n[1] * half
                balcony = face == 'front' and c % 2 == 0
                ww, wh = 0.8, (1.15 if balcony else 0.85)
                zz = zc - (0.12 if balcony else 0)
                def at(du, dn, dz, sx, sn, sz, m, nm):
                    px, py = cx + along[0] * du + n[0] * dn, cy + along[1] * du + n[1] * dn
                    size = (sx, sn, sz) if n[1] else (sn, sx, sz)
                    objs.append(box(size, (px, py, zz + dz), m, name=nm))
                lit = random.random() < 0.28
                at(0, 0.01, 0, ww, 0.04, wh, M['glassLit'] if lit else M['glass'], 'win_glass')
                at(0, 0.05, wh / 2 + 0.04, ww + 0.16, 0.1, 0.08, M['frame'], 'win_frame')     # head
                at(0, 0.05, -wh / 2 - 0.04, ww + 0.16, 0.1, 0.08, M['frame'], 'win_frame')    # bottom
                for e in (-1, 1):
                    at(e * (ww / 2 + 0.04), 0.05, 0, 0.08, 0.1, wh, M['frame'], 'win_frame')
                at(0, 0.035, 0, 0.04, 0.06, wh, M['frame'], 'win_mullion')
                if balcony:
                    at(0, 0.38, -wh / 2 - 0.12, sp * 0.82, 0.75, 0.08, M['concrete'], 'balcony_slab')
                    at(0, 0.74, -wh / 2 + 0.38, sp * 0.82, 0.04, 0.05, M['ink'], 'balcony_rail')
                    for b in range(7):
                        at(-sp * 0.39 + b * sp * 0.13, 0.74, -wh / 2 + 0.16, 0.03, 0.03, 0.42, M['ink'], 'balcony_bar')
                    for e in (-1, 1):
                        at(e * sp * 0.41, 0.4, -wh / 2 + 0.16, 0.03, 0.72, 0.03, M['ink'], 'balcony_bar')
                elif face in ('left', 'right') and random.random() < 0.35:
                    # AC unit under the window, back against the wall
                    px, py = cx + n[0] * 0.2, cy + n[1] * 0.2
                    rz = {'left': -90, 'right': 90}[face]
                    objs.append(place('exterior_aircon_unit', (px, py, zz - wh / 2 - 0.5), rz, s=0.75, max_polys=800))
    for face in ('front', 'back', 'left', 'right'):
        windows(face)
    # street-level shops on the front: shutters, a lit shopfront, striped awning and a sign
    fy = y - d / 2
    shops = max(1, int(w / 3))
    sw = w / shops
    for i in range(shops):
        sx = x - w / 2 + sw * (i + 0.5)
        objs.append(box((sw - 0.5, 0.05, 1.3), (sx, fy - 0.03, z0 + 0.8), M['glassLit'] if i == 0 else M['steel'], name='shopfront'))
        for k in range(5):
            objs.append(box(((sw - 0.4) / 5, 0.9, 0.06), (sx - (sw - 0.4) / 2 + (sw - 0.4) / 10 * (2 * k + 1), fy - 0.45, z0 + 1.62), accent if k % 2 == 0 else M['awningStripe'], rot=(math.radians(-14), 0, 0), name='awning'))
    objs.append(box((min(w - 1, 4.2), 0.12, 0.5), (x - w / 2 + sw / 2, fy - 0.08, z0 + 2.05 - 0.02), M['ink'], bevel=0.03, name='shop_sign'))
    objs.append(text(shop, (x - w / 2 + sw / 2, fy - 0.16, z0 + 2.03), 0.3, M['sun'], name='shop_sign_text'))
    if fire_escape:
        objs.append(place('modular_fire_escape', (x + w / 2 + 0.05, y, z0 + GF - 0.3), -90, s=0.9))
    return objs


def tree(x, y, s=1.0):
    if not WEB:  # renders: a real scanned jacaranda (shared mesh, so many cost little)
        return [place('jacaranda_tree', (x, y, 0.3), random.uniform(0, 360), s=0.38 * s)]
    objs = [cyl(0.18 * s, 1.6 * s, (x, y, 0.3 + 0.8 * s), M['trunk'], verts=10, name='trunk')]
    leaf = random.choice([M['leaf1'], M['leaf2'], M['leaf3']])
    for i in range(3):
        r = s * random.uniform(0.75, 1.05)
        objs.append(blob(r, (x + random.uniform(-0.4, 0.4) * s, y + random.uniform(-0.4, 0.4) * s, 0.3 + (1.9 + i * 0.55) * s), leaf))
    return objs


_leaf_tex = None


def blob(r, loc, material):
    """A foliage clump: a subdivided icosphere pushed in and out by cloud noise."""
    global _leaf_tex
    if _leaf_tex is None:
        _leaf_tex = bpy.data.textures.new('leafy', 'CLOUDS')
        _leaf_tex.noise_scale = 0.28
        _leaf_tex.noise_depth = 2
    bpy.ops.mesh.primitive_ico_sphere_add(radius=r, subdivisions=4, location=loc)
    o = bpy.context.object
    o.name = 'canopy'
    o.scale = (1, 1, 0.88)
    bpy.ops.object.transform_apply(scale=True)
    d = o.modifiers.new('lumps', 'DISPLACE')
    d.texture = _leaf_tex
    d.texture_coords = 'GLOBAL'
    d.strength = 0.45 * r
    d.mid_level = 0.5
    o.data.materials.append(material)
    for poly in o.data.polygons:
        poly.use_smooth = True
    return o


def lamp(x, y):
    return [cyl(0.07, 3.6, (x, y, 2.1), M['ink'], verts=10, name='lamp_pole'),
            box((0.9, 0.12, 0.12), (x + 0.4, y, 3.85), M['ink'], name='lamp_arm'),
            box((0.45, 0.3, 0.12), (x + 0.8, y, 3.76), M['lamp'], bevel=0.04, name='lamp_head')]


def car(x, y, color, flip=False):
    rz = math.radians(180) if flip else 0
    return _scaled(_car(x, y, color, rz, flip), (x, y, 0.42), 0.62)


def _car(x, y, color, rz, flip):
    objs = [box((3.6, 1.7, 0.8), (x, y, 0.95), color, bevel=0.3, segs=5, rot=(0, 0, rz), name='car_body'),
            box((2.0, 1.5, 0.65), (x - (0.2 if not flip else -0.2), y, 1.55), M['glass'], bevel=0.25, segs=4, rot=(0, 0, rz), name='car_cabin')]
    for dx in (-1.15, 1.15):
        for dy in (-0.82, 0.82):
            objs.append(cyl(0.34, 0.25, (x + dx, y + dy, 0.75), M['rubber'], verts=16, rot=(math.radians(90), 0, 0), name='tyre'))
    return objs


def auto_rickshaw(x, y):
    return _scaled(_auto(x, y), (x, y, 0.42), 0.62)


def _scaled(objs, pivot, k):
    pv = Vector(pivot)
    for o in objs:
        o.location = pv + (o.location - pv) * k
        o.scale = o.scale * k
    return objs


def _auto(x, y):
    return [box((2.2, 1.3, 1.2), (x, y, 1.15), M['sun'], bevel=0.35, segs=5, name='auto_body'),
            box((2.0, 1.35, 0.22), (x - 0.1, y, 1.9), M['ink'], bevel=0.1, name='auto_roof'),
            box((0.06, 1.1, 0.6), (x + 0.75, y, 1.5), M['glass'], name='auto_screen'),
            cyl(0.27, 0.18, (x + 0.85, y, 0.6), M['rubber'], verts=14, rot=(math.radians(90), 0, 0), name='tyre'),
            cyl(0.27, 0.18, (x - 0.7, y - 0.6, 0.6), M['rubber'], verts=14, rot=(math.radians(90), 0, 0), name='tyre'),
            cyl(0.27, 0.18, (x - 0.7, y + 0.6, 0.6), M['rubber'], verts=14, rot=(math.radians(90), 0, 0), name='tyre')]


def street_furniture():
    """The street kit every block shares: lamps, kerbside fixtures, the sidewalk tree row, hedges."""
    objs = []
    for x in (-27, -17, -7, 3, 13, 23):
        objs.append(place('street_lamp_01', (x, -11.2, 0.4), 90, s=2.2, max_polys=1500))
    for x in (-24, 6, 26):
        objs.append(place('water_manhole_cover', (x, -7.5 + (1.6 if x > 0 else -1.6), 0.42), 0, s=1.5, max_polys=300))
    objs.append(place('metal_trash_can', (-14.5, -13.6, 0.4), 0, s=1.0, max_polys=1200))
    objs.append(place('metal_trash_can', (16.0, -13.6, 0.4), 0, s=1.0, max_polys=1200))
    objs.append(place('fire_hydrant', (-9.8, -11.9, 0.4), 30, s=1.3, max_polys=1500))
    objs.append(place('utility_box_01', (4.8, -12.2, 0.4), 0, s=1.3))
    # trees: a row along the front sidewalk and clusters behind
    for x in (-30, -22, -12, 18, 28):
        if WEB:
            objs += tree(x, -14.3, random.uniform(1.1, 1.35))
        else:
            objs.append(place('jacaranda_tree', (x, -14.6, 0.4), random.uniform(0, 360), s=0.6))
    for (x, y) in ((-6.5, -13.6), (9.5, -13.6), (-29, 3.0), (30, 2.5)):
        objs.append(place('shrub_04', (x, y, 0.4), random.uniform(0, 360), s=2.2, max_polys=1500))
    objs.append(place('planter_box_01', (5.5, -13.9, 0.4), 0, s=1.6, max_polys=1000))
    for x in range(-29, 30, 4):
        if abs(x + 2) < 4:
            continue
        objs.append(box((3.0, 0.9, 0.8), (x, -19.6, 0.7), M['leaf3'], bevel=0.35, segs=3, name='hedge'))
    return objs


def build_street_life():
    """Akrivia's street: the shared kit plus its own cars, trees and apartment blocks."""
    objs = street_furniture()
    objs.append(place('covered_car', (-25.5, -10.3, 0.42), 90, s=1.0, max_polys=2500))
    objs.append(place('covered_car', (20.5, -10.3, 0.42), 90, s=1.0, max_polys=2500))
    if os.environ.get('STATIC_TRAFFIC') == '1':  # the page drives its own cars on the road
        objs += car(-14, -9.3, M['tomato'])
        objs += car(9, -5.8, M['teal'], flip=True)
        objs += car(27, -5.8, M['plum'], flip=True)
        objs += auto_rickshaw(-1.5, -5.8)
    for (x, y) in ((-28, 10), (-24, 15), (-29, 18), (-18, 12), (30.6, 20.0), (-31, 8.5), (-26.5, 4.5), (-6, 20)):
        objs += tree(x, y, random.uniform(1.2, 1.7))
    for (x, y) in ((-26, -18.0), (-6, -18.2), (12, -18.0), (26, -18.1), (-31, 3), (31, 0), (-31, -1.5)):
        objs += tree(x, y, random.uniform(0.9, 1.25))
    # detailed apartment blocks behind the line
    objs += apartment(-22.5, 16.0, 7.0, 5.5, 6, M['plaster'], M['sun'], 'IRANI CHAI', fire_escape=True)
    objs += apartment(-12.5, 17.0, 6.0, 5.0, 4, M['plasterDeep'], M['teal'], 'TIFFINS')
    objs += apartment(-2.5, 17.5, 6.0, 5.0, 7, M['plaster'], M['tomato'], 'MEDICAL')
    return objs


# ---------------------------------------------------------------- lighting and camera
def setup_world_and_light(sun_dir=(-0.85, -0.35)):
    """Lights the scene with a real sky photo (HDRI), turned so its sun shines from `sun_dir` (x, y)."""
    import numpy as np
    sc = bpy.context.scene
    world = bpy.data.worlds.new('World')
    sc.world = world
    world.use_nodes = True
    nt = world.node_tree
    bg = nt.nodes['Background']
    env = nt.nodes.new('ShaderNodeTexEnvironment')
    env.image = bpy.data.images.load(os.path.join(ASSETS, 'hdri', f'qwantani_late_afternoon_puresky_{RES}.hdr'))
    # find the sun: the brightest pixel of the HDRI
    w, h = env.image.size
    px = np.empty(w * h * 4, dtype=np.float32)
    env.image.pixels.foreach_get(px)
    lum = px.reshape(h, w, 4)[:, :, :3].sum(axis=2)
    row, col = np.unravel_index(int(lum.argmax()), lum.shape)
    phi = ((col + 0.5) / w - 0.5) * 2 * math.pi
    sun_az = math.pi - phi
    want = math.atan2(sun_dir[1], sun_dir[0])
    coord = nt.nodes.new('ShaderNodeTexCoord')
    mapping = nt.nodes.new('ShaderNodeMapping')
    mapping.inputs['Rotation'].default_value = (0, 0, sun_az - want + math.pi + math.radians(float(os.environ.get('SUN_OFFSET', 0))))
    nt.links.new(coord.outputs['Generated'], mapping.inputs['Vector'])
    nt.links.new(mapping.outputs['Vector'], env.inputs['Vector'])
    nt.links.new(env.outputs['Color'], bg.inputs['Color'])
    bg.inputs['Strength'].default_value = 1.0
    print('HDRI sun elevation %.1f deg' % (((row + 0.5) / h - 0.5) * 180))


def setup_camera(shot, extra=None):
    sc = bpy.context.scene
    shots = {
        'hero': ((-46, -58, 58), (1, 3, 1.5), 40, None),
        'side': ((-30, -20, 11), (-6, 2, 8.5), 40, None),
        'depot': ((38, -10, 32), (15, 9, 1.0), 36, None),
        'apts': ((-42, 4, 10), (-14, 15, 6.0), 34, None),
        'street': ((-10, -22, 3.2), (1, -9, 2.2), 30, None),
    }
    shots.update(extra or {})
    loc, target, lens, focus = shots[shot]
    bpy.ops.object.camera_add(location=loc)
    cam = bpy.context.object
    d = Vector(target) - Vector(loc)
    cam.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
    cam.data.lens = lens
    cam.data.dof.use_dof = True
    cam.data.dof.focus_distance = d.length if focus is None else focus
    cam.data.dof.aperture_fstop = 0.9  # shallow focus sells the miniature look
    sc.camera = cam


def setup_render(out, w, h, samples):
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    sc.cycles.device = 'CPU'
    sc.cycles.samples = samples
    sc.cycles.use_denoising = True
    sc.render.resolution_x = w
    sc.render.resolution_y = h
    sc.render.filepath = out
    sc.render.image_settings.file_format = 'PNG'
    sc.view_settings.view_transform = 'AgX'
    sc.view_settings.look = 'AgX - Punchy'
    sc.view_settings.exposure = float(os.environ.get('EXPOSURE', 1.3))
    sc.render.threads_mode = 'AUTO'


def parse_args(extra=None):
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
    ap = argparse.ArgumentParser()
    if extra:
        extra(ap)
    ap.add_argument('--render')
    ap.add_argument('--glb')
    ap.add_argument('--blend')
    ap.add_argument('--shot', default='hero')
    ap.add_argument('--size', default='1600x1000')
    ap.add_argument('--samples', type=int, default=96)
    return ap.parse_args(argv)


def main():
    a = parse_args(lambda ap: ap.add_argument('--part', default='all', choices=('all', 'block', 'train')))
    groups = {
        'Base': build_base() + build_road(),
        'Viaduct': build_viaduct(),
        'Station': build_station(),
        'Train': build_train(),  # the web page loads the train on its own (--part train)
        'Depot': build_depot(),
        'StreetLife': build_street_life(),
    }
    if a.part == 'train':
        groups = {'Train': groups['Train']}
        for o in list(bpy.data.objects):  # keep only the train's parts
            if not any(o in parts for parts, _ in groups['Train'].values()):
                bpy.data.objects.remove(o, do_unlink=True)
    elif a.part == 'block':
        for parts, _ in groups.pop('Train').values():
            for o in parts:
                bpy.data.objects.remove(o, do_unlink=True)
    finish(groups, a)


def finish(groups, a, shots=None):
    """Lays out UVs, merges each group into few meshes under a named empty, then saves, exports or renders."""
    world_uvs()
    for name, objs in groups.items():
        coll = collection(name)
        # one empty per group, so the web page can find and move a whole group (e.g. drive the train)
        root = bpy.data.objects.new(name, None)
        coll.objects.link(root)
        # a group can hold sub-groups {name: (objs, origin)}, each under its own empty at that origin
        subs = objs if isinstance(objs, dict) else {None: (objs, (0, 0, 0))}
        for sub, (parts, origin) in subs.items():
            parts = merge(parts, (sub or name).lower() + '_mesh')
            move_to(parts, coll)
            parent = root
            if sub:
                parent = bpy.data.objects.new(sub, None)
                coll.objects.link(parent)
                parent.location = origin
                parent.parent = root
                bpy.context.view_layer.update()
            for o in parts:
                mw = o.matrix_world.copy()
                o.parent = parent
                o.matrix_parent_inverse = parent.matrix_world.inverted()
                o.matrix_world = mw
    setup_world_and_light()

    if a.blend:
        bpy.ops.wm.save_as_mainfile(filepath=a.blend)
    if a.glb:
        bpy.ops.export_scene.gltf(filepath=a.glb, export_format='GLB', export_apply=True,
                                  export_lights=False, export_cameras=False, use_selection=False)
    if a.render:
        w, h = (int(v) for v in a.size.split('x'))
        setup_camera(a.shot, shots)
        setup_render(a.render, w, h, a.samples)
        bpy.ops.render.render(write_still=True)


if __name__ == '__main__':
    main()
