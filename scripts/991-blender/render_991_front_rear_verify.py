# -*- coding: utf-8 -*-
"""Render matched 2K-PBR Front-Bay & Rear-Undercarriage verification views against real 991.1 HD photos."""
import math
from pathlib import Path
import bpy
from mathutils import Vector
from PIL import Image, ImageDraw, ImageFont

GLB_DIR = Path(__file__).resolve().parents[2] / ".local" / "garage-models" / "991"
OUT_DIR = Path(r"C:\Users\Admin\Pictures\991_chassis_stage3_models\_front_rear_verify")
UC = Path(r"C:\Users\Admin\Pictures\991_chassis_raw_refs\00_full_car_undercarriage_verify")
OUT_FRONT = Path(r"C:\Users\Admin\Pictures\991_chassis_stage3_models\00_FRONT_BAY_COOLING_VS_REAL_991.jpg")
OUT_DIR.mkdir(parents=True, exist_ok=True)


def cp(x, y_up, z_fwd):
    return Vector((x, -z_fwd, y_up))


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.render.engine = "CYCLES"
    sc.cycles.device = "GPU"
    prefs = bpy.context.preferences.addons["cycles"].preferences
    prefs.compute_device_type = "OPTIX"
    prefs.get_devices()
    for d in prefs.devices:
        d.use = (d.type == "OPTIX")
    sc.cycles.samples = 48
    sc.cycles.use_denoising = True
    sc.cycles.denoiser = "OPTIX"
    sc.render.resolution_x = 1200
    sc.render.resolution_y = 800
    sc.render.image_settings.file_format = "PNG"
    sc.view_settings.view_transform = "AgX"

    # Bright studio world + soft key/fill/rim area lights
    w = bpy.data.worlds.new("Studio")
    sc.world = w
    w.use_nodes = True
    bg = w.node_tree.nodes.get("Background")
    if bg:
        bg.inputs[0].default_value = (0.92, 0.94, 0.96, 1.0)
        bg.inputs[1].default_value = 0.75

    def add_light(name, pos_c, tgt_c, energy, size=2.2):
        ld = bpy.data.lights.new(name, type="AREA")
        ld.energy = energy
        ld.size = size
        lo = bpy.data.objects.new(name, ld)
        sc.collection.objects.link(lo)
        lo.location = cp(*pos_c)
        lo.rotation_euler = (cp(*tgt_c) - lo.location).to_track_quat("-Z", "Y").to_euler()

    add_light("KeyF", (2.4, 2.2, 3.4), (0.0, 0.35, 1.55), 320, 2.5)
    add_light("FillF", (-2.6, 1.5, 3.0), (0.0, 0.35, 1.55), 180, 2.8)
    add_light("BotR", (0.5, -1.8, -2.0), (0.0, 0.25, -1.75), 360, 2.5)
    add_light("BotR2", (-1.5, -1.4, -1.2), (0.0, 0.25, -1.65), 200, 2.5)

    for fn in [
        "biw-991.glb",
        "cooling-991.glb",
        "suspension-991.glb",
        "fuel-991.glb",
        "engine-991.glb",
        "driveline-991.glb",
        "exhaust-991.glb",
        "oil-cooling-991.glb",
        "intake-991.glb",
    ]:
        bpy.ops.import_scene.gltf(filepath=str(GLB_DIR / fn))

    # Give BIW a clean semi-matte stamped aluminum finish so it reads like real bare aluminum BIW!
    for o in bpy.data.objects:
        if o.type == "MESH" and o.name.startswith("BIW991__"):
            m = bpy.data.materials.new(f"BIW_Alu_{o.name}")
            m.use_nodes = True
            bsdf = m.node_tree.nodes.get("Principled BSDF")
            bsdf.inputs["Base Color"].default_value = (0.74, 0.77, 0.80, 1.0)
            bsdf.inputs["Metallic"].default_value = 0.65
            bsdf.inputs["Roughness"].default_value = 0.38
            o.data.materials.clear()
            o.data.materials.append(m)

    cam_d = bpy.data.cameras.new("Cam")
    cam = bpy.data.objects.new("Cam", cam_d)
    sc.collection.objects.link(cam)
    sc.camera = cam

    def snap(fname, pos_c, tgt_c, lens=42.0, up_axis="Y"):
        cam_d.lens = lens
        cam.location = cp(*pos_c)
        cam.rotation_euler = (cp(*tgt_c) - cam.location).to_track_quat("-Z", up_axis).to_euler()
        sc.render.filepath = str(OUT_DIR / fname)
        bpy.ops.render.render(write_still=True)

    # 1. Front 3/4 Bumper-Removed (matching rennlist_front_off_34.jpg)
    snap("front_bay_34.png", (1.62, 0.78, 2.95), (0.12, 0.36, 1.55), lens=44.0)
    # 2. Front Head-On Bumper-Removed (matching pelican_front_off_full.jpg)
    snap("front_bay_full.png", (0.0, 0.56, 3.35), (0.0, 0.36, 1.65), lens=46.0)
    # 3. Rear Bottom-Up Undercarriage (matching bat_undercar_01_full.jpg, nose up on image!)
    cam_d.lens = 38.0
    cam.location = cp(0.0, -1.68, -2.05)
    # Look straight up-forward from rear undercarriage with +Z_car (front of car) pointing UP on image!
    d_vec = (cp(0.0, 0.25, -1.68) - cam.location).normalized()
    # Build explicit camera basis: -Z_cam = d_vec, +Y_cam = forward (+Z_car = (0,-1,0) in Blender)
    z_cam = -d_vec
    up_hint = Vector((0.0, -1.0, 0.0))
    x_cam = up_hint.cross(z_cam).normalized()
    y_cam = z_cam.cross(x_cam).normalized()
    from mathutils import Matrix
    rot = Matrix((
        (x_cam.x, y_cam.x, z_cam.x, 0.0),
        (x_cam.y, y_cam.y, z_cam.y, 0.0),
        (x_cam.z, y_cam.z, z_cam.z, 0.0),
        (0.0, 0.0, 0.0, 1.0),
    ))
    cam.rotation_euler = rot.to_euler()
    sc.render.filepath = str(OUT_DIR / "rear_bottom_up.png")
    bpy.ops.render.render(write_still=True)

    # Compose dedicated Front Bay 2-row comparison sheet (3D Cycles 2K PBR vs Real 991.1 Front Bumper-Off!)
    rows = [
        ("1. FRONT 3/4 BUMPER-OFF — SIDE RADIATOR + CONDENSER + ALUMINUM CRASH BEAM",
         Image.open(OUT_DIR / "front_bay_34.png").convert("RGB"),
         "FlatSix 991.1 Blender 2K PBR (Outboard Radiator + Condenser + Fan + BIW Rail)",
         Image.open(UC / "02_front_bumper_off/rennlist_front_off_34.jpg").convert("RGB"),
         "Real 991.1 Front Bumper Removed (Outboard Radiator Core + AC Lines + Crash Beam)"),
        ("2. FRONT HEAD-ON — TWIN OUTBOARD SIDE RADIATORS ONLY (NO 3RD CENTER RADIATOR)",
         Image.open(OUT_DIR / "front_bay_full.png").convert("RGB"),
         "FlatSix 991.1 Non-X51 Cooling (Twin Side Radiators + Open Flat Frunk Center Wall)",
         Image.open(UC / "02_front_bumper_off/pelican_front_off_full.jpg").convert("RGB"),
         "Real 991.1 Carrera S Front Bumper Removed (Twin Side Radiators + Open Frunk Wall)"),
    ]
    cw, ch, pad, cap_h, hdr_h, sec_h = 840, 520, 14, 28, 54, 30
    W = 2 * cw + 3 * pad
    H = hdr_h + pad + len(rows) * (sec_h + ch + cap_h + pad)
    canvas = Image.new("RGB", (W, H), (238, 242, 247))
    dr = ImageDraw.Draw(canvas)
    try:
        fh = ImageFont.truetype("C:/Windows/Fonts/arialbd.ttf", 21)
        fs = ImageFont.truetype("C:/Windows/Fonts/arialbd.ttf", 14)
        fc = ImageFont.truetype("C:/Windows/Fonts/arial.ttf", 13)
    except Exception:
        fh = fs = fc = ImageFont.load_default()
    dr.rectangle([0, 0, W, hdr_h], fill=(18, 24, 34))
    dr.text((18, 15), "991.1 Carrera S Front Cooling Bay — New 1:1 Twin Side Radiators (2K PBR) vs Real OEM Front Bumper-Off Photos", fill=(255, 255, 255), font=fh)
    y = hdr_h + pad
    for st, il, cl, ir, cr in rows:
        dr.rectangle([pad, y, W - pad, y + sec_h - 4], fill=(40, 54, 74))
        dr.text((pad + 12, y + 6), st, fill=(245, 248, 252), font=fs)
        y += sec_h
        for col, (im, cap, bg_c) in enumerate([(il, cl, (232, 244, 236)), (ir, cr, (234, 241, 250))]):
            x0 = pad + col * (cw + pad)
            dr.rectangle([x0, y, x0 + cw, y + ch + cap_h], fill=(255, 255, 255), outline=(185, 195, 208), width=2)
            c = im.copy()
            c.thumbnail((cw - 8, ch - 8), Image.Resampling.LANCZOS)
            canvas.paste(c, (x0 + (cw - c.width) // 2, y + (ch - c.height) // 2))
            dr.rectangle([x0 + 1, y + ch, x0 + cw - 1, y + ch + cap_h - 1], fill=bg_c)
            dr.text((x0 + 10, y + ch + 6), cap, fill=(20, 26, 36), font=fc)
        y += ch + cap_h + pad
    canvas.save(OUT_FRONT, quality=93)
    print("SAVED_FRONT_BAY_VS_REAL", OUT_FRONT)


if __name__ == "__main__":
    main()
