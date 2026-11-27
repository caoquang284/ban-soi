"use client";

import { useEffect, useState } from "react";
import { decide, fmt, frameNo, type Decision, type Item } from "@/lib/util";

type Props = {
  items: Item[];
  index: number;
  thr: number;
  onClose: () => void;
  onMove: (i: number) => void;
  onSet: (id: string, d: Decision | undefined) => void;
};

// Kính lúp: xem ảnh lớn, đọc điểm của máy và sửa quyết định giữ / loại.
export default function Loupe({ items, index, thr, onClose, onMove, onSet }: Props) {
  const it = items[index];
  const [src, setSrc] = useState<string | null>(null);

  useEffect(() => {
    const url = URL.createObjectURL(it.file);
    setSrc(url);
    return () => URL.revokeObjectURL(url);
  }, [it.file]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      else if (e.key === "ArrowRight" && index < items.length - 1) onMove(index + 1);
      else if (e.key === "ArrowLeft" && index > 0) onMove(index - 1);
      else if (e.key.toLowerCase() === "g") onSet(it.id, "keep");
      else if (e.key.toLowerCase() === "l") onSet(it.id, "reject");
      else if (e.key.toLowerCase() === "m") onSet(it.id, undefined);
    };
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [index, items.length, it.id, onClose, onMove, onSet]);

  const d = decide(it, thr);
  const machine: Decision | undefined = it.p === undefined ? undefined : it.p >= thr ? "reject" : "keep";
  const pct = it.p === undefined ? 0 : it.p * 100;

  return (
    <div className="fixed inset-0 z-50 flex bg-[#141210] text-paper" role="dialog" aria-modal="true" aria-label={`Xem ảnh ${it.name}`}>
      <button className="absolute inset-0 cursor-zoom-out" onClick={onClose} aria-label="Đóng" />

      <div className="relative z-10 flex flex-1 items-center justify-center p-4 sm:p-10">
        {src && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={src} alt={it.name} className="max-h-full max-w-full object-contain shadow-2xl" />
        )}
        {index > 0 && (
          <button onClick={() => onMove(index - 1)} className="absolute left-3 top-1/2 -translate-y-1/2 rounded-full bg-film-2/80 px-3 py-2 font-mono text-sm hover:bg-film-2" aria-label="Ảnh trước">
            ←
          </button>
        )}
        {index < items.length - 1 && (
          <button onClick={() => onMove(index + 1)} className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full bg-film-2/80 px-3 py-2 font-mono text-sm hover:bg-film-2" aria-label="Ảnh sau">
            →
          </button>
        )}
      </div>

      <aside className="relative z-10 hidden w-[320px] shrink-0 flex-col border-l border-white/10 bg-film-2 p-6 md:flex">
        <div className="flex items-start justify-between">
          <span className="font-mono text-xs text-amber">{frameNo(it.order)}</span>
          <button onClick={onClose} className="font-mono text-xs text-paper/60 hover:text-paper">đóng · esc</button>
        </div>
        <p className="mt-2 break-all font-display text-xl italic leading-snug">{it.name}</p>

        <div className="mt-8">
          <div className="flex items-baseline justify-between">
            <span className="text-xs text-paper/60">Xác suất lỗi</span>
            <span className="font-mono text-3xl tabular-nums">{it.p === undefined ? "…" : fmt(it.p)}</span>
          </div>
          <div className="relative mt-3 h-[6px] rounded-full bg-white/10">
            <div className={`h-full rounded-full ${machine === "reject" ? "bg-grease" : "bg-amber"}`} style={{ width: `${pct}%` }} />
            <span className="absolute -top-1.5 h-[18px] w-[2px] bg-paper" style={{ left: `${thr * 100}%` }} title="Ngưỡng" />
          </div>
          <div className="mt-1.5 flex justify-between font-mono text-[10px] text-paper/45">
            <span>0</span>
            <span>ngưỡng {fmt(thr)}</span>
            <span>1</span>
          </div>
        </div>

        <p className="mt-6 text-sm leading-relaxed text-paper/75">
          {machine === undefined
            ? "Máy đang soi tấm này…"
            : machine === "reject"
              ? "Máy cho rằng tấm này nhiều khả năng bị lỗi và đề xuất loại."
              : "Máy không thấy dấu hiệu lỗi rõ ràng, đề xuất giữ lại."}
          {it.override && it.override !== machine && <span className="text-amber"> Bạn đã sửa lại quyết định này.</span>}
        </p>

        <div className="mt-6 grid grid-cols-2 gap-2 text-sm">
          <button
            onClick={() => onSet(it.id, "keep")}
            className={`rounded-full border px-3 py-2 transition ${d === "keep" ? "border-paper bg-paper text-ink" : "border-white/20 hover:border-paper/60"}`}
          >
            Giữ <span className="font-mono text-[10px] opacity-60">G</span>
          </button>
          <button
            onClick={() => onSet(it.id, "reject")}
            className={`rounded-full border px-3 py-2 transition ${d === "reject" ? "border-grease bg-grease text-white" : "border-white/20 hover:border-paper/60"}`}
          >
            Loại <span className="font-mono text-[10px] opacity-60">L</span>
          </button>
          {it.override && (
            <button onClick={() => onSet(it.id, undefined)} className="col-span-2 py-1 text-xs text-paper/60 underline underline-offset-4 hover:text-paper">
              Trả về theo máy (M)
            </button>
          )}
        </div>

        <p className="mt-auto font-mono text-[10px] leading-relaxed text-paper/40">
          ← → chuyển ảnh · G giữ · L loại · M theo máy
          <br />
          {index + 1} / {items.length}
        </p>
      </aside>

      {/* thanh nút gọn cho điện thoại */}
      <div className="fixed inset-x-0 bottom-0 z-20 flex items-center justify-between gap-2 border-t border-white/10 bg-film-2 px-4 py-3 md:hidden">
        <span className="font-mono text-xs text-amber">
          {frameNo(it.order)} · lỗi {it.p === undefined ? "…" : fmt(it.p)}
        </span>
        <div className="flex gap-2 text-sm">
          <button onClick={() => onSet(it.id, "keep")} className={`rounded-full px-3 py-1.5 ${d === "keep" ? "bg-paper text-ink" : "border border-white/20"}`}>
            Giữ
          </button>
          <button onClick={() => onSet(it.id, "reject")} className={`rounded-full px-3 py-1.5 ${d === "reject" ? "bg-grease" : "border border-white/20"}`}>
            Loại
          </button>
          <button onClick={onClose} className="px-2 text-paper/60">✕</button>
        </div>
      </div>
    </div>
  );
}
