"""Build the 981 front model index from PET 801-070, 802-000/001/002/020, 105-015/017, 813-020, 901-004, 904-020 and 905-000/002, not a runtime image library.

python3 scripts/build-exterior-epc.py --source .local/exterior981/references [--check]
Input: 19.07.2018 PET PDFs 981-boxster-PET.pdf, 981-spyder-PET.pdf and SportDesign ENU 32/14.
Only the exact document revisions below have been checked for column positions and plate numbering.
"""
import argparse
import csv
import hashlib
import json
from pathlib import Path
import re

import fitz

ROOT = Path(__file__).resolve().parents[1]
SEED = ROOT / "data/seed"
SOURCES = {
    "981SPY": ("981-spyder-PET.pdf", "601f8d57c3452c1b7868d311d8702bd965104083418c2e75b3aa66b729680263"),
    "981-13": ("981-boxster-PET.pdf", "5ec87fae5535696d84060458768ea1f7cedb3883050d2babb1c01448d403484f"),
}


def lines(page):
    rows = {}
    for x, y, _, _, word, *_ in page.get_text("words"):
        if 96 < y < 783:
            columns = rows.setdefault(round(y, 1), [""] * 6)
            column = sum(x >= edge for edge in (48, 160, 344, 440, 486))
            columns[column] += word + " "
    for y in sorted(rows):
        yield y, [value.strip() for value in rows[y]]


def entries(doc, sheet, lookup):
    rows = []
    current = None
    for page in range(sheet["page"] + 1, sheet["last"] + 1):
        for y, (pos, number, description, note, qty, pr) in lines(doc[page - 1]):
            if pos:
                current = None
                if not re.fullmatch(r"\(?\d+\)?", pos) or not number:
                    continue
                oem = number.replace(" ", ".")
                translated = lookup.get((pos.strip("()"), oem))
                current = dict(pos=pos, oem=oem, description=description, note=note, qty=qty,
                               pr=pr, page=page, y=round(y / doc[page - 1].rect.height * 100, 3),
                               zh=translated or "", finishes=[])
                rows.append(current)
            elif current and number and number.startswith(current["oem"].replace(".", " ") + " "):
                suffix = number.split()[-1]
                if re.fullmatch("[A-Z0-9]{3}", suffix) and suffix not in current["finishes"]:
                    current["finishes"].append(suffix)
            elif current and not number and not qty:
                if pr:
                    current["pr"] += pr
                if note and not re.search(r"\d{3} \d{3}|^\(", note):
                    current["note"] = (current["note"] + " " + note).strip()
    if not rows:
        raise ValueError(f"Unexpected table: {sheet}")
    return rows


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source", type=Path, default=ROOT / ".local/exterior981/references")
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    with (SEED / "petka/plaintext-archive/PETKA_Porsche_981_EPC.csv").open(encoding="utf-8-sig") as f:
        parts = [r for r in csv.DictReader(f) if r["record_type"] == "part"]

    with (SEED / "parts/catalog/981.csv").open(encoding="utf-8-sig") as f:
        prices = {r["sku"][4:]: float(r["oem_price"]) for r in csv.DictReader(f)
                  if r["sku"].startswith("981-") and r["currency"] == "EUR" and r["oem_price"]
                  and "teile.com" in r["notes"] and r["sku"][4:] == r["oem_number"].replace(".", "")}
    exact = json.loads((SEED / "parts/catalog/teile-oem-exact.json").read_text(encoding="utf8"))
    if exact["source"] != "teile.com" or exact["currency"] != "EUR":
        raise ValueError("Unexpected price source")
    prices.update({r["compact"]: r["price"] for r in exact["hits"] if r["price"] > 0})

    references = {
        "98163115103": ("98163115103", 173.04, 19092),
        "98163115203": ("98163115204", 173.04, 19094),
        "98163118700": ("98163118701", 272.63, 27016),
        "98163118800": ("98163118801", 274.66, 27012),
        "98163125100": ("98163125100", 83.62, 94492),
        "98163125200": ("98163125200", 84.26, 94491),
        "981575321001E0": ("981575321001E0", 46.52, 44708),
        "981575322001E0": ("981575322001E0", 46.52, 44710),
        "981575321041E0": ("981575321041E0", 61.12, 82466),
        "981575322041E0": ("981575322041E0", 61.12, 82464),
        "98157552100": ("98157552100", 25.23, 93863),
        "98157552200": ("98157552200", 24.03, 89221),
        "98150553500": ("98150553500", 14.33, 31688),
        "98150553600": ("98150553600", 14.33, 31690),
        "98150571901": ("992807891", 15.73, 7676),
        "98150573300": ("98150573300", 78.86, 63442),
        "98150573400": ("98150573400", 410.73, 63444),
        "98150557300": ("98150557300", 205.37, 63316),
        "98150557400": ("98150557400", 205.37, 63318),
        "98150562700": ("98150562700", 308.04, 221901),
        "98150562800": ("98150562800", 308.04, 222520),
        "981505529001E0": ("981505529001E0", 350.86, 106972),
        "981505530001E0": ("981505530001E0", 350.86, 220233),
        "981701051831E0": ("981701051831E0", 56.51, 220333),
        "981701051811E0": ("981701051811E0", 59.62, 220738),
        "981701051841E0": ("981701051841E0", 59.62, 220739),
        "991505567901E0": ("991505567901E0", 142.68, 24698),
        "99150571792": ("99150571792", 245.00, 46943),
        "991504489901E0": ("991504489901E0", 104.26, 24691),
        "991504487901E0": ("991504487911E0", 113.51, 38117),
        "98150501150": ("98150501172", 1183.56, 25645),
        "98150501151": ("98150501173", 1183.56, 25641),
        "98150570302G2X": ("98150570304G2X", 32.97, 86223),
        "98150552507G2X": ("98150552513G2X", 327.80, 24998),
        "98150552507OK1": ("98150552513OK1", 328.08, 26946),
        "98150552700G2X": ("98150552702G2X", 271.72, 73742),
        "98150552700OK1": ("98150552702OK1", 271.75, 49037),
        "98150552701G2X": ("98150552701G2X", 265.81, 198026),
        "98150565303OK1": ("98150565303OK1", 101.04, 187472),
        "98150565304G2X": ("98150565304G2X", 98.66, 198031),
        "98150565402OK1": ("98150565402OK1", 101.04, 140559),
        "98150565405G2X": ("98150565405G2X", 98.66, 198034),
        "1S0919275A": ("1S0919275D", 54.34, 25560),
        "981701051141E0": ("981701051141E0", 34.55, 89189),
        "981701051161E0": ("981701051161E0", 36.37, 187665),
        "981701051171E0": ("981701051171E0", 36.37, 187666),
        "981701051181E0": ("981701051181E0", 36.37, 187667),
        "981701051191E0": ("981701051191E0", 36.37, 187668),
        "981701051201E0": ("981701051201E0", 36.37, 198341),
        "981701051031E0": ("981701051031E0", 19.08, 187662),
        "981701051061E0": ("981701051061E0", 27.98, 156656),
        "99157311102": ("99157311106", 415.98, 22452),
        "99110613103": ("99110613103", 592.88, 33455),
        "99110613203": ("99110613203", 592.88, 19107),
        "99110613802": ("99110613802", 1016.82, 44733),
        "99162493902": ("99162493903", 414.31, 19105),
        "98750571900": ("992807891", 15.73, 7676),
        "99163125505": ("99163125507", 76.48, 23341),
        "99163125605": ("99163125607", 76.48, 60631),
        "99163125704": ("99163125706", 69.17, 43615),
        "99163125804": ("99163125805", 41.51, 43608),
        "99163115702": ("99163115703", 38.73, 60571),
        "99163115802": ("99163115803", 39.69, 60573),
        "90063101990": ("90063101990", 3.53, 84386),
        "99163115502": ("99163115503", 40.78, 106741),
        "99163115602": ("99163115603", 41.78, 106743),
        "99963113890": ("99963113890", 6.55, 18453),
        "99163133100": ("99163133100", 13.74, 18450),
        "99762816301": ("99762816301", 75.98, 23339),
        "99762826300": ("99762826300", 19.22, 86856),
        "98150501050": ("981505010A0", 1100.77, 25625),
        "98150501051": ("981505010A1", 1045.74, 25626),
        "98150501053": ("981505010A3", 825.59, 23626),
        "4H0919275A": ("1S0919275D", 135.85, 25814),
        "99160528501": ("99160528501", 20.55, 105321),
        "991605190011E0": ("991605190011E0", 26.36, 93686),
        "991605188001E0": ("991605188001E0", 27.70, 54944),
        "99110613702": ("99110613702", 545.46, 25920),
        "99110623701": ("99110623701", 51.46, 107043),
        "99110633701": ("99110633701", 36.25, 86675),
        "99110653701": ("99110653701", 9.70, 54610),
        "99110653802": ("99110653802", 9.22, 54615),
        "99110663802": ("99110663802", 176.11, 88721),
        "99110663901": ("99110663901", 118.60, 95048),
        "981505569001E0": ("981505569001E0", 63.61, 23967),
        "981505569011E0": ("981505569011E0", 100.71, 89678),
        "981505569021E0": ("981505569021E0", 106.01, 141174),
        "99150570300G2L": ("99150570304G2L", 23.41, 74888),
        "98150501052": ("98150501052", 1083.44, 18860),
        "98150501054": ("98150501054", 1100.77, 23760),
        "981505563001E0": ("981505563001E0", 23.28, 25032),
        "981505564001E0": ("981505564001E0", 23.28, 25031),
        "98150576300G2X": ("98150576300G2X", 34.03, 25787),
        "98150576400G2X": ("98150576400G2X", 34.03, 25785),
        "98150576500G2X": ("98150576500G2X", 34.03, 25789),
        "981505763011E0": ("981505763011E0", 27.38, 20709),
        "981505764011E0": ("981505764011E0", 27.38, 20708),
        "981505765011E0": ("981505765011E0", 27.38, 20707),
        "981505766011E0": ("981505766011E0", 27.38, 20706),
        "981505767001E0": ("981505767001E0", 28.68, 99676),
        "981505768001E0": ("981505768001E0", 28.68, 99677),
        "981505767011E0": ("981505767011E0", 37.06, 106640),
        "981505768011E0": ("981505768011E0", 37.06, 106637),
        "98150576600G2X": ("98150576600G2X", 34.03, 25791),
    }
    filename, digest = SOURCES["981-13"]
    source = args.source / filename
    if hashlib.sha256(source.read_bytes()).hexdigest() != digest:
        raise ValueError("Wrong edition of PET 981-13")

    def front_floor(doc, model, first, original):
        fig = "801-070"
        rows = [r for r in parts if r["vehicle_model"] == model and r["drawing"] == fig and r["pos"] == "2"]
        numbers = {r["part_number"].replace(" ", ".") for r in rows if r["note"] == "前" and r["qty"] == "1"}
        quoted = "99150460109"
        if numbers != {original, "991.504.601.09"} or fig not in doc[first - 1].get_text():
            raise ValueError(f"Unexpected front floor for {model}: {numbers}")
        row, = (r for r in entries(doc, dict(page=first, last=first + 1), {}) if r["pos"] == "2")
        if row["oem"] != original or row["note"] != "front" or row["qty"] != "1":
            raise ValueError(f"Unexpected PET underbody trim: {row}")
        return dict(key="floorFront", name="前包围下护板", figure=fig, pos=2, oem=original, finish="",
                    pr="", eur=prices[quoted], pricedAs=quoted, product=55558)

    names = {
        1: ("cover", "前保险杠面罩"), 2: ("tow", "牵引环盖板"),
        5: ("frame", "进气口固定框"), 6: ("centre", "中央进气口固定框"),
        7: ("upper", "进气口上叶片"), 8: ("lower", "进气口下叶片"),
        9: ("insert", "进气口挡板"), 12: ("lip", "前扰流唇"),
        15: ("holder", "外侧雷达支架"), 16: ("sensor", "泊车雷达"),
        17: ("bezel", "外侧雷达饰板"), 18: ("ring", "雷达密封圈"),
        19: ("rail", "前包围侧固定条"), 20: ("sideMount", "前包围上沿固定件"),
        21: ("plateEU", "欧规牌照架"),
        22: ("plateUS", "美规牌照架"), 25: ("temp", "环境温度传感器"),
        26: ("washer", "大灯清洗固定板"), 27: ("acc", "中央固定框挡板"),
        28: ("duct", "中央导风管"),
    }
    support = {1: ("beam", "前防撞梁总成"), 2: ("foam", "吸能泡沫"),
               4: ("seal", "防撞梁端部密封件"), 5: ("carrier", "行人保护下支架")}
    washers = {11: ("washerJet", "大灯清洗喷嘴总成"), 12: ("washerHead", "镀铬喷嘴头")}
    lamps = {17: ("drl", "辅助灯总成"), 18: ("drlModule", "示廓灯 LED 模块"), 20: ("drlCap", "辅助灯盖罩")}
    result = []
    with fitz.open(source) as doc:
        for fig, first, last, groups in [("802-000", 255, 258, names), ("802-020", 275, 276, support),
                                         ("904-020", 727, 728, washers),
                                         ("905-000", 729, 730, lamps)]:
            for page in range(first, last + 1):
                text = " ".join(doc[page-1].get_text().split())
                if not text.startswith(f"Illustration: {fig} Model: 981-13 "):
                    raise ValueError(f"Wrong sheet {page}")
            lookup = {(r["pos"].strip("()"), r["part_number"].replace(" ", ".")): r["name_zh"]
                      for r in parts if r["vehicle_model"] == "981" and r["drawing"] == fig}
            for r in entries(doc, dict(page=first, last=last), lookup):
                pos = int(r["pos"].strip("()"))
                if pos not in groups or r["pr"] == "PR:011,XAT":
                    continue
                key, name = groups[pos]
                if fig == "904-020":
                    if r["pr"] == "PR:288,011":
                        continue
                    if r["pr"] != "PR:288,-011" or r["qty"] != "2":
                        raise ValueError(f"Unexpected washer: {r}")
                if fig == "905-000" and (r["pr"] != "PR:605" or r["qty"] != ("2" if pos == 20 else "1")):
                    raise ValueError(f"Unexpected auxiliary lamp: {r}")
                for side, suffix, label in [("left", "L", "左"), ("right", "R", "右"),
                                            ("outer", "Outer", "外侧"), ("inner", "Inner", "内侧")]:
                    if r["note"].startswith(side):
                        key += suffix
                        name = label + name
                        break
                code = r["oem"].replace(".", "")
                finish = "".join(r["finishes"])
                if fig == "802-000" and pos in (5, 7, 8, 9):
                    row, = (p for p in parts if p["vehicle_model"] == "981" and p["drawing"] == fig
                            and p["pos"].strip("()") == str(pos) and p["part_number"].replace(" ", "") == code)
                    if (row["qty"] != "1" or row["model_codes"] != r["pr"] or finish not in row["name_zh"]
                            or row["note"] != label + ("下" if pos == 8 else "侧")):
                        raise ValueError(f"Unexpected lateral grille: {row}")
                if len(finish) > 3:
                    raise ValueError("Split paint variants before publishing")
                matched = code + finish if code + finish in prices or code + finish in references else code
                priced_as, price, product = references.get(matched, (matched, prices.get(matched), None))
                if not r["zh"] and r["oem"] not in {"4H0.919.275", "981.701.051.01", "981.701.051.03"}:
                    raise ValueError(f"Missing PETKA counterpart: {r}")
                result.append(dict(key=key, name=name, figure=fig, pos=pos, oem=r["oem"], finish=finish,
                                   pr=r["pr"].removeprefix("PR:"), eur=price,
                                   pricedAs=priced_as if price else None, product=product))
        markers = entries(doc, dict(page=729, last=730), {})
        for pos, key, name, note, code, amber in [
            (22, "repeaterL", "左侧转向灯", "左侧", "991.631.155.02", False),
            (22, "repeaterR", "右侧转向灯", "右侧", "991.631.156.02", False),
            (22, "repeaterL", "左侧标志灯", "left", "991.631.157.02", True),
            (22, "repeaterR", "右侧标志灯", "right", "991.631.158.02", True),
            (23, "sideBulb", "侧灯灯泡（黄色 5 W）", "5 W", "999.631.138.90", False),
            (23, "sideBulb", "侧灯灯泡（白色 3 W）", "", "900.631.019.90", True),
            (24, "sideSocket", "侧灯灯座", "", "991.631.331.00", None),
        ]:
            qty = "1" if pos == 22 else "2"
            if amber is not False:
                marker, = (r for r in markers if r["pos"].strip("()") == str(pos) and r["oem"] == code)
                if marker["qty"] != qty or marker["pr"] or marker["note"] != note:
                    raise ValueError(f"Unexpected PET side lamp: {marker}")
            if amber is not True:
                row, = (r for r in parts if r["vehicle_model"] == "981" and r["drawing"] == "905-000"
                        and r["pos"].strip("()") == str(pos) and r["part_number"].replace(" ", ".") == code)
                if row["qty"] != qty or row["model_codes"] or row["note"] != note or (pos == 23 and "黄色" not in row["name_zh"]):
                    raise ValueError(f"Unexpected PETKA side lamp: {row}")
            quoted, price, product = references[code.replace(".", "")]
            item = dict(key=key, name=name, figure="905-000", pos=pos, oem=code, finish="", pr="",
                        eur=price, pricedAs=quoted, product=product)
            if amber is not None:
                item["amberLens"] = amber
            result.append(item)
        regional = {
            "981.701.051.02": ("plateJP", "日规牌照架", 22, "Japan", "PR:209"),
            "981.701.051.04": ("plateROW", "其他地区短牌照架", 23, "RDW", "PR:210"),
            "981.701.051.06": ("plateCN", "中国版牌照架", 24, "China", "PR:211,075"),
        }
        for oem, (key, name, pos, market, codes) in regional.items():
            row, = (r for r in parts if r["vehicle_model"] == "981" and r["drawing"] == "802-000"
                    and r["part_number"].replace(" ", ".") == oem and r["pos"].strip("()") == str(pos))
            if row["note"] != market or row["model_codes"] != codes or "1E0" not in row["name_zh"]:
                raise ValueError(f"Check region or finish: {oem}")
            full = oem.replace(".", "") + "1E0"
            priced_as, price, product = references.get(full, (full, prices.get(full), None))
            result.append(dict(key=key, name=name, figure="802-000", pos=pos, oem=oem, finish="1E0",
                               pr=codes.removeprefix("PR:"), eur=price, pricedAs=priced_as, product=product))
        result.append(front_floor(doc, "981", 244, "991.504.601.00"))
        result.sort(key=lambda part: (part["figure"], part["pos"]))
    if len(result) != 68 or len({r["key"] for r in result}) != 48:
        raise ValueError("Unexpected front parts coverage")
    if len({r["oem"] for r in result}) != len(result):
        raise ValueError("Duplicate part")
    # PET 105-015 #19 is the fan-side air guide, NOT the duct at the
    # bumper mouth. Those ducts and the two condensers are on 813-020.
    cooling = [
        ("105-015", 81, 83, [
            (1, "99110613103", "coreL", "左散热器"),
            (1, "99110613203", "coreR", "右散热器"),
            (2, "99162493902", "fan", "散热风扇"),
            (7, "99110615502", "consoleL", "左散热器支架"),
            (7, "99110615602", "consoleR", "右散热器支架"),
            (13, "99162413102", "fanCap", "风扇电机罩盖"),
            (19, "99110634100", "shroudL", "左散热器后导风罩"),
            (19, "99110634200", "shroudR", "右散热器后导风罩"),
        ]),
        ("813-020", 602, 603, [
            (1, "98157532100", "inletL", "左侧散热器进风道"),
            (2, "98157532200", "inletR", "右侧散热器进风道"),
            (4, "99157311102", "condenser", "空调冷凝器"),
            (5, "99157371102", "condenserSeal", "冷凝器密封框"),
        ]),
        ("105-017", 84, 85, [
            (1, "99110613702", "middleCore", "中央散热器"),
            (2, "99110623701", "middleMount", "中央散热器固定框"),
            (3, "99110633701", "middleSeal", "中央散热器密封框"),
            (4, "99110653701", "middleUpper", "中央散热器上橡胶支座"),
            (5, "99110653802", "middleLower", "中央散热器下橡胶支座"),
            (6, "99110663802", "middleHose6", "中央散热器右侧供水软管"),
            (7, "99110663901", "middleHose7", "中央散热器左侧软管"),
        ]),
    ]
    with fitz.open(source) as doc:
        for fig, first, last, bindings in cooling:
            for page in range(first, last + 1):
                if not " ".join(doc[page-1].get_text().split()).startswith(f"Illustration: {fig} Model: 981-13 "):
                    raise ValueError(f"Wrong sheet {page}")
            rows = entries(doc, dict(page=first, last=last), {})
            for pos, code, key, name in bindings:
                if fig == "105-017":
                    epc, = (r for r in parts if r["vehicle_model"] == "981" and r["drawing"] == fig
                            and r["pos"] == str(pos) and r["part_number"].replace(" ", "") == code)
                    if (epc["note"], epc["qty"]) != ({1: "中间", 4: "上", 5: "下"}.get(pos, ""), "2" if pos in (4, 5) else "1"):
                        raise ValueError(f"Unexpected 105-017 fit or quantity: {code}")
                row, = (r for r in rows if int(r["pos"].strip("()")) == pos and r["oem"].replace(".", "") == code)
                finish = "".join(row["finishes"])
                full = code + finish
                priced_as, price, product = references.get(full, (full, prices.get(full), None))
                if key in {"fan", "fanCap"}:
                    qty = "2" if key == "fan" else "1"
                    for model in ("981", "981SP"):
                        epc, = (r for r in parts if r["vehicle_model"] == model and r["drawing"] == fig
                                and r["pos"] == str(pos) and r["part_number"].replace(" ", "") == references.get(code, (code,))[0])
                        if row["qty"] != qty or epc["qty"] != qty or epc["note"]:
                            raise ValueError(f"Unexpected cooling fan fit: {epc}")
                paired = key in {"fan", "condenser", "condenserSeal"}
                for suffix, side in ([("L", "左"), ("R", "右")] if paired else [("", "")]):
                    result.append(dict(key=key+suffix, name=side+name, figure=fig, pos=pos, oem=row["oem"],
                                       finish=finish, pr="153" if fig == "105-017" else "", eur=price,
                                       pricedAs=priced_as if price else None, product=product))
        # 901-004: #30 includes the bracket. Its number identifies the assembly,
        # NOT a separately sold bracket. Price the complete unit once in Electronics.
        fig = "901-004"
        if not all(" ".join(doc[i].get_text().split()).startswith("Illustration: 901-004 Model: 981-13 ")
                   for i in range(669, 673)):
            raise ValueError("Wrong ACC sheet")
        lookup = {(r["pos"].strip("()"), r["part_number"].replace(" ", ".")): r["name_zh"]
                  for r in parts if r["vehicle_model"] == "981" and r["drawing"] == fig}
        rows = entries(doc, dict(page=670, last=673), lookup)
        for pos, code, key, name in [
            (36, "99160528501", "accCarrier", "ACC 控制单元固定支架"),
            (30, "99160508503", "accMount", "ACC 控制单元随附支架"),
            (33, "99160519001", "accBezel", "ACC 前盖板"),
            (33, "99160518600", "accBezel", "ACC 前盖板"),
            (34, "99160518800", "accSleeve", "ACC 导风口内盖板"),
        ]:
            row, = (r for r in rows if int(r["pos"].strip("()")) == pos and r["oem"].replace(".", "") == code)
            if not row["zh"] or (pos in (30, 36) and "支架" not in row["zh"]):
                raise ValueError(f"Missing PETKA ACC counterpart: {row}")
            finish = "".join(row["finishes"])
            pr = row["pr"]
            if not pr:  # Alternate #33: PR appears on the finish line.
                pr, = (r[5] for _, r in lines(doc[672]) if r[1].replace(" ", "") == code + finish)
            if "456" not in pr.split(":")[-1].split(","):
                raise ValueError(f"Unexpected ACC equipment: {row}")
            full = code + finish
            quote, price, product = references.get(full, (full, prices.get(full), None))
            if pos == 30:
                quote, price, product = None, None, None
            elif not price:
                raise ValueError(f"Missing ACC price: {full}")
            result.append(dict(key=key, name=name, figure=fig, pos=pos, oem=row["oem"],
                               finish=finish, pr=pr.removeprefix("PR:"), eur=price,
                               pricedAs=quote, product=product))
            if pos == 30:
                # TEILE 82106 explicitly cross-references 03 -> 05. Use only the
                # successor manufacturer's quote in the 981 seed, not the used price.
                successor = "99160508505"
                result.append(dict(key="accSensor", name="ACC 测距传感器及控制单元", figure=fig,
                                   pos=pos, oem=row["oem"], finish=finish, pr="456",
                                   eur=prices.get(successor), pricedAs=successor, product=82106))
    sport = {
        1: names[1], 2: names[2], 3: ("spoiler", "前扰流板"), 4: ("spoilerTrim", "前扰流板饰板"),
        5: names[12], 6: names[6], 7: names[5], 8: ("brace", "进气框上支架"),
        9: names[9], 10: names[16], 11: names[18], 12: names[20], 14: names[19],
        21: ("spacer", "隔块支架"), 24: names[22], 25: names[25], 26: names[26],
        27: ("duct", "中央导风管"), 28: ("guide", "喇叭导风漏斗"),
    }
    xat = []
    def add_xat(fig, pos, key, name, oem, finish, pr):
        code = oem.replace(".", "")
        full = code + finish
        matched = code if finish == "G2L" and full not in prices else full
        quoted, price, product = references.get(matched, (matched, prices.get(matched), None))
        if not price:
            raise ValueError(f"Missing XAT quote {full}")
        xat.append(dict(key=key, name=name, figure=fig, pos=pos, oem=oem, finish=finish,
                        pr=pr, eur=price, pricedAs=quoted, product=product))

    with fitz.open(source) as doc:
        if "PR:XAT" not in doc[263].get_text():
            raise ValueError("Expected Sport Design sheet")
        for fig, first, last, groups in [("802-002", 263, 265, sport), ("802-020", 275, 276, support)]:
            lookup = {(r["pos"].strip("()"), r["part_number"].replace(" ", ".")): r["name_zh"]
                      for r in parts if r["vehicle_model"] == "981" and r["drawing"] == fig}
            for row in entries(doc, dict(page=first, last=last), lookup):
                pos = int(row["pos"].strip("()"))
                if pos not in groups or (fig == "802-020" and row["pr"] != "PR:011,XAT"):
                    continue
                if not row["zh"] and row["oem"] not in {"981.701.051.15", "981.701.051.17"}:
                    raise ValueError(f"Unmatched XAT number {row['oem']}")
                key, name = groups[pos]
                for side, suffix, label in [("left", "L", "左"), ("right", "R", "右"),
                                            ("outer", "Outer", "外侧"), ("inner", "Inner", "内侧")]:
                    if row["note"].startswith(side):
                        key += suffix
                        name = label + name
                        break
                pr = row["pr"].removeprefix("PR:")
                if pos == 27:
                    pr = "456" if "ACC" in row["zh"] else "-456"
                if pos == 9 and "泊车辅助" in row["zh"]:
                    name += "（泊车辅助）"
                for finish in row["finishes"] or [""]:
                    add_xat(fig, pos, key, name, row["oem"], finish, pr)
    for suffix, key, name, pos, market in [
        ("14", "plateEU", "欧规牌照架", 22, "ECE"), ("18", "plateROW", "其他地区短牌照架", 22, "RDW"),
        ("20", "plateCN", "中国版牌照架", 23, "China"), ("16", "plateJP", "日规牌照架", 24, "Japan"),
        ("19", "plateJP", "日规牌照架", 24, "Japan"),
    ]:
        oem = "981.701.051." + suffix
        row, = (r for r in parts if r["vehicle_model"] == "981" and r["drawing"] == "802-002"
                and r["part_number"].replace(" ", ".") == oem and r["pos"].strip("()") == str(pos))
        if row["note"] != market or "1E0" not in row["name_zh"]:
            raise ValueError(f"Wrong market: {oem}")
        add_xat("802-002", pos, key, name, oem, "1E0", row["model_codes"].removeprefix("PR:"))
    instructions = args.source / "981-SportDesign-ENU3214.pdf"
    if hashlib.sha256(instructions.read_bytes()).hexdigest() != "c4fd83c6acac7744f3adbbd121a82d5148a0cc14ff933941e6fa643fb3b74a55":
        raise ValueError("Unexpected SportDesign ENU 32/14 edition")
    with fitz.open(instructions) as kit, fitz.open(source) as doc:
        if "I-no. XAT" not in kit[0].get_text():
            raise ValueError("Expected XAT equipment")
        text = " ".join(kit[3].get_text().split())
        rows = entries(doc, dict(page=602, last=603), {})
        for pos, item, side, label, en in [(1, 13, "L", "左", "left"), (2, 16, "R", "右", "right")]:
            key, name = "inlet" + side, label + "侧散热器进风道"
            kit_oem = f"981.575.22{pos}.00"
            if f"{kit_oem}.1E0 1 x Air guide, {en} –black– \uf0deFigure 2 -{item}-" not in text:
                raise ValueError(f"Missing SportDesign figure 2 item {item}")
            xat.append(dict(key=key, name=name, figure="32/14", pos=item, oem=kit_oem, finish="1E0",
                            pr="XAT", eur=None, pricedAs=None, product=None))
            row, = (r for r in rows if r["pos"] == f"({pos})" and r["pr"] == "PR:011")
            match, = (r for r in parts if r["vehicle_model"] == "981" and r["drawing"] == "813-020"
                      and r["pos"] == row["pos"] and r["part_number"].replace(" ", ".") == row["oem"])
            if match["model_codes"] != row["pr"] or "1E0" not in match["name_zh"]:
                raise ValueError(f"Wrong 011 guide {row['oem']}")
            add_xat("813-020", pos, key, name, row["oem"], "".join(row["finishes"]), "011")
    result.extend(sorted(xat, key=lambda r: (r["figure"], r["pos"], r["finish"] == "G2X")))
    filename, digest = SOURCES["981SPY"]
    source = args.source / filename
    if hashlib.sha256(source.read_bytes()).hexdigest() != digest:
        raise ValueError("Wrong edition of PET 981SPY")
    outer = {
        1: names[1], 2: names[2], 3: sport[3], 4: ("undertray", "前底部护板"),
        5: ("wing", "侧扰流板"), 6: ("film", "侧扰流板贴膜"), 7: names[19],
        12: ("mount", "面罩固定板"), 13: ("corner", "面罩角件"),
        14: names[26], 16: names[20], 19: names[22], 20: names[25],
    }
    intake = {
        1: ("centre", "中央进气口前固定框"), 2: ("backCentre", "中央进气口后固定框"),
        3: ("frame", "进气口前固定框"), 4: ("back", "进气口后固定框"),
        5: ("brace", "进气框加强件"), 6: ("frameTop", "上通风口固定框"),
        7: ("grilleTop", "上通风格栅"), 8: ("grilleCentre", "中央通风格栅"),
        9: ("grille", "侧通风格栅"), 15: ("ductTop", "中央上导风管"),
        16: ("radFrame", "中央散热器框架"), 17: names[28], 19: ("pivot", "散热器支承销"),
    }
    spyder = []
    def add_spyder(fig, pos, key, name, oem, finish, pr="", *, amber=None):
        full = oem.replace(".", "") + finish
        quoted, price, product = references.get(full, (full, prices.get(full), None))
        if not price:
            raise ValueError(f"Missing Spyder quote {full}")
        item = dict(model="981SP", key=key, name=name, figure=fig, pos=pos, oem=oem,
                    finish=finish, pr=pr, eur=price, pricedAs=quoted, product=product)
        if amber is not None:
            item["amberLens"] = amber
        spyder.append(item)

    spyder_cooling = {
        "105-017": (69, 70, {
            1: ("middleCore", "中央散热器"), 3: ("middleSeal", "中央散热器密封框"),
            4: ("middleUpper", "中央散热器上橡胶支座"), 5: ("middleLower", "中央散热器下橡胶支座"),
            6: ("middleHose6", "中央散热器连接软管 6"), 7: ("middleHose7", "中央散热器连接软管 7"),
        }),
        "813-020": (304, 306, {1: ("inletL", "左侧散热器进风道"), 2: ("inletR", "右侧散热器进风道")}),
    }
    with fitz.open(source) as doc:
        spyder.append(dict(model="981SP", **front_floor(doc, "981SP", 185, "991.504.601.04")))
        for fig, (first, last, groups) in spyder_cooling.items():
            if not all(" ".join(doc[i].get_text().split()).startswith(f"Illustration: {fig} Model: 981SPY ")
                       for i in range(first - 1, last)):
                raise ValueError(f"Wrong Spyder cooling sheet {fig}")
            lookup = {(r["pos"].strip("()"), r["part_number"].replace(" ", ".")): r["name_zh"]
                      for r in parts if r["vehicle_model"] == "981SP" and r["drawing"] == fig}
            rows = entries(doc, dict(page=first, last=last), lookup)
            for pos, (key, name) in groups.items():
                row, = (r for r in rows if r["zh"] and int(r["pos"].strip("()")) == pos)
                add_spyder(fig, pos, key, name, row["oem"], "".join(row["finishes"]))
        for fig, first, last, groups in [("802-000", 192, 194, outer), ("802-001", 195, 196, intake),
                                         ("802-020", 200, 201, support),
                                         ("905-002", 373, 375, {24: lamps[20], 26: lamps[17], 27: lamps[18]})]:
            lookup = {(r["pos"].strip("()"), r["part_number"].replace(" ", ".")): r["name_zh"]
                      for r in parts if r["vehicle_model"] == "981SP" and r["drawing"] == fig}
            for page in range(first, last + 1):
                if not " ".join(doc[page-1].get_text().split()).startswith(f"Illustration: {fig} Model: 981SPY "):
                    raise ValueError(f"Wrong Spyder sheet {page}")
            for row in entries(doc, dict(page=first, last=last), lookup):
                pos = int(row["pos"].strip("()"))
                if pos not in groups:
                    continue
                if not row["zh"] and (row["oem"], row["note"]) != ("981.701.051.83", "USA"):
                    raise ValueError(f"Unmatched Spyder number {row['oem']}")
                key, name = groups[pos]
                if fig == "905-002":
                    if row["pr"] != "PR:605" or row["qty"] != ("2" if pos == 24 else "1"):
                        raise ValueError(f"Unexpected Spyder auxiliary lamp: {row}")
                    if pos == 27:
                        common, = (r for r in result if r["figure"] == "905-000" and r["pos"] == 18
                                   and r["oem"] == row["oem"])
                        key, name = common["key"], common["name"]
                for side, suffix, label in [("left", "L", "左"), ("right", "R", "右")]:
                    if row["note"].startswith(side):
                        key += suffix
                        name = label + name
                add_spyder(fig, pos, key, name, row["oem"], "".join(row["finishes"]), row["pr"].removeprefix("PR:"))
        markers = entries(doc, dict(page=373, last=375), {})
        for side, label, suffix, clear, amber in [
            ("left", "左", "L", "991.631.255.05", "991.631.257.04"),
            ("right", "右", "R", "991.631.256.05", "991.631.258.04"),
        ]:
            marker, = (r for r in markers if r["pos"].strip("()") == "29" and r["note"] == side)
            if marker["oem"] != amber or marker["qty"] != "1" or marker["pr"]:
                raise ValueError(f"Unexpected Spyder side marker: {marker}")
            signal, = (r for r in parts if r["vehicle_model"] == "981SP" and r["drawing"] == "905-002"
                       and r["pos"].strip("()") == "29" and r["note"] == label + "侧")
            if signal["part_number"].replace(" ", ".") != clear or signal["qty"] != "1" or signal["model_codes"]:
                raise ValueError(f"Unexpected Spyder turn signal: {signal}")
            add_spyder("905-002", 29, "repeater" + suffix, label + "侧转向灯", clear, "", amber=False)
            add_spyder("905-002", 29, "repeater" + suffix, label + "侧标志灯", amber, "", amber=True)
    for pos, market, key, name in [(17, "ECE", "plateEU", "欧规牌照架"), (18, "RDW", "plateROW", "其他地区短牌照架"),
                                   (19, "Japan", "plateJP", "日规牌照架")]:
        row, = (r for r in parts if r["vehicle_model"] == "981SP" and r["drawing"] == "802-000"
                and r["pos"].strip("()") == str(pos) and r["note"] == market)
        if "1E0" not in row["name_zh"]:
            raise ValueError(f"Wrong finish for {market}")
        add_spyder("802-000", pos, key, name, row["part_number"].replace(" ", "."), "1E0")
    result.extend(sorted(spyder, key=lambda r: (r["figure"] in spyder_cooling, r["figure"], r["pos"])))
    out = SEED / "flat-six/exterior-epc.json"
    data = "[\n" + ",\n".join("  " + json.dumps(r, ensure_ascii=False) for r in result) + "\n]\n"
    if args.check:
        if out.read_text(encoding="utf8") != data:
            raise ValueError("Outdated exterior-epc.json")
    else:
        out.write_text(data, encoding="utf8")
    print(len(result), "PET / installation parts;", len({r["key"] for r in result}), "targets;",
          sum(r["eur"] is not None for r in result), "with quotes")


if __name__ == "__main__":
    main()
