# Run with Blender 4.3 or newer: blender -b -P tools/render_assets.py -- /path/to/output
import math
import sys
from pathlib import Path
import bpy
from mathutils import Vector

output = Path(sys.argv[sys.argv.index("--") + 1])
output.mkdir(parents=True, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = "CYCLES"
scene.cycles.samples = 36
scene.cycles.use_denoising = False
scene.cycles.max_bounces = 10
scene.cycles.transparent_max_bounces = 6
scene.render.film_transparent = True
scene.render.image_settings.file_format = "PNG"
scene.render.image_settings.color_mode = "RGBA"
scene.world = bpy.data.worlds.new("Studio")
scene.world.use_nodes = True
scene.world.node_tree.nodes["Background"].inputs[0].default_value = (0.48, 0.52, 0.58, 1)
scene.world.node_tree.nodes["Background"].inputs[1].default_value = 0.43
scene.view_settings.view_transform = "AgX"
scene.view_settings.exposure = 0.15

def principled(name, color, roughness, metal=0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    shader = mat.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = (*color, 1)
    shader.inputs["Roughness"].default_value = roughness
    shader.inputs["Metallic"].default_value = metal
    return mat, shader

def noise(mat, coordinates, scale, detail=3, distortion=0):
    n = mat.node_tree.nodes.new("ShaderNodeTexNoise")
    n.inputs["Scale"].default_value = scale
    n.inputs["Detail"].default_value = detail
    n.inputs["Distortion"].default_value = distortion
    mat.node_tree.links.new(coordinates, n.inputs["Vector"])
    return n.outputs["Fac"]

def scale_coords(mat, coordinates, xyz):
    n = mat.node_tree.nodes.new("ShaderNodeVectorMath")
    n.operation = "MULTIPLY"
    n.inputs[1].default_value = xyz
    mat.node_tree.links.new(coordinates, n.inputs[0])
    return n.outputs[0]

def tint(mat, value, stops):
    node = mat.node_tree.nodes.new("ShaderNodeValToRGB")
    ramp = node.color_ramp
    for i, (point, color) in enumerate(stops):
        entry = ramp.elements[i] if i < 2 else ramp.elements.new(point)
        entry.position = point
        entry.color = (*color, 1)
    mat.node_tree.links.new(value, node.inputs[0])
    return node.outputs[0]

def bump(mat, shader, texture, distance, strength):
    n = mat.node_tree.nodes.new("ShaderNodeBump")
    n.inputs["Distance"].default_value = distance
    n.inputs["Strength"].default_value = strength
    mat.node_tree.links.new(texture, n.inputs["Height"])
    mat.node_tree.links.new(n.outputs["Normal"], shader.inputs["Normal"])

wood, bark = principled("Oiled black walnut", (0.22, 0.09, 0.033), 0.31)
p = wood.node_tree.nodes.new("ShaderNodeTexCoord").outputs["Object"]
grain_coord = scale_coords(wood, p, (8.6, 0.65, 9.0))
grain = noise(wood, grain_coord, 2.4, 3.1, 0.65)
wood_color = tint(wood, grain, [(0.23, (0.045, 0.013, 0.005)), (0.76, (0.33, 0.159, 0.065)),
                                (0.44, (0.125, 0.046, 0.014)), (0.59, (0.237, 0.095, 0.031))])
wood.node_tree.links.new(wood_color, bark.inputs["Base Color"])
bark.inputs["Coat Weight"].default_value = 0.27
bark.inputs["Coat Roughness"].default_value = 0.28
bump(wood, bark, noise(wood, grain_coord, 14.0, 2.4), 0.006, 0.27)

leather, hide = principled("Deep petrol suede", (0.034, 0.071, 0.068), 0.85)
p = leather.node_tree.nodes.new("ShaderNodeTexCoord").outputs["Object"]
nap = noise(leather, p, 4.7, 4.0)
dye = tint(leather, nap, [(0.20,(0.021,0.046,0.042)),(0.79,(0.060,0.106,0.092))])
leather.node_tree.links.new(dye, hide.inputs["Base Color"])
hide.inputs["Sheen Weight"].default_value = 0.33
bump(leather, hide, noise(leather, scale_coords(leather,p,(1.6,0.83,1)), 79,2.4),0.013,0.60)
brass, _ = principled("Satin brass", (0.59, 0.34, 0.095), 0.25, 0.84)
thread, _ = principled("Waxed linen", (0.21,0.21,0.13), 0.75)
objects = []

def contour(x, y, radius, count=25):
    result = []
    for cx,cy,angle in [(x-radius,y-radius,0),(-x+radius,y-radius,90),
                        (-x+radius,-y+radius,180),(x-radius,-y+radius,270)]:
        for index in range(count):
            a = math.radians(angle + 90 * index/(count-1))
            result.append((cx + radius * math.cos(a), cy + radius * math.sin(a)))
    return result

def lathe_tray(name, sections, mat, cap=False):
    vertices = []
    faces = []
    for x,y,r,z in sections:
        vertices.extend([(px,py,z) for px,py in contour(x,y,r)])
    sides = len(vertices)//len(sections)
    for level in range(len(sections)-1):
        for i in range(sides):
            a = level*sides+i
            b = level*sides+(i+1)%sides
            faces.append((a,b,b+sides,a+sides))
    if cap:
        last = (len(sections)-1)*sides
        faces.append(tuple(last+i for i in range(sides)))
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(vertices, [], faces)
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    scene.collection.objects.link(obj)
    obj.data.materials.append(mat)
    for face in obj.data.polygons:
        face.use_smooth = len(face.vertices) == 4
    objects.append(obj)
    return obj

lathe_tray("Carved walnut shell", [
    (3.37,4.23,1.16,-0.39),(3.47,4.33,1.25,-0.34),(3.515,4.375,1.30,-0.25),
    (3.535,4.395,1.32,0.64),(3.52,4.38,1.31,0.75),(3.49,4.35,1.28,0.81),
    (3.43,4.29,1.23,0.845),(3.34,4.20,1.19,0.848),(3.16,4.02,1.12,0.84),
    (3.10,3.96,1.08,0.823),(3.057,3.917,1.047,0.78),(3.04,3.90,1.04,0.708),
    (3.04,3.90,1.04,0.08),(3.00,3.86,1.0,-0.035)
], wood)
lathe_tray("Fitted suede liner",[(3.023,3.883,1.023,-0.05),(3.023,3.883,1.023,-0.019),
                                 (3.006,3.866,1.006,-0.003),(2.987,3.847,.987,0)],leather,True)

# A fine brass insert follows the edge. Its bevel catches the studio lights.
lathe_tray("Inlaid brass wire",[(3.356,4.216,1.193,0.846),(3.353,4.213,1.190,0.853),
                                (3.344,4.204,1.181,0.854),(3.340,4.200,1.177,0.846)],brass)
# Edge stitching uses actual thread sections, including the rounded corners.
path = contour(2.866,3.726,.884,40)
segments = []
total = 0
for a,b in zip(path,path[1:]+path[:1]):
    d = math.dist(a,b)
    segments.append((total,d,a,b))
    total += d
def perimeter_at(u):
    for start,length,a,b in segments:
        if start+length >= u and length > 0:
            t = (u-start)/length
            return (a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1]))
    return path[-1]
curve = bpy.data.curves.new("Hand stitching","CURVE")
curve.dimensions = "3D"
curve.bevel_depth = .008
curve.bevel_resolution = 2
for i in range(round(total/.119)):
    u = i*total/round(total/.119)
    line = curve.splines.new("POLY")
    line.points.add(2)
    for point,offset,z in zip(line.points,[0,.032,.066],[.002,.010,.002]):
        x,y = perimeter_at(u+offset)
        point.co = (x,y,z,1)
stitches = bpy.data.objects.new("Stitching",curve)
scene.collection.objects.link(stitches)
stitches.data.materials.append(thread)
objects.append(stitches)

def light(name, pos, target, power, size, height, tint):
    data = bpy.data.lights.new(name, "AREA")
    data.shape = "RECTANGLE"
    data.size = size
    data.size_y = height
    data.energy = power
    data.color = tint
    obj = bpy.data.objects.new(name, data)
    scene.collection.objects.link(obj)
    obj.location = pos
    obj.rotation_euler = (Vector(target)-obj.location).to_track_quat("-Z","Y").to_euler()

light("North window",(-5.7,3.6,7.8),(0,0,0),820,3.9,5.6,(1.0,0.92,0.83))
light("Window extension",(-2.7,5.0,8.3),(0,0,0),330,1.7,4.4,(1.0,0.95,0.88))
light("Cool fill",(5,-1.4,4.6),(0,0,.2),310,1.4,6.5,(0.75,0.88,1))
light("Edge card",(2.1,5.4,2.6),(0,0,0.6),138,3.0,0.55,(1,.73,.48))

camera_data = bpy.data.cameras.new("Product camera")
camera_data.type = "ORTHO"
camera = bpy.data.objects.new("Product camera",camera_data)
scene.collection.objects.link(camera)
scene.camera = camera
angle = math.radians(14)
view = Vector((0,-math.sin(angle),math.cos(angle)))
camera.rotation_euler = (-view).to_track_quat("-Z","Y").to_euler()

def shot(name, w,h, span, target):
    camera.location = Vector(target)+view*20
    camera_data.ortho_scale = span
    scene.render.resolution_x,scene.render.resolution_y = w,h
    scene.render.resolution_percentage = 100
    scene.render.filepath = str(output/(name+".png"))
    bpy.ops.render.render(write_still=True)

shot("tray", 800,960,9.6,(0,.095/math.cos(angle),0))
for obj in objects:
    obj.visible_camera = False
    # They still tint reflections and transmitted rays in the ball captures.
specs = [
    ("jelly", .84, (0.93,0.105,0.038),.105,.54,.15,1.44),
    ("rubber",.75,(0.335,.50,.041),.46,0,.025,1.49),
    ("putty",.89,(.36,.196,.48),.53,0,.16,1.43),
    ("marble",.71,(.68,.89,.90),.031,.97,0,1.51)
]
scene.cycles.samples = 96
for name,rad,color,rough,transmission,subsurface,ior in specs:
    bpy.ops.mesh.primitive_uv_sphere_add(segments=96,ring_count=64,radius=rad,location=(0,0,rad))
    sphere = bpy.context.object
    material, shader = principled(name,color,rough)
    shader.inputs["Transmission Weight"].default_value = transmission
    shader.inputs["Subsurface Weight"].default_value = subsurface
    shader.inputs["Subsurface Scale"].default_value = .21
    shader.inputs["IOR"].default_value = ior
    if name == "jelly":
        shader.inputs["Coat Weight"].default_value = .30
        shader.inputs["Coat Roughness"].default_value = .08
    sphere.data.materials.append(material)
    for face in sphere.data.polygons:
        face.use_smooth = True
    shot(name, 272,272,rad*2.08,(0,0,rad))
    bpy.data.objects.remove(sphere,do_unlink=True)
