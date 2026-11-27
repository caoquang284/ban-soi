// Nét bút sáp đỏ vẽ tay lên tờ contact sheet: khoanh tròn ảnh giữ lại, gạch chéo ảnh bị loại.

const CIRCLES = [
  "M52 4 C80 3 97 22 96 50 C95 79 74 97 48 96 C21 95 4 76 5 49 C6 22 26 5 55 6 C63 7 69 9 74 12",
  "M47 5 C76 2 98 24 95 53 C92 80 70 97 45 95 C18 93 3 72 6 46 C9 20 30 4 58 5 C66 6 71 8 77 13",
  "M55 3 C83 5 98 27 96 52 C94 78 71 96 46 96 C19 96 3 75 4 50 C5 24 24 6 50 5 C59 5 66 7 72 10",
];

const CROSSES = [
  ["M8 9 C30 32 62 66 93 92", "M91 7 C66 34 37 64 9 94"],
  ["M6 12 C34 36 64 63 95 89", "M93 10 C70 31 35 66 7 91"],
  ["M10 6 C33 33 60 62 92 95", "M89 8 C64 37 39 61 11 93"],
];

export function KeepMark({ seed = 0 }: { seed?: number }) {
  const d = CIRCLES[seed % CIRCLES.length];
  return (
    <svg
      className="mark-draw pointer-events-none absolute -inset-[3.5%] h-[107%] w-[107%]"
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
      aria-hidden
    >
      <path d={d} fill="none" stroke="var(--color-grease)" strokeWidth="2" strokeLinecap="round" vectorEffect="non-scaling-stroke" opacity="0.92" />
    </svg>
  );
}

export function RejectMark({ seed = 0 }: { seed?: number }) {
  const [a, b] = CROSSES[seed % CROSSES.length];
  return (
    <svg className="mark-draw pointer-events-none absolute inset-0 h-full w-full" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
      <path d={a} fill="none" stroke="var(--color-grease)" strokeWidth="3.2" strokeLinecap="round" vectorEffect="non-scaling-stroke" opacity="0.9" />
      <path d={b} fill="none" stroke="var(--color-grease)" strokeWidth="3.2" strokeLinecap="round" vectorEffect="non-scaling-stroke" opacity="0.9" />
    </svg>
  );
}
