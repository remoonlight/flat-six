import { Fragment, useCallback, useEffect, useState } from "react";
import {
  DEFAULT_INTERIOR_OPTION,
  DEFAULT_PAINT_NAME,
  DEFAULT_TOP_OPTION,
  formatSpecLabel,
  INTERIOR_OPTIONS_SPEC,
  PAINT_OPTIONS,
  resolveInteriorCode,
  resolvePaintOemCode,
  resolveTopCode,
  TOP_OPTIONS_SPEC,
  type InteriorOption,
  type TopOption,
  type SpecColor,
} from "@porsche981/domain";
import { api } from "../api";

function groupOptions<T extends SpecColor>(options: readonly T[], groups: Record<NonNullable<T["group"]>, string>) {
  return Object.entries<string>(groups).map(([key, name]) => ({
    name, options: options.filter(p => p.group === key),
  }));
}

const paints = groupOptions(PAINT_OPTIONS, { solid: "素色", metallic: "金属漆", special: "特别色" });
const interiors = groupOptions(INTERIOR_OPTIONS_SPEC, {
  leatherette: "人造革",
  leatherette_two_tone: "人造革/真皮套装 · 双色",
  leather: "真皮",
  leather_two_tone: "真皮双色",
});

export function VehicleSettingsPage() {
  const [paint, setPaint] = useState<string>(DEFAULT_PAINT_NAME);
  const [interior, setInterior] =
    useState<InteriorOption>(DEFAULT_INTERIOR_OPTION);
  const [top, setTop] = useState<TopOption>(DEFAULT_TOP_OPTION);
  const [paintCode, setPaintCode] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setError(null);
    const v = await api().getVehicle();
    setPaint(v.paint_name ?? DEFAULT_PAINT_NAME);
    setPaintCode(v.paint_code ?? "");
    setInterior(resolveInteriorCode(v.interior));
    setTop(resolveTopCode(v.top));
  }, []);

  useEffect(() => {
    load()
      .catch((e) => setError(String(e)))
      .finally(() => setLoading(false));
  }, [load]);

  async function save() {
    setMsg(null);
    setError(null);
    try {
      await api().setVehicleSettings({
        paint_name: paint,
        paint_code: paintCode.trim() || null,
        interior,
        top,
      });
      setMsg("已保存；车库、部件定位和模型微调将同步颜色及内饰材质。");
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

  return (
    <div className="vehicle-settings" data-page="vehicle-settings">
      <header className="page-head">
        <h1>车辆设置</h1>
      </header>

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
            {choices(options, interior, p => setInterior(p.code))}
          </Fragment>
        ))}
      </section>

      <section className="panel">
        <h2>篷（软顶）</h2>
        {choices(TOP_OPTIONS_SPEC, top, p => setTop(p.code))}
      </section>

      <button type="button" className="btn" onClick={() => void save()} disabled={loading}>
        保存
      </button>
      {msg ? <p className="muted">{msg}</p> : null}
      {error ? <p className="error">{error}</p> : null}
    </div>
  );
}
