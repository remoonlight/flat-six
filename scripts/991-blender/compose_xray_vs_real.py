from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

OUT = Path(r"C:\Users\Admin\Pictures\991_chassis_stage3_models\00_FULL_CAR_XRAY_VS_REAL_991_PHOTOS.jpg")
XRAY = Path(r"C:\Users\Admin\Pictures\991_chassis_stage3_models\00_FULL_991_CHASSIS_XRAY_11of11_WITH_BIW.png")
UC = Path(r"C:\Users\Admin\Pictures\991_chassis_raw_refs\00_full_car_undercarriage_verify")

# Crop the 4 quadrants from our 11/11 FlatSix X-Ray image
xr = Image.open(XRAY).convert("RGB")
w, h = xr.size
hdr_crop = 56
mx, my = w // 2, hdr_crop + (h - hdr_crop) // 2
q_rear34 = xr.crop((0, hdr_crop, mx, my))
q_front34 = xr.crop((mx, hdr_crop, w, my))
q_side = xr.crop((0, my, mx, h))
q_bottom = xr.crop((mx, my, w, h))

pairs = [
    ("1. REAR 3/4 POWERTRAIN & TRUE-QUAD EXHAUST",
     q_rear34, "FlatSix 11/11 X-Ray (BIW + MA1.03 + PDK + v7 Non-PSE Quad Exhaust)",
     Image.open(UC / "04_rear_undercarriage/vivid_991s_quad_undercar.jpg").convert("RGB"),
     "Real 991.1 Carrera S Non-PSE True-Quad (Single Center Drum + Y-Split Quad Tips)"),
    ("2. FRONT BAY — RADIATORS, CRASH BEAM & MACPHERSON",
     q_front34, "FlatSix 11/11 X-Ray (Front Radiators + Crash Beam + MacPherson + 64L Tank)",
     Image.open(UC / "02_front_bumper_off/rennlist_front_off_34.jpg").convert("RGB"),
     "Real 991.1 Front Bumper Removed (Side Radiators + Alu Crash Beam + Frunk)"),
    ("3. REAR UNDERCARRIAGE — HEADERS, CATS (LEVEL W/ SUMP), CENTER & SIDE MUFFLERS",
     Image.open(r"C:\Users\Admin\Pictures\991_chassis_stage3_models\_front_rear_verify\rear_bottom_up.png").convert("RGB").transpose(Image.Transpose.ROTATE_180),
     "FlatSix 2K PBR Bottom-Up (MA1.03 Sump + Level Cats + Single Center + Side + Y-Quad)",
     Image.open(UC / "04_rear_undercarriage/bat_undercar_01_full.jpg").convert("RGB"),
     "Real 991.1 Undercarriage Lift Shot (Headers -> Level Cats -> Center -> Side -> Tips)"),
    ("4. FULL-LENGTH FLOORPAN & WHEELBASE PACKAGING (2.451 m)",
     q_bottom, "FlatSix 11/11 Bottom X-Ray (Front Subframe -> Tunnel Lines -> Rear 5-Link/PDK)",
     Image.open(UC / "03_mid_and_full_underbody/bat_2014_full_length.jpg").convert("RGB"),
     "Real 2014 991.1 Carrera S Full-Length Undercarriage (Front-to-Rear Proportion)"),
]

cw, ch, pad, cap_h, hdr_h, sec_h = 840, 480, 14, 28, 56, 30
W = 2 * cw + 3 * pad
H = hdr_h + pad + len(pairs) * (sec_h + ch + cap_h + pad)
canvas = Image.new("RGB", (W, H), (238, 242, 247))
dr = ImageDraw.Draw(canvas)
try:
    fh = ImageFont.truetype("C:/Windows/Fonts/arialbd.ttf", 22)
    fs = ImageFont.truetype("C:/Windows/Fonts/arialbd.ttf", 15)
    fc = ImageFont.truetype("C:/Windows/Fonts/arial.ttf", 13)
except Exception:
    fh = fs = fc = ImageFont.load_default()

dr.rectangle([0, 0, W, hdr_h], fill=(18, 24, 34))
dr.text((18, 15), "2012/2013 Porsche 911 Carrera S (991.1) — FlatSix 11/11 Full-Car X-Ray vs Real OEM Undercarriage Verification", fill=(255,255,255), font=fh)

def paste_fit(dst, im, x0, y0, w, h):
    c = im.copy()
    c.thumbnail((w - 8, h - 8), Image.Resampling.LANCZOS)
    dst.paste(c, (x0 + (w - c.width) // 2, y0 + (h - c.height) // 2))

y = hdr_h + pad
for st, im_l, cap_l, im_r, cap_r in pairs:
    dr.rectangle([pad, y, W - pad, y + sec_h - 4], fill=(40, 54, 74))
    dr.text((pad + 12, y + 6), st, fill=(245, 248, 252), font=fs)
    y += sec_h
    for col, (im, cap, bg) in enumerate([(im_l, cap_l, (232, 244, 236)), (im_r, cap_r, (234, 241, 250))]):
        x0 = pad + col * (cw + pad)
        dr.rectangle([x0, y, x0 + cw, y + ch + cap_h], fill=(255, 255, 255), outline=(185, 195, 208), width=2)
        paste_fit(canvas, im, x0, y, cw, ch)
        dr.rectangle([x0 + 1, y + ch, x0 + cw - 1, y + ch + cap_h - 1], fill=bg)
        dr.text((x0 + 10, y + ch + 6), cap, fill=(20, 26, 36), font=fc)
    y += ch + cap_h + pad

canvas.save(OUT, quality=93)
print("SAVED_XRAY_VS_REAL", OUT)

