# -*- coding: utf-8 -*-
"""Build museum-grade v2 2012 Porsche 911 Carrera S (991.1) 3.8L Flat-Six MA1.03 Engine.

Authors directly in 991.1 Car Space via `cp(x, y_up, z_fwd) -> Blender (x, -z_fwd, y_up)`:
  +X = Car Left  (Alternator, Hydraulic Tensioner, Lower Smooth Pulley, MA103_Bank_Left)
  -X = Car Right (A/C Compressor, Upper Idler, Starter Motor, Coolant Stub, MA103_Bank_Right)
  +Y = Up
  +Z = Front     (Bellhousing ENG_Z0 = -1.420, Flywheel)
  -Z = Rear      (Timing Cover ENG_Z1 = -1.915, Serpentine Belt Drive, Truss Carrier + PADM)

Exact 5 FlatSix-selectable objects:
  1. MA103_Crankcase_Sump
  2. MA103_Bank_Left
  3. MA103_Bank_Right
  4. MA103_Belt_Drive
  5. MA103_Carrier_Mounts

CLI usage:
  blender -b --factory-startup --python build_991_engine_v2.py -- <mode> [round_num]
  modes: audit | fit | fitfast | all
"""
import json
import math
import sys
from pathlib import Path

import bmesh
import bpy
from mathutils import Matrix, Vector

BENCH_DIR = Path(__file__).resolve().parent
if str(BENCH_DIR) not in sys.path:
    sys.path.insert(0, str(BENCH_DIR))

from stage3_common import (
    CYL_ZS,
    ENG_YC,
    ENG_Z0,
    ENG_Z1,
    ENG_ZC,
    EXHAUST_PORT_X,
    EXHAUST_PORT_Y,
    FLAT_SIX_991_DIR,
    INTAKE_PORT_X,
    INTAKE_PORT_Y,
    MAT_BRASS,
    MAT_CAST_ALU,
    MAT_CAVITY,
    MAT_COMPOSITE,
    MAT_DARK_STEEL,
    MAT_FORGED_ALU,
    MAT_HARDWARE,
    MAT_RUBBER,
    MAT_STAINLESS,
    STAGE2_ROOT,
    STAGE3_ROOT,
    TAU,
    V,
    add_bolt_c,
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
    perp,
    setup_stage,
)

SLUG = "01_engine_MA103"
REFS_DIR = STAGE2_ROOT / SLUG / "refs"
OUT_DIR = STAGE3_ROOT / SLUG
EXPORT_GLB = FLAT_SIX_991_DIR / "engine-991.glb"
EXPORT_BLEND = BENCH_DIR / "engine-991-v2.blend"

# =============================================================================
# PARAMETRIC DIMENSIONS (991.1 Car Space, metres) — measured from 7-view OEM refs
# =============================================================================
P = dict(
    # Crankcase & split-block core
    cc_hx=0.128,             # crankcase half-width (+/-X)
    cc_y_lo=0.214,           # bottom of front crankcase (eliminates left/right front bottom red sliver!)
    cc_y_hi=0.504,           # top of crankcase deck
    cc_z_front=ENG_Z0 - 0.014,  # -1.434
    cc_z_rear=ENG_Z1 - 0.008,   # -1.923
    seam_hx=0.011,           # central vertical split flange half-width
    # Bellhousing & toothed flywheel at ENG_Z0 = -1.420
    bell_yc=ENG_YC + 0.002,  # 0.362
    bell_r_in=0.138,
    bell_r_out=0.158,
    bell_z_rear=ENG_Z0 - 0.036,
    bell_z_front=ENG_Z0 - 0.006, # -1.426 (clean mating gap behind PDK bellhousing -1.414!)
    fly_r_root=0.128,
    fly_r_tip=0.135,             # Fits cleanly inside PDK hollow bellhousing bore (r_in=0.140)!
    fly_z_rear=ENG_Z0 - 0.022,
    fly_z_front=ENG_Z0 - 0.004,  # -1.424 (pilot flange ends at -1.417 -> 3mm clear of PDK -1.414!)
    fly_teeth=90,
    # Starter motor on Car Right (-X), upper-front next to bellhousing
    starter_x=-0.124,
    starter_y=0.484,
    starter_z0=ENG_Z0 - 0.036,   # Solenoid & brass studs stay strictly behind PDK (-1.414)!
    starter_z1=ENG_Z0 - 0.118,
    starter_r=0.032,
    sol_x=-0.146,
    sol_y=0.514,
    sol_r=0.019,
    # Finned lower oil sump pan (REAR HALF ONLY! Compact width clears exhaust headers!)
    sump_hx=0.122,
    sump_z_rear=-1.816,
    sump_z_front=-1.558,
    sump_y_top=0.244,
    sump_y_flange=0.208,
    sump_y_bot=0.150,
    sump_n_fins=21,
    # Rear timing cover plate
    timing_z_front=-1.776,
    timing_z_rear=-1.812,
    timing_hx=0.155,
    timing_y_lo=0.230,
    timing_y_hi=0.496,
    # Cylinder banks (left = +X, right = -X; exact 388 mm real 9A1 bank length around 118 mm bore pitch!)
    head_x_in=0.122,
    head_x_out=0.281,
    head_y_lo=0.254,
    head_y_hi=0.478,
    head_z_front=-1.386,
    head_z_rear=-1.774,
    # Valve covers (twin-cam DOHC ribbed) — optimal balance W_X = 706 mm
    vc_x_in=0.276,
    vc_x_out=0.332,
    vc_lobe_dy=0.052,        # upper lobe ~0.428, lower lobe ~0.324
    vc_yc=0.376,
    vc_lobe_r=0.0395,
    vc_z_front=-1.388,
    vc_z_rear=-1.776,
    coil_x_tip=0.351,        # total width ~706 mm!
    # Fuel rail & injectors (tucked cleanly under intake manifold runners)
    rail_x=0.268,
    rail_y=0.524,
    rail_r=0.011,
    rail_z_front=-1.425,
    rail_z_rear=-1.740,
    # Belt drive pulley plane (rear of timing cover -> rearmost crank damper at Z = -1.874!)
    belt_z=-1.844,
    # Pulley centers (X in Car Space: +X=Left, -X=Right; Y=Up) & radii
    p_crank=(-0.012, 0.346, 0.075),   # central dark-steel/bronze 6-hole harmonic damper
    p_wp=(0.002, 0.498, 0.057),       # upper-center black 3-bolt water pump pulley
    p_alt=(0.114, 0.488, 0.032),      # upper-left (+X) alternator pulley (clears rear-left intake runner!)
    p_idler=(-0.122, 0.482, 0.043),   # upper-right (-X) black idler pulley
    p_ac=(-0.171, 0.368, 0.060),      # lower-right (-X) A/C compressor clutch pulley
    p_lo=(0.098, 0.264, 0.056),       # lower-left (+X) deeply domed smooth black pulley
    p_ten=(0.066, 0.412, 0.031),      # center-left (+X) ribbed tensioner pulley
    # Alternator housing (+X) — tucked behind rear intake port Z=-1.737 for 0 interference!
    alt_r=0.050,
    alt_z_front=-1.738,
    alt_z_rear=-1.814,
    # A/C compressor housing (-X)
    ac_r=0.056,
    ac_z_front=-1.712,
    ac_z_rear=-1.816,
    # Arched truss rear engine carrier + twin PADM mounts — LOCKED TO BIW WM 5X00IN Z = -1.800!
    carrier_z=-1.800,
    carrier_y_top=0.556,
    carrier_y_arch=0.506,
    carrier_arch_x=0.198,
    padm_x=0.288,
    padm_r_alu=0.040,
    padm_r_rub=0.032,
    padm_y_lo=0.518,
    padm_y_hi=0.578,
)


# =============================================================================
# LOW-LEVEL WATERTIGHT BMESH HELPERS
# =============================================================================
def _tag_new(bm, old_f, mat_idx: int, smooth: bool = True):
    for f in bm.faces:
        if f not in old_f:
            f.material_index = mat_idx
            f.smooth = smooth


def add_box_car(bm, cx, cy, cz, hx, hy, hz, r=0.004, mat_idx=MAT_CAST_ALU, cuts=3):
    """Axis-aligned rounded box in Car Space (hx along X, hy along Y_up, hz along Z_fwd)."""
    # In cmat((cx,cy,cz), (1,0,0), (0,1,0)): local X=car X, local Z=car Y_up, local Y=z x x = car -Z_fwd
    add_rbox(bm, hx, hz, hy, r, cmat((cx, cy, cz), (1, 0, 0), (0, 1, 0)), mat_idx, cuts=cuts)


def add_prism_car(bm, pts_xy_car, z0_car, z1_car, mat_idx=MAT_CAST_ALU, smooth=False):
    """Extrude a 2D polygon in Car-Space (X, Y_up) along Z_fwd from z0_car to z1_car (watertight)."""
    if len(pts_xy_car) < 3:
        return
    # Ensure consistent winding
    area2 = 0.0
    n = len(pts_xy_car)
    for i in range(n):
        x0, y0 = pts_xy_car[i]
        x1, y1 = pts_xy_car[(i + 1) % n]
        area2 += x0 * y1 - x1 * y0
    pts = list(pts_xy_car) if area2 > 0 else list(reversed(pts_xy_car))
    if z1_car < z0_car:
        z0_car, z1_car = z1_car, z0_car
    old_f = set(bm.faces)
    v0 = [bm.verts.new(cp(x, y, z0_car)) for x, y in pts]
    v1 = [bm.verts.new(cp(x, y, z1_car)) for x, y in pts]
    bm.faces.new(v0)
    bm.faces.new(list(reversed(v1)))
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((v0[i], v0[j], v1[j], v1[i]))
    _tag_new(bm, old_f, mat_idx, smooth=smooth)


def add_oval_cyl_car(bm, cx, cy, cz, rx, rz, y0, y1, mat_idx=MAT_FORGED_ALU, nseg=24):
    """Vertical (along Y_up) elliptical cylinder in Car Space from y0 to y1."""
    if y1 < y0:
        y0, y1 = y1, y0
    old_f = set(bm.faces)
    r0 = [bm.verts.new(cp(cx + rx * math.cos(TAU * k / nseg), y0, cz + rz * math.sin(TAU * k / nseg))) for k in range(nseg)]
    r1 = [bm.verts.new(cp(cx + rx * math.cos(TAU * k / nseg), y1, cz + rz * math.sin(TAU * k / nseg))) for k in range(nseg)]
    for k in range(nseg):
        kn = (k + 1) % nseg
        bm.faces.new((r0[k], r0[kn], r1[kn], r1[k]))
    bm.faces.new(list(reversed(r0)))
    bm.faces.new(r1)
    _tag_new(bm, old_f, mat_idx, smooth=True)


def add_oval_ring_car(bm, cx, cy_lo, cy_hi, cz, rx_in, rz_in, rx_out, rz_out, mat_idx=MAT_FORGED_ALU, nseg=28):
    """Watertight vertical hollow oval collar (for intake/exhaust port rims)."""
    old_f = set(bm.faces)
    v_bo, v_to, v_bi, v_ti = [], [], [], []
    for k in range(nseg):
        c, s = math.cos(TAU * k / nseg), math.sin(TAU * k / nseg)
        v_bo.append(bm.verts.new(cp(cx + rx_out * c, cy_lo, cz + rz_out * s)))
        v_to.append(bm.verts.new(cp(cx + rx_out * c, cy_hi, cz + rz_out * s)))
        v_bi.append(bm.verts.new(cp(cx + rx_in * c, cy_lo, cz + rz_in * s)))
        v_ti.append(bm.verts.new(cp(cx + rx_in * c, cy_hi, cz + rz_in * s)))
    for k in range(nseg):
        kn = (k + 1) % nseg
        bm.faces.new((v_bo[k], v_bo[kn], v_to[kn], v_to[k]))
        bm.faces.new((v_ti[k], v_ti[kn], v_bi[kn], v_bi[k]))
        bm.faces.new((v_to[k], v_to[kn], v_ti[kn], v_ti[k]))
        bm.faces.new((v_bi[k], v_bi[kn], v_bo[kn], v_bo[k]))
    _tag_new(bm, old_f, mat_idx, smooth=True)


def add_pulley_c(
    bm,
    cx,
    cy,
    cz,
    r_out,
    width=0.024,
    r_hub=0.018,
    rim_mat=MAT_DARK_STEEL,
    hub_mat=MAT_HARDWARE,
    n_grooves=5,
    n_bolts=3,
    bolt_r=None,
    n_holes=0,
    hole_r=0.012,
    hole_rad=0.044,
    nseg=36,
):
    """Detailed OEM belt pulley centered at (cx, cy, cz) with axis along -Z_fwd (rearward)."""
    hw = width * 0.5
    prof = [
        (r_hub * 0.45, -hw * 0.7),
        (r_out * 0.86, -hw * 0.7),
        (r_out * 0.86, -hw),
        (r_out, -hw),
    ]
    if n_grooves > 0:
        for g in range(n_grooves):
            t0 = -hw * 0.82 + (1.64 * hw) * (g / n_grooves)
            tm = t0 + (1.64 * hw) * (0.5 / n_grooves)
            t1 = t0 + (1.64 * hw) * (1.0 / n_grooves)
            prof.append((r_out, t0))
            prof.append((r_out - 0.0024, tm))
            prof.append((r_out, t1))
    else:
        prof.append((r_out + 0.002, -hw * 0.88))
        prof.append((r_out - 0.001, -hw * 0.75))
        prof.append((r_out - 0.001, hw * 0.75))
        prof.append((r_out + 0.002, hw * 0.88))
    prof += [
        (r_out, hw),
        (r_out * 0.84, hw),
        (r_out * 0.80, hw * 0.25),
        (r_hub, hw * 0.25),
        (r_hub, hw * 0.75),
        (r_hub * 0.45, hw * 0.75),
    ]
    add_lathe_c(bm, prof, cp(cx, cy, cz), cd(0, 0, -1), mat_idx=rim_mat, nseg=nseg, closed=True, smooth=True)
    # Center hub cap / shaft stub
    add_cyl(bm, cp(cx, cy, cz + hw * 0.6), cp(cx, cy, cz - hw * 0.85), r_hub * 0.78, r_hub * 0.72, hub_mat, nseg=20)
    # Recessed center bolt or bore
    add_cyl(bm, cp(cx, cy, cz - hw * 0.75), cp(cx, cy, cz - hw * 1.02), r_hub * 0.36, r_hub * 0.36, MAT_CAVITY, nseg=16)
    # Perimeter mounting bolts
    if n_bolts > 0:
        br = bolt_r if bolt_r is not None else r_hub * 1.45
        for k in range(n_bolts):
            ang = TAU * k / n_bolts + 0.35
            bx = cx + br * math.cos(ang)
            by = cy + br * math.sin(ang)
            add_bolt_c(bm, cp(bx, by, cz - hw * 0.25), cd(0, 0, -1), size=0.0048, head_h=0.005, shank=0.008, mat_idx=MAT_HARDWARE)
    # Dark recessed lightening holes (e.g. 6 holes on harmonic crank damper)
    if n_holes > 0:
        for k in range(n_holes):
            ang = TAU * k / n_holes + math.pi / n_holes
            hx = cx + hole_rad * math.cos(ang)
            hy = cy + hole_rad * math.sin(ang)
            add_cyl(bm, cp(hx, hy, cz + hw * 0.1), cp(hx, hy, cz - hw * 0.38), hole_r, hole_r, MAT_CAVITY, nseg=18)


def add_belt_ribbon(bm, pts_xy_car, z_center, belt_w=0.021, belt_t=0.0055, mat_idx=MAT_RUBBER):
    """Closed watertight flat rectangular serpentine belt swept around 2D Car-Space (X, Y) polyline."""
    n = len(pts_xy_car)
    if n < 3:
        return
    # Compute smooth outward normals in XY plane
    rings = []
    hw = belt_w * 0.5
    ht = belt_t * 0.5
    for i in range(n):
        p_prev = pts_xy_car[(i - 1) % n]
        p_curr = pts_xy_car[i]
        p_next = pts_xy_car[(i + 1) % n]
        t1 = Vector((p_curr[0] - p_prev[0], p_curr[1] - p_prev[1]))
        t2 = Vector((p_next[0] - p_curr[0], p_next[1] - p_curr[1]))
        if t1.length > 1e-6:
            t1.normalize()
        if t2.length > 1e-6:
            t2.normalize()
        t = t1 + t2
        if t.length < 1e-6:
            t = t1
        t.normalize()
        # Normal perpendicular to tangent in XY plane
        nm = Vector((-t.y, t.x))
        x, y = p_curr
        # 4 corners of rectangular belt cross-section
        v0 = bm.verts.new(cp(x - nm.x * ht, y - nm.y * ht, z_center - hw))
        v1 = bm.verts.new(cp(x + nm.x * ht, y + nm.y * ht, z_center - hw))
        v2 = bm.verts.new(cp(x + nm.x * ht, y + nm.y * ht, z_center + hw))
        v3 = bm.verts.new(cp(x - nm.x * ht, y - nm.y * ht, z_center + hw))
        rings.append((v0, v1, v2, v3))
    old_f = set(bm.faces)
    for i in range(n):
        a = rings[i]
        b = rings[(i + 1) % n]
        for k in range(4):
            kn = (k + 1) % 4
            bm.faces.new((a[k], a[kn], b[kn], b[k]))
    _tag_new(bm, old_f, mat_idx, smooth=False)


def add_belt_strip(bm, pts_xy_car, z_center, belt_w=0.020, belt_t=0.0048, mat_idx=MAT_RUBBER):
    """Open-ended watertight flat rectangular belt span between pulleys (capped at both ends)."""
    n = len(pts_xy_car)
    if n < 2:
        return
    rings = []
    hw = belt_w * 0.5
    ht = belt_t * 0.5
    for i in range(n):
        if i == 0:
            t = Vector((pts_xy_car[1][0] - pts_xy_car[0][0], pts_xy_car[1][1] - pts_xy_car[0][1]))
        elif i == n - 1:
            t = Vector((pts_xy_car[-1][0] - pts_xy_car[-2][0], pts_xy_car[-1][1] - pts_xy_car[-2][1]))
        else:
            t1 = Vector((pts_xy_car[i][0] - pts_xy_car[i - 1][0], pts_xy_car[i][1] - pts_xy_car[i - 1][1])).normalized()
            t2 = Vector((pts_xy_car[i + 1][0] - pts_xy_car[i][0], pts_xy_car[i + 1][1] - pts_xy_car[i][1])).normalized()
            t = t1 + t2
        if t.length < 1e-6:
            t = Vector((1.0, 0.0))
        t.normalize()
        nm = Vector((-t.y, t.x))
        x, y = pts_xy_car[i]
        v0 = bm.verts.new(cp(x - nm.x * ht, y - nm.y * ht, z_center - hw))
        v1 = bm.verts.new(cp(x + nm.x * ht, y + nm.y * ht, z_center - hw))
        v2 = bm.verts.new(cp(x + nm.x * ht, y + nm.y * ht, z_center + hw))
        v3 = bm.verts.new(cp(x - nm.x * ht, y - nm.y * ht, z_center + hw))
        rings.append((v0, v1, v2, v3))
    old_f = set(bm.faces)
    for i in range(n - 1):
        a = rings[i]
        b = rings[i + 1]
        for k in range(4):
            kn = (k + 1) % 4
            bm.faces.new((a[k], a[kn], b[kn], b[k]))
    bm.faces.new(list(reversed(rings[0])))
    bm.faces.new(rings[-1])
    _tag_new(bm, old_f, mat_idx, smooth=False)


def _arc_pts(cx, cy, r, a0_deg, a1_deg, steps=10):
    pts = []
    for k in range(steps + 1):
        a = math.radians(a0_deg + (a1_deg - a0_deg) * (k / steps))
        pts.append((cx + r * math.cos(a), cy + r * math.sin(a)))
    return pts


# =============================================================================
# 1. CRANKCASE, BELLHOUSING, TOOTHED FLYWHEEL, STARTER, REAR TIMING COVER & FINNED SUMP
# =============================================================================
def build_crankcase_sump(mats):
    bm = bmesh.new()
    yc = 0.5 * (P["cc_y_lo"] + P["cc_y_hi"])
    hy = 0.5 * (P["cc_y_hi"] - P["cc_y_lo"])
    zc = 0.5 * (P["cc_z_front"] + P["cc_z_rear"])
    hz = 0.5 * (P["cc_z_front"] - P["cc_z_rear"])

    # 1A. Vertically-split two-piece aluminum crankcase block
    for s in (-1.0, 1.0):
        # Main half-case
        add_box_car(bm, s * (P["cc_hx"] * 0.52), yc, zc, P["cc_hx"] * 0.52, hy, hz, r=0.014, mat_idx=MAT_CAST_ALU, cuts=5)
        # Upper rounded barrel shoulder blending toward cylinder banks
        add_box_car(bm, s * 0.118, yc + 0.015, zc, 0.036, hy * 0.80, hz * 0.94, r=0.012, mat_idx=MAT_CAST_ALU, cuts=3)
        # Lower crankcase web shoulders (shallow under front half!)
        add_box_car(bm, s * 0.105, P["cc_y_lo"] + 0.025, zc, 0.044, 0.030, hz * 0.96, r=0.008, mat_idx=MAT_CAST_ALU, cuts=3)

    # Central vertical split-seam flange ridge (top & bottom spine)
    add_box_car(bm, 0.0, yc + 0.003, zc, P["seam_hx"], hy + 0.008, hz + 0.004, r=0.003, mat_idx=MAT_CAST_ALU, cuts=3)

    # 6 Main bearing transverse stiffening ribs & twin through-bolt bosses (parametric along crankcase!)
    rib_zs = [P["cc_z_rear"] + 0.048 + (P["cc_z_front"] - P["cc_z_rear"] - 0.096) * (i / 5.0) for i in range(6)]
    for idx, rz in enumerate(rib_zs):
        # Top transverse sculpted rounded rib & bolt pair (prominent in 05_ref_top.png!)
        add_box_car(bm, 0.0, P["cc_y_hi"] - 0.005, rz, P["cc_hx"] * 0.88, 0.011, 0.012, r=0.005, mat_idx=MAT_CAST_ALU, cuts=2)
        for s in (-1.0, 1.0):
            # Bolt boss pad along central spine
            add_cyl(bm, cp(s * 0.022, P["cc_y_hi"] - 0.014, rz), cp(s * 0.022, P["cc_y_hi"] + 0.009, rz), 0.009, 0.008, MAT_CAST_ALU, nseg=14)
            add_bolt_c(bm, cp(s * 0.022, P["cc_y_hi"] + 0.008, rz), cd(0, 1, 0), size=0.005, head_h=0.0045, shank=0.010, mat_idx=MAT_HARDWARE)
            # Outer barrel tie-bolt boss
            if 1 <= idx <= 4:
                add_cyl(bm, cp(s * 0.108, P["cc_y_hi"] - 0.018, rz), cp(s * 0.108, P["cc_y_hi"] + 0.005, rz), 0.0105, 0.0095, MAT_CAST_ALU, nseg=14)
                add_bolt_c(bm, cp(s * 0.108, P["cc_y_hi"] + 0.004, rz), cd(0, 1, 0), size=0.0046, head_h=0.004, shank=0.008, mat_idx=MAT_HARDWARE)
        # Bottom transverse rib & bolt pair (visible on front half in 06_ref_bottom.png!)
        if rz > P["sump_z_front"] - 0.02:
            add_box_car(bm, 0.0, P["cc_y_lo"] + 0.005, rz, P["cc_hx"] * 0.88, 0.010, 0.011, r=0.005, mat_idx=MAT_CAST_ALU, cuts=2)
            for s in (-1.0, 1.0):
                add_cyl(bm, cp(s * 0.022, P["cc_y_lo"] + 0.014, rz), cp(s * 0.022, P["cc_y_lo"] - 0.007, rz), 0.0085, 0.0075, MAT_CAST_ALU, nseg=14)
                add_bolt_c(bm, cp(s * 0.022, P["cc_y_lo"] - 0.006, rz), cd(0, -1, 0), size=0.0048, head_h=0.004, shank=0.008, mat_idx=MAT_HARDWARE)

    # Top crankcase oil console / breather boss pads (parametric along crankcase)
    for bx, bz, br in [
        (0.068, P["cc_z_front"] - 0.044, 0.014),
        (-0.025, P["cc_z_rear"] + 0.082, 0.013),
        (-0.065, P["cc_z_rear"] + 0.086, 0.013),
        (-0.072, P["cc_z_rear"] + 0.036, 0.012),
    ]:
        add_cyl(bm, cp(bx, P["cc_y_hi"] - 0.010, bz), cp(bx, P["cc_y_hi"] + 0.014, bz), br, br * 0.92, MAT_FORGED_ALU, nseg=18)
        add_cyl(bm, cp(bx, P["cc_y_hi"] + 0.005, bz), cp(bx, P["cc_y_hi"] + 0.016, bz), br * 0.45, br * 0.45, MAT_CAVITY, nseg=14)

    # 1B. Front Circular Bellhousing Flange + Gussets + Toothed Flywheel & 6-Hole Flexplate (ENG_Z0 = -1.420)
    byc = P["bell_yc"]
    # Outer bellhousing ring housing
    bell_prof = [
        (P["bell_r_in"] - 0.008, P["bell_z_rear"] - ENG_Z0),
        (P["bell_r_out"] - 0.006, P["bell_z_rear"] - ENG_Z0),
        (P["bell_r_out"] + 0.006, P["bell_z_front"] - ENG_Z0 - 0.016),
        (P["bell_r_out"] + 0.006, P["bell_z_front"] - ENG_Z0),
        (P["bell_r_in"], P["bell_z_front"] - ENG_Z0),
        (P["bell_r_in"], P["bell_z_rear"] - ENG_Z0 + 0.010),
    ]
    add_lathe_c(bm, bell_prof, cp(0.0, byc, ENG_Z0), cd(0, 0, 1), MAT_CAST_ALU, nseg=48, closed=True, smooth=True)
    # Interior backing plate inside bellhousing
    add_cyl(bm, cp(0.0, byc, P["bell_z_rear"] - 0.006), cp(0.0, byc, P["bell_z_rear"] + 0.018), P["bell_r_in"] + 0.006, P["bell_r_in"] + 0.006, MAT_CAST_ALU, nseg=36)
    # 10 Scalloped perimeter bellhousing mounting ears + bolt holes + gusset ribs
    for k in range(10):
        ang = TAU * k / 10.0 + math.radians(18.0)
        ex = (P["bell_r_out"] + 0.004) * math.cos(ang)
        ey = byc + (P["bell_r_out"] + 0.004) * math.sin(ang)
        add_cyl(bm, cp(ex, ey, P["bell_z_rear"] + 0.004), cp(ex, ey, P["bell_z_front"]), 0.0125, 0.0125, MAT_CAST_ALU, nseg=14)
        add_cyl(bm, cp(ex, ey, P["bell_z_front"] - 0.010), cp(ex, ey, P["bell_z_front"] + 0.002), 0.0055, 0.0055, MAT_CAVITY, nseg=12)
    # Radial cast gusset webs bridging bellhousing rim back to crankcase (visible in bottom/side refs!)
    for ang_deg in (-140, -110, -70, -40, 40, 140):
        ang = math.radians(ang_deg)
        gx0, gy0 = 0.115 * math.cos(ang), byc + 0.115 * math.sin(ang)
        gx1, gy1 = (P["bell_r_out"] - 0.002) * math.cos(ang), byc + (P["bell_r_out"] - 0.002) * math.sin(ang)
        add_box_car(
            bm,
            0.5 * (gx0 + gx1),
            0.5 * (gy0 + gy1),
            ENG_Z0 - 0.042,
            0.008 + abs(gx1 - gx0) * 0.45,
            0.008 + abs(gy1 - gy0) * 0.45,
            0.032,
            r=0.002,
            mat_idx=MAT_CAST_ALU,
            cuts=2,
        )

    # Exposed Toothed Dark-Steel Flywheel Ring Gear + Flexplate
    add_cyl(bm, cp(0.0, byc, P["fly_z_rear"]), cp(0.0, byc, P["fly_z_front"]), P["fly_r_root"], P["fly_r_root"], MAT_DARK_STEEL, nseg=48)
    # 84 machined starter ring gear teeth around outer rim
    n_t = P["fly_teeth"]
    tooth_w = 0.0042
    tooth_h = P["fly_r_tip"] - P["fly_r_root"]
    z_tm = 0.5 * (P["fly_z_rear"] + P["fly_z_front"])
    z_th = 0.5 * (P["fly_z_front"] - P["fly_z_rear"]) * 0.78
    for k in range(n_t):
        ang = TAU * k / n_t
        ca, sa = math.cos(ang), math.sin(ang)
        r_mid = P["fly_r_root"] + tooth_h * 0.45
        m_t = cmat((r_mid * ca, byc + r_mid * sa, z_tm), (ca, sa, 0), (0, 0, 1))
        add_rbox(bm, tooth_h * 0.65, tooth_w * 0.5, z_th, 0.0008, m_t, MAT_DARK_STEEL, cuts=1)
    # Recessed machined steel flexplate disk + crisp stepped lathe rings (matches edge_front.png!)
    fly_face_z = P["fly_z_front"] + 0.001
    add_cyl(bm, cp(0.0, byc, P["fly_z_rear"] + 0.004), cp(0.0, byc, fly_face_z), P["fly_r_root"] - 0.008, P["fly_r_root"] - 0.008, MAT_FORGED_ALU, nseg=44)
    # Outer & mid stepped lathe rings on flexplate face (creates sharp concentric edge rings in front view!)
    for r_in_g, r_out_g, h_g, m_g in [
        (0.124, 0.135, 0.0045, MAT_STAINLESS),
        (0.098, 0.108, 0.0035, MAT_STAINLESS),
        (0.048, 0.058, 0.0045, MAT_STAINLESS),
    ]:
        add_lathe_c(
            bm,
            [(r_in_g, -0.003), (r_out_g, -0.003), (r_out_g, h_g), (r_in_g, h_g)],
            cp(0.0, byc, fly_face_z),
            cd(0, 0, 1),
            m_g,
            nseg=40,
            closed=True,
        )
    # 6 large oval dark lightening cutouts on flexplate (signature feature in 02_ref_front.png!)
    for k in range(6):
        ang = TAU * k / 6.0 + math.radians(30.0)
        ca, sa = math.cos(ang), math.sin(ang)
        rm = 0.080
        m_h = cmat((rm * ca, byc + rm * sa, fly_face_z - 0.002), (ca, sa, 0), (0, 0, 1))
        add_rbox(bm, 0.014, 0.023, 0.005, 0.007, m_h, MAT_CAVITY, cuts=2)
    # 12 small outer balance holes on flexplate
    for k in range(12):
        ang = TAU * k / 12.0
        hx, hy_p = 0.116 * math.cos(ang), byc + 0.116 * math.sin(ang)
        add_cyl(bm, cp(hx, hy_p, fly_face_z - 0.004), cp(hx, hy_p, fly_face_z + 0.0025), 0.0042, 0.0042, MAT_CAVITY, nseg=10)
    # Central crank flange + 8 dark socket bolts + pilot bearing bore
    add_cyl(bm, cp(0.0, byc, fly_face_z - 0.002), cp(0.0, byc, fly_face_z + 0.006), 0.048, 0.046, MAT_STAINLESS, nseg=28)
    for k in range(8):
        ang = TAU * k / 8.0
        bx, by_p = 0.036 * math.cos(ang), byc + 0.036 * math.sin(ang)
        add_bolt_c(bm, cp(bx, by_p, fly_face_z + 0.004), cd(0, 0, 1), size=0.0052, head_h=0.005, shank=0.006, mat_idx=MAT_DARK_STEEL)
    add_cyl(bm, cp(0.0, byc, fly_face_z - 0.002), cp(0.0, byc, fly_face_z + 0.008), 0.019, 0.019, MAT_DARK_STEEL, nseg=20)
    add_cyl(bm, cp(0.0, byc, fly_face_z + 0.002), cp(0.0, byc, fly_face_z + 0.009), 0.012, 0.012, MAT_CAVITY, nseg=18)
    # Lower bellhousing cast reinforcement foot (fills bottom-front lip in left/right refs!)
    add_box_car(bm, 0.0, byc - P["bell_r_out"] + 0.006, ENG_Z0 - 0.018, 0.068, 0.014, 0.022, r=0.005, mat_idx=MAT_CAST_ALU, cuts=2)

    # 1C. Starter Motor & Solenoid on Car Right (-X), Upper Front next to Bellhousing
    sx, sy = P["starter_x"], P["starter_y"]
    add_cyl(bm, cp(sx, sy, P["starter_z1"]), cp(sx, sy, P["starter_z0"]), P["starter_r"], P["starter_r"] * 0.96, MAT_CAST_ALU, nseg=24)
    # Nose cone cast bridge into bellhousing (strictly behind PDK bellhousing -1.414!)
    add_box_car(bm, sx * 0.72, sy - 0.032, ENG_Z0 - 0.036, 0.048, 0.038, 0.018, r=0.008, mat_idx=MAT_CAST_ALU, cuts=2)
    # Starter rear end cap & boss
    add_cyl(bm, cp(sx, sy, P["starter_z1"] - 0.014), cp(sx, sy, P["starter_z1"] + 0.004), P["starter_r"] * 0.75, P["starter_r"] * 0.90, MAT_FORGED_ALU, nseg=20)
    # Piggyback solenoid cylinder + black terminal cap + twin brass studs
    solx, soly = P["sol_x"], P["sol_y"]
    add_cyl(bm, cp(solx, soly, P["starter_z1"] + 0.018), cp(solx, soly, P["starter_z0"] - 0.006), P["sol_r"], P["sol_r"], MAT_DARK_STEEL, nseg=20)
    add_cyl(bm, cp(solx, soly, P["starter_z0"] - 0.008), cp(solx, soly, P["starter_z0"] + 0.012), P["sol_r"] * 0.90, P["sol_r"] * 0.84, MAT_COMPOSITE, nseg=18)
    for dy_s in (-0.008, 0.008):
        add_cyl(bm, cp(solx, soly + dy_s, P["starter_z0"] + 0.008), cp(solx, soly + dy_s, P["starter_z0"] + 0.024), 0.004, 0.004, MAT_BRASS, nseg=10)
    # Bracket joining solenoid to starter body
    add_box_car(bm, 0.5 * (sx + solx), 0.5 * (sy + soly), 0.5 * (P["starter_z0"] + P["starter_z1"]), 0.024, 0.026, 0.042, r=0.005, mat_idx=MAT_CAST_ALU, cuts=2)

    # 1D. Finned Lower Oil Sump Pan — REAR HALF ONLY (matches 03_ref_left, 04_ref_right, 06_ref_bottom!)
    szc = 0.5 * (P["sump_z_rear"] + P["sump_z_front"])
    shz = 0.5 * (P["sump_z_front"] - P["sump_z_rear"])
    shx = P["sump_hx"]
    # Upper sump skirt connecting crankcase bottom down to bolted flange
    y_up_mid = 0.5 * (P["sump_y_top"] + P["sump_y_flange"])
    y_up_h = 0.5 * (P["sump_y_top"] - P["sump_y_flange"])
    add_box_car(bm, 0.0, y_up_mid, szc, shx * 0.94, y_up_h + 0.008, shz * 0.96, r=0.012, mat_idx=MAT_CAST_ALU, cuts=4)
    # Bolted perimeter flange rim
    add_box_car(bm, 0.0, P["sump_y_flange"], szc, shx + 0.007, 0.009, shz + 0.006, r=0.004, mat_idx=MAT_CAST_ALU, cuts=3)
    # Lower finned sump tub
    y_lo_mid = 0.5 * (P["sump_y_flange"] + P["sump_y_bot"] + 0.008)
    y_lo_h = 0.5 * (P["sump_y_flange"] - (P["sump_y_bot"] + 0.008))
    add_box_car(bm, 0.0, y_lo_mid, szc, shx * 0.93, y_lo_h + 0.004, shz * 0.93, r=0.014, mat_idx=MAT_CAST_ALU, cuts=4)
    # 21 sharp longitudinal cooling fins wrapping bottom + rear + front of sump tub
    nf = P["sump_n_fins"]
    for i in range(nf):
        fx = -shx * 0.84 + (2.0 * shx * 0.84) * (i / (nf - 1))
        add_box_car(bm, fx, y_lo_mid - 0.005, szc, 0.0032, y_lo_h + 0.005, shz * 0.955, r=0.0012, mat_idx=MAT_FORGED_ALU, cuts=1)
    # Central smooth raised casting pad on sump bottom (distinctive landmark in 06_ref_bottom.png!)
    add_box_car(bm, 0.0, P["sump_y_bot"] + 0.007, szc + 0.010, 0.054, 0.007, 0.058, r=0.006, mat_idx=MAT_CAST_ALU, cuts=2)
    # Rear center circular oil drain plug boss (matches 01_ref_rear.png bottom notch!)
    add_cyl(bm, cp(0.0, P["sump_y_bot"] + 0.006, P["sump_z_rear"] + 0.022), cp(0.0, P["sump_y_bot"] + 0.006, P["sump_z_rear"] - 0.004), 0.015, 0.013, MAT_CAST_ALU, nseg=18)
    add_cyl(bm, cp(0.0, P["sump_y_bot"] + 0.006, P["sump_z_rear"] + 0.002), cp(0.0, P["sump_y_bot"] + 0.006, P["sump_z_rear"] - 0.006), 0.007, 0.007, MAT_CAVITY, nseg=12)
    add_bolt_c(bm, cp(0.0, P["sump_y_bot"] + 0.003, P["sump_z_rear"] + 0.024), cd(0, -1, 0), size=0.011, head_h=0.006, shank=0.010, mat_idx=MAT_HARDWARE)
    # 16 perimeter flange bosses & M6 bolts around sump rim
    sump_bolt_pts = []
    for k in range(5):
        bx = -shx * 0.88 + (2 * shx * 0.88) * (k / 4.0)
        sump_bolt_pts.append((bx, P["sump_z_rear"] - 0.002))
        sump_bolt_pts.append((bx, P["sump_z_front"] + 0.002))
    for k in range(1, 4):
        bz = P["sump_z_rear"] + (P["sump_z_front"] - P["sump_z_rear"]) * (k / 4.0)
        sump_bolt_pts.append((-shx - 0.002, bz))
        sump_bolt_pts.append((shx + 0.002, bz))
    for bx, bz in sump_bolt_pts:
        add_cyl(bm, cp(bx, P["sump_y_flange"] + 0.010, bz), cp(bx, P["sump_y_flange"] - 0.010, bz), 0.0085, 0.0085, MAT_CAST_ALU, nseg=10)
        add_bolt_c(bm, cp(bx, P["sump_y_flange"] - 0.009, bz), cd(0, -1, 0), size=0.0045, head_h=0.0045, shank=0.008, mat_idx=MAT_HARDWARE)
    # Rear-right small oil sensor/fitting port on sump upper corner (matches 01_ref_rear.png u=0.71, v=0.80)
    add_cyl(bm, cp(-0.150, 0.236, P["sump_z_rear"] + 0.016), cp(-0.150, 0.236, P["sump_z_rear"] - 0.020), 0.013, 0.012, MAT_CAST_ALU, nseg=16)
    add_cyl(bm, cp(-0.150, 0.236, P["sump_z_rear"] - 0.010), cp(-0.150, 0.236, P["sump_z_rear"] - 0.022), 0.007, 0.007, MAT_CAVITY, nseg=12)

    # 1E. Rear Timing Chain Cover Housing + Cast Diagonal Webbing + Lower-Right Coolant Pipe Stub
    tzc = 0.5 * (P["timing_z_front"] + P["timing_z_rear"])
    thz = 0.5 * (P["timing_z_front"] - P["timing_z_rear"])
    tyc = 0.5 * (P["timing_y_lo"] + P["timing_y_hi"])
    thy = 0.5 * (P["timing_y_hi"] - P["timing_y_lo"])
    add_box_car(bm, 0.0, tyc, tzc, P["timing_hx"], thy, thz, r=0.014, mat_idx=MAT_CAST_ALU, cuts=4)
    # Diagonal stiffening ribs across rear timing cover face (adds rich interior edge detail in 01_ref_rear.png!)
    for (x0, y0, x1, y1) in [
        (-0.12, 0.44, 0.06, 0.30),
        (0.12, 0.44, -0.06, 0.30),
        (-0.13, 0.33, 0.13, 0.33),
        (-0.08, 0.48, 0.08, 0.48),
        (0.00, 0.26, 0.00, 0.50),
    ]:
        p0 = cp(x0, y0, P["timing_z_rear"] - 0.002)
        p1 = cp(x1, y1, P["timing_z_rear"] - 0.002)
        add_cyl(bm, p0, p1, 0.0055, 0.0055, MAT_FORGED_ALU, nseg=8)
    # Perimeter timing cover bolts
    for bx, by in [(-0.14, 0.48), (-0.15, 0.36), (-0.14, 0.27), (0.14, 0.48), (0.15, 0.36), (0.14, 0.27), (-0.07, 0.49), (0.07, 0.49)]:
        add_bolt_c(bm, cp(bx, by, P["timing_z_rear"] - 0.001), cd(0, 0, -1), size=0.0048, head_h=0.0045, shank=0.008, mat_idx=MAT_HARDWARE)
    # Lower-right angled coolant outlet stub (-X, matches 01_ref_rear.png u=0.68..0.83, v=0.70..0.80)
    p_c0 = cp(-0.125, 0.278, P["timing_z_rear"] + 0.008)
    p_c1 = cp(-0.232, 0.244, P["timing_z_rear"] - 0.004)
    add_cyl(bm, p_c0, p_c1, 0.022, 0.019, MAT_CAST_ALU, nseg=20)
    # Hose bead ring & dark collar tip
    ax_c = (p_c1 - p_c0).normalized()
    add_cyl(bm, p_c1 - ax_c * 0.018, p_c1, 0.0215, 0.0215, MAT_DARK_STEEL, nseg=20)
    add_cyl(bm, p_c1 - ax_c * 0.006, p_c1 + ax_c * 0.002, 0.015, 0.015, MAT_CAVITY, nseg=16)

    return finalize_part("MA103_Crankcase_Sump", bm, mats, sharp_deg=42.0)


# =============================================================================
# 2 & 3. CYLINDER BANKS (LEFT = +X, RIGHT = -X)
#   - Cylinder head + barrel ribs
#   - TOP 3-port scalloped intake flanges (Y = 0.486, |X| = 0.210)
#   - BOTTOM BARE FLUSH 3-port scalloped exhaust flanges (Y = 0.252, |X| = 0.200) — ZERO heat shields!
#   - Stainless DFI fuel rail + 6 vertical standoffs + 3 angled black injectors
#   - Twin-cam ribbed DOHC valve cover + twin rear black cam plugs + 3 Bosch coil packs
# =============================================================================
def build_cylinder_bank(side: float, mats):
    """side = +1.0 -> Car Left (MA103_Bank_Left); side = -1.0 -> Car Right (MA103_Bank_Right)."""
    tag = "Left" if side > 0 else "Right"
    bm = bmesh.new()

    h_xc = side * 0.5 * (P["head_x_in"] + P["head_x_out"])
    h_hx = 0.5 * (P["head_x_out"] - P["head_x_in"])
    h_yc = 0.5 * (P["head_y_lo"] + P["head_y_hi"])
    h_hy = 0.5 * (P["head_y_hi"] - P["head_y_lo"])
    h_zc = 0.5 * (P["head_z_front"] + P["head_z_rear"])
    h_hz = 0.5 * (P["head_z_front"] - P["head_z_rear"])

    # 2A. Cylinder barrel + 3-cylinder DOHC aluminum head casting
    add_box_car(bm, h_xc, h_yc, h_zc, h_hx, h_hy, h_hz, r=0.012, mat_idx=MAT_CAST_ALU, cuts=5)
    # 3 distinct cylinder barrel bulges bridging crankcase into head
    for cz in CYL_ZS:
        add_cyl(bm, cp(side * 0.118, h_yc, cz), cp(side * 0.235, h_yc, cz), 0.058, 0.056, MAT_CAST_ALU, nseg=24)
        # Cast webbing ribs around each barrel
        for dy_w in (-0.072, 0.072):
            add_box_car(bm, side * 0.175, h_yc + dy_w, cz, 0.048, 0.014, 0.044, r=0.004, mat_idx=MAT_CAST_ALU, cuts=2)
    # Head-to-block flange seam ribs between cylinders
    z_mids = [0.5 * (CYL_ZS[0] + CYL_ZS[1]), 0.5 * (CYL_ZS[1] + CYL_ZS[2])]
    for rz in (P["head_z_rear"] + 0.026, z_mids[0], z_mids[1], P["head_z_front"] - 0.024):
        add_box_car(bm, side * 0.238, h_yc, rz, 0.054, h_hy + 0.003, 0.007, r=0.002, mat_idx=MAT_CAST_ALU, cuts=2)
    # Rear cam-chain housing extension on cylinder head + horizontal cast ribs & chain-tensioner bosses (01_ref_rear.png!)
    add_box_car(bm, side * 0.215, h_yc, P["head_z_rear"] - 0.005, 0.082, h_hy * 0.94, 0.022, r=0.008, mat_idx=MAT_CAST_ALU, cuts=3)
    for dy_rr in (-0.058, 0.0, 0.058):
        add_box_car(bm, side * 0.218, h_yc + dy_rr, P["head_z_rear"] - 0.024, 0.056, 0.007, 0.006, r=0.002, mat_idx=MAT_FORGED_ALU, cuts=1)
    for dy_tb in (-0.030, 0.030):
        add_cyl(bm, cp(side * 0.242, h_yc + dy_tb, P["head_z_rear"] - 0.016), cp(side * 0.242, h_yc + dy_tb, P["head_z_rear"] - 0.030), 0.011, 0.010, MAT_FORGED_ALU, nseg=14)
        add_bolt_c(bm, cp(side * 0.242, h_yc + dy_tb, P["head_z_rear"] - 0.029), cd(0, 0, -1), size=0.0048, head_h=0.004, shank=0.008, mat_idx=MAT_HARDWARE)
    # Front end casting cover on cylinder head + sculpted cast webbing (matches 02_ref_front.png!)
    add_box_car(bm, side * 0.212, h_yc, P["head_z_front"] + 0.005, 0.064, h_hy * 0.92, 0.016, r=0.008, mat_idx=MAT_CAST_ALU, cuts=3)
    for dy_fr in (-0.058, 0.0, 0.058):
        add_box_car(bm, side * 0.210, h_yc + dy_fr, P["head_z_front"] + 0.018, 0.056, 0.007, 0.006, r=0.002, mat_idx=MAT_FORGED_ALU, cuts=1)
    for dx_fr in (0.175, 0.235):
        add_box_car(bm, side * dx_fr, h_yc, P["head_z_front"] + 0.018, 0.007, h_hy * 0.80, 0.006, r=0.002, mat_idx=MAT_FORGED_ALU, cuts=1)

    # 2B. TOP 3-PORT SCALLOPED INTAKE FLANGES (mating interface at |X| = 0.210, Y = 0.486)
    ix = side * INTAKE_PORT_X
    # Connecting machined bridge webs strictly BETWEEN the 3 ports (never blocking dark port openings!)
    for z_mid in z_mids:
        add_box_car(bm, ix, INTAKE_PORT_Y - 0.006, z_mid, 0.020, 0.006, 0.016, r=0.003, mat_idx=MAT_FORGED_ALU, cuts=2)
    for cz in CYL_ZS:
        # Raised runner neck from cylinder head up to intake port collar base
        add_oval_cyl_car(bm, ix, P["head_y_hi"] - 0.014, cz, 0.032, 0.046, P["head_y_hi"] - 0.014, INTAKE_PORT_Y - 0.011, MAT_CAST_ALU, nseg=24)
        # Bright machined hollow oval flange collar flush at INTAKE_PORT_Y
        add_oval_ring_car(bm, ix, INTAKE_PORT_Y - 0.013, INTAKE_PORT_Y, cz, 0.020, 0.034, 0.035, 0.049, MAT_FORGED_ALU, nseg=28)
        # Deep dark intake port cavity visible cleanly inside the hollow oval collar!
        add_oval_cyl_car(bm, ix, INTAKE_PORT_Y - 0.014, cz, 0.0205, 0.0345, INTAKE_PORT_Y - 0.014, INTAKE_PORT_Y - 0.003, MAT_CAVITY, nseg=20)
        # Subtle internal twin-valve divider bridge recessed inside the dark port
        add_box_car(bm, ix, INTAKE_PORT_Y - 0.006, cz, 0.018, 0.003, 0.0025, r=0.0008, mat_idx=MAT_CAST_ALU, cuts=1)
        # 4 scalloped bolt ears around each oval port (matches 05_ref_top.png!)
        for sx_e in (-1.0, 1.0):
            for sz_e in (-1.0, 1.0):
                ex_e = ix + sx_e * 0.031
                ez_e = cz + sz_e * 0.042
                add_cyl(bm, cp(ex_e, INTAKE_PORT_Y - 0.013, ez_e), cp(ex_e, INTAKE_PORT_Y, ez_e), 0.0095, 0.0095, MAT_FORGED_ALU, nseg=12)
                add_cyl(bm, cp(ex_e, INTAKE_PORT_Y - 0.006, ez_e), cp(ex_e, INTAKE_PORT_Y + 0.001, ez_e), 0.0042, 0.0042, MAT_CAVITY, nseg=10)

    # 2C. BOTTOM BARE FLUSH 3-PORT SCALLOPED EXHAUST FLANGES (|X| = 0.200, Y = 0.252) — ZERO HEAT SHIELDS!
    ex = side * EXHAUST_PORT_X
    for z_mid in z_mids:
        add_box_car(bm, ex, EXHAUST_PORT_Y + 0.006, z_mid, 0.019, 0.006, 0.016, r=0.003, mat_idx=MAT_FORGED_ALU, cuts=2)
    for cz in CYL_ZS:
        # Bright machined hollow oval exhaust flange collar flush at EXHAUST_PORT_Y
        add_oval_ring_car(bm, ex, EXHAUST_PORT_Y, EXHAUST_PORT_Y + 0.014, cz, 0.018, 0.030, 0.033, 0.045, MAT_FORGED_ALU, nseg=26)
        # Deep dark exhaust port cavity cleanly exposed below head_y_lo (0.254) inside the hollow collar!
        add_oval_cyl_car(bm, ex, EXHAUST_PORT_Y + 0.0025, cz, 0.0185, 0.0305, EXHAUST_PORT_Y + 0.0025, EXHAUST_PORT_Y + 0.014, MAT_CAVITY, nseg=18)
        for sx_e in (-1.0, 1.0):
            for sz_e in (-1.0, 1.0):
                ex_e = ex + sx_e * 0.029
                ez_e = cz + sz_e * 0.039
                add_cyl(bm, cp(ex_e, EXHAUST_PORT_Y, ez_e), cp(ex_e, EXHAUST_PORT_Y + 0.013, ez_e), 0.0088, 0.0088, MAT_FORGED_ALU, nseg=12)
                # Short flush exhaust manifold mounting stud tip (zero protrusion shadow in front view!)
                add_cyl(bm, cp(ex_e, EXHAUST_PORT_Y - 0.0035, ez_e), cp(ex_e, EXHAUST_PORT_Y + 0.002, ez_e), 0.0034, 0.0034, MAT_HARDWARE, nseg=8)

    # 2D. STAINLESS DFI HIGH-PRESSURE FUEL RAIL + 6 VERTICAL FEED STANDOFFS + 3 BLACK INJECTORS
    rx = side * P["rail_x"]
    ry = P["rail_y"]
    add_cyl(bm, cp(rx, ry, P["rail_z_rear"]), cp(rx, ry, P["rail_z_front"]), P["rail_r"], P["rail_r"], MAT_STAINLESS, nseg=22)
    # Flanged end caps on fuel rail
    for rz_end, d_end in ((P["rail_z_rear"], -1), (P["rail_z_front"], 1)):
        add_cyl(bm, cp(rx, ry, rz_end), cp(rx, ry, rz_end + d_end * 0.008), P["rail_r"] * 1.18, P["rail_r"] * 1.12, MAT_STAINLESS, nseg=20)
        add_cyl(bm, cp(rx, ry, rz_end + d_end * 0.004), cp(rx, ry, rz_end + d_end * 0.009), P["rail_r"] * 0.55, P["rail_r"] * 0.55, MAT_CAVITY, nseg=14)
    for cz in CYL_ZS:
        # Twin vertical stainless feed/standoff tubes flanking each cylinder's injector (matches grid_left.png!)
        for dz_st in (-0.019, 0.019):
            add_cyl(bm, cp(rx, P["head_y_hi"] - 0.008, cz + dz_st), cp(rx, ry, cz + dz_st), 0.0072, 0.0068, MAT_STAINLESS, nseg=14)
            # Base hex fitting collar
            add_cyl(bm, cp(rx, P["head_y_hi"] - 0.004, cz + dz_st), cp(rx, P["head_y_hi"] + 0.010, cz + dz_st), 0.0095, 0.0095, MAT_HARDWARE, nseg=6)
        # Angled black DFI fuel injector body + electrical plug tucked between the twin standoffs
        p_inj0 = cp(side * (P["rail_x"] - 0.036), P["head_y_hi"] - 0.014, cz)
        p_inj1 = cp(side * (P["rail_x"] - 0.004), ry - 0.016, cz)
        add_cyl(bm, p_inj0, p_inj1, 0.0095, 0.0085, MAT_DARK_STEEL, nseg=14)
        add_box_car(bm, side * (P["rail_x"] - 0.008), ry - 0.022, cz, 0.012, 0.014, 0.010, r=0.003, mat_idx=MAT_COMPOSITE, cuts=2)

    # 2E. SCULPTED TWIN-CAM RIBBED DOHC VALVE COVER + TWIN REAR CAM PLUGS + 3 BOSCH COIL PACKS
    vc_xc = side * 0.5 * (P["vc_x_in"] + P["vc_x_out"])
    vc_hx = 0.5 * (P["vc_x_out"] - P["vc_x_in"])
    vc_zc = 0.5 * (P["vc_z_front"] + P["vc_z_rear"])
    vc_hz = 0.5 * (P["vc_z_front"] - P["vc_z_rear"])
    vc_yc = P["vc_yc"]

    # Valve cover main backing box + mating perimeter flange
    add_box_car(bm, vc_xc, vc_yc, vc_zc, vc_hx, 0.092, vc_hz, r=0.010, mat_idx=MAT_FORGED_ALU, cuts=4)
    add_box_car(bm, side * (P["vc_x_in"] + 0.007), vc_yc, vc_zc, 0.009, 0.100, vc_hz + 0.005, r=0.004, mat_idx=MAT_CAST_ALU, cuts=3)

    # Twin horizontal cylindrical camshaft lobes (upper & lower, sculpted!)
    lobe_x = side * (P["vc_x_out"] - 0.022)
    for dy_l in (-P["vc_lobe_dy"], P["vc_lobe_dy"]):
        ly = vc_yc + dy_l
        add_cyl(bm, cp(lobe_x, ly, P["vc_z_rear"]), cp(lobe_x, ly, P["vc_z_front"]), P["vc_lobe_r"], P["vc_lobe_r"], MAT_FORGED_ALU, nseg=28)
        # Rear cam end housing extension + machined bezel ring + BLACK RUBBER CAM PLUG (prominent in 01_ref_rear.png!)
        add_cyl(bm, cp(lobe_x, ly, P["vc_z_rear"] - 0.006), cp(lobe_x, ly, P["vc_z_rear"] + 0.008), P["vc_lobe_r"] * 0.92, P["vc_lobe_r"] * 0.96, MAT_CAST_ALU, nseg=26)
        add_cyl(bm, cp(lobe_x, ly, P["vc_z_rear"] - 0.010), cp(lobe_x, ly, P["vc_z_rear"] - 0.002), P["vc_lobe_r"] * 0.72, P["vc_lobe_r"] * 0.76, MAT_FORGED_ALU, nseg=24)
        add_cyl(bm, cp(lobe_x, ly, P["vc_z_rear"] - 0.013), cp(lobe_x, ly, P["vc_z_rear"] - 0.004), P["vc_lobe_r"] * 0.56, P["vc_lobe_r"] * 0.56, MAT_RUBBER, nseg=24)
        # Front cam end cap bulge
        add_cyl(bm, cp(lobe_x, ly, P["vc_z_front"] - 0.005), cp(lobe_x, ly, P["vc_z_front"] + 0.009), P["vc_lobe_r"] * 0.88, P["vc_lobe_r"] * 0.78, MAT_FORGED_ALU, nseg=24)

    # 10 Transverse external stiffening ribs + horizontal mid-valley cast flange ridges (00_hero, 03_left, 04_right!)
    n_ribs = 10
    for i in range(n_ribs):
        rz = P["vc_z_rear"] + 0.032 + (P["vc_z_front"] - P["vc_z_rear"] - 0.064) * (i / (n_ribs - 1))
        for dy_l in (-P["vc_lobe_dy"], P["vc_lobe_dy"]):
            add_cyl(bm, cp(lobe_x, vc_yc + dy_l, rz - 0.0036), cp(lobe_x, vc_yc + dy_l, rz + 0.0036), P["vc_lobe_r"] + 0.0030, P["vc_lobe_r"] + 0.0030, MAT_FORGED_ALU, nseg=24)
        add_box_car(bm, side * (P["vc_x_out"] - 0.005), vc_yc, rz, 0.006, 0.052, 0.0036, r=0.0014, mat_idx=MAT_FORGED_ALU, cuts=1)
    # Crisp horizontal shoulder ridges bordering the coil-pack mid-valley
    for dy_v in (-0.024, 0.024):
        add_box_car(bm, side * (P["vc_x_out"] - 0.002), vc_yc + dy_v, vc_zc, 0.005, 0.0035, vc_hz * 0.92, r=0.0012, mat_idx=MAT_FORGED_ALU, cuts=1)

    # Perimeter valve-cover bolt bosses & flanged M6 bolts (5 top + 5 bottom + 2 end bosses)
    vc_bolt_zs = [P["vc_z_rear"] + 0.022 + (P["vc_z_front"] - P["vc_z_rear"] - 0.044) * (i / 4.0) for i in range(5)]
    for bz in vc_bolt_zs:
        for sy_b in (-1.0, 1.0):
            by_b = vc_yc + sy_b * 0.092
            add_cyl(bm, cp(side * (P["vc_x_in"] + 0.004), by_b, bz), cp(side * (P["vc_x_out"] + 0.004), by_b, bz), 0.009, 0.0085, MAT_CAST_ALU, nseg=12)
            add_bolt_c(bm, cp(side * (P["vc_x_out"] + 0.003), by_b, bz), cd(side, 0, 0), size=0.0046, head_h=0.0042, shank=0.008, mat_idx=MAT_HARDWARE)
    # Front & rear mid-height cam-cover end bosses
    for bz in (P["vc_z_rear"] + 0.012, P["vc_z_front"] - 0.012):
        add_cyl(bm, cp(side * (P["vc_x_out"] - 0.010), vc_yc, bz), cp(side * (P["vc_x_out"] + 0.008), vc_yc, bz), 0.011, 0.010, MAT_CAST_ALU, nseg=14)
        add_bolt_c(bm, cp(side * (P["vc_x_out"] + 0.007), vc_yc, bz), cd(side, 0, 0), size=0.005, head_h=0.0045, shank=0.008, mat_idx=MAT_HARDWARE)

    # 3 Black Bosch Ignition Coil Packs (diamond flange + 2 bolts + square body + top plug socket)
    for cz in CYL_ZS:
        # Aluminum spark-plug tube boss
        add_cyl(bm, cp(side * (P["vc_x_out"] - 0.025), vc_yc, cz), cp(side * (P["vc_x_out"] + 0.006), vc_yc, cz), 0.022, 0.021, MAT_CAST_ALU, nseg=20)
        # Black PA66 diamond mounting plate (elongated along Z with 2 ear bolts!)
        add_box_car(bm, side * (P["vc_x_out"] + 0.007), vc_yc, cz, 0.005, 0.019, 0.032, r=0.004, mat_idx=MAT_COMPOSITE, cuts=2)
        for dz_e in (-0.026, 0.026):
            add_cyl(bm, cp(side * (P["vc_x_out"] + 0.002), vc_yc, cz + dz_e), cp(side * (P["vc_x_out"] + 0.012), vc_yc, cz + dz_e), 0.009, 0.008, MAT_COMPOSITE, nseg=12)
            add_bolt_c(bm, cp(side * (P["vc_x_out"] + 0.011), vc_yc, cz + dz_e), cd(side, 0, 0), size=0.0042, head_h=0.004, shank=0.008, mat_idx=MAT_HARDWARE)
        # Central square-rounded Bosch coil pack block extending out to P["coil_x_tip"]
        cx_body = side * 0.5 * (P["vc_x_out"] + 0.006 + P["coil_x_tip"])
        chx = 0.5 * (P["coil_x_tip"] - (P["vc_x_out"] + 0.006))
        add_box_car(bm, cx_body, vc_yc - 0.002, cz, chx, 0.020, 0.019, r=0.004, mat_idx=MAT_COMPOSITE, cuts=2)
        # Upward-pointing rectangular electrical connector hood on top of each coil pack!
        add_box_car(bm, cx_body - side * 0.002, vc_yc + 0.022, cz, chx * 0.85, 0.011, 0.013, r=0.0025, mat_idx=MAT_COMPOSITE, cuts=2)

    # Small recessed sensor bosses between coil packs & near front of valve cover (matches grid_left.png!)
    for bz in z_mids:
        add_cyl(bm, cp(side * (P["vc_x_out"] - 0.012), vc_yc, bz), cp(side * (P["vc_x_out"] + 0.005), vc_yc, bz), 0.011, 0.010, MAT_CAST_ALU, nseg=14)
        add_cyl(bm, cp(side * (P["vc_x_out"] + 0.001), vc_yc, bz), cp(side * (P["vc_x_out"] + 0.006), vc_yc, bz), 0.0055, 0.0055, MAT_DARK_STEEL, nseg=12)
    # Round front cam-position sensor boss
    z_cam_sens = P["vc_z_front"] - 0.032
    add_cyl(bm, cp(side * (P["vc_x_out"] - 0.015), vc_yc - 0.004, z_cam_sens), cp(side * (P["vc_x_out"] + 0.011), vc_yc - 0.004, z_cam_sens), 0.016, 0.015, MAT_FORGED_ALU, nseg=18)
    add_cyl(bm, cp(side * (P["vc_x_out"] + 0.004), vc_yc - 0.004, z_cam_sens), cp(side * (P["vc_x_out"] + 0.012), vc_yc - 0.004, z_cam_sens), 0.007, 0.007, MAT_CAVITY, nseg=14)

    return finalize_part(f"MA103_Bank_{tag}", bm, mats, sharp_deg=42.0)


# =============================================================================
# 4. REAR SERPENTINE BELT DRIVE (MA103_Belt_Drive)
#   - 6-hole harmonic crank damper, water pump, vented alternator (+X) with copper stator,
#     upper-right idler (-X), A/C compressor & clutch (-X), lower-left smooth pulley (+X),
#     center-left ribbed tensioner + vertical hydraulic damper (+X), continuous flat V-belt
# =============================================================================
def build_belt_drive(mats):
    bm = bmesh.new()
    bz = P["belt_z"]
    tz = P["timing_z_rear"]

    # 4A. Central Harmonic Crank Damper Pulley (6-hole bronze/dark-steel web + 8 crank bolts)
    cx, cy, cr = P["p_crank"]
    add_cyl(bm, cp(cx, cy, tz + 0.014), cp(cx, cy, bz + 0.010), 0.044, 0.044, MAT_CAST_ALU, nseg=24)
    add_pulley_c(
        bm,
        cx,
        cy,
        bz,
        r_out=cr,
        width=0.032,
        r_hub=0.028,
        rim_mat=MAT_DARK_STEEL,
        hub_mat=MAT_FORGED_ALU,
        n_grooves=6,
        n_bolts=8,
        bolt_r=0.016,
        n_holes=6,
        hole_r=0.0115,
        hole_rad=0.046,
        nseg=40,
    )
    # Subtle warm bronze/gunmetal inner damper web ring (matches ref tone!)
    add_lathe_c(
        bm,
        [(0.028, -0.009), (0.068, -0.009), (0.068, -0.004), (0.028, -0.004)],
        cp(cx, cy, bz),
        cd(0, 0, -1),
        MAT_BRASS,
        nseg=36,
        closed=True,
    )

    # 4B. Upper-Center Water Pump Pulley (black 3-bolt cupped pulley)
    wx, wy, wr = P["p_wp"]
    add_cyl(bm, cp(wx, wy, tz + 0.018), cp(wx, wy, bz + 0.008), 0.038, 0.034, MAT_CAST_ALU, nseg=24)
    add_pulley_c(
        bm,
        wx,
        wy,
        bz,
        r_out=wr,
        width=0.024,
        r_hub=0.018,
        rim_mat=MAT_COMPOSITE,
        hub_mat=MAT_FORGED_ALU,
        n_grooves=0,
        n_bolts=3,
        bolt_r=0.022,
        nseg=34,
    )

    # 4C. Upper-Left (+X) Vented Finned Alternator with Hollow Rear Spider & Copper Stator Core + Pulley
    ax, ay, ar = P["p_alt"]
    al_r = P["alt_r"]
    al_z0 = P["alt_z_front"]
    al_z1 = P["alt_z_rear"]
    # Inner copper stator core cylinder + dark cooling fan recess (visibly peeks through housing slots in hero/rear/top!)
    add_cyl(bm, cp(ax, ay, al_z0 + 0.018), cp(ax, ay, al_z1 - 0.004), al_r * 0.80, al_r * 0.80, MAT_BRASS, nseg=28)
    add_cyl(bm, cp(ax, ay, al_z1 - 0.008), cp(ax, ay, al_z1 + 0.006), al_r * 0.72, al_r * 0.72, MAT_CAVITY, nseg=24)
    # Front & center cast aluminum stator clamping rings + HOLLOW rear bezel ring exposing spokes & dark fan!
    for z_ring, r_ring, h_ring in [
        (al_z0 + 0.020, al_r * 0.96, 0.014),
        (0.5 * (al_z0 + al_z1), al_r * 1.00, 0.014),
    ]:
        add_cyl(bm, cp(ax, ay, z_ring - h_ring * 0.5), cp(ax, ay, z_ring + h_ring * 0.5), r_ring, r_ring, MAT_CAST_ALU, nseg=28)
    add_lathe_c(
        bm,
        [(al_r * 0.76, -0.008), (al_r * 0.98, -0.008), (al_r * 0.98, 0.008), (al_r * 0.76, 0.008)],
        cp(ax, ay, al_z1 - 0.006),
        cd(0, 0, -1),
        MAT_CAST_ALU,
        nseg=28,
        closed=True,
    )
    # 16 Slotted radial cooling ribs around alternator barrel (exposes copper stator between slots!)
    for k in range(16):
        ang = TAU * k / 16.0
        ca, sa = math.cos(ang), math.sin(ang)
        m_rib = cmat((ax + (al_r * 0.92) * ca, ay + (al_r * 0.92) * sa, 0.5 * (al_z0 + al_z1)), (ca, sa, 0), (0, 0, 1))
        add_rbox(bm, 0.008, 0.005, 0.5 * (al_z0 - al_z1) - 0.008, 0.0014, m_rib, MAT_FORGED_ALU, cuts=1)
    # 10 Rear radial spoke spider ribs on alternator face (signature OEM vented look in 01_ref_rear.png!)
    for k in range(10):
        ang = TAU * k / 10.0
        ca, sa = math.cos(ang), math.sin(ang)
        add_cyl(bm, cp(ax + 0.020 * ca, ay + 0.020 * sa, al_z1 - 0.010), cp(ax + (al_r * 0.92) * ca, ay + (al_r * 0.92) * sa, al_z1 - 0.010), 0.0042, 0.0042, MAT_FORGED_ALU, nseg=8)
    # Matte black plastic front rectifier/regulator end cap (prominent in 05_ref_top.png!)
    add_cyl(bm, cp(ax, ay, al_z0 - 0.008), cp(ax, ay, al_z0 + 0.022), al_r * 0.88, al_r * 0.80, MAT_COMPOSITE, nseg=24)
    # Mounting foot bridging alternator solidly into crankcase top-left
    add_box_car(bm, ax - 0.032, ay - 0.048, 0.5 * (al_z0 + al_z1), 0.044, 0.036, 0.052, r=0.008, mat_idx=MAT_CAST_ALU, cuts=2)
    # Alternator drive shaft + black ribbed pulley
    add_cyl(bm, cp(ax, ay, al_z1 + 0.010), cp(ax, ay, bz + 0.006), 0.018, 0.018, MAT_HARDWARE, nseg=18)
    add_pulley_c(bm, ax, ay, bz, r_out=ar, width=0.026, r_hub=0.015, rim_mat=MAT_COMPOSITE, hub_mat=MAT_COMPOSITE, n_grooves=5, n_bolts=0, nseg=28)

    # 4D. Upper-Right (-X) Black Idler Pulley
    ix, iy, ir = P["p_idler"]
    add_cyl(bm, cp(ix, iy, tz + 0.016), cp(ix, iy, bz + 0.008), 0.024, 0.022, MAT_CAST_ALU, nseg=20)
    add_pulley_c(bm, ix, iy, bz, r_out=ir, width=0.024, r_hub=0.016, rim_mat=MAT_COMPOSITE, hub_mat=MAT_FORGED_ALU, n_grooves=0, n_bolts=0, nseg=30)

    # 4E. Lower-Right (-X) A/C Compressor Housing & Clutch Pulley
    acx, acy, acr = P["p_ac"]
    add_cyl(bm, cp(acx, acy, P["ac_z_front"]), cp(acx, acy, P["ac_z_rear"]), P["ac_r"], P["ac_r"] * 0.96, MAT_CAST_ALU, nseg=26)
    # Mounting bracket tying A/C compressor cleanly into crankcase/timing cover
    add_box_car(bm, acx + 0.046, acy + 0.008, 0.5 * (P["ac_z_front"] + P["ac_z_rear"]), 0.046, 0.042, 0.056, r=0.008, mat_idx=MAT_CAST_ALU, cuts=2)
    add_cyl(bm, cp(acx, acy, P["ac_z_rear"] + 0.010), cp(acx, acy, bz + 0.010), 0.036, 0.036, MAT_DARK_STEEL, nseg=22)
    add_pulley_c(
        bm,
        acx,
        acy,
        bz,
        r_out=acr,
        width=0.030,
        r_hub=0.022,
        rim_mat=MAT_COMPOSITE,
        hub_mat=MAT_DARK_STEEL,
        n_grooves=6,
        n_bolts=3,
        bolt_r=0.034,
        nseg=34,
    )

    # 4F. Lower-Left (+X) Deeply Domed Smooth Black Pulley (protrudes cleanly rearward per left/top refs!)
    lx, ly, lr = P["p_lo"]
    add_cyl(bm, cp(lx, ly, tz + 0.016), cp(lx, ly, bz + 0.008), 0.034, 0.030, MAT_CAST_ALU, nseg=22)
    add_pulley_c(
        bm,
        lx,
        ly,
        bz,
        r_out=lr,
        width=0.026,
        r_hub=0.018,
        rim_mat=MAT_COMPOSITE,
        hub_mat=MAT_FORGED_ALU,
        n_grooves=0,
        n_bolts=3,
        bolt_r=0.024,
        nseg=32,
    )
    # Domed rearward nose bell on lower-left pulley (matches 03_ref_left.png & 05_ref_top.png!)
    add_lathe_c(
        bm,
        [(lr * 0.88, 0.0), (lr * 0.78, 0.014), (lr * 0.52, 0.024), (0.016, 0.026), (0.016, 0.0)],
        cp(lx, ly, bz - 0.006),
        cd(0, 0, -1),
        MAT_COMPOSITE,
        nseg=30,
        closed=True,
    )
    add_cyl(bm, cp(lx, ly, bz - 0.028), cp(lx, ly, bz - 0.035), 0.014, 0.012, MAT_FORGED_ALU, nseg=20)

    # 4G. Center-Left (+X) Ribbed Tensioner Roller + Cast Arm + Vertical Hydraulic Damper
    tx, ty, tr = P["p_ten"]
    # Cast pivot arm connecting timing cover -> pivot boss -> tensioner roller
    piv_x, piv_y = 0.112, 0.418
    add_cyl(bm, cp(piv_x, piv_y, tz + 0.014), cp(piv_x, piv_y, bz + 0.002), 0.022, 0.020, MAT_FORGED_ALU, nseg=22)
    add_cyl(bm, cp(piv_x, piv_y, bz + 0.002), cp(piv_x, piv_y, bz - 0.006), 0.011, 0.011, MAT_HARDWARE, nseg=16)
    add_cyl(bm, cp(piv_x, piv_y, tz - 0.012), cp(tx, ty, tz - 0.012), 0.015, 0.015, MAT_CAST_ALU, nseg=14)
    add_cyl(bm, cp(tx, ty, tz + 0.012), cp(tx, ty, bz + 0.008), 0.017, 0.017, MAT_CAST_ALU, nseg=18)
    add_pulley_c(bm, tx, ty, bz, r_out=tr, width=0.024, r_hub=0.014, rim_mat=MAT_COMPOSITE, hub_mat=MAT_DARK_STEEL, n_grooves=5, n_bolts=0, nseg=28)
    # Vertical Hydraulic Damper Shock (silver lower cylinder + black upper dust boot + eyelets)
    d_bot = (0.160, 0.292, tz - 0.018)
    d_top = (0.148, 0.414, tz - 0.018)
    p_db, p_dt = cp(*d_bot), cp(*d_top)
    p_dm = p_db.lerp(p_dt, 0.56)
    add_cyl(bm, p_db, p_dm, 0.0145, 0.0145, MAT_FORGED_ALU, nseg=20)
    add_cyl(bm, p_dm, p_dt, 0.0155, 0.0135, MAT_COMPOSITE, nseg=20)
    # Upper & lower eyelet bosses + bolts anchoring shock to timing cover
    for ex_d, ey_d in ((d_bot[0], d_bot[1]), (d_top[0], d_top[1])):
        add_cyl(bm, cp(ex_d, ey_d, tz + 0.012), cp(ex_d, ey_d, tz - 0.026), 0.0125, 0.0125, MAT_CAST_ALU, nseg=16)
        add_bolt_c(bm, cp(ex_d, ey_d, tz - 0.025), cd(0, 0, -1), size=0.0055, head_h=0.005, shank=0.008, mat_idx=MAT_HARDWARE)

    # 4H. Continuous Taut Multi-Rib Serpentine Belt (ZERO chords crossing pulley faces!)
    bt = 0.0028
    # Primary outer closed loop wrapping cleanly around all 6 perimeter pulleys:
    belt_pts = []
    belt_pts += _arc_pts(ax, ay, ar + bt, 60, 178, steps=6)        # Alternator top -> left
    belt_pts += _arc_pts(lx, ly, lr + bt, 178, 292, steps=10)      # Lower-Left outer -> bottom
    belt_pts += _arc_pts(cx, cy, cr + bt, 248, 290, steps=6)       # Crank Damper bottom
    belt_pts += _arc_pts(acx, acy, acr + bt, 278, 388, steps=10)   # A/C Clutch bottom -> outer-right
    belt_pts += _arc_pts(ix, iy, ir + bt, 28, 122, steps=7)        # Upper-Right Idler top
    belt_pts += _arc_pts(wx, wy, wr + bt, 58, 130, steps=7)        # Water Pump top
    add_belt_ribbon(bm, belt_pts, bz, belt_w=0.021, belt_t=0.0052, mat_idx=MAT_RUBBER)

    # Authentic internal tangent belt spans (tucked cleanly into pulley rims — ZERO crossing over pulley faces!):
    # Span 1: Alternator right rim -> Tensioner top-left -> Tensioner right -> Crank upper-left rim
    s1 = _arc_pts(ax, ay, ar + bt, -15, -55, steps=3) + _arc_pts(tx, ty, tr + bt, 165, 25, steps=8) + _arc_pts(cx, cy, cr + bt, 145, 118, steps=3)
    add_belt_strip(bm, s1, bz, belt_w=0.020, belt_t=0.0046, mat_idx=MAT_RUBBER)
    # Span 2: Lower-Left upper-right rim -> Tensioner lower-left rim
    s2 = _arc_pts(lx, ly, lr + bt, 48, 28, steps=3) + _arc_pts(tx, ty, tr + bt, 225, 200, steps=3)
    add_belt_strip(bm, s2, bz, belt_w=0.020, belt_t=0.0046, mat_idx=MAT_RUBBER)
    # Span 3: Water Pump lower-right rim -> Upper-Right Idler lower-left rim -> A/C upper-left rim
    s3 = _arc_pts(wx, wy, wr + bt, -35, -55, steps=3) + _arc_pts(ix, iy, ir + bt, 210, 260, steps=4) + _arc_pts(acx, acy, acr + bt, 125, 100, steps=3)
    add_belt_strip(bm, s3, bz, belt_w=0.020, belt_t=0.0046, mat_idx=MAT_RUBBER)

    return finalize_part("MA103_Belt_Drive", bm, mats, sharp_deg=44.0)


# =============================================================================
# 5. ARCHED TRUSS REAR ENGINE CARRIER BEAM & TWIN PADM MOUNTS (MA103_Carrier_Mounts)
# =============================================================================
def build_carrier_mounts(mats):
    bm = bmesh.new()
    cz = P["carrier_z"]
    yt = P["carrier_y_top"]
    ya = P["carrier_y_arch"]
    ax = P["carrier_arch_x"]
    px = P["padm_x"]

    # 5A. Top horizontal I-beam chord spanning between both PADM mount rings
    add_box_car(bm, 0.0, yt, cz, px - 0.028, 0.011, 0.017, r=0.0035, mat_idx=MAT_FORGED_ALU, cuts=4)
    # Top & bottom flanged lips on top chord for crisp I-beam shading
    add_box_car(bm, 0.0, yt + 0.009, cz, px - 0.032, 0.0035, 0.020, r=0.0015, mat_idx=MAT_FORGED_ALU, cuts=2)
    add_box_car(bm, 0.0, yt - 0.009, cz, px - 0.032, 0.0035, 0.020, r=0.0015, mat_idx=MAT_FORGED_ALU, cuts=2)

    # 5B. Twin sweeping arched lower truss legs + recessed webbing struts + mounting bosses
    for s in (-1.0, 1.0):
        # Inner curved arch leg: from center-span (s*0.09, yt-0.008) sweeping down to bolting foot (s*ax, ya)
        arch_pts = [
            cp(s * 0.075, yt - 0.005, cz),
            cp(s * 0.132, yt - 0.016, cz),
            cp(s * 0.170, yt - 0.032, cz),
            cp(s * ax, ya, cz),
        ]
        add_tube_c(bm, arch_pts, 0.011, mat_idx=MAT_FORGED_ALU, spline=True, nseg=14, caps=(True, True))

        # Outer sweeping leg: from bolting foot (s*ax, ya) up-outward to underside of PADM housing
        outer_pts = [
            cp(s * ax, ya, cz),
            cp(s * (ax + 0.036), ya + 0.024, cz),
            cp(s * (px - 0.026), yt - 0.016, cz),
        ]
        add_tube_c(bm, outer_pts, 0.011, mat_idx=MAT_FORGED_ALU, spline=True, nseg=14, caps=(True, True))

        # Vertical / angled truss struts dividing the side triangle into 2 crisp lightening pockets!
        add_cyl(bm, cp(s * (ax - 0.024), ya + 0.022, cz), cp(s * (ax - 0.030), yt - 0.004, cz), 0.007, 0.007, MAT_CAST_ALU, nseg=12)
        add_cyl(bm, cp(s * (ax + 0.012), ya + 0.016, cz), cp(s * (ax + 0.022), yt - 0.004, cz), 0.007, 0.007, MAT_CAST_ALU, nseg=12)

        # Recessed thin back-web plate inside truss triangle (gives machined cast-pocket depth!)
        tri_pts = [
            (s * 0.110, yt - 0.005),
            (s * (px - 0.030), yt - 0.005),
            (s * (px - 0.030), yt - 0.018),
            (s * ax, ya + 0.006),
        ]
        add_prism_car(bm, tri_pts, cz - 0.0035, cz + 0.0045, mat_idx=MAT_CAST_ALU, smooth=False)

        # Bolting foot boss + standoff sleeve anchoring carrier cleanly into rear timing cover / cylinder head!
        add_cyl(bm, cp(s * ax, ya, P["timing_z_front"] + 0.010), cp(s * ax, ya, cz - 0.015), 0.017, 0.015, MAT_CAST_ALU, nseg=18)
        add_bolt_c(bm, cp(s * ax, ya, cz - 0.014), cd(0, 0, -1), size=0.0065, head_h=0.0055, shank=0.012, mat_idx=MAT_HARDWARE)
        # Secondary inner upper boss tying carrier into timing cover
        add_cyl(bm, cp(s * 0.138, ya + 0.016, P["timing_z_front"] + 0.012), cp(s * 0.138, ya + 0.016, cz - 0.004), 0.015, 0.013, MAT_CAST_ALU, nseg=16)

        # 5C. Cylindrical PADM Dynamic Engine Mount at s * px
        # Outer cast aluminum ring housing
        add_cyl(bm, cp(s * px, yt - 0.028, cz), cp(s * px, yt + 0.008, cz), P["padm_r_alu"], P["padm_r_alu"], MAT_FORGED_ALU, nseg=32)
        # Beveled upper/lower rims on aluminum housing
        add_cyl(bm, cp(s * px, yt - 0.034, cz), cp(s * px, yt - 0.026, cz), P["padm_r_alu"] * 0.88, P["padm_r_alu"], MAT_CAST_ALU, nseg=28)
        # Black EPDM hydraulic mount rubber core (protruding below and slightly above housing)
        add_cyl(bm, cp(s * px, P["padm_y_lo"] + 0.007, cz), cp(s * px, P["padm_y_hi"] - 0.002, cz), P["padm_r_rub"], P["padm_r_rub"], MAT_RUBBER, nseg=28)
        # Lower silver washer flange cap at bottom of PADM bushing
        add_cyl(bm, cp(s * px, P["padm_y_lo"], cz), cp(s * px, P["padm_y_lo"] + 0.010, cz), P["padm_r_rub"] * 0.86, P["padm_r_rub"] * 0.94, MAT_FORGED_ALU, nseg=24)
        # Top square-chamfered aluminum center stud block + center bolt bore (signature landmark in 00_hero & 05_top!)
        add_box_car(bm, s * px, P["padm_y_hi"] - 0.004, cz, 0.0155, 0.007, 0.0155, r=0.003, mat_idx=MAT_FORGED_ALU, cuts=2)
        add_cyl(bm, cp(s * px, P["padm_y_hi"] - 0.008, cz), cp(s * px, P["padm_y_hi"] + 0.004, cz), 0.006, 0.006, MAT_CAVITY, nseg=16)

    return finalize_part("MA103_Carrier_Mounts", bm, mats, sharp_deg=42.0)


# =============================================================================
# ASSEMBLY + 7-VIEW FIT SPECS + CLI MODES (audit | fit | fitfast | all)
# =============================================================================
def _calibrate_engine_materials(mats):
    """Deepen OEM aluminum, matte black PA66, EPDM belt rubber, and gunmetal damper tones for AgX Cycles studio fidelity."""
    overrides = {
        MAT_CAST_ALU: ((0.27, 0.275, 0.285), (0.39, 0.395, 0.405), 0.26),
        MAT_FORGED_ALU: ((0.38, 0.39, 0.40), (0.52, 0.53, 0.54), 0.32),
        MAT_DARK_STEEL: ((0.095, 0.090, 0.085), (0.175, 0.165, 0.155), 0.30),
        MAT_STAINLESS: ((0.40, 0.39, 0.38), (0.56, 0.55, 0.53), 0.34),
        MAT_COMPOSITE: ((0.022, 0.024, 0.028), (0.042, 0.045, 0.050), 0.32),
        MAT_RUBBER: ((0.014, 0.015, 0.017), (0.026, 0.028, 0.031), 0.35),
        MAT_HARDWARE: ((0.36, 0.37, 0.35), (0.50, 0.51, 0.49), 0.34),
        MAT_BRASS: ((0.42, 0.26, 0.12), (0.58, 0.38, 0.18), 0.32),
    }
    for idx, (ca, cb, ao_min) in overrides.items():
        nt = mats[idx].node_tree
        for n in nt.nodes:
            if n.type == "VALTORGB":
                n.color_ramp.elements[0].color = (*ca, 1.0)
                n.color_ramp.elements[1].color = (*cb, 1.0)
            elif n.type == "MAP_RANGE" and abs(n.inputs["To Max"].default_value - 1.0) < 1e-4:
                n.inputs["To Min"].default_value = ao_min


def build_engine():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    mats = build_oem_materials()
    _calibrate_engine_materials(mats)
    objs = [
        build_crankcase_sump(mats),
        build_cylinder_bank(+1.0, mats),  # +X = Car Left  -> MA103_Bank_Left
        build_cylinder_bank(-1.0, mats),  # -X = Car Right -> MA103_Bank_Right
        build_belt_drive(mats),
        build_carrier_mounts(mats),
    ]
    # Rigid Car-Space +Y (+0.026m -> Blender +Z) alignment so bellhousing center Y_BELL=0.388m
    # is 100% coaxial with PDK transaxle and sump clears ground at Y=0.163m!
    ENGINE_CAR_Y_LIFT = 0.026
    for o in objs:
        for v in o.data.vertices:
            v.co.z += ENGINE_CAR_Y_LIFT
        o.data.update()
    return objs, mats


def get_engine_fit_specs(fast: bool = False, prev_fit_json: Path = None):
    """7-view fit specs aligned to the exact view directions of 01_engine_MA103 refs.
    NOTE: In 01_engine_MA103 Stage 2 refs:
      - 03_ref_left.png  shows Rear on LEFT, Front (Flywheel) on RIGHT -> az ~ +90 (-X)
      - 04_ref_right.png shows Front (Flywheel) on LEFT, Rear on RIGHT -> az ~ -90 (+X)
      - 00_ref_45deg_hero.png looks at Rear + Left (+X, +Y_b) -> az ~ -135, el ~ 28
    """
    specs = build_7view_fit_specs(
        REFS_DIR,
        hero_az_grid=list(range(-165, -105, 10)) if not fast else [-145, -135, -125],
        hero_el_grid=(20, 26, 32) if not fast else (24, 30),
    )
    # Align side-view azimuths to reference Front/Rear orientation
    specs["left"]["az"] = (84, 90, 96) if not fast else (88, 90, 92)
    specs["right"]["az"] = (-96, -90, -84) if not fast else (-92, -90, -88)
    if fast and prev_fit_json and prev_fit_json.exists():
        prev = json.loads(prev_fit_json.read_text(encoding="utf-8"))
        for vn, sp in specs.items():
            rec = prev.get(vn)
            if not rec:
                continue
            az0 = rec.get("az", 0)
            el0 = rec.get("el", 0)
            ln0 = rec.get("lens", 110)
            rl0 = rec.get("roll", 0)
            if vn in ("top", "bottom"):
                sp["az"] = (az0,)
                sp["el"] = (el0,)
                sp["roll"] = (rl0,)
                sp["lens"] = (max(45, ln0 - 20), ln0, ln0 + 20)
            else:
                sp["az"] = (az0 - 3, az0, az0 + 3)
                sp["el"] = (el0 - 2, el0, el0 + 2)
                sp["lens"] = (max(35, ln0 - 15), ln0, ln0 + 15)
                sp["roll"] = (rl0,)
    return specs


def main():
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else ["audit"]
    mode = argv[0]
    round_num = int(argv[1]) if len(argv) > 1 else 1

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    objs, mats = build_engine()

    if mode == "audit":
        rep = audit_assembly(objs, out_dir=str(OUT_DIR), gap_tol=0.008, symmetry_axis=None)
        print(
            f"AUDIT passed={rep['passed']} tris={rep['triangles']} "
            f"floating={len(rep['floating_groups'])} inv={len(rep['inverted_normals'])} "
            f"non_manifold={len(rep.get('non_manifold', []))}"
        )
        return

    if mode in ("fit", "fitfast"):
        round_dir = OUT_DIR / f"round_{round_num}"
        round_dir.mkdir(parents=True, exist_ok=True)
        rep = audit_assembly(objs, out_dir=str(round_dir), gap_tol=0.008, symmetry_axis=None)
        print(
            f"ROUND_{round_num}_AUDIT passed={rep['passed']} tris={rep['triangles']} "
            f"floating={len(rep['floating_groups'])} inv={len(rep['inverted_normals'])} "
            f"non_manifold={len(rep.get('non_manifold', []))}"
        )
        prev_json = OUT_DIR / f"round_{round_num - 1}" / "camera_fit.json" if round_num > 1 else None
        if mode == "fitfast" and prev_json and prev_json.exists() and not (round_dir / "camera_fit.json").exists():
            (round_dir / "camera_fit.json").write_text(prev_json.read_text(encoding="utf-8"), encoding="utf-8")
        specs = get_engine_fit_specs(fast=(mode == "fitfast"), prev_fit_json=prev_json)
        verts = gather_verts(objs)
        stage = setup_stage(float(verts[:, 2].min()))
        fit_views(stage, verts, specs, str(round_dir), fast=(mode == "fitfast"), with_edges=True, top_k=2 if mode == "fit" else 1)
        compose_round_sheet(
            SLUG,
            f"Round {round_num}",
            round_dir,
            OUT_DIR / f"00_round_{round_num}_progress_sheet.jpg",
        )
        return

    if mode == "all":
        # Use highest numbered round_N directory that has camera_fit.json
        fit_dir = OUT_DIR / f"round_{round_num}"
        if not (fit_dir / "camera_fit.json").exists():
            cands = sorted(OUT_DIR.glob("round_*"), key=lambda p: int(p.name.split("_")[-1]) if p.name.split("_")[-1].isdigit() else 0)
            fit_dir = cands[-1] if cands else (OUT_DIR / "round_1")
        bake_export_and_render_7views(
            slug=SLUG,
            objs=objs,
            proc_mats=mats,
            refs_dir=REFS_DIR,
            out_dir=OUT_DIR,
            fit_dir=fit_dir,
            export_glb_path=EXPORT_GLB,
            export_blend_path=EXPORT_BLEND,
            bake_res=2048,
            samples=96,
            symmetry_axis=None,
            gap_tol=0.008,
        )
        return

    raise ValueError(f"Unknown mode: {mode}")


if __name__ == "__main__":
    main()
