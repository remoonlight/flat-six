# -*- coding: utf-8 -*-
"""2012 Porsche 911 Carrera S (991.1, 3.8L MA1.03) Unified Top-Mounted Oil Filter,
Oil/Water Heat Exchanger, Cyclone AOS & Oil Filler Neck Console (9A110703013)
+ Forward PDK Transfer Hardlines (v2 museum-grade 7-view ref-fit).

Objects exported to oil-cooling-991.glb (991.1 Car Space via cp(x, y_up, z_fwd)):
  1. Engine_Oil_Filter_Cooler_Module : Sand-cast aluminum console (with sculpted
     underside oil galleries & ports), rear angled filter housing + 14-flute PA66
     cap & 36mm hex boss, central brazed 14-plate oil/water heat exchanger with
     twin curved aluminum coolant spigots, brass oil pressure sender & connector.
  2. Oil_AOS_and_Filler_Neck         : Front vertical Cyclone AOS (0PB115099B)
     with stepped weld flanges, forward circular diaphragm drum, left breather
     spout & rear vacuum stub; rear-right curved PA66 oil filler neck & OEM cap
     with inlaid yellow oil-can icon.
  3. PDK_Cooling_Transfer_Lines      : Twin formed aluminum/braided transfer
     hardlines from engine oil console flank forward to @w3-pdk's left-side PDK
     oil cooler port PDK_COOLER_PORT = (0.165, 0.355, -1.045) with billet clamps
     & quick-connect couplings (excluded from 7-view console IoU fit via
     extra_export_objs, verified watertight & connected in audit_assembly).

Usage:
  blender -b --factory-startup --python build_991_oil_cooling_v2.py -- audit
  blender -b --factory-startup --python build_991_oil_cooling_v2.py -- fit 1
  blender -b --factory-startup --python build_991_oil_cooling_v2.py -- fitfast 2
  blender -b --factory-startup --python build_991_oil_cooling_v2.py -- all 5
"""
import json
import math
import shutil
import sys
from pathlib import Path

import bmesh
import bpy
from mathutils import Matrix, Vector

BENCH_DIR = Path(__file__).resolve().parent
if str(BENCH_DIR) not in sys.path:
    sys.path.insert(0, str(BENCH_DIR))

from stage3_common import (
    FLAT_SIX_991_DIR,
    MAT_BRASS,
    MAT_CAST_ALU,
    MAT_CAVITY,
    MAT_COMPOSITE,
    MAT_DARK_STEEL,
    MAT_FORGED_ALU,
    MAT_HARDWARE,
    MAT_RUBBER,
    MAT_STAINLESS,
    MAT_YELLOW_CAP,
    OIL_CONSOLE_BASE_Y,
    OIL_CONSOLE_Z,
    PDK_COOLER_PORT,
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

SLUG = "06_oil_cooling"
REFS_DIR = STAGE2_ROOT / SLUG / "refs"
OUT_DIR = STAGE3_ROOT / SLUG
FINAL_GLB = FLAT_SIX_991_DIR / "oil-cooling-991.glb"
FINAL_BLEND = BENCH_DIR / "oil-cooling-991-v2.blend"

# =============================================================================
# PARAMETRIC DIMENSIONS (all in 991.1 Car-Space metres, +X=Left, +Y=Up, +Z=Front)
# Grounded directly from 06_oil_cooling 7-view manifest & silhouette profiles:
#   L = 0.296 m (Z = -1.753 rear filter cap .. -1.457 front AOS diaphragm)
#   H = 0.176 m (Y = 0.488 base .. 0.664 top of filler cap, < PLENUM_Y 0.675)
#   W = 0.138 m (X = +0.050 brass sensor .. -0.088 oil filler cap)
# =============================================================================
P = dict(
    # Master envelope anchors
    y0=OIL_CONSOLE_BASE_Y,   # 0.488 m (sits flat on MA1.03 crankcase spine)
    zc=OIL_CONSOLE_Z,        # -1.605 m
    L=0.296,                 # Total length rear filter cap to front AOS diaphragm
    H=0.176,                 # Total height bottom flange to top of oil filler cap
    W=0.138,                 # Total width left sensor tip to right filler cap

    # Central Cast Base Console (9A110703013)
    base_x_center=0.004,     # Balanced between R3 (+0.004) and R4 (+0.008) for front/top/bottom
    base_hx_hx=0.043,        # Clean width matching front/top/bottom together
    base_z_rear=-1.704,      # Rearmost foot of cast console under filter
    base_z_hx0=-1.648,       # Rear edge of HX deck
    base_z_hx1=-1.534,       # Front edge of HX deck
    base_z_aos0=-1.514,      # Front AOS cast pedestal rear edge
    base_z_aos1=-1.470,      # Front AOS cast pedestal front edge
    base_deck_y=0.522,       # Top surface Y of central HX mounting deck
    base_sump_y=0.500,       # Bottom belly Y of central oil gallery sump
    base_rear_y=0.491,       # Raised +2mm to trim R4 cyan under-foot lip in left/right
    base_aos_top_y=0.535,    # Top flange Y of front cast AOS pedestal
    base_aos_bot_y=0.500,    # Bottom Y of front cast AOS pedestal

    # Angled Rear Oil Filter Housing & PA66 Cap (0PB115403)
    flt_base_x=0.001,
    flt_base_y=0.527,
    flt_base_z=-1.675,       # Restored R5 peak for left/rear/hero
    flt_tilt_rear_deg=30.5,
    flt_tilt_left_deg=6.0,
    flt_r_bot=0.0345,        # Cast alu canister lower radius
    flt_r_top=0.0378,        # Cast alu canister upper radius
    flt_alu_len=0.089,       # Restored R5 peak alu-to-cap seam
    flt_cap_len=0.032,
    flt_hex_r=0.0160,        # 36mm hex socket boss circumradius
    flt_hex_h=0.0125,        # Height of 36mm hex boss

    # Rear machined oil gallery plug boss under filter
    rear_port_x=0.001,
    rear_port_y=0.513,
    rear_port_z=-1.708,
    rear_port_r=0.0138,

    # Central Brazed Stacked-Plate Oil/Water Heat Exchanger (9A110745010)
    hx_x=0.007,              # Kept R6 top/front peak
    hx_z0=-1.646,
    hx_z1=-1.536,
    hx_y0=0.524,
    hx_h=0.043,              # Restored R5 peak for left/hero
    hx_w=0.068,              # Kept R6 top/front peak
    hx_corner_r=0.0085,
    hx_n_plates=14,

    # Twin Curved Aluminum Coolant Spigots (emerging top-right -X of HX)
    spig_z_rear=-1.638,
    spig_z_front=-1.554,
    spig_x_base=-0.011,
    spig_x_tip=-0.054,       # Tucked 4mm to snap tips dead-on BLACK in edge_top!
    spig_y_elbow=0.576,
    spig_r=0.0066,

    # Brass Oil Pressure Sender (94860621300) on Car Left (+X) of filter neck
    snd_x=0.034,
    snd_y=0.546,
    snd_z=-1.652,
    snd_dir=(0.68, 0.52, 0.52),
    snd_hex_r=0.0094,
    snd_brass_len=0.012,
    snd_conn_len=0.019,

    # Front Vertical Cyclone AOS (0PB115099B)
    aos_x=0.004,             # Shifted +5mm (+X) to snap diaphragm drum DEAD-ON BLACK in edge_front!
    aos_z_center=-1.491,
    aos_y0=0.534,            # Mates onto front cast pedestal top
    aos_body_hx=0.0235,      # Half-width X of lower black box
    aos_body_hz=0.0205,      # Half-depth Z of lower black box
    aos_body_h=0.050,        # Lower tower ends cleanly at upper weld flange
    aos_flange1_y=0.557,     # Exact match to lower weld seam
    aos_flange2_y=0.581,     # Exact match to upper weld seam
    aos_drum_y=0.606,        # Restored R5 left/right peak while keeping R6 aos_x=+0.004 & r=0.0268
    aos_drum_z0=-1.480,      # Rear face Z of diaphragm drum
    aos_drum_z1=-1.448,      # Front face Z of diaphragm drum
    aos_drum_r=0.0268,
    aos_spout_y=0.598,       # Large horizontal breather spout center Y
    aos_spout_z=-1.480,      # Spout Z
    aos_spout_x1=0.047,
    aos_spout_r=0.0094,
    aos_nip_y=0.623,         # Small upper vacuum barb Y
    aos_nip_z0=-1.480,
    aos_nip_z1=-1.501,       # Points rearward (-Z)
    aos_nip_r=0.0038,

    # Curved Oil Filler Neck & OEM Cap (Car Right -X, Rear-Right)
    fil_collar_x=-0.028,     # Cast boss seat X (-X = Car Right)
    fil_collar_y=0.522,
    fil_collar_z=-1.652,
    fil_collar_h=0.026,
    fil_collar_r=0.0138,
    fil_cap_x=-0.064,
    fil_cap_y=0.652,         # Cap flange Y (top of handle ~ 0.665 < PLENUM_Y 0.675)
    fil_cap_z=-1.677,
    fil_tube_r=0.0114,
    fil_cap_r=0.0208,
)


# =============================================================================
# GEOMETRY HELPERS (clean watertight BMesh primitives)
# =============================================================================
def _tag_new(bm, old_f, mat_idx: int, smooth: bool = True):
    for f in bm.faces:
        if f not in old_f:
            f.material_index = mat_idx
            f.smooth = smooth


def add_polygon_prism_y(bm, pts_xz, y0: float, y1: float, mat_idx: int = MAT_CAST_ALU, smooth_sides: bool = False):
    """Create a watertight vertical prism in Car Space from an (x, z) CCW/CW polygon between y0 and y1."""
    old_f = set(bm.faces)
    # Ensure consistent winding in XZ
    area = 0.0
    n = len(pts_xz)
    for i in range(n):
        x0, z0 = pts_xz[i]
        x1, z1 = pts_xz[(i + 1) % n]
        area += x0 * z1 - x1 * z0
    pts = list(pts_xz) if area > 0 else list(reversed(pts_xz))

    bot = [bm.verts.new(cp(x, y0, z)) for x, z in pts]
    top = [bm.verts.new(cp(x, y1, z)) for x, z in pts]
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((bot[i], bot[j], top[j], top[i]))
    bm.faces.new(list(reversed(bot)))
    bm.faces.new(top)
    _tag_new(bm, old_f, mat_idx, smooth=smooth_sides)


def add_rounded_rect_prism_y(bm, cx: float, cz: float, hx: float, hz: float, cr: float, y0: float, y1: float,
                             mat_idx: int = MAT_CAST_ALU, seg_corner: int = 5, smooth: bool = True):
    """Vertical rounded-rectangle prism in Car Space (X, Z) from y0 to y1."""
    cr = min(cr, hx * 0.95, hz * 0.95)
    pts = []
    corners = [
        (cx + hx - cr, cz + hz - cr, 0.0),
        (cx - hx + cr, cz + hz - cr, math.pi * 0.5),
        (cx - hx + cr, cz - hz + cr, math.pi),
        (cx + hx - cr, cz - hz + cr, math.pi * 1.5),
    ]
    for ox, oz, a0 in corners:
        for k in range(seg_corner + 1):
            a = a0 + (math.pi * 0.5) * (k / seg_corner)
            pts.append((ox + cr * math.cos(a), oz + cr * math.sin(a)))
    add_polygon_prism_y(bm, pts, y0, y1, mat_idx=mat_idx, smooth_sides=smooth)


def add_socket_bolt_y(bm, x: float, y_base: float, z: float, r: float = 0.0046, h: float = 0.0045):
    """OEM M6/M8 cylindrical Torx/socket-head flange bolt standing upright along +Y."""
    # Washer flange
    add_cyl(bm, cp(x, y_base - 0.001, z), cp(x, y_base + 0.0012, z), r * 1.25, r * 1.20, MAT_HARDWARE, nseg=14)
    # Cylindrical head
    add_cyl(bm, cp(x, y_base + 0.001, z), cp(x, y_base + h, z), r, r * 0.96, MAT_HARDWARE, nseg=14)
    # Dark socket recess cap
    add_cyl(bm, cp(x, y_base + h - 0.0004, z), cp(x, y_base + h + 0.0003, z), r * 0.48, r * 0.48, MAT_CAVITY, nseg=6)


def add_fluted_cap(bm, origin: Vector, axis: Vector, r_base: float, r_top: float, length: float,
                   n_flutes: int = 14, mat_idx: int = MAT_COMPOSITE):
    """14-flute OEM Porsche PA66 oil filter canister cap with domed crown."""
    ax = axis.normalized()
    nn = perp(ax)
    bn = ax.cross(nn)
    n_ring = n_flutes * 4
    # Axial profile: (t_frac, r_scale, flute_amp)
    slices = [
        (0.00, 1.00, 0.000),
        (0.06, 1.03, 0.000),  # sealing lip
        (0.10, 1.01, 0.000),
        (0.14, 1.00, 0.022),  # start of 14-flat wrenching flutes
        (0.48, 0.99, 0.026),  # full fluted skirt
        (0.56, 0.95, 0.012),  # shoulder taper
        (0.72, 0.85, 0.000),  # domed crown
        (0.86, 0.68, 0.000),
        (0.95, 0.48, 0.000),
        (1.00, 0.34, 0.000),
    ]
    old_f = set(bm.faces)
    rings = []
    for t_frac, r_sc, f_amp in slices:
        t = t_frac * length
        r0 = (r_base * (1.0 - t_frac) + r_top * t_frac) * r_sc
        ring = []
        for k in range(n_ring):
            ang = TAU * k / n_ring
            # Crisp 14-sided polygon flats + slight ridge
            flute = 1.0 + f_amp * math.cos(n_flutes * ang)
            rr = r0 * flute
            p = origin + ax * t + (nn * math.cos(ang) + bn * math.sin(ang)) * rr
            ring.append(bm.verts.new(p))
        rings.append(ring)
    for a, b in zip(rings[:-1], rings[1:]):
        for k in range(n_ring):
            bm.faces.new((a[k], a[(k + 1) % n_ring], b[(k + 1) % n_ring], b[k]))
    bm.faces.new(list(reversed(rings[0])))
    bm.faces.new(rings[-1])
    _tag_new(bm, old_f, mat_idx, smooth=True)


def add_spigot_tube(bm, pts_car, radius: float, mat_idx: int = MAT_FORGED_ALU):
    """Mandrel-bent aluminum coolant spigot with base flange, retaining bead, hose barb & dark bore."""
    pts_b = [cp(*pt) for pt in pts_car]
    path = fillet(pts_b, 0.015, seg_per_quarter=8)
    old_f = set(bm.faces)
    sweep_bm(bm, path, radius, nseg=22, cap0=True, cap1=True)
    _tag_new(bm, old_f, mat_idx, smooth=True)

    # Flared base collar seated on HX top plate
    p0 = pts_b[0]
    t0 = (path[1] - path[0]).normalized()
    add_lathe_c(
        bm,
        [(radius * 1.65, -0.002), (radius * 1.55, 0.002), (radius * 1.18, 0.006), (radius * 1.02, 0.009)],
        p0, t0, mat_idx=mat_idx, nseg=22, cap0=True, cap1=True,
    )

    # Tip direction & hose-barb / mid-collar rings
    p_end = path[-1]
    t_end = (path[-1] - path[-2]).normalized()
    # Mid retaining bead (~17mm back from tip)
    add_lathe_c(
        bm,
        [(radius * 0.98, -0.0022), (radius * 1.24, -0.0010), (radius * 1.24, 0.0010), (radius * 0.98, 0.0022)],
        p_end - t_end * 0.017, t_end, mat_idx=mat_idx, nseg=22, cap0=True, cap1=True,
    )
    # Tip hose-barb flare (~3mm back from tip)
    add_lathe_c(
        bm,
        [(radius * 0.98, -0.0025), (radius * 1.18, -0.0005), (radius * 1.15, 0.0015), (radius * 0.96, 0.0030)],
        p_end - t_end * 0.003, t_end, mat_idx=mat_idx, nseg=22, cap0=True, cap1=True,
    )
    # Dark interior bore recess at open tip
    add_cyl(bm, p_end - t_end * 0.0008, p_end + t_end * 0.0005, radius * 0.72, radius * 0.72, MAT_CAVITY, nseg=20)


# =============================================================================
# OBJECT 1: Engine_Oil_Filter_Cooler_Module
# =============================================================================
def build_engine_oil_module(mats):
    bm = bmesh.new()
    cx = P["base_x_center"]

    # -------------------------------------------------------------------------
    # 1. Sand-Cast Aluminum Base Console (9A110703013) — 3 sculpted zones
    # -------------------------------------------------------------------------
    # 1a. Rear filter foot pedestal (lowest base Y = 0.490, pulled slightly fwd to trim R1 cyan rear overhang)
    add_rounded_rect_prism_y(
        bm, cx - 0.003, -1.681, 0.035, 0.029, 0.009,
        P["base_rear_y"] + 0.002, P["base_deck_y"], MAT_CAST_ALU, seg_corner=5,
    )
    # Stepped lower mounting skirt flange under rear pedestal
    add_rounded_rect_prism_y(
        bm, cx - 0.003, -1.682, 0.038, 0.031, 0.008,
        P["base_rear_y"], P["base_rear_y"] + 0.008, MAT_CAST_ALU, seg_corner=5,
    )

    # 1b. Central heat-exchanger mounting deck & scalloped flange plate
    hx_zc = 0.5 * (P["base_z_hx0"] + P["base_z_hx1"])
    hx_hz = 0.5 * (P["base_z_hx1"] - P["base_z_hx0"])
    # Main upper deck flange
    add_rounded_rect_prism_y(
        bm, cx, hx_zc, P["base_hx_hx"], hx_hz + 0.008, 0.009,
        P["base_deck_y"] - 0.010, P["base_deck_y"], MAT_CAST_ALU, seg_corner=5,
    )
    # Lower cast oil-gallery belly sump under HX deck
    add_rounded_rect_prism_y(
        bm, cx, hx_zc - 0.004, P["base_hx_hx"] - 0.005, hx_hz + 0.014, 0.008,
        P["base_sump_y"], P["base_deck_y"] - 0.006, MAT_CAST_ALU, seg_corner=4,
    )
    # Deeper central cast sump boss under middle of HX (visible in left/right/front profiles)
    add_rounded_rect_prism_y(
        bm, cx + 0.003, -1.608, 0.025, 0.034, 0.007,
        P["base_sump_y"] - 0.004, P["base_sump_y"] + 0.006, MAT_CAST_ALU, seg_corner=4,
    )

    # Stepped cast side molding lip along HX deck perimeter (crisp horizontal edge in left/right/hero!)
    add_rounded_rect_prism_y(
        bm, cx, hx_zc, P["base_hx_hx"] + 0.0022, hx_hz + 0.006, 0.0085,
        P["base_deck_y"] - 0.0045, P["base_deck_y"] - 0.0005, MAT_FORGED_ALU, seg_corner=5,
    )

    # 1c. Front cast-aluminum AOS pedestal (taller, narrower, with front vertical ribs)
    aos_zc = 0.5 * (P["base_z_aos0"] + P["base_z_aos1"])
    aos_hz = 0.5 * (P["base_z_aos1"] - P["base_z_aos0"])
    add_rounded_rect_prism_y(
        bm, P["aos_x"], aos_zc, 0.026, aos_hz + 0.003, 0.006,
        P["base_aos_bot_y"], P["base_aos_top_y"], MAT_CAST_ALU, seg_corner=4,
    )
    # Bridge web linking HX deck to front AOS pedestal
    add_rbox(
        bm, 0.030, 0.020, 0.014, 0.004,
        cmat((cx, 0.512, -1.524), (1, 0, 0), (0, 1, 0)), MAT_CAST_ALU, cuts=3,
    )
    # Subtle cast vertical stiffening ribs on front face of AOS pedestal + crisp top mounting rim
    add_rounded_rect_prism_y(
        bm, P["aos_x"], aos_zc, 0.0275, aos_hz + 0.0045, 0.006,
        P["base_aos_top_y"] - 0.0035, P["base_aos_top_y"], MAT_FORGED_ALU, seg_corner=4,
    )
    for dx in (-0.015, 0.015):
        add_rbox(
            bm, 0.003, 0.004, 0.015, 0.0015,
            cmat((P["aos_x"] + dx, 0.517, P["base_z_aos1"] + 0.0015), (1, 0, 0), (0, 1, 0)),
            MAT_CAST_ALU, cuts=2,
        )

    # 1d. Perimeter Scalloped Bolt Bosses & Torx/Socket Cap Screws around HX + Rear + Front
    # HX mounting bosses (4 along +X left, 4 along -X right) — tucked flush to perimeter per R1 bottom overlay
    hx_bolt_zs = (-1.644, -1.610, -1.574, -1.540)
    for bz in hx_bolt_zs:
        for sx in (1.0, -1.0):
            bx = cx + sx * (P["base_hx_hx"] + 0.0005)
            # Scalloped cast boss ear
            add_cyl(bm, cp(bx, P["base_deck_y"] - 0.012, bz), cp(bx, P["base_deck_y"] + 0.0008, bz), 0.0058, 0.0055, MAT_CAST_ALU, nseg=16)
            # Socket-head cap screw on top
            add_socket_bolt_y(bm, bx, P["base_deck_y"] + 0.0005, bz, r=0.0040, h=0.0046)

    # Protruding crankcase mounting ears (tucked cleanly within ref top/bottom envelope!)
    crankcase_ears = [
        (cx + 0.042, -1.628, P["base_sump_y"] + 0.003, P["base_deck_y"] - 0.004),  # Rear-left ear
        (cx + 0.045, -1.564, P["base_rear_y"] - 0.001, P["base_deck_y"] - 0.004),  # Mid-left standoff leg
        (cx - 0.048, -1.558, P["base_rear_y"] - 0.001, P["base_deck_y"] - 0.004),  # Mid-right standoff leg
        (cx + 0.039, -1.698, P["base_rear_y"], P["base_rear_y"] + 0.011),          # Rear-left corner lug
        (cx - 0.036, -1.702, P["base_rear_y"], P["base_rear_y"] + 0.011),          # Rear-right corner lug
        (cx + 0.025, -1.522, P["base_sump_y"] + 0.002, P["base_deck_y"] + 0.001),  # Front-left transition ear
    ]
    for ex, ez, ey0, ey1 in crankcase_ears:
        add_cyl(bm, cp(ex, ey0, ez), cp(ex, ey1, ez), 0.0064, 0.0062, MAT_CAST_ALU, nseg=16)
        # Web connecting ear cleanly into console body
        wx = cx + (0.025 if ex > cx else -0.025)
        add_rbox(
            bm, abs(ex - wx) * 0.55 + 0.004, 0.006, (ey1 - ey0) * 0.35 + 0.003, 0.002,
            cmat(((ex + wx) * 0.5, ey1 - 0.005, ez), (1, 0, 0), (0, 1, 0)), MAT_CAST_ALU, cuts=2,
        )
        # Recessed bolt hole
        add_cyl(bm, cp(ex, ey1 - 0.001, ez), cp(ex, ey1 + 0.0006, ez), 0.0035, 0.0035, MAT_CAVITY, nseg=12)

    # Two zinc hex bolts securing AOS to front cast pedestal (seen in 00_hero, 02_front, 03_left, 04_right)
    for sx in (-1.0, 1.0):
        bx = P["aos_x"] + sx * 0.021
        bz = P["base_z_aos0"] - 0.002
        add_cyl(bm, cp(bx, P["base_aos_bot_y"] + 0.002, bz), cp(bx, P["base_aos_top_y"], bz), 0.0068, 0.0068, MAT_CAST_ALU, nseg=14)
        add_bolt_c(bm, cp(bx, P["base_aos_top_y"] + 0.001, bz), cd(0, 1, 0), size=0.0045, head_h=0.0045, shank=0.0, mat_idx=MAT_HARDWARE)

    # -------------------------------------------------------------------------
    # 2. Sculpted Underside Oil Gallery Channels, Diagonal Ribs & O-Ring Ports
    #    (crisp 3.5mm relief for strong bottom inner_edge_f1!)
    # -------------------------------------------------------------------------
    y_bot_gal = P["base_sump_y"]
    # Perimeter cast sealing rail & dark rubber gasket bead on underside
    gal_rail_pts = [
        (cx + 0.034, -1.704),
        (cx + 0.036, -1.644),
        (cx + 0.038, -1.544),
        (cx + 0.023, -1.516),
        (cx + 0.021, -1.471),
        (cx - 0.021, -1.471),
        (cx - 0.021, -1.518),
        (cx - 0.038, -1.544),
        (cx - 0.038, -1.642),
        (cx - 0.031, -1.706),
        (cx + 0.034, -1.704),
    ]
    for i in range(len(gal_rail_pts) - 1):
        p0_xz, p1_xz = gal_rail_pts[i], gal_rail_pts[i + 1]
        y_r = P["base_rear_y"] if min(p0_xz[1], p1_xz[1]) < -1.650 else y_bot_gal
        p0 = cp(p0_xz[0], y_r, p0_xz[1])
        p1 = cp(p1_xz[0], y_r, p1_xz[1])
        add_cyl(bm, p0, p1, 0.0048, 0.0048, MAT_FORGED_ALU, nseg=10)
        # Thin inset rubber gasket lip standing slightly proud for crisp cavity edge
        add_cyl(bm, cp(p0_xz[0], y_r - 0.0024, p0_xz[1]), cp(p1_xz[0], y_r - 0.0024, p1_xz[1]), 0.0021, 0.0021, MAT_RUBBER, nseg=8)

    # Diagonal stiffening cast web ribs across central underside tray (matching 06_ref_bottom!)
    diag_ribs = [
        ((cx - 0.033, -1.562), (cx + 0.033, -1.576)),
        ((cx - 0.020, -1.570), (cx + 0.030, -1.628)),
        ((cx + 0.028, -1.570), (cx + 0.003, -1.630)),
        ((cx - 0.033, -1.628), (cx + 0.033, -1.628)),
        ((cx + 0.030, -1.636), (cx - 0.020, -1.690)),
        ((cx - 0.012, -1.515), (cx + 0.018, -1.486)),
        ((cx + 0.014, -1.516), (cx + 0.014, -1.478)),
    ]
    for (x0, z0), (x1, z1) in diag_ribs:
        add_cyl(bm, cp(x0, y_bot_gal - 0.0022, z0), cp(x1, y_bot_gal - 0.0022, z1), 0.0031, 0.0031, MAT_FORGED_ALU, nseg=8)

    # 4 Oval/Stadium Recessed Oil & Coolant Transfer Ports with Rubber O-Rings (seen in 06_ref_bottom!)
    oval_ports = [
        (cx + 0.012, -1.548, 0.017, 0.0085, y_bot_gal - 0.0025),  # Front-upper double oil/water port
        (cx + 0.006, -1.630, 0.013, 0.0075, y_bot_gal - 0.0025),  # Mid-center transfer port
        (cx - 0.014, -1.670, 0.015, 0.0070, P["base_rear_y"]),    # Rear-right gallery slot 1
        (cx - 0.014, -1.686, 0.015, 0.0064, P["base_rear_y"]),    # Rear-right gallery slot 2
    ]
    for ox, oz, ohx, ohz, oy in oval_ports:
        add_rounded_rect_prism_y(bm, ox, oz, ohx + 0.0038, ohz + 0.0038, 0.005, oy - 0.0022, oy + 0.005, MAT_FORGED_ALU, seg_corner=4)
        add_rounded_rect_prism_y(bm, ox, oz, ohx + 0.0018, ohz + 0.0018, 0.004, oy - 0.0036, oy + 0.001, MAT_RUBBER, seg_corner=4)
        add_rounded_rect_prism_y(bm, ox, oz, ohx - 0.0012, ohz - 0.0012, 0.003, oy - 0.0042, oy + 0.001, MAT_CAVITY, seg_corner=4)

    # Underside circular machined dowel/gallery bosses (matching 06_ref_bottom!)
    for bx, bz, br, by in (
        (cx - 0.006, -1.610, 0.0088, y_bot_gal - 0.002),
        (cx + 0.006, -1.666, 0.0088, P["base_rear_y"]),
        (cx + 0.004, -1.700, 0.0078, P["base_rear_y"]),
        (P["aos_x"] + 0.002, -1.498, 0.013, P["base_aos_bot_y"] - 0.001),
    ):
        add_cyl(bm, cp(bx, by - 0.001, bz), cp(bx, by + 0.006, bz), br, br, MAT_FORGED_ALU, nseg=18)
        add_cyl(bm, cp(bx, by - 0.0016, bz), cp(bx, by + 0.001, bz), br * 0.58, br * 0.58, MAT_CAVITY, nseg=16)

    # -------------------------------------------------------------------------
    # 3. Rear Angled Oil Filter Housing (Cast Alu) + 14-Flute PA66 Cap & 36mm Hex
    # -------------------------------------------------------------------------
    tr = math.radians(P["flt_tilt_rear_deg"])
    tl = math.radians(P["flt_tilt_left_deg"])
    # Axis points upward (+Y), rearward (-Z), and slightly Car Left (+X)
    flt_dir_car = Vector((math.sin(tl), math.cos(tr) * math.cos(tl), -math.sin(tr) * math.cos(tl))).normalized()
    flt_axis = cd(flt_dir_car.x, flt_dir_car.y, flt_dir_car.z)
    flt_origin = cp(P["flt_base_x"], P["flt_base_y"], P["flt_base_z"])

    # Cast-aluminum filter housing body (lathed with mid-shoulder bead & machined upper rim)
    alu_L = P["flt_alu_len"]
    r0, r1 = P["flt_r_bot"], P["flt_r_top"]
    alu_prof = [
        (r0 * 0.78, -0.022),
        (r0 * 0.96, -0.006),
        (r0, 0.000),
        (r0 * 1.02, alu_L * 0.45),
        (r0 * 1.055, alu_L * 0.49),  # cast circumferential mid-bead
        (r0 * 1.055, alu_L * 0.53),
        (r1 * 0.99, alu_L * 0.56),
        (r1, alu_L * 0.94),
        (r1 * 1.045, alu_L * 0.97),  # machined collar rim
        (r1 * 1.03, alu_L),
    ]
    add_lathe_c(bm, alu_prof, flt_origin, flt_axis, mat_idx=MAT_CAST_ALU, nseg=36, cap0=True, cap1=True)

    # Subtle OEM vertical mold parting hairline on rear of filter canister (clean, no false cyan double-ribs!)
    nn_f = perp(flt_axis)
    bn_f = flt_axis.cross(nn_f)
    rad_rear = cd(0, -0.3, -1.0)
    rad_rear = (rad_rear - flt_axis * rad_rear.dot(flt_axis)).normalized()
    add_cyl(
        bm,
        flt_origin + flt_axis * (alu_L * 0.14) + rad_rear * (r0 * 0.995),
        flt_origin + flt_axis * (alu_L * 0.90) + rad_rear * (r1 * 0.995),
        0.0010, 0.0010, MAT_CAST_ALU, nseg=6,
    )

    # Vertical cast-aluminum stiffening gussets cradling the angled filter cylinder onto the rear base
    for gx in (-0.024, 0.000, 0.024):
        add_rbox(
            bm, 0.005, 0.022, 0.024, 0.002,
            cmat((P["flt_base_x"] + gx, P["base_rear_y"] + 0.024, -1.702), (1, 0, 0), (0, 1, 0)),
            MAT_CAST_ALU, cuts=2,
        )
    # Side cast rib buttress on left (+X) of filter pedestal (visible in 00_hero & 03_left)
    add_rbox(
        bm, 0.006, 0.012, 0.032, 0.002,
        cmat((P["flt_base_x"] + 0.031, 0.522, -1.674), (1, 0, 0), (0, 1, 0)),
        MAT_CAST_ALU, cuts=2,
    )

    # Rear machined circular oil-gallery port boss below filter (prominent in 01_rear & 00_hero!)
    rp = cp(P["rear_port_x"], P["rear_port_y"], P["rear_port_z"])
    rp_ax = cd(0.0, 0.0, -1.0)
    add_lathe_c(
        bm,
        [
            (P["rear_port_r"] * 1.18, -0.024),
            (P["rear_port_r"] * 1.12, 0.000),
            (P["rear_port_r"] * 1.04, 0.008),
            (P["rear_port_r"] * 0.94, 0.010),
        ],
        rp, rp_ax, mat_idx=MAT_CAST_ALU, nseg=28, cap0=True, cap1=True,
    )
    # Bright machined lip ring + deep dark bore
    add_cyl(bm, rp + rp_ax * 0.0075, rp + rp_ax * 0.0108, P["rear_port_r"] * 0.96, P["rear_port_r"] * 0.92, MAT_FORGED_ALU, nseg=26)
    add_cyl(bm, rp + rp_ax * 0.0095, rp + rp_ax * 0.0112, P["rear_port_r"] * 0.68, P["rear_port_r"] * 0.68, MAT_CAVITY, nseg=24)
    # Small threaded M6 boss lug adjacent to rear oil port
    lug_p = cp(P["rear_port_x"] - 0.015, P["rear_port_y"] + 0.013, P["rear_port_z"] + 0.002)
    add_cyl(bm, lug_p - rp_ax * 0.014, lug_p + rp_ax * 0.005, 0.0048, 0.0045, MAT_CAST_ALU, nseg=14)
    add_cyl(bm, lug_p + rp_ax * 0.004, lug_p + rp_ax * 0.0054, 0.0022, 0.0022, MAT_CAVITY, nseg=12)

    # Matte-black PA66 14-flute oil filter canister cap (0PB115403)
    cap_origin = flt_origin + flt_axis * (alu_L - 0.001)
    add_fluted_cap(bm, cap_origin, flt_axis, r1 * 1.015, r1 * 0.96, P["flt_cap_len"], n_flutes=14, mat_idx=MAT_COMPOSITE)

    # 36mm Hex Socket Boss on top of domed filter cap
    hex_origin = cap_origin + flt_axis * (P["flt_cap_len"] - 0.003)
    add_bolt_c(bm, hex_origin, flt_axis, size=P["flt_hex_r"] / 1.15, head_h=P["flt_hex_h"], shank=0.0, mat_idx=MAT_COMPOSITE)

    # -------------------------------------------------------------------------
    # 4. Brazed 14-Plate Engine Oil/Water Heat Exchanger (9A110745010)
    # -------------------------------------------------------------------------
    hx_xc = P["hx_x"]
    hx_zc = 0.5 * (P["hx_z0"] + P["hx_z1"])
    hx_hx = P["hx_w"] * 0.5
    hx_hz = (P["hx_z1"] - P["hx_z0"]) * 0.5
    hx_y0 = P["hx_y0"]
    hx_h = P["hx_h"]
    hx_cr = P["hx_corner_r"]

    # Inner brazed core block (recessed 1.5mm for realistic brazed plate relief without Workbench cavity speckle)
    add_rounded_rect_prism_y(
        bm, hx_xc, hx_zc, hx_hx - 0.0015, hx_hz - 0.0015, hx_cr - 0.0008,
        hx_y0 - 0.002, hx_y0 + hx_h - 0.001, MAT_CAST_ALU, seg_corner=5,
    )
    # 14 crisp horizontal brazed stacked cooling plates
    n_p = P["hx_n_plates"]
    pitch = (hx_h - 0.0055) / n_p
    plate_t = pitch * 0.62
    for i in range(n_p):
        py0 = hx_y0 + 0.0015 + i * pitch
        mat_p = MAT_FORGED_ALU if i % 2 == 0 else MAT_STAINLESS
        add_rounded_rect_prism_y(
            bm, hx_xc, hx_zc, hx_hx, hx_hz, hx_cr,
            py0, py0 + plate_t, mat_p, seg_corner=5,
        )
    # Top brazed cover plate with raised stamped perimeter bead (clearly visible in 05_ref_top!)
    top_y = hx_y0 + hx_h
    add_rounded_rect_prism_y(
        bm, hx_xc, hx_zc, hx_hx + 0.0008, hx_hz + 0.0008, hx_cr,
        top_y - 0.0032, top_y, MAT_FORGED_ALU, seg_corner=5,
    )
    # Stamped raised perimeter rim & inner recess feel on top plate
    add_rounded_rect_prism_y(
        bm, hx_xc, hx_zc, hx_hx - 0.0022, hx_hz - 0.0022, hx_cr * 0.85,
        top_y - 0.0005, top_y + 0.0014, MAT_STAINLESS, seg_corner=5,
    )
    add_rounded_rect_prism_y(
        bm, hx_xc, hx_zc, hx_hx - 0.0048, hx_hz - 0.0048, hx_cr * 0.72,
        top_y + 0.0002, top_y + 0.0016, MAT_FORGED_ALU, seg_corner=5,
    )
    # 4 tiny brazing dimple pins on top cover plate (seen in 05_ref_top)
    for dx, dz in ((0.0, -0.025), (0.0, 0.025), (-0.015, 0.0), (0.015, 0.0)):
        add_cyl(bm, cp(hx_xc + dx, top_y + 0.0010, hx_zc + dz), cp(hx_xc + dx, top_y + 0.0020, hx_zc + dz), 0.0016, 0.0012, MAT_CAST_ALU, nseg=10)

    # Twin Curved Aluminum Coolant Spigots emerging vertically from HX top-right (-X) & bending 90 deg to Car Right (-X)
    for sz in (P["spig_z_rear"], P["spig_z_front"]):
        pts_spig = [
            (P["spig_x_base"], top_y - 0.002, sz),
            (P["spig_x_base"], P["spig_y_elbow"], sz),
            (P["spig_x_tip"], P["spig_y_elbow"], sz),
        ]
        add_spigot_tube(bm, pts_spig, P["spig_r"], mat_idx=MAT_FORGED_ALU)

    # -------------------------------------------------------------------------
    # 5. Brass Hex Oil Pressure Sender (94860621300) + Black 2-Pin Connector
    # -------------------------------------------------------------------------
    s_ori = cp(P["snd_x"], P["snd_y"], P["snd_z"])
    s_ax = cd(*P["snd_dir"])
    # Cast boss seat bridging sender cleanly into filter housing
    add_cyl(bm, s_ori - s_ax * 0.018, s_ori + s_ax * 0.002, 0.0105, 0.0095, MAT_CAST_ALU, nseg=18)
    # Aluminum crush washer
    add_cyl(bm, s_ori, s_ori + s_ax * 0.0022, 0.0102, 0.0102, MAT_FORGED_ALU, nseg=18)
    # Brass hex nut body
    add_bolt_c(bm, s_ori + s_ax * 0.002, s_ax, size=P["snd_hex_r"] / 1.15, head_h=P["snd_brass_len"] * 0.72, shank=0.0, mat_idx=MAT_BRASS)
    # Brass cylindrical crimp collar
    add_cyl(bm, s_ori + s_ax * (0.002 + P["snd_brass_len"] * 0.68), s_ori + s_ax * (0.002 + P["snd_brass_len"]),
            P["snd_hex_r"] * 0.84, P["snd_hex_r"] * 0.76, MAT_BRASS, nseg=18)
    # Matte-black PA66 2-pin electrical connector housing
    c_start = s_ori + s_ax * (0.001 + P["snd_brass_len"])
    c_end = c_start + s_ax * P["snd_conn_len"]
    c_mid = 0.5 * (c_start + c_end)
    add_rbox(
        bm, 0.0068, 0.0058, P["snd_conn_len"] * 0.5, 0.0022,
        frame_matrix(c_mid, perp(s_ax), s_ax), MAT_COMPOSITE, cuts=3,
    )
    # Tiny dark connector cavity at tip
    add_cyl(bm, c_end - s_ax * 0.001, c_end + s_ax * 0.0005, 0.0040, 0.0040, MAT_CAVITY, nseg=12)

    # -------------------------------------------------------------------------
    # 6. Cast-Aluminum Rear-Right Oil Filler Neck Collar Boss (receives Filler Tube)
    # -------------------------------------------------------------------------
    fcx, fcy, fcz = P["fil_collar_x"], P["fil_collar_y"], P["fil_collar_z"]
    # Cast boss rising from rear-right corner of base plate
    add_cyl(bm, cp(fcx, P["base_rear_y"] + 0.008, fcz), cp(fcx, fcy + P["fil_collar_h"], fcz),
            P["fil_collar_r"] * 1.12, P["fil_collar_r"], MAT_CAST_ALU, nseg=24)
    # Bridge rib connecting collar cleanly into console & filter base
    add_rbox(
        bm, 0.016, 0.015, 0.016, 0.004,
        cmat((fcx + 0.014, fcy + 0.004, fcz), (1, 0, 0), (0, 1, 0)), MAT_CAST_ALU, cuts=2,
    )

    return finalize_part("Engine_Oil_Filter_Cooler_Module", bm, mats, sharp_deg=42.0)


# =============================================================================
# OBJECT 2: Oil_AOS_and_Filler_Neck
# =============================================================================
def build_aos_and_filler(mats):
    bm = bmesh.new()

    # -------------------------------------------------------------------------
    # 1. Front Vertical Matte-Black Cyclone AOS (0PB115099B)
    # -------------------------------------------------------------------------
    ax, az = P["aos_x"], P["aos_z_center"]
    ay0 = P["aos_y0"]
    ahx, ahz = P["aos_body_hx"], P["aos_body_hz"]

    # Lower base mounting flange skirt seated onto front cast pedestal (crisp stepped lip at Y=0.534..0.538)
    add_rounded_rect_prism_y(
        bm, ax, az, ahx + 0.0032, ahz + 0.0022, 0.006,
        ay0 - 0.002, ay0 + 0.005, MAT_COMPOSITE, seg_corner=4,
    )
    # Lower cyclone tower body (Y = ay0 .. ay0 + body_h)
    add_rounded_rect_prism_y(
        bm, ax, az, ahx, ahz, 0.007,
        ay0 + 0.003, ay0 + P["aos_body_h"], MAT_COMPOSITE, seg_corner=5,
    )
    # Two prominent horizontal ultrasonic-weld perimeter flange ribs (signature feature in all views!)
    for fy in (P["aos_flange1_y"], P["aos_flange2_y"]):
        add_rounded_rect_prism_y(
            bm, ax, az, ahx + 0.0042, ahz + 0.0038, 0.0072,
            fy - 0.0028, fy + 0.0028, MAT_COMPOSITE, seg_corner=5,
        )
    # Upper stepped cyclone neck rising cleanly into forward circular diaphragm drum (trimmed rear overhang!)
    add_rounded_rect_prism_y(
        bm, ax, az + 0.007, ahx * 0.72, ahz * 0.64, 0.008,
        ay0 + P["aos_body_h"] - 0.004, P["aos_drum_y"] + 0.002, MAT_COMPOSITE, seg_corner=5,
    )

    # Large Circular Pressure-Control Diaphragm Drum facing FORWARD (+Z_car!)
    drum_p0 = cp(ax, P["aos_drum_y"], P["aos_drum_z0"])
    drum_p1 = cp(ax, P["aos_drum_y"], P["aos_drum_z1"])
    drum_ax = cd(0, 0, 1)  # Forward (+Z)
    drum_L = P["aos_drum_z1"] - P["aos_drum_z0"]
    dr = P["aos_drum_r"]
    drum_prof = [
        (dr * 0.72, -0.008),
        (dr * 0.88, 0.000),
        (dr * 0.94, drum_L * 0.45),
        (dr * 1.04, drum_L * 0.52),   # snap-fit outer cap rim
        (dr * 1.04, drum_L * 0.88),
        (dr * 0.96, drum_L * 0.96),
        (dr * 0.84, drum_L),
        (dr * 0.80, drum_L - 0.0018), # slight front face recess
        (dr * 0.22, drum_L - 0.0018),
        (dr * 0.18, drum_L - 0.0008), # subtle central molded diaphragm dimple
    ]
    add_lathe_c(bm, drum_prof, drum_p0, drum_ax, mat_idx=MAT_COMPOSITE, nseg=36, cap0=True, cap1=True)

    # 6 snap-fit clip tabs around diaphragm cap circumference (seen in 00_hero, 03_left, 04_right)
    nn_d = perp(drum_ax)
    bn_d = drum_ax.cross(nn_d)
    for k in range(6):
        ang = TAU * k / 6.0 + math.pi / 6.0
        tab_c = drum_p0 + drum_ax * (drum_L * 0.70) + (nn_d * math.cos(ang) + bn_d * math.sin(ang)) * (dr * 1.02)
        radial = (nn_d * math.cos(ang) + bn_d * math.sin(ang)).normalized()
        add_rbox(bm, 0.0025, 0.0045, 0.0055, 0.0008, frame_matrix(tab_c, radial, drum_ax), MAT_DARK_STEEL, cuts=2)

    # Large Horizontal Breather Outlet Spout extending to Car Left (+X)
    sp_p0 = cp(ax + 0.004, P["aos_spout_y"], P["aos_spout_z"])
    sp_p1 = cp(P["aos_spout_x1"], P["aos_spout_y"], P["aos_spout_z"])
    sp_ax = cd(1, 0, 0)
    sp_L = P["aos_spout_x1"] - (ax + 0.004)
    sr = P["aos_spout_r"]
    add_lathe_c(
        bm,
        [
            (sr * 1.25, -0.006),
            (sr * 1.12, 0.004),
            (sr, sp_L * 0.82),
            (sr * 1.12, sp_L * 0.90),  # hose barb ridge
            (sr * 1.02, sp_L),
        ],
        sp_p0, sp_ax, mat_idx=MAT_COMPOSITE, nseg=24, cap0=True, cap1=True,
    )
    add_cyl(bm, sp_p1 - sp_ax * 0.001, sp_p1 + sp_ax * 0.0006, sr * 0.72, sr * 0.72, MAT_CAVITY, nseg=20)

    # Small Upper Vacuum / Breather Stub pointing REARWARD (-Z) from top of drum (seen in 00_hero, 03_left, 04_right)
    nip_p0 = cp(ax + 0.002, P["aos_nip_y"], P["aos_nip_z0"] + 0.008)
    nip_p1 = cp(ax + 0.002, P["aos_nip_y"], P["aos_nip_z1"])
    nip_ax = cd(0, 0, -1)
    nr = P["aos_nip_r"]
    add_cyl(bm, nip_p0, nip_p1, nr * 1.15, nr, MAT_COMPOSITE, nseg=16)
    add_cyl(bm, nip_p1 + nip_ax * 0.002, nip_p1 - nip_ax * 0.002, nr * 1.28, nr * 1.15, MAT_COMPOSITE, nseg=16)
    add_cyl(bm, nip_p1 - nip_ax * 0.0005, nip_p1 + nip_ax * 0.0006, nr * 0.60, nr * 0.60, MAT_CAVITY, nseg=12)

    # Secondary tiny lower-left barb nipple on AOS side (visible in 05_ref_top & 06_ref_bottom!)
    add_cyl(
        bm,
        cp(ax + ahx - 0.003, P["aos_flange1_y"] + 0.011, az - 0.008),
        cp(ax + ahx + 0.014, P["aos_flange1_y"] + 0.011, az - 0.008),
        0.0036, 0.0032, MAT_COMPOSITE, nseg=14,
    )

    # -------------------------------------------------------------------------
    # 2. Curved Black Oil Filler Neck & OEM Yellow-Icon Porsche Cap
    # -------------------------------------------------------------------------
    fcx, fcy, fcz = P["fil_collar_x"], P["fil_collar_y"], P["fil_collar_z"]
    cax, cay, caz = P["fil_cap_x"], P["fil_cap_y"], P["fil_cap_z"]
    fr = P["fil_tube_r"]

    # Black locking collar seated directly inside the cast aluminum filler boss (zero gap!)
    collar_top_y = fcy + P["fil_collar_h"]
    add_lathe_c(
        bm,
        [
            (fr * 1.02, -0.010),
            (fr * 1.24, 0.000),
            (fr * 1.26, 0.007),
            (fr * 1.12, 0.012),
            (fr * 1.02, 0.016),
        ],
        cp(fcx, collar_top_y - 0.002, fcz), cd(0, 1, 0), mat_idx=MAT_COMPOSITE, nseg=24, cap0=True, cap1=True,
    )
    # Small side bayonet clip tab on lower collar (seen in 03_left & 04_right)
    add_rbox(
        bm, 0.005, 0.006, 0.005, 0.0015,
        cmat((fcx, collar_top_y + 0.004, fcz + fr * 1.22), (1, 0, 0), (0, 1, 0)), MAT_COMPOSITE, cuts=2,
    )

    # Smooth S-curve PA66 filler neck sweeping up and outward to Car Right (-X) & slightly rearward
    neck_pts = [
        cp(fcx, collar_top_y + 0.004, fcz),
        cp(fcx - 0.004, collar_top_y + 0.026, fcz - 0.002),
        cp(0.5 * (fcx + cax) - 0.004, 0.5 * (collar_top_y + cay) + 0.002, 0.5 * (fcz + caz) - 0.002),
        cp(cax + 0.004, cay - 0.026, caz + 0.002),
        cp(cax, cay - 0.006, caz),
    ]
    neck_path = catmull(neck_pts, samples_per_seg=12)
    # Slightly flared upper funnel radius near cap
    n_pts = len(neck_path)
    radii = [fr * (1.0 + 0.24 * max(0.0, (i / (n_pts - 1) - 0.65) / 0.35)) for i in range(n_pts)]
    old_f = set(bm.faces)
    sweep_bm(bm, neck_path, radii, nseg=24, cap0=True, cap1=True)
    _tag_new(bm, old_f, MAT_COMPOSITE, smooth=True)

    # Upper filler neck twin retaining rings + OEM Porsche Cap (MAT_COMPOSITE + MAT_YELLOW_CAP icon)
    cap_r = P["fil_cap_r"]
    cap_base = cp(cax, cay - 0.012, caz)
    cap_ax = cd(0, 1, 0)
    cap_prof = [
        (fr * 1.18, 0.000),
        (cap_r * 0.90, 0.003),   # lower neck flange ring
        (cap_r * 0.90, 0.006),
        (cap_r * 0.78, 0.008),
        (cap_r * 0.80, 0.011),
        (cap_r * 1.00, 0.013),   # main cap wide skirt rim
        (cap_r * 1.02, 0.017),
        (cap_r * 0.92, 0.020),   # domed cap top shoulder
        (cap_r * 0.72, 0.022),
    ]
    add_lathe_c(bm, cap_prof, cap_base, cap_ax, mat_idx=MAT_COMPOSITE, nseg=30, cap0=True, cap1=True)

    # Raised OEM grip handle bar across cap top (aligned fore-aft Z in 05_ref_top!)
    bar_y = cay - 0.012 + 0.0235
    add_rbox(
        bm, cap_r * 0.34, cap_r * 0.92, 0.0055, 0.0022,
        cmat((cax, bar_y, caz), (1, 0, 0), (0, 1, 0)), MAT_COMPOSITE, cuts=3,
    )
    # Crisp Yellow OEM Oil-Can Icon & grip hash accents inlaid slightly proud atop cap handle
    y_ico = bar_y + 0.0056
    # Oil-can body
    add_rbox(bm, 0.0032, 0.0052, 0.0008, 0.0003, cmat((cax, y_ico, caz), (1, 0, 0), (0, 1, 0)), MAT_YELLOW_CAP, cuts=1)
    # Oil-can spout
    add_rbox(bm, 0.0012, 0.0038, 0.0008, 0.0002, cmat((cax + 0.0012, y_ico, caz + 0.0055), (1, 0, 0), (0, 1, 0)), MAT_YELLOW_CAP, cuts=1)
    # Grip hash bars at front & rear ends of cap handle (matching 00_hero & 05_top!)
    for dz_h in (-0.0135, -0.0115, 0.0115, 0.0135):
        add_rbox(bm, 0.0040, 0.0007, 0.0007, 0.0002, cmat((cax, y_ico, caz + dz_h), (1, 0, 0), (0, 1, 0)), MAT_YELLOW_CAP, cuts=1)

    return finalize_part("Oil_AOS_and_Filler_Neck", bm, mats, sharp_deg=42.0)


# =============================================================================
# OBJECT 3: PDK_Cooling_Transfer_Lines (extra_export_objs — zero interference!)
# =============================================================================
def build_pdk_transfer_lines(mats):
    """Twin formed aluminum/braided transfer hardlines running forward from the
    elevated engine oil console left flank, staying inside the central valley between cylinder banks
    until clearing MA1.03 banks (Z=-1.432), then sweeping outboard (+X=0.204..0.214, clearing PDK casing
    and OVER the left rear CV drive shaft) straight into the PDK left-side oil cooler outer face."""
    bm = bmesh.new()

    # Supply hardline: starts seated inside lifted cast console left flank (X=+0.032, Y=0.558)
    # -> forward in center valley (X<=0.102, clearing MA103_Bank_Left X>=0.118)
    # -> jogs outboard ahead of engine bank (Z>-1.415) -> OVER rear CV axle (Z=-1.212, Y=0.435 > 0.384)
    # -> descends to PDK cooler front outer port (X=0.178, Y=0.354, Z=-0.862)
    line_a = [
        cp(0.030, 0.570, -1.470),
        cp(0.072, 0.570, -1.430),
        cp(0.098, 0.568, -1.356),
        cp(0.188, 0.525, -1.305),
        cp(0.208, 0.448, -1.212),
        cp(0.208, 0.402, -1.040),
        cp(0.202, 0.362, -0.928),
        cp(0.196, 0.354, -0.880),
    ]
    # Return hardline: paired parallel alongside supply line to PDK cooler rear outer port (Z=-0.922)
    line_b = [
        cp(0.030, 0.570, -1.530),
        cp(0.080, 0.566, -1.470),
        cp(0.104, 0.560, -1.360),
        cp(0.196, 0.502, -1.302),
        cp(0.216, 0.428, -1.212),
        cp(0.216, 0.382, -1.045),
        cp(0.206, 0.344, -0.950),
        cp(0.196, 0.340, -0.922),
    ]

    path_a = add_tube_c(bm, line_a, 0.0072, mat_idx=MAT_FORGED_ALU, spline=True, nseg=18)
    path_b = add_tube_c(bm, line_b, 0.0072, mat_idx=MAT_STAINLESS, spline=True, nseg=18)

    # Machined banjo/union fittings where lines join the lifted cast console flank
    for z_u in (-1.470, -1.530):
        add_cyl(bm, cp(0.024, 0.570, z_u), cp(0.044, 0.570, z_u), 0.0110, 0.0100, MAT_BRASS, nseg=6)

    # Twin quick-connect brass/aluminum coupler collars at PDK_COOLER_PORT
    for pt_end, pt_prev in ((path_a[-1], path_a[-2]), (path_b[-1], path_b[-2])):
        ax = (pt_end - pt_prev).normalized()
        add_lathe_c(
            bm,
            [(0.0115, -0.016), (0.0128, -0.012), (0.0128, -0.002), (0.0108, 0.004)],
            pt_end, ax, mat_idx=MAT_BRASS, nseg=16, cap0=True, cap1=True,
        )

    # 3 Billet aluminum twin-line separator P-clamps with zinc hex bolts binding both lines cleanly
    for frac in (0.38, 0.62, 0.82):
        ia = min(len(path_a) - 1, int(frac * (len(path_a) - 1)))
        ib = min(len(path_b) - 1, int(frac * (len(path_b) - 1)))
        pa, pb = path_a[ia], path_b[ib]
        mid = 0.5 * (pa + pb)
        sep_v = pb - pa
        sep_d = sep_v.length
        tang = (path_a[min(ia + 1, len(path_a) - 1)] - path_a[max(ia - 1, 0)]).normalized()
        if sep_d > 1e-4:
            x_ax = sep_v.normalized()
            add_rbox(
                bm, sep_d * 0.5 + 0.011, 0.0115, 0.0085, 0.003,
                frame_matrix(mid, x_ax, tang), MAT_DARK_STEEL, cuts=2,
            )
            b_ax = x_ax.cross(tang).normalized()
            add_bolt_c(bm, mid + b_ax * 0.011, b_ax, size=0.0042, head_h=0.004, shank=0.0, mat_idx=MAT_HARDWARE)

    return finalize_part("PDK_Cooling_Transfer_Lines", bm, mats, sharp_deg=42.0)


# =============================================================================
# BUILD & PIPELINE ENTRYPOINTS
# =============================================================================
def build_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    mats = build_oem_materials()
    oil_mod = build_engine_oil_module(mats)
    aos_fil = build_aos_and_filler(mats)
    # Seat console cleanly above lifted MA1.03 crankcase spine bolts (Y>=0.558 > 0.553) & compact vertically
    # below Intake Distributor (Y<=0.672 < 0.682) while keeping 100% of sculpted geometry intact!
    Y_OLD_MIN, Y_OLD_MAX = 0.4862, 0.6699
    Y_NEW_MIN, Y_NEW_MAX = 0.558, 0.658
    y_scale = (Y_NEW_MAX - Y_NEW_MIN) / (Y_OLD_MAX - Y_OLD_MIN)
    # Rigid +85mm Car +Z forward shift (Blender -Y) synced to real-length MA1.03 engine (ENG_ZC=-1.580)!
    CAR_Z_SHIFT_FWD = 0.085
    for o in (oil_mod, aos_fil):
        for v in o.data.vertices:
            v.co.y -= CAR_Z_SHIFT_FWD
            v.co.z = Y_NEW_MIN + (v.co.z - Y_OLD_MIN) * y_scale
        o.data.update()
    pdk_lines = build_pdk_transfer_lines(mats)
    return oil_mod, aos_fil, pdk_lines, mats


def get_fit_specs(fast_mode: bool = False):
    """Build 7-view fit specs. Note: in 06_oil_cooling Stage 2 refs, 03_ref_left shows
    Rear-on-Left / Front-on-Right (az~+90) and 04_ref_right shows Front-on-Left /
    Rear-on-Right (az~-90), so we search both ±90 sides cleanly on Round 1."""
    specs = build_7view_fit_specs(
        REFS_DIR,
        hero_az_grid=list(range(100, 155, 5)) if not fast_mode else [105, 115, 125, 135],
        hero_el_grid=(16, 22, 28),
    )
    specs["hero"]["lens"] = (38, 52, 72)
    specs["left"]["az"] = (84, 90, 96)
    specs["right"]["az"] = (-96, -90, -84)
    return specs


def main():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else ["audit"]
    mode = argv[0].lower()
    round_tag = argv[1] if len(argv) > 1 else "1"

    oil_mod, aos_fil, pdk_lines, mats = build_scene()
    core_objs = [oil_mod, aos_fil]
    all_objs = [oil_mod, aos_fil, pdk_lines]
    OUT_DIR.mkdir(parents=True, exist_ok=True)

    # Always run full 3-object geometry audit first!
    rep = audit_assembly(all_objs, out_dir=str(OUT_DIR), gap_tol=0.008, symmetry_axis=None)
    print(
        f"AUDIT passed={rep['passed']} tris={rep['triangles']} "
        f"floating={len(rep['floating_groups'])} inv={len(rep['inverted_normals'])} "
        f"nm={len(rep.get('non_manifold', []))} bad_scale={len(rep.get('bad_scale', []))}"
    )

    if mode == "audit":
        return

    if mode in ("fit", "fitfast"):
        round_dir = OUT_DIR / f"round_{round_tag}"
        round_dir.mkdir(parents=True, exist_ok=True)
        # Copy previous camera_fit.json as seed when running fitfast
        if mode == "fitfast" and not (round_dir / "camera_fit.json").exists():
            try:
                prev_idx = int(round_tag) - 1
                prev_fp = OUT_DIR / f"round_{prev_idx}" / "camera_fit.json"
                if prev_fp.exists():
                    shutil.copy2(prev_fp, round_dir / "camera_fit.json")
            except Exception:
                pass

        # Hide PDK transfer lines so 7-view IoU evaluates ONLY the core console!
        pdk_lines.hide_render = True
        verts = gather_verts(core_objs)
        stage = setup_stage(float(verts[:, 2].min()), hdri_strength=0.60)
        specs = get_fit_specs(fast_mode=(mode == "fitfast"))
        fit_views(stage, verts, specs, str(round_dir), fast=(mode == "fitfast"), with_edges=True, edge_tol=2, top_k=2)
        pdk_lines.hide_render = False

        compose_round_sheet(
            SLUG,
            f"Round {round_tag}",
            round_dir,
            OUT_DIR / f"00_round_{round_tag}_progress_sheet.jpg",
        )
        return

    if mode == "all":
        fit_dir = OUT_DIR / f"round_{round_tag}"
        if not (fit_dir / "camera_fit.json").exists():
            # Fall back to latest round_* directory with camera_fit.json
            cands = sorted(OUT_DIR.glob("round_*/camera_fit.json"))
            if cands:
                fit_dir = cands[-1].parent
        bake_export_and_render_7views(
            SLUG,
            core_objs,
            mats,
            REFS_DIR,
            OUT_DIR,
            fit_dir,
            FINAL_GLB,
            FINAL_BLEND,
            bake_res=2048,
            samples=96,
            symmetry_axis=None,
            gap_tol=0.008,
            extra_export_objs=[pdk_lines],
        )
        return

    raise ValueError(f"Unknown mode: {mode}")


if __name__ == "__main__":
    main()
