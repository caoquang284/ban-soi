"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { loadModel, makeThumb, scoreFile, type ModelConfig } from "@/lib/model";
import { KeepMark, RejectMark } from "@/components/Marks";
import Loupe from "@/components/Loupe";
import { decide, fmt, frameNo, type Decision, type Item } from "@/lib/util";

type ModelState =
  | { kind: "loading"; progress: number }
  | { kind: "ready"; config: ModelConfig; backend: string }
  | { kind: "missing" }
  | { kind: "error"; message: string };

type Filter = "all" | "keep" | "reject";
type Sort = "order" | "best" | "worst";

const ACCEPT = ["image/jpeg", "image/png", "image/webp"];
export default function Page() {
  const [model, setModel] = useState<ModelState>({ kind: "loading", progress: 0 });
  const [items, setItems] = useState<Item[]>([]);
  const [thr, setThr] = useState(0.78);
  const [filter, setFilter] = useState<Filter>("all");
  const [sort, setSort] = useState<Sort>("order");
  const [busy, setBusy] = useState(false);
  const [timing, setTiming] = useState<{ n: number; ms: number } | null>(null);
  const [loupe, setLoupe] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [zipping, setZipping] = useState<number | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const queue = useRef<Item[]>([]);
  const running = useRef(false);
  const counter = useRef(0);

  // nạp mô hình ngay khi mở trang
  useEffect(() => {
    let alive = true;
    loadModel((f) => alive && setModel({ kind: "loading", progress: f }))
      .then(({ config, backend }) => {
        if (!alive) return;
        setModel({ kind: "ready", config, backend });
        setThr(Math.round(config.threshold * 100) / 100);
      })
      .catch((e: Error) => {
        if (!alive) return;
        setModel(e.message === "MODEL_MISSING" ? { kind: "missing" } : { kind: "error", message: e.message });
      });
    return () => {
      alive = false;
    };
  }, []);

  const patch = useCallback((id: string, part: Partial<Item>) => {
    setItems((prev) => prev.map((it) => (it.id === id ? { ...it, ...part } : it)));
  }, []);

  const runQueue = useCallback(async () => {
    if (running.current || model.kind !== "ready") return;
    running.current = true;
    setBusy(true);
    const t0 = performance.now();
    let n = 0;
    while (queue.current.length) {
      const it = queue.current.shift()!;
      try {
        const p = await scoreFile(it.file);
        patch(it.id, { p });
      } catch {
        patch(it.id, { p: 1 });
      }
      n++;
      await new Promise((r) => setTimeout(r, 0));
    }
    setTiming((prev) => ({ n: (prev?.n ?? 0) + n, ms: (prev?.ms ?? 0) + (performance.now() - t0) }));
    running.current = false;
    setBusy(false);
  }, [model.kind, patch]);

  useEffect(() => {
    if (model.kind === "ready" && queue.current.length) runQueue();
  }, [model.kind, runQueue]);

  const addFiles = useCallback(
    async (list: FileList | File[]) => {
      const files = Array.from(list).filter((f) => ACCEPT.includes(f.type) || /\.(jpe?g|png|webp)$/i.test(f.name));
      if (!files.length) return;
      const fresh: Item[] = files.map((file) => ({
        id: `${file.name}-${file.size}-${counter.current}-${Math.random().toString(36).slice(2, 7)}`,
        file,
        name: file.name,
        ratio: 1.5,
        order: counter.current++,
      }));
      setItems((prev) => [...prev, ...fresh]);
      for (const it of fresh) {
        makeThumb(it.file)
          .then(({ url, ratio }) => patch(it.id, { thumb: url, ratio }))
          .catch(() => {});
      }
      queue.current.push(...fresh);
      runQueue();
    },
    [patch, runQueue],
  );

  const reset = () => {
    items.forEach((it) => it.thumb && URL.revokeObjectURL(it.thumb));
    queue.current = [];
    counter.current = 0;
    setItems([]);
    setTiming(null);
    setFilter("all");
  };

  const counts = useMemo(() => {
    let keep = 0, reject = 0, pending = 0, edited = 0;
    for (const it of items) {
      const d = decide(it, thr);
      if (!d) pending++;
      else if (d === "keep") keep++;
      else reject++;
      if (it.override) edited++;
    }
    return { keep, reject, pending, edited, total: items.length };
  }, [items, thr]);

  const visible = useMemo(() => {
    let list = items.filter((it) => filter === "all" || decide(it, thr) === filter);
    if (sort !== "order") {
      list = [...list].sort((a, b) => {
        const pa = a.p ?? 2, pb = b.p ?? 2;
        return sort === "best" ? pa - pb : pb - pa;
      });
    }
    return list;
  }, [items, filter, sort, thr]);

  const exportCsv = () => {
    const rows = [["so_khung", "ten_anh", "xac_suat_loi", "diem_dat_phan_tram", "may_de_xuat", "quyet_dinh_cuoi", "sua_tay"]];
    for (const it of items) {
      if (it.p === undefined) continue;
      rows.push([
        frameNo(it.order),
        it.name,
        it.p.toFixed(4),
        ((1 - it.p) * 100).toFixed(1),
        it.p >= thr ? "Loai" : "Giu",
        decide(it, thr) === "keep" ? "Giu" : "Loai",
        it.override ? "co" : "khong",
      ]);
    }
    const csv = "﻿" + rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(",")).join("\n");
    download(new Blob([csv], { type: "text/csv;charset=utf-8" }), "bang-diem-ban-soi.csv");
  };

  const exportZip = async () => {
    const kept = items.filter((it) => decide(it, thr) === "keep");
    if (!kept.length) return;
    setZipping(0);
    const JSZip = (await import("jszip")).default;
    const zip = new JSZip();
    const used = new Set<string>();
    for (const it of kept) {
      let name = it.name;
      while (used.has(name)) name = name.replace(/(\.\w+)?$/, "_1$1");
      used.add(name);
      zip.file(name, it.file);
    }
    const blob = await zip.generateAsync({ type: "blob", compression: "STORE" }, (m) => setZipping(m.percent));
    download(blob, "anh-giu-lai.zip");
    setZipping(null);
  };

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragging(false);
    if (e.dataTransfer.files?.length) addFiles(e.dataTransfer.files);
  };

  const loupeIndex = loupe ? visible.findIndex((it) => it.id === loupe) : -1;
  const hasItems = items.length > 0;
  const done = hasItems && counts.pending === 0;

  return (
    <div
      className="relative z-10"
      onDragOver={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setDragging(false);
      }}
      onDrop={onDrop}
    >
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        multiple
        hidden
        onChange={(e) => {
          if (e.target.files) addFiles(e.target.files);
          e.target.value = "";
        }}
      />

      {/* ——— đầu trang ——— */}
      <header className="mx-auto flex max-w-6xl items-center justify-between px-5 pt-6 sm:px-8">
        <div className="flex items-baseline gap-3">
          <span className="font-display text-2xl italic tracking-tight">Bàn Soi</span>
          <span className="hidden font-mono text-[11px] uppercase tracking-[0.18em] text-ink-3 sm:inline">lọc ảnh gốc · bản 1.0</span>
        </div>
        <div className="flex items-center gap-2 text-xs text-ink-2">
          <LockIcon />
          <span className="hidden sm:inline">Ảnh được soi ngay trên máy bạn, không tải lên đâu cả</span>
          <span className="sm:hidden">Ảnh không rời khỏi máy</span>
        </div>
      </header>

      {/* ——— phần mở đầu ——— */}
      <section className="mx-auto grid max-w-6xl gap-8 px-5 pb-8 pt-12 sm:px-8 md:grid-cols-[1.35fr_1fr] md:items-end md:pt-16">
        <div>
          <h1 className="font-display text-[44px] leading-[0.98] tracking-[-0.02em] sm:text-[64px]" style={{ fontVariationSettings: '"opsz" 144' }}>
            Soi ảnh trước,
            <br />
            <em className="text-grease">gửi khách sau.</em>
          </h1>
          <p className="mt-5 max-w-xl text-[15px] leading-relaxed text-ink-2">
            Thả toàn bộ ảnh gốc của một buổi chụp lên bàn. Máy chấm từng tấm, khoanh đỏ những tấm nên giữ và gạch chéo những tấm
            nhiều khả năng bị lỗi. Bạn lướt lại, bấm vào tấm nào máy đánh giá chưa đúng để đổi lại Giữ hoặc Loại, rồi tải những tấm giữ lại về để gửi khách.
          </p>
        </div>
        <ModelCard model={model} />
      </section>

      {/* ——— vùng thả ảnh ——— */}
      {!hasItems && (
        <section className="mx-auto max-w-6xl px-5 pb-16 sm:px-8">
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className={`light-table group relative flex min-h-[300px] w-full flex-col items-center justify-center rounded-[3px] border border-line px-6 py-14 text-center shadow-[0_1px_0_rgba(0,0,0,0.04),0_18px_40px_-28px_rgba(60,40,10,0.45)] transition ${
              dragging ? "border-grease ring-4 ring-grease-soft" : "hover:border-ink-3"
            }`}
          >
            <Corners />
            <span className="font-display text-3xl italic sm:text-4xl">Thả ảnh của buổi chụp vào đây</span>
            <span className="mt-3 text-sm text-ink-2">hoặc bấm để chọn nhiều ảnh cùng lúc · JPG, PNG, WEBP</span>
            <span className="mt-7 inline-flex items-center gap-2 rounded-full bg-ink px-5 py-2.5 text-sm font-medium text-paper transition group-hover:bg-grease">
              Chọn ảnh từ máy
              <ArrowIcon />
            </span>
            {model.kind === "loading" && (
              <span className="mt-4 font-mono text-[11px] text-ink-3">mô hình đang được nạp, bạn cứ thả ảnh trước</span>
            )}
          </button>

          <ol className="mt-10 grid gap-6 text-sm text-ink-2 sm:grid-cols-3">
            {[
              ["Thả ảnh", "Chọn hết ảnh gốc của buổi chụp, chưa cần chỉnh màu."],
              ["Máy soi", "Mỗi tấm được chấm xác suất lỗi. Tấm vượt ngưỡng bị gạch chéo."],
              ["Bạn duyệt", "Bấm vào tấm bất kỳ để xem lớn và sửa lại nếu máy chấm chưa đúng."],
            ].map(([t, d], i) => (
              <li key={t} className="border-t border-line pt-3">
                <span className="font-mono text-xs text-grease">0{i + 1}</span>
                <span className="ml-2 font-medium text-ink">{t}</span>
                <p className="mt-1 leading-relaxed">{d}</p>
              </li>
            ))}
          </ol>
        </section>
      )}

      {/* ——— thanh điều khiển ——— */}
      {hasItems && (
        <div className="z-30 border-y border-line bg-paper/92 backdrop-blur md:sticky md:top-0">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-8 gap-y-3 px-5 py-3 sm:px-8">
            <div className="flex items-center gap-1 text-sm">
              {(
                [
                  ["all", "Tất cả", counts.total],
                  ["keep", "Giữ", counts.keep],
                  ["reject", "Loại", counts.reject],
                ] as const
              ).map(([k, label, n]) => (
                <button
                  key={k}
                  onClick={() => setFilter(k)}
                  className={`rounded-full px-3 py-1.5 transition ${filter === k ? "bg-ink text-paper" : "text-ink-2 hover:bg-paper-2"}`}
                >
                  {label} <span className="font-mono text-xs opacity-70">{n}</span>
                </button>
              ))}
            </div>

            <label className="flex min-w-[260px] flex-1 items-center gap-3">
              <span className="whitespace-nowrap text-xs text-ink-2">Ngưỡng loại</span>
              <div className="relative flex-1">
                <input
                  className="ruler w-full"
                  type="range"
                  min={0.3}
                  max={0.95}
                  step={0.01}
                  value={thr}
                  onChange={(e) => setThr(parseFloat(e.target.value))}
                  aria-label="Ngưỡng xác suất lỗi để loại ảnh"
                />
                <div className="pointer-events-none flex justify-between font-mono text-[10px] text-ink-3">
                  <span>loại nhiều hơn</span>
                  <span>loại ít hơn</span>
                </div>
              </div>
              <span className="w-12 text-right font-mono text-lg tabular-nums">{fmt(thr)}</span>
            </label>

            <div className="flex flex-wrap items-center gap-2 text-sm">
              <select
                value={sort}
                onChange={(e) => setSort(e.target.value as Sort)}
                className="rounded-full border border-line bg-transparent px-3 py-1.5 text-ink-2 outline-none hover:border-ink-3"
                aria-label="Sắp xếp"
              >
                <option value="order">Theo thứ tự chụp</option>
                <option value="best">Điểm cao trước</option>
                <option value="worst">Đáng ngờ trước</option>
              </select>
              <button onClick={() => inputRef.current?.click()} className="rounded-full border border-line px-3 py-1.5 text-ink-2 hover:border-ink-3">
                + Thêm ảnh
              </button>
              <button
                onClick={exportZip}
                disabled={!done || counts.keep === 0 || zipping !== null}
                className="rounded-full bg-grease px-4 py-1.5 font-medium text-white transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40"
              >
                {zipping !== null ? `Đang gói ${Math.round(zipping)}%` : `Tải ${counts.keep} tấm giữ lại`}
              </button>
            </div>
          </div>
          {busy && (
            <div className="h-[2px] bg-paper-3">
              <div
                className="h-full bg-grease transition-[width] duration-300"
                style={{ width: `${((counts.total - counts.pending) / Math.max(1, counts.total)) * 100}%` }}
              />
            </div>
          )}
        </div>
      )}

      {/* ——— tờ contact sheet ——— */}
      {hasItems && (
        <main className="mx-auto max-w-6xl px-5 pb-20 pt-6 sm:px-8">
          <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2 text-sm text-ink-2">
            <p>
              {counts.pending > 0 ? (
                <>
                  Đang soi <span className="font-mono text-ink">{counts.total - counts.pending}</span> /{" "}
                  <span className="font-mono">{counts.total}</span> tấm…
                </>
              ) : (
                <>
                  Soi xong <span className="font-mono text-ink">{counts.total}</span> tấm
                  {timing && timing.n > 0 && (
                    <>
                      {" "}
                      trong <span className="font-mono text-ink">{fmt(timing.ms / 1000, 1)}</span> giây (
                      {fmt(timing.ms / 1000 / timing.n)} giây mỗi tấm)
                    </>
                  )}
                  . Máy đề xuất loại <span className="font-mono text-grease">{counts.reject}</span> tấm
                  {counts.edited > 0 && <>, bạn đã sửa tay {counts.edited} tấm</>}.
                </>
              )}
            </p>
            <div className="flex gap-4">
              <button onClick={exportCsv} disabled={!done} className="underline decoration-line underline-offset-4 hover:text-ink disabled:opacity-40">
                Xuất bảng điểm (.csv)
              </button>
              <button onClick={reset} className="underline decoration-line underline-offset-4 hover:text-grease">
                Dọn bàn
              </button>
            </div>
          </div>

          <div className="relative overflow-hidden rounded-[3px] bg-film shadow-[0_24px_50px_-30px_rgba(20,10,0,0.7)]">
            <div className="film-holes h-[10px] opacity-70" />
            <div className="flex items-center justify-between px-4 pt-2 font-mono text-[10px] uppercase tracking-[0.2em] text-amber/70">
              <span>Bàn Soi · contact sheet</span>
              <span>ngưỡng {fmt(thr)}</span>
            </div>
            {visible.length === 0 ? (
              <p className="px-4 py-16 text-center text-sm text-paper/60">Không có tấm nào trong mục này.</p>
            ) : (
              <div className="grid grid-cols-2 gap-x-5 gap-y-7 px-4 pb-6 pt-5 sm:grid-cols-3 lg:grid-cols-4">
                {visible.map((it) => (
                  <Frame key={it.id} it={it} thr={thr} onOpen={() => setLoupe(it.id)} />
                ))}
              </div>
            )}
            <div className="film-holes h-[10px] opacity-70" />
          </div>
        </main>
      )}

      {dragging && hasItems && (
        <div className="pointer-events-none fixed inset-4 z-40 flex items-center justify-center rounded border-2 border-dashed border-grease bg-paper/80">
          <span className="font-display text-3xl italic">Thả thêm ảnh vào bàn</span>
        </div>
      )}

      {/* ——— chân trang ——— */}
      <footer className="mx-auto max-w-6xl border-t border-line px-5 py-8 text-xs leading-relaxed text-ink-3 sm:px-8">
        <div className="flex flex-col justify-between gap-3 sm:flex-row">
          <p className="max-w-xl">
            Mô hình: mạng MLP trên đặc trưng EfficientNet-B0, xây dựng từ 49.998 ảnh của bộ dữ liệu AVA (34.998 ảnh huấn luyện, 7.500 ảnh kiểm định, 7.500 ảnh kiểm tra). Máy chỉ đưa ra gợi ý dựa
            trên thẩm mỹ chung; quyết định cuối cùng vẫn là của người chụp.
          </p>
          <p className="font-mono">Đồ án Khoa học dữ liệu ứng dụng · 2026</p>
        </div>
      </footer>

      {loupe && loupeIndex >= 0 && (
        <Loupe
          items={visible}
          index={loupeIndex}
          thr={thr}
          onClose={() => setLoupe(null)}
          onMove={(i) => setLoupe(visible[i]?.id ?? null)}
          onSet={(id, d) => patch(id, { override: d })}
        />
      )}
    </div>
  );
}

function Frame({ it, thr, onOpen }: { it: Item; thr: number; onOpen: () => void }) {
  const d = decide(it, thr);
  const machine = it.p === undefined ? undefined : it.p >= thr ? "reject" : "keep";
  const seed = it.order;
  return (
    <figure className="group">
      <button
        onClick={onOpen}
        className="relative block w-full outline-none"
        title={it.name}
        aria-label={`${frameNo(it.order)} ${it.name}`}
      >
        <div className="relative flex aspect-[4/3] items-center justify-center bg-film-2">
          {it.thumb ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={it.thumb}
              alt={it.name}
              className={`max-h-full max-w-full object-contain transition duration-300 group-hover:brightness-110 ${
                d === "reject" ? "opacity-45 grayscale-[35%]" : ""
              }`}
            />
          ) : (
            <span className="h-full w-full animate-pulse bg-film-2" />
          )}
          {d === undefined && (
            <span className="absolute inset-x-0 bottom-0 bg-film/80 py-1 text-center font-mono text-[10px] text-amber">đang soi…</span>
          )}
          {d === "reject" && <RejectMark seed={seed} />}
        </div>
        {d === "keep" && <KeepMark seed={seed} />}
      </button>
      <figcaption className="mt-2 flex items-center justify-between font-mono text-[11px] text-amber/85">
        <span>
          {frameNo(it.order)}
          {it.override && it.override !== machine && <span className="ml-2 text-paper/60">· sửa tay</span>}
        </span>
        {it.p !== undefined && <span className={d === "reject" ? "text-[#ff8a70]" : "text-paper/75"}>lỗi {fmt(it.p)}</span>}
      </figcaption>
    </figure>
  );
}

function ModelCard({ model }: { model: ModelState }) {
  return (
    <div className="rounded-[3px] border border-line bg-paper/60 p-4 text-sm">
      <div className="flex items-center justify-between">
        <span className="font-mono text-[11px] uppercase tracking-[0.16em] text-ink-3">Mô hình</span>
        <span
          className={`h-2 w-2 rounded-full ${
            model.kind === "ready" ? "bg-moss" : model.kind === "loading" ? "animate-pulse bg-amber" : "bg-grease"
          }`}
        />
      </div>
      {model.kind === "loading" && (
        <>
          <p className="mt-2 text-ink">Đang nạp mô hình vào trình duyệt…</p>
          <div className="mt-3 h-[3px] bg-paper-3">
            <div className="h-full bg-ink transition-[width]" style={{ width: `${Math.round(model.progress * 100)}%` }} />
          </div>
          <p className="mt-2 font-mono text-[11px] text-ink-3">khoảng 18 MB · chỉ tải lần đầu</p>
        </>
      )}
      {model.kind === "ready" && (
        <>
          <p className="mt-2 text-ink">Sẵn sàng soi ảnh.</p>
          <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 font-mono text-[11px] text-ink-2">
            <dt className="text-ink-3">mạng</dt>
            <dd>EfficientNet-B0 → MLP</dd>
            <dt className="text-ink-3">ngưỡng</dt>
            <dd>{fmt(model.config.threshold)} (Precision ≈ 0,70)</dd>
            <dt className="text-ink-3">chạy bằng</dt>
            <dd>{model.backend === "webgl" ? "GPU của trình duyệt" : "CPU"}</dd>
          </dl>
        </>
      )}
      {model.kind === "missing" && (
        <p className="mt-2 leading-relaxed text-grease">
          Chưa tìm thấy mô hình. Hãy chép các tệp model.json, *.bin và config.json vào thư mục public/model rồi tải lại trang.
        </p>
      )}
      {model.kind === "error" && <p className="mt-2 text-grease">Không nạp được mô hình: {model.message}</p>}
    </div>
  );
}

function download(blob: Blob, name: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

function Corners() {
  const c = "absolute h-5 w-5 border-ink-3";
  return (
    <>
      <span className={`${c} left-3 top-3 border-l border-t`} />
      <span className={`${c} right-3 top-3 border-r border-t`} />
      <span className={`${c} bottom-3 left-3 border-b border-l`} />
      <span className={`${c} bottom-3 right-3 border-b border-r`} />
    </>
  );
}

function LockIcon() {
  return (
    <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden>
      <rect x="3" y="7" width="10" height="7" rx="1" />
      <path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2" />
    </svg>
  );
}

function ArrowIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden>
      <path d="M3 8h10M9 4l4 4-4 4" />
    </svg>
  );
}
