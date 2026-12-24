import { Fragment, useCallback, useEffect, useState } from "react";
import {
  DEFAULT_INTERIOR_OPTION,
  DEFAULT_PAINT_NAME,
  DEFAULT_TOP_OPTION,
  DEFAULT_VEHICLE_PROFILE_ID,
  VEHICLE_PROFILES,
  formatProfileSummaryZh,
  formatSpecLabel,
  getVehicleProfile,
  interiorOptionsForProfile,
  paintOptionsForProfile,
  resolveInteriorCode,
  resolvePaintOemCode,
  resolveRoofCode,
  resolveVehicleProfile,
  roofOptionsForProfile,
  type InteriorOption,
  type SpecColor,
  type VehicleProfileId,
} from "@porsche981/domain";
import { api } from "../api";

function groupOptions<T extends SpecColor>(
  options: readonly T[],
  groups: Partial<Record<NonNullable<T["group"]>, string>>,
) {
  return Object.entries<string | undefined>(groups).map(([key, name]) => ({
    name: name ?? key,
    options: options.filter((p) => p.group === key),
  }));
}

export function VehicleSettingsPage() {
  const [profileId, setProfileId] = useState<VehicleProfileId>(DEFAULT_VEHICLE_PROFILE_ID);
  const [optionsNote, setOptionsNote] = useState("");
  const [paint, setPaint] = useState<string>(DEFAULT_PAINT_NAME);
  const [interior, setInterior] =
    useState<InteriorOption>(DEFAULT_INTERIOR_OPTION);
  const [top, setTop] = useState<string>(DEFAULT_TOP_OPTION);
  const [paintCode, setPaintCode] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setError(null);
    const v = await api().getVehicle();
    const profile = resolveVehicleProfile(v);
    setProfileId(profile.id);
    setOptionsNote(v.options_note ?? "");
    setPaint(v.paint_name ?? profile.defaultPaint);
    setPaintCode(v.paint_code ?? "");
    setInterior(resolveInteriorCode(v.interior));
    setTop(resolveRoofCode(profile.id, v.top));
  }, []);

  useEffect(() => {
    load()
      .catch((e) => setError(String(e)))
      .finally(() => setLoading(false));
  }, [load]);

  function selectProfile(nextId: VehicleProfileId) {
    if (nextId === profileId) return;
    const prevProfile = getVehicleProfile(profileId);
    const nextProfile = getVehicleProfile(nextId);
    setProfileId(nextId);
    if (prevProfile.roofKind !== nextProfile.roofKind) {
      setTop(nextProfile.defaultTop);
    }
    const availPaints = paintOptionsForProfile(nextId);
    if (!availPaints.some((p) => p.en === paint)) {
      setPaint(nextProfile.defaultPaint);
      setPaintCode(resolvePaintOemCode(nextProfile.defaultPaint) ?? "");
    }
    if (!interiorOptionsForProfile(nextId).some((option) => option.code === interior)) {
      setInterior(resolveInteriorCode(nextProfile.defaultInterior));
    }
    if (!optionsNote.trim() && nextProfile.defaultOptionsNote) {
      setOptionsNote(nextProfile.defaultOptionsNote);
    }
  }

  function applyProfileDefaults() {
    const profile = getVehicleProfile(profileId);
    setPaint(profile.defaultPaint);
    setPaintCode(resolvePaintOemCode(profile.defaultPaint) ?? "");
    setInterior(resolveInteriorCode(profile.defaultInterior));
    setTop(profile.defaultTop);
    setOptionsNote(profile.defaultOptionsNote ?? "");
    setMsg("已载入该车型默认出厂配置，点击“保存”生效。");
  }

  async function save() {
    setMsg(null);
    setError(null);
    try {
      await api().setVehicleProfile?.({
        profile_id: profileId,
        options_note: optionsNote.trim() || null,
      });
      const updated = await api().setVehicleSettings({
        paint_name: paint,
        paint_code: paintCode.trim() || null,
        interior,
        top,
      });
      window.dispatchEvent(new CustomEvent("porsche-vehicle-updated", { detail: updated }));
      setMsg("已保存；车型档案、车漆与内饰配置已同步。");
    } catch (e) {
      setError(String(e));
    }
  }

  function choices<T extends SpecColor>(
    options: readonly T[], value: string, select: (option: T) => void, byName = false,
  ) {
    return (
      <div className="chip-row">
        {options.map(opt => {
          const label = formatSpecLabel(opt);
          return (
            <button
              key={opt.code}
              type="button"
              className={value === (byName ? opt.en : opt.code) ? "chip active" : "chip"}
              title={byName ? label : undefined}
              onClick={() => select(opt)}
              disabled={loading}
            >
              {label}
            </button>
          );
        })}
      </div>
    );
  }

  const activeProfile = getVehicleProfile(profileId);
  const paints = groupOptions(paintOptionsForProfile(profileId), {
    solid: "素色",
    metallic: "金属漆",
    special: "特别色",
  });
  const interiors = groupOptions(interiorOptionsForProfile(profileId), {
    leatherette: "人造革",
    leatherette_two_tone: "人造革/真皮套装 · 双色",
    leather: "真皮",
    leather_two_tone: "真皮双色",
  });
  const roofOptions = roofOptionsForProfile(profileId);

  return (
    <div className="vehicle-settings" data-page="vehicle-settings">
      <header className="page-head">
        <h1>车辆设置</h1>
      </header>

      <section className="panel">
        <h2>车型档案</h2>
        <div className="chip-row">
          {VEHICLE_PROFILES.map((p) => (
            <button
              key={p.id}
              type="button"
              data-profile-id={p.id}
              className={profileId === p.id ? "chip active" : "chip"}
              onClick={() => selectProfile(p.id)}
              disabled={loading}
            >
              {p.labelZh}
            </button>
          ))}
        </div>
        <p className="muted" data-testid="vehicle-profile-summary">
          {formatProfileSummaryZh(activeProfile)}
        </p>
        {activeProfile.generation !== "981" && (
          <>
            <div className="row">
              <button
                type="button"
                className="ghost"
                onClick={applyProfileDefaults}
                disabled={loading}
              >
                应用该车型默认配置
              </button>
            </div>
            <label className="field">
              <span>选装与配置备注（如 PASM / Sport Chrono / PSE / PDCC 等）</span>
              <input
                type="text"
                value={optionsNote}
                onChange={(e) => setOptionsNote(e.target.value)}
                placeholder="例如：PASM、Sport Chrono、运动排气 PSE、20寸 Carrera S 轮毂"
                disabled={loading}
              />
            </label>
          </>
        )}
      </section>

      <section className="panel">
        <h2>车漆</h2>
        {paints.map(({ name, options }) => (
          <Fragment key={name}>
            <p className="muted">{name}</p>
            {choices(options, paint, p => {
              setPaint(p.en);
              setPaintCode(resolvePaintOemCode(p.en) ?? p.code);
            }, true)}
          </Fragment>
        ))}
      </section>

      <section className="panel">
        <h2>内饰</h2>
        {interiors.map(({ name, options }) => (
          <Fragment key={name}>
            <p className="muted">{name}</p>
            {choices(options, interior, p => setInterior(resolveInteriorCode(p.code)))}
          </Fragment>
        ))}
      </section>

      <section className="panel">
        <h2>{activeProfile.roofKind === "coupe-roof" ? "车顶 / 天窗（Coupe）" : "篷（软顶）"}</h2>
        {choices(roofOptions, top, p => setTop(p.code))}
      </section>

      <button type="button" className="btn" onClick={() => void save()} disabled={loading}>
        保存
      </button>
      {msg ? <p className="muted">{msg}</p> : null}
      {error ? <p className="error">{error}</p> : null}
    </div>
  );
}
