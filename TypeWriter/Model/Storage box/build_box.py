# Clear storage box (open-top organiser bin). Run:  blender --background --factory-startup --python build_box.py -- <output folder>
import bpy, bmesh, math, os, sys
from mathutils import Vector
S = 0.001
REF = sys.argv[sys.argv.index('--') + 1]
OUT = os.path.join(REF, 'StorageBox.blend')
W, D, H = 320.0, 240.0, 170.0     # outer size at the rim, mm
R, T, TAPER, FOOT, FLOOR = 30.0, 3.6, 5.0, 3.0, 5.0

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.unit_settings.system = 'METRIC'; scene.unit_settings.length_unit = 'MILLIMETERS'
col = bpy.data.collections.new('Storage box'); scene.collection.children.link(col)

def principled(name):
    m = bpy.data.materials.new(name)
    try: m.use_nodes = True
    except Exception: pass
    return m, next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')

def ring(bm, inset, z, n=14):
    w, d, r = W - 2 * inset, D - 2 * inset, max(R - inset, 2.0); vs = []
    for cx, cy, a0 in ((w / 2 - r, d / 2 - r, 0), (-w / 2 + r, d / 2 - r, 90), (-w / 2 + r, -d / 2 + r, 180), (w / 2 - r, -d / 2 + r, 270)):
        for i in range(n + 1):
            a = math.radians(a0 + 90 * i / n); vs.append(bm.verts.new(((cx + r * math.cos(a)) * S, (cy + r * math.sin(a)) * S, z * S)))
    return vs

tp = lambda z: TAPER * (H - z) / H     # walls lean in slightly towards the base
prof = [(tp(0) + FOOT + 1.0, 0.0), (tp(0) + FOOT, 1.0), (tp(4) + FOOT, 4.0), (tp(4.6) + 0.6, 4.6), (tp(6) , 6.0)]   # foot step
prof += [(tp(z), z) for z in (40, 90, 140)] + [(0.0, H - 1.2), (0.35, H - 0.35), (1.2, H)]                        # outer wall, rounded lip
prof += [(T - 1.2, H), (T - 0.35, H - 0.35), (T, H - 1.2)] + [(tp(z) + T, z) for z in (140, 90, 40)]              # inner wall
fr = 9.0                                                                                                          # inner floor fillet
prof += [(tp(FLOOR) + T + fr * (1 - math.cos(math.radians(a))), FLOOR + fr * (1 - math.sin(math.radians(a)))) for a in (0, 22.5, 45, 67.5, 90)]
bm = bmesh.new(); rings = [ring(bm, i, z) for i, z in prof]
for a, b in zip(rings, rings[1:]):
    for i in range(len(a)): bm.faces.new((a[i], a[(i + 1) % len(a)], b[(i + 1) % len(a)], b[i]))
bm.faces.new(rings[0][::-1]); bm.faces.new(rings[-1])
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
for f in bm.faces: f.smooth = True
for e in bm.edges:
    if len(e.link_faces) == 2: e.smooth = e.calc_face_angle(0) < math.radians(50)
me = bpy.data.meshes.new('Storage box'); bm.to_mesh(me); bm.free()
CLEAR, b = principled('Clear plastic')
b.inputs['Base Color'].default_value = (0.97, 0.99, 0.99, 1); b.inputs['Roughness'].default_value = 0.03
b.inputs['IOR'].default_value = 1.49; b.inputs['Transmission Weight'].default_value = 1.0
me.materials.append(CLEAR)
box = bpy.data.objects.new('Storage box', me); col.objects.link(box)

bpy.ops.wm.save_as_mainfile(filepath=OUT)
if os.environ.get('BOX_GLB'):
    bpy.ops.export_scene.gltf(filepath=os.environ['BOX_GLB'], export_format='GLB', export_apply=True, use_visible=True, export_yup=True)

# ── render setup ──
rs = bpy.data.collections.new('Render setup'); scene.collection.children.link(rs)
def obj(name, data, loc, look=None):
    o = bpy.data.objects.new(name, data); rs.objects.link(o); o.location = loc
    if look is not None: o.rotation_euler = (Vector(look) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    return o
bm = bmesh.new()
prof = [(-3.0, 0.0)] + [(1.2 + 0.9 * math.sin(math.radians(a)), 0.9 - 0.9 * math.cos(math.radians(a))) for a in range(0, 91, 6)] + [(2.1, 3.5)]
rows = [[bm.verts.new((x, y, z)) for x in (-4, 4)] for y, z in prof]
for r0, r1 in zip(rows, rows[1:]): bm.faces.new((r0[0], r0[1], r1[1], r1[0]))
for f in bm.faces: f.smooth = True
bme = bpy.data.meshes.new('Backdrop'); bm.to_mesh(bme); bm.free()
PAPER, pb = principled('Backdrop paper'); pb.inputs['Base Color'].default_value = (0.8, 0.8, 0.8, 1); pb.inputs['Roughness'].default_value = 0.7
bme.materials.append(PAPER); obj('Backdrop', bme, (0, 0, -0.0003))
def area(name, loc, size, watts):
    l = bpy.data.lights.new(name, 'AREA'); l.shape = 'RECTANGLE'; l.size = size[0]; l.size_y = size[1]; l.energy = watts
    return obj(name, l, loc, (0, 0, 0.08))
area('Key softbox', (-0.9, -1.0, 1.3), (1.2, 1.2), 55)
area('Fill softbox', (1.3, -0.6, 0.6), (1.2, 0.9), 16)
area('Top strip', (0.0, 0.3, 1.6), (1.8, 0.6), 40)
area('Rim', (0.6, 1.1, 0.7), (0.8, 0.8), 25)
cd = bpy.data.cameras.new('Render camera'); cd.lens = 70; cd.clip_start = 0.02
loc = (0.52, -0.72, 0.62); scene.camera = obj('Render camera', cd, loc, (0, 0, 0.07))
w = bpy.data.worlds.new('Studio'); scene.world = w
try: w.use_nodes = True
except Exception: pass
bg = next((n for n in w.node_tree.nodes if n.type == 'BACKGROUND'), None)
if bg: bg.inputs[0].default_value = (0.85, 0.86, 0.88, 1); bg.inputs[1].default_value = 0.25
scene.render.engine = 'CYCLES'; scene.cycles.samples = int(os.environ.get('BOX_SAMPLES', 160)); scene.cycles.use_denoising = True
scene.cycles.max_bounces = 16; scene.cycles.transmission_bounces = 16; scene.cycles.transparent_max_bounces = 16
scene.cycles.caustics_refractive = True; scene.cycles.caustics_reflective = True
scene.render.resolution_x = 1500; scene.render.resolution_y = 1500
bpy.ops.wm.save_mainfile()
if os.environ.get('BOX_RENDER'):
    rd = os.path.join(REF, 'renders'); os.makedirs(rd, exist_ok=True)
    scene.render.filepath = os.path.join(rd, 'Storage box.png'); bpy.ops.render.render(write_still=True)
print('SAVED', OUT)
