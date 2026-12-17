import bpy, bmesh, math, os, sys
from mathutils import Vector
pi = math.pi
S = 0.001  # model is authored in millimetres
REF = sys.argv[sys.argv.index('--') + 1]
OUT = os.path.join(REF, 'XT50.blend')

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.unit_settings.system = 'METRIC'; scene.unit_settings.length_unit = 'MILLIMETERS'
col = bpy.data.collections.new('X-T50'); scene.collection.children.link(col)
root = bpy.data.objects.new('X-T50', None); col.objects.link(root); root.empty_display_size = 0.01

def mat(name, color, metallic=0.0, rough=0.5, emit=0.0):
    m = bpy.data.materials.new(name)
    try: m.use_nodes = True
    except Exception: pass
    nt = m.node_tree
    b = next((n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'), None)
    if b is None:
        b = nt.nodes.new('ShaderNodeBsdfPrincipled')
        out = next((n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL'), None) or nt.nodes.new('ShaderNodeOutputMaterial')
        nt.links.new(b.outputs[0], out.inputs[0])
    b.inputs['Base Color'].default_value = (*color, 1)
    b.inputs['Metallic'].default_value = metallic
    b.inputs['Roughness'].default_value = rough
    if emit:
        b.inputs['Emission Color'].default_value = (*color, 1); b.inputs['Emission Strength'].default_value = emit
    m.diffuse_color = (*color, 1); m.metallic = metallic; m.roughness = rough
    return m, b

SILVER, _ = mat('Silver body', (0.74, 0.74, 0.73), 0.9, 0.34)
SILVER_D, _ = mat('Silver dial', (0.62, 0.62, 0.61), 0.9, 0.42)
CHROME, _ = mat('Mount chrome', (0.70, 0.67, 0.62), 1.0, 0.22)
LEATHER, lb = mat('Leatherette', (0.018, 0.018, 0.018), 0.0, 0.72)
BLACK, _ = mat('Black plastic', (0.012, 0.012, 0.012), 0.0, 0.45)
MATTE, _ = mat('Matte black', (0.004, 0.004, 0.004), 0.0, 0.9)
GLASS, _ = mat('Screen glass', (0.01, 0.01, 0.012), 0.0, 0.06)
SENSOR, _ = mat('Sensor', (0.30, 0.10, 0.38), 0.6, 0.15)
GOLD, _ = mat('Contacts', (0.85, 0.65, 0.25), 1.0, 0.3)
YELLOW, _ = mat('AF lamp', (0.95, 0.85, 0.25), 0.0, 0.2, 0.3)
RED, _ = mat('Red index', (0.8, 0.12, 0.05), 0.0, 0.4)
INK, _ = mat('Lettering', (0.01, 0.01, 0.01), 0.0, 0.5)
# pebbled leatherette: fine noise into bump
nt = LEATHER.node_tree
tc = nt.nodes.new('ShaderNodeTexCoord'); nz = nt.nodes.new('ShaderNodeTexNoise'); bp = nt.nodes.new('ShaderNodeBump')
nz.inputs['Scale'].default_value = 1400; nz.inputs['Detail'].default_value = 3
bp.inputs['Strength'].default_value = 0.45; bp.inputs['Distance'].default_value = 0.0004
nt.links.new(tc.outputs['Object'], nz.inputs['Vector']); nt.links.new(nz.outputs[0], bp.inputs['Height']); nt.links.new(bp.outputs[0], lb.inputs['Normal'])

TEX = os.path.join(REF, 'textures')
def img(fn, data=False):
    i = bpy.data.images.load(os.path.join(TEX, fn), check_existing=True)
    if data: i.colorspace_settings.name = 'Non-Color'
    return i
def normal_tex(m, fn, strength):
    nt = m.node_tree; b = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
    for l in list(b.inputs['Normal'].links): nt.links.remove(l)
    t = nt.nodes.new('ShaderNodeTexImage'); t.image = img(fn, True)
    nm = nt.nodes.new('ShaderNodeNormalMap'); nm.inputs['Strength'].default_value = strength
    nt.links.new(t.outputs['Color'], nm.inputs['Color']); nt.links.new(nm.outputs['Normal'], b.inputs['Normal'])
def color_tex(name, fn, metallic, rough):
    m, b = mat(name, (0.7, 0.7, 0.7), metallic, rough)
    t = m.node_tree.nodes.new('ShaderNodeTexImage'); t.image = img(fn)
    m.node_tree.links.new(t.outputs['Color'], b.inputs['Base Color'])
    return m
normal_tex(LEATHER, 'leather_normal.png', 1.0)
for _m in (SILVER, SILVER_D): normal_tex(_m, 'metal_normal.png', 0.22)
lb.inputs['Roughness'].default_value = 0.62
DIAL_FILM = color_tex('Dial face film', 'dial_film.png', 0.75, 0.42)
DIAL_SHUTTER = color_tex('Dial face shutter', 'dial_shutter.png', 0.75, 0.42)
DIAL_EXP = color_tex('Dial face exposure', 'dial_exposure.png', 0.75, 0.42)
WHITE, _ = mat('Label white', (0.85, 0.85, 0.83), 0.0, 0.5)
GLASS.node_tree.nodes  # screen glass gets a clear coat below
for _n in GLASS.node_tree.nodes:
    if _n.type == 'BSDF_PRINCIPLED' and 'Coat Weight' in _n.inputs: _n.inputs['Coat Weight'].default_value = 1.0
ROT = {'BT': (pi / 2, 0, pi), 'Z': (0, 0, 0), 'F': (pi / 2, 0, 0), 'B': (-pi / 2, 0, 0), 'L': (0, pi / 2, 0), 'R': (0, -pi / 2, 0), 'D': (pi, 0, 0)}

def bevel(o, w, segs=3):
    md = o.modifiers.new('Bevel', 'BEVEL'); md.width = w * S; md.segments = segs
    md.limit_method = 'ANGLE'; md.angle_limit = math.radians(40)

def add(name, bm, m, loc=(0, 0, 0), axis='Z', bev=0, segs=3, smooth=35, tile=10.0, disc=0):
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.normal_update()
    uvl = bm.loops.layers.uv.new('UVMap')
    for f in bm.faces:
        n = f.normal; ax = max(range(3), key=lambda i: abs(n[i]))
        for l in f.loops:
            c = l.vert.co
            if disc: l[uvl].uv = (c.x / (2 * disc) + 0.5, c.y / (2 * disc) + 0.5)
            elif ax == 2: l[uvl].uv = (c.x / tile, c.y / tile)
            elif ax == 0: l[uvl].uv = (c.y / tile, c.z / tile)
            else: l[uvl].uv = (c.x / tile, c.z / tile)
    bmesh.ops.scale(bm, vec=(S, S, S), verts=bm.verts)
    ang = math.radians(smooth)
    for e in bm.edges:
        if len(e.link_faces) == 2: e.smooth = e.calc_face_angle(0) < ang
    for f in bm.faces: f.smooth = True
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(name, me); col.objects.link(o); o.parent = root
    o.location = Vector(loc) * S; o.rotation_euler = ROT[axis] if isinstance(axis, str) else axis
    me.materials.append(m)
    if bev: bevel(o, bev, segs)
    return o

def extrude(pts, z0, z1):
    bm = bmesh.new()
    a = [bm.verts.new((x, y, z0)) for x, y in pts]; b = [bm.verts.new((x, y, z1)) for x, y in pts]
    n = len(pts)
    bm.faces.new(a[::-1]); bm.faces.new(b)
    for i in range(n): bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))
    return bm

def outline(w, d, r, n=10):
    pts = []
    for cx, cy, a0 in ((w / 2 - r, d / 2 - r, 0), (-w / 2 + r, d / 2 - r, 90), (-w / 2 + r, -d / 2 + r, 180), (w / 2 - r, -d / 2 + r, 270)):
        for i in range(n + 1):
            a = math.radians(a0 + 90 * i / n); pts.append((cx + r * math.cos(a), cy + r * math.sin(a)))
    return pts

def prism(name, w, d, r, z0, z1, m, loc=(0, 0, 0), **k): return add(name, extrude(outline(w, d, r), z0, z1), m, loc, **k)

def box(name, sx, sy, sz, m, loc, **k):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1); bmesh.ops.scale(bm, vec=(sx, sy, sz), verts=bm.verts)
    return add(name, bm, m, loc, **k)

def cyl(name, r, h, m, loc, axis='Z', segs=48, **k):
    bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=segs, radius1=r, radius2=r, depth=h)
    bmesh.ops.translate(bm, vec=(0, 0, h / 2), verts=bm.verts)
    return add(name, bm, m, loc, axis, **k)

def knurl(name, r, h, m, loc, n=56, depth=0.3, axis='Z', **k):
    pts = [((r if i % 2 == 0 else r - depth) * math.cos(pi * i / n), (r if i % 2 == 0 else r - depth) * math.sin(pi * i / n)) for i in range(2 * n)]
    return add(name, extrude(pts, 0, h), m, loc, axis, smooth=20, **k)

def revolve(name, prof, m, loc, axis='Z', segs=96, **k):
    bm = bmesh.new(); rings = []
    for i in range(segs):
        a = 2 * pi * i / segs; rings.append([bm.verts.new((r * math.cos(a), r * math.sin(a), h)) for r, h in prof])
    n = len(prof)
    for i in range(segs):
        A, B = rings[i], rings[(i + 1) % segs]
        for j in range(n): bm.faces.new((A[j], B[j], B[(j + 1) % n], A[(j + 1) % n]))
    return add(name, bm, m, loc, axis, **k)

def text(name, body, width, m, loc, axis='F'):
    cu = bpy.data.curves.new(name, 'FONT'); cu.body = body; cu.align_x = 'CENTER'; cu.align_y = 'CENTER'
    cu.extrude = 0.00012; cu.size = 0.005
    for f in ('/System/Library/Fonts/Supplemental/Arial Bold.ttf',):
        if os.path.exists(f):
            try: cu.font = bpy.data.fonts.load(f)
            except Exception: pass
    o = bpy.data.objects.new(name, cu); col.objects.link(o); o.parent = root; cu.materials.append(m)
    o.location = Vector(loc) * S; o.rotation_euler = ROT[axis]
    bpy.context.view_layer.update()
    s = width * S / max(o.dimensions.x, 1e-9); o.scale = (s, s, s)
    return o

W, D, R = 123.8, 35.0, 12.0
MX, MZ = 10.0, 34.0          # lens mount centre
FY, BY = -D / 2, D / 2       # front / back faces

# ── body ──
prism('Base plate', W, D, R, 0, 4, SILVER, bev=1.2)
mid = prism('Body leatherette', W, D, R, 4, 62.5, LEATHER, tile=12)
cutter = cyl('cutter', 21.5, 24.5, MATTE, (MX, -5.5, MZ), 'F', segs=96)
md = mid.modifiers.new('cut', 'BOOLEAN'); md.object = cutter; md.operation = 'DIFFERENCE'; md.solver = 'EXACT'
dg = bpy.context.evaluated_depsgraph_get(); dg.update()
new = bpy.data.meshes.new_from_object(mid.evaluated_get(dg)); mid.modifiers.clear(); old = mid.data; mid.data = new; new.name = 'Body leatherette'
bpy.data.meshes.remove(old); bpy.data.objects.remove(cutter)
bevel(mid, 0.4, 2)
prism('Top plate', W, D, R, 62.5, 73, SILVER, bev=2.2, segs=4)
prism('Front grip', 24, 12, 5.5, 4.3, 60, LEATHER, (-48, -18, 0), bev=2.5, segs=4, tile=12)
prism('Thumb rest', 16, 8, 3.5, 30, 60.5, LEATHER, (-52, BY, 0), bev=2, segs=4, tile=12)
box('Port door', 0.6, 12, 46, BLACK, (61.6, 0, 29), bev=0.25, segs=2)

# ── viewfinder hump ──
box('Hump base', 45, 38.5, 10.5, SILVER, (MX, -1.75, 67.75), bev=0.8)
bm = bmesh.new()
for x, y, z in [(MX + sx * 22.5, y, 73) for sx in (-1, 1) for y in (-21, BY)] + [(MX + sx * 14, y, 80.85) for sx in (-1, 1) for y in (-13, 15.5)]:
    bm.verts.new((x, y, z))
bmesh.ops.convex_hull(bm, input=bm.verts)
add('Hump prism', bm, SILVER, bev=1.0)
text('Logo FUJIFILM', 'FUJIFILM', 27, INK, (MX, -21.05, 67.6))
text('Logo X-T50', 'X-T50', 14.5, INK, (41, FY - 0.05, 67.2))
# hot shoe
box('Hot shoe base', 19, 19, 1, SILVER_D, (MX, 4, 81.35), bev=0.2, segs=2)
box('Hot shoe plate', 12, 17, 0.3, MATTE, (MX, 4, 81.95))
for sx in (-1, 1):
    box('Hot shoe rail', 2.2, 18, 1.4, SILVER_D, (MX + sx * 8.4, 4, 82.55), bev=0.15, segs=2)
    box('Hot shoe lip', 4.6, 18, 0.5, SILVER_D, (MX + sx * 7.2, 4, 83.45), bev=0.12, segs=2)
cyl('Hot shoe contact', 1.3, 0.2, GOLD, (MX, 3, 82.1), segs=24)
for dx, dy in ((-2.6, 7), (2.6, 7), (-2.6, -1), (2.6, -1)): cyl('Hot shoe contact', 0.7, 0.2, GOLD, (MX + dx, 3 + dy - 3, 82.1), segs=16)
# eyepiece
box('Eyepiece housing', 38, 5.5, 25, BLACK, (MX, BY + 2.25, 69), bev=2.4, segs=4)
revolve('Eyecup', [(8, 0), (12.5, 0), (12.5, 1.3), (11.5, 1.8), (8, 1.0)], BLACK, (MX, BY + 5.5, 69), 'B', segs=64)
cyl('Eyepiece glass', 8, 0.4, GLASS, (MX, BY + 5.5, 69), 'B')
knurl('Diopter dial', 3.2, 1.6, BLACK, (MX + 19, BY + 2.5, 71), n=20, depth=0.25, axis='L')

# ── lens mount ──
revolve('Mount ring', [(21.5, -1), (26.5, -1), (26.5, 3.7), (25.9, 4.3), (21.5, 4.3)], CHROME, (MX, FY, MZ), 'F')
revolve('Mount throat', [(20.9, -12), (21.5, -12), (21.5, 4.2), (20.9, 4.2)], MATTE, (MX, FY, MZ), 'F')
revolve('Bayonet lip', [(19.2, 2.0), (21.2, 2.0), (21.2, 3.1), (19.2, 3.1)], CHROME, (MX, FY, MZ), 'F')
cyl('Mount back wall', 21.5, 0.5, MATTE, (MX, -5.5, MZ), 'F', segs=96)
box('Sensor frame', 28, 0.3, 20, BLACK, (MX, -6.15, MZ), bev=0.1, segs=1)
box('Sensor', 23.5, 0.3, 15.6, SENSOR, (MX, -6.4, MZ))
for a in (45, 135, 225, 315):
    cyl('Mount screw', 1.3, 0.15, SILVER_D, (MX + 24 * math.cos(math.radians(a)), FY - 4.3, MZ + 24 * math.sin(math.radians(a))), 'F', segs=16)
for i in range(10):
    a = math.radians(243 + i * 6)
    box('Mount contact', 1.3, 0.4, 2.0, GOLD, (MX + 17.5 * math.cos(a), -6.3, MZ + 17.5 * math.sin(a)))
cyl('Mount red index', 1.0, 0.2, RED, (-10.3, FY - 4.3, 46.4), 'F', segs=16)

# ── front details ──
cyl('AF assist lamp', 2.3, 0.5, YELLOW, (-19, FY, 66), 'F', segs=32)
cyl('Lens release base', 5.6, 1.2, BLACK, (-17.7, FY, 13), 'F', bev=0.3)
cyl('Lens release button', 4.2, 3.0, BLACK, (-17.7, FY, 13), 'F', bev=0.6)
cyl('Focus mode base', 8.2, 0.8, BLACK, (46, FY, 15.7), 'F', bev=0.2)
knurl('Focus mode selector', 6.2, 3.0, BLACK, (46, FY, 15.7), n=24, depth=0.35, axis='F')
box('Focus mode lever', 2.2, 3.6, 5.5, BLACK, (46, FY - 1.8, 22.5), bev=0.5)
knurl('Front command dial', 8, 4, SILVER_D, (-42, -13.5, 62), n=44)
for sx in (-1, 1):
    cyl('Strap lug', 2.2, 4.0, SILVER, (sx * 61, 0, 61), 'L' if sx > 0 else 'R', segs=24, bev=0.4)
    revolve('Strap ring', [(3.6 + 0.6 * math.cos(2 * pi * j / 10), 0.6 * math.sin(2 * pi * j / 10)) for j in range(10)], SILVER, (sx * 66.6, 0, 59.3), 'F', segs=32)

# ── top plate controls ──
def dial(name, r, h, loc, n, face, turn=0.0):
    knurl(name, r, h, SILVER_D, loc, n=n)
    o = cyl(name + ' cap', r - 0.9, 0.5, face, (loc[0], loc[1], loc[2] + h), bev=0.2, segs=64, disc=r - 0.9)
    o.rotation_euler = (0, 0, turn)
dial('Film simulation dial', 10, 5.5, (44.8, -1, 73), 60, DIAL_FILM, pi)
dial('Shutter speed dial', 10.8, 5.5, (-24.4, 0, 73), 64, DIAL_SHUTTER, pi * 0.5)
dial('Exposure comp dial', 7.5, 4.0, (-46.7, 3.2, 73), 48, DIAL_EXP, pi)
knurl('Power collar', 6, 2.6, SILVER_D, (-42, -11, 73), n=36, depth=0.25)
box('Power lever', 3.2, 3.2, 1.6, SILVER_D, (-36.4, -14.2, 73.9), bev=0.4)
cyl('Shutter button', 3.9, 1.7, SILVER, (-42, -11, 75.6), bev=0.5, segs=48)
cyl('Shutter thread', 1.2, 0.1, MATTE, (-42, -11, 77.3), segs=20)
cyl('Fn button', 2.2, 1.0, SILVER, (-53.2, -5.5, 73), bev=0.3, segs=24)
box('Drive lever', 6, 2.2, 1.4, SILVER_D, (56.5, -1, 73.7), bev=0.4)

# ── back ──
box('LCD frame', 83, 4, 51.5, BLACK, (14, BY + 2, 27.25), bev=1.0)
box('LCD glass', 77, 0.2, 45.5, GLASS, (14, BY + 4.05, 27.25))
def button(name, x, z, r, y=BY, h=1.2, m=BLACK):
    cyl(name, r, h, m, (x, y, z), 'B', bev=0.3, segs=32)
button('Button AEL', -34.8, 44.8, 4.0)
button('Button MENU OK', -34.8, 22.5, 4.4)
button('Button DISP BACK', -34.8, 12.2, 4.0)
cyl('Joystick base', 5.0, 0.8, BLACK, (-34.8, BY, 34), 'B', bev=0.2)
knurl('Joystick', 3.2, 2.8, MATTE, (-34.8, BY, 34), n=16, depth=0.3, axis='B')
button('Button Q', -53, 47, 3.0, y=BY + 4)
button('Button DRIVE', 49, 67.5, 3.6)
button('Button PLAY', 38.5, 67.5, 3.6)
button('Button AF ON', -19, 67.5, 3.6)
for _t, _w, _x, _z, _y in (('AEL', 4.6, -34.8, 44.8, BY + 1.25), ('MENU', 5.6, -34.8, 23.3, BY + 1.25), ('OK', 2.8, -34.8, 21.3, BY + 1.25), ('DISP', 5.0, -34.8, 13.0, BY + 1.25), ('BACK', 5.0, -34.8, 11.0, BY + 1.25), ('Q', 2.0, -53, 47, BY + 5.25), ('AF', 2.6, -19, 68.3, BY + 1.25), ('ON', 2.6, -19, 66.5, BY + 1.25)):
    text('Label ' + _t, _t, _w, WHITE, (_x, _y, _z), 'BT')
text('Label M C S', 'M  C  S', 9, WHITE, (46, FY - 0.05, 26.5))
knurl('Rear command dial', 7, 3.6, SILVER_D, (-34, 14, 65.6), n=40)

# ── bottom ──
prism('Battery door', 42, 22, 3, -0.2, 0.2, SILVER_D, (-33, 0, 0), bev=0.1, segs=1)
box('Battery latch', 9, 5, 0.6, SILVER, (-30, 3, 0.0), bev=0.2)
revolve('Tripod socket', [(3.2, -0.25), (5.2, -0.25), (5.2, 0.1), (3.2, 0.1)], SILVER_D, (6, 0, 0), segs=48)
cyl('Tripod thread', 3.2, 0.3, MATTE, (6, 0, 0.1), 'D', segs=32)

# ── reference images (hidden collection) ──
rc = bpy.data.collections.new('Reference images'); scene.collection.children.link(rc)
def ref(fn, size, loc, rot):
    p = os.path.join(REF, fn)
    if not os.path.exists(p): return
    e = bpy.data.objects.new('Ref ' + fn.split()[-1].split('.')[0], None); rc.objects.link(e)
    e.empty_display_type = 'IMAGE'; e.data = bpy.data.images.load(p); e.empty_display_size = size * S
    e.location = Vector(loc) * S; e.rotation_euler = rot; e.color[3] = 0.5; e.use_empty_image_alpha = True
k = 0.2715
ref('xt-50 Front.jpg', 500 * k, (0, -60, 42.9), (pi / 2, 0, 0))
ref('xt-50 Back.jpg', 500 * k, (0, 60, 42.1), (pi / 2, 0, pi))
ref('xt-50 Top.jpg', 500 * k, (0, 4, -20), (0, 0, pi))
ref('xt-50 Side.jpg', 500 * 0.171, (-90, -0.4, 41.9), (pi / 2, 0, pi / 2))
rc.hide_viewport = True; rc.hide_render = True

bpy.ops.wm.save_as_mainfile(filepath=OUT)
if os.environ.get('XT50_GLB'):
    bpy.ops.export_scene.gltf(filepath=os.environ['XT50_GLB'], export_format='GLB', export_apply=True, use_visible=True, export_yup=True)

# ── render setup (own collection, not part of the web export) ──
rs = bpy.data.collections.new('Render setup'); scene.collection.children.link(rs)
def obj(name, data, loc, look=None):
    o = bpy.data.objects.new(name, data); rs.objects.link(o); o.location = loc
    if look is not None: o.rotation_euler = (Vector(look) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    return o
bm = bmesh.new()  # seamless backdrop: floor curving up into a wall
prof = [(-1.2, 0.0)] + [(0.45 + 0.35 * math.sin(math.radians(a)), 0.35 - 0.35 * math.cos(math.radians(a))) for a in range(0, 91, 6)] + [(0.8, 1.4)]
rows = [[bm.verts.new((x, y, z)) for x in (-1.6, 1.6)] for y, z in prof]
for r0, r1 in zip(rows, rows[1:]): bm.faces.new((r0[0], r0[1], r1[1], r1[0]))
for f in bm.faces: f.smooth = True
me = bpy.data.meshes.new('Backdrop'); bm.to_mesh(me); bm.free()
PAPER, _ = mat('Backdrop paper', (0.62, 0.61, 0.59), 0.0, 0.7); me.materials.append(PAPER)
obj('Backdrop', me, (0, 0, -0.0004))
def area(name, loc, size, watts, color=(1, 1, 1)):
    l = bpy.data.lights.new(name, 'AREA'); l.shape = 'RECTANGLE'; l.size = size[0]; l.size_y = size[1]; l.energy = watts; l.color = color
    return obj(name, l, loc, (0, 0, 0.04))
area('Key softbox', (-0.45, -0.55, 0.55), (0.5, 0.5), 3.2, (1.0, 0.97, 0.93))
area('Fill softbox', (0.6, -0.35, 0.25), (0.6, 0.4), 0.8, (0.93, 0.96, 1.0))
area('Top strip', (0.05, 0.1, 0.7), (0.9, 0.25), 1.6)
area('Rim', (0.35, 0.5, 0.3), (0.3, 0.3), 1.4)
cd = bpy.data.cameras.new('Render camera'); cd.lens = 85; cd.clip_start = 0.01; cd.dof.use_dof = True; cd.dof.aperture_fstop = 11
camo = obj('Render camera', cd, (-0.17, -0.42, 0.17), (0.004, 0, 0.04)); cd.dof.focus_distance = (camo.location - Vector((0, -0.02, 0.04))).length
scene.camera = camo
w = bpy.data.worlds.new('Studio'); scene.world = w
try: w.use_nodes = True
except Exception: pass
bg = next((n for n in w.node_tree.nodes if n.type == 'BACKGROUND'), None)
if bg: bg.inputs[0].default_value = (0.75, 0.76, 0.78, 1); bg.inputs[1].default_value = 0.12
scene.render.engine = 'CYCLES'; scene.cycles.samples = int(os.environ.get('XT50_SAMPLES', 160)); scene.cycles.use_denoising = True
scene.render.resolution_x = 1600; scene.render.resolution_y = 1200
bpy.ops.wm.save_mainfile()
bpy.ops.file.make_paths_relative(); bpy.ops.wm.save_mainfile()
if os.environ.get('XT50_RENDER'):
    rd = os.path.join(REF, 'renders'); os.makedirs(rd, exist_ok=True)
    for name, loc in (('XT50 front', (-0.17, -0.42, 0.17)), ('XT50 back', (0.2, 0.42, 0.2)), ('XT50 top', (-0.06, -0.2, 0.46))):
        if os.environ['XT50_RENDER'] != 'all' and name != 'XT50 front': continue
        camo.location = loc; camo.rotation_euler = (Vector((0.004, 0, 0.04)) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
        scene.render.filepath = os.path.join(rd, name + '.png'); bpy.ops.render.render(write_still=True)
print('SAVED', OUT, len(col.objects), 'objects')
