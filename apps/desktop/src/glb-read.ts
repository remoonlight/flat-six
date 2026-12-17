import { api } from "./api";

export function glbBytes(raw: unknown, error = "cms_glb_buffer_unexpected"): Uint8Array {
  if (raw instanceof Uint8Array) return raw;
  if (raw instanceof ArrayBuffer) return new Uint8Array(raw);
  if (
    raw &&
    typeof raw === "object" &&
    "data" in raw &&
    Array.isArray((raw as { data: number[] }).data)
  ) {
    return Uint8Array.from((raw as { data: number[] }).data);
  }
  throw new Error(error);
}

export async function readGlb(rel: string): Promise<Uint8Array> {
  return glbBytes(await api().cmsReadGlb(rel));
}

export async function readPartsGlb(rel: string): Promise<Uint8Array> {
  return glbBytes(await api().cmsReadGlb(rel), "cmsReadGlb: unexpected payload");
}
