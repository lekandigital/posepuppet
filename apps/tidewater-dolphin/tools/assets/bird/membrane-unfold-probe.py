"""membrane-unfold-probe.py: how much less folded would the wing have to be? (05 Bird, 2026-12-09)

Re-weighting the folding knuckle did not help (membrane-probe.py: every variant made more crossings).
The other cure the prompt names is how the folded poses are KEYED. This poses the folded launch
frame with the fold of chosen wing joints taken back by a share (their rotation from the bind pose
scaled by k: 1 = as keyed, 0.5 = half as folded), and counts the lab's crossings for each k.
Nothing is saved.

  blender -b -Y -t 4 --python membrane-unfold-probe.py -- <file.glb> <out.json> <clip> <frame> <joints,comma> <k> [<k> …]
"""
import bpy, json, math, sys
from mathutils import Quaternion
from mathutils.bvhtree import BVHTree
from mathutils.geometry import intersect_ray_tri
from pathlib import Path

args = sys.argv[sys.argv.index('--') + 1:]
src, out, clip, frame = Path(args[0]).resolve(), Path(args[1]).resolve(), args[2], int(args[3])
joints = args[4].split(','); ks = [float(k) for k in args[5:]]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(src))
scene = bpy.context.scene
WING = ['humerus', 'radius', 'wing', 'metacarpal']
for o in scene.objects:
    if o.animation_data:
        o.animation_data.action = None
        for tr in o.animation_data.nla_tracks:
            tr.mute = tr.name != clip
report = {'file': str(src), 'clip': clip, 'frame': frame, 'joints': joints, 'rows': []}
for k in ks:
    scene.frame_set(frame + 1); scene.frame_set(frame)
    angles = {}
    for arm in scene.objects:
        if arm.type != 'ARMATURE': continue
        for pb in arm.pose.bones:
            if any(pb.name.startswith(j) for j in joints):
                pb.rotation_mode = 'QUATERNION'
                q = pb.rotation_quaternion.copy()
                angles[pb.name] = round(math.degrees(q.angle), 1)
                pb.rotation_quaternion = Quaternion().slerp(q, k)
    bpy.context.view_layer.update()
    deps = bpy.context.evaluated_depsgraph_get()
    total = big = 0; mx = 0.0
    for o in scene.objects:
        if o.type != 'MESH': continue
        ev = o.evaluated_get(deps); m = ev.to_mesh(); m.calc_loop_triangles()
        nm = {g.index: g.name for g in o.vertex_groups}
        wing_groups = {i for i, n in nm.items() if any(s in n.lower() for s in WING)}
        mask = {v.index for v in m.vertices if sum(g.weight for g in v.groups if g.group in wing_groups) > .6}
        coords = [ev.matrix_world @ v.co for v in m.vertices]
        tris = [tuple(t.vertices) for t in m.loop_triangles if all(v in mask for v in t.vertices)]
        if tris:
            tree = BVHTree.FromPolygons(coords, tris, all_triangles=True, epsilon=0)
            for a, b in tree.overlap(tree):
                if a >= b: continue
                ta, tb = tris[a], tris[b]
                if set(ta) & set(tb): continue
                if any((coords[x] - coords[y]).length < 1e-7 for x in ta for y in tb): continue
                hits = []
                for s, t in [(ta, tb), (tb, ta)]:
                    for i in range(3):
                        o0 = coords[s[i]]; d = coords[s[(i + 1) % 3]] - o0
                        h = intersect_ray_tri(*(coords[x] for x in t), d, o0, True)
                        if h is not None and 1e-6 < (h - o0).length < d.length - 1e-6: hits.append(h)
                if len(hits) >= 2:
                    c = max((x - y).length for x in hits for y in hits)
                    if c > 1e-5: total += 1; mx = max(mx, c); big += c > 0.01
        ev.to_mesh_clear()
    row = {'k': k, 'crossings': total, 'over_1cm': big, 'largest_cm': round(mx * 100, 2), 'keyed_angles_deg': angles}
    report['rows'].append(row)
    print('UNFOLD', json.dumps(row))
out.write_text(json.dumps(report, indent=1) + '\n')
