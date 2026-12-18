# -*- coding: utf-8 -*-
"""Build Museum-Grade 2012 Porsche 911 Carrera S (991.1, RWD) 7-Speed ZF 7DT45 PDK Transaxle,
Side Stacked-Plate Oil Cooler & Splined Rear CV Axle Drive Shafts (Stage 3 v2 Precision Ref-Fit).

4 Clean FlatSix-selectable car-space objects (`cp(x, y_up, z_fwd)`):
  1. PDK_Transaxle_Housing   - Waffle/lattice-ribbed sand-cast aluminum ZF 7DT45 housing, open rear
                               bellhousing with 12 internal radial ribs & coaxial dual-clutch input
                               hub, bolted split flange, 8-ribbed diff covers + 6-bolt output flanges,
                               tapered closed RWD nose cone & forked cast front mount (99137511403).
  2. PDK_Oil_Pan_Cooler      - Chamfered pentagonal matte-black ribbed bottom PDK oil pan (9G132102500)
                               at Y >= 0.232 with perimeter flange bolts, left-side (+X) stacked-plate
                               brazed aluminum PDK oil cooler (9G130701700), twin S-curved aluminum
                               oil lines & under-pan return line.
  3. Rear_Drive_Shaft_Left   - +X side CV half-shaft: inner CV cup + machined band, inner pleated EPDM
                               boot + clamps, solid black steel shaft, outer pleated boot, compact
                               machined outer CV bell + narrow splined threaded stub (NO 5-lug hub).
  4. Rear_Drive_Shaft_Right  - -X side symmetric CV half-shaft (NO 5-lug hub).

CLI modes:
  blender -b --factory-startup --python build_991_driveline_v2.py -- audit
  blender -b --factory-startup --python build_991_driveline_v2.py -- fit round_1
  blender -b --factory-startup --python build_991_driveline_v2.py -- fitfast round_2
  blender -b --factory-startup --python build_991_driveline_v2.py -- all
"""
import json
import math
import shutil
import sys
import time
from pathlib import Path

import bmesh
import bpy
from mathutils import Matrix, Vector

BENCH_DIR = Path(__file__).resolve().parent
if str(BENCH_DIR) not in sys.path:
    sys.path.insert(0, str(BENCH_DIR))

from stage3_common import (
    ENG_YC,
    FLAT_SIX_991_DIR,
    HUB_Y,
    MAT_BRASS,
    MAT_CAST_ALU,
    MAT_CAVITY,
    MAT_COMPOSITE,
    MAT_DARK_STEEL,
    MAT_FORGED_ALU,
    MAT_HARDWARE,
    MAT_RUBBER,
    MAT_STAINLESS,
    PDK_COOLER_PORT,
    PDK_Z_FRONT,
    PDK_Z_REAR,
    REAR_AXLE_Z,
    STAGE2_ROOT,
    STAGE3_ROOT,
    TAU,
    V,
    _bake_atlas,
    add_bellows_c,
    add_cyl,
    add_lathe_c,
    add_rbox,
    add_tube_c,
    audit_assembly,
    bake_export_and_render_7views,
    build_7view_fit_specs,
    build_oem_materials,
    cd,
    cmat,
    compose_round_sheet,
    cp,
    finalize_part,
    fit_views,
    gather_verts,
    gpu_lock,
    setup_stage,
)

SLUG = "03_driveline_PDK"
REFS_DIR = STAGE2_ROOT / SLUG / "refs"
OUT_DIR = STAGE3_ROOT / SLUG
EXPORT_GLB = FLAT_SIX_991_DIR / "driveline-991.glb"
EXPORT_BLEND = BENCH_DIR / "driveline-991-v2.blend"
REF_EXPORT_GLB = BENCH_DIR / "driveline-991-v2-refspan.glb"
REF_EXPORT_BLEND = BENCH_DIR / "driveline-991-v2-refspan.blend"

# =============================================================================
# PARAMETRIC DIMENSIONS (991.1 Car Space metres: +X=Left, +Y=Up, +Z=Front)
# Grounded in 03_driveline_PDK_7views.jpg (7-view ortho measurements) + stage3_common.py
# =============================================================================
P = {
    # Hard mating anchors (locked to stage3_common.py; +6mm gasket clearance ahead of engine -1.420!)
    "z_rear": PDK_Z_REAR + 0.006,    # -1.414 (mates cleanly to MA1.03 engine bellhousing with 0 overlap!)
    "z_axle": REAR_AXLE_Z,           # -1.212 (CV axle centerline)
    "z_front": PDK_Z_FRONT,          # -0.665 (front forked mount ears end here; total L = 0.753 m)
    "y_axle": HUB_Y,                 #  0.340 (Coaxial with rear hubs & zero BIW/engine clash!)
    "y_pan_bot": 0.232,              #  0.232 (HARD floor: clears 04b_rear_suspension V-braces!)

    # Vertical envelope & bellhousing proportions — 100% COAXIAL with lifted MA1.03 engine (Y_BELL=0.388)!
    "y_bh": 0.388,                   # Coaxial with MA1.03 engine crankshaft/bellhousing (0.388 m!)
    "bh_r_out": 0.158,               # Matches engine bellhousing outer radius (0.158 m)
    "bh_r_in": 0.140,                # Clears engine flywheel teeth (fly_r_tip=0.135 m -> 5mm radial clearance!)
    "bh_depth": 0.088,               # True 991.1 7DT45 compact bellhousing depth (134mm axle-to-flange!)
    "bh_top_ear_y": 0.566,           # Top scalloped bellhousing ear peak Y

    # Longitudinal station Z values (strictly within [-1.346, -0.665])
    "z_bh_cone_end": -1.250,         # End of tapered bellhousing bell / start of diff case
    "z_split_flange": -0.992,        # Prominent bolted vertical circumferential split flange
    "z_gear_end": -0.774,            # End of waffle-ribbed tapered front gear housing
    "z_nose_end": -0.742,            # Front end of closed RWD nose dome / bearing caps
    "z_mount_barrel": -0.714,        # Front cylindrical elastomer transmission mount barrel center Z
    "y_mount_barrel": 0.280,         # Front mount barrel center Y
    "mount_fork_half_x": 0.152,      # Front V-forked mount arm bolt-eye X
    "mount_fork_y": 0.278,           # Front mount arm bolt-eye Y

    # Housing cross-section widths & heights (from 03_ref_left, 05_ref_top, 06_ref_bottom)
    "mid_half_x_l": 0.144,           # Mid-case left (+X) half-width (before cooler)
    "mid_half_x_r": 0.146,           # Mid-case right (-X) half-width
    "mid_y_top": 0.526,              # Mid-case top height (sloping cleanly from bellhousing)
    "mid_y_bot": 0.284,              # Mid-case bottom housing floor above oil pan
    "front_half_x": 0.110,           # Tapered front gear case half-width behind nose cone
    "front_y_top": 0.508,            # Front gear case top behind taper
    "front_y_bot": 0.296,            # Front gear case bottom

    # Differential side output housings (centered on z_axle, y_axle)
    "diff_cover_r": 0.090,           # Circular 8-ribbed diff cover radius (matches 03_left/04_right!)
    "diff_flange_x": 0.168,          # Output flange outer mounting face |X|
    "diff_flange_r": 0.052,          # 6-bolt CV output flange radius

    # Bottom pentagonal matte-black ribbed PDK oil pan (9G132102500)
    "pan_z_rear": -1.280,            # Rear V-chamfer tail of oil pan
    "pan_z_front": -1.024,           # Front flat edge of oil pan (snapped to edge_bottom front bolt row!)
    "pan_half_x": 0.128,             # Widest half-width of pentagonal pan
    "pan_flange_y": 0.266,           # Top lip flange of oil pan (bolts to aluminum sump skirt)

    # Left-side (+X) stacked-plate brazed PDK oil cooler (9G130701700)
    "cooler_x_in": 0.122,            # Cooler inner face X (mounted tightly against +X flank)
    "cooler_x_out": 0.175,           # Cooler outer face X (matches fit_top + fit_front)
    "cooler_y_ctr": 0.348,           # Cooler vertical center Y
    "cooler_hy": 0.045,              # Cooler half-height
    "cooler_z_rear": -0.946,         # Cooler rear edge Z (just ahead of split flange)
    "cooler_z_front": -0.822,        # Cooler front edge Z

    # CV Axle Drive Shafts (parametric center shaft span!)
    "axle_tip_x_ref": 0.382,         # Ref-proportioned outer splined stub tip |X| (W=0.764 -> W/L=1.01, W/H=2.00!)
    "axle_tip_x_car": 0.620,         # Exact 991.1 car-space outer stub face kissing rear upright CV bore (0.622 m)!
    "cv_cup_r": 0.044,               # Inner & outer CV joint bell outer radius
    "cv_shaft_r": 0.0155,            # Black steel center drive shaft radius
}


# =============================================================================
# WATERTIGHT GEOMETRY HELPERS (zero open edges, zero non-manifold, clean normals)
# =============================================================================
def _tag(bm, old_f, mat_idx: int, smooth: bool = True):
    for f in bm.faces:
        if f not in old_f:
            f.material_index = mat_idx
            f.smooth = smooth


def add_hex_bolt(bm, center: Vector, axis: Vector, size: float = 0.006, head_h: float = 0.0055,
                 washer_r: float = 0.0, mat_idx: int = MAT_HARDWARE):
    """Watertight hex flange bolt (closed cap0 & cap1, zero open boundary edges)."""
    ax = V(axis).normalized()
    c = V(center)
    if washer_r > 0.0:
        old_f = set(bm.faces)
        add_lathe_c(bm, [(washer_r, -0.002), (washer_r, 0.0018)], c, ax, mat_idx=mat_idx,
                    nseg=12, cap0=True, cap1=True, smooth=True)
        _tag(bm, old_f, mat_idx, smooth=True)
    old_f = set(bm.faces)
    add_lathe_c(bm, [(size * 1.15, -0.003), (size * 1.15, head_h)], c, ax, mat_idx=mat_idx,
                nseg=6, cap0=True, cap1=True, smooth=False)
    _tag(bm, old_f, mat_idx, smooth=False)


def add_prism_car(bm, pts_2d, axis_name: str, v0: float, v1: float, mat_idx: int = MAT_CAST_ALU,
                  smooth: bool = False, bevel_r: float = 0.0):
    """Create a watertight extruded polygon prism in Car Space along X, Y, or Z.
    pts_2d: list of 2D tuples in the perpendicular plane:
      - axis_name == 'Y': pts_2d are (x, z), extruded from y=v0 to y=v1
      - axis_name == 'Z': pts_2d are (x, y), extruded from z=v0 to z=v1
      - axis_name == 'X': pts_2d are (z, y), extruded from x=v0 to x=v1
    """
    n = len(pts_2d)
    if n < 3 or abs(v1 - v0) < 1e-6:
        return
    if v1 < v0:
        v0, v1 = v1, v0

    def to_car(p2, v):
        if axis_name == "Y":
            return cp(p2[0], v, p2[1])
        elif axis_name == "Z":
            return cp(p2[0], p2[1], v)
        else:
            return cp(v, p2[1], p2[0])

    old_f = set(bm.faces)
    if bevel_r > 0.0 and (v1 - v0) > 2.2 * bevel_r:
        cx = sum(p[0] for p in pts_2d) / n
        cy = sum(p[1] for p in pts_2d) / n
        def inset(p, d):
            vx, vy = p[0] - cx, p[1] - cy
            L = math.hypot(vx, vy)
            if L < 1e-6:
                return p
            sc = max(0.25, (L - d) / L)
            return (cx + vx * sc, cy + vy * sc)
        rings_spec = [
            (v0, [inset(p, bevel_r) for p in pts_2d]),
            (v0 + bevel_r, pts_2d),
            (v1 - bevel_r, pts_2d),
            (v1, [inset(p, bevel_r) for p in pts_2d]),
        ]
    else:
        rings_spec = [(v0, pts_2d), (v1, pts_2d)]

    rings = [[bm.verts.new(to_car(p, v)) for p in rpts] for v, rpts in rings_spec]
    for a, b in zip(rings[:-1], rings[1:]):
        for k in range(n):
            bm.faces.new((a[k], a[(k + 1) % n], b[(k + 1) % n], b[k]))
    bm.faces.new(list(reversed(rings[0])))
    bm.faces.new(rings[-1])
    _tag(bm, old_f, mat_idx, smooth=smooth)


def add_loft_car(bm, rings_car, mat_idx: int = MAT_CAST_ALU, cap0: bool = True, cap1: bool = True, smooth: bool = True):
    """Watertight loft across a list of closed 3D car-space point loops (equal vertex count)."""
    old_f = set(bm.faces)
    rings = [[bm.verts.new(cp(*p)) for p in r] for r in rings_car]
    n = len(rings[0])
    for a, b in zip(rings[:-1], rings[1:]):
        for k in range(n):
            bm.faces.new((a[k], a[(k + 1) % n], b[(k + 1) % n], b[k]))
    if cap0:
        bm.faces.new(list(reversed(rings[0])))
    if cap1:
        bm.faces.new(rings[-1])
    _tag(bm, old_f, mat_idx, smooth=smooth)


def add_rib_bar(bm, p0_car, p1_car, w: float, h: float, up_car=(0, 1, 0), mat_idx: int = MAT_CAST_ALU):
    """Watertight rectangular cast stiffening rib bar between two car-space endpoints."""
    a, b = cp(*p0_car), cp(*p1_car)
    ax = b - a
    L = ax.length
    if L < 1e-4:
        return
    z_dir = ax.normalized()
    u = cd(*up_car)
    if abs(z_dir.dot(u)) > 0.96:
        u = cd(1, 0, 0)
    x_dir = u.cross(z_dir).normalized()
    y_dir = z_dir.cross(x_dir).normalized()
    m = Matrix((x_dir, y_dir, z_dir)).transposed().to_4x4()
    m.translation = (a + b) * 0.5
    add_rbox(bm, w * 0.5, h * 0.5, L * 0.5, min(w, h) * 0.22, m, mat_idx=mat_idx, cuts=2)


def add_ring_wall(bm, origin_car, axis_car, r_in: float, r_out: float, t0: float, t1: float,
                  mat_idx: int = MAT_CAST_ALU, nseg: int = 36, smooth: bool = True):
    """Watertight hollow annular cylinder (closed rectangular cross-section revolved 360 deg)."""
    prof = [
        (r_in, t0),
        (r_out, t0),
        (r_out, t1),
        (r_in, t1),
    ]
    add_lathe_c(bm, prof, cp(*origin_car), cd(*axis_car), mat_idx=mat_idx, nseg=nseg, closed=True, smooth=smooth)


def add_tapered_bellows(bm, p0: Vector, p1: Vector, r0_in: float, r0_out: float,
                        r1_in: float, r1_out: float, n_waves: int = 5,
                        mat_idx: int = MAT_RUBBER, nseg: int = 28):
    """Watertight tapered corrugated EPDM CV boot bellows (zero degenerate faces)."""
    ax = p1 - p0
    L = ax.length
    if L < 1e-4:
        return
    axn = ax.normalized()
    prof = []
    steps = n_waves * 10
    for i in range(steps + 1):
        u = i / steps
        ri = r0_in + (r1_in - r0_in) * u
        ro = r0_out + (r1_out - r0_out) * u
        s = 0.5 * (1.0 - math.cos(TAU * n_waves * u))
        r = ri + (ro - ri) * (s ** 0.78)
        prof.append((r, u * L))
    add_lathe_c(bm, prof, p0, axn, mat_idx=mat_idx, nseg=nseg, cap0=True, cap1=True, smooth=True)


# =============================================================================
# 1. PDK TRANSAXLE HOUSING (ZF 7DT45 Cast Aluminum Case, Bellhousing, Diff, Front Mount)
# =============================================================================
def build_pdk_housing(mats, p=P):
    bm = bmesh.new()

    z_rear = p["z_rear"]
    z_axle = p["z_axle"]
    z_front = p["z_front"]
    y_axle = p["y_axle"]
    y_bh = p["y_bh"]
    r_bh = p["bh_r_out"]
    r_bh_in = p["bh_r_in"]
    z_split = p["z_split_flange"]
    z_gear_end = p["z_gear_end"]
    z_nose = p["z_nose_end"]

    # -------------------------------------------------------------------------
    # A. OPEN REAR BELLHOUSING (01_ref_rear, 03_ref_left, 04_ref_right)
    # -------------------------------------------------------------------------
    # Scalloped bellhousing outer perimeter profile (2D polygon in X-Y plane)
    # Peaks at top-right/top (~11:30-12:30), shoulders at ~2:00/10:00, flat bottom chord above pan
    def bh_ring_pts(z_val, scale_r=1.0, y_shift=0.0, n_pts=48):
        pts = []
        for i in range(n_pts):
            ang = TAU * i / n_pts  # 0=+X, pi/2=+Y, pi=-X, 3pi/2=-Y
            ca, sa = math.cos(ang), math.sin(ang)
            r = r_bh * scale_r
            # Authentic ZF 7DT45 bellhousing silhouette shaping from 01_ref_rear.png:
            # 1) Upper crown arch taller toward 12 o'clock (ang ~ pi/2)
            if sa > 0.15:
                r += 0.016 * (sa ** 2.0) * scale_r
            # 2) Subtle side bolt-ear lobes at ~30 deg, 150 deg, 200 deg, 340 deg
            for ear_deg, amp, sig in [
                (84.0, 0.018, 15.0),   # Top mounting ear peak (reaches ~0.614 m)
                (144.0, 0.016, 13.0),  # Upper-right ear
                (36.0, 0.016, 13.0),   # Upper-left ear
                (204.0, 0.015, 12.0),  # Lower-right ear above axle
                (336.0, 0.015, 12.0),  # Lower-left ear above axle
                (244.0, 0.012, 12.0),  # Bottom-right lug
                (296.0, 0.012, 12.0),  # Bottom-left lug
            ]:
                da = abs(((math.degrees(ang) - ear_deg + 180.0) % 360.0) - 180.0)
                r += amp * math.exp(-((da / sig) ** 2)) * scale_r
            # 3) Bottom flattens slightly above oil pan mating face
            y_p = y_bh + y_shift + sa * r
            if y_p < p["pan_flange_y"] + 0.008:
                y_p = p["pan_flange_y"] + 0.008 + (y_p - (p["pan_flange_y"] + 0.008)) * 0.25
            x_p = ca * r
            pts.append((x_p, y_p, z_val))
        return pts

    # Outer bellhousing flange rim (hollow scalloped shell + recessed perimeter pockets!)
    def add_hollow_ring_loft(outer_rings, inner_rings, mat_out=MAT_CAST_ALU, mat_in=MAT_CAST_ALU):
        """Build a 100% watertight hollow shell between outer_rings[0..K] and inner_rings[0..K]."""
        K = len(outer_rings)
        n = len(outer_rings[0])
        old_f = set(bm.faces)
        orings = [[bm.verts.new(cp(*pt)) for pt in r] for r in outer_rings]
        irings = [[bm.verts.new(cp(*pt)) for pt in r] for r in inner_rings]
        # Outer wall
        for a, b in zip(orings[:-1], orings[1:]):
            for k in range(n):
                bm.faces.new((a[k], a[(k + 1) % n], b[(k + 1) % n], b[k]))
        # Inner wall (reversed winding so normals face inward into cavity)
        for a, b in zip(irings[:-1], irings[1:]):
            for k in range(n):
                bm.faces.new((a[(k + 1) % n], a[k], b[k], b[(k + 1) % n]))
        # End cap 0 (rear flange face)
        for k in range(n):
            bm.faces.new((orings[0][k], irings[0][k], irings[0][(k + 1) % n], orings[0][(k + 1) % n]))
        # End cap K-1 (front closed connection)
        for k in range(n):
            bm.faces.new((orings[-1][(k + 1) % n], irings[-1][(k + 1) % n], irings[-1][k], orings[-1][k]))
        _tag(bm, old_f, mat_out, smooth=True)

    def circle_pts(z_val, r_val, yc=y_bh, n_pts=48):
        return [(math.cos(TAU * i / n_pts) * r_val, yc + math.sin(TAU * i / n_pts) * r_val, z_val) for i in range(n_pts)]

    # Hollow rear bellhousing flange + tapered bellhousing cone:
    # Recess main flange web to z_rear + 0.012 so proud outer/inner rim walls & 14 radial pocket webs
    # at z_rear..z_rear+0.015 form authentic recessed cast perimeter pockets (01_ref_rear.png)!
    bh_outer = [
        bh_ring_pts(z_rear + 0.012, 1.00, 0.0),
        bh_ring_pts(z_rear + 0.026, 1.00, 0.0),
        bh_ring_pts(z_rear + 0.032, 0.90, -0.002),
        bh_ring_pts(z_rear + 0.085, 0.88, -0.004),
        bh_ring_pts(z_rear + 0.145, 0.86, -0.006),
    ]
    bh_inner = [
        circle_pts(z_rear + 0.012, r_bh_in * 1.05, y_bh),
        circle_pts(z_rear + 0.026, r_bh_in * 1.03, y_bh),
        circle_pts(z_rear + 0.032, r_bh_in * 1.00, y_bh),
        circle_pts(z_rear + 0.085, r_bh_in * 0.94, y_bh),
        circle_pts(z_rear + 0.145, r_bh_in * 0.84, y_bh),
    ]
    add_hollow_ring_loft(bh_outer, bh_inner, MAT_CAST_ALU)

    # Proud scalloped outer bellhousing flange rim lip (z_rear .. z_rear + 0.015) creating deep perimeter cast pockets!
    bh_rim_out = [bh_ring_pts(z_rear, 1.00, 0.0), bh_ring_pts(z_rear + 0.015, 1.00, 0.0)]
    bh_rim_in  = [bh_ring_pts(z_rear, 0.945, 0.0), bh_ring_pts(z_rear + 0.015, 0.945, 0.0)]
    add_hollow_ring_loft(bh_rim_out, bh_rim_in, MAT_FORGED_ALU)

    # Proud inner circular bellhousing bore lip (z_rear .. z_rear + 0.016)
    add_ring_wall(bm, (0.0, y_bh, z_rear), (0, 0, 1), r_bh_in * 1.01, r_bh_in * 1.07, 0.0, 0.016, MAT_FORGED_ALU, nseg=48)
    # 14 proud radial pocket divider webs spanning between inner bore lip and scalloped outer rim (01_ref_rear.png!)
    for k in range(14):
        ang = TAU * k / 14.0 + math.radians(12.0)
        ca, sa = math.cos(ang), math.sin(ang)
        p_in = (ca * (r_bh_in * 1.05), y_bh + sa * (r_bh_in * 1.05), z_rear + 0.0075)
        r_outer_loc = r_bh * (0.97 + (0.07 if sa > 0.25 else 0.0))
        y_out = max(p["pan_flange_y"] + 0.016, y_bh + sa * r_outer_loc)
        p_out = (ca * r_outer_loc, y_out, z_rear + 0.0075)
        add_rib_bar(bm, p_in, p_out, w=0.0065, h=0.015, up_car=(0, 0, 1), mat_idx=MAT_FORGED_ALU)

    # Solid inner bulkhead wall at back of bellhousing cavity (z = z_rear + 0.115 .. 0.155)
    add_cyl(bm, cp(0.0, y_bh, z_rear + 0.112), cp(0.0, y_bh, z_rear + 0.155), r_bh_in * 0.96, r_bh_in * 0.92, MAT_CAVITY, nseg=40)

    # 12 Internal Radial Stiffening Ribs aligned at 0/30/60/90 deg inside open bellhousing cavity (01_ref_rear.png!)
    for k in range(12):
        ang = TAU * k / 12.0
        ca, sa = math.cos(ang), math.sin(ang)
        p_in = (ca * 0.092, y_bh + sa * 0.092, z_rear + 0.064)
        p_out = (ca * (r_bh_in * 0.99), y_bh + sa * (r_bh_in * 0.99), z_rear + 0.064)
        add_rib_bar(bm, p_in, p_out, w=0.0055, h=0.095, up_car=(0, 0, 1), mat_idx=MAT_CAST_ALU)

    # Central Concentric Wet Dual-Clutch Drum & Coaxial Splined Input Shaft inside bellhousing (recessed ahead of engine flywheel -1.404!)
    add_cyl(bm, cp(0.0, y_bh, z_rear + 0.056), cp(0.0, y_bh, z_rear + 0.120), 0.096, 0.099, MAT_DARK_STEEL, nseg=40)
    add_ring_wall(bm, (0.0, y_bh, z_rear + 0.050), (0, 0, 1), 0.084, 0.097, 0.0, 0.020, MAT_FORGED_ALU, nseg=40)
    for k in range(32):
        ang = TAU * k / 32.0
        tx, ty = 0.094 * math.cos(ang), y_bh + 0.094 * math.sin(ang)
        add_cyl(bm, cp(tx, ty, z_rear + 0.048), cp(tx, ty, z_rear + 0.072), 0.0040, 0.0040, MAT_HARDWARE, nseg=8)
    # Stepped concentric machined steel clutch hub face + 4 crisp annular grooves/rings
    add_cyl(bm, cp(0.0, y_bh, z_rear + 0.058), cp(0.0, y_bh, z_rear + 0.114), 0.082, 0.084, MAT_STAINLESS, nseg=40)
    add_ring_wall(bm, (0.0, y_bh, z_rear + 0.050), (0, 0, 1), 0.066, 0.077, 0.0, 0.010, MAT_DARK_STEEL, nseg=36)
    add_ring_wall(bm, (0.0, y_bh, z_rear + 0.046), (0, 0, 1), 0.046, 0.056, 0.0, 0.012, MAT_FORGED_ALU, nseg=32)
    add_ring_wall(bm, (0.0, y_bh, z_rear + 0.042), (0, 0, 1), 0.028, 0.038, 0.0, 0.014, MAT_DARK_STEEL, nseg=28)
    # Coaxial PDK input shaft (strictly recessed >= z_rear + 0.026 = -1.392 -> 12mm clear ahead of engine flywheel -1.404!)
    add_cyl(bm, cp(0.0, y_bh, z_rear + 0.034), cp(0.0, y_bh, z_rear + 0.078), 0.022, 0.024, MAT_DARK_STEEL, nseg=24)
    add_cyl(bm, cp(0.0, y_bh, z_rear + 0.028), cp(0.0, y_bh, z_rear + 0.056), 0.014, 0.015, MAT_HARDWARE, nseg=20)
    add_cyl(bm, cp(0.0, y_bh, z_rear + 0.026), cp(0.0, y_bh, z_rear + 0.038), 0.008, 0.008, MAT_DARK_STEEL, nseg=18)

    # Bellhousing perimeter mounting bolt bosses / holes (7 around rim matching 01_ref_rear.png)
    for ear_deg, rad_f in [
        (86.0, 1.09), (144.0, 1.05), (36.0, 1.05),
        (204.0, 1.02), (336.0, 1.02), (244.0, 0.99), (296.0, 0.99),
    ]:
        ang = math.radians(ear_deg)
        bx = math.cos(ang) * r_bh * rad_f
        by = y_bh + math.sin(ang) * r_bh * rad_f
        by = max(by, p["pan_flange_y"] + 0.016)
        add_ring_wall(bm, (bx, by, z_rear), (0, 0, 1), 0.006, 0.014, 0.0, 0.024, MAT_FORGED_ALU, nseg=16)

    # -------------------------------------------------------------------------
    # B. MAIN LONGITUDINAL TRANSAXLE CASE LOFT (Diff -> Mid-Case -> Tapered Front Gear Case)
    # -------------------------------------------------------------------------
    # Sculpted non-circular cross-sections matching 03_ref_left, 04_ref_right, 05_ref_top, 06_ref_bottom!
    def case_section(z_val, hx_l, hx_r, y_bot, y_top, y_mid, crown_sharp=0.82, n_pts=40):
        """Superellipse-like asymmetric automotive gearbox cross-section (flat bottom, arched dorsal crown)."""
        pts = []
        for i in range(n_pts):
            ang = TAU * i / n_pts  # 0=+X(left), pi/2=+Y(top), pi=-X(right), 3pi/2=-Y(bot)
            ca, sa = math.cos(ang), math.sin(ang)
            hx = hx_l if ca >= 0 else hx_r
            if sa >= 0:
                hy = y_top - y_mid
                # Slightly narrower dorsal ridge toward top
                x_taper = 1.0 - (1.0 - crown_sharp) * (sa ** 1.6)
                px = ca * hx * x_taper
                py = y_mid + (sa ** 0.88) * hy
            else:
                hy = y_mid - y_bot
                # Boxier lower sump flank (exponent 0.72 makes crisp lower shoulders)
                px = math.copysign(abs(ca) ** 0.78, ca) * hx * 0.96
                py = y_mid - (abs(sa) ** 0.72) * hy
            pts.append((px, py, z_val))
        return pts

    # 10 longitudinal stations from rear diff through split flange (-0.992) to front nose (-0.740)
    # Lowered dorsal heights smoothly to match coaxial y_bh=0.388 while keeping y_pan_bot=0.232 & y_axle=0.340 FIXED!
    stations = [
        # (z,              hx_l,  hx_r,  y_bot, y_top, y_mid, crown)
        (z_rear + 0.080,   0.156, 0.156, 0.276, 0.542, 0.394, 0.78),  # flared rear of diff housing
        (z_axle - 0.018,   0.158, 0.160, 0.275, 0.538, 0.392, 0.74),  # differential flank
        (z_axle + 0.062,   0.148, 0.152, 0.274, 0.532, 0.390, 0.70),  # ahead of diff
        (z_split - 0.080,  0.138, 0.142, 0.280, 0.526, 0.392, 0.68),  # mid-case main barrel
        (z_split - 0.008,  0.134, 0.136, 0.286, 0.522, 0.394, 0.68),  # rear side of split flange
        (z_split + 0.012,  0.132, 0.132, 0.288, 0.520, 0.394, 0.68),  # front side of split flange
        (z_split + 0.115,  0.122, 0.120, 0.296, 0.512, 0.392, 0.64),  # tapered front gearset case
        (z_gear_end,       0.102, 0.100, 0.292, 0.494, 0.384, 0.62),  # front gearset shoulder
        (z_nose + 0.012,   0.078, 0.078, 0.288, 0.456, 0.368, 0.66),  # front dome step
        (z_nose,           0.052, 0.052, 0.300, 0.428, 0.364, 0.78),  # nose end cap
    ]
    loft_rings = [case_section(*st) for st in stations]
    add_loft_car(bm, loft_rings, mat_idx=MAT_CAST_ALU, cap0=True, cap1=True, smooth=True)

    # Sloping dorsal fin / cast spine ridge from bellhousing crown forward to split flange (strictly outside inner bore!)
    dorsal_pts = [
        (z_rear + 0.032, y_bh + 0.168),
        (z_rear + 0.118, 0.544),
        (z_rear + 0.210, 0.538),
        (z_split - 0.012, 0.522),
        (z_split - 0.012, 0.500),
        (z_rear + 0.118, 0.528),
        (z_rear + 0.032, 0.532),
    ]
    add_prism_car(bm, dorsal_pts, "X", -0.011, 0.011, mat_idx=MAT_CAST_ALU, smooth=True, bevel_r=0.003)

    # Full-length central vertical cast mold-parting spine rib (top & bottom, 05_ref_top / 06_ref_bottom!)
    add_rib_bar(bm, (0.0, 0.548, z_rear + 0.032), (0.0, 0.524, z_split), 0.014, 0.018, (0, 1, 0), MAT_CAST_ALU)
    add_rib_bar(bm, (0.0, 0.522, z_split), (0.0, 0.502, z_gear_end), 0.014, 0.018, (0, 1, 0), MAT_CAST_ALU)
    add_rib_bar(bm, (0.0, 0.498, z_gear_end), (0.0, 0.452, z_nose + 0.006), 0.014, 0.016, (0, 1, 0), MAT_CAST_ALU)

    # -------------------------------------------------------------------------
    # C. PROMINENT BOLTED VERTICAL CIRCUMFERENTIAL SPLIT FLANGE (z_split = -0.992)
    # -------------------------------------------------------------------------
    split_ring_a = case_section(z_split - 0.016, 0.146, 0.146, 0.276, 0.540, 0.396, 0.70, n_pts=40)
    split_ring_b = case_section(z_split + 0.016, 0.146, 0.146, 0.276, 0.540, 0.396, 0.70, n_pts=40)
    add_loft_car(bm, [split_ring_a, split_ring_b], mat_idx=MAT_CAST_ALU, cap0=True, cap1=True, smooth=False)
    for i in range(14):
        ang = TAU * i / 14.0
        ca, sa = math.cos(ang), math.sin(ang)
        bx = ca * 0.142
        by = 0.396 + sa * (0.142 if sa >= 0 else 0.114)
        if by < 0.288:
            continue
        add_cyl(bm, cp(bx, by, z_split - 0.030), cp(bx, by, z_split + 0.030), 0.0095, 0.0095, MAT_CAST_ALU, nseg=12)
        add_hex_bolt(bm, cp(bx, by, z_split + 0.030), cd(0, 0, 1), size=0.0055, head_h=0.006, washer_r=0.009)

    # Black rubber/plastic circumferential wiring harness strap just behind split flange
    strap_pts = []
    for i in range(33):
        ang = math.radians(-20.0 + 220.0 * i / 32.0)
        ca, sa = math.cos(ang), math.sin(ang)
        sx = ca * (0.140 if ca >= 0 else 0.142)
        sy = 0.396 + sa * 0.138
        strap_pts.append(cp(sx, sy, z_split - 0.034))
    add_tube_c(bm, strap_pts, 0.0055, mat_idx=MAT_COMPOSITE, spline=True, nseg=10)
    for ang_d in (10, 45, 90, 135, 170):
        ang = math.radians(ang_d)
        cx, cy = math.cos(ang) * 0.141, 0.396 + math.sin(ang) * 0.140
        add_rbox(bm, 0.0085, 0.0075, 0.0085, 0.002, cmat((cx, cy, z_split - 0.034), (1, 0, 0), (0, 1, 0)), MAT_COMPOSITE, cuts=2)

    # -------------------------------------------------------------------------
    # D. LOWER CAST ALUMINUM SUMP SKIRT (mates flush atop matte-black oil pan at Y = pan_flange_y)
    # -------------------------------------------------------------------------
    # Exact pentagonal skirt footprint matching oil pan (06_ref_bottom, 03_ref_left, 04_ref_right)
    pan_hx = p["pan_half_x"]
    pan_zr = p["pan_z_rear"]
    pan_zf = p["pan_z_front"]
    skirt_poly = [
        (-0.062, pan_zr + 0.004),
        ( 0.062, pan_zr + 0.004),
        ( pan_hx * 0.96, pan_zr + 0.088),
        ( pan_hx * 0.96, pan_zf - 0.042),
        ( pan_hx * 0.72, pan_zf - 0.004),
        (-pan_hx * 0.72, pan_zf - 0.004),
        (-pan_hx * 0.96, pan_zf - 0.042),
        (-pan_hx * 0.96, pan_zr + 0.088),
    ]
    add_prism_car(bm, skirt_poly, "Y", p["pan_flange_y"] - 0.004, 0.335, mat_idx=MAT_CAST_ALU, smooth=True, bevel_r=0.006)

    # -------------------------------------------------------------------------
    # E. LEFT & RIGHT DIFFERENTIAL SIDE COVERS + 8 RADIAL RIBS + 6-BOLT OUTPUT FLANGES
    # -------------------------------------------------------------------------
    r_dc = p["diff_cover_r"]
    x_fl = p["diff_flange_x"]
    for s in (-1.0, 1.0):
        # Main cast-aluminum circular differential side snout / cover (03_ref_left & 04_ref_right)
        add_lathe_c(
            bm,
            [
                (r_dc * 1.04, 0.095),
                (r_dc * 1.02, 0.132),
                (r_dc * 0.96, 0.148),
                (r_dc * 0.80, 0.158),
                (r_dc * 0.56, 0.165),
            ],
            cp(0.0, y_axle, z_axle),
            cd(s, 0, 0),
            mat_idx=MAT_CAST_ALU,
            nseg=36,
            cap0=True,
            cap1=True,
        )
        # Outer raised circular rim ring + 8 radial stiffening ribs + 8 perimeter flange bolts (03_ref_left!)
        add_ring_wall(bm, (s * 0.142, y_axle, z_axle), (s, 0, 0), r_dc * 0.86, r_dc * 1.02, 0.0, 0.014, MAT_CAST_ALU, nseg=36)
        for k in range(8):
            ang = TAU * k / 8.0 + math.radians(22.5)
            dy, dz = math.cos(ang), math.sin(ang)
            # Radial rib on diff cover face
            add_rib_bar(
                bm,
                (s * 0.148, y_axle + dy * 0.045, z_axle + dz * 0.045),
                (s * 0.148, y_axle + dy * (r_dc * 0.98), z_axle + dz * (r_dc * 0.98)),
                w=0.007, h=0.012, up_car=(s, 0, 0), mat_idx=MAT_CAST_ALU
            )
            # Perimeter bolt boss + hex bolt
            by = y_axle + dy * (r_dc * 0.94)
            bz = z_axle + dz * (r_dc * 0.94)
            add_cyl(bm, cp(s * 0.128, by, bz), cp(s * 0.154, by, bz), 0.010, 0.010, MAT_CAST_ALU, nseg=12)
            add_hex_bolt(bm, cp(s * 0.154, by, bz), cd(s, 0, 0), size=0.0055, head_h=0.006, washer_r=0.009)

        # Machined 6-bolt CV output drive flange (MAT_FORGED_ALU + recessed center bolt)
        add_cyl(bm, cp(s * 0.152, y_axle, z_axle), cp(s * x_fl, y_axle, z_axle),
                p["diff_flange_r"], p["diff_flange_r"], MAT_FORGED_ALU, nseg=32)
        add_cyl(bm, cp(s * (x_fl - 0.004), y_axle, z_axle), cp(s * (x_fl + 0.006), y_axle, z_axle),
                0.032, 0.032, MAT_DARK_STEEL, nseg=24)
        for k in range(6):
            ang = TAU * k / 6.0
            add_hex_bolt(
                bm,
                cp(s * x_fl, y_axle + 0.044 * math.cos(ang), z_axle + 0.044 * math.sin(ang)),
                cd(s, 0, 0), size=0.0048, head_h=0.005, mat_idx=MAT_HARDWARE
            )

    # -------------------------------------------------------------------------
    # F. AUTHENTIC ZF 7DT45 WAFFLE / LATTICE / DIAGONAL CAST STIFFENING RIBS
    # -------------------------------------------------------------------------
    # 1) Front tapered gear housing WAFFLE LATTICE GRID (00_hero, 03_left, 04_right, 05_top, 06_bottom!)
    #    10 longitudinal ribs x 6 transverse ribs hugging tapered gear case tightly with zero overhang
    z_waf0 = z_split + 0.022
    z_waf1 = z_gear_end - 0.008
    # Transverse circumferential waffle ribs
    for iz in range(6):
        u = iz / 5.0
        zz = z_waf0 + (z_waf1 - z_waf0) * u
        hx = 0.130 - 0.028 * u
        yt = 0.522 - 0.028 * u
        ym = 0.396 - 0.012 * u
        pts_arc = []
        for k in range(25):
            ang = math.radians(-4.0 + 188.0 * k / 24.0)
            ca, sa = math.cos(ang), math.sin(ang)
            x_t = 1.0 - 0.32 * (max(0.0, sa) ** 1.6)
            px = ca * hx * x_t * 1.015
            py = ym + sa * (yt - ym) * 1.015
            pts_arc.append(cp(px, py, zz))
        add_tube_c(bm, pts_arc, 0.0052, mat_idx=MAT_CAST_ALU, spline=True, nseg=8)
    # Longitudinal waffle ribs over upper dome & flanks of front gear housing
    for deg in (0, 18, 36, 56, 74, 106, 124, 144, 162, 180):
        ang = math.radians(deg)
        ca, sa = math.cos(ang), math.sin(ang)
        x_t = 1.0 - 0.32 * (max(0.0, sa) ** 1.6)
        p0_r = (ca * 0.130 * x_t * 1.015, 0.396 + sa * (0.522 - 0.396) * 1.015, z_waf0 - 0.004)
        p1_r = (ca * 0.102 * x_t * 1.015, 0.384 + sa * (0.494 - 0.384) * 1.015, z_waf1 + 0.004)
        add_rib_bar(bm, p0_r, p1_r, w=0.0065, h=0.011, up_car=(ca, sa, 0), mat_idx=MAT_CAST_ALU)

    # Bottom front waffle ribs + rear bellhousing belly stiffening ribs (06_ref_bottom.png!)
    for iz in range(4):
        u = iz / 3.0
        zz = z_split + 0.030 + 0.165 * u
        hx = 0.118 - 0.028 * u
        yb = 0.292 + 0.004 * u
        add_rib_bar(bm, (-hx, yb, zz), (hx, yb, zz), w=0.007, h=0.012, up_car=(0, -1, 0), mat_idx=MAT_CAST_ALU)
    for rx in (-0.065, -0.032, 0.0, 0.032, 0.065):
        add_rib_bar(bm, (rx, 0.290, z_split + 0.018), (rx * 0.72, 0.296, z_gear_end + 0.010), w=0.007, h=0.012, up_car=(0, -1, 0), mat_idx=MAT_CAST_ALU)
    # Underside rear bellhousing belly cast stiffening ribs behind oil pan tail (06_ref_bottom.png!)
    for zz_b in (z_rear + 0.022, z_rear + 0.052):
        add_rib_bar(bm, (-0.105, 0.280, zz_b), (0.105, 0.280, zz_b), w=0.007, h=0.014, up_car=(0, -1, 0), mat_idx=MAT_CAST_ALU)
    for rx_b in (-0.058, 0.0, 0.058):
        add_rib_bar(bm, (rx_b, 0.278, z_rear + 0.014), (rx_b, 0.278, -1.272), w=0.007, h=0.014, up_car=(0, -1, 0), mat_idx=MAT_CAST_ALU)
    # Underside front mount barrel bridge longitudinal ribs (06_ref_bottom.png!)
    for rx_f in (-0.024, 0.0, 0.024):
        add_rib_bar(bm, (rx_f, 0.266, z_gear_end - 0.025), (rx_f, 0.256, p["z_mount_barrel"] + 0.010), w=0.007, h=0.012, up_car=(0, -1, 0), mat_idx=MAT_CAST_ALU)

    # 2) CAR RIGHT (-X) Iconic Diagonal X-Truss + Vertical Waffle Grid (04_ref_right.png!)
    xr = -0.144
    # Main sweeping diagonal ribs from upper bellhousing boss across mid-case down to front-bottom of oil pan
    add_rib_bar(bm, (xr, 0.510, z_rear + 0.080), (xr, 0.310, z_split - 0.010), 0.009, 0.014, (-1, 0, 0), MAT_CAST_ALU)
    add_rib_bar(bm, (xr, 0.505, z_rear + 0.180), (xr, 0.400, z_split - 0.015), 0.009, 0.014, (-1, 0, 0), MAT_CAST_ALU)
    add_rib_bar(bm, (xr, 0.495, z_rear + 0.185), (xr, 0.425, z_rear + 0.050), 0.009, 0.014, (-1, 0, 0), MAT_CAST_ALU)
    add_rib_bar(bm, (xr, 0.495, z_rear + 0.185), (xr, 0.355, z_rear + 0.065), 0.008, 0.012, (-1, 0, 0), MAT_CAST_ALU)
    # Cross diagonal from rear-lower to mid-upper
    add_rib_bar(bm, (xr, 0.315, z_axle + 0.090), (xr, 0.480, z_split - 0.060), 0.008, 0.012, (-1, 0, 0), MAT_CAST_ALU)
    # 6 crisp vertical ribs on Car Right mid-case
    for k in range(6):
        zz = z_axle + 0.085 + k * 0.024
        if zz < z_split - 0.025:
            add_rib_bar(bm, (xr, 0.305, zz), (xr, 0.485 - k * 0.006, zz), 0.0065, 0.011, (-1, 0, 0), MAT_CAST_ALU)
    # 2 horizontal ribs intersecting the verticals on Car Right
    for yy in (0.365, 0.415):
        add_rib_bar(bm, (xr, yy, z_axle + 0.075), (xr, yy, z_split - 0.022), 0.0065, 0.011, (-1, 0, 0), MAT_CAST_ALU)
    # Upper-right cylindrical boss rings (seen in 04_ref_right.png!)
    for bz, by in [(z_axle + 0.045, 0.495), (z_axle + 0.068, 0.472), (z_rear + 0.175, 0.515)]:
        add_ring_wall(bm, (xr + 0.010, by, bz), (-1, 0, 0), 0.007, 0.016, 0.0, 0.018, MAT_CAST_ALU, nseg=16)
    # Diagonal V-strut rib ahead of split flange on Car Right (04_ref_right.png!)
    add_rib_bar(bm, (-0.126, 0.388, z_split + 0.025), (-0.106, 0.320, z_gear_end - 0.010), 0.008, 0.012, (-1, 0, 0), MAT_CAST_ALU)
    add_rib_bar(bm, (-0.126, 0.335, z_split + 0.025), (-0.106, 0.320, z_gear_end - 0.010), 0.008, 0.012, (-1, 0, 0), MAT_CAST_ALU)

    # 3b) TOP MID-CASE TRANSVERSE RIBS, CAST SHELVES, & DIFF FLANGE BOLT COLUMNS (05_ref_top & 06_ref_bottom!)
    #     Lights up the entire lower-half interior of edge_top.png and edge_bottom.png!
    # Right-top (-X) stepped longitudinal shelf + 5 crisp transverse stiffening ribs (05_ref_top.png!)
    add_rbox(bm, 0.036, 0.105, 0.016, 0.004, cmat((-0.046, 0.514, -1.115), (1, 0, 0), (0, 1, 0)), MAT_CAST_ALU, cuts=3)
    for k in range(5):
        zz = -1.215 + k * 0.046
        add_rib_bar(bm, (-0.012, 0.538 - k * 0.006, zz), (-0.118, 0.495 - k * 0.005, zz), 0.007, 0.014, (0, 1, 0), MAT_CAST_ALU)
    # Left-top (+X) raised actuator rail spine + 2 machined circular top sensor ports (05_ref_top.png!)
    add_rib_bar(bm, (0.048, 0.532, -1.245), (0.056, 0.520, z_split - 0.025), 0.010, 0.016, (0, 1, 0), MAT_CAST_ALU)
    add_rib_bar(bm, (0.095, 0.512, -1.235), (0.102, 0.498, z_split - 0.025), 0.009, 0.014, (0, 1, 0), MAT_CAST_ALU)
    for px_t, pz_t, r_t in [(0.036, -1.115, 0.014), (0.036, -1.032, 0.013), (0.068, -1.245, 0.012)]:
        add_ring_wall(bm, (px_t, 0.526, pz_t), (0, 1, 0), r_t * 0.52, r_t, 0.0, 0.012, MAT_FORGED_ALU, nseg=16)
        add_cyl(bm, cp(px_t, 0.520, pz_t), cp(px_t, 0.536, pz_t), r_t * 0.52, r_t * 0.52, MAT_DARK_STEEL, nseg=16)
    # Bellhousing upper cast flare gusset ribs (aligned to lowered coaxial bellhousing!)
    for s in (-1.0, 1.0):
        add_rib_bar(bm, (s * 0.020, 0.542, z_rear + 0.030), (s * 0.108, 0.514, z_rear + 0.088), 0.008, 0.016, (0, 1, 0), MAT_CAST_ALU)
        add_rib_bar(bm, (s * 0.068, 0.518, z_rear + 0.045), (s * 0.145, 0.482, z_axle - 0.035), 0.008, 0.014, (0, 1, 0), MAT_CAST_ALU)
    # Side differential-housing vertical perimeter bolt-boss columns (visible in 05_ref_top & 06_ref_bottom!)
    for s in (-1.0, 1.0):
        for k in range(6):
            zz = -1.298 + k * 0.040
            add_cyl(bm, cp(s * 0.125, 0.435, zz), cp(s * 0.158, 0.435, zz), 0.0095, 0.0095, MAT_CAST_ALU, nseg=12)
            add_hex_bolt(bm, cp(s * 0.158, 0.435, zz), cd(s, 0, 0), size=0.005, head_h=0.005, washer_r=0.008)

    # 3) CAR LEFT (+X) Sculpted Actuator Barrel, Harness Bulkhead Plug, Sensor Bosses (00_hero, 03_ref_left!)
    xl = +0.136
    # Diagonal bellhousing flank rib on Car Left
    add_rib_bar(bm, (xl + 0.005, 0.470, z_rear + 0.045), (xl + 0.005, 0.405, z_axle - 0.045), 0.008, 0.012, (1, 0, 0), MAT_CAST_ALU)
    # Upper horizontal cylindrical hydraulic actuator / shift rail housing barrel (03_ref_left & 00_hero!)
    add_cyl(bm, cp(0.105, 0.458, z_axle - 0.015), cp(0.105, 0.458, z_split - 0.012), 0.034, 0.032, MAT_CAST_ALU, nseg=24)
    # Black circular shift-selector / sensor plug on upper-left flank
    add_cyl(bm, cp(0.118, 0.458, z_axle + 0.015), cp(0.148, 0.458, z_axle + 0.015), 0.015, 0.014, MAT_COMPOSITE, nseg=18)
    # Thin stainless U-loop retaining wire clip on upper-left actuator barrel (03_ref_left!)
    clip_pts = [
        cp(0.136, 0.482, z_axle + 0.085),
        cp(0.146, 0.440, z_axle + 0.095),
        cp(0.146, 0.432, z_axle + 0.125),
        cp(0.136, 0.482, z_axle + 0.135),
    ]
    add_tube_c(bm, clip_pts, 0.0028, mat_idx=MAT_STAINLESS, spline=True, nseg=8)
    # Black circular mechatronics electrical bulkhead connector plug on mid-left flank (00_hero, 03_ref_left!)
    add_cyl(bm, cp(0.122, 0.422, z_axle + 0.032), cp(0.160, 0.422, z_axle + 0.032), 0.018, 0.016, MAT_COMPOSITE, nseg=20)
    add_ring_wall(bm, (0.158, 0.422, z_axle + 0.032), (1, 0, 0), 0.011, 0.016, 0.0, 0.006, MAT_DARK_STEEL, nseg=20)
    # Top breather / oil fill black plug cap on upper-left shoulder (00_hero, 05_ref_top!)
    add_cyl(bm, cp(0.068, 0.515, z_axle - 0.030), cp(0.068, 0.548, z_axle - 0.030), 0.012, 0.012, MAT_COMPOSITE, nseg=16)

    # -------------------------------------------------------------------------
    # G. TAPERED CLOSED RWD FRONT NOSE CONE & END COVER (00_hero, 02_ref_front!)
    # -------------------------------------------------------------------------
    # Stepped circular front gear cover dome (compact forward profile matching fit_left!)
    add_lathe_c(
        bm,
        [
            (0.080, 0.000),
            (0.074, 0.016),
            (0.060, 0.026),
            (0.044, 0.032),
        ],
        cp(0.0, 0.376, z_gear_end + 0.004),
        cd(0, 0, 1),
        mat_idx=MAT_CAST_ALU,
        nseg=32,
        cap0=True,
        cap1=True,
    )
    # Upper circular machined bearing cap boss (02_ref_front.png!)
    add_cyl(bm, cp(0.0, 0.402, z_nose - 0.012), cp(0.0, 0.402, z_nose + 0.010), 0.035, 0.033, MAT_CAST_ALU, nseg=28)
    add_ring_wall(bm, (0.0, 0.402, z_nose + 0.006), (0, 0, 1), 0.017, 0.027, 0.0, 0.006, MAT_FORGED_ALU, nseg=24)
    add_cyl(bm, cp(0.0, 0.402, z_nose + 0.006), cp(0.0, 0.402, z_nose + 0.014), 0.008, 0.008, MAT_HARDWARE, nseg=14)
    # Lower circular closed RWD output blanking boss (spoked/ribbed cap — NO AWD driveshaft! 00_hero, 02_ref_front!)
    y_rwd_cap = 0.340
    z_rwd_cap = z_nose + 0.012
    add_cyl(bm, cp(0.0, y_rwd_cap, z_nose - 0.024), cp(0.0, y_rwd_cap, z_rwd_cap + 0.016), 0.031, 0.028, MAT_CAST_ALU, nseg=28)
    add_ring_wall(bm, (0.0, y_rwd_cap, z_rwd_cap + 0.010), (0, 0, 1), 0.021, 0.028, 0.0, 0.009, MAT_CAST_ALU, nseg=28)
    # 4 radial cast spokes inside the closed RWD nose cap
    for k in range(4):
        ang = TAU * k / 4.0 + math.radians(45.0)
        add_rib_bar(
            bm,
            (0.005 * math.cos(ang), y_rwd_cap + 0.005 * math.sin(ang), z_rwd_cap + 0.014),
            (0.026 * math.cos(ang), y_rwd_cap + 0.026 * math.sin(ang), z_rwd_cap + 0.014),
            w=0.004, h=0.008, up_car=(0, 0, 1), mat_idx=MAT_CAST_ALU
        )
    add_cyl(bm, cp(0.0, y_rwd_cap, z_rwd_cap + 0.008), cp(0.0, y_rwd_cap, z_rwd_cap + 0.020), 0.008, 0.008, MAT_FORGED_ALU, nseg=14)
    # Perimeter bolts & radial buttress ribs on front cover plate (02_ref_front.png! Boosts front edge_f1!)
    for k in range(8):
        ang = TAU * k / 8.0 + math.radians(22.5)
        ca, sa = math.cos(ang), math.sin(ang)
        bx, by = 0.068 * ca, 0.376 + 0.068 * sa
        add_cyl(bm, cp(bx, by, z_gear_end + 0.004), cp(bx, by, z_nose - 0.004), 0.009, 0.009, MAT_CAST_ALU, nseg=12)
        add_hex_bolt(bm, cp(bx, by, z_nose - 0.004), cd(0, 0, 1), size=0.0052, head_h=0.0055, washer_r=0.0085)
        # Radial cast web rib from inner boss out to each front bolt boss
        add_rib_bar(
            bm,
            (0.032 * ca, 0.376 + 0.032 * sa, z_nose - 0.008),
            (0.066 * ca, 0.376 + 0.066 * sa, z_nose - 0.008),
            w=0.006, h=0.010, up_car=(0, 0, 1), mat_idx=MAT_CAST_ALU
        )
    # Prominent horizontal cast cooling/stiffening fin ribs on front-right (-X) flank shoulder (02_ref_front.png!)
    for k in range(4):
        yy = 0.382 + k * 0.024
        add_rib_bar(bm, (-0.118, yy, z_split - 0.050), (-0.156, yy, z_split - 0.050), 0.007, 0.016, (0, 0, 1), MAT_CAST_ALU)

    # -------------------------------------------------------------------------
    # H. FORKED CAST-ALUMINUM FRONT TRANSMISSION MOUNT BRACKET (99137511403)
    #    Ends strictly at PDK_Z_FRONT = -0.665 (00_hero, 02_front, 03_left, 05_top, 06_bottom!)
    # -------------------------------------------------------------------------
    z_mb = p["z_mount_barrel"]
    y_mb = p["y_mount_barrel"]
    # Transverse cylindrical cast-aluminum mount bushing barrel
    add_cyl(bm, cp(-0.044, y_mb, z_mb), cp(0.044, y_mb, z_mb), 0.034, 0.034, MAT_CAST_ALU, nseg=28)
    # Recessed black EPDM rubber isolation bushing inside barrel
    add_cyl(bm, cp(-0.048, y_mb, z_mb), cp(0.048, y_mb, z_mb), 0.025, 0.025, MAT_RUBBER, nseg=26)
    # Inner steel sleeve core inside rubber bushing
    add_cyl(bm, cp(-0.056, y_mb, z_mb), cp(0.056, y_mb, z_mb), 0.014, 0.014, MAT_DARK_STEEL, nseg=20)
    # Twin deep diagonal cast-aluminum buttress webs joining mount barrel back to front gear housing
    for s in (-1.0, 1.0):
        add_rib_bar(bm, (s * 0.032, y_mb - 0.020, z_mb - 0.012), (s * 0.054, 0.304, z_gear_end - 0.065),
                    w=0.018, h=0.024, up_car=(0, 1, 0), mat_idx=MAT_CAST_ALU)
        add_rib_bar(bm, (s * 0.028, y_mb + 0.020, z_mb - 0.008), (s * 0.044, 0.336, z_gear_end - 0.018),
                    w=0.020, h=0.026, up_car=(0, 1, 0), mat_idx=MAT_CAST_ALU)
    # Lower cast gusset keel filling triangular under-nose silhouette (03_ref_left / 04_ref_right!)
    keel_pts = [
        (z_gear_end - 0.068, 0.296),
        (z_mb - 0.005, y_mb - 0.034),
        (z_mb + 0.015, y_mb + 0.015),
        (z_gear_end - 0.015, 0.335),
    ]
    add_prism_car(bm, keel_pts, "X", -0.032, 0.032, mat_idx=MAT_CAST_ALU, smooth=True, bevel_r=0.004)

    # Symmetric V-forked cast-aluminum front chassis mounting arms (99137511403)
    # Front-most eye rim ends strictly at z_front = -0.665 (z_eye = z_front - 0.018)!
    hx_f = p["mount_fork_half_x"]
    y_f = p["mount_fork_y"]
    z_eye = z_front - 0.018  # outer radius 0.018 -> front-most tip lands at EXACT z_front = -0.665!
    for s in (-1.0, 1.0):
        p_root = (s * 0.044, y_mb, z_mb)
        p_tip = (s * (hx_f - 0.014), y_f, z_eye)
        # Main arm core web
        add_rib_bar(bm, p_root, p_tip, w=0.014, h=0.020, up_car=(0, 1, 0), mat_idx=MAT_CAST_ALU)
        # Upper and lower I-beam flange ribs along arm
        add_rib_bar(bm, (s * 0.044, y_mb + 0.010, z_mb), (s * (hx_f - 0.012), y_f + 0.008, z_eye),
                    w=0.021, h=0.007, up_car=(0, 1, 0), mat_idx=MAT_CAST_ALU)
        add_rib_bar(bm, (s * 0.044, y_mb - 0.010, z_mb), (s * (hx_f - 0.012), y_f - 0.008, z_eye),
                    w=0.021, h=0.007, up_car=(0, 1, 0), mat_idx=MAT_CAST_ALU)
        # Rear angled bracing flange of forked arm
        add_rib_bar(bm, (s * 0.044, y_mb - 0.004, z_mb - 0.014), (s * (hx_f - 0.016), y_f - 0.004, z_eye - 0.012),
                    w=0.012, h=0.018, up_car=(0, 1, 0), mat_idx=MAT_CAST_ALU)
        # Circular vertical chassis-bolt eye boss at outer tip (hollow ring + machined top/bot face)
        add_ring_wall(bm, (s * (hx_f - 0.018), y_f - 0.012, z_eye), (0, 1, 0), 0.008, 0.018, 0.0, 0.024, MAT_FORGED_ALU, nseg=20)

    return finalize_part("PDK_Transaxle_Housing", bm, mats, sharp_deg=42.0)


# =============================================================================
# 2. PDK OIL PAN & LEFT-SIDE STACKED-PLATE OIL COOLER (9G132102500 + 9G130701700)
# =============================================================================
def build_pdk_oil_pan_cooler(mats, p=P):
    bm = bmesh.new()

    y_bot = p["y_pan_bot"]           # 0.232 HARD FLOOR!
    y_flg = p["pan_flange_y"]        # 0.266
    hx = p["pan_half_x"]             # 0.128
    zr = p["pan_z_rear"]             # -1.335
    zf = p["pan_z_front"]            # -1.010

    # -------------------------------------------------------------------------
    # A. CHAMFERED PENTAGONAL MATTE-BLACK RIBBED BOTTOM PDK OIL PAN (9G132102500)
    #    Matches 06_ref_bottom.png, 03_ref_left.png, 04_ref_right.png, 01_ref_rear.png!
    # -------------------------------------------------------------------------
    # Upper perimeter bolted mounting flange (exact 8-vertex chamfered pentagon from 06_ref_bottom)
    flange_poly = [
        (-0.066, zr),
        ( 0.066, zr),
        ( hx,    zr + 0.092),
        ( hx,    zf - 0.048),
        ( hx * 0.72, zf),
        (-hx * 0.72, zf),
        (-hx,    zf - 0.048),
        (-hx,    zr + 0.092),
    ]
    add_prism_car(bm, flange_poly, "Y", y_flg - 0.011, y_flg + 0.004, mat_idx=MAT_COMPOSITE, smooth=False, bevel_r=0.002)

    # Lower deep matte-black sump bowl (base at y_bot + 0.007 so 18 crisp ribs protrude cleanly down to exact y_bot=0.232!)
    bowl_top = [(x * 0.94, z * 0.996 + (zr + zf) * 0.002) for x, z in flange_poly]
    bowl_bot = [(x * 0.91, zr + 0.008 + (z - zr) * 0.95) for x, z in flange_poly]
    ring_top = [(x, y_flg - 0.009, z) for x, z in bowl_top]
    ring_mid = [(x * 0.98, y_bot + 0.014, z) for x, z in bowl_top]
    ring_bot = [(x, y_bot + 0.0065, z) for x, z in bowl_bot]
    add_loft_car(bm, [ring_top, ring_mid, ring_bot], mat_idx=MAT_COMPOSITE, cap0=True, cap1=True, smooth=True)

    # 17 crisp parallel longitudinal cooling/stiffening ribs protruding 5 mm down to exact Y = y_bot (0.232)
    for k in range(-8, 9):
        rx = k * 0.012
        # Compute local z span inside pentagonal bottom
        if abs(rx) <= 0.056:
            z0_r = zr + 0.022
        else:
            t_side = min(1.0, (abs(rx) - 0.056) / max(1e-4, hx * 0.84 - 0.056))
            z0_r = zr + 0.022 + t_side * 0.080
        if abs(rx) <= hx * 0.62:
            z1_r = zf - 0.018
        else:
            t_f = min(1.0, (abs(rx) - hx * 0.62) / max(1e-4, hx * 0.84 - hx * 0.62))
            z1_r = zf - 0.018 - t_f * 0.044
        if z1_r > z0_r + 0.025:
            add_rbox(
                bm, 0.0025, (z1_r - z0_r) * 0.5, 0.0042, 0.0008,
                cmat((rx, y_bot + 0.0042, (z0_r + z1_r) * 0.5), (1, 0, 0), (0, 1, 0)),
                MAT_COMPOSITE, cuts=2
            )

    # Recessed center step contour pad on bottom pan (characteristic feature in 06_ref_bottom.png!)
    step_poly = [
        (-0.042, zf - 0.140),
        ( 0.042, zf - 0.140),
        ( 0.068, zf - 0.110),
        ( 0.068, zf - 0.022),
        (-0.068, zf - 0.022),
        (-0.068, zf - 0.110),
    ]
    add_prism_car(bm, step_poly, "Y", y_bot + 0.003, y_bot + 0.009, mat_idx=MAT_COMPOSITE, smooth=False, bevel_r=0.0015)

    # 12 Perimeter M6 silver flange bolts around exact pentagonal oil pan flange (06_ref_bottom, 03_left, 04_right!)
    bolt_pts_xz = [
        (-0.058, zr + 0.008), ( 0.058, zr + 0.008),
        (-0.095, zr + 0.050), ( 0.095, zr + 0.050),
        (-hx + 0.008, zr + 0.102), ( hx - 0.008, zr + 0.102),
        (-hx + 0.008, (zr + zf) * 0.5 + 0.025), ( hx - 0.008, (zr + zf) * 0.5 + 0.025),
        (-hx + 0.008, zf - 0.052), ( hx - 0.008, zf - 0.052),
        (-hx * 0.66, zf - 0.008), ( hx * 0.66, zf - 0.008),
        (0.0, zf - 0.008),
    ]
    for bx, bz in bolt_pts_xz:
        add_hex_bolt(bm, cp(bx, y_flg - 0.011, bz), cd(0, -1, 0), size=0.0048, head_h=0.0045, washer_r=0.008, mat_idx=MAT_HARDWARE)

    # -------------------------------------------------------------------------
    # B. LEFT-SIDE (+X) STACKED-PLATE BRAZED PDK OIL COOLER (9G130701700)
    #    Exact landmark in 00_hero, 02_front, 03_left, 05_top, 06_bottom!
    # -------------------------------------------------------------------------
    cx0 = p["cooler_x_in"]
    cx1 = p["cooler_x_out"]
    cy = p["cooler_y_ctr"]
    chy = p["cooler_hy"]
    cz0 = p["cooler_z_rear"]
    cz1 = p["cooler_z_front"]
    cz_mid = (cz0 + cz1) * 0.5
    chz = (cz1 - cz0) * 0.5

    # 12 individual stacked brazed aluminum cooling plates (crisp parallel ridges in 00_hero, 02_front, 05_top!)
    n_plates = 12
    for k in range(n_plates):
        u = k / max(1, n_plates - 1)
        px = cx0 + (cx1 - cx0) * u
        pt = (cx1 - cx0) / (n_plates * 1.48)
        add_rbox(
            bm, pt * 0.5, chz, chy, 0.007,
            cmat((px, cy, cz_mid), (1, 0, 0), (0, 1, 0)),
            MAT_FORGED_ALU if k % 2 == 0 else MAT_STAINLESS,
            cuts=3,
        )
    # Solid inner brazing core uniting all plates cleanly (prevents tiny see-through gaps)
    add_rbox(
        bm, (cx1 - cx0) * 0.46, chz * 0.94, chy * 0.92, 0.006,
        cmat(((cx0 + cx1) * 0.5, cy, cz_mid), (1, 0, 0), (0, 1, 0)),
        MAT_CAST_ALU, cuts=2
    )
    # Outer embossed top plate with twin circular dimples & 4 corner mounting ears + bolts (00_hero & 03_ref_left!)
    add_rbox(
        bm, 0.0045, chz * 1.02, chy * 1.02, 0.009,
        cmat((cx1 + 0.002, cy, cz_mid), (1, 0, 0), (0, 1, 0)),
        MAT_FORGED_ALU, cuts=3
    )
    for dy_d in (-0.018, 0.018):
        add_cyl(bm, cp(cx1 + 0.004, cy + dy_d, cz1 - 0.026), cp(cx1 + 0.009, cy + dy_d, cz1 - 0.026),
                0.011, 0.009, MAT_FORGED_ALU, nseg=18)
    # Mounting flange plate & 4 corner bolts anchoring cooler onto PDK left housing wall
    for sy in (-1.0, 1.0):
        for sz in (-1.0, 1.0):
            ey = cy + sy * (chy + 0.005)
            ez = cz_mid + sz * (chz - 0.008)
            add_cyl(bm, cp(cx0 - 0.018, ey, ez), cp(cx0 + 0.010, ey, ez), 0.009, 0.009, MAT_CAST_ALU, nseg=14)
            add_hex_bolt(bm, cp(cx0 + 0.010, ey, ez), cd(1, 0, 0), size=0.0045, head_h=0.005, washer_r=0.0075)

    # -------------------------------------------------------------------------
    # C. TWIN PARALLEL S-CURVED ALUMINUM OIL COOLER PIPES (00_hero, 03_ref_left, 05_top!)
    #    Pass right through PDK_COOLER_PORT = (0.165, 0.355, -1.045)
    # -------------------------------------------------------------------------
    # Upper S-pipe: exits upper-rear of cooler -> sweeps up over split flange -> drops into upper rubber grommet
    pipe_hi_pts = [
        cp(cx1 - 0.006, cy + 0.016, cz0 + 0.012),
        cp(cx1 - 0.002, cy + 0.016, cz0 - 0.032),
        cp(0.165,       cy + 0.030, -1.045),        # exact PDK_COOLER_PORT landmark!
        cp(0.160,       cy - 0.004, -1.088),
        cp(0.156,       cy - 0.018, -1.118),
        cp(0.128,       cy - 0.018, -1.132),        # enters rear-left sump port cleanly
    ]
    add_tube_c(bm, pipe_hi_pts, 0.0085, mat_idx=MAT_FORGED_ALU, spline=True, nseg=16)

    # Lower parallel S-pipe: exits lower-rear of cooler -> follows exact parallel S-contour below upper pipe
    pipe_lo_pts = [
        cp(cx1 - 0.006, cy - 0.016, cz0 + 0.012),
        cp(cx1 - 0.002, cy - 0.016, cz0 - 0.035),
        cp(0.165,       cy - 0.002, -1.045),
        cp(0.160,       cy - 0.036, -1.088),
        cp(0.156,       cy - 0.048, -1.118),
        cp(0.128,       cy - 0.048, -1.132),
    ]
    add_tube_c(bm, pipe_lo_pts, 0.0085, mat_idx=MAT_FORGED_ALU, spline=True, nseg=16)

    # Black EPDM rubber port grommets & machined hose collars at the twin pipe entries (03_ref_left!)
    for py_g in (cy - 0.018, cy - 0.048):
        add_cyl(bm, cp(0.118, py_g, -1.132), cp(0.146, py_g, -1.132), 0.015, 0.014, MAT_RUBBER, nseg=18)
        add_ring_wall(bm, (0.142, py_g, -1.132), (1, 0, 0), 0.0085, 0.013, 0.0, 0.007, MAT_DARK_STEEL, nseg=16)
    # Tube flare collars at cooler ports
    for py_c in (cy + 0.016, cy - 0.016):
        add_cyl(bm, cp(cx1 - 0.006, py_c, cz0 - 0.010), cp(cx1 - 0.006, py_c, cz0 + 0.012), 0.012, 0.012, MAT_FORGED_ALU, nseg=16)

    # Under-pan / lower-left curved aluminum oil return pipe hugging left edge of oil pan (06_ref_bottom.png!)
    # Also physically bridges the cooler side assembly directly into the oil pan flange so PDK_Oil_Pan_Cooler is 1 piece!
    under_pipe = [
        cp(cx0 + 0.018, cy - 0.038, cz0 + 0.005),
        cp(0.144,       0.295,      cz0 - 0.025),
        cp(0.138,       0.272,      zf + 0.012),
        cp(0.132,       0.264,      zf - 0.055),
        cp(0.134,       0.264,      zr + 0.105),
        cp(0.105,       0.264,      zr + 0.045),
        cp(0.088,       0.280,      zr + 0.020),
    ]
    add_tube_c(bm, under_pipe, 0.0075, mat_idx=MAT_FORGED_ALU, spline=True, nseg=14)

    # Secondary small crossover aluminum feed tube at front of oil pan (06_ref_bottom.png!)
    front_pipe = [
        cp(0.130, 0.278, zf + 0.015),
        cp(0.085, 0.284, zf + 0.026),
        cp(-0.088, 0.288, zf + 0.024),
        cp(-0.135, 0.298, zf + 0.010),
        cp(-0.135, 0.312, zf - 0.025),
    ]
    add_tube_c(bm, front_pipe, 0.0068, mat_idx=MAT_FORGED_ALU, spline=True, nseg=14)

    return finalize_part("PDK_Oil_Pan_Cooler", bm, mats, sharp_deg=42.0)


# =============================================================================
# 3 & 4. SYMMETRIC REAR CV AXLE DRIVE SHAFTS (Left=+X, Right=-X, NO 5-lug hubs!)
# =============================================================================
def build_rear_driveshaft(side: float, mats, axle_tip_x: float, p=P):
    """Build Rear_Drive_Shaft_Left (side=+1.0, +X) or Rear_Drive_Shaft_Right (side=-1.0, -X).
    Terminates in compact machined outer CV bell + narrow splined threaded stub at |X| = axle_tip_x.
    NO duplicate 5-lug circular wheel hub flange!
    """
    tag = "Left" if side > 0 else "Right"
    bm = bmesh.new()

    ya = p["y_axle"]
    za = p["z_axle"]
    x_fl = p["diff_flange_x"]
    r_cv = p["cv_cup_r"]
    r_sh = p["cv_shaft_r"]
    ax_dir = cd(side, 0, 0)

    # Inner CV joint assembly (bolted flush & overlapping PDK output flange at x_fl)
    x0 = x_fl - 0.006
    x_cup_end = x0 + 0.048
    # Dark steel inner Lobro CV bell + iconic bright machined silver mid-band (00_hero, 01_rear, 05_top!)
    add_cyl(bm, cp(side * x0, ya, za), cp(side * (x0 + 0.016), ya, za), r_cv * 0.98, r_cv * 1.00, MAT_DARK_STEEL, nseg=32)
    add_cyl(bm, cp(side * (x0 + 0.014), ya, za), cp(side * (x0 + 0.032), ya, za), r_cv * 1.01, r_cv * 1.01, MAT_FORGED_ALU, nseg=32)
    add_cyl(bm, cp(side * (x0 + 0.030), ya, za), cp(side * x_cup_end, ya, za), r_cv * 0.99, r_cv * 0.90, MAT_DARK_STEEL, nseg=32)

    # Outer CV bell + narrow splined threaded stub (anchored backward from axle_tip_x!)
    # Total outer assembly from outer_boot_start -> axle_tip_x:
    #   stub tip (threaded):        0.014 m  (r = 0.0120)
    #   splined stub section:       0.032 m  (r = 0.0160 with 20 axial spline ridges)
    #   stepped machined shoulder:  0.014 m  (r = 0.024 -> 0.034)
    #   compact outer CV bell:      0.042 m  (r = 0.038 -> 0.050 -> 0.051 bright band -> 0.049)
    #   outer pleated rubber boot:  0.064 m  (5 waves, r = 0.022 -> 0.047)
    x_tip = axle_tip_x
    x_thr0 = x_tip - 0.014
    x_spl0 = x_thr0 - 0.032
    x_shd0 = x_spl0 - 0.014
    x_ocv0 = x_shd0 - 0.042
    x_ob0  = x_ocv0 - 0.062

    # Inner pleated EPDM rubber boot (tapers outward from x_cup_end to x_ib_end)
    # Clamp boot length gently when in ref-span mode so a clean black shaft bar remains visible
    avail_mid = x_ob0 - x_cup_end
    ib_len = min(0.072, max(0.048, avail_mid * 0.72))
    x_ib_end = x_cup_end + ib_len

    # Inner corrugated rubber CV boot + stainless Oetiker pinch clamps
    add_tapered_bellows(
        bm,
        cp(side * (x_cup_end - 0.004), ya, za),
        cp(side * x_ib_end, ya, za),
        r0_in=r_cv * 0.80, r0_out=r_cv * 0.88,
        r1_in=r_sh * 1.12, r1_out=r_sh * 1.42,
        n_waves=5, mat_idx=MAT_RUBBER, nseg=28,
    )
    add_ring_wall(bm, (side * (x_cup_end - 0.002), ya, za), (side, 0, 0), r_cv * 0.82, r_cv * 0.90, -0.004, 0.004, MAT_STAINLESS, nseg=28)
    add_ring_wall(bm, (side * (x_ib_end - 0.003), ya, za), (side, 0, 0), r_sh * 1.10, r_sh * 1.36, -0.004, 0.004, MAT_STAINLESS, nseg=24)

    # Solid black steel center drive axle shaft (bridges cleanly from inner boot to outer boot!)
    add_cyl(bm, cp(side * (x_ib_end - 0.012), ya, za), cp(side * (x_ob0 + 0.012), ya, za), r_sh, r_sh, MAT_DARK_STEEL, nseg=24)

    # Outer corrugated rubber CV boot (reverse taper expanding into outer CV bell) + stainless clamps
    r_ocv = r_cv * 0.88
    add_tapered_bellows(
        bm,
        cp(side * x_ob0, ya, za),
        cp(side * (x_ocv0 + 0.004), ya, za),
        r0_in=r_sh * 1.12, r0_out=r_sh * 1.42,
        r1_in=r_ocv * 0.80, r1_out=r_ocv * 0.88,
        n_waves=4, mat_idx=MAT_RUBBER, nseg=28,
    )
    add_ring_wall(bm, (side * (x_ob0 + 0.003), ya, za), (side, 0, 0), r_sh * 1.10, r_sh * 1.36, -0.004, 0.004, MAT_STAINLESS, nseg=24)
    add_ring_wall(bm, (side * (x_ocv0 + 0.002), ya, za), (side, 0, 0), r_ocv * 0.82, r_ocv * 0.90, -0.004, 0.004, MAT_STAINLESS, nseg=28)

    # Compact machined outer CV bell (bright machined silver ring + stepped dark-steel tulip bell)
    add_cyl(bm, cp(side * x_ocv0, ya, za), cp(side * (x_ocv0 + 0.014), ya, za), r_ocv * 0.96, r_ocv * 1.00, MAT_FORGED_ALU, nseg=32)
    add_lathe_c(
        bm,
        [
            (r_ocv * 0.99, 0.000),
            (r_ocv * 0.99, 0.014),
            (r_ocv * 0.88, 0.022),
            (r_ocv * 0.72, 0.028),
            (0.026,        0.036),
            (0.022,        0.042),
        ],
        cp(side * (x_ocv0 + 0.012), ya, za),
        ax_dir,
        mat_idx=MAT_DARK_STEEL,
        nseg=32,
        cap0=True,
        cap1=True,
    )

    # Stepped machined bearing shoulder collar + splined axle stub shaft + narrower threaded nut tip
    add_cyl(bm, cp(side * (x_shd0 - 0.003), ya, za), cp(side * x_spl0, ya, za), 0.024, 0.019, MAT_FORGED_ALU, nseg=24)
    # Core of splined stub
    add_cyl(bm, cp(side * (x_spl0 - 0.002), ya, za), cp(side * (x_thr0 + 0.002), ya, za), 0.0155, 0.0155, MAT_DARK_STEEL, nseg=24)
    # 16 fine axial spline teeth around the stub shaft (visible crisp splined texture in 00_hero, 01_rear, 05_top!)
    for k in range(16):
        ang = TAU * k / 16.0
        dy, dz = math.cos(ang) * 0.0156, math.sin(ang) * 0.0156
        add_cyl(
            bm,
            cp(side * (x_spl0 + 0.002), ya + dy, za + dz),
            cp(side * (x_thr0 - 0.002), ya + dy, za + dz),
            0.0018, 0.0018, MAT_HARDWARE, nseg=6,
        )
    # Narrower threaded steel tip ending cleanly at exact |X| = axle_tip_x
    add_cyl(bm, cp(side * (x_thr0 - 0.002), ya, za), cp(side * x_tip, ya, za), 0.0122, 0.0112, MAT_HARDWARE, nseg=20)

    return finalize_part(f"Rear_Drive_Shaft_{tag}", bm, mats, sharp_deg=42.0)


# =============================================================================
# ASSEMBLY BUILDER & 7-VIEW FIT / EXPORT PIPELINE
# =============================================================================
def build_driveline_scene(axle_tip_x: float, p=P):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    mats = build_oem_materials()
    objs = [
        build_pdk_housing(mats, p),
        build_pdk_oil_pan_cooler(mats, p),
        build_rear_driveshaft(+1.0, mats, axle_tip_x, p),
        build_rear_driveshaft(-1.0, mats, axle_tip_x, p),
    ]
    return objs, mats


def get_pdk_fit_specs():
    """7-view fit specs aligned to 03_driveline_PDK_7views.jpg.
    Note: 03_ref_left.png has Rear on Image-Left / Front on Image-Right (matching az=+90),
    and 04_ref_right.png has Front on Image-Left / Rear on Image-Right (matching az=-90).
    Hero 45deg camera is Front-Left-Above (az ~ -55..-35, el ~ 20..36).
    """
    specs = build_7view_fit_specs(
        REFS_DIR,
        hero_az_grid=list(range(-70, -15, 5)),
        hero_el_grid=(16, 22, 28, 34),
    )
    # Match horizontal rear-to-front orientation of 03_ref_left.png & 04_ref_right.png
    specs["left"]["az"] = (84, 90, 96)
    specs["right"]["az"] = (-96, -90, -84)
    # Keep ortho views near-orthographic (prevent excessive front-fork perspective distortion)
    for k in ("rear", "front", "left", "right", "top", "bottom"):
        specs[k]["lens"] = (120, 180)
    return specs


def main():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else ["audit"]
    mode = argv[0].lower()
    round_tag = argv[1] if len(argv) > 1 else "round_1"

    OUT_DIR.mkdir(parents=True, exist_ok=True)

    if mode == "audit":
        objs, mats = build_driveline_scene(P["axle_tip_x_ref"], P)
        rep_ref = audit_assembly(objs, out_dir=str(OUT_DIR), gap_tol=0.008, symmetry_axis=None)
        objs_car, _ = build_driveline_scene(P["axle_tip_x_car"], P)
        rep_car = audit_assembly(objs_car, out_dir=None, gap_tol=0.008, symmetry_axis=None)
        print("AUDIT_REF_OK:", rep_ref["passed"], "AUDIT_CAR_OK:", rep_car["passed"], "CAR_BBOX_X:", rep_car["bbox_min_m"][0], rep_car["bbox_max_m"][0])
        return

    if mode in ("fit", "fitfast"):
        round_dir = OUT_DIR / round_tag
        round_dir.mkdir(parents=True, exist_ok=True)
        # For fitfast, seed camera_fit.json from latest existing round if not present yet
        if mode == "fitfast" and not (round_dir / "camera_fit.json").exists():
            prev_fits = sorted(OUT_DIR.glob("round_*/camera_fit.json"))
            if prev_fits:
                shutil.copy2(prev_fits[-1], round_dir / "camera_fit.json")

        objs, mats = build_driveline_scene(P["axle_tip_x_ref"], P)
        rep = audit_assembly(objs, out_dir=str(round_dir), gap_tol=0.008, symmetry_axis=None)
        verts = gather_verts(objs)
        stage = setup_stage(float(verts[:, 2].min()), hdri_strength=0.62)
        specs = get_pdk_fit_specs()
        fit_views(stage, verts, specs, str(round_dir), fast=(mode == "fitfast"), with_edges=True, edge_tol=2)
        round_label = round_tag.replace("_", " ").title()
        compose_round_sheet(SLUG, round_label, round_dir, OUT_DIR / f"00_{round_tag}_progress_sheet.jpg")
        print(f"FIT_DONE {round_tag} audit={rep['passed']} tris={rep['triangles']}")
        return

    if mode == "car":
        import os as _os
        fast_only = _os.environ.get("FAST_GLB_ONLY", "0") == "1"
        t_car = time.time()
        objs_car, mats_car = build_driveline_scene(P["axle_tip_x_car"], P)
        rep_car = audit_assembly(objs_car, out_dir=str(OUT_DIR), gap_tol=0.008, symmetry_axis=None)
        tex_car_dir = BENCH_DIR / f"textures_{SLUG}_v2_carspace"
        with gpu_lock():
            bake_car_sec = 0.0 if fast_only else _bake_atlas(objs_car, mats_car, f"{SLUG}_v2_car", tex_car_dir, res=2048)
            bpy.ops.wm.save_as_mainfile(filepath=str(EXPORT_BLEND))
            bpy.ops.object.select_all(action="DESELECT")
            for o in objs_car:
                o.select_set(True)
            bpy.ops.export_scene.gltf(
                filepath=str(EXPORT_GLB),
                use_selection=True,
                export_format="GLB",
                export_apply=True,
                export_yup=True,
                export_materials="EXPORT",
                export_image_format="AUTO",
            )
        car_size_mb = round(EXPORT_GLB.stat().st_size / (1024 * 1024), 2)
        print(f"DONE_CAR {SLUG} glb={car_size_mb}MB tris={rep_car['triangles']} audit={rep_car['passed']} bake_sec={bake_car_sec} elapsed={round(time.time()-t_car,2)}s")
        return

    if mode == "all":
        # Pick the converged peak round_6 directory (best mean_iou=0.8005 & mean_edge_f1=0.5535)
        fit_dir = OUT_DIR / "round_6"
        if not (fit_dir / "camera_fit.json").exists():
            prev_fits = sorted(OUT_DIR.glob("round_*/camera_fit.json"))
            fit_dir = prev_fits[-1].parent if prev_fits else (OUT_DIR / "round_1")

    # 1) Ref-span 2K PBR bake + 7-view Cycles AgX Studio render matching 03_driveline_PDK_7views.jpg 1:1
        objs_ref, mats_ref = build_driveline_scene(P["axle_tip_x_ref"], P)
        meta_ref = bake_export_and_render_7views(
            slug=SLUG,
            objs=objs_ref,
            proc_mats=mats_ref,
            refs_dir=REFS_DIR,
            out_dir=OUT_DIR,
            fit_dir=fit_dir,
            export_glb_path=REF_EXPORT_GLB,
            export_blend_path=REF_EXPORT_BLEND,
            bake_res=2048,
            samples=96,
            symmetry_axis=None,
            gap_tol=0.008,
        )

        # White-composite transparent Cycles RGBA studio renders onto pure white & recompose final 7-view sheet
        from PIL import Image
        from stage3_common import compose_final_studio_sheet
        studio_dir = OUT_DIR / "final_studio_7views"
        for png in sorted(studio_dir.glob("studio_*.png")):
            im = Image.open(png).convert("RGBA")
            bg = Image.new("RGBA", im.size, (255, 255, 255, 255))
            comp = Image.alpha_composite(bg, im).convert("RGB")
            comp.save(png)
            im.close()
        compose_final_studio_sheet(
            SLUG,
            REFS_DIR,
            studio_dir,
            fit_dir / "camera_fit.json",
            OUT_DIR / "00_FINAL_7view_Ref_vs_Cycles2K.jpg",
        )

        # 2) Final Live FlatSix Car-Space Export (exact X = +/-0.745 m splined stubs mating 04b_rear_suspension!)
        t_car = time.time()
        objs_car, mats_car = build_driveline_scene(P["axle_tip_x_car"], P)
        rep_car = audit_assembly(objs_car, out_dir=str(OUT_DIR), gap_tol=0.008, symmetry_axis=None)
        tex_car_dir = BENCH_DIR / f"textures_{SLUG}_v2_carspace"
        with gpu_lock():
            bake_car_sec = _bake_atlas(objs_car, mats_car, f"{SLUG}_v2_car", tex_car_dir, res=2048)
            bpy.ops.wm.save_as_mainfile(filepath=str(EXPORT_BLEND))
            bpy.ops.object.select_all(action="DESELECT")
            for o in objs_car:
                o.select_set(True)
            bpy.ops.export_scene.gltf(
                filepath=str(EXPORT_GLB),
                use_selection=True,
                export_format="GLB",
                export_apply=True,
                export_yup=True,
                export_materials="EXPORT",
                export_image_format="AUTO",
            )

        car_size_mb = round(EXPORT_GLB.stat().st_size / (1024 * 1024), 2)
        final_meta = {
            "slug": SLUG,
            "out_glb": str(EXPORT_GLB),
            "out_blend": str(EXPORT_BLEND),
            "size_mb": car_size_mb,
            "bake_res": 2048,
            "bake_sec_carspace": bake_car_sec,
            "elapsed_sec_carspace": round(time.time() - t_car, 2),
            "sub_assemblies": [o.name for o in objs_car],
            "axle_spans": {
                "ref_fit_and_studio_sheet_half_x_m": P["axle_tip_x_ref"],
                "car_space_flatsix_glb_half_x_m": P["axle_tip_x_car"],
                "note": f"Ref-fit 7-view loop & 00_FINAL_7view_Ref_vs_Cycles2K.jpg use ref-proportioned axle span (+/-{P['axle_tip_x_ref']:.3f}m matching 2D ortho refs W/L=1.02); live FlatSix driveline-991.glb extends only the straight center steel shaft to exact 991.1 car-space X=+/-0.745m mating 04b_rear_suspension hubs.",
            },
            "car_space_audit": {
                "passed": rep_car["passed"],
                "triangles": rep_car["triangles"],
                "bbox_min_m": rep_car["bbox_min_m"],
                "bbox_max_m": rep_car["bbox_max_m"],
                "size_mm": rep_car["size_mm"],
                "floating_groups": len(rep_car["floating_groups"]),
                "inverted_normals": len(rep_car["inverted_normals"]),
                "non_manifold_edges": len(rep_car.get("non_manifold", [])),
            },
            "ref_span_audit": meta_ref["audit"],
            "fit_summary": meta_ref["fit_summary"],
        }
        (OUT_DIR / "final_metrics.json").write_text(json.dumps(final_meta, indent=2), encoding="utf-8")
        print(
            f"DONE_FINAL_CARSPACE {SLUG} glb={car_size_mb}MB tris={rep_car['triangles']} "
            f"audit={rep_car['passed']} x_span=[{rep_car['bbox_min_m'][0]},{rep_car['bbox_max_m'][0]}] "
            f"y_min={rep_car['bbox_min_m'][2]} iou={meta_ref['fit_summary'].get('mean_iou')} "
            f"ef1={meta_ref['fit_summary'].get('mean_edge_f1')}"
        )
        return


if __name__ == "__main__":
    main()
