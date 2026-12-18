export type Vehicle = {
  id: number;
  year: number;
  model: string;
  trim: string;
  chassis: string;
  vin: string | null;
  current_km: number;
  avg_km_per_day: number | null;
  paint_name: string | null;
  paint_code: string | null;
  interior: string | null;
  top: string | null;
  profile_id?: string | null;
  body_style?: string | null;
  transmission?: string | null;
  brakes?: string | null;
  options_note?: string | null;
  updated_at: string;
};

export type VehicleSettings = Pick<Vehicle, "paint_name" | "paint_code" | "interior" | "top">;

export type VehicleProfilePatch = {
  profile_id: string;
  year?: number;
  body_style?: string | null;
  transmission?: string | null;
  brakes?: string | null;
  options_note?: string | null;
};

export type ServiceRecord = {
  id: number;
  part_id: number | null;
  title: string;
  replaced_at: string;
  odometer_km: number;
  brand: string | null;
  cost: number | null;
  notes: string | null;
};

export type FaultEntry = {
  id: number;
  symptom: string;
  likely_causes: string;
  checks: string;
  related_part_sku: string | null;
};

export type FaultLog = {
  id: number;
  logged_at: string;
  odometer_km: number;
  symptom: string;
  area_hypothesis: string | null;
  action: string | null;
  result: string | null;
  closed: number;
  related_part_sku: string | null;
  coding_snapshot_id: number | null;
};

export type DtcEntry = {
  code: string;
  title_zh: string;
  likely_causes: string;
  checks: string;
  related_part_sku: string | null;
};

export type ObdSession = {
  id: number;
  started_at: string;
  odometer_km: number | null;
  adapter: string | null;
  note: string | null;
};

export type ObdDtc = {
  id: number;
  session_id: number;
  code: string;
  status: string;
  raw_json: string | null;
};

export type CodingSnapshot = {
  id: number;
  system: string;
  function_name: string;
  sub_function: string | null;
  before_value: string;
  after_value: string;
  note: string | null;
  odometer_km: number;
  recorded_at: string;
};

type NewRow<Row, Optional extends keyof Row> =
  Omit<Row, "id" | Optional> & Partial<Pick<Row, Optional>>;

export type ServiceRecordInput = NewRow<ServiceRecord, "part_id" | "brand" | "cost" | "notes">;
export type CodingSnapshotInput = NewRow<CodingSnapshot, "sub_function" | "note">;
export type FaultLogInput = NewRow<Omit<FaultLog, "closed">,
  "area_hypothesis" | "action" | "result" | "related_part_sku" | "coding_snapshot_id"
> & { closed?: boolean | number };
export type ObdSessionInput = Partial<Omit<ObdSession, "id">>;
export type ObdDtcInput = NewRow<ObdDtc, "status" | "raw_json">;
export type PartNamePatch = Partial<Record<
  "oem_number" | "name_zh" | "name_en" | "petka_note" | "pr_label", string | null
>>;
