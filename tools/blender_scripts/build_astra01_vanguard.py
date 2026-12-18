"""
PROJECT ASTRA — Automated Blender 3D Asset Builder
Generates:
  1. ASTRA-01 Vanguard (Original Light Deep-Space Explorer, ~18.5m length)
     - Detailed hard-surface exterior fuselage, beveled armor chines, swept wings,
       twin fusion nacelles, ribbed exhaust bells, 8 RCS thruster pods, radiator fins,
       retractable landing gear bays, sensor blisters, navigation lights
     - Recessed armored cockpit canopy + full interior (pilot seat, HOTAS stick & throttle,
       glare shield, overhead switch bank, and named live MFD meshes: MFD_Left, MFD_Center, MFD_Right)
  2. Realistic Cratered Asteroid Set (6 distinct rocky/metallic asteroids for instancing)

Convention:
  Blender (+Y forward, +Z up) -> glTF export (+Y up, -Z forward automatically via export_yup=True)
  Wait: In Blender, glTF exporter maps Blender +Y -> glTF -Z and Blender +Z -> glTF +Y.
  So modeling with Nose along +Y and Top along +Z produces exact Three.js (-Z forward, +Y up)!

Run headless:
  blender --background --python build_astra01_vanguard.py
"""

import bpy
import bmesh
import math
import os
import random
from mathutils import Vector, Matrix, Euler


SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
PROJECT_ROOT = os.path.abspath(os.path.join(SCRIPT_DIR, "..", ".."))
BLEND_DIR = os.path.join(PROJECT_ROOT, "assets", "blender")
EXPORT_DIR = os.path.join(PROJECT_ROOT, "assets", "exports")
PUBLIC_MODELS_DIR = os.path.join(PROJECT_ROOT, "public", "assets", "models")

os.makedirs(BLEND_DIR, exist_ok=True)
os.makedirs(EXPORT_DIR, exist_ok=True)
os.makedirs(PUBLIC_MODELS_DIR, exist_ok=True)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_pbr_material(name, base_color, metallic=0.0, roughness=0.5, emission=None, emission_strength=0.0, alpha=1.0):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*base_color, 1.0)
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    if emission is not None and emission_strength > 0.0:
        if "Emission Color" in bsdf.inputs:
            bsdf.inputs["Emission Color"].default_value = (*emission, 1.0)
            bsdf.inputs["Emission Strength"].default_value = emission_strength
        elif "Emission" in bsdf.inputs:
            bsdf.inputs["Emission"].default_value = (*emission, 1.0)
            bsdf.inputs["Emission Strength"].default_value = emission_strength
    if alpha < 1.0:
        bsdf.inputs["Alpha"].default_value = alpha
        if hasattr(mat, "blend_method"):
            mat.blend_method = 'BLEND'
        elif hasattr(mat, "surface_render_method"):
            mat.surface_render_method = 'BLENDED'
    return mat


def create_materials():
    return {
        "titanium_light": make_pbr_material("M_Hull_TitaniumLight", (0.68, 0.72, 0.76), metallic=0.42, roughness=0.38),
        "titanium_mid": make_pbr_material("M_Hull_TitaniumMid", (0.36, 0.40, 0.45), metallic=0.68, roughness=0.36),
        "gunmetal": make_pbr_material("M_Hull_Gunmetal", (0.14, 0.16, 0.19), metallic=0.82, roughness=0.32),
        "carbon": make_pbr_material("M_Hull_Carbon", (0.06, 0.07, 0.09), metallic=0.18, roughness=0.62),
        "accent_amber": make_pbr_material("M_Hull_AccentAmber", (0.82, 0.40, 0.10), metallic=0.28, roughness=0.42),
        "copper": make_pbr_material("M_Hull_ThermalCopper", (0.62, 0.36, 0.18), metallic=0.90, roughness=0.28),
        "canopy_glass": make_pbr_material("M_Canopy_Glass", (0.10, 0.18, 0.24), metallic=0.10, roughness=0.06, alpha=0.24),
        "engine_glow": make_pbr_material("M_Engine_Core", (0.35, 0.75, 1.0), metallic=0.0, roughness=0.2, emission=(0.35, 0.78, 1.0), emission_strength=6.0),
        "rcs_nozzle": make_pbr_material("M_RCS_Nozzle", (0.08, 0.09, 0.10), metallic=0.90, roughness=0.40),
        "nav_red": make_pbr_material("M_Nav_Red", (1.0, 0.12, 0.08), emission=(1.0, 0.12, 0.08), emission_strength=5.0),
        "nav_green": make_pbr_material("M_Nav_Green", (0.08, 1.0, 0.32), emission=(0.08, 1.0, 0.32), emission_strength=5.0),
        "nav_white": make_pbr_material("M_Nav_White", (0.95, 0.98, 1.0), emission=(0.95, 0.98, 1.0), emission_strength=4.5),
        "cockpit_fabric": make_pbr_material("M_Cockpit_Fabric", (0.10, 0.11, 0.13), metallic=0.05, roughness=0.82),
        "mfd_left": make_pbr_material("M_MFD_Left", (0.02, 0.10, 0.14), roughness=0.15, emission=(0.08, 0.45, 0.65), emission_strength=1.2),
        "mfd_center": make_pbr_material("M_MFD_Center", (0.02, 0.12, 0.16), roughness=0.15, emission=(0.10, 0.55, 0.75), emission_strength=1.2),
        "mfd_right": make_pbr_material("M_MFD_Right", (0.02, 0.10, 0.14), roughness=0.15, emission=(0.08, 0.45, 0.65), emission_strength=1.2),
        "cockpit_amber": make_pbr_material("M_Cockpit_Amber", (0.95, 0.55, 0.12), emission=(0.95, 0.55, 0.12), emission_strength=2.5),
    }


def link_obj(obj, parent=None):
    bpy.context.collection.objects.link(obj)
    if parent is not None:
        obj.parent = parent
    return obj


def set_smooth_with_bevel(obj, bevel_width=0.03, segments=2):
    if bevel_width > 0:
        mod = obj.modifiers.new(name="Bevel", type='BEVEL')
        mod.width = bevel_width
        mod.segments = segments
        mod.limit_method = 'ANGLE'
        mod.angle_limit = math.radians(32)
    mesh = obj.data
    for poly in mesh.polygons:
        poly.use_smooth = True
    if hasattr(mesh, "use_auto_smooth"):
        mesh.use_auto_smooth = True
        mesh.auto_smooth_angle = math.radians(38)
    else:
        # Blender 4.1+ uses Smooth by Angle or WeightedNormal / edge split behavior
        wn = obj.modifiers.new(name="WeightedNormal", type='WEIGHTED_NORMAL')
        wn.keep_sharp = True


def apply_all_modifiers(obj):
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    for mod in list(obj.modifiers):
        try:
            bpy.ops.object.modifier_apply(modifier=mod.name)
        except Exception:
            pass
    obj.select_set(False)


def add_lofted_mesh(name, sections, mat, parent=None, cap_start=True, cap_end=True, bevel=0.03):
    """Create a sculpted lofted hull from ordered list of 2D/3D cross-section rings."""
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()

    rings = []
    for sec in sections:
        ring = [bm.verts.new(v) for v in sec]
        rings.append(ring)

    n_pts = len(rings[0])
    for i in range(len(rings) - 1):
        r0 = rings[i]
        r1 = rings[i + 1]
        for j in range(n_pts):
            jn = (j + 1) % n_pts
            try:
                bm.faces.new((r0[j], r0[jn], r1[jn], r1[j]))
            except ValueError:
                pass

    if cap_start:
        try:
            bm.faces.new(list(reversed(rings[0])))
        except ValueError:
            pass
    if cap_end:
        try:
            bm.faces.new(rings[-1])
        except ValueError:
            pass

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()

    obj = bpy.data.objects.new(name, mesh)
    obj.data.materials.append(mat)
    link_obj(obj, parent)
    set_smooth_with_bevel(obj, bevel_width=bevel, segments=2)
    return obj


def octagonal_ring(y, rx, rz_top, rz_bot, z_off=0.0, top_flat=0.55, bot_flat=0.62, chine_z=-0.12):
    """Aerospace faceted octagonal hull cross-section at longitudinal coordinate y."""
    return [
        Vector((-rx * top_flat, y, z_off + rz_top)),
        Vector((rx * top_flat, y, z_off + rz_top)),
        Vector((rx, y, z_off + rz_top * 0.25)),
        Vector((rx * 0.96, y, z_off + chine_z)),
        Vector((rx * bot_flat, y, z_off - rz_bot)),
        Vector((-rx * bot_flat, y, z_off - rz_bot)),
        Vector((-rx * 0.96, y, z_off + chine_z)),
        Vector((-rx, y, z_off + rz_top * 0.25)),
    ]


def add_box(name, size, loc, rot=(0, 0, 0), mat=None, parent=None, bevel=0.02):
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=Vector(size), verts=bm.verts)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    obj.location = loc
    obj.rotation_euler = rot
    if mat:
        obj.data.materials.append(mat)
    link_obj(obj, parent)
    if bevel > 0:
        set_smooth_with_bevel(obj, bevel_width=bevel, segments=2)
    return obj


def add_cylinder(name, radius1, radius2, depth, verts, loc, rot=(0, 0, 0), mat=None, parent=None, bevel=0.015):
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bmesh.ops.create_cone(
        bm,
        cap_ends=True,
        cap_tris=False,
        segments=verts,
        radius1=radius1,
        radius2=radius2,
        depth=depth,
    )
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    obj.location = loc
    obj.rotation_euler = rot
    if mat:
        obj.data.materials.append(mat)
    link_obj(obj, parent)
    set_smooth_with_bevel(obj, bevel_width=bevel, segments=2)
    return obj


def add_mfd_plane(name, width, height, loc, rot, mat, parent):
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    hw, hh = width * 0.5, height * 0.5
    v0 = bm.verts.new((-hw, 0, -hh))
    v1 = bm.verts.new((hw, 0, -hh))
    v2 = bm.verts.new((hw, 0, hh))
    v3 = bm.verts.new((-hw, 0, hh))
    face = bm.faces.new((v0, v1, v2, v3))
    uv_layer = bm.loops.layers.uv.new("UVMap")
    # Flip V in Blender so glTF export (1 - v) aligns upright with Three.js CanvasTexture (flipY=true)
    uvs = [(0, 1), (1, 1), (1, 0), (0, 0)]
    for loop, uv in zip(face.loops, uvs):
        loop[uv_layer].uv = uv
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    obj.location = loc
    obj.rotation_euler = rot
    obj.data.materials.append(mat)
    link_obj(obj, parent)
    return obj


def build_astra01_vanguard():
    clear_scene()
    mats = create_materials()

    root = bpy.data.objects.new("ASTRA01_Vanguard", None)
    link_obj(root)

    # =========================================================================
    # 1. MAIN FUSELAGE (Sculpted aerospace lifting-body hull, ~18.5m total)
    #    Split cleanly at y=1.95 so the cockpit archway has ZERO internal wall!
    # =========================================================================
    fuselage_sections = [
        octagonal_ring(-8.2, 1.75, 1.15, 0.90, z_off=0.05, top_flat=0.58, bot_flat=0.65),
        octagonal_ring(-6.5, 2.25, 1.45, 1.08, z_off=0.05, top_flat=0.56, bot_flat=0.66),
        octagonal_ring(-3.0, 2.55, 1.62, 1.18, z_off=0.04, top_flat=0.54, bot_flat=0.68),
        octagonal_ring(0.6, 2.40, 1.56, 1.14, z_off=0.02, top_flat=0.52, bot_flat=0.66),
        octagonal_ring(1.95, 2.22, 1.54, 1.10, z_off=0.02, top_flat=0.52, bot_flat=0.66),
    ]
    add_lofted_mesh("SM_Fuselage_Main", fuselage_sections, mats["titanium_light"], root, cap_start=True, cap_end=False, bevel=0.04)

    # Lower forward nose hull strictly beneath cockpit floor (z <= 0.08)
    nose_hull_sections = [
        octagonal_ring(1.95, 2.18, 0.24, 1.08, z_off=-0.16, top_flat=0.62, bot_flat=0.65),
        octagonal_ring(3.2, 1.82, 0.24, 0.96, z_off=-0.28, top_flat=0.60, bot_flat=0.62),
        octagonal_ring(6.2, 1.28, 0.42, 0.68, z_off=-0.36, top_flat=0.55, bot_flat=0.55),
        octagonal_ring(8.4, 0.68, 0.26, 0.36, z_off=-0.40, top_flat=0.45, bot_flat=0.45),
        octagonal_ring(9.2, 0.22, 0.12, 0.14, z_off=-0.42, top_flat=0.40, bot_flat=0.40),
    ]
    add_lofted_mesh("SM_Nose_Hull", nose_hull_sections, mats["titanium_light"], root, cap_start=True, cap_end=True, bevel=0.04)

    # Carbon nose radome tip + forward optical/LIDAR sensor array
    nose_sections = [
        octagonal_ring(8.35, 0.70, 0.32, 0.40, z_off=-0.34),
        octagonal_ring(9.45, 0.18, 0.10, 0.12, z_off=-0.39),
    ]
    add_lofted_mesh("SM_Nose_Radome", nose_sections, mats["carbon"], root, bevel=0.02)
    add_cylinder("SM_Nose_SensorOptic", 0.22, 0.16, 0.35, 16, (0, 8.65, -0.68), (math.radians(90), 0, 0), mats["gunmetal"], root, bevel=0.01)

    # Dorsal Armored Spine & Accent Cowling (from aft bulkhead to cockpit crown)
    spine_sections = [
        octagonal_ring(-7.6, 0.85, 0.42, 0.10, z_off=1.45, top_flat=0.62),
        octagonal_ring(-3.2, 1.12, 0.50, 0.10, z_off=1.62, top_flat=0.58),
        octagonal_ring(0.8, 1.15, 0.44, 0.10, z_off=1.55, top_flat=0.58),
        octagonal_ring(2.0, 0.96, 0.22, 0.08, z_off=1.32, top_flat=0.55),
    ]
    add_lofted_mesh("SM_Dorsal_Spine", spine_sections, mats["titanium_mid"], root, bevel=0.03)

    # Dorsal EVA Docking Hatch Ring
    add_cylinder("SM_Dorsal_DockingCollar", 0.92, 0.82, 0.24, 24, (0, -1.8, 2.02), (0, 0, 0), mats["gunmetal"], root, bevel=0.015)
    add_cylinder("SM_Dorsal_DockingHatch", 0.68, 0.68, 0.28, 24, (0, -1.8, 2.04), (0, 0, 0), mats["accent_amber"], root, bevel=0.01)

    # Side Armor Chines & Insignia Stripes (symmetric)
    for side in (-1, 1):
        tag = "R" if side > 0 else "L"
        add_box(f"SM_Hull_ArmorChine_{tag}", (0.34, 7.2, 0.56), (side * 2.48, -1.6, 0.12), (0, 0, side * math.radians(-3.5)), mats["titanium_mid"], root, bevel=0.03)
        add_box(f"SM_Hull_AccentStripe_{tag}", (0.10, 5.2, 0.16), (side * 2.62, -1.2, 0.30), (0, 0, side * math.radians(-3.5)), mats["accent_amber"], root, bevel=0.01)
        # Forward cheek intakes / avionics louvers
        add_box(f"SM_Forward_AvionicsPod_{tag}", (0.58, 3.2, 0.66), (side * 1.72, 3.8, -0.20), (0, 0, side * math.radians(-11)), mats["gunmetal"], root, bevel=0.025)
        add_box(f"SM_Forward_IntakeSlot_{tag}", (0.42, 0.16, 0.36), (side * 1.48, 5.38, -0.22), (0, 0, side * math.radians(-11)), mats["carbon"], root, bevel=0.008)

    # =========================================================================
    # 2. COCKPIT CANOPY FRAME, GLASS & FULL INTERACTIVE INTERIOR
    #    Pilot eye location target: (0, 3.65, 0.92) looking toward +Y
    # =========================================================================
    # Recessed cockpit tub & side sills
    add_box("SM_Cockpit_Floor", (2.1, 3.6, 0.16), (0, 3.8, 0.08), (0, 0, 0), mats["gunmetal"], root, bevel=0.01)
    for side in (-1, 1):
        tag = "R" if side > 0 else "L"
        add_box(f"SM_Cockpit_SideWall_{tag}", (0.22, 3.6, 0.72), (side * 1.12, 3.7, 0.45), (0, side * math.radians(10), 0), mats["carbon"], root, bevel=0.015)

    # Rear cockpit bulkhead archway (open center doorway so player walks seamlessly aft into corridor)
    add_box("SM_Cockpit_Bulkhead_L", (0.58, 0.22, 1.62), (-0.86, 1.95, 0.85), (0, 0, 0), mats["gunmetal"], root, bevel=0.015)
    add_box("SM_Cockpit_Bulkhead_R", (0.58, 0.22, 1.62), (0.86, 1.95, 0.85), (0, 0, 0), mats["gunmetal"], root, bevel=0.015)
    add_box("SM_Cockpit_Bulkhead_Top", (1.20, 0.22, 0.26), (0.0, 1.95, 1.56), (0, 0, 0), mats["gunmetal"], root, bevel=0.015)

    # Canopy armored structural ribs (panoramic canopy with crisp A/B pillars)
    add_box("SM_Canopy_TopSpine", (0.10, 2.35, 0.08), (0, 3.30, 1.62), (math.radians(-10), 0, 0), mats["titanium_mid"], root, bevel=0.01)
    for side in (-1, 1):
        tag = "R" if side > 0 else "L"
        # Forward slanted A-pillars framing the windshield
        add_box(f"SM_Canopy_APillar_{tag}", (0.09, 1.72, 0.09), (side * 0.84, 4.82, 1.18), (math.radians(-26), 0, side * math.radians(10)), mats["titanium_mid"], root, bevel=0.01)
        # Side upper sill frame
        add_box(f"SM_Canopy_UpperRail_{tag}", (0.10, 2.55, 0.09), (side * 0.96, 3.10, 1.50), (math.radians(-5), 0, side * math.radians(5)), mats["titanium_mid"], root, bevel=0.01)
        # Mid vertical/slanted B-pillar
        add_box(f"SM_Canopy_BPillar_{tag}", (0.09, 0.11, 0.88), (side * 1.04, 3.25, 1.06), (math.radians(12), side * math.radians(-12), 0), mats["titanium_mid"], root, bevel=0.01)

    # Faceted Tinted Canopy Glass Shell (thin separate outer glass)
    canopy_glass_sections = [
        [
            Vector((-0.90, 2.05, 1.54)),
            Vector((0.90, 2.05, 1.54)),
            Vector((1.16, 2.05, 0.76)),
            Vector((-1.16, 2.05, 0.76)),
        ],
        [
            Vector((-0.78, 4.15, 1.46)),
            Vector((0.78, 4.15, 1.46)),
            Vector((1.06, 4.15, 0.72)),
            Vector((-1.06, 4.15, 0.72)),
        ],
        [
            Vector((-0.62, 5.38, 0.80)),
            Vector((0.62, 5.38, 0.80)),
            Vector((0.84, 5.42, 0.44)),
            Vector((-0.84, 5.42, 0.44)),
        ],
    ]
    # Build open-bottom canopy glass panels (top + sides + front windshield)
    g_mesh = bpy.data.meshes.new("SM_Canopy_Glass")
    gbm = bmesh.new()
    grings = [[gbm.verts.new(v) for v in sec] for sec in canopy_glass_sections]
    for i in range(len(grings) - 1):
        r0, r1 = grings[i], grings[i + 1]
        # Top (0-1), Right (1-2), Left (3-0) — omit bottom (2-3)
        for a, b in [(0, 1), (1, 2), (3, 0)]:
            gbm.faces.new((r0[a], r0[b], r1[b], r1[a]))
    # Front windshield pane
    gbm.faces.new((grings[-1][0], grings[-1][1], grings[-1][2], grings[-1][3]))
    bmesh.ops.recalc_face_normals(gbm, faces=gbm.faces)
    gbm.to_mesh(g_mesh)
    gbm.free()
    glass_obj = bpy.data.objects.new("SM_Canopy_Glass", g_mesh)
    glass_obj.data.materials.append(mats["canopy_glass"])
    link_obj(glass_obj, root)

    # Cockpit Dashboard Glare Shield & Console Structure (unobstructed pilot FOV)
    add_box("SM_Cockpit_DashBase", (1.72, 0.54, 0.34), (0, 4.94, 0.41), (math.radians(5), 0, 0), mats["gunmetal"], root, bevel=0.02)
    add_box("SM_Cockpit_GlareShield", (1.42, 0.22, 0.035), (0, 4.66, 0.86), (math.radians(-4), 0, 0), mats["titanium_mid"], root, bevel=0.01)

    # 3 Angled Live MFD Screen Planes (facing back toward pilot at Y=3.52, Z=1.00)
    add_mfd_plane("MFD_Center", 0.40, 0.24, (0.0, 4.46, 0.70), (math.radians(-14), 0, 0), mats["mfd_center"], root)
    add_mfd_plane("MFD_Left", 0.32, 0.22, (-0.38, 4.39, 0.69), (math.radians(-14), 0, math.radians(-15)), mats["mfd_left"], root)
    add_mfd_plane("MFD_Right", 0.32, 0.22, (0.38, 4.39, 0.69), (math.radians(-14), 0, math.radians(15)), mats["mfd_right"], root)

    # MFD Bezels & Overhead Switch Strip
    add_box("SM_MFD_Bezel_Center", (0.435, 0.025, 0.275), (0.0, 4.48, 0.70), (math.radians(-14), 0, 0), mats["titanium_mid"], root, bevel=0.005)
    add_box("SM_MFD_Bezel_Left", (0.355, 0.025, 0.255), (-0.39, 4.41, 0.69), (math.radians(-14), 0, math.radians(-15)), mats["titanium_mid"], root, bevel=0.005)
    add_box("SM_MFD_Bezel_Right", (0.355, 0.025, 0.255), (0.39, 4.41, 0.69), (math.radians(-14), 0, math.radians(15)), mats["titanium_mid"], root, bevel=0.005)
    add_box("SM_Cockpit_OverheadPanel", (0.72, 0.48, 0.08), (0, 3.85, 1.54), (math.radians(-16), 0, 0), mats["gunmetal"], root, bevel=0.01)
    add_box("SM_Cockpit_OverheadGlow", (0.56, 0.04, 0.02), (0, 4.04, 1.47), (0, 0, 0), mats["cockpit_amber"], root, bevel=0.002)

    # Pilot Seat + HOTAS Controls
    add_box("SM_PilotSeat_Base", (0.62, 0.60, 0.14), (0, 3.60, 0.26), (0, 0, 0), mats["cockpit_fabric"], root, bevel=0.02)
    add_box("SM_PilotSeat_Back", (0.58, 0.14, 0.82), (0, 3.30, 0.68), (math.radians(-12), 0, 0), mats["cockpit_fabric"], root, bevel=0.02)
    add_box("SM_PilotSeat_Headrest", (0.36, 0.14, 0.24), (0, 3.22, 1.15), (math.radians(-8), 0, 0), mats["gunmetal"], root, bevel=0.015)
    # Right flight stick & left throttle quadrant
    add_cylinder("SM_HOTAS_Stick", 0.03, 0.024, 0.26, 12, (0.44, 3.92, 0.42), (math.radians(14), 0, 0), mats["carbon"], root, bevel=0.004)
    add_box("SM_HOTAS_Throttle", (0.14, 0.20, 0.14), (-0.46, 3.94, 0.36), (math.radians(-10), 0, 0), mats["gunmetal"], root, bevel=0.01)

    # =========================================================================
    # 3. SWEPT WINGS, TWIN FUSION ENGINE NACELLES & EXHAUST BELLS
    # =========================================================================
    for side in (-1, 1):
        tag = "R" if side > 0 else "L"

        # Swept inner structural wing pylon (lofted airfoil-like armored slab)
        wing_sections = [
            [
                Vector((side * 2.20, -6.2, 0.26)),
                Vector((side * 2.20, -1.2, 0.22)),
                Vector((side * 2.20, -0.4, -0.05)),
                Vector((side * 2.20, -1.4, -0.32)),
                Vector((side * 2.20, -6.2, -0.28)),
            ],
            [
                Vector((side * 4.45, -7.2, 0.14)),
                Vector((side * 4.45, -3.2, 0.12)),
                Vector((side * 4.45, -2.5, -0.04)),
                Vector((side * 4.45, -3.4, -0.22)),
                Vector((side * 4.45, -7.2, -0.18)),
            ],
            [
                Vector((side * 5.65, -7.8, 0.04)),
                Vector((side * 5.65, -5.2, 0.04)),
                Vector((side * 5.65, -4.6, -0.04)),
                Vector((side * 5.65, -5.3, -0.12)),
                Vector((side * 5.65, -7.8, -0.10)),
            ],
        ]
        if side < 0:
            wing_sections = [list(reversed(sec)) for sec in wing_sections]
        add_lofted_mesh(f"SM_Wing_Main_{tag}", wing_sections, mats["titanium_light"], root, bevel=0.025)

        # Cantilevered Wingtip Stabilizer Fin + Nav Light
        add_box(
            f"SM_Wingtip_Fin_{tag}",
            (0.14, 2.35, 1.25),
            (side * 5.68, -6.55, 0.35),
            (math.radians(16), side * math.radians(-18), 0),
            mats["titanium_mid"],
            root,
            bevel=0.015,
        )
        nav_mat = mats["nav_green"] if side > 0 else mats["nav_red"]
        add_box(f"SM_NavLight_{tag}", (0.10, 0.24, 0.10), (side * 5.88, -6.20, 0.88), (0, 0, 0), nav_mat, root, bevel=0.005)

        # Twin Heavy Fusion Engine Nacelles (mounted at X = ±3.65m)
        nx = side * 3.65
        nacelle_sections = [
            octagonal_ring(-8.3, 0.96, 0.86, 0.86, z_off=0.02),
            octagonal_ring(-6.2, 1.18, 1.02, 0.98, z_off=0.04),
            octagonal_ring(-2.4, 1.12, 0.94, 0.92, z_off=0.02),
            octagonal_ring(-0.8, 0.86, 0.72, 0.72, z_off=0.00),
        ]
        # Shift nacelle sections along X
        nacelle_sections = [[v + Vector((nx, 0, 0)) for v in sec] for sec in nacelle_sections]
        add_lofted_mesh(f"SM_Engine_Nacelle_{tag}", nacelle_sections, mats["titanium_mid"], root, bevel=0.03)

        # Nacelle forward intake cowl & copper heat-exchanger bands
        add_cylinder(f"SM_Engine_Intake_{tag}", 0.68, 0.56, 0.65, 20, (nx, -0.68, 0.0), (math.radians(90), 0, 0), mats["carbon"], root, bevel=0.01)
        add_cylinder(f"SM_Engine_HeatCollar_{tag}", 1.16, 1.16, 0.36, 20, (nx, -6.8, 0.03), (math.radians(90), 0, 0), mats["copper"], root, bevel=0.01)

        # Gimbaled Exhaust Bell Nozzle (outer dark metal + inner glowing fusion core)
        add_cylinder(f"SM_Engine_Nozzle_{tag}", 0.92, 0.72, 1.25, 24, (nx, -8.85, 0.02), (math.radians(90), 0, 0), mats["gunmetal"], root, bevel=0.015)
        add_cylinder(f"Engine_Core_{tag}", 0.68, 0.52, 0.40, 20, (nx, -9.28, 0.02), (math.radians(90), 0, 0), mats["engine_glow"], root, bevel=0.0)

        # Dorsal Radiator Cooling Fins along aft spine
        for k in range(3):
            add_box(
                f"SM_RadiatorFin_{tag}_{k}",
                (0.06, 2.2, 0.42),
                (side * (1.28 + k * 0.24), -5.6, 1.48),
                (0, side * math.radians(-12), 0),
                mats["carbon"],
                root,
                bevel=0.005,
            )

        # Retractable Ventral Main Landing Gear Pod Housing (stowed in Phase 1)
        add_box(f"SM_LandingGearPod_{tag}", (0.72, 2.35, 0.46), (nx, -4.4, -1.06), (0, 0, 0), mats["gunmetal"], root, bevel=0.02)

    # Center Ventral Nose Gear Bay + Cargo Ramp Outline
    add_box("SM_LandingGearPod_Nose", (0.76, 2.1, 0.36), (0, 5.2, -0.92), (0, 0, 0), mats["gunmetal"], root, bevel=0.02)
    add_box("SM_Ventral_CargoBayFrame", (2.6, 4.4, 0.24), (0, -2.4, -1.16), (0, 0, 0), mats["gunmetal"], root, bevel=0.02)

    # Center Aft Auxiliary Maneuvering Thruster + White Tail Strobe
    add_cylinder("SM_AuxEngine_Nozzle", 0.58, 0.46, 0.72, 20, (0, -8.55, 0.15), (math.radians(90), 0, 0), mats["gunmetal"], root, bevel=0.01)
    add_cylinder("Engine_Core_Center", 0.42, 0.34, 0.25, 16, (0, -8.82, 0.15), (math.radians(90), 0, 0), mats["engine_glow"], root, bevel=0.0)
    add_box("SM_NavLight_Tail", (0.14, 0.12, 0.14), (0, -7.85, 1.92), (0, 0, 0), mats["nav_white"], root, bevel=0.004)

    # =========================================================================
    # 4. 8 RCS THRUSTER QUAD PODS (Bow + Stern corners for 6DOF realism)
    # =========================================================================
    rcs_positions = [
        (-1.42, 5.45, 0.18), (1.42, 5.45, 0.18),
        (-1.42, 5.45, -0.58), (1.42, 5.45, -0.58),
        (-3.65, -2.10, 0.96), (3.65, -2.10, 0.96),
        (-3.65, -2.10, -0.92), (3.65, -2.10, -0.92),
    ]
    for idx, pos in enumerate(rcs_positions):
        add_box(f"SM_RCS_Pod_{idx:02d}", (0.28, 0.42, 0.24), pos, (0, 0, 0), mats["rcs_nozzle"], root, bevel=0.01)

    # Comms Antenna Mast (dorsal forward-port)
    add_cylinder("SM_Comms_Antenna", 0.03, 0.012, 1.35, 8, (-0.75, 0.5, 2.25), (math.radians(-18), 0, 0), mats["gunmetal"], root, bevel=0.0)

    # Apply modifiers cleanly so glTF export has exact geometry
    for obj in list(bpy.data.objects):
        if obj.type == 'MESH':
            apply_all_modifiers(obj)

    # Save source .blend
    blend_path = os.path.join(BLEND_DIR, "ASTRA01_Vanguard.blend")
    bpy.ops.wm.save_as_mainfile(filepath=blend_path)

    # Export GLB to both assets/exports and public/assets/models
    for out_path in [
        os.path.join(EXPORT_DIR, "ASTRA01_Vanguard.glb"),
        os.path.join(PUBLIC_MODELS_DIR, "ASTRA01_Vanguard.glb"),
    ]:
        bpy.ops.export_scene.gltf(
            filepath=out_path,
            export_format='GLB',
            export_yup=True,
            export_apply=True,
            export_materials='EXPORT',
        )

    tri_count = sum(len(o.data.polygons) for o in bpy.data.objects if o.type == 'MESH')
    print(f"[PROJECT ASTRA] Exported ASTRA01_Vanguard.glb | Objects: {len(bpy.data.objects)} | Polygons: {tri_count}")


def build_asteroid_set():
    """Generate 4 distinct realistic rocky/metallic cratered asteroids in a single GLB."""
    clear_scene()
    rock_mat = make_pbr_material("M_Asteroid_Silicate", (0.28, 0.26, 0.24), metallic=0.14, roughness=0.88)
    iron_mat = make_pbr_material("M_Asteroid_Metallic", (0.24, 0.25, 0.28), metallic=0.58, roughness=0.62)

    rng = random.Random(4207)

    for idx in range(4):
        mesh = bpy.data.meshes.new(f"Asteroid_{idx:02d}")
        bm = bmesh.new()
        bmesh.ops.create_icosphere(bm, subdivisions=3, radius=1.0)

        # Randomize axial proportions for natural irregular boulder silhouettes
        sx = rng.uniform(0.75, 1.35)
        sy = rng.uniform(0.70, 1.25)
        sz = rng.uniform(0.65, 1.15)

        # Generate 5 random impact craters per asteroid
        craters = []
        for _ in range(5):
            d = Vector((rng.uniform(-1, 1), rng.uniform(-1, 1), rng.uniform(-1, 1))).normalized()
            craters.append((d, rng.uniform(0.28, 0.55), rng.uniform(0.10, 0.22)))

        phase1 = Vector((rng.uniform(0, 10), rng.uniform(0, 10), rng.uniform(0, 10)))
        phase2 = Vector((rng.uniform(0, 10), rng.uniform(0, 10), rng.uniform(0, 10)))

        for v in bm.verts:
            n = v.co.normalized()
            # Layered trigonometric ridged noise for realistic rocky facets
            ridge1 = math.sin(n.x * 3.2 + phase1.x) * math.cos(n.y * 3.5 + phase1.y) * math.sin(n.z * 2.9 + phase1.z)
            ridge2 = math.sin(n.x * 7.4 + phase2.x) * math.sin(n.y * 6.8 + phase2.y) * math.cos(n.z * 7.1 + phase2.z)
            disp = 1.0 + 0.20 * ridge1 + 0.08 * ridge2

            # Carve impact craters with subtle raised rim
            for c_dir, c_rad, c_depth in craters:
                dist = (n - c_dir).length
                if dist < c_rad:
                    t = dist / c_rad
                    bowl = (1.0 - t * t)
                    disp -= c_depth * bowl
                elif dist < c_rad * 1.28:
                    rim_t = (dist - c_rad) / (c_rad * 0.28)
                    disp += c_depth * 0.22 * math.sin(rim_t * math.pi)

            v.co = Vector((n.x * sx * disp, n.y * sy * disp, n.z * sz * disp))

        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bm.to_mesh(mesh)
        bm.free()

        obj = bpy.data.objects.new(f"Asteroid_{idx:02d}", mesh)
        obj.location = (idx * 3.5, 0, 0)
        obj.data.materials.append(iron_mat if idx % 2 == 1 else rock_mat)
        for poly in obj.data.polygons:
            poly.use_smooth = True
        link_obj(obj)

    blend_path = os.path.join(BLEND_DIR, "Asteroid_Set.blend")
    bpy.ops.wm.save_as_mainfile(filepath=blend_path)

    for out_path in [
        os.path.join(EXPORT_DIR, "Asteroid_Set.glb"),
        os.path.join(PUBLIC_MODELS_DIR, "Asteroid_Set.glb"),
    ]:
        bpy.ops.export_scene.gltf(
            filepath=out_path,
            export_format='GLB',
            export_yup=True,
            export_apply=True,
            export_materials='EXPORT',
        )

    print("[PROJECT ASTRA] Exported Asteroid_Set.glb (4 realistic cratered variants)")


if __name__ == "__main__":
    build_astra01_vanguard()
    build_asteroid_set()
