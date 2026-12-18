import { describe, expect, it } from "vitest";
import {
  INTERIOR_OPTIONS_991_1,
  PAINT_OPTIONS_991_1,
  resolveBodyPaintFinish,
  resolveBodyPaintHex,
  resolveBodyPaintPbr,
  resolveInteriorAppearance,
  resolveInteriorCode,
  resolveInteriorHex,
  resolvePaintOemCode,
} from "./vehicle-paint.js";
import {
  COUPE_ROOF_OPTIONS_SPEC,
  DEFAULT_VEHICLE_PROFILE_ID,
  VEHICLE_PROFILES,
  formatProfileSummaryZh,
  getVehicleProfile,
  interiorOptionsForProfile,
  isVehicleProfileId,
  paintOptionsForProfile,
  resolveRoofCode,
  resolveRoofHex,
  resolveVehicleProfile,
  roofOptionsForProfile,
} from "./vehicle-profile.js";

describe("vehicle-profile", () => {
  it("defines 981-boxster-s and 991.1-carrera-s profiles", () => {
    expect(VEHICLE_PROFILES.map((p) => p.id)).toEqual([
      "981-boxster-s",
      "991.1-carrera-s",
    ]);
    const p991 = getVehicleProfile("991.1-carrera-s");
    expect(p991.year).toBe(2012);
    expect(p991.model).toBe("911");
    expect(p991.trim).toBe("Carrera S");
    expect(p991.chassis).toBe("991.1");
    expect(p991.engineCode).toBe("MA1.03");
    expect(p991.displacementL).toBe(3.8);
    expect(p991.layout).toBe("rear-engine");
    expect(p991.roofKind).toBe("coupe-roof");
    expect(p991.defaultPaint).toBe("Platinum Silver Metallic");
    expect(p991.defaultInterior).toBe("BR");
    expect(p991.defaultTop).toBe("651");
    expect(p991.specs).toMatchObject({ powerPs: 400, wheelbaseMm: 2450 });
    expect(isVehicleProfileId("991.1-carrera-s")).toBe(true);
    expect(isVehicleProfileId("unknown")).toBe(false);
  });

  it("resolves explicit profile_id, legacy chassis, and null fallback", () => {
    expect(resolveVehicleProfile(null).id).toBe(DEFAULT_VEHICLE_PROFILE_ID);
    expect(resolveVehicleProfile({ chassis: "981" }).id).toBe("981-boxster-s");
    expect(resolveVehicleProfile({ chassis: "991.1" }).id).toBe("991.1-carrera-s");
    expect(resolveVehicleProfile({ chassis: "991" }).id).toBe("991.1-carrera-s");
    expect(
      resolveVehicleProfile({ profile_id: "991.1-carrera-s", chassis: "981" }).id,
    ).toBe("991.1-carrera-s");
  });

  it("provides 991.1 paint options and resolves them via vehicle-paint helpers", () => {
    const p981 = paintOptionsForProfile("981-boxster-s");
    const p991 = paintOptionsForProfile("991.1-carrera-s");
    expect(p981).toHaveLength(15);
    expect(p991.length).toBeGreaterThan(p981.length);
    for (const name of [
      "Basalt Black Metallic",
      "Platinum Silver Metallic",
      "Aqua Blue Metallic",
    ]) {
      expect(p991.some((p) => p.en === name)).toBe(true);
      expect(resolveBodyPaintHex(name)).toMatch(/^#[0-9A-F]{6}$/i);
      expect(resolveBodyPaintPbr(name).metalness).toBeGreaterThan(0.5);
    }
    expect(resolvePaintOemCode("Basalt Black Metallic")).toBe("LC9Z");
    expect(resolveBodyPaintHex("Z4")).toBe("#121316");
    expect(resolveBodyPaintHex("1H")).toBe("#B5B9BE");
  });

  it("isolates soft-top options vs coupe roof/sunroof options", () => {
    expect(roofOptionsForProfile("981-boxster-s")).toHaveLength(4);
    expect(roofOptionsForProfile("991.1-carrera-s")).toEqual(COUPE_ROOF_OPTIONS_SPEC);
    expect(resolveRoofCode("981-boxster-s", "BLUE")).toBe("G25");
    expect(resolveRoofCode("991.1-carrera-s", "653")).toBe("653");
    expect(resolveRoofCode("991.1-carrera-s", "A27")).toBe("ROOF-METAL");
    expect(resolveRoofHex("991.1-carrera-s", "651")).toBe("#2A2C30");
    expect(formatProfileSummaryZh(getVehicleProfile("991.1-carrera-s"))).toContain(
      "MA1.03 3.8L",
    );
  });

  it("supports 991.1 BR/970 two-tone Black/Platinum Grey leather interior", () => {
    const i981 = interiorOptionsForProfile("981-boxster-s");
    const i991 = interiorOptionsForProfile("991.1-carrera-s");
    expect(i981).toHaveLength(21);
    expect(i991.some((i) => i.code === "BR" && i.order === "970")).toBe(true);
    expect(resolveInteriorCode("BR")).toBe("BR");
    const appearance = resolveInteriorAppearance("BR");
    expect(appearance).toEqual({
      code: "BR",
      layout: "two-tone",
      upholstery: "leather",
      primaryHex: "#1A1A1C",
      secondaryHex: "#8A8E94",
      carpetHex: "#8A8E94",
      stitchHex: "#1A1A1C",
    });
  });

  it("covers all PAINT_OPTIONS_991_1 and INTERIOR_OPTIONS_991_1 entries", () => {
    for (const p of PAINT_OPTIONS_991_1) {
      expect(resolveBodyPaintHex(p.en)).toBe(p.hex);
      expect(resolveBodyPaintHex(p.code)).toBe(p.hex);
      expect(["solid", "metallic", "special"]).toContain(
        resolveBodyPaintFinish(p.en),
      );
      const pbr = resolveBodyPaintPbr(p.en);
      expect(pbr.roughness).toBeGreaterThan(0);
      expect(resolvePaintOemCode(p.en)).toBeTruthy();
    }
    for (const i of INTERIOR_OPTIONS_991_1) {
      expect(resolveInteriorCode(i.code)).toBe(i.code);
      expect(resolveInteriorHex(i.code)).toMatch(/^#[0-9A-F]{6}$/i);
      const app = resolveInteriorAppearance(i.code);
      expect(app.code).toBe(i.code);
      expect(app.primaryHex).toMatch(/^#[0-9A-F]{6}$/i);
    }
  });

  it("handles custom overrides and cross-roof-kind fallbacks cleanly", () => {
    const p991 = getVehicleProfile("991.1-carrera-s");
    expect(
      formatProfileSummaryZh(p991, {
        body_style: "cabriolet",
        transmission: "mt7",
        brakes: "pccb",
      }),
    ).toBe("MA1.03 3.8L · 后置后驱 · Cabriolet 敞篷 · 7MT 手动 · PCCB 陶瓷复合刹车");

    expect(resolveRoofCode("991.1-carrera-s", null)).toBe("ROOF-METAL");
    expect(resolveRoofCode("991.1-carrera-s", " 653 ")).toBe("653");
    expect(resolveRoofCode("991.1-carrera-s", "A27")).toBe("ROOF-METAL");
    expect(resolveRoofHex("991.1-carrera-s", "653")).toBe("#14181E");

    expect(resolveRoofCode("981-boxster-s", null)).toBe("A27");
    expect(resolveRoofCode("981-boxster-s", "651")).toBe("A27");
    expect(resolveRoofCode("981-boxster-s", "blue")).toBe("G25");
  });
});
