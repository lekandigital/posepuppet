"""Embed the FlightGear Schneider racers' cockpit bodies and instruments."""

from dataclasses import dataclass, field
from io import BytesIO
from math import cos, radians, sin
from pathlib import Path
from xml.etree import ElementTree as ET
from zipfile import ZipFile
import posixpath

import numpy as np
from PIL import Image


AIRCRAFT = {"m33": "Macchi-M33", "mc72": "Macchi-Castoldi-MC72", "s6b": "Supermarine-S.6B"}
SOURCE = Path(__file__).with_name("schneider-cockpit-sources.zip")
# The exterior assembly supplies the windscreen and moving frame to both views.
EXTERIOR_PARTS = {"hdrintvitres", "intvitres", "inttourvitre", "inttourvitres"}


@dataclass
class Surface:
    refs: list
    smooth: bool
    two_sided: bool
    translucent: bool


@dataclass
class ACObject:
    name: str = ""
    loc: np.ndarray = field(default_factory=lambda: np.zeros(3))
    rotation: np.ndarray = field(default_factory=lambda: np.eye(3))
    texture: str | None = None
    crease: float = 45
    vertices: list = field(default_factory=list)
    surfaces: list = field(default_factory=list)


def _parse_object(lines, materials, parent_rotation, parent_offset):
    obj = ACObject()
    for line in lines:
        tag, _, value = line.partition(" ")
        if tag == "name":
            obj.name = value.strip('"')
        elif tag == "loc":
            obj.loc = np.array([float(item) for item in value.split()])
        elif tag == "rot":
            obj.rotation = np.array([float(item) for item in value.split()]).reshape(3, 3)
        elif tag == "texture":
            obj.texture = value.strip('"')
        elif tag == "crease":
            obj.crease = float(value)
        elif tag == "data":
            next(lines)
        elif tag == "numvert":
            obj.vertices = [[float(item) for item in next(lines).split()] for _ in range(int(value))]
        elif tag == "numsurf":
            for _ in range(int(value)):
                flags = int(next(lines).split()[1], 16)
                material = int(next(lines).split()[1])
                refs = [next(lines).split() for _ in range(int(next(lines).split()[1]))]
                obj.surfaces.append(Surface(refs, bool(flags & 0x10), bool(flags & 0x20), materials[material]))
        elif tag == "kids":
            offset = parent_rotation @ obj.loc + parent_offset
            rotation = parent_rotation @ obj.rotation
            if obj.vertices:
                obj.vertices = np.asarray(obj.vertices) @ rotation.T + offset
                yield obj
            for _ in range(int(value)):
                if not next(lines).startswith("OBJECT "):
                    raise ValueError("Invalid AC3D child object")
                yield from _parse_object(lines, materials, rotation, offset)
            return


def _objects(archive, path):
    materials = []
    lines = iter(archive.read(path).decode("latin-1").splitlines())
    for line in lines:
        if line.startswith("MATERIAL "):
            materials.append(float(line.rsplit(" trans ", 1)[1]) > 0)
        elif line.startswith("OBJECT "):
            yield from _parse_object(lines, materials, np.eye(3), np.zeros(3))
            return


def _path(parent, child):
    child = child.strip()
    if child.startswith("Aircraft/"):
        return child.removeprefix("Aircraft/")
    return posixpath.normpath(posixpath.join(posixpath.dirname(parent), child))


def _offset(model):
    def value(key):
        return float(model.findtext(f"offsets/{key}", "0"))

    # FG's aft/right/up basis becomes glTF's aft/up/port. XML pitch is about
    # right, heading about up and roll about aft. AC vertex data is already Y-up.
    roll, pitch, heading = map(radians, (value("roll-deg"), -value("pitch-deg"), value("heading-deg")))
    rx = np.array([[1, 0, 0], [0, cos(roll), -sin(roll)], [0, sin(roll), cos(roll)]])
    rz = np.array([[cos(pitch), -sin(pitch), 0], [sin(pitch), cos(pitch), 0], [0, 0, 1]])
    ry = np.array([[cos(heading), 0, sin(heading)], [0, 1, 0], [-sin(heading), 0, cos(heading)]])
    return ry @ rz @ rx, np.array([value("x-m"), value("z-m"), -value("y-m")])


def _models(archive, path, rotation, offset):
    model = ET.fromstring(archive.read(path))
    geometry = model.findtext("path")
    if geometry:
        yield path, _path(path, geometry), rotation, offset
    for child in model.findall("model"):
        child_path = _path(path, child.findtext("path"))
        # Pilot avatars and their source flight logic live outside the restored cockpit.
        if "/Models/Interior/" in child_path:
            child_rotation, child_offset = _offset(child)
            yield from _models(archive, child_path, rotation @ child_rotation, rotation @ child_offset + offset)


def _triangles(surface):
    refs = surface.refs
    for index in range(1, len(refs) - 1):
        yield refs[0], refs[index], refs[index + 1]


def _mesh(obj, rotation, offset):
    """Keep source UV seams and smooth source faces only across their AC3D crease."""
    vertices = obj.vertices @ rotation.T + offset
    surfaces = [surface for surface in obj.surfaces if not surface.translucent]
    normals = []
    adjoining = [[] for _ in vertices]
    for index, surface in enumerate(surfaces):
        points = vertices[[int(ref[0]) for ref in surface.refs]]
        normal = np.cross(points, np.roll(points, -1, axis=0)).sum(axis=0)
        length = np.linalg.norm(normal)
        if length:
            normal /= length
        normals.append(normal)
        if surface.smooth:
            for vertex, _, _ in surface.refs:
                adjoining[int(vertex)].append(index)

    positions, vertex_normals, uv, indices, unique = [], [], [], [], {}
    crease = cos(radians(obj.crease))
    for index, surface in enumerate(surfaces):
        normal = normals[index]
        if not normal.any():
            continue
        corners = {}
        for vertex, u, v in surface.refs:
            point = int(vertex)
            if surface.smooth:
                compatible = [normals[other] for other in adjoining[point] if normals[other] @ normal >= crease - 1e-6]
                direction = np.sum(compatible, axis=0)
                direction /= np.linalg.norm(direction)
            else:
                direction = normal
            texture_coord = (float(u), 1 - float(v))
            key = (point, *texture_coord, *direction.round(6))
            if key not in unique:
                unique[key] = len(positions)
                positions.append(vertices[point])
                vertex_normals.append(direction)
                uv.append(texture_coord)
            corners[vertex, u, v] = unique[key]
        for triangle in _triangles(surface):
            face = [corners[tuple(ref)] for ref in triangle]
            if len(set(face)) == 3:
                indices.extend(face)
    return positions, vertex_normals, uv, indices, any(surface.two_sided for surface in surfaces)


def _cockpit_image(archive, path, aircraft_id):
    image = Image.open(BytesIO(archive.read(path))).convert("RGB")
    # The source atlases paint the timber at high luminance. Grade those tones
    # toward oiled wood while retaining the authored grain, fasteners and dials.
    wood_grade = {
        ("m33", "Interior/interior.png"): (0.78, 0.82, 0.91),
        ("m33", "Interior/Panel/panel.png"): (0.77, 0.82, 0.91),
        ("mc72", "Interior/interior.png"): (0.72, 0.77, 0.88),
    }.get((aircraft_id, path.partition("/Models/")[2]))
    if wood_grade is None:
        return image
    rgb = np.asarray(image, dtype=np.float32)
    warmth = np.clip((rgb[:, :, 0] - rgb[:, :, 2] - 12) / 37, 0, 1)
    rgb *= 1 - warmth[:, :, None] * (1 - np.asarray(wood_grade))
    return Image.fromarray(np.rint(rgb).astype(np.uint8))


def source_normal(aircraft_id):
    """Return the untouched, linear tangent-space map from the source aircraft."""
    path = f"{AIRCRAFT[aircraft_id]}/Models/Effects/Bump/normalmap.png"
    with ZipFile(SOURCE) as archive:
        return Image.open(BytesIO(archive.read(path))).copy()


def _blank_m33_rpm_mount(asset, parent, rotation, offset, texture):
    # Close the original 62 mm tachometer bore using the surrounding panel's UV scale.
    segments = 32
    angles = np.arange(segments) * (2 * np.pi / segments)
    ring = 0.0318 * np.column_stack((np.cos(angles), np.sin(angles)))
    cross_section = np.vstack(([0, 0], ring))
    local = np.column_stack((np.full(len(cross_section), 0.00165), cross_section))
    positions = local @ rotation.T + offset
    normals = np.tile(rotation[:, 0], (len(positions), 1))
    uv = np.array([0.269, 0.483]) - cross_section[:, ::-1] * 1.302
    indices = [(0, i + 1, (i + 1) % segments + 1) for i in range(segments)]
    material = asset.material("Cockpit timber blanking plug", "#eee2d4", 0.48, 0.0, texture)
    asset.add_mesh("cockpit_Panel_tachometer_blank", parent, positions, normals, uv, indices, material)


def add_cockpit(asset, aircraft_id):
    parent = next(index for index, node in enumerate(asset.g["nodes"]) if node.get("name") == "i1_interior")
    root = f"{AIRCRAFT[aircraft_id]}/Models/Interior"
    materials, textures = {}, {}
    with ZipFile(SOURCE) as archive:
        paths = list(_models(archive, f"{root}/interior.xml", np.eye(3), np.zeros(3)))
        if aircraft_id == "m33":
            # The source places this seat alongside the whole interior from m33.xml.
            paths.extend(_models(archive, f"{root}/Seats/all-seats.xml", np.eye(3), np.zeros(3)))
            # The donor installs an artificial horizon, a 1929 production
            # instrument. Put the source tachometer on its center mount.
            _, _, center_rotation, center_offset = next(item for item in paths if item[0].endswith("/ai/ai.xml"))
        for model, path, rotation, offset in paths:
            moved_tachometer = aircraft_id == "m33" and model.endswith("/rpm/rpm.xml")
            if aircraft_id == "m33" and model.endswith("/ai/ai.xml"):
                continue
            if moved_tachometer:
                panel_texture = textures[f"{root}/Panel/panel.png"]
                _blank_m33_rpm_mount(asset, parent, rotation, offset, panel_texture)
                rotation, offset = center_rotation, center_offset
            group = Path(model).parent.name
            if "/Instruments/" in path:
                instrument = model.partition("/Instruments/")[2]
                group = instrument.removesuffix(".xml").replace("/", "-")
            for obj in _objects(archive, path):
                if obj.name.casefold() in EXTERIOR_PARTS:
                    continue
                if moved_tachometer:
                    # Match the larger center bore without stretching along the shaft.
                    obj.vertices *= [1, 1.44, 1.44]
                positions, normals, uv, indices, double_sided = _mesh(obj, rotation, offset)
                if not indices:
                    continue
                texture_path = _path(path, obj.texture) if obj.texture else None
                key = (texture_path, double_sided)
                if key not in materials:
                    name = f"Cockpit {group}"
                    roughness = 0.36 if "/Instruments/" in path else 0.52
                    if texture_path and texture_path not in textures:
                        source = _cockpit_image(archive, texture_path, aircraft_id)
                        textures[texture_path] = asset.add_image(f"{name} {Path(texture_path).stem}", source)
                    materials[key] = asset.material(name, "#ffffff", roughness, 0.0, textures.get(texture_path),
                                                    doubleSided=double_sided)
                asset.add_mesh(f"cockpit_{group}_{obj.name}", parent, np.asarray(positions), np.asarray(normals),
                               np.asarray(uv), np.asarray(indices), materials[key])
