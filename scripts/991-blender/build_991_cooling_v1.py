# -*- coding: utf-8 -*-
"""2012/2013 Porsche 911 Carrera S (991.1, 3.8L NA, Non-X51) Front Twin Side Radiators,
A/C Condensers, Electric Cooling Fans, Air-Guide Ducts & Underbody Coolant Hardlines (v1).

Grounded directly in real 991.1 front-bumper-removed & undercarriage HD photographs:
  - rennlist_front_off_34.jpg (2000x1500): aluminum radiator/condenser core outboard of front rail
  - pelican_front_off_full.jpg (2591x1723): twin outboard side radiators with black air-guide ducts, NO 3rd center radiator
  - pelican_rad_R34.jpg & pelican_crashbox_rad.jpg (2591x1723): radiator core, shroud, crash-box rail & AC lines
  - pelican_center_tunnel_open.jpg (2591x1723): underbody center tunnel coolant/brake/fuel hardlines

3 Clean FlatSix-selectable objects in exact 1:1 991.1 Car Space (`cp(x, y_up, z_fwd)`):
  1. Front_Radiator_Left   (+X Car Left, 991.106.131.02 radiator + 991.573.111.02 condenser + 991.624.131.02 fan)
  2. Front_Radiator_Right  (-X Car Right, exact mirror)
  3. Coolant_Hardlines_991 (formed aluminum supply/return coolant pipes along Car-Right half of open BIW center tunnel)

CLI modes:
  blender -b --factory-startup --python build_991_cooling_v1.py -- [fast|bake]
"""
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
    TAU,
    V,
    _bake_atlas,
    add_bolt_c,
    add_cyl,
    add_lathe_c,
    add_rbox,
    add_tube_c,
    audit_assembly,
    build_oem_materials,
    cd,
    cmat,
    cp,
    finalize_part,
    gpu_lock,
)

EXPORT_GLB = FLAT_SIX_991_DIR / "cooling-991.glb"
EXPORT_BLEND = BENCH_DIR / "cooling-991-v1.blend"
TEX_DIR = BENCH_DIR / "textures_08_cooling_v1"

# =============================================================================
# EXACT 1:1 991.1 CAR-SPACE PARAMETERS (strictly inside open outboard BIW bays!)
# BIW front rail envelope: |X| <= 0.484 (Z=1.72..1.84), front crash beam Z >= 1.840,
# front tire outer Z <= 1.595, bumper lower lip Y >= 0.165, headlight tray Y <= 0.530.
# =============================================================================
P = {
    "rad_cx": 0.650,        # Center |X| -> spans [0.506, 0.774] cleanly outboard of BIW front rail (0.484)!
    "rad_cy": 0.335,        # Center Y -> spans [0.197, 0.473] flush with bumper lip & below headlight tray!
    "rad_cz": 1.735,        # Center Z -> spans [1.655, 1.815] cleanly behind crash beam (1.84) & ahead of tire (1.595)!
    "rad_yaw_deg": 12.0,    # Outward corner sweep matching 991.1 front bumper fascia contour
    "rad_hx": 0.110,        # Half-width of finned core (220 mm core + 24 mm side end-tanks = 244 mm total)
    "rad_hy": 0.130,        # Half-height of finned core (260 mm core + 16 mm top/bottom rails = 276 mm total)
    "rad_hz": 0.022,        # Half-thickness of main water radiator core (44 mm OEM thickness)
    "cond_hz": 0.009,       # Front-mounted A/C condenser core half-thickness (18 mm)
}


def _rad_mat(side: float, lx=0.0, ly_up=0.0, lz_fwd=0.0):
    """Build local-to-Blender frame for left (+1) or right (-1) angled side radiator.
    Local X = outboard (+X_car on Left, -X_car on Right); Local Y = forward (+Z_car canted); Local Z = up (+Y_car).
    """
    ang = math.radians(-side * P["rad_yaw_deg"])
    ca, sa = math.cos(ang), math.sin(ang)
    # Car-space basis vectors
    ex_car = (ca, 0.0, sa) if side > 0 else (-ca, 0.0, -sa)
    # Wait: keep right-handed car basis: +X_local = +X_car rotated by yaw around +Y_car
    ex_c = Vector((math.cos(ang), 0.0, math.sin(ang)))
    ez_c = Vector((-math.sin(ang), 0.0, math.cos(ang)))   # forward normal of radiator face
    ey_c = Vector((0.0, 1.0, 0.0))                        # straight up
    origin_c = Vector((side * P["rad_cx"], P["rad_cy"], P["rad_cz"])) + ex_c * (side * lx) + ey_c * ly_up + ez_c * lz_fwd
    # Convert to Blender (x, -z_fwd, y_up)
    ob = cp(origin_c.x, origin_c.y, origin_c.z)
    xb = cd(ex_c.x, ex_c.y, ex_c.z)
    zb = cd(ey_c.x, ey_c.y, ey_c.z)   # Blender local Z = Up
    # cmat(origin, x_car, z_car_up) sets local X=x_car, local Z=z_car_up, local Y=Z x X = -fwd
    return cmat((origin_c.x, origin_c.y, origin_c.z), (ex_c.x, ex_c.y, ex_c.z), (0.0, 1.0, 0.0))


def _rad_pt(side: float, lx=0.0, ly_up=0.0, lz_fwd=0.0):
    ang = math.radians(-side * P["rad_yaw_deg"])
    ex_c = Vector((math.cos(ang), 0.0, math.sin(ang)))
    ez_c = Vector((-math.sin(ang), 0.0, math.cos(ang)))
    ey_c = Vector((0.0, 1.0, 0.0))
    p = Vector((side * P["rad_cx"], P["rad_cy"], P["rad_cz"])) + ex_c * (side * lx) + ey_c * ly_up + ez_c * lz_fwd
    return (p.x, p.y, p.z)


def build_side_radiator(side: float, mats):
    """Build Left (+1) or Right (-1) 991.1 Side Radiator + A/C Condenser + Rear Electric Fan + Front Air Duct."""
    tag = "Left" if side > 0 else "Right"
    bm = bmesh.new()
    hx, hy, hz = P["rad_hx"], P["rad_hy"], P["rad_hz"]

    # 1. Main Brazed Aluminum Water Radiator Core + Horizontal Louvered Fin Ribs (rennlist_front_off_34.jpg!)
    add_rbox(bm, hx, hz, hy, 0.003, _rad_mat(side, 0, 0, 0), MAT_FORGED_ALU, cuts=2)
    # 18 Crisp horizontal fin-tube louver ridges across front & rear faces
    for k in range(18):
        yy = -hy * 0.90 + (2.0 * hy * 0.90) * (k / 17.0)
        add_rbox(bm, hx * 0.98, hz + 0.0025, 0.0026, 0.0008, _rad_mat(side, 0, yy, 0), MAT_CAST_ALU, cuts=1)

    # 2. Top & Bottom Crimped Aluminum Header Channels + Left/Right Molded Black PA66 Coolant End-Tanks!
    for sy in (-1.0, 1.0):
        add_rbox(bm, hx + 0.018, hz + 0.004, 0.008, 0.002, _rad_mat(side, 0, sy * (hy + 0.006), 0), MAT_FORGED_ALU, cuts=2)
    for sx in (-1.0, 1.0):
        # Black PA66 ribbed end-tank (inboard & outboard vertical chambers)
        add_rbox(bm, 0.014, hz + 0.005, hy + 0.008, 0.005, _rad_mat(side, sx * (hx + 0.011), 0, 0), MAT_COMPOSITE, cuts=3)
        # Mounting pin bosses top & bottom
        for sy in (-1.0, 1.0):
            p0 = cp(*_rad_pt(side, sx * (hx + 0.010), sy * (hy + 0.008), 0))
            p1 = cp(*_rad_pt(side, sx * (hx + 0.010), sy * (hy + 0.022), 0))
            add_cyl(bm, p0, p1, 0.007, 0.006, MAT_RUBBER, nseg=12)

    # 3. Front-Mounted A/C Condenser Core (991.573.111.02) + Receiver-Dryer Tube + Twin Silver A/C Lines!
    cz_cond = hz + 0.012 + P["cond_hz"]
    add_rbox(bm, hx * 0.96, P["cond_hz"], hy * 0.94, 0.002, _rad_mat(side, 0, 0, cz_cond), MAT_STAINLESS, cuts=2)
    for k in range(14):
        yy = -hy * 0.86 + (2.0 * hy * 0.86) * (k / 13.0)
        add_rbox(bm, hx * 0.95, P["cond_hz"] + 0.0018, 0.0020, 0.0006, _rad_mat(side, 0, yy, cz_cond), MAT_DARK_STEEL, cuts=1)
    # Vertical cylindrical aluminum A/C condenser manifold tube on inboard side (visible in rennlist_front_off_34.jpg!)
    p_ac0 = cp(*_rad_pt(side, -(hx + 0.004), -hy * 0.92, cz_cond))
    p_ac1 = cp(*_rad_pt(side, -(hx + 0.004), +hy * 0.92, cz_cond))
    add_cyl(bm, p_ac0, p_ac1, 0.0105, 0.0105, MAT_FORGED_ALU, nseg=16)
    # Twin curved silver A/C lines exiting lower-inboard manifold block
    for dz_l, dy_l in ((0.006, -0.095), (-0.006, -0.112)):
        l_pts = [
            cp(*_rad_pt(side, -(hx + 0.004), dy_l, cz_cond)),
            cp(*_rad_pt(side, -(hx + 0.020), dy_l, cz_cond + dz_l)),
            cp(*_rad_pt(side, -(hx + 0.020), dy_l + 0.045, cz_cond - 0.032)),
        ]
        add_tube_c(bm, l_pts, 0.0052, mat_idx=MAT_FORGED_ALU, spline=True, nseg=12)

    # 4. Molded Black Front Bumper Air-Guide Shroud Rim (pelican_front_off_full.jpg!)
    cz_duct = cz_cond + P["cond_hz"] + 0.014
    # 4 perimeter duct walls forming open rectangular funnel around condenser face
    add_rbox(bm, hx + 0.012, 0.016, 0.004, 0.0015, _rad_mat(side, 0, +(hy + 0.004), cz_duct), MAT_COMPOSITE, cuts=2)
    add_rbox(bm, hx + 0.012, 0.016, 0.004, 0.0015, _rad_mat(side, 0, -(hy + 0.004), cz_duct), MAT_COMPOSITE, cuts=2)
    add_rbox(bm, 0.004, 0.016, hy + 0.008, 0.0015, _rad_mat(side, +(hx + 0.010), 0, cz_duct), MAT_COMPOSITE, cuts=2)
    add_rbox(bm, 0.004, 0.016, hy + 0.008, 0.0015, _rad_mat(side, -(hx + 0.010), 0, cz_duct), MAT_COMPOSITE, cuts=2)

    # 5. Rear Molded PA66 Electric Cooling Fan Shroud + 7-Blade Impeller & Brushless Motor Hub (991.624.131.02)
    cz_shroud = -(hz + 0.010)
    add_rbox(bm, hx + 0.006, 0.008, hy + 0.004, 0.003, _rad_mat(side, 0, 0, cz_shroud), MAT_COMPOSITE, cuts=2)
    # Circular fan ring + central electric motor hub
    p_f0 = cp(*_rad_pt(side, 0, 0, cz_shroud - 0.004))
    p_f1 = cp(*_rad_pt(side, 0, 0, cz_shroud - 0.024))
    ax_b = (p_f1 - p_f0).normalized()
    add_lathe_c(bm, [(0.098, 0.0), (0.106, 0.0), (0.106, 0.022), (0.098, 0.022)], p_f0, ax_b, MAT_COMPOSITE, nseg=32, closed=True)
    add_cyl(bm, p_f0, p_f1, 0.036, 0.034, MAT_DARK_STEEL, nseg=24)
    # 7 Sculpted curved fan blades + 3 radial stator arms
    m_fan = _rad_mat(side, 0, 0, cz_shroud - 0.014)
    for k in range(7):
        ang = TAU * k / 7.0
        ca, sa = math.cos(ang), math.sin(ang)
        bm_blade = m_fan @ Matrix.Translation((0.064 * ca, 0.0, 0.064 * sa)) @ Matrix.Rotation(ang, 4, "Y") @ Matrix.Rotation(math.radians(26), 4, "X")
        add_rbox(bm, 0.034, 0.003, 0.012, 0.001, bm_blade, MAT_COMPOSITE, cuts=1)
    for k in range(3):
        ang = TAU * k / 3.0 + 0.4
        ca, sa = math.cos(ang), math.sin(ang)
        p_s0 = cp(*_rad_pt(side, 0.030 * ca, 0.030 * sa, cz_shroud - 0.021))
        p_s1 = cp(*_rad_pt(side, 0.102 * ca, 0.102 * sa, cz_shroud - 0.021))
        add_cyl(bm, p_s0, p_s1, 0.004, 0.004, MAT_COMPOSITE, nseg=8)

    # 6. Upper & Lower Inboard Coolant Hose Spigots + Quick-Connect Collars (on rear-inboard tank face)
    for dy_s in (+0.088, -0.068):
        p_sp0 = cp(*_rad_pt(side, -(hx + 0.012), dy_s, -0.008))
        p_sp1 = cp(*_rad_pt(side, -(hx + 0.032), dy_s, -0.024))
        add_cyl(bm, p_sp0, p_sp1, 0.014, 0.013, MAT_COMPOSITE, nseg=16)
        add_cyl(bm, p_sp1, p_sp1 + (p_sp1 - p_sp0).normalized() * 0.010, 0.0165, 0.0165, MAT_HARDWARE, nseg=16)

    return finalize_part(f"Front_Radiator_{tag}", bm, mats, sharp_deg=42.0)


def build_coolant_hardlines(mats):
    """Underbody formed aluminum coolant supply & return hardlines connecting both front radiators
    down the Car-Right (-X) half of the open BIW center tunnel (opposite fuel lines +X=+0.032/+0.052 -> 0 overlap!)
    back to the rear PDK/engine bay."""
    bm = bmesh.new()

    # Left (+X) & Right (-X) radiator lower spigots -> pass cleanly in the measured 77mm window
    # between Front_Subframe_Steering (Y<=0.245) & BIW front rails (Y>=0.322) at Z=1.640, Y=0.280,
    # then through the open 44mm window above Front_Subframe_Steering (0.308) & below Fuel_Tank (0.352)
    # at Y=0.328 (Z=1.42..1.00), drop cleanly below BIW firewall (Y>=0.202) at Y=0.180 (Z=0.90..0.70),
    # run down Car-Right (-X) half of open BIW center tunnel (mirror of Fuel_Supply_Lines_991 at +X!),
    # exit behind BIW_floorpan_tunnel at Z=-0.844, and rise ahead of BIW_rear_bulkhead at Z=-0.848 to Y=0.532!
    p_l_spig = cp(*_rad_pt(+1.0, -(P["rad_hx"] + 0.030), -0.068, -0.022))
    p_r_spig = cp(*_rad_pt(-1.0, -(P["rad_hx"] + 0.030), -0.068, -0.022))

    left_line = [
        p_l_spig,
        cp(+0.450, 0.278, 1.655),
        cp(+0.260, 0.278, 1.635),
        cp(-0.052, 0.278, 1.625),
        cp(-0.052, 0.278, 1.425),
        cp(-0.052, 0.328, 1.385),
        cp(-0.052, 0.328, 0.990),
        cp(-0.052, 0.180, 0.910),
        cp(-0.052, 0.180, 0.700),
        cp(-0.052, 0.226, 0.560),
        cp(-0.052, 0.226, -0.600),
        cp(-0.052, 0.226, -0.844),
        cp(-0.194, 0.245, -0.846),
        cp(-0.194, 0.532, -0.848),
        cp(-0.194, 0.532, -1.345),
    ]
    right_line = [
        p_r_spig,
        cp(-0.450, 0.278, 1.655),
        cp(-0.260, 0.278, 1.605),
        cp(-0.080, 0.278, 1.600),
        cp(-0.080, 0.278, 1.425),
        cp(-0.080, 0.328, 1.385),
        cp(-0.080, 0.328, 0.990),
        cp(-0.080, 0.180, 0.910),
        cp(-0.080, 0.180, 0.700),
        cp(-0.080, 0.226, 0.560),
        cp(-0.080, 0.226, -0.600),
        cp(-0.080, 0.226, -0.844),
        cp(-0.216, 0.245, -0.846),
        cp(-0.216, 0.532, -0.848),
        cp(-0.216, 0.532, -1.345),
    ]

    add_tube_c(bm, left_line, 0.0085, mat_idx=MAT_FORGED_ALU, spline=False, bend=0.020, nseg=16)
    add_tube_c(bm, right_line, 0.0085, mat_idx=MAT_STAINLESS, spline=False, bend=0.020, nseg=16)

    # Billet tunnel & PDK-flank twin-pipe P-clamps holding both coolant lines cleanly (0 floating!)
    for (xc, yc, z_c) in (
        (-0.066, 0.226, 0.42),
        (-0.066, 0.226, 0.05),
        (-0.066, 0.226, -0.32),
        (-0.066, 0.226, -0.68),
        (-0.205, 0.532, -1.04),
        (-0.205, 0.532, -1.26),
    ):
        add_rbox(bm, 0.024, 0.012, 0.012, 0.003, cmat((xc, yc, z_c), (1, 0, 0), (0, 1, 0)), MAT_COMPOSITE, cuts=2)
    # Front rubber transition hoses near radiator spigots
    for ps in (p_l_spig, p_r_spig):
        add_cyl(bm, ps - Vector((0, 0.010, 0)), ps + Vector((0, 0.016, 0)), 0.0125, 0.0125, MAT_RUBBER, nseg=16)

    return finalize_part("Coolant_Hardlines_991", bm, mats, sharp_deg=42.0)


def main():
    t0 = time.time()
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else ["fast"]
    mode = argv[0].lower()

    bpy.ops.wm.read_factory_settings(use_empty=True)
    mats = build_oem_materials()
    objs = [
        build_side_radiator(+1.0, mats),
        build_side_radiator(-1.0, mats),
        build_coolant_hardlines(mats),
    ]

    rep = audit_assembly(objs, out_dir=None, gap_tol=0.012, symmetry_axis=None)
    print(
        f"AUDIT_COOLING passed={rep['passed']} meshes={rep['meshes']} tris={rep['triangles']} "
        f"floating={len(rep['floating_groups'])} inv={len(rep['inverted_normals'])} nm={len(rep.get('non_manifold', []))}"
    )

    if mode == "bake":
        with gpu_lock():
            bake_sec = _bake_atlas(objs, mats, "08_cooling_v1", TEX_DIR, res=2048)
            print(f"BAKED_COOLING_2K_PBR sec={bake_sec:.2f}")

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
    sz = EXPORT_GLB.stat().st_size / (1024 * 1024)
    print(f"EXPORTED_COOLING {EXPORT_GLB} ({sz:.2f} MB) elapsed={time.time() - t0:.2f}s")


if __name__ == "__main__":
    main()
