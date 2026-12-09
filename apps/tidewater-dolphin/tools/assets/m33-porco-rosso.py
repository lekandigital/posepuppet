#!/usr/bin/env python3
"""Finish an alternate M.33 livery in Blender while retaining the delivered rig."""

import argparse
from importlib.util import module_from_spec, spec_from_file_location
from pathlib import Path
import subprocess
import sys


COATING = 'Vermilion lacquer and doped linen'
HULL = 'M.33 vermilion hull and varnished planing surfaces'
HARDWARE = 'Brushed spinner and dynamo metal'


def sibling(file_name):
    spec = spec_from_file_location('livery_' + file_name.replace('-', '_'), Path(__file__).with_name(file_name))
    module = module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def prepare(source, target):
    import numpy as np

    fidelity = sibling('schneider-fidelity.py')
    asset = fidelity.Asset(source)
    original = np.array(asset.image(0).convert('RGB'), dtype=np.float32)
    r, g, b = np.moveaxis(original, 2, 0)
    colors = original.copy()
    roughness = np.full(r.shape, .42, dtype=np.float32)
    metalness = np.full_like(roughness, .04)

    # Retint the original painter's red islands. UVs and oil, seams and rivet
    # detail stay with the airframe instead of being repainted from a flat color.
    red = (r > g * 1.42 + 5) & (r > b * 1.36 + 6)
    lacquer = fidelity.finish(r, 'b7291b', 176, .0019)
    fidelity.transfer_region(colors, roughness, metalness, red, lacquer, .31, .035)

    size = len(r)
    wing, _ = fidelity.surface_samples(asset, ['ailes', 'aileronG', 'aileronD'], size)
    fabric = np.isfinite(wing[..., 0]) & red
    linen = fidelity.finish(r, 'b93222', 178, .0018)
    fidelity.transfer_region(colors, roughness, metalness, fabric, linen, .39, .025)

    hull, _ = fidelity.surface_samples(asset, ['dessous'], size)
    wood = np.isfinite(hull[..., 0])
    varnish = fidelity.finish((r + g) * .5, 'a6754b', 159, .0038)
    fidelity.transfer_region(colors, roughness, metalness, wood, varnish, .37, .015)

    albedo = asset.add_image('Adriatic vermilion and varnished wood', fidelity.to_image(colors))
    finish = fidelity.pack_finish(asset, roughness, metalness)
    materials = {material['name']: material for material in asset.g['materials']}
    for old_name, new_name in (('Duck-egg paint, silver dope and tricolour', COATING),
                               ('M.33 open flying-boat shell', HULL)):
        material = materials[old_name]
        material['name'] = new_name
        pbr = material['pbrMetallicRoughness']
        pbr['baseColorTexture']['index'] = albedo
        pbr['metallicRoughnessTexture']['index'] = finish
    materials[HARDWARE]['pbrMetallicRoughness']['baseColorFactor'] = [*fidelity.linear('f1d59e'), 1]
    asset.g['asset']['extras']['tidewaterLivery'] = 'porco-rosso'
    asset.save(target)


def author(stage_file, studio_dir):
    import bpy

    studio = sibling('schneider-blender.py')
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(stage_file), import_pack_images=True)
    scene = bpy.context.scene
    aircraft = tuple(scene.objects)
    document = studio.source_json(stage_file)
    _, eye = studio.AIRCRAFT['m33']
    scene.name = 'Macchi M.33 · Porco Rosso'

    # Keep restrained satin over the wing linen, with a distinct curved lacquer
    # reflection on the hull. The spinner retains its textured, brushed finish.
    studio.tune_material(COATING, {'Coat Weight': .12, 'Coat Roughness': .31, 'Specular IOR Level': .36})
    studio.tune_material(HULL, {'Coat Weight': .19, 'Coat Roughness': .27, 'Specular IOR Level': .40})
    studio.tune_material(HARDWARE, {'Metallic': .54, 'Roughness': .26})
    cameras = studio.studio(scene, aircraft, eye)
    studio.export_selected(studio_dir / 'm33-porco-rosso-materials.glb', aircraft, document)
    bpy.ops.object.select_all(action='DESELECT')
    bpy.context.view_layer.objects.active = None
    studio.hide_inactive_meshes(aircraft)
    bpy.ops.file.pack_all()
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=str(studio_dir / 'm33-porco-rosso.blend'), compress=True)
    scene.render.resolution_percentage = 75
    for name, camera in cameras.items():
        scene.camera = camera
        scene.render.filepath = str(studio_dir / f'm33-porco-rosso-{name}.png')
        bpy.ops.render.render(write_still=True)


def publish(source, prepared, studio_dir, target):
    publisher = sibling('schneider-publish.py')
    blue, original_bin = publisher.read_glb(source)
    red, bin_chunk = publisher.read_glb(prepared)
    review, _ = publisher.read_glb(studio_dir / 'm33-porco-rosso-materials.glb')
    source_materials = {material['name']: material for material in review['materials']}
    for material in red['materials']:
        name = material['name']
        if name in (COATING, HULL, HARDWARE):
            delta = publisher.transfer_material(material, source_materials[name])
            if not delta:
                raise ValueError(f'Blender edits did not export for {name}')
    used = red.setdefault('extensionsUsed', [])
    for material in red['materials']:
        used.extend(key for key in material.get('extensions', {}) if key not in used)
    # Blender's review export may resample rotation tracks. Carry over only
    # the edited surfaces and keep all runtime rig and mesh references intact.
    for key in ('accessors', 'animations', 'meshes', 'nodes', 'scenes'):
        if red[key] != blue[key]:
            raise ValueError(f'M.33 colourway altered {key}')
    if not bin_chunk[8:].startswith(original_bin[8:]):
        raise ValueError('M.33 colourway altered an original binary buffer')
    publisher.write_glb(target, red, bin_chunk)


def main():
    if '--' in sys.argv:
        stage_file, studio_dir = [Path(arg) for arg in sys.argv[sys.argv.index('--') + 1:]]
        author(stage_file, studio_dir)
        return
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source', type=Path, help='Existing blue m33.glb')
    parser.add_argument('output', type=Path)
    parser.add_argument('--blender', required=True, type=Path)
    args = parser.parse_args()
    output = args.output.resolve()
    studio_dir = output / 'blender'
    destination = output / 'delivered'
    studio_dir.mkdir(parents=True, exist_ok=True)
    destination.mkdir(parents=True, exist_ok=True)
    prepared = output / 'm33-porco-rosso-prepared.glb'
    prepare(args.source, prepared)
    subprocess.run([str(args.blender), '--background', '--factory-startup', '--python-exit-code', '8',
                    '-t', '4', '-P', str(Path(__file__).resolve()), '--', str(prepared), str(studio_dir)], check=True)
    publish(args.source, prepared, studio_dir, destination / 'm33-porco-rosso.glb')


if __name__ == '__main__':
    main()
