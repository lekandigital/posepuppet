#!/usr/bin/env python3
"""Author editable Blender scenes from Tidewater's assembled Schneider aircraft.

blender -b -t 4 -P schneider-blender.py -- CANDIDATE_ARCADE STUDIO_OUTPUT [--render] [--export-glb]
"""

import argparse
from hashlib import sha256
import json
from pathlib import Path
import struct
import sys

import bpy
from mathutils import Vector


AIRCRAFT = {
    "m33": ("Macchi M.33", (0.22, -0.15, 0.0)),
    "mc72": ("Macchi-Castoldi M.C.72", (0.74, 0.95, 0.0)),
    "s6b": ("Supermarine S.6B", (0.55, 0.80, 0.0)),
}

WINDSCREEN = "Clear windscreen · thin optical sheet"
RACING_LACQUER = "Lacquer, exposed radiator metal and markings"
COATINGS = {
    "m33": {
        "Duck-egg paint, silver dope and tricolour": (0.10, 0.27),
        "M.33 open flying-boat shell": (0.15, 0.28),
        "Dark lacquered airscrew": (0.18, 0.28),
    },
    "mc72": {RACING_LACQUER: (0.13, 0.29)},
    "s6b": {RACING_LACQUER: (0.12, 0.30)},
}


def source_json(path):
    with path.open("rb") as source:
        magic, version, _, length, chunk_type = struct.unpack("<4sIIII", source.read(20))
        if (magic, version, chunk_type) != (b"glTF", 2, 0x4E4F534A):
            raise ValueError(f"Expected a glTF 2.0 binary at {path}")
        return json.loads(source.read(length))


def tune_material(name, values):
    material = bpy.data.materials[name]
    shader = next(node for node in material.node_tree.nodes if node.type == "BSDF_PRINCIPLED")
    result = {}
    for label, value in values.items():
        socket = shader.inputs[label]
        if socket.is_linked:
            raise ValueError(f"{name}: {label} is driven by an authored texture")
        before = socket.default_value
        socket.default_value = value
        result[label] = {"before": round(before, 4), "after": value}
    return result


def refine_materials(aircraft_id):
    tuning = {
        name: {"Coat Weight": weight, "Coat Roughness": roughness}
        for name, (weight, roughness) in COATINGS[aircraft_id].items()
    }
    tuning[WINDSCREEN] = {
        "Roughness": 0.079,
        "IOR": 1.48,
        "Specular IOR Level": 0.44,
        "Coat Weight": 0.37,
        "Coat Roughness": 0.108,
        "Alpha": 0.115,
    }
    return {name: tune_material(name, values) for name, values in tuning.items()}


def add_to_collection(name, data, collection, position):
    obj = bpy.data.objects.new(name, data)
    obj.location = position
    collection.objects.link(obj)
    return obj


def aim(camera_or_light, target):
    direction = Vector(target) - camera_or_light.location
    camera_or_light.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()


def camera(name, collection, position, focal_length, target):
    optics = bpy.data.cameras.new(name)
    optics.lens = focal_length
    optics.clip_start = 0.02
    obj = add_to_collection(name, optics, collection, position)
    aim(obj, target)
    return obj


def area_light(name, collection, position, target, watts, size, color):
    light = bpy.data.lights.new(name, type="AREA")
    light.energy = watts
    light.shape = "DISK"
    light.size = size
    light.color = color
    obj = add_to_collection(name, light, collection, position)
    aim(obj, target)


def studio(scene, aircraft, eye):
    collection = bpy.data.collections.new("Studio · lighting, cameras and floor")
    scene.collection.children.link(collection)
    points = [
        obj.matrix_world @ Vector(corner)
        for obj in aircraft if obj.type == "MESH"
        for corner in obj.bound_box
    ]
    floor = min(point.z for point in points) - 0.035
    bpy.ops.mesh.primitive_plane_add(size=220, location=(0, 0, floor))
    ground = bpy.context.object
    ground.name = "Studio sweep"
    for previous in tuple(ground.users_collection):
        previous.objects.unlink(ground)
    collection.objects.link(ground)
    slate = bpy.data.materials.new("Studio slate")
    slate.use_nodes = True
    bsdf = slate.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (0.065, 0.083, 0.106, 1)
    bsdf.inputs["Roughness"].default_value = 0.74
    ground.data.materials.append(slate)

    world = bpy.data.worlds.new("Soft neutral studio ambient")
    world.use_nodes = True
    background = world.node_tree.nodes.get("Background")
    background.inputs["Color"].default_value = (0.22, 0.25, 0.31, 1)
    background.inputs["Strength"].default_value = 0.52
    scene.world = world
    area_light("Key · broad daylight", collection, (-4, -5, 7), (0, 0, 0), 2100, 7, (1, 0.94, 0.86))
    area_light("Fill · soft blue", collection, (2, 5, 4.7), (0, 0, 0), 1450, 6, (0.83, 0.91, 1))
    area_light("Rim · canopy and float edge", collection, (5, -2.7, 5.2), (0, 0, 0), 1600, 4.7,
               (1, 0.97, 0.92))
    area_light("Cockpit bounce", collection, (0.5, -0.5, 2.6), (0.37, 0, -0.18), 55, 2.6,
               (1, 0.97, 0.91))

    exterior = camera("Exterior · port quarter", collection, (-9.4, -10.8, 6.1), 47, (0.05, 0, -0.32))
    # glTF (aft/up/port) converts to Blender (aft/starboard/up).
    pilot_position = Vector((eye[0], -eye[2], eye[1]))
    pilot = camera("Cockpit · pilot view", collection, pilot_position, 24, pilot_position + Vector((-1, 0, -0.26)))
    scene.camera = exterior
    scene.render.engine = "BLENDER_EEVEE"
    scene.render.resolution_x, scene.render.resolution_y = 1280, 800
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.view_settings.view_transform = "AgX"
    scene.view_settings.look = "AgX - Medium High Contrast"
    scene.view_settings.exposure = 0.30
    # The stored scene opens on the exterior camera in Blender's 3D viewport.
    for screen in bpy.data.screens:
        for region in (area.spaces.active.region_3d for area in screen.areas if area.type == "VIEW_3D"):
            region.view_perspective = "CAMERA"
    return {"exterior": exterior, "cockpit": pilot}


def clip_names(document):
    return sorted(clip["name"] for clip in document.get("animations", []))


def export_selected(path, aircraft, source):
    bpy.ops.object.select_all(action="DESELECT")
    for obj in aircraft:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = next(obj for obj in aircraft if obj.parent is None)
    bpy.ops.export_scene.gltf(
        filepath=str(path), export_format="GLB", use_selection=True, export_extras=True,
        export_animations=True, export_animation_mode="NLA_TRACKS", export_force_sampling=False,
        export_optimize_animation_size=False, export_cameras=False, export_lights=False,
    )
    exported = source_json(path)
    if clip_names(exported) != clip_names(source):
        raise ValueError(f"{path.name}: the Blender geometry export changed the available clip names")
    return {"file": path.name, "clips": clip_names(exported)}


def hide_inactive_meshes(aircraft):
    # Keep editable variants in the aircraft collection. Explicit hiding also
    # keeps Eevee's depth/shadow passes away from coincident dormant meshes.
    inactive = {"Preserved alternate · disabled", "Propeller shutter · optional BLEND"}
    for obj in aircraft:
        if obj.type == "MESH" and any(slot.material and slot.material.name in inactive
                                      for slot in obj.material_slots):
            obj.hide_set(True)
            obj.hide_render = True


def author(source, output, aircraft_id, render, emit_glb):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    source_model = source_json(source)
    bpy.ops.import_scene.gltf(filepath=str(source), import_pack_images=True)
    scene = bpy.context.scene
    title, eye = AIRCRAFT[aircraft_id]
    aircraft = tuple(scene.objects)
    loaded_names = {obj.name for obj in aircraft}
    pivot_names = {node["name"] for node in source_model["nodes"] if node["name"].startswith("pivot_")}
    if not pivot_names.issubset(loaded_names) or sorted(action.name for action in bpy.data.actions) != clip_names(source_model):
        raise ValueError(f"{source.name}: source pivots or clips are missing after import")

    collection = bpy.data.collections.new(f"{title} · aircraft and rig")
    scene.collection.children.link(collection)
    for obj in aircraft:
        for previous in tuple(obj.users_collection):
            previous.objects.unlink(obj)
        collection.objects.link(obj)
    bpy.context.view_layer.update()
    scene.frame_set(0)
    report = {
        "source": source.name,
        "source_sha256": sha256(source.read_bytes()).hexdigest(),
        "source_pivots": sorted(pivot_names),
        "source_clips": clip_names(source_model),
        "material_changes": refine_materials(aircraft_id),
    }
    cameras = studio(scene, aircraft, eye)
    if emit_glb:
        report["review_export"] = export_selected(output / f"{aircraft_id}-blender-review.glb", aircraft, source_model)
    bpy.ops.object.select_all(action="DESELECT")
    hide_inactive_meshes(aircraft)
    bpy.context.view_layer.objects.active = None
    bpy.ops.file.pack_all()
    destination = output / f"{aircraft_id}-tidewater.blend"
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=str(destination), compress=True)
    report["blend"] = destination.name
    if render:
        for camera_id, studio_camera in cameras.items():
            scene.camera = studio_camera
            scene.render.filepath = str(output / f"{aircraft_id}-{camera_id}.png")
            bpy.ops.render.render(write_still=True)
    (output / f"{aircraft_id}-blender.json").write_text(json.dumps(report, indent=2) + "\n")


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("source", type=Path, help="Directory holding the assembled Tidewater GLB candidates")
    cli.add_argument("output", type=Path, help="Directory for standalone Blender studio projects")
    cli.add_argument("--aircraft", choices=AIRCRAFT, action="append", help="Choose aircraft. Defaults to all three.")
    cli.add_argument("--render", action="store_true", help="Render both studio views to PNG")
    cli.add_argument("--export-glb", action="store_true", help="Also export an aircraft-only review GLB")
    args = cli.parse_args(sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else [])
    args.output.mkdir(parents=True, exist_ok=True)
    for aircraft_id in args.aircraft or AIRCRAFT:
        author(args.source.resolve() / f"{aircraft_id}.glb", args.output.resolve(), aircraft_id,
               args.render, args.export_glb)


if __name__ == "__main__":
    main()
