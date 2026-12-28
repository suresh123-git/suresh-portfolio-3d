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

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from parts import Parts  # noqa: E402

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


_font = None


def sign_font():
    global _font
    if _font is None:
        _font = bpy.data.fonts.load(os.path.join(ASSETS, 'fonts', 'outfit-600.ttf'))
    return _font


def text(body, loc, size, material, rot=(math.radians(90), 0, 0), extrude=0.04, align='CENTER', name=None):
    bpy.ops.object.text_add(location=loc, rotation=rot)
    o = bpy.context.object
    o.data.body = body
    o.data.font = sign_font()
    o.data.resolution_u = 3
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
    'wood': pbr('wood', 'fine_grained_wood', 8.0, tint='#b98a62'),
    'woodDark': pbr('woodDark', 'fine_grained_wood', 4.0, tint='#5d4634'),
    'grass': pbr('grass', 'grass_ground', 4.0, tint=(0.24, 0.36, 0.13), mono=True),
    'grassDeep': pbr('grassDeep', 'leafy_grass', 4.0, tint=(0.18, 0.3, 0.1), mono=True),
    'pave': pbr('pave', 'square_concrete_pavers', 4.0, tint=(0.62, 0.6, 0.57), mono=True),
    'asphalt': pbr('asphalt', 'asphalt_02', 4.0, tint='#8d8c8c'),
    'gravel': pbr('gravel', 'gravel', 1.6, tint='#a9a29a'),
    'roofTeal': pbr('roofTeal', 'corrugated_iron_02', 1.8, tint=(0.2, 0.42, 0.4), mono=True),
    'plaster': pbr('plaster', 'painted_plaster_wall', 4.0, tint='#e9e2d6'),
    'plasterDeep': pbr('plasterDeep', 'painted_plaster_wall', 4.0, tint='#cdb79f'),
    'cladding': pbr('cladding', 'exterior_wall_cladding_03', 4.0, tint='#f2efe9'),
    'facadeTile': pbr('facadeTile', 'rectangular_facade_tiles', 3.0, tint=(1.5, 1.4, 1.3)),
    'lineWhite': mat('lineWhite', '#d9d7d0', 0.55),
    'concrete': pbr('concrete', 'brushed_concrete', 6.0, tint=(0.98, 0.96, 0.92), mono=True),
    'concreteDark': pbr('concreteDark', 'brushed_concrete', 5.0, tint=(0.62, 0.61, 0.59), mono=True),
    'quay': pbr('quay', 'brushed_concrete', 6.0, tint=(0.62, 0.6, 0.57), mono=True),
    'quayCap': mat('quayCap', '#a29d94', 0.75),
    'concreteSleeper': mat('concreteSleeper', '#8f8b84', 0.85),
    'granite': mat('granite', '#4a4b4e', 0.35),
    'tactile': mat('tactile', '#c99a2e', 0.7),
    'steel': mat('steel', '#a9adb3', 0.32, 0.9),
    'steelDark': mat('steelDark', '#33373c', 0.45, 0.6),
    'rail': mat('rail', '#c3c6ca', 0.16, 1.0),
    'railSide': mat('railSide', '#5b463a', 0.7, 0.4),
    'insulator': mat('insulator', '#7a4a3a', 0.25),
    # the train
    'trainWhite': mat('trainWhite', '#d3d6da', 0.3, 0.7),
    'trainDark': mat('trainDark', '#14181d', 0.18, 0.3),
    'cabGlass': mat('cabGlass', '#0a0e13', 0.05, 0.2),
    'liveryTeal': mat('liveryTeal', '#0d7a72', 0.3, 0.3),
    'liveryAmber': mat('liveryAmber', '#e0a126', 0.3, 0.2),
    'doorGrey': mat('doorGrey', '#b4b9bf', 0.32, 0.7),
    'cabin': mat('cabin', '#d9dad6', 0.5, emit=0.3),
    'cabinFloor': mat('cabinFloor', '#5a6068', 0.55, emit=0.14),
    'cabinLight': mat('cabinLight', '#fff4df', 0.4, emit=1.2),
    'cabinGlass': mat('cabinGlass', '#9fb6bd', 0.1, 0.0),
    'seat': mat('seat', '#1c7f86', 0.5, emit=0.2),
    'skin': mat('skin', '#8a5f45', 0.7),
    'cloth0': mat('cloth0', '#2a2f3a', 0.9),
    'cloth1': mat('cloth1', '#a4483a', 0.9),
    'cloth2': mat('cloth2', '#d8d2c6', 0.9),
    'cloth3': mat('cloth3', '#3f6488', 0.9),
    'tailLight': mat('tailLight', '#ff2b1c', 0.3, emit=2.0),
    'destLed': mat('destLed', '#ffb340', 0.4, emit=2.5),
    # signs, screens and lights
    'signDark': mat('signDark', '#15191f', 0.35, 0.2),
    'signText': mat('signText', '#f4f5f2', 0.4, emit=0.5),
    'signRed': mat('signRed', '#d23a2a', 0.35, emit=0.3),
    'screenLit': mat('screenLit', '#8fc4d8', 0.2, emit=0.7),
    'ledWarm': mat('ledWarm', '#ffdfae', 0.4, emit=0.8),
    # buildings
    'window': mat('window', '#1d262d', 0.08, 0.0),
    'glassClear': mat('glassClear', '#b9ccd2', 0.05, 0.0),
    'balconyGlass': mat('balconyGlass', '#7f989f', 0.08, 0.0),
    'claddingDark': mat('claddingDark', '#3a3f45', 0.5, 0.4),
    'spandrel': mat('spandrel', '#27303a', 0.15, 0.5),
    'canopyMetal': mat('canopyMetal', '#c4c9cd', 0.35, 0.6),
    'canopyUnder': mat('canopyUnder', '#e7e5df', 0.6),
    'roofFelt': mat('roofFelt', '#6c6a66', 0.95),
    'solar': mat('solar', '#121c33', 0.12, 0.4),
    'soil': mat('soil', '#5a3f2c', 0.95),
    # paints, toned down to what a city wears
    'sun': mat('sunPaint', '#d9a02f', 0.42),
    'sunDeep': mat('sunDeepPaint', '#c98a1f', 0.42),
    'teal': mat('tealPaint', '#12837a', 0.42),
    'tomato': mat('tomatoPaint', '#c9482f', 0.42),
    'plum': mat('plumPaint', '#62489f', 0.42),
    'ink': mat('ink', '#24262a', 0.45, 0.3),
    'cream': mat('cream', '#e6dfd0', 0.6),
    'glass': mat('glass', '#1f2c34', 0.06, 0.0),
    'glassLit': mat('glassLit', '#ffe2a6', 0.12, emit=1.2),
    'headlight': mat('headlight', '#f4f7ff', 0.2, emit=3.0),
    'rubber': mat('rubber', '#1b1c1e', 0.8),
    'kraft': mat('kraft', '#b08d66', 0.85),
    'kraftDark': mat('kraftDark', '#957049', 0.85),
    'brick': pbr('brick', 'brick_wall_001', 2.6, tint=(0.95, 0.82, 0.76)),
    'trunk': mat('trunk', '#4b3a2c', 0.95),
    'leaf1': mat('leaf1', '#4c6b33', 0.85),
    'leaf2': mat('leaf2', '#5f7f3d', 0.85),
    'leaf3': mat('leaf3', '#3d5a2e', 0.85),
    'lamp': mat('lampGlow', '#ffd98a', 0.3, emit=5.0),
    'streetLed': mat('streetLed', '#ffd9a0', 0.3, emit=1.0),
    'white': mat('white', '#eceae4', 0.5),
    'frame': mat('frame', '#cfccc4', 0.45),
    'tank': mat('tank', '#1e2022', 0.45),
    'awningStripe': mat('awningStripe', '#e2dccb', 0.7),
    'belt': mat('belt', '#2f3236', 0.6),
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
W, D = 64.0, 44.0  # block size (x, y)
DECK_Z = 6.0
TRACK_Y = 2.6
RAIL_Z = DECK_Z + 0.95     # top of the rails
PLAT_Z = RAIL_Z + 0.7      # the platform, level with the train's floor
STATION_X = -6.0
PLAT_X = (STATION_X - 18.0, STATION_X + 18.0)
PLAT_Y = (TRACK_Y + 1.14, TRACK_Y + 6.4)


def build_base(yard=True):
    """The ground: a stone quay round a block of lawn, with paved sidewalks."""
    p = Parts('ground', M)
    p.span(-W / 2 - 1, W / 2 + 1, -D / 2 - 1, D / 2 + 1, -2.4, -0.06, 'quay')
    p.span(-W / 2 - 1.1, W / 2 + 1.1, -D / 2 - 1.1, -D / 2 - 0.1, -0.2, 0.34, 'quayCap', 0.05)
    p.span(-W / 2, W / 2, -D / 2, D / 2, 0.0, 0.3, 'grass')
    p.span(-W / 2, W / 2, -15.65, -11.6, 0.3, 0.42, 'pave')
    p.span(-W / 2, W / 2, -3.4, 5.9, 0.3, 0.42, 'pave')   # paved right under the viaduct
    if yard:
        p.span(4.5, 29.5, 6.5, 21.5, 0.3, 0.4, 'pave')
    for k in range(32):  # railing along the quay
        x = -W / 2 + 1 + k * 2
        p.bar((x, -D / 2 - 0.55, 0.34), (x, -D / 2 - 0.55, 1.05), 0.07, 'steelDark')
    for z in (0.72, 1.05):
        p.bar((-W / 2, -D / 2 - 0.55, z), (W / 2, -D / 2 - 0.55, z), 0.06, 'steelDark')
    return [p.build()]


def build_road():
    p = Parts('road', M)
    p.span(-W / 2, W / 2, -11.5, -3.5, 0.28, 0.42, 'asphalt')
    z0, z1 = 0.42, 0.427
    for i in range(16):
        x = -W / 2 + 2 + i * 4
        if not -11.5 < x < -2.5:
            p.span(x - 1, x + 1, -7.56, -7.44, z0, z1, 'lineWhite')
    for y in (-11.05, -3.95):
        p.span(-W / 2, W / 2, y - 0.05, y + 0.05, z0, z1, 'lineWhite')
    for i in range(8):  # zebra crossing in line with the welcome plaza, with stop lines
        x = -10.15 + i * 0.9
        p.span(x, x + 0.45, -10.9, -4.1, z0, z1, 'lineWhite')
    p.span(-11.4, -11.15, -7.4, -4.1, z0, z1, 'lineWhite')
    p.span(-2.6, -2.35, -10.9, -7.6, z0, z1, 'lineWhite')
    for y in (-11.6, -3.4):  # kerbs, in lengths
        for i in range(32):
            x = -W / 2 + i * 2
            p.span(x + 0.012, x + 1.988, y - 0.13, y + 0.13, 0.28, 0.5, 'concrete', 0.03)
    for y in (-12.35, -2.9):  # tactile paving
        p.span(-W / 2, W / 2, y - 0.17, y + 0.17, 0.42, 0.432, 'tactile')
    for x in (-29, -15, 13, 25):  # gully grates
        for k in range(6):
            p.span(x + k * 0.11, x + k * 0.11 + 0.05, -11.42, -11.12, z0, z1 + 0.004, 'steelDark')
    for x in (-12.6, -11.7, -2.0, -1.1):  # bollards by the crossing
        for y in (-12.0, -3.05):
            p.cyl(0.085, 0.75, (x, y, 0.8), 'steelDark', 12)
            p.cyl(0.088, 0.07, (x, y, 1.08), 'lineWhite', 12)
    return [p.build()]


# The viaduct's cross-section, (y from the track's middle, height): a concrete box girder with wings
GIRDER = [(-1.25, 4.72), (1.25, 4.72), (1.75, 5.85), (3.0, 6.18), (3.0, 6.45), (-3.0, 6.45), (-3.0, 6.18), (-1.75, 5.85)]


def pier(p, x, y=TRACK_Y):
    """A round column that flares into a crosshead under the girder."""
    p.cyl(1.15, 0.35, (x, y, 0.55), 'concreteDark', 32)
    p.cyl(0.74, 3.0, (x, y, 2.1), 'concrete', 32)
    rows = []
    for t in (0, 0.25, 0.5, 0.75, 1.0):
        k = t * t * (3 - 2 * t)
        z = 3.6 + t * 0.62
        rows.append([(x + 0.74 * math.cos(a) * (1 - 0.06 * k), y + (0.74 + 1.0 * k) * math.sin(a), z) for a in (i * math.tau / 32 for i in range(32))])
    p.grid(rows, 'concrete', closed=True, flip=False)
    p.cyl(0.74, 0.02, (x, y, 4.2), 'concrete', 32)
    p.box((1.42, 3.5, 0.3), (x, y, 4.36), 'concrete', 0.06)
    for e in (-0.85, 0.85):
        p.box((0.5, 0.42, 0.2), (x, y + e, 4.6), 'rubber', 0.02)       # bearings
    p.cyl(0.055, 5.0, (x + 0.6, y - 0.62, 2.9), 'steel', 8)             # drainpipe


def build_viaduct():
    p = Parts('viaduct', M)
    x0, x1 = -W / 2, W / 2
    joints = [-32.0, -28.0, -14.0, 0.0, 14.0, 28.0, 32.0]
    for a, b in zip(joints, joints[1:]):  # spans between the piers, with open joints
        p.sweep(GIRDER, a + (0.03 if a > x0 else 0), b - (0.03 if b < x1 else 0), 'concrete', y=TRACK_Y, caps=True)
    for x in (-28, -14, 0, 14, 28):
        pier(p, x)
    for y, inner in ((TRACK_Y - 2.85, 1), (TRACK_Y + 2.85, -1)):  # parapets in panels
        n = 18
        for i in range(n):
            a, b = x0 + i * W / n, x0 + (i + 1) * W / n
            if inner < 0 and PLAT_X[0] - 1 < (a + b) / 2 < PLAT_X[1] + 1:
                continue  # the platform stands here
            p.span(a + 0.012, b - 0.012, y - 0.13, y + 0.13, 6.45, 7.18, 'concreteDark', 0.025)
            p.span(a + 0.3, b - 0.3, y - inner * 0.13 - 0.012, y - inner * 0.13 + 0.012, 6.62, 7.02, 'concrete')
            p.bar((a + 0.1, y, 7.18), (a + 0.1, y, 7.46), 0.05, 'steel', 6)
        if inner > 0:
            p.span(x0, x1, y - 0.17, y + 0.17, 7.18, 7.24, 'concrete')
            p.bar((x0, y, 7.46), (x1, y, 7.46), 0.06, 'steel', 6)
    p.span(x0, x1, TRACK_Y - 2.55, TRACK_Y - 2.05, 6.45, 6.6, 'concreteDark')  # cable duct
    p.span(x0, x1, TRACK_Y - 1.5, TRACK_Y + 1.5, 6.4, 6.66, 'gravel')
    for i in range(int(W / 0.8)):  # concrete sleepers with their clips
        x = x0 + 0.4 + i * 0.8
        p.box((0.3, 2.3, 0.16), (x, TRACK_Y, 6.69), 'concreteSleeper', 0.03)
        for r in (-0.72, 0.72):
            p.box((0.16, 0.34, 0.03), (x, TRACK_Y + r, 6.785), 'steelDark')
    for r in (-0.72, 0.72):  # rails with a foot, a web and a worn head
        y = TRACK_Y + r
        p.span(x0, x1, y - 0.1, y + 0.1, 6.78, 6.81, 'railSide')
        p.span(x0, x1, y - 0.02, y + 0.02, 6.81, 6.89, 'railSide')
        p.span(x0, x1, y - 0.05, y + 0.05, 6.89, 6.945, 'railSide')
        p.span(x0, x1, y - 0.04, y + 0.04, 6.945, RAIL_Z, 'rail')
    # overhead line: masts, a cantilever each, the contact wire and the wire that carries it
    wire, carry = RAIL_Z + 3.66, RAIL_Z + 4.5
    masts = (-28, -13, 1, 15, 28)
    for x in masts:
        on_platform = PLAT_X[0] < x < PLAT_X[1]
        y = TRACK_Y + 2.72
        if on_platform:
            continue
        p.box((0.2, 0.2, 5.0), (x, y, 6.45 + 2.5), 'steel', 0.02)
        p.box((0.42, 0.42, 0.08), (x, y, 6.5), 'steelDark')
        p.bar((x, y, carry), (x, TRACK_Y, carry), 0.07, 'steel', 6)
        p.bar((x, y, wire + 0.25), (x, TRACK_Y - 0.3, wire + 0.18), 0.06, 'steel', 6)
        p.bar((x, y, wire + 0.25), (x, TRACK_Y + 0.4, carry), 0.05, 'steel', 6)
        p.cyl(0.06, 0.24, (x, y - 0.25, carry), 'insulator', 10, rot=(90, 0, 0))
        p.cyl(0.06, 0.24, (x, y - 0.25, wire + 0.24), 'insulator', 10, rot=(90, 0, 0))
    p.bar((x0, TRACK_Y, wire), (x1, TRACK_Y, wire), 0.026, 'steelDark')
    p.bar((x0, TRACK_Y, carry), (x1, TRACK_Y, carry), 0.026, 'steelDark')
    for i in range(32):
        x = x0 + 1 + i * 2
        p.bar((x, TRACK_Y, wire), (x, TRACK_Y, carry), 0.014, 'steelDark')
    return [p.build()]


def station_signs(no, name, colour='teal'):
    """The station's name on the canopy, on the platform and over the concourse."""
    p = Parts('signs', M)
    objs = []
    accent = M[colour]
    zc = PLAT_Z + 4.55
    p.box((9.6, 0.22, 1.15), (STATION_X, PLAT_Y[0] + 0.25, zc), 'signDark', 0.04)
    p.box((9.6, 0.24, 0.1), (STATION_X, PLAT_Y[0] + 0.25, zc - 0.55), accent)
    for x in (-3.6, 3.6):
        p.box((0.12, 0.5, 0.9), (STATION_X + x, PLAT_Y[0] + 0.5, zc - 0.5), 'steelDark')
    objs.append(text(f'{no}   {name}', (STATION_X, PLAT_Y[0] + 0.13, zc + 0.05), 0.78, M['signText'], extrude=0.012, name='roof_sign_text'))
    for x in (STATION_X - 11, STATION_X + 11):  # hanging name boards on the platform
        for e in (-1.2, 1.2):
            p.bar((x + e, PLAT_Y[0] + 1.6, PLAT_Z + 2.7), (x + e, PLAT_Y[0] + 1.6, PLAT_Z + 3.3), 0.04, 'steel', 6)
        p.box((3.2, 0.14, 0.6), (x, PLAT_Y[0] + 1.6, PLAT_Z + 2.45), 'signDark', 0.03)
        p.box((3.2, 0.15, 0.06), (x, PLAT_Y[0] + 1.6, PLAT_Z + 2.17), accent)
        objs.append(text(name, (x, PLAT_Y[0] + 1.52, PLAT_Z + 2.47), 0.34, M['signText'], extrude=0.006, name='sign_text'))
    return [p.build()] + objs


def station_canopy(style='tilt', roof='sun', fascia='sunDeep', tower='roofTeal'):
    """The platform roof: steel ribs under a white metal skin. style 'vault' is one curve, 'gable' a pitched
    roof, 'tilt' a butterfly. The station's own colour runs along the edge."""
    p = Parts('canopy', M)
    x0, x1 = PLAT_X[0] - 0.4, PLAT_X[1] + 0.4
    y0, y1 = PLAT_Y[0] - 0.1, PLAT_Y[1] + 0.35
    base = PLAT_Z + 3.35
    n = 18
    ys = [y0 + (y1 - y0) * i / n for i in range(n + 1)]
    shape = {
        'vault': lambda t: 1.15 * math.sin(math.pi * (0.12 + 0.76 * t)) - 0.4,
        'gable': lambda t: 0.95 * (1 - abs(2 * t - 1)),
        'tilt': lambda t: 0.75 * (abs(t - 0.62) / 0.62) ** 1.15,
    }[style]
    top = [(y, base + shape(i / n) + 0.1) for i, y in enumerate(ys)]
    under = [(y, z - 0.1) for y, z in top]
    p.grid([[(x, y, z) for y, z in reversed(top)] for x in (x0, x1)], 'canopyMetal', smooth=style == 'vault')
    p.grid([[(x, y, z) for y, z in under] for x in (x0, x1)], 'canopyUnder', smooth=style == 'vault')
    for k in range(37):  # standing seams
        x = x0 + (x1 - x0) * k / 36
        for (ya, za), (yb, zb) in zip(top[::3], top[3::3]):
            p.bar((x, ya, za + 0.015), (x, yb, zb + 0.015), 0.045, 'canopyMetal')
    for y, z in (top[0], top[-1]):
        p.span(x0 - 0.02, x1 + 0.02, y - 0.05, y + 0.05, z - 0.26, z + 0.06, M[fascia] if y == top[0][0] else 'steelDark')
    for x in (x0, x1):
        for (ya, za), (yb, zb) in zip(top[::2], top[2::2]):
            p.bar((x, ya, za - 0.1), (x, yb, zb - 0.1), 0.2, 'steelDark')
    cy = PLAT_Y[0] + 3.35
    for k in range(9):  # a column and a pair of arms every 4.4 units
        x = PLAT_X[0] + 0.9 + k * (PLAT_X[1] - PLAT_X[0] - 1.8) / 8
        p.cyl(0.11, 3.0, (x, cy, PLAT_Z + 1.5), 'steelDark', 16)
        p.cyl(0.2, 0.08, (x, cy, PLAT_Z + 0.04), 'steel', 16)
        for (ya, za), (yb, zb) in zip(under[::2], under[2::2]):
            p.bar((x, ya, za - 0.05), (x, yb, zb - 0.05), 0.13, 'steelDark')
        for i in (4, 13):
            p.bar((x, cy, PLAT_Z + 2.5), (x, under[i][0], under[i][1] - 0.08), 0.09, 'steelDark', 6)
    for i in (3, 11):  # light lines under the roof
        y, z = under[i]
        for k in range(12):
            a = x0 + 0.9 + k * (x1 - x0 - 1.4) / 12
            p.span(a, a + 2.4, y - 0.06, y + 0.06, z - 0.16, z - 0.12, 'ledWarm')
    return [p.build()]


def glass_front(p, x0, x1, y, z0, z1, step, m='glassLit', frame='steelDark', s=-1):
    """A glazed wall facing -y (s=-1) or +y: panes between slim posts, each pane its own."""
    n = max(1, round((x1 - x0) / step))
    w = (x1 - x0) / n
    for i in range(n):
        a, b = x0 + i * w + 0.03, x0 + (i + 1) * w - 0.03
        q = [(a, y, z0), (b, y, z0), (b, y, z1), (a, y, z1)]
        p.quad(*(q if s < 0 else q[::-1]), m)
    for i in range(n + 1):
        x = x0 + i * w
        p.span(x - 0.035, x + 0.035, y - 0.08, y + 0.06, z0, z1, frame)
    for z in (z0, z1):
        p.span(x0, x1, y - 0.09, y + 0.06, z - 0.05, z + 0.05, frame)


def build_station(signs=('02', 'AKRIVIA', 'teal'), canopy=True):
    """A platform level with the train, a glazed concourse slung under the viaduct, and a glass hall with
    stairs and escalators down to the street."""
    p = Parts('station', M)
    (px0, px1), (py0, py1) = PLAT_X, PLAT_Y
    # platform: slab, nosing, tactile strip, granite floor
    p.span(px0, px1, py0, py1, 6.45, PLAT_Z - 0.06, 'concrete')
    p.span(px0, px1, py0 - 0.05, py0 + 0.3, PLAT_Z - 0.1, PLAT_Z, 'concreteDark', 0.02)
    p.span(px0, px1, py0 + 0.3, py1, PLAT_Z - 0.06, PLAT_Z, 'granite')
    p.span(px0, px1, py0 + 0.42, py0 + 0.8, PLAT_Z, PLAT_Z + 0.012, 'tactile')
    # its glass back wall, with advertising light boxes between the panes
    glass_front(p, px0, px1, py1 - 0.12, PLAT_Z + 0.5, PLAT_Z + 2.7, 2.0, 'glassClear')
    p.span(px0, px1, py1 - 0.2, py1, PLAT_Z, PLAT_Z + 0.5, 'granite')
    for x in (px0, px1):
        p.span(x - 0.05, x + 0.05, py0 + 1.0, py1, PLAT_Z, PLAT_Z + 1.1, 'glassClear')
        p.bar((x, py0 + 1.0, PLAT_Z + 1.12), (x, py1, PLAT_Z + 1.12), 0.07, 'steel', 6)
    for x in (px0 + 7, px0 + 14.5, px0 + 21.5, px0 + 29):  # seats, in rows of four
        for k in range(4):
            sx = x + k * 0.52 - 0.8
            p.box((0.46, 0.44, 0.05), (sx, py1 - 0.75, PLAT_Z + 0.46), 'steel', 0.02)
            p.box((0.46, 0.05, 0.42), (sx, py1 - 0.52, PLAT_Z + 0.72), 'steel', 0.02, rot=(-10, 0, 0))
        p.span(x - 1.05, x + 1.05, py1 - 0.8, py1 - 0.7, PLAT_Z + 0.36, PLAT_Z + 0.42, 'steelDark')
        for e in (-0.8, 0.8):
            p.span(x + e - 0.03, x + e + 0.03, py1 - 0.95, py1 - 0.55, PLAT_Z, PLAT_Z + 0.38, 'steelDark')
    for x in (px0 + 3.5, px0 + 18, px0 + 32.5):  # information pillars
        p.box((0.95, 0.24, 2.05), (x, py1 - 1.5, PLAT_Z + 1.03), 'signDark', 0.03)
        p.box((0.78, 0.02, 1.2), (x, py1 - 1.63, PLAT_Z + 1.35), 'screenLit')
    for x in (-22, -12, 0, 10):  # what carries the platform behind the girder
        p.cyl(0.42, 5.9, (x, py1 - 0.8, 3.4), 'concrete', 24)
        p.box((1.0, 3.2, 0.5), (x, py1 - 1.9, 6.2), 'concrete', 0.06)
    # concourse under the tracks
    cx0, cx1, cy0, cy1 = -23.0, 11.0, -0.5, py1 - 0.2
    p.span(cx0, cx1, cy0 - 0.12, cy1, 3.0, 3.26, 'concrete')
    p.span(cx0, cx1, cy0 - 0.02, cy0 + 0.25, 5.25, 6.2, 'claddingDark')
    p.span(cx0, cx1, cy1 - 0.2, cy1, 3.26, 6.2, 'claddingDark')
    for x in (cx0, cx1):
        p.span(x - 0.06, x + 0.06, cy0, cy1, 3.26, 6.2, 'claddingDark')
    glass_front(p, cx0, cx1, cy0, 3.3, 5.22, 1.7, 'glassLit')
    p.span(cx0 - 0.1, cx1 + 0.1, cy0 - 0.5, cy0, 5.28, 5.38, 'steelDark')               # brow, with a light line
    p.span(cx0 + 0.2, cx1 - 0.2, cy0 - 0.34, cy0 - 0.26, 5.25, 5.28, 'ledWarm')
    for k in range(12):  # downlights over the sidewalk
        p.cyl(0.13, 0.03, (cx0 + 1.6 + k * 2.8, 1.2, 2.985), 'ledWarm', 14)
    # stair hall: posts, roof, glass, a flight of steps between two escalators
    hx0, hx1, hy0, hy1, top = 5.4, 14.2, -3.55, -0.62, 6.0
    for x in (hx0, 8.3, 11.2, hx1):
        for y in (hy0, hy1):
            p.span(x - 0.07, x + 0.07, y - 0.07, y + 0.07, 0.42, top, 'steelDark')
        p.span(x - 0.06, x + 0.06, hy0, hy1, top - 0.22, top, 'steelDark')
    p.span(hx0 - 0.4, hx1 + 0.9, hy0 - 0.35, hy1 + 0.1, top, top + 0.12, 'canopyMetal')
    p.span(hx0 - 0.42, hx1 + 0.92, hy0 - 0.37, hy0 - 0.3, top - 0.12, top + 0.16, 'steelDark')
    p.span(hx1 + 0.86, hx1 + 0.93, hy0 - 0.37, hy1 + 0.1, top - 0.12, top + 0.16, 'steelDark')
    for y in (hy0 + 0.6, hy1 - 0.6):
        p.span(hx0 + 0.3, hx1 + 0.5, y - 0.05, y + 0.05, top - 0.04, top - 0.01, 'ledWarm')
    glass_front(p, hx0, hx1, hy0, 0.7, top - 0.15, 1.46, 'glassClear')
    p.span(hx0, hx1, hy0 - 0.1, hy0 + 0.1, 0.42, 0.7, 'granite')
    p.span(hx0 - 0.03, hx0 + 0.03, hy0, hy1, 0.7, top - 0.15, 'glassClear')
    lo, hi, xa, xb = 0.42, 3.26, 13.0, 8.3
    p.span(hx0, xb, hy0 + 0.1, hy1, hi - 0.22, hi, 'granite')                        # landing
    n = 15
    for i in range(n):  # stairs
        a = xa + (xb - xa) * i / n
        z = lo + (hi - lo) * (i + 1) / n
        p.span(a, a + (xb - xa) / n, -2.5, -1.65, z - 0.32, z, 'granite')
    for y in (-3.0, -1.12):  # escalators
        p.bar((xa + 0.5, y, lo + 0.05), (xa, y, lo + 0.1), 0.3, 'steelDark')
        for i in range(22):
            t = i / 22
            p.box((0.23, 0.62, 0.12), (xa + (xb - xa) * (t + 0.02), y, lo + (hi - lo) * t + 0.12), 'steelDark')
        for e in (-0.38, 0.38):
            a, b = (xa + 0.5, y + e, lo + 0.1), (xb - 0.4, y + e, hi)
            q = [(xa, y + e, lo + 0.1), (xb, y + e, hi + 0.05), (xb, y + e, hi + 0.8), (xa, y + e, lo + 0.85)]
            p.quad(*q, 'glassClear')
            p.bar((xa, y + e, lo + 0.88), (xb, y + e, hi + 0.83), 0.08, 'rubber', 6)
            p.bar((xa, y + e, lo + 0.02), (xb, y + e, hi - 0.02), 0.2, 'steel')
    objs = []
    # the entrance sign on the hall's street side, and the M totem on the sidewalk
    p.box((3.4, 0.16, 0.72), (hx0 + 5.9, hy0 - 0.42, top + 0.5), 'signDark', 0.03)
    objs.append(text('METRO', (hx0 + 6.25, hy0 - 0.51, top + 0.5), 0.5, M['signText'], extrude=0.01, name='entrance_text'))
    p.cyl(0.25, 0.03, (hx0 + 4.75, hy0 - 0.51, top + 0.5), 'signRed', 28, rot=(90, 0, 0))
    objs.append(text('M', (hx0 + 4.75, hy0 - 0.53, top + 0.5), 0.34, M['signText'], extrude=0.008, name='entrance_m'))
    tx, ty = 5.3, -12.75
    p.box((0.7, 0.2, 4.4), (tx, ty, 2.6), 'signDark', 0.04)
    p.box((0.72, 0.21, 0.08), (tx, ty, 3.75), 'steel')
    p.cyl(0.29, 0.03, (tx, ty - 0.105, 4.32), 'signRed', 32, rot=(90, 0, 0))
    objs.append(text('M', (tx, ty - 0.125, 4.32), 0.38, M['signText'], extrude=0.008, name='totem_m'))
    objs.append(text('METRO', (tx, ty - 0.11, 3.42), 0.17, M['signText'], extrude=0.006, name='totem_text'))
    p.box((0.5, 0.02, 1.5), (tx, ty - 0.105, 2.35), 'screenLit')
    objs = [p.build()] + objs
    if canopy:
        objs += station_canopy()
    if signs:
        objs += station_signs(*signs)
    return objs


def build_train():
    """Three cars, each its own group (Car0 at the back, Car2 leading), so the page can steer every car
    around a curve on its own. Each car's group sits at the car's centre on the track. See train.py."""
    import train
    cars = {}
    for i in range(3):
        x = STATION_X + (i - 1) * (train.LEN + train.GAP)
        objs = train.car(M, i, i == 2, i == 0, text)
        for o in objs:
            o.location = o.location + Vector((x, TRACK_Y, RAIL_Z))
        cars[f'Car{i}'] = (objs, (x, TRACK_Y, 0.0))
    bpy.context.view_layer.update()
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


STYLES = ('homes', 'office', 'brick')
FH, GF = 1.95, 2.9  # storey heights


def apartment(x, y, w, d, floors, wall, accent, shop, fire_escape=False, style=None):
    """A city building, shops at street level. 'homes' has stacked balconies, 'office' a curtain wall between
    fins, 'brick' punched windows under a cornice. The style follows from the shop's name unless given."""
    r = random.Random(shop)
    style = style or STYLES[sum(map(ord, shop)) % 3]
    floors = round(floors * 1.55) + 1
    p = Parts('building', M)
    z0 = 0.3
    H = GF + floors * FH
    top = z0 + H
    skin = {'homes': wall, 'office': 'claddingDark', 'brick': 'brick' if r.random() < 0.6 else 'facadeTile'}[style]
    trim = {'homes': 'frame', 'office': 'steelDark', 'brick': 'concrete'}[style]
    p.span(x - w / 2, x + w / 2, y - d / 2, y + d / 2, z0 + GF, top, skin)
    p.span(x - w / 2 + 0.05, x + w / 2 - 0.05, y - d / 2 + 0.28, y + d / 2, z0, z0 + GF, 'claddingDark')

    sides = {'front': (0, -1), 'back': (0, 1), 'left': (-1, 0), 'right': (1, 0)}
    for face, (nx, ny) in sides.items():
        L, half = (w, d / 2) if ny else (d, w / 2)
        ax, ay = abs(ny), abs(nx)

        def at(u, n, z, su, sn, sz, m, c=0.0):
            """A box on this face: u along it, n out from it."""
            loc = (x + ax * u + nx * (half + n), y + ay * u + ny * (half + n), z)
            p.box((su, sn, sz) if ny else (sn, su, sz), loc, m, c)

        def pane(u, n, z, su, sz, m='window'):
            a, b = u - su / 2, u + su / 2
            q = [(x + ax * k + nx * (half + n), y + ay * k + ny * (half + n), zz) for k, zz in ((a, z - sz / 2), (b, z - sz / 2), (b, z + sz / 2), (a, z + sz / 2))]
            p.quad(*(q if face in ('front', 'right') else q[::-1]), m)

        pitch = {'homes': 1.75, 'office': 1.3, 'brick': 1.55}[style]
        cols = max(2, round((L - 0.3) / pitch))
        sp = L / cols
        for f in range(floors):
            zb = z0 + GF + f * FH
            zc = zb + FH / 2 + 0.05
            if style == 'office':
                at(0, 0.03, zb + 0.16, L, 0.06, 0.42, 'spandrel')
                if f % 3 == 2:
                    at(0, 0.2, zb + 0.02, L + 0.3, 0.42, 0.06, trim)
            elif style == 'brick':
                at(0, 0.03, zb, L + 0.06, 0.08, 0.1, trim)
            else:
                at(0, 0.02, zb, L + 0.04, 0.05, 0.14, 'concreteDark')
            for c in range(cols):
                u = -L / 2 + sp * (c + 0.5)
                if style == 'office':
                    pane(u, 0.045, zb + 0.37 + (FH - 0.37) / 2, sp - 0.07, FH - 0.44)
                    continue
                balcony = style == 'homes' and face in ('front', 'back') and c % 3 != 1
                ww, wh = (sp * 0.72, 1.5) if balcony else (0.95, 1.25) if style == 'homes' else (0.86, 1.32)
                zz = zb + 0.12 + wh / 2 if balcony else zc
                pane(u, 0.012, zz, ww, wh)
                for e in (-1, 1):
                    at(u + e * (ww / 2 + 0.035), 0.04, zz, 0.07, 0.1, wh + 0.14, trim)
                    at(u, 0.04, zz + e * (wh / 2 + 0.035), ww, 0.1, 0.07, trim)
                at(u + (0 if balcony else ww * 0.17), 0.03, zz, 0.04, 0.05, wh, trim)
                if style == 'brick':
                    at(u, 0.08, zz - wh / 2 - 0.1, ww + 0.26, 0.2, 0.08, 'concrete')
                    at(u, 0.05, zz + wh / 2 + 0.16, ww + 0.26, 0.1, 0.2, 'concrete')
                if balcony:
                    bw = sp * 0.96
                    at(u, 0.46, zb + 0.06, bw, 0.92, 0.12, 'concrete')
                    at(u, 0.89, zb + 0.46, bw, 0.025, 0.66, 'balconyGlass')
                    at(u, 0.89, zb + 0.82, bw, 0.05, 0.04, 'steelDark')
                    for e in (-1, 1):
                        at(u + e * bw / 2, 0.46, zb + 0.46, 0.025, 0.9, 0.66, 'balconyGlass')
                    if r.random() < 0.4:  # somebody's plants
                        at(u + r.uniform(-0.4, 0.4), 0.7, zb + 0.24, 0.34, 0.2, 0.22, 'soil')
                        at(u + r.uniform(-0.3, 0.3), 0.7, zb + 0.46, 0.42, 0.28, 0.3, 'leaf2', 0.1)
                elif face in ('left', 'right') and style != 'brick' and r.random() < 0.22:
                    px, py = x + nx * (half + 0.2) + ax * u, y + ny * (half + 0.2) + ay * u
                    p_ac.append(place('exterior_aircon_unit', (px, py, zb + 0.02), {'left': -90, 'right': 90}[face], s=0.85, max_polys=500))
        if style == 'office':
            for c in range(cols + 1):
                at(-L / 2 + sp * c, 0.1, z0 + GF + (H - GF) / 2, 0.06, 0.2, H - GF, 'steelDark')
        elif style == 'homes':
            at(L / 2 - 0.14, 0.05, z0 + GF + (H - GF) / 2, 0.24, 0.08, H - GF, 'facadeTile')
        if face in ('left', 'right'):
            at(L / 2 - 0.35, 0.07, z0 + H / 2, 0.09, 0.09, H, 'steel')  # a rainwater pipe

    # roof: parapet, stair and lift room, tanks, machines and masts
    for sx, sy, lx, ly in ((0, -d / 2, w + 0.16, 0.16), (0, d / 2, w + 0.16, 0.16), (-w / 2, 0, 0.16, d + 0.16), (w / 2, 0, 0.16, d + 0.16)):
        p.box((lx, ly, 0.75), (x + sx, y + sy, top + 0.3), trim if style != 'homes' else skin)
        p.box((lx + 0.1, ly + 0.1, 0.07), (x + sx, y + sy, top + 0.7), trim)
    if style == 'brick':
        p.box((w + 0.5, d + 0.5, 0.18), (x, y, top - 0.05), 'concrete', 0.05)
    p.span(x - w / 2, x + w / 2, y - d / 2, y + d / 2, top, top + 0.04, 'roofFelt')
    rx, ry = x + w / 2 - 1.5, y + d / 2 - 1.3
    p.box((2.1, 1.8, 1.7), (rx, ry, top + 0.85), skin)
    p.box((2.3, 2.0, 0.1), (rx, ry, top + 1.74), trim)
    if style == 'office':
        for k in range(int(w * 0.5 / 0.16)):  # a louvred screen round the plant
            p.box((0.05, d * 0.55, 1.2), (x - w / 2 + 0.5 + k * 0.16, y, top + 0.62), 'steel')
        p.cyl(0.05, 4.6, (rx, ry, top + 4.0), 'steel', 8)
        p.cyl(0.07, 0.12, (rx, ry, top + 6.35), 'tailLight', 8)
    else:
        for k in range(2):
            tx = x - w / 4 + (k - 0.5) * 1.05
            p.box((0.9, 0.9, 0.5), (tx, y + 0.7, top + 0.28), 'steelDark')
            p.cyl(0.42, 0.95, (tx, y + 0.7, top + 1.0), 'tank', 20)
            p.cyl(0.42, 0.14, (tx, y + 0.7, top + 1.54), 'tank', 20, r2=0.2)
        for k in range(3):
            p.box((1.0, 0.62, 0.03), (x - w / 2 + 1.1 + k * 1.1, y - d / 2 + 1.1, top + 0.42), 'solar', rot=(24, 0, 0))
        p.cyl(0.03, 2.4, (x + w / 4, y, top + 1.2), 'steel', 6)
        for k in range(4):
            p.bar((x + w / 4 - 0.35, y, top + 1.7 + k * 0.18), (x + w / 4 + 0.35, y, top + 1.7 + k * 0.18), 0.02, 'steel')
    for k in range(2):
        p.box((0.8, 0.7, 0.6), (x + 0.2 + k * 1.0, y - d / 2 + 2.2, top + 0.35), 'doorGrey', 0.04)
        p.cyl(0.25, 0.03, (x + 0.2 + k * 1.0, y - d / 2 + 2.2, top + 0.67), 'steelDark', 16)

    # street level: glazed shopfronts between piers, a lit fascia, slim awnings
    fy = y - d / 2
    n = max(1, round(w / 3))
    sw = w / n
    for i in range(n):
        a, b = x - w / 2 + sw * i, x - w / 2 + sw * (i + 1)
        shut = i == n - 1 and n > 1 and r.random() < 0.4
        if shut:
            for k in range(12):
                p.box((sw - 0.4, 0.04, 0.14), ((a + b) / 2, fy + 0.2, z0 + 0.25 + k * 0.155), 'steel', 0.015)
        else:
            glass_front(p, a + 0.2, b - 0.2, fy + 0.2, z0 + 0.32, z0 + 2.05, (sw - 0.4) / 2, 'glassLit')
            p.span(a + 0.2, b - 0.2, fy + 0.12, fy + 0.3, z0, z0 + 0.32, 'granite')
        p.span(a - 0.02 if i else a, a + 0.2, fy - 0.02, fy + 0.3, z0, z0 + GF, 'granite')
        p.span(b - 0.2, b, fy - 0.02, fy + 0.3, z0, z0 + GF, 'granite')
        if i % 2 and not shut:
            p.box((sw - 0.3, 1.0, 0.05), ((a + b) / 2, fy - 0.42, z0 + 2.12), accent, rot=(14, 0, 0))
            p.box((sw - 0.3, 0.03, 0.18), ((a + b) / 2, fy - 0.91, z0 + 1.93), accent)
    p.span(x - w / 2, x + w / 2, fy - 0.1, fy + 0.28, z0 + 2.15, z0 + GF, 'signDark')
    p.span(x - w / 2 + 0.1, x + w / 2 - 0.1, fy - 0.13, fy - 0.1, z0 + 2.2, z0 + 2.24, 'ledWarm')
    objs = [p.build(), text(shop, (x - w / 2 + sw / 2 + 0.1, fy - 0.12, z0 + 2.55), 0.36, M['signText'], extrude=0.008, name='shop_sign_text')]
    if fire_escape and style == 'brick':
        objs.append(place('modular_fire_escape', (x + w / 2 + 0.05, y, z0 + GF - 0.3), -90, s=0.9))
    objs += p_ac
    p_ac.clear()
    return objs


p_ac = []  # the air conditioners placed on the building being made


def tree(x, y, s=1.0):
    if not WEB:  # renders: a real scanned jacaranda (shared mesh, so many cost little)
        return [place('jacaranda_tree', (x, y, 0.3), random.uniform(0, 360), s=0.38 * s)]
    leaf = random.choice([M['leaf1'], M['leaf2'], M['leaf3']])
    p = Parts('trunk', M)
    fork = Vector((x + random.uniform(-0.1, 0.1) * s, y + random.uniform(-0.1, 0.1) * s, 0.3 + 1.55 * s))
    p.bar((x, y, 0.25), fork, 0.34 * s, 'trunk', 9)
    objs = []
    n = random.choice((5, 6))
    for i in range(n):  # limbs, each ending in its own clump of leaves
        a = i * math.tau / (n - 1) + random.uniform(-0.4, 0.4)
        lead = i == n - 1
        out = 0.12 if lead else random.uniform(0.62, 0.95)
        c = Vector((x + math.cos(a) * out * s, y + math.sin(a) * out * s, 0.3 + s * (random.uniform(3.3, 3.7) if lead else random.uniform(2.3, 3.0))))
        p.bar(fork, c, 0.13 * s, 'trunk', 6)
        objs.append(blob(s * random.uniform(0.62, 0.85), c, leaf))
    return [p.build()] + objs


_leaf_tex = None


def blob(r, loc, material):
    """A foliage clump: a subdivided icosphere pushed in and out by cloud noise."""
    global _leaf_tex
    if _leaf_tex is None:
        _leaf_tex = bpy.data.textures.new('leafy', 'CLOUDS')
        _leaf_tex.noise_scale = 0.28
        _leaf_tex.noise_depth = 2
    bpy.ops.mesh.primitive_ico_sphere_add(radius=r, subdivisions=3, location=loc)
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


def street_light(x, y, rz=0.0, s=1.0):
    """A modern LED street light on a tapered pole, its arm over the road (+y). All share one mesh."""
    if 'street_light' not in _assets:
        p = Parts('street_light', M)
        p.cyl(0.13, 0.5, (0, 0, 0.25), 'steelDark', 14)
        p.cyl(0.085, 5.9, (0, 0, 2.95), 'steelDark', 14, r2=0.05)
        p.bar((0, 0, 5.75), (0, 0.8, 6.12), 0.09, 'steelDark', 8)
        p.bar((0, 0.8, 6.12), (0, 1.5, 6.18), 0.08, 'steelDark', 8)
        p.box((0.3, 1.0, 0.09), (0, 1.75, 6.18), 'steelDark', 0.03)
        p.box((0.2, 0.7, 0.03), (0, 1.8, 6.125), 'streetLed')
        o = p.build()
        _assets['street_light'] = o.data
        bpy.data.objects.remove(o, do_unlink=True)
    o = bpy.data.objects.new('street_light', _assets['street_light'])
    bpy.context.scene.collection.objects.link(o)
    o.location, o.rotation_euler, o.scale = (x, y, 0.4), (0, 0, math.radians(rz)), (s, s, s)
    return o


def street_furniture():
    """The street kit every block shares: lamps, kerbside fixtures, the sidewalk tree row, hedges."""
    objs = []
    for x in (-27, -17, -7, 3, 13, 23):
        objs.append(street_light(x, -12.0))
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
        objs.append(place('shrub_04', (x, y, 0.4), random.uniform(0, 360), s=2.0, max_polys=900))
    objs.append(place('planter_box_01', (5.5, -13.9, 0.4), 0, s=1.6, max_polys=1000))
    for x in range(-29, 30, 4):
        if abs(x + 2) < 4:
            continue
        objs.append(box((3.6, 0.9, 0.85), (x, -20.3, 0.7), M['leaf3'], bevel=0.2, segs=2, name='hedge'))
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
        'station': ((-26, -46, 25), (-4, 0, 5.5), 40, None),   # what the page's camera sees
        'train': ((14, -14, 11), (1.5, 2.6, 8.2), 45, None),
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
    cam.data.dof.use_dof = False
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
