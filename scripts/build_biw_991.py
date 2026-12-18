"""Parametric Porsche 911 Carrera S (991.1) Body-in-White (BIW) builder, clearance auditor & verifier.

Single source of truth: `data/seed/xray/biw-datums-991.json`
Reference sources:
- Measured shell envelope: `.local/flat-six/carrera-s-991-1.glb` (exact `prepareCarrera991()` space)
- Porsche 911 (991) Factory Service Manual: WM 5X00IN (p.1408-1622), WM 50/51/53, WM 4495TW (p.7391-7392)

Modes (via `-- --mode <mode>`):
- `build`  : Build BIW + run geometry & shell-clearance audit + export `.local/garage-models/991/biw-991.glb`
- `render` : Build + audit + export + render 6-view standalone & ghost-shell overlay sheets to scratch
"""
from __future__ import annotations

import argparse
import json
import math
import os
import sys
from pathlib import Path

import bpy
import bmesh
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

REPO = Path(__file__).resolve().parents[1]
DATUM_JSON = REPO / "data" / "seed" / "xray" / "biw-datums-991.json"
SHELL_GLB = REPO / ".local" / "flat-six" / "carrera-s-991-1.glb"
OUT_GLB = REPO / ".local" / "garage-models" / "991" / "biw-991.glb"
WORK_DIR = REPO / ".local" / "991-blender-work"
OUT_BLEND = WORK_DIR / "blends" / "biw_991.blend"
OUT_DIR = WORK_DIR / "biw_991_out"
SKILL_SCRIPTS = Path(os.environ.get("BLENDER_REF_SKILL_SCRIPTS", str(Path.home() / ".gemini" / "config" / "skills" / "blender-ref-modeling" / "scripts")))

if str(SKILL_SCRIPTS) not in sys.path:
    sys.path.insert(0, str(SKILL_SCRIPTS))
import refmodel_toolkit as tk


# ---------------------------------------------------------------------------
# Coordinate conversion: Three.js car space (+X left, +Y up, +Z front, meters)
# -> Blender space (bx=+X, by=-Z, bz=+Y) so glTF Y-up export lands at identity.
# ---------------------------------------------------------------------------
def c2b(x: float, y: float, z: float) -> Vector:
    return Vector((x, -z, y))


def b2c(v: Vector) -> tuple[float, float, float]:
    return (float(v.x), float(v.z), float(-v.y))


# ---------------------------------------------------------------------------
# Multi-material PBR palette matching Porsche 991.1 WM 5X00IN hybrid BIW
# ---------------------------------------------------------------------------
def build_materials():
    mats = {}
    specs = {
        "BIW_CastAluminum": ((0.76, 0.72, 0.66, 1.0), 0.85, 0.34),
        "BIW_ExtrudedAluminum": ((0.78, 0.80, 0.83, 1.0), 0.88, 0.28),
        "BIW_SheetAluminum": ((0.70, 0.73, 0.76, 1.0), 0.78, 0.38),
        "BIW_HighStrengthSteel": ((0.44, 0.48, 0.53, 1.0), 0.72, 0.42),
        "BIW_UltraHighStrength_22MnB5": ((0.40, 0.33, 0.56, 1.0), 0.62, 0.36),
        "BIW_AnchorPad": ((0.85, 0.45, 0.12, 1.0), 0.40, 0.35),
    }
    for name, (col, met, rough) in specs.items():
        m = bpy.data.materials.new(name)
        m.use_nodes = True
        bsdf = m.node_tree.nodes.get("Principled BSDF")
        bsdf.inputs["Base Color"].default_value = col
        bsdf.inputs["Metallic"].default_value = met
        bsdf.inputs["Roughness"].default_value = rough
        mats[name] = m
    return mats


# ---------------------------------------------------------------------------
# Solid bmesh geometry primitives (always closed manifold, outward normals)
# ---------------------------------------------------------------------------
def finalize_bmesh(bm: bmesh.types.BMesh, name: str, mat, col, smooth_deg: float = 35.0):
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    col.objects.link(obj)
    obj.data.materials.append(mat)
    # Auto smooth shading on angled faces
    if smooth_deg > 0:
        for p in mesh.polygons:
            p.use_smooth = False
    return obj


def add_lofted_sections(bm: bmesh.types.BMesh, rings_car: list[list[tuple[float, float, float]]], cap_ends: bool = True):
    """Loft a closed solid along a sequence of ordered 3D cross-section rings (in car coords)."""
    n = len(rings_car[0])
    vert_rings = []
    for ring in rings_car:
        assert len(ring) == n
        vert_rings.append([bm.verts.new(c2b(*pt)) for pt in ring])
    bm.verts.ensure_lookup_table()
    for i in range(len(vert_rings) - 1):
        r0, r1 = vert_rings[i], vert_rings[i + 1]
        for j in range(n):
            jn = (j + 1) % n
            try:
                bm.faces.new((r0[j], r0[jn], r1[jn], r1[j]))
            except ValueError:
                pass
    if cap_ends and len(vert_rings) >= 2:
        try:
            bm.faces.new(list(reversed(vert_rings[0])))
        except ValueError:
            pass
        try:
            bm.faces.new(vert_rings[-1])
        except ValueError:
            pass


def add_box_car(bm: bmesh.types.BMesh, x0: float, x1: float, y0: float, y1: float, z0: float, z1: float, bevel: float = 0.0):
    """Add an axis-aligned box in car space [x0,x1] x [y0,y1] x [z0,z1]."""
    ring0 = [(x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0)]
    ring1 = [(x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)]
    if bevel > 0:
        # Chamfered octagon ring in XY
        b = min(bevel, abs(x1 - x0) * 0.3, abs(y1 - y0) * 0.3)
        def oct_ring(z):
            return [
                (x0 + b, y0, z), (x1 - b, y0, z),
                (x1, y0 + b, z), (x1, y1 - b, z),
                (x1 - b, y1, z), (x0 + b, y1, z),
                (x0, y1 - b, z), (x0, y0 + b, z),
            ]
        add_lofted_sections(bm, [oct_ring(z0), oct_ring(z1)], cap_ends=True)
    else:
        add_lofted_sections(bm, [ring0, ring1], cap_ends=True)


def rect_ring_xy(cx: float, cy: float, z: float, hx: float, hy: float, ch: float = 0.008):
    """Chamfered rectangular ring perpendicular to Z at (cx, cy, z)."""
    c = min(ch, hx * 0.4, hy * 0.4)
    return [
        (cx - hx + c, cy - hy, z), (cx + hx - c, cy - hy, z),
        (cx + hx, cy - hy + c, z), (cx + hx, cy + hy - c, z),
        (cx + hx - c, cy + hy, z), (cx - hx + c, cy + hy, z),
        (cx - hx, cy + hy - c, z), (cx - hx, cy - hy + c, z),
    ]


def swept_beam(bm: bmesh.types.BMesh, centerline_car: list[tuple[float, float, float]], w: float, h: float, ch: float = 0.006, up_hint=(0.0, 1.0, 0.0)):
    """Sweep a chamfered rectangular box beam along a 3D polyline in car coords."""
    pts = [Vector(p) for p in centerline_car]
    n_pts = len(pts)
    up = Vector(up_hint).normalized()
    hx, hy = w * 0.5, h * 0.5
    c = min(ch, hx * 0.4, hy * 0.4)
    local_2d = [
        (-hx + c, -hy), (hx - c, -hy),
        (hx, -hy + c), (hx, hy - c),
        (hx - c, hy), (-hx + c, hy),
        (-hx, hy - c), (-hx, -hy + c),
    ]
    rings = []
    for i, p in enumerate(pts):
        if i == 0:
            t = (pts[1] - pts[0]).normalized()
        elif i == n_pts - 1:
            t = (pts[-1] - pts[-2]).normalized()
        else:
            t = ((pts[i + 1] - pts[i]).normalized() + (pts[i] - pts[i - 1]).normalized()).normalized()
        side = t.cross(up)
        if side.length < 1e-4:
            side = t.cross(Vector((1, 0, 0)))
        side.normalize()
        bn = side.cross(t).normalized()
        ring = []
        for u, v in local_2d:
            q = p + side * u + bn * v
            ring.append((q.x, q.y, q.z))
        rings.append(ring)
    add_lofted_sections(bm, rings, cap_ends=True)


def add_hollow_cylinder_y(bm: bmesh.types.BMesh, cx: float, cz: float, y0: float, y1: float, r_outer: float, r_inner: float, segs: int = 24):
    """Add a vertical hollow cylindrical collar / strut tower ring along +Y in car space."""
    outer_b, outer_t, inner_b, inner_t = [], [], [], []
    for k in range(segs):
        a = 2.0 * math.pi * k / segs
        ca, sa = math.cos(a), math.sin(a)
        outer_b.append(bm.verts.new(c2b(cx + r_outer * ca, y0, cz + r_outer * sa)))
        outer_t.append(bm.verts.new(c2b(cx + r_outer * ca, y1, cz + r_outer * sa)))
        inner_b.append(bm.verts.new(c2b(cx + r_inner * ca, y0, cz + r_inner * sa)))
        inner_t.append(bm.verts.new(c2b(cx + r_inner * ca, y1, cz + r_inner * sa)))
    for k in range(segs):
        kn = (k + 1) % segs
        bm.faces.new((outer_b[k], outer_b[kn], outer_t[kn], outer_t[k]))
        bm.faces.new((inner_b[kn], inner_b[k], inner_t[k], inner_t[kn]))
        bm.faces.new((outer_t[k], outer_t[kn], inner_t[kn], inner_t[k]))
        bm.faces.new((inner_b[k], inner_b[kn], outer_b[kn], outer_b[k]))


def add_hollow_lofted_shell(bm: bmesh.types.BMesh, outer_rings: list, inner_rings: list):
    """Build a watertight hollow tubular/conical shell between outer_rings[0..K] and inner_rings[0..K]."""
    n = len(outer_rings[0])
    orings = [[bm.verts.new(c2b(*pt)) for pt in r] for r in outer_rings]
    irings = [[bm.verts.new(c2b(*pt)) for pt in r] for r in inner_rings]
    for a, b in zip(orings[:-1], orings[1:]):
        for k in range(n):
            kn = (k + 1) % n
            bm.faces.new((a[k], a[kn], b[kn], b[k]))
    for a, b in zip(irings[:-1], irings[1:]):
        for k in range(n):
            kn = (k + 1) % n
            bm.faces.new((a[kn], a[k], b[k], b[kn]))
    for k in range(n):
        kn = (k + 1) % n
        bm.faces.new((orings[0][k], irings[0][k], irings[0][kn], orings[0][kn]))
        bm.faces.new((orings[-1][kn], irings[-1][kn], irings[-1][k], orings[-1][k]))


def add_cylinder_y(bm: bmesh.types.BMesh, cx: float, cz: float, y0: float, y1: float, r: float, segs: int = 16):
    rb, rt = [], []
    for k in range(segs):
        a = 2.0 * math.pi * k / segs
        ca, sa = math.cos(a), math.sin(a)
        rb.append(bm.verts.new(c2b(cx + r * ca, y0, cz + r * sa)))
        rt.append(bm.verts.new(c2b(cx + r * ca, y1, cz + r * sa)))
    for k in range(segs):
        kn = (k + 1) % segs
        bm.faces.new((rb[k], rb[kn], rt[kn], rt[k]))
    bm.faces.new(list(reversed(rb)))
    bm.faces.new(rt)


def add_arch_shell(bm: bmesh.types.BMesh, side: int, x_in: float, x_out: float, cz: float, cy: float, r_in: float, r_out: float, a_start_deg: float, a_end_deg: float, steps: int = 18):
    """Build a solid curved wheel-housing inner arch shell (side=+1 left, -1 right)."""
    rings = []
    for i in range(steps + 1):
        t = i / steps
        ang = math.radians(a_start_deg + (a_end_deg - a_start_deg) * t)
        # ang=0 -> +Z (forward), ang=90 -> +Y (top), ang=180 -> -Z (rear)
        ca, sa = math.cos(ang), math.sin(ang)
        z_i, y_i = cz + r_in * ca, cy + r_in * sa
        z_o, y_o = cz + r_out * ca, cy + r_out * sa
        # Slightly taper outer X near top so arch stays strictly inside curved fender shoulder
        x_o_eff = x_out - 0.045 * (sa ** 2)
        if side > 0:
            ring = [(x_in, y_i, z_i), (x_o_eff, y_i, z_i), (x_o_eff, y_o, z_o), (x_in, y_o, z_o)]
        else:
            ring = [(-x_o_eff, y_i, z_i), (-x_in, y_i, z_i), (-x_in, y_o, z_o), (-x_o_eff, y_o, z_o)]
        rings.append(ring)
    add_lofted_sections(bm, rings, cap_ends=True)


# ---------------------------------------------------------------------------
# Modular 991.1 BIW Builders (PET 801-* & WM 50/51/53/5X)
# ---------------------------------------------------------------------------
def build_front_side_members(col, mats, datums):
    """PET 801-010 / WM 507955: Extruded aluminum twin front longitudinal rails + crash beam + cross-members."""
    bm = bmesh.new()
    for s in (+1, -1):
        # Main front longitudinal side member (runs from crash-box flange Z=1.985 back into torque box Z=0.72)
        rings = [
            rect_ring_xy(s * 0.440, 0.425, 1.985, 0.044, 0.056),  # crash-box mount face
            rect_ring_xy(s * 0.440, 0.425, 1.820, 0.044, 0.058),  # forward radiator bay
            rect_ring_xy(s * 0.445, 0.395, 1.560, 0.046, 0.060),  # frunk side bend
            rect_ring_xy(s * 0.445, 0.352, 1.385, 0.048, 0.050),  # front subframe FL/FR mount (clears steering boot & ARB!)
            rect_ring_xy(s * 0.445, 0.336, 1.045, 0.048, 0.050),  # front subframe RL/RR mount
            rect_ring_xy(s * 0.460, 0.285, 0.855, 0.050, 0.054),  # firewall transition
            rect_ring_xy(s * 0.505, 0.258, 0.720, 0.052, 0.044),  # floorpan torque-box tie-in
        ]
        add_lofted_sections(bm, rings, cap_ends=True)

        # Diagonal torque-box outrigger tying front side member to rocker sill (matches p1592/p1593!)
        swept_beam(bm, [
            (s * 0.465, 0.275, 0.845),
            (s * 0.610, 0.265, 0.800),
            (s * 0.745, 0.265, 0.760),
        ], w=0.074, h=0.076, ch=0.008)

        # Crash-box flange plate at Z=1.985..2.005
        add_box_car(bm, s * 0.440 - 0.062, s * 0.440 + 0.062, 0.340, 0.490, 1.985, 2.005, bevel=0.008)

        # Front subframe chassis bolt bosses (4 mounts, cleanly above subframe & ARB!)
        for z_m, y_m in [(1.385, 0.272), (1.045, 0.262)]:
            add_cylinder_y(bm, s * 0.435, z_m, y_m, y_m + 0.055, r=0.024, segs=16)

    # Front aluminum bumper cross-beam (curved smoothly inside nose Z=2.01..2.07, clears 11Mtl Z=2.15+)
    swept_beam(bm, [
        (-0.620, 0.415, 1.965),
        (-0.440, 0.415, 2.025),
        (-0.220, 0.415, 2.060),
        (0.000, 0.415, 2.070),
        (0.220, 0.415, 2.060),
        (0.440, 0.415, 2.025),
        (0.620, 0.415, 1.965),
    ], w=0.055, h=0.098, ch=0.008)

    # Lower radiator / front closing cross-member (Z=1.69..1.73, cleanly behind front radiators!)
    add_box_car(bm, -0.450, 0.450, 0.330, 0.380, 1.685, 1.725, bevel=0.008)
    # Front upper lock-carrier cross-member (Z=1.825..1.870, Y=0.605..0.642 — strictly below sloping hood & headlamps)
    add_box_car(bm, -0.505, 0.505, 0.605, 0.642, 1.825, 1.870, bevel=0.007)
    # Twin vertical radiator/lock-carrier uprights tying front side members to upper lock carrier
    for s in (+1, -1):
        add_box_car(bm, s * 0.440 - 0.028, s * 0.440 + 0.028, 0.450, 0.618, 1.828, 1.870, bevel=0.005)

    return finalize_bmesh(bm, "BIW991__801_010__front_side_members", mats["BIW_ExtrudedAluminum"], col)


def build_front_strut_towers(col, mats, datums):
    """PET 801-010 / WM 503955 + WM 507255: Cast-Al front MacPherson strut towers & upper wing rails."""
    bm = bmesh.new()
    for s in (+1, -1):
        tx, ty, tz = s * 0.555, 0.775, 1.179
        # Cast aluminum tapered strut tower dome (hollow ring at top + conical skirt down to side member)
        add_hollow_cylinder_y(bm, tx, tz, ty - 0.028, ty, r_outer=0.082, r_inner=0.044, segs=24)
        # 3 top-mount stud bosses (120 deg apart)
        for k in range(3):
            a = math.radians(30 + k * 120)
            add_cylinder_y(bm, tx + 0.062 * math.cos(a), tz + 0.062 * math.sin(a), ty - 0.005, ty + 0.012, r=0.008, segs=12)

        # Hollow cast-aluminum strut tower dome descending from Y=0.752 to Y=0.520 (clears tire & houses coilover cleanly!)
        outer_rings, inner_rings = [], []
        wall_t = 0.010
        for y_lvl, rx, rz, cx_off in [
            (0.752, 0.084, 0.088, 0.0),
            (0.675, 0.088, 0.104, 0.002),
            (0.595, 0.090, 0.116, 0.004),
            (0.520, 0.088, 0.122, 0.006),
        ]:
            cx = tx + s * cx_off
            ro, ri = [], []
            for k in range(20):
                a = 2.0 * math.pi * k / 20
                ca, sa = math.cos(a), math.sin(a)
                ro.append((cx + rx * ca, y_lvl, tz + rz * sa))
                ri.append((cx + (rx - wall_t) * ca, y_lvl, tz + (rz - wall_t) * sa))
            outer_rings.append(ro)
            inner_rings.append(ri)
        add_hollow_lofted_shell(bm, outer_rings, inner_rings)

        # Cast reinforcing webs tying inner flank of tower cleanly to front side member (clear of coilover spring!)
        for z_off in (-0.125, 0.125):
            swept_beam(bm, [
                (tx - s * 0.075, 0.680, tz + z_off * 0.72),
                (s * 0.455, 0.365, tz + z_off),
            ], w=0.022, h=0.034, ch=0.004)

        # Upper wheel-housing longitudinal member (WM 507255): sweeps from A-pillar hinge box forward to lock carrier!
        swept_beam(bm, [
            (s * 0.630, 0.805, 0.840),
            (s * 0.635, 0.790, 1.020),
            (s * 0.625, 0.780, 1.180),
            (s * 0.625, 0.755, 1.380),
            (s * 0.600, 0.710, 1.590),
            (s * 0.500, 0.625, 1.842),
        ], w=0.048, h=0.052, ch=0.007)

        # Upper strut-tower to cowl diagonal brace
        swept_beam(bm, [
            (tx, 0.755, tz - 0.055),
            (s * 0.560, 0.765, 0.945),
        ], w=0.044, h=0.038, ch=0.006)

    return finalize_bmesh(bm, "BIW991__801_010__front_strut_towers", mats["BIW_CastAluminum"], col)


def build_front_frunk_and_wheel_housings(col, mats, datums):
    """PET 801-005 / 801-010 / WM 502055 & 507455: Sheet-Al front luggage tub & inner front wheel housings."""
    bm = bmesh.new()
    # Deep front luggage compartment floor (Z=1.45..1.68, cleanly ahead of 64L fuel tank Z<=1.37!)
    floor_rings = [
        [(-0.395, 0.315, 1.450), (0.395, 0.315, 1.450), (0.395, 0.331, 1.450), (-0.395, 0.331, 1.450)],
        [(-0.390, 0.322, 1.565), (0.390, 0.322, 1.565), (0.390, 0.338, 1.565), (-0.390, 0.338, 1.565)],
        [(-0.385, 0.335, 1.675), (0.385, 0.335, 1.675), (0.385, 0.351, 1.675), (-0.385, 0.351, 1.675)],
    ]
    add_lofted_sections(bm, floor_rings, cap_ends=True)

    # Sloped rear step of frunk rising cleanly OVER the 64L fuel tank bay (Z=1.08..1.45, Y>=0.595 over tank!)
    step_rings = [
        [(-0.420, 0.598, 1.080), (0.420, 0.598, 1.080), (0.420, 0.614, 1.080), (-0.420, 0.614, 1.080)],
        [(-0.415, 0.590, 1.415), (0.415, 0.590, 1.415), (0.415, 0.606, 1.415), (-0.415, 0.606, 1.415)],
        [(-0.395, 0.315, 1.455), (0.395, 0.315, 1.455), (0.395, 0.331, 1.455), (-0.395, 0.331, 1.455)],
    ]
    add_lofted_sections(bm, step_rings, cap_ends=True)

    # Front closing panel (WM 501055 / 501455) at Z=1.660..1.682 (leaves full front radiator bay ahead!)
    add_box_car(bm, -0.395, 0.395, 0.330, 0.635, 1.660, 1.682, bevel=0.004)

    # Frunk left & right inner side walls tying floor up to upper wing rails (clear of side radiators!)
    for s in (+1, -1):
        wall_rings = [
            [(s * 0.385, 0.320, 1.450), (s * 0.400, 0.320, 1.450), (s * 0.545, 0.715, 1.450), (s * 0.530, 0.715, 1.450)],
            [(s * 0.382, 0.326, 1.565), (s * 0.397, 0.326, 1.565), (s * 0.540, 0.690, 1.565), (s * 0.525, 0.690, 1.565)],
            [(s * 0.380, 0.335, 1.675), (s * 0.395, 0.335, 1.675), (s * 0.520, 0.655, 1.675), (s * 0.505, 0.655, 1.675)],
        ]
        if s < 0:
            wall_rings = [list(reversed(r)) for r in wall_rings]
        add_lofted_sections(bm, wall_rings, cap_ends=True)

        # Front inner wheel housing arch (WM 507455): clears front tire & strut coilover cleanly!
        add_arch_shell(bm, s, x_in=0.635, x_out=0.775, cz=1.2391, cy=0.3565,
                       r_in=0.398, r_out=0.414, a_start_deg=26, a_end_deg=154, steps=18)

    return finalize_bmesh(bm, "BIW991__801_005__front_frunk_wheel_housings", mats["BIW_SheetAluminum"], col)


def build_front_firewall_plenum(col, mats, datums):
    """PET 801-010 / WM 509555: Front firewall (toe-board) + plenum waterbox (battery/brake booster)."""
    bm = bmesh.new()
    # Lower cabin firewall / toe-board sloping from floor (Z=0.745, Y=0.212) forward to plenum floor (Z=0.925, Y=0.625)
    # Tapered inboard (|X|<=0.605) near wheel arch so front tire clearance stays >= 40 mm!
    fw_rings = [
        [(-0.670, 0.206, 0.745), (0.670, 0.206, 0.745), (0.670, 0.222, 0.745), (-0.670, 0.222, 0.745)],
        [(-0.605, 0.420, 0.865), (0.605, 0.420, 0.865), (0.605, 0.436, 0.880), (-0.605, 0.436, 0.880)],
        [(-0.605, 0.625, 0.935), (0.605, 0.625, 0.935), (0.605, 0.642, 0.952), (-0.605, 0.642, 0.952)],
    ]
    add_lofted_sections(bm, fw_rings, cap_ends=True)

    # Upper firewall bulkhead separating plenum waterbox from cabin dash (Z=0.935..0.855, Y=0.630..0.885)
    ufw_rings = [
        [(-0.605, 0.625, 0.935), (0.605, 0.625, 0.935), (0.605, 0.625, 0.955), (-0.605, 0.625, 0.955)],
        [(-0.610, 0.875, 0.840), (0.610, 0.875, 0.840), (0.610, 0.875, 0.860), (-0.610, 0.875, 0.860)],
    ]
    add_lofted_sections(bm, ufw_rings, cap_ends=True)

    # Plenum waterbox floor shelf (Z=0.935..1.085, Y=0.622..0.640) + front plenum wall (starts at Y=0.622, clear of fuel tank!)
    add_box_car(bm, -0.595, 0.595, 0.622, 0.640, 0.935, 1.085, bevel=0.004)
    add_box_car(bm, -0.560, 0.560, 0.622, 0.835, 1.072, 1.092, bevel=0.004)

    # Central battery tray console (PET 801-005, X in [-0.178, +0.178], Z in [0.938, 1.062], Y=0.640..0.658)
    add_box_car(bm, -0.178, 0.178, 0.640, 0.658, 0.938, 1.062, bevel=0.004)

    # Cowl windshield lower cross-beam (follows curved cowl base strictly inside 11Mtl)
    swept_beam(bm, [
        (-0.615, 0.865, 0.810),
        (-0.330, 0.895, 0.845),
        (0.000, 0.905, 0.858),
        (0.330, 0.895, 0.845),
        (0.615, 0.865, 0.810),
    ], w=0.052, h=0.040, ch=0.006)

    # LHD brake booster reinforcement ring on firewall (+X left side, X=+0.335, Y=0.640, Z=0.945)
    add_box_car(bm, 0.255, 0.415, 0.640, 0.790, 0.942, 0.962, bevel=0.006)

    return finalize_bmesh(bm, "BIW991__801_010__front_firewall_plenum", mats["BIW_SheetAluminum"], col)


def build_floorpan_and_tunnel(col, mats, datums):
    """PET 801-020 / WM 517355 & 518755: Ribbed main floorpan, central backbone tunnel & seat cross-members."""
    bm = bmesh.new()
    # Left & Right main floorpan slabs (Z=-0.810..+0.748, Y=0.200..0.212 — strictly below Sw1Mtl Y=0.2147!)
    for s in (+1, -1):
        x_in, x_out = 0.140, 0.712
        x0, x1 = (x_in, x_out) if s > 0 else (-x_out, -x_in)
        add_box_car(bm, x0, x1, 0.200, 0.212, -0.810, 0.748, bevel=0.002)

        # Underfloor longitudinal stiffening ribs (4 ribs per side matching p1594/p1618!)
        for rx in (0.240, 0.365, 0.490, 0.610):
            add_box_car(bm, s * rx - 0.016, s * rx + 0.016, 0.194, 0.202, -0.740, 0.660, bevel=0.003)

        # Front seat mounting cross-members (WM 518755, Z=+0.265 and Z=-0.195, Y=0.212..0.240)
        # Keep Y <= 0.238 so zero clash with seats/floor!
        add_box_car(bm, x0, x1, 0.210, 0.236, 0.225, 0.295, bevel=0.005)
        add_box_car(bm, x0, x1, 0.210, 0.236, -0.230, -0.160, bevel=0.005)

    # Central backbone tunnel (hollow inverted-U box channel from Z=+0.755 back to Z=-0.825!)
    # Open underside clears fuel lines (Y=0.228); flared rear tunnel crown (Y=0.545) clears PDK nose & cooler cleanly!
    tunnel_stations = [
        (0.755, 0.135, 0.105, 0.345),
        (0.300, 0.135, 0.100, 0.345),
        (-0.200, 0.145, 0.105, 0.355),
        (-0.580, 0.205, 0.165, 0.480),
        (-0.825, 0.228, 0.192, 0.548),
    ]
    wall_t = 0.016
    # Build tunnel left wall, right wall, and top roof cleanly as solid lofted slabs
    for s in (+1, -1):
        side_rings = []
        for z, xb, xt, yt in tunnel_stations:
            if s > 0:
                r = [(xb - wall_t, 0.202, z), (xb, 0.202, z), (xt, yt, z), (xt - wall_t, yt, z)]
            else:
                r = [(-xb, 0.202, z), (-xb + wall_t, 0.202, z), (-xt + wall_t, yt, z), (-xt, yt, z)]
            side_rings.append(r)
        add_lofted_sections(bm, side_rings, cap_ends=True)

    # Tunnel top plate
    top_rings = []
    for z, xb, xt, yt in tunnel_stations:
        top_rings.append([(-xt, yt - wall_t, z), (xt, yt - wall_t, z), (xt, yt, z), (-xt, yt, z)])
    add_lofted_sections(bm, top_rings, cap_ends=True)

    # Rear heelboard / cross-member kick-up ahead of rear axle (split L & R around open PDK tunnel |X|<0.195!)
    for s in (+1, -1):
        x0, x1 = (0.195, 0.600) if s > 0 else (-0.600, -0.195)
        add_box_car(bm, x0, x1, 0.204, 0.255, -0.825, -0.775, bevel=0.006)
        add_box_car(bm, x0, x1, 0.240, 0.375, -0.835, -0.795, bevel=0.005)

    return finalize_bmesh(bm, "BIW991__801_020__floorpan_tunnel", mats["BIW_HighStrengthSteel"], col)


def build_rocker_sills(col, mats, datums):
    """PET 801-035 / WM 514555 & 514955: Extruded aluminum outer sills + 4 jacking pads."""
    bm = bmesh.new()
    for s in (+1, -1):
        # Main extruded sill box between front & rear wheel arch lips (Z=-0.805..+0.835)
        # Strictly inside outer paint (|X|=0.848..0.885, Y_min=0.189) and outside interior Sw1Mtl (|X|<=0.733)
        rings = [
            rect_ring_xy(s * 0.758, 0.268, 0.835, 0.048, 0.068, ch=0.010),
            rect_ring_xy(s * 0.762, 0.268, 0.400, 0.052, 0.070, ch=0.010),
            rect_ring_xy(s * 0.762, 0.268, -0.400, 0.052, 0.070, ch=0.010),
            rect_ring_xy(s * 0.758, 0.268, -0.805, 0.048, 0.068, ch=0.010),
        ]
        add_lofted_sections(bm, rings, cap_ends=True)

        # Front & Rear underbody jacking pads (4 lifting points on bottom of sills)
        for jz in (0.680, -0.680):
            add_box_car(bm, s * 0.745 - 0.032, s * 0.745 + 0.032, 0.194, 0.205, jz - 0.045, jz + 0.045, bevel=0.004)

    return finalize_bmesh(bm, "BIW991__801_035__rocker_sills", mats["BIW_ExtrudedAluminum"], col)


def build_greenhouse_pillars(col, mats, datums):
    """PET 801-040 / 801-050 / WM 510555-514255: 22MnB5 hot-formed steel A/B/C pillars, cant-rails & roof bows."""
    bm = bmesh.new()
    for s in (+1, -1):
        # A-pillar hinge pillar (vertical box from sill Z=0.800 up to cowl Z=0.810 Y=0.865)
        swept_beam(bm, [
            (s * 0.735, 0.315, 0.795),
            (s * 0.705, 0.600, 0.805),
            (s * 0.620, 0.865, 0.810),
        ], w=0.060, h=0.072, ch=0.008, up_hint=(0, 0, 1))

        # Iconic 911 A-pillar -> Roof Cant-Rail -> C-pillar continuous arch!
        # Calibrated directly against sampled 11Mtl roof/pillar outer skin with >=20mm inset!
        cant_rail = [
            (s * 0.615, 0.870, 0.805),   # A-pillar base (cowl)
            (s * 0.585, 0.985, 0.615),   # A-pillar mid-low
            (s * 0.545, 1.095, 0.425),   # A-pillar mid-high
            (s * 0.500, 1.195, 0.240),   # A-pillar / windshield header corner
            (s * 0.502, 1.240, 0.000),   # Roof cant-rail front
            (s * 0.505, 1.252, -0.220),  # Roof apex
            (s * 0.505, 1.240, -0.440),  # B-pillar header junction
            (s * 0.508, 1.205, -0.680),  # Rear quarter cant-rail
            (s * 0.510, 1.155, -0.920),  # Rear glass header junction
            (s * 0.515, 1.065, -1.160),  # C-pillar upper (strictly inside 11Mtl C-pillar skin)
            (s * 0.530, 0.975, -1.390),  # C-pillar mid
            (s * 0.550, 0.905, -1.565),  # C-pillar base into rear quarter deck
        ]
        swept_beam(bm, cant_rail, w=0.044, h=0.038, ch=0.006)

        # B-pillar ultra-high-strength 22MnB5 structural column (purple/orange in p1408.png!)
        swept_beam(bm, [
            (s * 0.745, 0.320, -0.470),
            (s * 0.730, 0.610, -0.470),
            (s * 0.695, 0.865, -0.465),
            (s * 0.605, 1.055, -0.450),
            (s * 0.505, 1.235, -0.440),
        ], w=0.046, h=0.080, ch=0.007, up_hint=(0, 0, 1))

        # Rear quarter waist/beltline reinforcement beam from B-pillar back to C-pillar base
        swept_beam(bm, [
            (s * 0.695, 0.865, -0.465),
            (s * 0.700, 0.865, -0.780),
            (s * 0.680, 0.870, -1.120),
            (s * 0.555, 0.900, -1.560),
        ], w=0.040, h=0.046, ch=0.006)

    # Roof cross-bows: front windshield header (Z=+0.240), B-pillar roof bow (Z=-0.440), rear glass header (Z=-0.920)
    for zb, yb, xw in [
        (0.240, 1.208, 0.500),
        (-0.440, 1.258, 0.505),
        (-0.920, 1.178, 0.510),
    ]:
        swept_beam(bm, [
            (-xw, yb - 0.014, zb),
            (-xw * 0.5, yb + 0.012, zb),
            (0.0, yb + 0.020, zb),
            (xw * 0.5, yb + 0.012, zb),
            (xw, yb - 0.014, zb),
        ], w=0.046, h=0.026, ch=0.005)

    return finalize_bmesh(bm, "BIW991__801_040__greenhouse_pillars_22MnB5", mats["BIW_UltraHighStrength_22MnB5"], col)


def build_rear_bulkhead_towers_arches(col, mats, datums):
    """PET 801-070 / WM 536155 & 536855: Rear firewall bulkhead, cast-Al rear damper towers & rear wheel housings."""
    bm_steel = bmesh.new()
    bm_cast = bmesh.new()

    # Rear cabin bulkhead / rear seat pan & firewall (Z=-0.840..-0.995, rising over PDK transaxle!)
    # Clears driveline-991.glb (top Y=0.624, Z=-1.42..-0.665) & Sw1Mtl rear cabin (Z >= -0.977, rear shelf Y >= 0.841)
    # Side bulkheads outside central transaxle tunnel (|X|<=0.590 keeps >=35mm clearance to rear tires!)
    for s in (+1, -1):
        x0, x1 = (0.235, 0.590) if s > 0 else (-0.590, -0.235)
        add_box_car(bm_steel, x0, x1, 0.435, 0.790, -0.995, -0.972, bevel=0.004)
        # Rear seat pan horizontal bridge (Z=-0.990..-0.820, Y=0.435..0.452 -> cleanly above rear subframe upper clevis!)
        add_box_car(bm_steel, x0, x1, 0.435, 0.452, -0.990, -0.820, bevel=0.004)

    # Central arched bulkhead bridge over PDK transaxle (Y=0.640..0.815, Z=-0.995..-0.972 -> clears driveline top Y=0.624!)
    add_box_car(bm_steel, -0.250, 0.250, 0.640, 0.815, -0.995, -0.972, bevel=0.004)
    # Upper rear firewall shelf cross-beam (Z=-0.985, Y=0.780..0.822) tying L & R rear towers + C-pillars
    add_box_car(bm_steel, -0.680, 0.680, 0.780, 0.822, -1.015, -0.960, bevel=0.006)

    # Rear parcel-shelf / upper engine-bay acoustic firewall deck (Z=-1.560..-0.990, Y=0.795..0.815)
    # Strictly below Sw1Mtl rear shelf (Y=0.841) and strictly above intake-991.glb (Y<=0.742) & engine-991.glb (Y<=0.612)!
    add_box_car(bm_steel, -0.530, 0.530, 0.795, 0.815, -1.545, -0.990, bevel=0.004)

    # Rear cast-aluminum damper strut towers + rear inner wheel housings (centered over rear PASM strut!)
    for s in (+1, -1):
        tx, ty, tz = s * 0.530, 0.770, -1.165
        # Cast aluminum damper top mount ring
        add_hollow_cylinder_y(bm_cast, tx, tz, ty - 0.026, ty, r_outer=0.076, r_inner=0.042, segs=24)
        for k in range(3):
            a = math.radians(30 + k * 120)
            add_cylinder_y(bm_cast, tx + 0.056 * math.cos(a), tz + 0.056 * math.sin(a), ty - 0.005, ty + 0.012, r=0.007, segs=12)

        # Hollow cast-aluminum rear damper tower (open bottom at Y=0.455 clears rear CV axle & coilover!)
        outer_rings, inner_rings = [], []
        wall_t = 0.010
        for y_lvl, rx, rz, cx_off in [
            (0.750, 0.078, 0.088, 0.0),
            (0.650, 0.084, 0.105, 0.004),
            (0.550, 0.086, 0.118, 0.006),
            (0.460, 0.082, 0.125, 0.008),
        ]:
            cx = tx + s * cx_off
            ro, ri = [], []
            for k in range(20):
                a = 2.0 * math.pi * k / 20
                ca, sa = math.cos(a), math.sin(a)
                ro.append((cx + rx * ca, y_lvl, tz + rz * sa))
                ri.append((cx + (rx - wall_t) * ca, y_lvl, tz + (rz - wall_t) * sa))
            outer_rings.append(ro)
            inner_rings.append(ri)
        add_hollow_lofted_shell(bm_cast, outer_rings, inner_rings)

        # Rear inner wheel housing arch (WM 536855): clears rear tire & PASM coilover cleanly!
        add_arch_shell(bm_steel, s, x_in=0.635, x_out=0.775, cz=-1.2124, cy=0.3585,
                       r_in=0.402, r_out=0.418, a_start_deg=26, a_end_deg=154, steps=18)

    o_steel = finalize_bmesh(bm_steel, "BIW991__801_070__rear_bulkhead_wheel_housings", mats["BIW_HighStrengthSteel"], col)
    o_cast = finalize_bmesh(bm_cast, "BIW991__801_070__rear_strut_towers", mats["BIW_CastAluminum"], col)
    return o_steel, o_cast


def build_rear_engine_cradle_frame(col, mats, datums):
    """PET 801-075 / 801-090 / WM 530255 & 534455: Cast/extruded rear side members, rear subframe pads & engine cradle."""
    bm = bmesh.new()
    for s in (+1, -1):
        # Twin rear longitudinal side members (matches p1586.png!)
        # Runs from rocker sill torque-box (Z=-0.785) over rear subframe mounts to rear crash-box flange (Z=-1.965)!
        # Keeps strictly outboard of engine-991.glb (|X|<=0.355) & inboard of rear tire (|X|>=0.633)!
        rings = [
            rect_ring_xy(s * 0.560, 0.275, -0.785, 0.048, 0.052),  # floor/sill torque box
            rect_ring_xy(s * 0.450, 0.465, -0.960, 0.038, 0.048),  # routed cleanly inboard of rear PASM coilover!
            rect_ring_xy(s * 0.446, 0.525, -1.212, 0.038, 0.048),  # arched cleanly OVER rear CV axle & inboard of spring!
            rect_ring_xy(s * 0.485, 0.515, -1.495, 0.044, 0.050),  # rear subframe aft mount (clears rear tower!)
            rect_ring_xy(s * 0.490, 0.485, -1.780, 0.046, 0.056),  # engine-mount side rail
            rect_ring_xy(s * 0.495, 0.485, -1.965, 0.046, 0.060),  # rear crash-box mount face
        ]
        add_lofted_sections(bm, rings, cap_ends=True)

        # Diagonal torque-box outrigger tying rocker sill into rear side member
        swept_beam(bm, [
            (s * 0.745, 0.265, -0.785),
            (s * 0.560, 0.275, -0.815),
        ], w=0.082, h=0.086, ch=0.008)

        # Rear bumper crash-box flange plate (distinctive square flange in p1586.png!)
        add_box_car(bm, s * 0.495 - 0.064, s * 0.495 + 0.064, 0.415, 0.555, -1.985, -1.965, bevel=0.008)

        # Rear axle-carrier (subframe) 4 chassis mounting bosses (cleanly above rear subframe arms!)
        for z_m, y_m in [(-0.960, 0.365), (-1.495, 0.415)]:
            add_cylinder_y(bm, s * 0.480, z_m, y_m, y_m + 0.055, r=0.024, segs=16)

        # Dynamic engine mount (PADM) bracket extending inward from rear side member to X=±0.385, Z=-1.800
        swept_beam(bm, [
            (s * 0.490, 0.495, -1.800),
            (s * 0.385, 0.565, -1.800),
        ], w=0.062, h=0.048, ch=0.006)
        add_cylinder_y(bm, s * 0.385, -1.800, 0.545, 0.585, r=0.024, segs=16)

        # Rear engine-bay upper perimeter rail from C-pillar base (Z=-1.565) to rear lock cross-member (Z=-1.975)
        # Strictly inside 11Mtl rear quarter/deck curve (Z=-1565->Y=900, Z=-1780->Y=835, Z=-1975->Y=750)
        swept_beam(bm, [
            (s * 0.550, 0.900, -1.565),
            (s * 0.530, 0.835, -1.780),
            (s * 0.500, 0.750, -1.975),
        ], w=0.042, h=0.042, ch=0.006)

        # Vertical rear corner post connecting lower crash-box flange to upper decklid frame
        add_box_car(bm, s * 0.500 - 0.026, s * 0.500 + 0.026, 0.530, 0.755, -1.982, -1.940, bevel=0.005)

    # Rear engine-bay upper lock-carrier cross-member (Z=-1.975, Y=0.735..0.775, clears 11Mtl tail Y=0.83..0.92 & intake!)
    swept_beam(bm, [
        (-0.520, 0.755, -1.975),
        (-0.260, 0.770, -2.015),
        (0.000, 0.775, -2.025),
        (0.260, 0.770, -2.015),
        (0.520, 0.755, -1.975),
    ], w=0.052, h=0.042, ch=0.006)

    # Rear aluminum bumper impact cross-beam (Z=-1.995..-2.055, Y=0.440..0.530, clears 11Mtl bumper Z=-2.20 & exhaust tips Y<=0.43!)
    swept_beam(bm, [
        (-0.625, 0.485, -1.955),
        (-0.495, 0.485, -2.015),
        (-0.250, 0.485, -2.045),
        (0.000, 0.485, -2.055),
        (0.250, 0.485, -2.045),
        (0.495, 0.485, -2.015),
        (0.625, 0.485, -1.955),
    ], w=0.052, h=0.092, ch=0.008)

    # Rear cross-member bridge (WM 534455) tying rear damper towers across top of engine bay (Z=-1.212, Y=0.765..0.805)
    add_box_car(bm, -0.535, 0.535, 0.765, 0.802, -1.245, -1.180, bevel=0.006)

    return finalize_bmesh(bm, "BIW991__801_090__rear_engine_cradle_frame", mats["BIW_CastAluminum"], col)


def add_anchor_empties(col, datums):
    """Create named Empty nodes (`Anchor991__*`) for every hardpoint in `biw-datums-991.json`."""
    created = []
    for key, spec in datums["anchors"].items():
        emp = bpy.data.objects.new(f"Anchor991__{key}", None)
        emp.empty_display_type = "PLAIN_AXES"
        emp.empty_display_size = 0.06
        emp.location = c2b(*spec["pos"])
        emp["pet"] = spec.get("pet", "")
        emp["note"] = spec.get("note", "")
        col.objects.link(emp)
        created.append(emp)
    return created


# ---------------------------------------------------------------------------
# Shell Import (normalized to exact `prepareCarrera991()` space) & Clearance Audit
# ---------------------------------------------------------------------------
def import_normalized_shell(col_name: str = "RefShell991"):
    shell_col = bpy.data.collections.new(col_name)
    bpy.context.scene.collection.children.link(shell_col)
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=str(SHELL_GLB))
    imported = [o for o in bpy.data.objects if o not in before]
    for o in imported:
        for c in list(o.users_collection):
            c.objects.unlink(o)
        shell_col.objects.link(o)

    # Wrap in a root empty and apply exact prepareCarrera991() normalization
    root = bpy.data.objects.new("RefShell991__Root", None)
    shell_col.objects.link(root)
    for o in imported:
        if o.parent is None:
            o.parent = root

    bpy.context.view_layer.update()
    # Compute world bbox of all mesh vertices in Three.js car space (b2c)
    xs, ys, zs = [], [], []
    meshes = [o for o in imported if o.type == "MESH"]
    for o in meshes:
        mw = o.matrix_world
        for v in o.data.vertices:
            gx, gy, gz = b2c(mw @ v.co)
            xs.append(gx); ys.append(gy); zs.append(gz)
    sx, sy, sz = max(xs) - min(xs), max(ys) - min(ys), max(zs) - min(zs)
    length_axis = sz if sz > sx else max(sx, sy, sz)
    sf = 4.491 / length_axis

    root.scale = (sf, sf, sf)
    bpy.context.view_layer.update()

    xs2, ys2, zs2 = [], [], []
    for o in meshes:
        mw = o.matrix_world
        for v in o.data.vertices:
            gx, gy, gz = b2c(mw @ v.co)
            xs2.append(gx); ys2.append(gy); zs2.append(gz)
    cx = 0.5 * (min(xs2) + max(xs2))
    cy_min = min(ys2)
    cz = 0.5 * (min(zs2) + max(zs2))
    # Shift by (-cx, -cy_min, -cz) in car space -> c2b(-cx, -cy_min, -cz) in Blender
    root.location = c2b(-cx, -cy_min, -cz)
    bpy.context.view_layer.update()
    return shell_col, root, meshes


def build_bvh_for_meshes(objs):
    bm = bmesh.new()
    for o in objs:
        me = o.data
        mw = o.matrix_world
        vmap = [bm.verts.new(mw @ v.co) for v in me.vertices]
        for poly in me.polygons:
            vs = [vmap[i] for i in poly.vertices]
            try:
                bm.faces.new(vs)
            except ValueError:
                pass
    bmesh.ops.triangulate(bm, faces=bm.faces)
    bm.verts.ensure_lookup_table()
    bm.faces.ensure_lookup_table()
    bvh = BVHTree.FromBMesh(bm)
    bm.free()
    return bvh


def audit_biw_against_shell(biw_objs, shell_meshes):
    """Quantitative clearance & penetration audit of every BIW module against outer shell, tires & interior."""
    def by_mat(mat_names):
        out = []
        for o in shell_meshes:
            ms = [m.name for m in o.data.materials if m]
            if any(n in ms for n in mat_names):
                out.append(o)
        return out

    body_objs = by_mat({"11Mtl"})
    tire_objs = by_mat({"T1Mtl"})
    int_objs = by_mat({"Sw1Mtl"})

    bvh_tire = build_bvh_for_meshes(tire_objs) if tire_objs else None
    bvh_int = build_bvh_for_meshes(int_objs) if int_objs else None
    bvh_body = build_bvh_for_meshes(body_objs) if body_objs else None

    # Compute body outer envelope envelope per (Z, Y) band for fast protrusion test
    body_pts_car = []
    for o in body_objs:
        mw = o.matrix_world
        for v in o.data.vertices:
            body_pts_car.append(b2c(mw @ v.co))

    results = {}
    for o in biw_objs:
        mw = o.matrix_world
        verts_bl = [mw @ v.co for v in o.data.vertices]
        verts_car = [b2c(v) for v in verts_bl]

        # 1. Min clearance to tires (mm) + direct radial check to 4 wheels
        min_tire_mm = 9999.0
        if bvh_tire:
            for v in verts_bl:
                _, _, _, d = bvh_tire.find_nearest(v)
                if d is not None and d * 1000 < min_tire_mm:
                    min_tire_mm = d * 1000

        # 2. Min clearance to interior Sw1Mtl (mm)
        min_int_mm = 9999.0
        if bvh_int:
            for v in verts_bl:
                _, _, _, d = bvh_int.find_nearest(v)
                if d is not None and d * 1000 < min_int_mm:
                    min_int_mm = d * 1000

        # 3. Raycast outward from car centerline (0, y, z) toward vertex to detect protrusion outside 11Mtl skin!
        protrusions = []
        if bvh_body:
            for v_bl, (gx, gy, gz) in zip(verts_bl, verts_car):
                # Test ray from (0, gy, gz) outward along +X/-X (if |gx|>0.15) AND upward along +Y (if gy>0.55)
                if abs(gx) > 0.25:
                    origin = c2b(0.0, gy, gz)
                    direction = (v_bl - origin).normalized()
                    hit, _, _, dist = bvh_body.ray_cast(origin, direction, abs(gx) + 0.5)
                    if hit is not None and dist < abs(gx) - 0.005:
                        # Check that the hit wasn't an interior fender lip in wheel arch; confirm vertex is beyond outer skin
                        # Cast from outside inward to get true outermost skin surface
                        out_origin = c2b(math.copysign(1.2, gx), gy, gz)
                        in_dir = (origin - out_origin).normalized()
                        hit_out, _, _, d_out = bvh_body.ray_cast(out_origin, in_dir, 1.2)
                        if hit_out is not None:
                            skin_x = abs(b2c(hit_out)[0])
                            if abs(gx) > skin_x + 0.004:
                                protrusions.append((round(gx * 1000, 1), round(gy * 1000, 1), round(gz * 1000, 1), round((abs(gx) - skin_x) * 1000, 1)))
                # Upward protrusion test (roof / hood / rear deck)
                if gy > 0.55:
                    top_origin = c2b(gx, 1.8, gz)
                    down_dir = c2b(0, -1, 0).normalized()
                    hit_top, _, _, _ = bvh_body.ray_cast(top_origin, down_dir, 1.5)
                    if hit_top is not None:
                        skin_y = b2c(hit_top)[1]
                        if gy > skin_y + 0.004:
                            protrusions.append((round(gx * 1000, 1), round(gy * 1000, 1), round(gz * 1000, 1), round((gy - skin_y) * 1000, 1)))

        xs = [p[0] * 1000 for p in verts_car]
        ys = [p[1] * 1000 for p in verts_car]
        zs = [p[2] * 1000 for p in verts_car]
        results[o.name] = {
            "bbox_mm": {
                "x": [round(min(xs), 1), round(max(xs), 1)],
                "y": [round(min(ys), 1), round(max(ys), 1)],
                "z": [round(min(zs), 1), round(max(zs), 1)],
            },
            "min_tire_clearance_mm": round(min_tire_mm, 1),
            "min_interior_dist_mm": round(min_int_mm, 1),
            "skin_protrusion_count": len(protrusions),
            "worst_protrusions_mm": sorted(protrusions, key=lambda p: -p[3])[:5],
        }
    return results


# ---------------------------------------------------------------------------
# Studio & Ghost-Shell Verification Renders
# ---------------------------------------------------------------------------
def make_ghost_material(name: str, rgba, alpha: float):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = rgba
    bsdf.inputs["Roughness"].default_value = 0.25
    bsdf.inputs["Metallic"].default_value = 0.1
    bsdf.inputs["Alpha"].default_value = alpha
    m.blend_method = "BLEND" if hasattr(m, "blend_method") else "HASHED"
    return m


def render_verification_views(biw_objs, shell_meshes, out_dir: Path):
    out_dir.mkdir(parents=True, exist_ok=True)
    tk.setup_cycles(samples=48, res=(1024, 640))
    verts_biw = tk.gather_verts(biw_objs)
    zmin = float(verts_biw[:, 2].min())
    stage = tk.setup_stage(zmin - 0.02, hdri="studio.exr", hdri_strength=0.60)

    # 1. Standalone BIW views (hide RefShell991)
    for o in shell_meshes:
        o.hide_render = True
        o.hide_viewport = True

    # In Blender: car front = -Y (az=0), car left = +X (az=90), car rear = +Y (az=180)
    standalone_views = [
        ("biw_front34", 42, 24, 52, False),
        ("biw_rear34", 138, 24, 52, False),
        ("biw_side", 90, 2, 85, True),
        ("biw_top", 90, 89, 85, True),
        ("biw_bottom", 90, -89, 85, True),
    ]
    for name, az, el, lens, ortho in standalone_views:
        tk.render_view(stage, verts_biw, tk.sph(az, el), str(out_dir / f"{name}.png"), lens=lens, ortho=ortho, margin=0.08)

    # 2. Ghost-shell overlay views (translucent blue body + dark tires + warm translucent interior)
    m_ghost_body = make_ghost_material("GhostBody", (0.18, 0.52, 0.90, 1.0), 0.14)
    m_ghost_glass = make_ghost_material("GhostGlass", (0.55, 0.80, 0.95, 1.0), 0.10)
    m_ghost_tire = make_ghost_material("GhostTire", (0.06, 0.06, 0.07, 1.0), 0.35)
    m_ghost_int = make_ghost_material("GhostInt", (0.70, 0.35, 0.22, 1.0), 0.14)

    visible_shell = []
    for o in shell_meshes:
        ms = [m.name for m in o.data.materials if m]
        if "11Mtl" in ms:
            o.data.materials.clear(); o.data.materials.append(m_ghost_body)
            o.hide_render = False; visible_shell.append(o)
        elif "Window1Mtl" in ms:
            o.data.materials.clear(); o.data.materials.append(m_ghost_glass)
            o.hide_render = False; visible_shell.append(o)
        elif "T1Mtl" in ms or "Ri1Mtl" in ms:
            o.data.materials.clear(); o.data.materials.append(m_ghost_tire)
            o.hide_render = False; visible_shell.append(o)
        elif "Sw1Mtl" in ms:
            o.data.materials.clear(); o.data.materials.append(m_ghost_int)
            o.hide_render = False; visible_shell.append(o)
        else:
            o.hide_render = True

    verts_all = tk.gather_verts(biw_objs + visible_shell)
    # Place floor right at tire contact patch (Blender Z = 0.0) so ghost tires rest cleanly on ground!
    for obj in list(bpy.data.objects):
        if obj.name.lower() in ("floor", "grid", "shadowcatcher", "stage_floor"):
            obj.location.z = 0.0
    stage_ground = tk.setup_stage(0.0, hdri="studio.exr", hdri_strength=0.60)
    overlay_views = [
        ("overlay_side", 90, 2, 100, True),
        ("overlay_front34", 42, 22, 55, False),
        ("overlay_rear34", 138, 22, 55, False),
        ("overlay_top", 90, 89, 85, True),
    ]
    for name, az, el, lens, ortho in overlay_views:
        tk.render_view(stage_ground, verts_all, tk.sph(az, el), str(out_dir / f"{name}.png"), lens=lens, ortho=ortho, margin=0.06)


def main():
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    ap = argparse.ArgumentParser()
    ap.add_argument("--mode", choices=["build", "render"], default="render")
    args = ap.parse_args(argv)

    datums = json.loads(DATUM_JSON.read_text(encoding="utf-8"))
    bpy.ops.wm.read_factory_settings(use_empty=True)
    mats = build_materials()

    biw_col = bpy.data.collections.new("BIW_991_1_C2S")
    bpy.context.scene.collection.children.link(biw_col)

    biw_objs = []
    biw_objs.append(build_front_side_members(biw_col, mats, datums))
    biw_objs.append(build_front_strut_towers(biw_col, mats, datums))
    biw_objs.append(build_front_frunk_and_wheel_housings(biw_col, mats, datums))
    biw_objs.append(build_front_firewall_plenum(biw_col, mats, datums))
    biw_objs.append(build_floorpan_and_tunnel(biw_col, mats, datums))
    biw_objs.append(build_rocker_sills(biw_col, mats, datums))
    biw_objs.append(build_greenhouse_pillars(biw_col, mats, datums))
    o_rb, o_rt = build_rear_bulkhead_towers_arches(biw_col, mats, datums)
    biw_objs.extend([o_rb, o_rt])
    biw_objs.append(build_rear_engine_cradle_frame(biw_col, mats, datums))
    anchors = add_anchor_empties(biw_col, datums)

    bpy.context.view_layer.update()

    # 1. Export clean BIW GLB (ONLY BIW meshes + Anchor empties, before importing ref shell!)
    OUT_GLB.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.object.select_all(action="DESELECT")
    for o in biw_objs + anchors:
        o.select_set(True)
    bpy.ops.export_scene.gltf(
        filepath=str(OUT_GLB),
        export_format="GLB",
        use_selection=True,
        export_yup=True,
        export_extras=True,
    )
    print(f"Exported BIW GLB -> {OUT_GLB} ({OUT_GLB.stat().st_size / 1024:.1f} KB)")

    # 2. Assembly geometry audit (refmodel_toolkit)
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    asm_audit = tk.audit_assembly(biw_objs, out_dir=OUT_DIR, gap_tol=0.015, symmetry_axis="X")
    print("\n=== ASSEMBLY AUDIT ===")
    print(json.dumps({
        "floating_groups": asm_audit.get("floating_groups"),
        "inverted_normals": asm_audit.get("inverted_normals"),
        "bad_scale": asm_audit.get("bad_scale"),
        "symmetry": asm_audit.get("symmetry"),
    }, indent=2))

    # 3. Shell / Tire / Interior Clearance Audit
    _, _, shell_meshes = import_normalized_shell()
    clearance = audit_biw_against_shell(biw_objs, shell_meshes)
    (OUT_DIR / "clearance_audit.json").write_text(json.dumps(clearance, indent=2), encoding="utf-8")
    print("\n=== SHELL / TIRE / INTERIOR CLEARANCE AUDIT ===")
    for name, c in clearance.items():
        print(f"  {name:46s} tire>={c['min_tire_clearance_mm']:5.1f}mm  int>={c['min_interior_dist_mm']:5.1f}mm  protrusions={c['skin_protrusion_count']:3d}  worst={c['worst_protrusions_mm'][:2]}")

    # Save .blend for inspection
    bpy.ops.wm.save_as_mainfile(filepath=str(OUT_BLEND))

    if args.mode == "render":
        render_verification_views(biw_objs, shell_meshes, OUT_DIR)
        print(f"\nRendered verification views -> {OUT_DIR}")


if __name__ == "__main__":
    main()
