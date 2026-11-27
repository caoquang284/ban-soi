export type Decision = "keep" | "reject";

export type Item = {
  id: string;
  file: File;
  name: string;
  thumb?: string;
  ratio: number;
  p?: number; // xác suất ảnh bị lỗi do mô hình trả về
  override?: Decision; // người dùng sửa tay
  order: number;
};

export const fmt = (n: number, d = 2) => n.toFixed(d).replace(".", ",");
export const frameNo = (order: number) => `${String(order + 1).padStart(2, "0")}A`;

/** Quyết định cuối: ưu tiên lựa chọn sửa tay, nếu không thì so xác suất lỗi với ngưỡng. */
export function decide(it: Item, thr: number): Decision | undefined {
  if (it.override) return it.override;
  if (it.p === undefined) return undefined;
  return it.p >= thr ? "reject" : "keep";
}
