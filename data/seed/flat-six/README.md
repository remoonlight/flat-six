# 车库与定位模型成果

## 资产与工具

`.local/garage-models/boxster-primary.glb` 包含 flat-six 981 车身、718 补件及 GT7／981 内饰。配套 manifest 记录来源和对象标识。分发范围见 [ADR 004](../../../docs/adr/004-cms-rip-local-only.md)。

- [Blender 导出](../../../scripts/export-garage-primary.py)：`--source` 指定源文件。
- [模型整理](../../../scripts/refine-garage-primary.mjs)：默认预览，`--apply` 写入本机 GLB 和 manifest。
- 材质数据：[内外饰](../vehicle/interior-material-review.json)、[机械与备箱](../vehicle/xray-material-review.json)。屏幕材质和跨车型参考不能证明 OEM 适用性。

## Locator 回退与对照模型

[`cabins.json`](cabins.json)保存四套座舱与提示；原 flat-six 资源继续用于缺资源回退和 Locator。

- `cabin-981-boxster`：Locator 内饰手拼主用，材质子块级；不冒充座椅／方向盘级 OEM 拆件。
- `cabin-982-boxster`：内饰对照；`cabin-982-cayman`：方向盘对照。
- `cabin-981-cayman`：外板对照，不参与内饰手拼。

[`interior-stitch.plan.json`](interior-stitch.plan.json)仍为草稿；`npm run apply:interior-stitch` 把 proposedLinks 写入本机映射，不增加资产完成度。检查入口为 `node data/seed/flat-six/interior-stitch.selfcheck.mjs` 与 `node apps/desktop/electron/cms-assets.selfcheck.mjs`。

`npm run fetch:flat-six-cabins` 按座舱清单获取资源；`npm run fetch:flat-six-garage` 按 [`garage-models.json`](garage-models.json)获取对照外观。`fs-*` 浏览模型保持 `browseOnly`，不进入分区默认模型。

## 来源许可

产品幽灵壳和原 Locator 内饰手拼主用 CC BY 4.0 的 `boxster-real.glb`。部分 Spyder、GT、991 对照资源为 CC BY-NC-SA 4.0，仅按其本机非商用范围使用。Locator 幽灵车壳按 [X-ray 说明](../xray/README.md)使用 981 车身。
