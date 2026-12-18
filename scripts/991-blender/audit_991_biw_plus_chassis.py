# -*- coding: utf-8 -*-
"""Joint 11-Assembly BVH Collision & Hardpoint Delta Audit:
991.1 Parametric BIW (`biw-991.glb`) + All 10 Aligned Chassis Assemblies (`garage-assemblies-991.json`).
Outputs:
  - C:/Users/Admin/Pictures/991_chassis_stage3_models/biw_plus_chassis_audit.json
  - C:/Users/Admin/Pictures/991_chassis_stage3_models/00_BIW_PLUS_10_CHASSIS_AUDIT.jpg (unless --no-render)
"""
import json
import sys
from pathlib import Path

import bpy
import numpy as np
from mathutils import Euler, Matrix, Vector
from mathutils.bvhtree import BVHTree

FLATSIX = Path(__file__).resolve().parents[2]
MANIFEST = FLATSIX / "data" / "seed" / "xray" / "garage-assemblies-991.json"
BIW_GLB = FLATSIX / ".local" / "garage-models" / "991" / "biw-991.glb"
BIW_DATUMS = FLATSIX / "data" / "seed" / "xray" / "biw-datums-991.json"
LOCAL_DIR = FLATSIX / ".local"
OUT_DIR = Path(r"C:\Users\Admin\Pictures\991_chassis_stage3_models")
OUT_DIR.mkdir(parents=True, exist_ok=True)

ASM_COLORS = {
    "pm991-biw":         (0.86, 0.88, 0.92),  # pale steel-alu BIW
    "pm991-engine":      (0.58, 0.60, 0.65),
    "pm991-intake":      (0.18, 0.45, 0.92),
    "pm991-driveline":   (0.10, 0.78, 0.82),
    "pm991-exhaust":     (0.95, 0.48, 0.12),
    "pm991-suspension":  (0.20, 0.76, 0.34),
    "pm991-fuel":        (0.68, 0.22, 0.88),
    "pm991-oil-cooling": (0.98, 0.84, 0.12),
    "pm991-cooling":     (0.92, 0.22, 0.28),
    "pm991-brakes":      (0.95, 0.42, 0.65),
    "pm991-evap":        (0.55, 0.36, 0.20),
}


def car_to_bl_vec(x, y, z):
    return Vector((x, -z, y))


def bl_to_car_arr(pts: np.ndarray) -> np.ndarray:
    out = np.empty_like(pts)
    out[:, 0] = pts[:, 0]
    out[:, 1] = pts[:, 2]
    out[:, 2] = -pts[:, 1]
    return out


def make_flat_mat(name, rgb, alpha=1.0):
    m = bpy.data.materials.new(name)
    m.diffuse_color = (*rgb, alpha)
    m.metallic = 0.12
    m.roughness = 0.48
    m.use_nodes = True
    bsdf = m.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = (*rgb, 1.0)
    bsdf.inputs["Roughness"].default_value = 0.48
    bsdf.inputs["Metallic"].default_value = 0.12
    return m


def three_transform_to_blender_matrix(pos, rot_euler_xyz, scale):
    C = Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1)))
    T = Matrix.Translation(Vector(pos))
    R = Euler(rot_euler_xyz, "XYZ").to_matrix().to_4x4()
    S = Matrix.Diagonal((scale[0], scale[1], scale[2], 1.0))
    return C @ (T @ R @ S) @ C.inverted()


def import_glb_meshes(glb_path: Path, parent_mat: Matrix, hide_names: set):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=str(glb_path))
    added = [o for o in bpy.data.objects if o not in before]
    roots = [o for o in added if o.parent is None]
    for r in roots:
        r.matrix_world = parent_mat @ r.matrix_world
    bpy.context.view_layer.update()
    meshes = []
    anchors = {}
    for o in added:
        if o.type == "MESH":
            if o.name in hide_names:
                o.hide_viewport = True
                o.hide_render = True
                continue
            meshes.append(o)
        elif o.name.startswith("Anchor991__"):
            p = o.matrix_world.translation
            anchors[o.name] = [round(p.x, 4), round(p.z, 4), round(-p.y, 4)]
    return meshes, anchors


def mesh_world_verts_tris(objs):
    verts_list, tris_list, offset = [], [], 0
    deps = bpy.context.evaluated_depsgraph_get()
    for o in objs:
        eo = o.evaluated_get(deps)
        me = eo.to_mesh()
        me.calc_loop_triangles()
        mw = np.array(o.matrix_world, dtype=np.float32)
        n = len(me.vertices)
        co = np.empty(n * 3, dtype=np.float32)
        me.vertices.foreach_get("co", co)
        co = co.reshape(-1, 3)
        wco = co @ mw[:3, :3].T + mw[:3, 3]
        verts_list.append(wco)
        nt = len(me.loop_triangles)
        ti = np.empty(nt * 3, dtype=np.int32)
        me.loop_triangles.foreach_get("vertices", ti)
        tris_list.append(ti.reshape(-1, 3) + offset)
        offset += n
        eo.to_mesh_clear()
    if not verts_list:
        return np.zeros((0, 3), np.float32), np.zeros((0, 3), np.int32)
    return np.concatenate(verts_list, axis=0), np.concatenate(tris_list, axis=0)


def main():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    no_render = "--no-render" in argv
    out_jpg_name = next((a for a in argv if not a.startswith("--")), "00_BIW_PLUS_10_CHASSIS_AUDIT.jpg")

    bpy.ops.wm.read_factory_settings(use_empty=True)
    cfg = json.loads(MANIFEST.read_text(encoding="utf-8"))

    # Load BIW first
    biw_meshes, biw_anchors = import_glb_meshes(BIW_GLB, Matrix.Identity(4), set())
    biw_mat = make_flat_mat("Diag_BIW", ASM_COLORS["pm991-biw"], alpha=0.55)
    biw_bvh_by_mod = {}
    for o in biw_meshes:
        o.data.materials.clear()
        o.data.materials.append(biw_mat)
        v, t = mesh_world_verts_tris([o])
        cv = bl_to_car_arr(v)
        biw_bvh_by_mod[o.name] = {
            "verts": v, "tris": t,
            "bvh": BVHTree.FromPolygons([tuple(x) for x in v], [tuple(x) for x in t]),
            "min": [round(float(x), 4) for x in cv.min(0)],
            "max": [round(float(x), 4) for x in cv.max(0)],
        }
    biw_v, biw_t = mesh_world_verts_tris(biw_meshes)
    biw_cv = bl_to_car_arr(biw_v)
    print(f"LOADED pm991-biw          | meshes={len(biw_meshes):2d} tris={len(biw_t):6d} anchors={len(biw_anchors)} | X=[{biw_cv[:,0].min():+.3f},{biw_cv[:,0].max():+.3f}] Y=[{biw_cv[:,1].min():+.3f},{biw_cv[:,1].max():+.3f}] Z=[{biw_cv[:,2].min():+.3f},{biw_cv[:,2].max():+.3f}]")

    # Load all chassis assemblies from manifest (skip pm991-biw if already in manifest)
    asm_data = {}
    for entry in cfg["assemblies"]:
        aid = entry["id"]
        if aid == "pm991-biw":
            continue
        glb_path = LOCAL_DIR / entry["glbRel"]
        tf = entry["transform"]
        M = three_transform_to_blender_matrix(tf["position"], tf["rotationEuler"], tf["scale"])
        hide = set(entry.get("hideInUnified") or [])
        meshes, _ = import_glb_meshes(glb_path, M, hide)
        mat = make_flat_mat(f"Diag_{aid}", ASM_COLORS.get(aid, (0.6, 0.6, 0.6)))
        for o in meshes:
            o.data.materials.clear()
            o.data.materials.append(mat)
        v, t = mesh_world_verts_tris(meshes)
        cv = bl_to_car_arr(v)
        bvh = BVHTree.FromPolygons([tuple(x) for x in v], [tuple(x) for x in t]) if len(t) else None
        asm_data[aid] = {
            "meshes": meshes, "verts": v, "tris": t, "bvh": bvh,
            "car_min": [round(float(x), 4) for x in cv.min(0)],
            "car_max": [round(float(x), 4) for x in cv.max(0)],
        }

    # 1. Check Chassis <-> Chassis overlaps
    chassis_overlaps = []
    ids = list(asm_data.keys())
    for i in range(len(ids)):
        for j in range(i + 1, len(ids)):
            a, b = ids[i], ids[j]
            pairs = asm_data[a]["bvh"].overlap(asm_data[b]["bvh"])
            if pairs:
                chassis_overlaps.append({"a": a, "b": b, "pairs": len(pairs)})

    # 2. Check BIW (per module!) <-> each Chassis assembly
    biw_overlaps = []
    print("\n=== BIW-MODULE <-> CHASSIS BVH INTERSECTION AUDIT ===")
    for aid, da in asm_data.items():
        for mod_name, dm in biw_bvh_by_mod.items():
            pairs = dm["bvh"].overlap(da["bvh"])
            if not pairs:
                continue
            tri_a = sorted({p[0] for p in pairs})
            pts = dm["verts"][dm["tris"][tri_a]].mean(axis=1)
            cp_ = bl_to_car_arr(pts)
            omin = [round(float(x), 3) for x in cp_.min(0)]
            omax = [round(float(x), 3) for x in cp_.max(0)]
            rec = {
                "biw_module": mod_name,
                "chassis": aid,
                "pairs": len(pairs),
                "car_min": omin,
                "car_max": omax,
            }
            biw_overlaps.append(rec)
            print(f"  BIW_CLASH {mod_name:44s} <-> {aid:18s} | pairs={len(pairs):5d} | X=[{omin[0]:+.3f},{omax[0]:+.3f}] Y=[{omin[1]:+.3f},{omax[1]:+.3f}] Z=[{omin[2]:+.3f},{omax[2]:+.3f}]")

    print(f"\nSUMMARY: chassis_vs_chassis_overlaps={len(chassis_overlaps)} | biw_vs_chassis_clashes={len(biw_overlaps)} (total_pairs={sum(x['pairs'] for x in biw_overlaps)})")

    report = {
        "biw_anchors_count": len(biw_anchors),
        "chassis_vs_chassis_overlaps": chassis_overlaps,
        "biw_vs_chassis_clashes": sorted(biw_overlaps, key=lambda x: x["pairs"], reverse=True),
        "chassis_bounds": {k: {"min": v["car_min"], "max": v["car_max"]} for k, v in asm_data.items()},
    }
    (OUT_DIR / "biw_plus_chassis_audit.json").write_text(json.dumps(report, indent=2), encoding="utf-8")

    if no_render:
        return

    # Render 6 vivid diagnostic views (BIW translucent/xray + 10 color-coded chassis assemblies!)
    sc = bpy.context.scene
    sc.render.engine = "BLENDER_WORKBENCH"
    sc.display.shading.light = "STUDIO"
    sc.display.shading.color_type = "MATERIAL"
    sc.display.shading.show_cavity = True
    sc.display.shading.cavity_type = "BOTH"
    sc.display.shading.show_object_outline = True
    sc.display.shading.show_xray = True
    sc.display.shading.xray_alpha = 0.72
    sc.world = bpy.data.worlds.new("W")
    sc.world.color = (0.96, 0.97, 0.98)
    sc.render.resolution_x = 960
    sc.render.resolution_y = 640

    cam_d = bpy.data.cameras.new("Cam")
    cam = bpy.data.objects.new("Cam", cam_d)
    sc.collection.objects.link(cam)
    sc.camera = cam

    def look_at(cam_pos_car, target_car, lens=45.0, ortho=False, ortho_scale=4.9):
        p = car_to_bl_vec(*cam_pos_car)
        t = car_to_bl_vec(*target_car)
        f = (t - p).normalized()
        up = Vector((0, 0, 1)) if abs(f.z) < 0.98 else Vector((0, -1, 0))
        r = f.cross(up).normalized()
        u = r.cross(f).normalized()
        cam.matrix_world = Matrix.Translation(p) @ Matrix((r, u, -f)).transposed().to_4x4()
        if ortho:
            cam_d.type = "ORTHO"
            cam_d.ortho_scale = ortho_scale
        else:
            cam_d.type = "PERSP"
            cam_d.lens = lens

    views = [
        ("v1_full_side",   (4.5, 0.65, 0.0),    (0.0, 0.62, 0.0),    dict(ortho=True, ortho_scale=4.85)),
        ("v2_full_top",    (0.0, 5.2, 0.0),     (0.0, 0.50, 0.0),    dict(ortho=True, ortho_scale=4.85)),
        ("v3_rear_34",     (2.0, 1.35, -3.2),   (0.0, 0.52, -1.25),  dict(lens=45.0)),
        ("v4_front_34",    (2.1, 1.35, 3.2),    (0.0, 0.50, 1.05),   dict(lens=45.0)),
        ("v5_rear_side",   (2.2, 0.56, -1.45),  (0.0, 0.52, -1.45),  dict(ortho=True, ortho_scale=2.05)),
        ("v6_front_side",  (2.2, 0.54, 1.15),   (0.0, 0.50, 1.15),   dict(ortho=True, ortho_scale=2.15)),
    ]
    tmp = OUT_DIR / "_biw_diag"
    tmp.mkdir(exist_ok=True)
    for nm, cp_, tp_, kw in views:
        look_at(cp_, tp_, **kw)
        sc.render.filepath = str(tmp / f"{nm}.png")
        bpy.ops.render.render(write_still=True)

    from PIL import Image, ImageDraw, ImageFont
    FONT = ImageFont.truetype("C:/Windows/Fonts/arial.ttf", 14)
    FONT_B = ImageFont.truetype("C:/Windows/Fonts/arialbd.ttf", 18)
    cw, ch, pad, hdr_h = 640, 426, 12, 80
    W, H = 3 * cw + 4 * pad, hdr_h + 2 * (ch + 28) + 3 * pad
    canvas = Image.new("RGB", (W, H), (240, 242, 246))
    draw = ImageDraw.Draw(canvas)
    draw.rectangle([0, 0, W, hdr_h], fill=(20, 24, 30))
    draw.text((16, 10), f"991.1 BIW + 10 Chassis Assemblies Joint Interface Audit (Chassis-Chassis={len(chassis_overlaps)} | BIW-Chassis={len(biw_overlaps)} clashes)", fill=(255, 255, 255), font=FONT_B)
    lx = 16
    for aid, rgb in ASM_COLORS.items():
        short = aid.replace("pm991-", "")
        col255 = tuple(int(c * 255) for c in rgb)
        draw.rectangle([lx, 44, lx + 14, 58], fill=col255, outline=(255, 255, 255))
        draw.text((lx + 19, 44), short, fill=(230, 235, 242), font=FONT)
        lx += 24 + len(short) * 8 + 12

    titles = [
        ("v1_full_side",  "1. Full-Car LEFT SIDE (BIW X-Ray + 10 Chassis Assemblies)"),
        ("v2_full_top",   "2. Full-Car TOP PLAN (Check Strut Towers, Frame Rails, Tunnel & Engine Bay)"),
        ("v3_rear_34",    "3. Rear 3/4 ELEVATED (Rear Frame Rails vs Engine/Intake/Exhaust/Rear Susp)"),
        ("v4_front_34",   "4. Front 3/4 ELEVATED (Front Frame Rails & Towers vs Cooling/Front Susp/Fuel/Brakes/EVAP)"),
        ("v5_rear_side",  "5. Rear Bay CLOSE-UP SIDE (BIW Rear Towers/Rails/Crashbeam vs Rear Powertrain)"),
        ("v6_front_side", "6. Front Bay CLOSE-UP SIDE (BIW Front Towers/Firewall/Frunk vs Front Susp/Fuel/Cooling/Brakes)"),
    ]
    for idx, (nm, lbl) in enumerate(titles):
        r, c = divmod(idx, 3)
        x0, y0 = pad + c * (cw + pad), hdr_h + pad + r * (ch + 28 + pad)
        im = Image.open(tmp / f"{nm}.png").convert("RGB")
        im.thumbnail((cw, ch), Image.Resampling.LANCZOS)
        canvas.paste(im, (x0, y0))
        im.close()
        draw.rectangle([x0, y0 + ch, x0 + cw, y0 + ch + 26], fill=(30, 34, 42))
        draw.text((x0 + 8, y0 + ch + 5), lbl[:88], fill=(240, 244, 250), font=FONT)

    out_p = OUT_DIR / out_jpg_name
    canvas.save(out_p, quality=93)
    print("SAVED_BIW_AUDIT_SHEET", out_p)


if __name__ == "__main__":
    main()
