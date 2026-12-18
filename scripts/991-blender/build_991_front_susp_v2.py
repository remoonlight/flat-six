# -*- coding: utf-8 -*-
"""Build 2012 Porsche 911 Carrera S (991.1, RWD) Front Axle Subframe, EPS Steering Rack,
Forged Wishbones, Anti-Roll Bar, Cast Uprights & PASM McPherson Coilover Struts (v2 Ref-Fit).

3 FlatSix-selectable objects in exact 991.1 Car Space (`cp(x, y_up, z_fwd)`):
  - Front_Subframe_Steering  (cast H-frame w/ X-brace & trailing legs, EPS rack/motor/column, sway bar)
  - Front_Suspension_Left    (+X side: forged wishbone, upright + 5-lug hub, PASM coilover, drop link)
  - Front_Suspension_Right   (-X side: forged wishbone, upright + 5-lug hub, PASM coilover, drop link)

CLI usage:
  blender -b --factory-startup --python build_991_front_susp_v2.py -- <mode> [round_num]
  modes: audit | fit | fitfast | all
"""
import json
import math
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
    FRONT_AXLE_Z,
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
    STAGE2_ROOT,
    STAGE3_ROOT,
    TAU,
    V,
    add_bellows_c,
    add_bolt_c,
    add_coil_spring,
    add_cyl,
    add_lathe_c,
    add_rbox,
    add_tube_c,
    audit_assembly,
    bake_export_and_render_7views,
    build_7view_fit_specs,
    build_oem_materials,
    catmull,
    cd,
    cmat,
    compose_round_sheet,
    cp,
    fillet,
    finalize_part,
    fit_views,
    frame_matrix,
    gather_verts,
    perp,
    setup_stage,
    sweep_bm,
)

SLUG = "04a_front_suspension"
REFS_DIR = STAGE2_ROOT / SLUG / "refs"
OUT_DIR = STAGE3_ROOT / SLUG
EXPORT_GLB = BENCH_DIR / "front-susp-991-v2.glb"
EXPORT_BLEND = BENCH_DIR / "front-susp-991-v2.blend"

# =============================================================================
# PARAMETRIC DIMENSIONS (991.1 Car Space metres: +X=Left, +Y=Up, +Z=Front)
# Anchor: hub center at (X=+-0.745, Y=0.340, Z=1.239), NO brake discs/calipers.
# Ref orientation verified across all 7 views:
#   - Steering column input pinion is on -X side (Car Right in +X=Left frame)
#   - Electric servo motor & belt-drive housing are on +X side
# =============================================================================
P = {
    # Hard mating anchors (from stage3_common.py)
    "axle_z": FRONT_AXLE_Z,      # 1.239
    "hub_y": HUB_Y,              # 0.340
    "hub_x": 0.738,              # hub center X (outer flange face ~0.745, pilot cap ~0.755 -> W=1.51m)
    "hub_flange_r": 0.085,       # 5x130mm PCD machined hub flange outer radius
    "hub_flange_t": 0.015,

    # Subframe H-frame & X-brace cradle (bolted cleanly underneath BIW front side members Y>=0.215!)
    "sf_y": 0.172,               # central cast subframe mid-plane height (clears BIW front rails!)
    "sf_thick_y": 0.036,         # central cast subframe vertical thickness
    "sf_front_z": 1.540,         # front transverse beam centerline Z
    "sf_front_ear_z": 1.610,     # front sway-bar mount ear tip Z
    "sf_rear_bridge_z": 1.180,   # rear arched transverse bridge center Z
    "sf_rail_x": 0.362,          # side rail outer centerline X
    "sf_front_bsh_x": 0.168,     # front subframe elastomer mount boss X
    "sf_front_bsh_z": 1.500,     # front subframe elastomer mount boss Z

    # Rearward trailing legs (terminate cleanly at BIW front torque-box Z=0.865, zero footwell intrusion!)
    "leg_z_start": 1.140,        # start of trailing leg behind rear wishbone pocket
    "leg_z_end": 0.865,          # rear body-mount bushing center Z (meets BIW torque-box cleanly!)
    "leg_x_start": 0.382,        # leg centerline X at front
    "leg_x_end": 0.425,          # leg centerline X at rear (aligns with BIW front side member!)
    "leg_y_start": 0.172,
    "leg_y_end": 0.184,          # strictly beneath BIW side member Y>=0.215!
    "leg_w_start": 0.116,
    "leg_w_end": 0.056,
    "leg_h_start": 0.054,
    "leg_h_end": 0.032,

    # EPS Steering Rack & Pinion (99134700555) — cleanly beneath 64L fuel tank & frunk floor!
    "rack_z": 1.326,
    "rack_y": 0.238,
    "rack_half_len": 0.254,
    "rack_r": 0.024,
    "boot_x0": 0.250,
    "boot_x1": 0.392,
    "boot_r_in": 0.032,
    "boot_r_out": 0.017,

    # Servo motor (+X side, tucked behind rack) & ECU box
    "motor_z": 1.230,
    "motor_y": 0.244,
    "motor_x0": 0.024,
    "motor_x1": 0.194,
    "motor_r": 0.044,
    "ecu_x0": -0.038,
    "ecu_x1": 0.030,
    "belt_x0": 0.158,
    "belt_x1": 0.244,
    "belt_r": 0.042,

    # Pinion tower & angled steering column input stub (strictly beneath 64L fuel tank y_floor=0.328!)
    "pinion_x": -0.184,
    "pinion_top_x": -0.206,
    "pinion_top_y": 0.304,
    "pinion_top_z": 1.292,

    # Front Anti-Roll Bar (sway bar, cleanly below BIW front side members!)
    "arb_r": 0.0145,
    "arb_clamp_x": 0.302,
    "arb_front_z": 1.560,
    "arb_mid_y": 0.205,
    "arb_clamp_y": 0.214,
    "arb_end_x": 0.468,
    "arb_end_y": 0.220,
    "arb_end_z": 1.394,

    # Lower Wishbone (forged aluminum A-arm w/ open center window)
    "wb_front_x": 0.362,
    "wb_front_y": 0.184,         # prominent low front horizontal bushing eye
    "wb_front_z": 1.500,
    "wb_rear_x": 0.362,
    "wb_rear_y": 0.188,
    "wb_rear_z": 1.120,
    "wb_bj_x": 0.658,
    "wb_bj_y": 0.172,            # lower ball joint cup bottom ~0.138m
    "wb_bj_z": 1.239,

    # Front Upright / Steering Knuckle
    "up_x": 0.668,               # upright main casting body X
    "steer_arm_x": 0.624,        # outer tie-rod ball joint X
    "steer_arm_y": 0.276,        # outer tie-rod ball joint Y
    "steer_arm_z": 1.358,        # outer tie-rod ball joint Z (front-steer)

    # PASM McPherson Coilover Strut (snapped directly into hollow BIW strut_tower_FL/FR [+-0.555, 0.775, 1.179]!)
    "strut_bot_x": 0.578,        # pinch clamp centerline X (aligns strut coaxially inside hollow BIW tower!)
    "strut_bot_y": 0.438,        # pinch clamp centerline Y
    "strut_bot_z": 1.196,        # pinch clamp centerline Z
    "strut_top_x": 0.555,        # centered inside BIW strut_tower_FL/FR (0.555 m)!
    "strut_top_y": 0.706,        # top mount plate & studs sit strictly inside hollow BIW tower (0.747 m)!
    "strut_top_z": 1.179,        # exact 8.17 deg caster matching WM 4495TW & BIW tower!
    "damper_r": 0.020,           # silver damper tube radius
    "spring_u0": 0.38,           # lower spring perch fraction along strut axis
    "spring_u1": 0.90,           # upper spring perch fraction along strut axis
    "spring_coil_r": 0.034,      # fits cleanly inside hollow cast-Al BIW strut tower!
    "spring_wire_r": 0.0085,     # coil wire radius
    "spring_turns": 6.5,
    "top_mount_r": 0.074,        # 3-stud top mount plate radius

    # Sway bar drop link upper attachment on strut/upright
    "droplink_top_x": 0.560,
    "droplink_top_y": 0.468,
    "droplink_top_z": 1.278,
}


# =============================================================================
# CUSTOM WATERTIGHT HARD-SURFACE HELPERS
# =============================================================================
def _tag_new(bm, old_f, mat_idx: int, smooth: bool = True):
    for f in bm.faces:
        if f not in old_f:
            f.material_index = mat_idx
            f.smooth = smooth


def add_rect_loft(bm, sections, mat_idx: int = MAT_CAST_ALU, bevel_frac: float = 0.24, smooth: bool = True):
    """Loft a watertight chamfered/rounded rectangular beam along car-space sections.
    Each section is (center_car, half_w_u, half_h_v, u_dir_car, v_dir_car).
    Creates an 8-vertex octagon ring per section so edges catch crisp cast-aluminum highlights.
    """
    old_f = set(bm.faces)
    rings = []
    # 8-point beveled rectangle profile in local (u, v) normalized [-1, 1]
    b = max(0.05, min(0.45, bevel_frac))
    c = 1.0 - b
    prof = [
        (c, -1.0), (1.0, -c),
        (1.0, c), (c, 1.0),
        (-c, 1.0), (-1.0, c),
        (-1.0, -c), (-c, -1.0),
    ]
    for ctr, hw, hh, u_car, v_car in sections:
        o = cp(*ctr)
        u = cd(*u_car)
        v = cd(*v_car)
        ring = [bm.verts.new(o + u * (px * hw) + v * (py * hh)) for px, py in prof]
        rings.append(ring)

    n = len(prof)
    for i in range(len(rings) - 1):
        r0, r1 = rings[i], rings[i + 1]
        for k in range(n):
            k2 = (k + 1) % n
            bm.faces.new((r0[k], r0[k2], r1[k2], r1[k]))
    bm.faces.new(list(reversed(rings[0])))
    bm.faces.new(rings[-1])
    _tag_new(bm, old_f, mat_idx, smooth=smooth)


def add_beam_between(bm, p0_car, p1_car, hw: float, hh: float, mat_idx: int = MAT_CAST_ALU,
                     up_car=(0.0, 1.0, 0.0), hw1: float = None, hh1: float = None, bevel_frac: float = 0.26):
    """Add a single watertight chamfered cast beam between two car-space points."""
    if hw1 is None:
        hw1 = hw
    if hh1 is None:
        hh1 = hh
    d = V(p1_car) - V(p0_car)
    if d.length < 1e-5:
        return
    dn = d.normalized()
    up = V(up_car)
    if abs(dn.dot(up.normalized())) > 0.96:
        up = V((1.0, 0.0, 0.0))
    u = up.cross(dn).normalized()
    v = dn.cross(u).normalized()
    secs = [
        (p0_car, hw, hh, (u.x, u.y, u.z), (v.x, v.y, v.z)),
        (p1_car, hw1, hh1, (u.x, u.y, u.z), (v.x, v.y, v.z)),
    ]
    add_rect_loft(bm, secs, mat_idx=mat_idx, bevel_frac=bevel_frac, smooth=True)


def add_bushing_eye(bm, center_car, axis_car, length: float, r_alu: float, r_rub: float, r_bore: float,
                    mat_outer: int = MAT_CAST_ALU, nseg: int = 24):
    """Add an OEM rubber-metal chassis bushing eye with aluminum housing, dark rubber annulus,
    inner steel crush sleeve, and recessed dark bore cavity."""
    o = cp(*center_car)
    ax = cd(*axis_car)
    h = length * 0.5
    p0 = o - ax * h
    p1 = o + ax * h
    # Outer cast aluminum sleeve
    add_cyl(bm, p0, p1, r_alu, r_alu, mat_outer, nseg=nseg)
    # Slightly proud rubber elastomer bush
    add_cyl(bm, o - ax * (h * 1.08), o + ax * (h * 1.08), r_rub, r_rub, MAT_RUBBER, nseg=nseg)
    # Inner steel crush tube proud of rubber
    add_cyl(bm, o - ax * (h * 1.18), o + ax * (h * 1.18), r_bore * 1.45, r_bore * 1.45, MAT_HARDWARE, nseg=20)
    # Deep dark bolt bore cap at each end
    add_cyl(bm, o - ax * (h * 1.21), o + ax * (h * 1.21), r_bore, r_bore, MAT_CAVITY, nseg=16)


def add_curved_rib(bm, pts_car, hw: float, hh: float, mat_idx: int = MAT_CAST_ALU,
                   up_car=(0.0, 1.0, 0.0), samples_per_seg: int = 8, bevel_frac: float = 0.25):
    """Sweep a chamfered rectangular cross-section along a smooth Catmull-Rom spline in Car Space."""
    if isinstance(hw, (list, tuple)):
        hw_vals = list(hw)
    else:
        hw_vals = [hw] * len(pts_car)
    if isinstance(hh, (list, tuple)):
        hh_vals = list(hh)
    else:
        hh_vals = [hh] * len(pts_car)

    # Interpolate spline points in Car Space
    c_pts = catmull([V(p) for p in pts_car], samples_per_seg=samples_per_seg)
    n_c = len(c_pts)
    secs = []
    up = V(up_car).normalized()
    for i, pt in enumerate(c_pts):
        u_param = i / max(1, n_c - 1)
        idx_f = u_param * (len(pts_car) - 1)
        i0 = min(len(pts_car) - 1, int(math.floor(idx_f)))
        i1 = min(len(pts_car) - 1, i0 + 1)
        frac = idx_f - i0
        cur_hw = hw_vals[i0] * (1.0 - frac) + hw_vals[i1] * frac
        cur_hh = hh_vals[i0] * (1.0 - frac) + hh_vals[i1] * frac
        if i == 0:
            t = (c_pts[1] - c_pts[0]).normalized()
        elif i == n_c - 1:
            t = (c_pts[-1] - c_pts[-2]).normalized()
        else:
            t = (c_pts[i + 1] - c_pts[i - 1]).normalized()
        u_vec = up.cross(t)
        if u_vec.length < 1e-4:
            u_vec = V((1.0, 0.0, 0.0))
        else:
            u_vec.normalize()
        v_vec = t.cross(u_vec).normalized()
        secs.append(((pt.x, pt.y, pt.z), cur_hw, cur_hh, (u_vec.x, u_vec.y, u_vec.z), (v_vec.x, v_vec.y, v_vec.z)))
    add_rect_loft(bm, secs, mat_idx=mat_idx, bevel_frac=bevel_frac, smooth=True)


# =============================================================================
# OBJECT 1: FRONT SUBFRAME + EPS STEERING RACK + ANTI-ROLL BAR
# =============================================================================
def build_front_subframe_steering(mats):
    bm = bmesh.new()

    sf_y = P["sf_y"]
    sf_hy = P["sf_thick_y"] * 0.5
    fz = P["sf_front_z"]
    rbz = P["sf_rear_bridge_z"]
    rx = P["sf_rail_x"]

    # -------------------------------------------------------------------------
    # 1. CAST-ALUMINUM H-FRAME FRONT SUBFRAME (99134108116) WITH OPEN X-BRACE
    # -------------------------------------------------------------------------
    # A. Front transverse crossbeam (slightly raised vs front wishbone bushings per FRONT diff!)
    add_beam_between(bm, (-rx - 0.025, sf_y + 0.012, fz), (rx + 0.025, sf_y + 0.012, fz),
                     hw=0.032, hh=sf_hy * 0.92, mat_idx=MAT_CAST_ALU)
    # Upper & lower perimeter stiffening flanges along front beam (creates crisp edge F1!)
    add_beam_between(bm, (-rx, sf_y + 0.012 + sf_hy * 0.68, fz + 0.018), (rx, sf_y + 0.012 + sf_hy * 0.68, fz + 0.018),
                     hw=0.012, hh=0.009, mat_idx=MAT_CAST_ALU)
    add_beam_between(bm, (-rx, sf_y + 0.012 - sf_hy * 0.68, fz + 0.018), (rx, sf_y + 0.012 - sf_hy * 0.68, fz + 0.018),
                     hw=0.012, hh=0.009, mat_idx=MAT_CAST_ALU)

    # B. Rear arched transverse bridge (muscular cast U-arch sweeping smoothly into both trailing legs)
    rear_arch = [
        (-rx - 0.016, sf_y, rbz - 0.112),
        (-0.305, sf_y, rbz - 0.042),
        (-0.165, sf_y, rbz + 0.010),
        (0.0, sf_y, rbz + 0.024),
        (0.165, sf_y, rbz + 0.010),
        (0.305, sf_y, rbz - 0.042),
        (rx + 0.016, sf_y, rbz - 0.112),
    ]
    add_curved_rib(bm, rear_arch, hw=[0.056, 0.048, 0.040, 0.038, 0.040, 0.048, 0.056],
                   hh=sf_hy * 1.15, mat_idx=MAT_CAST_ALU, samples_per_seg=8)
    # Inner lip ridge on rear arch
    rear_arch_lip = [(p[0], p[1] - sf_hy * 0.72, p[2] - 0.016) for p in rear_arch]
    add_curved_rib(bm, rear_arch_lip, hw=0.014, hh=0.009, mat_idx=MAT_CAST_ALU, samples_per_seg=8)

    # C. Iconic Central X-Brace Diagonals (creates the 4 open lightening windows seen in TOP & BOTTOM!)
    x_mid_z = 0.5 * (fz + rbz) - 0.006
    for s in (-1.0, 1.0):
        # Diagonal from front corner (+s) through center to rear-opposite (-s)
        diag_pts = [
            (s * 0.245, sf_y, fz - 0.015),
            (s * 0.125, sf_y, x_mid_z + 0.068),
            (0.0, sf_y, x_mid_z),
            (-s * 0.145, sf_y, rbz + 0.034),
            (-s * 0.275, sf_y, rbz - 0.006),
        ]
        add_curved_rib(bm, diag_pts, hw=0.026, hh=sf_hy * 0.94, mat_idx=MAT_CAST_ALU, samples_per_seg=6)
        # Sculpted underside flange ribs along the X-brace
        diag_lo = [(p[0], sf_y - sf_hy * 0.74, p[2]) for p in diag_pts]
        add_curved_rib(bm, diag_lo, hw=0.011, hh=0.007, mat_idx=MAT_CAST_ALU, samples_per_seg=6)

    # Central X-junction reinforcement ring / small triangle pocket frame (visible in 06 BOTTOM)
    add_beam_between(bm, (-0.082, sf_y, rbz + 0.046), (0.082, sf_y, rbz + 0.046),
                     hw=0.016, hh=sf_hy * 0.86, mat_idx=MAT_CAST_ALU)
    add_rbox(bm, 0.042, 0.028, sf_hy * 0.94, 0.008, cmat((0.0, sf_y, x_mid_z), (1, 0, 0), (0, 1, 0)), MAT_CAST_ALU, cuts=3)
    # Four underside & top service bolt bosses flanking rear arch (seen in 05 TOP & 06 BOTTOM!)
    for bx_s in (-0.235, -0.115, 0.115, 0.235):
        bz_s = rbz + (0.012 if abs(bx_s) < 0.15 else -0.014)
        add_cyl(bm, cp(bx_s, sf_y - sf_hy * 1.15, bz_s), cp(bx_s, sf_y + sf_hy * 1.15, bz_s),
                0.015, 0.015, MAT_CAST_ALU, nseg=16)
        add_cyl(bm, cp(bx_s, sf_y - sf_hy * 1.18, bz_s), cp(bx_s, sf_y + sf_hy * 1.18, bz_s),
                0.006, 0.006, MAT_CAVITY, nseg=12)

    # Inner cradle vertical side beams closing the left & right X-windows cleanly
    for s in (-1.0, 1.0):
        add_beam_between(bm, (s * 0.285, sf_y, fz - 0.010), (s * 0.295, sf_y, rbz + 0.010),
                         hw=0.030, hh=sf_hy * 1.12, mat_idx=MAT_CAST_ALU)
        # Outer main cast longitudinal rail (connects front & rear wishbone clevis mounts)
        add_beam_between(bm, (s * rx, sf_y + 0.004, fz + 0.005), (s * (rx + 0.014), sf_y + 0.002, rbz - 0.090),
                         hw=0.048, hh=sf_hy * 1.32, mat_idx=MAT_CAST_ALU)
        # Bridge gussets between inner & outer side rail
        add_beam_between(bm, (s * 0.285, sf_y, fz - 0.035), (s * rx, sf_y, fz - 0.035),
                         hw=0.030, hh=sf_hy * 1.05, mat_idx=MAT_CAST_ALU)
        add_beam_between(bm, (s * 0.295, sf_y, rbz + 0.005), (s * (rx + 0.012), sf_y, rbz - 0.025),
                         hw=0.034, hh=sf_hy * 1.15, mat_idx=MAT_CAST_ALU)

        # Front elastomer body-mount bushing boss (clearly visible in 06 BOTTOM & 05 TOP)
        add_bushing_eye(
            bm,
            (s * P["sf_front_bsh_x"], sf_y, P["sf_front_bsh_z"]),
            (0.0, 1.0, 0.0),
            length=P["sf_thick_y"] * 1.25,
            r_alu=0.028,
            r_rub=0.019,
            r_bore=0.010,
            mat_outer=MAT_CAST_ALU,
        )
        # Gusset connecting front bushing boss to X-brace and front beam
        add_beam_between(bm, (s * P["sf_front_bsh_x"], sf_y, P["sf_front_bsh_z"]),
                         (s * 0.245, sf_y, fz - 0.015), hw=0.018, hh=sf_hy * 0.90, mat_idx=MAT_CAST_ALU)

        # Forward anti-roll bar mount ear projecting ahead of front beam
        ear_x = s * P["arb_clamp_x"]
        add_beam_between(bm, (ear_x, sf_y + 0.006, fz - 0.010), (ear_x, sf_y + 0.012, P["sf_front_ear_z"] - 0.018),
                         hw=0.028, hh=0.018, hw1=0.022, hh1=0.014, mat_idx=MAT_CAST_ALU)
        add_cyl(bm, cp(ear_x, sf_y - 0.004, P["sf_front_ear_z"] - 0.018),
                cp(ear_x, sf_y + 0.028, P["sf_front_ear_z"] - 0.018), 0.022, 0.022, MAT_CAST_ALU, nseg=20)
        add_bolt_c(bm, cp(ear_x, sf_y + 0.028, P["sf_front_ear_z"] - 0.018), cd(0, 1, 0), size=0.0065, head_h=0.006, shank=0.0)

        # Front & rear wishbone clevis forks on outer side rail (straddling wishbone bushings)
        for wz, wx in ((P["wb_front_z"], P["wb_front_x"]), (P["wb_rear_z"], P["wb_rear_x"])):
            # Front and rear vertical clevis cheeks
            for dz in (-0.044, 0.044):
                add_rbox(bm, 0.036, 0.010, 0.032, 0.004,
                         cmat((s * (wx + 0.010), sf_y - 0.006, wz + dz), (1, 0, 0), (0, 1, 0)),
                         MAT_CAST_ALU, cuts=3)
            # Top bridge over clevis
            add_rbox(bm, 0.034, 0.048, 0.012, 0.004,
                     cmat((s * (wx + 0.006), sf_y + 0.026, wz), (1, 0, 0), (0, 1, 0)),
                     MAT_CAST_ALU, cuts=3)
            # Pivot bolt head on clevis face
            add_bolt_c(bm, cp(s * (wx + 0.010), sf_y - 0.008, wz + 0.052), cd(0, 0, 1), size=0.008, head_h=0.007, shank=0.0)

        # Raised steering rack mounting tower + rubber harness clip on top of subframe
        add_rbox(bm, 0.026, 0.044, 0.034, 0.006,
                 cmat((s * 0.305, sf_y + 0.042, P["rack_z"] + 0.048), (1, 0, 0), (0, 1, 0)),
                 MAT_CAST_ALU, cuts=3)
        add_cyl(bm, cp(s * 0.305, sf_y + 0.068, P["rack_z"] + 0.068),
                cp(s * 0.305, sf_y + 0.088, P["rack_z"] + 0.068), 0.016, 0.016, MAT_CAST_ALU, nseg=18)
        # Black plastic cable/line clip towers visible on top front of subframe (00 HERO & 05 TOP!)
        add_rbox(bm, 0.013, 0.024, 0.024, 0.004,
                 cmat((s * 0.135, sf_y + 0.036, fz - 0.115), (1, 0, 0), (0, 1, 0)),
                 MAT_COMPOSITE, cuts=3)
        add_rbox(bm, 0.018, 0.010, 0.016, 0.003,
                 cmat((s * 0.135, sf_y + 0.056, fz - 0.115), (1, 0, 0), (0, 1, 0)),
                 MAT_COMPOSITE, cuts=2)
        # Square cast pocket boss behind rack (seen in 05 TOP)
        add_rbox(bm, 0.024, 0.022, 0.018, 0.003,
                 cmat((s * 0.158, sf_y + 0.024, rbz + 0.045), (1, 0, 0), (0, 1, 0)),
                 MAT_CAST_ALU, cuts=2)
        add_rbox(bm, 0.015, 0.014, 0.020, 0.002,
                 cmat((s * 0.158, sf_y + 0.028, rbz + 0.045), (1, 0, 0), (0, 1, 0)),
                 MAT_CAVITY, cuts=2)

    # -------------------------------------------------------------------------
    # 2. TWO LONG TAPERED REARWARD TRAILING LEGS (straddling fuel tank +-0.355!)
    # -------------------------------------------------------------------------
    for s in (-1.0, 1.0):
        z0 = P["leg_z_start"]
        z1 = P["leg_z_end"]
        x0 = s * P["leg_x_start"]
        x1 = s * P["leg_x_end"]
        y0 = P["leg_y_start"]
        y1 = P["leg_y_end"]
        w0 = P["leg_w_start"] * 0.5
        w1 = P["leg_w_end"] * 0.5
        h0 = P["leg_h_start"] * 0.5
        h1 = P["leg_h_end"] * 0.5

        # Build leg as twin outer & inner box-rails with top web so underside shows recessed lightening channel!
        n_seg = 6
        leg_outer_secs = []
        leg_inner_secs = []
        leg_top_secs = []
        for i in range(n_seg + 1):
            u = i / n_seg
            zz = z0 + (z1 - z0) * u
            # Gentle outward sweep clearing fuel tank cleanly
            xx = x0 + (x1 - x0) * (u ** 0.85)
            yy = y0 + (y1 - y0) * u
            hw = w0 + (w1 - w0) * u
            hh = h0 + (h1 - h0) * u
            wall = 0.012 * (1.0 - 0.25 * u)
            # Outer flange wall
            leg_outer_secs.append(((xx + s * (hw - wall), yy, zz), wall, hh, (1, 0, 0), (0, 1, 0)))
            # Inner flange wall
            leg_inner_secs.append(((xx - s * (hw - wall), yy, zz), wall, hh, (1, 0, 0), (0, 1, 0)))
            # Upper structural deck closing top of I/U-channel
            leg_top_secs.append(((xx, yy + hh * 0.48, zz), hw * 0.96, hh * 0.45, (1, 0, 0), (0, 1, 0)))

        add_rect_loft(bm, leg_outer_secs, mat_idx=MAT_CAST_ALU, bevel_frac=0.25)
        add_rect_loft(bm, leg_inner_secs, mat_idx=MAT_CAST_ALU, bevel_frac=0.25)
        add_rect_loft(bm, leg_top_secs, mat_idx=MAT_CAST_ALU, bevel_frac=0.25)

        # Cross-web ribs closing front and rear of underside lightening pocket
        for u_rib in (0.04, 0.22, 0.72, 0.94):
            zz = z0 + (z1 - z0) * u_rib
            xx = x0 + (x1 - x0) * (u_rib ** 0.85)
            yy = y0 + (y1 - y0) * u_rib
            hw = w0 + (w1 - w0) * u_rib
            hh = h0 + (h1 - h0) * u_rib
            add_rbox(bm, hw * 0.95, 0.016, hh * 0.90, 0.004,
                     cmat((xx, yy, zz), (1, 0, 0), (0, 1, 0)), MAT_CAST_ALU, cuts=2)

        # Front root blend smoothly into side rail / rear bridge
        add_beam_between(bm, (s * rx, sf_y, rbz - 0.045), (x0, y0, z0 - 0.025),
                         hw=0.046, hh=h0, mat_idx=MAT_CAST_ALU)

        # Terminal rear body-mount bushing eye (clearly visible in TOP, BOTTOM, REAR, SIDE!)
        add_bushing_eye(
            bm,
            (x1, y1, z1),
            (0.0, 1.0, 0.0),
            length=P["leg_h_end"] * 1.15,
            r_alu=0.028,
            r_rub=0.018,
            r_bore=0.009,
            mat_outer=MAT_CAST_ALU,
        )

        # Iconic side mounting bosses along each trailing leg (from 05 TOP, 06 BOTTOM, 03 LEFT!)
        # 1. Front-outer round vertical bolt boss just behind rear wishbone pocket
        u1 = 0.08
        bx1 = x0 + (x1 - x0) * (u1 ** 0.85) + s * 0.045
        bz1 = z0 + (z1 - z0) * u1
        add_beam_between(bm, (x0 + (x1 - x0) * (u1 ** 0.85), y0 + 0.004, bz1), (bx1, y0 + 0.006, bz1),
                         hw=0.022, hh=0.016, mat_idx=MAT_CAST_ALU)
        add_cyl(bm, cp(bx1, y0 - 0.012, bz1), cp(bx1, y0 + 0.026, bz1), 0.021, 0.021, MAT_CAST_ALU, nseg=20)
        add_cyl(bm, cp(bx1, y0 - 0.014, bz1), cp(bx1, y0 + 0.028, bz1), 0.009, 0.009, MAT_CAVITY, nseg=14)

        # 2. Mid-inner triangular gusset tab (visible in 05 TOP & 06 BOTTOM at v~64%!)
        u2 = 0.42
        mx2 = x0 + (x1 - x0) * (u2 ** 0.85)
        mz2 = z0 + (z1 - z0) * u2
        tab2_x = mx2 - s * 0.052
        add_beam_between(bm, (mx2 - s * 0.018, y0, mz2 + 0.042), (tab2_x, y0, mz2 - 0.008),
                         hw=0.014, hh=0.012, mat_idx=MAT_CAST_ALU)
        add_beam_between(bm, (mx2 - s * 0.018, y0, mz2 - 0.048), (tab2_x, y0, mz2 - 0.008),
                         hw=0.014, hh=0.012, mat_idx=MAT_CAST_ALU)
        add_cyl(bm, cp(tab2_x, y0 - 0.012, mz2 - 0.008), cp(tab2_x, y0 + 0.012, mz2 - 0.008), 0.016, 0.016, MAT_CAST_ALU, nseg=16)
        add_cyl(bm, cp(tab2_x, y0 - 0.013, mz2 - 0.008), cp(tab2_x, y0 + 0.013, mz2 - 0.008), 0.006, 0.006, MAT_CAVITY, nseg=12)

        # 3. Mid-top circular boss hole (visible in 05 TOP at v~77%)
        u3 = 0.68
        mx3 = x0 + (x1 - x0) * (u3 ** 0.85)
        mz3 = z0 + (z1 - z0) * u3
        add_cyl(bm, cp(mx3, y0 + 0.004, mz3), cp(mx3, y0 + 0.024, mz3), 0.019, 0.019, MAT_CAST_ALU, nseg=18)
        add_cyl(bm, cp(mx3, y0 + 0.004, mz3), cp(mx3, y0 + 0.026, mz3), 0.008, 0.008, MAT_CAVITY, nseg=14)

        # 4. Rear-outer small tab (visible in 05 TOP & 06 BOTTOM at v~84%)
        u4 = 0.80
        mx4 = x0 + (x1 - x0) * (u4 ** 0.85)
        mz4 = z0 + (z1 - z0) * u4
        tab4_x = mx4 + s * 0.042
        add_beam_between(bm, (mx4 + s * 0.012, y1, mz4), (tab4_x, y1, mz4),
                         hw=0.012, hh=0.010, mat_idx=MAT_CAST_ALU)
        add_cyl(bm, cp(tab4_x, y1 - 0.010, mz4), cp(tab4_x, y1 + 0.010, mz4), 0.014, 0.014, MAT_CAST_ALU, nseg=16)
        add_cyl(bm, cp(tab4_x, y1 - 0.011, mz4), cp(tab4_x, y1 + 0.011, mz4), 0.005, 0.005, MAT_CAVITY, nseg=12)

        # 5. Side clamp boss on outer flank of trailing leg (visible in 03 LEFT & 04 RIGHT)
        u5 = 0.48
        mx5 = x0 + (x1 - x0) * (u5 ** 0.85)
        mz5 = z0 + (z1 - z0) * u5
        hw5 = w0 + (w1 - w0) * u5
        add_rbox(bm, 0.010, 0.016, 0.026, 0.003,
                 cmat((mx5 + s * (hw5 + 0.006), y0, mz5), (1, 0, 0), (0, 1, 0)), MAT_FORGED_ALU, cuts=2)
        # Small upper loop bracket along top of trailing leg (seen in 03 LEFT at u=54%)
        u6 = 0.20
        mx6 = x0 + (x1 - x0) * (u6 ** 0.85)
        mz6 = z0 + (z1 - z0) * u6
        add_cyl(bm, cp(mx6 - 0.010, y0 + 0.032, mz6), cp(mx6 + 0.010, y0 + 0.032, mz6), 0.016, 0.016, MAT_CAST_ALU, nseg=16)
        add_cyl(bm, cp(mx6 - 0.012, y0 + 0.032, mz6), cp(mx6 + 0.012, y0 + 0.032, mz6), 0.007, 0.007, MAT_CAVITY, nseg=12)

    # -------------------------------------------------------------------------
    # 3. ELECTRIC POWER-STEERING (EPS) RACK & PINION (99134700555)
    # -------------------------------------------------------------------------
    rz = P["rack_z"]
    ry = P["rack_y"]
    rhl = P["rack_half_len"]

    # Main cast-aluminum rack housing barrel + stiffening ribs
    add_cyl(bm, cp(-rhl, ry, rz), cp(rhl, ry, rz), P["rack_r"], P["rack_r"], MAT_CAST_ALU, nseg=28)
    for dy_rib, dz_rib in ((0.022, 0.0), (0.0, 0.022), (0.0, -0.022)):
        add_beam_between(bm, (-rhl + 0.04, ry + dy_rib, rz + dz_rib), (rhl - 0.04, ry + dy_rib, rz + dz_rib),
                         hw=0.005, hh=0.005, mat_idx=MAT_CAST_ALU)

    # Rack mounting saddle brackets bolting firmly down to subframe (ensures zero floating!)
    for mx in (-0.215, 0.215):
        add_beam_between(bm, (mx, sf_y + 0.010, rz + 0.010), (mx, ry, rz),
                         hw=0.022, hh=0.020, mat_idx=MAT_CAST_ALU)
        add_cyl(bm, cp(mx, sf_y + 0.005, rz + 0.035), cp(mx, ry + 0.015, rz + 0.035), 0.016, 0.016, MAT_CAST_ALU, nseg=16)
        add_bolt_c(bm, cp(mx, ry + 0.015, rz + 0.035), cd(0, 1, 0), size=0.006, head_h=0.006, shank=0.0)

    # +X Belt-drive / Ball-nut drum housing (00 HERO, 05 TOP, 06 BOTTOM)
    bx0, bx1, br = P["belt_x0"], P["belt_x1"], P["belt_r"]
    add_cyl(bm, cp(bx0, ry, rz), cp(bx1, ry, rz), br, br * 0.94, MAT_CAST_ALU, nseg=28)
    # Collar flanges & cast ribs on belt-drive housing
    for xf in (bx0, 0.5 * (bx0 + bx1), bx1):
        add_cyl(bm, cp(xf - 0.006, ry, rz), cp(xf + 0.006, ry, rz), br * 1.12, br * 1.12, MAT_CAST_ALU, nseg=28)
    # Rear bridge neck joining belt-drive drum to offset electric servo motor
    mz = P["motor_z"]
    my = P["motor_y"]
    add_beam_between(bm, (0.5 * (bx0 + bx1), ry, rz), (P["motor_x1"] + 0.012, my, mz),
                     hw=0.036, hh=0.034, mat_idx=MAT_CAST_ALU)
    # Belt-drive rear pulley cover cap
    add_cyl(bm, cp(P["motor_x1"] - 0.005, my, mz), cp(P["motor_x1"] + 0.042, my, mz),
            P["motor_r"] * 0.84, P["motor_r"] * 0.72, MAT_CAST_ALU, nseg=24)
    # Small boss behind belt pulley (seen in 00 HERO)
    add_cyl(bm, cp(P["motor_x1"] + 0.036, my - 0.005, mz - 0.022), cp(P["motor_x1"] + 0.062, my - 0.005, mz - 0.022),
            0.018, 0.014, MAT_CAST_ALU, nseg=16)

    # Offset Electric Servo Motor cylinder (+X side, behind rack)
    mx0, mx1, mr = P["motor_x0"], P["motor_x1"], P["motor_r"]
    add_cyl(bm, cp(mx0, my, mz), cp(mx1, my, mz), mr, mr, MAT_FORGED_ALU, nseg=32)
    # Motor housing flange rings & longitudinal tie bolts
    for xf in (mx0 + 0.006, mx1 - 0.006):
        add_cyl(bm, cp(xf - 0.006, my, mz), cp(xf + 0.006, my, mz), mr * 1.09, mr * 1.09, MAT_CAST_ALU, nseg=28)
    for ang_deg in (45, 135, 225, 315):
        ang = math.radians(ang_deg)
        oy = math.sin(ang) * (mr * 1.03)
        oz = math.cos(ang) * (mr * 1.03)
        add_cyl(bm, cp(mx0, my + oy, mz + oz), cp(mx1, my + oy, mz + oz), 0.0045, 0.0045, MAT_HARDWARE, nseg=10)
    # Support foot connecting motor underside to subframe bridge
    add_beam_between(bm, (0.110, sf_y + 0.005, rbz + 0.025), (0.110, my - mr * 0.6, mz),
                     hw=0.020, hh=0.018, mat_idx=MAT_CAST_ALU)

    # Matte-Black Composite ECU Housing bolted to -X end of servo motor
    ex0, ex1 = P["ecu_x0"], P["ecu_x1"]
    ecu_cx = 0.5 * (ex0 + ex1)
    ecu_hx = 0.5 * (ex1 - ex0)
    add_rbox(bm, ecu_hx, mr * 0.98, mr * 1.02, 0.008,
             cmat((ecu_cx, my, mz), (1, 0, 0), (0, 1, 0)), MAT_COMPOSITE, cuts=4)
    # Vertical cooling fins on ECU box
    for k in range(5):
        fx = ex0 + 0.010 + k * 0.011
        add_rbox(bm, 0.0025, mr * 1.04, mr * 1.07, 0.001,
                 cmat((fx, my, mz), (1, 0, 0), (0, 1, 0)), MAT_COMPOSITE, cuts=2)
    # Twin connector sockets protruding from -X face of ECU
    for dz_c in (-0.016, 0.016):
        add_rbox(bm, 0.016, 0.013, 0.016, 0.003,
                 cmat((ex0 - 0.012, my, mz + dz_c), (1, 0, 0), (0, 1, 0)), MAT_COMPOSITE, cuts=2)

    # Twin curved power/sensor harness cables looping from ECU to pinion torque sensor (-X)
    px = P["pinion_x"]
    for dy_w, dz_w, m_w in ((0.008, 0.012, MAT_RUBBER), (-0.006, 0.016, MAT_DARK_STEEL)):
        wire_pts = [
            cp(ex0 - 0.022, my + dy_w, mz + dz_w),
            cp(ex0 - 0.055, my + dy_w + 0.004, mz + dz_w + 0.018),
            cp(0.5 * (ex0 + px), ry + 0.015 + dy_w, 0.5 * (mz + rz) - 0.010),
            cp(px + 0.030, ry + 0.030 + dy_w, rz - 0.018),
            cp(px + 0.008, ry + 0.036, rz - 0.008),
        ]
        add_tube_c(bm, wire_pts, 0.0048, mat_idx=m_w, spline=True, nseg=10)

    # -X Pinion Housing & Angled Splined Steering Column Input Stub (verified -X across ALL 7 views!)
    p_pin0 = cp(px, ry - 0.010, rz)
    p_pin_top = cp(P["pinion_top_x"], P["pinion_top_y"], P["pinion_top_z"])
    pin_dir = (p_pin_top - p_pin0).normalized()
    pin_len = (p_pin_top - p_pin0).length

    # Cast pinion lower body & forward preload nut boss (clearly visible in 00 HERO & 02 FRONT)
    add_cyl(bm, cp(px - 0.038, ry, rz), cp(px + 0.038, ry, rz), 0.032, 0.032, MAT_CAST_ALU, nseg=24)
    add_cyl(bm, cp(px, ry, rz), cp(px, ry, rz + 0.044), 0.022, 0.020, MAT_CAST_ALU, nseg=20)
    add_cyl(bm, cp(px, ry, rz + 0.042), cp(px, ry, rz + 0.048), 0.014, 0.014, MAT_HARDWARE, nseg=16)
    add_cyl(bm, cp(px, ry, rz + 0.047), cp(px, ry, rz + 0.050), 0.008, 0.008, MAT_CAVITY, nseg=12)

    # Angled cast-aluminum torque-sensor turret along pinion axis
    add_cyl(bm, p_pin0, p_pin0 + pin_dir * (pin_len * 0.34), 0.028, 0.034, MAT_CAST_ALU, nseg=26)
    add_cyl(bm, p_pin0 + pin_dir * (pin_len * 0.32), p_pin0 + pin_dir * (pin_len * 0.38), 0.038, 0.038, MAT_CAST_ALU, nseg=26)
    # Matte-black rubber dust seal collar atop turret
    add_cyl(bm, p_pin0 + pin_dir * (pin_len * 0.37), p_pin0 + pin_dir * (pin_len * 0.47), 0.034, 0.020, MAT_RUBBER, nseg=24)
    # Machined steel splined input shaft rising to tip with stepped pinch groove
    add_cyl(bm, p_pin0 + pin_dir * (pin_len * 0.45), p_pin0 + pin_dir * (pin_len * 0.86), 0.0095, 0.0090, MAT_STAINLESS, nseg=18)
    add_cyl(bm, p_pin0 + pin_dir * (pin_len * 0.85), p_pin0 + pin_dir * (pin_len * 0.91), 0.0110, 0.0110, MAT_HARDWARE, nseg=18)
    add_cyl(bm, p_pin0 + pin_dir * (pin_len * 0.90), p_pin0 + pin_dir * (pin_len * 0.95), 0.0080, 0.0080, MAT_DARK_STEEL, nseg=16)
    add_cyl(bm, p_pin0 + pin_dir * (pin_len * 0.94), p_pin_top, 0.0105, 0.0095, MAT_STAINLESS, nseg=18)

    # Twin Corrugated Black Rubber Tie-Rod Boots + Inner/Outer Tie Rods
    for s in (-1.0, 1.0):
        # Tapered bellows profile via custom lathe so inner end is wider than outer end (exact OEM shape!)
        b_p0 = cp(s * P["boot_x0"], ry, rz)
        b_p1 = cp(s * P["boot_x1"], ry, rz)
        b_ax = (b_p1 - b_p0).normalized()
        b_L = (b_p1 - b_p0).length
        n_w = 9
        steps = n_w * 8
        prof = [(P["boot_r_in"] * 0.85, 0.0)]
        for i in range(steps + 1):
            u = i / steps
            r_base = P["boot_r_in"] * (1.0 - u) + P["boot_r_out"] * u
            wave = 0.5 * (1.0 - math.cos(TAU * n_w * u))
            r_amp = (0.009 * (1.0 - 0.45 * u))
            prof.append((r_base + r_amp * (wave ** 0.75), u * b_L))
        prof.append((P["boot_r_out"] * 0.72, b_L))
        add_lathe_c(bm, prof, b_p0, b_ax, mat_idx=MAT_RUBBER, nseg=28, cap0=True, cap1=True)
        # Stainless boot retention clamps at inner and outer collars
        add_cyl(bm, b_p0 - b_ax * 0.006, b_p0 + b_ax * 0.008, P["boot_r_in"] * 0.96, P["boot_r_in"] * 0.96, MAT_STAINLESS, nseg=24)
        add_cyl(bm, b_p1 - b_ax * 0.006, b_p1 + b_ax * 0.006, P["boot_r_out"] * 0.95, P["boot_r_out"] * 0.95, MAT_STAINLESS, nseg=20)

        # Steel tie rod extending out to upright steering arm ball joint
        tr_p0 = cp(s * (P["boot_x1"] - 0.010), ry, rz)
        tr_mid = cp(s * 0.565, 0.5 * (ry + P["steer_arm_y"]), 0.5 * (rz + P["steer_arm_z"]))
        tr_p1 = cp(s * P["steer_arm_x"], P["steer_arm_y"], P["steer_arm_z"])
        add_cyl(bm, tr_p0, tr_mid, 0.0085, 0.0085, MAT_STAINLESS, nseg=16)
        # Jam nut hex at tie-rod adjuster
        add_cyl(bm, tr_mid - (tr_p1 - tr_mid).normalized() * 0.008, tr_mid + (tr_p1 - tr_mid).normalized() * 0.012,
                0.013, 0.013, MAT_HARDWARE, nseg=6)
        # Forged outer tie-rod end shank + vertical ball-joint housing
        add_cyl(bm, tr_mid, tr_p1, 0.011, 0.012, MAT_FORGED_ALU, nseg=16)
        add_cyl(bm, cp(s * P["steer_arm_x"], P["steer_arm_y"] - 0.022, P["steer_arm_z"]),
                cp(s * P["steer_arm_x"], P["steer_arm_y"] + 0.018, P["steer_arm_z"]), 0.018, 0.016, MAT_FORGED_ALU, nseg=20)
        add_cyl(bm, cp(s * P["steer_arm_x"], P["steer_arm_y"] - 0.028, P["steer_arm_z"]),
                cp(s * P["steer_arm_x"], P["steer_arm_y"] - 0.016, P["steer_arm_z"]), 0.013, 0.015, MAT_RUBBER, nseg=18)

    # -------------------------------------------------------------------------
    # 4. MATTE-BLACK TUBULAR FRONT ANTI-ROLL BAR (SWAY BAR) & CLAMP BRACKETS
    # -------------------------------------------------------------------------
    acx = P["arb_clamp_x"]
    afz = P["arb_front_z"]
    amy = P["arb_mid_y"]
    acy = P["arb_clamp_y"]
    aex, aey, aez = P["arb_end_x"], P["arb_end_y"], P["arb_end_z"]

    arb_pts = [
        cp(-aex, aey, aez),
        cp(-0.440, 0.262, afz - 0.115),
        cp(-0.372, acy - 0.008, afz - 0.015),
        cp(-acx, acy, afz),
        cp(-0.210, amy, afz),
        cp(0.0, amy - 0.005, afz + 0.004),
        cp(0.210, amy, afz),
        cp(acx, acy, afz),
        cp(0.372, acy - 0.008, afz - 0.015),
        cp(0.440, 0.262, afz - 0.115),
        cp(aex, aey, aez),
    ]
    add_tube_c(bm, arb_pts, P["arb_r"], mat_idx=MAT_COMPOSITE, spline=False, bend=0.055, nseg=20)

    for s in (-1.0, 1.0):
        # Rubber split bushing & sculpted cast-aluminum D-clamp strapping bar to front subframe ears
        add_cyl(bm, cp(s * (acx - 0.024), acy, afz), cp(s * (acx + 0.024), acy, afz),
                P["arb_r"] * 1.75, P["arb_r"] * 1.75, MAT_RUBBER, nseg=22)
        add_cyl(bm, cp(s * (acx - 0.018), acy, afz), cp(s * (acx + 0.018), acy, afz),
                P["arb_r"] * 2.15, P["arb_r"] * 2.15, MAT_CAST_ALU, nseg=22)
        # Clamp mounting foot sitting solidly on subframe ear
        add_rbox(bm, 0.024, 0.036, 0.016, 0.005,
                 cmat((s * acx, sf_y + 0.026, afz - 0.006), (1, 0, 0), (0, 1, 0)), MAT_CAST_ALU, cuts=3)
        # Flattened end eye on sway bar tip
        add_cyl(bm, cp(s * (aex - 0.012), aey, aez), cp(s * (aex + 0.012), aey, aez),
                0.016, 0.016, MAT_COMPOSITE, nseg=18)

    return finalize_part("Front_Subframe_Steering", bm, mats, sharp_deg=42.0)


# =============================================================================
# OBJECTS 2 & 3: FRONT SUSPENSION CORNER (LEFT +X / RIGHT -X)
# =============================================================================
def build_front_corner(side: float, mats):
    tag = "Left" if side > 0 else "Right"
    bm = bmesh.new()

    az = P["axle_z"]
    hy = P["hub_y"]
    hx = P["hub_x"]

    # -------------------------------------------------------------------------
    # 1. FORGED ALUMINUM LOWER WISHBONE & CASTER THRUST ARM (99134105306)
    # -------------------------------------------------------------------------
    f_bsh = (side * P["wb_front_x"], P["wb_front_y"], P["wb_front_z"])
    r_bsh = (side * P["wb_rear_x"], P["wb_rear_y"], P["wb_rear_z"])
    bj = (side * P["wb_bj_x"], P["wb_bj_y"], P["wb_bj_z"])

    # Front & rear horizontal rubber-metal wishbone bushings (nested inside subframe clevis forks)
    add_bushing_eye(bm, f_bsh, (0.0, 0.0, 1.0), length=0.076, r_alu=0.035, r_rub=0.024, r_bore=0.012, mat_outer=MAT_FORGED_ALU)
    add_bushing_eye(bm, r_bsh, (0.0, 0.0, 1.0), length=0.074, r_alu=0.032, r_rub=0.022, r_bore=0.011, mat_outer=MAT_FORGED_ALU)

    # Front curved diagonal caster/thrust blade (sweeping concave arc from front bushing -> ball joint)
    front_blade = [
        (side * (P["wb_front_x"] + 0.025), P["wb_front_y"], P["wb_front_z"] - 0.010),
        (side * 0.455, 0.200, P["wb_front_z"] - 0.082),
        (side * 0.555, 0.192, P["wb_bj_z"] + 0.072),
        (side * (P["wb_bj_x"] - 0.015), P["wb_bj_y"] + 0.004, P["wb_bj_z"] + 0.012),
    ]
    add_curved_rib(bm, front_blade, hw=[0.028, 0.025, 0.023, 0.028], hh=[0.021, 0.019, 0.018, 0.020],
                   mat_idx=MAT_FORGED_ALU, samples_per_seg=8)

    # Rear curved lateral wishbone blade (from rear bushing -> ball joint)
    rear_blade = [
        (side * (P["wb_rear_x"] + 0.022), P["wb_rear_y"], P["wb_rear_z"] + 0.010),
        (side * 0.470, 0.198, P["wb_rear_z"] + 0.068),
        (side * 0.568, 0.192, P["wb_bj_z"] - 0.036),
        (side * (P["wb_bj_x"] - 0.015), P["wb_bj_y"] + 0.004, P["wb_bj_z"] - 0.010),
    ]
    add_curved_rib(bm, rear_blade, hw=[0.028, 0.025, 0.023, 0.028], hh=[0.021, 0.019, 0.018, 0.020],
                   mat_idx=MAT_FORGED_ALU, samples_per_seg=8)

    # Internal forged cross-brace rib framing the open triangular lightening window (seen in 00 HERO & 06 BOTTOM!)
    add_beam_between(bm, (side * 0.455, 0.200, P["wb_front_z"] - 0.095), (side * 0.470, 0.198, P["wb_rear_z"] + 0.078),
                     hw=0.015, hh=0.014, mat_idx=MAT_FORGED_ALU)
    add_beam_between(bm, (side * 0.545, 0.194, P["wb_bj_z"] + 0.062), (side * 0.555, 0.192, P["wb_bj_z"] - 0.034),
                     hw=0.014, hh=0.013, mat_idx=MAT_FORGED_ALU)
    # Recessed forged web pocket plate near outer apex (gives crisp forged I-beam shadow!)
    add_beam_between(bm, (side * 0.555, 0.212, 1.248), (side * (P["wb_bj_x"] - 0.015), P["wb_bj_y"] + 0.002, P["wb_bj_z"]),
                     hw=0.024, hh=0.009, mat_idx=MAT_FORGED_ALU)

    # Outer Lower Ball-Joint Socket, Black Rubber Dust Boot & Tapered Stud
    bj_c = cp(*bj)
    add_cyl(bm, bj_c - cd(0, 1, 0) * 0.026, bj_c + cd(0, 1, 0) * 0.014, 0.025, 0.028, MAT_FORGED_ALU, nseg=24)
    # Rounded bottom cap of ball joint
    add_cyl(bm, bj_c - cd(0, 1, 0) * 0.036, bj_c - cd(0, 1, 0) * 0.024, 0.017, 0.025, MAT_FORGED_ALU, nseg=22)
    # Black rubber dust boot
    add_cyl(bm, bj_c + cd(0, 1, 0) * 0.012, bj_c + cd(0, 1, 0) * 0.038, 0.024, 0.019, MAT_RUBBER, nseg=22)
    # Ball-joint stud entering upright lower boss
    add_cyl(bm, bj_c + cd(0, 1, 0) * 0.035, bj_c + cd(0, 1, 0) * 0.072, 0.013, 0.013, MAT_HARDWARE, nseg=16)

    # -------------------------------------------------------------------------
    # 2. CAST-ALUMINUM FRONT UPRIGHT / KNUCKLE & MACHINED 5-LUG HUB (NO BRAKE DISC!)
    # -------------------------------------------------------------------------
    ux = side * P["up_x"]
    # Central wheel-bearing housing drum
    add_cyl(bm, cp(ux - side * 0.036, hy, az), cp(ux + side * 0.038, hy, az), 0.064, 0.062, MAT_CAST_ALU, nseg=32)
    # Inner bearing bore dark cap
    add_cyl(bm, cp(ux - side * 0.038, hy, az), cp(ux - side * 0.025, hy, az), 0.034, 0.034, MAT_CAVITY, nseg=24)
    # Structural knuckle core body (fuller vertical/Z silhouette matching LEFT/RIGHT!)
    add_rbox(bm, 0.034, 0.072, 0.092, 0.015,
             cmat((ux, hy + 0.006, az), (1, 0, 0), (0, 1, 0)), MAT_CAST_ALU, cuts=4)

    # Lower leg down from upright to lower ball-joint clevis
    add_beam_between(bm, (ux, hy - 0.035, az), (side * P["wb_bj_x"], P["wb_bj_y"] + 0.056, az),
                     hw=0.028, hh=0.026, hw1=0.024, hh1=0.024, mat_idx=MAT_CAST_ALU)
    add_cyl(bm, cp(side * P["wb_bj_x"], P["wb_bj_y"] + 0.038, az),
            cp(side * P["wb_bj_x"], P["wb_bj_y"] + 0.078, az), 0.026, 0.028, MAT_CAST_ALU, nseg=22)

    # Forward Steering Arm reaching to outer tie-rod ball joint (front-steer!)
    add_beam_between(bm, (ux, hy - 0.038, az + 0.020),
                     (side * P["steer_arm_x"], P["steer_arm_y"] - 0.006, P["steer_arm_z"]),
                     hw=0.018, hh=0.018, hw1=0.016, hh1=0.015, mat_idx=MAT_CAST_ALU)
    add_cyl(bm, cp(side * P["steer_arm_x"], P["steer_arm_y"] - 0.024, P["steer_arm_z"]),
            cp(side * P["steer_arm_x"], P["steer_arm_y"] + 0.010, P["steer_arm_z"]), 0.020, 0.020, MAT_CAST_ALU, nseg=18)

    # Iconic cast brake-caliper mounting ears (visible in 03 LEFT & 04 RIGHT at 10 o'clock & 2 o'clock!)
    for dz_ear, dy_ear in ((0.088, 0.048), (-0.088, 0.048), (-0.065, -0.055)):
        add_beam_between(bm, (ux, hy + dy_ear * 0.45, az + dz_ear * 0.45),
                         (ux - side * 0.008, hy + dy_ear, az + dz_ear),
                         hw=0.016, hh=0.018, hw1=0.013, hh1=0.015, mat_idx=MAT_CAST_ALU)
        add_cyl(bm, cp(ux - side * 0.024, hy + dy_ear, az + dz_ear),
                cp(ux + side * 0.008, hy + dy_ear, az + dz_ear), 0.017, 0.017, MAT_CAST_ALU, nseg=18)
        add_cyl(bm, cp(ux - side * 0.026, hy + dy_ear, az + dz_ear),
                cp(ux + side * 0.010, hy + dy_ear, az + dz_ear), 0.007, 0.007, MAT_CAVITY, nseg=12)

    # Upper Strut Pinch-Clamp Collar & twin sculpted gusset webs rising to damper tube
    sb_x, sb_y, sb_z = side * P["strut_bot_x"], P["strut_bot_y"], P["strut_bot_z"]
    st_x, st_y, st_z = side * P["strut_top_x"], P["strut_top_y"], P["strut_top_z"]
    p_sbot = cp(sb_x, sb_y, sb_z)
    p_stop = cp(st_x, st_y, st_z)
    s_ax = (p_stop - p_sbot).normalized()
    s_len = (p_stop - p_sbot).length

    # Strut clamp socket cylinder + rear pinch boss + bolt
    add_cyl(bm, p_sbot - s_ax * 0.042, p_sbot + s_ax * 0.055, 0.039, 0.036, MAT_CAST_ALU, nseg=28)
    add_beam_between(bm, (ux, hy + 0.035, az), (sb_x, sb_y + 0.010, sb_z),
                     hw=0.032, hh=0.036, mat_idx=MAT_CAST_ALU)
    # Sculpted twin triangular stiffening ribs flanking the strut clamp neck (seen in 03 LEFT & 00 HERO)
    for dz_w in (-0.036, 0.036):
        add_beam_between(bm, (ux + side * 0.010, hy + 0.045, az + dz_w),
                         (sb_x, sb_y + 0.048, sb_z + dz_w * 0.45),
                         hw=0.012, hh=0.014, mat_idx=MAT_CAST_ALU)
    # Pinch bolt boss & bolt
    add_rbox(bm, 0.022, 0.024, 0.022, 0.005,
             cmat((sb_x - side * 0.030, sb_y + 0.018, sb_z + 0.026), (1, 0, 0), (0, 1, 0)), MAT_CAST_ALU, cuts=2)
    add_bolt_c(bm, cp(sb_x - side * 0.030, sb_y + 0.018, sb_z + 0.050), cd(0, 0, 1), size=0.007, head_h=0.007, shank=0.0)

    # Machined 5-Lug Wheel Hub Flange (centered at X=+-0.745, Y=0.340, Z=1.239 — exact mating!)
    hf_r = P["hub_flange_r"]
    hf_t = P["hub_flange_t"]
    # Spindle barrel bridging upright bearing housing to hub flange
    add_cyl(bm, cp(ux + side * 0.020, hy, az), cp(side * (hx - hf_t * 0.5), hy, az), 0.048, 0.050, MAT_FORGED_ALU, nseg=32)
    # Main circular machined hub flange plate
    add_cyl(bm, cp(side * (hx - hf_t * 0.5), hy, az), cp(side * (hx + hf_t * 0.5), hy, az), hf_r, hf_r, MAT_FORGED_ALU, nseg=36)
    # Beveled outer rim & recessed face step
    add_cyl(bm, cp(side * (hx + hf_t * 0.5), hy, az), cp(side * (hx + hf_t * 0.5 + 0.004), hy, az),
            hf_r * 0.96, hf_r * 0.92, MAT_FORGED_ALU, nseg=36)
    # Center hubcentric pilot collar + axle nut dust cap
    add_cyl(bm, cp(side * (hx + hf_t * 0.4), hy, az), cp(side * (hx + hf_t * 0.5 + 0.016), hy, az),
            0.035, 0.034, MAT_FORGED_ALU, nseg=28)
    add_cyl(bm, cp(side * (hx + hf_t * 0.5 + 0.014), hy, az), cp(side * (hx + hf_t * 0.5 + 0.020), hy, az),
            0.025, 0.022, MAT_DARK_STEEL, nseg=24)
    add_cyl(bm, cp(side * (hx + hf_t * 0.5 + 0.019), hy, az), cp(side * (hx + hf_t * 0.5 + 0.022), hy, az),
            0.014, 0.014, MAT_CAVITY, nseg=18)
    # 5 lug bolt holes on Porsche 130mm PCD (r = 0.058m visual on 0.076m flange)
    for k in range(5):
        ang = math.radians(k * 72.0 + 18.0)
        ly = hy + math.sin(ang) * 0.056
        lz = az + math.cos(ang) * 0.056
        add_cyl(bm, cp(side * (hx + hf_t * 0.5 - 0.003), ly, lz),
                cp(side * (hx + hf_t * 0.5 + 0.006), ly, lz), 0.0085, 0.0085, MAT_CAVITY, nseg=14)
        # Small rotor locating screw holes between lugs
        ang2 = math.radians(k * 72.0 + 54.0)
        add_cyl(bm, cp(side * (hx + hf_t * 0.5 - 0.002), hy + math.sin(ang2) * 0.044, az + math.cos(ang2) * 0.044),
                cp(side * (hx + hf_t * 0.5 + 0.005), hy + math.sin(ang2) * 0.044, az + math.cos(ang2) * 0.044),
                0.004, 0.004, MAT_CAVITY, nseg=10)

    # -------------------------------------------------------------------------
    # 3. TALL PASM MCPHERSON COILOVER STRUT (SILVER TUBE, BLACK SPRING, 3-STUD TOP MOUNT)
    # -------------------------------------------------------------------------
    p_sp0 = p_sbot + s_ax * (s_len * P["spring_u0"])
    p_sp1 = p_sbot + s_ax * (s_len * P["spring_u1"])

    # Lower silver machined aluminum damper body (runs from upright clamp up into coil spring)
    add_cyl(bm, p_sbot + s_ax * 0.015, p_sbot + s_ax * (s_len * 0.62),
            P["damper_r"], P["damper_r"], MAT_FORGED_ALU, nseg=32)
    # Damper body stepped seal collar at top of tube
    add_cyl(bm, p_sbot + s_ax * (s_len * 0.58), p_sbot + s_ax * (s_len * 0.64),
            P["damper_r"] * 1.12, P["damper_r"] * 1.04, MAT_DARK_STEEL, nseg=28)
    # Inner chrome piston rod running all the way up to top mount
    add_cyl(bm, p_sbot + s_ax * (s_len * 0.55), p_stop + s_ax * 0.025, 0.012, 0.012, MAT_STAINLESS, nseg=20)

    # Lower spring perch collar (matte-black stepped dish around damper tube)
    add_cyl(bm, p_sp0 - s_ax * 0.020, p_sp0 + s_ax * 0.004, P["damper_r"] * 1.15, P["spring_coil_r"] + 0.013, MAT_COMPOSITE, nseg=32)
    add_cyl(bm, p_sp0 + s_ax * 0.002, p_sp0 + s_ax * 0.016, P["spring_coil_r"] + 0.014, P["spring_coil_r"] + 0.012, MAT_COMPOSITE, nseg=32)

    # Inner matte-black pleated rubber dust boot (prominent inside coils in ALL views!)
    add_bellows_c(bm, p_sp0 + s_ax * 0.012, p_sp1 - s_ax * 0.012,
                  r_in=0.024, r_out=0.036, n_waves=9, mat_idx=MAT_RUBBER, nseg=24)

    # Matte-black helical coil spring (matches OEM PASM black springs in all 7 refs!)
    add_coil_spring(bm, p_sp0 + s_ax * 0.006, p_sp1 - s_ax * 0.004,
                    coil_r=P["spring_coil_r"], wire_r=P["spring_wire_r"],
                    turns=P["spring_turns"], mat_idx=MAT_COMPOSITE)

    # Upper spring perch rubber isolator & cast-aluminum 3-stud upper strut mount plate
    add_cyl(bm, p_sp1 - s_ax * 0.014, p_sp1 + s_ax * 0.006,
            P["spring_coil_r"] + 0.012, P["spring_coil_r"] + 0.010, MAT_RUBBER, nseg=32)
    # Main sculpted aluminum top mount hat
    tm_r = P["top_mount_r"]
    add_cyl(bm, p_sp1 + s_ax * 0.004, p_stop - s_ax * 0.012,
            tm_r * 0.92, tm_r, MAT_CAST_ALU, nseg=32)
    add_cyl(bm, p_stop - s_ax * 0.014, p_stop, tm_r, tm_r * 0.98, MAT_CAST_ALU, nseg=32)
    # Top raised bearing housing & center piston rod nut
    add_cyl(bm, p_stop - s_ax * 0.002, p_stop + s_ax * 0.014, 0.028, 0.024, MAT_FORGED_ALU, nseg=24)
    add_cyl(bm, p_stop + s_ax * 0.012, p_stop + s_ax * 0.024, 0.015, 0.015, MAT_HARDWARE, nseg=6)
    add_cyl(bm, p_stop + s_ax * 0.022, p_stop + s_ax * 0.034, 0.007, 0.007, MAT_STAINLESS, nseg=14)

    # 3 vertical mounting studs + bosses around perimeter of top mount (120 deg spacing)
    u_tm = perp(s_ax)
    v_tm = s_ax.cross(u_tm).normalized()
    for k in range(3):
        ang = math.radians(k * 120.0 + 30.0)
        off = (u_tm * math.cos(ang) + v_tm * math.sin(ang)) * (tm_r * 0.80)
        # Cast boss lobe around each stud
        add_cyl(bm, p_stop - s_ax * 0.014 + off, p_stop + s_ax * 0.004 + off, 0.015, 0.014, MAT_CAST_ALU, nseg=16)
        # Threaded mounting stud rising proudly from top mount
        add_cyl(bm, p_stop + off, p_stop + s_ax * 0.028 + off, 0.0048, 0.0045, MAT_HARDWARE, nseg=12)

    # -------------------------------------------------------------------------
    # 4. VERTICAL SWAY-BAR DROP LINK (connecting sway bar end to strut bracket)
    # -------------------------------------------------------------------------
    dl_bot = cp(side * P["arb_end_x"], P["arb_end_y"], P["arb_end_z"])
    dl_top = cp(side * P["droplink_top_x"], P["droplink_top_y"], P["droplink_top_z"])
    # Cast bracket tab bridging strut pinch collar to upper drop-link ball joint
    add_beam_between(bm, (sb_x, sb_y + 0.028, sb_z), (side * P["droplink_top_x"], P["droplink_top_y"], P["droplink_top_z"]),
                     hw=0.012, hh=0.012, mat_idx=MAT_CAST_ALU)
    # Upper & lower ball-joint cups + rubber boots + thin stainless rod
    for pt_dl in (dl_bot, dl_top):
        add_cyl(bm, pt_dl - cd(1, 0, 0) * (side * 0.016), pt_dl + cd(1, 0, 0) * (side * 0.016),
                0.013, 0.013, MAT_DARK_STEEL, nseg=16)
        add_cyl(bm, pt_dl - cd(1, 0, 0) * (side * 0.020), pt_dl - cd(1, 0, 0) * (side * 0.008),
                0.011, 0.014, MAT_RUBBER, nseg=16)
    add_cyl(bm, dl_bot, dl_top, 0.0052, 0.0052, MAT_STAINLESS, nseg=12)

    return finalize_part(f"Front_Suspension_{tag}", bm, mats, sharp_deg=42.0)


# =============================================================================
# SCENE BUILD + 7-VIEW FIT SPECS + CLI ENTRYPOINT
# =============================================================================
def build_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    mats = build_oem_materials()
    objs = [
        build_front_subframe_steering(mats),
        build_front_corner(1.0, mats),    # +X = Car Left
        build_front_corner(-1.0, mats),   # -X = Car Right
    ]
    return objs, mats


def get_fit_specs(fast: bool = False):
    """Build 7-view fit specs calibrated for the studio camera angles in 04a_front_suspension refs."""
    if fast:
        hero_az = list(range(-46, -24, 4))
        hero_el = (24, 28, 32, 36)
    else:
        hero_az = list(range(-54, -22, 4))
        hero_el = (22, 26, 30, 34, 38)

    specs = build_7view_fit_specs(REFS_DIR, hero_az_grid=hero_az, hero_el_grid=hero_el)
    specs["hero"]["lens"] = (45, 62, 82, 105)
    # Lock exact cardinal ortho azimuths (1-element tuples -> az_free=False) so side struts never split!
    specs["rear"]["az"] = (180,)
    specs["rear"]["el"] = (12, 16, 20, 24)
    specs["rear"]["lens"] = (48, 70, 100)
    specs["front"]["az"] = (0,)
    specs["front"]["el"] = (6, 12, 18, 22)
    specs["front"]["lens"] = (45, 65, 95)
    specs["left"]["az"] = (-90,)
    specs["left"]["el"] = (2, 5, 8, 11)
    specs["left"]["lens"] = (50, 72, 100, 130)
    specs["right"]["az"] = (90,)
    specs["right"]["el"] = (2, 5, 8, 11)
    specs["right"]["lens"] = (50, 72, 100, 130)
    return specs


def main():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    mode = argv[0] if len(argv) >= 1 else "audit"
    round_num = int(argv[1]) if len(argv) >= 2 else 1

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    objs, mats = build_scene()

    if mode == "audit":
        rep = audit_assembly(objs, out_dir=str(OUT_DIR), gap_tol=0.008, symmetry_axis=None)
        print("AUDIT_RESULT", json.dumps({
            "passed": rep["passed"],
            "triangles": rep["triangles"],
            "floating": len(rep["floating_groups"]),
            "inverted": len(rep["inverted_normals"]),
            "non_manifold": len(rep.get("non_manifold", [])),
            "bad_scale": len(rep.get("bad_scale", [])),
        }))
        return

    if mode in ("fit", "fitfast"):
        round_dir = OUT_DIR / f"round_{round_num}"
        round_dir.mkdir(parents=True, exist_ok=True)
        rep = audit_assembly(objs, out_dir=str(round_dir), gap_tol=0.008, symmetry_axis=None)
        print("AUDIT_ROUND", round_num, "passed=", rep["passed"], "tris=", rep["triangles"],
              "floating=", len(rep["floating_groups"]), "inv=", len(rep["inverted_normals"]),
              "nm=", len(rep.get("non_manifold", [])))

        specs = get_fit_specs(fast=(mode == "fitfast"))
        # If fitfast and previous round's camera_fit.json exists, seed round_dir with it for fast local refine
        prev_fit = OUT_DIR / f"round_{round_num - 1}" / "camera_fit.json"
        if mode == "fitfast" and prev_fit.exists():
            (round_dir / "camera_fit.json").write_text(prev_fit.read_text(encoding="utf-8"), encoding="utf-8")

        verts = gather_verts(objs)
        stage = setup_stage(float(verts[:, 2].min()))
        fit_views(stage, verts, specs, str(round_dir), fast=(mode == "fitfast" and prev_fit.exists()))
        compose_round_sheet(SLUG, f"Round {round_num}", round_dir, OUT_DIR / f"00_round_{round_num}_progress_sheet.jpg")
        # Save latest fit_dir pointer
        (OUT_DIR / "_latest_round.txt").write_text(str(round_num), encoding="utf-8")
        return

    if mode == "all":
        latest_r = round_num
        lr_file = OUT_DIR / "_latest_round.txt"
        if len(argv) < 2 and lr_file.exists():
            latest_r = int(lr_file.read_text(encoding="utf-8").strip())
        fit_dir = OUT_DIR / f"round_{latest_r}"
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
