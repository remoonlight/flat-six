# -*- coding: utf-8 -*-
"""Build 2012 Porsche 911 Carrera S (991.1, RWD) 64L Blow-Molded HDPE Front Fuel Tank (v2 Ref-Fit).

3 FlatSix-selectable objects in 991.1 Car Space via `cp(x, y_up, z_fwd)`:
  - `Fuel_Tank_64L_991`     : Sculpted 64L blow-molded HDPE shell, parting seam, blue L-bracket & top vent plate,
                              recessed silver locking ring, white OEM fuel pump flange (99120142100), blue/red ports,
                              5-pin connector, clipped top breather hoses & white double hose clip.
  - `Fuel_Filler_Neck_991`  : S-curved right-fender filler neck (99120104416), grey entry grommet, worm clamp,
                              flared upper bell, emerald green vent valve, stainless collar + mounting ear, twist cap.
  - `Fuel_Supply_Lines_991` : Underbody tunnel supply & return hardlines + clips (exported via extra_export_objs).

CLI usage:
  blender.exe -b --factory-startup --python build_991_fuel_v2.py -- <round_tag> <mode>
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

from chassis991_lib import (
    MAT_BRASS,
    MAT_COMPOSITE,
    MAT_DARK_STEEL,
    MAT_FORGED_ALU,
    MAT_HARDWARE,
    MAT_RUBBER,
    MAT_STAINLESS,
    TAU,
    V,
    _make_oem_mat,
    add_bolt_c,
    add_cyl,
    add_lathe_c,
    add_rbox,
    add_tube_c,
    build_oem_materials,
    cd,
    cmat,
    cp,
    finalize_part,
)
from stage3_common import (
    FLAT_SIX_991_DIR,
    FUEL_TANK_Y,
    FUEL_TANK_Z,
    STAGE2_ROOT,
    STAGE3_ROOT,
    audit_assembly,
    bake_export_and_render_7views,
    build_7view_fit_specs,
    catmull,
    compose_round_sheet,
    cube_grid_bm,
    fit_views,
    frame_matrix,
    gather_verts,
    setup_stage,
    sweep_bm,
)

SLUG = "05_fuel_tank"
REFS_DIR = STAGE2_ROOT / SLUG / "refs"
OUT_DIR = STAGE3_ROOT / SLUG
EXPORT_GLB = FLAT_SIX_991_DIR / "fuel-991.glb"
EXPORT_BLEND = BENCH_DIR / "fuel-991-v2.blend"

# Custom material indices appended after build_oem_materials() (0..11)
MAT_HDPE_CHARCOAL = 12
MAT_OEM_BLUE = 13
MAT_OEM_WHITE = 14
MAT_OEM_GREEN = 15
MAT_OEM_RED = 16
MAT_GROMMET_GREY = 17

# =============================================================================
# PARAMETRIC SPECIFICATION (all in 991.1 Car Space metres; Round 1 calibrated
# from 05_fuel_tank 7-view measurements)
# =============================================================================
P = {
    # Master scale & BIW fuel_tank_bay_center alignment (Z=1.135, strictly in front of firewall & behind frunk drop!)
    "scale": 0.560,
    "cx": 0.000,
    "cz": 1.170,        # Strictly Z in [0.98, 1.38] -> clears BIW firewall (0.935) & frunk drop wall (1.415)!
    "y_floor": 0.352,   # Strictly above front subframe & EPS rack/pinion (Y<=0.312) & below frunk step (0.590)!

    # Polar contour knots (angle_deg: 0=+X left, 90=+Z front, 180=-X right, 270=-Z rear)
    # Round 7: Round 5 winning contour + Round 6 clean front wall (60..110) + full front-right corner
    "contour_r": [
        0.212, 0.194, 0.310, 0.436, 0.470, 0.434,  # 0..50   (crisp notch -> front-left wing)
        0.394, 0.390, 0.388, 0.388, 0.392, 0.400,  # 60..110 (clean front wall -> TOP 0.915!)
        0.452, 0.512, 0.520, 0.476, 0.436, 0.418,  # 120..170 (full front-right corner -> fills FRONT left wall!)
        0.412, 0.416, 0.428, 0.454, 0.458, 0.456,  # 180..230 (right flank -> rear-right lobe)
        0.418, 0.416, 0.432, 0.436, 0.412, 0.400,  # 240..290 (rear-right cove -> rear dome -> rear-left cove)
        0.416, 0.442, 0.448, 0.426, 0.384, 0.304,  # 300..350 (rear-left lobe -> crisp turn into notch)
    ],
    "grid_n": 64,          # 64x64 quads per cube face (~49k tris for crisp blow-molded detail)
    "shoulder_r": 0.024,   # Plump blow-molded top/bottom edge fillet radius (m)
    "seam_amp": 0.0068,    # Clean blow-molding parting seam pinch lip (crisp on FRONT/REAR, clean on TOP/BOTTOM)

    # Top height field y_top (metres above y_floor; pump cap top <= 0.578 < 0.590 BIW frunk step!)
    "top_front_deck": 0.164,
    "top_turret_h": 0.018,
    "top_rear_deck": 0.118,
    "top_rear_dome_h": 0.024,
    "top_step_z": -0.096,
    "top_step_k": 40.0,

    # Bottom height field y_bot (metres above y_floor; 0.0 = lowest sump at y_floor)
    "bot_rear_belly": 0.000,
    "bot_front_right": 0.008,
    "bot_front_left": 0.026,
    "bot_mid_arch": 0.078,
    "bot_front_arch": 0.056,
    "bot_left_wing_step": 0.088,

    # Pump flange (local X, local Z relative to (cx, cz))
    "flange_x": -0.015,
    "flange_z": 0.068,
    "flange_y": 0.516,
    "flange_r": 0.084,

    # Blue top vent plate (front-right top shoulder, local X, Z — scaled cleanly onto compact tank!)
    "blue_plate_x": -0.155,
    "blue_plate_z": 0.160,
    "blue_plate_y": 0.516,

    # Blue front-left L-bracket (flush with tank y_floor=0.352, strictly above front subframe!)
    "blue_brk_x": 0.205,
    "blue_brk_z": 0.095,
    "blue_brk_y_bot": 0.358,
    "blue_brk_ear_x": 0.232,

    # Filler neck S-curve waypoints in local (dx, dy_above_floor, dz) — sweeps cleanly below frunk step & inboard of tower!
    "neck_pts": [
        (-0.140, 0.128, -0.008),  # Embedded inside tank right shoulder
        (-0.168, 0.136, -0.014),  # Grommet exit
        (-0.235, 0.150, -0.028),  # Sweeping right (-X) below frunk step
        (-0.295, 0.164, -0.048),  # Turning cleanly behind right front strut
        (-0.345, 0.176, -0.068),  # Rising toward right fender pocket
        (-0.382, 0.186, -0.082),  # Base of flared bell housing
        (-0.408, 0.194, -0.092),  # Cap tip center (X=-0.408, Y=0.546 < 0.590, Z=1.063)
    ],
    "neck_r_main": 0.0195,
    "neck_r_bell": 0.0325,
    "neck_cap_r": 0.0345,
}


def build_fuel_materials():
    """Return 12 standard OEM materials + 6 calibrated fuel-tank-specific OEM materials."""
    mats = build_oem_materials()
    mats.extend([
        # 12: MAT_HDPE_CHARCOAL — deep rich satin-black blow-molded HDPE with fine polymer grain (matches OEM 7-view tone!)
        _make_oem_mat("OEM_HDPE_Charcoal", (0.013, 0.014, 0.016), (0.024, 0.026, 0.029), 0.02, 0.26, 0.36, 260.0, 0.04, 0.50),
        # 13: MAT_OEM_BLUE — deep Porsche royal blue PA66 mounting bracket, top vent cover & blue quick-connect
        _make_oem_mat("OEM_Fuel_Blue", (0.015, 0.105, 0.540), (0.028, 0.165, 0.700), 0.02, 0.30, 0.40, 140.0, 0.04, 0.55),
        # 14: MAT_OEM_WHITE — OEM clean POM off-white fuel pump flange (99120142100) & clips
        _make_oem_mat("OEM_Fuel_White", (0.74, 0.75, 0.73), (0.86, 0.87, 0.85), 0.0, 0.26, 0.36, 120.0, 0.02, 0.62),
        # 15: MAT_OEM_GREEN — rich OEM emerald green filler neck vent valve
        _make_oem_mat("OEM_Fuel_Green", (0.020, 0.32, 0.085), (0.042, 0.46, 0.135), 0.02, 0.28, 0.38, 120.0, 0.03, 0.55),
        # 16: MAT_OEM_RED — rich OEM crimson red fuel supply quick-connect port
        _make_oem_mat("OEM_Fuel_Red", (0.56, 0.025, 0.025), (0.74, 0.042, 0.042), 0.02, 0.26, 0.36, 120.0, 0.02, 0.58),
        # 17: MAT_GROMMET_GREY — Sleek medium-grey rubber entry grommet at filler neck base
        _make_oem_mat("OEM_Grommet_Grey", (0.34, 0.36, 0.38), (0.44, 0.46, 0.48), 0.0, 0.46, 0.58, 160.0, 0.04, 0.52),
    ])
    return mats


def _tag_new(bm, old_f, mat_idx: int, smooth: bool = True):
    for f in bm.faces:
        if f not in old_f:
            f.material_index = mat_idx
            f.smooth = smooth


def _smoothstep(a: float, b: float, x: float) -> float:
    t = max(0.0, min(1.0, (x - a) / (b - a))) if abs(b - a) > 1e-9 else (1.0 if x >= b else 0.0)
    return t * t * (3.0 - 2.0 * t)


def _sigmoid(x: float) -> float:
    x = max(-30.0, min(30.0, x))
    return 1.0 / (1.0 + math.exp(-x))


def _gauss2(x: float, z: float, x0: float, z0: float, sx: float, sz: float) -> float:
    dx = (x - x0) / sx
    dz = (z - z0) / sz
    return math.exp(-(dx * dx + dz * dz))


def _eval_polar_r(theta: float, radii: list, scale: float) -> float:
    """Periodic Catmull-Rom interpolation of 36 radial contour knots (10 deg spacing)."""
    n = len(radii)
    deg = math.degrees(theta) % 360.0
    u = deg / (360.0 / n)
    i1 = int(math.floor(u)) % n
    t = u - math.floor(u)
    r0 = radii[(i1 - 1) % n]
    r1 = radii[i1]
    r2 = radii[(i1 + 1) % n]
    r3 = radii[(i1 + 2) % n]
    val = 0.5 * (
        (2.0 * r1)
        + (-r0 + r2) * t
        + (2.0 * r0 - 5.0 * r1 + 4.0 * r2 - r3) * t * t
        + (-r0 + 3.0 * r1 - 3.0 * r2 + r3) * t * t * t
    )
    return max(0.08, val) * scale


def _eval_y_top(lx: float, lz: float) -> float:
    """Sculpted top deck height (absolute Car-Space Y) of 991.1 64L blow-molded HDPE tank."""
    yf = P["y_floor"]
    # Central high plateau extends back to lz = -0.088 in the center (|lx| < 0.16),
    # while outer flanks step down slightly earlier around lz = -0.045 (matching 03_left, 04_right, 00_hero!)
    step_z_local = P["top_step_z"] + 0.048 * _smoothstep(0.11, 0.22, abs(lx + 0.01))
    front_frac = _sigmoid(P["top_step_k"] * (lz - step_z_local))
    right_pocket = _gauss2(lx, lz, -0.190, 0.005, 0.085, 0.095)

    y_base = P["top_rear_deck"] + (P["top_front_deck"] - P["top_rear_deck"]) * front_frac

    # Front-center raised rectangular turret / hump with smooth blow-molded shoulders
    turret_x = 1.0 - _smoothstep(0.050, 0.094, abs(lx - 0.004))
    turret_z = _smoothstep(0.128, 0.175, lz)
    y_turret = P["top_turret_h"] * turret_x * turret_z
    # Flanking shallow shoulder channels on front top deck
    y_front_ch = -0.010 * _gauss2(lx, lz, 0.115, 0.235, 0.028, 0.068) - 0.010 * _gauss2(lx, lz, -0.115, 0.235, 0.028, 0.068)

    # Central circular raised collar + smooth recessed well around fuel pump flange (99120142100)
    rf = math.hypot(lx - P["flange_x"], lz - P["flange_z"])
    flange_plateau = 0.018 * (1.0 - _smoothstep(0.098, 0.148, rf))
    flange_well = -0.014 * (1.0 - _smoothstep(0.072, 0.102, rf))

    # Sloped right-mid shoulder pocket for filler neck grommet entry
    y_pocket = -0.056 * right_pocket

    # Front-left wing slight top crown & recessed mold pad
    y_fl_pad = -0.010 * _gauss2(lx, lz, 0.21, 0.22, 0.062, 0.044)

    # Rear-center hemispherical blister dome (X ~ -0.015, Z ~ -0.240)
    y_rear_dome = P["top_rear_dome_h"] * _gauss2(lx, lz, -0.015, -0.240, 0.078, 0.092)

    # Rear flanking sculpted structural ribs / faceted pockets (seen in 00_hero & 05_top)
    y_rib_l = -0.022 * _gauss2(lx, lz, 0.115, -0.210, 0.046, 0.070)
    y_rib_r = -0.022 * _gauss2(lx, lz, -0.140, -0.210, 0.046, 0.070)
    # Outer rear corner rounded pads
    y_rc_l = 0.016 * _gauss2(lx, lz, 0.228, -0.175, 0.068, 0.068)
    y_rc_r = 0.016 * _gauss2(lx, lz, -0.224, -0.175, 0.068, 0.068)

    y = y_base + y_turret + y_front_ch + flange_plateau + flange_well + y_pocket + y_fl_pad + y_rear_dome + y_rib_l + y_rib_r + y_rc_l + y_rc_r
    return yf + y


def _eval_y_bot(lx: float, lz: float) -> float:
    """Sculpted underside height (absolute Car-Space Y) of 991.1 64L blow-molded HDPE tank."""
    yf = P["y_floor"]

    # Deep transverse mid arch centered around lz = +0.008 (seen prominently in 03_left & 04_right)
    arch_z = _gauss2(0.0, lz, 0.0, 0.008, 1.0, 0.078)
    arch_x_mod = 1.0 - 0.25 * _gauss2(lx, 0.0, -0.015, 0.0, 0.10, 1.0)
    y_arch = P["bot_mid_arch"] * arch_z * arch_x_mod

    # Front section (lz > 0.07): deep wide right lobe (-X), shallower left lobe (+X), raised front-center arch (X~0)
    front_w = _smoothstep(0.04, 0.13, lz)
    front_right_lobe = P["bot_front_right"]
    front_left_lobe = P["bot_front_left"]
    lr_t = _smoothstep(-0.07, 0.07, lx)
    y_front_base = front_right_lobe * (1.0 - lr_t) + front_left_lobe * lr_t
    # Front-center steering clearance arch (02_front bottom middle)
    y_front_center_arch = P["bot_front_arch"] * _gauss2(lx, 0.0, 0.008, 0.0, 0.090, 1.0) * front_w

    # Far-left wing underside step-up (X > 0.175, Z > 0.05) so blue L-bracket mounts cleanly below it!
    left_wing_step = P["bot_left_wing_step"] * _smoothstep(0.170, 0.235, lx) * _smoothstep(0.04, 0.12, lz)

    # Rear section (lz < -0.02): wide deep central sump keel (06_bottom), gently rising flanks
    rear_w = _smoothstep(0.02, -0.08, lz)
    y_rear_base = P["bot_rear_belly"] + 0.024 * _smoothstep(0.12, 0.27, abs(lx + 0.015)) * rear_w
    # Subtle underside stiffening ribs on rear-left (restores clean 06_bottom edge_f1!)
    y_rear_ribs = 0.004 * math.sin(lx * 78.0) * _gauss2(lx, lz, 0.18, -0.18, 0.068, 0.090)
    # Subtle circular flat sump mold ring in center of underside belly (06_bottom)
    r_bot_pad = math.hypot(lx + 0.010, lz + 0.125)
    y_bot_ring = 0.003 * math.exp(-((r_bot_pad - 0.060) / 0.010) ** 2)

    # Gentle corner tuck at extreme front/rear tips
    y_nose_tuck = 0.020 * _smoothstep(0.26, 0.33, lz)
    y_tail_tuck = 0.014 * _smoothstep(-0.27, -0.34, lz)

    y = y_rear_base * (1.0 - front_w) + y_front_base * front_w + y_arch + y_front_center_arch + left_wing_step + y_rear_ribs + y_bot_ring + y_nose_tuck + y_tail_tuck
    return yf + y


def _add_tank_shell(bm: bmesh.types.BMesh):
    """Build single seamless, watertight blow-molded HDPE 64L tank shell via cube-to-contour mapping."""
    old_v, old_f = set(bm.verts), set(bm.faces)
    n = P["grid_n"]
    cube_grid_bm(bm, n)
    new_v = [v for v in bm.verts if v not in old_v]

    radii = P["contour_r"]
    scale = P["scale"]
    cx, cz = P["cx"], P["cz"]
    sr = P["shoulder_r"]
    seam_amp = P["seam_amp"]

    for v in new_v:
        u, vv, w = v.co.x, v.co.y, v.co.z  # unit cube [-1, 1]^3: u->+X, vv->+Z, w->+Y_up
        # Fernández-Guasti squircle mapping: square [-1,1]^2 -> unit disk (px, pz)
        px = u * math.sqrt(max(0.0, 1.0 - 0.5 * vv * vv))
        pz = vv * math.sqrt(max(0.0, 1.0 - 0.5 * u * u))
        rho = math.hypot(px, pz)
        theta = math.atan2(pz, px) if rho > 1e-9 else 0.0

        rb = _eval_polar_r(theta, radii, scale)
        # Estimate local half-height at rim to compute physical shoulder bevel fractions
        lx_rim = rb * math.cos(theta)
        lz_rim = rb * math.sin(theta)
        yt_rim = _eval_y_top(lx_rim, lz_rim)
        yb_rim = _eval_y_bot(lx_rim, lz_rim)
        hh_rim = max(0.032, 0.5 * (yt_rim - yb_rim))

        br = min(0.32, sr / max(0.08, rb))
        bw = min(0.45, sr / hh_rim)

        # Round the (rho, w) corner cleanly into a smooth quarter-ellipse shoulder fillet
        tr = max(0.0, (rho - (1.0 - br)) / br) if br > 1e-6 else 0.0
        tw = max(0.0, (abs(w) - (1.0 - bw)) / bw) if bw > 1e-6 else 0.0
        if tr > 0.0 and tw > 0.0:
            lt = math.hypot(tr, tw)
            tr_n = tr / lt
            tw_n = tw / lt
            rho_eff = (1.0 - br) + br * tr_n
            w_eff = math.copysign((1.0 - bw) + bw * tw_n, w)
        else:
            rho_eff = rho
            w_eff = w

        # Evaluate world-Y first so the blow-molding parting seam follows a TRUE smooth horizontal height
        # (level across front at y_floor + 0.148, sloping down cleanly around rear to y_floor + 0.086!)
        lx0 = rho_eff * rb * math.cos(theta)
        lz0 = rho_eff * rb * math.sin(theta)
        yt = _eval_y_top(lx0, lz0)
        yb = _eval_y_bot(lx0, lz0)
        if yt < yb + 0.030:
            ym = 0.5 * (yt + yb)
            yt, yb = ym + 0.015, ym - 0.015

        y_car = 0.5 * (yt + yb) + w_eff * 0.5 * (yt - yb)

        # World-Y blow-molding parting seam pinch lip matching 01_rear, 02_front, 03_left, 04_right!
        # Round 5 winning seam height: front at y_floor + 0.146, sloping smoothly to rear at y_floor + 0.104
        y_seam_target = P["y_floor"] + 0.104 + 0.042 * _smoothstep(-0.14, 0.08, lz0)
        seam_push = seam_amp * math.exp(-((y_car - y_seam_target) / 0.0085) ** 2) * _smoothstep(0.92, 1.0, rho)

        r_phys = rho_eff * rb + seam_push
        lx = r_phys * math.cos(theta)
        lz = r_phys * math.sin(theta)
        v.co = cp(cx + lx, y_car, cz + lz)

    _tag_new(bm, old_f, MAT_HDPE_CHARCOAL, smooth=True)


def _add_blue_left_bracket(bm: bmesh.types.BMesh):
    """Molded Porsche royal-blue L-shaped mounting bracket bolted under front-left wing (+X)."""
    cx, cz = P["cx"], P["cz"]
    bx = cx + P["blue_brk_x"]
    bz = cz + P["blue_brk_z"]
    yb = P["blue_brk_y_bot"]
    ear_x = cx + P["blue_brk_ear_x"]
    # Anchor top embedded cleanly inside front-left wing underside (~0.385)
    y_top = 0.388

    # Vertical mounting backplate + stiffening web overlapping tank wing underside
    add_rbox(bm, 0.010, 0.030, 0.5 * (y_top - yb), 0.003,
             cmat((bx - 0.006, 0.5 * (y_top + yb), bz), (1, 0, 0), (0, 1, 0)),
             MAT_OEM_BLUE, cuts=3)
    # Upper flange pad seated firmly inside tank underside
    add_rbox(bm, 0.026, 0.032, 0.014, 0.003,
             cmat((bx - 0.018, y_top - 0.006, bz), (1, 0, 0), (0, 1, 0)),
             MAT_OEM_BLUE, cuts=2)
    # Horizontal outward foot extending to ear_x
    foot_cx = 0.5 * (bx - 0.016 + ear_x)
    foot_hx = 0.5 * (ear_x - (bx - 0.016))
    add_rbox(bm, foot_hx, 0.026, 0.009, 0.003,
             cmat((foot_cx, yb + 0.009, bz), (1, 0, 0), (0, 1, 0)),
             MAT_OEM_BLUE, cuts=3)
    # Vertical gusset ribs joining vertical leg to horizontal foot (seen in 03_left & 06_bottom)
    for dz in (-0.016, 0.0, 0.016):
        add_rbox(bm, 0.016, 0.0035, 0.040, 0.001,
                 cmat((bx + 0.008, yb + 0.045, bz + dz), (1, 0, 0), (0, 1, 0)),
                 MAT_OEM_BLUE, cuts=2)
    # Rounded outer mounting ear + steel bushing sleeve
    add_cyl(bm, cp(ear_x, yb, bz), cp(ear_x, yb + 0.018, bz), 0.018, 0.018, MAT_OEM_BLUE, nseg=20)
    add_cyl(bm, cp(ear_x, yb - 0.001, bz), cp(ear_x, yb + 0.020, bz), 0.010, 0.010, MAT_HARDWARE, nseg=18)
    add_cyl(bm, cp(ear_x, yb - 0.0015, bz), cp(ear_x, yb + 0.0205, bz), 0.006, 0.006, MAT_DARK_STEEL, nseg=14)


def _add_blue_top_vent_plate(bm: bmesh.types.BMesh):
    """Molded Porsche royal-blue flat ribbed vent cover plate on front-right top shoulder (-X, +Z)."""
    cx, cz = P["cx"], P["cz"]
    px = cx + P["blue_plate_x"]
    pz = cz + P["blue_plate_z"]
    # Seat solidly into top surface
    py = _eval_y_top(P["blue_plate_x"], P["blue_plate_z"])

    # Main D-shaped / elongated oval blue base plate (angled slightly ~10 deg, ~155mm x 56mm)
    mat_p = cmat((px, py + 0.002, pz), (0.985, 0.0, 0.174), (0, 1, 0))
    add_rbox(bm, 0.072, 0.026, 0.010, 0.007, mat_p, MAT_OEM_BLUE, cuts=4)
    # Slightly narrower inboard wing extension
    add_rbox(bm, 0.032, 0.020, 0.009, 0.005,
             cmat((px + 0.052, py + 0.002, pz - 0.010), (0.95, 0, 0.31), (0, 1, 0)),
             MAT_OEM_BLUE, cuts=3)
    # Raised perimeter rim & diagonal cross-stiffening ribs (seen clearly in 05_top & 00_hero)
    for k in range(-3, 4):
        ox = k * 0.018
        add_rbox(bm, 0.003, 0.022, 0.004, 0.001,
                 cmat((px + ox, py + 0.011, pz + ox * 0.17), (0.85, 0, -0.52), (0, 1, 0)),
                 MAT_OEM_BLUE, cuts=1)
    # 3 molded screw bosses on the plate
    for dx, dz in ((-0.056, 0.012), (0.010, -0.012), (0.060, -0.005)):
        add_cyl(bm, cp(px + dx, py - 0.004, pz + dz), cp(px + dx, py + 0.015, pz + dz),
                0.0085, 0.0085, MAT_OEM_BLUE, nseg=16)
        add_cyl(bm, cp(px + dx, py + 0.012, pz + dz), cp(px + dx, py + 0.016, pz + dz),
                0.0045, 0.0045, MAT_DARK_STEEL, nseg=12)


def _add_pump_flange_and_hoses(bm: bmesh.types.BMesh):
    """OEM 99120142100 white circular fuel pump flange, notched silver locking ring, blue/red ports,
    5-pin electrical socket, clipped black breather hoses & white double hose clip tower."""
    cx, cz = P["cx"], P["cz"]
    fx = cx + P["flange_x"]
    fz = cz + P["flange_z"]
    # Seat flange cleanly on the recessed circular well floor
    fy = _eval_y_top(P["flange_x"], P["flange_z"]) + 0.006
    R = P["flange_r"]

    # 1. Clean 48-seg molded HDPE circular collar rim around pump flange well (eliminates any grid sawtooth!)
    add_lathe_c(
        bm,
        [(R * 0.96, -0.018), (R * 1.26, -0.018), (R * 1.20, 0.002), (R * 1.12, 0.008), (R * 1.02, 0.008), (R * 0.96, 0.002)],
        cp(fx, fy, fz), cd(0, 1, 0), MAT_HDPE_CHARCOAL, nseg=48, closed=True,
    )
    # Dark rubber sealing gasket inside collar well
    add_lathe_c(bm, [(R * 0.78, -0.014), (R * 1.03, -0.014), (R * 1.03, 0.005), (R * 0.78, 0.005)],
                cp(fx, fy, fz), cd(0, 1, 0), MAT_RUBBER, nseg=44, closed=True)

    # 2. Brushed silver stamped-steel locking ring with 12 peripheral locking tabs & ridges
    add_lathe_c(bm, [(R * 0.80, 0.004), (R * 1.01, 0.004), (R * 1.01, 0.012), (R * 0.86, 0.014), (R * 0.80, 0.012)],
                cp(fx, fy, fz), cd(0, 1, 0), MAT_STAINLESS, nseg=44, closed=True)
    for k in range(12):
        ang = TAU * k / 12.0
        tx = fx + math.cos(ang) * (R * 0.94)
        tz = fz + math.sin(ang) * (R * 0.94)
        add_rbox(bm, 0.007, 0.011, 0.0055, 0.0015,
                 cmat((tx, fy + 0.011, tz), (math.cos(ang), 0, math.sin(ang)), (0, 1, 0)),
                 MAT_STAINLESS, cuts=1)

    # 3. White OEM POM circular fuel delivery flange (99120142100)
    add_lathe_c(bm, [(0.001, -0.010), (R * 0.84, -0.010), (R * 0.84, 0.012), (R * 0.76, 0.016), (0.001, 0.016)],
                cp(fx, fy, fz), cd(0, 1, 0), MAT_OEM_WHITE, nseg=36, cap0=True, cap1=True)
    # Recessed inner dish rim
    add_lathe_c(bm, [(R * 0.68, 0.014), (R * 0.77, 0.014), (R * 0.77, 0.020), (R * 0.68, 0.020)],
                cp(fx, fy, fz), cd(0, 1, 0), MAT_OEM_WHITE, nseg=36, closed=True)

    # 4. 5-pin oval/rectangular white electrical harness socket (rear side of flange, -Z)
    add_rbox(bm, 0.024, 0.012, 0.013, 0.004,
             cmat((fx + 0.002, fy + 0.020, fz - 0.034), (1, 0, 0), (0, 1, 0)),
             MAT_OEM_WHITE, cuts=2)
    add_rbox(bm, 0.019, 0.007, 0.006, 0.002,
             cmat((fx + 0.002, fy + 0.031, fz - 0.034), (1, 0, 0), (0, 1, 0)),
             MAT_GROMMET_GREY, cuts=1)
    # Small white square pressure-sensor relief block (right-rear of flange)
    add_rbox(bm, 0.010, 0.010, 0.009, 0.002,
             cmat((fx - 0.030, fy + 0.020, fz - 0.012), (1, 0, 0), (0, 1, 0)),
             MAT_OEM_WHITE, cuts=1)

    # 5. Blue vertical quick-connect port (center-front) & Red vertical quick-connect port (right-front)
    # White riser stems
    blue_p = (fx + 0.004, fy + 0.015, fz + 0.024)
    red_p = (fx - 0.026, fy + 0.015, fz + 0.014)
    add_cyl(bm, cp(blue_p[0], fy + 0.008, blue_p[2]), cp(blue_p[0], fy + 0.034, blue_p[2]), 0.0065, 0.0065, MAT_OEM_WHITE, nseg=16)
    add_cyl(bm, cp(blue_p[0], fy + 0.030, blue_p[2]), cp(blue_p[0], fy + 0.044, blue_p[2]), 0.0085, 0.0105, MAT_OEM_BLUE, nseg=16)

    add_cyl(bm, cp(red_p[0], fy + 0.008, red_p[2]), cp(red_p[0], fy + 0.034, red_p[2]), 0.0065, 0.0065, MAT_OEM_WHITE, nseg=16)
    add_cyl(bm, cp(red_p[0], fy + 0.030, red_p[2]), cp(red_p[0], fy + 0.046, red_p[2]), 0.0080, 0.0098, MAT_OEM_RED, nseg=16)

    # 6. Left-side white 90-deg breather elbow + black rigid PA12 breather hose clipped to left tank deck
    l_elb = (fx + 0.032, fy + 0.022, fz + 0.026)
    add_cyl(bm, cp(l_elb[0], fy + 0.008, l_elb[2]), cp(l_elb[0], fy + 0.026, l_elb[2]), 0.0065, 0.0065, MAT_OEM_WHITE, nseg=14)
    add_cyl(bm, cp(l_elb[0], fy + 0.023, l_elb[2]), cp(l_elb[0] + 0.020, fy + 0.023, l_elb[2] + 0.018), 0.0060, 0.0060, MAT_OEM_WHITE, nseg=14)
    left_hose = [
        cp(l_elb[0] + 0.014, fy + 0.023, l_elb[2] + 0.012),
        cp(fx + 0.068, fy + 0.026, fz + 0.056),
        cp(fx + 0.115, fy + 0.016, fz + 0.066),
        cp(fx + 0.180, fy + 0.010, fz + 0.072),
        cp(fx + 0.195, fy - 0.008, fz + 0.072),  # enters molded tank vent boss cleanly
    ]
    add_tube_c(bm, left_hose, 0.0052, mat_idx=MAT_COMPOSITE, spline=True, nseg=12)
    # Molded connector collar at left hose entry
    add_cyl(bm, cp(fx + 0.155, fy + 0.011, fz + 0.071), cp(fx + 0.188, fy + 0.007, fz + 0.072), 0.0075, 0.0075, MAT_RUBBER, nseg=14)

    # 7. Right-side white 90-deg breather elbow + black PA12 vent hose running across right shoulder
    r_elb = (fx - 0.024, fy + 0.022, fz + 0.036)
    add_cyl(bm, cp(r_elb[0], fy + 0.008, r_elb[2]), cp(r_elb[0], fy + 0.026, r_elb[2]), 0.0065, 0.0065, MAT_OEM_WHITE, nseg=14)
    add_cyl(bm, cp(r_elb[0], fy + 0.023, r_elb[2]), cp(r_elb[0] - 0.022, fy + 0.023, r_elb[2] + 0.015), 0.0060, 0.0060, MAT_OEM_WHITE, nseg=14)
    # Two molded black retention clips along top right bridge
    for clip_x in (-0.155, -0.230):
        yc = _eval_y_top(clip_x, 0.125)
        add_rbox(bm, 0.008, 0.012, 0.010, 0.002,
                 cmat((cx + clip_x, yc + 0.005, cz + 0.125), (1, 0, 0), (0, 1, 0)),
                 MAT_COMPOSITE, cuts=1)

    # White double hose clip tower on right shoulder (seen prominently in 05_top, 04_right, 00_hero)
    wcx, wcz = cx - 0.242, cz + 0.082
    wcy = _eval_y_top(-0.242, 0.082)
    add_rbox(bm, 0.009, 0.022, 0.016, 0.003,
             cmat((wcx, wcy + 0.008, wcz), (1, 0, 0), (0, 1, 0)),
             MAT_OEM_WHITE, cuts=2)
    add_cyl(bm, cp(wcx, wcy + 0.018, wcz + 0.010), cp(wcx, wcy + 0.030, wcz + 0.010), 0.007, 0.006, MAT_OEM_WHITE, nseg=12)
    add_cyl(bm, cp(wcx, wcy + 0.018, wcz - 0.010), cp(wcx, wcy + 0.030, wcz - 0.010), 0.007, 0.006, MAT_OEM_WHITE, nseg=12)

    # Twin tiny molded clip tabs on rear-bottom seam (visible in 05_top, 06_bottom, 00_hero)
    for tx, tz in ((0.178, -0.285), (-0.188, -0.276)):
        ytb = _eval_y_bot(tx, tz)
        add_rbox(bm, 0.006, 0.016, 0.006, 0.002,
                 cmat((cx + tx, ytb + 0.016, cz + tz), (1, 0, 0), (0, 1, 0)),
                 MAT_HDPE_CHARCOAL, cuts=1)

    # Clean 32-segment lathe circular molded dimple boss just ahead of rear dome (05_ref_top & 00_ref_45deg_hero!)
    dimp_x, dimp_z = cx - 0.015, cz - 0.150
    dimp_y = _eval_y_top(-0.015, -0.150)
    add_lathe_c(
        bm,
        [(0.001, -0.014), (0.036, -0.014), (0.032, 0.003), (0.025, 0.011), (0.018, 0.011), (0.015, 0.006), (0.001, 0.006)],
        cp(dimp_x, dimp_y, dimp_z), cd(0, 1, 0), MAT_HDPE_CHARCOAL, nseg=32, cap0=True, cap1=True,
    )


def build_fuel_tank_64l(mats):
    """Object 1: Sculpted 64L Blow-Molded HDPE Front Fuel Tank + Blue Brackets + Top Flange & Breathers."""
    bm = bmesh.new()
    _add_tank_shell(bm)
    _add_blue_left_bracket(bm)
    _add_blue_top_vent_plate(bm)
    _add_pump_flange_and_hoses(bm)
    return finalize_part("Fuel_Tank_64L_991", bm, mats, sharp_deg=44.0)


def build_fuel_filler_neck(mats):
    """Object 2: S-Curved Right-Fender Filler Neck (99120104416), Grey Grommet, Green Vent Valve,
    Stainless Collar + Mounting Ear, Ribbed Twist Cap & Twin Parallel Breather Lines."""
    bm = bmesh.new()
    cx, cz, yf = P["cx"], P["cz"], P["y_floor"]

    pts = [cp(cx + dx, yf + dy, cz + dz) for dx, dy, dz in P["neck_pts"]]
    # Main S-curved black blow-molded filler neck tube (pts[0]..pts[5])
    main_path = catmull(pts[:6], samples_per_seg=12)
    r_main = P["neck_r_main"]
    # Smoothly flare near pts[5] into upper bell
    radii = []
    n_p = len(main_path)
    for i in range(n_p):
        u = i / max(1, n_p - 1)
        flare = _smoothstep(0.84, 1.0, u)
        radii.append(r_main + (P["neck_r_bell"] - r_main) * flare)
    old_f = set(bm.faces)
    sweep_bm(bm, main_path, radii, nseg=24, cap0=True, cap1=True)
    _tag_new(bm, old_f, MAT_HDPE_CHARCOAL, smooth=True)

    # Sleek grey rubber entry grommet + stainless worm clamp seated cleanly at tank shoulder exit (pts[1])
    g_orig = pts[1]
    g_dir = (pts[2] - pts[0]).normalized()
    add_lathe_c(
        bm,
        [(r_main * 0.85, -0.020), (0.030, -0.020), (0.031, -0.006), (0.027, 0.003), (r_main * 1.12, 0.011), (r_main * 0.85, 0.011)],
        g_orig, g_dir, MAT_GROMMET_GREY, nseg=28, closed=True,
    )
    # Stainless worm-drive clamp right outside grommet
    add_lathe_c(
        bm,
        [(r_main * 1.02, 0.010), (r_main * 1.24, 0.010), (r_main * 1.24, 0.022), (r_main * 1.02, 0.022)],
        g_orig, g_dir, MAT_STAINLESS, nseg=24, closed=True,
    )

    # Upper flared bell housing + brushed stainless collar + mounting ear + black ribbed twist cap
    bell_base = pts[5]
    cap_tip = pts[6]
    ax = (cap_tip - bell_base).normalized()
    L_top = (cap_tip - bell_base).length
    rb = P["neck_r_bell"]
    rc = P["neck_cap_r"]

    # Flared black bell neck housing (extends slightly back into tube to guarantee watertight overlap)
    bell_prof = [
        (r_main * 0.90, -0.028),
        (r_main * 1.15, -0.022),
        (rb * 0.92, -0.004),
        (rb * 1.02, L_top * 0.35),
        (rb * 1.00, L_top * 0.52),
        (rb * 0.88, L_top * 0.56),
    ]
    add_lathe_c(bm, bell_prof, bell_base, ax, MAT_HDPE_CHARCOAL, nseg=28, cap0=True, cap1=True)

    # Raised retention ring collar just below bell
    add_lathe_c(bm, [(r_main * 0.95, -0.038), (r_main * 1.28, -0.038), (r_main * 1.28, -0.030), (r_main * 0.95, -0.030)],
                bell_base, ax, MAT_COMPOSITE, nseg=24, closed=True)

    # Brushed stainless slotted clamping collar around upper neck
    collar_prof = [
        (rb * 0.92, L_top * 0.44),
        (rc * 1.01, L_top * 0.44),
        (rc * 1.03, L_top * 0.72),
        (rb * 0.92, L_top * 0.72),
    ]
    add_lathe_c(bm, collar_prof, bell_base, ax, MAT_STAINLESS, nseg=28, closed=True)

    # Flat stainless mounting ear tab sticking out on the upper-inboard (+X, +Y) side of collar
    tab_origin = bell_base + ax * (L_top * 0.58)
    # Direction perpendicular to ax, pointing toward (+X, +Y, 0) in Car Space
    up_in = cd(0.75, 0.65, -0.10)
    tab_dir = (up_in - ax * up_in.dot(ax)).normalized()
    tab_mat = frame_matrix(tab_origin + tab_dir * (rc * 1.25), tab_dir, ax)
    add_rbox(bm, 0.024, 0.011, 0.0025, 0.001, tab_mat, MAT_STAINLESS, cuts=2)
    # Bolt hole ring visual detail on ear tip
    add_cyl(bm, tab_origin + tab_dir * (rc * 1.62) - ax * 0.003,
            tab_origin + tab_dir * (rc * 1.62) + ax * 0.003, 0.0055, 0.0055, MAT_DARK_STEEL, nseg=14)

    # Black molded ribbed twist fuel cap (991201241)
    cap_prof = [
        (rc * 0.92, L_top * 0.70),
        (rc * 1.05, L_top * 0.72),
        (rc * 1.05, L_top * 0.98),
        (rc * 0.96, L_top * 1.08),
        (rc * 0.80, L_top * 1.12),
        (0.001, L_top * 1.12),
    ]
    add_lathe_c(bm, cap_prof, bell_base, ax, MAT_COMPOSITE, nseg=28, cap0=True, cap1=True)
    # Central grip bar across top of twist cap
    bar_mat = frame_matrix(bell_base + ax * (L_top * 1.08), tab_dir, ax)
    add_rbox(bm, rc * 0.82, 0.009, 0.009, 0.0025, bar_mat, MAT_COMPOSITE, cuts=2)

    # Emerald green vent/purge check valve protruding from upper bell toward (+X, -Y, -Z)
    gv_base = bell_base + ax * (L_top * 0.30) + tab_dir * (rb * 0.85)
    gv_dir = cd(0.72, -0.45, -0.52)
    # Connecting boss into bell housing
    add_cyl(bm, bell_base + ax * (L_top * 0.25), gv_base + gv_dir * 0.010, 0.011, 0.011, MAT_OEM_GREEN, nseg=16)
    # Round flat green valve drum disc
    drum_ax = ax.cross(gv_dir).normalized()
    add_cyl(bm, gv_base - drum_ax * 0.009, gv_base + drum_ax * 0.009, 0.016, 0.016, MAT_OEM_GREEN, nseg=20)
    # Barbed green outlet nipple pointing down-inboard
    add_lathe_c(
        bm,
        [(0.008, 0.0), (0.008, 0.016), (0.006, 0.018), (0.0075, 0.024), (0.0055, 0.028), (0.0065, 0.036), (0.005, 0.042)],
        gv_base + gv_dir * 0.010, gv_dir, MAT_OEM_GREEN, nseg=16, cap0=True, cap1=True,
    )

    # Twin thin black PA12 breather/vapor hoses sweeping from tank top right shoulder up into bell collar
    fx = cx + P["flange_x"]
    fz = cz + P["flange_z"]
    fy = _eval_y_top(P["flange_x"], P["flange_z"]) + 0.006
    r_elb_end = cp(fx - 0.040, fy + 0.023, fz + 0.048)
    wcx, wcz = cx - 0.242, cz + 0.082
    wcy = _eval_y_top(-0.242, 0.082)

    # Upper breather hose: flange right elbow -> across top -> curves alongside neck -> bell (strictly below Y=0.58!)
    hose1 = [
        r_elb_end,
        cp(cx - 0.085, fy + 0.010, cz + 0.040),
        cp(cx - 0.155, _eval_y_top(-0.155, 0.020) + 0.010, cz + 0.020),
        cp(cx - 0.225, _eval_y_top(-0.210, 0.000) + 0.012, cz - 0.010),
        cp(cx - 0.310, yf + 0.182, cz - 0.045),
        bell_base - ax * 0.028 + tab_dir * 0.014,
        bell_base + ax * 0.005,
    ]
    add_tube_c(bm, hose1, 0.0046, mat_idx=MAT_COMPOSITE, spline=True, nseg=10)

    # Secondary lower vapor line: white double clip tower -> hugs underside/inboard of neck -> bell
    hose2 = [
        cp(wcx, wcy + 0.008, wcz - 0.006),
        cp(cx - 0.245, wcy + 0.014, cz - 0.015),
        cp(cx - 0.315, yf + 0.168, cz - 0.050),
        bell_base - ax * 0.032 + tab_dir * 0.006,
        bell_base + ax * 0.002,
    ]
    add_tube_c(bm, hose2, 0.0042, mat_idx=MAT_COMPOSITE, spline=True, nseg=10)

    return finalize_part("Fuel_Filler_Neck_991", bm, mats, sharp_deg=42.0)


def build_fuel_supply_lines(mats):
    """Object 3 (extra_export_objs): Underbody center-tunnel supply & return hardlines + clips to MA1.03 engine."""
    bm = bmesh.new()
    cx, cz = P["cx"], P["cz"]
    fx = cx + P["flange_x"]
    fz = cz + P["flange_z"]
    fy = _eval_y_top(P["flange_x"], P["flange_z"]) + 0.006

    # Supply hardline: exits tank rear at Z=1.025 -> drops straight down at Z=1.010 (ahead of BIW firewall toe-board!)
    # -> runs under toe-board (Y=0.186) -> inside open BIW tunnel (Y=0.228) -> climbs BEHIND tunnel (Z=-0.855) & INSIDE rear bulkhead (X<=0.222)!
    supply_pts = [
        cp(fx - 0.020, fy + 0.014, fz + 0.006),
        cp(fx - 0.016, fy + 0.010, 1.020),
        cp(0.028, 0.186, 1.005),
        cp(0.032, 0.186, 0.700),
        cp(0.032, 0.228, 0.560),
        cp(0.032, 0.228, -0.600),
        cp(0.032, 0.228, -0.844),
        cp(0.208, 0.245, -0.846),
        cp(0.208, 0.532, -0.848),
        cp(0.208, 0.532, -1.345),
        cp(0.208, 0.562, -1.398),
    ]
    add_tube_c(bm, supply_pts, 0.0066, mat_idx=MAT_STAINLESS, spline=False, bend=0.014, nseg=14)

    # Paired vapor / return line from blue quick-connect port -> parallel down open BIW center tunnel
    return_pts = [
        cp(fx + 0.004, fy + 0.014, fz + 0.014),
        cp(fx + 0.008, fy + 0.010, 1.020),
        cp(0.048, 0.186, 1.005),
        cp(0.052, 0.186, 0.700),
        cp(0.052, 0.228, 0.560),
        cp(0.052, 0.228, -0.600),
        cp(0.052, 0.228, -0.844),
        cp(0.222, 0.245, -0.846),
        cp(0.222, 0.532, -0.848),
        cp(0.222, 0.532, -1.345),
        cp(0.222, 0.562, -1.398),
    ]
    add_tube_c(bm, return_pts, 0.0058, mat_idx=MAT_DARK_STEEL, spline=False, bend=0.014, nseg=14)

    # Underbody tunnel & PDK-flank retention clip blocks clamping both lines together (0 floating!)
    for (xc, yc, cz_clip) in (
        (0.042, 0.228, 0.38),
        (0.042, 0.228, 0.02),
        (0.042, 0.228, -0.36),
        (0.215, 0.532, -1.04),
        (0.215, 0.532, -1.26),
    ):
        add_rbox(bm, 0.018, 0.011, 0.011, 0.003,
                 cmat((xc, yc, cz_clip), (1, 0, 0), (0, 1, 0)),
                 MAT_COMPOSITE, cuts=2)

    return finalize_part("Fuel_Supply_Lines_991", bm, mats, sharp_deg=42.0)


def build_all():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    mats = build_fuel_materials()
    tank_obj = build_fuel_tank_64l(mats)
    filler_obj = build_fuel_filler_neck(mats)
    lines_obj = build_fuel_supply_lines(mats)
    return tank_obj, filler_obj, lines_obj, mats


def main():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    round_tag = argv[0] if len(argv) > 0 else "round_1"
    mode = argv[1] if len(argv) > 1 else "fit"

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    round_dir = OUT_DIR / round_tag
    round_dir.mkdir(parents=True, exist_ok=True)

    tank_obj, filler_obj, lines_obj, mats = build_all()
    core_objs = [tank_obj, filler_obj]
    all_objs = [tank_obj, filler_obj, lines_obj]

    if mode == "audit":
        rep = audit_assembly(all_objs, out_dir=str(round_dir), gap_tol=0.008, symmetry_axis=None)
        print("AUDIT_RESULT", json.dumps({
            "passed": rep["passed"],
            "triangles": rep["triangles"],
            "floating_groups": rep["floating_groups"],
            "inverted_normals": rep["inverted_normals"],
            "non_manifold": rep.get("non_manifold", []),
        }))
        return

    if mode in ("fit", "fitfast"):
        # First audit all 3 objects so we immediately catch any floating/inverted parts
        rep = audit_assembly(all_objs, out_dir=str(round_dir), gap_tol=0.008, symmetry_axis=None)
        print(f"AUDIT passed={rep['passed']} tris={rep['triangles']} floating={len(rep['floating_groups'])} inv={len(rep['inverted_normals'])} nm={len(rep.get('non_manifold', []))}")

        # Hide extra underbody lines during 7-view tank IoU fitting
        lines_obj.hide_viewport = True
        lines_obj.hide_render = True

        # Determine hero search grid around studio 3/4 rear-above angle (az ~ 170..205, el ~ 26..40)
        hero_az = [170, 178, 185, 192, 200]
        hero_el = (26, 32, 38)
        prev_fit = OUT_DIR / "round_6" / "camera_fit.json"
        if mode == "fitfast" and prev_fit.exists():
            try:
                pf = json.loads(prev_fit.read_text(encoding="utf-8")).get("hero", {})
                if "az" in pf and "el" in pf:
                    az0 = int(round(pf["az"]))
                    el0 = int(round(pf["el"]))
                    hero_az = [az0 - 8, az0 - 4, az0, az0 + 4, az0 + 8]
                    hero_el = (max(12, el0 - 6), el0, min(64, el0 + 6))
            except Exception:
                pass

        specs = build_7view_fit_specs(REFS_DIR, hero_az_grid=hero_az, hero_el_grid=hero_el)
        verts = gather_verts(core_objs)
        stage = setup_stage(float(verts[:, 2].min()))
        fit_views(stage, verts, specs, str(round_dir), fast=(mode == "fitfast"))

        # Compose live progress sheet (e.g. 00_round_1_progress_sheet.jpg)
        sheet_name = f"00_{round_tag}_progress_sheet.jpg"
        pretty_tag = round_tag.replace("_", " ").title()
        compose_round_sheet(SLUG, pretty_tag, round_dir, OUT_DIR / sheet_name)
        return

    if mode == "all":
        # Use round_dir (which should be the latest converged fit round dir) for final studio camera views
        fit_dir = round_dir
        if not (fit_dir / "camera_fit.json").exists():
            # Fallback to latest round_* with camera_fit.json
            cands = sorted(OUT_DIR.glob("round_*/camera_fit.json"))
            if cands:
                fit_dir = cands[-1].parent
        meta = bake_export_and_render_7views(
            slug=SLUG,
            objs=core_objs,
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
            extra_export_objs=[lines_obj],
        )
        print("ALL_META", json.dumps(meta))
        return


if __name__ == "__main__":
    main()
