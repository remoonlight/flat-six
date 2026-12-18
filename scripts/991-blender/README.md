# 991.1 Carrera S Procedural Blender 4.3 Asset Pipeline

Reproducible 1:1 Car-Space (`+X` Left, `+Y` Up, `+Z` Front, metres) Blender 4.3 procedural builders, 2K OptiX PBR bakers, BVH clearance auditors, and verification renderers for the **2012/2013 Porsche 911 Carrera S (991.1 Coupe, 3.8L MA1.03, 7DT45 PDK, RWD, Iron Brakes, Non-PSE True-Quad Exhaust, Non-X51 Twin Side Radiators)**.

## Outputs (`.local/garage-models/991/`)
| Assembly ID | Output GLB | Builder Script | Sub-Parts |
| :--- | :--- | :--- | :---: |
| `pm991-biw` | `biw-991.glb` | `../build_biw_991.py` | 10 |
| `pm991-engine` | `engine-991.glb` | `build_991_engine_v2.py` | 5 |
| `pm991-driveline` | `driveline-991.glb` | `build_991_driveline_v2.py` | 4 |
| `pm991-suspension` | `suspension-991.glb` | `build_991_front_susp_v2.py` + `build_991_rear_susp_v2.py` + `merge_suspension_v2.py` | 6 |
| `pm991-intake` | `intake-991.glb` | `build_991_intake_v2.py` | 4 |
| `pm991-exhaust` | `exhaust-991.glb` | `build_991_exhaust_nonpse_v7.py` | 7 |
| `pm991-fuel` | `fuel-991.glb` | `build_991_fuel_v2.py` | 3 |
| `pm991-cooling` | `cooling-991.glb` | `build_991_cooling_v1.py` | 3 |
| `pm991-oil-cooling` | `oil-cooling-991.glb` | `build_991_oil_cooling_v2.py` | 3 |

Shared 991/981 front-platform assemblies (`pm991-evap`, `pm991-brakes`, 10 sub-parts total) reuse `.local/petka-models/201-020.glb` and `604-000.glb`. All **55/55** X-Ray sub-parts are mapped to Porsche PETKA OEM part numbers in `data/seed/xray/parts-991-subparts.json`.

## Common Commands
```powershell
# Rebuild & 2K PBR bake a single assembly (example: cooling or non-PSE quad exhaust)
blender -b --factory-startup --python scripts/991-blender/build_991_cooling_v1.py -- bake
blender -b --factory-startup --python scripts/991-blender/build_991_exhaust_nonpse_v7.py -- bake

# Rebuild BIW from data/seed/xray/biw-datums-991.json
blender -b --factory-startup --python scripts/build_biw_991.py -- --mode build

# Full 11-assembly BVH clash audit (target: chassis_vs_chassis=0, biw_vs_chassis=0)
blender -b --factory-startup --python scripts/991-blender/audit_991_biw_plus_chassis.py -- --no-render

# Render live Three.js 11/11 X-Ray 4-view verification sheet
node scripts/991-blender/render_991_full_xray.mjs
```

## Local-Only Work Archive
Source `.blend` files (10 packed 2K PBR files), baked 2K texture atlases, session comparison reports, and rendered verification sheets (`00_BIW_PLUS_10_CHASSIS_AUDIT_AFTER.jpg`, `00_FULL_991_CHASSIS_XRAY_11of11_WITH_BIW.png`, `00_FRONT_BAY_COOLING_VS_REAL_991.jpg`, `00_FULL_CAR_XRAY_VS_REAL_991_PHOTOS.jpg`) are archived locally under `.local/991-blender-work/` (git-excluded via `.git/info/exclude`) to match upstream `porsche981` Git hygiene.
