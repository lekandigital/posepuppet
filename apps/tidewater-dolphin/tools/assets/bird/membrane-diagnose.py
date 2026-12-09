"""membrane-diagnose.py: what kind of crossings the Pteranodon's wing has (05 Bird, 2026-12-09).

For one clip frame it finds the lab's crossings (the same test as membrane-audit.py) and, for each
crossing pair of triangles, looks at the SAME two triangles in the bind pose: how far apart they are
there, and whether they face the same way. Two sheets of one membrane (upper and lower skin) lie a
few millimetres apart and face opposite ways; two parts of the wing that fold onto each other lie
far apart in the bind pose.

  blender -b -Y -t 4 --python membrane-diagnose.py -- <file.glb> <out.json> <clip> <frame>
"""
import bpy, json, sys
from collections import Counter
from mathutils.bvhtree import BVHTree
from mathutils.geometry import intersect_ray_tri, normal as tri_normal
from pathlib import Path

args = sys.argv[sys.argv.index('--') + 1:]
src, out, clip, frame = Path(args[0]).resolve(), Path(args[1]).resolve(), args[2], int(args[3])
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(src))
scene = bpy.context.scene
WING = ['humerus', 'radius', 'wing', 'metacarpal']

def evaluate(mute_all):
    for o in scene.objects:
        if o.animation_data:
            o.animation_data.action = None
            for tr in o.animation_data.nla_tracks:
                tr.mute = True if mute_all else tr.name != clip
    if mute_all:
        for o in scene.objects:
            if o.type == 'ARMATURE':
                for pb in o.pose.bones:
                    pb.location = (0, 0, 0); pb.rotation_quaternion = (1, 0, 0, 0); pb.rotation_euler = (0, 0, 0); pb.scale = (1, 1, 1)
    scene.frame_set(frame + 1); scene.frame_set(frame)
    bpy.context.view_layer.update()
    deps = bpy.context.evaluated_depsgraph_get()
    res = {}
    for o in scene.objects:
        if o.type != 'MESH':
            continue
        ev = o.evaluated_get(deps); m = ev.to_mesh(); m.calc_loop_triangles()
        names = {g.index: g.name for g in o.vertex_groups}
        wing_groups = {i for i, n in names.items() if any(s in n.lower() for s in WING)}
        mask = {v.index for v in m.vertices if sum(g.weight for g in v.groups if g.group in wing_groups) > .6}
        coords = [(ev.matrix_world @ v.co).copy() for v in m.vertices]
        tris = [tuple(t.vertices) for t in m.loop_triangles if all(v in mask for v in t.vertices)]
        weights = {v.index: sorted(((names[g.group], round(g.weight, 3)) for g in v.groups if g.weight > 0.01), key=lambda x: -x[1])[:4] for v in m.vertices if v.index in mask}
        res[o.name] = (coords, tris, weights)
        ev.to_mesh_clear()
    return res

posed = evaluate(False)
pairs = {}
for name, (coords, tris, _w) in posed.items():
    if not tris:
        continue
    tree = BVHTree.FromPolygons(coords, tris, all_triangles=True, epsilon=0)
    found = []
    for a, b in tree.overlap(tree):
        if a >= b:
            continue
        ta, tb = tris[a], tris[b]
        if set(ta) & set(tb):
            continue
        if any((coords[x] - coords[y]).length < 1e-7 for x in ta for y in tb):
            continue
        hits = []
        for source, target in [(ta, tb), (tb, ta)]:
            for k in range(3):
                origin = coords[source[k]]; delta = coords[source[(k + 1) % 3]] - origin
                hit = intersect_ray_tri(*(coords[x] for x in target), delta, origin, True)
                if hit is not None and 1e-6 < (hit - origin).length < delta.length - 1e-6:
                    hits.append(hit)
        if len(hits) >= 2:
            chord = max((x - y).length for x in hits for y in hits)
            if chord > 1e-5:
                found.append((ta, tb, chord))
    pairs[name] = found

bind = evaluate(True)
report = {'file': str(src), 'clip': clip, 'frame': frame, 'meshes': {}}
for name, found in pairs.items():
    coords, tris, weights = bind[name]
    rows = []
    for ta, tb, chord in found:
        ca = sum((coords[v] for v in ta), coords[ta[0]] * 0) / 3; cb = sum((coords[v] for v in tb), coords[tb[0]] * 0) / 3
        na = tri_normal(*(coords[v] for v in ta)); nb = tri_normal(*(coords[v] for v in tb))
        rows.append({'chord': chord, 'bind_dist': (ca - cb).length, 'facing': na.dot(nb)})
    if not rows:
        continue
    n = len(rows)
    near_opposite = sum(1 for r in rows if r['bind_dist'] < 0.03 and r['facing'] < -0.5)
    near_same = sum(1 for r in rows if r['bind_dist'] < 0.03 and r['facing'] > 0.5)
    near = sum(1 for r in rows if r['bind_dist'] < 0.03)
    far = sum(1 for r in rows if r['bind_dist'] > 0.15)
    big = [r for r in rows if r['chord'] > 0.01]
    # how different the weights of the two triangles' vertices are (a pair skinned alike cannot cross by skinning alone)
    report['meshes'][name] = {
        'crossings': n, 'near_in_bind_under_3cm': near, 'of_those_facing_opposite_ways': near_opposite, 'of_those_facing_the_same_way': near_same,
        'between_3_and_15cm_apart_in_bind': n - near - far, 'far_in_bind_over_15cm': far,
        'over_1cm_chord': len(big), 'over_1cm_near_opposite': sum(1 for r in big if r['bind_dist'] < 0.03 and r['facing'] < -0.5), 'over_1cm_far': sum(1 for r in big if r['bind_dist'] > 0.15),
        'bind_dist_median': sorted(r['bind_dist'] for r in rows)[n // 2], 'bind_dist_max': max(r['bind_dist'] for r in rows),
        'already_crossing_in_bind': 0,
    }
    # do these same pairs already cross in the bind pose?
    cross0 = 0
    for ta, tb, _c in found:
        hits = 0
        for source, target in [(ta, tb), (tb, ta)]:
            for k in range(3):
                origin = coords[source[k]]; delta = coords[source[(k + 1) % 3]] - origin
                hit = intersect_ray_tri(*(coords[x] for x in target), delta, origin, True)
                if hit is not None and 1e-6 < (hit - origin).length < delta.length - 1e-6:
                    hits += 1
        if hits >= 2:
            cross0 += 1
    report['meshes'][name]['already_crossing_in_bind'] = cross0
    print(name, json.dumps(report['meshes'][name]))
out.write_text(json.dumps(report, indent=1) + '\n')
