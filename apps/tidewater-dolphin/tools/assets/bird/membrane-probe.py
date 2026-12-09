"""membrane-probe.py: does re-weighting the wing's folding knuckle cure its crossings? (05 Bird, 2026-12-09)

The lab's audit puts nine tenths of the Pteranodon's wing crossings in the folded poses on the skin
that hangs on metacarpal_IV and wing_phalanx_1: where the wing finger folds back at the knuckle.
This tries a set of re-weightings of that region ON A COPY IN MEMORY (nothing is saved) and counts
the lab's crossings for each, in the folded pose, the flap and the glide:

  smooth:R,F     R rounds of smoothing the weights between the two joints over the band where both
                 pull (each vertex moved a share F toward the mean of its neighbours)
  wide:N         the band grown by N rings of neighbours before smoothing
  sharpen:P      the opposite: each vertex's share between the two joints pushed toward the nearer
                 joint (power P)
  pair:D         every wing vertex takes the weights of its opposite number on the membrane's other
                 skin, where there is one within D metres in the bind pose (the two skins then move as one)

  blender -b -Y -t 4 --python membrane-probe.py -- <file.glb> <out.json> <launch clip> <flap clip> <glide clip> <variant> [<variant> …]
  a variant is steps joined by '+', e.g.  pair:0.012+wide:2+smooth:6,0.5
"""
import bpy, bmesh, json, sys
from mathutils.bvhtree import BVHTree
from mathutils.geometry import intersect_ray_tri
from mathutils import kdtree
from pathlib import Path

args = sys.argv[sys.argv.index('--') + 1:]
src, out = Path(args[0]).resolve(), Path(args[1]).resolve()
CLIPS = {'launch': args[2], 'flap': args[3], 'glide': args[4]}
variants = args[5:]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(src))
scene = bpy.context.scene
WING = ['humerus', 'radius', 'wing', 'metacarpal']
body = max((o for o in scene.objects if o.type == 'MESH'), key=lambda o: len(o.data.vertices))
me = body.data
names = {g.index: g.name for g in body.vertex_groups}
by_name = {n: i for i, n in names.items()}
orig = [{g.group: g.weight for g in v.groups} for v in me.vertices]
bm = bmesh.new(); bm.from_mesh(me); bm.verts.ensure_lookup_table()
nbr = [[e.other_vert(v).index for e in v.link_edges] for v in bm.verts]
normals = [v.normal.copy() for v in bm.verts]
cos = [v.co.copy() for v in bm.verts]
bm.free()

def set_weights(W):
    for i, w in enumerate(W):
        for g in body.vertex_groups:
            if g.index in w and w[g.index] > 1e-6:
                g.add([i], w[g.index], 'REPLACE')
            elif g.index in orig[i] or g.index in w:
                try: g.remove([i])
                except RuntimeError: pass
    me.update()

def crossings(clip, frame):
    for o in scene.objects:
        if o.animation_data:
            o.animation_data.action = None
            for tr in o.animation_data.nla_tracks:
                tr.mute = tr.name != clip
    scene.frame_set(frame + 1); scene.frame_set(frame); bpy.context.view_layer.update()
    deps = bpy.context.evaluated_depsgraph_get()
    total = big = 0; mx = 0.0
    for o in scene.objects:
        if o.type != 'MESH':
            continue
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
                    for k in range(3):
                        o0 = coords[s[k]]; d = coords[s[(k + 1) % 3]] - o0
                        h = intersect_ray_tri(*(coords[x] for x in t), d, o0, True)
                        if h is not None and 1e-6 < (h - o0).length < d.length - 1e-6: hits.append(h)
                if len(hits) >= 2:
                    c = max((x - y).length for x in hits for y in hits)
                    if c > 1e-5:
                        total += 1; mx = max(mx, c); big += c > 0.01
        ev.to_mesh_clear()
    return {'crossings': total, 'over_1cm': big, 'largest_cm': round(mx * 100, 2)}

def norm(w):
    s = sum(w.values())
    return {k: v / s for k, v in w.items() if v / s > 1e-4} if s > 0 else w

def apply(variant):
    W = [dict(w) for w in orig]
    for step in variant.split('+'):
        kind, _, arg = step.partition(':')
        if kind == 'none':
            continue
        if kind == 'pair':
            D = float(arg)
            wing = [i for i, w in enumerate(W) if sum(v for g, v in w.items() if any(s in names[g].lower() for s in WING)) > .6]
            kd = kdtree.KDTree(len(wing))
            for j, i in enumerate(wing): kd.insert(cos[i], j)
            kd.balance()
            done = set()
            for i in wing:
                if i in done: continue
                best = None
                for co, j, d in kd.find_range(cos[i], D):
                    k = wing[j]
                    if k != i and k not in done and normals[i].dot(normals[k]) < -0.3 and (best is None or d < best[1]): best = (k, d)
                if best:
                    k = best[0]
                    keys = set(W[i]) | set(W[k])
                    avg = norm({g: (W[i].get(g, 0) + W[k].get(g, 0)) / 2 for g in keys})
                    W[i] = dict(avg); W[k] = dict(avg); done.add(i); done.add(k)
            continue
        for side in ('.L', '.R'):
            ga = next((i for i, n in names.items() if n.startswith('metacarpal_IV' + side)), None)
            gb = next((i for i, n in names.items() if n.startswith('wing_phalanx_1' + side)), None)
            if ga is None or gb is None: continue
            band = {i for i, w in enumerate(W) if w.get(ga, 0) > 0.02 and w.get(gb, 0) > 0.02}
            if kind == 'wide':
                for _ in range(int(arg)):
                    band |= {n for i in band for n in nbr[i] if W[n].get(ga, 0) + W[n].get(gb, 0) > 0.5}
                apply.band = getattr(apply, 'band', {}); apply.band[side] = band
                continue
            band = getattr(apply, 'band', {}).get(side, band)
            if kind == 'smooth':
                R, F = arg.split(','); R = int(R); F = float(F)
                for _ in range(R):
                    new = {}
                    for i in band:
                        both = W[i].get(ga, 0) + W[i].get(gb, 0)
                        if both <= 0: continue
                        share = W[i].get(gb, 0) / both
                        ns = [W[n].get(gb, 0) / (W[n].get(ga, 0) + W[n].get(gb, 0)) for n in nbr[i] if W[n].get(ga, 0) + W[n].get(gb, 0) > 0.05]
                        if ns: new[i] = (1 - F) * share + F * sum(ns) / len(ns)
                    for i, share in new.items():
                        both = W[i].get(ga, 0) + W[i].get(gb, 0)
                        W[i][ga] = both * (1 - share); W[i][gb] = both * share
            elif kind == 'sharpen':
                P = float(arg)
                for i in band:
                    both = W[i].get(ga, 0) + W[i].get(gb, 0)
                    if both <= 0: continue
                    share = W[i].get(gb, 0) / both
                    share = share ** P / (share ** P + (1 - share) ** P)
                    W[i][ga] = both * (1 - share); W[i][gb] = both * share
    apply.band = {}
    return [norm(w) for w in W]

report = {'file': str(src), 'variants': []}
for v in variants:
    W = apply(v)
    changed = sum(1 for a, b in zip(W, orig) if any(abs(a.get(g, 0) - b.get(g, 0)) > 1e-3 for g in set(a) | set(b)))
    set_weights(W)
    row = {'variant': v, 'vertices_changed': changed, 'launch': crossings(CLIPS['launch'], 8), 'flap': crossings(CLIPS['flap'], 8), 'glide': crossings(CLIPS['glide'], 8)}
    report['variants'].append(row)
    print('VARIANT', json.dumps(row))
    out.write_text(json.dumps(report, indent=1) + '\n')
set_weights(orig)
