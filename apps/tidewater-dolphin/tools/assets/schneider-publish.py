#!/usr/bin/env python3
"""Transfer the box Blender material export onto the exact rigged geometry.

Blender sources and their donor GLBs stay beside each other. The shipping GLBs
retain assembled node indices, accessors, original image bytes and clip data.
"""
import argparse
import json
import math
from pathlib import Path
import struct
from hashlib import sha256


MODELS = ('m33', 'mc72', 's6b')
GLB_HEADER = struct.Struct('<4sIIII')
PBR = ('baseColorFactor', 'metallicFactor', 'roughnessFactor')
EXTENSION_FIELDS = {
    'KHR_materials_clearcoat': ('clearcoatFactor', 'clearcoatRoughnessFactor'),
    'KHR_materials_ior': ('ior',),
    'KHR_materials_specular': ('specularFactor',),
}


def read_glb(path):
    raw = path.read_bytes()
    magic, version, size, length, kind = GLB_HEADER.unpack_from(raw)
    if (magic, version, kind) != (b'glTF', 2, 0x4E4F534A) or size != len(raw):
        raise ValueError(f'{path} is not a binary glTF 2 export')
    return json.loads(raw[20:20 + length]), raw[20 + length:]


def write_glb(path, gltf, chunks):
    doc = json.dumps(gltf, separators=(',', ':'), ensure_ascii=False).encode()
    doc += b' ' * (-len(doc) % 4)
    path.write_bytes(GLB_HEADER.pack(b'glTF', 2, 20 + len(doc) + len(chunks),
                                    len(doc), 0x4E4F534A) + doc + chunks)


def check_scalar(value):
    if type(value) in (float, int):
        return math.isfinite(value)
    return isinstance(value, list) and len(value) == 4 and all(check_scalar(v) for v in value)


def transfer(fields, source, destination):
    changes = {}
    for field in fields:
        if field not in source:
            continue
        value = source[field]
        if not check_scalar(value):
            raise ValueError(f'Invalid Blender material value: {field} = {value}')
        if value != destination.get(field):
            destination[field] = value
            changes[field] = value
    return changes


def transfer_material(assembled, donor):
    changes = transfer(PBR, donor.get('pbrMetallicRoughness', {}),
                       assembled.setdefault('pbrMetallicRoughness', {}))
    if 'normalTexture' in assembled and 'normalTexture' in donor:
        delta = transfer(('scale',), donor['normalTexture'], assembled['normalTexture'])
        if delta:
            changes['normalTexture'] = delta
    for extension, fields in EXTENSION_FIELDS.items():
        data = donor.get('extensions', {}).get(extension)
        if data:
            target = assembled.setdefault('extensions', {}).setdefault(extension, {})
            delta = transfer(fields, data, target)
            if delta:
                changes[extension] = delta
    return changes


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('assembled', type=Path)
    parser.add_argument('blender', type=Path)
    parser.add_argument('output', type=Path)
    args = parser.parse_args()
    if args.assembled.resolve() == args.output.resolve() or args.blender.resolve() == args.output.resolve():
        parser.error('Publish into a separate directory')
    args.output.mkdir(parents=True, exist_ok=True)
    manifest = json.loads((args.assembled / 'manifest.json').read_text())
    manifest['version'] += ', finished in Blender on the box'
    for id in MODELS:
        input_path = args.assembled / (id + '.glb')
        donor_path = args.blender / (id + '-blender-review.glb')
        report = json.loads((args.blender / (id + '-blender.json')).read_text())
        selection = report['material_changes']
        if report['source_sha256'] != sha256(input_path.read_bytes()).hexdigest():
            raise ValueError(f'{id}: Blender was given a different assembled export')
        gltf, chunks = read_glb(input_path)
        donor, _ = read_glb(donor_path)
        donors = {m['name']: m for m in donor['materials']}
        sources = {m['name']: m for m in gltf['materials']}
        changes = {}
        for name in selection:
            delta = transfer_material(sources[name], donors[name])
            if delta:
                changes[name] = delta
        if set(changes) != set(selection):
            raise ValueError(f'Missing Blender edits for {id}: {set(selection) - set(changes)}')
        used = gltf.setdefault('extensionsUsed', [])
        for m in gltf['materials']:
            used.extend(k for k in m.get('extensions', {}) if k not in used)
        out = args.output / input_path.name
        write_glb(out, gltf, chunks)
        verified, published_chunks = read_glb(out)
        assert published_chunks == chunks
        for key in ('nodes', 'meshes', 'accessors', 'scenes', 'animations'):
            assert verified[key] == gltf[key]
        manifest['models'][id].update(
            bytes=out.stat().st_size,
            sha256=sha256(out.read_bytes()).hexdigest(),
            blenderDonorSha256=sha256(donor_path.read_bytes()).hexdigest(),
            blenderMaterials=changes,
            blenderMaster=report['blend'],
        )
        print(f'{out}: {manifest["models"][id]["sha256"]}')
    (args.output / 'manifest.json').write_text(json.dumps(manifest, indent=1) + '\n')


if __name__ == '__main__':
    main()
