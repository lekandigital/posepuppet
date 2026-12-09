"""membrane-audit.py: the animal lab's wing self-crossing audit, on any copy of the Pteranodon.

The METHOD is the lab's, unchanged (box:~/Dev/bodyarcade-animal-lab/tools/animal-lab/check_membranes.py,
read on 2026-12-09): the mesh is evaluated in Blender at frames of a clip; a wing triangle is one whose
three vertices each carry more than 0.6 of their weight on joints named humerus / radius / wing /
metacarpal; a BVH finds overlapping pairs; pairs that share a vertex or have coincident vertices are
left out; a pair is a CROSSING when edges of one pass through the other at two points more than
10 micrometres apart (the chord). What is added here: the file, the clip names, the frames and the
output are arguments (the lab's script writes into the lab, which nothing of this game may do), and
each crossing is put down to the pair of joints its two triangles hang on, so that a repair can be
aimed.

  blender -b -Y -t 4 --python-exit-code 1 --python membrane-audit.py -- <file.glb> <out.json> [clip:frame,frame …] …
  e.g. … -- pteranodon.glb audit.json flap:1,8,16,24 glide:1,8,16,24 launch:1,8,16,24
Frames are Blender frames at 24 a second, as the lab's (frame f is (f - 1) / 24 s into the clip).
CPU only. 05 Bird, 2026-12-09.
"""
import bpy, json, sys, hashlib
from collections import Counter
from mathutils.bvhtree import BVHTree
from mathutils.geometry import intersect_ray_tri
from pathlib import Path

args = sys.argv[sys.argv.index('--') + 1:]
src, out = Path(args[0]).resolve(), Path(args[1]).resolve()
plan = []
for a in args[2:]:
    clip, frames = a.split(':')
    plan.append((clip, [int(f) for f in frames.split(',')]))

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(src))
scene = bpy.context.scene
tracks = []
for o in scene.objects:
    if o.animation_data:
        o.animation_data.action = None
        for tr in o.animation_data.nla_tracks:
            tracks.append(tr.name)
report = {
    'file': str(src), 'sha256': hashlib.sha256(src.read_bytes()).hexdigest(),
    'method': 'the animal lab\'s check_membranes.py (CPU Blender, evaluated wing-only BVH self-overlap; adjacent and coincident-vertex faces excluded; a crossing is a pair whose edges cross the other triangle with a chord over 10 micrometres), with the crossings put down to joints',
    'blender': bpy.app.version_string, 'tracks': sorted(set(tracks)), 'frames': [],
}
WING = ['humerus', 'radius', 'wing', 'metacarpal']
for clip, frames in plan:
    if clip not in tracks:
        raise SystemExit('no clip named %s (have: %s)' % (clip, ', '.join(sorted(set(tracks)))))
    for o in scene.objects:
        if o.animation_data:
            for tr in o.animation_data.nla_tracks:
                tr.mute = tr.name != clip
    for frame in frames:
        scene.frame_set(frame + 1); scene.frame_set(frame)
        deps = bpy.context.evaluated_depsgraph_get()
        count = crossings = wing_tris = 0
        max_chord = 0.0
        by = Counter()
        chords = []
        for o in scene.objects:
            if o.type != 'MESH':
                continue
            ev = o.evaluated_get(deps); m = ev.to_mesh(); m.calc_loop_triangles()
            names = {g.index: g.name for g in o.vertex_groups}
            wing_groups = {i for i, n in names.items() if any(s in n.lower() for s in WING)}
            mask = {v.index for v in m.vertices if sum(g.weight for g in v.groups if g.group in wing_groups) > .6}
            # the joint each vertex hangs on most
            top = {}
            for v in m.vertices:
                if v.groups:
                    g = max(v.groups, key=lambda x: x.weight)
                    top[v.index] = names[g.group]
            coords = [ev.matrix_world @ v.co for v in m.vertices]
            tris = [tuple(t.vertices) for t in m.loop_triangles if all(v in mask for v in t.vertices)]
            wing_tris += len(tris)
            if tris:
                tree = BVHTree.FromPolygons(coords, tris, all_triangles=True, epsilon=0)
                for a, b in tree.overlap(tree):
                    if a >= b:
                        continue
                    ta, tb = tris[a], tris[b]
                    if set(ta) & set(tb):
                        continue
                    if any((coords[x] - coords[y]).length < 1e-7 for x in ta for y in tb):
                        continue
                    count += 1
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
                            crossings += 1; max_chord = max(max_chord, chord); chords.append(chord)
                            ja = Counter(top.get(v, '?') for v in ta).most_common(1)[0][0]
                            jb = Counter(top.get(v, '?') for v in tb).most_common(1)[0][0]
                            by[' x '.join(sorted([ja.split('_')[0] + ('_' + ja.split('_')[1] if ja.startswith('wing') else '') + ja[-5:-3 if ja[-3] == '_' else None] if False else ja, jb]))] += 1
            ev.to_mesh_clear()
        chords.sort()
        report['frames'].append({
            'clip': clip, 'blender_frame': frame, 'seconds': round((frame - 1) / scene.render.fps, 3), 'fps': scene.render.fps,
            'wing_triangles_checked': wing_tris, 'nonadjacent_overlap_candidates': count, 'noncoplanar_segment_crossings': crossings,
            'max_intersection_chord_m': max_chord, 'median_chord_m': chords[len(chords) // 2] if chords else 0,
            'crossings_over_1cm': sum(1 for c in chords if c > 0.01), 'crossings_over_3cm': sum(1 for c in chords if c > 0.03),
            'by_joints': dict(by.most_common(12)),
        })
        print('%s frame %d: %d wing triangles, %d crossings (largest %.1f cm, %d over 1 cm)' % (clip, frame, wing_tris, crossings, max_chord * 100, report['frames'][-1]['crossings_over_1cm']))
out.write_text(json.dumps(report, indent=1) + '\n')
print('wrote', out)
