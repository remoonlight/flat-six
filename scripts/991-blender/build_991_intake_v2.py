# -*- coding: utf-8 -*-
"""Build 2012 Porsche 911 Carrera S (991.1, 3.8L MA1.03) v2 Museum-Grade Ref-Fitted Intake Plenum & Dual-Snorkel Airbox.

Grounded in 7-view OEM reference sheet `02_intake_plenum_7views.jpg` (PET 107-010 & PET 106-000):
- 4 FlatSix-selectable objects in exact 991.1 Car Space (`cp(x, y_up, z_fwd)`):
    1. `Intake_Manifold_Left`   (+X Car Left, 3 sculpted arched runners + scalloped 3-port oval flange + collector cap)
    2. `Intake_Manifold_Right`  (-X Car Right, mirror 3-runner manifold)
    3. `Intake_Distributor_Throttle` (waffle-ribbed central resonance distributor 9A111002101 + twin stainless clamps +
        front vacuum actuator pod + MAP sensor + machined aluminum electronic throttle body 99760511601 + EPDM accordion boot)
    4. `Intake_Airbox_991` (contoured swept-wing waffle rear airbox 99111002202 + twin 4-pane white filter inspection windows +
        twin blue rubber corner grommets + twin S-curved swept rear intake snorkels)

CLI usage:
    blender.exe -b --factory-startup --python build_991_intake_v2.py -- <round_dir> <mode> [round_tag]
Modes:
    audit   : geometry audit only
    fit     : full 7-view coarse-to-fine fit + live progress sheet
    fitfast : fast local camera refine from previous camera_fit.json + live progress sheet
    all     : audit + 2K OptiX PBR bake + GLB/.blend export + 7-view Cycles AgX final comparison sheet
"""
import json
import math
import os
import shutil
import sys
from pathlib import Path

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector

BENCH_DIR = Path(__file__).resolve().parent
if str(BENCH_DIR) not in sys.path:
    sys.path.insert(0, str(BENCH_DIR))

from chassis991_lib import (
    MAT_BRASS,
    MAT_CAST_ALU,
    MAT_CAVITY,
    MAT_COMPOSITE,
    MAT_DARK_STEEL,
    MAT_FORGED_ALU,
    MAT_HARDWARE,
    MAT_RUBBER,
    MAT_STAINLESS,
    TAU,
    V,
    _make_oem_mat,
    add_bellows_c,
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
from refmodel_toolkit import (
    audit_assembly,
    catmull,
    cube_grid_bm,
    fit_views,
    gather_verts,
    lathe_bm,
    rounded_box_bm,
    setup_stage,
)
from stage3_common import (
    CYL_ZS,
    FLAT_SIX_991_DIR,
    INTAKE_PORT_X,
    INTAKE_PORT_Y,
    STAGE2_ROOT,
    STAGE3_ROOT,
    bake_export_and_render_7views,
    compose_round_sheet,
)

# Extra intake-specific OEM materials appended to build_oem_materials()
MAT_FILTER_WHITE = 12
MAT_GROMMET_BLUE = 13

SLUG = "02_intake_plenum"
REFS_DIR = STAGE2_ROOT / SLUG / "refs"
OUT_DIR = STAGE3_ROOT / SLUG
EXPORT_GLB = FLAT_SIX_991_DIR / "intake-991.glb"
EXPORT_BLEND = BENCH_DIR / "intake-991-v2.blend"

# =============================================================================
# PARAMETRIC DIMENSIONS (991.1 Car Space, metres, +X=Left, +Y=Up, +Z=Front)
# Grounded in master mating anchors + pixel measurements of all 7 reference views
# =============================================================================
P = {
    # Hard 991.1 Engine Mating Anchors (inboard of DFI injectors X=0.232, flush above MA1.03 intake ports!)
    "port_x": 0.192,               # 0.192 m (+X Left, -X Right; clears DFI fuel rails & injectors!)
    "port_y": 0.534,               # 0.534 m (flush above lifted MA1.03 head top & port studs!)
    "cyl_zs": list(CYL_ZS),        # [-1.698, -1.580, -1.462] (exact Porsche 118mm bore pitch)
    "plenum_z": -1.580,            # Center of distributor plenum along Z (+85mm forward synced to MA1.03!)

    # Flange & 3-Runner Manifolds (Left / Right)
    "port_rx": 0.019,              # Oval port inner bore half-width (X)
    "port_rz": 0.032,              # Oval port inner bore half-length (Z)
    "flange_thick": 0.011,         # Lower mounting flange thickness
    "flange_rim_x": 0.026,         # Outer oval lip half-width (X <= 0.218 -> 14mm clear of DFI injectors!)
    "flange_rim_z": 0.039,         # Compact outer oval lip half-length around port
    "runner_rx_bot": 0.023,        # Runner X-radius near flange
    "runner_rz_bot": 0.030,        # Runner Z-radius near flange
    "runner_rx_top": 0.028,        # Runner X-radius entering collector
    "runner_rz_top": 0.027,        # Runner Z-radius entering collector
    "runner_arch_x": 0.214,        # Clears fuel rail (X=0.268, Y=0.550) & injectors cleanly!
    "runner_top_z_spread": 0.062,  # Front/rear runner Z offset at collector (converges cleanly from 0.120!)

    # Longitudinal Collector Chamber & Smooth Oval Top Cap (strictly under BIW rear parcel shelf Y=0.795!)
    "coll_x": 0.172,
    "coll_y": 0.720,
    "coll_hx": 0.044,
    "coll_hy": 0.048,
    "coll_hz": 0.088,
    "cap_hx": 0.036,
    "cap_hz": 0.080,
    "cap_y": 0.766,                # Top <= 0.788 < 0.795 BIW rear parcel shelf!

    # Central Waffle-Ribbed Resonance Distributor (9A111002101)
    "dist_y": 0.718,               # Bottom 0.718-0.048=0.670 -> +12mm clear above oil console (0.658)!
    "dist_hx": 0.134,
    "dist_hy": 0.048,
    "dist_hz": 0.080,
    "clamp_x": 0.122,
    "clamp_w": 0.019,

    # Vacuum Diaphragm Actuator Pod (Front-Left of distributor)
    "vac_x": 0.032,
    "vac_y": 0.762,
    "vac_z": -1.471,
    "vac_r": 0.023,

    # Electronic Throttle Body (99760511601) + Corrugated Accordion Boot
    "tb_y": 0.706,
    "tb_z_front": -1.680,
    "tb_z_rear": -1.730,
    "tb_r": 0.042,
    "servo_x_end": -0.094,
    "boot_z_rear": -1.777,
    "boot_r_in": 0.038,
    "boot_r_out": 0.047,

    # Wide Swept-Wing Contoured Rear Airbox (99111002202) — sits deeply inside BIW lock-carrier!
    "ab_z": -1.823,
    "ab_y": 0.700,                 # Clears PADM/carrier/belt below AND BIW lock-carrier behind!
    "ab_hx": 0.302,
    "ab_hz": 0.056,                # Rear edge at -1.879 -> generous clearance ahead of BIW lock-carrier (-1.975)!
    "ab_hy_center": 0.056,
    "ab_hy_wing": 0.062,
    "ab_belly_drop": 0.020,
    "ab_wing_sweep_z": 0.010,
    "ab_roof_slope": 0.024,

    # Twin 4-Pane White Filter Inspection Windows
    "win_x_in": 0.106,
    "win_x_out": 0.239,
    "win_z_front": -1.809,
    "win_z_rear": -1.857,

    # Twin Blue Corner Grommet Bushings
    "grom_x": 0.260,
    "grom_y_top": 0.758,
    "grom_y_bot": 0.658,
    "grom_z": -1.823,
    "grom_r": 0.0145,

    # Twin Large S-Curved Swept Rear Intake Snorkels (pass cleanly UNDER BIW lock-carrier & INSIDE rear crash beam!)
    "snork_x_start": 0.172,
    "snork_x_tip": 0.098,
    "snork_y_start": 0.674,
    "snork_y_tip": 0.625,          # Cleanly between BIW lock-carrier (Y>=0.735) & rear bumper beam (Y<=0.530)!
    "snork_z_start": -1.865,
    "snork_z_tip": -1.951,         # Strictly inside BIW rear crash beam envelope (-2.055)!
    "snork_rx_start": 0.065,       # Wide rounded-rect duct half-width at airbox collar
    "snork_ry_start": 0.043,       # Chunky duct half-height
    "snork_rx_tip": 0.049,         # Crisp flared mouth lip half-width
    "snork_ry_tip": 0.028,         # Crisp flat-oval mouth lip half-height
}


# =============================================================================
# MATERIALS & GEOMETRY HELPERS
# =============================================================================
def build_intake_materials() -> list[bpy.types.Material]:
    mats = build_oem_materials()
    # Calibrate PA66 composite & EPDM rubber for deep satin-black OEM appearance under Cycles AgX studio lights!
    mats[MAT_COMPOSITE] = _make_oem_mat(
        "OEM_Intake_PA66_Black",
        (0.013, 0.014, 0.016),
        (0.025, 0.026, 0.029),
        metallic=0.04,
        rough_lo=0.34,
        rough_hi=0.46,
        noise_scale=130.0,
        bump_str=0.09,
        ao_dark=0.35,
    )
    mats[MAT_RUBBER] = _make_oem_mat(
        "OEM_Intake_EPDM_Black",
        (0.008, 0.009, 0.010),
        (0.016, 0.017, 0.019),
        metallic=0.01,
        rough_lo=0.52,
        rough_hi=0.68,
        noise_scale=150.0,
        bump_str=0.11,
        ao_dark=0.38,
    )
    mats[MAT_DARK_STEEL] = _make_oem_mat(
        "OEM_Intake_Dark_Trim",
        (0.020, 0.022, 0.026),
        (0.038, 0.040, 0.046),
        metallic=0.15,
        rough_lo=0.30,
        rough_hi=0.42,
        noise_scale=90.0,
        bump_str=0.07,
        ao_dark=0.38,
    )
    # Index 12: Bright crisp off-white pleated paper/mesh air filter medium
    mats.append(
        _make_oem_mat(
            "OEM_Filter_White",
            (0.84, 0.85, 0.84),
            (0.94, 0.95, 0.94),
            metallic=0.0,
            rough_lo=0.72,
            rough_hi=0.86,
            noise_scale=220.0,
            bump_str=0.14,
            ao_dark=0.68,
        )
    )
    # Index 13: Iconic OEM Porsche bright cobalt-blue rubber grommet bushings
    mats.append(
        _make_oem_mat(
            "OEM_Grommet_Blue",
            (0.03, 0.14, 0.56),
            (0.07, 0.24, 0.72),
            metallic=0.02,
            rough_lo=0.42,
            rough_hi=0.56,
            noise_scale=90.0,
            bump_str=0.08,
            ao_dark=0.48,
        )
    )
    return mats


def _tag_new(bm, old_f, mat_idx: int, smooth: bool = True):
    for f in bm.faces:
        if f not in old_f:
            f.material_index = mat_idx
            f.smooth = smooth


def add_deformed_rbox(bm, hx: float, hy: float, hz: float, r: float, matrix: Matrix, deform_fn, mat_idx: int, cuts: int = 10, smooth: bool = True):
    """Dense rounded box deformed analytically in local space before transforming to world space."""
    old_v, old_f = set(bm.verts), set(bm.faces)
    cube_grid_bm(bm, cuts + 1)
    new_v = [v for v in bm.verts if v not in old_v]
    r = min(r, hx * 0.98, hy * 0.98, hz * 0.98)
    ix, iy, iz = hx - r, hy - r, hz - r
    for v in new_v:
        p = V((v.co.x * hx, v.co.y * hy, v.co.z * hz))
        q = V((max(-ix, min(ix, p.x)), max(-iy, min(iy, p.y)), max(-iz, min(iz, p.z))))
        d = p - q
        co = q + d.normalized() * r if d.length > 1e-9 else p
        if deform_fn is not None:
            co = V(deform_fn(co.x, co.y, co.z))
        v.co = co
    bmesh.ops.transform(bm, matrix=matrix, verts=new_v)
    _tag_new(bm, old_f, mat_idx, smooth=smooth)


def _signed_pow(val: float, p: float) -> float:
    return math.copysign(abs(val) ** p, val) if abs(val) > 1e-9 else 0.0


def add_superellipse_sweep(
    bm,
    pts_car: list,
    rx_list: list,
    ry_list: list,
    up_hint_car=(0, 1, 0),
    power: float = 1.0,
    mat_idx: int = MAT_COMPOSITE,
    nseg: int = 28,
    caps=(True, True),
    samples_per_seg: int = 10,
):
    """Sweep a smooth elliptical or rounded-rectangular (power < 1) cross-section along a 3D Catmull-Rom curve.
    rx_list scales along local B (side/lateral), ry_list scales along local N (up_hint projected perpendicular to tangent).
    """
    pts_b = [cp(*pt) for pt in pts_car]
    path = catmull(pts_b, samples_per_seg=samples_per_seg)
    n = len(path)
    # Interpolate rx, ry along curve parameter u in [0, 1]
    u_ctrl = np.linspace(0.0, 1.0, len(rx_list))
    u_path = np.linspace(0.0, 1.0, n)
    rxs = np.interp(u_path, u_ctrl, rx_list)
    rys = np.interp(u_path, u_ctrl, ry_list)

    up_b = cd(*up_hint_car)
    old_f = set(bm.faces)
    rings = []
    prev_n = None
    for i, p in enumerate(path):
        if i == 0:
            t = (path[1] - path[0]).normalized()
        elif i == n - 1:
            t = (path[-1] - path[-2]).normalized()
        else:
            t = ((path[i + 1] - path[i]).normalized() + (path[i] - path[i - 1]).normalized()).normalized()
        # Stabilized frame aligned to up_b
        n_vec = up_b - t * up_b.dot(t)
        if n_vec.length < 1e-4:
            n_vec = prev_n if prev_n is not None else V((1, 0, 0))
            n_vec = (n_vec - t * n_vec.dot(t)).normalized()
        else:
            n_vec.normalize()
            if prev_n is not None and n_vec.dot(prev_n) < 0:
                n_vec = -n_vec
        prev_n = n_vec
        b_vec = t.cross(n_vec).normalized()
        ring = []
        for k in range(nseg):
            ang = TAU * k / nseg
            ca = _signed_pow(math.cos(ang), power)
            sa = _signed_pow(math.sin(ang), power)
            ring.append(bm.verts.new(p + b_vec * (ca * rxs[i]) + n_vec * (sa * rys[i])))
        rings.append(ring)

    for a, b in zip(rings[:-1], rings[1:]):
        for k in range(nseg):
            bm.faces.new((a[k], a[(k + 1) % nseg], b[(k + 1) % nseg], b[k]))
    if caps[0]:
        bm.faces.new(list(reversed(rings[0])))
    if caps[1]:
        bm.faces.new(rings[-1])
    _tag_new(bm, old_f, mat_idx, smooth=True)
    return rings


def add_oval_ring_band(
    bm,
    center_car,
    axis_car,
    u_car,
    ru: float,
    rv: float,
    thick: float,
    width: float,
    power: float = 0.72,
    mat_idx: int = MAT_STAINLESS,
    nseg: int = 44,
):
    """Closed oval/racetrack band clamp extruded along axis_car (e.g. X) with cross-section (ru along u, rv along v)."""
    c = cp(*center_car)
    ax = cd(*axis_car)
    u = cd(*u_car)
    u = (u - ax * u.dot(ax)).normalized()
    v = ax.cross(u).normalized()
    hw = width * 0.5
    old_f = set(bm.faces)
    prof_offsets = [(-hw, 0.0), (-hw, thick), (hw, thick), (hw, 0.0)]
    rings = []
    for t_ax, dr in prof_offsets:
        ring = []
        for k in range(nseg):
            ang = TAU * k / nseg
            ca = _signed_pow(math.cos(ang), power)
            sa = _signed_pow(math.sin(ang), power)
            ring.append(bm.verts.new(c + ax * t_ax + u * (ca * (ru + dr)) + v * (sa * (rv + dr))))
        rings.append(ring)
    for idx in range(4):
        a = rings[idx]
        b = rings[(idx + 1) % 4]
        for k in range(nseg):
            bm.faces.new((a[k], a[(k + 1) % nseg], b[(k + 1) % nseg], b[k]))
    _tag_new(bm, old_f, mat_idx, smooth=True)


def add_oval_port_flange_and_cavity(bm, cx: float, cy: float, cz: float, rx_out: float, rz_out: float, rx_in: float, rz_in: float, thick: float, nseg: int = 28):
    """Build a strictly manifold, watertight oval intake port flange ring with deep dark MAT_CAVITY recessed bore."""
    old_f = set(bm.faces)
    def ring_verts(rx, rz, y_off):
        return [
            bm.verts.new(cp(cx + _signed_pow(math.cos(TAU * k / nseg), 0.78) * rx,
                            cy + y_off,
                            cz + _signed_pow(math.sin(TAU * k / nseg), 0.78) * rz))
            for k in range(nseg)
        ]

    r_out_bot = ring_verts(rx_out, rz_out, 0.0)
    r_out_top = ring_verts(rx_out * 0.96, rz_out * 0.96, thick)
    r_in_bot = ring_verts(rx_in, rz_in, 0.0)
    r_in_deep = ring_verts(rx_in * 0.92, rz_in * 0.92, thick + 0.024)

    # Outer skirt (r_out_bot -> r_out_top)
    for k in range(nseg):
        kn = (k + 1) % nseg
        bm.faces.new((r_out_bot[k], r_out_bot[kn], r_out_top[kn], r_out_top[k]))
    # Top cap closing outer shell cleanly (every edge on r_out_top now has exactly 2 faces!)
    bm.faces.new(r_out_top)
    # Bottom mating gasket ring (r_out_bot -> r_in_bot)
    for k in range(nseg):
        kn = (k + 1) % nseg
        bm.faces.new((r_out_bot[kn], r_out_bot[k], r_in_bot[k], r_in_bot[kn]))
    _tag_new(bm, old_f, MAT_COMPOSITE, smooth=True)

    # Recessed dark cavity bore wall (r_in_bot -> r_in_deep) + cavity ceiling cap (every edge strictly 2 faces!)
    old_f2 = set(bm.faces)
    for k in range(nseg):
        kn = (k + 1) % nseg
        bm.faces.new((r_in_bot[kn], r_in_bot[k], r_in_deep[k], r_in_deep[kn]))
    bm.faces.new(list(reversed(r_in_deep)))
    _tag_new(bm, old_f2, MAT_CAVITY, smooth=True)


def add_bolt_ear(bm, cx: float, cy: float, cz: float, thick: float, ear_r: float = 0.0115):
    """Molded black polymer bolt ear with bright zinc steel compression sleeve + bolt hole cavity."""
    # Black ear boss
    add_cyl(bm, cp(cx, cy, cz), cp(cx, cy + thick, cz), ear_r, ear_r * 0.94, MAT_COMPOSITE, nseg=18)
    # Bright steel insert bushing visible from both top and bottom
    add_cyl(bm, cp(cx, cy - 0.0006, cz), cp(cx, cy + thick + 0.0008, cz), ear_r * 0.56, ear_r * 0.56, MAT_HARDWARE, nseg=16)
    # Center bolt hole recess
    add_cyl(bm, cp(cx, cy - 0.0009, cz), cp(cx, cy + thick + 0.0011, cz), ear_r * 0.28, ear_r * 0.28, MAT_CAVITY, nseg=12)


# =============================================================================
# SUB-ASSEMBLY 1 & 2: LEFT & RIGHT 3-RUNNER INTAKE MANIFOLDS
# =============================================================================
def build_intake_manifold(side: float, mats):
    """side = +1.0 -> Intake_Manifold_Left (+X Car Left); side = -1.0 -> Intake_Manifold_Right (-X Car Right)."""
    tag = "Left" if side > 0 else "Right"
    bm = bmesh.new()

    px = P["port_x"]
    py = P["port_y"]
    zs = P["cyl_zs"]
    pz = P["plenum_z"]
    ft = P["flange_thick"]

    # 1. Three sculpted oval intake port flanges with dark recessed cavities (flush at Y = 0.486)
    for cz in zs:
        add_oval_port_flange_and_cavity(
            bm,
            side * px,
            py,
            cz,
            rx_out=P["flange_rim_x"],
            rz_out=P["flange_rim_z"],
            rx_in=P["port_rx"],
            rz_in=P["port_rz"],
            thick=ft,
            nseg=28,
        )

    # Connecting scalloped base web linking the 3 oval port flanges (watertight continuous flange plate)
    for z_mid in ((zs[0] + zs[1]) * 0.5, (zs[1] + zs[2]) * 0.5):
        add_rbox(
            bm,
            0.023,
            0.032,
            ft * 0.50,
            0.003,
            cmat((side * px, py + ft * 0.50, z_mid), (1, 0, 0), (0, 1, 0)),
            MAT_COMPOSITE,
            cuts=3,
        )

    # 8 perimeter bolt ears with bright steel compression sleeves (balanced overhang matching 06_ref_bottom & 03_ref_left!)
    ear_coords = [
        # Front port ears (outer-front, outer-side, inner-front)
        (px + 0.014, zs[2] + 0.036),
        (px + 0.037, zs[2] + 0.012),
        (px - 0.015, zs[2] + 0.036),
        # Mid-front & mid-rear inner-bridge ears
        (px - 0.025, (zs[1] + zs[2]) * 0.5),
        (px - 0.025, (zs[0] + zs[1]) * 0.5),
        # Middle port outer boss
        (px + 0.036, zs[1]),
        # Rear port ears (outer-side, outer-rear, inner-rear)
        (px + 0.037, zs[0] - 0.012),
        (px + 0.012, zs[0] - 0.036),
        (px - 0.016, zs[0] - 0.034),
    ]
    for ex, ez in ear_coords:
        add_bolt_ear(bm, side * ex, py, ez, ft, ear_r=0.0115)
        # Short web tab tying ear solidly into nearest port flange
        near_z = min(zs, key=lambda zc: abs(zc - ez))
        mx = 0.5 * (ex + px)
        mz = 0.5 * (ez + near_z)
        add_cyl(bm, cp(side * ex, py + ft * 0.5, ez), cp(side * mx, py + ft * 0.5, mz), ft * 0.48, ft * 0.48, MAT_COMPOSITE, nseg=12)

    # 2. Three Sculpted Arched Oval-to-Round Intake Runners converging into longitudinal collector
    z_top_targets = [pz - P["runner_top_z_spread"], pz, pz + P["runner_top_z_spread"]]
    coll_x = P["coll_x"]
    coll_y = P["coll_y"]
    arch_x = P["runner_arch_x"]

    for idx, (cz, tz) in enumerate(zip(zs, z_top_targets)):
        # Arch smoothly upward & slightly outward, then curve inward & converge longitudinally into collector
        pts = [
            (side * px, py + ft * 0.6, cz),
            (side * (arch_x + 0.002), py + 0.056, cz * 0.80 + tz * 0.20),
            (side * (arch_x - 0.006), py + 0.118, cz * 0.42 + tz * 0.58),
            (side * (coll_x + 0.040), coll_y - 0.016, cz * 0.12 + tz * 0.88),
            (side * (coll_x - 0.004), coll_y - 0.002, tz),
        ]
        # Cross-section transitions from tall oval (in Z) to fuller oval entering collector
        # In add_superellipse_sweep: local N ~ up_hint=(0,0,1) -> Z, local B ~ X/Y normal
        r_side = [P["runner_rx_bot"], P["runner_rx_bot"] * 1.04, 0.025, 0.026, P["runner_rx_top"]]
        r_long = [P["runner_rz_bot"], P["runner_rz_bot"] * 0.94, 0.031, 0.029, P["runner_rz_top"]]
        add_superellipse_sweep(
            bm,
            pts,
            rx_list=r_side,
            ry_list=r_long,
            up_hint_car=(0, 0, 1),
            power=0.86,
            mat_idx=MAT_COMPOSITE,
            nseg=24,
            caps=(True, True),
            samples_per_seg=8,
        )
        # Sculpted external reinforcing gusset ribs at the runner base & outer knee (seen in 03_ref_left / 04_ref_right / 02_ref_front!)
        add_rbox(
            bm,
            0.004,
            0.016,
            0.022,
            0.0015,
            cmat((side * (px + 0.025), py + ft + 0.018, cz), (1, 0, 0), (0, 1, 0)),
            MAT_COMPOSITE,
            cuts=2,
        )
        # Molded runner parting-line rib along outer curve
        rib_r_pts = [
            (side * (px + 0.022), py + ft + 0.012, cz),
            (side * (arch_x + 0.022), py + 0.072, cz * 0.72 + tz * 0.28),
            (side * (arch_x + 0.014), py + 0.130, cz * 0.35 + tz * 0.65),
        ]
        add_superellipse_sweep(
            bm,
            rib_r_pts,
            rx_list=[0.0022, 0.0025, 0.0022],
            ry_list=[0.0035, 0.0040, 0.0032],
            up_hint_car=(0, 0, 1),
            power=0.5,
            mat_idx=MAT_COMPOSITE,
            nseg=8,
            caps=(True, True),
            samples_per_seg=4,
        )

    # Molded harness / sensor clips on outer-front and outer-rear runner shoulders (visible in 03_ref_left & 05_ref_top)
    add_rbox(bm, 0.011, 0.015, 0.014, 0.003, cmat((side * (arch_x + 0.010), py + 0.068, zs[0] - 0.014), (1, 0, 0), (0, 1, 0)), MAT_COMPOSITE, cuts=2)
    add_cyl(bm, cp(side * (arch_x + 0.014), py + 0.055, zs[0] - 0.014), cp(side * (arch_x + 0.014), py + 0.088, zs[0] - 0.014), 0.006, 0.005, MAT_DARK_STEEL, nseg=12)
    add_rbox(bm, 0.010, 0.014, 0.012, 0.003, cmat((side * (arch_x + 0.008), py + 0.095, zs[2] + 0.010), (1, 0, 0), (0, 1, 0)), MAT_COMPOSITE, cuts=2)

    # Small cylindrical mounting standoffs on underside of runners (seen in 06_ref_bottom!)
    for z_boss in ((zs[0] + zs[1]) * 0.5, (zs[1] + zs[2]) * 0.5):
        add_cyl(bm, cp(side * (px - 0.020), py + 0.045, z_boss), cp(side * (px - 0.020), py + 0.095, z_boss), 0.008, 0.009, MAT_COMPOSITE, nseg=14)
        add_cyl(bm, cp(side * (px - 0.020), py + 0.043, z_boss), cp(side * (px - 0.020), py + 0.052, z_boss), 0.0035, 0.0035, MAT_CAVITY, nseg=10)

    # 3. Sculpted Longitudinal Collector Chamber bridging the 3 runners into distributor coupler
    def deform_collector(x, y, z):
        # Local X = car X, local Y = -car Z, local Z = car Y (from cmat(..., (1,0,0), (0,1,0)))
        # Wait: cmat(origin, (1,0,0), (0,1,0)) -> local X = (1,0,0) car X; local Z = (0,1,0) car Y; local Y = ZxX = (0,0,-1) car -Z (rear)!
        # Taper slightly inward toward distributor neck & dome gently on top
        u_z = z / P["coll_hy"]  # vertical [-1, 1]
        u_y = y / P["coll_hz"]  # fore-aft [-1, 1]
        # Slight horizontal taper toward ends
        sx = 1.0 - 0.08 * (u_y * u_y)
        sz = 1.0 - 0.06 * (u_y * u_y)
        return (x * sx, y, z * sz)

    add_deformed_rbox(
        bm,
        P["coll_hx"],
        P["coll_hz"],
        P["coll_hy"],
        0.024,
        cmat((side * coll_x, coll_y, pz), (1, 0, 0), (0, 1, 0)),
        deform_collector,
        MAT_COMPOSITE,
        cuts=8,
    )

    # Inward coupling neck extending from collector into distributor clamp zone (ensures watertight overlap with Distributor!)
    add_rbox(
        bm,
        0.032,
        P["dist_hz"] * 0.94,
        P["dist_hy"] * 0.94,
        0.022,
        cmat((side * (P["clamp_x"] + 0.012), P["dist_y"], pz), (1, 0, 0), (0, 1, 0)),
        MAT_COMPOSITE,
        cuts=5,
    )

    # 4. Iconic Raised Smooth Pill-Shaped Collector Top Cap Pad (super prominent in 05_ref_top, 01_ref_rear, 02_ref_front, 00_hero!)
    add_rbox(
        bm,
        P["cap_hx"],
        P["cap_hz"],
        0.012,
        0.009,
        cmat((side * (coll_x + 0.002), P["cap_y"], pz), (1, 0, 0), (0, 1, 0)),
        MAT_COMPOSITE,
        cuts=6,
    )
    # Subtle outer raised bezel lip around the smooth top cap pad
    add_rbox(
        bm,
        P["cap_hx"] + 0.0035,
        P["cap_hz"] + 0.0035,
        0.007,
        0.005,
        cmat((side * (coll_x + 0.002), P["cap_y"] - 0.004, pz), (1, 0, 0), (0, 1, 0)),
        MAT_COMPOSITE,
        cuts=5,
    )
    # Small cylindrical mounting bosses fore & aft of the collector shoulder (visible in 05_ref_top & 01_ref_rear)
    for sz_b in (-1.0, 1.0):
        add_cyl(
            bm,
            cp(side * (coll_x + 0.038), coll_y + 0.018, pz + sz_b * 0.095),
            cp(side * (coll_x + 0.038), coll_y + 0.044, pz + sz_b * 0.095),
            0.009,
            0.008,
            MAT_COMPOSITE,
            nseg=14,
        )
        add_cyl(
            bm,
            cp(side * (coll_x + 0.038), coll_y + 0.042, pz + sz_b * 0.095),
            cp(side * (coll_x + 0.038), coll_y + 0.046, pz + sz_b * 0.095),
            0.004,
            0.004,
            MAT_CAVITY,
            nseg=10,
        )

    return finalize_part(f"Intake_Manifold_{tag}", bm, mats, sharp_deg=42.0)


# =============================================================================
# SUB-ASSEMBLY 3: CENTRAL WAFFLE DISTRIBUTOR + THROTTLE BODY + ACCORDION BOOT
# =============================================================================
def build_distributor_throttle(mats):
    bm = bmesh.new()

    dy = P["dist_y"]
    pz = P["plenum_z"]
    dhx = P["dist_hx"]
    dhy = P["dist_hy"]
    dhz = P["dist_hz"]

    # 1. Sculpted Central Resonance Crossover Barrel (9A111002101)
    # In cmat((0, dy, pz), (1,0,0), (0,1,0)): local X = car X, local Y = -car Z (+Y is rear!), local Z = car Y (+Z is up!)
    def deform_dist(x, y, z):
        ux = x / dhx  # [-1, 1] left-right
        uy = y / dhz  # [-1, 1] front(-1) to rear(+1)
        uz = z / dhy  # [-1, 1] bottom(-1) to top(+1)
        # Gently arched barrel top + deep smooth bottom (matches 02_ref_front!)
        top_arch = 0.010 * (1.0 - 0.35 * uy * uy) * max(0.0, uz)
        # Subtle crescent Z-recess on front-bottom face (visible in 06_ref_bottom without raising front arch!)
        front_recess = 0.016 * (1.0 - ux * ux) * max(0.0, -uy) * max(0.0, -uz)
        # Subtle waist pinch at rear outer corners curving into throttle funnel
        rear_pinch = 1.0 - 0.14 * max(0.0, uy) * (ux * ux)
        return (x, y * rear_pinch + front_recess, z + top_arch)

    add_deformed_rbox(
        bm,
        dhx,
        dhz,
        dhy,
        0.028,
        cmat((0.0, dy, pz), (1, 0, 0), (0, 1, 0)),
        deform_dist,
        MAT_COMPOSITE,
        cuts=12,
    )

    # 2. Crisp Iconic External WAFFLE GRID RIBS wrapping top AND front curved face (visible in 02_ref_front & 05_ref_top!)
    # 7 longitudinal curved ribs running front-bottom over top crown to rear shoulder
    for rx in np.linspace(-0.086, 0.086, 7):
        rib_pts = []
        for ang in np.linspace(math.radians(-18.0), math.radians(178.0), 13):
            # ang=0 is front (+Z), ang=90 is top (+Y), ang=180 is rear (-Z)
            z_c = pz + math.cos(ang) * (dhz - 0.004)
            y_surf = dy + math.sin(ang) * (dhy + 0.005) + 0.008 * max(0.0, math.sin(ang))
            rib_pts.append((rx, y_surf, z_c))
        add_superellipse_sweep(
            bm,
            rib_pts,
            rx_list=[0.0026] * len(rib_pts),
            ry_list=[0.0072] * len(rib_pts),
            up_hint_car=(0, 1, 0),
            power=0.42,
            mat_idx=MAT_COMPOSITE,
            nseg=10,
            caps=(True, True),
            samples_per_seg=3,
        )

    # 6 transverse ribs running left-to-right across the front & top waffle grid
    for ang_deg in (12.0, 42.0, 72.0, 102.0, 132.0, 158.0):
        ang = math.radians(ang_deg)
        z_c = pz + math.cos(ang) * (dhz - 0.002)
        y_surf = dy + math.sin(ang) * (dhy + 0.005) + 0.008 * max(0.0, math.sin(ang))
        add_rbox(
            bm,
            dhx - 0.020,
            0.0026,
            0.0068,
            0.001,
            cmat((0.0, y_surf, z_c), (1, 0, 0), (0, math.sin(ang), math.cos(ang))),
            MAT_COMPOSITE,
            cuts=2,
        )

    # 3. Twin Wide Bright Stainless Oval Band Clamps + Rubber Coupler Sleeves + Clamp Screw Blocks
    for s in (-1.0, 1.0):
        cx = s * P["clamp_x"]
        # Black EPDM coupler sleeve slightly wider than stainless band
        add_oval_ring_band(
            bm,
            (cx, dy + 0.003, pz),
            (1, 0, 0),
            (0, 0, 1),
            ru=dhz + 0.003,
            rv=dhy + 0.006,
            thick=0.0045,
            width=P["clamp_w"] + 0.016,
            power=0.72,
            mat_idx=MAT_RUBBER,
            nseg=44,
        )
        # Raised molding lip ridges flanking coupler sleeve
        for dx_lip in (-0.014, 0.014):
            add_oval_ring_band(
                bm,
                (cx + dx_lip, dy + 0.003, pz),
                (1, 0, 0),
                (0, 0, 1),
                ru=dhz + 0.004,
                rv=dhy + 0.007,
                thick=0.004,
                width=0.005,
                power=0.72,
                mat_idx=MAT_COMPOSITE,
                nseg=40,
            )
        # Gleaming wide stainless steel clamping band (super prominent in ALL views!)
        add_oval_ring_band(
            bm,
            (cx, dy + 0.003, pz),
            (1, 0, 0),
            (0, 0, 1),
            ru=dhz + 0.006,
            rv=dhy + 0.009,
            thick=0.0038,
            width=P["clamp_w"],
            power=0.72,
            mat_idx=MAT_STAINLESS,
            nseg=44,
        )
        # Clamp tensioner screw / trunnion block at front & rear of each band clamp
        for z_off in (-dhz - 0.010, dhz + 0.010):
            add_rbox(
                bm,
                0.011,
                0.008,
                0.008,
                0.0025,
                cmat((cx, dy - 0.004, pz + z_off), (1, 0, 0), (0, 1, 0)),
                MAT_STAINLESS,
                cuts=2,
            )
            add_bolt_c(
                bm,
                cp(cx + s * 0.011, dy - 0.004, pz + z_off),
                cd(s, 0, 0),
                size=0.0045,
                head_h=0.005,
                shank=0.006,
                mat_idx=MAT_HARDWARE,
            )

    # 4. Top-Center MAP Pressure Sensor (#25)
    add_rbox(bm, 0.010, 0.022, 0.011, 0.0025, cmat((0.0, dy + dhy + 0.018, pz - 0.022), (1, 0, 0), (0, 1, 0)), MAT_DARK_STEEL, cuts=3)
    add_rbox(bm, 0.014, 0.008, 0.006, 0.002, cmat((0.0, dy + dhy + 0.013, pz - 0.006), (1, 0, 0), (0, 1, 0)), MAT_COMPOSITE, cuts=2)
    add_bolt_c(bm, cp(0.0, dy + dhy + 0.019, pz - 0.004), cd(0, 1, 0), size=0.0032, head_h=0.003, shank=0.008, mat_idx=MAT_HARDWARE)

    # 5. Front-Left Vacuum Resonance Flap Diaphragm Actuator Pod (#13)
    vx, vy, vz, vr = P["vac_x"], P["vac_y"], P["vac_z"], P["vac_r"]
    vac_axis = cd(0.18, 0.35, 0.92)
    # Mounting stalk connecting pod cleanly into distributor front face
    add_cyl(bm, cp(vx - 0.008, dy + 0.016, pz + dhz - 0.012), cp(vx, vy - 0.008, vz), 0.011, 0.012, MAT_COMPOSITE, nseg=16)
    # Mushroom vacuum diaphragm canister with crimped center flange
    add_lathe_c(
        bm,
        [
            (0.008, -0.014),
            (vr * 0.85, -0.010),
            (vr * 1.06, -0.002),
            (vr * 1.06, 0.004),
            (vr * 0.94, 0.008),
            (vr * 0.78, 0.016),
            (0.010, 0.021),
        ],
        cp(vx, vy, vz),
        vac_axis,
        MAT_COMPOSITE,
        nseg=26,
        cap0=True,
        cap1=True,
    )
    # Top vacuum line stub on pod
    add_cyl(bm, cp(vx, vy, vz) + vac_axis * 0.016, cp(vx, vy, vz) + vac_axis * 0.032, 0.006, 0.005, MAT_DARK_STEEL, nseg=14)

    # Twin underside vacuum/resonance ports inside crescent recess (visible in 06_ref_bottom!)
    add_cyl(bm, cp(-0.008, dy - dhy + 0.002, pz + 0.022), cp(-0.008, dy - dhy + 0.014, pz + 0.068), 0.010, 0.010, MAT_COMPOSITE, nseg=16)
    add_cyl(bm, cp(0.014, dy - dhy + 0.002, pz + 0.022), cp(0.014, dy - dhy + 0.014, pz + 0.062), 0.008, 0.008, MAT_COMPOSITE, nseg=14)

    # 6. Rearward Sculpted Tapered Y-Funnel Neck into Electronic Throttle Body
    tb_y = P["tb_y"]
    tb_zf = P["tb_z_front"]
    tb_zr = P["tb_z_rear"]
    tb_r = P["tb_r"]

    funnel_pts = [
        (0.0, dy, pz - 0.045),
        (0.0, dy - 0.006, pz - 0.075),
        (0.0, tb_y, tb_zf + 0.010),
    ]
    add_superellipse_sweep(
        bm,
        funnel_pts,
        rx_list=[0.072, 0.054, tb_r * 1.02],
        ry_list=[0.042, 0.042, tb_r * 1.02],
        up_hint_car=(0, 1, 0),
        power=0.88,
        mat_idx=MAT_COMPOSITE,
        nseg=28,
        caps=(True, True),
        samples_per_seg=6,
    )
    # Small angled breather spigot on rear-right shoulder of distributor (seen in 05_ref_top, 06_ref_bottom, 02_ref_front!)
    add_cyl(bm, cp(-0.028, tb_y + 0.008, tb_zf + 0.026), cp(-0.072, tb_y + 0.004, tb_zf + 0.004), 0.012, 0.011, MAT_COMPOSITE, nseg=16)
    # Small purge nipple on Car-Left (+X) side of throttle neck (seen in 05_ref_top & 00_hero!)
    add_cyl(bm, cp(0.030, tb_y + 0.004, tb_zf + 0.004), cp(0.068, tb_y + 0.004, tb_zf + 0.004), 0.0055, 0.0045, MAT_DARK_STEEL, nseg=12)

    # Square 4-bolt composite mating flange at distributor exit
    add_rbox(bm, 0.048, 0.009, 0.048, 0.009, cmat((0.0, tb_y, tb_zf + 0.005), (1, 0, 0), (0, 1, 0)), MAT_COMPOSITE, cuts=4)

    # 7. Machined Silver Aluminum Electronic Throttle Body (99760511601)
    # Main machined silver aluminum bore barrel
    add_lathe_c(
        bm,
        [
            (tb_r * 1.04, 0.0),
            (tb_r * 1.08, 0.006),
            (tb_r * 1.00, 0.010),
            (tb_r * 0.98, 0.044),
            (tb_r * 1.05, 0.050),
            (tb_r * 1.02, 0.058),
        ],
        cp(0.0, tb_y, tb_zf),
        cd(0, 0, -1),
        MAT_FORGED_ALU,
        nseg=32,
        cap0=True,
        cap1=True,
    )
    # 4-bolt machined aluminum mounting flange ears + Torx bolts
    add_rbox(bm, 0.050, 0.008, 0.050, 0.009, cmat((0.0, tb_y, tb_zf - 0.006), (1, 0, 0), (0, 1, 0)), MAT_FORGED_ALU, cuts=4)
    for sx in (-0.037, 0.037):
        for sy in (-0.037, 0.037):
            add_bolt_c(bm, cp(sx, tb_y + sy, tb_zf - 0.012), cd(0, 0, -1), size=0.0042, head_h=0.005, shank=0.022, mat_idx=MAT_HARDWARE)

    # Iconic Side Servo Motor Housing projecting Car-RIGHT (-X_car)
    tb_zm = 0.5 * (tb_zf + tb_zr)
    # Horizontal silver motor cylinder barrel on upper-right flank
    add_cyl(bm, cp(-0.024, tb_y + 0.014, tb_zm + 0.002), cp(P["servo_x_end"] + 0.012, tb_y + 0.014, tb_zm + 0.002), 0.021, 0.020, MAT_FORGED_ALU, nseg=24)
    # Rectangular silver gear drive bridge linking bore to motor barrel
    add_rbox(bm, 0.032, 0.026, 0.036, 0.006, cmat((-0.050, tb_y, tb_zm), (1, 0, 0), (0, 1, 0)), MAT_FORGED_ALU, cuts=3)
    # Black plastic TPS electronics cover cap on far Car-Right (-X) face + silver retaining clips
    add_rbox(bm, 0.009, 0.027, 0.038, 0.004, cmat((P["servo_x_end"] + 0.004, tb_y, tb_zm), (1, 0, 0), (0, 1, 0)), MAT_DARK_STEEL, cuts=3)
    for sz_c in (-0.018, 0.018):
        add_rbox(bm, 0.006, 0.005, 0.008, 0.001, cmat((P["servo_x_end"] + 0.008, tb_y + 0.022, tb_zm + sz_c), (1, 0, 0), (0, 1, 0)), MAT_STAINLESS, cuts=2)
    # Circular machined shaft boss on Car-Left (+X) side of throttle body (visible in 03_ref_left & 00_hero!)
    add_cyl(bm, cp(0.032, tb_y, tb_zm), cp(0.054, tb_y, tb_zm), 0.017, 0.015, MAT_FORGED_ALU, nseg=22)
    add_cyl(bm, cp(0.052, tb_y, tb_zm), cp(0.056, tb_y, tb_zm), 0.010, 0.010, MAT_HARDWARE, nseg=18)

    # 8. Corrugated Black EPDM Accordion Bellows Boot + Twin Stainless Hose Clamps
    boot_zr = P["boot_z_rear"]
    add_bellows_c(
        bm,
        cp(0.0, tb_y, tb_zr + 0.004),
        cp(0.0, tb_y - 0.002, boot_zr - 0.004),
        P["boot_r_in"],
        P["boot_r_out"],
        n_waves=6,
        mat_idx=MAT_RUBBER,
        nseg=32,
    )
    # Twin gleaming stainless worm-drive clamps on front & rear cuffs of bellows
    for cz_cl in (tb_zr - 0.004, boot_zr + 0.005):
        add_lathe_c(
            bm,
            [(P["boot_r_in"] + 0.001, -0.006), (P["boot_r_in"] + 0.0055, -0.006), (P["boot_r_in"] + 0.0055, 0.006), (P["boot_r_in"] + 0.001, 0.006)],
            cp(0.0, tb_y - 0.001, cz_cl),
            cd(0, 0, -1),
            MAT_STAINLESS,
            nseg=32,
            closed=True,
        )
        # Worm-gear screw block on Car-Right flank
        add_rbox(bm, 0.007, 0.007, 0.009, 0.002, cmat((-P["boot_r_in"] - 0.007, tb_y + 0.008, cz_cl), (1, 0, 0), (0, 1, 0)), MAT_HARDWARE, cuts=2)

    return finalize_part("Intake_Distributor_Throttle", bm, mats, sharp_deg=42.0)


# =============================================================================
# SUB-ASSEMBLY 4: WIDE CONTOURED WAFFLE REAR AIRBOX + FILTER WINDOWS + SNORKELS
# =============================================================================
def build_rear_airbox(mats):
    bm = bmesh.new()

    ab_z = P["ab_z"]
    ab_y = P["ab_y"]
    ab_hx = P["ab_hx"]
    ab_hz = P["ab_hz"]
    hy_c = P["ab_hy_center"]
    hy_w = P["ab_hy_wing"]
    tb_y = P["tb_y"]

    # 1. Front Intake Collar Throat mating watertightly into EPDM bellows boot
    add_cyl(bm, cp(0.0, tb_y - 0.002, P["boot_z_rear"] + 0.012), cp(0.0, tb_y - 0.004, ab_z + ab_hz - 0.015), 0.042, 0.044, MAT_COMPOSITE, nseg=28)

    # 2. Central Waffle-Ribbed Bridge Section (|X| <= 0.102)
    # Local cmat((0, ab_y, ab_z), (1,0,0), (0,1,0)): local X = car X, local Y = -car Z (+Y rear!), local Z = car Y (+Z up!)
    def deform_ab_center(x, y, z):
        uy = y / (ab_hz * 0.96)   # -1 front, +1 rear
        uz = z / hy_c             # -1 bottom, +1 top
        # Pillowed curved top & rear face; lifted cleanly on lower-rear so it never hangs below snorkels!
        rear_bulge = 0.010 * (1.0 - 0.45 * uz * uz) * max(0.0, uy)
        top_slope = -0.014 * max(0.0, uy) * max(0.0, uz)
        rear_under_lift = 0.018 * max(0.0, (uy + 0.2) / 1.2) * max(0.0, -uz)
        front_chin = -0.022 * max(0.0, -uy) * max(0.0, -uz)
        return (x, y + rear_bulge, z + top_slope + rear_under_lift + front_chin)

    add_deformed_rbox(
        bm,
        0.104,
        ab_hz * 0.96,
        hy_c,
        0.020,
        cmat((0.0, ab_y + 0.010, ab_z), (1, 0, 0), (0, 1, 0)),
        deform_ab_center,
        MAT_COMPOSITE,
        cuts=10,
    )

    # Iconic Central Waffle Grid Ribs (clean 7x5 square grid flush on central bridge!)
    for rx in np.linspace(-0.084, 0.084, 7):
        add_deformed_rbox(
            bm,
            0.0024,
            ab_hz * 0.99,
            hy_c + 0.003,
            0.001,
            cmat((rx, ab_y + 0.010, ab_z), (1, 0, 0), (0, 1, 0)),
            deform_ab_center,
            MAT_COMPOSITE,
            cuts=6,
        )
    for rz_frac in np.linspace(-0.70, 0.78, 5):
        add_rbox(
            bm,
            0.098,
            ab_hz + 0.007,
            0.0024,
            0.001,
            cmat((0.0, ab_y + 0.012 + rz_frac * hy_c, ab_z), (1, 0, 0), (0, 1, 0)),
            MAT_COMPOSITE,
            cuts=3,
        )

    # 3. Twin Sculpted Left & Right Filter-Element Wing Chambers + Outer Tapered Grommet Pods
    wing_x_in = 0.090
    wing_hx = 0.5 * (ab_hx - wing_x_in)  # spans cleanly from |X| = 0.090 to ab_hx (exact width!)
    for s in (-1.0, 1.0):
        wing_cx = s * (wing_x_in + wing_hx)

        def deform_wing(x, y, z, side_sign=s):
            # u_out: 0 at inner edge (near central bridge), 1 at far outer tip (|X| = ab_hx)
            u_out = (x * side_sign + wing_hx) / (2.0 * wing_hx)
            u_out = max(0.0, min(1.0, u_out))
            uy = y / ab_hz   # -1 front, +1 rear
            uz = z / hy_w    # -1 bottom, +1 top

            # Planform sweep seen in 05_ref_top & 06_ref_bottom:
            # Fuller outer shoulders with smooth rounded outer cap (fills outer-front red in TOP/BOTTOM!)
            front_curve = -0.015 * math.sin(math.pi * u_out) + 0.014 * (u_out ** 2.6)
            rear_taper = -0.020 * max(0.0, (u_out - 0.62) / 0.38) ** 1.6
            y_new = y + (front_curve if uy < 0 else rear_taper) * abs(uy)

            # Vertical profile seen in 01_ref_rear, 02_ref_front, 03_ref_left:
            roof_slope = -P["ab_roof_slope"] * max(0.0, (uy + 0.25) / 1.25) * max(0.0, uz)
            # Outer tip tapers up cleanly on the lower flank (trims cyan under outer wings in REAR!)
            tip_taper = 1.0 - 0.38 * max(0.0, (u_out - 0.48) / 0.52) ** 1.5
            outer_bot_lift = 0.036 * max(0.0, (u_out - 0.40) / 0.60) ** 1.4 * max(0.0, -uz)
            # Deep contoured lower front chin concentrated at front-bottom, lifting cleanly toward rear!
            front_bias = max(0.0, (0.35 - uy) / 1.35) ** 1.2
            rear_bot_lift = 0.024 * max(0.0, (uy - 0.15) / 0.85) * max(0.0, -uz)
            chin = -P["ab_belly_drop"] * (1.0 - 0.72 * u_out * u_out) * front_bias * max(0.0, -uz)
            z_new = z * tip_taper + roof_slope + chin + outer_bot_lift + rear_bot_lift
            return (x, y_new, z_new)

        add_deformed_rbox(
            bm,
            wing_hx,
            ab_hz,
            hy_w,
            0.020,
            cmat((wing_cx, ab_y, ab_z), (1, 0, 0), (0, 1, 0)),
            deform_wing,
            MAT_COMPOSITE,
            cuts=12,
        )

        # Horizontal mid-seam flange lip wrapping around the perimeter (splits upper cover & lower tub!)
        add_deformed_rbox(
            bm,
            wing_hx + 0.005,
            ab_hz + 0.005,
            0.006,
            0.003,
            cmat((wing_cx, ab_y - 0.006, ab_z), (1, 0, 0), (0, 1, 0)),
            deform_wing,
            MAT_COMPOSITE,
            cuts=8,
        )

        # Front vertical & horizontal waffle reinforcement ribs + cover latch clips (visible in 02_ref_front & 05_ref_top!)
        for rx_rib in (0.115, 0.145, 0.175, 0.205, 0.235, 0.262):
            u_r = (rx_rib - wing_x_in) / (2.0 * wing_hx)
            f_off = 0.015 * math.sin(math.pi * u_r) - 0.014 * (u_r ** 2.6)
            h_rib = hy_w * (0.84 - 0.25 * max(0.0, u_r - 0.45))
            add_rbox(
                bm,
                0.0024,
                0.0045,
                h_rib,
                0.001,
                cmat((s * rx_rib, ab_y - 0.006, ab_z + ab_hz + f_off + 0.002), (1, 0, 0), (0, 1, 0)),
                MAT_COMPOSITE,
                cuts=2,
            )
        for ry_rib in (-0.048, -0.008, 0.032):
            add_rbox(
                bm,
                wing_hx * 0.88,
                0.0045,
                0.0024,
                0.001,
                cmat((wing_cx, ab_y + ry_rib, ab_z + ab_hz + 0.008), (1, 0, 0), (0, 1, 0)),
                MAT_COMPOSITE,
                cuts=2,
            )
        # 2 crisp rectangular latch clips per side along the front upper crest (02_ref_front & 05_ref_top)
        for rx_clip in (0.056, 0.165):
            add_rbox(
                bm,
                0.012,
                0.011,
                0.016,
                0.0025,
                cmat((s * rx_clip, ab_y + hy_w - 0.014, ab_z + ab_hz + 0.009), (1, 0, 0), (0, 1, 0)),
                MAT_DARK_STEEL,
                cuts=2,
            )
        # Crisp molded diagonal side crease rib on outer filter chamber flank (visible in LEFT/RIGHT/HERO!)
        add_rbox(
            bm,
            0.006,
            0.048,
            0.005,
            0.002,
            cmat((s * (ab_hx - 0.022), ab_y + 0.020, ab_z - 0.012), (1, 0, 0), (0, 0.85, -0.52)),
            MAT_COMPOSITE,
            cuts=2,
        )

        # Underside structural grid ribs on each wing (transverse + longitudinal matching 06_ref_bottom!)
        for rx_b in (0.130, 0.168, 0.206, 0.242):
            add_rbox(
                bm,
                0.0025,
                ab_hz * 0.82,
                0.0055,
                0.001,
                cmat((s * rx_b, ab_y - hy_w - 0.006, ab_z), (1, 0, 0), (0, 1, 0)),
                MAT_COMPOSITE,
                cuts=2,
            )
        for rz_b in (-0.028, 0.024):
            add_rbox(
                bm,
                wing_hx * 0.86,
                0.0025,
                0.0055,
                0.001,
                cmat((wing_cx, ab_y - hy_w - 0.006, ab_z + rz_b), (1, 0, 0), (0, 1, 0)),
                MAT_COMPOSITE,
                cuts=2,
            )

        # 4. Twin Iconic 4-Pane BRIGHT WHITE Filter Inspection Windows (sloped ~31° sweet-spot matching TOP & REAR!)
        wx_c = 0.5 * (P["win_x_in"] + P["win_x_out"])
        wx_h = 0.5 * (P["win_x_out"] - P["win_x_in"])
        wz_c = 0.5 * (P["win_z_front"] + P["win_z_rear"])
        tilt_deg = 31.0
        tilt_rad = math.radians(tilt_deg)
        win_n = (0.0, math.cos(tilt_rad), -math.sin(tilt_rad))  # normal pointing UP and REARWARD (-Z)
        win_y = ab_y + hy_w - 0.008
        win_mat = cmat((s * wx_c, win_y, wz_c), (1, 0, 0), win_n)

        # Raised black frame bezel (larger 4-pane window matching 05_ref_top & 01_ref_rear!)
        add_rbox(bm, wx_h + 0.008, 0.033, 0.010, 0.003, win_mat, MAT_COMPOSITE, cuts=3)
        # Bright crisp white pleated filter panel inset inside bezel
        win_face_mat = cmat((s * wx_c, win_y + 0.005 * win_n[1], wz_c + 0.005 * win_n[2]), (1, 0, 0), win_n)
        add_rbox(bm, wx_h + 0.002, 0.027, 0.006, 0.0015, win_face_mat, MAT_FILTER_WHITE, cuts=3)
        # 3 crisp vertical black mullion divider bars splitting each white window into 4 iconic panes!
        for frac in (-0.50, 0.0, 0.50):
            mx = s * (wx_c + frac * wx_h)
            mull_mat = cmat((mx, win_y + 0.007 * win_n[1], wz_c + 0.007 * win_n[2]), (1, 0, 0), win_n)
            add_rbox(bm, 0.0026, 0.030, 0.006, 0.001, mull_mat, MAT_COMPOSITE, cuts=2)

        # 5. Twin Iconic Bright COBALT-BLUE Corner Rubber Grommet Bushings (visible top, bottom, rear, front, hero!)
        gx, gz, gr = s * P["grom_x"], P["grom_z"], P["grom_r"]
        # Molded triangular buttress pocket holding top grommet
        add_rbox(bm, 0.020, 0.022, 0.036, 0.006, cmat((gx, P["grom_y_top"] - 0.026, gz), (1, 0, 0), (0, 1, 0)), MAT_COMPOSITE, cuts=3)
        # Top blue grommet + bright steel center sleeve + cavity bore
        add_cyl(bm, cp(gx, P["grom_y_top"] - 0.012, gz), cp(gx, P["grom_y_top"] + 0.007, gz), gr, gr * 0.96, MAT_GROMMET_BLUE, nseg=24)
        add_cyl(bm, cp(gx, P["grom_y_top"] - 0.013, gz), cp(gx, P["grom_y_top"] + 0.009, gz), gr * 0.46, gr * 0.46, MAT_HARDWARE, nseg=18)
        add_cyl(bm, cp(gx, P["grom_y_top"] - 0.014, gz), cp(gx, P["grom_y_top"] + 0.010, gz), gr * 0.24, gr * 0.24, MAT_CAVITY, nseg=12)

        # Bottom blue grommet seated flush in underside pocket (visible cleanly in 06_ref_bottom without poking out sides!)
        add_cyl(bm, cp(gx, P["grom_y_bot"] - 0.004, gz), cp(gx, P["grom_y_bot"] + 0.024, gz), gr, gr, MAT_GROMMET_BLUE, nseg=24)
        add_cyl(bm, cp(gx, P["grom_y_bot"] - 0.006, gz), cp(gx, P["grom_y_bot"] + 0.024, gz), gr * 0.46, gr * 0.46, MAT_HARDWARE, nseg=18)
        add_cyl(bm, cp(gx, P["grom_y_bot"] - 0.007, gz), cp(gx, P["grom_y_bot"] + 0.024, gz), gr * 0.24, gr * 0.24, MAT_CAVITY, nseg=12)

        # 6. Twin Large S-Curved Swept Rear Intake Snorkel Ducts (rounded-rectangular swept bellmouth!)
        xs0, xst = s * P["snork_x_start"], s * P["snork_x_tip"]
        ys0, yst = P["snork_y_start"], P["snork_y_tip"]
        zs0, zst = P["snork_z_start"], P["snork_z_tip"]
        dz_s = zst - zs0  # negative (sweeping rearward)

        # Attach flange collar box at rear of filter housing (with small rectangular latch detail)
        add_rbox(
            bm,
            P["snork_rx_start"] + 0.005,
            0.016,
            P["snork_ry_start"] + 0.006,
            0.006,
            cmat((xs0, ys0, zs0 - 0.004), (1, 0, 0), (0, 1, 0)),
            MAT_COMPOSITE,
            cuts=4,
        )

        # S-curved 3D centerline: dips early in the elbow & levels cleanly at mouth (matches LEFT/RIGHT/HERO/TOP!)
        snork_pts = [
            (xs0, ys0, zs0 + 0.016),
            (xs0 * 0.90 + xst * 0.10, ys0 - 0.018, zs0 + dz_s * 0.28),
            (xs0 * 0.44 + xst * 0.56, yst + 0.010, zs0 + dz_s * 0.56),
            (xs0 * 0.06 + xst * 0.94, yst - 0.004, zs0 + dz_s * 0.84),
            (xst, yst - 0.002, zst),
        ]
        rx_s = [P["snork_rx_start"], P["snork_rx_start"] * 0.90, P["snork_rx_tip"] * 0.96, P["snork_rx_tip"] * 0.98, P["snork_rx_tip"] * 1.06]
        ry_s = [P["snork_ry_start"], P["snork_ry_start"] * 0.94, P["snork_ry_start"] * 0.82, P["snork_ry_tip"] * 0.96, P["snork_ry_tip"] * 1.08]
        add_superellipse_sweep(
            bm,
            snork_pts,
            rx_list=rx_s,
            ry_list=ry_s,
            up_hint_car=(0, 1, 0),
            power=0.62,
            mat_idx=MAT_COMPOSITE,
            nseg=28,
            caps=(True, True),
            samples_per_seg=10,
        )

        # Flared rear trumpet mouth rim & deep dark MAT_CAVITY recessed intake opening (angled matching 03_ref_left!)
        mouth_mat = cmat((xst, yst - 0.002, zst - 0.002), (1, 0, 0), (0, 0.36, -0.93))
        add_rbox(bm, P["snork_rx_tip"] * 1.10, P["snork_ry_tip"] * 1.10, 0.007, 0.005, mouth_mat, MAT_COMPOSITE, cuts=4)
        cav_mat = cmat((xst, yst - 0.001, zst - 0.006), (1, 0, 0), (0, 0.36, -0.93))
        add_rbox(bm, P["snork_rx_tip"] * 0.88, P["snork_ry_tip"] * 0.78, 0.004, 0.004, cav_mat, MAT_CAVITY, cuts=3)

    return finalize_part("Intake_Airbox_991", bm, mats, sharp_deg=42.0)


# =============================================================================
# ASSEMBLY, 7-VIEW FIT SPECS & CLI DRIVER
# =============================================================================
def build_all():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    mats = build_intake_materials()
    objs = [
        build_intake_manifold(+1.0, mats),   # Intake_Manifold_Left (+X Car Left)
        build_intake_manifold(-1.0, mats),   # Intake_Manifold_Right (-X Car Right)
        build_distributor_throttle(mats),    # Intake_Distributor_Throttle
        build_rear_airbox(mats),             # Intake_Airbox_991
    ]
    return objs, mats


def build_intake_fit_specs(wide_hero: bool = True):
    """Calibrated 7-view fit specs matching the exact camera angles of `02_intake_plenum_7views.jpg`:
    - `01_ref_rear.png`   -> elevated rear view (`az ~ 180, el ~ 18..36`)
    - `02_ref_front.png`  -> elevated front view (`az ~ 0, el ~ 18..36`)
    - `03_ref_left.png`   -> elevated view with airbox left, manifold right (`az ~ +90, el ~ 12..30`)
    - `04_ref_right.png`  -> elevated view with manifold left, airbox right (`az ~ -90, el ~ 12..30`)
    - `05_ref_top.png`    -> overhead plan view (`el ~ 88..90, roll ~ 180`)
    - `06_ref_bottom.png` -> underside view (`el ~ -90..-88, roll ~ 180`)
    - `00_ref_45deg_hero.png` -> rear-left 3/4 oblique view
    """
    hero_az = list(range(-160, -124, 4)) if wide_hero else list(range(-154, -134, 3))
    hero_el = (24, 30, 36, 42) if wide_hero else (28, 33, 38)
    return {
        "rear":   dict(ref=str(REFS_DIR / "01_ref_rear.png"),   az=(177, 180, 183), el=(20, 24, 28, 32), lens=(65, 95, 140), roll=(0,), res=(320, 240)),
        "front":  dict(ref=str(REFS_DIR / "02_ref_front.png"),  az=(-3, 0, 3),      el=(16, 20, 24, 28, 32), lens=(55, 85, 130), roll=(0,), res=(320, 240)),
        "left":   dict(ref=str(REFS_DIR / "03_ref_left.png"),   az=(88, 92, 96),    el=(10, 14, 18, 22), lens=(48, 72, 110), roll=(0,), res=(320, 240)),
        "right":  dict(ref=str(REFS_DIR / "04_ref_right.png"),  az=(-96, -92, -88), el=(10, 14, 18, 22), lens=(48, 72, 110), roll=(0,), res=(320, 240)),
        "top":    dict(ref=str(REFS_DIR / "05_ref_top.png"),    az=(0,),            el=(88, 90),         lens=(85, 140),     roll=(180,), res=(320, 320)),
        "bottom": dict(ref=str(REFS_DIR / "06_ref_bottom.png"), az=(0,),            el=(-90, -88),       lens=(85, 140),     roll=(180,), res=(320, 320)),
        "hero":   dict(ref=str(REFS_DIR / "00_ref_45deg_hero.png"), az=hero_az,     el=hero_el,          lens=(45, 65, 85, 110), roll=(0,), res=(320, 240)),
    }


def main():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    round_dir = Path(argv[0]) if len(argv) >= 1 else (OUT_DIR / "round_1")
    mode = argv[1] if len(argv) >= 2 else "fit"
    round_tag = argv[2] if len(argv) >= 3 else round_dir.name.replace("_", " ").title()

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    round_dir.mkdir(parents=True, exist_ok=True)

    objs, mats = build_all()
    rep = audit_assembly(objs, out_dir=str(round_dir), gap_tol=0.008, symmetry_axis=None)

    if mode == "audit":
        return

    if mode in ("fit", "fitfast"):
        verts = gather_verts(objs)
        stage = setup_stage(float(verts[:, 2].min()), hdri_strength=0.62)
        # For fitfast, copy previous round's camera_fit.json if not present yet
        if mode == "fitfast" and not (round_dir / "camera_fit.json").exists():
            prev_fits = sorted(OUT_DIR.glob("round_*/camera_fit.json"))
            if prev_fits:
                shutil.copy2(prev_fits[-1], round_dir / "camera_fit.json")
        specs = build_intake_fit_specs(wide_hero=(mode == "fit"))
        fit_views(stage, verts, specs, str(round_dir), fast=(mode == "fitfast"), with_edges=True, edge_tol=2, top_k=2)
        sheet_name = f"00_{round_dir.name}_progress_sheet.jpg"
        compose_round_sheet(SLUG, round_tag, round_dir, OUT_DIR / sheet_name)
        return

    if mode == "all":
        if not rep["passed"]:
            print("WARNING: audit_assembly did not pass before final export!")
        # Use round_dir as the converged fit_dir containing camera_fit.json
        bake_export_and_render_7views(
            slug=SLUG,
            objs=objs,
            proc_mats=mats,
            refs_dir=REFS_DIR,
            out_dir=OUT_DIR,
            fit_dir=round_dir,
            export_glb_path=EXPORT_GLB,
            export_blend_path=EXPORT_BLEND,
            bake_res=2048,
            samples=96,
            symmetry_axis=None,
            gap_tol=0.008,
        )
        # Composite transparent RGBA Cycles studio renders cleanly onto pure white so the comparison board matches OEM white bg!
        from PIL import Image
        from stage3_common import compose_final_studio_sheet
        studio_dir = OUT_DIR / "final_studio_7views"
        for png in studio_dir.glob("studio_*.png"):
            im = Image.open(png).convert("RGBA")
            bg = Image.new("RGBA", im.size, (255, 255, 255, 255))
            comp = Image.alpha_composite(bg, im).convert("RGB")
            comp.save(png)
            im.close()
        compose_final_studio_sheet(
            SLUG,
            REFS_DIR,
            studio_dir,
            round_dir / "camera_fit.json",
            OUT_DIR / "00_FINAL_7view_Ref_vs_Cycles2K.jpg",
        )


if __name__ == "__main__":
    main()
