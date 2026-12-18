# -*- coding: utf-8 -*-
"""Shared Blender 4.3 procedural hard-surface library for Porsche 991.1 Carrera S chassis assemblies.

Coordinate convention:
- Authors directly in 991.1 Car Space via `cp(x, y_up, z_fwd)` -> Blender `(x, -z_fwd, y_up)`,
  so glTF export (`export_yup=True`) lands directly at exact real-world FlatSix car-space metres:
    +X = lateral (left/right symmetric, halfTrack = 0.77 m)
    +Y = up (ground = 0.0 m, hubY = 0.340 m, floor ~ 0.18 m)
    +Z = front (frontZ = +1.239 m, rearZ = -1.212 m, rear bumper = -2.245 m, front bumper = +2.245 m)
- Uses updated `refmodel_toolkit` (`audit_assembly`, `setup_stage`, `render_view`, `sph`, `fillet`, `catmull`, etc.).
- Bakes packed 1024x1024 PBR atlases (BaseColor + ORM + Tangent Normal) via Cycles RTX 5090 OptiX.
"""
import json
import math
import os
import sys
import time
from pathlib import Path

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector

SKILL_SCRIPTS = r"C:\Users\Admin\.gemini\config\skills\blender-ref-modeling\scripts"
if SKILL_SCRIPTS not in sys.path:
    sys.path.insert(0, SKILL_SCRIPTS)

from refmodel_toolkit import (
    TAU,
    V,
    audit_assembly,
    box_normal,
    catmull,
    cube_grid_bm,
    fillet,
    frame_matrix,
    gather_verts,
    lathe_bm,
    perp,
    render_view,
    setup_cycles,
    setup_stage,
    sph,
    sweep_bm,
)

FLAT_SIX_991_DIR = Path(__file__).resolve().parents[2] / ".local" / "garage-models" / "991"
PIC_OUT_DIR = Path(r"C:\Users\Admin\Pictures\991_chassis_blender_models")
BENCH_DIR = Path(__file__).resolve().parent
FLAT_SIX_991_DIR.mkdir(parents=True, exist_ok=True)
PIC_OUT_DIR.mkdir(parents=True, exist_ok=True)

# Material slot indices shared across all chassis assemblies
MAT_CAST_ALU = 0      # Sand-cast aluminum (crankcase, PDK housing, subframes, uprights)
MAT_FORGED_ALU = 1    # Brighter machined/forged aluminum (wishbones, links, throttle body, oil cooler)
MAT_DARK_STEEL = 2    # Dark anodized/painted steel (brackets, coilover bodies, drive shafts)
MAT_STAINLESS = 3     # Brushed stainless / braided lines / clamps / fuel lines
MAT_COMPOSITE = 4     # Matte black PA66 glass-filled polymer (intake plenum, airbox, AOS, oil cap)
MAT_RUBBER = 5        # Matte black EPDM rubber (CV boots, bushings, hoses, serpentine belt)
MAT_HDPE_TANK = 6     # Warm dark-grey blow-molded HDPE (fuel tank)
MAT_HARDWARE = 7      # Satin zinc/cadmium bolts, nuts, studs, washers
MAT_BRASS = 8         # Brass/copper fittings, sensors, heat-tint accents
MAT_SPRING_RED = 9    # Satin Porsche sport red/dark-anthracite coil springs & PASM accents
MAT_YELLOW_CAP = 10   # OEM Porsche yellow service cap / accent (oil filler, PASM shock)
MAT_CAVITY = 11       # Deep dark interior bore / port recess


def cp(x: float, y_up: float, z_fwd: float) -> Vector:
    """Convert 991.1 FlatSix Car Space (X lateral, Y up, Z forward) -> Blender (X, -Z_fwd, Y_up)."""
    return V((float(x), -float(z_fwd), float(y_up)))


def cd(dx: float, dy_up: float, dz_fwd: float) -> Vector:
    """Convert Car-Space direction vector -> Blender direction vector."""
    return V((float(dx), -float(dz_fwd), float(dy_up))).normalized()


def cmat(origin_car, x_dir_car, z_dir_car) -> Matrix:
    """Build world-space Blender 4x4 transform from Car-Space origin and two direction vectors."""
    return frame_matrix(cp(*origin_car), cd(*x_dir_car), cd(*z_dir_car))


# ---------------------------------------------------------------------------
# Procedural Material Library (12 calibrated automotive OEM materials)
# ---------------------------------------------------------------------------
def _base_mat(name: str):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat, nt, bsdf


def _make_oem_mat(
    name: str,
    col_a: tuple,
    col_b: tuple,
    metallic: float,
    rough_lo: float,
    rough_hi: float,
    noise_scale: float = 45.0,
    bump_str: float = 0.14,
    ao_dark: float = 0.40,
):
    mat, nt, bsdf = _base_mat(name)
    tc = nt.nodes.new("ShaderNodeTexCoord")
    ao = nt.nodes.new("ShaderNodeAmbientOcclusion")
    ao.samples = 12
    ao.inputs["Distance"].default_value = 0.14
    nz = nt.nodes.new("ShaderNodeTexNoise")
    nz.inputs["Scale"].default_value = noise_scale
    nz.inputs["Detail"].default_value = 8.0
    nz.inputs["Roughness"].default_value = 0.62
    nt.links.new(tc.outputs["Object"], nz.inputs["Vector"])

    rmp = nt.nodes.new("ShaderNodeValToRGB")
    rmp.color_ramp.elements[0].position = 0.22
    rmp.color_ramp.elements[0].color = (*col_a, 1.0)
    rmp.color_ramp.elements[1].position = 0.78
    rmp.color_ramp.elements[1].color = (*col_b, 1.0)
    nt.links.new(nz.outputs["Fac"], rmp.inputs["Fac"])

    ao_mr = nt.nodes.new("ShaderNodeMapRange")
    ao_mr.clamp = True
    ao_mr.inputs["From Min"].default_value = 0.12
    ao_mr.inputs["From Max"].default_value = 0.92
    ao_mr.inputs["To Min"].default_value = ao_dark
    ao_mr.inputs["To Max"].default_value = 1.0
    nt.links.new(ao.outputs["AO"], ao_mr.inputs["Value"])

    mix = nt.nodes.new("ShaderNodeMix")
    mix.data_type = "RGBA"
    mix.blend_type = "MULTIPLY"
    mix.clamp_result = True
    mix.inputs["Factor"].default_value = 0.75
    nt.links.new(rmp.outputs["Color"], mix.inputs["A"])
    nt.links.new(ao_mr.outputs["Result"], mix.inputs["B"])
    nt.links.new(mix.outputs["Result"], bsdf.inputs["Base Color"])

    bsdf.inputs["Metallic"].default_value = metallic

    r_mr = nt.nodes.new("ShaderNodeMapRange")
    r_mr.clamp = True
    r_mr.inputs["From Min"].default_value = 0.22
    r_mr.inputs["From Max"].default_value = 0.78
    r_mr.inputs["To Min"].default_value = rough_lo
    r_mr.inputs["To Max"].default_value = rough_hi
    nt.links.new(nz.outputs["Fac"], r_mr.inputs["Value"])
    nt.links.new(r_mr.outputs["Result"], bsdf.inputs["Roughness"])

    if bump_str > 0.0:
        bp = nt.nodes.new("ShaderNodeBump")
        bp.inputs["Strength"].default_value = bump_str
        bp.inputs["Distance"].default_value = 0.0012
        nt.links.new(nz.outputs["Fac"], bp.inputs["Height"])
        nt.links.new(bp.outputs["Normal"], bsdf.inputs["Normal"])
    return mat


def build_oem_materials() -> list[bpy.types.Material]:
    return [
        _make_oem_mat("OEM_Cast_Alu", (0.44, 0.445, 0.45), (0.56, 0.565, 0.57), 0.88, 0.36, 0.48, 85.0, 0.16, 0.38),
        _make_oem_mat("OEM_Forged_Alu", (0.58, 0.59, 0.60), (0.72, 0.73, 0.74), 0.94, 0.22, 0.34, 55.0, 0.08, 0.45),
        _make_oem_mat("OEM_Dark_Steel", (0.14, 0.15, 0.165), (0.22, 0.23, 0.25), 0.82, 0.30, 0.44, 65.0, 0.10, 0.40),
        _make_oem_mat("OEM_Stainless", (0.52, 0.51, 0.49), (0.66, 0.65, 0.63), 0.95, 0.20, 0.32, 70.0, 0.09, 0.42),
        _make_oem_mat("OEM_Composite_PA66", (0.055, 0.058, 0.064), (0.095, 0.098, 0.106), 0.05, 0.44, 0.58, 120.0, 0.10, 0.42),
        _make_oem_mat("OEM_Rubber_EPDM", (0.032, 0.033, 0.036), (0.055, 0.057, 0.062), 0.02, 0.64, 0.80, 140.0, 0.12, 0.45),
        _make_oem_mat("OEM_HDPE_Tank", (0.14, 0.145, 0.155), (0.20, 0.21, 0.22), 0.04, 0.48, 0.62, 60.0, 0.10, 0.45),
        _make_oem_mat("OEM_Hardware_Zinc", (0.48, 0.49, 0.47), (0.62, 0.63, 0.60), 0.92, 0.26, 0.38, 140.0, 0.08, 0.42),
        _make_oem_mat("OEM_Brass_Copper", (0.56, 0.42, 0.22), (0.72, 0.56, 0.30), 0.92, 0.24, 0.36, 80.0, 0.08, 0.45),
        _make_oem_mat("OEM_Sport_Spring", (0.42, 0.06, 0.06), (0.58, 0.09, 0.09), 0.18, 0.28, 0.38, 40.0, 0.05, 0.48),
        _make_oem_mat("OEM_Yellow_Cap", (0.76, 0.58, 0.06), (0.88, 0.70, 0.10), 0.08, 0.34, 0.44, 50.0, 0.05, 0.50),
        _make_oem_mat("OEM_Cavity", (0.015, 0.015, 0.018), (0.022, 0.022, 0.025), 0.02, 0.90, 0.96, 20.0, 0.0, 0.50),
    ]


# ---------------------------------------------------------------------------
# Hard-Surface BMesh Primitives (all create watertight geometry with clean normals)
# ---------------------------------------------------------------------------
def _tag(bm, old_f, mat_idx: int, smooth: bool = True):
    for f in bm.faces:
        if f not in old_f:
            f.material_index = mat_idx
            f.smooth = smooth


def add_rbox(bm, hx: float, hy: float, hz: float, r: float, matrix: Matrix, mat_idx: int = MAT_CAST_ALU, cuts: int = 4):
    old_v, old_f = set(bm.verts), set(bm.faces)
    cube_grid_bm(bm, cuts + 1)
    new_v = [v for v in bm.verts if v not in old_v]
    r = min(r, hx * 0.99, hy * 0.99, hz * 0.99)
    ix, iy, iz = hx - r, hy - r, hz - r
    for v in new_v:
        p = V((v.co.x * hx, v.co.y * hy, v.co.z * hz))
        q = V((max(-ix, min(ix, p.x)), max(-iy, min(iy, p.y)), max(-iz, min(iz, p.z))))
        d = p - q
        v.co = q + d.normalized() * r if d.length > 1e-9 else p
    bmesh.ops.transform(bm, matrix=matrix, verts=new_v)
    _tag(bm, old_f, mat_idx, smooth=True)


def add_cyl(bm, p0: Vector, p1: Vector, r0: float, r1: float = None, mat_idx: int = MAT_CAST_ALU, nseg: int = 28, caps=(True, True)):
    if r1 is None:
        r1 = r0
    ax = p1 - p0
    L = ax.length
    if L < 1e-5:
        return
    old_f = set(bm.faces)
    lathe_bm(bm, [(r0, 0.0), (r1, L)], p0, ax.normalized(), nseg=nseg, closed=False, cap0=caps[0], cap1=caps[1])
    _tag(bm, old_f, mat_idx, smooth=True)


def add_lathe_c(bm, profile, origin: Vector, axis: Vector, mat_idx: int = MAT_CAST_ALU, nseg: int = 32, closed=False, cap0=False, cap1=False, smooth=True):
    old_f = set(bm.faces)
    lathe_bm(bm, profile, origin, axis, nseg=nseg, closed=closed, cap0=cap0, cap1=cap1)
    _tag(bm, old_f, mat_idx, smooth=smooth)


def add_tube_c(bm, pts, radius, mat_idx: int = MAT_STAINLESS, bend: float = 0.04, spline: bool = True, nseg: int = 20, caps=(True, True)):
    path = catmull(pts, samples_per_seg=10) if spline else fillet(pts, bend, seg_per_quarter=8)
    old_f = set(bm.faces)
    sweep_bm(bm, path, radius, nseg=nseg, cap0=caps[0], cap1=caps[1])
    _tag(bm, old_f, mat_idx, smooth=True)
    return path


def add_bolt_c(bm, center: Vector, axis: Vector, size: float = 0.006, head_h: float = 0.0055, shank: float = 0.012, mat_idx: int = MAT_HARDWARE):
    ax = V(axis).normalized()
    c = V(center)
    old_f = set(bm.faces)
    lathe_bm(bm, [(size * 1.15, 0.0), (size * 1.15, head_h)], c, ax, nseg=6, cap0=True, cap1=True)
    _tag(bm, old_f, mat_idx, smooth=False)
    if shank > 0:
        old_f2 = set(bm.faces)
        lathe_bm(bm, [(size * 0.55, head_h), (size * 0.55, head_h + shank)], c, ax, nseg=10, cap1=True)
        _tag(bm, old_f2, mat_idx, smooth=True)


def add_bellows_c(bm, p0: Vector, p1: Vector, r_in: float, r_out: float, n_waves: int = 7, mat_idx: int = MAT_RUBBER, nseg: int = 28):
    ax = p1 - p0
    L = ax.length
    if L < 1e-4:
        return
    axn = ax.normalized()
    prof = [(r_in, 0.0)]
    steps = n_waves * 8
    for i in range(steps + 1):
        u = i / steps
        s = 0.5 * (1.0 - math.cos(TAU * n_waves * u))
        prof.append((r_in + (r_out - r_in) * (s ** 0.8), u * L))
    prof.append((r_in, L))
    add_lathe_c(bm, prof, p0, axn, mat_idx=mat_idx, nseg=nseg, cap0=True, cap1=True, smooth=True)


def add_coil_spring(bm, p0: Vector, p1: Vector, coil_r: float, wire_r: float, turns: float = 6.5, mat_idx: int = MAT_SPRING_RED):
    ax = p1 - p0
    L = ax.length
    axn = ax.normalized()
    nn = perp(axn)
    bn = axn.cross(nn)
    n_pts = int(turns * 18)
    pts = []
    for i in range(n_pts + 1):
        u = i / n_pts
        ang = TAU * turns * u
        # Flat end coils at u=0 and u=1
        z_u = 0.06 + 0.88 * u
        pts.append(p0 + axn * (z_u * L) + (nn * math.cos(ang) + bn * math.sin(ang)) * coil_r)
    old_f = set(bm.faces)
    sweep_bm(bm, pts, wire_r, nseg=10, cap0=True, cap1=True)
    _tag(bm, old_f, mat_idx, smooth=True)


def finalize_part(name: str, bm: bmesh.types.BMesh, mats: list[bpy.types.Material], sharp_deg: float = 42.0):
    mesh = bpy.data.meshes.new(f"{name}_Mesh")
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    bm.normal_update()
    thresh = math.radians(sharp_deg)
    for e in bm.edges:
        if len(e.link_faces) == 2:
            f0, f1 = e.link_faces[0], e.link_faces[1]
            if f0.smooth != f1.smooth:
                e.smooth = False
            elif f0.normal.length > 1e-6 and f1.normal.length > 1e-6:
                if f0.normal.angle(f1.normal) > thresh:
                    e.smooth = False
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    for m in mats:
        obj.data.materials.append(m)
    mod = obj.modifiers.new(name="WeightedNormal", type="WEIGHTED_NORMAL")
    mod.mode = "FACE_AREA"
    mod.weight = 50
    mod.keep_sharp = True
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.modifier_apply(modifier=mod.name)
    return obj


# ---------------------------------------------------------------------------
# Cycles RTX 5090 OptiX 1K/2K PBR Baking + Audit + Showcase Pipeline
# ---------------------------------------------------------------------------
def _configure_cycles(for_bake: bool = True):
    sc = bpy.context.scene
    sc.render.engine = "CYCLES"
    prefs = bpy.context.preferences.addons["cycles"].preferences
    for dev in ("OPTIX", "CUDA"):
        try:
            prefs.compute_device_type = dev
            prefs.get_devices()
            if any(d.type == dev for d in prefs.devices):
                for d in prefs.devices:
                    d.use = d.type == dev
                sc.cycles.device = "GPU"
                break
        except Exception:
            pass
    if for_bake:
        sc.cycles.use_denoising = False
        sc.cycles.use_adaptive_sampling = False
        sc.cycles.max_bounces = 4
        sc.render.bake.margin = 4
        sc.render.bake.margin_type = "EXTEND"
        sc.render.bake.use_clear = True
        sc.render.bake.use_selected_to_active = False
    else:
        sc.cycles.use_denoising = True
        sc.cycles.max_bounces = 8


def _bake_atlas(objs, proc_mats, slug: str, tex_dir: Path, res: int = 1024):
    t0 = time.time()
    tex_dir.mkdir(parents=True, exist_ok=True)
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(82.0), island_margin=0.004, area_weight=0.15, correct_aspect=True, scale_to_bounds=True)
    bpy.ops.object.mode_set(mode="OBJECT")

    _configure_cycles(for_bake=True)
    sc = bpy.context.scene

    def new_img(nm, cs):
        im = bpy.data.images.new(name=nm, width=res, height=res, alpha=False, float_buffer=False)
        im.colorspace_settings.name = cs
        return im

    img_base = new_img(f"{slug}_base", "sRGB")
    img_met = new_img(f"{slug}_met", "Non-Color")
    img_rgh = new_img(f"{slug}_rgh", "Non-Color")
    img_ao = new_img(f"{slug}_ao", "Non-Color")
    img_nrm = new_img(f"{slug}_nrm", "Non-Color")

    def set_target(im):
        for mat in proc_mats:
            nt = mat.node_tree
            tex = nt.nodes.get("__BT__") or nt.nodes.new("ShaderNodeTexImage")
            tex.name = "__BT__"
            tex.image = im
            for n in nt.nodes:
                n.select = False
            tex.select = True
            nt.nodes.active = tex

    def route_emit(ch):
        for mat in proc_mats:
            nt = mat.node_tree
            out = next(n for n in nt.nodes if n.type == "OUTPUT_MATERIAL")
            bsdf = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
            em = nt.nodes.get("__BE__") or nt.nodes.new("ShaderNodeEmission")
            em.name = "__BE__"
            em.inputs["Strength"].default_value = 1.0
            for lk in list(em.inputs["Color"].links):
                nt.links.remove(lk)
            if ch == "AO":
                aon = nt.nodes.get("__BAO__") or nt.nodes.new("ShaderNodeAmbientOcclusion")
                aon.name = "__BAO__"
                aon.samples = 12
                aon.inputs["Distance"].default_value = 0.14
                nt.links.new(aon.outputs["AO"], em.inputs["Color"])
            else:
                inp = bsdf.inputs[ch]
                if inp.is_linked:
                    nt.links.new(inp.links[0].from_socket, em.inputs["Color"])
                else:
                    val = inp.default_value
                    em.inputs["Color"].default_value = tuple(val) if ch == "Base Color" else (float(val), float(val), float(val), 1.0)
            for lk in list(out.inputs["Surface"].links):
                nt.links.remove(lk)
            nt.links.new(em.outputs["Emission"], out.inputs["Surface"])

    def restore_bsdf():
        for mat in proc_mats:
            nt = mat.node_tree
            out = next(n for n in nt.nodes if n.type == "OUTPUT_MATERIAL")
            bsdf = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
            for lk in list(out.inputs["Surface"].links):
                nt.links.remove(lk)
            nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

    def do_bake(btype, **kw):
        try:
            bpy.ops.object.bake(type=btype, **kw)
        except Exception:
            sc.cycles.device = "CPU"
            bpy.ops.object.bake(type=btype, **kw)

    sc.cycles.samples = 24
    route_emit("Base Color")
    set_target(img_base)
    do_bake("EMIT", use_clear=True)

    sc.cycles.samples = 12
    for ch, im in (("Metallic", img_met), ("Roughness", img_rgh)):
        route_emit(ch)
        set_target(im)
        do_bake("EMIT", use_clear=True)

    sc.cycles.samples = 24
    route_emit("AO")
    set_target(img_ao)
    do_bake("EMIT", use_clear=True)

    sc.cycles.samples = 12
    restore_bsdf()
    set_target(img_nrm)
    do_bake("NORMAL", normal_space="TANGENT", use_clear=True)

    def to_np(im):
        arr = np.empty(res * res * 4, dtype=np.float32)
        im.pixels.foreach_get(arr)
        return arr.reshape((res, res, 4))

    orm = np.ones((res, res, 4), dtype=np.float32)
    orm[:, :, 0] = np.clip(to_np(img_ao)[:, :, 0], 0.0, 1.0)
    orm[:, :, 1] = np.clip(to_np(img_rgh)[:, :, 0], 0.05, 1.0)
    orm[:, :, 2] = np.clip(to_np(img_met)[:, :, 0], 0.0, 1.0)
    img_orm = new_img(f"{slug}_orm", "Non-Color")
    img_orm.pixels.foreach_set(orm.ravel())
    img_orm.update()

    for im, fn in ((img_base, f"{slug}_base.png"), (img_orm, f"{slug}_orm.png"), (img_nrm, f"{slug}_nrm.png")):
        im.filepath_raw = str(tex_dir / fn)
        im.file_format = "PNG"
        im.save()
        im.pack()

    baked_mat, nt, bsdf = _base_mat(f"Mat_{slug}_Baked_PBR")
    tb = nt.nodes.new("ShaderNodeTexImage")
    tb.image = img_base
    nt.links.new(tb.outputs["Color"], bsdf.inputs["Base Color"])

    to = nt.nodes.new("ShaderNodeTexImage")
    to.image = img_orm
    sep = nt.nodes.new("ShaderNodeSeparateColor")
    sep.mode = "RGB"
    nt.links.new(to.outputs["Color"], sep.inputs["Color"])
    nt.links.new(sep.outputs["Green"], bsdf.inputs["Roughness"])
    nt.links.new(sep.outputs["Blue"], bsdf.inputs["Metallic"])

    ng = bpy.data.node_groups.get("glTF Material Output")
    if ng is None:
        ng = bpy.data.node_groups.new("glTF Material Output", "ShaderNodeTree")
        ng.interface.new_socket(name="Occlusion", in_out="INPUT", socket_type="NodeSocketFloat")
    gltf_out = nt.nodes.new("ShaderNodeGroup")
    gltf_out.node_tree = ng
    nt.links.new(sep.outputs["Red"], gltf_out.inputs["Occlusion"])

    tn = nt.nodes.new("ShaderNodeTexImage")
    tn.image = img_nrm
    nm = nt.nodes.new("ShaderNodeNormalMap")
    nm.space = "TANGENT"
    nt.links.new(tn.outputs["Color"], nm.inputs["Color"])
    nt.links.new(nm.outputs["Normal"], bsdf.inputs["Normal"])

    for o in objs:
        o.data.materials.clear()
        o.data.materials.append(baked_mat)
        for p in o.data.polygons:
            p.material_index = 0
    for m in proc_mats:
        bpy.data.materials.remove(m, do_unlink=True)
    for im in (img_met, img_rgh, img_ao):
        bpy.data.images.remove(im, do_unlink=True)
    return round(time.time() - t0, 2)


def export_audit_and_render(
    slug: str,
    objs: list[bpy.types.Object],
    proc_mats: list[bpy.types.Material],
    symmetry_axis: str = "X",
    bake_res: int = 1024,
    samples: int = 64,
    gap_tol: float = 0.008,
):
    """Run audit_assembly, bake PBR atlas, export GLB into .local/garage-models/991/<slug>.glb,
    and render a 4-view Cycles AgX Studio showcase sheet into C:\\Users\\Admin\\Pictures\\991_chassis_blender_models\\."""
    t0 = time.time()
    out_dir = PIC_OUT_DIR / slug
    out_dir.mkdir(parents=True, exist_ok=True)
    tex_dir = BENCH_DIR / f"textures_{slug}"

    rep = audit_assembly(objs, out_dir=str(out_dir), gap_tol=gap_tol, symmetry_axis=symmetry_axis)
    bake_sec = _bake_atlas(objs, proc_mats, slug, tex_dir, res=bake_res)

    out_glb = FLAT_SIX_991_DIR / f"{slug}.glb"
    out_blend = BENCH_DIR / f"{slug}.blend"
    bpy.ops.wm.save_as_mainfile(filepath=str(out_blend))

    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.ops.export_scene.gltf(
        filepath=str(out_glb),
        use_selection=True,
        export_format="GLB",
        export_apply=True,
        export_yup=True,
        export_materials="EXPORT",
        export_image_format="AUTO",
    )

    # Render 4-view Cycles AgX showcase
    verts = gather_verts(objs)
    setup_cycles(samples, res=(800, 600))
    stage = setup_stage(float(verts[:, 2].min()), hdri_strength=0.62)
    views = [
        ("v1_34_a", sph(38, 30), dict(lens=55, margin=0.06, nogrid=True)),
        ("v2_34_b", sph(218, 28), dict(lens=55, margin=0.06, nogrid=True)),
        ("v3_top",  sph(0, 90),  dict(lens=65, margin=0.06, nofloor=True, nogrid=True)),
        ("v4_side", sph(-90, 8), dict(lens=85, margin=0.06, nogrid=True)),
    ]
    for vn, d, kw in views:
        render_view(stage, verts, d, str(out_dir / f"{vn}.png"), **kw)

    size_mb = round(out_glb.stat().st_size / (1024 * 1024), 2)
    meta = {
        "slug": slug,
        "out_glb": str(out_glb),
        "size_mb": size_mb,
        "elapsed_sec": round(time.time() - t0, 2),
        "bake_sec": bake_sec,
        "sub_assemblies": [o.name for o in objs],
        "audit": rep,
    }
    (out_dir / "metrics.json").write_text(json.dumps(meta, indent=2), encoding="utf-8")
    print(f"DONE_ASSET {slug} glb={size_mb}MB tris={rep['triangles']} audit_pass={rep['passed']} floating={len(rep['floating_groups'])} inv={len(rep['inverted_normals'])} sec={meta['elapsed_sec']}")
    return meta
