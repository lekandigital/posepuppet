#!/usr/bin/env python3
"""Refinish the three original Tidewater GLBs without re-exporting the airframes.

Usage: python3 schneider-fidelity.py ORIGINAL_ARCADE NEW_ARCADE
Requires NumPy and Pillow. See the handoff for the FlightGear donor layout.
"""
import argparse
import io
import json
import math
import struct
from copy import deepcopy
from hashlib import sha256
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

MODELS = ('m33', 'mc72', 's6b')
VEC = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}
COMPONENT = {5121: 'u1', 5123: '<u2', 5125: '<u4', 5126: '<f4'}
REVISION = 'schneider-fidelity-1'


def srgb(value):
    return np.array(list(bytes.fromhex(value.removeprefix('#'))), dtype=np.float32)


def linear(value):
    value = srgb(value) / 255
    return np.where(value <= 0.04045, value / 12.92, ((value + 0.055) / 1.055) ** 2.4).tolist()


class Asset:
    def __init__(self, source):
        glb = source.read_bytes()
        length, = struct.unpack_from('<I', glb, 12)
        self.g = json.loads(glb[20:20 + length])
        self.data = bytearray(glb[28 + length:])
        self.nodes = {node['name']: i for i, node in enumerate(self.g['nodes'])}
        self.root = self.g['scenes'][0]['nodes'][0]
        self.airframe = self.nodes['i0_ACWorld_0']

    def view(self, index):
        view = self.g['bufferViews'][index]
        start = view.get('byteOffset', 0)
        return bytes(self.data[start:start + view['byteLength']])

    def image(self, index):
        image = self.g['images'][index]
        return Image.open(io.BytesIO(self.view(image['bufferView'])))

    def accessor(self, index):
        a = self.g['accessors'][index]
        v = self.g['bufferViews'][a['bufferView']]
        count = VEC[a['type']]
        dtype = np.dtype(COMPONENT[a['componentType']])
        return np.ndarray(
            (a['count'], count), dtype, self.data,
            v.get('byteOffset', 0) + a.get('byteOffset', 0),
            (v.get('byteStride', count * dtype.itemsize), dtype.itemsize),
        ).copy()

    def append_view(self, payload, target=None):
        self.data.extend(b'\0' * (-len(self.data) % 4))
        view = {'buffer': 0, 'byteOffset': len(self.data), 'byteLength': len(payload)}
        if target:
            view['target'] = target
        index = len(self.g['bufferViews'])
        self.g['bufferViews'].append(view)
        self.data.extend(payload)
        return index

    def add_values(self, values, kind, component=5126, target=None, bounds=False):
        values = np.asarray(values, dtype=COMPONENT[component]).reshape(-1, VEC[kind])
        accessor = {
            'bufferView': self.append_view(values.tobytes(), target),
            'componentType': component, 'count': len(values), 'type': kind,
        }
        if bounds:
            accessor.update(min=values.min(axis=0).tolist(), max=values.max(axis=0).tolist())
        index = len(self.g['accessors'])
        self.g['accessors'].append(accessor)
        return index

    def add_image(self, name, image):
        output = io.BytesIO()
        image.save(output, 'PNG', compress_level=7)
        view = self.append_view(output.getvalue())
        i = len(self.g['images'])
        self.g['images'].append({'name': name, 'mimeType': 'image/png', 'bufferView': view})
        texture = len(self.g['textures'])
        self.g['textures'].append({'name': name, 'source': i, 'sampler': 0})
        return texture

    def material(self, name, color_hex, roughness, metalness, texture=None, **kwargs):
        alpha = kwargs.pop('alpha', 1)
        orm = kwargs.pop('orm', None)
        pbr = {
            'baseColorFactor': [*linear(color_hex), alpha],
            'roughnessFactor': roughness, 'metallicFactor': metalness,
        }
        if texture is not None:
            pbr['baseColorTexture'] = {'index': texture}
        if orm is not None:
            pbr['metallicRoughnessTexture'] = {'index': orm}
        index = len(self.g['materials'])
        self.g['materials'].append({'name': name, 'pbrMetallicRoughness': pbr, **kwargs})
        ext = self.g.setdefault('extensionsUsed', [])
        ext.extend(k for k in kwargs.get('extensions', {}) if k not in ext)
        return index

    def primitives(self, name):
        return self.g['meshes'][self.g['nodes'][self.nodes[name]]['mesh']]['primitives']

    def assign(self, names, material):
        for name in names:
            for p in self.primitives('i0_' + name):
                p['material'] = material

    def add_node(self, name, parent, **properties):
        index = len(self.g['nodes'])
        self.g['nodes'].append({'name': name, **properties})
        self.g['nodes'][parent].setdefault('children', []).append(index)
        self.nodes[name] = index
        return index

    def add_mesh(self, name, parent_index, positions, normals, uv, indices, material_index):
        attributes = {
            'POSITION': self.add_values(positions, 'VEC3', target=34962, bounds=True),
            'NORMAL': self.add_values(normals, 'VEC3', target=34962),
        }
        if uv is not None:
            attributes['TEXCOORD_0'] = self.add_values(uv, 'VEC2', target=34962)
        mesh = len(self.g['meshes'])
        component = 5123 if len(positions) <= 65536 else 5125
        self.g['meshes'].append({
            'name': name, 'primitives': [{
                'attributes': attributes, 'material': material_index,
                'indices': self.add_values(indices, 'SCALAR', component, 34963),
            }],
        })
        return self.add_node(name, parent_index, mesh=mesh)

    def save(self, destination):
        self.data.extend(b'\0' * (-len(self.data) % 4))
        self.g['buffers'][0]['byteLength'] = len(self.data)
        doc = json.dumps(self.g, separators=(',', ':'), ensure_ascii=False).encode()
        doc += b' ' * (-len(doc) % 4)
        payload = b''.join((
            struct.pack('<4sIIII', b'glTF', 2, 28 + len(doc) + len(self.data), len(doc), 0x4E4F534A),
            doc, struct.pack('<II', len(self.data), 0x004E4942), self.data,
        ))
        destination.write_bytes(payload)


def to_image(array):
    return Image.fromarray(np.clip(np.rint(array), 0, 255).astype(np.uint8))


def smoothstep(start, end, value):
    t = np.clip((value - start) / (end - start), 0, 1)
    return t * t * (3 - 2 * t)


def finish(rgb_array, target, lightness, strength):
    return srgb(target) * np.clip(1 + (rgb_array - lightness) * strength, .38, 1.28)[..., None]


def clearcoat(amount, roughness):
    return {'KHR_materials_clearcoat': {
        'clearcoatFactor': amount, 'clearcoatRoughnessFactor': roughness,
    }}


def material_for_coating(asset, name, texture, orm, normal, coat=.17, normal_scale=.48, **kwargs):
    if normal is not None:
        kwargs['normalTexture'] = {'index': normal, 'scale': normal_scale}
    return asset.material(name, 'ffffff', 1, 1, texture, orm=orm,
                          extensions=clearcoat(coat, .25), **kwargs)


def pack_finish(asset, roughness, metalness):
    return asset.add_image('Surface finish · G roughness / B metalness',
                           to_image(np.dstack((np.ones_like(roughness), roughness, metalness)) * 255))


def surface_samples(asset, names, size):
    """Project model-space coordinates into named islands of the original UV atlas."""
    xyz = np.full((size, size, 3), np.nan, np.float32)
    facing = np.zeros((size, size), np.float32)
    for name in names:
        for p in asset.primitives('i0_' + name):
            a = p['attributes']
            uv = asset.accessor(a['TEXCOORD_0']) * size - .5
            triangles = asset.accessor(p['indices']).reshape(-1, 3)
            positions = asset.accessor(a['POSITION'])
            normals = asset.accessor(a['NORMAL'])
            for ids in triangles:
                origin, b, c = uv[ids]
                edge_b, edge_c = b - origin, c - origin
                det = edge_b[0] * edge_c[1] - edge_b[1] * edge_c[0]
                if abs(det) < .0001:
                    continue
                lo = np.maximum(np.floor(uv[ids].min(axis=0)).astype(int), 0)
                hi = np.minimum(np.ceil(uv[ids].max(axis=0)).astype(int), size - 1)
                y, x = np.mgrid[lo[1]:hi[1] + 1, lo[0]:hi[0] + 1]
                dx, dy = x - origin[0], y - origin[1]
                u = (dx * edge_c[1] - dy * edge_c[0]) / det
                v = (edge_b[0] * dy - edge_b[1] * dx) / det
                # Half a texel of padding keeps UV seams clean through the first mip.
                valid = (u >= -.004) & (v >= -.004) & (u + v <= 1.004)
                weights = np.stack((1 - u[valid] - v[valid], u[valid], v[valid]), axis=1)
                xyz[y[valid], x[valid]] = weights @ positions[ids]
                facing[y[valid], x[valid]] = (weights @ normals[ids])[:, 2]
    return xyz, facing


def transfer_region(colors, roughness, metalness, mask, color, rough, metal):
    colors[mask] = color[mask] if np.ndim(color) == 3 else color
    roughness[mask] = rough
    metalness[mask] = metal


def mark_m33(colors, xyz, normal_z):
    """Paint upright race markings on the two outward-facing hull islands."""
    # The panel is measured in metres on the airframe, then sampled through the stock UVs.
    for text, left, right, bottom, top in (
        ('7', -2.93, -2.52, -.88, -.42),
        ('M33\n49', -3.34, -3.05, -.67, -.45),
    ):
        if text == '7':
            stencil = Image.new('L', (128, 128))
            ImageDraw.Draw(stencil).polygon([(12, 11), (118, 11), (118, 27), (54, 120),
                                           (32, 120), (93, 29), (12, 29)], fill=255)
        else:
            stencil = Image.new('L', (128, 128))
            draw = ImageDraw.Draw(stencil)
            from PIL import ImageFont
            draw.multiline_text((64, 64), text, anchor='mm', font=ImageFont.load_default(size=42),
                                spacing=0, align='center', fill=255)
        stencil = stencil.filter(ImageFilter.GaussianBlur(.7))
        x, y, _ = xyz.transpose(2, 0, 1)
        painted = (abs(normal_z) > .56) & (x >= left) & (x <= right) & (y >= bottom) & (y <= top)
        u = (x[painted] - left) / (right - left)
        # The nose points left in the port view and right in the starboard view.
        u = np.where(normal_z[painted] > 0, u, 1 - u)
        v = (top - y[painted]) / (top - bottom)
        opacity = np.asarray(stencil)[np.rint(v * 127).astype(int), np.rint(u * 127).astype(int)] / 255
        colors[painted] = colors[painted] * (1 - opacity[:, None]) + srgb('242526') * opacity[:, None]


def finish_m33(asset):
    original = np.array(asset.image(0).convert('RGB'), dtype=np.float32)
    colors = original.copy()
    size = len(original)
    red = original[..., 0]
    roughness = np.full((size, size), .43, dtype=np.float32)
    metalness = np.full_like(roughness, .07)
    # Red is the converter's Porco Rosso-inspired livery, with painted-in rivets and lighting.
    red_paint = (red > original[..., 1] * 1.45) & (red > original[..., 2] * 1.4)
    blue = finish(red, '96b6cf', 175, .0019)
    silver = finish(red, 'b6bbbd', 178, .0016)
    transfer_region(colors, roughness, metalness, red_paint, blue, .34, .04)
    hull, hull_normal = surface_samples(asset, ['fuselage'], size)
    mark_m33(colors, hull, hull_normal)

    wing, _ = surface_samples(asset, ['ailes', 'aileronG', 'aileronD'], size)
    wing_mask = np.isfinite(wing[..., 0]) & (abs(wing[..., 2]) >= .71)
    transfer_region(colors, roughness, metalness, wing_mask, silver, .43, .24)

    lower, _ = surface_samples(asset, ['dessous'], size)
    lower_mask = np.isfinite(lower[..., 0])
    dark_bottom = finish(original[..., 0], '353638', 173, .003)
    transfer_region(colors, roughness, metalness, lower_mask, dark_bottom, .36, .02)

    nacelle, _ = surface_samples(asset, ['moteur', 'structure', 'divers', 'dynamo', 'tourvitres'], size)
    transfer_region(colors, roughness, metalness, np.isfinite(nacelle[..., 0]), silver, .31, .55)

    tail, _ = surface_samples(asset, ['ailes2', 'profondeurG', 'profondeurD'], size)
    x = tail[..., 0]
    for mask, color in ((x < 3.25, '39764d'), ((x >= 3.25) & (x < 3.6), 'e3e0d3'),
                        (x >= 3.6, 'aa292b')):
        transfer_region(colors, roughness, metalness, mask, finish(red, color, 175, .0017), .47, .03)
    vertical, _ = surface_samples(asset, ['direction'], size)
    transfer_region(colors, roughness, metalness, np.isfinite(vertical[..., 0]) & red_paint,
                    finish(red, 'af282a', 175, .002), .45, .03)

    albedo = asset.add_image('Baltimore 1925 · MM49 race no. 7', to_image(colors))
    orm = pack_finish(asset, roughness, metalness)

    # Very low rib relief on the outer silver-dope panels, in the span direction.
    span = np.nan_to_num(wing[..., 2])
    rib = (0.5 + 0.5 * np.cos(2 * np.pi * span / .238)) ** 16
    height = np.where(wing_mask, rib * .42, 0)
    dy, dx = np.gradient(height)
    data = np.dstack((-dx, dy, np.ones_like(dx)))
    data /= np.linalg.norm(data, axis=2, keepdims=True)
    normal = asset.add_image('Silver-dope wing rib relief', to_image((data + 1) * 127.5))
    coating = material_for_coating(asset, 'Duck-egg paint, silver dope and tricolour', albedo, orm,
                                   normal, coat=.12, normal_scale=.28)
    hull_mat = material_for_coating(asset, 'M.33 open flying-boat shell', albedo, orm, None,
                                    coat=.20, doubleSided=True)
    metal = asset.material('Brushed spinner and dynamo metal', 'e3e5e7', .27, .69, 0)
    prop = asset.material('Dark lacquered airscrew', '30302c', .34, .02, 0, extensions=clearcoat(.22, .24))
    hardware = asset.material('Oxidised exhaust and internal fittings', 'b4adb0', .52, .37, 0)
    blank = asset.material('Preserved alternate · disabled', '000000', .7, 0, alpha=0,
                           alphaMode='MASK', alphaCutoff=.5)
    asset.assign(['ailes', 'ailes.002', 'ailes2', 'aileronG', 'aileronD', 'profondeurG', 'profondeurD',
                  'direction', 'flotteurs', 'moteur', 'structure', 'divers', 'dynamo', 'tourvitres'], coating)
    asset.assign(['fuselage', 'dessous'], hull_mat)
    asset.assign(['bol', 'boldynamo', 'helicedynamo'], metal)
    asset.assign(['helice'], prop)
    asset.assign(['echappes', 'tour', 'trous'], hardware)
    asset.assign(['guns', 'propblur', 'propdisc'], blank)


def mark_s6b(colors):
    """Replace the converter's S1596 race number on the S1595 fuselage islands."""
    size = len(colors)
    patches = [
        ([(670, 114), (825, 102), (832, 147), (792, 205), (774, 256), (764, 332),
          (711, 337), (715, 278), (733, 227), (764, 157), (672, 161)],
         (656, 849), [(739, 185), (777, 185), (763, 314), (726, 315)]),
        ([(1288, 474), (1447, 481), (1440, 536), (1408, 577), (1380, 630),
          (1357, 701), (1300, 698), (1308, 644), (1333, 584), (1372, 527), (1286, 522)],
         (1275, 1460), [(1328, 552), (1367, 553), (1381, 679), (1345, 681)]),
    ]
    for polygon, (left, right), stripe in patches:
        mask = Image.new('L', (size, size))
        ImageDraw.Draw(mask).polygon(polygon, fill=255)
        opacity = np.asarray(mask.filter(ImageFilter.MaxFilter(11)).filter(ImageFilter.GaussianBlur(2)))[:, left:right + 1] / 255
        t = np.linspace(0, 1, right - left + 1)[None, :, None]
        background = colors[:, left:left + 1] * (1 - t) + colors[:, right:right + 1] * t
        colors[:, left:right + 1] = colors[:, left:right + 1] * (1 - opacity[..., None]) + background * opacity[..., None]
        mark = Image.new('L', (size, size))
        ImageDraw.Draw(mark).polygon(stripe, fill=255)
        paint = np.asarray(mark.filter(ImageFilter.GaussianBlur(.65)))[:, left:right + 1, None] / 255
        colors[:, left:right + 1] = colors[:, left:right + 1] * (1 - paint) + srgb('e9e7dd') * paint


def finish_racer(asset, id):
    from schneider_cockpits import source_normal
    image = asset.image(0).convert('RGB')
    source = np.array(image, dtype=np.float32)
    r, g, b = np.moveaxis(source, 2, 0)
    roughness = np.full(r.shape, .38, dtype=np.float32)
    metalness = np.full(r.shape, .11, dtype=np.float32)
    colors = source.copy()
    yy, xx = np.ogrid[:len(r), :len(r)]
    u, v = xx / len(r), yy / len(r)
    if id == 'mc72':
        # Preserve the different radiator fields painted in the source, including spacing.
        red = (r > 1.55 * g + 20) & (r > 1.6 * b + 17)
        brass = (r > g * 1.11) & (r < g * 1.56) & (g > b * 1.42) & (g > 44)
        metal = (abs(r - g) < 13) & (abs(g - b) < 12) & (g > 70)
        waterline = (v > .773) & (v < .853) & (u < .783) & metal
        transfer_region(colors, roughness, metalness, red, finish(r, 'c0211e', 214, .0022), .28, .035)
        transfer_region(colors, roughness, metalness, brass, finish(g, 'b39a58', 108, .0038), .39, .63)
        transfer_region(colors, roughness, metalness, metal, finish(g, 'c8c9c7', 152, .0043), .33, .64)
        transfer_region(colors, roughness, metalness, waterline, finish(g, 'd5d4cd', 150, .003), .42, .30)
        props = ['helice1', 'helice2']
        blades, _ = surface_samples(asset, props, len(r))
        blade = np.isfinite(blades[..., 0])
        # The atlas depicts black/yellow tips. The museum propeller faces appear plated/metallic.
        lit_blade = finish((r + g + b) / 3, 'bbb9ad', 30, .0016)
        transfer_region(colors, roughness, metalness, blade, lit_blade, .29, .68)
        hull_names = ['aile', 'aile2', 'aileronG', 'aileronD', 'direction', 'profondeur',
                      'floteurs', 'sousfloteurs', 'fuselage', 'poteau', 'cables', 'tourvitre']
        albedo_name = 'MM181 · racing red, brass radiators, Italian tricolour'
    else:
        blue = (b > r * 1.2 + 5) & (b > g * 1.10) & (g > 20)
        metal = (abs(r - g) < 18) & (abs(g - b) < 18) & (g > 73)
        metal = metal & ~((u > .71) & (u < .96) & (v > .34) & (v < .74))
        transfer_region(colors, roughness, metalness, blue, finish(b, '345689', 124, .0035), .29, .045)
        transfer_region(colors, roughness, metalness, metal, finish(g, 'b8bdc2', 167, .0043), .36, .60)
        mark_s6b(colors)
        props = ['helice']
        hull_names = ['ailes', 'aile2', 'aileronG', 'aileronD', 'derive', 'direction', 'profondeur',
                      'floteurs', 'sousfloteurs', 'fuselage', 'poteau', 'cables', 'tourvitre', 'dessusnez']
        albedo_name = 'S1595 no. 1 · Schneider blue and aluminium'
    albedo = asset.add_image(albedo_name, to_image(colors))
    orm = pack_finish(asset, roughness, metalness)
    # FlightGear and glTF use the same tangent-space convention for this PNG.
    # Keep the full original in the source archive. Match the shipping albedo
    # resolution to reduce GPU memory when all three aircraft are at the dock.
    normal_image = source_normal(id).convert('RGB').resize(image.size, Image.Resampling.BOX)
    normal = asset.add_image('FlightGear surface normal · runtime resolution', normal_image)
    airframe = material_for_coating(asset, 'Lacquer, exposed radiator metal and markings', albedo, orm,
                                    normal, normal_scale=.40)
    prop = asset.material('Polished airscrew · separate blades', 'ffffff', .29, .66, albedo)
    spinner = asset.material('Spun alloy spinner', 'ffffff', .26, .74, albedo)
    fittings = asset.material('Exhaust and cockpit fittings', 'fff2e7', .53, .34, albedo)
    hidden = asset.material('Preserved alternate · disabled', '000000', .7, 0, alpha=0,
                            alphaMode='MASK', alphaCutoff=.5)
    asset.assign(hull_names, airframe)
    asset.assign(props, prop)
    asset.assign(['bol1', 'bol2'] if id == 'mc72' else ['bol'], spinner)
    asset.assign(['echappe', 'appuis'] if id == 'mc72' else ['trous'], fittings)
    alternates = ['propblur1', 'propblur2', 'propdisc1', 'propdisc2'] if id == 'mc72' else ['propblur', 'propdisc']
    hdr = asset.g['nodes'][asset.nodes['i0_HDRvitres']]
    # The converter deduplicated the two panes into one mesh. Keep the same
    # accessors and give the inactive HDR variant its own primitive material.
    alternate_mesh = deepcopy(asset.g['meshes'][hdr['mesh']])
    hdr['mesh'] = len(asset.g['meshes'])
    asset.g['meshes'].append(alternate_mesh)
    asset.assign([*alternates, 'HDRvitres'], hidden)


def glass_and_cover(asset, id):
    # Keep one thin, properly transparent pane. Core alpha is the portable visibility path.
    # Clearcoat, IOR and specular supply grazing highlights without needing a refraction pass.
    material = asset.material(
        'Clear windscreen · thin optical sheet', 'c2d4d8', .095, 0, alpha=.13,
        alphaMode='BLEND', doubleSided=True, extensions={
            **clearcoat(.45, .13),
            'KHR_materials_ior': {'ior': 1.47},
            'KHR_materials_specular': {'specularFactor': .82},
        }, extras={'tidewaterWindscreen': True},
    )
    asset.assign(['vitres'], material)
    if id == 'm33':
        return
    cover = {
        'mc72': ([.249, .866, 0], -162),
        's6b': ([-.142, .740, 0], -45),
    }
    members = [asset.nodes['i0_' + name] for name in ('tourvitre', 'vitres', 'HDRvitres')]
    origin, angle = cover[id]
    # FlightGear +y maps to glTF -z. The member offsets cancel at rest, preserving the old geometry.
    parent = asset.g['nodes'][asset.airframe]['children']
    for i in members:
        parent.remove(i)
        asset.g['nodes'][i]['translation'] = [-x for x in origin]
    pivot = asset.add_node('pivot_cockpit_cover', asset.airframe, children=members, translation=origin)
    half = math.radians(angle) / 2
    t = asset.add_values([0, .65], 'SCALAR', bounds=True)
    q = asset.add_values([[0, 0, 0, 1], [0, 0, -math.sin(half), math.cos(half)]], 'VEC4')
    asset.g['animations'].append({
        'name': 'cockpit_cover',
        'samplers': [{'input': t, 'output': q, 'interpolation': 'LINEAR'}],
        'channels': [{'sampler': 0, 'target': {'node': pivot, 'path': 'rotation'}}],
    })


def propeller_motion(asset, id):
    # A photographic-style blade sweep weighted toward the fast outer span. No opaque disk.
    size = 256
    y, z = np.mgrid[-1:1:complex(size), -1:1:complex(size)]
    radius = np.hypot(y, z)
    theta = np.arctan2(y, z)
    roots = smoothstep(.13, .33, radius)
    tips = 1 - smoothstep(.947, .997, radius)
    swirl = .53 + .34 * ((1 + np.cos(2 * theta + 1.9 * radius)) / 2) ** 3
    alpha = roots * tips * swirl * (1 - .32 * smoothstep(.72, .93, radius))
    rgb = '85847c' if id == 'm33' else 'adada6'
    rgba = np.dstack((np.broadcast_to(srgb(rgb), (size, size, 3)), alpha * 255))
    tex = asset.add_image('Propeller shutter · radial alpha sweep', to_image(rgba))
    material = asset.material(
        'Propeller shutter · optional BLEND', 'ffffff', .61, 0, tex, alpha=0,
        alphaMode='BLEND', doubleSided=True, extras={'motionBlurOpacity': .32 if id == 'm33' else .40},
    )
    props = {
        'm33': [('pivot_000_helice', '', 'i0_helice', .872)],
        's6b': [('pivot_000_propdisc', '', 'i0_helice', 1.377)],
        'mc72': [('pivot_000_propdisc1', '1', 'i0_helice1', 1.405),
                 ('pivot_001_propdisc2', '2', 'i0_helice2', 1.378)],
    }
    for pivot, suffix, blade, radius in props[id]:
        ring = np.arange(64) * math.tau / 64
        ys, zs = np.sin(ring), np.cos(ring)
        positions = [(0, 0, 0), *zip(np.zeros_like(ys), radius * ys, radius * zs)]
        uv = [(.5, .5), *zip(.5 + .5 * zs, .5 - .5 * ys)]
        indices = [(0, (i + 1) % 64 + 1, i + 1) for i in range(64)]
        node = asset.add_mesh('i0_propdisc_shutter' + suffix, asset.nodes[pivot], positions,
                              [(-1, 0, 0)] * len(positions), uv, indices, material)
        asset.g['nodes'][node]['extras'] = {'motionBlurBlade': blade, 'castsShadow': False}


def digest(path):
    return sha256(path.read_bytes()).hexdigest()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('original', type=Path, help='Directory of clean Tidewater m33.glb, mc72.glb, s6b.glb')
    parser.add_argument('output', type=Path)
    parser.add_argument('--without-cockpits', action='store_true', help='Build only the exterior for early review')
    args = parser.parse_args()
    if args.original.resolve() == args.output.resolve():
        parser.error('Output and original directories must differ')
    args.output.mkdir(parents=True, exist_ok=True)
    manifest = json.loads((args.original / 'manifest.json').read_text())
    for id in MODELS:
        original = args.original / (id + '.glb')
        meta = manifest['models'][id]
        checksum = digest(original)
        if meta['sha256'] != checksum or manifest.get('fidelityRevision'):
            raise ValueError(f'{original} does not match the untouched Tidewater manifest')
        asset = Asset(original)
        if id == 'm33':
            finish_m33(asset)
        else:
            finish_racer(asset, id)
        glass_and_cover(asset, id)
        propeller_motion(asset, id)
        if not args.without_cockpits:
            from schneider_cockpits import add_cockpit
            add_cockpit(asset, id)
        asset.g['asset'].setdefault('extras', {})['tidewaterFidelity'] = REVISION
        destination = args.output / original.name
        asset.save(destination)
        meta.update(originalSha256=checksum, sha256=digest(destination), bytes=destination.stat().st_size)
        print(f'{destination}: {meta["bytes"]:,} bytes · {meta["sha256"]}')
    manifest['version'] = 'Tidewater Schneider fidelity pass, based on the original Flight Playground exports'
    manifest['fidelityRevision'] = REVISION
    (args.output / 'manifest.json').write_text(json.dumps(manifest, indent=1) + '\n')


if __name__ == '__main__':
    main()
