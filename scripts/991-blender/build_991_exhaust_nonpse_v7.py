# -*- coding: utf-8 -*-
"""2012/2013 Porsche 911 Carrera S (991.1, 3.8L NA MA1.03, STANDARD NON-PSE)
True-Quad Y-Split Exhaust System — Stage 3 v7 Museum-Grade Ref-Fitted Builder.

Grounded in:
  - Stage 1: 51 real OEM non-PSE photos (including bat_undercar_01_full, vivid_991s_quad_undercar,
    pelican_bumper_off_R34, redline_cm/smL/smR, oem_99111198301, hdrL/R) + 6 Design911 OEM + 10 PET 202-000/FSM
  - Stage 2: User-approved 7-view reference set `07_exhaust_nonpse_quad_7views.jpg`
  - True 1:1 Isotropic 991.1 Car Space (`scale = 1:1:1`, ZERO squashing!):
      * 6 MA1.03 cylinder head exhaust ports: X=+-0.210, Y=0.265, Z=[-1.698, -1.580, -1.462] (118 mm pitch)
      * Clean 1-way series non-PSE flow (ZERO PSE valves, ZERO crossing transverse pipes!):
          Headers+Cats -> 3-Bolt Flanges -> Curved Front Inlets -> Single Horizontal Center Pre-Muffler
          -> Rear Straight Outlets + Dual-Bolt Sleeve Clamps (997.111.520.00) + Short Corrugated Flex Bellows
          -> Vertical Ribbed Side Mufflers (Upper Inlet) -> Side Muffler Lower Outlet
          -> Single-Bolt Clamp + Symmetric Y-Splitter (991.111.983.01) -> ALL 4 TRUE-QUAD CHROME TIPS!
      * Exact exterior shell OEM quad tip cutouts (carrera-s-991-1.glb Object_18):
          Inner tips: X=+-0.410, Y=0.285, Z_exit=-2.214 m
          Outer tips: X=+-0.500, Y=0.285, Z_exit=-2.189 m (25 mm OEM stagger)

CLI modes:
  blender -b --factory-startup --python build_991_exhaust_nonpse_v7.py -- audit
  blender -b --factory-startup --python build_991_exhaust_nonpse_v7.py -- fit 1
  blender -b --factory-startup --python build_991_exhaust_nonpse_v7.py -- fitfast 2
  blender -b --factory-startup --python build_991_exhaust_nonpse_v7.py -- all [round_num]
"""
import json
import math
import sys
import time
from pathlib import Path

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

BENCH_DIR = Path(__file__).resolve().parent
if str(BENCH_DIR) not in sys.path:
    sys.path.insert(0, str(BENCH_DIR))

import build_991_exhaust_blender_v4 as v4
from stage3_common import (
    FLAT_SIX_991_DIR,
    STAGE2_ROOT,
    STAGE3_ROOT,
    audit_assembly,
    build_7view_fit_specs,
    compose_final_studio_sheet,
    compose_round_sheet,
    fit_views,
    gather_verts,
    gpu_lock,
    load_fitted_views,
    render_view,
    setup_cycles,
    setup_stage,
)

SLUG = "07_exhaust_nonpse_quad"
REFS_DIR = STAGE2_ROOT / SLUG / "refs"
OUT_DIR = STAGE3_ROOT / SLUG
EXPORT_GLB = FLAT_SIX_991_DIR / "exhaust-991.glb"
EXPORT_BLEND = BENCH_DIR / "exhaust-991-nonpse-v7.blend"
v4.TEX_DIR = BENCH_DIR / "textures_exhaust_nonpse_v7"

V = v4.V
TAU = v4.TAU
add_rbox = v4.add_rbox
add_lathe = v4.add_lathe
add_tube = v4.add_tube
add_weld = v4.add_weld
add_hexbolt = v4.add_hexbolt
add_dual_bolt_sleeve_clamp = v4.add_dual_bolt_sleeve_clamp
add_three_bolt_flange = v4.add_three_bolt_flange
add_flex_bellows = v4.add_flex_bellows
finalize_subassembly = v4.finalize_subassembly
_add_slash_chrome_tip = v4._add_slash_chrome_tip
_superellipse = v4._superellipse
_tag_faces = v4._tag_faces
frame_matrix = v4.frame_matrix
rounded_box_bm = v4.rounded_box_bm
box_normal = v4.box_normal

MAT_STAINLESS = v4.MAT_STAINLESS
MAT_SHELL = v4.MAT_SHELL
MAT_HEATTINT = v4.MAT_HEATTINT
MAT_CHROME = v4.MAT_CHROME
MAT_HARDWARE = v4.MAT_HARDWARE
MAT_SOOT = v4.MAT_SOOT
MAT_WELD = v4.MAT_WELD
MAT_BLACK_BRIDGE = v4.MAT_BLACK_BRIDGE
MAT_BRONZE_PLUG = v4.MAT_BRONZE_PLUG
MAT_RUBBER = v4.MAT_RUBBER

# ---------------------------------------------------------------------------
# TRUE 1:1 ISOTROPIC 991.1 CAR-SPACE PARAMETERS (metres, scale = 1:1:1!)
# Raw build frame: +X = Car Right (-X_car), +Y = Car Front (+Z_car), +Z = Car Up (+Y_car).
# Rigid 180-deg Z-rotation at build end maps directly to Blender Car Space:
#   x_bl = -x_raw  (side=-1 -> +X_car Left; side=+1 -> -X_car Right)
#   y_bl = -y_raw  (y_raw = Z_car -> y_bl = -Z_car -> glTF Z = +Z_car)
#   z_bl = +z_raw  (z_raw = Y_car -> z_bl = +Y_car -> glTF Y = +Y_car)
# ---------------------------------------------------------------------------
P7 = {
    # 1. Single-Body Center Pre-Muffler (991.111.431.04 / 991.111.435.02 — NON-PSE!)
    #    Positioned behind MA1.03 belt drive (Z=-1.879) & below BIW rear crash beam (Y>=0.439)
    "CM_HL": 0.262,         # half-width along X (524 mm embossed horizontal body — Round 2 fit!)
    "CM_RY": 0.070,         # half-depth along Z_car (Z in [-2.040, -1.900] -> 21 mm clear behind belt -1.879)
    "CM_RZ": 0.066,         # half-height along Y_car (Y in [0.214, 0.346] -> 93 mm clear below BIW crash beam!)
    "CM_Y": -1.970,         # Car Z center
    "CM_Z": 0.280,          # Car Y center (fills Round 1 rear/front lower red band cleanly!)
    "CM_STRAP_X": 0.164,    # Twin vertical wrap-around mounting strap X offset (991.111.481.01)

    # 2. Vertical Ribbed Side Mufflers (991.111.421.03 Left / 991.111.422.03 Right — NON-PSE!)
    #    Tucked cleanly in rear bumper side pockets, outboard of BIW crash flange (|X|>0.559), below crash beam (Y<0.439)
    "SM_X": 0.638,          # |X| in [0.580, 0.696]
    "SM_Y": -1.835,         # Z in [-1.943, -1.727] -> cleanly behind rear tire (-1.570) & above cat!
    "SM_Z": 0.300,          # Y in [0.174, 0.432] -> 174 mm ground clearance & 7 mm clear below BIW crash beam (0.439)!
    "SM_HX": 0.056,         # half-thickness (112 mm thick)
    "SM_HY": 0.106,         # half-length (212 mm fore-aft — Round 2 side profile fit!)
    "SM_HZ": 0.125,         # half-height (250 mm tall — authentic vertical clamshell per pelican_bumper_off_R34!)
    "SM_R": 0.040,          # corner rounding radius
    "SM_YAW_DEG": -6.5,     # subtle rear bumper corner toe-in
    "SM_ROLL_DEG": 2.0,     # slight outward cant

    # 3. 3-into-1 Cylinder-Head Exhaust Flange — BOLTED TO REAL-LENGTH MA1.03 CYLINDERS 1-6 (118 mm pitch!)
    "FL_X": 0.210,          # centered under MA1.03 cylinder head (X in [0.118, 0.281])
    "FL_Y": -1.580,         # middle cylinder Z -> exact ports at [-1.698, -1.580, -1.462]!
    "FL_Z": 0.265,          # flange top 0.2705 -> 4 mm flush gasket clearance under MA1.03 bank (0.2745)
    "FL_PORT_DY": 0.118,    # exact 118 mm Porsche 9A1 / MA1.03 bore spacing
    "FL_TILT_DEG": 6.0,
    "PRIM_R": 0.0195,       # 39 mm OD circular tubular primary runners

    # 4. Catalytic Converter Barrel (991.113.411.02/.04 L & 991.113.412.02/.04 R)
    "CAT_X": 0.402,         # outboard of cylinder bank / below valve cover & ahead of side muffler
    "CAT_Y0": -1.678,       # 3-into-1 collector entry Z
    "CAT_Y1": -1.832,       # rear reducer exit Z (154 mm cat barrel)
    "CAT_Z": 0.204,         # Y in [0.156, 0.252] -> dead-level with MA1.03 ribbed aluminum sump (0.163) per bat_undercar_01!
    "CAT_R": 0.048,         # 96 mm OD round cat barrel
    "CAT_FL_Y": -1.868,     # single clean 3-bolt triangular flange connecting Cat to Center Pre-Muffler front inlet!

    # 5. Series Non-PSE Pipe Radii, Rear Sleeve Clamp & Short Corrugated Flex Bellows
    "PIPE_R": 0.0245,       # 49 mm OD brushed stainless tubing
    "CLAMP_X": 0.336,       # Dual-bolt clamping sleeve (997.111.520.00) right outboard of Center Pre-Muffler rear end!
    "REAR_PIPE_Y": -1.992,  # Straight horizontal Center Pre-Muffler rear outlet -> Clamp -> Bellows Z
    "REAR_PIPE_Z": 0.312,   # Upper pipe height (leaves 74 mm vertical clearance above lower outlet pipe!)
    "BEL_X": 0.448,         # Short corrugated flex bellows right outboard of sleeve clamp on Side Muffler inlet!
    "BEL_LEN": 0.056,
    "BEL_N": 6,

    # 6. Side Muffler Lower Outlet -> Single-Bolt Clamp -> TRUE-QUAD Y-Splitter (991.111.983.01 / SKU991TIPS)
    #    PIXEL-EXACT MATCH TO carrera-s-991-1.glb Object_18!
    "TIP_IN_X": 0.410,      # Shell measured: +-0.409 m
    "TIP_OUT_X": 0.500,     # Shell measured: +-0.498 m
    "TIP_IN_Y": -2.203,     # 16-deg top-proud slash lip lands at -2.214 m (shell: -2.215 m)
    "TIP_OUT_Y": -2.178,    # 16-deg top-proud slash lip lands at -2.189 m (shell: -2.190 m, 25 mm stagger!)
    "TIP_Z": 0.285,         # Shell measured: +0.285 m
    "TIP_R": 0.0385,        # 77 mm OD double-walled mirror-chrome tips
    "TIP_LEN": 0.114,       # 114 mm full-length gleaming chrome barrels cleanly behind Y-splitter!
    "TIP_SLASH_DEG": 16.0,
    "YSPLIT_Y": -2.054,     # Symmetric Y-splitter inlet clamp Z (cleanly behind rear pipe -1.992!)
}

v4.P.update(P7)
P = v4.P


def _add_single_bolt_clamp(bm, center, axis, pipe_r, lug_dir=(0, 0, -1)):
    """Compact OEM single-bolt stainless exhaust tip clamp (PET 202-000 #27)."""
    c = V(center)
    ax = V(axis).normalized()
    ld = V(lug_dir).normalized()
    ld = (ld - ax * ld.dot(ax)).normalized()
    r_in = pipe_r + 0.0010
    r_out = pipe_r + 0.0046
    w = 0.024
    add_lathe(
        bm,
        [(r_in, -w * 0.5), (r_out, -w * 0.5), (r_out, w * 0.5), (r_in, w * 0.5)],
        c, ax, MAT_HARDWARE, nseg=28, closed=True, smooth=True,
    )
    # Twin pinch ears + hex bolt
    side_v = ax.cross(ld).normalized()
    for s in (-1.0, 1.0):
        ear_c = c + ld * (r_out + 0.007) + side_v * (s * 0.0055)
        add_rbox(bm, 0.0032, 0.0095, 0.0085, 0.0014, frame_matrix(ear_c, side_v, ld), MAT_HARDWARE, cuts=2)
    add_hexbolt(bm, c + ld * (r_out + 0.008) + side_v * 0.011, -side_v, size=0.0048, head_h=0.0045, shank=0.022, mat_idx=MAT_HARDWARE)


def build_center_premuffler_v7(mats):
    """Single-body non-PSE Center Pre-Muffler (991.111.431.04 / 991.111.435.02):
    - Horizontal embossed rectangular-oval shell with crisp vertical stiffening ribs & twin straps (991.111.481.01)
    - Front-side curved inlet pipes sweeping forward-outward to meet the Cat 3-bolt flanges (ZERO extra flanges!)
    - Rear-side straight horizontal outlet stubs + dual-bolt clamping sleeves (997.111.520.00) -> Side Mufflers!
    """
    bm = bmesh.new()
    hl, ry, rz = P["CM_HL"], P["CM_RY"], P["CM_RZ"]
    cy, cz, pr = P["CM_Y"], P["CM_Z"], P["PIPE_R"]

    # Embossed horizontal rectangular-oval drum
    nth = 128
    rc = 0.016
    xs = []
    nend = 8
    for k in range(nend + 1):
        phi = (math.pi / 2.0) * (1.0 - k / nend)
        xs.append((-(hl - rc) - rc * math.sin(phi), rc * (1.0 - math.cos(phi)), False))
    nb = 160
    for k in range(1, nb):
        xs.append((-(hl - rc) + 2.0 * (hl - rc) * k / nb, 0.0, True))
    for k in range(nend + 1):
        phi = (math.pi / 2.0) * (k / nend)
        xs.append(((hl - rc) + rc * math.sin(phi), rc * (1.0 - math.cos(phi)), False))

    bead_xs = [-0.208, -0.192, -0.120, -0.104, -0.018, 0.0, 0.018, 0.104, 0.120, 0.192, 0.208]
    crimp_xs = [-(hl - rc), (hl - rc)]

    rings = []
    for x, shrink, is_body in xs:
        r_y = max(0.004, ry - shrink)
        r_z = max(0.004, rz - shrink)
        bead = 0.0
        if is_body:
            for bx in bead_xs:
                bead += 0.0028 * math.exp(-((x - bx) / 0.0055) ** 2)
            for cx_c in crimp_xs:
                bead += 0.0048 * math.exp(-((x - cx_c) / 0.0040) ** 2)
        ring = []
        for j in range(nth):
            th = TAU * j / nth
            yy, zz = _superellipse(th, r_y, r_z)
            seam = 0.0030 * math.exp(-((zz / max(r_z, 0.01)) / 0.08) ** 2) if is_body else 0.0
            scale = 1.0 + (bead + seam) / max(math.hypot(yy, zz), 0.02)
            ring.append(bm.verts.new(V((x, cy + yy * scale, cz + zz * scale))))
        rings.append(ring)

    for i, (a, b) in enumerate(zip(rings, rings[1:])):
        xmid = 0.5 * (xs[i][0] + xs[i + 1][0])
        is_crimp = any(abs(xmid - cx_c) < 0.0065 for cx_c in crimp_xs)
        m_i = MAT_WELD if is_crimp else MAT_SHELL
        for j in range(nth):
            jn = (j + 1) % nth
            f = bm.faces.new((a[j], b[j], b[jn], a[jn]))
            f.smooth = True
            f.material_index = m_i
    f0 = bm.faces.new(rings[0]); f0.smooth = False; f0.material_index = MAT_SHELL
    f1 = bm.faces.new(list(reversed(rings[-1]))); f1.smooth = False; f1.material_index = MAT_SHELL

    for sx in (-1.0, 1.0):
        # Twin wrap-around stainless mounting straps + top pinch bolt ears (991.111.481.01)
        x = sx * P["CM_STRAP_X"]
        old_f = set(bm.faces)
        prof = [(x - 0.012, 0.0), (x + 0.012, 0.0), (x + 0.012, 0.0040), (x - 0.012, 0.0040)]
        rs = []
        for px, off in prof:
            rr = []
            for j in range(nth):
                th = TAU * j / nth
                yy, zz = _superellipse(th, ry + 0.0012 + off, rz + 0.0012 + off)
                rr.append(bm.verts.new(V((px, cy + yy, cz + zz))))
            rs.append(rr)
        for a, b in zip(rs, rs[1:] + rs[:1]):
            for j in range(nth):
                jn = (j + 1) % nth
                bm.faces.new((a[j], b[j], b[jn], a[jn]))
        _tag_faces(bm, old_f, MAT_HARDWARE, smooth=True)

        ear_z = cz + rz + 0.012
        ear_y = cy + 0.014
        for dy in (-0.0055, 0.0055):
            add_rbox(bm, 0.010, 0.0026, 0.013, 0.0012, Matrix.Translation(V((x, ear_y + dy, ear_z))), MAT_HARDWARE, cuts=3)
        add_hexbolt(bm, (x, ear_y + 0.012, ear_z + 0.003), (0, -1, 0), size=0.0046, head_h=0.0045, shank=0.022)

        # FRONT CURVED INLET PIPE (matches redline_cm_01 & bat_undercar_01!):
        # Exits front-side of Center Pre-Muffler -> curves smoothly forward & down to Cat 3-bolt flange!
        inlet_y = cy + 0.036              # -1.934 (front half of end-cap!)
        inlet_z = cz - 0.020              #  0.262
        cat_fl_pos = V((sx * P["CAT_X"], P["CAT_FL_Y"], P["CAT_Z"] + 0.006))
        add_weld(bm, (sx * (hl + 0.002), inlet_y, inlet_z), (sx, 0, 0), pr + 0.001, bead_r=0.0034)
        in_pts = [
            V((sx * (hl - 0.016), inlet_y, inlet_z)),
            V((sx * (hl + 0.072), inlet_y, inlet_z - 0.006)),
            V((sx * (P["CAT_X"] - 0.020), inlet_y + 0.018, 0.232)),
            V((sx * P["CAT_X"], P["CAT_FL_Y"] - 0.028, P["CAT_Z"] + 0.012)),
            cat_fl_pos,
        ]
        add_tube(bm, in_pts, pr, mat_idx=MAT_HEATTINT, spline=True, nseg=28)

        # REAR STRAIGHT HORIZONTAL OUTLET STUB + DUAL-BOLT CLAMPING SLEEVE (997.111.520.00)!
        # Cleanly exits rear-upper end-cap at Z=-1.992, Y=0.312 -> mates Side Muffler inlet inside clamp!
        out_y = P["REAR_PIPE_Y"]
        out_z = P["REAR_PIPE_Z"]
        add_weld(bm, (sx * (hl + 0.002), out_y, out_z), (sx, 0, 0), pr + 0.001, bead_r=0.0034)
        add_tube(
            bm,
            [
                V((sx * (hl - 0.016), out_y, out_z)),
                V((sx * (P["CLAMP_X"] + 0.024), out_y, out_z)),
            ],
            pr,
            mat_idx=MAT_STAINLESS,
            spline=False,
            nseg=28,
        )
        add_dual_bolt_sleeve_clamp(bm, (sx * P["CLAMP_X"], out_y, out_z), (sx, 0, 0), pr, lug_dir=(0, -0.35, -0.94))

    return finalize_subassembly("Center_PreMuffler", bm, mats, sharp_deg=48.0)


def build_header_cat_v7(side: float, mats):
    """3-into-1 Tubular Exhaust Manifold + Cylindrical Catalytic Converter (991.113.411/.412).
    Bolts directly to MA1.03 cylinders 1-6 (118 mm bore pitch) and ends at the single clean 3-bolt flange!
    """
    tag = "Right" if side > 0 else "Left"
    bm = bmesh.new()

    fl_c = V((side * P["FL_X"], P["FL_Y"], P["FL_Z"]))
    tilt = math.radians(P["FL_TILT_DEG"])
    fl_n = V((-side * math.sin(tilt), 0.0, math.cos(tilt))).normalized()
    u_ax = V((0.0, 1.0, 0.0))
    v_ax = V((side * math.cos(tilt), 0.0, math.sin(tilt))).normalized()
    m_fl = frame_matrix(fl_c, u_ax, fl_n)

    dy = P["FL_PORT_DY"]
    port_ys = [-dy, 0.0, dy]
    add_rbox(bm, dy + 0.035, 0.022, 0.0050, 0.004, m_fl, MAT_HARDWARE, cuts=4)
    for py in port_ys:
        add_rbox(bm, 0.036, 0.032, 0.0052, 0.011, m_fl @ Matrix.Translation(V((py, 0.0, 0.0))), MAT_HARDWARE, cuts=5)
        for ex, ey in ((0.034, 0.024), (-0.034, -0.024)):
            ec = fl_c + u_ax * (py + ex) + v_ax * ey
            add_lathe(bm, [(0.010, -0.0052), (0.010, 0.0052)], ec, fl_n, MAT_HARDWARE, nseg=18, cap0=True, cap1=True)
            add_lathe(bm, [(0.0040, 0.0048), (0.0040, 0.0055)], ec, fl_n, MAT_SOOT, nseg=12, cap1=True, smooth=False)
        pc = fl_c + u_ax * py + fl_n * 0.0054
        old_fp = set(bm.faces)
        nseg = 24
        r0, r1 = [], []
        for k in range(nseg):
            a = TAU * k / nseg
            du, dv = 0.022 * math.cos(a), 0.014 * math.sin(a)
            r0.append(bm.verts.new(pc + u_ax * du + v_ax * dv))
            r1.append(bm.verts.new(pc - fl_n * 0.009 + u_ax * (du * 0.9) + v_ax * (dv * 0.9)))
        for k in range(nseg):
            kn = (k + 1) % nseg
            bm.faces.new((r0[k], r0[kn], r1[kn], r1[k]))
        bm.faces.new(list(reversed(r1)))
        _tag_faces(bm, old_fp, MAT_SOOT, smooth=False)
        add_weld(bm, fl_c + u_ax * py - fl_n * 0.0056, fl_n, P["PRIM_R"] + 0.0005, bead_r=0.0026)

    # Cylindrical Catalytic Converter Barrel
    cat_x = side * P["CAT_X"]
    cat_y0, cat_y1, cat_z, cat_r = P["CAT_Y0"], P["CAT_Y1"], P["CAT_Z"], P["CAT_R"]
    cat_len = cat_y0 - cat_y1
    cat_ax = V((0.0, -1.0, 0.0))
    cat_origin = V((cat_x, cat_y0, cat_z))

    cat_prof = [
        (0.035, -0.026),
        (0.037, -0.006),
        (cat_r * 0.94, 0.022),
        (cat_r, 0.034),
        (cat_r, cat_len - 0.034),
        (cat_r * 0.94, cat_len - 0.022),
        (P["PIPE_R"] + 0.002, cat_len),
        (P["PIPE_R"], cat_len + 0.014),
    ]
    add_lathe(bm, cat_prof, cat_origin, cat_ax, MAT_HEATTINT, nseg=44, cap0=True, cap1=False)
    for t, r in ((-0.022, 0.0355), (0.034, cat_r + 0.0008), (cat_len - 0.034, cat_r + 0.0008), (cat_len + 0.002, P["PIPE_R"] + 0.001)):
        add_weld(bm, cat_origin + cat_ax * t, cat_ax, r, bead_r=0.0030)

    # Pre-cat & Post-cat O2 sensor bungs (canted outboard cleanly clear of valve covers!)
    o2_top_dir = V((side * 0.72, 0.0, 0.70)).normalized()
    o2_top_c = cat_origin + cat_ax * (cat_len * 0.45) + o2_top_dir * (cat_r - 0.002)
    add_lathe(bm, [(0.0105, 0.0), (0.0105, 0.011), (0.0080, 0.012), (0.0080, 0.022)], o2_top_c, o2_top_dir, MAT_HARDWARE, nseg=6, cap1=True, smooth=False)
    add_lathe(bm, [(0.0055, 0.022), (0.0055, 0.032)], o2_top_c, o2_top_dir, MAT_SOOT, nseg=16, cap1=True)

    o2_out_dir = V((side * 0.85, -0.25, -0.45)).normalized()
    o2_out_c = cat_origin + cat_ax * (cat_len - 0.014) + o2_out_dir * (cat_r * 0.72)
    add_lathe(bm, [(0.0095, 0.0), (0.0095, 0.012), (0.0072, 0.014), (0.0072, 0.024)], o2_out_c, o2_out_dir, MAT_HARDWARE, nseg=6, cap1=True, smooth=False)

    # 3 Swept Primary Header Runners dropping cleanly from MA1.03 exhaust ports into 3-into-1 collector!
    coll_entry = cat_origin - cat_ax * 0.024
    coll_slots = [
        V((-side * 0.015, 0.0, -0.013)),
        V((side * 0.016, 0.0, -0.011)),
        V((0.0, 0.0, 0.016)),
    ]

    p0_0 = fl_c + u_ax * port_ys[0] - fl_n * 0.004
    pts_r0 = [
        p0_0,
        p0_0 - fl_n * 0.034,
        V((side * 0.255, p0_0.y + 0.012, 0.192)),
        V((side * 0.338, p0_0.y + 0.032, 0.174)),
        V((side * 0.382, cat_y0 + 0.042, 0.178)),
        coll_entry + coll_slots[0] + V((0, 0.014, 0)),
        coll_entry + coll_slots[0] - V((0, 0.016, 0)),
    ]

    p0_1 = fl_c + u_ax * port_ys[1] - fl_n * 0.004
    pts_r1 = [
        p0_1,
        p0_1 - fl_n * 0.034,
        V((side * 0.270, p0_1.y - 0.018, 0.196)),
        V((side * 0.358, p0_1.y - 0.046, 0.178)),
        V((side * 0.408, cat_y0 + 0.042, 0.182)),
        coll_entry + coll_slots[1] + V((0, 0.014, 0)),
        coll_entry + coll_slots[1] - V((0, 0.016, 0)),
    ]

    p0_2 = fl_c + u_ax * port_ys[2] - fl_n * 0.004
    pts_r2 = [
        p0_2,
        p0_2 - fl_n * 0.032,
        V((side * 0.265, p0_2.y - 0.042, 0.206)),
        V((side * 0.358, p0_2.y - 0.112, 0.209)),
        V((side * 0.402, cat_y0 + 0.042, 0.209)),
        coll_entry + coll_slots[2] + V((0, 0.014, 0)),
        coll_entry + coll_slots[2] - V((0, 0.016, 0)),
    ]

    for r_idx, rpts in enumerate((pts_r0, pts_r1, pts_r2)):
        add_tube(bm, rpts, P["PRIM_R"], mat_idx=MAT_HEATTINT, spline=True, nseg=24)
        add_weld(bm, coll_entry + coll_slots[r_idx] + V((0, 0.010, 0)), cat_ax, P["PRIM_R"] + 0.0006, bead_r=0.0026)

    # Single clean Cat Outlet 3-Bolt Triangular Flange (mates directly to Center Pre-Muffler front curved inlet!)
    fl_pos = V((cat_x, P["CAT_FL_Y"], cat_z + 0.006))
    add_tube(bm, [V((cat_x, cat_y1 + 0.006, cat_z)), fl_pos + V((0, 0.004, 0))], P["PIPE_R"], mat_idx=MAT_HEATTINT, nseg=28)
    add_three_bolt_flange(bm, fl_pos, cat_ax, P["PIPE_R"], rot_phase=0.52, side=side)

    return finalize_subassembly(f"Header_Cat_{tag}", bm, mats, sharp_deg=42.0)


def build_side_muffler_v7(side: float, mats):
    """Non-PSE Vertical Ribbed Side Muffler (991.111.421.03 Left / 991.111.422.03 Right):
    EXACT 2-pipe 1-way series topology (redline_smL_01 / pelican_bumper_off_R34 / Stage 2 7-view):
      1) UPPER-REAR INLET PIPE: enters side muffler from Center Pre-Muffler rear outlet via short Corrugated Flex Bellows!
      2) LOWER-REAR OUTLET PIPE: exits lower rear of side muffler cleanly UNDERNEATH the bellows & sweeps directly
         rearward into the TRUE-QUAD Y-Split Tailpipe clamp (ZERO return pipe to center muffler!)
    """
    tag = "Right" if side > 0 else "Left"
    bm = bmesh.new()

    hx, hy, hz = P["SM_HX"], P["SM_HY"], P["SM_HZ"]
    sm_r = P["SM_R"]
    sm_origin = V((side * P["SM_X"], P["SM_Y"], P["SM_Z"]))
    rot_sm = (
        Matrix.Rotation(math.radians(side * P["SM_YAW_DEG"]), 4, "Z")
        @ Matrix.Rotation(math.radians(-side * P["SM_ROLL_DEG"]), 4, "Y")
    )
    m_sm = Matrix.Translation(sm_origin) @ rot_sm

    # Vertical stamped ribbed clamshell body
    old_v, old_f = set(bm.verts), set(bm.faces)
    inner = rounded_box_bm(bm, hx, hy, hz, sm_r, cuts=64)
    ribs_y = [-0.064, -0.044, 0.044, 0.064]
    seam_verts = set()
    for v in bm.verts:
        if v in old_v:
            continue
        p = v.co.copy()
        n = box_normal(p, inner)
        disp = 0.0
        if abs(n.x) > 0.3:
            fy = max(0.0, 1.0 - (p.y / hy) ** 2)
            fz = max(0.0, 1.0 - (p.z / hz) ** 2)
            disp += 0.0042 * fy * fz * abs(n.x)
        if abs(n.y) < 0.65:
            for ry in ribs_y:
                disp += 0.0036 * math.exp(-((p.y - ry) / 0.0040) ** 2)
        if abs(n.x) < 0.35:
            disp += 0.0072 * math.exp(-((p.x - 0.0) / 0.0030) ** 2)
            if abs(p.x) < 0.0052:
                seam_verts.add(v)
        v.co = p + n * disp

    new_v = [v for v in bm.verts if v not in old_v]
    bmesh.ops.transform(bm, matrix=m_sm, verts=new_v)
    for f in bm.faces:
        if f not in old_f:
            f.smooth = True
            f.material_index = MAT_WELD if sum(1 for vv in f.verts if vv in seam_verts) >= 3 else MAT_SHELL

    # Stamped rear & front OEM mounting bracket ears (991.111.471.03 / redline_smL_01!)
    brk_c = m_sm @ V((-side * 0.014, -hy - 0.010, 0.022))
    add_rbox(bm, 0.020, 0.018, 0.038, 0.003, Matrix.Translation(brk_c) @ rot_sm, MAT_HARDWARE, cuts=3)
    add_lathe(bm, [(0.011, -0.030), (0.011, 0.030)],
              brk_c - (rot_sm.to_3x3() @ V((0, 0.005, 0))), rot_sm.to_3x3() @ V((0, 0, 1)),
              MAT_RUBBER, nseg=20, cap0=True, cap1=True)
    add_hexbolt(bm, brk_c + V((0, -0.005, 0.034)), (0, 0, -1), size=0.0050, head_h=0.005, shank=0.066)

    # Front inboard C-bracket ear (visible in 00_hero & 01_rear!)
    fbrk_c = m_sm @ V((-side * (hx + 0.008), 0.018, -0.012))
    add_rbox(bm, 0.014, 0.024, 0.034, 0.003, Matrix.Translation(fbrk_c) @ rot_sm, MAT_HARDWARE, cuts=3)

    pr = P["PIPE_R"]
    # -------------------------------------------------------------------------
    # PIPE 1 (UPPER-REAR INLET WITH IN-LINE SHORT CORRUGATED FLEX BELLOWS):
    # Mates into Center Pre-Muffler rear dual-bolt sleeve clamp (CLAMP_X=0.328) -> Flex Bellows (BEL_X=0.445)
    # -> Sweeps cleanly 90 deg forward into Side Muffler upper-rear port!
    # -------------------------------------------------------------------------
    port_up = m_sm @ V((0.0, -hy + 0.016, 0.002))
    port_up_exit = m_sm @ V((0.0, -hy - 0.004, 0.002))
    ry_p = P["REAR_PIPE_Y"]
    rz_p = P["REAR_PIPE_Z"]
    bel_c = V((side * P["BEL_X"], ry_p, rz_p))
    bel_ax = V((-side, 0.0, 0.0))
    bel_half = P["BEL_LEN"] * 0.5 + 0.006

    up_pts = [
        port_up,
        port_up_exit,
        V((side * 0.618, ry_p + 0.022, rz_p - 0.004)),
        V((side * 0.576, ry_p + 0.002, rz_p)),
        V((side * (P["BEL_X"] + bel_half + 0.034), ry_p, rz_p)),
        bel_c - bel_ax * bel_half,
    ]
    add_tube(bm, up_pts, pr, mat_idx=MAT_STAINLESS, spline=True, nseg=28)
    add_weld(bm, port_up_exit, rot_sm.to_3x3() @ V((0, -1, 0)), pr + 0.001, bead_r=0.0034)

    add_flex_bellows(bm, bel_c, bel_ax, pr, length=P["BEL_LEN"], n_waves=P["BEL_N"])

    # Straight stub from inboard end of bellows into Center Pre-Muffler clamping sleeve (CLAMP_X)
    add_tube(
        bm,
        [
            bel_c + bel_ax * bel_half,
            V((side * (P["CLAMP_X"] - 0.010), ry_p, rz_p)),
        ],
        pr,
        mat_idx=MAT_STAINLESS,
        spline=False,
        nseg=28,
    )

    # -------------------------------------------------------------------------
    # PIPE 2 (LOWER-REAR OUTLET -> DIRECTLY REARWARD TO TRUE-QUAD Y-SPLITTER!):
    # Exits Side Muffler lower-rear port (Y~0.236, 76 mm BELOW upper bellows pipe!) -> sweeps cleanly UNDERNEATH
    # the upper pipe & curves straight rearward to YSPLIT_Y=-2.054, |X|=0.455, Y=0.285!
    # ZERO contact with upper bellows pipe (center-to-center >= 68 mm everywhere)!
    # -------------------------------------------------------------------------
    port_lo = m_sm @ V((-side * 0.006, -hy + 0.016, -0.066))
    port_lo_exit = m_sm @ V((-side * 0.006, -hy - 0.004, -0.066))
    mid_tip_x = 0.5 * (P["TIP_IN_X"] + P["TIP_OUT_X"])   # 0.455 m (exact centerline of quad Y-splitter!)
    lo_pts = [
        port_lo,
        port_lo_exit,
        V((side * 0.592, -1.980, 0.234)),
        V((side * 0.525, -2.012, 0.246)),
        V((side * (mid_tip_x + 0.014), -2.032, 0.276)),
        V((side * mid_tip_x, -2.044, P["TIP_Z"])),
        V((side * mid_tip_x, P["YSPLIT_Y"] - 0.006, P["TIP_Z"])),
    ]
    add_tube(bm, lo_pts, pr, mat_idx=MAT_STAINLESS, spline=True, nseg=28)
    add_weld(bm, port_lo_exit, rot_sm.to_3x3() @ V((0, -1, 0)), pr + 0.001, bead_r=0.0032)

    return finalize_subassembly(f"Side_Muffler_{tag}", bm, mats, sharp_deg=48.0)


def build_tailpipes_v7(side: float, mats):
    """TRUE-QUAD Y-Split Chrome Tailpipes (991.111.983.01 / SKU991TIPS — NON-PSE!):
    - Single-bolt stainless clamp (#27) slips directly onto Side Muffler lower outlet stub at (mid_x, YSPLIT_Y, TIP_Z)
    - Crisp symmetric sculpted Y-splitter splits flow evenly into BOTH full-length staggered double-walled chrome tips!
    - ALL 4 TIPS GENUINELY PLUMBED (真四出), locked millimeter-exact to carrera-s-991-1.glb Object_18!
    """
    tag = "Right" if side > 0 else "Left"
    bm = bmesh.new()

    pr = P["PIPE_R"] - 0.0005
    tip_r = P["TIP_R"]
    tip_len = P["TIP_LEN"]
    tz = P["TIP_Z"]
    in_x = side * P["TIP_IN_X"]
    out_x = side * P["TIP_OUT_X"]
    mid_x = 0.5 * (in_x + out_x)          # +-0.455 m
    in_y = P["TIP_IN_Y"]                  # -2.203 (slash lip at -2.214)
    out_y = P["TIP_OUT_Y"]                # -2.178 (slash lip at -2.189)
    in_neck_y = in_y + tip_len            # -2.089
    out_neck_y = out_y + tip_len          # -2.064
    ys_y = P["YSPLIT_Y"]                  # -2.054

    # Single-inlet slip collar + OEM single-bolt pinch clamp (#27) gripping Side Muffler outlet stub!
    add_tube(
        bm,
        [V((mid_x, ys_y + 0.008, tz)), V((mid_x, ys_y - 0.018, tz))],
        pr + 0.0012,
        mat_idx=MAT_STAINLESS,
        spline=False,
        nseg=28,
    )
    _add_single_bolt_clamp(bm, (mid_x, ys_y + 0.002, tz), (0, -1, 0), pr + 0.0012, lug_dir=(0, 0, -1))

    # Crisp symmetric sculpted Y-splitter feeding BOTH Inner & Outer chrome barrels!
    in_branch = [
        V((mid_x, ys_y - 0.006, tz)),
        V((mid_x - side * 0.022, ys_y - 0.020, tz)),
        V((in_x, in_neck_y + 0.008, tz)),
        V((in_x, in_neck_y - 0.018, tz)),
    ]
    out_branch = [
        V((mid_x, ys_y - 0.006, tz)),
        V((mid_x + side * 0.024, ys_y - 0.014, tz)),
        V((out_x, out_neck_y + 0.010, tz)),
        V((out_x, out_neck_y - 0.018, tz)),
    ]
    add_tube(bm, in_branch, pr * 0.96, mat_idx=MAT_STAINLESS, spline=True, nseg=28)
    add_tube(bm, out_branch, pr * 0.96, mat_idx=MAT_STAINLESS, spline=True, nseg=28)
    # TIG weld beads where Y-branches enter the twin mirror-chrome barrels
    add_weld(bm, (in_x, in_neck_y - 0.004, tz), (0, -1, 0), pr * 0.98, bead_r=0.0028)
    add_weld(bm, (out_x, out_neck_y - 0.004, tz), (0, -1, 0), pr * 0.98, bead_r=0.0028)

    # Twin FULL-LENGTH (114 mm) staggered 16-deg slash-cut double-walled mirror-chrome barrels (991.111.983.01)!
    _add_slash_chrome_tip(bm, V((in_x, in_y, tz)), V((0.0, -1.0, 0.0)), tip_r, tip_len, P["TIP_SLASH_DEG"])
    _add_slash_chrome_tip(bm, V((out_x, out_y, tz)), V((side * 0.015, -1.0, 0.0)), tip_r, tip_len, P["TIP_SLASH_DEG"])

    # Stainless tie-bridge strap welded between the two chrome barrels (seen in oem_99111198301_02 & rennlist_quad_01!)
    bridge_y = 0.5 * (in_neck_y + out_neck_y) - 0.022
    add_rbox(bm, abs(out_x - in_x) * 0.34, 0.014, 0.0045, 0.0018,
             Matrix.Translation(V((mid_x, bridge_y, tz))), MAT_STAINLESS, cuts=3)

    return finalize_subassembly(f"Tailpipes_Quad_{tag}", bm, mats, sharp_deg=44.0)


def build_exhaust_v7():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    proc_mats = v4.build_procedural_materials()
    objs = [
        build_center_premuffler_v7(proc_mats),
        build_header_cat_v7(-1.0, proc_mats),
        build_header_cat_v7(+1.0, proc_mats),
        build_side_muffler_v7(-1.0, proc_mats),
        build_side_muffler_v7(+1.0, proc_mats),
        build_tailpipes_v7(-1.0, proc_mats),
        build_tailpipes_v7(+1.0, proc_mats),
    ]
    # Pure RIGID 180-deg Z-rotation into exact FlatSix Blender Car Space (scale = 1:1:1, ZERO squashing!)
    rot_z180 = Matrix.Rotation(math.pi, 4, "Z")
    for o in objs:
        o.matrix_world = rot_z180 @ o.matrix_world
    bpy.context.view_layer.update()
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    return objs, proc_mats


def check_internal_non_mating_clashes(objs):
    """Verify ZERO unintentional pipe-to-pipe collisions across non-mating exhaust sub-assemblies!"""
    deps = bpy.context.evaluated_depsgraph_get()
    bvhs = {}
    for o in objs:
        eo = o.evaluated_get(deps)
        me = eo.to_mesh()
        me.calc_loop_triangles()
        mw = np.array(o.matrix_world, dtype=np.float32)
        co = np.empty(len(me.vertices) * 3, dtype=np.float32)
        me.vertices.foreach_get("co", co)
        v = co.reshape(-1, 3) @ mw[:3, :3].T + mw[:3, 3]
        ti = np.empty(len(me.loop_triangles) * 3, dtype=np.int32)
        me.loop_triangles.foreach_get("vertices", ti)
        t = ti.reshape(-1, 3)
        bvhs[o.name] = BVHTree.FromPolygons([tuple(x) for x in v], [tuple(x) for x in t])
        eo.to_mesh_clear()

    # In true 1-way series non-PSE exhaust, ONLY adjacent pairs in chain mate:
    #   Header_Cat <-> Center_PreMuffler <-> Side_Muffler <-> Tailpipes_Quad
    # Non-adjacent pairs MUST have 0 overlap!
    non_mating = [
        ("Header_Cat_Left", "Side_Muffler_Left"),
        ("Header_Cat_Left", "Tailpipes_Quad_Left"),
        ("Center_PreMuffler", "Tailpipes_Quad_Left"),
        ("Header_Cat_Right", "Side_Muffler_Right"),
        ("Header_Cat_Right", "Tailpipes_Quad_Right"),
        ("Center_PreMuffler", "Tailpipes_Quad_Right"),
    ]
    clashes = []
    for a, b in non_mating:
        pairs = bvhs[a].overlap(bvhs[b])
        if pairs:
            clashes.append((a, b, len(pairs)))
    return clashes


def get_exhaust_fit_specs(fast: bool = False, prev_fit_json: Path = None):
    specs = build_7view_fit_specs(
        REFS_DIR,
        hero_az_grid=list(range(-160, -100, 10)) if not fast else [-140, -130, -120],
        hero_el_grid=(18, 24, 30) if not fast else (22, 26, 30),
    )
    # 01_ref_rear in Stage 2 has slight ~10-15 deg elevation; allow clean el sweep on rear/front
    specs["rear"]["el"] = (0, 6, 12, 16) if not fast else (4, 8, 12, 15)
    specs["front"]["el"] = (-4, 0, 4, 8) if not fast else (-2, 0, 4)
    if fast and prev_fit_json and prev_fit_json.exists():
        prev = json.loads(prev_fit_json.read_text(encoding="utf-8"))
        for vn, sp in specs.items():
            rec = prev.get(vn)
            if not rec:
                continue
            az0, el0, ln0, rl0 = rec.get("az", 0), rec.get("el", 0), rec.get("lens", 110), rec.get("roll", 0)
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
    t0 = time.time()
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else ["audit"]
    mode = argv[0].lower()
    round_num = int(argv[1]) if len(argv) > 1 and argv[1].isdigit() else 1

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    objs, proc_mats = build_exhaust_v7()

    rep = audit_assembly(objs, out_dir=str(OUT_DIR), gap_tol=0.008, symmetry_axis="X")
    clashes = check_internal_non_mating_clashes(objs)
    print(
        f"AUDIT_V7 passed={rep['passed']} meshes={rep['meshes']} tris={rep['triangles']} "
        f"floating={len(rep['floating_groups'])} inv={len(rep['inverted_normals'])} "
        f"nm={len(rep.get('non_manifold', []))} sym_mm={rep['symmetry']['bbox_center_offset_mm']} "
        f"internal_non_mating_clashes={len(clashes)}"
    )
    for c in clashes:
        print("  INTERNAL_CLASH:", c)

    if mode == "audit":
        for o in objs:
            co = np.empty(len(o.data.vertices) * 3, dtype=np.float64)
            o.data.vertices.foreach_get("co", co)
            co = co.reshape(-1, 3)
            print(f"  {o.name:22s} | X=[{co[:,0].min():+.4f},{co[:,0].max():+.4f}] Y=[{co[:,2].min():+.4f},{co[:,2].max():+.4f}] Z=[{-co[:,1].max():+.4f},{-co[:,1].min():+.4f}]")
        return

    if mode in ("fit", "fitfast"):
        round_dir = OUT_DIR / f"round_{round_num}"
        round_dir.mkdir(parents=True, exist_ok=True)
        prev_json = OUT_DIR / f"round_{round_num - 1}" / "camera_fit.json" if round_num > 1 else None
        specs = get_exhaust_fit_specs(fast=(mode == "fitfast"), prev_fit_json=prev_json)
        verts = gather_verts(objs)
        stage = setup_stage(float(verts[:, 2].min()))
        fit_views(stage, verts, specs, str(round_dir), fast=(mode == "fitfast"), with_edges=True, top_k=2 if mode == "fit" else 1)
        compose_round_sheet(SLUG, f"Round {round_num}", round_dir, OUT_DIR / f"00_round_{round_num}_progress_sheet.jpg")
        return

    if mode in ("fast", "bake", "all"):
        if mode in ("bake", "all"):
            with gpu_lock():
                v4.TEX_DIR.mkdir(parents=True, exist_ok=True)
                v4.unwrap_shared_atlas(objs, margin=0.004)
                _, bake_sec = v4.bake_and_assign_pbr_atlas(objs, proc_mats)
                print(f"BAKED_V7_2K_PBR sec={bake_sec:.2f}")

                bpy.ops.file.pack_all()
                bpy.ops.wm.save_as_mainfile(filepath=str(EXPORT_BLEND))
                bpy.ops.object.select_all(action="DESELECT")
                for o in objs:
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

                if mode == "all":
                    fit_dir = OUT_DIR / f"round_{round_num}"
                    if not (fit_dir / "camera_fit.json").exists():
                        cands = sorted(OUT_DIR.glob("round_*"), key=lambda p: int(p.name.split("_")[-1]) if p.name.split("_")[-1].isdigit() else 0)
                        fit_dir = cands[-1] if cands else (OUT_DIR / "round_1")
                    studio_dir = OUT_DIR / "final_studio_7views"
                    studio_dir.mkdir(parents=True, exist_ok=True)
                    verts = gather_verts(objs)
                    setup_cycles(96, res=(960, 720))
                    stage = setup_stage(float(verts[:, 2].min()), hdri_strength=0.68)
                    views = load_fitted_views(str(fit_dir), {}, margin=0.05, add_missing=True)
                    for vn, (d, kw) in views.items():
                        render_view(stage, verts, d, str(studio_dir / f"studio_{vn}.png"), nogrid=True, **kw)
                    compose_final_studio_sheet(
                        SLUG, REFS_DIR, studio_dir, fit_dir / "camera_fit.json",
                        OUT_DIR / "00_FINAL_7view_Ref_vs_Cycles2K.jpg",
                    )
        else:
            bpy.ops.wm.save_as_mainfile(filepath=str(EXPORT_BLEND))
            bpy.ops.object.select_all(action="DESELECT")
            for o in objs:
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
        sz = EXPORT_GLB.stat().st_size / (1024 * 1024)
        print(f"EXPORTED_V7 {EXPORT_GLB} ({sz:.2f} MB) elapsed={time.time() - t0:.2f}s")
        return

    raise ValueError(f"Unknown mode: {mode}")


if __name__ == "__main__":
    main()
