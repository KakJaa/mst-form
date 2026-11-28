# Blender feasibility benchmark (REVISION_02 §1): representative press frame, Cycles CPU, 1080p.
import bpy, time, math
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = 64
sc.cycles.use_denoising = False
sc.render.resolution_x, sc.render.resolution_y = 1920, 1080
sc.render.filepath = '//bench_press.png'
def mat(name, base, metal, rough, aniso=0.0):
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*base, 1); b.inputs['Metallic'].default_value = metal
    b.inputs['Roughness'].default_value = rough
    if 'Anisotropic' in b.inputs: b.inputs['Anisotropic'].default_value = aniso
    return m
steel = mat('steel', (0.85, 0.87, 0.9), 1.0, 0.25, 0.6)
paper = mat('paper', (0.92, 0.9, 0.85), 0.0, 0.7)
felt = mat('felt', (0.35, 0.42, 0.4), 0.0, 0.95)
blue = mat('blue', (0.15, 0.3, 0.45), 0.2, 0.5)
for y in (1.013, -1.06):
    bpy.ops.mesh.primitive_cylinder_add(vertices=128, radius=1.0, depth=3.6, location=(9, y, 0), rotation=(0, 0, 0))
    o = bpy.context.object; o.rotation_euler = (0, 0, 0); o.data.materials.append(steel)
    bpy.ops.object.shade_smooth()
bpy.ops.mesh.primitive_cube_add(location=(9, 0.0065, 0)); o = bpy.context.object; o.scale = (6, 0.0065, 1.35); o.data.materials.append(paper)
bpy.ops.mesh.primitive_cube_add(location=(9, -0.03, 0)); o = bpy.context.object; o.scale = (6, 0.03, 1.55); o.data.materials.append(felt)
bpy.ops.mesh.primitive_plane_add(size=60, location=(9, -3, 0)); bpy.context.object.data.materials.append(blue)
for x in (4, 9, 14):
    bpy.ops.object.light_add(type='AREA', location=(x, 8, 0)); l = bpy.context.object; l.data.energy = 2500; l.data.size = 6; l.rotation_euler = (math.radians(-90), 0, 0)
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs['Strength'].default_value = 0.6
bpy.ops.object.camera_add(location=(7.15, 0.42, 3.45)); cam = bpy.context.object; sc.camera = cam
d = bpy.data.objects.new('t', None); d.location = (9.0, -0.06, 0.55); sc.collection.objects.link(d)
c = cam.constraints.new('TRACK_TO'); c.target = d; c.track_axis = 'TRACK_NEGATIVE_Z'; c.up_axis = 'UP_Y'
t = time.time(); bpy.ops.render.render(write_still=True); print(f'BENCH_SECONDS {time.time() - t:.1f}')
