# Matte clay tea mug + saucer, in blue and pink, with tea bag, string and yellow tag.
# Run:  blender --background --factory-startup --python build_mug.py -- <this folder> [render]
import bpy, bmesh, math, os, sys
from mathutils import Vector, Matrix, Euler

argv = sys.argv[sys.argv.index('--') + 1:]
HERE = argv[0]
RENDER = argv[1:]                      # e.g. render pair hero   (no names = all shots)
OUT = os.path.join(HERE, 'Mug.blend')

# ---------- dimensions (metres) ----------
R, H, WALL = 0.042, 0.064, 0.005       # mug outer radius, height, wall
FOOT_R, BOT_R = 0.026, 0.016           # foot ring radius, bottom corner radius
FLOOR = 0.007
HT, HW = 0.009, 0.016                  # handle band thickness / width
H_OUT = R + 0.027                      # handle outer face
H_DROP = 0.034                         # top arm centre -> bottom arm centre
SAUCER_R, SAUCER_TOP, SAUCER_WELL = 0.071, 0.009, 0.0055
TEA_Z = H - 0.010
VOXEL = 0.0005

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.unit_settings.system = 'METRIC'; scene.unit_settings.length_unit = 'MILLIMETERS'

def srgb(hexs):
    c = [int(hexs[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return tuple(((v / 12.92) if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4) for v in c) + (1.0,)

def arc(cx, cz, r, a0, a1, n=12):
    return [(cx + r * math.cos(math.radians(a0 + (a1 - a0) * i / n)), cz + r * math.sin(math.radians(a0 + (a1 - a0) * i / n))) for i in range(n + 1)]

def lathe(bm, prof, steps=144):
    """Spin an (r, z) profile that starts and ends on the axis into a closed surface."""
    rings = []
    for r, z in prof:
        if r < 1e-7: rings.append([bm.verts.new((0, 0, z))])
        else: rings.append([bm.verts.new((r * math.cos(2 * math.pi * i / steps), r * math.sin(2 * math.pi * i / steps), z)) for i in range(steps)])
    for a, b in zip(rings, rings[1:]):
        for i in range(steps):
            j = (i + 1) % steps
            if len(a) == 1 and len(b) == 1: continue
            if len(a) == 1: bm.faces.new((a[0], b[i], b[j]))
            elif len(b) == 1: bm.faces.new((a[i], b[0], a[j]))
            else: bm.faces.new((a[i], b[i], b[j], a[j]))

def finish(bm, name, smooth=True):
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    for f in bm.faces: f.smooth = smooth
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    return me

# ---------- handle path ----------
def fillet_path(pts, radii, step=0.0008):
    """Polyline in the XZ plane with rounded corners -> dense list of Vector((x, z))."""
    out = [Vector(pts[0])]
    for i in range(1, len(pts) - 1):
        p, a, b = Vector(pts[i]), Vector(pts[i - 1]), Vector(pts[i + 1]); r = radii[i - 1]
        da, db = (a - p).normalized(), (b - p).normalized()
        half = da.angle(db) / 2
        t = r / math.tan(half)
        c = p + (da + db).normalized() * (r / math.sin(half))
        s, e = p + da * t, p + db * t
        a0, a1 = math.atan2((s - c).y, (s - c).x), math.atan2((e - c).y, (e - c).x)
        d = (a1 - a0 + math.pi) % (2 * math.pi) - math.pi
        n = max(6, int(abs(d) * r / step))
        out += [c + Vector((math.cos(a0 + d * k / n), math.sin(a0 + d * k / n))) * r for k in range(n + 1)]
    out.append(Vector(pts[-1]))
    dense = [out[0]]
    for q in out[1:]:
        seg = (q - dense[-1]).length
        if seg < 1e-6: continue
        n = max(1, int(seg / step)); p0 = dense[-1]
        dense += [p0.lerp(q, k / n) for k in range(1, n + 1)]
    return dense

ZT = H - HT / 2                         # top arm centreline: its top face is flush with the rim
ZB = ZT - H_DROP
XO = H_OUT - HT / 2
X_IN = R - 0.004
R1, R2 = 0.0105, 0.0135
PATH = fillet_path([(X_IN, ZT), (XO, ZT), (XO, ZB), (X_IN, ZB)], [R1, R2])
SLEN = [0.0]
for a, b in zip(PATH, PATH[1:]): SLEN.append(SLEN[-1] + (b - a).length)
LTOT = SLEN[-1]

def frame(i):
    a, b = PATH[max(i - 1, 0)], PATH[min(i + 1, len(PATH) - 1)]
    t = (b - a).normalized()
    return t, Vector((-t.y, t.x)) * -1 if False else Vector((t.y, -t.x)) * -1   # placeholder, replaced below

def frame(i):
    a, b = PATH[max(i - 1, 0)], PATH[min(i + 1, len(PATH) - 1)]
    t = (b - a).normalized()
    n = Vector((-t.y, t.x))             # in-plane normal pointing out of the loop (up on the top arm)
    return t, n

def build_handle(bm, seg=28, power=3.2):
    rings = []
    for i, c in enumerate(PATH):
        t, n = frame(i)
        d = min(SLEN[i], LTOT - SLEN[i]) - 0.004           # distance from the body surface
        k = max(0.0, min(1.0, 1 - d / 0.011)); k = k * k * (3 - 2 * k)
        w = HW * (1 + 0.55 * k)                            # flares into the body, pinched just outside it
        th = HT * (1 + 0.45 * k)
        top_arm = SLEN[i] < LTOT / 2
        c2 = c - n * ((th - HT) / 2) if top_arm else c     # top arm only grows downwards: stays flush with the rim
        ring = []
        for j in range(seg):
            a = 2 * math.pi * j / seg
            cs, sn = math.cos(a), math.sin(a)
            y = (w / 2) * math.copysign(abs(cs) ** (2 / power), cs)
            m = (th / 2) * math.copysign(abs(sn) ** (2 / power), sn)
            p = c2 + n * m
            ring.append(bm.verts.new((p.x, y, p.y)))
        rings.append(ring)
    for a, b in zip(rings, rings[1:]):
        for j in range(seg): bm.faces.new((a[j], a[(j + 1) % seg], b[(j + 1) % seg], b[j]))
    bm.faces.new(rings[0]); bm.faces.new(rings[-1])

# ---------- mug ----------
def mug_mesh():
    rf = 0.002
    prof = [(0, 0.0018), (FOOT_R - 0.0045, 0.0018), (FOOT_R - 0.0035, 0.0010), (FOOT_R - 0.0025, 0.0), (FOOT_R, 0.0)]
    prof += arc(FOOT_R, BOT_R, BOT_R, -90, 0, 20)[1:]
    prof += [(R, z) for z in (0.026, 0.036, 0.046, 0.056)]
    prof += arc(R - rf, H - rf, rf, 0, 90, 6) + arc(R - WALL + rf, H - rf, rf, 90, 180, 6)
    prof += [(R - WALL, z) for z in (0.052, 0.042, 0.032)]
    prof += arc(R - WALL - 0.012, FLOOR + 0.012, 0.012, 0, -90, 16)
    prof += [(0, FLOOR)]
    bm = bmesh.new(); lathe(bm, prof); build_handle(bm)
    raw = bpy.data.objects.new('raw', finish(bm, 'raw')); scene.collection.objects.link(raw)
    m = raw.modifiers.new('Remesh', 'REMESH'); m.mode = 'VOXEL'; m.voxel_size = VOXEL; m.adaptivity = 0.0; m.use_smooth_shade = True
    s = raw.modifiers.new('Smooth', 'SMOOTH'); s.factor = 0.5; s.iterations = 6
    me = bpy.data.meshes.new_from_object(raw.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    me.name = 'Mug'
    for p in me.polygons: p.use_smooth = True
    old = raw.data; bpy.data.objects.remove(raw); bpy.data.meshes.remove(old)
    return me

def saucer_mesh():
    er = SAUCER_TOP / 2
    prof = [(0, 0.0), (SAUCER_R - er - 0.001, 0.0)] + arc(SAUCER_R - er, er, er, -90, 90, 18)
    r_hi, r_lo = 0.056, 0.046
    for i in range(1, 15):
        k = i / 14; s = k * k * (3 - 2 * k)
        prof.append((r_hi + (r_lo - r_hi) * k, SAUCER_TOP + (SAUCER_WELL - SAUCER_TOP) * s))
    prof += [(0.03, SAUCER_WELL), (0, SAUCER_WELL)]
    bm = bmesh.new(); lathe(bm, prof, 192)
    return finish(bm, 'Saucer')

def tea_mesh():
    bm = bmesh.new(); lathe(bm, [(0, FLOOR - 0.0003), (R - WALL + 0.0003, FLOOR - 0.0003), (R - WALL + 0.0003, TEA_Z), (0, TEA_Z)], 96)
    me = finish(bm, 'Tea')
    for p in me.polygons: p.use_smooth = False
    return me

def bag_mesh(w=0.040, l=0.048, th=0.0075, nx=20, ny=24):
    bm = bmesh.new()
    for side in (1, -1):
        grid = [[None] * (ny + 1) for _ in range(nx + 1)]
        for i in range(nx + 1):
            for j in range(ny + 1):
                u, v = 2 * i / nx - 1, 2 * j / ny - 1
                h = (th / 2) * (1 - abs(u) ** 2.5) ** 0.6 * (1 - abs(v) ** 2.5) ** 0.6
                grid[i][j] = bm.verts.new((u * l / 2, v * w / 2, side * h))
        for i in range(nx):
            for j in range(ny): bm.faces.new((grid[i][j], grid[i + 1][j], grid[i + 1][j + 1], grid[i][j + 1]))
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
    return finish(bm, 'Tea bag')

def tag_mesh(w=0.013, l=0.018, clip=0.003, th=0.0004):
    bm = bmesh.new()
    outline = [(-w / 2, -l), (w / 2, -l), (w / 2, -clip), (w / 2 - clip, 0), (-w / 2 + clip, 0), (-w / 2, -clip)]
    slot = [(-0.0022, -0.0036), (0.0022, -0.0036), (0.0022, -0.0026), (-0.0022, -0.0026)]
    ov = [bm.verts.new((0, y, z)) for y, z in outline]; sv = [bm.verts.new((0, y, z)) for y, z in slot]
    # ring of quads/tris around the slot so the hole stays open
    for a, b, c, d in ((ov[0], ov[1], sv[1], sv[0]), (ov[1], ov[2], sv[2], sv[1]), (ov[5], ov[0], sv[0], sv[3])):
        bm.faces.new((a, b, c, d))
    bm.faces.new((ov[2], ov[3], ov[4], ov[5], sv[3], sv[2]))
    ret = bmesh.ops.extrude_face_region(bm, geom=bm.faces[:])
    bmesh.ops.translate(bm, verts=[v for v in ret['geom'] if isinstance(v, bmesh.types.BMVert)], vec=(th, 0, 0))
    me = finish(bm, 'Tag', smooth=False)
    return me

# string: from the bag, over the rim, along the handle's top and down its outer face to the tag
BAG_DIR = Vector((math.cos(math.radians(60)), 0, math.sin(math.radians(60))))
BAG_C = Vector((0.016, 0.0, 0.0318))
BAG_TOP = BAG_C + BAG_DIR * 0.0235
TAG_TOP_Z = 0.0375
def string_points():
    off = HT / 2 + 0.00012
    pts = [BAG_TOP, Vector((0.0325, 0, 0.0585)), Vector((R - WALL - 0.0003, 0, H - 0.0022)), Vector((R - WALL + 0.0006, 0, H - 0.0002)), Vector((R - WALL / 2, 0, H + 0.00014))]
    for i, c in enumerate(PATH):
        if SLEN[i] > LTOT / 2 and c.x < XO - 1e-5: break       # stop where the outer face starts curving back
        if c.x < R - 0.001: continue
        t, n = frame(i); p = c + n * off
        pts.append(Vector((p.x, 0, p.y)))
    x = pts[-1].x + 0.0002
    pts += [Vector((x, 0, TAG_TOP_Z + 0.002)), Vector((x, 0, TAG_TOP_Z - 0.0030))]
    return pts, x

def string_curve():
    pts, x = string_points()
    cu = bpy.data.curves.new('String', 'CURVE'); cu.dimensions = '3D'
    sp = cu.splines.new('NURBS'); sp.points.add(len(pts) - 1)
    for p, q in zip(sp.points, pts): p.co = (q.x, q.y, q.z, 1.0)
    sp.use_endpoint_u = True; sp.order_u = 4
    cu.resolution_u = 4; cu.bevel_depth = 0.00042; cu.bevel_resolution = 3; cu.use_fill_caps = True
    return cu, x

# ---------- materials ----------
def new_mat(name):
    m = bpy.data.materials.new(name)
    try: m.use_nodes = True
    except Exception: pass
    nt = m.node_tree; nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial'); bsdf = nt.nodes.new('ShaderNodeBsdfPrincipled')
    nt.links.new(bsdf.outputs[0], out.inputs['Surface'])
    return m, nt, bsdf, out

def mixc(nt, fac, a, b):
    n = nt.nodes.new('ShaderNodeMix'); n.data_type = 'RGBA'
    for sock, v in ((n.inputs[0], fac), (n.inputs[6], a), (n.inputs[7], b)):
        if isinstance(v, bpy.types.NodeSocket): nt.links.new(v, sock)
        else: sock.default_value = v
    return n.outputs[2]

def ramp(nt, src, lo, hi):
    n = nt.nodes.new('ShaderNodeMapRange'); n.interpolation_type = 'SMOOTHSTEP'
    nt.links.new(src, n.inputs[0]); n.inputs[1].default_value = lo; n.inputs[2].default_value = hi
    return n.outputs[0]

def noise(nt, vec, scale, detail=2.0, rough=0.5):
    n = nt.nodes.new('ShaderNodeTexNoise'); nt.links.new(vec, n.inputs['Vector'])
    n.inputs['Scale'].default_value = scale; n.inputs['Detail'].default_value = detail; n.inputs['Roughness'].default_value = rough
    return n.outputs[0]

def engraving(nt, img, empty, w, l):
    """Flat projection of a height map from an empty's local XY; returns (height, 0..1 cut mask)."""
    tc = nt.nodes.new('ShaderNodeTexCoord'); tc.object = empty
    mp = nt.nodes.new('ShaderNodeMapping'); nt.links.new(tc.outputs['Object'], mp.inputs['Vector'])
    mp.inputs['Scale'].default_value = (1 / w, 1 / l, 1); mp.inputs['Location'].default_value = (0.5, 0.5, 0)
    tex = nt.nodes.new('ShaderNodeTexImage'); tex.image = img; tex.extension = 'CLIP'; tex.interpolation = 'Cubic'
    nt.links.new(mp.outputs[0], tex.inputs['Vector'])
    sep = nt.nodes.new('ShaderNodeSeparateXYZ'); nt.links.new(tc.outputs['Object'], sep.inputs[0])
    near = nt.nodes.new('ShaderNodeMath'); near.operation = 'GREATER_THAN'; nt.links.new(sep.outputs['Z'], near.inputs[0]); near.inputs[1].default_value = -0.0025
    inv = nt.nodes.new('ShaderNodeMath'); inv.operation = 'SUBTRACT'; inv.inputs[0].default_value = 1.0; nt.links.new(tex.outputs['Color'], inv.inputs[1])
    # CLIP gives black outside the image -> use alpha to keep "outside" uncut
    cut = nt.nodes.new('ShaderNodeMath'); cut.operation = 'MULTIPLY'; nt.links.new(inv.outputs[0], cut.inputs[0]); nt.links.new(tex.outputs['Alpha'], cut.inputs[1])
    cut2 = nt.nodes.new('ShaderNodeMath'); cut2.operation = 'MULTIPLY'; nt.links.new(cut.outputs[0], cut2.inputs[0]); nt.links.new(near.outputs[0], cut2.inputs[1])
    return cut2.outputs[0]

def clay(name, main, second, third, engr):
    """Matte unglazed clay: cloudy pigment, fine grain, pin-prick pits, engraved lettering."""
    m, nt, bsdf, out = new_mat(name)
    tc = nt.nodes.new('ShaderNodeTexCoord'); P = tc.outputs['Object']
    cloud = ramp(nt, noise(nt, P, 22, 3, 0.55), 0.38, 0.66)
    cloud2 = ramp(nt, noise(nt, P, 55, 2, 0.5), 0.45, 0.72)
    col = mixc(nt, cloud, srgb(main), srgb(second))
    col = mixc(nt, cloud2, col, srgb(third))
    grain = noise(nt, P, 2600, 2, 0.6)
    tone = nt.nodes.new('ShaderNodeHueSaturation'); nt.links.new(col, tone.inputs['Color'])
    nt.links.new(ramp(nt, grain, 0.2, 0.8), tone.inputs['Value']); vr = tone.inputs['Value'].links[0].from_node
    vr.inputs[3].default_value = 0.93; vr.inputs[4].default_value = 1.06
    pits = ramp(nt, noise(nt, P, 900, 1, 0.5), 0.70, 0.76)
    cut = None
    for img, empty, w, l in engr:
        c = engraving(nt, img, empty, w, l)
        if cut is None: cut = c
        else:
            a = nt.nodes.new('ShaderNodeMath'); a.operation = 'MAXIMUM'; nt.links.new(cut, a.inputs[0]); nt.links.new(c, a.inputs[1]); cut = a.outputs[0]
    shade = nt.nodes.new('ShaderNodeMath'); shade.operation = 'MULTIPLY_ADD'
    nt.links.new(cut, shade.inputs[0]); shade.inputs[1].default_value = 0.30; nt.links.new(pits, shade.inputs[2])
    dark = mixc(nt, shade.outputs[0], tone.outputs['Color'], (0.0, 0.0, 0.0, 1.0)); dn = dark.node
    dn.blend_type = 'MIX'
    # scale the darkening: pits ~12 %, engraving ~30 %
    sc = nt.nodes.new('ShaderNodeMath'); sc.operation = 'MULTIPLY'; nt.links.new(shade.outputs[0], sc.inputs[0]); sc.inputs[1].default_value = 0.35
    for lk in list(dn.inputs[0].links): nt.links.remove(lk)
    nt.links.new(sc.outputs[0], dn.inputs[0])
    nt.links.new(dark, bsdf.inputs['Base Color'])
    bsdf.inputs['Roughness'].default_value = 0.88
    bsdf.inputs['Specular IOR Level'].default_value = 0.25
    bsdf.inputs['Sheen Weight'].default_value = 0.25; bsdf.inputs['Sheen Roughness'].default_value = 0.6
    b1 = nt.nodes.new('ShaderNodeBump'); b1.inputs['Strength'].default_value = 0.35; b1.inputs['Distance'].default_value = 0.00012; nt.links.new(grain, b1.inputs['Height'])
    b2 = nt.nodes.new('ShaderNodeBump'); b2.invert = True; b2.inputs['Strength'].default_value = 0.6; b2.inputs['Distance'].default_value = 0.00025
    nt.links.new(pits, b2.inputs['Height']); nt.links.new(b1.outputs[0], b2.inputs['Normal'])
    b3 = nt.nodes.new('ShaderNodeBump'); b3.invert = True; b3.inputs['Strength'].default_value = 1.0; b3.inputs['Distance'].default_value = 0.0006
    nt.links.new(cut, b3.inputs['Height']); nt.links.new(b2.outputs[0], b3.inputs['Normal'])
    nt.links.new(b3.outputs[0], bsdf.inputs['Normal'])
    return m

def simple(name, color, rough, **kw):
    m, nt, bsdf, out = new_mat(name)
    bsdf.inputs['Base Color'].default_value = color; bsdf.inputs['Roughness'].default_value = rough
    for k, v in kw.items(): bsdf.inputs[k].default_value = v
    return m, nt, bsdf, out

M_PAPER, nt, b, _ = simple('Tea bag paper', (0.86, 0.85, 0.82, 1), 0.75)
fib = noise(nt, nt.nodes.new('ShaderNodeTexCoord').outputs['Object'], 1800, 3, 0.6)
bp = nt.nodes.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = 0.25; bp.inputs['Distance'].default_value = 0.0001
nt.links.new(fib, bp.inputs['Height']); nt.links.new(bp.outputs[0], b.inputs['Normal'])
b.inputs['Subsurface Weight'].default_value = 0.3; b.inputs['Subsurface Radius'].default_value = (0.002, 0.002, 0.002); b.inputs['Subsurface Scale'].default_value = 1.0
M_STRING = simple('String', (0.9, 0.9, 0.88, 1), 0.7)[0]
M_TAG = simple('Tag yellow', srgb('#E9C61B'), 0.55)[0]
M_TEA, nt, b, out = simple('Tea', (1, 1, 1, 1), 0.0, **{'Transmission Weight': 1.0, 'IOR': 1.333})
va = nt.nodes.new('ShaderNodeVolumeAbsorption'); va.inputs['Color'].default_value = (0.80, 0.42, 0.10, 1); va.inputs['Density'].default_value = 300
nt.links.new(va.outputs[0], out.inputs['Volume'])
M_GROUND = simple('Backdrop', (0.86, 0.86, 0.87, 1), 0.6)[0]

IMG_V = bpy.data.images.load(os.path.join(HERE, 'textures', 'engraving_vertical.png'))
IMG_H = bpy.data.images.load(os.path.join(HERE, 'textures', 'engraving_horizontal.png'))
for im in (IMG_V, IMG_H): im.colorspace_settings.name = 'Non-Color'; im.pack()

# ---------- assemble ----------
ME_MUG, ME_SAUCER, ME_TEA, ME_BAG, ME_TAG = mug_mesh(), saucer_mesh(), tea_mesh(), bag_mesh(), tag_mesh()
CU_STRING, STRING_X = string_curve()
print('mug polys:', len(ME_MUG.polygons))

def add(name, data, col, parent=None, mat=None, loc=(0, 0, 0), rot=(0, 0, 0)):
    o = bpy.data.objects.new(name, data); col.objects.link(o)
    o.parent = parent; o.location = loc; o.rotation_euler = rot
    if mat is not None:
        if not o.data.materials: o.data.materials.append(None)
        o.material_slots[0].link = 'OBJECT'; o.material_slots[0].material = mat   # shared mesh, per-object colour
    return o

TEXT_AZ = math.radians(-100)
def make_set(label, colors, loc, yaw):
    col = bpy.data.collections.new('Mug ' + label); scene.collection.children.link(col)
    root = add('Mug set ' + label, None, col, loc=loc, rot=(0, 0, yaw)); root.empty_display_size = 0.02
    e_mug = add('Engraving mug ' + label, None, col, root, loc=(R * math.cos(TEXT_AZ), R * math.sin(TEXT_AZ), SAUCER_WELL + 0.027),
                rot=Matrix((( -math.sin(TEXT_AZ), 0, math.cos(TEXT_AZ)), (math.cos(TEXT_AZ), 0, math.sin(TEXT_AZ)), (0, 1, 0))).to_euler())
    az = math.radians(-28)
    e_sau = add('Engraving saucer ' + label, None, col, root, loc=(0.0625 * math.cos(az), 0.0625 * math.sin(az), SAUCER_TOP), rot=(0, 0, az + math.pi / 2))
    for e in (e_mug, e_sau): e.empty_display_size = 0.004; e.hide_render = True
    mat = clay('Clay ' + label, *colors, [(IMG_V, e_mug, 0.0034, 0.0272), (IMG_H, e_sau, 0.0176, 0.0022)])
    saucer = add('Saucer ' + label, ME_SAUCER, col, root, mat)
    mug = add('Mug ' + label, ME_MUG, col, root, mat, loc=(0, 0, SAUCER_WELL))
    tea = add('Tea ' + label, ME_TEA, col, mug, M_TEA)
    bag = add('Tea bag ' + label, ME_BAG, col, mug, M_PAPER, loc=BAG_C, rot=(0, -math.radians(60), 0))
    string = add('String ' + label, CU_STRING, col, mug, M_STRING)
    tag = add('Tag ' + label, ME_TAG, col, mug, M_TAG, loc=(STRING_X + 0.0003, 0, TAG_TOP_Z), rot=(math.radians(5), 0, 0))
    return dict(root=root, saucer=saucer, mug=mug, tea=tea, bag=bag, string=string, tag=tag)

BLUE = make_set('Blue', ('#7C9CB6', '#8B8FA2', '#6CA6CF'), (0.072, -0.070, 0), math.radians(168))
PINK = make_set('Pink', ('#DDA5A3', '#D2978F', '#E6B3B4'), (-0.062, 0.072, 0), math.radians(12))

# ---------- stage ----------
stage = bpy.data.collections.new('Stage'); scene.collection.children.link(stage)
bpy.ops.mesh.primitive_plane_add(size=6); ground = bpy.context.object; ground.name = 'Backdrop'
for c in list(ground.users_collection): c.objects.unlink(ground)
stage.objects.link(ground); ground.data.materials.append(M_GROUND)

def light(name, loc, size, power, color=(1, 1, 1), target=(0, 0, 0.03)):
    l = bpy.data.lights.new(name, 'AREA'); l.shape = 'SQUARE'; l.size = size; l.energy = power; l.color = color
    o = bpy.data.objects.new(name, l); stage.objects.link(o); o.location = loc
    o.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    return o
light('Key', (-0.55, 0.45, 0.80), 0.9, 55)
light('Fill', (0.70, -0.50, 0.55), 1.2, 14, (1.0, 0.97, 0.94))
light('Top', (0.05, 0.0, 1.0), 1.4, 12)

world = bpy.data.worlds.new('Studio'); scene.world = world
try: world.use_nodes = True
except Exception: pass
bg = next(n for n in world.node_tree.nodes if n.type == 'BACKGROUND')
bg.inputs['Color'].default_value = (0.9, 0.9, 0.92, 1); bg.inputs['Strength'].default_value = 0.75

def camera(name, pos, target, lens, up=None, fstop=None, focus=None):
    cd = bpy.data.cameras.new(name); cd.lens = lens; cd.sensor_width = 36; cd.clip_start = 0.01; cd.clip_end = 20
    o = bpy.data.objects.new(name, cd); stage.objects.link(o); o.location = pos
    d = Vector(target) - Vector(pos)
    if up is None: o.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
    else:
        z = -d.normalized(); x = Vector(up).cross(z).normalized(); y = z.cross(x)
        o.rotation_euler = Matrix((x, y, z)).transposed().to_euler()
    if fstop:
        cd.dof.use_dof = True; cd.dof.aperture_fstop = fstop; cd.dof.focus_distance = (Vector(focus or target) - Vector(pos)).length
    return o

def polar(az, el, dist): a, e = math.radians(az), math.radians(el); return Vector((math.cos(a) * math.cos(e), math.sin(a) * math.cos(e), math.sin(e))) * dist
bw, pw = BLUE['root'].matrix_basis, PINK['root'].matrix_basis
CAMS = {
    'pair': camera('Cam pair', (0.02, -0.62, 0.74), (0.005, 0.0, 0.02), 85),
    'hero': camera('Cam hero blue', bw @ (Vector((0, 0, 0.03)) + polar(-118, 37, 0.50)), bw @ Vector((0.004, 0, 0.028)), 85),
    'handle': camera('Cam handle closeup', bw @ (Vector((0.05, 0, 0.04)) + polar(62, 36, 0.24)), bw @ Vector((0.046, -0.004, 0.040)), 85, fstop=5.6, focus=bw @ Vector((0.066, 0, 0.05))),
    'under': camera('Cam underside pink', pw @ Vector((0.012, 0, -0.42)), pw @ Vector((0.012, 0, 0.0)), 85, up=pw.to_3x3() @ Vector((-1, 0, 0))),
}
scene.camera = CAMS['pair']

# ---------- render settings ----------
scene.render.engine = 'CYCLES'
try:
    prefs = bpy.context.preferences.addons['cycles'].preferences
    prefs.compute_device_type = 'METAL'; prefs.get_devices()
    for d in prefs.devices: d.use = True
    scene.cycles.device = 'GPU'
except Exception as ex: print('GPU not set:', ex)
scene.cycles.samples = 192; scene.cycles.use_denoising = True
scene.cycles.max_bounces = 10; scene.cycles.transmission_bounces = 8; scene.cycles.volume_bounces = 0
scene.render.resolution_x, scene.render.resolution_y = 1040, 1300
scene.view_settings.view_transform = 'Standard'; scene.view_settings.look = 'None'
scene.render.image_settings.file_format = 'PNG'

# which props show in which shot (the saved file is left in the "pair" state)
def stage_shot(name):
    for s in (BLUE, PINK):
        for o in s.values(): o.hide_render = False; o.hide_viewport = False
    ground.hide_render = False
    if name in ('hero', 'handle'):
        BLUE['tea'].hide_render = True                      # empty cup with the dry tea bag, as in the reference
        for o in PINK.values(): o.hide_render = True
    if name == 'under':
        ground.hide_render = True
        for o in list(BLUE.values()) + [PINK['saucer'], PINK['tea'], PINK['bag'], PINK['string'], PINK['tag']]: o.hide_render = True
    scene.camera = CAMS[name]

if RENDER and RENDER[0] == 'render':
    os.makedirs(os.path.join(HERE, 'renders'), exist_ok=True)
    scale = 100
    names = [n for n in RENDER[1:] if n in CAMS] or list(CAMS)
    for a in RENDER[1:]:
        if a.endswith('%'): scale = int(a[:-1])
    scene.render.resolution_percentage = scale
    for n in names:
        stage_shot(n)
        scene.render.filepath = os.path.join(HERE, 'renders', 'mug_' + n + '.png')
        bpy.ops.render.render(write_still=True)
    scene.render.resolution_percentage = 100

stage_shot('pair')
for s in (BLUE, PINK): s['tea'].hide_viewport = False
bpy.ops.wm.save_as_mainfile(filepath=OUT)
print('saved', OUT)
