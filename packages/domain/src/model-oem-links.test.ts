import { describe, expect, it } from "vitest";
import {
  collectSkusForModelSelection,
  findModelsForSku,
  findModelOemLink,
  createOemSearch,
  createModelOemLinkIndex,
  findSkuByOemNumber,
  formatModelChildCaption,
  formatModelOemPointer,
  formatPetkaPrLabel,
  migrateModelOemLinkIds,
  modelOemLinkId,
  resolveModelOemSku,
  resolveModelOemSkus,
  suggestOemByInput,
  type ModelOemLink,
} from "./model-oem-links.js";

const links: ModelOemLink[] = [
  {
    id: modelOemLinkId("assembly", "engine"),
    kind: "assembly",
    ref: "engine",
    skus: ["oil-filter", "spark-plugs"],
  },
  {
    id: modelOemLinkId("mesh", "SM_Hood", "body"),
    kind: "mesh",
    ref: "SM_Hood",
    assemblyId: "body",
    skus: ["wiper-blades"],
  },
  {
    id: modelOemLinkId("mesh", "SM_FrontKit", "body"),
    kind: "mesh",
    ref: "SM_FrontKit",
    assemblyId: "body",
    skus: ["wiper-blades"],
  },
];

const parts = [
  { sku: "oil-filter", oem_number: "9A1.107.224.00", name_zh: "机油滤" },
  { sku: "spark-plugs", oem_number: "999.170.151.90", name_zh: "火花塞" },
  { sku: "wiper-blades", oem_number: null, name_zh: "雨刮" },
];

describe("model-oem-links", () => {
  it("ids and find", () => {
    expect(modelOemLinkId("mesh", "SM_Hood", "body")).toBe("mesh:body:SM_Hood");
    expect(modelOemLinkId("assembly", "engine")).toBe("assembly:engine");
    expect(findModelOemLink(links, "assembly", "engine")?.skus[0]).toBe(
      "oil-filter",
    );
    expect(findModelOemLink(links, "mesh", "SM_Hood", "body")?.skus[0]).toBe(
      "wiper-blades",
    );
  });

  it("same mesh name in two assemblies stays independent", () => {
    const shared: ModelOemLink[] = [
      {
        id: modelOemLinkId("mesh", "tripo_part_0", "pm-cooling"),
        kind: "mesh",
        ref: "tripo_part_0",
        assemblyId: "pm-cooling",
        skus: ["981-99110613103"],
      },
      {
        id: modelOemLinkId("mesh", "tripo_part_0", "pm-engine"),
        kind: "mesh",
        ref: "tripo_part_0",
        assemblyId: "pm-engine",
        skus: ["981-9A110092302"],
      },
    ];
    expect(
      resolveModelOemSku(shared, {
        kind: "mesh",
        ref: "tripo_part_0",
        assemblyId: "pm-cooling",
      }),
    ).toBe("981-99110613103");
    expect(
      resolveModelOemSku(shared, {
        kind: "mesh",
        ref: "tripo_part_0",
        assemblyId: "pm-engine",
      }),
    ).toBe("981-9A110092302");
    expect(
      resolveModelOemSku(shared, {
        kind: "mesh",
        ref: "tripo_part_0",
        assemblyId: "pm-fuel",
      }),
    ).toBeNull();
  });

  it("migrates legacy mesh:name ids without mixing assemblies", () => {
    const legacy: ModelOemLink[] = [
      {
        id: "mesh:tripo_part_0",
        kind: "mesh",
        ref: "tripo_part_0",
        assemblyId: "pm-cooling",
        skus: ["coolant-hose"],
      },
    ];
    expect(
      resolveModelOemSku(legacy, {
        kind: "mesh",
        ref: "tripo_part_0",
        assemblyId: "pm-cooling",
      }),
    ).toBe("coolant-hose");
    expect(
      resolveModelOemSku(legacy, {
        kind: "mesh",
        ref: "tripo_part_0",
        assemblyId: "pm-engine",
      }),
    ).toBeNull();
    const { links, changed } = migrateModelOemLinkIds(legacy);
    expect(changed).toBe(true);
    expect(links[0]?.id).toBe("mesh:pm-cooling:tripo_part_0");
  });

  it("one oem per model; mesh independent of assembly", () => {
    expect(
      resolveModelOemSku(links, {
        kind: "mesh",
        ref: "SM_Hood",
        assemblyId: "body",
      }),
    ).toBe("wiper-blades");
    expect(
      resolveModelOemSku(links, {
        kind: "mesh",
        ref: "SM_Unknown",
        assemblyId: "engine",
      }),
    ).toBeNull();
    expect(
      resolveModelOemSkus(links, {
        kind: "assembly",
        ref: "engine",
      }),
    ).toEqual(["oil-filter"]);
  });

  it("many models → one oem", () => {
    expect(findModelsForSku(links, "wiper-blades").map((m) => m.ref)).toEqual([
      "SM_Hood",
      "SM_FrontKit",
    ]);
  });

  it("format pointer single", () => {
    expect(formatModelOemPointer([], parts)).toBe("未关联");
    expect(formatModelOemPointer(["oil-filter", "spark-plugs"], parts)).toBe(
      "9A1.107.224.00 · 机油滤",
    );
    expect(formatModelOemPointer(["wiper-blades"], parts)).toBe(
      "wiper-blades · 雨刮",
    );
  });

  it("format pointer prefers Chinese over bulk oem-placeholder name", () => {
    const mixed = [
      {
        sku: "981-9A110722400",
        oem_number: "9A1.107.224.00",
        name_zh: "9A110722400",
        generation: "981",
      },
      {
        sku: "oil-filter",
        oem_number: "9A1.107.224.00",
        name_zh: "机油滤清器",
        generation: null,
      },
    ];
    expect(formatModelOemPointer(["981-9A110722400"], mixed)).toBe(
      "9A1.107.224.00 · 机油滤清器",
    );
    expect(suggestOemByInput(mixed, "9A1.107", 10)[0]?.label).toBe(
      "9A1.107.224.00 · 机油滤清器",
    );
  });

  it("formatPetkaPrLabel joins code and meaning", () => {
    expect(
      formatPetkaPrLabel(
        "PR:447,450",
        "447=紧急备用轮胎; 450=陶瓷制动系统 (PCCB)",
      ),
    ).toBe("447 紧急备用轮胎 · 450 陶瓷制动系统 (PCCB)");
    expect(formatPetkaPrLabel("", "")).toBeNull();
    expect(formatPetkaPrLabel("PR:480", null)).toBe("480");
  });

  it("formatModelChildCaption oem + zh + note + PR; en fallback", () => {
    expect(formatModelChildCaption("tripo_part_0", [], parts)).toEqual({
      title: "tripo_part_0",
      detail: "未关联",
    });
    expect(
      formatModelChildCaption("tripo_part_0", ["hose"], [
        {
          sku: "hose",
          oem_number: "991.106.131.03",
          name_zh: "冷却水管",
          name_en: "Coolant pipe",
          petka_note: "左侧",
          pr_label: "447 紧急备用轮胎",
        },
      ]),
    ).toEqual({
      title: "991.106.131.03",
      detail: "冷却水管 · 左侧 · PR 447 紧急备用轮胎",
    });
    expect(
      formatModelChildCaption("m", ["en-only"], [
        {
          sku: "en-only",
          oem_number: "9A1.107.224.00",
          name_zh: "9A110722400",
          name_en: "Oil filter insert",
        },
      ]),
    ).toEqual({
      title: "9A1.107.224.00",
      detail: "Oil filter insert",
    });
  });

  it("suggestOemByInput top 10 prefix then contains", () => {
    const catalog = [
      {
        sku: "a",
        oem_number: "9A1.107.224.00",
        name_zh: "机油滤",
        generation: "981",
      },
      {
        sku: "b",
        oem_number: "9A1.107.225.00",
        name_zh: "滤芯B",
        generation: "981",
      },
      {
        sku: "c",
        oem_number: "999.170.151.90",
        name_zh: "火花塞",
        generation: "981",
      },
      {
        sku: "d",
        oem_number: "9A110722400",
        name_zh: "重复号718",
        generation: "982",
      },
    ];
    const hits = suggestOemByInput(catalog, "9A1.107", 10);
    expect(hits.map((h) => h.oem_number)).toEqual([
      "9A1.107.224.00",
      "9A1.107.225.00",
    ]);
    expect(hits[0]?.name_zh).toBe("机油滤");
    expect(hits[0]?.label).toBe("9A1.107.224.00 · 机油滤");
    expect(suggestOemByInput(catalog, "", 10)).toEqual([]);
  });

  it("suggest shows 无中文名 when only oem placeholder", () => {
    const catalog = [
      {
        sku: "981-99110613103",
        oem_number: "991.106.131.03",
        name_zh: "99110613103",
        generation: "981",
      },
    ];
    expect(suggestOemByInput(catalog, "991.106", 10)[0]?.label).toBe(
      "991.106.131.03 · （无中文名）",
    );
  });

  it("findSkuByOemNumber normalizes and prefers 981", () => {
    const catalog = [
      {
        sku: "981-9A110722400",
        oem_number: "9A1.107.224.00",
        name_zh: "机油滤",
        generation: "981",
      },
      {
        sku: "982-9A110722400",
        oem_number: "9A1.107.224.00",
        name_zh: "机油滤718",
        generation: "982",
      },
    ];
    expect(findSkuByOemNumber(catalog, "9a1 107 224 00")).toBe(
      "981-9A110722400",
    );
    expect(findSkuByOemNumber(catalog, "nope")).toBeNull();
  });

  it("collectSkusForModelSelection is self-only (no child rollup)", () => {
    expect(
      collectSkusForModelSelection(links, {
        kind: "assembly",
        ref: "body",
      }),
    ).toEqual([]);
    expect(
      collectSkusForModelSelection(links, {
        kind: "mesh",
        ref: "SM_Hood",
        assemblyId: "body",
      }),
    ).toEqual(["wiper-blades"]);
  });
});

import { createOemPartIndex, resolveOemPartLabel } from './model-oem-links.js';
describe('indexed OEM display snapshot', () => {
  const rows = [
    {sku:'a',oem_number:'981.503-031.00',name_zh:'98150303100',name_en:'English'},
    {sku:'a',oem_number:'98150303100',name_zh:'前翼子板',petka_note:'备注',pr_label:'447'},
    {sku:'b',oem_number:'981 503 031 00',name_zh:'后行'},
    {sku:'c',oem_number:null,name_zh:'无号'},
  ];
  it('retains first SKU, normalized OEM order and exact array display behavior', () => {
    const index=createOemPartIndex(rows);
    expect(index.bySku.get('a')).toBe(rows[0]);
    expect(index.byOem.get('98150303100')).toEqual(rows.slice(0,3));
    for (const sku of ['a','b','c','missing','']) {
      expect(formatModelChildCaption('mesh',[sku],index)).toEqual(formatModelChildCaption('mesh',[sku],rows));
      expect(formatModelOemPointer([sku],index)).toEqual(formatModelOemPointer([sku],rows));
    }
    expect(resolveOemPartLabel(index,'981.503-031.00')).toBe('前翼子板');
    expect(resolveOemPartLabel(index,'missing')).toBeNull();
  });
  it('new snapshot reflects edited data without stale global caching', () => {
    const old=createOemPartIndex(rows);
    const changed=rows.map((r,i)=>i===1?{...r,name_zh:'新名称'}:r);
    expect(resolveOemPartLabel(createOemPartIndex(changed),'98150303100')).toBe('新名称');
    expect(resolveOemPartLabel(old,'98150303100')).toBe('前翼子板');
    expect(formatModelChildCaption('empty',[],createOemPartIndex([]))).toEqual({title:'empty',detail:'未关联'});
  });
});

describe("createOemSearch", () => {
  it("uses the best display name but links the first 981, preserving hyphens and ties", () => {
    const rows = [
      { sku: "other", oem_number: "00AB12", name_zh: "其他" },
      { sku: "first", oem_number: "AB.12", name_zh: "AB12", generation: " 981 " },
      { sku: "named", oem_number: " ab 12 ", name_zh: "灯泡", generation: "982" },
      { sku: "tie", oem_number: "AB12", name_zh: "同号", generation: "981" },
      { sku: "dash", oem_number: "AB-12", name_zh: "带连字符" },
      { sku: "blank", oem_number: null, name_zh: "" },
    ];
    const search = createOemSearch(rows);
    expect(search.find("a.b 12")).toBe("first");
    expect(search.find("ab-12")).toBe("dash");
    expect(search.find("ab1")).toBeNull();
    expect(search.suggest("AB12").map(p => p.sku)).toEqual(["named", "other"]);
    expect(search.suggest("ab 12", 1)[0]?.name_zh).toBe("灯泡");
    expect(search.suggest("ab-12").map(p => p.sku)).toEqual(["dash"]);
    expect(search.suggest("AB", 0)).toEqual([]);
    expect(search.suggest("ab")).toEqual(suggestOemByInput(rows, "ab"));
  });

  it("defers work, reuses it for the editor and reindexes a replacement catalog", () => {
    let reads = 0;
    const rows = [{ sku: "old", name_zh: "灯", get oem_number() { reads++; return "981.1"; } }];
    const old = createOemSearch(rows);
    expect(old.suggest(". ")).toEqual([]);
    expect(old.find("")).toBeNull();
    expect(reads).toBe(0);
    expect(old.suggest("981")[0]?.sku).toBe("old");
    const count = reads;
    expect(old.find("9811")).toBe("old");
    expect(old.suggest("1")).toHaveLength(1);
    expect(reads).toBe(count);
    const next = createOemSearch([{ sku: "new", name_zh: "灯", oem_number: "981.2" }]);
    expect(next.find("9811")).toBeNull();
    expect(next.suggest("981")[0]?.sku).toBe("new");
  });
});


describe("indexed model OEM links", () => {
  it("matches array lookup for duplicate IDs, legacy slots and exact-ID precedence", () => {
    const records: ModelOemLink[] = [...links];
    const refs = ["same", "a:b", "", " spaced "];
    const assemblies = [undefined, null, "", " ", "body", " body ", "_", "a:b"];
    for (const kind of ["mesh", "flow", "assembly"] as const) {
      for (const ref of refs) for (const assemblyId of assemblies) {
        const row = { kind, ref, assemblyId, skus: [" sku-" + records.length + " ", "ignored"] };
        records.push({ ...row, id: "legacy-" + records.length });
        if (records.length % 3 === 0) records.push({ ...row, id: modelOemLinkId(kind, ref, assemblyId) });
      }
    }
    records.push({ ...records[0], skus: ["duplicate"] });
    const index = createModelOemLinkIndex(records);
    for (const kind of ["mesh", "flow", "assembly"] as const) {
      for (const ref of [...refs, "missing", "SM_Hood"]) for (const assemblyId of assemblies) {
        const query = { kind, ref, assemblyId };
        expect(findModelOemLink(index, kind, ref, assemblyId)).toBe(findModelOemLink(records, kind, ref, assemblyId));
        expect(collectSkusForModelSelection(index, query)).toEqual(collectSkusForModelSelection(records, query));
      }
    }
  });

  it("rebuilds on replacement without leaking removed or edited links", () => {
    const original = createModelOemLinkIndex(links);
    const replacement = createModelOemLinkIndex(links.filter(l => l.kind !== "mesh"));
    const query = { kind: "mesh" as const, ref: "SM_Hood", assemblyId: "body" };
    expect(resolveModelOemSkus(original, query)).toEqual(["wiper-blades"]);
    expect(resolveModelOemSkus(replacement, query)).toEqual([]);
    expect(findModelOemLink(createModelOemLinkIndex([]), "mesh", "missing")).toBeNull();
  });
});
