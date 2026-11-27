// Nạp mô hình đã huấn luyện (EfficientNet-B0 + chuẩn hóa + MLP) và chấm điểm ảnh ngay trong trình duyệt.
// Mô hình được chuyển từ Keras sang TensorFlow.js, đặt tại public/model/.

import type * as TF from "@tensorflow/tfjs";

export type ModelConfig = {
  threshold: number;
  img_size: number;
  model_name: string;
};

let tfRef: typeof TF | null = null;
let modelRef: TF.GraphModel | null = null;
let configRef: ModelConfig | null = null;

const BASE = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

export async function loadModel(onProgress?: (fraction: number) => void) {
  if (modelRef && configRef && tfRef) return { config: configRef, backend: tfRef.getBackend() };

  const tf = await import("@tensorflow/tfjs");
  try {
    await tf.setBackend("webgl");
  } catch {
    await tf.setBackend("cpu");
  }
  await tf.ready();

  const cfgRes = await fetch(`${BASE}/model/config.json`);
  if (!cfgRes.ok) throw new Error("MODEL_MISSING");
  const config = (await cfgRes.json()) as ModelConfig;

  const model = await tf.loadGraphModel(`${BASE}/model/model.json`, {
    onProgress: (f) => onProgress?.(f),
  });

  // chạy thử một lần để trình duyệt biên dịch xong các phép tính trên GPU
  const size = config.img_size || 224;
  tf.tidy(() => {
    model.predict(tf.zeros([1, size, size, 3])) as TF.Tensor;
  });

  tfRef = tf;
  modelRef = model;
  configRef = config;
  return { config, backend: tf.getBackend() };
}

/** Đọc ảnh, xoay đúng chiều theo EXIF, thu về 224×224 và trả về xác suất ảnh bị lỗi (0-1). */
export async function scoreFile(file: File): Promise<number> {
  if (!tfRef || !modelRef || !configRef) throw new Error("Model chưa được nạp");
  const tf = tfRef;
  const size = configRef.img_size || 224;

  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bitmap, 0, 0, size, size);
  bitmap.close();

  const out = tf.tidy(() => {
    const x = tf.browser.fromPixels(canvas).toFloat().expandDims(0);
    return modelRef!.predict(x) as TF.Tensor;
  });
  const [p] = Array.from(await out.data());
  out.dispose();
  return p;
}

/** Ảnh thu nhỏ (cạnh dài 520px) để hiển thị cho nhẹ, tránh giữ quá nhiều ảnh gốc trong bộ nhớ. */
export async function makeThumb(file: File, maxSide = 520): Promise<{ url: string; ratio: number }> {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const w = Math.round(bitmap.width * scale);
  const h = Math.round(bitmap.height * scale);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bitmap, 0, 0, w, h);
  bitmap.close();
  const blob: Blob = await new Promise((res) => canvas.toBlob((b) => res(b!), "image/jpeg", 0.85));
  return { url: URL.createObjectURL(blob), ratio: w / h };
}
