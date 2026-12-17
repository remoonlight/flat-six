# 零件号与价格 SQLite 快照

`parts-prices.sqlite` 只由随仓库发布的明文种子生成，不读取本机 `garage.db`。
包含 981／982 全量目录及独立保养 SKU、零件号、名称、来源报价、日期和汇率；
不含车辆、里程、保养记录、原码、诊断捕获或账号资料。

- `parts`：与现有 `loadBundledCatalog` 一致的合并目录；`generation` 为空表示保养 SKU。
- `source_quotes`：各明文 CSV 的未合并报价与源币种，按来源和行序保留。
- `source_files`：精确输入正文及 SHA-256，含 EPC 与模型—零件号对应关系种子。
- `fx_rates`：`data/seed/fx.json` 的手工 CNY 汇率及日期。
- `metadata`：目录源哈希、范围和价格口径。

金额按 `currency` 解释，不把不同币种直接相加；缺价为 NULL，不代表免费。
公开报价和 Design911／teile 数据不视为 PETKA 核准价，具体来源看 `price_note`。
这是便于离线查询的快照；应用仍使用已有 CSV／JSON 初始化流程，不将此文件作为业务库。

重建（Node 22，先安装项目依赖）：

```sh
npm run build -w @porsche981/domain
npm run build -w @porsche981/db
node scripts/export-parts-prices.mjs
```

查询示例：

```sql
SELECT sku, oem_number, name_zh, oem_price, aftermarket_price, currency, price_as_of
FROM parts WHERE generation = '981' AND oem_normalized = '9A110705013';
```
