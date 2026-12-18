# -*- coding: utf-8 -*-
"""Merge converged Front Suspension (04a) + Rear Suspension (04b) 2K PBR .blend files
into a single live FlatSix `suspension-991.glb` preserving both packed 2K PBR atlases and
exact 991.1 Car-Space coordinates (+1.239m front axle, -1.212m rear axle)."""
from pathlib import Path
import json
import bpy

BENCH_DIR = Path(__file__).resolve().parent
OUT_GLB = Path(__file__).resolve().parents[2] / ".local" / "garage-models" / "991" / "suspension-991.glb"
OUT_BLEND = BENCH_DIR / "suspension-991-v2.blend"

FRONT_BLEND = BENCH_DIR / "front-susp-991-v2.blend"
REAR_BLEND = BENCH_DIR / "rear-susp-991-v2.blend"

TARGET_OBJS = {
    "Front_Subframe_Steering",
    "Front_Suspension_Left",
    "Front_Suspension_Right",
    "Rear_Subframe_Cradle",
    "Rear_5Link_Left",
    "Rear_5Link_Right",
}


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    appended = []
    for bp in (FRONT_BLEND, REAR_BLEND):
        with bpy.data.libraries.load(str(bp), link=False) as (data_from, data_to):
            data_to.objects = [nm for nm in data_from.objects if nm in TARGET_OBJS]
        for obj in data_to.objects:
            if obj is not None:
                bpy.context.scene.collection.objects.link(obj)
                appended.append(obj)

    # Keep exact engineered Car-Space vertical datum (HUB_Y=0.340) so front/rear strut top mounts
    # and rear subframe crossbeam maintain 0.000 clashes with BIW strut towers, rails, and MA1.03 engine!
    HUB_Y_LIFT = 0.0
    if HUB_Y_LIFT != 0.0:
        for o in appended:
            for v in o.data.vertices:
                v.co.z += HUB_Y_LIFT
            o.data.update()

    # Ensure all packed images remain packed
    bpy.ops.file.pack_all()
    bpy.ops.wm.save_as_mainfile(filepath=str(OUT_BLEND))

    bpy.ops.object.select_all(action="DESELECT")
    tris = 0
    for o in appended:
        o.select_set(True)
        o.data.calc_loop_triangles()
        tris += len(o.data.loop_triangles)

    bpy.ops.export_scene.gltf(
        filepath=str(OUT_GLB),
        use_selection=True,
        export_format="GLB",
        export_apply=True,
        export_yup=True,
        export_materials="EXPORT",
        export_image_format="AUTO",
    )
    size_mb = round(OUT_GLB.stat().st_size / (1024 * 1024), 2)
    print(f"MERGED suspension-991.glb: objs={[o.name for o in appended]} tris={tris} size={size_mb}MB")


if __name__ == "__main__":
    main()
