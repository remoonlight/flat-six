import { useEffect, type RefObject, useState } from "react";
import { formatCny, toCny, type FxTable } from "../price";
import { controlKeys, type FrontFit, fitForPart, matchesFit, equipment, frontRows, frontPrefix } from "./exterior-981";

type Props = {
  list: RefObject<HTMLUListElement | null>;
  keys: ReadonlySet<string>;
  controlPrice: (oem: string, eur: number | null, pricedAs: string | null) => string | null;
  fx: FxTable;
  selected: string | null;
  frontFit: FrontFit;
  onFitChange: (fit: FrontFit) => void;
  onSelect: (target: string | null) => void;
};

export function PetBumpers({ list, keys, controlPrice, fx, selected, onSelect, frontFit, onFitChange }: Props) {
  const [variants, setVariants] = useState<Record<string, string>>({});
  useEffect(() => {
    const box = list.current;
    const button = box?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (box && button) {
      const r = button.getBoundingClientRect(), bounds = box.getBoundingClientRect();
      if (r.top < bounds.top || r.bottom > bounds.bottom)
        box.scrollTop += r.top - bounds.top - 4;
    }
  }, [selected, variants, list]);

  return (
    <>
      {Array.from(keys).map(key => {
        const rows = frontRows(frontFit, key);
        const matching = rows.filter(r => matchesFit(r, frontFit));
        const current = matching.find(r => r.oem + r.finish === variants[key]) ?? matching[0] ?? rows[0];
        const target = frontPrefix + key;
        const active = selected === target;
        return (
          <li key={key}>
            {(active ? [current, ...rows.filter(r => r !== current)] : [current]).map(row => {
              const amount = toCny(row.eur, "EUR", fx);
              const control = controlKeys.includes(key);
              const price = control ? controlPrice(row.oem, row.eur, row.pricedAs) : amount == null ? null : formatCny(amount);
              const chosen = active && current === row;
              const successor = !control && row.product && row.pricedAs !== row.oem.replaceAll(".", "") + row.finish;
              return (
                <button type="button" key={row.oem + row.finish} data-oem={row.oem} data-finish={row.finish} data-model-key={target}
                  className={"parts-browser-item" + (chosen ? " active" : "")}
                  aria-pressed={chosen} aria-expanded={rows.length > 1 ? active : undefined}
                  onClick={() => {
                    setVariants(previous => ({ ...previous, [key]: row.oem + row.finish }));
                    if (!chosen) onFitChange(fitForPart(row, frontFit));
                    onSelect(chosen ? null : target);
                  }}>
                  <span className="front981-name">
                    <strong>{rows.length > 1 && row === current ? active ? "▾ " : "▸ " : ""}{row.name}</strong>
                    {price && <b className="front981-price">{price}</b>}
                  </span>
                  <span>{key === "accMount" && "总成号 "}{row.oem}{row.finish && " " + row.finish}{successor ? " → " + row.pricedAs : ""}</span>
                  {key === "accMount" && <small className="muted">仅展示随附支架，未单列零件号</small>}
                  {equipment(row) && <small className="muted">{equipment(row)}</small>}
                </button>
              );
            })}
          </li>
        );
      })}
    </>
  );
}
