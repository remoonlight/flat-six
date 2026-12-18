# -*- coding: utf-8 -*-
"""Shared Stage 3 7-Worker Swarm helper library for Porsche 991.1 Carrera S Blender 4.3 ref-modeling.

Provides:
- Exact shared 991.1 Car-Space mating anchors across all 10 FlatSix assemblies (zero interference!)
- Atomic process-safe RTX 5090 GPU lockfile (`gpu_lock`) for 2K OptiX PBR baking & Cycles AgX renders
- Standard 7-view car-space `build_7view_fit_specs(refs_dir)` for `refmodel_toolkit.fit_views`
- Live progress sheet & final 7-view Ref-vs-Cycles2K comparison board composers into
  `C:\\Users\\Admin\\Pictures\\991_chassis_stage3_models\\<slug>\\`
"""
import contextlib
import json
import math
import os
import sys
import time
from pathlib import Path

import bpy
from PIL import Image, ImageDraw, ImageFont

BENCH_DIR = Path(__file__).resolve().parent
STAGE2_ROOT = Path(r"C:\Users\Admin\Pictures\991_chassis_stage2_7views")
STAGE3_ROOT = Path(r"C:\Users\Admin\Pictures\991_chassis_stage3_models")
FLAT_SIX_991_DIR = Path(__file__).resolve().parents[2] / ".local" / "garage-models" / "991"
GPU_LOCK_FILE = BENCH_DIR / "_rtx5090_gpu.lock"

STAGE3_ROOT.mkdir(parents=True, exist_ok=True)
FLAT_SIX_991_DIR.mkdir(parents=True, exist_ok=True)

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
    MAT_HDPE_TANK,
    MAT_RUBBER,
    MAT_SPRING_RED,
    MAT_STAINLESS,
    MAT_YELLOW_CAP,
    TAU,
    V,
    _bake_atlas,
    _configure_cycles,
    add_bellows_c,
    add_bolt_c,
    add_coil_spring,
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
    box_normal,
    catmull,
    cube_grid_bm,
    fillet,
    fit_views,
    frame_matrix,
    gather_verts,
    lathe_bm,
    load_fitted_views,
    perp,
    render_view,
    rounded_box_bm,
    setup_cycles,
    setup_stage,
    sph,
    sweep_bm,
)

# =============================================================================
# MASTER 991.1 CARRERA S CAR-SPACE MATING COORDINATES (metres, +X=Left, +Y=Up, +Z=Front)
# =============================================================================
FRONT_AXLE_Z = 1.239       # Front wheel axle centerline (wheelbase = 2.451 m)
REAR_AXLE_Z = -1.212       # Rear wheel axle centerline
HUB_Y = 0.340              # Front & rear wheel hub centerline height
HALF_TRACK = 0.770         # Outer wheel track half-width (upright hub outer face ~ 0.750)

# Powertrain longitudinal & vertical spine (synced to BIW WM 5X00IN engine_mount_L/R Z=-1.800 & real 118mm 9A1 bore pitch)
ENG_Z0 = -1.352            # Engine front bellhousing face == PDK rear bellhousing face (134mm behind rear axle -1.212!)
ENG_ZC = -1.580            # MA1.03 crankcase center
ENG_Z1 = -1.782            # MA1.03 rear timing cover face
ENG_YC = 0.360             # Crankshaft & PDK input centerline height (lifted +0.026 -> 0.386/0.388 coaxial with PDK)
CYL_ZS = [-1.698, -1.580, -1.462]  # 3 cylinder centers per bank (exact Porsche 118 mm bore pitch)

# Engine <-> Intake mating interface (top of cylinder heads)
INTAKE_PORT_Y = 0.486
INTAKE_PORT_X = 0.210
PLENUM_Y = 0.675

# Engine <-> Exhaust v6 mating interface (bottom of cylinder heads — BARE flush ports!)
EXHAUST_PORT_Y = 0.252
EXHAUST_PORT_X = 0.200

# PDK Transaxle anchors
PDK_Z_REAR = ENG_Z0        # -1.352 (mates flush to engine bellhousing)
PDK_Z_FRONT = -0.665       # Tapered closed RWD front nose cone & front mount bracket
PDK_DIFF_Z = REAR_AXLE_Z   # -1.212 (CV axle centerline)
PDK_COOLER_PORT = (0.165, 0.355, -1.045)  # Left-side PDK oil cooler ports (+X = Car Left)

# Engine Oil Console anchor (seated atop crankcase spine, BELOW intake distributor Y=0.675)
OIL_CONSOLE_BASE_Y = 0.488
OIL_CONSOLE_Z = -1.520

# Front Fuel Tank anchor (behind front subframe crossbeam, ahead of cabin firewall)
FUEL_TANK_Z = 0.760
FUEL_TANK_Y = 0.385


@contextlib.contextmanager
def gpu_lock(poll_sec: float = 1.5, stale_sec: float = 900.0):
    """Cross-process exclusive lock for heavy RTX 5090 OptiX baking & high-sample Cycles renders."""
    acquired = False
    while not acquired:
        try:
            fd = os.open(str(GPU_LOCK_FILE), os.O_CREAT | os.O_EXCL | os.O_WRONLY)
            os.write(fd, f"{os.getpid()} {time.time()}\n".encode())
            os.close(fd)
            acquired = True
        except FileExistsError:
            try:
                if time.time() - GPU_LOCK_FILE.stat().st_mtime > stale_sec:
                    GPU_LOCK_FILE.unlink(missing_ok=True)
                    continue
            except Exception:
                pass
            time.sleep(poll_sec)
    try:
        yield
    finally:
        try:
            GPU_LOCK_FILE.unlink(missing_ok=True)
        except Exception:
            pass


def build_7view_fit_specs(refs_dir: Path, hero_az_grid=None, hero_el_grid=(18, 28, 36)):
    """Standard 7-view fit specs for Car-Space meshes authored via `cp(x, y_up, z_fwd) -> Blender (x, -z_fwd, y_up)`.
    - `01_ref_rear.png`   -> camera at +Y_b (rear of car)  -> az ~ 180
    - `02_ref_front.png`  -> camera at -Y_b (front of car) -> az ~ 0
    - `03_ref_left.png`   -> camera at +X_b (car left)     -> az ~ -90
    - `04_ref_right.png`  -> camera at -X_b (car right)    -> az ~ +90
    - `05_ref_top.png`    -> camera at +Z_b (top down)     -> el ~ +90, roll auto (0/90/180/270)
    - `06_ref_bottom.png` -> camera at -Z_b (bottom up)    -> el ~ -90, roll auto (0/90/180/270)
    - `00_ref_45deg_hero.png` -> oblique 3/4 view          -> wide az search on Round 1, fast local refine later
    """
    if hero_az_grid is None:
        hero_az_grid = list(range(-180, 180, 20))
    return {
        "rear":   dict(ref=str(refs_dir / "01_ref_rear.png"),   az=(174, 180, 186), el=(-4, 0, 4),   lens=(90, 140), roll=(0,), res=(320, 240)),
        "front":  dict(ref=str(refs_dir / "02_ref_front.png"),  az=(-6, 0, 6),      el=(-4, 0, 4),   lens=(90, 140), roll=(0,), res=(320, 240)),
        "left":   dict(ref=str(refs_dir / "03_ref_left.png"),   az=(-96, -90, -84), el=(-4, 0, 4),   lens=(90, 140), roll=(0,), res=(320, 240)),
        "right":  dict(ref=str(refs_dir / "04_ref_right.png"),  az=(84, 90, 96),    el=(-4, 0, 4),   lens=(90, 140), roll=(0,), res=(320, 240)),
        "top":    dict(ref=str(refs_dir / "05_ref_top.png"),    az=(0,),            el=(88, 90),     lens=(90, 140), roll=(0, 90, 180, 270), res=(320, 280)),
        "bottom": dict(ref=str(refs_dir / "06_ref_bottom.png"), az=(0,),            el=(-90, -88),   lens=(90, 140), roll=(0, 90, 180, 270), res=(320, 280)),
        "hero":   dict(ref=str(refs_dir / "00_ref_45deg_hero.png"), az=hero_az_grid, el=hero_el_grid, lens=(45, 65, 95), roll=(0,), res=(320, 240)),
    }


def _fonts():
    try:
        return (
            ImageFont.truetype("C:/Windows/Fonts/arial.ttf", 14),
            ImageFont.truetype("C:/Windows/Fonts/arialbd.ttf", 16),
            ImageFont.truetype("C:/Windows/Fonts/arialbd.ttf", 22),
        )
    except Exception:
        f = ImageFont.load_default()
        return f, f, f


def compose_round_sheet(slug: str, round_tag: str, round_dir: Path, out_jpg: Path):
    """Compose a live 7-view Silhouette (top row) + Internal Edge (bottom row) progress board."""
    fp = round_dir / "camera_fit.json"
    if not fp.exists():
        return
    data = json.loads(fp.read_text(encoding="utf-8"))
    summ = data.get("_summary", {})
    font, font_b, font_h = _fonts()

    order = ["hero", "rear", "front", "left", "right", "top", "bottom"]
    cw, ch = 320, 200
    pad, hdr_h = 10, 52
    W = len(order) * cw + (len(order) + 1) * pad
    H = hdr_h + 2 * (ch + 28) + 3 * pad
    canvas = Image.new("RGB", (W, H), (24, 27, 32))
    draw = ImageDraw.Draw(canvas)
    title = (
        f"{slug} | {round_tag}  —  mean_iou={summ.get('mean_iou', 0):.4f}  "
        f"min_iou={summ.get('min_iou', 0):.4f} ({summ.get('worst_view', '-')})  "
        f"edge_f1={summ.get('mean_edge_f1', 0):.4f}  inner_f1={summ.get('mean_inner_edge_f1', 0):.4f}"
    )
    draw.text((14, 14), title, fill=(255, 255, 255), font=font_h)

    for c, vn in enumerate(order):
        rec = data.get(vn, {})
        x0 = pad + c * (cw + pad)
        for row_idx, (prefix, lbl) in enumerate([
            ("fit", f"{vn.upper()} IoU={rec.get('iou', 0):.3f} (az={rec.get('az', 0)}, el={rec.get('el', 0)})"),
            ("edge", f"EDGE F1={rec.get('edge_f1', 0):.3f} | INNER={rec.get('inner_edge_f1', 0):.3f}"),
        ]):
            y0 = hdr_h + pad + row_idx * (ch + 28 + pad)
            draw.rectangle([x0, y0, x0 + cw, y0 + ch + 26], fill=(255, 255, 255), outline=(90, 96, 108))
            p = round_dir / f"{prefix}_{vn}.png"
            if p.exists():
                im = Image.open(p).convert("RGB")
                im.thumbnail((cw - 6, ch - 4), Image.Resampling.LANCZOS)
                canvas.paste(im, (x0 + (cw - im.width) // 2, y0 + 2 + (ch - 4 - im.height) // 2))
                im.close()
            draw.rectangle([x0 + 1, y0 + ch, x0 + cw - 1, y0 + ch + 25], fill=(34, 38, 46))
            draw.text((x0 + 6, y0 + ch + 5), lbl[:38], fill=(230, 235, 245), font=font)

    canvas.save(out_jpg, quality=92)
    print("PROGRESS_SHEET", out_jpg)


def compose_final_studio_sheet(slug: str, refs_dir: Path, studio_dir: Path, fit_json: Path, out_jpg: Path):
    """Compose final 7-view OEM Reference (top) vs Cycles AgX 2K PBR Model (bottom) comparison sheet."""
    data = json.loads(fit_json.read_text(encoding="utf-8")) if fit_json.exists() else {}
    summ = data.get("_summary", {})
    font, font_b, font_h = _fonts()

    pairs = [
        ("hero",   "00_ref_45deg_hero.png", "HERO 45°"),
        ("rear",   "01_ref_rear.png",       "REAR"),
        ("front",  "02_ref_front.png",      "FRONT"),
        ("left",   "03_ref_left.png",       "LEFT"),
        ("right",  "04_ref_right.png",      "RIGHT"),
        ("top",    "05_ref_top.png",        "TOP"),
        ("bottom", "06_ref_bottom.png",     "BOTTOM"),
    ]
    cw, ch = 360, 270
    pad, hdr_h = 10, 56
    W = len(pairs) * cw + (len(pairs) + 1) * pad
    H = hdr_h + 2 * (ch + 28) + 3 * pad
    canvas = Image.new("RGB", (W, H), (242, 244, 248))
    draw = ImageDraw.Draw(canvas)
    draw.rectangle([0, 0, W, hdr_h], fill=(20, 24, 30))
    title = (
        f"FINAL {slug} — OEM 7-View Reference (Top) vs Blender 4.3 2K PBR Cycles AgX (Bottom)  |  "
        f"mean_iou={summ.get('mean_iou', 0):.4f}  edge_f1={summ.get('mean_edge_f1', 0):.4f}  inner_f1={summ.get('mean_inner_edge_f1', 0):.4f}"
    )
    draw.text((16, 15), title, fill=(255, 255, 255), font=font_h)

    for c, (vn, ref_fn, lbl) in enumerate(pairs):
        rec = data.get(vn, {})
        x0 = pad + c * (cw + pad)
        for row_idx, (img_p, caption, bg_col) in enumerate([
            (refs_dir / ref_fn, f"REF {lbl}", (234, 241, 250)),
            (studio_dir / f"studio_{vn}.png", f"MODEL {lbl} | IoU={rec.get('iou', 0):.3f} EF1={rec.get('edge_f1', 0):.3f}", (232, 246, 236)),
        ]):
            y0 = hdr_h + pad + row_idx * (ch + 28 + pad)
            draw.rectangle([x0, y0, x0 + cw, y0 + ch + 26], fill=(255, 255, 255), outline=(195, 202, 212), width=2)
            if img_p.exists():
                im_raw = Image.open(img_p).convert("RGBA")
                bg_im = Image.new("RGBA", im_raw.size, (255, 255, 255, 255))
                im = Image.alpha_composite(bg_im, im_raw).convert("RGB")
                im_raw.close()
                im.thumbnail((cw - 10, ch - 8), Image.Resampling.LANCZOS)
                canvas.paste(im, (x0 + (cw - im.width) // 2, y0 + 4 + (ch - 8 - im.height) // 2))
                im.close()
            draw.rectangle([x0 + 1, y0 + ch, x0 + cw - 1, y0 + ch + 25], fill=bg_col)
            draw.text((x0 + 8, y0 + ch + 5), caption[:42], fill=(22, 26, 32), font=font)

    canvas.save(out_jpg, quality=93)
    print("FINAL_STUDIO_SHEET", out_jpg)


def bake_export_and_render_7views(
    slug: str,
    objs: list,
    proc_mats: list,
    refs_dir: Path,
    out_dir: Path,
    fit_dir: Path,
    export_glb_path: Path,
    export_blend_path: Path,
    bake_res: int = 2048,
    samples: int = 96,
    symmetry_axis=None,
    gap_tol: float = 0.008,
    extra_export_objs: list = None,
):
    """Run final audit_assembly, acquire GPU lock, bake 2K OptiX PBR atlas, export GLB + blend,
    render all 7 fitted Cycles AgX Studio views (with auto UnderFill on bottom view),
    and compose `00_FINAL_7view_Ref_vs_Cycles2K.jpg` into `out_dir`."""
    t0 = time.time()
    out_dir.mkdir(parents=True, exist_ok=True)
    studio_dir = out_dir / "final_studio_7views"
    studio_dir.mkdir(parents=True, exist_ok=True)
    tex_dir = BENCH_DIR / f"textures_{slug}_v2"

    all_objs = list(objs) + (list(extra_export_objs) if extra_export_objs else [])
    rep = audit_assembly(all_objs, out_dir=str(out_dir), gap_tol=gap_tol, symmetry_axis=symmetry_axis)

    fast_glb_only = os.environ.get("FAST_GLB_ONLY", "0") == "1"
    skip_studio = os.environ.get("SKIP_STUDIO_RENDER", "0") == "1"

    with gpu_lock():
        bake_sec = 0.0 if fast_glb_only else _bake_atlas(all_objs, proc_mats, f"{slug}_v2", tex_dir, res=bake_res)
        bpy.ops.wm.save_as_mainfile(filepath=str(export_blend_path))

        bpy.ops.object.select_all(action="DESELECT")
        for o in all_objs:
            o.select_set(True)
        bpy.ops.export_scene.gltf(
            filepath=str(export_glb_path),
            use_selection=True,
            export_format="GLB",
            export_apply=True,
            export_yup=True,
            export_materials="EXPORT",
            export_image_format="AUTO",
        )

        # Render 7 fitted studio views of the fitted core objects (`objs`) so they match the 7-view refs 1:1
        if not fast_glb_only and not skip_studio:
            if extra_export_objs:
                for o in extra_export_objs:
                    o.hide_render = True
            verts = gather_verts(objs)
            setup_cycles(samples, res=(960, 720))
            stage = setup_stage(float(verts[:, 2].min()), hdri_strength=0.68)
            views = load_fitted_views(str(fit_dir), {}, margin=0.05, add_missing=True)
            for vn, (d, kw) in views.items():
                render_view(stage, verts, d, str(studio_dir / f"studio_{vn}.png"), nogrid=True, **kw)
            if extra_export_objs:
                for o in extra_export_objs:
                    o.hide_render = False

    if not fast_glb_only and not skip_studio:
        compose_final_studio_sheet(
            slug,
            refs_dir,
            studio_dir,
            fit_dir / "camera_fit.json",
            out_dir / "00_FINAL_7view_Ref_vs_Cycles2K.jpg",
        )

    size_mb = round(export_glb_path.stat().st_size / (1024 * 1024), 2)
    fit_summary = {}
    if (fit_dir / "camera_fit.json").exists():
        fit_summary = json.loads((fit_dir / "camera_fit.json").read_text(encoding="utf-8")).get("_summary", {})

    meta = {
        "slug": slug,
        "out_glb": str(export_glb_path),
        "size_mb": size_mb,
        "bake_res": bake_res,
        "bake_sec": bake_sec,
        "elapsed_sec": round(time.time() - t0, 2),
        "sub_assemblies": [o.name for o in all_objs],
        "audit": {
            "passed": rep["passed"],
            "triangles": rep["triangles"],
            "floating_groups": len(rep["floating_groups"]),
            "inverted_normals": len(rep["inverted_normals"]),
            "non_manifold_edges": len(rep.get("non_manifold", [])),
        },
        "fit_summary": fit_summary,
    }
    (out_dir / "final_metrics.json").write_text(json.dumps(meta, indent=2), encoding="utf-8")
    print(f"DONE_STAGE3 {slug} glb={size_mb}MB tris={rep['triangles']} audit={rep['passed']} iou={fit_summary.get('mean_iou')} ef1={fit_summary.get('mean_edge_f1')} sec={meta['elapsed_sec']}")
    return meta
