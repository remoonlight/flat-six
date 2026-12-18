# -*- coding: utf-8 -*-
"""2012 Porsche 911 Carrera S (991.1, RWD) Complete Rear Axle 5-Link Suspension & Cast-Aluminum Subframe Cradle (v2).

Museum-grade reference-fitted procedural Blender 4.3 assembly authored directly in 991.1 Car Space
via `cp(x, y_up, z_fwd) -> Blender (x, -z_fwd, y_up)` with 3 clean FlatSix-selectable objects:
  1. Rear_Subframe_Cradle  (99133126106 cast-alu subframe, forward arms, rear towers, ribbed crossbeams,
                            twin diagonal V-braces, rear anti-roll bar + bushing clamps + drop links)
  2. Rear_5Link_Left       (+X Car Left: webbed lower wishbone, front/rear curved upper camber arms,
                            toe link, rear lower link, cast upright 99133111103, 5-lug hub, PASM coilover)
  3. Rear_5Link_Right      (-X Car Right: exact mirror)

CLI modes:
    blender -b --factory-startup --python build_991_rear_susp_v2.py -- <round_dir> <mode> [samples]
    mode in: audit | preview | fit | fitfast | all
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
    HUB_Y,
    MAT_BRASS,
    MAT_CAST_ALU,
    MAT_CAVITY,
    MAT_COMPOSITE,
    MAT_DARK_STEEL,
    MAT_FORGED_ALU,
    MAT_HARDWARE,
    MAT_RUBBER,
    MAT_SPRING_RED,
    MAT_STAINLESS,
    REAR_AXLE_Z,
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
    render_view,
    setup_cycles,
    setup_stage,
    sph,
    sweep_bm,
)

SLUG = "04b_rear_suspension"
REFS_DIR = STAGE2_ROOT / SLUG / "refs"
OUT_DIR = STAGE3_ROOT / SLUG
EXPORT_GLB = BENCH_DIR / "rear-susp-991-v2.glb"
EXPORT_BLEND = BENCH_DIR / "rear-susp-991-v2.blend"

# Reuse slot MAT_SPRING_RED (index 9) as satin black powder-coated spring / sway-bar / V-brace steel
MAT_BLACK_COAT = MAT_SPRING_RED

# =============================================================================
# PARAMETRIC DIMENSIONS (991.1 Car Space, metres: +X=Left, +Y=Up, +Z=Front)
# Anchored to exact FlatSix mating constants:
#   Hub outer face X = ±0.750, HUB_Y = 0.340, REAR_AXLE_Z = -1.212
#   PDK clearance bay: X in [-0.22, +0.22] open above Y = 0.225
# =============================================================================
P = dict(
    # Master mating anchors (fixed)
    hub_x_outer=0.750,         # Outer spigot face of 5-lug hub (REAR/TOP master width = 1.500 m)
    hub_flange_x=0.730,        # Outer machined face of 5-lug wheel flange
    hub_y=HUB_Y,               # 0.340 m
    hub_z=REAR_AXLE_Z,         # -1.212 m
    hub_flange_r=0.079,        # 158 mm dia 5x130 hub flange (LEFT/REAR)
    hub_spigot_r=0.036,        # 71.6 mm Porsche centerbore pilot

    # Front crossbeam & sweeping forward mounting arms (TOP/BOTTOM/FRONT/LEFT)
    front_beam_z=-0.972,       # Centerline Z of front subframe crossbeam
    front_beam_y=0.203,        # Center dip Y (< 0.225 PDK oil pan clearance in |X|<0.22)
    front_beam_hw=0.366,       # Half-width to corner bushing boss
    front_beam_h=0.040,        # Crossbeam vertical height at center (Y = 0.183..0.223)
    front_beam_d=0.076,        # Crossbeam fore-aft depth
    front_beam_arch_y=0.082,   # Smooth arch staying cleanly beneath BIW rear seat pan (Y=0.365)!
    front_boss_x=0.310,        # Vertical front subframe-to-body bushing boss X
    front_boss_z=-0.955,       # Vertical front boss Z
    fwd_arm_tip_x=0.455,       # Forward sweeping arm bushing barrel X (aligns with BIW rear_subframe_FL!)
    fwd_arm_tip_y=0.220,       # Forward bushing barrel center Y (strictly beneath BIW rear seat pan & floor!)
    fwd_arm_tip_z=-0.885,      # Forwardmost arm tip Z (strictly behind BIW cabin floorpan Z>=-0.835!)
    fwd_arm_eye_r=0.037,       # Outer radius of forward bushing barrel
    fwd_arm_eye_w=0.058,       # Width of forward bushing barrel

    # Rear crossbeam & tall rear chassis-mount towers (Car-Space aligned cleanly ahead of real-length MA1.03 banks Z=-1.379!)
    rear_beam_z=-1.320,        # Centerline Z of rear crossbeam (clears MA1.03 & crankcase completely!)
    rear_beam_y=0.194,         # Center dip Y (top 0.212 < 0.214 MA1.03 crankcase/bellhousing bottom!)
    rear_beam_hw=0.373,        # Half-width to rear mount bosses
    rear_beam_h=0.036,         # Vertical thickness at center (Y = 0.183..0.219)
    rear_beam_d=0.062,         # Fore-aft depth (rear edge -1.351 -> 28mm clear ahead of MA1.03 bank -1.379!)
    rear_beam_arch_y=0.138,    # Full gullwing upward sweep outside |X|>0.236 into rear towers!
    rear_boss_x=0.335,         # Rear vertical chassis-mount boss X (BOTTOM white rings)
    rear_boss_z=-1.316,        # Rear vertical boss Z
    rear_tower_x=0.365,        # Tall sculpted rear subframe tower X
    rear_tower_top_y=0.405,    # Top of rear tower mount plateau (clears arched BIW rear side member!)
    rear_tower_arm_x=0.450,    # Outward cantilevered rear-mount arm tip X
    rear_tower_arm_z=-1.322,   # Rear cantilevered arm tip Z
    rear_hole_y=0.285,         # Lightening hole center Y in rear gusset plate

    # Twin matte-black diagonal V-braces underneath (TOP/BOTTOM/REAR/FRONT)
    vbrace_front_x=0.052,      # Narrow front anchor X on rear edge of front crossbeam
    vbrace_front_z=-1.008,     # Front anchor Z
    vbrace_rear_x=0.295,       # Wide rear anchor X on front edge of rear crossbeam
    vbrace_rear_z=-1.320,      # Rear anchor Z
    vbrace_y=0.197,            # Underside height (clears PDK pan!)
    vbrace_r=0.012,            # Tube radius

    # Matte-black rear anti-roll bar & vertical drop links (clears MA1.03 crankcase & banks!)
    arb_z=-1.338,              # Main bar Z tucked behind rear crossbeam (clears MA1.03 crankcase -1.358 & banks -1.379!)
    arb_y_mid=0.190,           # Center sag Y (top 0.202 < 0.214 MA1.03 crankcase bottom!)
    arb_y_clamp=0.222,         # Y at rubber bushing clamps
    arb_clamp_x=0.381,         # Bushing clamp X
    arb_end_x=0.554,           # Outer S-cranked end X
    arb_end_y=0.234,           # Outer end Y
    arb_end_z=-1.318,          # Outer end Z
    arb_r=0.012,               # 24 mm dia spring steel bar
    droplink_top_y=0.342,      # Drop link upper ball-joint attachment Y

    # Subframe inner suspension clevis anchor points (per side)
    clev_fl_x=0.380, clev_fl_y=0.244, clev_fl_z=-1.028,   # Front-lower wishbone inner
    clev_rl_x=0.394, clev_rl_y=0.238, clev_rl_z=-1.344,   # Rear-lower wishbone inner
    clev_fu_x=0.382, clev_fu_y=0.392, clev_fu_z=-1.022,   # Front-upper camber arm inner
    clev_ru_x=0.388, clev_ru_y=0.390, clev_ru_z=-1.338,   # Rear-upper camber arm inner
    clev_toe_x=0.408, clev_toe_y=0.324, clev_toe_z=-1.136, # Toe link inner

    # Upright outer suspension clevis points (per side)
    up_x=0.668,                # Cast upright core center X
    up_fl_x=0.638, up_fl_y=0.225, up_fl_z=-1.140,         # Front-lower upright ear
    up_rl_x=0.638, up_rl_y=0.225, up_rl_z=-1.272,         # Rear-lower upright ear
    up_fu_x=0.635, up_fu_y=0.436, up_fu_z=-1.138,         # Front-upper upright ear
    up_ru_x=0.635, up_ru_y=0.436, up_ru_z=-1.272,         # Rear-upper upright ear
    up_toe_x=0.635, up_toe_y=0.326, up_toe_z=-1.136,      # Toe link outer ear

    # PASM Coilover Strut (nests cleanly INSIDE hollow BIW rear_strut_tower_L/R [+-0.530, 0.770, -1.165]!)
    strut_bot_x=0.546,         # Lower eye X inside upright/wishbone pocket
    strut_bot_y=0.268,         # Lower eye Y
    strut_bot_z=-1.124,        # Clears CV shaft & outer boot cleanly!
    strut_top_x=0.528,         # Centered inside hollow BIW rear strut tower (0.530 m)!
    strut_top_y=0.716,         # Top plate & studs sit strictly inside hollow BIW rear tower (0.750 m)!
    strut_top_z=-1.148,        # Centered inside BIW tower while clearing CV axle!
    damper_r=0.020,            # Silver damper body radius
    perch_u=0.425,             # Lower spring perch position along strut [0..1]
    spring_top_u=0.905,        # Upper spring seat along strut
    spring_coil_r=0.032,       # Fits cleanly inside hollow cast-Al BIW rear tower!
    spring_wire_r=0.0068,      # Coil wire radius
    spring_turns=7.2,          # Helical turns
    top_plate_r=0.052,         # 3-stud aluminum top mount radius
)


# =============================================================================
# CUSTOM PROCEDURAL HARD-SURFACE BMESH HELPERS (100% WATERTIGHT & MANIFOLD)
# =============================================================================
def _tag_new(bm, old_f, mat_idx: int, smooth: bool = True):
    for f in bm.faces:
        if f not in old_f:
            f.material_index = mat_idx
            f.smooth = smooth


def add_profile_sweep(bm, path_car, profile_2d, scales=None, up_hint_car=(0, 1, 0), mat_idx=MAT_CAST_ALU, smooth=True):
    """Sweep a closed 2D cross-section [(u, v), ...] in local (side, up) plane along a 3D Car-Space path.
    Watertight with planar end caps."""
    pts = [cp(*p) for p in path_car]
    n_pts = len(pts)
    if n_pts < 2:
        return
    up_ref = cd(*up_hint_car)
    if scales is None:
        scales = [(1.0, 1.0)] * n_pts
    n_prof = len(profile_2d)
    old_f = set(bm.faces)
    rings = []
    for i, p in enumerate(pts):
        if i == 0:
            t = (pts[1] - pts[0]).normalized()
        elif i == n_pts - 1:
            t = (pts[-1] - pts[-2]).normalized()
        else:
            t = ((pts[i + 1] - pts[i]).normalized() + (pts[i] - pts[i - 1]).normalized())
            t = t.normalized() if t.length > 1e-6 else (pts[i + 1] - pts[i - 1]).normalized()
        # Keep frame consistently oriented using up_ref
        u_dir = t.cross(up_ref)
        if u_dir.length < 1e-4:
            u_dir = perp(t)
        else:
            u_dir.normalize()
        v_dir = u_dir.cross(t).normalized()
        su, sv = scales[i]
        ring = [bm.verts.new(p + u_dir * (pu * su) + v_dir * (pv * sv)) for (pu, pv) in profile_2d]
        rings.append(ring)
    for a, b in zip(rings[:-1], rings[1:]):
        for k in range(n_prof):
            k2 = (k + 1) % n_prof
            bm.faces.new((a[k], a[k2], b[k2], b[k]))
    bm.faces.new(list(reversed(rings[0])))
    bm.faces.new(rings[-1])
    _tag_new(bm, old_f, mat_idx, smooth=smooth)


def ibeam_profile(w=1.0, h=1.0, flange=0.26, web=0.42):
    """Sculpted forged-aluminum I-beam cross-section (12-vert chamfered H/I shape)."""
    hw, hh = w * 0.5, h * 0.5
    ww = hw * web
    fh = hh * (1.0 - flange)
    return [
        (-hw, -hh), (hw, -hh),
        (hw, -fh), (ww, -fh * 0.85),
        (ww, fh * 0.85), (hw, fh),
        (hw, hh), (-hw, hh),
        (-hw, fh), (-ww, fh * 0.85),
        (-ww, -fh * 0.85), (-hw, -fh),
    ]


def stadium_profile(w=1.0, h=1.0, n=12):
    """Smooth oval/stadium cross-section for cast-aluminum arms and subframe beams."""
    hw, hh = w * 0.5, h * 0.5
    pts = []
    for k in range(n):
        ang = TAU * k / n
        c, s = math.cos(ang), math.sin(ang)
        # Squircle (superellipse m=3) for crisp machined-flat edges with rounded corners
        cx = math.copysign(abs(c) ** 0.72, c) * hw
        cy = math.copysign(abs(s) ** 0.72, s) * hh
        pts.append((cx, cy))
    return pts


def add_bushing_eye(bm, center_car, axis_car, r_out, width, r_rub=None, r_in=None,
                    mat_housing=MAT_CAST_ALU, add_bolt=True, bolt_side=1):
    """Authentic cast/forged aluminum bushing eye + black EPDM rubber + steel sleeve + optional bolt."""
    c = cp(*center_car)
    ax = cd(*axis_car)
    if r_rub is None:
        r_rub = r_out * 0.66
    if r_in is None:
        r_in = r_out * 0.34
    hw = width * 0.5
    # Outer aluminum eye with chamfered rims
    prof_out = [
        (r_out * 0.84, -hw),
        (r_out, -hw * 0.82),
        (r_out, hw * 0.82),
        (r_out * 0.84, hw),
    ]
    add_lathe_c(bm, prof_out, c, ax, mat_idx=mat_housing, nseg=24, cap0=True, cap1=True)
    # Recessed black EPDM rubber bushing core (protruding slightly 2 mm for visual crispness)
    add_cyl(bm, c - ax * (hw + 0.003), c + ax * (hw + 0.003), r_rub, r_rub, mat_idx=MAT_RUBBER, nseg=20)
    # Protruding machined steel inner crush sleeve
    add_cyl(bm, c - ax * (hw + 0.008), c + ax * (hw + 0.008), r_in, r_in, mat_idx=MAT_HARDWARE, nseg=16)
    # Center dark bolt bore
    add_cyl(bm, c - ax * (hw + 0.009), c + ax * (hw + 0.009), r_in * 0.52, r_in * 0.52, mat_idx=MAT_CAVITY, nseg=12)
    if add_bolt:
        s = float(bolt_side)
        add_bolt_c(bm, c + ax * s * (hw + 0.007), ax * s, size=r_in * 0.95, head_h=0.007, shank=0.004, mat_idx=MAT_HARDWARE)
        add_bolt_c(bm, c - ax * s * (hw + 0.007), -ax * s, size=r_in * 0.90, head_h=0.006, shank=0.003, mat_idx=MAT_HARDWARE)


def add_clevis_bracket(bm, center_car, axis_car, base_dir_car, r_ear=0.024, gap=0.036, ear_t=0.011,
                       depth=0.042, mat_idx=MAT_CAST_ALU, add_bolt=True):
    """Double-shear cast aluminum clevis bracket with twin ears, gusseted saddle, and through-bolt."""
    c = cp(*center_car)
    ax = cd(*axis_car)
    bd = cd(*base_dir_car)
    # Make bd orthogonal to ax
    bd = (bd - ax * bd.dot(ax)).normalized()
    side = ax.cross(bd).normalized()
    m_base = frame_matrix(c + bd * (depth * 0.52), ax, bd)
    # Connecting saddle base behind the two ears
    add_rbox(bm, gap * 0.5 + ear_t * 1.05, r_ear * 0.95, depth * 0.32, 0.005, m_base, mat_idx=mat_idx, cuts=3)
    # Twin ears
    for s in (-1.0, 1.0):
        ear_c = c + ax * s * (gap * 0.5 + ear_t * 0.5)
        add_cyl(bm, ear_c - ax * (ear_t * 0.5), ear_c + ax * (ear_t * 0.5), r_ear, r_ear, mat_idx=mat_idx, nseg=20)
        # Rectangular tang joining ear to saddle
        m_t = frame_matrix(ear_c + bd * (depth * 0.28), ax, bd)
        add_rbox(bm, ear_t * 0.5, r_ear * 0.88, depth * 0.34, 0.003, m_t, mat_idx=mat_idx, cuts=2)
    if add_bolt:
        half_span = gap * 0.5 + ear_t
        add_cyl(bm, c - ax * half_span, c + ax * half_span, r_ear * 0.36, r_ear * 0.36, mat_idx=MAT_HARDWARE, nseg=12)
        add_bolt_c(bm, c + ax * (half_span - 0.001), ax, size=r_ear * 0.48, head_h=0.007, shank=0.004, mat_idx=MAT_HARDWARE)
        add_bolt_c(bm, c - ax * (half_span - 0.001), -ax, size=r_ear * 0.45, head_h=0.006, shank=0.003, mat_idx=MAT_HARDWARE)


def add_forged_link(bm, p0_car, p1_car, mid_pts_car=None, w=0.026, h=0.022,
                    r_eye0=0.024, r_eye1=0.024, eye_w0=0.036, eye_w1=0.034,
                    axis0=(0, 0, 1), axis1=(0, 0, 1), mat_idx=MAT_FORGED_ALU,
                    up_hint=(0, 1, 0), profile="ibeam", bolts=(True, True)):
    """Sculpted forged-aluminum suspension link with curved I-beam shaft and pressed-in rubber bushing eyes."""
    ctrl = [p0_car] + (list(mid_pts_car) if mid_pts_car else []) + [p1_car]
    if len(ctrl) == 2:
        p0, p1 = Vector(p0_car), Vector(p1_car)
        ctrl = [p0_car, tuple((p0 + p1) * 0.5), p1_car]
    # Catmull-Rom in Car Space
    path_v = catmull([Vector(p) for p in ctrl], samples_per_seg=10)
    path_car = [(v.x, v.y, v.z) for v in path_v]
    n = len(path_car)
    scales = []
    for i in range(n):
        u = i / max(1, n - 1)
        # Slightly flare near the ends into the bushing eyes
        flare = 1.0 + 0.18 * (2.0 * abs(u - 0.5)) ** 2.2
        scales.append((w * flare, h * (1.0 + 0.10 * (2.0 * abs(u - 0.5)) ** 2)))
    prof = ibeam_profile(1.0, 1.0, flange=0.28, web=0.40) if profile == "ibeam" else stadium_profile(1.0, 1.0, n=12)
    add_profile_sweep(bm, path_car, prof, scales=scales, up_hint_car=up_hint, mat_idx=mat_idx, smooth=True)
    add_bushing_eye(bm, p0_car, axis0, r_eye0, eye_w0, mat_housing=mat_idx, add_bolt=bolts[0])
    add_bushing_eye(bm, p1_car, axis1, r_eye1, eye_w1, mat_housing=mat_idx, add_bolt=bolts[1])


def add_ribbed_crossbeam(bm, z_c, y_c, hw, depth, height, bow_z=0.0, dip_y=0.0,
                         n_bays=6, mat_idx=MAT_CAST_ALU, drain_holes=True, pdk_flat_x=0.236):
    """Sculpted cast-aluminum subframe crossbeam with flat low PDK-clearing center bay (|X|<=0.222),
    authentic gullwing upward arch outside |X|>0.222, top deck, front/rear flanges, and recessed underside waffle pockets."""
    n_seg = 32
    xs = [-hw + (2.0 * hw) * i / n_seg for i in range(n_seg + 1)]

    def beam_yz(x):
        ax = abs(x)
        t = ax / max(hw, 1e-4)
        # Strictly flat inside PDK clearance bay (|X| <= pdk_flat_x), then smooth gullwing S-arch upward!
        if ax <= pdk_flat_x:
            dy = 0.0
        else:
            u = min(1.0, (ax - pdk_flat_x) / max(hw - pdk_flat_x, 1e-4))
            dy = dip_y * (3.0 * u * u - 2.0 * u * u * u)
        dz = bow_z * (1.0 - t * t)
        return y_c + dy, z_c + dz

    # Top plate (upper half of crossbeam)
    top_path = []
    top_scales = []
    for x in xs:
        y, z = beam_yz(x)
        t = abs(x) / max(hw, 1e-4)
        d_local = depth * (1.0 + 0.30 * (t ** 2.4))
        h_local = height * (1.0 + 0.35 * max(0.0, (abs(x) - pdk_flat_x) / max(hw - pdk_flat_x, 1e-4)) ** 1.5)
        top_path.append((x, y + h_local * 0.22, z))
        top_scales.append((d_local, h_local * 0.54))
    add_profile_sweep(bm, top_path, stadium_profile(1.0, 1.0, n=12), scales=top_scales,
                      up_hint_car=(0, 1, 0), mat_idx=mat_idx, smooth=True)

    # Front & rear lower perimeter flanges (creating deep recessed underside cavity!)
    flange_t = depth * 0.22
    for s_fb in (-1.0, 1.0):
        f_path = []
        f_scales = []
        for x in xs:
            y, z = beam_yz(x)
            t = abs(x) / max(hw, 1e-4)
            d_local = depth * (1.0 + 0.30 * (t ** 2.4))
            h_local = height * (1.0 + 0.35 * max(0.0, (abs(x) - pdk_flat_x) / max(hw - pdk_flat_x, 1e-4)) ** 1.5)
            f_path.append((x, y - h_local * 0.16, z + s_fb * (d_local * 0.5 - flange_t * 0.5)))
            f_scales.append((flange_t, h_local * 0.68))
        add_profile_sweep(bm, f_path, stadium_profile(1.0, 1.0, n=10), scales=f_scales,
                          up_hint_car=(0, 1, 0), mat_idx=mat_idx, smooth=True)

    # Transverse underside cast stiffening ribs (waffle bays visible in 06_ref_bottom.png!)
    for i in range(n_bays + 1):
        rx = -hw * 0.88 + (2.0 * hw * 0.88) * i / n_bays
        y, z = beam_yz(rx)
        t = abs(rx) / max(hw, 1e-4)
        d_local = depth * (1.0 + 0.30 * (t ** 2.4))
        m = cmat((rx, y - height * 0.16, z), (1, 0, 0), (0, 0, 1))
        add_rbox(bm, 0.006, height * 0.35, d_local * 0.45, 0.002, m, mat_idx=mat_idx, cuts=2)

    # Subtle diagonal X-rib at center bay (seen in bottom view of rear crossbeam!)
    yc0, zc0 = beam_yz(0.0)
    for ang_deg in (-38.0, 38.0):
        a = math.radians(ang_deg)
        m_diag = cmat((0.0, yc0 - height * 0.18, zc0), (math.cos(a), 0, math.sin(a)), (-math.sin(a), 0, math.cos(a)))
        add_rbox(bm, 0.0045, height * 0.30, depth * 0.42, 0.0015, m_diag, mat_idx=mat_idx, cuts=2)

    # Dark tooling / drain holes on top and front/rear faces (signature visual detail in TOP/REAR/FRONT!)
    if drain_holes:
        for sx in (-1.0, 1.0):
            hx = sx * hw * 0.40
            hy, hz = beam_yz(hx)
            add_cyl(bm, cp(hx, hy + height * 0.40, hz), cp(hx, hy + height * 0.49, hz),
                    0.009, 0.009, mat_idx=MAT_CAVITY, nseg=14)
            add_cyl(bm, cp(sx * 0.08, yc0 - 0.002, zc0 - depth * 0.46),
                    cp(sx * 0.08, yc0 - 0.002, zc0 + depth * 0.46),
                    0.006, 0.006, mat_idx=MAT_CAVITY, nseg=12)


# =============================================================================
# 1. REAR SUBFRAME CRADLE (Rear_Subframe_Cradle)
# =============================================================================
def build_subframe_cradle(mats):
    bm = bmesh.new()

    # 1A. Front crossbeam (clears PDK oil pan at Y=0.232; gullwing arch outside |X|>0.222; ribbed underside pockets)
    add_ribbed_crossbeam(
        bm,
        z_c=P["front_beam_z"],
        y_c=P["front_beam_y"],
        hw=P["front_beam_hw"],
        depth=P["front_beam_d"],
        height=P["front_beam_h"],
        bow_z=-0.014,
        dip_y=P["front_beam_arch_y"],
        n_bays=6,
        mat_idx=MAT_CAST_ALU,
        drain_holes=True,
    )

    # 1B. Rear crossbeam (low center bay under PDK/bellhousing, gullwing arches up at ends into rear towers)
    add_ribbed_crossbeam(
        bm,
        z_c=P["rear_beam_z"],
        y_c=P["rear_beam_y"],
        hw=P["rear_beam_hw"],
        depth=P["rear_beam_d"],
        height=P["rear_beam_h"],
        bow_z=-0.004,
        dip_y=P["rear_beam_arch_y"],
        n_bays=6,
        mat_idx=MAT_CAST_ALU,
        drain_holes=True,
    )

    # 1C. Left & Right Subframe Corner Castings, Sweeping Forward Arms, Tall Rear Towers & Clevises
    for s in (-1.0, 1.0):
        # --- Front vertical body-mount bushing boss (round boss seen in TOP & BOTTOM) ---
        fbx, fbz = s * P["front_boss_x"], P["front_boss_z"]
        fb_y = P["front_beam_y"] + P["front_beam_arch_y"] * 0.65
        add_cyl(bm, cp(fbx, fb_y - 0.055, fbz), cp(fbx, fb_y + 0.042, fbz),
                0.036, 0.034, mat_idx=MAT_CAST_ALU, nseg=24)
        add_cyl(bm, cp(fbx, fb_y - 0.057, fbz), cp(fbx, fb_y + 0.044, fbz),
                0.022, 0.022, mat_idx=MAT_FORGED_ALU, nseg=20)
        add_cyl(bm, cp(fbx, fb_y - 0.059, fbz), cp(fbx, fb_y + 0.046, fbz),
                0.010, 0.010, mat_idx=MAT_CAVITY, nseg=14)

        # --- Sweeping Forward Subframe Mounting Horn (stays strictly behind BIW floorpan Z=-0.835 & below Y=0.35!) ---
        fb_z0 = P["front_boss_z"]
        fz_t = P["fwd_arm_tip_z"]
        fwd_ctrl = [
            (s * (P["front_boss_x"] - 0.004), fb_y + 0.012, fb_z0 - 0.012),
            (s * (P["front_boss_x"] + 0.048), 0.255,        fb_z0 + (fz_t - fb_z0) * 0.38),
            (s * (P["front_boss_x"] + 0.102), 0.236,        fb_z0 + (fz_t - fb_z0) * 0.74),
            (s * P["fwd_arm_tip_x"],          P["fwd_arm_tip_y"], fz_t),
        ]
        fwd_v = catmull([Vector(p) for p in fwd_ctrl], samples_per_seg=10)
        fwd_path = [(v.x, v.y, v.z) for v in fwd_v]
        nf = len(fwd_path)
        fwd_scales = []
        for i in range(nf):
            u = i / max(1, nf - 1)
            w_loc = 0.072 * (1.0 - 0.45 * u) + 0.014 * (u ** 3)
            h_loc = 0.046 * (1.0 - 0.30 * u) + 0.010 * (u ** 3)
            fwd_scales.append((w_loc, h_loc))
        add_profile_sweep(bm, fwd_path, ibeam_profile(1.0, 1.0, flange=0.30, web=0.45),
                          scales=fwd_scales, up_hint_car=(0, 1, 0), mat_idx=MAT_CAST_ALU, smooth=True)
        # Sculpted upper shoulder rib flowing from front-upper clevis into forward arm (stays below BIW seat pan!)
        add_profile_sweep(
            bm,
            [(s * (P["clev_fu_x"] - 0.016), P["clev_fu_y"] - 0.025, P["clev_fu_z"] + 0.012),
             (s * (P["front_boss_x"] + 0.040), 0.295, fb_z0 + (fz_t - fb_z0) * 0.30),
             (s * (P["front_boss_x"] + 0.095), 0.245, fb_z0 + (fz_t - fb_z0) * 0.70)],
            stadium_profile(0.028, 0.026, n=10), up_hint_car=(0, 1, 0), mat_idx=MAT_CAST_ALU,
        )
        # Concave inner fillet gusset blending forward horn smoothly into front crossbeam
        add_profile_sweep(
            bm,
            [(s * 0.256, P["front_beam_y"] + 0.028, P["front_beam_z"] + 0.020),
             (s * 0.305, fb_y - 0.004, fb_z0 + 0.012),
             (s * 0.358, 0.250, fb_z0 + (fz_t - fb_z0) * 0.45)],
            stadium_profile(0.032, 0.028, n=10), up_hint_car=(0, 1, 0), mat_idx=MAT_CAST_ALU,
        )
        # Forward bushing barrel (horizontal-slightly-angled axis)
        add_bushing_eye(
            bm,
            (s * P["fwd_arm_tip_x"], P["fwd_arm_tip_y"], P["fwd_arm_tip_z"]),
            (s * 0.94, 0.0, -0.34),
            r_out=P["fwd_arm_eye_r"],
            width=P["fwd_arm_eye_w"],
            mat_housing=MAT_CAST_ALU,
            add_bolt=True,
            bolt_side=1,
        )

        # --- Front-Outer Subframe Corner Casting (bridges front crossbeam to front upper & lower clevises) ---
        fp_ctrl = [
            (s * P["front_beam_hw"], P["front_beam_y"] + P["front_beam_arch_y"] - 0.010, P["front_beam_z"] - 0.010),
            (s * (P["clev_fl_x"] - 0.008), P["clev_fl_y"] + 0.045, P["clev_fl_z"] + 0.015),
            (s * (P["clev_fu_x"] - 0.012), P["clev_fu_y"] - 0.005, P["clev_fu_z"] + 0.010),
        ]
        fp_v = catmull([Vector(p) for p in fp_ctrl], samples_per_seg=8)
        fp_path = [(v.x, v.y, v.z) for v in fp_v]
        add_profile_sweep(bm, fp_path, stadium_profile(1.0, 1.0, n=12),
                          scales=[(0.062, 0.048)] * len(fp_path),
                          up_hint_car=(0, 0, 1), mat_idx=MAT_CAST_ALU, smooth=True)
        # Lower vertical leg down from front crossbeam corner to front-lower clevis
        add_profile_sweep(
            bm,
            [(s * P["front_beam_hw"], P["front_beam_y"] + P["front_beam_arch_y"], P["front_beam_z"] - 0.010),
             (s * (P["clev_fl_x"] - 0.008), P["clev_fl_y"], P["clev_fl_z"])],
            stadium_profile(0.056, 0.046, n=10), up_hint_car=(0, 0, 1), mat_idx=MAT_CAST_ALU,
        )
        # Diagonal reinforcement gusset from front vertical boss into upper clevis
        add_profile_sweep(
            bm,
            [(fbx, fb_y + 0.018, fbz - 0.010),
             (s * (P["clev_fu_x"] - 0.016), P["clev_fu_y"] - 0.010, P["clev_fu_z"] + 0.020)],
            stadium_profile(0.042, 0.036, n=10),
            up_hint_car=(0, 0, 1), mat_idx=MAT_CAST_ALU,
        )

        # Front-lower and front-upper double-shear clevises on subframe
        add_clevis_bracket(bm, (s * P["clev_fl_x"], P["clev_fl_y"], P["clev_fl_z"]),
                           (0.22 * s, 0, 0.975), (-s, 0, 0.22),
                           r_ear=0.026, gap=0.042, ear_t=0.011, depth=0.044, mat_idx=MAT_CAST_ALU)
        add_clevis_bracket(bm, (s * P["clev_fu_x"], P["clev_fu_y"], P["clev_fu_z"]),
                           (0.22 * s, 0, 0.975), (-s, -0.15, 0.20),
                           r_ear=0.025, gap=0.040, ear_t=0.011, depth=0.044, mat_idx=MAT_CAST_ALU)

        # Toe-link inner clevis boss (extends slightly backward from front pillar at mid-height)
        add_profile_sweep(
            bm,
            [(s * (P["clev_fl_x"] - 0.010), P["clev_fl_y"] + 0.065, P["clev_fl_z"] - 0.015),
             (s * (P["clev_toe_x"] - 0.012), P["clev_toe_y"], P["clev_toe_z"])],
            stadium_profile(0.030, 0.028, n=10),
            up_hint_car=(0, 1, 0), mat_idx=MAT_CAST_ALU,
        )
        add_clevis_bracket(bm, (s * P["clev_toe_x"], P["clev_toe_y"], P["clev_toe_z"]),
                           (0, 0, 1), (-s, 0, 0.3),
                           r_ear=0.017, gap=0.026, ear_t=0.008, depth=0.028, mat_idx=MAT_CAST_ALU)

        # --- Rear vertical body-mount bushing boss (big white-ringed mounts in BOTTOM view!) ---
        rbx, rbz = s * P["rear_boss_x"], P["rear_boss_z"]
        rb_y = P["rear_beam_y"] + P["rear_beam_arch_y"] * 0.78
        add_cyl(bm, cp(rbx, P["rear_beam_y"] - 0.024, rbz), cp(rbx, rb_y + 0.036, rbz),
                0.040, 0.038, mat_idx=MAT_CAST_ALU, nseg=24)
        add_cyl(bm, cp(rbx, P["rear_beam_y"] - 0.027, rbz), cp(rbx, rb_y + 0.038, rbz),
                0.026, 0.026, mat_idx=MAT_FORGED_ALU, nseg=20)
        add_cyl(bm, cp(rbx, P["rear_beam_y"] - 0.029, rbz), cp(rbx, rb_y + 0.040, rbz),
                0.011, 0.011, mat_idx=MAT_CAVITY, nseg=14)

        # --- Tall Sculpted Rear Subframe Mounting Tower (signature vertical wing in REAR/LEFT/HERO!) ---
        tx = s * P["rear_tower_x"]
        tz = P["rear_beam_z"] - 0.008
        for col_dx, col_w in ((-0.036, 0.034), (0.036, 0.034)):
            c_ctrl = [
                (tx + s * col_dx * 1.15, P["rear_beam_y"] - 0.008, tz),
                (tx + s * col_dx * 1.05, P["rear_hole_y"],         tz - 0.008),
                (tx + s * col_dx * 0.72, P["rear_tower_top_y"] - 0.035, tz + 0.004),
            ]
            cv = catmull([Vector(p) for p in c_ctrl], samples_per_seg=7)
            add_profile_sweep(bm, [(v.x, v.y, v.z) for v in cv], stadium_profile(1.0, 1.0, n=10),
                              scales=[(col_w, 0.042)] * len(cv), up_hint_car=(0, 0, 1), mat_idx=MAT_CAST_ALU)
        # Bottom & top arches framing the round lightening hole
        add_profile_sweep(
            bm,
            [(tx - s * 0.046, P["rear_beam_y"] + 0.004, tz),
             (tx + s * 0.046, P["rear_beam_y"] + 0.004, tz)],
            stadium_profile(0.044, 0.036, n=10), up_hint_car=(0, 1, 0), mat_idx=MAT_CAST_ALU,
        )
        add_profile_sweep(
            bm,
            [(tx - s * 0.038, P["rear_hole_y"] + 0.062, tz),
             (tx + s * 0.038, P["rear_hole_y"] + 0.062, tz)],
            stadium_profile(0.044, 0.038, n=10), up_hint_car=(0, 1, 0), mat_idx=MAT_CAST_ALU,
        )
        # Sculpted bevel collar ring around the rear tower lightening hole (very visible in REAR & HERO)
        n_ring = 20
        r_ring = 0.030
        ring_pts = []
        for k in range(n_ring + 1):
            a = TAU * k / n_ring
            ring_pts.append(cp(tx + math.cos(a) * r_ring, P["rear_hole_y"] + math.sin(a) * r_ring, tz - 0.006))
        old_f = set(bm.faces)
        sweep_bm(bm, ring_pts, 0.0085, nseg=10, cap0=False, cap1=False)
        _tag_new(bm, old_f, MAT_CAST_ALU, smooth=True)

        # Upper rear tower cap block & forward-facing upper chassis mount cylinder
        m_cap = cmat((tx, P["rear_tower_top_y"] - 0.022, tz + 0.004), (1, 0, 0), (0, 0, 1))
        add_rbox(bm, 0.044, 0.028, 0.044, 0.007, m_cap, mat_idx=MAT_CAST_ALU, cuts=3)
        # Twin vertical mount cylinders on top of rear tower (matches bold blocky top-left in LEFT view!)
        for dz_c, dx_c in ((0.022, -0.012), (-0.034, 0.020)):
            add_cyl(bm, cp(tx + s * dx_c, P["rear_tower_top_y"] - 0.055, tz + dz_c),
                    cp(tx + s * dx_c, P["rear_tower_top_y"] + 0.018, tz + dz_c),
                    0.028, 0.028, mat_idx=MAT_CAST_ALU, nseg=20)
            add_cyl(bm, cp(tx + s * dx_c, P["rear_tower_top_y"] + 0.016, tz + dz_c),
                    cp(tx + s * dx_c, P["rear_tower_top_y"] + 0.023, tz + dz_c),
                    0.017, 0.017, mat_idx=MAT_FORGED_ALU, nseg=16)

        # Outward-backward cantilevered rear body-mount bracket arm (signature feature in REAR/HERO/TOP/LEFT!)
        arm_ctrl = [
            (tx,                              P["rear_tower_top_y"] - 0.014, tz + 0.014),
            (s * (P["rear_tower_x"] + 0.055), P["rear_tower_top_y"] - 0.012, tz - 0.018),
            (s * P["rear_tower_arm_x"],       P["rear_tower_top_y"] - 0.012, P["rear_tower_arm_z"]),
        ]
        av = catmull([Vector(p) for p in arm_ctrl], samples_per_seg=8)
        add_profile_sweep(bm, [(v.x, v.y, v.z) for v in av], ibeam_profile(1.0, 1.0, flange=0.30, web=0.45),
                          scales=[(0.044, 0.034)] * len(av), up_hint_car=(0, 1, 0), mat_idx=MAT_CAST_ALU)
        # Round mounting ear with through-bore at outer tip of rear cantilevered arm
        add_cyl(bm, cp(s * P["rear_tower_arm_x"], P["rear_tower_top_y"] - 0.034, P["rear_tower_arm_z"]),
                cp(s * P["rear_tower_arm_x"], P["rear_tower_top_y"] + 0.012, P["rear_tower_arm_z"]),
                0.028, 0.028, mat_idx=MAT_CAST_ALU, nseg=20)
        add_cyl(bm, cp(s * P["rear_tower_arm_x"], P["rear_tower_top_y"] - 0.036, P["rear_tower_arm_z"]),
                cp(s * P["rear_tower_arm_x"], P["rear_tower_top_y"] + 0.014, P["rear_tower_arm_z"]),
                0.011, 0.011, mat_idx=MAT_CAVITY, nseg=14)

        # Rear-lower and rear-upper double-shear clevises on rear subframe tower (pointing forward-outward)
        add_profile_sweep(
            bm,
            [(tx, P["rear_beam_y"] + 0.020, tz + 0.015),
             (s * P["clev_rl_x"], P["clev_rl_y"], P["clev_rl_z"])],
            stadium_profile(0.044, 0.036, n=10), up_hint_car=(0, 1, 0), mat_idx=MAT_CAST_ALU,
        )
        add_clevis_bracket(bm, (s * P["clev_rl_x"], P["clev_rl_y"], P["clev_rl_z"]),
                           (0.25 * s, 0, -0.968), (-s, 0, -0.35),
                           r_ear=0.026, gap=0.042, ear_t=0.011, depth=0.044, mat_idx=MAT_CAST_ALU)

        add_profile_sweep(
            bm,
            [(tx, P["rear_tower_top_y"] - 0.042, tz + 0.024),
             (s * P["clev_ru_x"], P["clev_ru_y"], P["clev_ru_z"])],
            stadium_profile(0.042, 0.036, n=10), up_hint_car=(0, 1, 0), mat_idx=MAT_CAST_ALU,
        )
        add_clevis_bracket(bm, (s * P["clev_ru_x"], P["clev_ru_y"], P["clev_ru_z"]),
                           (0.25 * s, 0, -0.968), (-s, 0, -0.35),
                           r_ear=0.024, gap=0.038, ear_t=0.010, depth=0.042, mat_idx=MAT_CAST_ALU)

        # --- Lower Side Tie-Strut / Subframe Side Spar connecting front & rear corner bosses ---
        # Look at 06_ref_bottom.png: keep side rail outside X=±0.365 so PDK U-bay stays wide open!
        side_ctrl = [
            (s * (P["clev_fl_x"] - 0.012), P["clev_fl_y"] - 0.008, P["clev_fl_z"]),
            (s * (P["clev_fl_x"] + 0.010), P["clev_fl_y"] - 0.010, (P["clev_fl_z"] + P["clev_rl_z"]) * 0.5),
            (s * (P["clev_rl_x"] - 0.012), P["clev_rl_y"] - 0.004, P["clev_rl_z"]),
        ]
        sv = catmull([Vector(p) for p in side_ctrl], samples_per_seg=8)
        add_profile_sweep(bm, [(v.x, v.y, v.z) for v in sv], stadium_profile(1.0, 1.0, n=10),
                          scales=[(0.022, 0.022)] * len(sv), up_hint_car=(0, 1, 0), mat_idx=MAT_CAST_ALU)

        # --- Twin Matte-Black Diagonal V-Braces underneath (TOP/BOTTOM/REAR/FRONT/HERO) ---
        vf = cp(s * P["vbrace_front_x"], P["vbrace_y"], P["vbrace_front_z"])
        vr = cp(s * P["vbrace_rear_x"],  P["vbrace_y"], P["vbrace_rear_z"])
        add_cyl(bm, vf, vr, P["vbrace_r"], P["vbrace_r"], mat_idx=MAT_BLACK_COAT, nseg=16)
        # Flattened black bolted tabs & hardware at both ends of each diagonal V-brace
        vdir = (vr - vf).normalized()
        for end_p, tab_off, sub_p in (
            (vf, -vdir * 0.012, cp(s * P["vbrace_front_x"], P["front_beam_y"] - 0.004, P["front_beam_z"] - 0.020)),
            (vr,  vdir * 0.012, cp(s * P["vbrace_rear_x"],  P["rear_beam_y"] - 0.004,  P["rear_beam_z"] + 0.022)),
        ):
            add_cyl(bm, end_p, end_p + tab_off, 0.016, 0.016, mat_idx=MAT_BLACK_COAT, nseg=14)
            # Small cast mounting lug on crossbeam joining the V-brace cleanly
            add_cyl(bm, sub_p, end_p + tab_off * 0.5, 0.018, 0.016, mat_idx=MAT_CAST_ALU, nseg=14)
            add_bolt_c(bm, end_p + tab_off * 0.5 + V((0, 0, -0.012)), V((0, 0, -1)),
                       size=0.008, head_h=0.006, shank=0.010, mat_idx=MAT_HARDWARE)
            add_bolt_c(bm, end_p + tab_off * 0.5 + V((0, 0, 0.010)), V((0, 0, 1)),
                       size=0.008, head_h=0.005, shank=0.008, mat_idx=MAT_HARDWARE)

    # 1D. Matte-Black Rear Anti-Roll Bar (Sway Bar) + Bushing Clamps + Vertical Drop Links
    arb_pts_car = [
        (-P["arb_end_x"],   P["arb_end_y"],   P["arb_end_z"]),
        (-P["arb_end_x"] + 0.032, P["arb_end_y"] + 0.020, P["arb_end_z"] - 0.048),
        (-P["arb_clamp_x"] - 0.075, P["arb_y_clamp"] + 0.016, P["arb_z"] + 0.022),
        (-P["arb_clamp_x"], P["arb_y_clamp"], P["arb_z"]),
        (-0.240,            P["arb_y_mid"],   P["arb_z"] - 0.012),
        (0.0,               P["arb_y_mid"],   P["arb_z"] - 0.014),
        (0.240,             P["arb_y_mid"],   P["arb_z"] - 0.012),
        (P["arb_clamp_x"],  P["arb_y_clamp"], P["arb_z"]),
        (P["arb_clamp_x"] + 0.075, P["arb_y_clamp"] + 0.016, P["arb_z"] + 0.022),
        (P["arb_end_x"] - 0.032, P["arb_end_y"] + 0.020, P["arb_end_z"] - 0.048),
        (P["arb_end_x"],    P["arb_end_y"],   P["arb_end_z"]),
    ]
    arb_pts_b = [cp(*p) for p in arb_pts_car]
    add_tube_c(bm, arb_pts_b, P["arb_r"], mat_idx=MAT_BLACK_COAT, bend=0.042, spline=False, nseg=18)

    # Sway-bar rubber bushing clamps + steel straps + bolts mounted onto rear subframe towers
    for s in (-1.0, 1.0):
        cx = s * P["arb_clamp_x"]
        cy = P["arb_y_clamp"]
        cz = P["arb_z"]
        # Cast boss extending backward from rear tower to hold sway-bar clamp
        m_pad = cmat((cx, cy, (cz + P["rear_beam_z"]) * 0.5), (1, 0, 0), (0, 0, 1))
        add_rbox(bm, 0.022, 0.034, abs(cz - P["rear_beam_z"]) * 0.52, 0.005, m_pad, mat_idx=MAT_CAST_ALU, cuts=3)
        # Black rubber D-bushing
        m_rub = cmat((cx, cy, cz), (1, 0, 0), (0, 0, 1))
        add_rbox(bm, 0.020, 0.022, 0.020, 0.008, m_rub, mat_idx=MAT_RUBBER, cuts=3)
        # Dark steel clamp strap wrapping around bushing with top & bottom flange ears + hex bolts
        m_str = cmat((cx, cy, cz - 0.003), (1, 0, 0), (0, 0, 1))
        add_rbox(bm, 0.016, 0.034, 0.018, 0.005, m_str, mat_idx=MAT_DARK_STEEL, cuts=3)
        for dy in (-0.027, 0.027):
            add_bolt_c(bm, cp(cx, cy + dy, cz - 0.018), cd(0, 0, -1), size=0.0065, head_h=0.006, shank=0.012, mat_idx=MAT_HARDWARE)

        # Vertical Aluminum Sway-Bar Drop Link (End Link) connecting ARB tip up to rear upright/arm!
        ex, ey, ez = s * P["arb_end_x"], P["arb_end_y"], P["arb_end_z"]
        # Flattened ARB tip eye
        add_cyl(bm, cp(ex - s * 0.008, ey, ez), cp(ex + s * 0.008, ey, ez), 0.016, 0.016, mat_idx=MAT_BLACK_COAT, nseg=14)
        # Lower ball-joint housing + black rubber boot
        dlx = ex + s * 0.014
        add_cyl(bm, cp(ex, ey, ez), cp(dlx + s * 0.010, ey, ez), 0.013, 0.013, mat_idx=MAT_RUBBER, nseg=14)
        add_cyl(bm, cp(dlx, ey - 0.012, ez), cp(dlx, ey + 0.012, ez), 0.013, 0.013, mat_idx=MAT_FORGED_ALU, nseg=16)
        # Vertical slim silver drop-link rod
        add_cyl(bm, cp(dlx, ey, ez), cp(dlx, P["droplink_top_y"], ez + 0.022), 0.006, 0.006, mat_idx=MAT_FORGED_ALU, nseg=14)
        # Upper ball-joint housing + stud reaching into rear upright side boss (guarantees zero gap!)
        add_cyl(bm, cp(dlx, P["droplink_top_y"] - 0.012, ez + 0.022),
                cp(dlx, P["droplink_top_y"] + 0.012, ez + 0.022), 0.013, 0.013, mat_idx=MAT_FORGED_ALU, nseg=16)
        add_cyl(bm, cp(dlx, P["droplink_top_y"], ez + 0.022),
                cp(s * (P["up_x"] - 0.020), P["droplink_top_y"], ez + 0.040),
                0.009, 0.009, mat_idx=MAT_RUBBER, nseg=14)

    return finalize_part("Rear_Subframe_Cradle", bm, mats, sharp_deg=40.0)


# =============================================================================
# 2. ONE SIDE 5-LINK ARMS, UPRIGHT, 5-LUG HUB & PASM COILOVER STRUT
# =============================================================================
def build_rear_5link_side(side: float, name: str, mats):
    """Build Rear_5Link_Left (side=+1.0) or Rear_5Link_Right (side=-1.0)."""
    s = float(side)
    bm = bmesh.new()

    # -------------------------------------------------------------------------
    # 2A. Link 1: Large Webbed Forged-Aluminum Lower Wishbone / Triangular A-Arm (9P1505311)
    #     Two inner bushings at front & rear lower subframe clevises, outer twin ball-joint/clevis
    #     apexes at lower upright, curved inner arch, central strut saddle, TWO open triangular windows!
    # -------------------------------------------------------------------------
    fl_in = (s * P["clev_fl_x"], P["clev_fl_y"], P["clev_fl_z"])
    rl_in = (s * P["clev_rl_x"], P["clev_rl_y"], P["clev_rl_z"])
    fl_out = (s * P["up_fl_x"],  P["up_fl_y"],   P["up_fl_z"])
    rl_out = (s * P["up_rl_x"],  P["up_rl_y"],   P["up_rl_z"])

    # Front main forged leg of lower wishbone
    add_forged_link(
        bm, fl_in, fl_out,
        mid_pts_car=[(s * 0.515, 0.232, -1.115)],
        w=0.034, h=0.028, r_eye0=0.024, r_eye1=0.023, eye_w0=0.042, eye_w1=0.036,
        axis0=(0.22 * s, 0, 0.975), axis1=(0, 0, 1),
        mat_idx=MAT_FORGED_ALU, profile="ibeam", bolts=(False, True),
    )

    # Rear main forged leg of lower wishbone
    add_forged_link(
        bm, rl_in, rl_out,
        mid_pts_car=[(s * 0.525, 0.228, -1.325)],
        w=0.034, h=0.028, r_eye0=0.024, r_eye1=0.023, eye_w0=0.042, eye_w1=0.036,
        axis0=(0.25 * s, 0, -0.968), axis1=(0, 0, 1),
        mat_idx=MAT_FORGED_ALU, profile="ibeam", bolts=(False, True),
    )

    # Curved inner C-arch bridging front leg & rear leg of lower wishbone (clearly visible in TOP/BOTTOM/HERO!)
    arch_ctrl = [
        (s * 0.440, 0.234, -1.080),
        (s * 0.478, 0.230, -1.148),
        (s * 0.488, 0.228, -1.212),
        (s * 0.482, 0.228, -1.280),
        (s * 0.452, 0.230, -1.358),
    ]
    av = catmull([Vector(p) for p in arch_ctrl], samples_per_seg=8)
    add_profile_sweep(bm, [(v.x, v.y, v.z) for v in av], ibeam_profile(1.0, 1.0, flange=0.28, web=0.40),
                      scales=[(0.028, 0.024)] * len(av), up_hint_car=(0, 1, 0), mat_idx=MAT_FORGED_ALU)

    # Central transverse rib across lower wishbone framing the two triangular lightening windows
    # & carrying the PASM coilover lower clevis saddle!
    mid_rib = [
        (s * 0.486, 0.230, -1.212),
        (s * P["strut_bot_x"], 0.232, -1.212),
        (s * (P["up_fl_x"] - 0.006), 0.226, -1.212),
    ]
    add_profile_sweep(bm, mid_rib, ibeam_profile(0.034, 0.026, flange=0.28, web=0.42),
                      up_hint_car=(0, 1, 0), mat_idx=MAT_FORGED_ALU)

    # Outer tie bar connecting front-lower & rear-lower upright eyes
    add_profile_sweep(bm, [fl_out, (s * P["up_fl_x"], P["up_fl_y"], -1.212), rl_out],
                      stadium_profile(0.026, 0.024, n=10), up_hint_car=(0, 1, 0), mat_idx=MAT_FORGED_ALU)

    # Lower PASM Strut Fork Clevis mounted atop the lower wishbone central saddle!
    add_clevis_bracket(
        bm,
        (s * P["strut_bot_x"], P["strut_bot_y"], P["strut_bot_z"]),
        (0, 0, 1),
        (0, -1, 0),
        r_ear=0.023, gap=0.036, ear_t=0.010, depth=0.048, mat_idx=MAT_FORGED_ALU, add_bolt=True,
    )

    # -------------------------------------------------------------------------
    # 2B. Link 2: Front-Upper Curved Forged Camber/Control Arm (9P1505397A)
    # -------------------------------------------------------------------------
    fu_in = (s * P["clev_fu_x"], P["clev_fu_y"], P["clev_fu_z"])
    fu_out = (s * P["up_fu_x"],  P["up_fu_y"],   P["up_fu_z"])
    add_forged_link(
        bm, fu_in, fu_out,
        mid_pts_car=[
            (s * 0.468, 0.398, -1.078),
            (s * 0.562, 0.422, -1.116),
        ],
        w=0.032, h=0.026, r_eye0=0.024, r_eye1=0.024, eye_w0=0.040, eye_w1=0.036,
        axis0=(0.22 * s, 0, 0.975), axis1=(0, 0, 1),
        mat_idx=MAT_FORGED_ALU, profile="ibeam", bolts=(False, True),
    )

    # -------------------------------------------------------------------------
    # 2C. Link 3: Rear-Upper Curved Forged Guide/Camber Arm (bows cleanly behind PASM strut!)
    # -------------------------------------------------------------------------
    ru_in = (s * P["clev_ru_x"], P["clev_ru_y"], P["clev_ru_z"])
    ru_out = (s * P["up_ru_x"],  P["up_ru_y"],   P["up_ru_z"])
    add_forged_link(
        bm, ru_in, ru_out,
        mid_pts_car=[
            (s * 0.482, 0.402, -1.365),
            (s * 0.568, 0.426, -1.322),
        ],
        w=0.032, h=0.026, r_eye0=0.024, r_eye1=0.024, eye_w0=0.038, eye_w1=0.036,
        axis0=(0.25 * s, 0, -0.968), axis1=(0, 0, 1),
        mat_idx=MAT_FORGED_ALU, profile="ibeam", bolts=(False, True),
    )

    # -------------------------------------------------------------------------
    # 2D. Link 4: Adjustable Toe Tie-Rod Link (slim steel/alu turnbuckle with black jam nuts!)
    # -------------------------------------------------------------------------
    toe_in = (s * P["clev_toe_x"], P["clev_toe_y"], P["clev_toe_z"])
    toe_out = (s * P["up_toe_x"],  P["up_toe_y"],   P["up_toe_z"])
    add_cyl(bm, cp(*toe_in), cp(*toe_out), 0.008, 0.008, mat_idx=MAT_STAINLESS, nseg=14)
    # Central hex turnbuckle sleeve + twin black jam nuts / boots (visible in BOTTOM & LEFT!)
    tm = tuple((a + b) * 0.5 for a, b in zip(toe_in, toe_out))
    tdir = (cp(*toe_out) - cp(*toe_in)).normalized()
    add_cyl(bm, cp(*tm) - tdir * 0.036, cp(*tm) + tdir * 0.036, 0.0115, 0.0115, mat_idx=MAT_HARDWARE, nseg=6)
    for off in (-0.042, 0.042):
        add_cyl(bm, cp(*tm) + tdir * (off - 0.007), cp(*tm) + tdir * (off + 0.007), 0.013, 0.013, mat_idx=MAT_RUBBER, nseg=12)
    add_bushing_eye(bm, toe_in, (0, 0, 1), 0.015, 0.024, mat_housing=MAT_FORGED_ALU, add_bolt=False)
    add_bushing_eye(bm, toe_out, (0, 0, 1), 0.015, 0.024, mat_housing=MAT_FORGED_ALU, add_bolt=True)

    # -------------------------------------------------------------------------
    # 2E. Link 5: Lower-Rear Forged Camber/Track Link (sits just beneath rear upper arm)
    # -------------------------------------------------------------------------
    tr_in = (s * (P["clev_rl_x"] + 0.010), P["clev_rl_y"] + 0.030, P["clev_rl_z"] + 0.015)
    tr_out = (s * (P["up_rl_x"] - 0.004),  P["up_rl_y"] + 0.036,   P["up_rl_z"] - 0.008)
    add_forged_link(
        bm, tr_in, tr_out,
        mid_pts_car=[(s * 0.525, 0.256, -1.320)],
        w=0.020, h=0.016, r_eye0=0.017, r_eye1=0.017, eye_w0=0.026, eye_w1=0.026,
        axis0=(0, 0, 1), axis1=(0, 0, 1),
        mat_idx=MAT_FORGED_ALU, profile="stadium", bolts=(True, True),
    )

    # -------------------------------------------------------------------------
    # 2F. Sculpted Cast-Aluminum Rear Upright / Wheel Carrier (99133111103)
    #     + Machined 5-Lug Rear Wheel Hub & Center Bore (NO brake disc or caliper!)
    # -------------------------------------------------------------------------
    ux, uy, uz = s * P["up_x"], P["hub_y"], P["hub_z"]
    ax_x = cd(s, 0, 0)  # Points outward toward wheel face

    # Main cast bearing housing drum
    prof_up = [
        (0.050, -0.038),
        (0.068, -0.028),
        (0.072,  0.012),
        (0.064,  0.032),
        (0.052,  0.036),
    ]
    add_lathe_c(bm, prof_up, cp(ux, uy, uz), ax_x, mat_idx=MAT_CAST_ALU, nseg=28, cap0=True, cap1=True)

    # Inner dark CV stub-axle bearing cavity & splined receiver ring (mates with @w3-pdk!)
    add_cyl(bm, cp(ux - s * 0.044, uy, uz), cp(ux - s * 0.030, uy, uz),
            0.034, 0.034, mat_idx=MAT_DARK_STEEL, nseg=22)
    add_cyl(bm, cp(ux - s * 0.046, uy, uz), cp(ux - s * 0.032, uy, uz),
            0.024, 0.024, mat_idx=MAT_CAVITY, nseg=18)

    # 4 scalloped cast caliper/backing-plate mounting bosses peeking around the hub (LEFT view!)
    for ang_deg in (38.0, 142.0, 218.0, 322.0):
        a = math.radians(ang_deg)
        ez_b = uz + math.cos(a) * 0.086
        ey_b = uy + math.sin(a) * 0.086
        # Cast rib connecting upright core to scalloped boss
        add_profile_sweep(bm, [(ux, uy, uz), (ux + s * 0.004, ey_b, ez_b)],
                          stadium_profile(0.028, 0.026, n=8), up_hint_car=(1, 0, 0), mat_idx=MAT_CAST_ALU)
        add_cyl(bm, cp(ux - s * 0.014, ey_b, ez_b), cp(ux + s * 0.022, ey_b, ez_b),
                0.0145, 0.0145, mat_idx=MAT_CAST_ALU, nseg=16)
        add_cyl(bm, cp(ux - s * 0.016, ey_b, ez_b), cp(ux + s * 0.024, ey_b, ez_b),
                0.0065, 0.0065, mat_idx=MAT_CAVITY, nseg=12)

    # Upper cast twin towers rising from bearing housing to upper front & rear arm clevises
    for z_ear, y_ear, x_ear in (
        (P["up_fu_z"], P["up_fu_y"], s * P["up_fu_x"]),
        (P["up_ru_z"], P["up_ru_y"], s * P["up_ru_x"]),
    ):
        add_profile_sweep(
            bm,
            [(ux, uy + 0.036, uz + (z_ear - uz) * 0.45),
             (x_ear + s * 0.012, y_ear - 0.015, z_ear)],
            ibeam_profile(0.034, 0.028, flange=0.28, web=0.45),
            up_hint_car=(1, 0, 0), mat_idx=MAT_CAST_ALU,
        )
        add_clevis_bracket(bm, (x_ear, y_ear, z_ear), (0, 0, 1), (s * 0.4, -0.9, 0),
                           r_ear=0.023, gap=0.036, ear_t=0.010, depth=0.038, mat_idx=MAT_CAST_ALU, add_bolt=False)

    # Top bridge rib connecting front-upper & rear-upper upright towers (visible in LEFT/REAR!)
    add_profile_sweep(
        bm,
        [(s * P["up_fu_x"] + s * 0.014, P["up_fu_y"] - 0.012, P["up_fu_z"]),
         (ux + s * 0.002, P["up_fu_y"] - 0.018, uz),
         (s * P["up_ru_x"] + s * 0.014, P["up_ru_y"] - 0.012, P["up_ru_z"])],
        stadium_profile(0.024, 0.024, n=10), up_hint_car=(0, 1, 0), mat_idx=MAT_CAST_ALU,
    )

    # Lower cast twin legs dropping from bearing housing to front-lower & rear-lower arm clevises
    for z_ear, y_ear, x_ear in (
        (P["up_fl_z"], P["up_fl_y"], s * P["up_fl_x"]),
        (P["up_rl_z"], P["up_rl_y"], s * P["up_rl_x"]),
    ):
        add_profile_sweep(
            bm,
            [(ux, uy - 0.042, uz + (z_ear - uz) * 0.45),
             (x_ear + s * 0.010, y_ear + 0.016, z_ear)],
            ibeam_profile(0.036, 0.028, flange=0.28, web=0.45),
            up_hint_car=(1, 0, 0), mat_idx=MAT_CAST_ALU,
        )
        add_clevis_bracket(bm, (x_ear, y_ear, z_ear), (0, 0, 1), (s * 0.4, 0.9, 0),
                           r_ear=0.024, gap=0.038, ear_t=0.010, depth=0.038, mat_idx=MAT_CAST_ALU, add_bolt=False)

    # Horizontal lower tie pin bridging front-lower & rear-lower upright clevises (seen at bottom of LEFT view!)
    add_cyl(bm, cp(s * (P["up_fl_x"] + 0.008), P["up_fl_y"] - 0.006, P["up_fl_z"]),
            cp(s * (P["up_rl_x"] + 0.008), P["up_rl_y"] - 0.006, P["up_rl_z"]),
            0.011, 0.011, mat_idx=MAT_FORGED_ALU, nseg=14)

    # Rear upright side lug for sway-bar drop link & toe link
    add_profile_sweep(
        bm,
        [(ux, uy - 0.010, uz - 0.035),
         (s * (P["up_x"] - 0.024), P["droplink_top_y"], P["arb_end_z"] + 0.036)],
        stadium_profile(0.024, 0.022, n=8), up_hint_car=(0, 1, 0), mat_idx=MAT_CAST_ALU,
    )
    add_profile_sweep(
        bm,
        [(ux, uy - 0.018, uz + 0.045),
         (s * P["up_toe_x"], P["up_toe_y"], P["up_toe_z"])],
        stadium_profile(0.024, 0.022, n=8), up_hint_car=(0, 1, 0), mat_idx=MAT_CAST_ALU,
    )

    # --- Precision-Machined 5-Lug Rear Wheel Hub (5x130 mm bolt circle, 71.6 mm center pilot) ---
    # Exact outer face lands at X = ±0.750 m (`hub_x_outer`)!
    hx0 = s * (P["hub_flange_x"] - 0.034)  # Neck inside upright bearing
    hx_f0 = s * (P["hub_flange_x"] - 0.014)  # Flange back face
    hx_f1 = s * P["hub_flange_x"]            # Flange front machined face (0.730)
    hx_out = s * P["hub_x_outer"]            # Center pilot spigot outer lip (0.750)

    # Stepped turned-steel/aluminum wheel hub profile (lathed about +X outward)
    hub_origin = cp(hx0, uy, uz)
    t_f0 = abs(hx_f0 - hx0)
    t_f1 = abs(hx_f1 - hx0)
    t_out = abs(hx_out - hx0)
    hub_prof = [
        (0.044, 0.0),
        (0.044, t_f0 - 0.004),
        (P["hub_flange_r"] - 0.003, t_f0),
        (P["hub_flange_r"], t_f0 + 0.002),
        (P["hub_flange_r"], t_f1 - 0.002),
        (P["hub_flange_r"] - 0.003, t_f1),
        (P["hub_spigot_r"] + 0.004, t_f1 + 0.001),
        (P["hub_spigot_r"], t_f1 + 0.004),
        (P["hub_spigot_r"], t_out - 0.002),
        (P["hub_spigot_r"] - 0.003, t_out),
    ]
    add_lathe_c(bm, hub_prof, hub_origin, ax_x, mat_idx=MAT_FORGED_ALU, nseg=36, cap0=True, cap1=True)

    # Dark bearing seal ring & recessed center axle-nut bore on hub face (crisp concentric look in LEFT/HERO!)
    add_cyl(bm, cp(hx_out - s * 0.002, uy, uz), cp(hx_out + s * 0.0005, uy, uz),
            0.027, 0.027, mat_idx=MAT_DARK_STEEL, nseg=28)
    add_cyl(bm, cp(hx_out - s * 0.001, uy, uz), cp(hx_out + s * 0.001, uy, uz),
            0.022, 0.022, mat_idx=MAT_CAVITY, nseg=24)
    # Recessed 12-point / hex center axle nut inside hub bore
    add_cyl(bm, cp(hx_out - s * 0.012, uy, uz), cp(hx_out - s * 0.002, uy, uz),
            0.015, 0.015, mat_idx=MAT_HARDWARE, nseg=6)

    # 5 crisp recessed lug-bolt holes on 5x130 mm PCD (R = 0.065 m) — dark bores with bright countersink chamfer!
    for k in range(5):
        a = math.radians(90.0 + 72.0 * k)
        ly = uy + math.sin(a) * 0.060
        lz = uz + math.cos(a) * 0.060
        add_cyl(bm, cp(hx_f0 - s * 0.001, ly, lz), cp(hx_f1 + s * 0.0008, ly, lz),
                0.0085, 0.0085, mat_idx=MAT_CAVITY, nseg=14)
        # Subtle machined chamfer ring around each lug hole
        add_cyl(bm, cp(hx_f1 - s * 0.002, ly, lz), cp(hx_f1 + s * 0.0004, ly, lz),
                0.0105, 0.0086, mat_idx=MAT_STAINLESS, nseg=14)

    # -------------------------------------------------------------------------
    # 2G. Tall Rear PASM Coilover Strut (silver damper, black bellows, black coil spring, 3-stud top mount)
    # -------------------------------------------------------------------------
    sb = cp(s * P["strut_bot_x"], P["strut_bot_y"], P["strut_bot_z"])
    st = cp(s * P["strut_top_x"], P["strut_top_y"], P["strut_top_z"])
    sax = (st - sb)
    sL = sax.length
    saxn = sax.normalized()

    # Lower forged aluminum strut eye & bushing inside the lower wishbone clevis
    add_bushing_eye(bm, (s * P["strut_bot_x"], P["strut_bot_y"], P["strut_bot_z"]),
                    (0, 0, 1), r_out=0.021, width=0.034, mat_housing=MAT_FORGED_ALU, add_bolt=False)

    # Neck joining lower eye to main silver aluminum PASM damper tube
    add_cyl(bm, sb + saxn * 0.014, sb + saxn * 0.045, 0.017, P["damper_r"] * 0.92, mat_idx=MAT_FORGED_ALU, nseg=24)

    # Main silver satin-aluminum PASM damper tube (with threaded preload collar & stepped lower spring perch)
    u_perch = P["perch_u"]
    u_top_sp = P["spring_top_u"]
    damper_prof = [
        (P["damper_r"] * 0.92, 0.042),
        (P["damper_r"],        0.052),
        (P["damper_r"],        sL * u_perch - 0.028),
        (P["damper_r"] + 0.004, sL * u_perch - 0.024),
        (P["damper_r"] + 0.004, sL * u_perch - 0.016),
        (P["damper_r"] + 0.002, sL * u_perch - 0.014),
        (P["damper_r"] + 0.006, sL * u_perch - 0.008),
        (P["spring_coil_r"] + 0.006, sL * u_perch - 0.002),
        (P["spring_coil_r"] + 0.007, sL * u_perch + 0.008),
        (P["spring_coil_r"] + 0.001, sL * u_perch + 0.012),
        (P["damper_r"] + 0.002, sL * u_perch + 0.014),
        (P["damper_r"] * 0.85, sL * (u_perch + 0.06)),
    ]
    add_lathe_c(bm, damper_prof, sb, saxn, mat_idx=MAT_FORGED_ALU, nseg=32, cap0=True, cap1=True)
    # PASM electronic damper valve boss & cable stub near lower damper base (authentic OEM micro-detail!)
    pasm_v = sb + saxn * 0.095 + cd(-s * 0.6, 0.0, -0.8) * (P["damper_r"] * 0.85)
    add_cyl(bm, pasm_v, pasm_v + cd(-s * 0.6, 0.0, -0.8) * 0.022, 0.011, 0.009, mat_idx=MAT_DARK_STEEL, nseg=14)
    add_cyl(bm, pasm_v + cd(-s * 0.6, 0.0, -0.8) * 0.020, pasm_v + cd(-s * 0.6, 0.0, -0.8) * 0.032,
            0.0065, 0.0055, mat_idx=MAT_COMPOSITE, nseg=12)

    # Lower black rubber spring isolator seat on lower perch
    add_cyl(bm, sb + saxn * (sL * u_perch + 0.008), sb + saxn * (sL * u_perch + 0.018),
            P["spring_coil_r"] + 0.008, P["spring_coil_r"] + 0.006, mat_idx=MAT_RUBBER, nseg=28)

    # Internal piston rod & matte-black corrugated rubber dust boot (bellows) inside coil spring!
    add_cyl(bm, sb + saxn * (sL * u_perch), sb + saxn * (sL * 0.96), 0.011, 0.011, mat_idx=MAT_STAINLESS, nseg=16)
    add_bellows_c(
        bm,
        sb + saxn * (sL * (u_perch + 0.025)),
        sb + saxn * (sL * (u_top_sp + 0.015)),
        r_in=0.024,
        r_out=0.036,
        n_waves=9,
        mat_idx=MAT_RUBBER,
        nseg=24,
    )

    # Matte-black powder-coated helical coil spring (7.2 turns, wire_r=8.2 mm)
    add_coil_spring(
        bm,
        sb + saxn * (sL * u_perch + 0.005),
        sb + saxn * (sL * u_top_sp + 0.012),
        coil_r=P["spring_coil_r"],
        wire_r=P["spring_wire_r"],
        turns=P["spring_turns"],
        mat_idx=MAT_BLACK_COAT,
    )

    # Upper black rubber spring isolator & upper spring hat
    add_cyl(bm, sb + saxn * (sL * u_top_sp - 0.004), sb + saxn * (sL * (u_top_sp + 0.028)),
            P["spring_coil_r"] + 0.008, P["spring_coil_r"] + 0.010, mat_idx=MAT_RUBBER, nseg=28)

    # Cast-aluminum 3-stud rounded-triangular top mount plate (signature silhouette in TOP/REAR/LEFT/HERO!)
    n_tri = 36
    top_plate_z0 = sL * 0.942
    top_plate_z1 = sL * 0.972
    nn = perp(saxn)
    bn = saxn.cross(nn).normalized()
    # Align one stud pointing directly outward/forward consistently for bilateral symmetry
    # Compute local horizontal radial vector pointing outward (+s*X)
    out_v = cd(s, 0, 0)
    u_ax = (out_v - saxn * out_v.dot(saxn)).normalized()
    v_ax = saxn.cross(u_ax).normalized()

    old_f = set(bm.faces)
    r_bot = []
    r_top = []
    for k in range(n_tri):
        a = TAU * k / n_tri
        # Rounded triangular flange lobe (3 lobes at 0, 120, 240 deg)
        rad = P["top_plate_r"] * (0.87 + 0.14 * math.cos(3.0 * a))
        radial = u_ax * math.cos(a) + v_ax * math.sin(a)
        r_bot.append(bm.verts.new(sb + saxn * top_plate_z0 + radial * rad))
        r_top.append(bm.verts.new(sb + saxn * top_plate_z1 + radial * (rad * 0.98)))
    for k in range(n_tri):
        k2 = (k + 1) % n_tri
        bm.faces.new((r_bot[k], r_bot[k2], r_top[k2], r_top[k]))
    bm.faces.new(list(reversed(r_bot)))
    bm.faces.new(r_top)
    _tag_new(bm, old_f, MAT_CAST_ALU, smooth=True)

    # Raised center aluminum damper-rod turret + dark rubber center bushing + hex top nut
    add_cyl(bm, sb + saxn * (top_plate_z1 - 0.004), sb + saxn * (top_plate_z1 + 0.012),
            0.028, 0.025, mat_idx=MAT_CAST_ALU, nseg=24)
    add_cyl(bm, sb + saxn * (top_plate_z1 + 0.010), sb + saxn * (top_plate_z1 + 0.015),
            0.020, 0.020, mat_idx=MAT_RUBBER, nseg=20)
    add_bolt_c(bm, sb + saxn * (top_plate_z1 + 0.013), saxn, size=0.010, head_h=0.008, shank=0.012, mat_idx=MAT_HARDWARE)

    # 3 vertical M10 mounting studs rising from the 3 lobes of the top mount plate!
    for k in range(3):
        a = TAU * k / 3.0
        radial = u_ax * math.cos(a) + v_ax * math.sin(a)
        stud_base = sb + saxn * (top_plate_z1 - 0.004) + radial * (P["top_plate_r"] * 0.78)
        # Flanged washer base + threaded stud
        add_cyl(bm, stud_base, stud_base + saxn * 0.008, 0.0085, 0.0075, mat_idx=MAT_HARDWARE, nseg=12)
        add_cyl(bm, stud_base + saxn * 0.006, stud_base + saxn * 0.036, 0.0048, 0.0048, mat_idx=MAT_HARDWARE, nseg=12)

    return finalize_part(name, bm, mats, sharp_deg=42.0)


# =============================================================================
# SCENE ASSEMBLY & MATERIALS
# =============================================================================
def build_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    mats = build_oem_materials()

    # Tune slot MAT_BLACK_COAT (slot 9) to rich deep satin-black powdercoat for springs, V-braces, sway bar!
    mat_blk = mats[MAT_BLACK_COAT]
    mat_blk.name = "OEM_Black_Powdercoat"
    nt = mat_blk.node_tree
    for n in nt.nodes:
        if n.type == "VALTORGB":
            n.color_ramp.elements[0].color = (0.016, 0.018, 0.022, 1.0)
            n.color_ramp.elements[1].color = (0.042, 0.045, 0.052, 1.0)
        elif n.type == "BSDF_PRINCIPLED":
            n.inputs["Metallic"].default_value = 0.32
        elif n.type == "MAP_RANGE":
            if abs(n.inputs["To Min"].default_value - 0.28) < 0.05:
                n.inputs["To Min"].default_value = 0.24
                n.inputs["To Max"].default_value = 0.36

    # Calibrate OEM_Cast_Alu and OEM_Forged_Alu to authentic metallic Porsche cast/forged aluminum
    # (Avoids >0.6 'white plastic' blowout under studio HDRI + AgX; matches reference metallic tone!)
    for idx, ca, cb, met, r_lo, r_hi, ao_lo in (
        (MAT_CAST_ALU,   (0.34, 0.348, 0.358), (0.46, 0.468, 0.480), 0.90, 0.32, 0.44, 0.28),
        (MAT_FORGED_ALU, (0.45, 0.460, 0.472), (0.58, 0.592, 0.605), 0.95, 0.20, 0.32, 0.34),
        (MAT_HARDWARE,   (0.42, 0.430, 0.415), (0.55, 0.560, 0.540), 0.94, 0.22, 0.34, 0.36),
    ):
        for n in mats[idx].node_tree.nodes:
            if n.type == "VALTORGB":
                n.color_ramp.elements[0].color = (*ca, 1.0)
                n.color_ramp.elements[1].color = (*cb, 1.0)
            elif n.type == "BSDF_PRINCIPLED":
                n.inputs["Metallic"].default_value = met
            elif n.type == "MAP_RANGE":
                # Distinguish AO MapRange (From Min ~ 0.12) vs Roughness MapRange (From Min ~ 0.22)
                if n.inputs["From Min"].default_value < 0.16:
                    n.inputs["To Min"].default_value = ao_lo
                else:
                    n.inputs["To Min"].default_value = r_lo
                    n.inputs["To Max"].default_value = r_hi

    subframe = build_subframe_cradle(mats)
    left_5l = build_rear_5link_side(+1.0, "Rear_5Link_Left", mats)
    right_5l = build_rear_5link_side(-1.0, "Rear_5Link_Right", mats)
    objs = [subframe, left_5l, right_5l]
    return objs, mats


def check_pdk_clearance(subframe_obj):
    """Verify open center U-bay for PDK transmission: |X| < 0.22, Y_car > 0.225, Z_car in [-1.40, -0.60]."""
    me = subframe_obj.data
    bad = 0
    max_y_in_bay = -999.0
    for v in me.vertices:
        x_car = v.co.x
        y_car = v.co.z
        z_car = -v.co.y
        if abs(x_car) < 0.22 and -1.40 < z_car < -0.60:
            if y_car > max_y_in_bay:
                max_y_in_bay = y_car
            if y_car > 0.228:
                bad += 1
    print(f"PDK_CLEARANCE max_y_in_center_bay={max_y_in_bay:.4f}m (limit<=0.228m) violating_verts={bad}")
    return bad == 0


def make_fit_specs(fast=False, prev_fit_json=None):
    """Build 7-view fit specs. Note: in 04b_rear_suspension refs, 03_ref_left has front pointing right (+90 deg)
    and 04_ref_right has front pointing left (-90 deg); include both +/-90 in initial sweep so fit_views locks cleanly."""
    if fast and prev_fit_json and Path(prev_fit_json).exists():
        prev = json.loads(Path(prev_fit_json).read_text(encoding="utf-8"))
        specs = {}
        map_files = {
            "rear": "01_ref_rear.png",
            "front": "02_ref_front.png",
            "left": "03_ref_left.png",
            "right": "04_ref_right.png",
            "top": "05_ref_top.png",
            "bottom": "06_ref_bottom.png",
            "hero": "00_ref_45deg_hero.png",
        }
        for vn, fn in map_files.items():
            rec = prev.get(vn, {})
            az0 = rec.get("az", 0)
            el0 = rec.get("el", 0)
            ln0 = rec.get("lens", 100)
            rl0 = rec.get("roll", 0)
            specs[vn] = dict(
                ref=str(REFS_DIR / fn),
                az=(az0 - 3, az0, az0 + 3) if abs(el0) < 85 else (az0,),
                el=(el0 - 3, el0, el0 + 3) if abs(el0) < 85 else (max(-90, min(90, el0)),),
                lens=(max(35, ln0 - 15), ln0, ln0 + 15),
                roll=(rl0,),
                res=(320, 240) if vn not in ("top", "bottom") else (320, 280),
            )
        return specs

    specs = build_7view_fit_specs(REFS_DIR, hero_az_grid=(-150, -145, -140), hero_el_grid=(20, 24, 28))
    specs["hero"]["lens"] = (48, 60, 75)
    # Locked side orientations from Round 1 (03_ref_left front->right = +90, 04_ref_right front->left = -90)
    specs["left"]["az"] = (87, 90, 93)
    specs["right"]["az"] = (-93, -90, -87)
    specs["rear"]["az"] = (178, 180, 182)
    specs["front"]["az"] = (-2, 0, 2)
    # Capture true studio camera elevation (~14-22 deg) on front/rear refs with realistic studio focal lengths!
    specs["rear"]["el"] = (14, 18, 22)
    specs["front"]["el"] = (14, 18, 22)
    specs["rear"]["lens"] = (70, 90, 115)
    specs["front"]["lens"] = (65, 85, 110)
    specs["left"]["el"] = (0, 3, 6)
    specs["right"]["el"] = (0, 3, 6)
    specs["top"]["roll"] = (180,)
    specs["bottom"]["roll"] = (180,)
    return specs


def main():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    round_dir = Path(argv[0]) if len(argv) >= 1 else (OUT_DIR / "round_1")
    mode = argv[1] if len(argv) >= 2 else "fit"
    samples = int(argv[2]) if len(argv) >= 3 else 96
    round_tag = argv[3] if len(argv) >= 4 else round_dir.name.replace("_", " ").title()

    round_dir.mkdir(parents=True, exist_ok=True)
    OUT_DIR.mkdir(parents=True, exist_ok=True)

    objs, mats = build_scene()
    check_pdk_clearance(objs[0])

    rep = audit_assembly(objs, out_dir=str(round_dir), gap_tol=0.008, symmetry_axis="X")
    if mode == "audit":
        return

    if mode in ("fit", "fitfast"):
        prev_json = None
        if mode == "fitfast":
            # Look for previous round's camera_fit.json
            for cand in sorted(OUT_DIR.glob("round_*/camera_fit.json"), reverse=True):
                if cand.parent != round_dir:
                    prev_json = cand
                    break
        verts = gather_verts(objs)
        stage = setup_stage(float(verts[:, 2].min()), hdri_strength=0.68)
        specs = make_fit_specs(fast=(mode == "fitfast"), prev_fit_json=prev_json)
        fit_views(stage, verts, specs, str(round_dir), fast=(mode == "fitfast"))
        sheet_name = f"00_{round_dir.name}_progress_sheet.jpg"
        compose_round_sheet(SLUG, round_tag, round_dir, OUT_DIR / sheet_name)
        return

    if mode == "preview":
        verts = gather_verts(objs)
        setup_cycles(samples, res=(800, 600))
        stage = setup_stage(float(verts[:, 2].min()), hdri_strength=0.68)
        render_view(stage, verts, sph(-140, 26), str(round_dir / "preview_hero.png"), lens=65, margin=0.06, nogrid=True)
        return

    if mode == "all":
        # Find latest fitted round directory
        fit_dir = round_dir
        if not (fit_dir / "camera_fit.json").exists():
            cands = sorted(OUT_DIR.glob("round_*/camera_fit.json"), reverse=True)
            if cands:
                fit_dir = cands[0].parent
            else:
                verts = gather_verts(objs)
                stage = setup_stage(float(verts[:, 2].min()), hdri_strength=0.68)
                specs = make_fit_specs(fast=False)
                fit_views(stage, verts, specs, str(fit_dir))
        bake_export_and_render_7views(
            SLUG,
            objs,
            mats,
            REFS_DIR,
            OUT_DIR,
            fit_dir,
            EXPORT_GLB,
            EXPORT_BLEND,
            bake_res=2048,
            samples=samples,
            symmetry_axis="X",
            gap_tol=0.008,
        )
        # Composite transparent RGBA Cycles studio renders onto crisp pure white background
        # and regenerate 00_FINAL_7view_Ref_vs_Cycles2K.jpg so both rows share matching white studio backgrounds!
        from PIL import Image
        from stage3_common import compose_final_studio_sheet
        studio_dir = OUT_DIR / "final_studio_7views"
        for png in sorted(studio_dir.glob("studio_*.png")):
            rgba = Image.open(png).convert("RGBA")
            white = Image.new("RGBA", rgba.size, (255, 255, 255, 255))
            Image.alpha_composite(white, rgba).convert("RGB").save(png)
        compose_final_studio_sheet(
            SLUG,
            REFS_DIR,
            studio_dir,
            fit_dir / "camera_fit.json",
            OUT_DIR / "00_FINAL_7view_Ref_vs_Cycles2K.jpg",
        )


if __name__ == "__main__":
    main()
